import * as THREE from './vendor/three/three.module.js';

export const opticalRayGLSL=`
precision highp sampler3D;
uniform sampler3D densityVolume;
uniform vec2 dustRange;
uniform vec3 cameraInGalaxy;
uniform float dustStrength;
const vec3 bounds=vec3(34.0,8.0,26.5625);
vec2 volumeIntersection(vec3 origin,vec3 direction){
  vec3 inv=mix(vec3(-1.0),vec3(1.0),step(vec3(0.0),direction))/max(abs(direction),vec3(.000001));
  vec3 ta=(-bounds-origin)*inv,tb=(bounds-origin)*inv;
  vec3 near=min(ta,tb),far=max(ta,tb);
  return vec2(max(near.x,max(near.y,near.z)),min(far.x,min(far.y,far.z)));
}
float readDust(vec3 point){
  float value=texture(densityVolume,point/(bounds*2.0)+.5).r;
  return value*value*1.5;
}
vec3 foregroundTransmission(vec3 point){
  if(dustStrength<.001||dustRange.x>dustRange.y)return vec3(1.0);
  vec3 delta=cameraInGalaxy-point;float distance=length(delta);
  vec3 direction=delta/max(.0001,distance);
  vec2 hit=volumeIntersection(point,direction);
  float start=max(0.0,hit.x),end=min(distance,hit.y);
  if(end<=start)return vec3(1.0);
  float stepSize=(end-start)/12.0,density=0.0;
  float firstY=point.y+direction.y*(start+.5*stepSize);
  float stepY=direction.y*stepSize;
  int first=0, stop=12;
  // Retain the same 12 sample positions; trim only proven empty texture rows.
  if(abs(stepY)>.000001){
    vec2 limits=(dustRange-firstY)/stepY;
    first=int(clamp(ceil(min(limits.x,limits.y)-.0002),0.0,12.0));
    stop=int(clamp(floor(max(limits.x,limits.y)+.0002)+1.0,0.0,12.0));
  }else if(firstY<dustRange.x-.0001||firstY>dustRange.y+.0001){
    return vec3(1.0);
  }
  for(int i=0;i<12;i++){
    int sampleIndex=first+i;
    if(sampleIndex>=stop)break;
    density+=readDust(point+direction*(start+(float(sampleIndex)+.5)*stepSize))*stepSize;
  }
  return exp(-vec3(.72,1.03,1.46)*density*dustStrength);
}
`;

export function createVolumeOptics(group,volume) {
  let texture,disposed=false;
  const uniforms={
    densityVolume:{value:null},dustRange:{value:new THREE.Vector2(-8,8)},
    cameraInGalaxy:{value:new THREE.Vector3()},dustStrength:{value:1.9},
  };
  function replace(next) {
    const previous=texture;
    const texels=next.dimensions.reduce((total, length)=>total*length,1);
    const data=next.data.length===texels?next.data:next.data.filter((_, index)=>(index&3)===3);
    texture=new THREE.Data3DTexture(data,...next.dimensions);
    texture.format=THREE.RedFormat;texture.type=THREE.UnsignedByteType;
    texture.minFilter=texture.magFilter=THREE.LinearFilter;
    texture.unpackAlignment=1;texture.generateMipmaps=false;texture.needsUpdate=true;
    uniforms.densityVolume.value=texture;
    uniforms.dustRange.value.fromArray(next.range||[-8,8]);
    previous?.dispose();
  }
  replace(volume);
  const worldCamera=new THREE.Vector3();
  const updateCamera=(_renderer,_scene,camera)=>{
    camera.getWorldPosition(worldCamera);uniforms.cameraInGalaxy.value.copy(group.worldToLocal(worldCamera));
  };
  return {uniforms,updateCamera,
    replace(next){if(!disposed)replace(next);},
    setDust(enabled){uniforms.dustStrength.value=enabled?1.9:0;},
    dispose(){if(disposed)return;disposed=true;texture.dispose();},
  };
}

export function createStellarField(positions,colors,sizes,alphas,resolution,optics){
  const geometry=new THREE.BufferGeometry();
  for(const [name,values,width]of [['position',positions,3],['color',colors,3],['size',sizes,1],['alpha',alphas,1]]){
    const array=values instanceof Float32Array?values:new Float32Array(values);
    geometry.setAttribute(name,new THREE.BufferAttribute(array,width));
  }
  const material=new THREE.ShaderMaterial({
    uniforms:{...optics.uniforms,resolution:{value:resolution}},vertexColors:true,transparent:true,
    depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:opticalRayGLSL+`
      attribute float size;attribute float alpha;uniform float resolution;
      varying vec3 tint;varying vec3 transmission;varying float opacity;varying float stellarSize;
      void main(){tint=color;vec4 p=modelViewMatrix*vec4(position,1.0);
        gl_Position=projectionMatrix*p;
        float projectedSize=size*resolution/-p.z;
        float angularSize=projectedSize*length(modelMatrix[0].xyz);
        stellarSize=clamp(angularSize,1.0,14.0);gl_PointSize=stellarSize;
        float referenceCoverage=min(1.0,projectedSize*projectedSize);
        float scaledCoverage=min(1.0,angularSize*angularSize);
        opacity=alpha*max(.65,referenceCoverage)*scaledCoverage/max(.00001,referenceCoverage);
        // All fragments of one GL_POINT share a single position. Skip the
        // ray for points behind the camera or below the discard threshold
        // even at peak light (1.06 * .0014 < .0015).
        transmission=vec3(1.0);
        if(p.z<0.0 && opacity>=.0014)transmission=foregroundTransmission(position);}`,
    fragmentShader:`
      varying vec3 tint;varying vec3 transmission;varying float opacity;varying float stellarSize;
      void main(){
        float light=.48;
        if(stellarSize>1.0){
          vec2 p=gl_PointCoord-.5;
          float radiusSquared=dot(p,p);
          float gaussian=exp(-radiusSquared*20.0)*.16+exp(-radiusSquared*100.0)*.9;
          light=mix(.48,gaussian,smoothstep(1.0,2.1,stellarSize));
        }
        if(light*opacity<.0015)discard;
        gl_FragColor=vec4(tint*transmission,light*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const field=new THREE.Points(geometry,material);field.renderOrder=2;field.onBeforeRender=optics.updateCamera;
  return field;
}

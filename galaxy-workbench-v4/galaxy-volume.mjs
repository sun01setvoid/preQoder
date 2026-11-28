import * as THREE from './vendor/three/three.module.js';

export const opticalRayGLSL=`
precision highp sampler3D;
uniform sampler3D densityVolume;
uniform vec3 cameraInGalaxy;
uniform float dustStrength;
const vec3 bounds=vec3(34.0,8.0,26.5625);
vec2 volumeIntersection(vec3 origin,vec3 direction){
  vec3 inv=mix(vec3(-1.0),vec3(1.0),step(vec3(0.0),direction))/max(abs(direction),vec3(.000001));
  vec3 ta=(-bounds-origin)*inv,tb=(bounds-origin)*inv;
  vec3 near=min(ta,tb),far=max(ta,tb);
  return vec2(max(near.x,max(near.y,near.z)),min(far.x,min(far.y,far.z)));
}
vec4 readDensity(vec3 point){
  vec4 d=texture(densityVolume,point/(bounds*2.0)+.5);
  return d*d*vec4(1.0,1.0,1.0,1.5);
}
vec3 foregroundTransmission(vec3 point){
  if(dustStrength<.001)return vec3(1.0);
  vec3 delta=cameraInGalaxy-point;float distance=length(delta);
  vec3 direction=delta/max(.0001,distance);
  vec2 hit=volumeIntersection(point,direction);
  float start=max(0.0,hit.x),end=min(distance,hit.y);
  if(end<=start)return vec3(1.0);
  float stepSize=(end-start)/12.0,density=0.0;
  for(int i=0;i<12;i++)density+=readDensity(point+direction*(start+(float(i)+.5)*stepSize)).a*stepSize;
  return exp(-vec3(.72,1.03,1.46)*density*dustStrength);
}
`;

export function createVolumeOptics(group,volume) {
  let texture,disposed=false;
  const uniforms={densityVolume:{value:null},cameraInGalaxy:{value:new THREE.Vector3()},dustStrength:{value:1.9}};
  function replace(next) {
    const previous=texture;
    texture=new THREE.Data3DTexture(next.data,...next.dimensions);
    texture.format=THREE.RGBAFormat;texture.type=THREE.UnsignedByteType;
    texture.minFilter=texture.magFilter=THREE.LinearFilter;
    texture.unpackAlignment=1;texture.generateMipmaps=false;texture.needsUpdate=true;
    uniforms.densityVolume.value=texture;previous?.dispose();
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
  for(const [name,values,width]of [['position',positions,3],['color',colors,3],['size',sizes,1],['alpha',alphas,1]])geometry.setAttribute(name,new THREE.Float32BufferAttribute(values,width));
  const material=new THREE.ShaderMaterial({
    uniforms:{...optics.uniforms,resolution:{value:resolution}},vertexColors:true,transparent:true,
    depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`attribute float size;attribute float alpha;uniform float resolution;
      varying vec3 tint;varying vec3 stellarPosition;varying float opacity;varying float stellarSize;
      void main(){tint=color;stellarPosition=position;vec4 p=modelViewMatrix*vec4(position,1.0);
        gl_Position=projectionMatrix*p;
        float projectedSize=size*resolution/-p.z;
        float angularSize=projectedSize*length(modelMatrix[0].xyz);
        stellarSize=clamp(angularSize,1.0,14.0);gl_PointSize=stellarSize;
        float referenceCoverage=min(1.0,projectedSize*projectedSize);
        float scaledCoverage=min(1.0,angularSize*angularSize);
        opacity=alpha*max(.65,referenceCoverage)*scaledCoverage/max(.00001,referenceCoverage);}`,
    fragmentShader:opticalRayGLSL+`
      varying vec3 tint;varying vec3 stellarPosition;varying float opacity;varying float stellarSize;
      void main(){vec2 p=gl_PointCoord-.5;float r=length(p);
        float light=exp(-r*r*20.0)*.16+exp(-r*r*100.0)*.9;
        // Unresolved stars still cover a pixel; a subpixel Gaussian must not erase them.
        light=mix(.48,light,smoothstep(1.0,2.1,stellarSize));
        if(light*opacity<.0015)discard;
        vec3 transmission=foregroundTransmission(stellarPosition);
        gl_FragColor=vec4(tint*transmission,light*opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const field=new THREE.Points(geometry,material);field.renderOrder=2;field.onBeforeRender=optics.updateCamera;
  return field;
}

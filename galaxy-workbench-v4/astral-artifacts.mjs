import * as THREE from './vendor/three/three.module.js';
import { createArtifactMaterials } from './artifact-surfaces.mjs';
import { buildFunctionalArtifact } from './functional-artifacts.mjs';
import { folderAccent } from './artifact-kinds.mjs';

export { artifactSymbols, isArtifactSymbol } from './artifact-kinds.mjs';

// Metal, enamel and luminous insets share a material vocabulary. Each object
// owns its materials so its navigation fade does not affect another object.
const materials = createArtifactMaterials;

class Parts {
  constructor() { this.groups = new Map(); }
  add(geometry, material = 'bronze', position = [0,0,0], rotation = [0,0,0], scale = [1,1,1]) {
    const transform = new THREE.Object3D();
    transform.position.fromArray(position); transform.rotation.set(...rotation); transform.scale.fromArray(scale); transform.updateMatrix();
    const part = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(transform.matrix);
    if (geometry !== part) geometry.dispose();
    if (!this.groups.has(material)) this.groups.set(material, []);
    this.groups.get(material).push(part);
  }
  rod(a, b, radius = .025, material = 'bronze') {
    const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
    const delta = to.clone().sub(from);
    if (delta.length() < .0001) return;
    const geometry = new THREE.CylinderGeometry(radius, radius, delta.length(), 12);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), delta.clone().normalize()));
    this.add(geometry, material, from.add(to).multiplyScalar(.5).toArray());
  }
  ball(position, radius = .075, material = 'light') {
    this.add(new THREE.SphereGeometry(radius, 28, 18), material, position);
  }
  ring(radius, tube = .025, material = 'bronze', position = [0,0,0], rotation = [0,0,0], arc = Math.PI*2) {
    this.add(new THREE.TorusGeometry(radius, tube, 12, 96, arc), material, position, rotation);
  }
  box(size, material = 'bronze', position = [0,0,0], rotation = [0,0,0]) {
    this.add(new THREE.BoxGeometry(...size), material, position, rotation);
  }
  band(radius,width=.07,depth=.035,material='bronze',position=[0,0,0],rotation=[0,0,0]) {
    const shape=new THREE.Shape(),inner=radius-width/2,outer=radius+width/2;
    shape.absarc(0,0,outer,0,Math.PI*2,false);
    const hole=new THREE.Path();hole.absarc(0,0,inner,0,Math.PI*2,true);shape.holes.push(hole);
    const geometry=new THREE.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:64,bevelEnabled:true,bevelSize:.005,bevelThickness:.005,bevelSegments:2});
    geometry.translate(0,0,-depth/2);
    const positions=geometry.attributes.position,normals=geometry.attributes.normal,uvs=geometry.attributes.uv;
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i),y=positions.getY(i),r=Math.hypot(x,y),nz=normals.getZ(i);
      if(Math.abs(nz)>.999)normals.setXYZ(i,0,0,Math.sign(nz));
      else {
        const radial=(r>radius?1:-1)*Math.sqrt(Math.max(0,1-nz*nz));
        normals.setXYZ(i,x/r*radial,y/r*radial,nz);
      }
      if(material!=='scale'){
        if(Math.abs(nz)>.999)uvs.setXY(i,x/(outer*2)+.5,y/(outer*2)+.5);
        else uvs.setXY(i,Math.atan2(y,x)/(Math.PI*2)+.5,positions.getZ(i)/depth+.5);
      }
    }
    if(material!=='scale')for(let i=0;i<positions.count;i+=3){
      const values=[uvs.getX(i),uvs.getX(i+1),uvs.getX(i+2)];
      if(Math.max(...values)-Math.min(...values)>.5)for(let j=0;j<3;j++)if(values[j]<.5)uvs.setX(i+j,values[j]+1);
    }
    if(material==='scale'){
      const p=geometry.attributes.position,uv=geometry.attributes.uv;
      for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/(outer*2)+.5,p.getY(i)/(outer*2)+.5);
    }
    this.add(geometry,material,position,rotation);
  }
  turned(profile,material='bronze',position=[0,0,0],rotation=[0,0,0]) {
    this.add(new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),48),material,position,rotation);
  }
  collar(position,radius=.052,height=.065,material='gold',axis=[0,1,0]) {
    const geometry=new THREE.CylinderGeometry(radius,radius,height,20);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(...axis).normalize()));
    this.add(geometry,material,position);
  }
  pedestal(y=-.98,radius=.39) {
    this.turned([[0,-.065],[radius*.93,-.065],[radius,-.04],[radius,0],[radius*.92,.024],[radius*.78,.038],[radius*.78,.063],[0,.063]],'bronze',[0,y,0]);
    this.ring(radius*.965,.009,'gold',[0,y-.025,0],[Math.PI/2,0,0]);
    this.ring(radius*.79,.008,'gold',[0,y+.04,0],[Math.PI/2,0,0]);
    this.turned([[0,0],[radius*.77,0],[radius*.77,.03],[radius*.62,.035],[0,.035]],'dark',[0,y+.064,0]);
  }
  gear(radius=.23,teeth=20,position=[0,0,0]) {
    const shape=new THREE.Shape();
    for(let i=0;i<teeth*4;i++){
      const angle=i/(teeth*4)*Math.PI*2,r=radius*(i%4<2?1:.88),x=Math.cos(angle)*r,y=Math.sin(angle)*r;
      if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);
    }
    shape.closePath();const hole=new THREE.Path();hole.absarc(0,0,radius*.28,0,Math.PI*2,true);shape.holes.push(hole);
    const geometry=new THREE.ExtrudeGeometry(shape,{depth:.022,steps:1,bevelEnabled:true,bevelSize:.003,bevelThickness:.003,bevelSegments:1});
    this.add(geometry,'gold',position,[Math.PI/2,0,0]);
  }

  finish(accent) {
    const palette = materials(accent), group = new THREE.Group();
    for (const [name, parts] of this.groups) {
      const geometry = new THREE.BufferGeometry();
      for (const attribute of ['position','normal','uv']) {
        const itemSize = attribute === 'uv' ? 2 : 3;
        const count = parts.reduce((n, part) => n + part.attributes.position.count, 0);
        const values = new Float32Array(count*itemSize);
        let offset = 0;
        for (const part of parts) {
          const data = part.attributes[attribute]?.array;
          if (data) values.set(data, offset);
          else if (attribute === 'uv') {
            const p=part.attributes.position;
            for(let i=0;i<p.count;i++){values[offset+i*2]=p.getX(i)*.5+.5;values[offset+i*2+1]=p.getY(i)*.5+.5;}
          }
          offset += part.attributes.position.count*itemSize;
        }
        geometry.setAttribute(attribute, new THREE.BufferAttribute(values, itemSize));
      }
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, palette[name]);
      mesh.renderOrder = 12; group.add(mesh);
      parts.forEach(part => part.dispose());
    }
    const bounds = new THREE.Box3().setFromObject(group), center = bounds.getCenter(new THREE.Vector3());
    group.children.forEach(mesh => { mesh.position.sub(center); });
    const extent = bounds.getSize(new THREE.Vector3());
    group.scale.setScalar(2.25 / Math.max(extent.x, extent.y, extent.z));
    return { group, palette };
  }
}

function constellation(parts,name) {
  const configurations={
    cluster:{points:[[-.95,.8,.10],[-.53,.48,-.15],[-.14,.38,.12],[.16,-.14,.3],[.92,-.03,-.16],[.81,-.77,.12],[.06,-.88,-.13]],edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]]},
    orion:{points:[[-.7,.9,.16],[.7,.9,-.18],[-.3,.12,.22],[0,0,-.14],[.3,-.12,.08],[-.6,-.9,-.1],[.6,-.9,.2]],edges:[[0,1],[0,2],[1,4],[2,3],[3,4],[2,5],[4,6],[5,6]]},
    lyra:{points:[[-.7,1,.25],[-.15,.43,-.1],[.8,.32,.15],[.37,-.95,-.22],[-.58,-.72,.1]],edges:[[0,1],[1,2],[2,3],[3,4],[4,1]]},
  };
  const {points,edges}=configurations[name];
  edges.forEach(([a,b])=>{
    parts.rod(points[a],points[b],.018,'bronze');
    const direction=new THREE.Vector3(...points[b]).sub(new THREE.Vector3(...points[a])).normalize();
    for(const [index,sign]of [[a,1],[b,-1]]){
      const p=new THREE.Vector3(...points[index]).addScaledVector(direction,.105*sign);
      parts.collar(p.toArray(),.027,.065,'gold',direction.toArray());
    }
  });
  points.forEach((p,i)=>parts.ball(p,name==='lyra'&&i===0?.13:i%3===0?.093:.077,i%3===0?'light':'silver'));
}

function armillary(parts) {
  const c=[0,.13,0];
  parts.band(.76,.075,.033,'scale',c);
  parts.band(.66,.052,.026,'gold',c,[0,Math.PI/2,0]);
  parts.band(.73,.064,.03,'scale',c,[Math.PI/2,0,0]);
  parts.band(.65,.043,.023,'silver',c,[.38,0,0]);
  parts.rod([0,-.79,0],[0,1.01,0],.026,'silver');
  parts.rod([-.83,.13,0],[.83,.13,0],.022,'silver');
  parts.ball(c,.1,'light');
  [-1,1].forEach(sign=>{
    parts.collar([sign*.775,.13,0],.07,.11,'bronze',[1,0,0]);
    parts.collar([0,.13+sign*.72,0],.063,.09,'bronze');
    parts.collar([0,.13+sign*.88,0],.043,.07,'gold');
    parts.ball([sign*.848,.13,0],.035,'silver');
  });
  parts.turned([[.09,0],[.09,.035],[.06,.06],[.048,.15],[.065,.19],[.065,.23]],'bronze',[0,-.93,0]);
  parts.pedestal(-1.0,.4);
}

function orrery(parts) {
  parts.ball([0,.08,0],.205,'light');
  for(const h of [-.075,.075])parts.ring(Math.sqrt(.205**2-h**2),.004,'gold',[0,.08+h,0],[Math.PI/2,0,0]);
  const radii=[.46,.74,.99],angles=[2.4,.7,4.9];
  radii.forEach((r,i)=>{
    parts.ring(r,.012,'bronze',[0,0,0],[Math.PI/2,0,0]);
    const x=Math.cos(angles[i])*r,z=Math.sin(angles[i])*r;
    parts.rod([0,-.25-i*.07,0],[x,-.25-i*.07,z],.022,'gold');
    parts.rod([x,-.25-i*.07,z],[x,.08,z],.014,'silver');
    parts.collar([x,-.25-i*.07,z],.035,.065,'bronze');
    parts.ball([x,.115,z],.075+i*.022,i===1?'blue':i===2?'light':'silver');
    parts.gear(.17+i*.04,18+i*4,[0,-.25-i*.07,0]);
    parts.collar([0,-.25-i*.07,0],.075,.045,'dark');
  });
  parts.rod([0,-.73,0],[0,.08,0],.041,'silver');
  parts.turned([[.09,0],[.105,.03],[.105,.06],[.08,.085],[.058,.17],[.075,.21]],'bronze',[0,-.84,0]);
  parts.pedestal(-.94,.37);
  parts.rod([.18,-.78,0],[.38,-.78,0],.025,'silver');
  parts.rod([.38,-.78,0],[.38,-.67,.13],.023,'bronze');
  parts.collar([.38,-.67,.13],.045,.09,'wood',[0,0,1]);
}

function astrolabe(parts) {
  parts.add(new THREE.CylinderGeometry(.765,.765,.075,96),'bronze',[0,0,0],[Math.PI/2,0,0]);
  const face=new THREE.CircleGeometry(.696,96);parts.add(face,'enamel',[0,0,.044]);
  parts.band(.762,.091,.032,'scale',[0,0,.055]);
  parts.ring(.702,.013,'gold',[0,0,.08]);parts.ring(.812,.008,'gold',[0,0,.05]);
  parts.ring(.45,.009,'gold',[-.12,-.12,.088]);parts.ring(.565,.01,'gold',[.13,.11,.091]);
  for(const [x,y]of [[-.25,.34],[.32,.22],[.25,-.4]]){
    parts.rod([0,0,.105],[x,y,.105],.009,'bronze');parts.ball([x,y,.108],.018,'light');
  }
  const needle=new THREE.Shape();needle.moveTo(-.69,0);needle.lineTo(-.1,-.028);needle.lineTo(.1,-.027);needle.lineTo(.69,0);needle.lineTo(.1,.027);needle.lineTo(-.1,.028);needle.closePath();
  parts.add(new THREE.ExtrudeGeometry(needle,{depth:.018,steps:1,bevelEnabled:true,bevelSize:.005,bevelThickness:.004,bevelSegments:2}),'silver',[0,0,.132],[0,0,.72]);
  for(const sign of [-1,1])parts.box([.04,.083,.055],'dark',[Math.cos(.72)*.56*sign,Math.sin(.72)*.56*sign,.17],[0,0,.72]);
  parts.collar([0,0,.173],.089,.048,'bronze',[0,0,1]);parts.collar([0,0,.208],.054,.033,'gold',[0,0,1]);
  parts.ball([0,0,.233],.023,'blue');
  for(let i=0;i<12;i++){const a=i*Math.PI/6;parts.rod([Math.cos(a)*.077,Math.sin(a)*.077,.2],[Math.cos(a)*.088,Math.sin(a)*.088,.2],.005,'silver');}
  parts.rod([-.13,.79,0],[0,.98,0],.031,'bronze');parts.rod([.13,.79,0],[0,.98,0],.031,'bronze');
  parts.ring(.105,.022,'gold',[0,.99,0]);parts.ring(.1,.012,'bronze',[0,.99,-.025]);
  for(const sign of [-1,1])parts.ball([sign*.102,.831,.047],.022,'silver');
}

function atlas(parts) {
  const sheet=new THREE.PlaneGeometry(1.35,1.45,40,12),p=sheet.attributes.position;
  const height=(x,y)=>.085*Math.cos(x*3.8)+Math.sin(y*6+x*3)*.006;
  for(let i=0;i<p.count;i++)p.setZ(i,height(p.getX(i),p.getY(i)));
  sheet.computeVertexNormals();parts.add(sheet,'chart');
  const back=sheet.clone();const bp=back.attributes.position;for(let i=0;i<bp.count;i++)bp.setZ(i,bp.getZ(i)-.012);parts.add(back,'paper');
  [-.72,.72].forEach(x=>{
    parts.add(new THREE.CylinderGeometry(.087,.087,1.59,32),'paper',[x,0,0]);
    parts.add(new THREE.CylinderGeometry(.052,.052,1.74,24),'wood',[x,0,0]);
    for(const sign of [-1,1]){
      parts.collar([x,sign*.808,0],.096,.055,'bronze');
      parts.turned([[0,0],[.074,0],[.074,.025],[.048,.044],[.048,.068],[0,.076]],'gold',[x,sign*.834,0],[sign<0?Math.PI:0,0,0]);
    }
  });
  for(const side of [-1,1]){
    const y=side*.714;
    const curve=[];for(let i=0;i<=30;i++){const x=-.66+i/30*1.32;curve.push(new THREE.Vector3(x,y,height(x,y)+.004));}
    parts.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve),40,.0035,6,false),'paper');
  }
}

export function createAstralArtifact(symbol='folder', {accent=''}={}) {
  const parts = new Parts();
  const functional=buildFunctionalArtifact(parts,symbol);
  if(!functional) {
    if(['cluster','orion','lyra'].includes(symbol)) constellation(parts,symbol);
    else if(symbol==='armillary') armillary(parts);
    else if(symbol==='orrery') orrery(parts);
    else if(symbol==='astrolabe') astrolabe(parts);
    else if(symbol==='atlas') atlas(parts);
    else {
      // A visibly empty socket and a plus denote an asset still to be supplied.
      for(let i=0;i<4;i++) {
        const a=i*Math.PI/2,x=Math.cos(a)*.65,y=Math.sin(a)*.65;
        parts.ring(.16,.025,'bronze',[x,y,0],[0,0,a],Math.PI*.65);
      }
      parts.rod([-.22,0,.1],[.22,0,.1],.04,'light');parts.rod([0,-.22,.1],[0,.22,.1],.04,'light');
    }
  }
  const {group,palette}=parts.finish(folderAccent(accent));
  const basePitch=symbol==='orrery'?.4:symbol==='folder'?-.16:-.1;
  const model=new THREE.Group();model.add(group);model.rotation.set(basePitch,-.3,.025);
  model.name='sculpture-'+symbol;model.userData.symbol=symbol;
  return {
    group:model,
    setOpacity(alpha) {Object.values(palette).forEach(material=>{material.opacity=alpha;material.depthWrite=alpha>.98;});},
    setTilt(x,y) {model.rotation.x=basePitch+x;model.rotation.y=-.3+y;},
    dispose() {group.children.forEach(mesh=>mesh.geometry.dispose());Object.values(palette).forEach(material=>material.dispose());},
  };
}

export function installArtifactLighting(scene,renderer) {
  renderer.shadowMap.enabled=false;
  const hemisphere=new THREE.HemisphereLight('#d9e8f5','#171515',.42);scene.add(hemisphere);
  const lights=[];
  for(const [color,intensity,position]of [['#fff0d7',2.65,[-28,40,48]],['#a9c9df',.6,[32,8,20]],['#dfebf5',2.0,[16,24,-36]]]) {
    const light=new THREE.DirectionalLight(color,intensity);light.position.fromArray(position);scene.add(light);lights.push(light);
  }
  const room=new THREE.Scene();room.background=new THREE.Color('#111823');const panels=[];
  for(const [position,scale,color]of [[[-4,5,4],[4,7,1],'#fff3df'],[[5,2,1],[1.5,6,1],'#a1c2dc'],[[0,4,-5],[5,1.3,1],'#dbeaf8']]) {
    const material=new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide});
    const panel=new THREE.Mesh(new THREE.PlaneGeometry(1,1),material);panel.position.fromArray(position);panel.scale.fromArray(scale);panel.lookAt(0,0,0);room.add(panel);panels.push(panel);
  }
  const generator=new THREE.PMREMGenerator(renderer),environment=generator.fromScene(room,.025,.1,90);
  scene.environment=environment.texture;generator.dispose();panels.forEach(panel=>{panel.geometry.dispose();panel.material.dispose();});
  return {dispose(){environment.dispose();scene.environment=null;scene.remove(hemisphere,...lights);}};
}

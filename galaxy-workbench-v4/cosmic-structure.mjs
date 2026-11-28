import {createAstralArtifact} from './astral-artifacts.mjs';
import * as THREE from './vendor/three/three.module.js';
import {buildGalaxyDensity,buildSpiralStars} from './galaxy-density.mjs';
import {createVolumeOptics,createStellarField} from './galaxy-volume.mjs';

const gaussian=random=>Math.sqrt(-2*Math.log(Math.max(.00001,random())))*Math.cos(random()*Math.PI*2);
const linear=Array.from({length:256},(_,v)=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);

export function createCosmicVolume(random,resolution,compact=false){
  const group=new THREE.Group();group.name='spatial-stellar-density-and-absorbing-dust';
  let disposed=false,loaded=false,worker=null,workerTimer=0,currentResolution=resolution;
  const initial=buildGalaxyDensity({dimensions:[32,16,32]});
  const optics=createVolumeOptics(group,initial,{compact}),fields=[];
  const addField=(name,pos,col,size,alpha)=>{
    const field=createStellarField(pos,col,size,alpha,currentResolution,optics);
    field.name=name;fields.push(field);group.add(field);return field;
  };
  function population(count,kind){
    const pos=[],col=[],size=[],alpha=[];
    const warm=new THREE.Color('#efd4ae'),neutral=new THREE.Color('#bacbdc');
    for(let i=0;i<count;i++){
      let x,y,z;
      if(kind==='bulge'){
        const spread=Math.pow(random(),.65)*5.6;
        x=gaussian(random)*spread*.8;y=gaussian(random)*spread*.43;z=gaussian(random)*spread*.72;
      }else if(kind==='thick-disc'){
        const radius=Math.min(31,-Math.log(Math.max(.0001,random()))*8.2),a=random()*Math.PI*2;
        x=Math.cos(a)*radius;z=Math.sin(a)*radius;y=gaussian(random)*1.15;
      }else{
        const radius=8+random()**.65*34,a=random()*Math.PI*2,v=random()*2-1,h=Math.sqrt(1-v*v);
        x=radius*h*Math.cos(a);z=radius*h*Math.sin(a);y=radius*v*.65;
      }
      pos.push(x,y,z);
      const c=warm.clone().lerp(neutral,kind==='bulge'?random()*.22:.42+random()*.5);
      col.push(c.r,c.g,c.b);size.push(.016+random()**10*.13);
      alpha.push(kind==='halo'?.08+random()*.12:.09+random()*.25);
    }
    addField(kind,pos,col,size,alpha);
  }
  population(compact?5000:12500,'bulge');population(compact?4000:11000,'thick-disc');population(compact?1500:4000,'halo');
  let finishReady;
  const ready=new Promise(resolve=>{finishReady=resolve;});
  const info=source=>({points:fields.reduce((s,f)=>s+f.geometry.attributes.position.count,0),volumeDimensions:group.userData.volumeDimensions||[64,32,64],
    source,components:['bulge','thin-disc','spiral-arms','thick-disc','halo','volumetric-dust-absorption']});
  function complete(reference,source){
    if(disposed)return;
    const seed=Math.floor(random()*4294967296);
    function apply(volume,stars,quality){
      if(disposed||loaded)return;clearTimeout(workerTimer);
      optics.replace(volume);
      addField('spatial-spiral-arm-stars',stars.positions,stars.colors,stars.sizes,stars.alphas);
      loaded=true;group.userData.volumeDimensions=volume.dimensions;group.userData.volumeBytes=volume.data.byteLength;
      group.userData.source=source;group.userData.quality=quality;finishReady({...info(source),quality});
    }
    function fallback(message){
      if(disposed||loaded)return;clearTimeout(workerTimer);worker?.terminate();worker=null;
      group.userData.workerError=message;
      try{apply(buildGalaxyDensity({dimensions:[64,32,64],reference}),buildSpiralStars({reference,count:22000,seed}),'fallback');}
      catch(error){loaded=true;finishReady({...info('procedural'),quality:'initial',referenceError:error.message});}
    }
    try{
      const entry=new URL(import.meta.resolve('./galaxy-worker.mjs'));
      entry.searchParams.set('density',import.meta.resolve('./galaxy-density.mjs'));
      worker=new Worker(entry,{type:'module'});
      worker.onmessage=event=>{
        if(event.data.error){fallback(event.data.error);return;}
        worker?.terminate();worker=null;apply(event.data.volume,event.data.stars,'worker');
      };
      worker.onerror=event=>{event.preventDefault();fallback(event.message||'Worker unavailable');};
      workerTimer=setTimeout(()=>fallback('Density generation timed out'),15000);
      worker.postMessage({dimensions:compact?[128,48,128]:[256,64,224],reference,count:compact?28000:88000,seed});
    }catch(error){fallback(error.message);}
  }
  new THREE.TextureLoader().load('./assets/cosmos/m101-optical.jpg',texture=>{
    if(disposed){texture.dispose();return;}
    try{
      const image=texture.image,canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
      const reference={data:context.getImageData(0,0,canvas.width,canvas.height).data,width:canvas.width,height:canvas.height};
      complete(reference,'m101-morphology-guided');
    }catch{complete(null,'procedural');}
    finally{texture.dispose();}
  },undefined,()=>complete(null,'procedural'));
  return {group,ready,
    setResolution(value){currentResolution=value;for(const f of fields)f.material.uniforms.resolution.value=value;},
    setDust(enabled){optics.setDust(enabled);},
    dispose(){
      if(disposed)return;disposed=true;clearTimeout(workerTimer);worker?.terminate();worker=null;
      for(const field of fields){field.geometry.dispose();field.material.dispose();group.remove(field);}
      optics.dispose();if(!loaded)finishReady({cancelled:true,points:0});
    },
  };
}

export function createStellarMarkers() {
  const image=document.createElement('canvas');image.width=image.height=128;
  const context=image.getContext('2d');
  const halo=context.createRadialGradient(64,64,0,64,64,64);
  halo.addColorStop(0,'rgba(236,224,195,.2)');halo.addColorStop(.3,'rgba(203,217,239,.045)');halo.addColorStop(1,'rgba(203,217,239,0)');
  context.fillStyle=halo;context.fillRect(0,0,128,128);
  const texture=new THREE.CanvasTexture(image);
  const ringGeometry=new THREE.RingGeometry(1.29,1.3,80);
  return button => {
    const symbol=button.querySelector('[data-symbol]')?.dataset.symbol || 'cluster';
    const accent=button.dataset.accent||'';
    const artifact=createAstralArtifact(symbol,{accent});
    const group=new THREE.Group();group.add(artifact.group);
    const material=new THREE.SpriteMaterial({map:texture,color:'#e7edf2',transparent:true,
      blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false});
    material.emissive=material.color;
    const haloSprite=new THREE.Sprite(material);haloSprite.scale.setScalar(3.8);haloSprite.position.z=-.5;haloSprite.renderOrder=9;group.add(haloSprite);
    const orbitMaterial=new THREE.MeshBasicMaterial({color:'#d5c6a6',transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});
    const ring=new THREE.Mesh(ringGeometry,orbitMaterial);ring.renderOrder=16;group.add(ring);
    button.dataset.sculpted=symbol;
    let tiltX=0,tiltY=0;
    return {group,material,orbitMaterial,ring,symbol,accent,color:'#e7edf2',offsetX:0,offsetY:0,sculpture:true,
      setAppearance(alpha,hovered,focus,cameraX,cameraY,reduced) {
        artifact.setOpacity(alpha);material.opacity=alpha*(focus?.7:.35);
        const ease=reduced?1:.12;
        tiltX+=(cameraY*.035-tiltX)*ease;tiltY+=(cameraX*.07+(hovered?.12:0)-tiltY)*ease;
        artifact.setTilt(tiltX,tiltY);
      },
      dispose(){artifact.dispose();material.dispose();orbitMaterial.dispose();},
    };
  };
}

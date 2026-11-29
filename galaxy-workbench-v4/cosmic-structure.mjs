import {createCelestialArtifact} from './celestial-model.mjs';
import {isCelestialArtifact} from './celestial-kinds.mjs';
import {createAstralArtifact} from './astral-artifacts.mjs';
import * as THREE from './vendor/three/three.module.js';
import {buildGalaxyDust,buildSpiralStars} from './galaxy-density.mjs';
import {createVolumeOptics,createStellarField} from './galaxy-volume.mjs';

const gaussian=random=>Math.sqrt(-2*Math.log(Math.max(.00001,random())))*Math.cos(random()*Math.PI*2);
const linear=Array.from({length:256},(_,v)=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);

export function createCosmicVolume(random,resolution,compact=false){
  const group=new THREE.Group();group.name='spatial-particle-galaxy';group.userData.renderMode='particle-cloud';
  let disposed=false,loaded=false,worker=null,workerTimer=0,currentResolution=resolution;
  const initial=buildGalaxyDust({dimensions:[32,16,32]});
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
        x=gaussian(random)*3.2;y=gaussian(random)*1.45;z=gaussian(random)*2.8;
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
      alpha.push(kind==='halo'?.06+random()*.1:.045+random()*.13);
    }
    addField(kind,pos,col,size,alpha);
  }
  population(compact?5000:12500,'bulge');population(compact?4000:11000,'thick-disc');population(compact?1500:4000,'halo');
  let finishReady;
  const ready=new Promise(resolve=>{finishReady=resolve;});
  const info=source=>({points:fields.reduce((s,f)=>s+f.geometry.attributes.position.count,0),volumeDimensions:group.userData.volumeDimensions||[64,16,64],
    source,renderMode:'particle-cloud',components:['bulge','thin-disc','spiral-arms','thick-disc','halo','volumetric-dust-absorption']});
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
      try{apply(buildGalaxyDust({dimensions:[64,16,64],reference}),buildSpiralStars({reference,count:22000,seed}),'fallback');}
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
      // Dust occupies only ~15 of 64 Y rows (range about [-1.9, 1.9] of [-8, 8]);
      // halving Y halves the texture (3.5 MiB -> 1.75 MiB) and the Worker
      // compute, at the cost of coarser Y sampling of a smooth thin band.
      worker.postMessage({dimensions:compact?[128,32,128]:[256,32,224],reference,count:compact?110000:360000,seed});
    }catch(error){fallback(error.message);}
  }
  new THREE.TextureLoader().load('./assets/cosmos/m101-optical.jpg',texture=>{
    if(disposed){texture.dispose();return;}
    try{
      const image=texture.image,canvas=document.createElement('canvas');
      // The photo only guides x/z morphology via per-pixel lookup; a 320px
      // downscale keeps the shape while avoiding a 5.1 MB RGBA readback.
      const scale=Math.min(1,320/image.width);
      canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
      const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0,canvas.width,canvas.height);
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

export function createStellarMarker(button, { detail, start, geometryCache }) {
  const symbol = button.dataset.artifact || "cluster";
  const accent = button.dataset.accent || "#c4cedd";
  const celestial = isCelestialArtifact(symbol);
  const artifact = celestial ? createCelestialArtifact(symbol, { accent, detail, geometryCache }) : createAstralArtifact(symbol, { accent });
  const group = new THREE.Group();
  group.add(artifact.group);
  button.dataset.sculpted = symbol;
  button.dataset.sculptedDetail = detail ? "near" : "far";
  let tiltX = 0, tiltY = 0;
  return {
    group, symbol, accent, detail, celestial, offsetX: 0, offsetY: 0,
    sharedSolids: artifact.sharedSolids ?? [],
    points: artifact.group.userData.points || 0,
    setAppearance({ alpha, hovered, focus, cameraX, cameraY, moving, time, now, pixelRatio, frameStep }) {
      const easing = moving ? 1 - .83 ** frameStep : 1;
      tiltX += (cameraY * .09 - tiltX) * easing;
      tiltY += (cameraX * .17 + (hovered && moving ? .22 : 0) - tiltY) * easing;
      if (celestial) {
        const settle = moving ? Math.max(0, 1 - (now - start) / 510) ** 2 : 0;
        artifact.pose({
          yaw: -.14 + tiltY, pitch: tiltX, time, opacity: alpha, pixelRatio,
          focus: Number(focus) + Number(hovered) * .4, spread: settle * .62, still: !moving,
        });
      } else {
        artifact.setOpacity(alpha);
        artifact.setTilt(tiltX, tiltY);
      }
    },
    dispose: () => artifact.dispose(),
  };
}

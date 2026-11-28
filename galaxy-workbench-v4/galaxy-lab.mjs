import * as THREE from './vendor/three/three.module.js';
import {createCosmicVolume} from './cosmic-structure.mjs';
const canvas=document.querySelector('canvas'),scene=new THREE.Scene();
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;renderer.setClearColor('#020306');
const camera=new THREE.PerspectiveCamera(40,1,.1,200);camera.position.set(0,22,66);camera.lookAt(0,0,-1);
let state=76141;const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
const cosmos=createCosmicVolume(random,1000,innerWidth<600);scene.add(cosmos.group);
const views={'oblique':.28,'face-on':1.27,'edge-on':-.32,'back':-1.87};
let pitch=.28,yaw=0,distance=66,dust=true,drag=null,frame=0,disposed=false;
cosmos.group.rotation.set(pitch,0,-.2);
function draw(){
  frame=0;if(disposed)return;
  const rect=canvas.getBoundingClientRect();renderer.setSize(rect.width,rect.height,false);camera.aspect=rect.width/rect.height;camera.position.set(0,distance/3,distance);camera.lookAt(0,0,-1);camera.updateProjectionMatrix();
  cosmos.group.scale.setScalar(Math.min(1,rect.width/(rect.height*1.12)));
  cosmos.group.rotation.set(pitch,yaw,-.2);cosmos.setResolution(rect.height*renderer.getPixelRatio()*1.5);
  renderer.render(scene,camera);canvas.dataset.frames=String(Number(canvas.dataset.frames||0)+1);document.body.dataset.ready='true';
}
function request(){if(!frame&&!disposed)frame=requestAnimationFrame(draw);}
const observer=new ResizeObserver(request);observer.observe(canvas);
cosmos.ready.then(info=>{if(disposed)return;document.body.dataset.structure='complete';canvas.dataset.stars=String(info.points);canvas.dataset.volume=String(cosmos.group.userData.volumeDimensions||'legacy');canvas.dataset.quality=String(cosmos.group.userData.quality||'legacy');canvas.dataset.source=String(info.source||'unknown');request();});
for(const button of document.querySelectorAll('[data-view]'))button.addEventListener('click',()=>{
  pitch=views[button.dataset.view];yaw=0;document.body.dataset.view=button.dataset.view;
  for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b===button));request();
});
document.querySelector('#dust').addEventListener('click',e=>{dust=!dust;cosmos.setDust?.(dust);e.currentTarget.setAttribute('aria-pressed',String(dust));document.body.dataset.dust=String(dust);request();});
document.querySelector('#reset').addEventListener('click',()=>{pitch=.28;yaw=0;distance=66;document.querySelector('[data-view="oblique"]').click();});
canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,y:e.clientY,pitch,yaw,id:e.pointerId};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;yaw=drag.yaw+(e.clientX-drag.x)*.006;pitch=Math.max(-2.1,Math.min(1.8,drag.pitch+(e.clientY-drag.y)*.004));request();});
for(const type of ['pointerup','pointercancel'])canvas.addEventListener(type,()=>{drag=null;});
canvas.addEventListener('wheel',e=>{e.preventDefault();distance=Math.max(44,Math.min(95,distance+e.deltaY*.035));request();},{passive:false});
window.addEventListener('pageshow',event=>{if(event.persisted)request();});
window.addEventListener('pagehide',event=>{if(event.persisted){cancelAnimationFrame(frame);frame=0;return;}disposed=true;cancelAnimationFrame(frame);observer.disconnect();cosmos.dispose?.();renderer.dispose();});
draw();

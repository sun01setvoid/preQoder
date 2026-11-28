import * as THREE from './vendor/three/three.module.js';
import {createAstralArtifact,installArtifactLighting} from './astral-artifacts.mjs';
import {iconMarkup} from './icons.mjs';
import {categories} from './catalog.mjs';

const canvas=document.querySelector('canvas');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.18;renderer.setClearColor(0,0);
const scene=new THREE.Scene(),lighting=installArtifactLighting(scene,renderer);
const camera=new THREE.OrthographicCamera(-5.4,5.4,1.8,-1.8,.1,50);camera.position.set(0,.35,15);camera.lookAt(0,0,0);
const models=['folder','skill','prompt'].map(name=>{const a=createAstralArtifact(name,{accent:'#a8b6ff'});scene.add(a.group);return a;});
let angle=0;
function draw(){
  const rect=canvas.getBoundingClientRect(),compact=rect.width<725;
  const height=compact?9.5:3.6,width=height*rect.width/rect.height;
  models.forEach((model,i)=>model.group.position.set(compact?0:(i-1)*width/3,compact?(1-i)*height/3+.28:.22,0));
  renderer.setSize(rect.width,rect.height,false);camera.left=-width/2;camera.right=width/2;camera.top=height/2;camera.bottom=-height/2;camera.updateProjectionMatrix();
  renderer.render(scene,camera);document.body.dataset.ready='true';
}
const observer=new ResizeObserver(draw);observer.observe(canvas);
document.querySelector('#turn').addEventListener('click',()=>{
  angle=(angle+1)%3;models.forEach(model=>model.setTilt(angle===2?.13:0,[0,.65,1.3][angle]));document.body.dataset.angle=String(angle);draw();
});
document.querySelector('#folders').innerHTML=categories.map(n=>`<div>${iconMarkup('folder',n.color)}<span>${n.label}</span></div>`).join('');
const types=[['archive','技能库','全部资产'],['folder','目录','可含多级分类'],['skill','Skill','流程资产包'],['prompt','Prompt','提示词资产包'],['skill-file','SKILL.md','Skill 主入口'],['prompt-file','prompt.md','Prompt 主入口'],['document','原文','文本与证据'],['source','资料','文档、图像与视频']];
document.querySelector('#assets').innerHTML=types.map(([symbol,label,detail])=>`<div><div class="sample">${iconMarkup(symbol)}</div><strong>${label}</strong><small>${detail}</small></div>`).join('');
for(const button of document.querySelectorAll('[data-size]'))button.addEventListener('click',()=>{
  document.querySelector('.types').style.setProperty('--sample-size',button.dataset.size+'px');
  for(const item of document.querySelectorAll('[data-size]'))item.setAttribute('aria-pressed',String(item===button));
});
document.querySelector('#names').addEventListener('click',event=>{
  const hidden=document.body.classList.toggle('hide-names');event.currentTarget.setAttribute('aria-pressed',String(hidden));event.currentTarget.textContent=hidden?'显示名称':'隐藏名称';
});
window.addEventListener('pagehide',()=>{observer.disconnect();models.forEach(model=>model.dispose());lighting.dispose();renderer.dispose();},{once:true});
draw();

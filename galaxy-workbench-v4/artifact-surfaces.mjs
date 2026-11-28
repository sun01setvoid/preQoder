import * as THREE from './vendor/three/three.module.js';

let surfaces;
function canvasTexture(width,height,paint,color=true) {
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  paint(canvas.getContext('2d'),width,height);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=color?THREE.SRGBColorSpace:THREE.NoColorSpace;
  texture.anisotropy=4;return texture;
}

function createSurfaces() {
  if(surfaces)return surfaces;
  let state=24050131;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const brushing=canvasTexture(256,256,(ctx,w,h)=>{
    const image=ctx.createImageData(w,h);
    for(let y=0;y<h;y++) {
      const line=196+random()*42+Math.sin(y*.7)*9;
      for(let x=0;x<w;x++){
        const value=line+(random()-.5)*7;
        const p=(y*w+x)*4;image.data[p]=image.data[p+1]=image.data[p+2]=value;image.data[p+3]=255;
      }
    }
    ctx.putImageData(image,0,0);
  },false);
  brushing.wrapS=brushing.wrapT=THREE.RepeatWrapping;
  const paper=canvasTexture(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#f3e9d1';ctx.fillRect(0,0,w,h);
    for(let i=0;i<6500;i++){
      ctx.strokeStyle=`rgba(101,75,34,${.012+random()*.024})`;
      const x=random()*w,y=random()*h;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+3+random()*13,y+(random()-.5)*3);ctx.stroke();
    }
  });
  const chart=canvasTexture(512,640,(ctx,w,h)=>{
    ctx.drawImage(paper.image,0,0,w,h);
    ctx.save();ctx.translate(w/2,h*.49);
    ctx.strokeStyle='#957d4c24';ctx.lineWidth=1;
    for(const r of [76,133,191]){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
    for(let i=0;i<12;i++){const a=i*Math.PI/6;ctx.beginPath();ctx.moveTo(Math.cos(a)*42,Math.sin(a)*42);ctx.lineTo(Math.cos(a)*205,Math.sin(a)*205);ctx.stroke();}
    ctx.restore();
    const nodes=[[72,190],[165,255],[257,229],[369,320],[319,457],[189,483],[100,387],[335,150],[418,198]];
    ctx.strokeStyle='#302d25';ctx.lineWidth=3.0;
    for(const [a,b]of [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[2,7],[7,8]]){ctx.beginPath();ctx.moveTo(...nodes[a]);ctx.lineTo(...nodes[b]);ctx.stroke();}
    for(const [i,[x,y]]of nodes.entries()){
      ctx.fillStyle=i%3===0?'#4c3729':'#252a29';ctx.beginPath();ctx.arc(x,y,i%3===0?5:3.5,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle='#423a2c';ctx.font='21px serif';ctx.textAlign='center';ctx.fillText('星 圖',w/2,74);
    ctx.font='11px serif';ctx.fillText('N',w/2,112);ctx.fillText('S',w/2,h-88);
    ctx.strokeStyle='#8c744455';ctx.lineWidth=.8;ctx.strokeRect(35,33,w-70,h-66);
  });
  const starPaper=canvasTexture(512,640,(ctx,w,h)=>{
    ctx.drawImage(paper.image,0,0,w,h);
    ctx.strokeStyle='#3f67703b';ctx.lineWidth=1.4;
    for(const r of [135,200,265]){ctx.beginPath();ctx.arc(w*.87,h*.18,r,-Math.PI*.15,Math.PI*1.15);ctx.stroke();}
    for(let i=0;i<24;i++){
      const a=i/24*Math.PI*2,cx=w*.87,cy=h*.18;
      ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*193,cy+Math.sin(a)*193);ctx.lineTo(cx+Math.cos(a)*201,cy+Math.sin(a)*201);ctx.stroke();
    }
    const points=[[.7,.07],[.78,.14],[.75,.23],[.9,.29],[.83,.37],[.95,.4]];
    ctx.strokeStyle='#3f67704d';ctx.lineWidth=1.5;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x*w,y*h):ctx.moveTo(x*w,y*h));ctx.stroke();
    for(const [x,y]of points){ctx.fillStyle='#3f677052';ctx.beginPath();ctx.arc(x*w,y*h,2,0,Math.PI*2);ctx.fill();}
  });
  const scale=canvasTexture(512,512,(ctx,w,h)=>{
    ctx.fillStyle='#f8f4e9';ctx.fillRect(0,0,w,h);
    ctx.translate(w/2,h/2);ctx.strokeStyle='#4a3826';ctx.lineWidth=1.1;
    for(let i=0;i<120;i++){
      const angle=i/120*Math.PI*2;
      const inner=i%10===0?220:i%5===0?229:237;
      ctx.beginPath();ctx.moveTo(Math.cos(angle)*inner,Math.sin(angle)*inner);ctx.lineTo(Math.cos(angle)*251,Math.sin(angle)*251);ctx.stroke();
    }
    ctx.font='11px Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#493725';
    for(let i=0;i<12;i++){ctx.save();ctx.rotate(i*Math.PI/6);ctx.translate(0,-231);ctx.fillText(String(i*30),0,0);ctx.restore();}
  });
  const dial=canvasTexture(768,768,(ctx,w,h)=>{
    ctx.fillStyle='#233039';ctx.fillRect(0,0,w,h);ctx.translate(w/2,h/2);
    ctx.save();ctx.beginPath();ctx.arc(0,0,350,0,Math.PI*2);ctx.clip();
    ctx.strokeStyle='#89a3a16b';ctx.lineWidth=1.25;
    for(const y of [-.8,-.4,0,.4,.8])for(const radius of [.45,.75,1.1,1.5]){
      ctx.beginPath();ctx.arc(0,y*320,radius*320,0,Math.PI*2);ctx.stroke();
    }
    for(let i=0;i<12;i++){ctx.save();ctx.rotate(i*Math.PI/6);ctx.beginPath();ctx.moveTo(0,-340);ctx.lineTo(0,340);ctx.stroke();ctx.restore();}
    ctx.restore();ctx.strokeStyle='#acb0a28c';ctx.lineWidth=1;
    for(const r of [88,177,267,337]){ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.stroke();}
    for(const [x,y]of [[-.44,.35],[.12,.51],[.47,.12],[.29,-.28],[-.19,-.45],[-.48,-.16]]){
      ctx.fillStyle='#dbc796';ctx.beginPath();ctx.arc(x*540,y*540,2.8,0,Math.PI*2);ctx.fill();
    }
  });
  const wood=canvasTexture(256,512,(ctx,w,h)=>{
    const image=ctx.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const a=Math.sin(x*.29+Math.sin(y*.012)*2.4)*.5+.5;
      const b=Math.sin(x*.92+y*.002)*.5+.5;
      const p=(y*w+x)*4,variation=a*9+b*5+random()*3;
      image.data[p]=80+variation;image.data[p+1]=46+variation*.5;image.data[p+2]=29+variation*.2;image.data[p+3]=255;
    }
    ctx.putImageData(image,0,0);
  });
  surfaces={brushing,paper,starPaper,chart,scale,dial,wood};return surfaces;
}

export function createArtifactMaterials(accent='#c4cedd') {
  const surface=createSurfaces();
  const tagColor=new THREE.Color(accent),hsl={};tagColor.getHSL(hsl);
  tagColor.setHSL(hsl.h,accent==='#c4cedd'?.12:Math.min(.65,hsl.s+.25),.38);
  const pbr=(color,metalness,roughness,extra={})=>new THREE.MeshPhysicalMaterial({color,metalness,roughness,
    envMapIntensity:1.05,transparent:true,...extra});
  const brushed={roughnessMap:surface.brushing,bumpMap:surface.brushing,bumpScale:.00008,anisotropy:.35,anisotropyRotation:Math.PI/2};
  return {
    ivory:pbr('#d9d7c6',.18,.38,{clearcoat:.3,clearcoatRoughness:.23}),
    lining:pbr('#34474e',.06,.71,{bumpMap:surface.paper,bumpScale:.0015}),
    accent:pbr(tagColor,.16,.34,{clearcoat:.85,clearcoatRoughness:.16}),
    bronze:pbr('#aa8d62',.94,.39,{...brushed}),
    gold:pbr('#cdb58a',.93,.27,{...brushed,anisotropy:.24}),
    scale:pbr('#c8aa6b',.91,.34,{map:surface.scale,roughnessMap:surface.brushing,anisotropy:.22}),
    silver:pbr('#bacbd1',.96,.29,{...brushed,anisotropy:.28}),
    dark:pbr('#23323b',.82,.4),
    enamel:pbr('#b8c8cc',.28,.33,{map:surface.dial,clearcoat:.8,clearcoatRoughness:.17}),
    paper:pbr('#f0e8d6',0,.86,{map:surface.paper,bumpMap:surface.paper,bumpScale:.003,side:THREE.DoubleSide}),
    chart:pbr('#f4ead4',0,.9,{map:surface.chart,bumpMap:surface.paper,bumpScale:.003,side:THREE.DoubleSide}),
    wood:pbr('#cfb397',.05,.48,{map:surface.wood,clearcoat:.3,clearcoatRoughness:.32}),
    starPaper:pbr('#eee5cc',0,.86,{map:surface.starPaper,bumpMap:surface.paper,bumpScale:.002,side:THREE.DoubleSide}),
    optic:pbr('#527e96',.11,.17,{clearcoat:1,clearcoatRoughness:.1,emissive:'#23475d',emissiveIntensity:.07}),
    blue:pbr('#8eb7c7',.15,.3,{clearcoat:.85,clearcoatRoughness:.15,emissive:'#315b6f',emissiveIntensity:.12}),
    light:pbr('#ead9af',.17,.31,{clearcoat:.65,clearcoatRoughness:.17,emissive:'#d5a851',emissiveIntensity:.13}),
  };
}

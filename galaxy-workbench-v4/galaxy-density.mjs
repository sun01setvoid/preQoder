// Spatial visual model, inspired by observed disc/bulge/dust structures.
// A photograph may guide x/z morphology. It is never rendered on a surface.
export const galaxyBounds=[34,8,26.5625];
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
const linear=Array.from({length:256},(_,v)=>v<=10?v/3294.6:((v/255+.055)/1.055)**2.4);
function hash(x,y,z){let n=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
export function noise3(x,y,z){
  const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
  const f=t=>t*t*(3-2*t),a=f(x-ix),b=f(y-iy),c=f(z-iz);
  return lerp(lerp(lerp(hash(ix,iy,iz),hash(ix+1,iy,iz),a),lerp(hash(ix,iy+1,iz),hash(ix+1,iy+1,iz),a),b),
    lerp(lerp(hash(ix,iy,iz+1),hash(ix+1,iy,iz+1),a),lerp(hash(ix,iy+1,iz+1),hash(ix+1,iy+1,iz+1),a),b),c);
}

function morphology(x,z,reference){
  const radius=Math.hypot(x,z*1.08),angle=Math.atan2(z,x);
  const arm=Math.exp(-Math.pow(Math.sin(angle*2-radius*.16)*3.2,2));
  const envelope=1-smooth(27,34,radius);
  if(reference){
    const u=clamp(x/68+.49),v=clamp(z/53.125+.51);
    const px=Math.min(reference.width-1,Math.floor(u*reference.width)),py=Math.min(reference.height-1,Math.floor(v*reference.height));
    const at=(py*reference.width+px)*4;
    const rgb=[0,1,2].map(c=>linear[reference.data[at+c]]);
    const l=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;
    const strength=Math.pow(l,.58)*envelope;
    const max=Math.max(.005,...rgb);
    const hue=rgb.map(c=>c/max);
    const warm=clamp((rgb[0]/(rgb[2]+.01)-.9)*.8);
    const dust=(.11+warm*(1-smooth(.1,.5,l)))*strength;
    return {radius,strength,hue,dust,envelope};
  }
  const strength=(.1+arm*.65)*Math.exp(-radius/24)*envelope;
  return {radius,strength,hue:[.52,.7,1],dust:strength*(.12+arm*.25),envelope};
}

export function buildGalaxyDensity({dimensions=[112,56,112],reference=null}={}){
  const [nx,ny,nz]=dimensions;
  if(dimensions.length!==3||!dimensions.every(n=>Number.isInteger(n)&&n>=8&&n<=256))throw new Error('Invalid galaxy volume dimensions');
  if(reference&&(!Number.isInteger(reference.width)||!Number.isInteger(reference.height)||reference.width<1||reference.height<1||reference.data.length!==reference.width*reference.height*4))throw new Error('Invalid reference pixels');
  const data=new Uint8Array(nx*ny*nz*4),columns=[];
  for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const wx=((x+.5)/nx*2-1)*galaxyBounds[0],wz=((z+.5)/nz*2-1)*galaxyBounds[2];
    columns.push({x:wx,z:wz,...morphology(wx,wz,reference)});
  }
  let nonzero=0,absorbing=0;
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const col=columns[z*nx+x],wx=col.x,wz=col.z,wy=((y+.5)/ny*2-1)*galaxyBounds[1],r=col.radius;
    const warp=Math.sin(wx*.12)*Math.cos(wz*.1)*(.08+r*.005);
    const dy=wy-warp,thinHeight=.23+r*.008;
    const cloud=noise3(wx*.56+24,wy*1.4+18,wz*.56+38);
    const fine=noise3(wx*1.35+7,wy*2.8+13,wz*1.35+51);
    const structure=.18+cloud*cloud*1.65+fine**3*.6;
    const thin=col.strength*.085*Math.exp(-.5*(dy/thinHeight)**2)*structure;
    const thick=.01*Math.exp(-r/10.5-Math.abs(dy)/1.25)*col.envelope;
    const bulge=.102*Math.exp(-.5*((wx/4.8)**2+(wy/1.95)**2+(wz/4.1)**2));
    const halo=.0006*Math.exp(-Math.sqrt(wx*wx+wy*wy*2+wz*wz)/14);
    const edge=1-smooth(.84,1,Math.max(Math.abs(wx)/34,Math.abs(wy)/8,Math.abs(wz)/26.5625));
    const emission=col.hue.map((h,i)=>(h*thin+[1,.79,.58][i]*(thick+bulge)+[.57,.68,.82][i]*halo)*edge);
    const dustHeight=.21+r*.005;
    const dust=col.dust*2.25*Math.exp(-.5*((dy-.09)/dustHeight)**2)*(.22+cloud*1.05+fine*.45)*edge;
    const at=((z*ny+y)*nx+x)*4;
    // Square-root encoding preserves faint starlight in an unsigned-byte volume.
    for(let i=0;i<3;i++)data[at+i]=Math.round(Math.sqrt(clamp(emission[i]))*255);
    data[at+3]=Math.round(Math.sqrt(clamp(dust/1.5))*255);
    if(data[at]||data[at+1]||data[at+2])nonzero++;
    if(data[at+3])absorbing++;
  }
  return {data,dimensions:[nx,ny,nz],bounds:[...galaxyBounds],nonzero,absorbing};
}

// Trilinear sampling is also used for density-based placement of discrete stars.
export function sampleGalaxyDensity(volume,point){
  const {data,dimensions:[nx,ny,nz],bounds}=volume;
  if(point.some((v,i)=>Math.abs(v)>bounds[i]))return [0,0,0,0];
  const c=point.map((v,i)=>clamp((v/bounds[i]+1)*.5*volume.dimensions[i]-.5,0,volume.dimensions[i]-1));
  const p=c.map(Math.floor),f=c.map((v,i)=>v-p[i]);
  const result=[0,0,0,0];
  for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++){
    const w=(x?f[0]:1-f[0])*(y?f[1]:1-f[1])*(z?f[2]:1-f[2]);
    const at=((Math.min(nz-1,p[2]+z)*ny+Math.min(ny-1,p[1]+y))*nx+Math.min(nx-1,p[0]+x))*4;
    for(let i=0;i<4;i++)result[i]+=data[at+i]/255*w;
  }
  return result.map((v,i)=>v*v*(i===3?1.5:1));
}


export function buildSpiralStars({reference=null,count=360000,seed=76141}={}) {
  if(!Number.isInteger(count)||count<1||count>600000)throw new Error('Invalid particle count');
  let state=seed>>>0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const gaussian=()=>Math.sqrt(-2*Math.log(Math.max(.00001,random())))*Math.cos(random()*Math.PI*2);
  const positions=new Float32Array(count*3),colors=new Float32Array(count*3),sizes=new Float32Array(count),alphas=new Float32Array(count);
  let total=0;
  for(let attempt=0;total<count&&attempt<count*48;attempt++) {
    if(total%100>=78) {
      const x=gaussian()*3.4,y=gaussian()*1.65,z=gaussian()*3.0;
      positions.set([x,y,z],total*3);colors.set([.96,.78,.55],total*3);
      sizes[total]=.025+random()**5*.065;alphas[total]=.14+random()*.18;
      total++;continue;
    }
    const u=random(),v=random(),x=(u-.49)*68,z=(v-.51)*53.125,radius=Math.hypot(x,z);
    if(radius>34)continue;
    let rgb,brightness;
    if(reference) {
      const at=(Math.min(reference.height-1,Math.floor(v*reference.height))*reference.width+Math.min(reference.width-1,Math.floor(u*reference.width)))*4;
      const raw=[reference.data[at],reference.data[at+1],reference.data[at+2]];
      brightness=(raw[0]*.21+raw[1]*.72+raw[2]*.07)/255;
      if(brightness<.045||random()>brightness**.87*.86)continue;
      const lin=raw.map(c=>linear[c]),peak=Math.max(.01,...lin);
      // The observed image sets density and temperature, not a luminous surface.
      rgb=lin.map((c,i)=>c/peak*.72+[.18,.19,.2][i]);
    } else {
      const arm=Math.exp(-Math.pow(Math.sin(Math.atan2(z,x)*2-radius*.16)*3.2,2));
      brightness=(.07+arm*.7)*Math.exp(-radius/24);
      if(random()>brightness)continue;
      rgb=[.54,.69,.88];
    }
    const clump=noise3(x*.8,0,z*.8);
    const warp=Math.sin(x*.12)*Math.cos(z*.1)*(.1+radius*.006);
    const height=gaussian()*(.21+radius*.012)*(1.15-clump*.35)+warp;
    const rare=random(),luminous=rare>.986;
    positions.set([x,height,z],total*3);
    const warm=random();
    colors.set(rgb.map((c,i)=>c*(.88+warm*.12)+[.08,.035,0][i]*warm),total*3);
    sizes[total]=luminous?.11+random()**3*.23:.018+random()**3*.045;
    alphas[total]=luminous?.38+random()*.42:.15+brightness*.28+random()*.05;
    total++;
  }
  return {positions:positions.slice(0,total*3),colors:colors.slice(0,total*3),sizes:sizes.slice(0,total),alphas:alphas.slice(0,total)};
}

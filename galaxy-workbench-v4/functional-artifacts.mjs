import * as THREE from './vendor/three/three.module.js';

// Small physical objects share the same scale, edge treatment and fittings.
// The silhouette carries the meaning; the fittings are visible on close inspection.
function outline(points){const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return s;}
function solid(p,shape,depth,mat,pos=[0,0,0],rot=[0,0,0],bevel=.022){
  const g=new THREE.ExtrudeGeometry(shape,{depth,steps:1,curveSegments:24,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3});
  if(mat==='starPaper'){
    g.computeBoundingBox();const b=g.boundingBox,pos=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<pos.count;i++)uv.setXY(i,(pos.getX(i)-b.min.x)/(b.max.x-b.min.x),(pos.getY(i)-b.min.y)/(b.max.y-b.min.y));
  }
  g.translate(0,0,-depth/2);p.add(g,mat,pos,rot.length===3?rot:[0,0,0]);
}
function roundedShape(w,h,r){
  const s=new THREE.Shape(),x=-w/2,y=-h/2;
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);s.closePath();return s;
}
function panel(p,w,h,d,mat,pos=[0,0,0],rot=[0,0,0],r=.05){solid(p,roundedShape(w,h,r),d,mat,pos,rot,Math.min(.016,d*.2));}
function tube(p,points,r=.02,mat='gold'){
  p.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(v=>new THREE.Vector3(...v))),32,r,8,false),mat);
}
function triangle(p,points,mat,pos=[0,0,0],rot=[0,0,0],depth=.025){solid(p,outline(points),depth,mat,pos,rot,.006);}

function star(p,r,position,material='light'){
  const points=Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,d=i%2?r*.43:r;return [Math.cos(a)*d,Math.sin(a)*d];});
  solid(p,outline(points),.014,material,position,[],.003);
}

function celestialSeal(p,cx,cy,z,r,tilt=0){
  const axis=[0,-Math.sin(tilt),Math.cos(tilt)];
  const point=(x,y,d=0)=>[cx+x,cy+y*Math.cos(tilt),z+y*Math.sin(tilt)+d];
  p.collar(point(0,0),r,.024,'lining',axis);
  p.ring(r,.012,'gold',point(0,0,.017),[tilt,0,0]);
  p.ring(r*.77,.006,'bronze',point(0,0,.024),[tilt,0,0]);
  // An engraved seven-star path and a calibrated meridian belong to the cover.
  const nodes=[[-.63,.35],[-.36,.12],[-.12,.16],[.1,-.12],[.58,-.05],[.48,-.5],[.02,-.53]];
  for(const [a,b]of [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]])p.rod(point(...nodes[a].map(v=>v*r),.03),point(...nodes[b].map(v=>v*r),.03),r*.022,'silver');
  nodes.forEach(([x,y],i)=>p.ball(point(x*r,y*r,.031),r*(i===0?.058:.035),i===0?'optic':'light'));
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6;p.rod(point(Math.cos(a)*r*.85,Math.sin(a)*r*.85,.027),point(Math.cos(a)*r*.96,Math.sin(a)*r*.96,.027),r*.015,'gold');
  }
}

function folder(p){
  const back=outline([[-.89,-.6],[.89,-.6],[.89,.47],[-.06,.47],[-.27,.7],[-.89,.7]]);
  solid(p,back,.07,'bronze',[0,0,-.2]);
  const lining=outline([[-.83,-.55],[.83,-.55],[.83,.42],[-.1,.42],[-.3,.64],[-.83,.64]]);
  solid(p,lining,.025,'lining',[0,0,-.15],[],.012);
  // Paper leaves sit inside the pouch, below the tab and above the front cover.
  for(const [i,x]of [[0,-.035],[1,.03],[2,-.015]]){
    panel(p,1.5,1.02,.022,i===2?'starPaper':'paper',[x,-.025+i*.035,-.055+i*.075],[.012,0,(i-1)*.022],.025);
    p.rod([-.57,.335+i*.035,-.03+i*.075],[.57,.335+i*.035,-.03+i*.075],.006,'paper');
  }
  // Accordion side walls actually join the rear, floor and tilted front shell.
  for(const side of [-1,1]){
    const wall=outline([[-.18,-.58],[.365,-.58],[.24,.25],[.04,.16],[-.18,.43]]);
    solid(p,wall,.025,'lining',[side*.84,0,0],[0,-Math.PI/2,0],.009);
  }
  panel(p,1.72,.06,.53,'lining',[0,-.57,.065],[],.015);
  // The front is an actual shallow shell with a recessed leather face.
  panel(p,1.8,.86,.066,'gold',[0,-.17,.3],[-.15,0,0],.055);
  panel(p,1.68,.74,.027,'ivory',[0,-.17,.35],[-.15,0,0],.045);
  celestialSeal(p,-.39,-.14,.38,.244,-.15);
  p.rod([-.8,-.6,.35],[.8,-.6,.35],.026,'bronze');
  panel(p,.52,.2,.027,'bronze',[.42,-.12,.373],[-.15,0,0],.025);
  panel(p,.44,.14,.018,'accent',[.42,-.12,.395],[-.15,0,0],.015);
  for(const x of [-.74,.74]){
    p.collar([x,-.43,.408],.022,.016,'silver',[0,0,1]);
    p.rod([x-.01,-.43,.419],[x+.01,-.43,.419],.003,'dark');
  }
}

function moduleTile(p,x,y,z,s=.43){
  panel(p,s,s,.13,'bronze',[x,y,z],[],.055);
  panel(p,s-.075,s-.075,.025,'lining',[x,y,z+.087],[],.035);
  // A mounted optical core, not a blank interface tile: an observatory mechanism.
  p.ring(s*.31,s*.022,'gold',[x,y,z+.112]);
  p.rod([x,y-s*.29,z+.12],[x,y+s*.29,z+.12],s*.014,'silver');
  p.ball([x,y,z+.13],s*.172,'optic');
  p.ring(s*.233,s*.014,'silver',[x,y,z+.13],[.5,.28,-.2]);
  for(const sign of [-1,1])p.collar([x+sign*s*.3,y,z+.117],s*.038,s*.06,'gold',[1,0,0]);
  for(const dx of [-1,1])p.collar([x+dx*(s*.32),y-s*.32,z+.11],.013,.012,'silver',[0,0,1]);
}
function workflow(p,s=1,z=0){
  const point=(x,y,zz=z)=>[x*s,y*s,zz];
  // Broad rectangular modules and right-angle connections read at small sizes.
  tube(p,[point(-.58,.44),point(.16,.44),point(.43,.3),point(.43,-.36),point(.05,-.42),point(-.53,-.42)],.033*s,'bronze');
  for(const [x,y]of [[-.58,.44],[.43,.44],[-.53,-.42]])moduleTile(p,x*s,y*s,z,.47*s);
  triangle(p,[[-.08,-.055],[.08,0],[-.08,.055]],'gold',point(-.08,.44,z+.05),[],.035*s);
  triangle(p,[[-.08,-.055],[.08,0],[-.08,.055]],'gold',point(-.09,-.42,z+.05),[0,0,Math.PI],.035*s);
}

function quotation(p,s=1,z=0,ox=0,oy=0){
  for(const x of [-.24,.12]){
    const mark=outline([[-.11,.12],[.09,.12],[.09,-.08],[-.015,-.22],[-.12,-.22],[-.04,-.06],[-.11,-.06]]);
    const geometry=new THREE.ExtrudeGeometry(mark,{depth:.032,steps:1,bevelEnabled:true,bevelSize:.012,bevelThickness:.01,bevelSegments:3});
    geometry.scale(s,s,s);p.add(geometry,'bronze',[ox+x*s,oy,z]);
  }
}
function prompt(p){
  // A quoted instruction card, with a paper face and a visibly editable field.
  const body=outline([[-.69,-.59],[-.5,-.59],[-.5,-.83],[-.18,-.59],[.69,-.59],[.69,.73],[-.69,.73]]);
  solid(p,body,.09,'bronze',[0,0,-.055],[],.04);
  const face=outline([[-.63,-.53],[-.45,-.53],[-.45,-.7],[-.2,-.53],[.63,-.53],[.63,.67],[-.63,.67]]);
  solid(p,face,.038,'starPaper',[0,0,.025],[],.022);
  // Bound like a small celestial chart: a real spine, collars and a star seal.
  p.turned([[0,0],[.043,0],[.043,1.43],[0,1.43]],'wood',[-.715,-.65,-.045]);
  for(const y of [-.65,.78])p.collar([-.715,y,-.045],.057,.052,'gold');
  p.ring(.11,.009,'bronze',[.405,.44,.076]);
  star(p,.067,[.405,.44,.083],'gold');
  quotation(p,1,.079,-.04,.32);
  for(const [y,end]of [[-.07,.42],[-.22,.2]])p.rod([-.43,y,.084],[end,y,.084],.017,'bronze');
  panel(p,.85,.16,.016,'lining',[0,-.4,.082],[],.018);
  p.rod([-.33,-.44,.101],[-.33,-.36,.101],.01,'silver');
}

function page(p,symbol){
  const shape=outline([[-.57,-.79],[.57,-.79],[.57,.43],[.23,.8],[-.57,.8]]);
  solid(p,shape,.055,symbol==='prompt-file'?'starPaper':'paper',[0,0,0],[],.025);
  // The folded corner has a thick edge, a recess and a fully supported hinge.
  triangle(p,[[.23,.8],[.23,.43],[.57,.43]],'ivory',[0,0,.075],[],.04);
  p.rod([.23,.43,.107],[.57,.43,.107],.008,'bronze');
  if(symbol==='skill-file'){
    panel(p,.89,.82,.019,'lining',[0,-.02,.067],[],.05);
    workflow(p,.54,.11);
  }else if(symbol==='prompt-file'){
    quotation(p,.85,.09,-.02,.13);
    for(const y of [-.24,-.39])p.rod([-.33,y,.09],[.31,y,.09],.014,'bronze');
  }else for(const [y,len]of [[.28,.25],[.01,.33],[-.25,.33],[-.5,.19]])p.rod([-.33,y,.08],[len,y,.08],.014,'bronze');
}

function source(p){
  panel(p,1.13,1.42,.045,'paper',[-.2,.04,-.13],[0,0,.14],.025);
  panel(p,1.13,1.42,.045,'ivory',[.15,-.06,-.04],[0,0,-.1],.025);
  panel(p,1.63,1.07,.075,'bronze',[0,-.07,.14],[],.055);
  panel(p,1.49,.93,.024,'lining',[0,-.07,.202],[],.025);
  triangle(p,[[-.62,-.37],[-.14,.16],[.12,-.37]],'blue',[0,0,.238],[],.02);
  triangle(p,[[-.1,-.37],[.22,-.03],[.59,-.37]],'silver',[0,0,.24],[],.02);
  p.collar([.42,.19,.245],.105,.018,'light',[0,0,1]);
  // A video medallion belongs to the media stack, rather than an antenna motif.
  p.collar([.55,-.49,.27],.2,.055,'bronze',[0,0,1]);
  p.collar([.55,-.49,.308],.152,.025,'ivory',[0,0,1]);
  triangle(p,[[-.045,-.075],[.075,0],[-.045,.075]],'dark',[.55,-.49,.335]);
}

function archive(p){
  panel(p,1.62,1.47,.58,'bronze',[0,0,-.08],[],.065);
  panel(p,1.49,1.33,.036,'lining',[0,0,.25],[],.04);
  for(const y of [-.34,.34]){
    panel(p,1.37,.57,.14,'ivory',[0,y,.3],[],.035);
    panel(p,.43,.13,.025,'dark',[0,y+.08,.392],[],.015);
    panel(p,.3,.055,.017,'paper',[0,y+.08,.41],[],.005);
    tube(p,[[-.22,y-.09,.4],[-.19,y-.17,.49],[.19,y-.17,.49],[.22,y-.09,.4]],.025,'silver');
    for(const x of [-.57,.57])p.collar([x,y,.4],.018,.012,'bronze',[0,0,1]);
  }
  for(const x of [-.57,.57])panel(p,.17,.1,.39,'dark',[x,-.79,-.05],[],.015);
  celestialSeal(p,.57,.34,.406,.105);
}
function next(p){
  const arrow=outline([[-.73,-.2],[.1,-.2],[.1,-.5],[.72,0],[.1,.5],[.1,.2],[-.73,.2]]);
  solid(p,arrow,.18,'silver',[0,0,0],[],.035);
  p.rod([-.58,.12,.12],[.03,.12,.12],.008,'gold');
}

export function buildFunctionalArtifact(parts,symbol){
  if(symbol==='folder')folder(parts);
  else if(symbol==='skill')workflow(parts);
  else if(symbol==='prompt')prompt(parts);
  else if(['document','skill-file','prompt-file'].includes(symbol))page(parts,symbol);
  else if(symbol==='source')source(parts);
  else if(symbol==='archive')archive(parts);
  else if(symbol==='next')next(parts);
  else return false;
  return true;
}

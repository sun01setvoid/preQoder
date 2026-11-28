export const astronomySymbols = [
  ['cluster','北斗'],['orion','猎户'],['orrery','太阳仪'],['armillary','浑仪'],
  ['lyra','天琴'],['atlas','星图卷'],['astrolabe','星盘']
];
export const folderSwatches=['#a8b6ff','#bca4ff','#90e9ed','#e59ee8','#ffd39b','#a0e0ad','#c4cedd'];
// Only the enamel index plate changes color, in both WebGL and list renders.
export function folderAccent(value='') {
  if(!/^#[0-9a-f]{6}$/i.test(value))return '#c4cedd';
  const rgb=hex=>[1,3,5].map(at=>parseInt(hex.slice(at,at+2),16));
  const target=rgb(value),distance=hex=>rgb(hex).reduce((sum,v,i)=>sum+(v-target[i])**2,0);
  return folderSwatches.reduce((a,b)=>distance(b)<distance(a)?b:a);
}
export const artifactSymbols = [...astronomySymbols.map(([id])=>id),'folder','skill','prompt','skill-file','prompt-file','document','source','gap','archive','next'];
export const isArtifactSymbol = symbol => artifactSymbols.includes(symbol);
export const artifactImageKey=(symbol,accent='')=>symbol==='folder'&&accent?'folder-'+folderAccent(accent).slice(1):symbol;

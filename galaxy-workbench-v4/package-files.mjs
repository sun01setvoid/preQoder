const reserved=/^(?:skill|readme|license|changelog|index|contributing|agents)\./i;
const supportFolders=new Set(['references','reference','refs','scripts','assets','参考','参考资料','参考图','样图']);
const basename=path=>path.split('/').at(-1);
const dirname=path=>path.includes('/')?path.slice(0,path.lastIndexOf('/')):'';
const inside=(path,root)=>!root||path.startsWith(root+'/');
export const maxPackageFiles=256;
export function safePackagePath(value,empty=false) {
  return typeof value==='string'&&(empty&&!value||value.length>0&&value.length<=1024&&
    !/^[\/\\]|^[a-z]:/i.test(value)&&!/[\\\u0000-\u001f]/.test(value)&&!value.split('/').some(p=>!p||p==='.'||p==='..'));
}
export function validPackageInfo(info) {
  return Boolean(info&&typeof info==='object'&&safePackagePath(info.root,true)&&safePackagePath(info.entry)&&
    Number.isSafeInteger(info.totalFiles)&&info.totalFiles>=0&&Array.isArray(info.files)&&info.files.length<=maxPackageFiles&&
    info.totalFiles>=info.files.length&&(info.fingerprint===undefined||/^[a-f0-9]{64}$/.test(info.fingerprint))&&new Set(info.files.map(f=>f?.path)).size===info.files.length&&
    info.files.every(f=>f&&safePackagePath(f.path)&&f.path!==info.entry&&Number.isSafeInteger(f.size)&&f.size>=0&&
      ['text','image','script','other'].includes(f.kind)));
}
export const samePackage=(a,b)=>JSON.stringify(a||null)===JSON.stringify(b||null);
function typeOf(path) {
  if(/\.(?:png|jpe?g|webp|gif|svg|avif)$/i.test(path))return 'image';
  if(/\.(?:py|js|mjs|ts|sh|ps1)$/i.test(path))return 'script';
  return /\.(?:md|txt|json|ya?ml|csv|srt|vtt)$/i.test(path)?'text':'other';
}
export async function indexPackageFiles(files,rootName,kind) {
  const records=new Map();
  for(const file of files) {
    const [root,...parts]=(file.webkitRelativePath||'').split('/');const path=parts.join('/').normalize('NFC');
    if(root!==rootName||!safePackagePath(path)||parts.some(p=>p.startsWith('.')||p.toLowerCase()==='node_modules')||records.has(path))continue;
    records.set(path,{path,size:Number.isSafeInteger(file.size)&&file.size>=0?file.size:0,kind:typeOf(path)});
  }
  const supported=path=>path.split('/').slice(0,-1).some(p=>supportFolders.has(p.toLowerCase()));
  const entries=new Set();
  if(kind==='Skill') {
    for(const path of records.keys())if(/^skill\.md$/i.test(basename(path))&&!supported(path))entries.add(path);
  } else {
    const primary=[...records.keys()].filter(path=>/^prompt\.(md|txt)$/i.test(basename(path))&&!supported(path));
    for(const path of primary)entries.add(path);
    for(const path of records.keys()) {
      if(supported(path))continue;
      const root=dirname(path);
      const withinPrimary=primary.some(entry=>inside(path,dirname(entry))&&entry!==path);
      if(withinPrimary)continue;
      if(/\.(md|txt)$/i.test(path)&&!reserved.test(basename(path)))entries.add(path);
      if(/^readme\.md$/i.test(basename(path))) {
        const children=[...records.keys()].filter(other=>other!==path&&inside(other,root));
        const instructions=children.some(other=>!supported(other)&&/\.(md|txt)$/i.test(other)&&!reserved.test(basename(other)));
        const hasNestedReadme=children.some(child=>/^readme\.md$/i.test(basename(child))&&dirname(child)!==root&&!supported(child));
        if((children.length||root)&&!instructions&&!hasNestedReadme)entries.add(path);
      }
    }
  }
  const packages=new Map();
  for(const entry of entries) {
    const root=dirname(entry);
    const nested=[...entries].filter(other=>other!==entry&&dirname(other)!==root&&inside(other,root)).map(dirname);
    const supporting=[...records.values()].filter(file=>file.path!==entry&&inside(file.path,root)&&!entries.has(file.path)&&
      !nested.some(child=>inside(file.path,child))).map(file=>({...file,path:root?file.path.slice(root.length+1):file.path})).sort((a,b)=>a.path.localeCompare(b.path,'en'));
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(supporting)));
    const fingerprint=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    packages.set(entry,{root,entry:basename(entry),totalFiles:supporting.length,files:supporting.slice(0,maxPackageFiles),fingerprint});
  }
  return {entries,packages};
}
export function packageNotice(info) {
  if(!info?.totalFiles)return '';
  const names=info.files.slice(0,6).map(file=>file.path).join('、');
  return `包内支持文件 ${info.totalFiles} 项：${names}${info.totalFiles>6?'等':''}。使用时连同原目录中的参考和资源一起提供。`;
}

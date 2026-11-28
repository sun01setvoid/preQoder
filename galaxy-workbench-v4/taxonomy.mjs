import { categories, groups } from './catalog.mjs';
import { astronomySymbols } from './artifact-kinds.mjs';

export const classificationSymbols = [['folder','目录'],...astronomySymbols];
export const classificationColors = ['#a8b6ff','#90e9ed','#e59ee8','#ffd39b','#a0e0ad','#c4cedd'];
const legacySymbols={software:'orion',ue:'orrery',science:'armillary',visual:'lyra',learn:'atlas',skills:'astrolabe'};
const legacyDefaults=new Map([...categories.map(n=>({...n,parent:'',symbol:legacySymbols[n.id]})),
  ...groups.map(n=>({...n,parent:n.category,symbol:legacySymbols[n.category]}))].map(n=>[n.id,n]));
function displaySymbol(node) {
  const seed=legacyDefaults.get(node.id);
  return !node.iconPinned&&seed&&node.label===seed.label&&node.parent===seed.parent&&node.symbol===seed.symbol?'folder':node.symbol;
}
const nameKey=value=>String(value??'').normalize('NFKC').replace(/\s+/g,' ').trim().toLocaleLowerCase();
const allowedSymbols=new Set(classificationSymbols.map(([id])=>id));

export function seedTaxonomy() {
  const roots=categories.map(n=>({...n,parent:'',symbol:'folder',description:''}));
  return [...roots,...groups.map(n=>({id:n.id,label:n.label,parent:n.category,color:roots.find(c=>c.id===n.category).color,
    symbol:'folder',description:''}))];
}

export const taxonomyOf=workspace=>workspace.taxonomy===undefined?seedTaxonomy():workspace.taxonomy;

export function validateTaxonomy(workspace) {
  const entries=taxonomyOf(workspace);
  const bad=message=>{throw new Error('分类结构无效：'+message);};
  if(!Array.isArray(entries)||entries.length>1000) bad('最多支持 1000 个分类。');
  const byId=new Map();
  const names=new Set();
  const assetIds=new Set((workspace.assets||[]).map(a=>a.id));
  for(const n of entries) {
    if(!n||typeof n!=='object'||Array.isArray(n)||typeof n.id!=='string'||!n.id||n.id.length>100||
      n.id==='root'||n.id.startsWith('location')||assetIds.has(n.id)||byId.has(n.id)||
      typeof n.label!=='string'||!nameKey(n.label)||n.label.length>60||/[\u0000-\u001f]/.test(n.label)||
      typeof n.parent!=='string'||!allowedSymbols.has(n.symbol)||!/^#[0-9a-f]{6}$/i.test(n.color)||
      (n.description!==undefined&&(typeof n.description!=='string'||n.description.length>240))||
      (n.archived!==undefined&&typeof n.archived!=='boolean')||
      (n.iconPinned!==undefined&&typeof n.iconPinned!=='boolean')) bad('请检查名称、图标、颜色或重复的编号。');
    byId.set(n.id,n);
    if(!n.archived) {
      const key=n.parent+'\u0000'+nameKey(n.label);
      if(names.has(key)) bad('同一层级已有同名分类。');
      names.add(key);
    }
  }
  if(!byId.has('imports')||byId.get('imports').archived) bad('请保留「待归类」入口。');
  for(const n of entries) {
    const seen=new Set([n.id]);
    let parent=n.parent;
    while(parent) {
      const p=byId.get(parent);
      if(!p) bad('上级分类不存在。');
      if(seen.has(parent)) bad('不能把分类放进自身或下级，形成循环。');
      if(!n.archived&&p.archived) bad('上级分类已经归档。');
      seen.add(parent);
      if(seen.size>12) bad('最多支持 12 层分类，请缩短路径。');
      parent=p.parent;
    }
  }
  return entries;
}

export function indexTaxonomy(workspace) {
  const all=taxonomyOf(workspace);
  const nodes=new Map(all.filter(n=>!n.archived).map(n=>[n.id,{...n,symbol:displaySymbol(n),children:[],assets:[],count:0}]));
  const roots=[];
  for(const n of nodes.values()) (n.parent?nodes.get(n.parent)?.children:roots)?.push(n);
  for(const a of workspace.assets) nodes.get(a.group)?.assets.push(a);
  const flat=[];
  const visit=n=>{flat.push(n);n.children.forEach(visit);n.count=n.assets.length+n.children.reduce((s,c)=>s+c.count,0);};
  roots.forEach(visit);
  return {nodes,roots,flat,archived:all.filter(n=>n.archived)};
}

export function classificationLineage(index,id) {
  const path=[];
  const seen=new Set();
  let n=index.nodes.get(id);
  while(n&&!seen.has(n.id)) {path.unshift(n);seen.add(n.id);n=index.nodes.get(n.parent);}
  return path;
}

export function classificationAssets(index,id='') {
  const node=index.nodes.get(id);
  const visit=n=>[...n.assets,...n.children.flatMap(visit)];
  return node?visit(node):id?[]:index.roots.flatMap(visit);
}

export function searchClassifications(workspace,query) {
  const index=indexTaxonomy(workspace);
  const terms=nameKey(query).split(/\s+/).filter(Boolean);
  if(!terms.length) return [];
  const subsequence=(value,term)=>{let i=0;for(const char of value) if(char===term[i]) i++;return i===term.length;};
  return index.flat.map(n=>{
    const path=classificationLineage(index,n.id).map(c=>c.label).join(' / ');
    const text=nameKey(path+' '+(n.description||''));
    const label=nameKey(n.label);
    const score=terms.every(t=>text.includes(t)||subsequence(label,t))?terms.reduce((s,t)=>s+(label===t?8:label.includes(t)?5:2),0):0;
    return {...n,path,score};
  }).filter(n=>n.score>0).sort((a,b)=>b.score-a.score);
}

export function saveClassification(workspace,draft) {
  const entries=structuredClone(taxonomyOf(workspace));
  const existing=draft.id&&entries.find(n=>n.id===draft.id);
  if(draft.id&&!existing) throw new Error('分类已经改变，请重新打开。');
  if(existing?.archived) throw new Error('请先恢复这个分类。');
  const parent=draft.parent??existing?.parent??'';
  const above=parent&&entries.find(n=>n.id===parent&&!n.archived);
  if(parent&&!above) throw new Error('请选择有效的上级分类。');
  const next={id:existing?.id||'class-'+crypto.randomUUID(),label:String(draft.label??existing?.label??'').replace(/\s+/g,' ').trim(),
    parent,description:String(draft.description??existing?.description??'').trim(),
    symbol:draft.symbol||existing?.symbol||above?.symbol||'folder',color:draft.color||existing?.color||above?.color||'#c4cedd',
    ...(draft.iconPinned!==undefined?{iconPinned:draft.iconPinned}:existing?.iconPinned!==undefined?{iconPinned:existing.iconPinned}:{})};
  if(!next.label) throw new Error('请输入分类名称。');
  if(next.id==='imports'&&next.parent!==existing.parent) throw new Error('「待归类」保留在原位置。');
  const pos=entries.findIndex(n=>n.id===next.id);
  if(pos<0) entries.push(next); else entries[pos]=next;
  validateTaxonomy({...workspace,taxonomy:entries});
  workspace.taxonomy=entries;
  return next;
}

export function shiftClassification(workspace,id,offset) {
  const entries=structuredClone(taxonomyOf(workspace));
  const n=entries.find(n=>n.id===id&&!n.archived);
  if(!n) throw new Error('分类已经改变。');
  const siblings=entries.filter(c=>!c.archived&&c.parent===n.parent);
  const next=siblings[siblings.indexOf(n)+Math.sign(offset)];
  if(!next) return;
  const a=entries.indexOf(n),b=entries.indexOf(next);
  [entries[a],entries[b]]=[entries[b],entries[a]];
  workspace.taxonomy=entries;
}

export function archiveClassification(workspace,id) {
  if(id==='imports') throw new Error('「待归类」是导入入口，不能归档。');
  const index=indexTaxonomy(workspace);
  const n=index.nodes.get(id);
  if(!n) throw new Error('分类已经改变。');
  if(n.count) throw new Error(`还有 ${n.count} 项资产，请先移动到其他分类。`);
  if(n.children.length) throw new Error('还有下级分类，请先移动或归档下级。');
  workspace.taxonomy=taxonomyOf(workspace).map(c=>c.id===id?{...c,archived:true}:c);
  return n.parent;
}

export function restoreClassification(workspace,id) {
  const entries=structuredClone(taxonomyOf(workspace));
  const n=entries.find(c=>c.id===id&&c.archived);
  if(!n) throw new Error('未找到已归档分类。');
  const parent=entries.find(c=>c.id===n.parent);
  if(parent?.archived) throw new Error(`请先恢复上级分类「${parent.label}」。`);
  n.archived=false;
  validateTaxonomy({...workspace,taxonomy:entries});
  workspace.taxonomy=entries;
  return n;
}

export function moveClassifiedAssets(workspace,ids,target) {
  const index=indexTaxonomy(workspace);
  if(!index.nodes.has(target)) throw new Error('请选择有效的目标分类。');
  const byId=new Map(workspace.assets.map(a=>[a.id,a]));
  const selected=[...new Set(ids)].map(id=>byId.get(id));
  if(!selected.length||selected.some(a=>!a)) throw new Error('所选资产已经改变，请重新选择。');
  const moves=selected.filter(a=>a.group!==target).map(a=>({assetId:a.id,from:a.group,to:target}));
  for(const a of selected) a.group=target;
  return moves;
}

export function undoClassifiedAssets(workspace,moves) {
  const index=indexTaxonomy(workspace);
  const byId=new Map(workspace.assets.map(a=>[a.id,a]));
  if(!Array.isArray(moves)||!moves.length||moves.some(m=>!byId.has(m.assetId)||byId.get(m.assetId).group!==m.to||!index.nodes.has(m.from))) {
    throw new Error('部分资产的分类已经改变，请在目录中重新移动。');
  }
  for(const m of moves) byId.get(m.assetId).group=m.from;
  return moves.length;
}

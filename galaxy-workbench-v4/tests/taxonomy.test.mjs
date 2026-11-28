import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createWorkspace, exportWorkspace, importWorkspace, referenceTo, storeRoute, versionOf } from '../workspace.mjs';
import { archiveClassification, classificationAssets, classificationLineage, indexTaxonomy, moveClassifiedAssets, restoreClassification, saveClassification, shiftClassification, undoClassifiedAssets } from '../taxonomy.mjs';
import { indexTree, planGraph } from '../star-map.mjs';
import { reviewDirectory, applyDirectoryPlan } from '../library.mjs';

test('old workspaces acquire a classification tree without changing asset IDs, content, or frozen route references', () => {
  const old = createWorkspace();
  const asset = old.assets[0];
  storeRoute(old, { task:'归类', title:'已有路线', constraints:[], steps:[{id:'a',title:'已有步骤',input:'',output:'',reason:'',ref:referenceTo(asset)}] });
  delete old.taxonomy;
  const next = importWorkspace(exportWorkspace(old));
  assert.equal(indexTaxonomy(next).nodes.get(asset.group).assets[0].id, asset.id);
  assert.deepEqual(next.assets, old.assets);
  assert.deepEqual(next.routes, old.routes);
  assert.ok(next.taxonomy.length > 20);
});

test('classification edits support deep paths, same names in different branches, ordering, and atomic cycle rejection', () => {
  const w = createWorkspace();
  const a = saveClassification(w,{label:'机器人',parent:'',symbol:'orrery',color:'#90e9ed'});
  const b = saveClassification(w,{label:'视觉导航',parent:a.id});
  const c = saveClassification(w,{label:'实机验证',parent:b.id});
  assert.deepEqual(classificationLineage(indexTaxonomy(w),c.id).map(n=>n.label),['机器人','视觉导航','实机验证']);
  assert.equal(c.symbol,'orrery');
  assert.throws(()=>saveClassification(w,{label:' 视觉导航 ',parent:a.id}),/同名/);
  saveClassification(w,{label:'视觉导航',parent:'science'});
  const prior = structuredClone(w);
  assert.throws(()=>saveClassification(w,{...a,parent:c.id}),/自身|下级|循环/);
  assert.deepEqual(w,prior);
  saveClassification(w,{...c,label:'现场验证',parent:a.id});
  shiftClassification(w,c.id,-1);
  assert.equal(indexTaxonomy(w).nodes.get(a.id).children[0].id,c.id);
});

test('bulk moves and undo preserve versions and reject partial recovery when an item has since moved', () => {
  const w=createWorkspace();
  const ids=w.assets.slice(0,3).map(a=>a.id);
  const versions=ids.map(id=>structuredClone(w.assets.find(a=>a.id===id).versions));
  const n=saveClassification(w,{label:'本周项目',parent:''});
  const moves=moveClassifiedAssets(w,ids,n.id);
  assert.equal(moves.length,3);
  ids.forEach((id,i)=>assert.deepEqual(w.assets.find(a=>a.id===id).versions,versions[i]));
  assert.equal(indexTaxonomy(w).nodes.get(n.id).count,3);
  assert.throws(()=>archiveClassification(w,n.id),/资产/);
  undoClassifiedAssets(w,moves);
  moves.forEach(m=>assert.equal(w.assets.find(a=>a.id===m.assetId).group,m.from));
  moveClassifiedAssets(w,ids,n.id);
  w.assets.find(a=>a.id===ids[1]).group='imports';
  const prior=structuredClone(w);
  assert.throws(()=>undoClassifiedAssets(w,moves),/改变|移动/);
  assert.deepEqual(w,prior);
  assert.throws(()=>moveClassifiedAssets(w,[ids[0],'unknown'],n.id),/资产/);
  assert.deepEqual(w,prior);
});

test('empty leaf archival is recoverable and malformed classification backups are rejected', () => {
  const w=createWorkspace();
  const n=saveClassification(w,{label:'临时专题',parent:'visual'});
  archiveClassification(w,n.id);
  assert.equal(indexTaxonomy(w).nodes.has(n.id),false);
  assert.deepEqual(classificationAssets(indexTaxonomy(w),n.id),[]);
  assert.equal(classificationAssets(indexTaxonomy(w)).length,w.assets.length);
  const round=importWorkspace(exportWorkspace(w));
  restoreClassification(round,n.id);
  assert.equal(indexTaxonomy(round).nodes.get(n.id).label,n.label);
  assert.throws(()=>archiveClassification(w,'imports'),/待归类/);
  const bad=structuredClone(round);
  bad.taxonomy.find(x=>x.id==='software').parent='quality';
  assert.throws(()=>importWorkspace(exportWorkspace(bad)),/分类|结构/);
  const orphan=structuredClone(round);
  orphan.assets[0].group='missing-classification';
  assert.throws(()=>importWorkspace(exportWorkspace(orphan)),/结构/);
});

test('wide classification trees are all reachable by bounded graph pages and deep paths center the correct node', () => {
  const w=createWorkspace();
  const extra=Array.from({length:19},(_,i)=>saveClassification(w,{label:'专题 '+i,parent:'',symbol:'astrolabe'}));
  const tree=indexTree(w);
  const state={workspace:w,mode:'browse',trail:[],selected:null,location:'',graphPage:0};
  const reached=new Set();
  let pages=0;
  do {
    const graph=planGraph({...state,graphPage:pages},tree,900);
    assert.ok(graph.tiles.length<=8);
    graph.tiles.filter(t=>!t.focus && t.action==='browse-node').forEach(t=>reached.add(t.id));
    pages++;
    if(pages>=graph.page.pages) break;
  } while(pages<30);
  for(const n of extra) assert.ok(reached.has(n.id),n.label);
  const child=saveClassification(w,{label:'具体任务',parent:extra[18].id});
  const deep=saveClassification(w,{label:'验收',parent:child.id});
  const plan=planGraph({...state,trail:[extra[18].id,child.id,deep.id]},indexTree(w),900);
  assert.equal(plan.tiles.find(t=>t.focus).id,deep.id);
  assert.equal(plan.tiles.find(t=>t.focus).symbol,'astrolabe');
});


test('new directory imports use custom classifications and a stale archived target cannot create an orphan asset', async()=>{
  const w=createWorkspace();
  const n=saveClassification(w,{label:'外部教程',parent:'visual'});
  const makeFile=(body)=>{
    const f=new File([body],'SKILL.md');
    Object.defineProperty(f,'webkitRelativePath',{value:'sources/notes/SKILL.md'});
    return f;
  };
  const body='---\nname: tutorial-study\ndescription: 整理外部教程\n---\n# 步骤\n1. 整理证据';
  const plan=await reviewDirectory(w,[makeFile(body)],{kind:'Skill',group:n.id});
  const result=applyDirectoryPlan(w,plan);
  assert.equal(w.assets.find(a=>a.id===result.assetIds[0]).group,n.id);
  const another=saveClassification(w,{label:'待处理教程',parent:'visual'});
  const stale=await reviewDirectory(w,[makeFile(body)],{kind:'Skill',group:another.id});
  archiveClassification(w,another.id);
  const before=structuredClone(w);
  assert.throws(()=>applyDirectoryPlan(w,stale),/分类已改变/);
  assert.deepEqual(w,before);
  assert.deepEqual(importWorkspace(exportWorkspace(w)),w);
});

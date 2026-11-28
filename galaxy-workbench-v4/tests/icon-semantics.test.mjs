import assert from 'node:assert/strict';
import {test} from 'node:test';
import {categories,groups} from '../catalog.mjs';
import {createWorkspace,exportWorkspace,importWorkspace} from '../workspace.mjs';
import {indexTaxonomy,saveClassification} from '../taxonomy.mjs';
import {indexTree,planGraph} from '../star-map.mjs';

const legacy={software:'orion',ue:'orrery',science:'armillary',visual:'lyra',learn:'atlas',skills:'astrolabe'};
const legacyWorkspace=()=>{
  const w=createWorkspace();
  for(const n of w.taxonomy){n.symbol=legacy[n.parent||n.id];delete n.iconPinned;}
  return w;
};

test('default categories keep folder semantics, labels and per-category colors',()=>{
  const w=createWorkspace();
  assert.equal(w.taxonomy.length,categories.length+groups.length);
  assert.ok(indexTaxonomy(w).flat.every(n=>n.symbol==='folder'));
  assert.equal(new Set(indexTaxonomy(w).roots.map(n=>n.color)).size,6);
  const graph=planGraph({workspace:w,mode:'browse',trail:[],selected:null,location:''},indexTree(w),900);
  assert.equal(graph.tiles.find(n=>n.focus).symbol,'archive');
  assert.ok(graph.tiles.filter(n=>!n.focus).every(n=>n.symbol==='folder'));
});

test('legacy default ornaments resolve to folders without mutating the saved workspace or asset content',()=>{
  const old=legacyWorkspace(),before=structuredClone(old);
  assert.ok(indexTaxonomy(old).flat.every(n=>n.symbol==='folder'));
  assert.deepEqual(old,before);
  const restored=importWorkspace(exportWorkspace(old));
  assert.ok(indexTaxonomy(restored).flat.every(n=>n.symbol==='folder'));
  assert.deepEqual(restored.assets,old.assets);
  assert.deepEqual(restored.routes,old.routes);
});

test('custom and explicitly chosen astronomical ornaments survive the uniform default upgrade and backup',()=>{
  const w=legacyWorkspace();
  const custom=saveClassification(w,{label:'天文观测',parent:'',symbol:'armillary'});
  w.taxonomy.find(n=>n.id==='visual').label='自己的天琴收藏';
  w.taxonomy.find(n=>n.id==='learn').symbol='lyra';
  saveClassification(w,{id:'software',symbol:'orion',iconPinned:true});
  const restored=importWorkspace(exportWorkspace(w)),idx=indexTaxonomy(restored);
  assert.equal(idx.nodes.get(custom.id).symbol,'armillary');
  assert.equal(idx.nodes.get('visual').symbol,'lyra');
  assert.equal(idx.nodes.get('learn').symbol,'lyra');
  assert.equal(idx.nodes.get('software').symbol,'orion');
  assert.equal(restored.taxonomy.find(n=>n.id==='software').iconPinned,true);
  const graph=planGraph({workspace:restored,mode:'browse',trail:[],selected:null,location:''},indexTree(restored),900);
  assert.equal(graph.tiles.find(node=>node.id==='software').artifact,'orion');
  const invalid=structuredClone(restored);invalid.taxonomy[0].iconPinned='yes';
  assert.throws(()=>importWorkspace(exportWorkspace(invalid)),/分类|结构/);
});

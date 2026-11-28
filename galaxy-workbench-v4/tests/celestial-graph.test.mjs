import assert from 'node:assert/strict';
import {test} from 'node:test';
import {indexTree,planGraph} from '../star-map.mjs';
import {saveClassification} from '../taxonomy.mjs';
import {createWorkspace} from '../workspace.mjs';

test('星图按真实目录深度选环并把可收起的中心转换成归位星枢', () => {
  const workspace=createWorkspace();
  const trail=['software'];
  let parent=trail[0];
  for(let i=2;i<=7;i++){
    parent=saveClassification(workspace,{label:'观测层级 '+i,parent}).id;
    trail.push(parent);
  }
  const tree=indexTree(workspace);
  const graph=(path)=>planGraph({workspace,mode:'browse',trail:path,selected:null,location:''},tree,1200);
  const shapes=['armillary-1','armillary-2','armillary-3','star-arc-4','star-arc-5','star-arc-5','star-arc-5'];
  trail.forEach((id,index)=>{
    const view=graph(trail.slice(0,index)),child=view.tiles.find(n=>n.id===id);
    assert.equal(child?.artifact,shapes[index]);
    assert.equal(child?.depth,index+1);
    const center=graph(trail.slice(0,index+1)).tiles.find(n=>n.focus);
    assert.equal(center?.artifact,'homing-nexus');
    assert.equal(center?.id,id);
  });
});

test('Prompt 包和单个 Prompt 在星图中能用轮廓区分', () => {
  const workspace=createWorkspace();
  const skill=workspace.assets.find(a=>a.group==='requirements');
  assert.ok(skill);
  const template={...skill,kind:'Prompt',group:'requirements'};
  const solo={...template,id:'test-solo',versions:[{...skill.versions[0],title:'单份提示词'}]};
  const pack={...template,id:'test-pack',versions:[{...skill.versions[0],title:'提示词包',package:{entry:'prompt.md',root:'prompts/观测',totalFiles:1}}]};
  workspace.assets.push(solo,pack);
  const state={workspace,mode:'browse',trail:['software','requirements'],selected:null,location:''};
  const view=planGraph(state,indexTree(workspace),1200);
  assert.equal(view.tiles.find(n=>n.id===solo.id)?.artifact,'astral-stylus');
  assert.equal(view.tiles.find(n=>n.id===pack.id)?.artifact,'celestial-reliquary');
});

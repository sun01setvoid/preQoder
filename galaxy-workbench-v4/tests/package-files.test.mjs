import assert from 'node:assert/strict';
import {test} from 'node:test';
import {reviewDirectory,applyDirectoryPlan,parseAssetFile} from '../library.mjs';
import {createWorkspace,appendVersion,versionOf,exportWorkspace,importWorkspace} from '../workspace.mjs';
import {formatTaskCard} from '../route.mjs';
const skill='---\nname: evidence-tool\ndescription: 核对证据并输出来源。\n---\n# 检查证据';
function file(path,body='reference') { const f=new File([body],path.split('/').at(-1));Object.defineProperty(f,'webkitRelativePath',{value:path});return f; }

test('多层 Skill 保留包内清单，引用文件只读元数据',async()=>{
 const w=createWorkspace(),reference=file('skills/research/evidence-tool/references/rules.md');
 reference.arrayBuffer=()=>{throw new Error('Supporting file content must not be read');};
 const plan=await reviewDirectory(w,[file('skills/research/evidence-tool/SKILL.md',skill),reference,file('skills/research/evidence-tool/scripts/check.py')],{kind:'Skill'});
 const entry=plan.rows.find(r=>r.status==='new');
 assert.equal(entry.fields.package.root,'research/evidence-tool');
 assert.deepEqual(entry.fields.package.files.map(f=>f.path),['references/rules.md','scripts/check.py']);
 const added=applyDirectoryPlan(w,plan);const asset=w.assets.find(a=>a.id===added.assetIds[0]);
 const card=formatTaskCard({title:'证据核对',task:'核查证据',constraints:[],steps:[{id:'s',title:'核查',input:'原文',output:'来源',reason:'核查',ref:{assetId:asset.id,revision:1}}]},w.assets);
 assert.match(card,/包内支持文件/);assert.match(card,/references\/rules.md/);
 assert.equal(importWorkspace(exportWorkspace(w)).assets.at(-1).versions[0].package.files.length,2);
});

test('Prompt 叶包识别 prompt 与 README 入口，参考不会单独导入',async()=>{
 const plan=await reviewDirectory(createWorkspace(),[
   file('prompts/README.md','# 提示词库'),
   file('prompts/image/cinema/prompt.md','# 星空镜头\n生成星空镜头'),
   file('prompts/image/cinema/references/notes.md','# 仅作为参考'),
   file('prompts/image/cinema/look.txt','镜头色调'),
   file('prompts/writing/brief/README.md','# 简报模板\n核查原文并写简报。'),
   file('prompts/writing/brief/references/example.txt','示例'),
 ],{kind:'Prompt'});
 assert.deepEqual(plan.rows.filter(r=>r.status==='new').map(r=>r.path),['image/cinema/prompt.md','writing/brief/README.md']);
 assert.equal(plan.rows.find(r=>r.path==='image/cinema/prompt.md').fields.package.totalFiles,2);
 assert.equal(plan.rows.find(r=>r.path.endsWith('look.txt')).status,'skip');
});

test('只更新包内文件清单也记新版本，同时保留工作台的正文编辑',async()=>{
 const w=createWorkspace(),input=[file('skills/evidence-tool/SKILL.md',skill),file('skills/evidence-tool/references/rules.md','v1')];
 const imported=applyDirectoryPlan(w,await reviewDirectory(w,input,{kind:'Skill'}));
 const a=w.assets.find(a=>a.id===imported.assetIds[0]);appendVersion(a,parseAssetFile('Skill','evidence-tool/SKILL.md',skill.replace('evidence-tool','edited-evidence').replace('核对证据并输出来源。','本机编辑后的新说明。')+'\n本机补充。'));
 const plan=await reviewDirectory(w,[file('skills/evidence-tool/SKILL.md',skill),file('skills/evidence-tool/references/rules.md','version2-is-longer')],{directoryId:imported.directoryId});
 const entry=plan.rows.find(r=>r.path==='evidence-tool/SKILL.md');assert.equal(entry.status,'update');
 applyDirectoryPlan(w,plan);assert.equal(versionOf(a).number,3);assert.match(versionOf(a).body,/本机补充/);
 assert.equal(w.directories[0].entries[0].body,skill);assert.equal(versionOf(a).name,'edited-evidence');assert.equal(versionOf(a).description,'本机编辑后的新说明。');
 const broken=JSON.parse(exportWorkspace(w));broken.workspace.assets.at(-1).versions.at(-1).package.files[0].path='../escape';
 assert.throws(()=>importWorkspace(JSON.stringify(broken)),/工作区文件结构/);
});


test('只有 README 的下级包不会把上层目录说明也当作 Prompt',async()=>{
 const plan=await reviewDirectory(createWorkspace(),[file('prompts/README.md','# 分类说明'),file('prompts/writing/brief/README.md','# 简报\n输出简报'),file('prompts/writing/brief/references/sample.txt')],{kind:'Prompt'});
 assert.deepEqual(plan.rows.filter(r=>r.status==='new').map(r=>r.path),['writing/brief/README.md']);
});

test('第 257 项之后的支持文件元数据变化仍能被重扫发现',async()=>{
 const w=createWorkspace(),support=Array.from({length:257},(_,i)=>file('skills/evidence-tool/references/'+String(i).padStart(3,'0')+'.txt'));
 const result=applyDirectoryPlan(w,await reviewDirectory(w,[file('skills/evidence-tool/SKILL.md',skill),...support],{kind:'Skill'}));
 support[256]=file('skills/evidence-tool/references/256.txt','longer value');
 const plan=await reviewDirectory(w,[file('skills/evidence-tool/SKILL.md',skill),...support],{directoryId:result.directoryId});
 const entry=plan.rows.find(r=>r.path==='evidence-tool/SKILL.md');assert.equal(entry.status,'update');assert.equal(entry.fields.package.files.length,256);
});

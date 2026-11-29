import assert from "node:assert/strict";
import { test } from "node:test";
import { makeAssetFromDraft } from "../materials.mjs";
import { prepareLinkMaterial } from "../link-material.mjs";
import { addVideoPictures } from "../video-material.mjs";

const source = {url:"https://example.com/guide",platform:"网页",type:"web",evidence:"article",title:"整理文档",author:"",notice:""};
test("an actual tutorial proposes independent Prompt and Skill previews with linked evidence", () => {
  const text = ["# 整理文档", "## 步骤", "第一步，清点原文。", "第二步，提炼结论。", "## 提示词", "你是文档编辑。请按主题归纳。", "只输出 JSON。", "## 参考", "读者往来"].join("\n");
  const {analysis,candidates} = prepareLinkMaterial({...source,text});
  assert.deepEqual(candidates.map(x=>x.draft.kind), ["Prompt","Skill 草稿"]);
  assert.equal(candidates[0].draft.body, "你是文档编辑。请按主题归纳。\n只输出 JSON。");
  assert.match(candidates[1].draft.body,/第一步，清点原文/);
  assert.doesNotMatch(candidates[1].draft.body,/你是文档编辑/);
  const asset = makeAssetFromDraft({...candidates[1].draft}, analysis, {id:"m",name:"整理文档",url:source.url}, "imports");
  assert.equal(asset.kind,"Skill");
  assert.equal(asset.versions[0].references[0].url,source.url);
});

test("preserves timestamp anchors for actual video speech and qualifies description-only evidence", () => {
  const timed = {...source,platform:"B 站",type:"video",evidence:"subtitles",url:"https://www.bilibili.com/video/BV1234567890/",text:
    ["WEBVTT","","00:00:01.000 --> 00:00:03.000","首先，上传材料 A &amp; B。","","00:00:04.000 --> 00:00:08.000","接下来，从原文提取要点。","","00:00:09.000 --> 00:00:12.000","只输出摘要。"].join("\n")};
  const {analysis,candidates}=prepareLinkMaterial(timed);
  assert.equal(candidates.length,2);
  const draft=candidates.find(x=>x.draft.kind==="Skill 草稿").draft;
  const asset=makeAssetFromDraft(draft,analysis,{id:"v",name:"影片.vtt",url:timed.url},"imports");
  assert.deepEqual(asset.versions[0].references.map(r=>r.start),[1,4,9]);
  assert.match(asset.versions[0].references[0].text, /A & B/);
  assert.deepEqual(prepareLinkMaterial({...timed,evidence:"description",text:"欢迎频道，记得关注。"}).candidates,[]);
});

test("video frames preserve a complete on-screen Prompt separately from speech", () => {
  const video = {...source,platform:"B 站",type:"video",evidence:"transcript",text:
    "WEBVTT\n\n00:00:08.000 --> 00:00:11.000\nThanks for watching."};
  const scan = {sampled:3,frames:[{start:4.25,text:"提示词\n你是活动编辑。\n只输出中文 JSON。",preview:"data:image/webp;base64,AAAA"}]};
  const {source:merged,pictures} = addVideoPictures(video,scan);
  const {analysis,candidates} = prepareLinkMaterial(merged);
  const prompt = candidates.find(candidate => candidate.id === "prompt");
  assert.equal(merged.evidence,"transcript");
  assert.equal(prompt.label,"原画面里的 Prompt");
  assert.equal(prompt.draft.body,"你是活动编辑。\n只输出中文 JSON。");
  assert.equal(pictures[0].start,4.25);
  const chosen = analysis.rows.filter(row=>prompt.draft.selected.includes(row.line));
  assert.deepEqual(chosen.map(row=>[row.channel,row.start]),[["picture",4.25],["picture",4.25]]);
  assert.ok(analysis.rows.some(row=>row.text==="Thanks for watching." && !row.channel));
});

test("prefers a requested frame containing a shorter Prompt over other sampled prompts", () => {
  const video = {...source,platform:"本机视频",type:"video",url:"",evidence:"unavailable",text:""};
  const frames = [
    {start:1,text:"Prompt:\nYou are an editor.\nReturn plain text.\nKeep every reference."},
    {start:4.25,text:"Prompt:\nOnly return an integer."},
  ];
  const {source:merged} = addVideoPictures(video,{sampled:2,frames,focusTime:4.25});
  const {analysis,candidates} = prepareLinkMaterial(merged);
  assert.equal(candidates[0].draft.body,"Only return an integer.");
  assert.equal(analysis.rows.find(row=>candidates[0].draft.selected.includes(row.line)).start,4.25);
});

test("a visible watermark does not displace a Prompt present in the video description", () => {
  const video = {...source,platform:"B 站",type:"video",evidence:"description",
    text:"提示词\n你是编辑。\n\n请保留原文引用。"};
  const {source:merged} = addVideoPictures(video,{sampled:1,frames:[{start:4.25,text:"工作坊频道标识"}]});
  const {analysis,candidates} = prepareLinkMaterial(merged);
  assert.equal(candidates[0].draft.body,"你是编辑。\n请保留原文引用。");
  assert.ok(analysis.rows.some(row=>row.channel === "description" && row.start === null));
  assert.ok(analysis.rows.some(row=>row.channel === "picture" && row.start === 4.25));
});

test("a linked SKILL.md keeps its declared name and source body even with no numbered steps", () => {
  const text=["---","name: text-audit","description: Verify document references.","---","","# 引用核对","核对全部引用。"].join("\n");
  const result=prepareLinkMaterial({...source,text});
  assert.equal(result.candidates[0].draft.kind,"Skill 草稿");
  assert.equal(result.candidates[0].draft.title,"text-audit");
  assert.equal(result.candidates[0].draft.skillName,"text-audit");
  assert.equal(result.candidates[0].draft.body,"核对全部引用。");
  const asset=makeAssetFromDraft(result.candidates[0].draft,result.analysis,{id:"skill",name:"SKILL.md",url:source.url},"imports");
  assert.equal(asset.versions[0].name,"text-audit");
});

test("dense earlier frame OCR keeps late picture evidence and old video subtitles", () => {
  const video = {...source,platform:"B 站",type:"video",evidence:"subtitles",text:
    "WEBVTT\n\n00:01:34.000 --> 00:01:35.000\nOriginal closing subtitle."};
  const sample = "参考来源及执行细节证据。".repeat(140);
  const frames = Array.from({length:46},(_,i)=>({start:i + .2,text:sample + i,preview:"data:image/webp;base64,AAAA"}));
  frames.push({start:96.25,text:"Prompt:\nOnly return the closing evidence.",preview:"data:image/webp;base64,AAAA"});
  const {source:merged,pictures} = addVideoPictures(video,{sampled:frames.length,scanMode:"decoded",scanned:2300,frames});
  const {analysis,candidates} = prepareLinkMaterial(merged);
  assert.equal(pictures.length,47);
  assert.equal(candidates[0].draft.body,"Only return the closing evidence.");
  assert.ok(analysis.rows.some(row=>row.text==="Original closing subtitle."));
});

const tutorialVideo = {
  ...source, type:"video", platform:"B 站", evidence:"unavailable", notice:"",
  title:"总结和提取的技巧", url:"https://www.bilibili.com/video/BV1eN411a7UJ/", text:"",
};

function previewFrames(frames) {
  const {source} = addVideoPictures(tutorialVideo,{sampled:frames.length,frames});
  return prepareLinkMaterial(source);
}

test("keeps visible summary and extraction variants at their own exact evidence timestamps", () => {
  const first = ["你的任务是将电商网站的客户评价总结为一个短摘要。",
    "需要提取摘要的评价在三连接号内。摘要最多为30个字。"];
  const departments = ["你的任务是将电商网站的客户评价总结为3个短摘要，分别提供给客服部、运输部、定价部",
    "参考。", "需要总结的评价在三连接号内。每个摘要最多为30个字。", "使用表格进行输出：部门，评价摘要"];
  const extract = ["你的任务是从电商网站的客户评价提取所需的信息，分别提供给客户体验部、运输部、定",
    "价部参考。", "需要提取的评价在三连接号内。每个摘要最多为30个字。", "使用表格进行输出：部门，评价摘要"];
  const batch = ["你的任务是从电商网站的客户评价提取所需的信息",
    "分别提供给客服部、运输部、定价部参考。", "---", "第1条评价", "--", "第2条评价", "--", "第3条评价", "--", "第4条评价", "---"];
  const frames = [
    {start:29.663,text:["Model: Default (GPT-3.5)", "[温度值：0]", ...first,
      "---", "我为我女儿的生日买了这个熊猫毛绒玩具。", "---", "【短摘要】", "Send a message"].join("\n")},
    {start:32.03,text:[first[0].replace("总结为","总结"), ...first.slice(1),
      "抖音直播点赞量超过100", "---", "ChatGPT may produce inaccurate information."].join("\n")},
    {start:75,text:[...departments, "---", "我为我女儿的生日买了这个熊猫毛绒玩具。", "---"].join("\n")},
    {start:81,text:[...departments, "---", "示例评价", "---", "客服部评价摘要：响应很快"].join("\n")},
    {start:99,text:[...extract, "---", "这件商品很便宜。", "---", "产品 部门 评价摘要"].join("\n")},
    {start:123.53,text:["六桑Rokusan bilibili", "指令", ...batch, "我们让模型每次从一个评价提取摘要"].join("\n")},
    {start:130.863,text:"客服部评价摘要：客户在产品质量方面提出一些问题。\n产品 部门 评价摘要\n1.09)[\n6. Re"},
  ];
  const {analysis,candidates} = previewFrames(frames);
  assert.deepEqual(candidates.map(candidate => candidate.id),["prompt","prompt-2","prompt-3","prompt-4"]);
  const sourceLines = [[29.663,first],[75,departments],[99,extract],[123.53,batch]];
  for (const [time,lines] of sourceLines) {
    const body = lines.join("\n");
    const candidate = candidates.find(({draft}) => draft.body === body);
    assert.ok(candidate,body);
    assert.ok(candidate.draft.title);
    const asset = makeAssetFromDraft(candidate.draft,analysis,{id:"picture",name:"视频.vtt",url:tutorialVideo.url},"imports");
    assert.deepEqual(asset.versions[0].references.map(row=>[row.start,row.text]),lines.map(text=>[time,text]));
    assert.ok(asset.versions[0].references.every(row=>analysis.text.split("\n")[row.line-1] === row.text));
  }
  assert.equal(new Set(candidates.map(candidate=>candidate.draft.title)).size,4);
});

test("a slide label embedded between instruction lines does not truncate a batch prompt", () => {
  const first = "你的任务是从电商网站的客户评价提取所需的信息";
  const tail = ["分别提供给客服部，运输部，定价部参考。","第1条评价","第2条评价","第3条评价","第4条评价"];
  const {analysis,candidates} = previewFrames([{start:123.53,text:[first,"指令",...tail,
    "我们让模型每次从一个评价提取摘药"].join("\n")}]);
  const [{draft}] = candidates;
  assert.equal(draft.title,"按部门批量提取评价信息");
  assert.equal(draft.body,[first,...tail].join("\n"));
  assert.deepEqual(analysis.rows.filter(row=>draft.selected.includes(row.line)).map(row=>row.text),[first,...tail]);
});

test("a cropped task anchor with no readable instruction stays in the raw picture evidence", () => {
  const {analysis,candidates} = previewFrames([{start:22,text:"你的任务是 1.09)[\n6. Re"}]);
  assert.deepEqual(candidates,[]);
  assert.ok(analysis.rows.some(row=>row.text==="你的任务是 1.09)["));
});

test("a changed explicit character limit remains a separate on-screen prompt", () => {
  const instruction = "你的任务是将电商网站的客户评价总结为一个短摘要。";
  const {candidates} = previewFrames([30,60].map((limit,index)=>({start:10 + index,
    text:[instruction,"摘要最多为" + limit + "个字。"].join("\n")})));
  assert.deepEqual(candidates.map(candidate=>candidate.draft.body),[
    instruction + "\n摘要最多为30个字。", instruction + "\n摘要最多为60个字。",
  ]);
});

test("picture OCR fragments do not count as workflow steps or get promoted into drafts", () => {
  const {analysis,candidates} = previewFrames([{start:27,text:"6. Re\n1.09)[\nNew chat\nSend a message\n产品 部门 评价摘要"}]);
  assert.deepEqual(candidates,[]);
  assert.ok(analysis.rows.every(row=>row.role === "note"));
  assert.deepEqual(analysis.rows.slice(0,2).map(row=>row.text),["6. Re","1.09)["]);
});

test("a coherent workflow visible in one frame still has a Skill preview", () => {
  const {analysis,candidates} = previewFrames([
    {start:6,text:"## 步骤\n1. 上传客户评价。\n2. 核对必填字段。\n输出：汇总表格"},
    {start:12,text:"6. Re\n1.09)["},
  ]);
  const candidate = candidates.find(({draft})=>draft.kind === "Skill 草稿");
  assert.ok(candidate);
  const asset = makeAssetFromDraft(candidate.draft,analysis,{id:"picture",name:"视频.vtt"},"imports");
  assert.deepEqual(asset.versions[0].references.map(row=>row.text),["1. 上传客户评价。","2. 核对必填字段。","输出：汇总表格"]);
});

test("精读优先覆盖不同提示词和最大表格，重复画面无需全部重读", async () => {
  const intake = await import("../link-material.mjs");
  const first = "你的任务是将电商网站的客户评价总结为一个短摘要。\n摘要最多为30个字。";
  const table = "| 产品 | 部门 | 摘要 |\n| --- | --- | --- |\n| 玩具 | 客服 | 完整 |\n| 玩具 | 运输 | 准时 |";
  const scan = { sampled:5, frames:[
    {start:10, text:first}, {start:11, text:first + "\n一条评价示例。"},
    {start:20, text:"你的任务是从电商网站的客户评价提取所需的信息，分别提供给客服部。"},
    {start:30, text:table}, {start:31, text:table + "\n一张表格的示例。"},
  ] };
  const targets = intake.selectOcrReviewFrames(tutorialVideo,scan);
  assert.deepEqual(targets.map(frame=>frame.time).toSorted((a,b)=>a-b),[10,20,30]);
  assert.deepEqual(targets.find(frame=>frame.time===10).prompts,[first]);
});

test("精读同一毫秒画面同时保留来自画面和表格的目标", async () => {
  const {selectOcrReviewFrames} = await import("../link-material.mjs");
  const first = "Return just the first field.";
  const second = "Summarize across departments.";
  const table = ["| 产品 | 部门 |","| --- | --- |","| 玩具 | 客服 |","| 玩具 | 运输 |"];
  const targets = selectOcrReviewFrames(tutorialVideo,{sampled:1,frames:[
    {start:61.029,text:["Prompt:",first,"Prompt:",second,...table].join("\n")},
  ]});
  assert.deepEqual(targets,[{time:61.029,prompts:[first,second]}]);
});

test("精读表格时也保留同帧唯一的短提示词供复核", async () => {
  const {selectOcrReviewFrames} = await import("../link-material.mjs");
  const prompt = "Return plain text.";
  const text = ["Prompt:",prompt,"| 产品 | 部门 |","| --- | --- |","| 玩具 | 客服 |","| 玩具 | 运输 |"].join("\n");
  const targets = selectOcrReviewFrames(tutorialVideo,{sampled:1,frames:[{start:61.029,text}]});
  assert.deepEqual(targets,[{time:61.029,prompts:[prompt]}]);
});

test("复核后的原帧优先用于相同提示词，保留其真实时间点", () => {
  const instruction = "你的任务是将电商网站的客户评价总结为一个短摘要。";
  const frames = [
    {start:10,text:instruction.replace("总结为","总结") + "\n摘要最多为30个字。"},
    {start:11,text:instruction.replace("总结为","总结") + "\n摘要最多为30个字。"},
    {start:12,text:instruction + "\n摘要最多为30个字。"},
  ];
  const {source} = addVideoPictures(tutorialVideo,{sampled:3,frames,refined:[12]});
  const {analysis,candidates} = prepareLinkMaterial(source);
  assert.equal(candidates.length,1);
  assert.match(candidates[0].draft.body,/总结为一个短摘要/);
  assert.equal(analysis.rows.find(row=>candidates[0].draft.selected.includes(row.line)).start,12);
});


test("a pictured steps heading does not make damaged numbered text actionable", () => {
  const {analysis,candidates} = previewFrames([{start:8,text:"## 步骤\n1. 三二酥烂河\n2. 按似朝角植"}]);
  assert.deepEqual(candidates,[]);
  assert.deepEqual(analysis.rows.filter(row=>!row.heading).map(row=>row.role),["note","note"]);
});

test("speech connectors without actions do not become a video workflow", () => {
  const text = ["WEBVTT","","00:00:01.000 --> 00:00:02.000","首先，这个区别非常有意思。","",
    "00:00:03.000 --> 00:00:04.000","然后，这就是今天的内容。"].join("\n");
  const {analysis,candidates} = prepareLinkMaterial({...tutorialVideo,evidence:"transcript",text});
  assert.ok(candidates.every(candidate=>candidate.draft.kind === "Prompt"));
  assert.deepEqual(analysis.rows.map(row=>row.role),["note","note"]);
});

test("keeps two explicitly labeled prompts on the same screen as independent candidates", () => {
  const first = "Write a three-sentence product description.";
  const second = "Return a plain text title.";
  const {analysis,candidates} = previewFrames([{start:5,text:["Prompt:",first,"提示词",second].join("\n")}]);
  assert.deepEqual(candidates.map(({id,draft})=>[id,draft.body]),[["prompt",first],["prompt-2",second]]);
  assert.notEqual(candidates[0].draft.title,candidates[1].draft.title);
  assert.deepEqual(candidates.map(({draft})=>draft.selected.map(line=>analysis.rows.find(row=>row.line===line)?.text)),[[first],[second]]);
});

test("continues looking for on-screen prompts after a cropped task anchor", () => {
  const valid = "你的任务是从反馈中提取主要问题。";
  const {candidates} = previewFrames([{start:18,text:"你的任务是1.09)[\n" + valid}]);
  assert.deepEqual(candidates.map(({draft})=>draft.body),[valid]);
});

const stableTask = "You are an editor creating public summaries from supplied reports. Return useful conclusions in clear language.";

test("does not merge an affirmative inclusion rule with its negation", () => {
  const {candidates} = previewFrames([
    {start:31,text:"Prompt:\n" + stableTask + "\nDo include personal names."},
    {start:32,text:"Prompt:\n" + stableTask + "\nDo not include personal names."},
  ]);
  assert.deepEqual(candidates.map(({draft})=>draft.body.split("\n").at(-1)),["Do include personal names.","Do not include personal names."]);
});

test("does not merge opposite inequalities in otherwise similar prompts", () => {
  const {analysis,candidates} = previewFrames([
    {start:31,text:"Prompt:\n" + stableTask + "\nKeep entries only when x >= y."},
    {start:32,text:"Prompt:\n" + stableTask + "\nKeep entries only when x <= y."},
  ]);
  assert.deepEqual(candidates.map(({draft})=>draft.body.split("\n").at(-1)),["Keep entries only when x >= y.","Keep entries only when x <= y."]);
  assert.deepEqual(candidates.map(({draft})=>draft.selected.map(line=>analysis.rows.find(row=>row.line===line)?.text)),
    [[stableTask,"Keep entries only when x >= y."],[stableTask,"Keep entries only when x <= y."]]);
});

test("a second explicit numeric bound can distinguish near-identical on-screen prompts", () => {
  const {candidates} = previewFrames([3,5].map((count,index)=>({start:31 + index,
    text:"Prompt:\n" + stableTask + "\nUse at most 120 words. Keep at most " + count + " sentences."})));
  assert.deepEqual(candidates.map(({draft})=>draft.body.split("\n").at(-1)),[
    "Use at most 120 words. Keep at most 3 sentences.","Use at most 120 words. Keep at most 5 sentences.",
  ]);
});

test("a slide instruction label alone cannot promote table headers into a prompt", () => {
  const {analysis,candidates} = previewFrames([{start:14,text:"指令\n产品 部门 评价摘要"}]);
  assert.deepEqual(candidates,[]);
  assert.deepEqual(analysis.rows.map(row=>row.text),["指令","产品 部门 评价摘要"]);
});

test("preserves an explicit prompt's requested Markdown schema and stops before its example output", () => {
  const schema = ["| Product | Department | Summary |","| --- | --- | --- |","| {{product}} | {{department}} | {{summary}} |"];
  const body = ["You are a feedback analyst.","Use the following output schema:",...schema];
  const {analysis,candidates} = previewFrames([{start:12,text:["Prompt:",...body,"Model output:",...schema.slice(0,2),
    "| Lamp | Shipping | Delivered early |"].join("\n")}]);
  assert.deepEqual(candidates.map(({draft})=>draft.body),[body.join("\n")]);
  assert.deepEqual(analysis.rows.filter(row=>candidates[0].draft.selected.includes(row.line)).map(row=>row.text),body);
});

test("keeps the final batch prompt's visible process and product schema as a separate variant", () => {
  const title = "你的任务是从电商网站的客户评价提取所需的信息";
  const departments = "分别提供给客服部，运输部，定价部参考。";
  const slide = [title,departments,"第1条评价","第2条评价","第3条评价","第4条评价"];
  const final = [title + "，分别提供给客服部，运输部，定价部","参考。",
    "1. 需要提取的所有评价在三连接号内，评价使用“--“进行分隔。",
    "2.每次从一个评价中仔细的提取每个部门所需要的信息，生成评价摘要，摘要不超过30个",
    "字",
    "3. 将提取出的信息使用表格进行输出：产品、部门，评价摘要",
    "用以下格式进行输出","第1个商品名","从第1个商品中评价中提取出的表格",
    "第2个商品名","从第1个商品中评价中提取出的表格"];
  const {analysis,candidates} = previewFrames([
    {start:123.53,text:["指令",...slide].join("\n")},
    {start:128.429,text:[...final,"-=","我为女儿买了一个熊猫毛绒玩具。"].join("\n")},
  ]);
  assert.deepEqual(candidates.map(({draft})=>[draft.kind,draft.body]),[["Prompt",slide.join("\n")],["Prompt",final.join("\n")]]);
  assert.equal(new Set(candidates.map(({draft})=>draft.title)).size,2);
  for (const [index,{draft}] of candidates.entries()) {
    const rows = analysis.rows.filter(row=>draft.selected.includes(row.line));
    assert.deepEqual(rows.map(row=>row.start),draft.selected.map(()=>[123.53,128.429][index]));
    assert.deepEqual(rows.map(row=>row.text),[slide,final][index]);
  }
});

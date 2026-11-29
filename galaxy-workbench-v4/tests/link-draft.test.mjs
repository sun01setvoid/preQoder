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

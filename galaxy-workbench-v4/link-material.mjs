import { hasLinkCredentials } from "./material-storage.mjs";
import { siteProfile, showcaseLink } from "./release-profile.mjs";
import { normalize, parseAssetFile } from "./library.mjs";
import { materialURL } from "./material-storage.mjs";
import { composeDraft, hasSubstantiveStep, inspectMaterial } from "./materials.mjs";
import { splitOcrText } from "./ocr-layout.mjs";
import { addVideoPictures } from "./video-material.mjs";

export const linkEvidenceLabels = {
  article: "网页正文", subtitles: "视频字幕", transcript: "音轨转录", description: "视频简介", unavailable: "待补原文",
  supplemental: "手动补充", frames:"画面 OCR",
};

const promptLabel = /^(?:#{1,6}\s+)?(?:(?:system\s+|user\s+)?prompt(?:\s+template)?|(?:系统)?提示词(?:模板|示例)?)(?:\s*[：:]\s*(.*))?$/i;
const roleInstruction = /^(?:你是|请扮演|你的任务是|你现在是|(?:act|behave) as\b|you are\b|your task is\b)/i;
const spokenStep = /^(?:(?:首先|接下来|然后|其次|最后)[，、:\s，：]|(?:next|then|first|finally)[,:\s])/i;
const fence = /^(`{3,}|~{3,})/;
const fieldRoles = new Set(["input","constraint","step","output"]);

export function normalizeLinkPreview(value) {
  const url = materialURL(value?.url);
  const originalUrl = materialURL(value?.originalUrl);
  const localVideo = value?.type === "video" && value.platform === "本机视频";
  if ((!url && !localVideo) || !["web","video"].includes(value.type) || !Object.hasOwn(linkEvidenceLabels, value.evidence) ||
      typeof value.text !== "string") throw new Error("链接服务返回了无法读取的结果。");
  const clip = (name, limit) => typeof value[name] === "string" ? value[name].trim().slice(0,limit) : "";
  return {
    url, type:value.type, evidence:value.evidence, platform:clip("platform",35) || "网页",
    title:clip("title",100) || (url ? new URL(url).hostname : "本机视频"), author:clip("author",100), notice:clip("notice",300),
    pictureNotice:clip("pictureNotice",300),
    pictureFocus:Number.isFinite(value.pictureFocus) ? Math.round(value.pictureFocus * 1000) : NaN,
    pictureRefined:Array.isArray(value.pictureRefined) ? value.pictureRefined.slice(0,8)
      .filter(Number.isFinite).map(time=>Math.round(time * 1000)) : [],
    text:value.text,
    ...(originalUrl && originalUrl !== url ? {originalUrl} : {}),
  };
}

function explicitPrompt(rows, original) {
  const markerIndex = rows.findIndex(row => promptLabel.test(row.text));
  if (markerIndex < 0) {
    const start = rows.find(row => roleInstruction.test(row.text) && !row.heading);
    return start ? {body:start.text, selected:[start.line]} : null;
  }
  const marker = rows[markerIndex];
  const inline = marker.text.match(promptLabel)[1]?.trim();
  const picked = [];
  let quoted = "";
  for (const row of rows.slice(markerIndex + 1, markerIndex + 38)) {
    const marks = fence.exec(row.text)?.[1];
    if (marks && !quoted) {
      if (picked.length) break;
      quoted = marks;
      continue;
    }
    if (quoted && marks?.[0] === quoted[0] && marks.length >= quoted.length && row.text === marks) break;
    if (!quoted && row.heading) break;
    picked.push(row);
  }
  const lines = original && picked.length
    ? original.slice(picked[0].line - 1, picked.at(-1).line)
    : picked.map(row => row.text);
  const body = [inline, lines.join("\n")].filter(Boolean).join("\n").trim();
  if (!body) return null;
  return {body, selected:[...(inline ? [marker.line] : []), ...picked.map(row => row.line)]};
}

const pictureDivider = /^(?:[-‐‑–—−]\s*){2,}$/;
const exampleHeading = /^(?:#{1,6}\s+)?(?:[【\[]\s*)?(?:示例|例子|原始评价|样例|短摘要|示范|回答|模型输出|examples?|sample input|assistant response|model output)(?:[\s】\]：:]|$)/i;
const pictureChrome = /^(?:new chat\b|send a message\b|model\s*[:：]|chatgpt may produce\b|https?:\/\/|chat\.openai\.com\b|\[?温度值\s*[:：])/i;
const pictureInstruction = /^(?:输入|输出|格式|限制|约束|注意|需要|只(?:能|需|输出|返回|保留)|仅|请|每[个条次段项]|分别(?:提供|发送|输出|列出)|使用|采用|根据|按照|基于|保留|提供|描述|返回|列出|最多|最少|至少|不要|必须|禁止|如果|把|将|summarize\b|extract\b|return\b|output\b|give\b|only\b|include\b|use\b|keep\b|do (?:not\b|include\b|omit\b|exclude\b)|omit\b|exclude\b|for each\b|when\b|limit\b|format\b|input\b|constraint\b)/i;
const inputPlaceholder = /^(?:第[\d一二三四五六七八九十n]+条(?:客户)?(?:评价|评论|记录|样本|输入)|(?:review|record|input)\s+\d+)[。.]?$/i;
const sentenceEnd = /[。.!！?？;；]$/;
const pictureLengthLimit = /(最多|至多|最少|至少|不超过|不多于|不少于|at most|at least|no more than|up to)[^\d\n]{0,5}(\d+)\s*个?(字|字符|词|句|条|行|列|项|字段|words?|chars?|characters?|tokens?|lines?|items?|sentences?|rows?|fields?|examples?|tags?)/i;
const slideInstruction = /^(?:#{1,6}\s+)?指令(?:\s*(?:[：:]\s*|\s+)(.*))?$/;
const schemaInstruction = /^(?:#{1,6}\s+)?(?:(?:输出(?:格式|字段|表头)|(?:使用|用|按(?:照)?)以下格式(?:进行)?输出)|(?:(?:use|follow)\s+(?:the\s+)?(?:following\s+)?)?(?:output|response)\s+(?:schema|format|columns)\b)/i;
const schemaPlaceholder = /^(?:第\d+个[^，。\n]{1,16}(?:名|名称)|从第\d+个[^，。\n]{1,50}(?:提取|生成|输出)[^，。\n]{0,14}(?:表格|摘要))[。.]?$/;
const comparison = /([\p{L}\p{N}_]+)\s*(>=|<=|==|!=|[≥≤≠<>])\s*([\p{L}\p{N}_]+)/gu;
const negativeInstruction = /(?:\b(?:do not|don['’]t|must not|should not|never|cannot|can['’]t)\b\s*|不要|禁止|不得|不许|不允许|切勿|不能)([^。\n!?.;；]+)/gi;

function pictureText(text) {
  return text.normalize("NFKC").replace(/(?<=\p{Script=Han})\s+(?=[\p{Script=Han}\d])|(?<=\d)\s+(?=\p{Script=Han})/gu,"");
}

function picturePromptMarker(row) {
  return promptLabel.exec(row.text) || slideInstruction.exec(row.text);
}

function pictureInputTemplate(rows, from) {
  const picked = [];
  let placeholders = 0;
  for (const row of rows.slice(from)) {
    const text = pictureText(row.text);
    if (inputPlaceholder.test(text)) placeholders++;
    else if (!pictureDivider.test(text)) break;
    picked.push(row);
  }
  return placeholders >= 2 ? picked : [];
}

function picturePrompt(rows, start) {
  const marker = picturePromptMarker(rows[start]);
  const inline = marker?.[1]?.trim();
  const picked = [];
  const body = [];
  if (inline || !marker) {
    picked.push(rows[start]);
    body.push(inline || rows[start].text);
  }
  let template = [];
  let quoted = false;
  let schema = false;
  for (let index = start + 1; index < rows.length; index++) {
    const row = rows[index];
    const text = pictureText(row.text);
    if (pictureDivider.test(text) || inputPlaceholder.test(text)) {
      template = pictureInputTemplate(rows,index);
      break;
    }
    if (marker && fence.test(text)) {
      if (quoted || picked.length) break;
      quoted = true;
      continue;
    }
    // Slide labels can land beside the first instruction when OCR orders boxes by height.
    if (!marker && index === start + 1 && /^指令\s*[:：]?$/.test(text)) continue;
    const schemaHeader = schemaInstruction.test(text);
    if (exampleHeading.test(text) || picturePromptMarker(row) || (row.heading && !quoted && !schemaHeader)) break;
    if (!marker && roleInstruction.test(text)) break;
    if (pictureChrome.test(text)) {
      if (picked.length) break;
      continue;
    }
    if (text.startsWith("|")) {
      const table = schema && splitOcrText(rows.slice(index).map(entry=>entry.text).join("\n"))[0];
      if (table?.type !== "table") break;
      const entries = rows.slice(index,index + 2 + table.rows.length);
      body.push(...entries.map(entry=>entry.text));
      picked.push(...entries);
      index += entries.length - 1;
      schema = false;
      continue;
    }
    const previous = pictureText(body.at(-1) || "");
    const wrapped = !sentenceEnd.test(previous) && !/[：:]/.test(previous) &&
      (/\p{Script=Han}{2,}/u.test(text) || /[a-z]{2,}\s+[a-z]{2,}/i.test(text));
    const limitUnit = /\d+\s*个?$/.test(previous) && /^(?:字|词|句|行|列|项)[。.]?$/.test(text);
    const placeholder = schema && schemaPlaceholder.test(text);
    const directive = pictureInstruction.test(text) || pictureLengthLimit.test(text) || row.role === "step" ||
      schemaHeader || placeholder || limitUnit || (marker && roleInstruction.test(text));
    if (picked.length && !quoted && !directive && !wrapped) break;
    body.push(row.text);
    picked.push(row);
    schema = schemaHeader || placeholder;
  }
  if (!body.length) return null;
  const primary = pictureText(body[0]);
  if (slideInstruction.test(rows[start].text) && !roleInstruction.test(primary) &&
      !pictureInstruction.test(primary) && !hasSubstantiveStep(primary)) return null;
  const instructions = body.join("\n");
  const compact = pictureText(instructions);
  const payload = compact.replace(roleInstruction,"").replace(/[^\p{L}]/gu,"");
  if (payload.length < (marker ? 4 : 2) || (!marker && /[?？]$/.test(compact))) return null;
  const verb = primary.match(/提取|抽取|摘录|extract\b|总结|概括|摘要|summari[sz]e\b/i)?.[0] || "";
  const action = /提取|抽取|摘录|extract/i.test(verb) ? "extract" : verb ? "summary" : "";
  const department = /分别(?:提供|发送)给|分部门|按部门|客服部|运输部|定价部|(?:by|for each) department\b/i.test(compact);
  const scope = template.length || /(?:多条|所有)(?:评价|评论)|逐条|每(?:条评价|个商品|次从一[条个]评价)|each (?:customer )?review/i.test(compact) ? "batch" :
    department ? "department" : /总结[为成]?[2-9]个/i.test(primary) ? "multiple" :
    /(?:一个|1个)短?摘要|一条(?:评价|评论)|单条|a single\b/i.test(primary) ? "single" : "";
  const limits = [...compact.matchAll(new RegExp(pictureLengthLimit,"gi"))].map(([,limit,quantity,unit])=>{
    const bound = /^(?:最少|至少|不少于|at least)$/i.test(limit) ? "min" : "max";
    return bound + ":" + quantity + ":" + unit.toLowerCase();
  });
  const operators = {"≥":">=","≤":"<=","≠":"!="};
  const comparisons = [...compact.matchAll(comparison)].map(([,left,operator,right])=>left + (operators[operator] || operator) + right);
  const negations = [...new Set([...compact.matchAll(negativeInstruction)].map(([,clause])=>
    clause.toLowerCase().replace(/[^\p{L}\p{N}]/gu,"").slice(0,24)))].sort().join("|");
  const format = compact.match(/(?:表格|\b(?:JSON|CSV|Markdown|XML|YAML|plain text)\b)/i)?.[0].toLowerCase() || "";
  const language = compact.match(/(?:输出|使用|返回|以|\bin)\s*(中文|英文|英语|Chinese\b|English\b)/i)?.[1]?.toLowerCase() || "";
  let title = "";
  if (/评价|评论|\breviews?\b/i.test(compact)) {
    const batch = scope === "batch" ? "批量" : "";
    if (action === "extract") title = (department ? "按部门" : "") + batch + "提取评价信息";
    if (action === "summary") title = department ? "分部门" + batch + "评价摘要" :
      scope === "single" ? "单条评价短摘要" : batch + "评价摘要";
  }
  const full = [instructions,...template.map(row=>row.text)].join("\n");
  return {
    title, start:rows[start].start, stamp:rows[start].label.split(" · ")[0],
    body:full, selected:[...picked,...template].map(row=>row.line),
    traits:{action,scope,format,language}, limits, comparisons, negations,
    signature:pictureText(full).toLowerCase().replace(/[^\p{L}\p{N}]/gu,""),
    completeness:body.length * 2 + (template.length ? 3 : 0) + (action ? 2 : 0) + (limits.length ? 2 : 0) + (format ? 2 : 0),
  };
}

function picturePrompts(rows) {
  const prompts = [];
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    if (!picturePromptMarker(row) && (row.heading || !roleInstruction.test(pictureText(row.text)))) continue;
    const prompt = picturePrompt(rows,index);
    if (!prompt) continue;
    prompts.push(prompt);
    const last = prompt.selected.at(-1);
    while (index + 1 < rows.length && rows[index + 1].line <= last) index++;
  }
  return prompts;
}

function conflictingConstraints(left, right) {
  return left.some(item=>!right.includes(item)) && right.some(item=>!left.includes(item));
}

function picturePromptMatches(left, right) {
  if (Object.keys(left.traits).some(key=>left.traits[key] && right.traits[key] && left.traits[key] !== right.traits[key]) ||
      left.negations !== right.negations || conflictingConstraints(left.limits,right.limits) ||
      conflictingConstraints(left.comparisons,right.comparisons)) return false;
  const [short,long] = [left.signature,right.signature].sort((a,b)=>a.length - b.length);
  if (short === long || (short.length >= 12 && long.includes(short))) return true;
  if (short.length < long.length * .72) return false;
  const pairs = value => {
    const characters = [...value];
    return new Set(characters.slice(1).map((character,index)=>characters[index] + character));
  };
  const shortPairs = pairs(short);
  const longPairs = pairs(long);
  const shared = [...shortPairs].filter(pair=>longPairs.has(pair)).length;
  return 2 * shared >= .86 * (shortPairs.size + longPairs.size);
}

function rankedPicturePrompts(prompts, focus, refined) {
  const groups = [];
  for (const prompt of prompts) {
    const matched = groups.find(group => group.every(member=>picturePromptMatches(member,prompt)));
    if (matched) matched.push(prompt);
    else groups.push([prompt]);
  }
  const focused = prompt => Math.round(prompt.start * 1000) === focus;
  const representatives = groups.map(group => {
    const score = prompt => prompt.completeness + Math.min(5,prompt.signature.length / 30) +
      group.filter(member=>member.signature === prompt.signature).length * 3;
    const reviewed = prompt => refined.includes(Math.round(prompt.start * 1000));
    const [prompt] = [...group].sort((left,right)=>Number(focused(right)) - Number(focused(left)) ||
      Number(reviewed(right)) - Number(reviewed(left)) || score(right) - score(left) || left.start - right.start);
    return {prompt, support:group.length};
  });
  return representatives.sort((left,right)=>Number(focused(right.prompt)) - Number(focused(left.prompt)) ||
    right.support - left.support || left.prompt.start - right.prompt.start).map(item=>item.prompt);
}

function workflowName(title, url) {
  const readable = normalize(title).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50).replace(/-$/,"");
  let id = 2166136261;
  for (const char of url) id = Math.imul(id ^ char.codePointAt(0),16777619);
  return (readable || "link-workflow") + "-" + (id >>> 0).toString(36);
}

export function prepareLinkMaterial(input, defaults = {}) {
  const source = normalizeLinkPreview(input);
  const timed = ["subtitles","transcript","frames"].includes(source.evidence);
  const name = source.title.slice(0,timed ? 86 : 90) + (timed ? ".vtt" : "");
  if (!source.text.trim() || source.evidence === "unavailable") return {source, name, analysis:null, candidates:[]};
  const parsed = inspectMaterial(source.text,name,{detectLinks:false,videoEvidence:timed && Boolean(source.pictureNotice)});
  if (parsed.kind !== "text") return {source, name, analysis:null, candidates:[]};
  const analysis = {...parsed, input:parsed.text, title:source.title.slice(0,72), rows:parsed.rows.map(row => {
    if (row.channel === "picture" || row.role !== "note" || row.heading) return row;
    const transition = spokenStep.exec(row.text);
    return transition && (source.type !== "video" || hasSubstantiveStep(row.text.slice(transition[0].length)))
      ? {...row,role:"step"} : row;
  })};
  const base = { title:analysis.title, body:"", kind:"Prompt", selected:[], skillName:"", related:"", group:defaults.group || "imports", ...defaults };
  const candidates = [];
  const add = (id,label,fields) => {
    candidates.push({id,label, selected:candidates.length === 0, draft:{...base,...fields}});
  };
  if (source.evidence === "article" && /^---[ \t]*\n/.test(analysis.text)) {
    try {
      const definition = parseAssetFile("Skill","SKILL.md",analysis.text);
      const body = analysis.text.replace(/^---[ \t]*\n[\s\S]*?\n---[ \t]*(?:\n|$)/,"").trim()
        .replace(/^#[ \t]+[^\n]*(?:\n|$)/,"").trim();
      if (body) {
        const selected = analysis.rows.filter(row=>!row.heading && row.text !== "---").slice(0,16).map(row=>row.line);
        add("skill","原文中的 Skill",{kind:"Skill 草稿",title:definition.title.slice(0,72),skillName:definition.name,body,selected});
        const materialName = source.title === new URL(source.url).hostname ? definition.name + " · SKILL.md" : name;
        return {source,name:materialName,analysis,candidates};
      }
    } catch {
      // YAML in an article is not necessarily an Agent Skill.
    }
  }
  const frames = Map.groupBy(analysis.rows.filter(row=>row.channel === "picture"),row=>row.start);
  const observed = [...frames.values()].flatMap(picturePrompts);
  const pictures = rankedPicturePrompts(observed,source.pictureFocus,source.pictureRefined);
  const quote = analysis.rows.filter(row=>row.channel !== "picture");
  const prompt = pictures.length ? null : explicitPrompt(quote,timed ? null : analysis.text.split("\n"));
  const isolated = new Set([...observed.flatMap(item=>item.selected),...(prompt?.selected || [])]);
  const hasField = row => !row.heading && !isolated.has(row.line) && fieldRoles.has(row.role);
  const steps = rows => rows.filter(row=>row.role === "step").length;
  const writtenOutline = quote.filter(hasField);
  const pictureOutline = [...frames.values()].map(rows=>rows.filter(hasField))
    .filter(rows=>steps(rows) >= 2).sort((left,right)=>steps(right) - steps(left))[0];
  const relevant = steps(writtenOutline) >= 2 ? writtenOutline : pictureOutline || writtenOutline;
  const counts = {input:3,constraint:4,step:8,output:4};
  const ordered = relevant.filter(row=>counts[row.role]-- > 0);
  const selected = ordered.map(row=>row.line);
  const outline = composeDraft(analysis.rows,selected);
  if (pictures.length) {
    const names = Map.groupBy(pictures,item=>item.title || base.title);
    pictures.forEach((item,index)=>{
      const name = item.title || base.title;
      const sameTitle = names.get(name);
      const sameFrame = sameTitle.filter(prompt=>prompt.stamp === item.stamp);
      const suffix = sameTitle.length === 1 ? "" : " · " + item.stamp +
        (sameFrame.length > 1 ? " · " + (sameFrame.indexOf(item) + 1) : "");
      const title = name.slice(0,72 - suffix.length) + suffix;
      add(index ? "prompt-" + (index + 1) : "prompt","原画面里的 Prompt",{title,body:item.body,selected:item.selected});
    });
  } else if (prompt) add("prompt","原文中的 Prompt",prompt);
  else if (outline) add("prompt","从原文整理的 Prompt",{body:outline,selected});
  else if (source.evidence !== "description") {
    const samples = quote.filter(row=>!row.heading && row.channel !== "description" && row.text.length >= 12 && !fence.test(row.text)).slice(0,6);
    if (samples.length) {
      const picks = samples.map(row=>row.line);
      add("prompt","基于原文的整理提示词",{
        body:"根据以下原文，整理「" + analysis.title + "」的可复用要点。保留已有步骤和约束，将缺失信息标为待确认。\n\n" +
          composeDraft(analysis.rows,picks), selected:picks,
      });
    }
  }
  if (steps(ordered) >= 2) {
    add("skill","从原文步骤整理的 Skill",{
      kind:"Skill 草稿", title:(analysis.title.slice(0,64) + " · 操作流程"),
      skillName:workflowName(analysis.title,source.url || name), body:outline, selected,
    });
  }
  return {source,name,analysis,candidates};
}

export function selectOcrReviewFrames(source, scan) {
  const { source:merged } = addVideoPictures(source,scan);
  const { analysis,candidates } = prepareLinkMaterial(merged);
  const rows = new Map(analysis?.rows.map(row => [row.line,row]));
  const prompts = candidates.filter(candidate => candidate.id.startsWith("prompt"));
  const tableFrames = scan.frames.flatMap(frame =>
    splitOcrText(frame.text).filter(block => block.type === "table")
      .map(table => ({
        time:frame.start,
        key:table.header.join("|").normalize("NFKC").replace(/\s+/g,"").toLowerCase(),
        cells:table.rows.flat().filter(Boolean).length,
      }))
  ).filter(table => table.cells >= 4).sort((left,right)=>right.cells - left.cells || left.time - right.time);
  const largestBySchema = [];
  for (const table of tableFrames) {
    if (!largestBySchema.some(selected => selected.key === table.key)) largestBySchema.push(table);
    if (largestBySchema.length === 2) break;
  }
  const targets = new Map(largestBySchema.map(({time})=>{
    const stamp = Math.round(time * 1000);
    return [stamp,{time:stamp / 1000,prompts:[]}];
  }));
  for (const {draft} of prompts) {
    const row = draft.selected.map(line => rows.get(line)).find(entry => entry?.channel === "picture");
    if (!row) continue;
    const stamp = Math.round(row.start * 1000);
    if (!targets.has(stamp)) {
      if (targets.size >= 8 || (prompts.length < 2 && draft.body.length < 72)) continue;
      targets.set(stamp,{time:stamp / 1000,prompts:[]});
    }
    targets.get(stamp).prompts.push(draft.body);
  }
  return [...targets.values()];
}

async function readLink(url, signal, mode) {
  const target = new URL(url);
  if (hasLinkCredentials(target)) throw new Error("这个地址可能含有访问凭证。请分享不带凭证的公开链接。");
  if (siteProfile === "demo") {
    if (target.href !== showcaseLink || mode) throw new Error("展示站可试用示例链接。请选取本机文件或粘贴原文，也可保存链接待补。");
    const sample = await fetch(showcaseLink, { signal });
    if (!sample.ok) throw new Error("示例材料暂时不可用。");
    return Response.json({url:showcaseLink,platform:"展示样本",type:"web",evidence:"article",
      title:"会议纪要行动项",author:"",notice:"这是随站点发布的示例正文。",text:await sample.text()});
  }
  const reply = await fetch("/api/link-preview", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({url:target.href,...(mode ? {mode} : {})}), signal,
  });
  if (!reply.ok) {
    const result = await reply.json().catch(()=>null);
    throw new Error(result?.error || "请通过 preQoder 本机服务打开工作台以读取链接。");
  }
  return reply;
}

export async function fetchLinkPicture(url, signal) {
  const reply = await readLink(url,signal,"picture");
  if (!/^video\/(?:mp4|webm)(?:\s*;|$)/i.test(reply.headers.get("content-type") || "")) {
    throw new Error("链接没有返回浏览器可读取的公开画面。");
  }
  return reply.blob();
}

export async function fetchLinkPreview(url, signal) {
  return (await readLink(url,signal)).json();
}

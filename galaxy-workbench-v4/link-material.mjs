import { normalize, parseAssetFile } from "./library.mjs";
import { materialURL } from "./material-storage.mjs";
import { composeDraft, inspectMaterial } from "./materials.mjs";

export const linkEvidenceLabels = {
  article: "网页正文", subtitles: "视频字幕", transcript: "音轨转录", description: "视频简介", unavailable: "待补原文",
  supplemental: "手动补充",
};

const promptLabel = /^(?:#{1,6}\s+)?(?:(?:system\s+|user\s+)?prompt(?:\s+template)?|(?:系统)?提示词(?:模板|示例)?)(?:[：:]\s*(.*))?$/i;
const roleInstruction = /^(?:你是|请扮演|你的任务是|你现在是|(?:act|behave) as\b|you are\b|your task is\b)/i;
const spokenStep = /^(?:(?:首先|接下来|然后|其次|最后)[，、:\s，：]|(?:next|then|first|finally)[,:\s])/i;
const fence = /^(`{3,}|~{3,})/;
const fieldRoles = new Set(["input","constraint","step","output"]);

export function normalizeLinkPreview(value) {
  const url = materialURL(value?.url);
  const originalUrl = materialURL(value?.originalUrl);
  if (!url || !["web","video"].includes(value.type) || !Object.hasOwn(linkEvidenceLabels, value.evidence) ||
      typeof value.text !== "string") throw new Error("链接服务返回了无法读取的结果。");
  const clip = (name, limit) => typeof value[name] === "string" ? value[name].trim().slice(0,limit) : "";
  return {
    url, type:value.type, evidence:value.evidence, platform:clip("platform",35) || "网页",
    title:clip("title",100) || new URL(url).hostname, author:clip("author",100), notice:clip("notice",300),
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

function workflowName(title, url) {
  const readable = normalize(title).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50).replace(/-$/,"");
  let id = 2166136261;
  for (const char of url) id = Math.imul(id ^ char.codePointAt(0),16777619);
  return (readable || "link-workflow") + "-" + (id >>> 0).toString(36);
}

export function prepareLinkMaterial(input, defaults = {}) {
  const source = normalizeLinkPreview(input);
  const timed = ["subtitles","transcript"].includes(source.evidence);
  const name = source.title.slice(0,timed ? 86 : 90) + (timed ? ".vtt" : "");
  if (!source.text.trim() || source.evidence === "unavailable") return {source, name, analysis:null, candidates:[]};
  const parsed = inspectMaterial(source.text,name,{detectLinks:false});
  if (parsed.kind !== "text") return {source, name, analysis:null, candidates:[]};
  const analysis = {...parsed, input:parsed.text, title:source.title.slice(0,72), rows:parsed.rows.map(row =>
    row.role === "note" && !row.heading && spokenStep.test(row.text) ? {...row,role:"step"} : row)};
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
  const prompt = explicitPrompt(analysis.rows,timed ? null : analysis.text.split("\n"));
  const isolated = new Set(prompt?.selected);
  const relevant = analysis.rows.filter(row=>!row.heading && !isolated.has(row.line) && fieldRoles.has(row.role));
  const counts = {input:3,constraint:4,step:8,output:4};
  const ordered = relevant.filter(row=>counts[row.role]-- > 0);
  const selected = ordered.map(row=>row.line);
  const outline = composeDraft(analysis.rows,selected);
  if (prompt) add("prompt","原文中的 Prompt",prompt);
  else if (outline) add("prompt","从原文整理的 Prompt",{body:outline,selected});
  else if (source.evidence !== "description") {
    const samples = analysis.rows.filter(row=>!row.heading && row.text.length >= 12 && !fence.test(row.text)).slice(0,6);
    if (samples.length) {
      const picks = samples.map(row=>row.line);
      add("prompt","基于原文的整理提示词",{
        body:"根据以下原文，整理「" + analysis.title + "」的可复用要点。保留已有步骤和约束，将缺失信息标为待确认。\n\n" +
          composeDraft(analysis.rows,picks), selected:picks,
      });
    }
  }
  if (ordered.filter(row=>row.role === "step").length >= 2) {
    add("skill","从原文步骤整理的 Skill",{
      kind:"Skill 草稿", title:(analysis.title.slice(0,64) + " · 操作流程"),
      skillName:workflowName(analysis.title,source.url), body:outline, selected,
    });
  }
  return {source,name,analysis,candidates};
}

export async function fetchLinkPreview(url, signal) {
  const reply = await fetch("/api/link-preview", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({url}), signal,
  });
  const result = await reply.json().catch(()=>null);
  if (!reply.ok) {
    throw new Error(result?.error || "请通过 preQoder 本机服务打开工作台以读取链接。");
  }
  return result;
}

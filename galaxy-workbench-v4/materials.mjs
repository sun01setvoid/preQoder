import { maxTextBytes, normalize, parseAssetFile, readLocalText } from "./library.mjs";
import { maxVideoEvidenceBytes, videoDescriptionNote, videoPictureCue } from "./video-material.mjs";

const localExtension = /\.(?:md|txt|srt|vtt)$/i;
const pdfExtension = /\.pdf$/i;
const imageExtension = /\.(?:png|jpe?g)$/i;
export const materialExtensions = ".md,.txt,.srt,.vtt,.pdf,.png,.jpg,.jpeg";
export const maxBatchFiles = 30;
export const evidencePageSize = 12;
const encoder = new TextEncoder();
export const evidenceLabels = { input: "输入", constraint: "限制", step: "步骤", output: "输出", note: "原文", title: "标题" };

const rules = [
  ["title", /^标题[：:]/],
  ["input", /^(?:输入|准备|前置|必备|input\b)/i],
  ["output", /^(?:只输出|输出|验收|产物|交付|结果是|最后(?:要|请)?(?:记录|提交|输出)|output\b|deliverable\b)/i],
  ["constraint", /^(?:限制|注意|例外|遇到|如果|仅限|不要|必须|年份范围|constraint\b)/i],
  ["step", /^(?:第[一二三四五六七八九十百\d]+步|步骤\s*\d*|\d+[.、)）]\s*\S|step\s+\d+)/i],
];

export async function readMaterialFile(file, progress) {
  if (pdfExtension.test(file.name)) {
    const { readPdf } = await import("./pdf-text.mjs");
    return { text: await readPdf(file, (page, pages) => progress?.(`${page}/${pages} 页`)), locked: true };
  }
  if (imageExtension.test(file.name)) {
    const { readPhoto } = await import("./photo-text.mjs");
    return readPhoto(file, progress);
  }
  if (!localExtension.test(file.name)) throw new Error("支持 MD、TXT、SRT、VTT、带文字层的 PDF、PNG 和 JPG。");
  return { text: await readLocalText(file) };
}

function identifyPlatform(url) {
  const host = new URL(url).hostname.toLowerCase();
  const matches = domain => host === domain || host.endsWith("." + domain);
  if (matches("bilibili.com") || matches("b23.tv")) return "B 站";
  if (matches("douyin.com")) return "抖音";
  if (matches("xiaohongshu.com") || matches("xhslink.com")) return "小红书";
  if (matches("feishu.cn") || matches("larksuite.com")) return "飞书";
  return host;
}

function shareLinks(text) {
  const lines = text.split("\n").map(line => line.trim()).filter(Boolean);
  if (!lines.length || lines.length > 30) return [];
  const links = new Map();
  for (const line of lines) {
    const matches = [...line.matchAll(/https?:\/\/[^\s<>"”’\u3000，。；、！]+/gi)];
    if (!matches.length) return [];
    const rest = line.replace(/https?:\/\/[^\s<>"”’\u3000，。；、！]+/gi, "").trim();
    const recognizedText = !rest || /^【[^】]+】[\s。]*$/.test(rest) ||
      /复制.{0,6}(链接|打开)|打开.{0,8}(抖音|小红书|飞书|哔哩哔哩|B 站)|分享链接/i.test(rest);
    if (!recognizedText || rest.length > 220 || rules.slice(1).some(([, pattern]) => pattern.test(rest))) return [];
    for (const match of matches) {
      let url;
      try {
        url = new URL(match[0].replace(/[.，。)）\]}]+$/, ""));
      } catch {
        throw new Error("无法识别这段分享文案里的链接");
      }
      if (url.username || url.password) throw new Error("请使用普通分享链接");
      const platform = identifyPlatform(url.href);
      const title = /【([^】]+)】/.exec(rest)?.[1] || (rest.length > 3 && rest) || `${platform}链接`;
      links.set(url.href, { type: "pending", url: url.href, name: title.slice(0, 90), platform, text: "" });
    }
  }
  return [...links.values()];
}

function cueTime(value) {
  const parts = value.replace(",", ".").split(":").map(Number);
  return parts.reduce((previous, next) => previous * 60 + next, 0);
}

function formatCue(seconds) {
  const whole = Math.floor(seconds);
  const padded = number => String(number).padStart(2, "0");
  return [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60].map(padded).join(":");
}

const pictureStepMarker = /^(?:第[一二三四五六七八九十百\d]+步|步骤\s*\d*|step\s+\d+|\d+(?:[、)）]|\.(?!\d))|(?:首先|接下来|然后|其次|最后)(?=[，、:：]))[\s.、,:：\-]*/i;
const chineseStepAction = /打开|关闭|点击|拖动|选中|选择|设置|准备|上传|下载|输入|输出|导入|导出|添加|删去|删除|去除|替换|修改|编辑|运行|执行|启动|停止|保存|记录|生成|提交|发布|安装|连接|复制|粘贴|核对|检查|确认|验证|读取|获取|搜索|提取|提炼|计算|筛选|过滤|整理|划分|拆分|创建|查询|加载|调整|比较|归纳|提供|编译|移动|缩放|合并|排序|分组|完成/;
const stepContext = /^(?:将|把|按|用|使用|采用|从|对|在|依照|依据|根据|需要|分别|每[个次条]|先|再)/;
const englishStepAction = /^(?:open|close|select|click|choose|set|prepare|upload|download|enter|import|export|add|remove|replace|edit|run|start|stop|save|record|generate|submit|install|connect|copy|paste|verify|check|read|search|extract|calculate|filter|create|load|use|summarize|review|sort|group)\b\s+[\p{L}\p{N}]/iu;

export function hasSubstantiveStep(text) {
  const words = text.normalize("NFKC").trim()
    .replace(/(?<=\p{Script=Han})\s+(?=\p{Script=Han})/gu,"");
  const action = chineseStepAction.exec(words);
  if (!action) return englishStepAction.test(words);
  if (action.index > 0) return stepContext.test(words);
  return /[\p{L}\p{N}]/u.test(words.slice(action[0].length));
}

const captionEntities = {amp:"&", lt:"<", gt:">", nbsp:"\u00a0", lrm:"\u200e", rlm:"\u200f"};
const timeLine = /^((?:\d{1,3}:)?[0-5]\d:[0-5]\d(?:[.,]\d{1,3})?)\s*-->\s*((?:\d{1,3}:)?[0-5]\d:[0-5]\d(?:[.,]\d{1,3})?)(?:\s|$)/;

function analyzeRow(text, inherited = "") {
  const raw = text.trim();
  const header = /^#{1,6}\s+(.*)/.exec(raw);
  const content = raw.replace(/^#{1,6}\s+|^[-*]\s+/, "");
  if (header) {
    const heading = String(header[1]).trim();
    const field = { 输入: "input", 限制: "constraint", 步骤: "step", 操作: "step", 输出: "output", 验收: "output" }[heading];
    return { role: field || "title", heading: true, inherit: field || "" };
  }
  return { role: rules.find(([, pattern]) => pattern.test(content))?.[0] || inherited || "note", heading: false, inherit: inherited };
}

function analyzePictureRow(text, inherited) {
  const row = analyzeRow(text,inherited);
  if (row.heading || !["step","note"].includes(row.role)) return row;
  const words = text.normalize("NFKC").replace(/^[-*]\s+/,"");
  const marker = pictureStepMarker.exec(words);
  const instruction = words.slice(marker?.[0].length || 0);
  const actionable = (marker || inherited === "step") && hasSubstantiveStep(instruction);
  return {...row,role:actionable ? "step" : "note"};
}

export function readEvidence(text, name = "") {
  const raw = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = raw.split("\n");
  const pdf = pdfExtension.test(name);
  const image = imageExtension.test(name);
  const webvtt = !pdf && !image && (/\.vtt(?:\s|$)/i.test(name) || /^WEBVTT(?:\s|$)/.test(raw));
  const sub = webvtt || (!pdf && !image && (/\.srt(?:\s|$)/i.test(name) || lines.some(line => timeLine.test(line.trim()))));
  const rows = [];
  let field = "";
  let page = 0;
  let pageLine = 0;
  let descriptionLine = 0;
  const decode = value => webvtt ? value.replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, key) => captionEntities[key]) : value;
  for (let index = 0; index < lines.length; index++) {
    const value = lines[index].trim();
    if (!value) continue;
    const marker = pdf && /^\[\[PDF PAGE (\d+)\]\]$/.exec(value);
    if (marker) {
      page = Number(marker[1]);
      pageLine = 0;
      field = "";
    } else if (sub) {
      if (webvtt && value === videoDescriptionNote) {
        let inherited = "";
        while (index + 1 < lines.length && lines[index + 1].trim()) {
          const text = decode(lines[++index].trim());
          const parsed = analyzeRow(text,inherited);
          inherited = parsed.inherit;
          rows.push({...parsed,line:index + 1,label:"简介 · 第 " + (++descriptionLine) + " 行",start:null,end:null,text,channel:"description"});
        }
        continue;
      }
      if (/^(NOTE|STYLE|REGION)(?:\s|$)/.test(value)) {
        while (index + 1 < lines.length && lines[index + 1].trim()) index++;
        continue;
      }
      const timing = timeLine.exec(value);
      if (!timing) continue;
      const start = cueTime(timing[1]);
      const end = cueTime(timing[2]);
      const line = index + 2;
      const isPicture = webvtt && videoPictureCue.test(lines[index - 1]?.trim() || "");
      const caption = [];
      for (let next = index + 1; next < lines.length; next++) {
        const nextValue = lines[next].trim();
        if (!nextValue || timeLine.test(nextValue) ||
            (timeLine.test(lines[next + 1]?.trim() || "") && /^\d+$/.test(nextValue))) break;
        caption.push({text:nextValue,line:next + 1});
        index = next;
      }
      if (start >= end || !caption.length) continue;
      if (isPicture) {
        let inherited = "";
        for (const entry of caption) {
          const words = decode(entry.text);
          const parsed = analyzePictureRow(words,inherited);
          inherited = parsed.inherit;
          const ms = String(Math.round(start * 1000) % 1000).padStart(3,"0");
          rows.push({...parsed,line:entry.line,label:formatCue(start) + "." + ms + " · 画面",start,end,text:words,channel:"picture"});
        }
      } else {
        const words = decode(caption.map(entry=>entry.text).join("\n"));
        rows.push({...analyzeRow(words),line,label:formatCue(start),start,end,text:words});
      }
    } else {
      const content = pdf ? value.replace(/^\u2063(?=\[\[PDF PAGE )/, "") : value;
      const parsed = analyzeRow(content, field);
      const label = page ? `第 ${page} 页 · 第 ${++pageLine} 行` : `${image ? "OCR " : ""}第 ${index + 1} 行`;
      rows.push({ ...parsed, line: index + 1, label, start: null, end: null, text: content });
      field = parsed.inherit;
    }
  }
  return rows;
}

export function inspectMaterial(input, name = "", {detectLinks = true, videoEvidence = false} = {}) {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (!text.trim()) throw new Error("请加入可读文本、字幕或分享链接");
  const textLimit = videoEvidence ? maxVideoEvidenceBytes : maxTextBytes;
  if (encoder.encode(text).length > textLimit) {
    throw new Error(videoEvidence ? "视频原文超过 1 MiB，请选取片段。" : "文本超过 128 KiB，请选取与当前任务有关的片段");
  }
  if (/(^%PDF|[\u0000-\u0008\u000e-\u001f])/.test(text)) throw new Error("请先将文件导出为可读文本");
  const links = detectLinks && !pdfExtension.test(name) && !imageExtension.test(name) ? shareLinks(text) : [];
  if (links.length) return { kind: "pending", links };
  const rows = readEvidence(text, name);
  if (!rows.length) throw new Error("没有读到有效正文或字幕时间段");
  const head = rows.find(row => row.role === "title");
  const title = head?.text.replace(/^#{1,6}\s+|^标题[：:]\s*/, "") ||
    name.replace(/\.(md|txt|srt|vtt|pdf|png|jpe?g)$/i, "") || "未命名素材";
  const selected = Object.entries({ input: 3, constraint: 4, step: 8, output: 4 })
    .flatMap(([role, size]) => rows.filter(row => row.role === role && !row.heading).slice(0, size).map(row => row.line));
  return { kind: "text", title: title.slice(0, 72), text, rows, selected };
}

export function composeDraft(rows, selected) {
  const lines = new Set(selected);
  const excerpt = rows.filter(row => lines.has(row.line));
  return ["input", "constraint", "step", "output", "note", "title"].map(role => {
    const entries = excerpt.filter(row => row.role === role);
    return entries.length ? `## ${evidenceLabels[role]}\n` + entries.map(row => "- " + row.text.replace(/\n/g, "\n  ")).join("\n") : "";
  }).filter(Boolean).join("\n\n");
}

export async function readBatchItem(file) {
  const { text, preview } = await readMaterialFile(file);
  const analysis = inspectMaterial(text, file.name);
  if (analysis.kind === "pending") return analysis.links;
  return [{ type: "text", name: file.name, text: analysis.text, ...(preview ? { preview } : {}) }];
}

export function materialReference(material, row) {
  return {
    materialId: material.id, materialName: material.name, ...(material.url ? { url: material.url } : {}),
    line: row.line, label: row.label, text: row.text, start: row.start, end: row.end,
  };
}

export function makeAssetFromDraft(draft, source, material, group, id = crypto.randomUUID()) {
  const name = draft.title.trim();
  const body = draft.body.trim();
  if (!name || !body) throw new Error("请填好资产名称和正文");
  const picked = new Set(draft.selected);
  const rows = source.rows.filter(row => picked.has(row.line));
  const references = rows.map(row => materialReference(material, row));
  const summary = rows.find(row => row.role === "output")?.text || rows.find(row => row.role === "input")?.text ||
    body.split("\n").find(line => !line.startsWith("#") && line.trim())?.replace(/^[-*]\s+/, "") || name;
  const common = { id, group, tags: draft.tags || [], source: { type: "material", label: "素材 · " + material.name, path: material.name } };
  if (draft.kind === "Skill 草稿") {
    if (rows.filter(row => row.role === "step").length < 2) {
      let original;
      try { original = parseAssetFile("Skill", "SKILL.md", source.text); } catch {}
      if (!original || !references.length) throw new Error("请选中至少两个可核对的步骤，或先保存为 Prompt");
    }
    const declared = normalize(draft.skillName).trim();
    if (!declared) throw new Error("请填写 Skill 调用名。");
    const content = `---\nname: ${declared}\ndescription: ${JSON.stringify(summary.slice(0, 250))}\n---\n\n# ${name}\n\n${body}`;
    const fields = parseAssetFile("Skill", "SKILL.md", content);
    return { ...common, kind: "Skill", draft: true, versions: [{
      ...fields, title: name, references, number: 1, createdAt: new Date().toISOString(),
    }] };
  }
  return { ...common, kind: "Prompt", versions: [{
    number: 1, name: "", title: name, description: summary,
    summary: summary.slice(0, 150), aliases: name, line: 1, body, references, createdAt: new Date().toISOString(),
  }] };
}

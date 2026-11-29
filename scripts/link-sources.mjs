import {isUtf8} from "node:buffer";
import {Readability} from "@mozilla/readability";
import {parseHTML} from "linkedom";
import {checkedVideoPicture, linkMediaBytes, LinkReadError} from "./link-api.mjs";

const pageBytes = 2 * 1024 * 1024;
const evidenceBytes = 120 * 1024;
const maxVideoSeconds = 600;
const maxPageTags = 20000;
const biliPages = ["bilibili.com", "b23.tv", "bili2233.cn"];
const biliSubtitles = ["hdslb.com", "bilibili.com", "bilivideo.com"];
const biliAccessCodes = new Set([-101, -403, -412, -10403, 62002, 62004, 62012]);
const biliMedia = ["bilivideo.com", "bilivideo.cn", "acgvideo.com"];
const douyinPages = ["douyin.com", "iesdouyin.com"];
const douyinResources = [...douyinPages, "douyinvod.com", "douyincdn.com", "douyinstatic.com"];
const douyinShareHeaders = {
  "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
};
const unavailableVideo = "该作品当前没有返回可读取的公开字幕或媒体。可补充正文或上传字幕。";
const restrictedVideo = "平台标记该作品需要登录、付费或具备专享权限。可补充你有权使用的字幕。";
const installationNotice = "本机尚未启用语音转录。";
const downloadNotice = "平台未明确提供可下载的公开媒体。";
const durationNotice = "视频时长超过本机转录上限（10 分钟）。";
const pictureDurationNotice = "视频画面读取上限为 10 分钟。可上传你有权使用的视频片段。";
const pictureUnavailable = "这个链接没有可读取的公开视频画面。可上传你有权使用的视频文件。";
const pictureRestricted = "平台对该视频画面要求登录、付费或授权。可上传你有权使用的视频文件。";

function matchesHost(url, domains) {
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return domains.some(domain => host === domain || host.endsWith("." + domain));
}

function parseUrl(value, base) {
  if (typeof value !== "string") return null;
  try { return new URL(value, base); }
  catch { return null; }
}

function publicPlatformResource(value, base, allowHosts) {
  if (typeof value !== "string" || !value.trim()) return null;
  const url = parseUrl(value, base);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port ||
      !matchesHost(url, allowHosts)) return null;
  return url;
}

function clean(value) {
  return typeof value === "string"
    ? value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim()
    : "";
}

function oneLine(value, length) {
  return clean(value).replace(/\s+/g, " ").slice(0, length);
}

function clipUtf8(value, limit) {
  const bytes = Buffer.from(value);
  if (bytes.length <= limit) return {text: value, clipped: false};
  let end = limit;
  while (end > 0 && (bytes[end] & 0xc0) === 0x80) end--;
  return {text: bytes.subarray(0, end).toString("utf8").trimEnd(), clipped: true};
}

function record(url, platform, title, author) {
  return {
    url: url.href,
    platform,
    type: platform === "网页" ? "web" : "video",
    title: oneLine(title, 180) || (platform === "网页" ? url.hostname : platform + "视频"),
    author: oneLine(author, 100),
  };
}

function evidence(source, kind, value, notice, alreadyClipped = false) {
  const {text, clipped} = clipUtf8(clean(value), evidenceBytes);
  return {
    ...source,
    evidence: kind,
    text,
    notice: (notice || "") + (clipped || alreadyClipped ? "已截取至 120 KiB 以内。" : ""),
  };
}

function restricted(source, notice = restrictedVideo) {
  return evidence(source, "unavailable", "", notice);
}

function unavailableSource(source, mode, notice, status = 422) {
  if (mode === "picture") throw new LinkReadError(notice || pictureUnavailable, status);
  return restricted(source, notice);
}

function finishVideo(source, description, reason = "") {
  return description
    ? evidence(source, "description", description, (reason ? reason : "当前未取得时间轴字幕。") + "可读取的内容为作品简介。")
    : restricted(source, reason ? reason + "可补充正文或上传字幕。" : unavailableVideo);
}

function readFailure(error, fallback) {
  if (error?.name === "AbortError") throw error;
  if (error?.status === 403) return "来源暂未向游客开放所需内容。";
  if (error?.status === 413) return "来源超过单次读取大小上限。";
  if (error?.status === 504) return "读取或转录超时。";
  return fallback;
}

function mime(result) {
  return String(result.contentType || "").split(";", 1)[0].trim().toLowerCase();
}

function decodeText(result, html = false) {
  const headerCharset = /\bcharset\s*=\s*["']?([\w-]+)/i.exec(result.contentType || "")?.[1];
  const metaCharset = html && /<meta\b[^>]*?\bcharset\s*=\s*["']?([\w-]+)/i
    .exec(result.body.subarray(0, 1024).toString("latin1"))?.[1];
  const charset = headerCharset || metaCharset || "utf-8";
  try { return new TextDecoder(charset).decode(result.body); }
  catch { return result.body.toString("utf8"); }
}

function parsePage(result) {
  if (mime(result) && !["text/html", "application/xhtml+xml"].includes(mime(result))) return null;
  const source = decodeText(result, true);
  let tags = 0;
  for (const _ of source.matchAll(/<[a-z!/]/gi)) {
    if (++tags > maxPageTags) return null;
  }
  const {document} = parseHTML(source);
  return document.documentElement?.localName === "html" ? document :
    parseHTML("<html><head></head><body>" + source + "</body></html>").document;
}

function meta(document, property) {
  return document.querySelector('meta[property="' + property + '"], meta[name="' + property + '"]')?.getAttribute("content") || "";
}

function parseJSON(value) {
  try { return JSON.parse(value); }
  catch { return null; }
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

function schemaNodes(document) {
  const scripts = document.querySelectorAll('script[type="application/ld+json"]');
  const nodes = Array.from(scripts, script => parseJSON(script.textContent)).flat();
  for (let index = 0; index < nodes.length && index < 1000; index++) {
    const node = nodes[index];
    if (!node || typeof node !== "object") continue;
    for (const key of ["@graph", "mainEntity", "hasPart"]) {
      if (node[key]) nodes.push(...[node[key]].flat().slice(0, 1000 - nodes.length));
    }
  }
  return nodes.slice(0, 1000);
}

const loginTitle = /^(?:just a moment\b|attention required\b|checking your browser\b|access denied\b|forbidden\b|(?:log\s?in|sign\s?in)(?:\s*[|·–—-]|$)|请?(?:登录|验证)(?:后继续|后访问|[ |·–—-]|$)|访问受限|安全验证)/i;
const loginPath = /(?:^|\/)(?:login|signin|sign-in|captcha|access-denied)(?:\/|$)/i;
const hiddenStyle = /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i;
const blocks = new Set("article blockquote dd div dl dt h1 h2 h3 h4 h5 h6 li main ol p section table tr ul".split(" "));

function integerAttribute(element, attribute) {
  const value = element.getAttribute(attribute)?.trim() || "";
  const integer = Number(value);
  return /^[+-]?\d+$/.test(value) && Number.isSafeInteger(integer) ? integer : null;
}

function listItemPrefix(item, numbering) {
  const parent = item.parentElement;
  if (parent?.localName !== "ol") return "- ";
  const reversed = parent.hasAttribute("reversed");
  const index = integerAttribute(item, "value") ?? numbering.get(parent) ?? integerAttribute(parent, "start") ??
    (reversed ? Array.from(parent.children).filter(child => child.localName === "li").length : 1);
  numbering.set(parent, index + (reversed ? -1 : 1));
  return index + ". ";
}

function extractText(root) {
  if (!root) return "";
  const pieces = [];
  const pending = [root];
  const numbering = new Map();
  let needsListText = false;
  while (pending.length) {
    const item = pending.pop();
    if (typeof item === "string") {
      pieces.push(item);
      needsListText = false;
    } else if (item.nodeType === 3) {
      const text = item.textContent.replace(/\s+/g, " ");
      if (needsListText && !text.trim()) continue;
      pieces.push(text);
      needsListText = false;
    } else if (item.nodeType === 1) {
      const tag = item.localName;
      if (tag === "pre") {
        const content = item.textContent.trimEnd();
        let fenceSize = 3;
        for (const match of content.matchAll(/^[ \t]*(~{3,})/gm)) fenceSize = Math.max(fenceSize, match[1].length + 1);
        const codeFence = "~".repeat(fenceSize);
        pieces.push("\n\n", codeFence, "\n", content, "\n", codeFence, "\n\n");
        needsListText = false;
      } else if (tag === "br") {
        if (!needsListText) pieces.push("\n");
      }
      else {
        if (blocks.has(tag)) {
          if (!needsListText || tag === "li") pieces.push("\n");
          pending.push("\n");
        }
        if (/^h[1-6]$/.test(tag)) pieces.push("#".repeat(Number(tag[1])), " ");
        if (tag === "li") {
          pieces.push(listItemPrefix(item, numbering));
          needsListText = true;
        }
        if (tag === "td" || tag === "th") pending.push(" ");
        for (let child = item.lastChild; child; child = child.previousSibling) pending.push(child);
      }
    }
  }
  return clean(pieces.join("").replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]*\n(?:[ \t]*\n)*/g, "\n\n"));
}

function requiresPageAccess(document, url, title) {
  const paywalled = schemaNodes(document).some(node => [false, "false"].includes(node?.isAccessibleForFree));
  return paywalled || loginPath.test(url.pathname) || loginTitle.test(oneLine(title, 180)) ||
    Boolean(document.querySelector("#challenge-form, #cf-challenge-running, #px-captcha"));
}

function readArticle(result) {
  const {url, body} = result;
  const type = mime(result);
  const source = record(url, "网页", "");
  if (type === "text/plain" || type === "text/markdown") {
    const text = clean(decodeText(result));
    if (text) return evidence(source, "article", text, "已读取公开文本。");
  }
  if (type || !isUtf8(body)) {
    if (!["text/html", "application/xhtml+xml"].includes(type)) {
      return restricted(source, "该链接未返回可提取的网页正文或文本。");
    }
  }
  let document;
  try { document = parsePage(result); } catch { /* Malformed or excessively nested markup. */ }
  if (!document) return restricted(source, "页面结构超出可读取范围。");
  const title = meta(document, "og:title") || document.querySelector("title")?.textContent || document.querySelector("h1")?.textContent;
  const author = meta(document, "author") || meta(document, "article:author");
  const withTitle = record(url, "网页", title, author);
  if (requiresPageAccess(document, url, title)) {
    return restricted(withTitle, "网页要求登录、验证或付费后访问。");
  }
  for (const node of document.querySelectorAll("nav, aside, footer, script, style, noscript, template, iframe, svg, form, [hidden], [aria-hidden=true]")) node.remove();
  for (const node of document.querySelectorAll("[style]")) {
    if (hiddenStyle.test(node.getAttribute("style"))) node.remove();
  }
  const main = document.querySelector("article, [itemprop~=articleBody], main, [role=main], #js_content");
  const semanticText = extractText(main);
  let article;
  try {
    article = new Readability(document, {
      maxElemsToParse: maxPageTags, charThreshold: 100, serializer: node => node,
    }).parse();
  } catch { /* Use visible text in a semantic article container when possible. */ }
  const text = extractText(article?.content) || semanticText;
  if (!text || text === clean(title) || /^(?:please enable javascript\b|you need to enable javascript\b|请启用\s*javascript\b)/i.test(text)) {
    return restricted(withTitle, "网页未返回可提取的正文，可粘贴正文继续。");
  }
  return evidence(record(url, "网页", title || article?.title, author || article?.byline), "article", text, "已读取公开网页正文。");
}

function seconds(value) {
  if (typeof value !== "number" && !(typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value))) return NaN;
  return Number(value);
}

function timecode(milliseconds) {
  const pad = (value, size = 2) => String(value).padStart(size, "0");
  const whole = Math.floor(milliseconds / 1000);
  return [pad(Math.floor(whole / 3600)), pad(Math.floor(whole / 60) % 60), pad(whole % 60)].join(":") +
    "." + pad(milliseconds % 1000, 3);
}

function makeVtt(segments) {
  const cues = list(segments).map(segment => ({
    start: Math.round(seconds(segment?.start) * 1000),
    end: Math.round(seconds(segment?.end) * 1000),
    text: clean(segment?.text).replace(/\n(?:[ \t]*\n)+/g, "\n"),
  })).filter(cue => cue.start >= 0 && cue.end > cue.start && cue.end < 3600000000 && cue.text)
    .sort((left, right) => left.start - right.start);
  const header = "WEBVTT\n\n";
  const pieces = [];
  let bytes = Buffer.byteLength(header);
  let clipped = false;
  for (const cue of cues) {
    const timing = timecode(cue.start) + " --> " + timecode(cue.end) + "\n";
    const words = cue.text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const cueSize = Buffer.byteLength(timing + words + "\n\n");
    if (bytes + cueSize > evidenceBytes) {
      clipped = true;
      if (!pieces.length) {
        const initial = clipUtf8(words, evidenceBytes - bytes - Buffer.byteLength(timing) - 2).text;
        pieces.push(timing + initial.replace(/&(?:a|am|amp|l|lt|g|gt)?$/, "") + "\n\n");
      }
      break;
    }
    pieces.push(timing + words + "\n\n");
    bytes += cueSize;
  }
  return {text: pieces.length ? header + pieces.join("") : "", clipped};
}

const timingLine = /^((?:\d{1,3}:)?[0-5]\d:[0-5]\d[.,]\d{3})\s+-->\s+((?:\d{1,3}:)?[0-5]\d:[0-5]\d[.,]\d{3})(?:\s|$)/;

function readCaptionFile(result) {
  const raw = clean(decodeText(result));
  const payload = parseJSON(raw);
  if (Array.isArray(payload?.body)) {
    return payload.body.map(cue => ({start: cue?.from, end: cue?.to, text: cue?.content}));
  }
  if (Array.isArray(payload?.utterances)) {
    return payload.utterances.map(cue => ({
      start: seconds(cue?.start_time) / 1000, end: seconds(cue?.end_time) / 1000, text: cue?.text,
    }));
  }
  if (!/^WEBVTT(?:\s|$)/.test(raw) && !/^\d+\s*\n(?:\d{1,3}:)?\d{2}:\d{2}[,.]\d{3}\s+-->/.test(raw)) return [];
  const segments = [];
  const asSeconds = timestamp => timestamp.replace(",", ".").split(":").reduce((previous, part) => previous * 60 + Number(part), 0);
  for (const block of raw.split(/\n[ \t]*\n/)) {
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue;
    const lines = block.split("\n");
    const index = timingLine.test(lines[0]) ? 0 : 1;
    const timing = timingLine.exec(lines[index] || "");
    if (!timing) continue;
    const text = lines.slice(index + 1).join("\n").replace(/<\/?(?:c|i|b|u|ruby|rt|v|lang)(?:[ .][^>\n]*)?>|<[\d.:]+>/gi, "")
      .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g, (_, entity) => ({amp: "&", lt: "<", gt: ">", nbsp: "\u00a0", lrm: "\u200e", rlm: "\u200f"})[entity]);
    segments.push({start: asSeconds(timing[1]), end: asSeconds(timing[2]), text});
  }
  return segments;
}

async function fetchCaptions(source, tracks, allowHosts, read) {
  const priority = track => /(?:^|-)zh(?:-|$)/i.test(track.language || "") ? Number(track.auto) : 2 + Number(track.auto);
  const seen = new Set();
  for (const track of [...tracks].sort((left, right) => priority(left) - priority(right))) {
    const url = publicPlatformResource(track.url, source.url, allowHosts);
    if (!url || seen.has(url.href)) continue;
    if (seen.size === 2) break;
    seen.add(url.href);
    try {
      const file = await read(url, {maxBytes: pageBytes, allowHosts, headers: {referer: source.url}});
      const vtt = makeVtt(readCaptionFile(file));
      if (vtt.text) return evidence(source, "subtitles", vtt.text,
        track.auto ? "已读取平台公开自动字幕。" : "已读取平台公开字幕。", vtt.clipped);
    } catch (error) { readFailure(error); }
  }
  return null;
}

function isMedia(result) {
  const type = mime(result);
  if (type && type !== "application/octet-stream" && !/^(?:audio|video)\//.test(type)) return false;
  const {body} = result;
  const prefix = body.toString("latin1", 0, 4);
  return ["ftyp", "styp", "sidx", "moof"].includes(body.toString("latin1", 4, 8)) ||
    ["OggS", "fLaC", "\x1A\x45\xDF\xA3"].includes(prefix) ||
    (prefix === "RIFF" && body.toString("latin1", 8, 12) === "WAVE") ||
    prefix.startsWith("ID3") || (body[0] === 0xff && (body[1] & 0xe0) === 0xe0);
}

async function transcribeMedia(source, description, addresses, allowHosts, {read, transcribe}) {
  const url = addresses.map(address => publicPlatformResource(address, source.url, allowHosts)).find(Boolean);
  if (!url) return finishVideo(source, description, downloadNotice);
  try {
    const resource = await read(url, {maxBytes: linkMediaBytes, allowHosts, headers: {referer: source.url}});
    if (!isMedia(resource)) return finishVideo(source, description, "下载地址未返回可转录的媒体。");
    const vtt = makeVtt(await transcribe(resource.body));
    return vtt.text
      ? evidence(source, "transcript", vtt.text, "已将公开可下载媒体在本机转录为带时间戳的字幕。", vtt.clipped)
      : finishVideo(source, description, "本机转录未识别出可用语音。");
  } catch (error) {
    return finishVideo(source, description, readFailure(error, "未能完成本机语音转录。"));
  }
}

async function fetchPicture(url, source, allowHosts, read) {
  if (!url) throw new LinkReadError(pictureUnavailable, 422);
  let resource;
  try {
    resource = await read(url, {maxBytes: linkMediaBytes, allowHosts, headers: {referer: source.url}});
  } catch (error) {
    if (error.status === 403) throw new LinkReadError(pictureRestricted, 403);
    if (error.status === 413) throw new LinkReadError("视频文件超过 32 MiB 读取上限。可上传你有权使用的视频片段。", 413);
    if (error.status === 504) throw new LinkReadError("读取视频画面超时。可重试，或上传你有权使用的视频文件。", 504);
    throw error;
  }
  return checkedVideoPicture(resource);
}

function biliId(url) {
  const path = /^\/video\/(BV[0-9A-Za-z]{10}|av\d+)\/?$/i.exec(url.pathname)?.[1];
  if (!path) return null;
  return /^av/i.test(path) ? {aid: path.slice(2)} : {bvid: "BV" + path.slice(2)};
}

function biliEndpoint(path, query) {
  const url = new URL(path, "https://api.bilibili.com");
  url.search = new URLSearchParams(query).toString();
  return url;
}

function enabled(value) {
  return value === true || value === 1 || value === "1";
}

function restrictionFlag(value) {
  return value != null && !["", "0", "false"].includes(String(value).trim().toLowerCase());
}

function hasDrm(data) {
  const scheme = data?.drm_type ?? data?.drmType;
  return [data?.is_drm, data?.isDrm].some(restrictionFlag) ||
    (restrictionFlag(scheme) && String(scheme).trim().toLowerCase() !== "none");
}

function biliRestricted(data) {
  const rights = data.rights || {};
  return Number(data.state) < 0 || [
    rights.pay, rights.ugc_pay, rights.arc_pay, rights.ugc_pay_preview, rights.only_vip, rights.is_stein_gate,
    data.is_upower_exclusive, data.is_upower_exclusive_with_qa, data.is_upower_preview, data.is_pugv, data.is_ugc_pay_preview,
  ].some(restrictionFlag);
}

function biliPlaybackRestricted(data = {}) {
  return biliRestricted(data) || hasDrm(data) || [data.is_preview, data.need_login].some(restrictionFlag);
}

function biliCaptionTracks(tracks) {
  return list(tracks).filter(track => track && typeof track === "object").map(track => ({
    url: track.subtitle_url || track.subtitleUrl,
    language: track.lan,
    auto: /^(?:ai-|auto-)/i.test(track.lan || "") || Number(track.type) === 1,
  }));
}

function biliStreamAddresses(stream) {
  return [stream.baseUrl || stream.base_url, ...list(stream.backupUrl || stream.backup_url)];
}

function biliPictureAddress(play, source, duration) {
  const exceedsBudget = stream => Number(seconds(stream.bandwidth) * duration > linkMediaBytes * 8);
  const video = list(play.dash?.video)
    .filter(stream => /^(?:avc1|avc3)(?:\.|$)/i.test(stream?.codecs || "") && !hasDrm(stream))
    .sort((left, right) => exceedsBudget(left) - exceedsBudget(right) || (Number(right.height) || 0) - (Number(left.height) || 0));
  const addresses = video.flatMap(biliStreamAddresses);
  const [progressive, extra] = list(play.durl);
  if (progressive && !extra && !hasDrm(progressive) && /^mp4\d*$/i.test(play.format || "") &&
      (!play.video_codecid || Number(play.video_codecid) === 7)) {
    addresses.push(progressive.url, ...list(progressive.backup_url));
  }
  return addresses.map(address => publicPlatformResource(address, source.url, biliMedia)).find(Boolean);
}

async function readBilibili(url, id, deps) {
  const {read, transcribe, mode} = deps;
  const picture = mode === "picture";
  const partNumber = url.searchParams.get("p") ?? "1";
  const canonical = new URL("https://www.bilibili.com/video/" + (id.bvid || "av" + id.aid));
  if (partNumber !== "1") canonical.searchParams.set("p", partNumber);
  const source = record(canonical, "B 站", "");
  const unavailable = (notice, status) => unavailableSource(source, mode, notice, status);
  if (!/^[1-9]\d{0,5}$/.test(partNumber)) return unavailable("该链接的分 P 序号无效。");

  const readApi = async (path, query) => {
    const response = await read(biliEndpoint(path, query), {
      maxBytes: pageBytes, allowHosts: ["bilibili.com"], headers: {referer: canonical.href},
    });
    return parseJSON(decodeText(response));
  };
  let view;
  try { view = await readApi("/x/web-interface/view", id); }
  catch (error) {
    if (picture) throw error;
    return restricted(source, readFailure(error, unavailableVideo));
  }
  const data = view?.data;
  if (view?.code !== 0 || !data) {
    if (biliAccessCodes.has(view?.code)) {
      return unavailable(picture ? pictureRestricted : "平台限制了该作品的公开读取。可补充你有权使用的字幕。", 403);
    }
    return unavailable(picture ? pictureUnavailable : unavailableVideo);
  }
  if ((id.bvid && data.bvid && data.bvid !== id.bvid) || (id.aid && data.aid && String(data.aid) !== id.aid)) {
    return unavailable("平台返回的作品与链接不一致。");
  }
  if (biliRestricted(data) || (picture && biliPlaybackRestricted(data))) {
    return unavailable(picture ? pictureRestricted : restrictedVideo, 403);
  }

  const pages = list(data.pages);
  const part = pages.find(page => Number(page?.page) === Number(partNumber));
  const cid = part?.cid ?? (!pages.length && partNumber === "1" ? data.cid : undefined);
  if (!/^\d+$/.test(String(cid ?? "")) || !Number(cid)) {
    return unavailable("平台未公开该分 P 的内容。");
  }
  if (typeof data.bvid === "string" && /^BV[0-9A-Za-z]{10}$/.test(data.bvid)) canonical.pathname = "/video/" + data.bvid;
  const partTitle = pages.length > 1 ? clean(part?.part) : "";
  const video = record(canonical, "B 站", partTitle ? clean(data.title) + " · " + partTitle : data.title, data.owner?.name);
  const description = clean(data.desc);
  const query = {bvid: data.bvid || id.bvid, cid};
  if (!query.bvid) {
    delete query.bvid;
    query.aid = id.aid;
  }
  const downloadAllowed = enabled(data.rights?.download);
  const partDuration = seconds(part?.duration ?? (pages.length > 1 ? NaN : data.duration));
  const tooLong = partDuration > maxVideoSeconds;
  const pictureEligible = downloadAllowed && !tooLong && !biliPlaybackRestricted(data);
  if (picture && !downloadAllowed) throw new LinkReadError(downloadNotice, 403);
  if (picture && tooLong) throw new LinkReadError(pictureDurationNotice, 413);

  const viewTracks = !picture && String(cid) === String(data.cid) ? biliCaptionTracks(data.subtitle?.list) : [];
  let caption = await fetchCaptions(video, viewTracks, biliSubtitles, read);
  if (caption && !pictureEligible) return caption;
  let playerPermitsPicture = false;
  try {
    const player = await readApi("/x/player/v2", query);
    if (biliAccessCodes.has(player?.code) || biliPlaybackRestricted(player?.data || {})) {
      if (picture) throw new LinkReadError(pictureRestricted, 403);
      return caption || finishVideo(video, description, "平台限制了公开字幕接口。");
    }
    playerPermitsPicture = player?.code === 0;
    if (!picture && !caption) {
      caption = await fetchCaptions(video, biliCaptionTracks(player?.data?.subtitle?.subtitles), biliSubtitles, read);
    }
  } catch (error) {
    if (picture) throw error;
    const reason = readFailure(error);
    if (error?.status === 403) return caption || finishVideo(video, description, reason);
  }

  const mayReadPicture = pictureEligible && playerPermitsPicture;
  const finish = reason => caption || finishVideo(video, description, reason);
  if (picture && !mayReadPicture) throw new LinkReadError(pictureUnavailable, 422);
  if (!downloadAllowed) return finish(downloadNotice);
  if (!transcribe && !mayReadPicture) return finish(installationNotice);
  if (tooLong) return finish(durationNotice);

  let play;
  try { play = await readApi("/x/player/playurl", {...query, qn: mayReadPicture ? 64 : 16, fnval: 16}); }
  catch (error) {
    if (picture) throw error;
    return finish(transcribe ? readFailure(error, downloadNotice) : installationNotice);
  }
  const playback = play?.data;
  const playbackRestricted = biliAccessCodes.has(play?.code) || biliPlaybackRestricted(playback || {});
  if (play?.code !== 0 || !playback || playbackRestricted) {
    if (picture) throw new LinkReadError(playbackRestricted ? pictureRestricted : pictureUnavailable, playbackRestricted ? 403 : 422);
    return finish(transcribe ? downloadNotice : installationNotice);
  }
  const actualDuration = Math.max(partDuration || 0, seconds(playback.timelength) / 1000 || 0, seconds(playback.dash?.duration) || 0);
  if (picture && actualDuration > maxVideoSeconds) throw new LinkReadError(pictureDurationNotice, 413);
  const address = mayReadPicture && actualDuration <= maxVideoSeconds ? biliPictureAddress(playback, video, actualDuration) : null;
  if (picture) return fetchPicture(address, video, biliMedia, read);
  if (address) {
    video.canReadPicture = true;
    if (caption) caption.canReadPicture = true;
  }
  if (caption || !transcribe) return finish(installationNotice);
  const audio = list(playback.dash?.audio).filter(Boolean)
    .sort((left, right) => (Number(left.bandwidth) || Infinity) - (Number(right.bandwidth) || Infinity));
  const progressive = list(playback.durl);
  const addresses = audio.flatMap(biliStreamAddresses);
  if (progressive.length === 1) addresses.push(progressive[0]?.url);
  return transcribeMedia(video, description, addresses, biliMedia, deps);
}

function douyinId(url) {
  if (!url || !matchesHost(url, douyinPages)) return "";
  const path = /^\/(?:share\/)?video\/(\d{14,22})\/?$/.exec(url.pathname)?.[1];
  const modal = url.searchParams.get("modal_id") || "";
  return path || (/^\d{14,22}$/.test(modal) ? modal : "");
}

function assignedObject(source, assignment) {
  const match = assignment.exec(source);
  if (!match) return null;
  const start = match.index + match[0].length;
  if (source[start] !== "{") return null;
  let depth = 0;
  let quoted = false;
  for (let index = start; index < source.length; index++) {
    const char = source[index];
    if (quoted) {
      if (char === "\\") index++;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === "{") depth++;
    else if (char === "}" && --depth === 0) return parseJSON(source.slice(start, index + 1));
  }
  return null;
}

function douyinPublishedItem(document, id) {
  const renderer = document.querySelector("script#RENDER_DATA")?.textContent || "";
  let rendered = parseJSON(renderer);
  if (!rendered && renderer) {
    try { rendered = parseJSON(decodeURIComponent(renderer)); } catch { /* Invalid URI-encoded JSON. */ }
  }
  const items = [rendered];
  for (const element of document.querySelectorAll("script:not([src])")) {
    if (element.textContent.includes("_ROUTER_DATA")) {
      items.push(assignedObject(element.textContent, /\bwindow\._ROUTER_DATA\s*=\s*/));
    }
  }
  // A share page can also publish recommendations. Keep the current work's record only.
  for (let index = 0; index < items.length && index < 12000; index++) {
    const item = items[index];
    if (!item || typeof item !== "object") continue;
    if ((item.aweme_id === id || item.awemeId === id || item.id === id) &&
        (item.video || (item.author && typeof item.desc === "string"))) return item;
    for (const value of Object.values(item)) {
      if (items.length >= 12000) break;
      if (value && typeof value === "object") items.push(value);
    }
  }
  return null;
}

function douyinPublicMetadata(document, base, id) {
  for (const node of schemaNodes(document)) {
    if (!node || ![node["@type"]].flat().includes("VideoObject")) continue;
    const url = parseUrl(node.url, base);
    if (node.identifier === id || douyinId(url) === id) {
      return {desc: node.description, title: node.name, author: node.author, schemaRestricted: [false, "false"].includes(node.isAccessibleForFree)};
    }
  }
  const target = meta(document, "og:url") || document.querySelector('link[rel="canonical"]')?.getAttribute("href");
  if (!target || douyinId(parseUrl(target, base)) !== id || !/^video(?:[.:]|$)/i.test(meta(document, "og:type"))) return null;
  const title = oneLine(meta(document, "og:title"), 180);
  const desc = clean(meta(document, "og:description"));
  if (!title || /在抖音记录美好生活|^抖音$/i.test(title)) return null;
  return {title, desc, author: {name: meta(document, "author")}};
}

function douyinCaptionTracks(item) {
  const video = item.video || {};
  const auto = list(item.interaction_stickers).flatMap(sticker => list(sticker?.auto_video_caption_info?.auto_captions));
  return [
    ...list(video.cla_info?.caption_infos).map(track => ({url: track?.url, language: track?.lang, auto: true})),
    ...list(video.subtitleInfos || video.subtitle_infos).map(track => ({
      url: track?.Url || track?.url, language: track?.LanguageCodeName || track?.language, auto: false,
    })),
    ...auto.map(track => ({url: track?.url || list(track?.url_list)[0], language: track?.language, auto: true})),
  ];
}

async function readDouyin(url, deps, fetched) {
  const {read, transcribe, mode} = deps;
  const picture = mode === "picture";
  let id = douyinId(url);
  const isShare = matchesHost(url, ["iesdouyin.com", "v.douyin.com"]);
  let page = fetched ?? await read(url, {maxBytes: pageBytes, allowHosts: douyinPages, headers: isShare ? douyinShareHeaders : {}});
  id ||= douyinId(page.url);
  if (!id) return unavailableSource(record(url, "抖音", ""), mode, "链接未指向可识别的抖音视频。");
  const canonical = new URL("https://www.douyin.com/video/" + id);
  const source = record(canonical, "抖音", "");
  const share = new URL("https://www.iesdouyin.com/share/video/" + id + "/");

  const parseItem = result => {
    const document = parsePage(result);
    if (!document) return {item:null};
    const title = meta(document, "og:title") || document.querySelector("title")?.textContent;
    if (requiresPageAccess(document, result.url, title)) return {blocked:true};
    return {item:douyinPublishedItem(document, id) || douyinPublicMetadata(document, result.url, id)};
  };
  let parsed;
  try {
    parsed = parseItem(page);
    if (!parsed.blocked && !parsed.item && (page.url.hostname !== share.hostname || page.url.pathname.replace(/\/$/, "") !== share.pathname.replace(/\/$/, ""))) {
      page = await read(share, {maxBytes: pageBytes, allowHosts: douyinPages, headers: douyinShareHeaders});
      parsed = parseItem(page);
    }
  } catch (error) {
    if (picture) throw error;
    return restricted(source, readFailure(error, unavailableVideo));
  }
  if (parsed.blocked) return unavailableSource(source, mode, picture ? pictureRestricted : restrictedVideo, 403);
  const {item} = parsed;
  if (!item) return unavailableSource(source, mode, picture ? pictureUnavailable :
    "抖音公开页面未返回该作品的字幕、简介或可下载媒体。可补充正文或上传字幕。");

  const status = item.status || {};
  if (item.schemaRestricted || [status.is_private, status.is_prohibited, status.is_delete, status.part_see].some(restrictionFlag) ||
      Number(status.private_status || 0) > 0) {
    return unavailableSource(source, mode, picture ? pictureRestricted : restrictedVideo, 403);
  }
  const description = clean(item.desc);
  const video = record(canonical, "抖音", item.title || description, item.author?.nickname || item.author?.name);
  const downloadAllowed = enabled(item.video_control?.allow_download ?? item.videoControl?.allowDownload);
  const tooLong = seconds(item.video?.duration) / 1000 > maxVideoSeconds;
  const download = item.video?.download_addr || item.video?.downloadAddr;
  const addresses = list(download?.url_list || download?.urlList);
  const protectedPicture = [item, item.video, download, status].some(hasDrm) ||
    [item.is_paid, item.is_preview, status.is_paid, status.is_preview].some(restrictionFlag);
  const address = downloadAllowed && !tooLong && !protectedPicture &&
    addresses.map(value => publicPlatformResource(value, video.url, douyinResources)).find(Boolean);
  if (picture) {
    if (protectedPicture) throw new LinkReadError(pictureRestricted, 403);
    if (!downloadAllowed) throw new LinkReadError(downloadNotice, 403);
    if (tooLong) throw new LinkReadError(pictureDurationNotice, 413);
    return fetchPicture(address, video, douyinResources, read);
  }
  if (address) video.canReadPicture = true;
  const caption = await fetchCaptions(video, douyinCaptionTracks(item), douyinResources, read);
  if (caption) return caption;
  if (!downloadAllowed || protectedPicture) return finishVideo(video, description, downloadNotice);
  if (!transcribe) return finishVideo(video, description, installationNotice);
  if (tooLong) return finishVideo(video, description, durationNotice);
  return transcribeMedia(video, description, addresses, douyinResources, deps);
}

export async function readSourceLink(url, deps) {
  const {mode} = deps;
  const picture = mode === "picture";
  if (matchesHost(url, ["bilibili.com"])) {
    const id = biliId(url);
    if (id) return readBilibili(url, id, deps);
  }
  if (matchesHost(url, douyinPages) && (!picture || douyinId(url) || matchesHost(url, ["v.douyin.com"]))) {
    return readDouyin(url, deps);
  }

  const shortBili = matchesHost(url, ["b23.tv", "bili2233.cn"]);
  if (picture && !shortBili) throw new LinkReadError(pictureUnavailable, 422);
  const result = await deps.read(url, {
    maxBytes: pageBytes, ...(shortBili && {allowHosts: biliPages}),
  });
  if (matchesHost(result.url, ["bilibili.com"])) {
    const target = new URL(result.url);
    const id = biliId(target);
    if (id) {
      if (!target.searchParams.has("p") && shortBili && url.searchParams.has("p")) {
        target.searchParams.set("p", url.searchParams.get("p"));
      }
      return readBilibili(target, id, deps);
    }
    if (/^\/(?:bangumi|cheese|video)\/|^\/(?:festival|list)\/video\//.test(target.pathname)) {
      return unavailableSource(record(target, "B 站", ""), mode, picture ? pictureUnavailable : unavailableVideo);
    }
  }
  if (matchesHost(result.url, douyinPages)) return readDouyin(url, deps, result);
  if (shortBili && matchesHost(result.url, ["b23.tv", "bili2233.cn"])) {
    return unavailableSource(record(result.url, "B 站", ""), mode, "短链未返回可识别的 B 站作品。");
  }
  if (picture) throw new LinkReadError(pictureUnavailable, 422);
  return readArticle(result);
}

import { validMaterialPreview } from "./material-storage.mjs";

const encoder = new TextEncoder();
export const maxVideoEvidenceBytes = 1024 * 1024;
const maxFrameLines = 128;
const maxFrameCharacters = 8_192;
export const videoPictureCue = /^preqoder-picture-\d+$/;
export const videoDescriptionNote = "NOTE preqoder-video-description";

function clock(seconds) {
  const ms = Math.round(seconds * 1000);
  const whole = Math.floor(ms / 1000);
  const parts = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, whole % 60];
  return parts.map(part => String(part).padStart(2,"0")).join(":") + "." + String(ms % 1000).padStart(3,"0");
}

function vttText(text) {
  return text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
}

function surface(text) {
  const lines = text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
  const kept = [];
  let characters = 0;
  for (const line of lines) {
    const nextSize = line.length + Number(kept.length > 0);
    if (kept.length === maxFrameLines || characters + nextSize > maxFrameCharacters) break;
    kept.push(line);
    characters += nextSize;
  }
  return { text:vttText(kept.join("\n")), clipped:kept.length < lines.length };
}

export function addVideoPictures(source, scan) {
  const pictures = [];
  const cues = [];
  const description = source.evidence === "description"
    ? source.text.trim().split(/\n[ \t]*\n+/).filter(Boolean).map(block=>videoDescriptionNote + "\n" + vttText(block))
    : [];
  const timed = ["subtitles","transcript"].includes(source.evidence);
  const speech = timed ? source.text.trim().split(/\n\s*\n/).slice(1) : [];
  // Keep the source subtitles and description before allocating space to new OCR text.
  let available = maxVideoEvidenceBytes - 16 -
    [...description,...speech].reduce((total,block)=>total + encoder.encode(block).byteLength + 2,0);
  let clipped = false;
  for (const frame of scan.frames) {
    const {text,clipped:frameClipped} = surface(frame.text);
    clipped ||= frameClipped;
    if (!text) continue;
    const cue = [
      "preqoder-picture-" + cues.length,
      clock(frame.start) + " --> " + clock(frame.start + .25),
      text,
    ].join("\n");
    const size = encoder.encode(cue).byteLength + 2;
    if (size > available) { clipped = true; continue; }
    available -= size;
    cues.push(cue);
    if (validMaterialPreview(frame.preview)) pictures.push({start:frame.start, preview:frame.preview});
  }
  const pass = scan.scanMode === "decoded" ? "扫描 " + scan.scanned + " 帧" :
    scan.scanMode === "seek" ? "兼容扫描 " + scan.scanned + " 个时间点" : "视频画面";
  const pictureNotice = pass + " · OCR " + scan.sampled + " 个候选画面 · " +
    (cues.length ? cues.length + " 组画面文字" : "未取得可预览的画面文字") +
    (scan.ocrEngines?.length ? " · " + scan.ocrEngines.join(" / ") : "") +
    (scan.incomplete ? " · 识别提前结束，已保留可读证据" : "") +
    (clipped ? " · 部分画面文字超出原文容量" : "");
  if (!cues.length) return {source:{...source,pictureNotice},pictures};

  cues.push(...speech);
  const stamp = cue => /\d{2}:\d{2}:\d{2}\.\d{3}(?= --> )/.exec(cue)?.[0] || "";
  cues.sort((left,right) => stamp(left).localeCompare(stamp(right)));
  return {
    source:{
      ...source,evidence:timed ? source.evidence : "frames",text:"WEBVTT\n\n" + [...description,...cues].join("\n\n"),
      notice:description.length ? source.notice.replace("可读取的内容为作品简介。","已保留作品简介。") : source.notice,
      pictureNotice,pictureFocus:scan.focusTime,pictureRefined:scan.refined,
    },
    pictures,
  };
}

export function pictureForRow(pictures, row) {
  if (row?.channel !== "picture") return;
  const position = Math.round(row.start * 1000);
  return pictures?.find(picture => Math.round(picture.start * 1000) === position);
}

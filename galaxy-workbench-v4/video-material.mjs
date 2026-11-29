import { maxTextBytes } from "./library.mjs";
import { validMaterialPreview } from "./material-storage.mjs";

const encoder = new TextEncoder();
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
  return vttText(text.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).slice(0,48).join("\n").slice(0,2400));
}

export function addVideoPictures(source, scan) {
  const pictures = [];
  const cues = [];
  const description = source.evidence === "description"
    ? source.text.trim().split(/\n[ \t]*\n+/).filter(Boolean).map(block=>videoDescriptionNote + "\n" + vttText(block))
    : [];
  let available = maxTextBytes - 16 - description.reduce((total,block)=>total + encoder.encode(block).byteLength + 2,0);
  for (const frame of scan.frames) {
    const text = surface(frame.text);
    if (!text) continue;
    const cue = [
      "preqoder-picture-" + cues.length,
      clock(frame.start) + " --> " + clock(frame.start + .25),
      text,
    ].join("\n");
    const size = encoder.encode(cue).byteLength + 2;
    if (size > available) break;
    available -= size;
    cues.push(cue);
    if (validMaterialPreview(frame.preview)) pictures.push({start:frame.start, preview:frame.preview});
  }
  const pictureNotice = "抽查 " + scan.sampled + " 帧，" +
    (cues.length ? "取得 " + cues.length + " 组画面文字。" : "没有可合并的画面文字。");
  if (!cues.length) return {source:{...source,pictureNotice},pictures};

  const timed = ["subtitles","transcript"].includes(source.evidence);
  const speech = timed ? source.text.trim().split(/\n\s*\n/).slice(1) : [];
  for (const cue of speech) {
    const size = encoder.encode(cue).byteLength + 2;
    if (size > available) break;
    available -= size;
    cues.push(cue);
  }
  const stamp = cue => /\d{2}:\d{2}:\d{2}\.\d{3}(?= --> )/.exec(cue)?.[0] || "";
  cues.sort((left,right) => stamp(left).localeCompare(stamp(right)));
  return {
    source:{
      ...source,evidence:timed ? source.evidence : "frames",text:"WEBVTT\n\n" + [...description,...cues].join("\n\n"),
      notice:description.length ? source.notice.replace("可读取的内容为作品简介。","已保留作品简介。") : source.notice,
      pictureNotice,pictureFocus:scan.focusTime,
    },
    pictures,
  };
}

export function pictureForRow(pictures, row) {
  if (row?.channel !== "picture") return;
  const position = Math.round(row.start * 1000);
  return pictures?.find(picture => Math.round(picture.start * 1000) === position);
}

import { maxVideoPictures, validMaterialPreview } from "./material-storage.mjs";
import { createKeyframePicker } from "./video-keyframes.mjs";
import { scanDecodedFrames } from "./video-frame-scan.mjs";
import { withTextRecognizer } from "./photo-text.mjs";

const maxVideoBytes = 512 * 1024 * 1024;
const maxDuration = 600;
const maxSamples = 18;
const maxOcrEdge = 2560;
const maxPreviewLength = 240 * 1024;
const mediaTimeout = 15_000;

function frameMillisecond(seconds, duration) {
  const upper = Math.floor(duration * 1000);
  const last = upper / 1000 < duration ? upper : upper - 1;
  return Math.max(0, Math.min(last, Math.round(seconds * 1000)));
}

export function videoSampleTimes(duration, focusTime) {
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("无法读取有限的视频时长。");
  if (duration > maxDuration) throw new Error("视频超过 10 分钟，请截取需要识别的片段。");
  if (focusTime !== undefined && (!Number.isFinite(focusTime) || focusTime < 0 || focusTime >= duration)) {
    throw new Error("指定时间须从 0 秒开始，并早于视频结束。");
  }

  const edge = Math.min(0.1, duration * 0.06);
  const first = frameMillisecond(edge, duration);
  const last = frameMillisecond(duration - edge, duration);
  const count = Math.min(maxSamples, Math.max(3, Math.ceil(duration / 1.25)), last - first + 1);
  const samples = count === 1 ? [first] : Array.from({ length: count },
    (_, index) => first + Math.round((last - first) * index / (count - 1)));

  if (focusTime === undefined) return samples.map(time => time / 1000);
  const focus = frameMillisecond(focusTime, duration);
  const remaining = samples.filter(time => time !== focus);
  if (remaining.length === maxSamples) {
    let closest = 1;
    for (let index = 2; index < remaining.length - 1; index++) {
      if (Math.abs(remaining[index] - focus) < Math.abs(remaining[closest] - focus)) closest = index;
    }
    remaining.splice(closest, 1);
  }
  return [focus, ...remaining].map(time => time / 1000);
}

function waitForMedia(video, event, signal, start) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const listeners = new AbortController();
    const options = { signal: listeners.signal, once: true };
    const end = (error) => {
      clearTimeout(timer);
      listeners.abort();
      if (error) reject(error);
      else resolve();
    };
    const failed = () => end(new Error("无法解码视频。请选取当前浏览器能正常播放的视频。"));
    const timer = setTimeout(failed, mediaTimeout);
    video.addEventListener(event, () => end(), options);
    video.addEventListener("error", failed, options);
    signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      listeners.abort();
      reject(signal.reason);
    }, options);
    try {
      start?.();
      if (video.error) failed();
    } catch (error) {
      end(error);
    }
  });
}

async function seekFrame(video, seconds, duration, signal) {
  if (video.currentTime !== seconds) {
    await waitForMedia(video, "seeked", signal, () => { video.currentTime = seconds; });
  }
  signal?.throwIfAborted();
  if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) throw new Error("无法读取指定位置的视频画面。");
  return frameMillisecond(video.currentTime, duration) / 1000;
}

function drawFrame(context, image, width, height, edge) {
  const scale = Math.min(1, edge / Math.max(width, height));
  const canvas = context.canvas;
  const canvasWidth = Math.max(1, Math.round(width * scale));
  const canvasHeight = Math.max(1, Math.round(height * scale));
  if (canvas.width !== canvasWidth) canvas.width = canvasWidth;
  if (canvas.height !== canvasHeight) canvas.height = canvasHeight;
  context.drawImage(image, 0, 0, canvasWidth, canvasHeight);
}

function framePreview(context, frame) {
  for (const edge of [960, 640, 360, 200]) {
    drawFrame(context, frame, frame.width, frame.height, edge);
    const preview = context.canvas.toDataURL("image/webp", 0.8);
    if (preview.length <= maxPreviewLength && validMaterialPreview(preview)) return preview;
  }
  throw new Error("无法生成视频画面预览。");
}

function ocrTimes(duration, changes, focusTime) {
  const times = new Map();
  const add = time => {
    const position = frameMillisecond(time,duration);
    if (!times.has(position) && times.size < maxVideoPictures) times.set(position,time);
  };
  if (focusTime !== undefined) add(focusTime);
  changes.forEach(add);
  const reference = videoSampleTimes(duration);
  const anchors = changes.length ? Math.min(reference.length,5) : Math.min(reference.length,3);
  for (let index = 0; index < anchors; index++) {
    add(reference[anchors === 1 ? 0 : Math.round(index * (reference.length - 1) / (anchors - 1))]);
  }
  return [...times.values()];
}

async function scanBySeeking(video, duration, signal, progress) {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d",{alpha:false,willReadFrequently:true});
  if (!ctx) throw new Error("当前浏览器无法读取视频画面。");
  const count = Math.min(360,Math.max(2,Math.ceil(duration / .12)));
  let picker;
  for (let index = 0; index < count; index++) {
    const time = duration * (index + .5) / count;
    const at = await seekFrame(video,time,duration,signal);
    drawFrame(ctx,video,video.videoWidth,video.videoHeight,192);
    picker ??= createKeyframePicker(canvas.width,canvas.height,duration);
    picker.observe(at,ctx.getImageData(0,0,canvas.width,canvas.height).data);
    if (index % 8 === 0 || index === count - 1) progress?.(index + 1,count,"seek");
  }
  return {times:picker.finish(),scanned:count};
}

function frameTextKey(text) {
  // Keep new words, numbers and code punctuation even when most of the frame repeats.
  return text.normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/gu, " ")
    .trim();
}

export async function readVideoText(blob, { signal, progress, focusTime } = {}) {
  signal?.throwIfAborted();
  if (!(blob instanceof Blob) || !blob.size) throw new Error("请选择有内容的视频文件。");
  if (blob.size > maxVideoBytes) throw new Error("视频超过 512 MiB，请截取需要识别的片段。");

  const video = document.createElement("video");
  const frame = document.createElement("canvas");
  const preview = document.createElement("canvas");
  const url = URL.createObjectURL(blob);
  video.preload = "auto";
  video.muted = true;
  video.playsInline = true;
  try {
    await waitForMedia(video, "loadedmetadata", signal, () => { video.src = url; });
    if (!video.videoWidth || !video.videoHeight) throw new Error("视频文件中没有可读取的画面。");
    const { duration } = video;
    videoSampleTimes(duration,focusTime);
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await waitForMedia(video, "loadeddata", signal);
    }

    const frameContext = frame.getContext("2d", { alpha: false });
    const previewContext = preview.getContext("2d", { alpha: false });
    if (!frameContext || !previewContext) throw new Error("当前浏览器无法截取视频画面。");
    progress?.(0,duration,"scan");
    const decoded = await scanDecodedFrames(blob,duration,{
      signal,
      progress:(elapsed,total)=>progress?.(elapsed,total,"scan"),
    });
    const discovery = decoded || await scanBySeeking(video,duration,signal,progress);
    const times = ocrTimes(duration,discovery.times,focusTime);
    progress?.(0,times.length,"ocr");
    return await withTextRecognizer(async recognize => {
      const frames = [];
      const recognized = new Set();
      const starts = new Set();
      for (const [index, time] of times.entries()) {
        const start = await seekFrame(video, time, duration, signal);
        drawFrame(frameContext, video, video.videoWidth, video.videoHeight, maxOcrEdge);
        const text = await recognize(frame);
        const key = frameTextKey(text);
        if (key && !recognized.has(key) && !starts.has(start)) {
          frames.push({ start, text, preview: framePreview(previewContext, frame) });
          recognized.add(key);
          starts.add(start);
        }
        progress?.(index + 1,times.length,"ocr");
      }
      signal?.throwIfAborted();
      frames.sort((left, right) => left.start - right.start);
      return {duration,sampled:times.length,scanned:discovery.scanned,scanMode:decoded ? "decoded" : "seek",frames};
    }, { signal, sparse: true });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    frame.width = 0;
    preview.width = 0;
  }
}

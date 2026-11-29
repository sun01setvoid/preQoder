import { BlobSource, Input, MP4, VideoSampleSink, WEBM } from "./vendor/mediabunny/mediabunny.min.mjs";
import { createKeyframePicker } from "./video-keyframes.mjs";

const scanEdge = 224;
const maxFrames = 72_000;
const progressInterval = 200;

async function scanFrames(blob, duration) {
  if (typeof VideoDecoder !== "function" || typeof OffscreenCanvas !== "function") return null;
  const canvas = new OffscreenCanvas(1, 1);
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!context) return null;

  const input = new Input({ source: new BlobSource(blob), formats: [MP4, WEBM] });
  let samples;
  try {
    const track = await input.getPrimaryVideoTrack().catch(() => null);
    if (!track || !(await track.canDecode().catch(() => false))) return null;
    const firstTimestamp = await track.getFirstTimestamp().catch(() => NaN);
    if (!Number.isFinite(firstTimestamp)) return null;
    samples = new VideoSampleSink(track).samples(firstTimestamp, duration);

    let picker;
    let previous;
    let decoded = 0;
    let scanned = 0;
    let lastProgress = performance.now();
    self.postMessage({ type: "progress", elapsed: 0 });

    // Keep only downsized pixels while waiting to learn when the next frame starts.
    const observe = nextTimestamp => {
      if (!previous) return;
      const { timestamp, end, pixels } = previous;
      // Presentation timestamps already include the container's edit offsets.
      const start = Math.max(0, firstTimestamp, timestamp);
      const finish = Math.min(end, nextTimestamp, duration);
      if (finish <= start) return;
      // A timestamp inside the interval avoids seeking to a neighboring frame at a boundary.
      const captureTime = start + Math.min((finish - start) / 2, 0.04);
      picker.observe(captureTime, pixels);
      scanned++;
      if (performance.now() - lastProgress >= progressInterval) {
        lastProgress = performance.now();
        self.postMessage({ type: "progress", elapsed: captureTime });
      }
    };

    while (true) {
      const next = await samples.next().catch(() => null);
      if (!next) return null;
      if (next.done) break;
      const sample = next.value;
      try {
        if (++decoded > maxFrames) return null;
        observe(sample.timestamp);
        if (!picker) {
          const scale = Math.min(1, scanEdge / Math.max(sample.displayWidth, sample.displayHeight));
          canvas.width = Math.max(1, Math.round(sample.displayWidth * scale));
          canvas.height = Math.max(1, Math.round(sample.displayHeight * scale));
          context.globalCompositeOperation = "copy";
          picker = createKeyframePicker(canvas.width, canvas.height, duration);
        }
        sample.draw(context, 0, 0, canvas.width, canvas.height);
        previous = {
          timestamp: sample.timestamp,
          end: sample.duration > 0 ? sample.timestamp + sample.duration : Infinity,
          pixels: context.getImageData(0, 0, canvas.width, canvas.height).data,
        };
      } finally {
        sample.close();
      }
    }
    observe(duration);
    if (!scanned) return null;

    const times = picker.finish();
    self.postMessage({ type: "progress", elapsed: duration });
    return { times, scanned };
  } finally {
    try {
      await samples?.return();
    } finally {
      input.dispose();
    }
  }
}

self.addEventListener("message", async ({ data: { blob, duration } }) => {
  try {
    const result = await scanFrames(blob, duration);
    self.postMessage({ type: "result", result });
  } catch (error) {
    self.postMessage({ type: "error", message: error?.message || "无法分析视频画面。" });
  }
}, { once: true });

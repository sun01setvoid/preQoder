import { validMaterialPreview } from "./material-storage.mjs";

const vendor = new URL("./vendor/ocr/", import.meta.url);
const maxImageBytes = 8 * 1024 * 1024;
const maxImagePixels = 16_000_000;
const previewEdge = 1400;

async function makePreview(file) {
  if (file.size > maxImageBytes) throw new Error("图片超过 8 MiB，请裁剪到需要识别的区域。");
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("无法读取图片。请选择能正常打开的 PNG 或 JPG。"); });
  try {
    if (bitmap.width * bitmap.height > maxImagePixels) throw new Error("图片超过 1600 万像素，请裁剪后再识别。");
    const scale = Math.min(1, previewEdge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { alpha: false });
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL("image/webp", .85);
    if (validMaterialPreview(preview)) return preview;
    const compressed = canvas.toDataURL("image/webp", .64);
    if (validMaterialPreview(compressed)) return compressed;
    throw new Error("图片预览超过容量，请裁剪到需要识别的区域。");
  } finally {
    bitmap.close();
  }
}

function cleanText(text) {
  return text.split(/\r?\n/).map(line => line.trim()
    .replace(/(\p{Script=Han}) +(?=\p{Script=Han})/gu, "$1")
    .replace(/ +(?=[，。：；！？、:])/g, "")
    .replace(/([：；]) +/g, "$1")).join("\n").trim();
}

export async function readPhoto(file, progress) {
  const preview = await makePreview(file);
  const { createWorker, OEM, PSM } = (await import("./vendor/ocr/tesseract.esm.min.js")).default;
  let worker;
  try {
    worker = await createWorker(["chi_sim", "eng"], OEM.LSTM_ONLY, {
      workerPath: new URL("worker.min.js", vendor).href, corePath: vendor.href, langPath: vendor.href,
      workerBlobURL: false, cacheMethod: "none",
      logger(message) {
        if (message.status === "recognizing text") progress?.(`识别文字 ${Math.round(message.progress * 100)}%`);
      },
    });
    await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
    const { data } = await worker.recognize(file);
    const text = cleanText(data.text);
    if (!/[\p{Letter}\p{Number}]/u.test(text)) throw new Error("图片中没有识别到文字。可裁剪文字区域后重试。");
    return { text, preview };
  } finally {
    if (worker) await worker.terminate().catch(() => {});
  }
}


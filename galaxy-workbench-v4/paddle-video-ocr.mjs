import { formatOcrText } from "./ocr-layout.mjs";

const assets = new URL("./vendor/paddleocr/0.4.2/", import.meta.url);
const workerUrl = new URL("worker-entry-C9UNuyOJ.js", assets);
export const paddleVideoEngine = "PaddleOCR · PP-OCRv6 Tiny";
export const paddleReviewEngine = "PP-OCRv6 Small 复核";

export class PaddleVideoOcrError extends Error {
  constructor(cause) {
    super("PaddleOCR 画面识别失败。", { cause });
    this.name = "PaddleVideoOcrError";
  }
}

export async function createPaddleVideoOcr(signal, { highPrecision = false } = {}) {
  const model = highPrecision ? "PP-OCRv6_small" : "PP-OCRv6_tiny";
  let worker;
  let lastId = 0;
  function close() {
    worker?.terminate();
    worker = null;
  }

  // The vendored PaddleOCR.js 0.4.2 worker already bundles its OCR pipeline and OpenCV.
  function request(type, payload, transfer = []) {
    signal?.throwIfAborted();
    const requestId = ++lastId;
    return new Promise((resolve, reject) => {
      const active = worker;
      const timer = setTimeout(() => settle(new Error("OCR 工作线程响应超时。")), 40_000);
      function settle(error, value) {
        clearTimeout(timer);
        active.removeEventListener("message", receive);
        active.removeEventListener("error", failure);
        signal?.removeEventListener("abort", canceled);
        if (error) reject(error);
        else resolve(value);
      }
      function receive({ data }) {
        if (data?.kind !== "worker-transport-response" || data.requestId !== requestId) return;
        if (data.status === "success") settle(null, data.payload);
        else settle(new Error(data.error?.message || "OCR 工作线程返回错误。"));
      }
      function failure(event) {
        event.preventDefault();
        settle(new Error(event.message || "无法启动 OCR 工作线程。"));
      }
      function canceled() { settle(signal.reason || new DOMException("已取消", "AbortError")); }
      active.addEventListener("message", receive);
      active.addEventListener("error", failure);
      signal?.addEventListener("abort", canceled, { once:true });
      try {
        active.postMessage({ kind:"worker-transport-request", requestId, type, payload }, transfer);
      } catch (error) {
        settle(error);
      }
    });
  }

  try {
    signal?.throwIfAborted();
    worker = new Worker(workerUrl, { type:"module" });
    const det = model + "_det";
    const rec = model + "_rec";
    await request("init", { options:{
      pipelineConfig:{
        runtimeDefaults:{},
        warnings:[],
        pipelineBatchSize:1,
        textDetectionBatchSize:1,
        textRecognitionBatchSize:6,
        modelSelection:{ textDetectionModelName:det, textRecognitionModelName:rec },
        assets:{
          det:{ url:new URL(det + "_onnx_infer.tar", assets).href },
          rec:{ url:new URL(rec + "_onnx_infer.tar", assets).href },
        },
      },
      ortOptions:{ backend:"wasm", wasmPaths:assets.href, numThreads:1, disableWasmProxy:true },
    } });
  } catch (error) {
    close();
    signal?.throwIfAborted();
    throw new PaddleVideoOcrError(error);
  }

  async function recognize(frame) {
    let bitmap;
    try {
      signal?.throwIfAborted();
      bitmap = await createImageBitmap(frame);
      const [result] = await request("predict", {
        sources:[{ kind:"imageBitmap", imageBitmap:bitmap }],
        params:{
          textDetLimitType:"min", textDetLimitSideLen:736,
          textDetMaxSideLimit:1600, textRecScoreThresh:0.35,
        },
      }, [bitmap]);
      return formatOcrText(result.items.map(({ poly, text, score }) => ({
        box:poly, text, confidence:score,
      })));
    } catch (error) {
      signal?.throwIfAborted();
      throw new PaddleVideoOcrError(error);
    } finally {
      bitmap?.close();
    }
  }
  return { recognize, close };
}

const scanTimeout = 60_000;

export async function scanDecodedFrames(blob, duration, { signal, progress } = {}) {
  signal?.throwIfAborted();
  if (typeof Worker !== "function") return null;

  let worker;
  try {
    worker = new Worker(new URL("./video-frame-scan-worker.mjs", import.meta.url), { type: "module" });
  } catch {
    return null;
  }

  return new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      worker.terminate();
    };
    const finish = result => {
      stop();
      resolve(result);
    };
    const fail = error => {
      stop();
      reject(error);
    };
    const abort = () => fail(signal.reason);
    const timer = setTimeout(() => finish(null), scanTimeout);
    signal?.addEventListener("abort", abort, { once: true });

    worker.onmessage = ({ data }) => {
      if (data.type === "result") finish(data.result);
      if (data.type === "error") finish(null);
      if (data.type === "progress") {
        try {
          progress?.(data.elapsed, duration);
        } catch (error) {
          fail(error);
        }
      }
    };
    worker.onerror = event => {
      event.preventDefault();
      finish(null);
    };
    worker.onmessageerror = () => finish(null);

    try {
      worker.postMessage({ blob, duration });
    } catch {
      finish(null);
    }
  });
}

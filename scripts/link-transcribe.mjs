import { spawn } from "node:child_process";
import { accessSync, constants, statSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { fileURLToPath } from "node:url";

const maxMediaBytes = 32 * 1024 * 1024;
const maxMediaSeconds = 600;
const maxTranscriptBytes = 1024 * 1024;
const maxDiagnosticBytes = 64 * 1024;
const workerTimeoutMs = 150_000;
const workerPath = fileURLToPath(new URL("./link-transcription.py", import.meta.url));
const defaultDirectory = fileURLToPath(new URL("../output/link-transcription/", import.meta.url));
const modelFiles = ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt"];
let workerRunning = false;

function transcriptionError(code, message) {
  return Object.assign(new Error(message), { code });
}

function configuration() {
  const python = process.env.PREQODER_TRANSCRIPTION_PYTHON ||
    join(defaultDirectory, "venv", ...(process.platform === "win32" ? ["Scripts", "python.exe"] : ["bin", "python"]));
  const model = process.env.PREQODER_TRANSCRIPTION_MODEL_DIR || join(defaultDirectory, "model");
  if (!isAbsolute(python) || !isAbsolute(model)) return null;
  try {
    accessSync(python, constants.X_OK);
    if (!statSync(python).isFile()) return null;
    for (const name of modelFiles) {
      const file = statSync(join(model, name));
      if (!file.isFile() || !file.size) return null;
    }
    return { python, model };
  } catch {
    return null;
  }
}

export function isLocalTranscriptionAvailable() {
  return Boolean(configuration());
}

export function parseTranscriptionOutput(payload) {
  const invalid = () => transcriptionError("TRANSCRIPTION_INVALID_OUTPUT", "本地语音转录返回的数据无效。");
  let segments;
  try {
    segments = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(payload));
  } catch {
    throw invalid();
  }
  if (!Array.isArray(segments)) throw invalid();

  let previousStart = 0;
  return segments.map((segment) => {
    const { start, end, text } = segment ?? {};
    if (!Number.isFinite(start) || !Number.isFinite(end) ||
        start < previousStart || end <= start || end > maxMediaSeconds ||
        typeof text !== "string" || !text.trim()) {
      throw invalid();
    }
    previousStart = start;
    return { start, end, text: text.trim() };
  });
}

function offlineEnvironment() {
  const environment = {
    HF_HUB_OFFLINE: "1",
    HF_HUB_DISABLE_TELEMETRY: "1",
    HF_HUB_DISABLE_IMPLICIT_TOKEN: "1",
  };
  for (const name of ["SystemRoot", "WINDIR", "PATH", "LANG", "LC_ALL"]) {
    if (process.env[name]) environment[name] = process.env[name];
  }
  return environment;
}

function workerError(exitCode) {
  switch (exitCode) {
    case 10:
      return transcriptionError("TRANSCRIPTION_INVALID_MEDIA", "无法解码这段公开媒体的音轨。");
    case 11:
      return transcriptionError("TRANSCRIPTION_DURATION_LIMIT", "公开媒体时长超过 10 分钟，无法完成本地语音转录。");
    case 12:
      return transcriptionError("TRANSCRIPTION_UNAVAILABLE", "本地语音转录的运行环境或模型无法加载。");
    default:
      return transcriptionError("TRANSCRIPTION_FAILED", "本地语音转录失败。");
  }
}

function runWorker({ python, model }, bytes, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(python, ["-I", "-B", "-X", "utf8", workerPath, model], {
      env: offlineEnvironment(),
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    const output = [];
    let outputBytes = 0;
    let diagnosticBytes = 0;
    let failure;

    function stop(error) {
      if (failure) return;
      failure = error;
      child.kill("SIGKILL");
      child.stdin.destroy();
    }

    const abort = () => stop(new DOMException("本地语音转录已取消。", "AbortError"));
    const outputLimit = () => stop(transcriptionError("TRANSCRIPTION_OUTPUT_LIMIT", "本地语音转录超过输出限制。"));
    const timer = setTimeout(() => {
      stop(transcriptionError("TRANSCRIPTION_TIMEOUT", "本地语音转录超过 150 秒。"));
    }, workerTimeoutMs);
    timer.unref();

    child.stdout.on("data", (chunk) => {
      if (failure) return;
      outputBytes += chunk.length;
      if (outputBytes > maxTranscriptBytes) outputLimit();
      else output.push(chunk);
    });
    child.stderr.on("data", (chunk) => {
      diagnosticBytes += chunk.length;
      if (diagnosticBytes > maxDiagnosticBytes) outputLimit();
    });
    child.on("error", () => { failure ??= workerError(12); });
    // A worker may exit before reading stdin. Its exit status records the reason.
    child.stdin.on("error", () => {});
    child.on("close", (code) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      if (failure) reject(failure);
      else if (code !== 0) reject(workerError(code));
      else resolve(Buffer.concat(output, outputBytes));
    });

    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    else child.stdin.end(bytes);
  });
}

export async function transcribeLinkMedia(bytes, { signal } = {}) {
  if (signal?.aborted) throw new DOMException("本地语音转录已取消。", "AbortError");
  if (!Buffer.isBuffer(bytes) || !bytes.length) {
    throw transcriptionError("TRANSCRIPTION_INVALID_MEDIA", "本地语音转录需要可读取的媒体数据。");
  }
  if (bytes.length > maxMediaBytes) {
    throw transcriptionError("TRANSCRIPTION_MEDIA_LIMIT", "公开媒体超过 32 MiB，无法完成本地语音转录。");
  }

  const config = configuration();
  if (!config) throw workerError(12);
  if (workerRunning) throw transcriptionError("TRANSCRIPTION_BUSY", "本地语音转录正在处理另一条链接，请稍后重试。");

  workerRunning = true;
  try {
    return parseTranscriptionOutput(await runWorker(config, bytes, signal));
  } finally {
    workerRunning = false;
  }
}

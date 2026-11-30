import { lookup } from "node:dns/promises";
import { request as requestHTTP } from "node:http";
import { request as requestHTTPS } from "node:https";
import { BlockList, isIP } from "node:net";
import { promisify } from "node:util";
import { hasLinkCredentials } from "../galaxy-workbench-v4/material-storage.mjs";
import { brotliDecompress, gunzip, inflate } from "node:zlib";

const MiB = 1024 * 1024;
export const linkMediaBytes = 32 * MiB;
const payloadLimit = 8192;
const allowedHeaders = new Set(["accept", "accept-language", "referer", "user-agent"]);
const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const privateAddresses = new BlockList();

for (const [address, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
]) privateAddresses.addSubnet(address, bits, "ipv4");

for (const [address, bits] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
]) privateAddresses.addSubnet(address, bits, "ipv6");

export class LinkReadError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

const invalidHost = () => new LinkReadError("只能读取公开网站及其公开资源地址。", 403);
const oversized = () => new LinkReadError("来源文件超过本次读取上限。可粘贴相关正文或上传字幕。", 413);
const deadline = () => new LinkReadError("读取或转录超时。可重试，或上传相关字幕。", 504);
const upstreamError = () => new LinkReadError("来源当前未返回可读取内容。请核对原链接或补充正文和字幕。");
const stripBrackets = value => value.replace(/^\[|\]$/g, "");
const hostName = url => stripBrackets(url.hostname).toLowerCase().replace(/\.$/, "");
const webmDocType = Buffer.from("4282847765626d", "hex");

export function checkedVideoPicture(resource) {
  const {body, contentType} = resource || {};
  if (Buffer.isBuffer(body) && body.length > linkMediaBytes) {
    throw new LinkReadError("视频文件超过 32 MiB 读取上限。可上传你有权使用的视频片段。", 413);
  }
  const type = String(contentType || "").split(";", 1)[0].trim().toLowerCase();
  const generic = !type || type === "application/octet-stream";
  if (Buffer.isBuffer(body) && body.length >= 16 && (generic || type === "video/mp4") &&
      body.toString("latin1", 4, 8) === "ftyp" && body.readUInt32BE() >= 16 && body.readUInt32BE() <= body.length) {
    return {body, contentType: "video/mp4"};
  }
  if (Buffer.isBuffer(body) && body.length >= 12 && (generic || type === "video/webm") &&
      body.readUInt32BE() === 0x1a45dfa3 && body.subarray(4, 256).includes(webmDocType)) {
    return {body, contentType: "video/webm"};
  }
  throw new LinkReadError("平台未返回可读取的 MP4 或 WebM 视频。可上传你有权使用的视频文件。");
}

export function isPublicAddress(value) {
  const address = stripBrackets(value);
  const family = isIP(address);
  if (family === 4) return !privateAddresses.check(address, "ipv4");
  return family === 6 && /^[23][0-9a-f]{3}:/i.test(address) && !privateAddresses.check(address, "ipv6");
}

export function publicSourceURL(value, allowHosts) {
  if (!(typeof value === "string" || value instanceof URL) || String(value).length > 4096) {
    throw new LinkReadError("请输入有效的公开网页或视频链接。", 400);
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new LinkReadError("请输入有效的公开网页或视频链接。", 400);
  }
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) throw invalidHost();
  const hostname = hostName(url);
  if (isIP(hostname) ? !isPublicAddress(hostname) :
      !hostname.includes(".") || /\.(?:localhost|local|lan|internal|invalid|test|home\.arpa)$/i.test(hostname)) throw invalidHost();
  if (allowHosts && !allowHosts.some(host => hostname === host || hostname.endsWith("." + host))) throw invalidHost();
  url.hash = "";
  return url;
}

async function selectAddress(url, signal) {
  const hostname = hostName(url);
  const family = isIP(hostname);
  const addresses = family ? [{address:hostname,family}] : await lookup(hostname, {all:true});
  signal.throwIfAborted();
  if (!addresses.length || addresses.some(entry => !isPublicAddress(entry.address))) throw invalidHost();
  return addresses.find(entry => entry.family === 4) || addresses[0];
}

async function collect(stream, limit, keepOpen = false) {
  const length = Number(stream.headers?.["content-length"] ?? 0);
  if (length > limit) throw oversized();
  const chunks = [];
  let size = 0;
  for await (const chunk of keepOpen ? stream.iterator({destroyOnReturn:false}) : stream) {
    size += chunk.length;
    if (size > limit) throw oversized();
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

const decompress = {gzip:promisify(gunzip), deflate:promisify(inflate), br:promisify(brotliDecompress)};

export async function readPublicResource(value, {maxBytes = 2 * MiB, headers = {}, allowHosts, signal: outer} = {}) {
  let url = publicSourceURL(value, allowHosts);
  const limit = Math.min(maxBytes, linkMediaBytes);
  const time = AbortSignal.timeout(limit > 2 * MiB ? 40000 : 14000);
  const signal = outer ? AbortSignal.any([outer, time]) : time;
  const requestHeaders = {
    "accept": "*/*", "accept-language": "zh-CN,zh;q=0.9,en;q=0.7",
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "accept-encoding": "identity",
  };
  for (const [name, content] of Object.entries(headers)) {
    const key = name.toLowerCase();
    if (allowedHeaders.has(key)) requestHeaders[key] = content;
  }
  try {
    for (let hops = 0; hops <= 5; hops++) {
      signal.throwIfAborted();
      const {address, family} = await selectAddress(url, signal);
      const request = url.protocol === "https:" ? requestHTTPS : requestHTTP;
      const response = await new Promise((accept, reject) => {
        const stream = request(url, {
          method:"GET", headers:requestHeaders, agent:false, signal, family,
          lookup: (_hostname, options, done) => options.all ? done(null,[{address,family}]) : done(null,address,family),
        }, accept);
        stream.on("error", reject);
        stream.end();
      });
      const status = response.statusCode;
      if (redirectStatuses.has(status) && response.headers.location) {
        response.destroy();
        url = publicSourceURL(new URL(response.headers.location, url), allowHosts);
        continue;
      }
      if (status < 200 || status >= 300) {
        response.destroy();
        if ([401, 403, 412, 429, 451].includes(status)) throw new LinkReadError("来源要求登录、授权，或暂时限制了公开读取。", 403);
        throw upstreamError();
      }
      try {
        let body = await collect(response, limit);
        const encoding = String(response.headers["content-encoding"] || "identity").toLowerCase();
        if (encoding !== "identity") {
          if (!Object.hasOwn(decompress, encoding)) throw upstreamError();
          body = await decompress[encoding](body, {maxOutputLength:limit});
        }
        return {url, body, contentType:String(response.headers["content-type"] || "")};
      } finally {
        response.destroy();
      }
    }
    throw new LinkReadError("链接跳转次数过多。请尝试复制原始页面地址。");
  } catch (error) {
    if (error instanceof LinkReadError) throw error;
    if (error.code === "ERR_BUFFER_TOO_LARGE") throw oversized();
    if (signal.aborted) throw deadline();
    throw upstreamError();
  }
}

async function readLinkDefault(url, {signal, mode}) {
  const [{readSourceLink}, transcription] = await Promise.all([
    import("./link-sources.mjs"),
    mode === "picture" ? undefined : import("./link-transcribe.mjs"),
  ]);
  return readSourceLink(url, {
    mode,
    read: (target, options) => readPublicResource(target, {...options, signal}),
    transcribe: transcription?.isLocalTranscriptionAvailable() ? bytes => transcription.transcribeLinkMedia(bytes,{signal}) : undefined,
  });
}

export function createLinkPreviewHandler(readLink = readLinkDefault, { publicOrigin } = {}) {
  const origin = publicOrigin ? new URL(publicOrigin) : null;
  if (origin && (origin.protocol !== "https:" || origin.username || origin.password ||
      origin.pathname !== "/" || origin.search || origin.hash)) throw new Error("PREQODER_PUBLIC_ORIGIN 必须是 HTTPS 站点源。");
  let active = 0;
  return async (req, res) => {
    const send = (status, value, headers = {}) => {
      if (!res.destroyed) res.writeHead(status, {"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store", ...headers}).end(JSON.stringify(value));
    };
    if (req.method !== "POST") return send(405, {error:"请以 POST 提交链接。"}, {Allow:"POST"});
    const host = req.headers.host ?? "";
    const acceptedHost = origin ? host === origin.host : /^(127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/i.test(host);
    const acceptedOrigin = origin?.origin || "http://" + host;
    if (!acceptedHost || (req.headers.origin && req.headers.origin !== acceptedOrigin) ||
        ["cross-site","same-site"].includes(req.headers["sec-fetch-site"])) {
      req.resume();
      return send(403, {error:"请从当前银河工作台地址读取链接。"});
    }
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
      req.resume();
      return send(415, {error:"需要 JSON 链接请求。"});
    }
    if (active >= 2) {
      req.resume();
      return send(429, {error:"已有链接在读取，请稍后重试。"});
    }
    active++;
    const cancel = new AbortController();
    const timer = AbortSignal.timeout(190000);
    const signal = AbortSignal.any([cancel.signal,timer]);
    res.once("close", () => { if (!res.writableEnded) cancel.abort(); });
    try {
      const bytes = await collect(req, payloadLimit, true);
      let payload;
      try { payload = JSON.parse(bytes.toString("utf8")); } catch {
        throw new LinkReadError("链接请求格式无效。",400);
      }
      const url = publicSourceURL(payload?.url);
      if (hasLinkCredentials(url)) throw new LinkReadError("请分享不带访问凭证的公开链接。",400);
      const mode = payload?.mode === "picture" ? "picture" : undefined;
      const result = await readLink(url, {signal, mode});
      signal.throwIfAborted();
      if (mode === "picture") {
        const {body, contentType} = checkedVideoPicture(result);
        if (!res.destroyed) res.writeHead(200, {
          "Content-Type": contentType, "Content-Length": body.length,
          "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
        }).end(body);
        return;
      }
      send(200, result);
    } catch (error) {
      if (error.status === 413) req.resume();
      if (cancel.signal.aborted) return;
      if (timer.aborted) return send(504, {error:deadline().message});
      const known = error instanceof LinkReadError;
      send(known ? error.status : 502, {error:known ? error.message : upstreamError().message});
    } finally {
      active--;
    }
  };
}

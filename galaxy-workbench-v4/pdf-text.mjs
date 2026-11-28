import { getDocument, GlobalWorkerOptions } from "./vendor/pdfjs/pdf.min.mjs";
import { maxTextBytes } from "./library.mjs";

const vendor = new URL("./vendor/pdfjs/", import.meta.url);
const maxPdfBytes = 24 * 1024 * 1024;
const maxPages = 80;
const encoder = new TextEncoder();
GlobalWorkerOptions.workerSrc = new URL("pdf.worker.min.mjs", vendor).href;

function readLines(items) {
  const lines = [];
  let parts = [];
  let previous;
  const finish = () => {
    const line = parts.join("").trim();
    if (line) lines.push(line);
    parts = [];
    previous = undefined;
  };
  for (const item of items) {
    if (typeof item.str !== "string") continue;
    if (item.str) {
      if (previous && Math.abs(item.transform[5] - previous.transform[5]) > Math.max(2, item.height * .6)) finish();
      parts.push(item.str);
      previous = item;
    }
    if (item.hasEOL) finish();
  }
  finish();
  return lines;
}

export async function readPdf(file, progress) {
  if (file.size > maxPdfBytes) throw new Error("PDF 超过 24 MiB，请拆分后再添加。");
  const data = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(data.subarray(0, 1024)).includes("%PDF-")) {
    throw new Error("文件内容无法识别为 PDF。");
  }
  const loading = getDocument({
    data, useWasm: false, isEvalSupported: false,
    cMapUrl: new URL("cmaps/", vendor).href, cMapPacked: true,
    standardFontDataUrl: new URL("standard_fonts/", vendor).href,
  });
  try {
    let pdf;
    try {
      pdf = await loading.promise;
    } catch (error) {
      if (error.name === "PasswordException") throw new Error("PDF 有密码保护，请先在本机解锁，或粘贴有权限使用的文本。");
      throw new Error("无法读取 PDF。请确认文件可正常打开，或粘贴原文。");
    }
    if (pdf.numPages > maxPages) throw new Error("PDF 超过 80 页，请截取所需页后再添加。");
    const pages = [];
    let size = 0;
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const lines = readLines(content.items);
      page.cleanup();
      if (lines.length) {
        const body = `[[PDF PAGE ${number}]]\n` + lines
          .map(line => /^\[\[PDF PAGE \d+\]\]$/.test(line) ? "\u2063" + line : line).join("\n");
        size += encoder.encode(body).length + 2;
        if (size > maxTextBytes) throw new Error("PDF 提取出的文本超过 128 KiB，请截取与任务有关的页面。");
        pages.push(body);
      }
      progress?.(number, pdf.numPages);
    }
    if (!pages.length) throw new Error("PDF 没有可读文字层。可先做文字识别，再导入文本。");
    return pages.join("\n\n");
  } finally {
    await loading.destroy().catch(() => {});
  }
}

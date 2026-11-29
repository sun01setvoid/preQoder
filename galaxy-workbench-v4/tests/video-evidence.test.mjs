import assert from "node:assert/strict";
import { test } from "node:test";
import { readEvidence } from "../materials.mjs";
import { addVideoPictures } from "../video-material.mjs";
import { splitOcrText } from "../ocr-layout.mjs";

const source = { url:"", title:"表格视频", type:"video", platform:"本机视频", evidence:"unavailable", text:"" };
const evidenceText = scan => readEvidence(scan.source.text, "frames.vtt")
  .filter(row => row.channel === "picture").map(row => row.text).join("\n");

test("画面原文保存能往返超过旧 2400 字符的小字表格", () => {
  const body = Array.from({length:32}, (_, index) => "| " + index + " | " + "核对文字".repeat(28) + " |");
  const text = ["| 行号 | 评价 |", "| --- | --- |", ...body].join("\n");
  const result = addVideoPictures(source, { sampled:1, frames:[{start:2.3,text}] });
  assert.equal(evidenceText(result),text);
  assert.equal(splitOcrText(evidenceText(result))[0].rows.length,32);
  assert.doesNotMatch(result.source.pictureNotice,/超出/);
});

test("超出的长表格按整行裁剪并且显示容量提示", () => {
  const body = Array.from({length:100}, (_, index) => "| " + index + " | " + "核对文字".repeat(35) + " |");
  const text = ["| 行号 | 评价 |", "| --- | --- |", ...body].join("\n");
  const result = addVideoPictures(source, { sampled:1, frames:[{start:2.3,text}] });
  const kept = evidenceText(result);
  assert.match(result.source.pictureNotice,/部分画面文字超出/);
  assert.ok(kept.split("\n").every(line => line.startsWith("|") && line.endsWith("|")));
  assert.ok(splitOcrText(kept)[0].rows.length >= 32);
});

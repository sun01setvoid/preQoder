import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { applyPromptScene, readPromptTemplate } from "../prompt-template.mjs";

test("只套用可复用段落，保留负向提示词和原构图", async () => {
  const file = new URL("./fixtures/prompt-files/cg-reuse/prompt.md", import.meta.url);
  const original = await readFile(file, "utf8");
  const reusable = readPromptTemplate(original);
  assert.equal(reusable.line, 9);
  assert.ok(reusable.hasScene);
  const result = applyPromptScene(reusable, "旅人在河岸回望");
  assert.match(result, /^旅人在河岸回望。超宽幅近景/);
  assert.match(result, /负向提示词\n避免文字、水印、镜头雾/);
  assert.doesNotMatch(result, /原样图主体|原始主体|用于对照/);
  assert.match(original, /【画面内容】/);
});

test("样例围栏内的 Markdown 标题不会截断真实模板，替换保留用户原字符", () => {
  const content = ["\x60\x60\x60md", "### 可复用模板", "示例里面的标题", "\x60\x60\x60",
    "## 可复用模板", "", "\x60\x60\x60text", "【画面内容】保持画幅。", "\x60\x60\x60"].join("\r\n");
  const reusable = readPromptTemplate(content);
  assert.equal(reusable.line, 5);
  assert.equal(applyPromptScene(reusable, "文字 $& 与灯光"), "文字 $& 与灯光保持画幅。");
  assert.equal(readPromptTemplate("# 普通 Prompt\n简要检验输入。"), null);
});

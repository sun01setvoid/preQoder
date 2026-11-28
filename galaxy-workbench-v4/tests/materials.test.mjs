import assert from "node:assert/strict";
import { test } from "node:test";
import { composeDraft, inspectMaterial, readMaterialFile } from "../materials.mjs";
import { storageBudget, storeMaterial, storeMaterials } from "../material-storage.mjs";
import { createWorkspace } from "../workspace.mjs";

test("读取全文并提取靠后的字幕输出要求", () => {
  const subtitles = [
    "1\n00:00:00,000 --> 00:00:03,000\n欢迎来看。",
    "2\n00:00:04,000 --> 00:00:12,000\n先调整屏幕。",
    "3\n00:01:11,000 --> 00:01:16,000\n输入是 EEG 论文摘要。",
    "4\n00:01:17,000 --> 00:01:19,000\n只输出表格，缺证据就待复筛。",
  ].join("\n\n");
  const source = inspectMaterial(subtitles, "样本.srt");
  assert.equal(source.rows.length, 4);
  const draft = composeDraft(source.rows, source.selected);
  assert.match(draft, /待复筛/);
  assert.doesNotMatch(draft, /调整屏幕/);
  assert.deepEqual(source.rows.filter(row => source.selected.includes(row.line)).map(row => row.label), ["00:01:11", "00:01:17"]);
});

test("Markdown 的中文步骤、行号和证据选择都可核对", () => {
  const source = inspectMaterial("# 摘要筛查\n输入：候选摘要\n第一步，按年筛选。\n第二步，核对证据。\n输出：表格", "记录.md");
  assert.equal(source.title, "摘要筛查");
  assert.deepEqual(source.rows.filter(row => row.role === "step").map(row => row.line), [3, 4]);
  assert.match(composeDraft(source.rows, [4, 5]), /第二步/);
  assert.doesNotMatch(composeDraft(source.rows, [4, 5]), /第一步/);
});

test("分享文案入待补链接，正文附链接仍按正文审阅", () => {
  const pending = inspectMaterial("【摘要工作坊】 https://b23.tv/sample");
  assert.equal(pending.kind, "pending");
  assert.equal(pending.links[0].platform, "B 站");
  assert.match(pending.links[0].name, /摘要工作坊/);
  const text = inspectMaterial("输出：记录所有原句。\n来源：https://example.com/paper");
  assert.equal(text.kind, "text");
  assert.equal(text.rows.find(row => row.role === "output").line, 1);
});

test("拒绝暂未支持的文件和伪装的二进制内容，重复入库引用相同素材", async () => {
  await assert.rejects(readMaterialFile(new File(["文章"], "论文.docx")), /支持/);
  await assert.rejects(readMaterialFile(new File(["%PDF-1.4"], "论文.txt")), /PDF/);
  const workspace = createWorkspace();
  const first = storeMaterial(workspace, { type: "text", name: "摘要.txt", text: "一段节选" });
  const repeat = storeMaterial(workspace, { type: "text", name: "摘要.txt", text: "一段节选" });
  assert.equal(first.id, repeat.id);
  assert.equal(workspace.materials.length, 1);
});

test("批量保存按 UTF-8 字节计原文容量，余量不足时仍保留可放入的小项", () => {
  const workspace = { ...createWorkspace(), materialLimitMiB: 1 };
  const large = { type: "text", name: "大.txt", text: "中".repeat(349_500) };
  const spare = { type: "text", name: "小.txt", text: "中" };
  const tooLarge = { type: "text", name: "超出.txt", text: "中".repeat(100) };
  const results = storeMaterials(workspace, [large, tooLarge, spare, large]);
  assert.deepEqual(results.map(result => result.status), ["added", "full", "added", "existing"]);
  assert.equal(storageBudget(workspace).used, 1_048_503);
  assert.equal(workspace.materials.length, 2);
});

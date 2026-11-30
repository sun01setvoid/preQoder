import assert from "node:assert/strict";
import { test } from "node:test";
import { parseHTML } from "linkedom";
import { emptyMaterial } from "../material-controller.mjs";
import { renderSource } from "../source-view.mjs";

const preview = "data:image/png;base64,AA==";

test("关键帧预览把 OCR 表格和原截图放在同一时间点，并保留空单元格", () => {
  const rows = [
    "请按表格查看结果",
    "| 产品 | 部门 | 摘要 |",
    "| --- | --- | --- |",
    "| 玩具 | 客服 | 到货完整 |",
    "| 台灯 | 运输 |  |",
    "| 书桌 | 定价 | <标记> |",
  ].map((text, line) => ({ text, line, start:10.125, channel:"picture", label:"00:00:10.125 · 画面" }));
  const material = {
    ...emptyMaterial(null),
    pictures:[{ start:rows[0].start, preview }],
    analysis:{ kind:"text", rows },
  };
  const { document } = parseHTML(renderSource({ material }, {}));
  const shortcut = document.querySelector("[data-action=show-picture-table]");
  assert.equal(shortcut.textContent, "查看表格");
  assert.equal(shortcut.dataset.value, String(rows[0].line));
  const figure = document.querySelector("[data-picture-proof]");
  assert.equal(figure.querySelector("img").getAttribute("src"), preview);
  assert.match(figure.querySelector("figcaption").textContent, /00:00:10\.125/);
  assert.equal(figure.querySelector("p").textContent, rows[0].text);
  assert.equal(figure.querySelector("[data-picture-text]").firstElementChild.localName,"table");
  assert.equal(figure.querySelector("details summary").textContent,"同帧其余文字");
  assert.deepEqual([...figure.querySelectorAll("th")].map(cell => cell.textContent), ["产品", "部门", "摘要"]);
  assert.deepEqual([...figure.querySelectorAll("tbody tr")].map(row => [...row.children].map(cell => cell.textContent.trim())), [
    ["玩具", "客服", "到货完整"],
    ["台灯", "运输", ""],
    ["书桌", "定价", "<标记>"],
  ]);
  assert.equal(figure.querySelector("td[aria-label='未识别']").textContent.trim(), "");
});

test("同一视频的多个 Prompt 使用带草稿标题的查看和选择控件", () => {
  const candidates = ["单条摘要", "部门提取"].map((title, index) => ({
    id:"prompt-" + index, label:"原画面里的 Prompt", selected:true, draft:{ kind:"Prompt", title, selected:[index] },
  }));
  const material = {
    ...emptyMaterial(null),
    sourceInfo:{ platform:"B 站", evidence:"frames", title:"示例视频" },
    linkPreview:{ candidates, active:candidates[0].id },
  };
  const { document } = parseHTML(renderSource({ material }, {}));
  assert.deepEqual([...document.querySelectorAll("[data-action='select-link-draft']")].map(button => button.getAttribute("aria-label")),
    ["查看 Prompt 草稿 · 单条摘要", "查看 Prompt 草稿 · 部门提取"]);
  assert.deepEqual([...document.querySelectorAll("[data-link-candidate]")].map(input => input.getAttribute("aria-label")),
    ["选入 Prompt · 单条摘要", "选入 Prompt · 部门提取"]);
});

test("素材提取的粘贴框与主操作排在本机上传项之前", () => {
  const { document } = parseHTML(renderSource({ material:emptyMaterial(null) }, {}));
  const controls = [...document.querySelectorAll("#gw-material, [data-action='extract-material'], [data-file='material']")];
  assert.deepEqual(controls.map(control => control.id || control.dataset.action || control.dataset.file),
    ["gw-material", "extract-material", "material"]);
});

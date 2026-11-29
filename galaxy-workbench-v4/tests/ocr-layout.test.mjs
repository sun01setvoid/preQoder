import assert from "node:assert/strict";
import { test } from "node:test";
import { formatOcrText, splitOcrText } from "../ocr-layout.mjs";

function recognize(text, left, top, width, height = 11) {
  return {
    text,
    confidence: .96,
    box: [[left, top], [left + width, top], [left + width, top + height], [left, top + height]],
  };
}

test("OCR restores all rows of a three-column table between ordinary text lines", () => {
  const values = [
    ["产品", "部门", "评价摘要"],
    ...Array.from({ length: 12 }, (_, index) => [
      ["收纳盒", "挂架", "笔记本", "玻璃杯"][Math.floor(index / 3)],
      ["客服部", "物流部", "运营部"][index % 3],
      `第${index + 1}条评价内容包含细节。`,
    ]),
  ];
  const table = values.flatMap((row, rowIndex) => row.map((label, column) => recognize(
    label, [52, 128, 174][column] + (rowIndex + column) % 3 - 1,
    214 + rowIndex * 20 + (column % 2), Array.from(label).length * 8,
  )));
  const source = [
    recognize("根据上述内容整理如下。", 45, 179, 126),
    ...table,
    recognize("旁白字幕", 164, 478, 128, 22),
    recognize("以上是提取到的信息。", 45, 506, 127),
  ].reverse();
  const expected = [
    "根据上述内容整理如下。",
    ...values.map(row => `| ${row.join(" | ")} |`).flatMap((row, index) => (
      index === 0 ? [row, "| --- | --- | --- |"] : [row]
    )),
    "旁白字幕",
    "以上是提取到的信息。",
  ];
  assert.equal(formatOcrText(source).split("\n").filter(Boolean).join("\n"), expected.join("\n"));
});

test("repeated column positions preserve blank cells in a four-column table", () => {
  const source = [
    recognize("Item", 20, 10, 30), recognize("Group", 100, 12, 35),
    recognize("Detail", 181, 11, 35), recognize("State", 320, 11, 35),
    recognize("Alpha", 19, 30, 32), recognize("A", 101, 30, 10),
    recognize("Ready", 318, 31, 39),
    recognize("Only group", 98, 49, 63),
    recognize("Extra", 181, 71, 31), recognize("note", 217, 71, 22),
    recognize("Hold", 321, 70, 27),
    recognize("Gamma", 20, 91, 42), recognize("C", 100, 91, 10),
    recognize("Full detail", 178, 91, 55), recognize("Ready", 320, 91, 36),
    recognize("Footnote", 20, 114, 55),
  ];
  assert.equal(formatOcrText(source), [
    "| Item | Group | Detail | State |",
    "| --- | --- | --- | --- |",
    "| Alpha | A |  | Ready |",
    "|  | Only group |  |  |",
    "|  |  | Extra note | Hold |",
    "| Gamma | C | Full detail | Ready |",
    "",
    "Footnote",
  ].join("\n"));
});

test("OCR keeps ordinary prompt lines and their horizontally separated fragments in reading order", () => {
  const source = [
    recognize("这是待处理的原始文字。", 43, 125, 205, 16),
    recognize("Model", 8, 12, 50), recognize("Default", 115, 11, 85),
    recognize("请提取摘要。", 42, 55, 280, 16),
    recognize("---", 43, 101, 19, 13),
    recognize("请保留标点和原来的行。", 42, 146, 186, 16),
    recognize("Temperature", 8, 33, 82), recognize("0.2", 115, 32, 28),
  ];
  assert.equal(formatOcrText(source), [
    "Model Default", "Temperature 0.2", "请提取摘要。", "---",
    "这是待处理的原始文字。", "请保留标点和原来的行。",
  ].join("\n"));
  assert.equal(formatOcrText([]), "");
});

test("Markdown table blocks round-trip literal pipes, backslashes and empty cells", () => {
  const source = [
    recognize("Notes", 10, 1, 45),
    recognize("Option | name", 10, 38, 82), recognize("Path", 160, 38, 31),
    recognize("A", 10, 58, 8), recognize(String.raw`C:\资料\片段`, 160, 58, 78),
    recognize("B", 10, 78, 8),
    recognize("C", 10, 98, 8), recognize(String.raw`D:\mixed\|`, 160, 98, 67),
  ];
  const converted = formatOcrText(source);
  assert.match(converted, /Option \\\| name/);
  assert.deepEqual(splitOcrText(converted), [
    { type: "text", text: "Notes" },
    { type: "table", header: ["Option | name", "Path"], rows: [
      ["A", String.raw`C:\资料\片段`], ["B", ""], ["C", String.raw`D:\mixed\|`],
    ] },
  ]);
});

test("table parsing keeps a malformed row and fenced table examples as ordinary text", () => {
  const unchanged = [
    "  Keep my indentation.", "| Bad | header |", "| --- | --- | --- |",
    "```md", "| sample | field |", "| --- | --- |", "| code | example |", "```",
  ].join("\n");
  assert.deepEqual(splitOcrText(unchanged), [{ type: "text", text: unchanged }]);
});

test("a side label vertically centered next to a wrapped paragraph reads before the paragraph", () => {
  const source = [
    recognize("任务", 16, 51, 37, 24),
    recognize("请读取以下两段材料", 98, 43, 159, 15),
    recognize("并依次提取每段的主题。", 98, 67, 177, 15),
    recognize("原始文本如下", 108, 130, 103, 16),
  ];
  assert.equal(formatOcrText(source), [
    "任务", "请读取以下两段材料", "并依次提取每段的主题。", "原始文本如下",
  ].join("\n"));
});


test("an isolated box left of the table header is kept outside the table", () => {
  const source = [
    recognize("X", 8, 21, 24, 24),
    recognize("Group", 46, 27, 32, 15), recognize("Detail", 150, 27, 37, 15),
    recognize("A", 46, 48, 10, 14), recognize("First", 151, 49, 33, 12),
    recognize("B", 46, 70, 10, 15), recognize("Second", 149, 69, 47, 16),
  ];
  assert.deepEqual(splitOcrText(formatOcrText(source)), [
    { type: "text", text: "X" },
    { type: "table", header: ["Group", "Detail"], rows: [["A", "First"], ["B", "Second"]] },
  ]);
});

test("moderate horizontal shifts preserve the headings of tightly aligned columns", () => {
  const source = [
    recognize("Option one", 99, 20, 121, 25), recognize("Option two", 258, 19, 122, 26),
    recognize("Strict", 112, 57, 93, 26), recognize("Relaxed", 271, 58, 90, 26),
    recognize("Fast", 123, 95, 72, 29), recognize("Careful", 270, 96, 91, 26),
    recognize("Limited", 112, 136, 92, 26), recognize("Flexible", 280, 133, 71, 29),
  ];
  assert.deepEqual(splitOcrText(formatOcrText(source)), [
    { type: "table", header: ["Option one", "Option two"],
      rows: [["Strict", "Relaxed"], ["Fast", "Careful"], ["Limited", "Flexible"]] },
  ]);
});


test("right-aligned numbers of different widths stay under the same heading", () => {
  const source = [
    recognize("Name", 20, 10, 28), recognize("Amount", 149, 10, 51),
    recognize("A", 20, 30, 10), recognize("1", 192, 30, 8),
    recognize("B", 20, 50, 10), recognize("2700", 168, 50, 32),
    recognize("C", 20, 70, 10), recognize("9.50", 170, 70, 30),
    recognize("D", 20, 90, 10), recognize("120500", 153, 90, 47),
  ];
  assert.deepEqual(splitOcrText(formatOcrText(source)), [
    { type: "table", header: ["Name", "Amount"],
      rows: [["A", "1"], ["B", "2700"], ["C", "9.50"], ["D", "120500"]] },
  ]);
});

test("adjacent tables that share only their first column stay separate", () => {
  const source = [
    recognize("Name", 20, 10, 28), recognize("Grade", 91, 10, 38),
    recognize("Ivy", 20, 30, 20), recognize("Pass", 91, 30, 28),
    recognize("Jo", 20, 50, 15), recognize("Pending", 91, 50, 52),
    recognize("Name", 20, 70, 28), recognize("Department", 171, 70, 75), recognize("Note", 301, 70, 29),
    recognize("Kai", 20, 90, 21), recognize("Support", 171, 90, 50), recognize("A", 301, 90, 9),
    recognize("Lee", 20, 110, 22), recognize("Service", 171, 110, 49), recognize("B", 301, 110, 9),
  ];
  assert.deepEqual(splitOcrText(formatOcrText(source)), [
    { type: "table", header: ["Name", "Grade"], rows: [["Ivy", "Pass"], ["Jo", "Pending"]] },
    { type: "table", header: ["Name", "Department", "Note"], rows: [["Kai", "Support", "A"], ["Lee", "Service", "B"]] },
  ]);
});

test("adjacent same-width Markdown tables parse after VTT removes the blank line", () => {
  const text = [
    "| Name | Grade |",
    "| --- | --- |",
    "| Ivy | Pass |",
    "| Jo | Pending |",
    "| Name | Department |",
    "| --- | --- |",
    "| Kai | Support |",
    "| Lee | Service |",
  ].join("\n");
  assert.deepEqual(splitOcrText(text), [
    { type: "table", header: ["Name", "Grade"], rows: [["Ivy", "Pass"], ["Jo", "Pending"]] },
    { type: "table", header: ["Name", "Department"], rows: [["Kai", "Support"], ["Lee", "Service"]] },
  ]);
});

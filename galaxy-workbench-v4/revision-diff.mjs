import { renderReferences } from "./source-view.mjs";
import { escapeHTML as esc } from "./ui.mjs";

function changedLines(before, after) {
  const lines = text => text ? text.replace(/\r\n?/g, "\n").split("\n") : [];
  const oldLines = lines(before);
  const newLines = lines(after);
  const shared = Math.min(oldLines.length, newLines.length);
  let start = 0;
  let end = 0;
  while (start < shared && oldLines[start] === newLines[start]) start++;
  while (end < shared - start && oldLines.at(-end - 1) === newLines.at(-end - 1)) end++;
  return {
    line: start + 1,
    oldLines: oldLines.slice(start, oldLines.length - end),
    newLines: newLines.slice(start, newLines.length - end),
  };
}

function renderLines(label, lines, start, kind) {
  if (!lines.length) return "";
  const excerpt = lines.slice(0, 12).join("\n");
  const preview = excerpt.slice(0, 2200);
  const cropped = lines.length > 12 || excerpt.length > preview.length;
  return `<div class="gw-diff-lines" data-change="${kind}">
    <strong>${esc(label)} · 从第 ${start} 行</strong><pre class="gw-content">${esc(preview)}</pre>
    ${cropped ? '<p class="gw-muted">摘录已截短 · 共 ' + lines.length + ' 行</p>' : ""}
  </div>`;
}

export function renderRevisionDiff(state, before, after, scope, label = "") {
  const changes = changedLines(before.body || before.description, after.body || after.description);
  const names = [["显示名称", before.title, after.title], ["调用名", before.name, after.name]]
    .filter(([, oldValue, newValue]) => oldValue !== newValue)
    .map(([name, oldValue, newValue]) => `<li>${name} · ${esc(oldValue || "无")} → ${esc(newValue || "无")}</li>`).join("");
  const refKey = ref => ref.materialId + ":" + ref.line;
  const previous = new Set(before.references.map(refKey));
  const next = new Set(after.references.map(refKey));
  const added = after.references.filter(ref => !previous.has(refKey(ref)));
  const removed = before.references.filter(ref => !next.has(refKey(ref)));
  const references = (items, text, suffix) => items.length ?
    `<p class="gw-muted">${text} · ${items.length} 段</p>${renderReferences(state, items, scope + suffix)}` : "";
  const text = renderLines("旧版", changes.oldLines, changes.line, "old") + renderLines("新版", changes.newLines, changes.line, "new");
  return `<details class="gw-revision-diff" data-keep="diff-${esc(scope)}" data-revision-diff>
    <summary>${esc(label || `对比 v${before.number} 与 v${after.number}`)}</summary>
    ${names ? `<ul class="gw-inline-list">${names}</ul>` : ""}
    ${text || (!names && !added.length && !removed.length ? '<p class="gw-muted">版本元数据更新</p>' : "")}
    ${references(added, "新增原文引用", "-added")}${references(removed, "移除原文引用", "-removed")}
  </details>`;
}

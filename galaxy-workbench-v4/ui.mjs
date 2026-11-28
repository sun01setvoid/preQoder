import { promptHasPackage } from "./celestial-kinds.mjs";
import { commandIcon, iconMarkup } from "./icons.mjs";
import { versionOf } from "./workspace.mjs";

const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => entities[char]);

export function action(label, name, value = "", style = "gw-secondary", disabled = false) {
  return `<button type="button" class="${style}" data-action="${name}" data-value="${escapeHTML(value)}"${disabled ? " disabled" : ""}>${commandIcon(name, value)}${escapeHTML(label)}</button>`;
}

export function heading(title, summary = "", kicker = "") {
  return `${kicker ? '<p class="gw-kicker">' + escapeHTML(kicker) + "</p>" : ""}<h2>${escapeHTML(title)}</h2>${summary ? '<p class="gw-muted">' + escapeHTML(summary) + "</p>" : ""}`;
}

export function glyph(symbol,accent='') {
  return `<span class="gw-glyph" data-symbol="${symbol}" data-accent="${escapeHTML(accent)}" aria-hidden="true">${iconMarkup(symbol,accent)}</span>`;
}

export function assetSymbol(kind, file = false, packageInfo) {
  if (kind === "Skill") return file ? "skill-file" : "skill";
  if (kind === "Prompt") return file ? "prompt-file" : promptHasPackage(packageInfo) ? "prompt-package" : "prompt";
  return file ? "document" : "source";
}

export function filePath(path, kind) {
  const parts = path.split("/");
  const file = parts.pop();
  const folder = parts.length ? glyph("folder") + escapeHTML(parts.join("/") + "/") : "";
  return `<code class="gw-file-path">${folder}${glyph(assetSymbol(kind, true))}${escapeHTML(file)}</code>`;
}

export function assetLabel(asset) {
  return asset.draft ? "Skill 草稿" : asset.kind;
}

export function sourceLine(asset) {
  const name = versionOf(asset)?.name;
  return asset.source.label + (name && name !== versionOf(asset)?.title ? " · " + name : "");
}

export function assetRow(asset, { match = [], actionName = "open-asset", value = asset.id, file = false } = {}) {
  const version = versionOf(asset);
  const detail = sourceLine(asset) + (asset.missing ? " · 来源待定位" : "");
  const heading = file && asset.source.path ? asset.source.path.split("/").at(-1) : version.title;
  return `<li><button type="button" class="gw-asset-row" data-action="${actionName}" data-value="${escapeHTML(value)}">
    <span class="gw-item-label">${glyph(assetSymbol(asset.kind, file, version.package))}${escapeHTML(heading)}</span>
    <span class="gw-item-icon">${assetLabel(asset)}</span>
    <small>${file && version.title !== heading ? escapeHTML(version.title) + " · " : ""}${escapeHTML(detail)}</small>${match.length ? `<small class="gw-match">匹配 ${escapeHTML(match.slice(0, 4).join(" · "))}</small>` : ""}
  </button></li>`;
}

export function structureRow(item, count) {
  return `<li><button type="button" data-action="browse-node" data-value="${escapeHTML(item.id)}">
    <span class="gw-item-label">${glyph(item.symbol || "folder",item.color||'#c4cedd')}${escapeHTML(item.label)}</span><span class="gw-item-icon">${count}</span>
  </button></li>`;
}

const timestamp = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Shanghai",
});
export function displayTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : timestamp.format(date);
}

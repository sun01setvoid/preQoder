import { siteProfile } from "./release-profile.mjs";
import { classificationOptions } from "./taxonomy-view.mjs";
import { linkEvidenceLabels } from "./link-material.mjs";
import { splitOcrText } from "./ocr-layout.mjs";
import { evidenceLabels, evidencePageSize, materialExtensions, readEvidence } from "./materials.mjs";
import { bytesPerMiB, materialURL, maxMaterialLimitMiB, storageBudget } from "./material-storage.mjs";
import { versionOf } from "./workspace.mjs";
import { action, displayTime, escapeHTML as esc, glyph, heading } from "./ui.mjs";

const choose = selected => selected ? " selected" : "";
const materialRows = new WeakMap();

function rowsFor(material) {
  if (material?.type !== "text") return [];
  if (!materialRows.has(material)) materialRows.set(material, readEvidence(material.text, material.name));
  return materialRows.get(material);
}

function sourceLink(value, seconds, label = "打开原链接") {
  const address = materialURL(value);
  if (!address) return "";
  const url = new URL(address);
  const seek = Number.isFinite(seconds) && seconds >= 0 && /(^|\.)bilibili\.com$/i.test(url.hostname);
  if (seek) {
    url.searchParams.set("t",String(Math.floor(seconds)));
    label = Number.isInteger(seconds) ? "在原视频打开时间点" : "在原视频打开附近时间点";
  }
  return `<a class="gw-material-url" href="${esc(url.href)}" target="_blank" rel="noreferrer noopener">${label}</a>`;
}

export function renderReferences(state, references, scope, stepId = "") {
  return references.map((ref, index) => {
    const material = state.workspace.materials.find(item => item.id === ref.materialId);
    const title = material?.name || "原文摘录";
    const key = `${scope}-ref-${index}`;
    const lines = rowsFor(material);
    const position = lines.findIndex(row => row.line === ref.line);
    const context = position < 0 ? [] : lines.slice(Math.max(0, position - 1), position + 2);
    return `<details class="gw-inline-proof" data-keep="${esc(key)}">
      <summary><span>${esc(ref.label)}</span> · ${esc(title)}</summary>
      <p class="gw-proof gw-content">${esc(ref.text)}</p>
      ${context.length > 1 ? `<ul class="gw-evidence-context">${context.map(row => `<li${row.line === ref.line ? ' aria-current="location"' : ""}><span>${esc(row.label)}</span>${esc(row.text)}</li>`).join("")}</ul>` : ""}
      ${material ? `<button type="button" class="gw-quiet" data-action="open-material" data-value="${esc(material.id)}"
        data-line="${esc(ref.line)}" data-evidence-step="${esc(stepId)}">打开完整素材</button>` : ""}
      ${sourceLink(ref.url || material?.url, ref.start)}
    </details>`;
  }).join("");
}

function sourceInput(state) {
  const material = state.material;
  const demonstration = siteProfile === "demo";
  return `<div class="gw-panel-content">
    ${material.parent ? `<p class="gw-notice">补充原文 · ${esc(material.parent.name)} ${sourceLink(material.parent.url)}
      ${action("读取原链接", "read-link", material.parent.url, "gw-secondary", Boolean(material.reading))}</p>` :
      sourceLink(material.sourceUrl)}
    <label class="gw-field">${material.name ? esc(material.name) : "材料文本或链接"}<textarea class="gw-input" id="gw-material" rows="5" maxlength="131072" spellcheck="false" placeholder="${demonstration ? "粘贴正文或字幕，或载入示例链接" : "粘贴网页、B 站或抖音链接，也可以粘贴正文或字幕"}"${material.locked ? " readonly" : ""}>${esc(material.input)}</textarea></label>
    ${material.reading ? `<p class="gw-muted" data-material-reading role="status">${esc(material.reading)}</p>` : ""}
    <div class="gw-actions">${action("提取草稿", "extract-material", "", "gw-primary", Boolean(material.reading))}
      ${material.reading ? action("取消读取", "cancel-link-reading", "", "gw-quiet") : ""}
      ${material.locked ? action(material.linkPreview ? "读取另一个链接或素材" : "清空并粘贴文本", "reset-material", "", "gw-quiet") : ""}</div>
    <p class="gw-muted">${demonstration ? "展示版支持本机材料与示例链接。导入的内容保存在当前浏览器。" : "文件与草稿保存在当前浏览器。读取链接时服务仅接收你选中的网址。"}</p>
    <div class="gw-source-files">
      <label class="gw-field">选取文本、字幕、PDF 或图片<input class="gw-input" data-file="material" type="file" accept="${materialExtensions}"></label>
      <label class="gw-field">选取视频识别画面<input class="gw-input" data-file="video-ocr" type="file" accept="video/*,.mp4,.webm,.mov,.m4v,.ogv"></label>
      <details data-keep="picture-time"><summary>指定时间补查</summary>
        <label class="gw-field">指定一个视频时间点（秒，可选）<input class="gw-input" type="number" id="gw-picture-time" min="0" max="600" step="0.001" inputmode="decimal" value="${esc(material.pictureTime)}" placeholder="例如 12.5"></label>
      </details>
    </div>
    <div class="gw-actions">${demonstration ? action("试用示例链接", "sample-link") : ""}${action("载入示例字幕", "sample-material")}${action("资料箱", "open-shelf")}</div>
  </div>`;
}

function reviewEvidence(material) {
  const analysis = material.analysis;
  const selection = new Set(material.draft.selected);
  const considered = material.allRows ? analysis.rows : analysis.rows.filter(row => selection.has(row.line));
  const filter = material.filter.trim().toLowerCase();
  const matching = considered.filter(row => !filter || (row.text + " " + row.label).toLowerCase().includes(filter));
  const start = material.page * evidencePageSize;
  const reviewed = matching.slice(start, start + evidencePageSize);
  const rows = reviewed.map(row => {
    const active = material.point === row.line;
    return `<li class="gw-evidence-row"${active ? ' data-active="true"' : ""}>
      <div class="gw-evidence-tools">
        <input type="checkbox" data-evidence-line="${row.line}" aria-label="选入证据 ${esc(row.label)}"${selection.has(row.line) ? " checked" : ""}>
        ${action(row.label, "show-evidence", row.line, "gw-chip")}
        <span class="gw-evidence-role">${evidenceLabels[row.role]}</span>
      </div>
      <p class="gw-content">${esc(row.text)}</p>
    </li>`;
  }).join("");
  const pointed = analysis.rows.find(row => row.line === material.point);
  const pageCount = Math.max(1, Math.ceil(matching.length / evidencePageSize));
  const paging = pageCount > 1 ? `<div class="gw-actions gw-page-control">
    ${action("上一页", "evidence-page", -1, "gw-secondary", material.page <= 0)}
    <span class="gw-muted">${material.page + 1} / ${pageCount}</span>
    ${action("下一页", "evidence-page", 1, "gw-secondary", material.page + 1 >= pageCount)}
  </div>` : "";
  return `<section class="gw-review" aria-label="原文证据">
    <div class="gw-review-top"><strong>原文证据</strong>${action(material.allRows ? "仅看已选" : `查看全文 · ${analysis.rows.length} 段`, "toggle-full-evidence", "", "gw-quiet")}</div>
    ${material.allRows ? `<label class="gw-field">找原文<input class="gw-input" id="gw-evidence-filter" value="${esc(material.filter)}" placeholder="关键词或时间点"></label>` : ""}
    <p class="gw-muted" data-evidence-count>已选 ${selection.size} 段</p>
    ${reviewed.length ? `<ul class="gw-evidence-list">${rows}</ul>` : '<p class="gw-muted">还没有选入证据。打开全文后可以选择。</p>'}
    ${paging}
    <p class="gw-proof gw-content" data-cue-proof${pointed ? "" : " hidden"}>${pointed ? `${esc(pointed.label)} · ${esc(pointed.text)}` : ""}</p>
  </section>`;
}

export function renderPictureText(rows) {
  const tables = [];
  const notes = [];
  const text = rows.map(row => row.text).join("\n");
  for (const block of splitOcrText(text)) {
    if (block.type === "text") {
      notes.push(`<p>${esc(block.text)}</p>`);
      continue;
    }
    const head = block.header.map(cell => `<th scope="col">${esc(cell)}</th>`).join("");
    const body = block.rows.map(row => `<tr>${row.map(cell =>
      cell ? `<td>${esc(cell)}</td>` : '<td aria-label="未识别"></td>'
    ).join("")}</tr>`).join("");
    tables.push(`<table class="gw-picture-table" aria-label="画面识别表格">
      <caption>${block.header.length} 列 · ${block.rows.length} 行</caption>
      <thead><tr>${head}</tr></thead><tbody>${body}</tbody>
    </table>`);
  }
  if (!tables.length) return notes.join("");
  return tables.join("") + (notes.length
    ? '<details class="gw-picture-notes"><summary>同帧其余文字</summary>' + notes.join("") + '</details>'
    : "");
}

function renderPicturePreview(material) {
  if (!material.pictures.length || !material.analysis?.rows) return "";
  const rowsByTime = Map.groupBy(material.analysis.rows.filter(row=>row.channel === "picture"),
    row=>Math.round(row.start * 1000));
  const choices = material.pictures.flatMap(picture=>{
    const rows = rowsByTime.get(Math.round(picture.start * 1000));
    if (!rows?.length) return [];
    const blocks = splitOcrText(rows.map(row => row.text).join("\n"));
    const cells = Math.max(0, ...blocks.filter(block => block.type === "table")
      .map(block => block.header.length * block.rows.length));
    return [{ picture,rows,cells }];
  });
  if (!choices.length) return "";
  const table = choices.reduce((largest,choice) => choice.cells > (largest?.cells || 0) ? choice : largest, null);
  const selected = new Set(material.draft?.selected);
  const current = choices.find(choice=>choice.rows[0].line === material.pictureLine) ||
    choices.find(choice=>choice.rows.some(row=>row.line === material.point)) ||
    choices.find(choice=>choice.rows.some(row=>selected.has(row.line))) || choices[0];
  const line = current.rows[0].line;
  return `<section class="gw-review gw-keyframes" aria-label="关键帧预览">
    <div class="gw-review-top"><strong>关键帧预览</strong>${table ? action("查看表格", "show-picture-table", table.rows[0].line, "gw-quiet") : `<span class="gw-muted">${choices.length} 个画面</span>`}</div>
    ${choices.length > 1 ? `<label class="gw-field">切换关键帧<select class="gw-input" id="gw-picture-choice">
      ${choices.map(({rows,cells})=>`<option value="${rows[0].line}"${choose(line === rows[0].line)}>${esc(rows[0].label)}${cells ? " · 表格" : ""}</option>`).join("")}
    </select></label>` : ""}
    <figure class="gw-picture-proof" data-picture-proof>
      <img class="gw-source-image" alt="视频证据截图" src="${esc(current.picture.preview)}">
      <figcaption class="gw-muted">${esc(current.rows[0].label)}</figcaption>
      <div class="gw-picture-text" data-picture-text tabindex="0" role="region" aria-label="画面识别文字">${renderPictureText(current.rows)}</div>
    </figure>
  </section>`;
}

function renderLinkPreview(material) {
  const source = material.sourceInfo;
  if (!source) return "";
  const preview = material.linkPreview;
  const candidates = preview?.candidates || [];
  const mixedPictures = ["transcript","subtitles"].includes(source.evidence) &&
    material.analysis?.rows?.some(row=>row.channel === "picture");
  const withDescription = source.evidence === "frames" && material.analysis?.rows?.some(row=>row.channel === "description");
  const metadata = [source.platform,linkEvidenceLabels[source.evidence],mixedPictures ? "画面 OCR" : "",
    withDescription ? "视频简介" : "",source.author].filter(Boolean).join(" · ");
  const label = source.platform === "本机视频" ? "视频识别预览" : "链接识别预览";
  const kinds = Map.groupBy(candidates, candidate => candidate.draft.kind);
  const rowsByLine = new Map(material.analysis?.rows?.map(row => [row.line,row]));
  const cards = candidates.map(({id,label,selected,draft}) => {
    const suffix = kinds.get(draft.kind).length > 1 ? " · " + draft.title : "";
    const time = draft.selected.map(line => rowsByLine.get(line))
      .find(row => row?.channel === "picture")?.label;
    return `<li class="gw-evidence-row">
    <div class="gw-evidence-tools">
      <label class="gw-scan-choice"><input type="checkbox" data-link-candidate="${esc(id)}" aria-label="${esc("选入 " + draft.kind + suffix)}"${selected ? " checked" : ""}> ${esc(draft.kind)}</label>
      <button type="button" class="gw-quiet" data-action="select-link-draft" data-value="${esc(id)}"
        aria-pressed="${preview.active === id}" aria-label="${esc("查看 " + (draft.kind === "Prompt" ? "Prompt 草稿" : "Skill 草稿") + suffix)}">查看与编辑</button>
    </div>
    <strong>${esc(draft.title)}</strong>
    <p class="gw-muted">${esc(label)} · ${draft.selected.length} 段原文${time ? " · " + esc(time) : ""}</p>
  </li>`;
  }).join("");
  return `<section class="gw-review" aria-label="${label}">
    <div class="gw-review-top"><strong>${preview ? "识别预览" : "原文来源"}</strong>${sourceLink(material.sourceUrl)}</div>
    ${sourceLink(source.originalUrl, undefined, "打开提交的链接")}
    <p>${esc(source.title)}</p>
    <p class="gw-muted">${esc(metadata)}</p>
    ${source.notice ? `<p class="gw-notice">${esc(source.notice)}</p>` : ""}
    ${source.pictureNotice ? `<p class="gw-muted">${esc(source.pictureNotice)}</p>` : ""}
    ${cards ? `<ul class="gw-evidence-list">${cards}</ul><p class="gw-muted">已选 ${candidates.filter(item=>item.selected).length} 项。确认后加入星图。</p>` :
      preview?.raw ? `<details data-keep="link-raw"><summary>查看完整原文</summary>
        <p class="gw-proof gw-content">${esc(preview.raw.text)}</p></details>
        ${action("用原文手动整理", "use-link-text", "", "gw-secondary")}` :
        preview ? '<p class="gw-muted">可选取本机视频，或补充正文和字幕。</p>' : ""}
  </section>`;
}

export function renderSource(state, tree) {
  const material = state.material;
  const analysis = material.analysis;
  const draft = material.draft;
  const target = material.target && state.route?.task === material.target.task ?
    state.route.steps.find(step => step.id === material.target.stepId) : undefined;
  const targetLabel = target ? `<p class="gw-notice">将补齐 · ${esc(target.title)}</p>` : "";
  const top = heading("从素材提取", "读取网页、视频字幕和画面文字，预览 Skill 和 Prompt 后加入星图。") + targetLabel;
  const linkPreview = renderLinkPreview(material);
  const picturePreview = renderPicturePreview(material);
  const preview = material.preview ? `<details data-keep="source-image"><summary>核对源图</summary>
    <img class="gw-source-image" src="${esc(material.preview)}" alt="OCR 识别所用图片">
    <p class="gw-muted">识别文字可在原始输入里校正。保存时保留可核对的图片预览。</p>
  </details>` : "";
  const error = material.error ? `<p class="gw-alert" role="alert">${esc(material.error)}</p>` : "";
  if (analysis?.kind === "pending") {
    return top + sourceInput(state) + error + linkPreview +
      `<div class="gw-notice"><strong>待补正文或字幕</strong><ul class="gw-inline-list">${analysis.links.map(link =>
        `<li>${esc(link.platform)} · ${esc(link.name)}<br><code class="gw-content">${esc(link.url)}</code>
          ${action("读取此链接", "read-link", link.url, "gw-secondary", Boolean(material.reading))}</li>`).join("")}</ul></div>
      ${action("保存到资料箱", "save-pending", "", "gw-primary", Boolean(material.reading))}`;
  }
  const video = material.video ? `<div class="gw-panel-content">
    <video controls preload="metadata" aria-label="本机视频" src="${esc(material.video.url)}"></video>
    <p class="gw-muted">${esc(material.video.name)} ${action("移除视频", "remove-video", "", "gw-quiet")}</p></div>` : "";
  if (!draft) return top + sourceInput(state) + preview + linkPreview + picturePreview + video + error;
  const isDirty = material.input !== analysis.input;
  const cannotSave = isDirty || Boolean(material.reading);
  const hasCandidates = Boolean(material.linkPreview?.candidates.length);
  const related = [...tree.assets.values()].filter(asset => asset.kind === "Skill" && !asset.draft && !asset.missing)
    .map(asset => `<option value="${esc(asset.id)}"${choose(draft.related === asset.id)}>${esc(versionOf(asset).title + " · " + asset.source.label)}</option>`).join("");
  const videoInput = analysis.rows.some(row => row.start !== null) ?
    '<label class="gw-field">附加本机视频（可选）<input class="gw-input" data-file="video" type="file" accept="video/*"></label>' : "";
  return top + linkPreview + picturePreview + `<details data-keep="material-input"><summary>查看原始输入</summary>${sourceInput(state)}</details>` + preview + error +
    `${videoInput}
    ${video}
    ${reviewEvidence(material)}
    <p class="gw-kicker">待审阅草稿</p>
    <label class="gw-field">名称<input class="gw-input" id="gw-draft-title" maxlength="72" value="${esc(draft.title)}"></label>
    <div class="gw-filters">
      ${hasCandidates ? "" : `<label class="gw-field">保存为<select class="gw-input" id="gw-draft-kind">${["Prompt", "Skill 草稿", "关联资料"].map(kind =>
        `<option${choose(draft.kind === kind)}>${esc(kind)}</option>`).join("")}</select></label>`}
      <label class="gw-field">关联 Skill<select class="gw-input" id="gw-draft-related"><option value="">不指定</option>${related}</select></label>
    </div>
    ${draft.kind !== "关联资料" ? `<label class="gw-field">归入分类<select class="gw-input" id="gw-draft-group">${classificationOptions(state.workspace, draft.group)}</select></label>` : ""}
    ${draft.kind === "Skill 草稿" ? `<label class="gw-field">Skill 调用名<input class="gw-input" id="gw-draft-skill-name" maxlength="64" placeholder="例如 abstract-screening" value="${esc(draft.skillName)}"></label>` : ""}
    <label class="gw-field">草稿正文<textarea class="gw-input" id="gw-draft-body" rows="7" maxlength="131072">${esc(draft.body)}</textarea></label>
    ${!draft.body ? '<p class="gw-muted">没有明确的步骤或输出。可查看全文，选入证据后组织正文。</p>' : ""}
    <p class="gw-alert" data-material-dirty${isDirty ? "" : " hidden"}>原始输入已经修改，请重新提取。</p>
    <div class="gw-actions gw-draft-footer">
      ${material.draftError ? `<p class="gw-alert gw-draft-error" role="alert">${esc(material.draftError)}</p>` : ""}
      ${hasCandidates ? action("确认加入星图", "save-link-drafts", "", "gw-primary",
        cannotSave || !material.linkPreview.candidates.some(candidate=>candidate.selected)) :
        action(target && draft.kind === "Prompt" ? "保存并补齐步骤" : "确认保存", "save-draft", "", "gw-primary", cannotSave)}
      ${action("用所选证据重组正文", "recompose-draft", "", "gw-secondary", cannotSave)}
      ${action("只保存原文", "save-raw-material", "", "gw-quiet", cannotSave)}
    </div>`;
}

function renderBatch(batch) {
  if (!batch) return "";
  const available = batch.items.filter(item => item.materials?.length);
  const status = batch.status === "reading" ? `正在读取 ${batch.items.length + 1}/${batch.total} · ${batch.current}` :
    !batch.report && batch.status === "ready" ? `准备完成 · ${available.length} 项可保存` : "";
  const items = batch.items.map(item => {
    const input = batch.status === "ready" && item.materials?.length ?
      `<label class="gw-scan-choice"><input type="checkbox" data-batch-index="${item.index}"${item.selected ? " checked" : ""}>
        <strong>${esc(item.name)}</strong></label>` : `<strong>${esc(item.name)}</strong>`;
    const labels = { added: "已保存", existing: "已在资料箱", full: "容量不足" };
    const summary = item.error || (item.results ? [...new Set(item.results.map(result => labels[result.status]))].join(" · ") :
      item.materials?.[0]?.type === "pending" ? `${item.materials.length} 个链接待补正文` : "原文已读入");
    return `<li>${input}<p class="${item.error ? "gw-alert" : "gw-muted"}">${esc(summary)}</p></li>`;
  }).join("");
  return `<section class="gw-panel-content" data-batch-results aria-label="批量准备结果">
    ${status ? `<p role="status">${esc(status)}</p>` : ""}
    ${batch.report ? `<p class="gw-notice" role="${batch.status === "error" ? "alert" : "status"}">${esc(batch.report)}</p>` : ""}
    <ul class="gw-events">${items}</ul>
    <div class="gw-actions">
      ${available.length && batch.status === "ready" ? action("保存所选原文", "save-material-batch", "", "gw-primary", !available.some(item => item.selected)) : ""}
      ${action(batch.status === "reading" ? "取消读取" : "清除本次结果", "cancel-material-batch", "", "gw-quiet")}
    </div>
  </section>`;
}

function renderBudget(state) {
  const { limit, used } = storageBudget(state.workspace);
  const size = used < 1024 ? `${used} B` : used < bytesPerMiB ? `${(used / 1024).toFixed(1)} KiB` : `${(used / bytesPerMiB).toFixed(2)} MiB`;
  return `<details data-keep="material-budget">
    <summary>原文容量 · ${size} / ${limit} MiB</summary>
    <div class="gw-panel-content">
      <p class="gw-muted">计算文本、链接和留存的图片预览。引用随素材保留，视频在当前会话预览。</p>
      <div class="gw-actions"><label class="gw-field">原文容量上限（MiB）
        <input class="gw-input" id="gw-material-limit" type="number" min="1" max="${maxMaterialLimitMiB}" step="1" value="${limit}">
      </label>${action("应用上限", "save-material-limit")}</div>
      ${state.materialBudgetError ? `<p class="gw-alert" role="alert">${esc(state.materialBudgetError)}</p>` : ""}
    </div>
  </details>`;
}

export function renderShelf(state) {
  const entries = state.workspace.materials;
  const rows = entries.slice(0, state.limit).map(entry => `<li><div>
    <strong>${glyph("document")} ${esc(entry.name)}</strong>
    <p class="gw-muted">${entry.type === "pending" ? (entry.resolvedId ? "已补原文" : `${esc(entry.platform)} · 待补原文`) :
      entry.preview ? "OCR 文本与图片预览" : "可读原文"} · ${displayTime(entry.createdAt)}</p>
    ${entry.url ? `<p><code class="gw-content">${esc(entry.url)}</code> ${sourceLink(entry.url)}</p>` : ""}
    ${action(entry.type === "pending" && !entry.resolvedId ? "补充正文或字幕" : "打开素材", "open-material", entry.resolvedId || entry.id)}
  </div></li>`).join("");
  return heading("资料箱", entries.length ? `${entries.length} 项素材` : "保存原文或分享链接，之后可以逐项整理。") +
    `<div class="gw-actions">${action("回到素材提取", "open-source")}</div>${renderBudget(state)}
    <label class="gw-field gw-drop-zone" data-drop="materials"><strong>批量选取或拖入文件</strong>
      <span class="gw-muted">支持文本、字幕、带文字层的 PDF、PNG 和 JPG</span>
      <input class="gw-input" data-file="material-batch" type="file" multiple accept="${materialExtensions}">
    </label>${renderBatch(state.batch)}<ul class="gw-events" data-shelf-list>${rows}</ul>` +
    (entries.length > state.limit ? action("显示更多", "more-results") : "");
}

import { packageNotice } from "./package-files.mjs";
import { searchClassifications } from "./taxonomy.mjs";
import { classificationMatches, classificationOptions } from "./taxonomy-view.mjs";
import { searchAssets } from "./library.mjs";
import { locationRoot } from "./locations.mjs";
import { applyPromptScene, readPromptTemplate } from "./prompt-template.mjs";
import { versionOf } from "./workspace.mjs";
import { action, assetLabel, assetRow, escapeHTML as esc, filePath, glyph, heading, structureRow } from "./ui.mjs";
import { renderReferences } from "./source-view.mjs";

const choose = selected => selected ? " selected" : "";

function librarySearch(state) {
  const { workspace, query, filters, limit } = state;
  const byDirectory = workspace.directories.map(directory =>
    `<option value="${esc(directory.id)}"${choose(filters.directoryId === directory.id)}>${esc(directory.label)}</option>`).join("");
  const results = searchAssets(workspace.assets, query, filters);
  const categoryMatches = searchClassifications(workspace, query);
  return heading("搜索结果", results.length || categoryMatches.length ? `${categoryMatches.length} 个分类 · ${results.length} 项资产匹配` : "未找到匹配。可以换个用途、调用名或来源。") +
    `<div class="gw-filters">
      <label class="gw-field">类型<select class="gw-input" id="gw-filter-kind">
        <option value="">全部类型</option><option${choose(filters.kind === "Skill")}>Skill</option><option${choose(filters.kind === "Prompt")}>Prompt</option>
      </select></label>
      <label class="gw-field">来源<select class="gw-input" id="gw-filter-source" aria-label="来源"><option value="">全部来源</option>${byDirectory}</select></label>
    </div>` +
    classificationMatches(workspace, query) +
    (results.length ? `<ul class="gw-list" data-search-results aria-label="搜索匹配">${results.slice(0, limit).map(result => assetRow(result.asset, { match: result.terms })).join("")}</ul>` : "") +
    (results.length > limit ? action("显示更多", "more-results") : "");
}

function assetDetails(state, asset) {
  const current = versionOf(asset);
  const definition = asset.kind === "Prompt" && readPromptTemplate(current.body);
  const scene = state.reusePrompt.assetId === asset.id && state.reusePrompt.revision === current.number ? state.reusePrompt.scene : "";
  const reuse = definition ? `<details data-keep="reuse-prompt"><summary>套用可复用模板</summary>
    <div class="gw-panel-content" data-prompt-template>
      <p class="gw-muted">原文件 · 第 ${definition.line} 行</p>
      ${definition.hasScene ? `<label class="gw-field">画面内容<textarea class="gw-input" id="gw-prompt-scene" rows="3" maxlength="4000"
        placeholder="填写新的主体、动作和场景">${esc(scene)}</textarea></label>` : ""}
      <label class="gw-field">套用结果<textarea class="gw-input" id="gw-prompt-result" rows="8" readonly>${esc(applyPromptScene(definition, scene))}</textarea></label>
      ${action("复制提示词", "copy-reusable-prompt", "", "gw-primary")}
    </div></details>` : "";
  const path = asset.source.path && `<div class="gw-proof gw-asset-proof">${filePath(asset.source.path, asset.kind)}${current.line ? ` <span>第 ${current.line} 行</span>` : ""}<p>${esc(current.description)}</p>${action("复制路径", "copy-path", asset.id, "gw-quiet")}</div>`;
  const origin = `<p class="gw-muted">${esc(asset.source.label)} · v${current.number}${asset.missing ? " · 来源待定位" : ""}</p>`;
  const sources = current.references.length ? `<details data-keep="asset-proof"><summary>关联证据 · ${current.references.length} 段</summary>
    ${renderReferences(state, current.references, "asset:" + asset.id)}</details>` : "";
  const bundled=current.package;
  const packageFiles=bundled?.totalFiles?`<details data-keep="package-files"><summary>包内参考与文件 · ${bundled.totalFiles}</summary><p class="gw-muted">${esc(packageNotice(bundled))}这里只记录清单，内容保留在原目录。</p><ul class="gw-package-files">${bundled.files.map(file=>`<li><code class="gw-content">${esc(file.path)}</code><span>${file.size.toLocaleString()} B</span></li>`).join('')}</ul>${bundled.totalFiles>bundled.files.length?`<p class="gw-muted">清单显示前 ${bundled.files.length} 项，完整目录含 ${bundled.totalFiles} 项。</p>`:''}</details>`:'';
  const editor = current.body ? `<details data-keep="asset-edit"><summary>查看与编辑内容</summary>
    <div data-form="revision" data-id="${esc(asset.id)}" class="gw-panel-content">
      <label class="gw-field">当前正文<textarea class="gw-input" rows="8" maxlength="131072">${esc(current.body)}</textarea></label>
      <div class="gw-actions">${action("保存新版本", "revise-asset", asset.id)}${action(asset.kind === "Skill" ? "导出 SKILL.md" : "导出 Prompt", "download-asset", asset.id, "gw-quiet")}</div>
    </div></details>` : "";
  const opts = classificationOptions(state.workspace, asset.group);
  const classes = `<details data-keep="asset-class"><summary>调整分类和标签</summary><div data-form="classification" class="gw-panel-content">
    <label class="gw-field">所属分类<select class="gw-input">${opts}</select></label>
    <label class="gw-field">用途标签<input class="gw-input" maxlength="260" value="${esc(asset.tags.join("、"))}" placeholder="例如 摘要、纳排标准、证据表"></label>
    ${action("应用分类", "classify-asset", asset.id)}${action("管理分类", "open-taxonomy", asset.group, "gw-quiet")}
  </div></details>`;
  const favorite = state.workspace.favorites.includes(asset.id);
  const tags = asset.tags.length ? '<div class="gw-pill-row">' + asset.tags.map(tag => action(tag, "search-tag", tag, "gw-chip")).join("") + "</div>" : "";
  const add = state.route && state.route.task === state.task.trim() && !asset.missing && !asset.draft &&
    !state.route.steps.some(step => step.ref?.assetId === asset.id) ? action("加入当前路线", "append-asset", asset.id, "gw-primary") : "";
  return heading(current.title, current.summary, assetLabel(asset)) + origin +
    (current.name ? `<p class="gw-callname"><code>${esc(current.name)}</code> ${action("复制调用名", "copy-name", asset.id, "gw-quiet")}</p>` : "") +
    tags + (path ? `<details data-keep="asset-original"><summary>原始说明</summary>${path}</details>` : "") +
    sources + packageFiles + reuse + editor + classes + `<div class="gw-actions">${action(favorite ? "取消收藏" : "收藏", "favorite", asset.id)}${add}</div>`;
}

export function renderLibrary(state, tree) {
  if (state.query.trim()) return librarySearch(state);
  if (state.favoritesOnly) {
    const records = state.workspace.favorites.flatMap(id => tree.assets.has(id) ? [tree.assets.get(id)] : []);
    return heading("已收藏", records.length ? `${records.length} 项资产` : "在资产详情点收藏，之后可以从这里打开。") +
      `<ul class="gw-list">${records.map(asset => assetRow(asset)).join("")}</ul>` + action("返回技能库", "home");
  }
  const selected = tree.assets.get(state.selected);
  if (selected) return assetDetails(state, selected);
  const location = tree.locations.nodes.get(state.location);
  if (location) {
    const entries = [
      ...location.folders.map(folder => structureRow(folder, folder.count)),
      ...location.assets.map(asset => assetRow(asset, { file: asset.source.type !== "material" })),
    ];
    const root = location.id === locationRoot;
    return heading(root ? "按来源浏览" : location.label, `${location.count} 项资产`) +
      (root ? `<div class="gw-actions gw-library-actions">${action("导入目录", "open-directory", "", "gw-primary")}
        ${action("按分类", "browse-node", "root")}</div>` : "") +
      `<ul class="gw-list" data-location-list>${entries.slice(0, state.limit).join("")}</ul>` +
      (entries.length > state.limit ? action("显示更多", "more-results") : "");
  }
  const node = tree.taxonomy.nodes.get(state.trail.at(-1));
  if (node) {
    const entries = [...node.children.map(child => structureRow(child, child.count)), ...node.assets.map(asset => assetRow(asset))];
    return heading(node.label, node.description || `${node.count} 项资产${node.children.length ? ` · ${node.children.length} 个下级` : ''}`) +
      `<div class="gw-actions gw-class-tools">${action("新增下级", "open-new-classification", node.id)}${action("整理分类", "open-taxonomy", node.id, "gw-quiet")}</div>` +
      (entries.length ? `<ul class="gw-list">${entries.slice(0, state.limit).join('')}</ul>` : `<div class="gw-class-empty">${glyph(node.symbol,node.color)}<h3>这里还没有资产</h3><p>导入一个目录，或把库里的资产移到这里。</p>${action("导入目录", "directory-to-classification", node.id, "gw-primary")}${action("整理已有资产", "open-taxonomy", node.id)}</div>`) +
      (entries.length > state.limit ? action("显示更多", "more-results") : "");
  }
  return heading("我的技能库", "按主题浏览 Skill 和 Prompt，或搜名称和用途。") +
    `<div class="gw-actions gw-library-actions">
      ${action("导入目录", "open-directory", "", "gw-primary")}
      ${action("试一条路线", "example-task", "screening")}
      ${action("按来源", "browse-node", locationRoot)}
      ${action("已收藏" + (state.workspace.favorites.length ? " " + state.workspace.favorites.length : ""), "open-favorites")}
    </div><div class="gw-library-directory"><strong>我的星区 · ${tree.taxonomy.roots.length}</strong>${action("整理分类", "open-taxonomy", "", "gw-quiet")}</div><ul class="gw-list">${tree.taxonomy.roots.slice(0, state.limit).map(category => structureRow(category, category.count)).join("")}</ul>` +
    (tree.taxonomy.roots.length > state.limit ? action("显示更多分类", "more-results") : "");
}

const scanLabels = {
  new: "新增", update: "更新", same: "相同", conflict: "两边有修改",
  missing: "本次未读到", skip: "跳过", returned: "重新找到",
};

export function renderDirectory(state, tree) {
  const form = state.directory;
  const prior = state.workspace.directories.find(entry => entry.id === form.directoryId);
  const options = state.workspace.directories.map(entry =>
    `<option value="${esc(entry.id)}"${choose(form.directoryId === entry.id)}>${esc(entry.label)} · ${entry.kind}</option>`).join("");
  const classes = classificationOptions(state.workspace, form.group || "imports");
  const top = heading("导入目录", "选取自己的 Skill 或 Prompt 文件夹。确认后保存在当前浏览器。", "目录来源") +
    `<div class="gw-panel-content">
      <label class="gw-field">导入到<select id="gw-directory-source" class="gw-input"><option value="">新建来源</option>${options}</select></label>
      <label class="gw-field">目录内容<select id="gw-folder-kind" class="gw-input"${prior ? " disabled" : ""}>
        <option${choose((prior?.kind || form.kind) === "Skill")}>Skill</option><option${choose((prior?.kind || form.kind) === "Prompt")}>Prompt</option>
      </select></label>
      ${prior ? `<p class="gw-muted">重扫「${esc(prior.rootName)}」文件夹。两边都有修改的内容可逐项选择。</p>` :
        `<label class="gw-field">来源名称（可选）<input id="gw-folder-label" class="gw-input" maxlength="64" placeholder="默认使用目录名" value="${esc(form.label)}"></label>`}
      <label class="gw-field">新条目归类<select id="gw-folder-group" class="gw-input">${classes}</select></label>
      <label class="gw-field">选择本机目录<input type="file" class="gw-input" webkitdirectory multiple data-file="directory"></label>
    </div><p class="gw-muted" role="status" data-directory-status>${esc(form.status)}</p>`;
  if (!form.plan) return top;
  const { rows, kind, label } = form.plan;
  const counts = Object.keys(scanLabels).map(status => {
    const count = rows.filter(row => row.status === status).length;
    return count ? `${scanLabels[status]} ${count}` : "";
  }).filter(Boolean).join(" · ");
  const forReview = rows.filter(row => row.status !== "same");
  const indexed = rows.filter(row => row.indexed === true).length;
  const unlisted = rows.filter(row => row.indexed === false).length;
  const items = forReview.slice(0, form.limit).map((row, index) => {
    const editable = row.status !== "skip";
    const conflict = row.status === "conflict";
    const asset = tree.assets.get(row.assetId);
    const compare = conflict && asset ? `<details data-keep="conflict-${index}"><summary>查看两份内容</summary>
        <p class="gw-kicker">当前版本</p><pre class="gw-content">${esc(versionOf(asset).body)}</pre>
        <p class="gw-kicker">本次来源</p><pre class="gw-content">${esc(row.fields.body)}</pre></details>` : "";
    return `<li class="gw-scan-row" data-status="${row.status}"><div class="gw-scan-entry">
      ${editable ? `<input type="checkbox" data-scan-path="${esc(row.path)}" aria-label="${conflict ? "采用文件内容" : "确认"} ${esc(row.path)}"${form.selected.has(row.path) ? " checked" : ""}>` : ""}
      ${filePath(row.path, row.status === "skip" ? "" : kind)}<span class="gw-scan-status">${scanLabels[row.status]}</span>
    </div>${row.detail || row.indexed === false ? `<small>${esc(row.detail || "未列入提示词索引，可手动选入")}</small>` : ""}${row.fields?.package?.totalFiles?`<small>包内支持文件 ${row.fields.package.totalFiles} 项 · 原目录保留</small>`:""}${compare}</li>`;
  }).join("");
  return top + `<div class="gw-notice"><strong>${glyph("folder")} ${esc(label)}</strong><p>${esc(counts || "目录没有可索引的文件")}</p></div>
    ${indexed ? `<p class="gw-muted" data-prompt-index>索引内 ${indexed} 项 · 索引外 ${unlisted} 项</p>` : ""}
    ${forReview.length ? `<ul class="gw-import-sample" aria-label="导入文件预览">${items}</ul>` : ""}
    ${form.limit < forReview.length ? action("查看更多文件", "more-directory") : ""}
    <div class="gw-actions">${action("确认导入", "accept-directory", "", "gw-primary", !form.selected.size)}<span data-scan-count class="gw-muted">已选 ${form.selected.size} 项</span></div>`;
}

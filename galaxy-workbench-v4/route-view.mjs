import { candidatesForStep, examples, formatTaskCard } from "./route.mjs";
import { renderRevisionDiff } from "./revision-diff.mjs";
import { findSavedRoute, versionOf } from "./workspace.mjs";
import { action, assetLabel, assetRow, displayTime, escapeHTML as esc, filePath, glyph, heading } from "./ui.mjs";
import { renderReferences } from "./source-view.mjs";

function chooser(state, step) {
  const matches = candidatesForStep(state.route, step, state.workspace.assets, state.picker.query);
  return `<div class="gw-step-picker" data-step-picker>
    <label class="gw-field">搜索这一步的候选资产<input class="gw-input" id="gw-pick-search" maxlength="180" value="${esc(state.picker.query)}" placeholder="输入名称、用途或来源"></label>
    ${matches.length ? `<ul class="gw-list">${matches.map(match =>
      assetRow(match.asset, { match: match.terms, actionName: "choose-step-asset" })).join("")}</ul>` :
      '<p class="gw-muted">个人库还没有匹配项。可以换个词，或先从素材补齐这一步。</p>'}
    ${action("收起候选", "close-picker", "", "gw-quiet")}
  </div>`;
}

function routeStep(state, step, position, tree, dirty) {
  const asset = step.ref && tree.assets.get(step.ref.assetId);
  const version = asset && versionOf(asset, step.ref.revision);
  const latest = versionOf(asset);
  const gap = !version;
  const flag = gap ? `<span class="gw-gap-label">${step.needsChoice ? "需选择资产" : "待补资产"}</span>` :
    asset.missing ? '<span class="gw-gap-label">来源待定位</span>' : "";
  const proof = version ? `<div class="gw-proof">
    <p>${esc(asset.source.label)}${version.name ? " · " + esc(version.name) : ""}</p>
    ${asset.source.path ? filePath(asset.source.path, asset.kind) : ""}${version.line ? ` <span>第 ${version.line} 行</span>` : ""}
    ${version.description ? `<p>${esc(version.description)}</p>` : ""}
  </div>` : "";
  const change = version && latest.number > version.number ? `<div class="gw-version-notice">
    <p class="gw-alert">此路线保留 v${version.number}，有新版 v${latest.number}。</p>
    ${renderRevisionDiff(state, version, latest, "step-" + step.id)}
    ${action("采用新版", "advance-version", step.id, "gw-quiet", dirty || asset.missing)}
  </div>` : "";
  const gapActions = gap ? `<div class="gw-actions gw-step-actions">
    ${step.needsChoice ? action("从库选择", "pick-for-step", step.id, "gw-primary", dirty) : ""}
    ${action("从素材补齐", "source-for-step", step.id, step.needsChoice ? "gw-secondary" : "gw-primary", dirty)}
    ${step.needsChoice ? "" : action("从库选择", "pick-for-step", step.id, "gw-secondary", dirty)}
  </div>` : "";
  const details = `<details data-keep="route-proof-${esc(step.id)}"><summary>依据与定位</summary>
    <dl class="gw-io"><dt>输入</dt><dd>${esc(step.input)}</dd><dt>输出</dt><dd>${esc(step.output)}</dd></dl>
    ${proof}${version?.references.length ? renderReferences(state, version.references, "step-" + step.id, step.id) : ""}
    ${asset ? `<div class="gw-actions">${action("替换资产", "pick-for-step", step.id, "gw-secondary", dirty)}${action("查看星点", "open-asset", asset.id, "gw-quiet")}</div>` : ""}
  </details>`;
  return `<li class="gw-step${gap ? " gw-step-gap" : ""}${state.focusStep === step.id ? " gw-step-current" : ""}" data-step="${esc(step.id)}"
    ${state.pulse?.id === step.id ? ' data-filled="true"' : ""} tabindex="-1">
    <div class="gw-step-caption"><span class="gw-step-index">${position + 1}</span><strong>${esc(step.title)}</strong>${flag}</div>
    ${version ? `<p class="gw-route-asset">${glyph(asset.kind === "Prompt" ? "prompt" : "skill")}${esc(version.title)} <span class="gw-muted">· v${version.number}</span></p>` : ""}
    ${step.reason ? `<p class="gw-step-reason">${esc(step.reason)}</p>` : ""}
    ${change}${gapActions}${details}
    ${state.picker?.id === step.id ? chooser(state, step) : ""}
    ${state.editSteps ? `<div class="gw-actions">
      ${action("上移", "step-up", step.id, "gw-quiet", dirty || position === 0)}
      ${action("下移", "step-down", step.id, "gw-quiet", dirty || position + 1 === state.route.steps.length)}
      ${action("移除步骤", "step-remove", step.id, "gw-quiet", dirty)}
    </div>` : ""}
  </li>`;
}

export function renderRoute(state, tree) {
  const examplesMarkup = examples.map(example => action(example.label, "example-task", example.id, "gw-chip")).join("");
  const form = `<div class="gw-panel-content">
    <label class="gw-field">描述目标和使用环境<textarea id="gw-task" class="gw-input" rows="3" maxlength="720"
      placeholder="例如 筛选 EEG 论文摘要，按纳排标准输出证据表">${esc(state.task)}</textarea></label>
    <div class="gw-pill-row">${examplesMarkup}</div>
    <div class="gw-actions">${action("生成路线", "plan-task", "", "gw-primary", !state.task.trim())}</div>
  </div>`;
  const constraints = state.route?.constraints || [];
  const choices = state.plan?.choices || [];
  if (!state.route) {
    const start = heading("为任务找技能") + form;
    if (choices.length && state.plan.input === state.task.trim()) {
      return start + '<p class="gw-notice">识别到多个方向。请选择先处理哪一项。</p><div class="gw-pill-row">' +
        choices.map(choice => action(choice.label, "resolve-route", choice.id)).join("") + "</div>";
    }
    return start + (state.plan?.input === state.task.trim() ?
      '<p class="gw-alert" role="alert">个人库里还缺少足够依据。可以补充目标产物或已有材料。</p>' +
      action("手动新建路线", "blank-route") : "");
  }
  const dirty = state.route.task !== state.task.trim();
  const holes = state.route.steps.filter(step => !step.ref).length;
  const saved = findSavedRoute(state.workspace, state.route);
  const entries = state.route.steps.map((step, index) => routeStep(state, step, index, tree, dirty)).join("");
  const taskCard = state.cardVisible ? `<div data-task-card${dirty ? " hidden" : ""}>
      <label class="gw-field">可复制任务卡<textarea class="gw-input" id="gw-export" rows="10" readonly>${esc(formatTaskCard(state.route, state.workspace.assets))}</textarea></label>
      <div class="gw-actions">${action("复制任务卡", "copy-task")}${action("下载 Markdown", "download-task", "", "gw-quiet")}</div></div>` : "";
  return `<div class="gw-route-summary"><h2>${esc(state.route.title)}</h2>
    <span>${state.route.steps.length} 步${holes ? ` · ${holes} 步待补` : ""}</span></div>
    <p class="gw-muted gw-task-synopsis">${esc(state.route.task)}</p>
    <details class="gw-task-editor" data-keep="task-edit"${dirty ? " open" : ""}><summary>编辑任务</summary>${form}</details>
    <p class="gw-alert" data-task-dirty${dirty ? "" : " hidden"}>任务描述已修改，请重新生成路线。</p>
    <div class="gw-actions gw-route-actions">
      ${action("保存路线", "save-route", "", "gw-primary", dirty || !state.route.steps.length)}
      ${action("查看任务卡", "toggle-task-card", "", "gw-secondary", dirty || !state.route.steps.length)}
      ${action(state.editSteps ? "完成编辑" : "编辑步骤", "edit-steps", "", "gw-quiet", dirty)}
      <span class="gw-muted gw-route-save-state" data-route-save-state${dirty ? " hidden" : ""}>
        ${saved ? `已保存 v${saved.number}` : "待保存"}</span>
    </div>
    ${taskCard}
    ${constraints.length ? `<div class="gw-notice gw-constraints"><strong>限制</strong><ul>${constraints.map(item => `<li>${esc(item)}</li>`).join("")}</ul></div>` : ""}
    <ol class="gw-steps"${dirty ? " inert" : ""}>${entries}</ol>
    ${state.editSteps ? `<label class="gw-field">新步骤名称<input class="gw-input" id="gw-step-title" maxlength="64" placeholder="例如 核对数据来源"></label>
      ${action("添加待补步骤", "add-gap", "", "gw-secondary", dirty)}` : ""}`;
}

function eventRows(state, tree) {
  return state.workspace.events.slice(0, state.limit).map(event => {
    const asset = tree.assets.get(event.assetId);
    const previous = asset && versionOf(asset, event.from);
    const next = asset && versionOf(asset, event.to);
    const changes = event.from && event.to && previous && next ?
      renderRevisionDiff(state, previous, next, event.id, `查看改动 · v${event.from} → v${event.to}`) : "";
    const affected = changes ? state.workspace.routes.filter(route =>
      route.steps.some(step => step.ref?.assetId === asset.id && step.ref.revision < event.to)) : [];
    const impact = affected.length ? `<details data-keep="impact-${esc(event.id)}" data-route-impact>
      <summary>查看仍引用旧版的 ${affected.length} 条路线</summary>
      <ul class="gw-inline-list">${affected.slice(0, state.limit).map(route =>
        `<li>${action(`${route.title} · 路线 v${route.number}`, "reopen-route", route.id, "gw-quiet")}</li>`).join("")}</ul>
    </details>` : "";
    return `<li><strong>${esc(event.title)}</strong><p class="gw-muted">${displayTime(event.createdAt)} · ${esc(event.detail)}</p>
      ${changes}${impact}<div class="gw-actions">${asset ? action("查看资产", "open-asset", asset.id, "gw-quiet") : ""}
      ${event.routeId ? action("打开路线", "reopen-route", event.routeId, "gw-quiet") : ""}
      ${event.materialId ? action("查看素材", "open-material", event.materialId, "gw-quiet") : ""}
      ${event.classificationId && tree.taxonomy.nodes.has(event.classificationId) ? action("查看分类", "open-taxonomy", event.classificationId, "gw-quiet") : ""}
      ${event.classificationMoves?.length && !event.classificationReverted ? action("撤销归类", "undo-classification-move", event.id, "gw-quiet") : ""}</div></li>`;
  }).join("");
}

export function renderHistory(state, tree) {
  const routes = state.workspace.routes.slice(0, state.limit).map(route => `<li><button type="button" data-action="reopen-route" data-value="${esc(route.id)}">
      <span class="gw-item-label">${esc(route.title)}</span><span class="gw-item-icon">v${route.number}</span>
      <small>${displayTime(route.createdAt)} · ${esc(route.task)}</small></button></li>`).join("");
  return heading("最近变更", state.workspace.events.length ? "" : "入库、版本修改和路线保存都会记录在这里。") +
    `<div class="gw-actions">${action("备份工作区", "backup-workspace")}${action("资料箱", "open-shelf")}</div>
    ${routes ? `<h3>已保存路线</h3><ul class="gw-list">${routes}</ul>` : ""}
    ${state.workspace.events.length ? `<h3>操作记录</h3><ul class="gw-events">${eventRows(state, tree)}</ul>` : ""}
    ${Math.max(state.workspace.events.length, state.workspace.routes.length) > state.limit ? action("显示更多", "more-results") : ""}
    <details data-keep="backup"><summary>恢复备份</summary>
      <label class="gw-field">选择工作区文件<input type="file" class="gw-input" data-file="backup" accept=".json,application/json"></label>
      ${state.backup?.error ? `<p class="gw-alert" role="alert">${esc(state.backup.error)}</p>` : ""}
      ${state.backup?.workspace ? `<p class="gw-notice">备份含 ${state.backup.workspace.assets.length} 项资产、${state.backup.workspace.routes.length} 条路线。恢复会替换当前浏览器的工作区。</p>
        <div class="gw-actions">${action("确认恢复备份", "restore-workspace", "", "gw-primary")}${action("取消恢复", "cancel-restore")}</div>` : ""}
    </details>`;
}

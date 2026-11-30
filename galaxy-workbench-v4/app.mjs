import { createGalaxyExhibit } from "./galaxy-exhibit.mjs";
import { mountIcons } from "./icons.mjs";
import { classificationLineage } from "./taxonomy.mjs";
import { createTaxonomyActions, emptyTaxonomyView } from "./taxonomy-controller.mjs";
import { createBatchActions } from "./batch-controller.mjs";
import { applyDirectoryPlan, parseAssetFile, reviewDirectory, searchAssets, suggestedDirectoryPaths } from "./library.mjs";
import { locationRoot } from "./locations.mjs";
import { composeDraft } from "./materials.mjs";
import { createMaterialActions, emptyMaterial, materialFollowsRoute } from "./material-controller.mjs";
import { applyPromptScene, readPromptTemplate } from "./prompt-template.mjs";
import { addStep, candidatesForStep, examples, formatTaskCard, planTask } from "./route.mjs";
import {
  appendVersion, createWorkspace, describeRevision, exportWorkspace, importWorkspace, openWorkspace,
  referenceTo, rememberEvent, storeRoute, versionOf,
} from "./workspace.mjs";
import { indexTree } from "./star-map.mjs";
import { createWorkbenchView } from "./workbench-view.mjs";
import { showcaseLink } from "./release-profile.mjs";

const root = document.getElementById("galaxy-workbench");
mountIcons(root);
// Mac 上快捷键实际是 Command 键，提示不要写 Ctrl。
if (/mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform)) {
  const shortcut = root.querySelector(".gw-search kbd");
  if (shortcut) shortcut.textContent = "⌘K";
}
const exhibit = createGalaxyExhibit(root);

const emptyFilters = () => ({ kind: "", directoryId: "" });
const activityKey = "galaxy-workbench.latest-viewed-event";

function recentlyViewed() {
  try {
    return localStorage.getItem(activityKey) || "";
  } catch {
    return "";
  }
}

const state = {
  workspace: createWorkspace(), storage: "loading", storageError: "", actionError: "", busy: false,
  mode: "browse", trail: [], location: "", selected: null, previous: [], query: "", filters: emptyFilters(), limit: 10, favoritesOnly: false,
  task: "", route: null, plan: null, picker: null, focusStep: "", cardVisible: false, editSteps: false, pulse: null,
  material: emptyMaterial(null), batch: null, materialBudgetError: "", reusePrompt: { assetId: "", revision: 0, scene: "" },
  directory: { directoryId: "", kind: "Skill", label: "", group: "imports", plan: null, selected: new Set(), status: "", limit: 10 },
  backup: null, seenEventId: recentlyViewed(), taxonomy: emptyTaxonomyView(), graphPage: 0,
};
let tree = indexTree(state.workspace);
let database = null;
let storageRevision = 0;
let directoryOperation = 0;
let fileOperation = 0;
let searchAnnounceTimer = 0;
const { panel, query, chart, renderChrome, renderPanel, render, say } = createWorkbenchView(root, state, () => tree);

function markActivityViewed() {
  const id = state.workspace.events[0]?.id;
  if (!id || state.seenEventId === id) return;
  state.seenEventId = id;
  try {
    localStorage.setItem(activityKey, id);
  } catch {
    // Keep the viewed state for this page if the browser blocks localStorage.
  }
}

function setPresentation(enabled, focusControl = true) {
  root.dataset.presentation=String(enabled);
  const control=root.querySelector('[data-action="toggle-presentation"]');
  control.setAttribute('aria-pressed',String(enabled));
  control.setAttribute('aria-label',enabled?'返回工作台':'沉浸星图');control.title=enabled?'返回工作台':'沉浸星图';
  control.querySelector('span').textContent=enabled?'返回工作台':'沉浸星图';
  if(enabled&&focusControl)control.focus({preventScroll:true});
  if(enabled) { state.mode='browse';state.query='';query.value=''; }
  exhibit.setVisible(enabled);
  render();
  say(enabled?'沉浸星图。可继续展开分类，按 Escape 返回工作台。':'已返回工作台');
}

function activate(mode, focus = false) {
  if(mode!=="browse"&&root.dataset.presentation==="true")setPresentation(false);
  if (state.mode !== mode) {
    state.limit = 10;
    state.actionError = "";
  }
  state.mode = mode;
  if (mode !== "browse") state.query = "";
  if (mode === "activity") markActivityViewed();
  render();
  if (focus && mode === "route") {
    const task = panel.querySelector("#gw-task");
    (task?.closest("details:not([open])")?.querySelector("summary") || task)?.focus();
  }
  else if (focus && mode === "source") panel.querySelector("#gw-material")?.focus();
}

function rememberMap() {
  state.previous.push({ trail: [...state.trail], location: state.location, selected: state.selected, query: state.query,
    filters: { ...state.filters }, favoritesOnly: state.favoritesOnly, graphPage: state.graphPage });
  if (state.previous.length > 50) state.previous.shift();
}

function navigateMap(id, toggle = false) {
  const asset = tree.assets.get(id);
  const location = tree.locations.nodes.get(id);
  if (location || (asset && state.location)) {
    if (toggle && id === (state.selected || state.location)) {
      back();
      return;
    }
    if (state.mode === "browse") rememberMap();
    state.location = location?.id || tree.locations.assetParents.get(asset.id) || locationRoot;
    state.trail = [];
    state.graphPage = 0;
    state.selected = asset?.id || null;
    state.favoritesOnly = false;
    state.query = "";
    state.limit = 10;
    activate("browse");
    say(asset ? versionOf(asset).title : location.label);
    return;
  }
  const classification = tree.taxonomy.nodes.get(asset?.group || id);
  if (id !== "root" && !asset && !classification) return;
  if (toggle && (state.selected || state.trail.length) && id === (state.selected || state.trail.at(-1))) {
    back();
    return;
  }
  if (state.mode === "browse") rememberMap();
  state.location = "";
  state.trail = classificationLineage(tree.taxonomy, classification?.id).map(node => node.id);
  state.graphPage = 0;
  state.selected = asset?.id || null;
  state.favoritesOnly = false;
  state.query = "";
  state.limit = 10;
  activate("browse");
  say(asset ? versionOf(asset).title : classification?.label || "全部星区");
}

function back() {
  if ((state.mode === "source" || state.mode === "shelf") && materialFollowsRoute(state)) {
    activate("route");
    return;
  }
  if (state.mode !== "browse") {
    activate("browse");
    return;
  }
  if (state.favoritesOnly) {
    state.favoritesOnly = false;
    state.limit = 10;
    render();
    return;
  }
  const previous = state.previous.pop();
  if (previous) Object.assign(state, previous);
  else if (state.selected) state.selected = null;
  else if (state.location) state.location = tree.locations.nodes.get(state.location)?.parent || "";
  else state.trail.pop();
  if (!state.location) {
    const id = state.selected ? tree.assets.get(state.selected)?.group : state.trail.at(-1);
    if (state.selected && !tree.assets.has(state.selected)) state.selected = null;
    state.trail = classificationLineage(tree.taxonomy, id).map(node => node.id);
  }
  render();
}

async function commit(mutator, message, afterWrite, onValidationError) {
  if (state.busy || state.storage === "loading") return;
  state.busy = true;
  state.storageError = "";
  state.actionError = "";
  renderChrome();
  let result;
  let writing = false;
  try {
    const pending = structuredClone(state.workspace);
    result = mutator(pending);
    const nextTree = indexTree(pending);
    writing = true;
    if (database) storageRevision = await database.write(pending, storageRevision);
    state.workspace = pending;
    tree = nextTree;
    if (state.mode === "activity") markActivityViewed();
  } catch (error) {
    const message = error.message || "本次变更没有保存";
    if (writing) state.storageError = message;
    else if (!onValidationError) state.actionError = message;
    state.busy = false;
    renderChrome();
    if (!writing) onValidationError?.(message);
    say(message);
    return;
  }
  state.busy = false;
  if (afterWrite) afterWrite(result);
  else render();
  const text = typeof message === "function" ? message(result) : message;
  say(text + (database ? "" : " · 仅本页临时保存"));
  return result;
}

async function reopenWorkspace() {
  if (state.busy) return;
  state.busy = true;
  renderChrome();
  try {
    const store = database || await openWorkspace();
    const { revision, workspace } = await store.read();
    database = store;
    storageRevision = revision;
    state.workspace = workspace;
    tree = indexTree(workspace);
    state.storage = "ready";
    state.storageError = "";
    state.directory.plan = null;
    state.directory.selected.clear();
    state.backup = null;
    if (state.selected && !tree.assets.has(state.selected)) state.selected = null;
    state.trail = classificationLineage(tree.taxonomy, state.selected ? tree.assets.get(state.selected)?.group : state.trail.at(-1)).map(n => n.id);
    if (!tree.taxonomy.nodes.has(state.taxonomy.nodeId)) state.taxonomy = emptyTaxonomyView();
  } catch {
    if (state.storage === "loading") state.storage = "temporary";
    state.storageError = "无法从浏览器数据库读取工作区。可以临时使用，并从变更页备份。";
  }
  state.busy = false;
  render();
}

function submitPlan(choice = "") {
  if (!state.task.trim()) return;
  const result = planTask(state.task, state.workspace.assets, choice);
  state.plan = { ...result, input: state.task.trim() };
  state.route = result.route;
  state.picker = null;
  state.cardVisible = false;
  state.focusStep = "";
  state.editSteps = false;
  activate("route");
  say(result.route ? `已生成 ${result.route.steps.length} 步候选路线` : result.choices.length ? "请选择本次任务方向" : "还没有可确定的路线");
}

const hasCurrentRoute = () => state.route && state.route.task === state.task.trim();
const getStep = id => state.route?.steps.find(step => step.id === id);

function focusStep(id, scroll = true) {
  if (!getStep(id)) return;
  state.focusStep = id;
  if (state.mode !== "route") activate("route");
  else render();
  const card = panel.querySelector(`[data-step="${CSS.escape(id)}"]`);
  if (scroll && card) {
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: "nearest" });
  }
}

function signalFilled(id) {
  const token = crypto.randomUUID();
  state.pulse = { id, token };
  window.setTimeout(() => {
    if (state.pulse?.token !== token) return;
    state.pulse = null;
    panel.querySelector("[data-filled]")?.removeAttribute("data-filled");
    chart.render();
  }, 850);
}

function fillStep(step, asset, reason) {
  const changed = !step.ref;
  step.ref = referenceTo(asset);
  delete step.needsChoice;
  if (step.id === "selected-asset") step.output = versionOf(asset).summary;
  if (reason) step.reason = reason;
  state.picker = null;
  state.cardVisible = false;
  state.focusStep = step.id;
  if (changed) signalFilled(step.id);
  activate("route");
  focusStep(step.id);
}

async function acceptImport() {
  const { plan, selected } = state.directory;
  if (!plan || !selected.size) return;
  await commit(workspace => {
    const result = applyDirectoryPlan(workspace, plan, selected);
    result.revisions.forEach(revision => describeRevision(workspace, revision.assetId, revision.from, revision.to));
    const detail = `新增 ${result.added} · 更新 ${result.changed} · 本次未读到 ${result.missing}`;
    rememberEvent(workspace, "导入目录 · " + plan.label, detail);
    return { ...result, detail };
  }, result => "已导入 · " + result.detail, result => {
    Object.assign(state.directory, { directoryId: result.directoryId || "", plan: null, status: "已导入 · " + result.detail });
    state.directory.selected.clear();
    render();
  });
}

async function editAsset(id, button) {
  const current = tree.assets.get(id);
  const input = button.closest("[data-form]").querySelector("textarea").value;
  if (!current || !input.trim() || input.trimEnd() === versionOf(current).body) return;
  await commit(workspace => {
    const asset = workspace.assets.find(item => item.id === id);
    const prior = versionOf(asset);
    const fields = parseAssetFile(asset.kind, asset.source.path, input);
    const next = appendVersion(asset, { ...fields, title: asset.kind === "Prompt" || asset.draft ? prior.title : fields.title });
    describeRevision(workspace, id, prior.number, next.number);
    return next.number;
  }, revision => "已保存 v" + revision);
}

async function classifyAsset(id, button) {
  const form = button.closest("[data-form]");
  const group = tree.taxonomy.nodes.get(form.querySelector("select").value);
  if (!group) return;
  const tags = [...new Set(form.querySelector("input").value.split(/[，、,\n]+/).map(tag => tag.trim()).filter(Boolean))].slice(0, 20);
  await commit(workspace => {
    const asset = workspace.assets.find(item => item.id === id);
    if (asset.group === group.id && JSON.stringify(asset.tags) === JSON.stringify(tags)) return;
    asset.group = group.id;
    asset.tags = tags;
    rememberEvent(workspace, "调整分类 · " + versionOf(asset).title, group.label, { assetId: id });
  }, "已更新分类与用途标签", () => {
    state.trail = classificationLineage(tree.taxonomy, group.id).map(node => node.id);
    state.graphPage = 0;
    render();
  });
}

async function saveRoute() {
  if (!hasCurrentRoute() || !state.route.steps.length) return;
  await commit(workspace => storeRoute(workspace, state.route), saved => `路线已保存 · v${saved.number}`);
}

function reopenRoute(id) {
  const saved = state.workspace.routes.find(entry => entry.id === id);
  if (!saved) return;
  state.task = saved.task;
  state.route = { task: saved.task, title: saved.title, constraints: [...saved.constraints], steps: structuredClone(saved.steps) };
  state.plan = null;
  state.cardVisible = false;
  state.editSteps = false;
  state.focusStep = "";
  state.picker = null;
  activate("route");
}

function adjustStep(id, offset) {
  if (!hasCurrentRoute()) return;
  const steps = state.route.steps;
  const index = steps.findIndex(step => step.id === id);
  if (index < 0) return;
  if (!offset) steps.splice(index, 1);
  else if (steps[index + offset]) [steps[index], steps[index + offset]] = [steps[index + offset], steps[index]];
  state.picker = null;
  state.cardVisible = false;
  render();
}

function download(name, body, type) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copy(text, fallback) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    say("已复制");
  } catch {
    if (fallback) {
      fallback.focus();
      fallback.select();
    }
    say("复制未成功，可手动选择文本复制");
  }
}

const {
  analyzeInput, cancelReading, clearVideo, draftCommit, editInput, focusEvidence, loadMaterial, loadDemo,
  readLink, readSource, readVideoFile, resetInput, savePending, selectLinkDraft, showCue, toggleLinkDraft, useLinkText, useVideo,
} = createMaterialActions(state, { panel, render, renderPanel, renderGraph: chart.render, say, activate, commit, hasCurrentRoute, getStep, fillStep, navigateMap });
const { readBatch, cancelBatch, saveBatch, saveLimit } = createBatchActions(state, { panel, renderPanel, commit });

const taxonomyActions = createTaxonomyActions(state, { activate, render, renderPanel, commit, getTree: () => tree, navigateMap, panel });

const handlers = {
  ...taxonomyActions.handlers,
  "open-new-classification": value => { taxonomyActions.handlers["open-taxonomy"](value); taxonomyActions.handlers["new-classification"](value); },
  "directory-to-classification": value => {
    state.directory.group = value;
    if (state.directory.plan) state.directory.plan.group = value;
    activate("directory");
  },
  "graph-page": value => { state.graphPage = Math.max(0, Number(value) || 0); chart.render(); },
  "browse-node": value => navigateMap(value, true),
  "open-asset": value => navigateMap(value),
  "home": () => navigateMap("root"),
  "breadcrumb": value => navigateMap(state.trail[Number(value) - 1] || "root"),
  "show-group-list": value => {
    if(root.dataset.presentation==="true")setPresentation(false);
    navigateMap(value);
    panel.querySelector(".gw-list button")?.focus({ preventScroll: true });
  },
  "clear-search": () => { state.query = ""; state.filters = emptyFilters(); render(); query.focus(); },
  "search-tag": value => { state.query = value; state.filters = emptyFilters(); state.limit = 10; render(); query.focus(); },
  "more-results": () => { state.limit += 12; renderPanel(); },
  "open-directory": () => activate("directory"),
  "more-directory": () => { state.directory.limit += 12; renderPanel(); },
  "accept-directory": acceptImport,
  "open-favorites": () => {
    if (state.mode === "browse" && state.favoritesOnly) { back(); return; }
    state.query = "";
    state.limit = 10;
    state.favoritesOnly = true;
    activate("browse");
  },
  "favorite": id => commit(workspace => {
    if (workspace.favorites.includes(id)) workspace.favorites = workspace.favorites.filter(item => item !== id);
    else workspace.favorites.push(id);
  }, "收藏已更新"),
  "revise-asset": editAsset,
  "classify-asset": classifyAsset,
  "copy-name": id => copy(versionOf(tree.assets.get(id))?.name),
  "copy-reusable-prompt": () => {
    const output = panel.querySelector("#gw-prompt-result");
    if (output) copy(output.value, output);
  },
  "copy-path": id => {
    const asset = tree.assets.get(id);
    if (asset) copy(asset.source.path);
  },
  "download-asset": id => {
    const asset = tree.assets.get(id);
    const version = versionOf(asset);
    if (version?.body) download(asset.kind === "Skill" ? "SKILL.md" : version.title + ".md", version.body, "text/markdown;charset=utf-8");
  },
  "reload-workspace": reopenWorkspace,
  "plan-task": () => submitPlan(),
  "example-task": value => {
    const sample = examples.find(item => item.id === value);
    if (!sample) return;
    state.task = sample.sample;
    submitPlan();
  },
  "resolve-route": value => submitPlan(value),
  "blank-route": () => {
    if (!state.task.trim()) return;
    state.route = { task: state.task.trim(), title: "自定义路线", constraints: [], steps: [] };
    state.editSteps = true;
    state.cardVisible = false;
    activate("route");
    panel.querySelector("#gw-step-title")?.focus();
  },
  "save-route": saveRoute,
  "resume-route": () => activate("route"),
  "reopen-route": reopenRoute,
  "focus-step": focusStep,
  "toggle-task-card": () => { if (hasCurrentRoute()) { state.cardVisible = !state.cardVisible; renderPanel(); } },
  "copy-task": () => { if (hasCurrentRoute()) copy(formatTaskCard(state.route, state.workspace.assets), panel.querySelector("#gw-export")); },
  "download-task": () => {
    if (hasCurrentRoute()) download("银河永恒-任务卡.md", formatTaskCard(state.route, state.workspace.assets), "text/markdown;charset=utf-8");
  },
  "advance-version": value => {
    if (!hasCurrentRoute()) return;
    const step = getStep(value);
    const asset = step?.ref && tree.assets.get(step.ref.assetId);
    if (asset && !asset.missing) fillStep(step, asset);
  },
  "append-asset": id => {
    const asset = tree.assets.get(id);
    if (!hasCurrentRoute() || !asset || asset.missing || asset.draft) return;
    addStep(state.route, asset);
    state.cardVisible = false;
    activate("route");
    focusStep(state.route.steps.find(step => step.ref?.assetId === id).id);
  },
  "source-for-step": id => {
    if (!hasCurrentRoute() || !getStep(id)) return;
    state.focusStep = id;
    if (state.material.target?.stepId === id && state.material.target.task === state.route.task) {
      activate("source", true);
      return;
    }
    clearVideo();
    state.material = emptyMaterial({ stepId: id, task: state.route.task });
    activate("source", true);
  },
  "pick-for-step": id => {
    if (!hasCurrentRoute() || !getStep(id)) return;
    state.picker = { id, query: "" };
    state.focusStep = id;
    render();
    panel.querySelector("#gw-pick-search")?.focus();
  },
  "close-picker": () => { state.picker = null; renderPanel(); },
  "choose-step-asset": id => {
    const step = getStep(state.picker?.id);
    if (!hasCurrentRoute() || !step) return;
    const entry = candidatesForStep(state.route, step, state.workspace.assets, state.picker.query).find(match => match.asset.id === id);
    if (entry) fillStep(step, entry.asset, "用户从个人库选入这一步。");
  },
  "edit-steps": () => { if (hasCurrentRoute()) { state.editSteps = !state.editSteps; renderPanel(); } },
  "step-up": id => adjustStep(id, -1),
  "step-down": id => adjustStep(id, 1),
  "step-remove": id => adjustStep(id, 0),
  "add-gap": () => {
    const title = panel.querySelector("#gw-step-title")?.value.trim();
    if (!hasCurrentRoute() || !title) return;
    state.route.steps.push({
      id: "step-" + crypto.randomUUID(), title, input: "当前任务材料", output: "",
      reason: "由用户补充。", ref: null,
    });
    render();
  },
  "open-source": () => activate("source"),
  "open-shelf": () => activate("shelf"),
  "open-material": (id, button) => loadMaterial(id, Number(button.dataset.line), button.dataset.evidenceStep),
  "sample-material": loadDemo,
  "sample-link": () => {
    resetInput();
    editInput(showcaseLink);
    analyzeInput();
  },
  "reset-material": resetInput,
  "extract-material": analyzeInput,
  "read-link": readLink,
  "cancel-link-reading": cancelReading,
  "select-link-draft": selectLinkDraft,
  "save-link-drafts": () => draftCommit("link"),
  "use-link-text": useLinkText,
  "save-pending": savePending,
  "save-draft": () => draftCommit("draft"),
  "save-raw-material": () => draftCommit("raw"),
  "save-material-batch": saveBatch,
  "cancel-material-batch": cancelBatch,
  "save-material-limit": saveLimit,
  "remove-video": () => { clearVideo(); renderPanel(); },
  "show-evidence": showCue,
  "show-picture-table": value => {
    showCue(value);
    const evidence = panel.querySelector("[data-picture-text]");
    evidence?.focus({ preventScroll: true });
    evidence?.scrollIntoView({ block: "nearest" });
  },
  "focus-evidence": focusEvidence,
  "toggle-full-evidence": () => {
    state.material.allRows = !state.material.allRows;
    state.material.filter = "";
    state.material.page = 0;
    renderPanel();
  },
  "evidence-page": value => {
    state.material.page = Math.max(0, state.material.page + Number(value));
    renderPanel();
  },
  "recompose-draft": () => {
    const material = state.material;
    if (!material.draft || material.input !== material.analysis.input) return;
    material.draft.body = composeDraft(material.analysis.rows, material.draft.selected);
    renderPanel();
    say("已根据所选证据更新草稿");
  },
  "backup-workspace": () => download("银河永恒-工作区.json", exportWorkspace(state.workspace), "application/json;charset=utf-8"),
  "restore-workspace": () => {
    const backup = state.backup?.workspace;
    if (!backup) return;
    commit(workspace => {
      Object.assign(workspace, backup);
      rememberEvent(workspace, "恢复工作区", "已从备份恢复");
    }, "工作区已恢复", () => {
      state.backup = null;
      state.taxonomy = emptyTaxonomyView();
      state.graphPage = 0;
      state.trail = [];
      state.location = "";
      state.selected = null;
      state.previous = [];
      state.task = "";
      state.route = null;
      state.plan = null;
      clearVideo();
      state.material = emptyMaterial(null);
      state.reusePrompt = { assetId: "", revision: 0, scene: "" };
      state.batch = null;
      state.materialBudgetError = "";
      state.directory.plan = null;
      state.directory.directoryId = "";
      state.filters = emptyFilters();
      render();
    });
  },
  "cancel-restore": () => { state.backup = null; renderPanel(); },
};

root.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button || button.disabled || state.busy || state.storage === "loading") return;
  if(button.dataset.action==="toggle-presentation"){setPresentation(root.dataset.presentation!=="true");return;}
  if (button.dataset.mode) activate(button.dataset.mode, true);
  else if (button.dataset.action) handlers[button.dataset.action]?.(button.dataset.value, button);
});

function syncTaskInput() {
  const generated = panel.querySelector("[data-action=plan-task]");
  if (generated) generated.disabled = !state.task.trim();
  if (!state.route) {
    panel.querySelectorAll("[data-action=resolve-route]").forEach(button => {
      button.disabled = state.plan?.input !== state.task.trim();
    });
    return;
  }
  const dirty = !hasCurrentRoute();
  panel.querySelector("[data-task-dirty]").hidden = !dirty;
  const steps = panel.querySelector(".gw-steps");
  steps.inert = dirty;
  for (const button of panel.querySelectorAll(".gw-route-actions button, [data-action=add-gap]")) {
    button.disabled = dirty || (!state.route.steps.length && ["save-route", "toggle-task-card"].includes(button.dataset.action));
  }
  const card = panel.querySelector("[data-task-card]");
  if (card) card.hidden = dirty;
  const saved = panel.querySelector("[data-route-save-state]");
  if (saved) saved.hidden = dirty;
}

query.addEventListener("input", () => {
  state.query = query.value;
  state.limit = 10;
  state.mode = "browse";
  state.favoritesOnly = false;
  render();
  // Debounced so screen readers hear one count per pause, not per keystroke.
  window.clearTimeout(searchAnnounceTimer);
  searchAnnounceTimer = window.setTimeout(() => {
    if (state.mode !== "browse" || !state.query.trim()) return;
    const shown = panel.querySelectorAll("[data-search-results] button").length;
    say(shown ? `已显示 ${shown} 项匹配` : "没有找到匹配的资产");
  }, 400);
});

query.addEventListener("keydown", event => {
  if (event.isComposing || !["Enter", "ArrowDown"].includes(event.key)) return;
  const first = panel.querySelector("[data-search-results] button");
  if (!first) return;
  event.preventDefault();
  if (event.key === "ArrowDown") first.focus();
  else {
    const id = first.dataset.value;
    navigateMap(id);
    chart.focus(id);
  }
});

panel.addEventListener("keydown", event => {
  taxonomyActions.keydown(event);
  const list = event.target.closest("[data-search-results]");
  if (!list || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
  const buttons = [...panel.querySelectorAll("[data-search-results] button")];
  const index = buttons.indexOf(event.target);
  if (index < 0) return;
  event.preventDefault();
  if (event.key === "ArrowUp" && index === 0) query.focus();
  else buttons[index + (event.key === "ArrowUp" ? -1 : 1)]?.focus();
});

document.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    if(root.dataset.presentation==="true")setPresentation(false);
    query.focus();
    return;
  }
  if(event.key==="Escape"&&root.dataset.presentation==="true"&&!state.busy){event.preventDefault();setPresentation(false);root.querySelector('[data-action="toggle-presentation"]').focus();return;}
  if (event.key !== "Escape" || !root.contains(document.activeElement) || state.busy) return;

  if (state.picker && state.mode === "route") {
    const step = state.picker.id;
    state.picker = null;
    focusStep(step);
  } else if (state.query) handlers["clear-search"]();
  else if (document.activeElement.closest("details[open]")) {
    const disclosure = document.activeElement.closest("details[open]");
    disclosure.open = false;
    disclosure.querySelector("summary")?.focus();
  } else back();
});

panel.addEventListener("input", event => {
  taxonomyActions.input(event);
  const input = event.target;
  if (input.id === "gw-task") {
    state.task = input.value;
    syncTaskInput();
  } else if (input.id === "gw-material") {
    editInput(input.value);
  } else if (input.id === "gw-picture-time") {
    state.material.pictureTime = input.value;
  } else if (input.id === "gw-prompt-scene") {
    const asset = tree.assets.get(state.selected);
    const current = versionOf(asset);
    const definition = current && readPromptTemplate(current.body);
    if (definition) {
      state.reusePrompt = { assetId: asset.id, revision: current.number, scene: input.value };
      panel.querySelector("#gw-prompt-result").value = applyPromptScene(definition, input.value);
    }
  } else if (input.id === "gw-pick-search" && state.picker) {
    state.picker.query = input.value;
    renderPanel();
  } else if (input.id === "gw-evidence-filter") {
    state.material.filter = input.value;
    state.material.page = 0;
    renderPanel();
  } else if (input.id === "gw-folder-label") {
    state.directory.label = input.value;
    invalidateDirectory();
  } else if (state.material.draft) {
    const field = ({
      "gw-draft-title": "title", "gw-draft-body": "body", "gw-draft-skill-name": "skillName",
    })[input.id];
    if (field) state.material.draft[field] = input.value;
  }
});

function invalidateDirectory() {
  directoryOperation++;
  if (!state.directory.plan && !state.directory.status) return;
  state.directory.plan = null;
  state.directory.status = "选项已改，请重新选择目录。";
  state.directory.selected.clear();
  renderPanel();
}

async function readDirectory(files) {
  const turn = ++directoryOperation;
  const { directoryId, kind, label, group } = state.directory;
  state.directory.status = "正在读取选中的目录…";
  state.directory.plan = null;
  renderPanel();
  try {
    const plan = await reviewDirectory(state.workspace, files, { directoryId, kind, label, group });
    if (turn !== directoryOperation) return;
    plan.group = state.directory.group;
    Object.assign(state.directory, {
      plan, limit: 10, status: "预览已就绪",
      selected: suggestedDirectoryPaths(plan),
    });
  } catch (error) {
    if (turn !== directoryOperation) return;
    state.directory.status = error.message;
  }
  if (state.mode === "directory") renderPanel();
}

async function readBackup(file) {
  const turn = ++fileOperation;
  try {
    if (file.size > 96 * 1024 * 1024) throw new Error("备份超过允许的文件大小");
    const backup = importWorkspace(await file.text());
    if (turn === fileOperation) state.backup = { workspace: backup };
  } catch (error) {
    if (turn === fileOperation) state.backup = { error: error instanceof SyntaxError ? "文件不是有效的 JSON 备份" : error.message };
  }
  if (turn === fileOperation && state.mode === "activity") renderPanel();
}

panel.addEventListener("change", event => {
  taxonomyActions.change(event);
  const input = event.target;
  const file = input.files?.[0];
  if (file) {
    if (state.busy) return;
    if (input.dataset.file === "directory") readDirectory(Array.from(input.files));
    else if (input.dataset.file === "material") readSource(file);
    else if (input.dataset.file === "material-batch") readBatch(Array.from(input.files));
    else if (input.dataset.file === "backup") readBackup(file);
    else if (input.dataset.file === "video") useVideo(file);
    else if (input.dataset.file === "video-ocr") readVideoFile(file);
    return;
  }
  if (input.id === "gw-picture-choice") {
    showCue(input.value);
  } else if (input.hasAttribute("data-link-candidate")) {
    toggleLinkDraft(input.dataset.linkCandidate, input.checked);
  } else if (input.hasAttribute("data-batch-index")) {
    const item = state.batch?.items.find(item => item.index === Number(input.dataset.batchIndex));
    if (!item) return;
    item.selected = input.checked;
    const save = panel.querySelector("[data-action=save-material-batch]");
    if (save) save.disabled = !state.batch.items.some(item => item.selected);
  } else if (input.id === "gw-filter-kind" || input.id === "gw-filter-source") {
    state.filters[input.id === "gw-filter-kind" ? "kind" : "directoryId"] = input.value;
    state.limit = 10;
    renderPanel();
  } else if (input.id === "gw-folder-group") {
    state.directory.group = input.value;
    if (state.directory.plan) state.directory.plan.group = input.value;
  } else if (input.id === "gw-directory-source" || input.id === "gw-folder-kind") {
    const field = input.id === "gw-directory-source" ? "directoryId" : "kind";
    state.directory[field] = input.value;
    invalidateDirectory();
    renderPanel();
  } else if (input.hasAttribute("data-scan-path")) {
    if (input.checked) state.directory.selected.add(input.dataset.scanPath);
    else state.directory.selected.delete(input.dataset.scanPath);
    panel.querySelector("[data-scan-count]").textContent = `已选 ${state.directory.selected.size} 项`;
    panel.querySelector("[data-action=accept-directory]").disabled = !state.directory.selected.size;
  } else if (["gw-draft-kind", "gw-draft-related", "gw-draft-group"].includes(input.id)) {
    const field = input.id.slice("gw-draft-".length);
    state.material.draft[field] = input.value;
    render();
  } else if (input.hasAttribute("data-evidence-line")) {
    const draft = state.material.draft;
    const line = Number(input.dataset.evidenceLine);
    if (input.checked) draft.selected = [...new Set([...draft.selected, line])];
    else draft.selected = draft.selected.filter(existing => existing !== line);
    const counter = panel.querySelector("[data-evidence-count]");
    counter.textContent = `已选 ${draft.selected.length} 段`;
  }
});

panel.addEventListener("dragover", event => {
  if (!event.target.closest("[data-drop=materials]") || !event.dataTransfer.types.includes("Files")) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = state.busy ? "none" : "copy";
});

panel.addEventListener("drop", event => {
  if (!event.target.closest("[data-drop=materials]") || !event.dataTransfer.files.length) return;
  event.preventDefault();
  if (!state.busy) readBatch(Array.from(event.dataTransfer.files));
});

void reopenWorkspace().then(() => {
  if (new URLSearchParams(location.search).get("view") === "galaxy") setPresentation(true, false);
  else exhibit.openWorkbench();
});

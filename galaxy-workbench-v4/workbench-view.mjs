import { renderDirectory, renderLibrary } from "./library-view.mjs";
import { renderTaxonomy } from "./taxonomy-view.mjs";
import { locationLineage } from "./locations.mjs";
import { materialFollowsRoute } from "./material-controller.mjs";
import { renderHistory, renderRoute } from "./route-view.mjs";
import { renderShelf, renderSource } from "./source-view.mjs";
import { createStarMap, planGraph } from "./star-map.mjs";
import { action, escapeHTML as esc, glyph } from "./ui.mjs";
import { versionOf } from "./workspace.mjs";

export function createWorkbenchView(root, state, getTree) {
  const panel = root.querySelector(".gw-panel");
  const query = root.querySelector("#gw-query");
  const crumbs = root.querySelector(".gw-crumbs");
  const announcement = root.querySelector("[data-announcement]");
  const storageAlert = root.querySelector("[data-workspace-alert]");
  let panelIdentity = "";
  let panelMode = "";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const panelMemory = new Map();
  const chart = createStarMap(root, width => planGraph(state, getTree(), width));

  function say(text) {
    announcement.textContent = text;
  }

  function renderChrome() {
    root.dataset.current = state.mode;
    root.dataset.searching = String(state.mode === "browse" && Boolean(state.query.trim()));
    root.toggleAttribute("data-saving", state.busy);
    panel.setAttribute("aria-busy", String(state.busy || state.storage === "loading"));
    root.querySelectorAll("[data-mode]").forEach(control => {
      control.setAttribute("aria-pressed", String(control.dataset.mode === state.mode ||
        (control.dataset.mode === "browse" && ["directory", "taxonomy"].includes(state.mode)) ||
        (control.dataset.mode === "source" && state.mode === "shelf")));
    });
    root.querySelector(".gw-quick [data-action='open-favorites']").setAttribute(
      "aria-pressed",String(state.mode === "browse" && state.favoritesOnly));
    const lastViewed = state.workspace.events.findIndex(event => event.id === state.seenEventId);
    const eventCount = lastViewed < 0 ? state.workspace.events.length : lastViewed;
    const unread = root.querySelector("[data-unread]");
    unread.hidden = eventCount === 0 || state.mode === "activity";
    unread.textContent = String(eventCount);
    if (query.value !== state.query) query.value = state.query;
    query.readOnly = state.busy;
    root.querySelector("[data-action=clear-search]").hidden = !state.query;
    const origin = root.querySelector(".gw-origin");
    origin.textContent = state.storage === "ready" ? `保存到当前浏览器 · ${getTree().assets.size} 项` :
      state.storage === "loading" ? "正在打开工作区" : `本页临时工作区 · ${getTree().assets.size} 项`;
    const problem = state.storageError || state.actionError;
    storageAlert.hidden = !problem;
    storageAlert.innerHTML = problem ? `<span role="alert">${esc(problem)}</span>${state.storageError ? " " + action("重新读取工作区", "reload-workspace") : ""}` : "";
  }

  function levelMark(depth) {
    if (!depth) return "";
    return `<span class="gw-level" style="--visible-ticks:${Math.min(depth, 6)}" title="第 ${depth} 级目录">L${depth}</span>`;
  }

  function renderCrumbs() {
    if (state.mode !== "browse") {
      const name = state.mode === "route" ? state.route?.title :
        state.mode === "source" ? state.material.draft?.title || state.material.name :
        ({ activity: "最近变更", directory: "导入目录", shelf: "资料箱", taxonomy: "分类目录" }[state.mode]);
      const materialRoute = (state.mode === "source" || state.mode === "shelf") && materialFollowsRoute(state);
      crumbs.innerHTML = (materialRoute ? action("返回任务路线", "resume-route", "", "gw-quiet") :
        action("返回星图", "home", "", "gw-quiet")) +
        (name ? `<span class="gw-divider" aria-hidden="true">${glyph("chevron-right")}</span><span aria-current="location">${esc(name)}</span>` : "");
      return;
    }
    const tree = getTree();
    const selected = tree.assets.get(state.selected);
    if (state.location) {
      const locations = locationLineage(tree.locations, state.location);
      const links = locations.map(item => action(item.label, "browse-node", item.id, "gw-quiet"));
      if (selected) {
        const file = selected.source.type === "material" ? versionOf(selected).title : selected.source.path.split("/").at(-1);
        links.push(`<span aria-current="location">${esc(file)}</span>`);
      }
      crumbs.innerHTML = links.join(` <span class="gw-divider" aria-hidden="true">${glyph("chevron-right")}</span> `) + levelMark(locations.length - 1);
      return;
    }
    const labels = [];
    for (const [depth, key] of state.trail.entries()) {
      if (state.trail.length > 4 && depth > 0 && depth < state.trail.length - 2) {
        if (depth === 1) labels.push(action("完整路径", "open-taxonomy", state.trail.at(-1), "gw-quiet"));
        continue;
      }
      const entry = getTree().taxonomy.nodes.get(key);
      if (entry) labels.push(action(entry.label, "breadcrumb", depth + 1, "gw-quiet"));
    }
    if (selected) labels.push(`<span aria-current="location">${esc(versionOf(selected).title)}</span>`);
    crumbs.innerHTML = [action("全部星区", "breadcrumb", 0, "gw-quiet"), ...labels].join(` <span class="gw-divider" aria-hidden="true">${glyph("chevron-right")}</span> `) + levelMark(state.trail.length);
  }

  function rememberPanel() {
    const active = panel.contains(document.activeElement) ? document.activeElement : null;
    let focus = active?.id ? "#" + CSS.escape(active.id) : "";
    if (active && !focus) {
      const details = active.closest("details[data-keep]");
      const area = details ? `details[data-keep="${CSS.escape(details.dataset.keep)}"]` : "";
      if (active.matches("summary") && area) focus = area + " > summary";
      else if (active.matches("button[data-action]")) {
        const button = `button[data-action="${CSS.escape(active.dataset.action)}"][data-value="${CSS.escape(active.dataset.value || "")}"]`;
        focus = area ? area + " " + button : button;
      }
    }
    const selection = active && typeof active.selectionStart === "number" ? [active.selectionStart, active.selectionEnd] : null;
    const video = panel.querySelector("video");
    const media = video && state.material.video && video.src === state.material.video.url ?
      { url: video.src, time: video.currentTime, playing: !video.paused } : null;
    return { focus, selection, media, y: panel.scrollTop,
      details: [...panel.querySelectorAll("details[data-keep][open]")].map(item => item.dataset.keep) };
  }

  function renderPanel() {
    const scope = {
      browse: [state.selected, state.trail, state.location, state.favoritesOnly, Boolean(state.query.trim())],
      taxonomy: [state.taxonomy.nodeId, Boolean(state.taxonomy.form), state.taxonomy.bulk],
      route: [state.route?.task], source: [state.material.name, state.material.parent?.id, state.material.target?.stepId],
    }[state.mode] || [];
    const key = JSON.stringify([state.mode, ...scope]);
    const now = panelIdentity ? rememberPanel() : null;
    if (now && key !== panelIdentity) {
      panelMemory.delete(panelIdentity);
      panelMemory.set(panelIdentity, now);
      if (panelMemory.size > 18) panelMemory.delete(panelMemory.keys().next().value);
    }
    const keep = key === panelIdentity ? now : panelMemory.get(key);
    panelIdentity = key;
    const view = {
      browse: renderLibrary, directory: renderDirectory, taxonomy: renderTaxonomy, route: renderRoute,
      source: renderSource, shelf: renderShelf, activity: renderHistory,
    }[state.mode];
    panel.innerHTML = view(state, getTree());
    // Open the heading along the same horizontal axis as the active instrument.
    if (panelMode && panelMode !== state.mode && !reducedMotion.matches) {
      panel.querySelector(":scope > h2, :scope > .gw-route-summary > h2")?.animate?.([
        { clipPath:"inset(-.16em 55% -.16em 0)", transform:"translateX(-8px)" },
        { clipPath:"inset(-.16em 0 -.16em 0)", transform:"translateX(0)" },
      ], { duration:245, easing:"cubic-bezier(.16,1,.3,1)" });
    }
    panelMode = state.mode;
    if (!keep) {
      panel.scrollTop = 0;
      return;
    }
    const expanded = new Set(keep.details);
    for (const element of panel.querySelectorAll("details[data-keep]")) {
      if (expanded.has(element.dataset.keep)) element.open = true;
    }
    if (keep.focus) {
      const target = panel.querySelector(keep.focus);
      if (target?.getClientRects().length) {
        target.focus({ preventScroll: true });
        if (keep.selection) target.setSelectionRange(...keep.selection);
      }
    }
    panel.scrollTop = keep.y;
    const player = panel.querySelector("video");
    if (player && keep.media?.url === player.src) {
      const resume = () => {
        if (keep.media.time > 0 && Number.isFinite(player.duration)) player.currentTime = Math.min(keep.media.time, player.duration);
        if (keep.media.playing) player.play().catch(() => {});
      };
      if (player.readyState >= 1) resume();
      else player.addEventListener("loadedmetadata", resume, { once: true });
    }
  }

  function render() {
    renderChrome();
    renderCrumbs();
    renderPanel();
    chart.render();
  }

  return { panel, query, chart, renderChrome, renderPanel, render, say };
}

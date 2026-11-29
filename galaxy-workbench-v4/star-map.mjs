import { artifactDepthScale, celestialIcon, folderArtifact } from "./celestial-kinds.mjs";
import { astronomySymbols } from "./artifact-kinds.mjs";
import { iconMarkup } from "./icons.mjs";
import { classificationLineage, indexTaxonomy } from "./taxonomy.mjs";
import { indexLocations, locationLineage, locationRoot } from "./locations.mjs";
import { materialFollowsRoute } from "./material-controller.mjs";
import { drawSky } from "./sky.mjs";
import { assetSymbol, escapeHTML as esc, glyph } from "./ui.mjs";
import { versionOf } from "./workspace.mjs";

const svgNS = "http://www.w3.org/2000/svg";
const cyan = "#9aeef9";
const plum = "#c4abff";
const amber = "#ffcb88";

export function indexTree(workspace) {
  const assets = new Map(workspace.assets.map(asset => [asset.id, asset]));
  const taxonomy = indexTaxonomy(workspace);
  // Compatibility maps remain for physical-source and existing integrations.
  const categories = new Map(taxonomy.roots.map(node => [node.id, { ...node, groups: node.children }]));
  const groups = new Map(taxonomy.flat.filter(node => node.parent).map(node => [node.id, { ...node, category: classificationLineage(taxonomy, node.id)[0].id }]));
  return { assets, taxonomy, groups, categories, locations: indexLocations(workspace) };
}

function orbitPoints(count, wide) {
  if (count === 1) return [[.76, .47]];
  if (count === 2) return [[.22, .43], [.78, .43]];
  if (count === 3) return [[.22, .30], [.77, .28], [.50, .77]];
  if (count === 4) return [[.24, .23], [.75, .22], [.75, .71], [.24, .73]];
  if (count === 7) return [[.20, .22], [.50, .15], [.80, .22], [.79, .52], [.71, .78], [.29, .78], [.20, .52]];
  const tight = [[.23, .23], [.73, .21], [.80, .46], [.73, .72], [.25, .74], [.19, .46]];
  const open = [[.25, .19], [.70, .18], [.84, .43], [.72, .70], [.27, .74], [.13, .47]];
  return (wide ? open : tight).slice(0, count);
}

function routePoints(count, wide) {
  if (count === 1) return [[.50, .47]];
  if (count === 2) return [[.25, .48], [.74, .42]];
  if (count === 3) return [[.19, .47], [.50, .28], [.80, .45]];
  if (count === 4) return [[.23, .30], [.76, .24], [.76, .68], [.24, .71]];
  return wide ? [[.17, .27], [.49, .18], [.82, .27], [.82, .64], [.49, .75], [.17, .68]] :
    [[.19, .23], [.50, .17], [.81, .29], [.81, .65], [.49, .75], [.18, .67]];
}

function routeLayout(state, tree, wide) {
  const steps = state.route.steps;
  const displayed = steps.length > 6 ? steps.slice(0, 5) : steps;
  const points = routePoints(Math.min(steps.length, 6), wide);
  const tiles = displayed.map((step, index) => {
    const asset = step.ref && tree.assets.get(step.ref.assetId);
    const version = asset && versionOf(asset, step.ref.revision);
    return {
      id: "route@" + step.id, value: step.id, action: "focus-step", label: step.title,
      subtitle: !version ? (step.needsChoice ? "待选择" : "待补") : asset.missing ? "来源待定位" : "",
      color: !version ? amber : asset.kind === "Prompt" ? plum : cyan,
      symbol: version ? assetSymbol(asset.kind, false, version.package) : "gap",
      point: points[index], gap: !version, focus: state.focusStep === step.id || steps.length === 1,
      pulse: state.pulse?.id === step.id ? state.pulse.token : "",
    };
  });
  if (steps.length > displayed.length) {
    tiles.push({ id: "route-more", action: "focus-step", value: steps[displayed.length].id,
      label: `还有 ${steps.length - displayed.length} 步`, point: points[displayed.length], color: cyan, symbol: "skill" });
  }
  if (state.mode === "source" && materialFollowsRoute(state)) {
    const material = state.material;
    const evidence = material.analysis?.rows?.find(row => row.line === (material.point ?? material.draft?.selected[0]));
    const stepId = material.target?.stepId || material.returnStep;
    const anchor = tiles.find(tile => tile.id === "route@" + stepId);
    if (evidence && anchor) {
      const point = displayed.length >= 4 ? [.5, .49] : [Math.min(.74, Math.max(.25, anchor.point[0])), .72];
      tiles.push({ id: "source@proof", action: "focus-evidence", value: evidence.line,
        label: "原文证据", subtitle: evidence.label, point, anchor: anchor.id, color: amber, symbol: "document" });
    }
  }
  return { tiles, route: true, travel: 0 };
}

function orbitLayout(central, children, width, travel, moreId, pageIndex = 0) {
  const paged = children.length > 7;
  const pages = paged ? Math.ceil(children.length / 6) : 1;
  const index = Math.min(pages - 1, Math.max(0, Number(pageIndex) || 0));
  let shown = paged ? children.slice(index * 6, (index + 1) * 6) : children;
  const page = paged ? { index, pages, total: children.length, scope: moreId || 'root', from: index * 6 + 1, to: Math.min(children.length, (index + 1) * 6) } : null;
  if (paged) shown = [...shown, { id: 'group-more', value: (index + 1) % pages, action: 'graph-page',
    label: index < pages - 1 ? '下一组' : '回到第一组', subtitle: `${index + 1} / ${pages}`, symbol: 'next', color: cyan }];
  const points = orbitPoints(shown.length, width > 475);
  const tiles = [{ ...central, focus: true, point: [.50, .48] }, ...shown.map((item, i) => ({ ...item, point: points[i] }))];
  return { tiles, route: false, travel, page };
}

export function planGraph(state, tree, width) {
  const followsTask = (state.mode === "source" || state.mode === "shelf") && materialFollowsRoute(state);
  if ((state.mode === "route" || followsTask) && state.route?.steps.length) return routeLayout(state, tree, width > 475);
  const targetId = state.mode === "source" && state.material.draft?.related || state.selected;
  const selected = tree.assets.get(targetId);
  const location = state.location && (tree.locations.nodes.get(state.location) || tree.locations.nodes.get(locationRoot));
  const node = tree.taxonomy.nodes.get(selected?.group || state.trail.at(-1));
  const category = classificationLineage(tree.taxonomy, node?.id)[0];
  const assetTile = asset => {
    const version = versionOf(asset);
    const file = Boolean(location && asset.source.type !== "material");
    return {
      id: asset.id, action: "browse-node", value: asset.id,
      label: file ? asset.source.path.split("/").at(-1) : version.title,
      subtitle: asset.missing ? "来源待定位" : file ? version.title : "",
      symbol: assetSymbol(asset.kind, file, version.package),
      artifact: celestialIcon(assetSymbol(asset.kind, file, version.package)), color: asset.kind === "Prompt" ? plum : node?.color || category?.color || cyan,
      satellite: Boolean(version.references.length), draft: asset.draft,
    };
  };
  const structure = (item, depth) => ({
    id: item.id, value: item.id, action: "browse-node", label: item.label, subtitle: String(item.count),
    symbol: item.symbol || "folder",
    artifact: astronomySymbols.some(([symbol]) => symbol === item.symbol) ? item.symbol : folderArtifact(depth), depth,
    color: item.color || "#c4cedd",
  });
  const activeNode = state.selected || state.location || state.trail.at(-1);
  const returnNode = tile => state.mode === "browse" && tile.id === activeNode
    ? { ...tile, artifact: "homing-nexus", depth: 0, returns: true }
    : tile;
  if (location) {
    const depth = locationLineage(tree.locations, location.id).length - 1;
    const center = returnNode(selected ? assetTile(selected) : structure(location, depth));
    const nearby = [...location.folders.map(folder => structure(folder, depth + 1)),
      ...location.assets.filter(asset => asset.id !== selected?.id).map(assetTile)];
    return orbitLayout(center, nearby, width, depth + Number(Boolean(selected)), location.id, state.graphPage);
  }
  const depth = classificationLineage(tree.taxonomy, node?.id).length;
  const central = selected ? returnNode(assetTile(selected)) : node ? returnNode(structure(node, depth)) :
    { id: "root", value: "root", action: "browse-node", label: "全部资产", subtitle: `${tree.assets.size} 项资产`, symbol: "archive", artifact: "armillary-1", color: cyan };
  const children = node ? [...node.children.map(entry => structure(entry, depth + 1)), ...node.assets.filter(asset => asset.id !== selected?.id).map(assetTile)] :
    tree.taxonomy.roots.map(entry => structure(entry, 1));
  return orbitLayout(central, children, width, depth + Number(Boolean(selected)), node?.id, state.graphPage);
}

function pathBetween(from, to, route) {
  const bend = route ? 19 : 7;
  return `M ${from.x} ${from.y} Q ${(from.x + to.x) / 2} ${(from.y + to.y) / 2 - bend} ${to.x} ${to.y}`;
}

function showFallbackNote(stage) {
  if (stage.querySelector(".gw-space-note")) return;
  const note = document.createElement("p");
  note.className = "gw-space-note";
  note.setAttribute("role", "status");
  note.textContent = "当前设备不支持 3D，已切换为平面星图";
  stage.append(note);
}

export function createStarMap(root, layout) {
  const stage = root.querySelector(".gw-stage");
  const sky = stage.querySelector(".gw-sky");
  const links = stage.querySelector(".gw-links");
  const marks = stage.querySelector(".gw-marks");
  const paging = root.querySelector(".gw-map-paging");
  let pageKey = "";
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const elements = new Map();
  let signature = "";
  let generation = 0;
  let previous = [];
  let lastTiles = [];
  let raf = 0;
  let linkFrame = 0;
  let skySize = "";
  let space = null;
  let sceneOptions = {};
  let spaceConnections = null;
  import("./space-scene.mjs").then(({ createSpaceScene }) => {
    space = createSpaceScene(stage);
    space.update(sceneOptions);
    space.setConnections?.(spaceConnections);
  }).catch(() => { stage.dataset.space = "fallback"; showFallbackNote(stage); });

  // Arrow keys move between star-map nodes by their on-screen position,
  // so keyboard users are not limited to Tab order.
  marks.addEventListener("keydown", event => {
    const direction = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[event.key];
    if (!direction) return;
    const button = event.target.closest(".gw-node");
    const current = button && lastTiles.find(tile => tile.id === button.dataset.node);
    if (!current) return;
    let best = null, bestScore = Infinity;
    for (const tile of lastTiles) {
      if (tile.id === current.id) continue;
      const dx = tile.x - current.x, dy = tile.y - current.y;
      const along = dx * direction[0] + dy * direction[1];
      if (along <= 0) continue;
      const perp = Math.abs(dx * direction[1] - dy * direction[0]);
      const score = perp * 2 + along * .5;
      if (score < bestScore) { bestScore = score; best = tile; }
    }
    if (!best) return;
    event.preventDefault();
    elements.get(best.id)?.button.focus({ preventScroll: true });
  });

  function place(button, point) {
    if (stage.dataset.space === "ready" && space?.move) {
      space.move(button, point);
      return;
    }
    button.style.setProperty("--x", point.x);
    button.style.setProperty("--y", point.y);
  }

  function leave(id, record, sink) {
    record.button.classList.add("is-leaving");
    record.button.disabled = true;
    place(record.button, sink);
    const finish = () => {
      if (elements.get(id) !== record || !record.button.classList.contains("is-leaving")) return;
      record.button.remove();
      elements.delete(id);
    };
    if (reduced.matches) finish();
    else record.timer = window.setTimeout(finish, 375);
  }

  function connect(entries, route, current, animate) {
    window.cancelAnimationFrame(linkFrame);
    links.replaceChildren();
    const rings = route ? [] : [38, 72, 115].map(radius => {
      const circle = document.createElementNS(svgNS, "ellipse");
      circle.setAttribute("rx", radius);
      circle.setAttribute("ry", radius * .69);
      circle.setAttribute("class", "gw-orbit");
      links.append(circle);
      return circle;
    });
    const segments = entries.slice(1).map((entry, index) => {
      const segment = document.createElementNS(svgNS, "path");
      const source = entry.tile.anchor;
      const priorIndex = source ? entries.findIndex(({ tile }) => tile.id === source) : route ? index : 0;
      const predecessor = entries[priorIndex];
      const sparse = !source && (predecessor.tile.gap || entry.tile.gap);
      const pulse = route && (predecessor.tile.pulse || entry.tile.pulse);
      segment.setAttribute("class", "gw-edge" + (source ? " gw-edge-source" : route ? " gw-edge-route" : "") +
        (sparse ? " gw-edge-gap" : "") + (pulse && !sparse ? " gw-link-pulse" : ""));
      links.append(segment);
      return { segment, from: source ? index + 1 : priorIndex, to: source ? priorIndex : index + 1 };
    });
    const end = performance.now() + (animate && !reduced.matches ? 410 : 0);
    const apply = (element, name, value) => {
      const next = String(value);
      if (element.getAttribute(name) !== next) element.setAttribute(name, next);
    };
    const draw = (now, anchors) => {
      if (generation !== current) return;
      let points = anchors && entries.map(({ button }) => anchors.get(button));
      if (!points?.every(Boolean)) {
        const bounds = links.getBoundingClientRect();
        points = entries.map(({ button }) => {
          const mark = button.firstElementChild.getBoundingClientRect();
          return { x: mark.left - bounds.left + mark.width / 2, y: mark.top - bounds.top + mark.height / 2 };
        });
      }
      const center = points[0];
      if (!center) return;
      for (const ring of rings) {
        apply(ring, "cx", center.x);
        apply(ring, "cy", center.y);
      }
      segments.forEach(({ segment, from, to }) => apply(segment, "d", pathBetween(points[from], points[to], route)));
      if (now < end && stage.dataset.space !== "ready") linkFrame = window.requestAnimationFrame(draw);
    };
    spaceConnections = anchors => draw(Infinity, anchors);
    space?.setConnections?.(spaceConnections);
    if (stage.dataset.space !== "ready" || !space?.move) draw(performance.now());
  }

  function render() {
    const stageWidth = stage.clientWidth;
    const w = marks.clientWidth || stageWidth;
    let h = stage.clientHeight;
    if (!w || !h) return;
    // Reserve the actual path height, then keep enough space for distinct orbits.
    // The path is absolutely positioned and can resize without resizing the stage.
    const pathOffset=Math.max(0,root.querySelector('.gw-crumbs').getBoundingClientRect().bottom-stage.getBoundingClientRect().top);
    const topInset=pathOffset+44,bottomInset=76;
    const minimumHeight=Math.ceil(topInset+bottomInset+(w<600?330:300));
    const minimum=minimumHeight+'px';
    if(stage.style.getPropertyValue('--graph-min-height')!==minimum)stage.style.setProperty('--graph-min-height',minimum);
    h=stage.clientHeight;
    const plotHeight=h-topInset-bottomInset;
    const sizeKey = `${w}x${h}:${window.devicePixelRatio}:path${pathOffset.toFixed(2)}`;
    const skyKey = stageWidth + "x" + h + ":" + window.devicePixelRatio;
    if (skySize !== skyKey) {
      skySize = skyKey;
      drawSky(stage, sky);
    }
    const { tiles, route, travel, page } = layout(w);
    if (paging) {
      paging.hidden = !page;
      const nextKey = JSON.stringify(page);
      if (page && pageKey !== nextKey) {
        const focused = paging.contains(document.activeElement) ? document.activeElement.dataset.pageDirection : '';
        paging.innerHTML = `<button type="button" data-action="graph-page" data-page-direction="previous" data-value="${page.index - 1}"${page.index === 0 ? ' disabled' : ''}>上一组</button>
          <span aria-live="polite">${page.from}–${page.to} / ${page.total}</span><button type="button" data-action="graph-page" data-page-direction="next" data-value="${page.index + 1}"${page.index === page.pages - 1 ? ' disabled' : ''}>下一组</button>
          <button type="button" data-action="show-group-list" data-value="${esc(page.scope)}">全部列表</button>`;
        if (focused) (paging.querySelector(`[data-page-direction="${focused}"]:not(:disabled)`) || paging.querySelector('[data-page-direction]:not(:disabled)'))?.focus({ preventScroll: true });
      }
      pageKey = nextKey;
    }
    sceneOptions = { travel, route };
    space?.update(sceneOptions);
    const key = JSON.stringify([sizeKey, tiles, route, travel, reduced.matches]);
    if (signature === key) return;
    signature = key;
    const current = ++generation;
    window.cancelAnimationFrame(raf);
    const present = tiles.map(tile => ({ ...tile, x: w * tile.point[0], y: topInset+plotHeight*tile.point[1] }));
    lastTiles = present;
    const active = document.activeElement;
    const end = present[0];
    const priorFocus = previous.find(tile => tile.focus) || previous[0];
    const start = previous.find(tile => tile.id === end?.id) || priorFocus;
    const sink = present.find(tile => tile.id === priorFocus?.id) || end;
    const keep = new Set(present.map(tile => tile.id));
    const focusMustMove = marks.contains(active) && !keep.has(active.dataset.node);
    for (const [id, record] of elements) {
      if (keep.has(id)) continue;
      if (reduced.matches && record.timer) {
        window.clearTimeout(record.timer);
        record.timer = 0;
      }
      if (!record.timer && sink) leave(id, record, sink);
    }
    const enter = [];
    const entries = present.map(tile => {
      let record = elements.get(tile.id);
      if (record?.timer) {
        window.clearTimeout(record.timer);
        record.timer = 0;
      }
      if (!record) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "gw-node";
        marks.append(button);
        record = { button, timer: 0, content: "" };
        elements.set(tile.id, record);
        if (start && !reduced.matches) enter.push([button, tile]);
      }
      const { button } = record;
      button.classList.remove("is-leaving");
      button.classList.toggle("is-focus", Boolean(tile.focus));
      button.classList.toggle("is-draft", Boolean(tile.draft));
      button.classList.toggle("is-gap", Boolean(tile.gap));
      button.classList.toggle("is-evidence", Boolean(tile.anchor));
      button.classList.toggle("is-confirmed", Boolean(tile.pulse));
      button.disabled = false;
      button.dataset.action = tile.action;
      button.dataset.node = tile.id;
      button.dataset.value = tile.value;
      button.setAttribute("aria-label", tile.label + (tile.subtitle ? "，" + tile.subtitle : ""));
      button.title = tile.returns ? tile.label + " · 点击返回上一层" : tile.label;
      if (tile.returns) button.setAttribute("aria-description", "返回上一层");
      else button.removeAttribute("aria-description");
      button.style.setProperty("--star", tile.color);
      const artifact = tile.artifact || celestialIcon(tile.symbol);
      button.dataset.artifact = artifact;
      button.dataset.artifactDepth = String(tile.depth || 0);
      button.style.setProperty("--artifact-depth-scale", artifactDepthScale(tile.depth || 0));
      button.dataset.accent = tile.depth ? tile.color : "";
      const art = `<span class="gw-node-marker" aria-hidden="true">${iconMarkup(artifact)}</span>
        <span class="gw-node-label">${glyph(tile.symbol,tile.symbol==='folder'?tile.color:'')}<span>${esc(tile.label)}</span></span>${tile.subtitle ? `<span class="gw-node-count">${esc(tile.subtitle)}</span>` : ""}
        ${tile.satellite ? `<span class="gw-node-satellite" aria-label="有关联原文">${glyph("source")}</span>` : ""}`;
      if (record.content !== art) {
        record.content = art;
        button.innerHTML = art;
      }
      const isEntering = enter.at(-1)?.[0] === button;
      place(button, isEntering ? start : tile);
      return { button, tile };
    });
    if (enter.length) {
      // The fallback uses CSS transitions and needs the starting layout flushed.
      // WebGL already has the origin in its node motion state.
      if (stage.dataset.space !== "ready" || !space?.move) marks.getBoundingClientRect();
      raf = window.requestAnimationFrame(() => {
        if (generation === current) enter.forEach(([button, destination]) => place(button, destination));
      });
    }
    stage.style.setProperty("--sky-x", travel * -7 + "px");
    stage.style.setProperty("--sky-y", travel * -3 + "px");
    stage.style.setProperty("--sky-scale", String(1.03 + travel * .05));
    connect(entries, route, current, Boolean(previous.length));
    previous = present;
    if (focusMustMove) entries[0]?.button.focus({ preventScroll: true });
  }

  const observer = new ResizeObserver(render);
  observer.observe(stage);
  observer.observe(root.querySelector(".gw-crumbs"));
  reduced.addEventListener("change", render);
  return { render, focus(id) { elements.get(id)?.button.focus({ preventScroll: true }); } };
}

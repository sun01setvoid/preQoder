import { celestialIcon, isCelestialArtifact } from "./celestial-kinds.mjs";
import { artifactImageKey, isArtifactSymbol } from "./artifact-kinds.mjs";
import { artifactVersions } from "./artifact-versions.mjs";
// Authored optical and navigation symbols. A shared 24-unit drawing grid keeps
// the line weight consistent from the observatory toolbar to the asset list.
const drawings = {
  cluster: '<path d="m3 5 4 3 4 1 3 5 7-1-1 7-7 1 1-7" opacity=".62"/><g fill="currentColor" stroke="none"><circle cx="3" cy="5" r="1.25"/><circle cx="7" cy="8" r="1.25"/><circle cx="11" cy="9" r="1.25"/><circle cx="14" cy="14" r="1.25"/><circle cx="21" cy="13" r="1.25"/><circle cx="20" cy="20" r="1.25"/><circle cx="13" cy="21" r="1.25"/></g>',
  orion: '<path d="m5 4 4 7-3 9m13-16-4 9 3 7M9 11l3 1 3 1M5 4l14 0M6 20l12 0" opacity=".52"/><g fill="currentColor" stroke="none"><circle cx="5" cy="4" r="1.5"/><circle cx="19" cy="4" r="1.3"/><circle cx="9" cy="11" r="1.15"/><circle cx="12" cy="12" r="1.15"/><circle cx="15" cy="13" r="1.15"/><circle cx="6" cy="20" r="1.3"/><circle cx="18" cy="20" r="1.5"/></g>',
  orrery: '<ellipse cx="12" cy="12" rx="10" ry="4.8" transform="rotate(-28 12 12)"/><ellipse cx="12" cy="12" rx="5.8" ry="2.8" transform="rotate(-28 12 12)" opacity=".5"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="20" cy="7.5" r="1.5" fill="currentColor" stroke="none"/><circle cx="7" cy="14.6" r="1" fill="currentColor" stroke="none"/>',
  armillary: '<circle cx="12" cy="10.5" r="7.8"/><ellipse cx="12" cy="10.5" rx="3.4" ry="7.8" transform="rotate(-25 12 10.5)"/><ellipse cx="12" cy="10.5" rx="9.5" ry="3" transform="rotate(-18 12 10.5)"/><path d="M12 18.5v3M8 22h8"/><circle cx="12" cy="10.5" r="1.2" fill="currentColor" stroke="none"/>',
  lyra: '<path d="m5 3 5 5 9 1-4 12-9-2 4-11" opacity=".58"/><g fill="currentColor" stroke="none"><circle cx="5" cy="3" r="1.8"/><circle cx="10" cy="8" r="1.25"/><circle cx="19" cy="9" r="1.25"/><circle cx="15" cy="21" r="1.25"/><circle cx="6" cy="19" r="1.25"/></g><path d="M5 0v1m-5 2h1m7 0h1" opacity=".6"/>',
  atlas: '<path d="M5 5h13v14H6a2.5 2.5 0 0 1 0-5h1V3H5a2 2 0 0 0 0 4m13 10h2V5h-2M6 19h14v-2"/><path d="m10 8 4 2-3 3" opacity=".6"/><g fill="currentColor" stroke="none"><circle cx="10" cy="8" r=".9"/><circle cx="14" cy="10" r=".9"/><circle cx="11" cy="13" r=".9"/></g>',
  astrolabe: '<circle cx="12" cy="13" r="8.2"/><path d="M10 4.5V2h4v2.5M12 5v2m0 12v2M4 13h2m12 0h2M7 18l10-10M8 8l6 2-3 5"/><circle cx="12" cy="13" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r=".9" fill="currentColor" stroke="none"/>',
  folder: '<path d="M3.5 8V5.5h6l2 2H20.5v11H3.5V8Z"/><path d="M3.5 10h17" opacity=".48"/><path d="M8 15h8" opacity=".4"/><circle cx="9" cy="15" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1" fill="currentColor" stroke="none"/>',
  skill: '<path d="M12 2.5V7m0 10v4.5M2.5 12H7m10 0h4.5"/><circle cx="12" cy="12" r="2.4" fill="currentColor" stroke="none"/><path d="M6.5 6.5a7.8 7.8 0 0 1 11 0m0 11a7.8 7.8 0 0 1-11 0" opacity=".45"/>',
  prompt: '<path d="M4.5 8a8.5 8.5 0 0 1 15 0m-15 8a8.5 8.5 0 0 0 15 0" opacity=".55"/><path d="M3 12h4l2-4 4 8 2-4h6"/><circle cx="3" cy="12" r="1" fill="currentColor" stroke="none"/><circle cx="21" cy="12" r="1" fill="currentColor" stroke="none"/>',
  document: '<path d="M6 3.5h8l4 4v13H6v-17Zm8 0v4h4M9 12h6m-6 4h5"/>',
  'skill-file': '<path d="M6 3.5h8l4 4v13H6v-17Zm8 0v4h4"/><path d="M12 10v7m-3.5-3.5h7"/><circle cx="12" cy="13.5" r="1.2" fill="currentColor" stroke="none"/>',
  'prompt-file': '<path d="M6 3.5h8l4 4v13H6v-17Zm8 0v4h4"/><path d="M8.5 14h2l1-2.5 2 5 1-2.5h1"/>',
  source: '<circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M8 6a7.2 7.2 0 0 0 0 12m8-12a7.2 7.2 0 0 1 0 12M5 3a11 11 0 0 0 0 18M19 3a11 11 0 0 1 0 18" opacity=".7"/>',
  gap: '<path d="M8 4a8.8 8.8 0 0 0-4 4m12-4a8.8 8.8 0 0 1 4 4M4 16a8.8 8.8 0 0 0 4 4m8 0a8.8 8.8 0 0 0 4-4"/><path d="M8 12h8m-4-4v8" opacity=".7"/>',
  add: '<path d="M12 4v16M4 12h16"/>',
  edit: '<path d="m5 15 10-10 4 4-10 10-5 1 1-5ZM13 7l4 4M14 4l2-2 4 4-2 2"/>',
  classify: '<path d="M3 5h7v5H3V5Zm11 9h7v5h-7v-5ZM3 14h7v5H3v-5Zm3.5-4v4m0-2H17.5v2"/>',
  move: '<path d="M3 8V5h6l2 2h9v5M3 8v11h9m1-3h8m-3-3 3 3-3 3"/>',
  map: '<circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="8.5" ry="3.7" transform="rotate(-28 12 12)" opacity=".6"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3" opacity=".55"/><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle cx="9" cy="7" r="1" fill="currentColor" stroke="none"/><circle cx="17" cy="15" r="1" fill="currentColor" stroke="none"/>',
  route: '<path d="M4 18c4 0 2-12 8-12s2 12 8 12"/><circle cx="4" cy="18" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="6" r="1.6" fill="currentColor" stroke="none"/><circle cx="20" cy="18" r="1.6" fill="currentColor" stroke="none"/>',
  extract: '<path d="M4 3h8l3 3v5M4 3v17h7M8 7h3m-3 4h3m-3 4h2M13 16h8m-3-3 3 3-3 3"/>',
  history: '<path d="M5 7a8 8 0 1 1-1 8M3 3v5h5M12 7v5l3 2"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.8"/><path d="m15.5 15.5 4.8 4.8"/><circle cx="10.5" cy="10.5" r="1.1" fill="currentColor" stroke="none"/>',
  import: '<path d="M4 16v4h16v-4M12 3v11m-4-4 4 4 4-4"/><ellipse cx="12" cy="17" rx="4.5" ry="1.6" opacity=".45"/>',
  export: '<path d="M4 16v4h16v-4M12 15V4m-4 4 4-4 4 4"/>',
  bookmark: '<path d="M7 3.5h10v17l-5-3.5-5 3.5v-17Z"/><circle cx="12" cy="9" r="1.4" fill="currentColor" stroke="none"/><path d="M12 5.5V7m0 4v1.5M8.5 9H10m4 0h1.5" opacity=".55"/>',
  shelf: '<path d="m3.5 8 8.5-4 8.5 4-8.5 4-8.5-4ZM3.5 12l8.5 4 8.5-4M3.5 16l8.5 4 8.5-4"/>',
  copy: '<path d="M9 8h11v12H9V8ZM15 5V3H4v12h2"/><path d="M12 12h5m-5 4h5" opacity=".55"/>',
  save: '<path d="M5 4h12l3 3v13H4V4h1Zm3 0v6h8V4M8 20v-6h8v6"/><path d="M13 6v2"/>',
  back: '<path d="M18 12H5m5-5-5 5 5 5"/>',
  'chevron-right': '<path d="m9 6 6 6-6 6"/>',
  view: '<ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-28 12 12)"/><path d="M12 2v4m0 12v4" opacity=".65"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  in: '<path d="M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4M7 12h10m-5-5v10"/>',
  out: '<path d="M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4M7 12h10"/>',
  reset: '<path d="M5 8a8 8 0 1 1-.6 7M3 4v5h5"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  pause: '<path d="M5 6a9 9 0 0 0 0 12m14-12a9 9 0 0 1 0 12" opacity=".4"/><path d="M9 6v12m6-12v12"/>',
  play: '<path d="M5 6a9 9 0 0 0 0 12m14-12a9 9 0 0 1 0 12" opacity=".4"/><path d="m9 6 8 6-8 6V6Z"/>',
};

const instrumentIcons = {
  map: "galaxy-ring",
  route: "compass-route",
  extract: "lens-extract",
  search: "spyglass-search",
  import: "reliquary-import",
  bookmark: "bookmark-star",
  history: "hourglass-history",
  export: "vault-export",
};

export function iconMarkup(name,accent='') {
  const model = celestialIcon(name);
  const instrument = Object.hasOwn(instrumentIcons,name) ? instrumentIcons[name] : "";
  if (instrument || isCelestialArtifact(model) || isArtifactSymbol(name)) {
    const asset = name === "folder" && accent ? artifactImageKey(name,accent) : instrument || model;
    // Older classification and backup artifacts can have only the original image.
    const thumbnail = asset + "-icon";
    const key = Object.hasOwn(artifactVersions,thumbnail) ? thumbnail : asset;
    return `<img class="gw-icon gw-icon-3d" src="./assets/artifacts/${key}.png?v=${artifactVersions[key]||'initial'}" width="24" height="24" alt="" decoding="async" aria-hidden="true">`;
  }
  return `<svg class="gw-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${drawings[name] || drawings.document}</svg>`;
}

export function mountIcons(root) {
  for (const host of root.querySelectorAll('[data-icon], .gw-glyph[data-symbol]')) {
    host.innerHTML = iconMarkup(host.dataset.icon || host.dataset.symbol,host.dataset.accent||'');
  }
}

const commands = {
  'open-taxonomy': 'classify', 'new-classification': 'add', 'open-new-classification': 'add', 'edit-classification': 'edit', 'open-classification-bulk': 'classify', 'save-classification': 'save', 'undo-classification-move': 'back', 'move-classified-assets': 'move', 
  'open-directory': 'import', 'accept-directory': 'import', 'favorite': 'bookmark',
  'example-task': 'route', 'plan-task': 'route', 'open-favorites': 'bookmark',
  'open-shelf': 'shelf', 'open-source': 'back', 'extract-material': 'extract',
  'source-for-step': 'extract', 'pick-for-step': 'search',
  'save-route': 'save', 'save-draft': 'save', 'save-pending': 'save',
  'copy-reusable-prompt': 'copy', 'copy-task': 'copy',
  'backup-workspace': 'export', 'download-asset': 'export', 'download-task': 'export',
  'resume-route': 'back', 'home': 'back', 'reload-workspace': 'reset',
};

export function commandIcon(name, value) {
  const symbol = name === 'browse-node' ? (value === 'root' ? 'archive' : String(value).startsWith('location') ? 'folder' : '') : commands[name];
  return symbol ? `<span class="gw-command-icon">${iconMarkup(symbol)}</span>` : '';
}

export const categorySymbol = () => 'folder';

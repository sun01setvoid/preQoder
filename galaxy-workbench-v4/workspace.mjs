import { validPackageInfo } from "./package-files.mjs";
import { seedAssets } from "./catalog.mjs";
import { seedTaxonomy, validateTaxonomy } from "./taxonomy.mjs";
import { defaultMaterialLimitMiB, materialURL, validMaterialLimit, validMaterialPreview, validVideoPictures } from "./material-storage.mjs";

const databaseName = "galaxy-workbench";
const tableName = "workspace";
const recordKey = "personal-library";
const format = "galaxy-workbench/v1";

export function createWorkspace() {
  return {
    assets: structuredClone(seedAssets),
    taxonomy: seedTaxonomy(),
    directories: [],
    materials: [],
    materialLimitMiB: defaultMaterialLimitMiB,
    routes: [],
    events: [],
    favorites: [],
    unread: 0,
  };
}

export function versionOf(asset, number) {
  if (!asset) return undefined;
  return number === undefined ? asset.versions.at(-1) : asset.versions.find(version => version.number === number);
}

export function referenceTo(asset) {
  return { assetId: asset.id, revision: versionOf(asset).number };
}

export function appendVersion(asset, fields) {
  const previous = versionOf(asset);
  const next = { ...previous, ...fields, number: previous.number + 1, createdAt: new Date().toISOString() };
  asset.versions.push(next);
  return next;
}

export function rememberEvent(workspace, title, detail, links = {}) {
  workspace.events.unshift({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), title, detail, ...links });
  workspace.unread++;
}

export function describeRevision(workspace, assetId, from, to) {
  const asset = workspace.assets.find(item => item.id === assetId);
  const impacted = workspace.routes.filter(route => route.steps.some(step => step.ref?.assetId === assetId && step.ref.revision < to)).length;
  const impact = impacted ? ` · ${impacted} 条已保存路线继续使用旧版` : "";
  rememberEvent(workspace, "更新 · " + versionOf(asset).title, `v${from} → v${to}${impact}`, { assetId, from, to });
}

function routeFingerprint(route) {
  return JSON.stringify([route.task, route.title, route.constraints, route.steps.map(step => [
    step.title, step.reason, step.input, step.output, step.ref,
  ])]);
}

export function findSavedRoute(workspace, route) {
  const fingerprint = routeFingerprint(route);
  return workspace.routes.find(entry => entry.fingerprint === fingerprint);
}

export function storeRoute(workspace, route) {
  const fingerprint = routeFingerprint(route);
  const existing = workspace.routes.find(entry => entry.fingerprint === fingerprint);
  if (existing) return existing;
  const saved = {
    ...structuredClone(route),
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    number: 1 + Math.max(0, ...workspace.routes.filter(entry => entry.task === route.task).map(entry => entry.number)),
    fingerprint,
  };
  workspace.routes.unshift(saved);
  rememberEvent(workspace, "保存路线 · " + route.title, `路线 v${saved.number} · ${route.steps.length} 个步骤`, { routeId: saved.id });
  return saved;
}

const isText = value => typeof value === "string";
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const nonempty = value => isText(value) && value.length > 0;


function invalid() {
  throw new Error("工作区文件结构不完整，请重新选择银河永恒导出的备份。");
}

function uniqueEntries(list) {
  return Array.isArray(list) && list.every(entry => isRecord(entry) && nonempty(entry.id)) &&
    new Set(list.map(entry => entry.id)).size === list.length;
}

function checkWorkspace(value) {
  if (!isRecord(value) || !["assets", "directories", "materials", "routes", "events"].every(key => uniqueEntries(value[key])) ||
      !Array.isArray(value.favorites) || !Number.isSafeInteger(value.unread) || value.unread < 0 ||
      (value.materialLimitMiB !== undefined && !validMaterialLimit(value.materialLimitMiB))) invalid();

  const taxonomy = validateTaxonomy(value);
  const groupIds = new Set(taxonomy.filter(node => !node.archived).map(node => node.id));
  const assets = new Map(value.assets.map(asset => [asset.id, asset]));
  const materialIds = new Set(value.materials.map(material => material.id));
  const directoryIds = new Set(value.directories.map(directory => directory.id));
  for (const asset of value.assets) {
    if (!["Skill", "Prompt"].includes(asset.kind) || !groupIds.has(asset.group) ||
        !Array.isArray(asset.tags) || !asset.tags.every(isText) || !isRecord(asset.source) ||
        !nonempty(asset.source.label) || !isText(asset.source.path) ||
        !["snapshot", "directory", "material"].includes(asset.source.type) ||
        (asset.source.type === "directory" && !directoryIds.has(asset.source.directoryId)) ||
        !Array.isArray(asset.versions) || !asset.versions.length) invalid();
    asset.versions.forEach((version, index) => {
      if (!isRecord(version) || version.number !== index + 1 ||
          !["name", "title", "summary", "aliases", "description", "body"].every(key => isText(version[key])) ||
          (version.package!==undefined&&!validPackageInfo(version.package)) ||
          !Array.isArray(version.references) || !version.references.every(ref => isRecord(ref) && materialIds.has(ref.materialId) &&
            isText(ref.label) && isText(ref.text) && Number.isSafeInteger(ref.line) &&
            (ref.materialName === undefined || isText(ref.materialName)) && (!ref.url || materialURL(ref.url)))) invalid();
    });
  }
  for (const directory of value.directories) {
    if (!nonempty(directory.label) || !isText(directory.rootName) || !["Skill", "Prompt"].includes(directory.kind) ||
        !Array.isArray(directory.entries) || !directory.entries.every(entry =>
          isRecord(entry) && assets.has(entry.assetId) && nonempty(entry.path) && isText(entry.body) && (entry.package===undefined||validPackageInfo(entry.package)))) invalid();
  }
  for (const material of value.materials) {
    if (!nonempty(material.name) || !isText(material.text) || !["text", "pending"].includes(material.type) ||
        (material.preview !== undefined && !validMaterialPreview(material.preview)) ||
        (material.pictures !== undefined && !validVideoPictures(material.pictures)) ||
        (material.url && !materialURL(material.url))) invalid();
    const source = material.sourceInfo;
    if (source !== undefined && (!isRecord(source) || !["web","video"].includes(source.type) ||
        !["article","subtitles","transcript","description","unavailable","supplemental","frames"].includes(source.evidence) ||
        (source.originalUrl !== undefined && (!materialURL(source.originalUrl) || source.originalUrl.length > 4096)) ||
        (source.pictureNotice !== undefined && (!isText(source.pictureNotice) || source.pictureNotice.length > 300)) ||
        !["platform","title","author","notice"].every(key => isText(source[key]) && source[key].length <= 300))) invalid();
  }
  for (const route of value.routes) {
    if (!nonempty(route.title) || !isText(route.task) || !isText(route.createdAt) || !isText(route.fingerprint) ||
        !Number.isSafeInteger(route.number) || route.number < 1 ||
        !Array.isArray(route.constraints) || !route.constraints.every(isText) || !uniqueEntries(route.steps) ||
        !route.steps.every(step => ["title", "input", "output", "reason"].every(key => isText(step[key])) &&
          (step.ref === null || (isRecord(step.ref) && Number.isSafeInteger(step.ref.revision) &&
            versionOf(assets.get(step.ref.assetId), step.ref.revision))))) invalid();
  }
  if (!value.favorites.every(id => assets.has(id)) ||
      !value.events.every(event => ["title", "detail", "createdAt"].every(key => isText(event[key])))) invalid();
  const classificationIds = new Set(taxonomy.map(node => node.id));
  for (const event of value.events) {
    if (event.classificationMoves !== undefined && (!Array.isArray(event.classificationMoves) ||
        !event.classificationMoves.length || new Set(event.classificationMoves.map(move => move?.assetId)).size !== event.classificationMoves.length ||
        !event.classificationMoves.every(move => isRecord(move) && assets.has(move.assetId) && classificationIds.has(move.from) && classificationIds.has(move.to)))) invalid();
    if (event.classificationReverted !== undefined && typeof event.classificationReverted !== "boolean") invalid();
  }
  return { ...value, taxonomy };
}

export function exportWorkspace(workspace) {
  return JSON.stringify({ format, workspace }, null, 2);
}

export function importWorkspace(text) {
  const backup = JSON.parse(text);
  if (backup?.format !== format) invalid();
  const workspace = checkWorkspace(backup.workspace);
  return { materialLimitMiB: defaultMaterialLimitMiB, ...workspace };
}

function requestResult(request) {
  return new Promise((accept, reject) => {
    request.onsuccess = () => accept(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function openWorkspace() {
  const request = indexedDB.open(databaseName, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(tableName);
  const db = await new Promise((accept, reject) => {
    request.onsuccess = () => accept(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("另一个标签页正在使用旧版工作区，请关闭旧标签后重试。"));
  });
  db.onversionchange = () => db.close();
  return {
    async read() {
      const table = db.transaction(tableName).objectStore(tableName);
      const record = await requestResult(table.get(recordKey));
      return record ? { revision: record.revision, workspace: checkWorkspace(record.workspace) } : {
        revision: 0, workspace: createWorkspace(),
      };
    },
    write(workspace, knownRevision) {
      try { workspace = checkWorkspace(workspace); } catch (error) { return Promise.reject(error); }
      return new Promise((accept, reject) => {
        const transaction = db.transaction(tableName, "readwrite");
        const table = transaction.objectStore(tableName);
        const read = table.get(recordKey);
        let failure;
        read.onsuccess = () => {
          if ((read.result?.revision ?? 0) !== knownRevision) {
            failure = new Error("另一个标签页刚保存了更改。请先重新读取工作区。");
            failure.name = "WorkspaceConflict";
            transaction.abort();
            return;
          }
          table.put({ revision: knownRevision + 1, workspace }, recordKey);
        };
        transaction.oncomplete = () => accept(knownRevision + 1);
        transaction.onabort = () => reject(failure || transaction.error || new Error("本次更改未保存。"));
      });
    },
  };
}

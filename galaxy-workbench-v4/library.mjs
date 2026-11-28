import { indexPackageFiles, samePackage } from "./package-files.mjs";
import { indexTaxonomy } from "./taxonomy.mjs";
import { promptPathsFromIndex } from "./prompt-template.mjs";
import { appendVersion, versionOf } from "./workspace.mjs";

export const maxTextBytes = 128 * 1024;
const maxScanBytes = 16 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

export const normalize = value => String(value ?? "").normalize("NFKC").toLowerCase();
const cleanText = text => text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
const baseName = path => path.split("/").at(-1);

export async function readLocalText(file) {
  if (file.size > maxTextBytes) throw new Error("单份文本超过 128 KiB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    throw new Error("检测到 PDF，请先导出可读正文");
  }
  let text;
  try {
    const bom = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" :
      bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "";
    text = (bom ? new TextDecoder(bom, { fatal: true }) : decoder).decode(bytes);
  } catch {
    throw new Error("无法读取编码，请使用 UTF-8 或带 BOM 的 UTF-16");
  }
  if (/[\u0000-\u0008\u000e-\u001f]/.test(text)) throw new Error("文件包含二进制内容");
  return cleanText(text);
}

function scalar(value) {
  if (value[0] === "'" && value.endsWith("'")) return value.slice(1, -1).replace(/''/g, "'");
  if (value[0] === '"' && value.endsWith('"')) {
    try { return JSON.parse(value); } catch { return value.slice(1, -1); }
  }
  return value.replace(/\s+#.*$/, "").trim();
}

function frontMatter(lines) {
  if (lines[0]?.trim() !== "---") return undefined;
  const end = lines.findIndex((line, index) => index > 0 && /^(---|\.\.\.)\s*$/.test(line));
  if (end < 0) return undefined;
  const fields = new Map();
  for (let index = 1; index < end; index++) {
    const match = /^([\w-]+):[ \t]*(.*)$/.exec(lines[index]);
    if (!match || !["name", "title", "description"].includes(match[1])) continue;
    const line = index + 1;
    const inline = match[2].trim();
    if (/^[|>][+-]?$/.test(inline)) {
      const body = [];
      while (index + 1 < end && /^(\s+\S|\s*$)/.test(lines[index + 1])) body.push(lines[++index].trim());
      fields.set(match[1], { value: body.join(inline.startsWith("|") ? "\n" : " ").trim(), line });
    } else {
      fields.set(match[1], { value: scalar(inline), line });
    }
  }
  return { fields, end };
}

export function parseAssetFile(kind, path, content) {
  const body = cleanText(content).trimEnd();
  const lines = body.split("\n");
  const header = frontMatter(lines);
  const fields = header?.fields;
  const declared = fields?.get("name")?.value || "";
  let description = fields?.get("description")?.value || "";
  let line = fields?.get("description")?.line || 1;
  if (kind === "Skill") {
    if (!header || !declared || !description) throw new Error("SKILL.md 缺少可读取的 name 或 description");
    if (declared.length > 64 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(declared)) {
      throw new Error("Skill 调用名可用小写字母、数字和连字符，最长 64 个字符。");
    }
    const title = fields.get("title")?.value || declared;
    return { name: declared, title, description, line, summary: description.replace(/\s+/g, " ").slice(0, 150), aliases: declared, body };
  }
  const contentStart = header ? header.end + 1 : 0;
  const first = lines.findIndex((text, index) => index >= contentStart && text.trim());
  if (first < 0) throw new Error("文件没有可读取的 Prompt 正文");
  const title = fields?.get("title")?.value || lines[first].replace(/^#{1,6}\s+/, "").trim().slice(0, 72) || baseName(path);
  const ordinary = lines.findIndex((text, index) => index >= first && text.trim() && !/^\s*#{1,6}\s/.test(text));
  if (!description) {
    line = (ordinary < 0 ? first : ordinary) + 1;
    description = lines[line - 1].trim();
  }
  return { name: "", title, description, line, summary: description.slice(0, 150), aliases: baseName(path), body };
}

const stoppage = new Set([
  "帮我", "想要", "可以", "已经", "已有", "现在", "最近", "一个", "一条", "哪些", "如何", "怎么", "是否", "需要",
  "给我", "请问", "用来", "同时", "相关", "能够", "结果", "东西", "然后", "as", "for", "from", "the", "with",
  "and", "can", "how", "it", "is", "of", "on", "to", "my", "this", "need", "want", "skill", "prompt",
]);
const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });
const oneHan = /^\p{Script=Han}$/u;
const particle = /^[的一了是和与在为及于或才可只将要有再把]$/;

function words(query) {
  const parts = [...segmenter.segment(query)];
  const terms = parts
    .filter(part => part.isWordLike)
    .map(part => part.segment)
    .filter(word => word.length > 1 && !stoppage.has(word) && !/^\d+(?:[.,]\d+)?$/.test(word));
  const shortPhrase = /^\p{Script=Han}{2,10}$/u.test(query) && !stoppage.has(query);
  if (shortPhrase) terms.unshift(query);
  for (const [index, { segment }] of parts.entries()) {
    const next = parts[index + 1]?.segment || "";
    if (oneHan.test(segment) && oneHan.test(next) && !particle.test(segment) && !particle.test(next)) {
      terms.push(segment + next);
    }
  }
  return [...new Set(terms)].slice(0, 38);
}

function oneEdit(input, name) {
  if (!/^[a-z][a-z0-9-]{4,}$/.test(input) || !/^[a-z][a-z0-9-]{4,}$/.test(name) ||
      input === name || Math.abs(input.length - name.length) > 1) return false;
  if (input.length === name.length) {
    const changes = [...input].flatMap((letter, index) => letter === name[index] ? [] : [index]);
    const [first, second] = changes;
    return changes.length === 1 || (changes.length === 2 && second === first + 1 && input[first] === name[second] && input[second] === name[first]);
  }
  const [short, long] = input.length < name.length ? [input, name] : [name, input];
  const first = [...long].findIndex((letter, index) => letter !== short[index]);
  return long.slice(first + 1) === short.slice(first);
}

export function searchAssets(assets, input, filters = {}) {
  const query = normalize(input).trim();
  if (!query) return [];
  const terms = words(query);
  const records = Array.from(assets)
    .filter(asset => (!filters.kind || filters.kind === asset.kind) &&
      (!filters.group || filters.group === asset.group) && (!filters.directoryId || filters.directoryId === asset.source.directoryId) &&
      (!filters.availableOnly || !asset.missing) && (!filters.excludeIds || !filters.excludeIds.has(asset.id)))
    .map(asset => {
      const version = versionOf(asset);
      const names = [asset.id, version.name, baseName(asset.source.path), version.title].map(normalize).filter(Boolean);
      const fields = [
        ["名称", version.title, 5], ["调用名", version.name, 5], ["别名", version.aliases, 4],
        ["标签", asset.tags.join(" "), 4], ["用途", version.summary, 3],
        ["原始说明", version.description.slice(0, 1800), 2], ["来源", asset.source.label + " " + asset.source.path, 2],
        ["正文", version.body.slice(0, 2500), 1.35],
      ].map(([label, value, weight]) => ({ label, value: normalize(value), weight }));
      return { asset, names, fields };
    });
  const direct = records.filter(record => record.names.includes(query));
  if (direct.length) return direct.map(record => ({ asset: record.asset, score: 100, coverage: 1, exact: true, terms: [query], fields: ["名称"] }));
  const frequencies = new Map(terms.map(term => [term, records.filter(record => record.fields.some(field => field.value.includes(term))).length]));
  return records.map(record => {
    const matched = terms.flatMap(term => {
      const field = record.fields.find(entry => entry.value.includes(term));
      return field ? [{ term, ...field }] : [];
    });
    const isIdentifier = record.names.some(name => /^[a-z][a-z0-9-]{4,}$/.test(name) && query.includes(name));
    const approximate = record.names.some(name => oneEdit(query, name) || name.split("-").some(part => oneEdit(query, part)));
    const wordScore = matched.reduce((sum, field) => sum + field.weight * (1 + Math.log((records.length + 1) / (frequencies.get(field.term) + 1))), 0);
    const coverage = terms.length ? matched.length / terms.length : 0;
    const score = wordScore * (0.7 + coverage * 0.3) + (isIdentifier ? 45 : approximate ? 24 : 0);
    return {
      asset: record.asset, score, coverage, exact: isIdentifier, fuzzy: approximate,
      terms: matched.length ? matched.map(entry => entry.term) : approximate ? [query] : [],
      fields: [...new Set(matched.map(entry => entry.label))],
    };
  }).filter(row => row.score > 0).sort((left, right) => right.score - left.score ||
    versionOf(left.asset).title.localeCompare(versionOf(right.asset).title, "zh-CN"));
}

function looksLike(path, kind) {
  const name = baseName(path);
  if (kind === "Skill") return /^skill\.md$/i.test(name);
  return /\.(md|txt)$/i.test(name) && !/^(skill|readme|license|changelog|index|contributing|agents)\./i.test(name);
}

async function promptIndex(files, rootName) {
  const prefix = rootName + "/";
  const selected = files.filter(file => file.webkitRelativePath.startsWith(prefix));
  const readme = selected.find(file => /^readme\.md$/i.test(file.webkitRelativePath.slice(prefix.length)));
  if (!readme) return null;
  try {
    const links = promptPathsFromIndex(await readLocalText(readme));
    const paths = selected.map(file => file.webkitRelativePath.slice(prefix.length).normalize("NFC"));
    const matched = new Set(paths.filter(path => links.has(path) && /\.(md|txt)$/i.test(path)));
    return matched.size ? matched : null;
  } catch {
    return null;
  }
}

export async function reviewDirectory(workspace, files, options) {
  const directory = options.directoryId && workspace.directories.find(item => item.id === options.directoryId);
  if (options.directoryId && !directory) throw new Error("原来源已改变，请重新选择");
  if (!files.length) throw new Error("未选到有效目录内容");
  const rootName = files[0].webkitRelativePath?.split("/")[0] || "";
  if (!rootName) throw new Error("请通过目录选择入口读取相对路径");
  if (directory && rootName !== directory.rootName) throw new Error(`原来源的目录名是「${directory.rootName}」。可把本次目录作为新来源导入。`);
  const kind = directory?.kind || options.kind;
  if (!["Skill", "Prompt"].includes(kind)) throw new Error("请选择目录里的资产类型");
  const group = options.group || "imports";
  if (!indexTaxonomy(workspace).nodes.has(group)) throw new Error("请选择有效的分类");
  const indexedPaths = kind === "Prompt" ? await promptIndex(files, rootName) : null;
  const packageIndex=await indexPackageFiles(files,rootName,kind);
  const desiredLabel = String(options.label || "").trim() || rootName;
  let label = directory?.label || desiredLabel;
  for (let suffix = 2; !directory && workspace.directories.some(item => normalize(item.label) === normalize(label)); suffix++) {
    label = `${desiredLabel}（${suffix}）`;
  }
  const previous = new Map((directory?.entries || []).map(entry => [entry.path, entry]));
  const assets = new Map(workspace.assets.map(asset => [asset.id, asset]));
  const seen = new Set();
  const rows = [];
  let totalBytes = 0;
  for (const file of files) {
    const [fileRoot, ...parts] = file.webkitRelativePath.split("/");
    const path = parts.join("/").normalize("NFC");
    if (fileRoot !== rootName || !path || parts.includes("..") || seen.has(path)) continue;
    seen.add(path);
    const prior = previous.get(path);
    const asset = prior && assets.get(prior.assetId);
    if (parts.some(part => part.startsWith(".") || part.toLowerCase() === "node_modules") || !packageIndex.entries.has(path)) {
      rows.push({ path, status: "skip", indexed:indexedPaths?indexedPaths.has(path):undefined, detail: kind === "Skill" ? "包内支持文件或其他类型，只索引 SKILL.md" : "包内支持文件、目录说明或其他类型" });
      continue;
    }
    if (file.size > maxTextBytes || totalBytes + file.size > maxScanBytes) {
      rows.push({ path, status: "skip", detail: file.size > maxTextBytes ? "单份文件超过 128 KiB" : "本次文本总量已达 16 MiB" });
      continue;
    }
    totalBytes += file.size;
    try {
      const fields = parseAssetFile(kind, path, await readLocalText(file));
      fields.package=packageIndex.packages.get(path);
      const current = versionOf(asset),diskBody=fields.body;
      const diskTextChanged=current&&fields.body!==prior.body;
      const equal = current && !diskTextChanged && samePackage(fields.package,prior.package);
      const status = !current ? "new" : equal ? (asset.missing ? "returned" : "same") :
        diskTextChanged&&current.body !== prior.body && current.body !== fields.body ? "conflict" : "update";
      if(current&&!diskTextChanged)for(const key of ["body","name","title","description","summary","aliases","line"])fields[key]=current[key];
      rows.push({ path, status, fields, diskBody, assetId: prior?.assetId, previousRevision: current?.number,
        indexed: indexedPaths?.has(path) });
    } catch (error) {
      rows.push({ path, status: "skip", detail: error.message });
    }
  }
  for (const prior of previous.values()) {
    const asset = assets.get(prior.assetId);
    if (!seen.has(prior.path) && asset && !asset.missing) {
      rows.push({ path: prior.path, status: "missing", assetId: asset.id, previousRevision: versionOf(asset).number });
    }
  }
  return { directoryId: directory?.id, rootName, label, kind, group, rows };
}

const defaultStatuses = new Set(["new", "update", "returned", "missing"]);

export function suggestedDirectoryPaths(plan) {
  return new Set(plan.rows.filter(row => defaultStatuses.has(row.status) && (row.indexed !== false || row.assetId))
    .map(row => row.path));
}

export function applyDirectoryPlan(workspace, plan, selected = undefined) {
  if (!indexTaxonomy(workspace).nodes.has(plan.group || "imports")) throw new Error("导入目标分类已改变，请重新选择分类。");
  const chosen = selected || suggestedDirectoryPaths(plan);
  const selectedRows = plan.rows.filter(row => defaultStatuses.has(row.status) || row.status === "conflict")
    .filter(row => chosen.has(row.path));
  let directory = workspace.directories.find(entry => entry.id === plan.directoryId);
  if (plan.directoryId && !directory) throw new Error("来源已变化，请重新预览目录");
  const index = new Map(workspace.assets.map(asset => [asset.id, asset]));
  const entries = new Map(directory?.entries.map(entry => [entry.path, entry]) || []);
  for (const row of selectedRows) {
    if (row.status === "new" ? entries.has(row.path) : versionOf(index.get(row.assetId))?.number !== row.previousRevision) {
      throw new Error("此预览所用的资产已经改动，请重新选择目录");
    }
  }
  if (!directory && selectedRows.some(row => row.status === "new")) {
    directory = { id: crypto.randomUUID(), label: plan.label, rootName: plan.rootName, kind: plan.kind, entries: [] };
    workspace.directories.push(directory);
  }
  const result = { directoryId: directory?.id, assetIds: [], revisions: [], added: 0, changed: 0, returned: 0, missing: 0 };
  for (const row of selectedRows) {
    const existing = index.get(row.assetId);
    if (row.status === "new") {
      const id = crypto.randomUUID();
      workspace.assets.push({
        id, kind: plan.kind, group: plan.group || "imports", tags: [],
        source: { type: "directory", directoryId: directory.id, label: directory.label, path: row.path },
        versions: [{ ...row.fields, number: 1, references: [], createdAt: new Date().toISOString() }],
      });
      entries.set(row.path, { assetId: id, path: row.path, body: row.diskBody ?? row.fields.body, package:row.fields.package });
      result.assetIds.push(id);
      result.added++;
    } else if (row.status === "missing") {
      existing.missing = true;
      result.missing++;
    } else if (row.status === "returned") {
      existing.missing = false;
      result.returned++;
    } else {
      const from = versionOf(existing).number;
      if (versionOf(existing).body !== row.fields.body || !samePackage(versionOf(existing).package,row.fields.package)) {
        const newVersion = appendVersion(existing, row.fields);
        result.revisions.push({ assetId: existing.id, from, to: newVersion.number });
      }
      existing.missing = false;
      entries.set(row.path, { assetId: existing.id, path: row.path, body: row.diskBody ?? row.fields.body, package:row.fields.package });
      result.changed++;
    }
  }
  if (directory) directory.entries = [...entries.values()];
  return result;
}

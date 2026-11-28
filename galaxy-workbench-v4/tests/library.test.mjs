import assert from "node:assert/strict";
import { test } from "node:test";
import { createWorkspace, exportWorkspace, importWorkspace, versionOf } from "../workspace.mjs";
import { applyDirectoryPlan, parseAssetFile, reviewDirectory, searchAssets } from "../library.mjs";

const first = "---\nname: abstract-triage\ndescription: |\n  按纳排标准筛选论文摘要。\n  输出证据矩阵和出处。\n---\n# 摘要初筛";
const second = first.replace("输出证据矩阵和出处。", "输出证据矩阵、出处与复核编号。");

function file(relative, content) {
  const entry = new File([content], relative.split("/").at(-1));
  Object.defineProperty(entry, "webkitRelativePath", { value: relative });
  return entry;
}

test("索引完整 YAML 多行描述并保留声明名称和定位", () => {
  const metadata = parseAssetFile("Skill", "different-directory/SKILL.md", first);
  assert.equal(metadata.name, "abstract-triage");
  assert.equal(metadata.line, 3);
  assert.match(metadata.description, /证据矩阵和出处/);
  assert.doesNotMatch(metadata.summary, /^---/);
});

test("同名目录分别创建来源，显式重扫同一来源保持资产 ID", async () => {
  const workspace = createWorkspace();
  const firstPlan = await reviewDirectory(workspace, [file("workbench/tool/SKILL.md", first)], { kind: "Skill", label: "文献组 A" });
  const firstResult = applyDirectoryPlan(workspace, firstPlan);
  const secondPlan = await reviewDirectory(workspace, [file("workbench/tool/SKILL.md", second)], { kind: "Skill", label: "文献组 B" });
  applyDirectoryPlan(workspace, secondPlan);
  assert.equal(workspace.directories.length, 2);
  let matching = searchAssets(workspace.assets, "abstract-triage");
  assert.deepEqual(matching.map(row => row.asset.source.label).sort(), ["文献组 A", "文献组 B"]);
  const unchanged = await reviewDirectory(workspace, [file("workbench/tool/SKILL.md", first)], { directoryId: firstResult.directoryId });
  assert.equal(unchanged.rows[0].status, "same");
  const changed = await reviewDirectory(workspace, [file("workbench/tool/SKILL.md", second)], { directoryId: firstResult.directoryId });
  assert.equal(changed.rows[0].status, "update");
  applyDirectoryPlan(workspace, changed);
  matching = searchAssets(workspace.assets, "abstract-triage");
  assert.equal(matching.length, 2);
  const a = matching.find(row => row.asset.source.label === "文献组 A").asset;
  assert.equal(a.id, firstResult.assetIds[0]);
  assert.equal(versionOf(a).number, 2);
  assert.equal(versionOf(a, 1).body, first);
  assert.deepEqual(importWorkspace(exportWorkspace(workspace)), workspace);
});

test("同一来源的本地编辑和磁盘变更冲突时保留本地版本", async () => {
  const workspace = createWorkspace();
  const input = [file("workbench/tool/SKILL.md", first), file("workbench/old/SKILL.md", first.replace("abstract-triage", "old-abstract-triage"))];
  const original = applyDirectoryPlan(workspace, await reviewDirectory(workspace, input, { kind: "Skill" }));
  const asset = workspace.assets.find(item => item.id === original.assetIds[0]);
  versionOf(asset).body += "\n本地新增复核规则。";
  const next = await reviewDirectory(workspace, [file("workbench/tool/SKILL.md", second)], { directoryId: original.directoryId });
  assert.equal(next.rows.find(row => row.path === "tool/SKILL.md").status, "conflict");
  assert.equal(next.rows.find(row => row.path === "old/SKILL.md").status, "missing");
  applyDirectoryPlan(workspace, next);
  assert.match(versionOf(asset).body, /本地新增/);
  assert.equal(workspace.assets.find(item => item.id === original.assetIds[1]).missing, true);
});

test("Prompt 导入跳过目录说明，全文和轻微错拼仍可找到资产", async () => {
  const workspace = createWorkspace();
  const plan = await reviewDirectory(workspace, [file("prompts/README.md", "# 说明"), file("prompts/筛选.md", "# 摘要初筛\n记录论文证据和复核原因。")], { kind: "Prompt" });
  assert.equal(plan.rows.find(row => row.path === "README.md").status, "skip");
  applyDirectoryPlan(workspace, plan);
  assert.equal(searchAssets(workspace.assets, "找一条记录论文证据的提示词", { kind: "Prompt" })[0].asset.kind, "Prompt");
  assert.equal(searchAssets(workspace.assets, "literatuer-review")[0].asset.id, "literature-review");
  assert.equal(searchAssets(workspace.assets, "neurokt2")[0].asset.id, "neurokit2");
});

test("中文双字术语在被分成单字时仍可按原词搜到", async () => {
  const workspace = createWorkspace();
  const plan = await reviewDirectory(workspace, [
    file("prompts/list.md", "# 表格输出\n以分页方式输出核查结果。"),
  ], { kind: "Prompt" });
  const imported = applyDirectoryPlan(workspace, plan);
  assert.ok(searchAssets(workspace.assets, "分页").some(match => match.asset.id === imported.assetIds[0]));
});

test("有提示词索引时优先采纳直接列出的模板，索引外文件仍在预览中", async () => {
  const workspace = createWorkspace();
  const plan = await reviewDirectory(workspace, [
    file("prompts/README.md", "# 生图提示词库\n| 风格 | [提示词](cinematic/prompt.md) |"),
    file("prompts/cinematic/prompt.md", "# 参考模板\n【画面内容】。"),
    file("prompts/cinematic/variation.md", "# 还原方案\n场景草稿。"),
  ], { kind: "Prompt" });
  assert.equal(plan.rows.find(item => item.path.endsWith("variation.md")).indexed, false);
  assert.equal(applyDirectoryPlan(workspace, plan).added, 1);
});

test("导入时将新条目放入指定分类，重扫更新保留单项已选分类", async () => {
  const workspace = createWorkspace();
  const initial = await reviewDirectory(workspace, [file("prompts/cg.md", "# 画面模板\n【画面内容】。")], { kind: "Prompt", group: "imagery" });
  const imported = applyDirectoryPlan(workspace, initial);
  const existing = workspace.assets.find(asset => asset.id === imported.assetIds[0]);
  assert.equal(existing.group, "imagery");
  existing.group = "ui";
  const rescan = await reviewDirectory(workspace, [
    file("prompts/cg.md", "# 画面模板\n【画面内容】，保留光线。"),
    file("prompts/board.md", "# 角色板\n列出角色细节。"),
  ], { directoryId: imported.directoryId, group: "imagery" });
  const updated = applyDirectoryPlan(workspace, rescan);
  assert.equal(existing.group, "ui");
  assert.equal(workspace.assets.find(asset => asset.id === updated.assetIds[0]).group, "imagery");
  assert.deepEqual(importWorkspace(exportWorkspace(workspace)), workspace);
});

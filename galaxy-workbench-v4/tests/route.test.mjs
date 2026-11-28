import assert from "node:assert/strict";
import { test } from "node:test";
import { appendVersion, createWorkspace, referenceTo, storeRoute } from "../workspace.mjs";
import { candidatesForStep, formatTaskCard, planTask } from "../route.mjs";

const task = "筛选 EEG 论文摘要，按纳排标准输出证据表。不需要检索全文。";
const ids = route => route.steps.map(step => step.ref?.assetId);

function screeningAsset() {
  return {
    id: "personal-abstract-triage", kind: "Prompt", group: "papers", tags: ["纳排标准", "输入：论文摘要"],
    source: { type: "material", label: "研读工作坊", path: "摘要筛选.md" },
    versions: [{
      number: 1, name: "", title: "EEG 摘要筛选", summary: "按纳排标准筛选论文摘要，输出证据表",
      description: "筛选 EEG 论文摘要并记录原文证据", aliases: "abstract-triage", body: "保持年份和证据列。",
      references: [],
    }],
  };
}

test("个人资产加入后，已知研究任务的缺项能推荐它", () => {
  const workspace = createWorkspace();
  const first = planTask(task, workspace.assets).route;
  assert.equal(first.steps.length, 1);
  assert.equal(first.steps[0].id, "screen-abstracts");
  assert.equal(first.steps[0].ref, null);
  workspace.assets.push(screeningAsset());
  const next = planTask(task, workspace.assets).route;
  assert.equal(next.steps[0].ref.assetId, "personal-abstract-triage");
  assert.match(next.constraints.join(" "), /检索全文/);
});

test("限制条件参与推荐，明确排除的步骤不会加入", () => {
  const { assets } = createWorkspace();
  const ue = planTask("我不需要保存或存档，只需要 UE5 拾取道具并更新 UI。", assets).route;
  assert.deepEqual(ids(ue), ["ue5-world-interaction", "ue5-ui-umg-slate"]);
  const check = planTask("已有网页版式不用改，只验收 360px 下表格是否溢出。", assets).route;
  assert.ok(ids(check).includes("playwright"));
  assert.ok(!ids(check).includes("frontend-design-workflow"));
  const gold = planTask("UE5 做可拾取道具，读档后已拾取的道具不要重新出现", assets).route;
  assert.ok(ids(gold).includes("ue5-save-load-replication"));
});

test("两个同名来源需要选择，明确点名来源时可预选", () => {
  const { assets } = createWorkspace();
  const first = screeningAsset();
  const second = { ...structuredClone(first), id: "alternative-abstract-triage",
    source: { ...first.source, label: "Beta 实验室" } };
  assets.push(first, second);
  const byTask = planTask(task, assets).route;
  assert.equal(byTask.steps[0].ref, null);
  assert.equal(byTask.steps[0].needsChoice, true);
  assert.deepEqual(new Set(candidatesForStep(byTask, byTask.steps[0], assets).map(item => item.asset.id)),
    new Set([first.id, second.id]));
  assert.equal(planTask("EEG 摘要筛选", assets).route.steps[0].ref, null);
  const scoped = planTask("使用 Beta 实验室的规范筛选 EEG 论文摘要，按纳排标准输出证据表。", assets).route;
  assert.equal(scoped.steps[0].ref.assetId, second.id);
});

test("限定只检索摘要时仍可收集标题与摘要，已有完整资料只做综述", () => {
  const { assets } = createWorkspace();
  const abstract = planTask("查找论文标题和摘要，按纳排标准输出证据表，不需要检索全文。", assets).route;
  assert.deepEqual(abstract.steps.map(step => step.id), ["collect-papers", "screen-abstracts"]);
  assert.match(abstract.steps[0].output, /摘要/);
  const summary = planTask("手上已有筛过的文献和评读记录，只做文献综述，不用重新评审论文。", assets).route;
  assert.deepEqual(summary.steps.map(step => step.id), ["synthesize-evidence"]);
});

test("自然说法、双方向选择和未知任务各自保持真实状态", () => {
  const { assets } = createWorkspace();
  const restore = planTask("Unreal 里已经捡到的物品重开关卡又出现了，怎么保存它的状态？", assets).route;
  assert.equal(ids(restore)[0], "ue5-save-load-replication");
  assert.equal(ids(planTask("给 EEG 0.5–40 Hz 做预处理并检查滤波效果。", assets).route)[0], "neurokit2");
  const multiple = planTask("评审一篇论文，同时对网页改版做验收。", assets);
  assert.equal(multiple.route, null);
  assert.equal(multiple.choices.length, 2);
  assert.equal(planTask("给上海旅行列行李清单", assets).route, null);
});

test("识别工程术语和独立的网页制作意图", () => {
  const { assets } = createWorkspace();
  const trace = planTask("我只想定位 PyTorch 模型某层占用的显存和算子耗时，先保留参数。", assets);
  assert.equal(ids(trace.route)[0], "profile-model");
  const mixed = planTask("把学术讲座做成互动手风琴网页，同时精读论文的方法与证据。", assets);
  assert.deepEqual(mixed.choices.map(choice => choice.id), ["review", "web"]);
});

test("任务卡使用声明名，并以路线快照冻结 Prompt 正文", () => {
  const workspace = createWorkspace();
  const literature = planTask("整理文献综述，制定纳排标准，继续查找相关研究并对照证据。", workspace.assets).route;
  const card = formatTaskCard(literature, workspace.assets);
  assert.match(card, /scientific-thinking-literature-review/);
  const asset = screeningAsset();
  workspace.assets.push(asset);
  const current = planTask(task, workspace.assets).route;
  const saved = storeRoute(workspace, current);
  appendVersion(asset, { body: "改用新版列字段，不再包含年份。" });
  assert.match(formatTaskCard(saved, workspace.assets), /保持年份/);
  assert.doesNotMatch(formatTaskCard(saved, workspace.assets), /不再包含年份/);
  current.steps[0].ref = referenceTo(asset);
  assert.match(formatTaskCard(current, workspace.assets), /不再包含年份/);
  assert.equal(storeRoute(workspace, current).number, 2);
});

import { packageNotice } from "./package-files.mjs";
import { normalize, searchAssets } from "./library.mjs";
import { materialURL } from "./material-storage.mjs";
import { referenceTo, versionOf } from "./workspace.mjs";

export const examples = [
  { id: "screening", label: "筛选论文摘要", sample: "查找一手论文，筛选 EEG 论文摘要，按纳排标准输出证据表。不需要检索全文。" },
  { id: "review", label: "评审一篇论文", sample: "帮我评审一篇论文的方法、证据和局限" },
  { id: "ue", label: "拾取物存读档", sample: "UE5 做可拾取道具，读档后已拾取的道具不要重新出现" },
  { id: "review-set", label: "整理文献综述", sample: "梳理一个研究方向的文献综述，评读论文并记录一手来源" },
  { id: "web", label: "网页改版验收", sample: "优化网页交互和动效，并验证窄屏的主要流程" },
];

const labels = new Map(examples.map(example => [example.id, example.label]));
const paper = /论文|文献|摘要|纳排|\babstracts?\b|\bpaper\b|\bliterature\b/;
const screen = /筛选|初筛|纳排|纳入|排除标准|证据矩阵|证据表|\btriage\b|\bscreening\b/;
const pickup = /拾取|捡到|捡起|道具|宝箱|\bpickup\b/;
const save = /存档|读档|存盘|保存.{0,10}状态|重开.{0,8}(关卡|地图)|关卡.{0,8}又出现|持久化|savegame|save\s*[/&]\s*load/;
const ui = /\bui\b|\bumg\b|界面|控件|hud/;
const web = /网页|前端|页面|浏览器|落地页|\bweb\b/;
const redesign = /改版|重做|重新设计|优化.{0,8}(交互|布局|界面)|设计|动效|滚动.{0,5}(过渡|动画)/;
const buildWeb = /(?:做成|搭建|创建|制作|实现|开发).{0,16}(?:网页|落地页|前端界面)/;
const verifyWeb = /验收|验证|测试|断点|窄屏|溢出|响应式|手机|\d{3}px|\bmobile\b/;
const searchPaper = /检索|搜索|查找|查文献|搜集|收集|找.{0,8}(论文|研究|文献)|一手文献|\bliterature search\b/;
const reviewPaper = /评审|评读|精读|读清楚|方法质量|混杂因素|统计假设|这篇.{0,8}(方法|证据|结论)|单篇|\bpeer review\b/;
const synthesis = /综述|研究现状|述评|跨论文|\bliterature review\b/;
const existingCorpus = /(?:已有|手上有|已给|现有|给定|已提供).{0,16}(?:摘要|文献|论文|评读记录|研究资料|\babstracts?\b)|只有摘要/;
const reviewFinished = /评读(?:完成|完毕)|已完成.{0,4}评读/;
const reviewScope = /(?:最近|近).{0,5}年.{0,8}(?:关于|发表|相关)/;

const excludedRoles = [
  ["save", /存档|读档|存盘|保存|持久化|savegame|\bsav(e|ing)\b|\bload\b/, "ue5-save-load-replication"],
  ["redesign", /改版|设计|改动|^改$|重做|调整.{0,4}(布局|界面)|redesign/, "frontend-design-workflow"],
  ["collect", /检索|查找|找全文|找文献|查文献|收集|搜索|搜集|联网|\bsearch\b/, "research-lookup"],
  ["review", /评审|评读|精读|\breview\b/, "academic-paper-review"],
  ["synthesis", /综述|综合|\bsynthesis\b/, "literature-review"],
];

function excludesRole(id, pattern, scope) {
  if (id === "collect" && /全文|\bfull[ -]text\b/.test(scope) && !/摘要|标题|文献|联网|abstract|title/.test(scope)) return false;
  return pattern.test(scope);
}

function understand(input) {
  const positive = [];
  const negative = [];
  const clauses = normalize(input).split(/[，。；？！、\n,;?!]+|\.(?=\s|$)|\bbut\s+|(?:但是|但(?=需要|应|要|想))/);
  for (const clause of clauses.map(value => value.trim()).filter(Boolean)) {
    const restriction = /(?:不(?:需要|用|要|必|做|进行|要求|参与|包含)|无需|跳过|省略|排除掉|\bdo not\b|\bdon't\b|\bwithout\b|\bskip\b)\s*(.+)/.exec(clause);
    if (restriction) {
      positive.push(clause.slice(0, restriction.index).trim());
      negative.push({ scope: restriction[1].trim(), label: restriction[0].trim() });
    } else {
      positive.push(clause);
    }
  }
  const excluded = new Set(excludedRoles.filter(([role, pattern]) =>
    negative.some(item => excludesRole(role, pattern, item.scope))).map(([role]) => role));
  return { positive: positive.join(" ").trim(), negative, excluded };
}

function filteredAssets(assets, intent) {
  const entries = excludedRoles.filter(([scope]) => intent.excluded.has(scope));
  return assets.filter(asset => {
    if (asset.missing || asset.draft) return false;
    const version = versionOf(asset);
    const heading = normalize([version.name, version.title, ...asset.tags].join(" "));
    return !entries.some(([, pattern, id]) => asset.id === id || (asset.source.type !== "snapshot" && pattern.test(heading))) &&
      !intent.negative.some(({ scope }) => /^[a-z][a-z0-9-]{3,}$/.test(version.name) && scope.includes(version.name));
  });
}

const roleDetails = {
  "collect-papers": {
    title: "收集一手文献", query: "查找一手文献 paper 检索", defaultId: "research-lookup",
    input: "研究问题、范围与年份", output: "含题目、摘要和出处的候选表", reason: "先形成可追踪的候选文献清单。",
  },
  "screen-abstracts": {
    title: "筛选论文摘要", query: "纳排标准 筛选摘要 论文证据表", needsPersonalRule: true,
    input: "候选论文摘要与纳排标准", output: "纳入、排除、待复筛及原文证据的表格",
    reason: "筛选结果取决于纳排规则和证据表的列字段。",
  },
  "review-paper": {
    title: "评读单篇论文", query: "单篇论文评审", defaultId: "academic-paper-review",
    input: "一篇论文的原文", output: "方法、证据与局限记录", reason: "将论文的结论逐项与方法和证据核对。",
  },
  "synthesize-evidence": {
    title: "综合研究发现", query: "文献综述 筛选 证据", defaultId: "literature-review",
    input: "通过筛选的论文与单篇评读结果", output: "保留出处和分歧的综述", reason: "按研究问题综合多份文献并保留每条证据的来源。",
  },
  "pickup-item": {
    title: "实现拾取", query: "UE5 世界交互 拾取", defaultId: "ue5-world-interaction",
    input: "关卡、道具和触发条件", output: "可工作的拾取逻辑和道具 ID", reason: "用同一个道具 ID 把世界交互与后续状态贯通。",
  },
  "save-game": {
    title: "保存与恢复", query: "UE5 SaveGame 存档恢复", defaultId: "ue5-save-load-replication",
    input: "持久化的对象 ID、已拾取状态与存档槽", output: "重新载入时恢复的对象状态", reason: "用 SaveGame 保存状态，再按道具 ID 恢复。",
  },
  "verify-game": {
    title: "验证读档", query: "UE5 调试 回归", defaultId: "ue5-debug-validation",
    input: "测试关卡和指定存档", output: "重进关卡及读档的验证记录", reason: "比对重进关卡和从存档载入时的可见行为。",
  },
  "update-ui": {
    title: "更新游戏界面", query: "UE5 UMG UI 界面控件", defaultId: "ue5-ui-umg-slate",
    input: "拾取事件与界面状态", output: "随拾取更新的 UI 状态", reason: "将拾取结果交给游戏界面控件。",
  },
  "design-web": {
    title: "梳理界面与动效", query: "前端网页改版 设计动效", defaultId: "frontend-design-workflow",
    input: "当前页面、目标任务与约束", output: "改版方案和可运行的页面", reason: "先核对真实入口，再围绕目标操作改版。",
  },
  "browse-web": {
    title: "浏览器复测", query: "网页 浏览器 测试验收", defaultId: "playwright",
    input: "目标页面、操作步骤和目标视口", output: "关键流程的浏览器测试和截图", reason: "用真实浏览器覆盖目标视口和流程。",
  },
  "verify-web": {
    title: "收集验收证据", query: "验证 验收 交付结果", defaultId: "verification-before-completion",
    input: "实测截图和操作记录", output: "可复核的通过范围及异常记录", reason: "保留当前版本的实测证据。",
  },
};

function acceptsScreening(asset) {
  const version = versionOf(asset);
  const use = normalize([version.title, version.summary, version.description, version.body.slice(0, 1200), ...asset.tags].join(" "));
  return asset.source.type !== "snapshot" && paper.test(use) && screen.test(use);
}

function chooseMatch(matches, task) {
  const [first, second] = matches;
  if (!second) return { selected: first?.asset, choice: false };
  const namedSources = matches.filter(match => {
    const label = normalize(match.asset.source.label).trim();
    return label.length >= 3 && task.includes(label) && match.score >= first.score * .65;
  });
  if (namedSources.length === 1) return { selected: namedSources[0].asset, choice: false };
  const close = second.score >= first.score - Math.max(1.8, first.score * .12);
  const choice = close && (!first.exact || second.exact);
  return { selected: choice ? null : first.asset, choice };
}

const choiceReason = "匹配到多个相近资产，请核对来源与用途后选择。";

function selectAssetForTask(task, constraints, matches, query) {
  const { selected, choice } = chooseMatch(matches, query);
  const match = matches.find(entry => entry.asset === selected) || matches[0];
  const version = versionOf(selected);
  const reason = choice ? choiceReason : match.exact ? "匹配到库中的明确名称。" :
    `在${match.fields.join("、") || "名称"}里匹配到「${match.terms.slice(0, 4).join("、")}」。`;
  return { route: { task, title: "选择个人库资产", constraints, steps: [{
    id: "selected-asset", title: "完成当前任务", reason,
    input: "任务描述与用户已有材料", output: version?.summary || "",
    ref: selected ? referenceTo(selected) : null, ...(choice ? { needsChoice: true } : {}),
  }] }, choices: [], candidates: matches.slice(0, 5) };
}

function buildStep(id, available, positive) {
  const spec = roleDetails[id];
  const { selected, choice } = spec.needsPersonalRule ?
    chooseMatch(searchAssets(available.filter(acceptsScreening), positive + " " + spec.query), positive) :
    { selected: available.find(asset => asset.id === spec.defaultId), choice: false };
  return {
    id, title: spec.title, reason: choice ? choiceReason : spec.reason, input: spec.input, output: spec.output,
    ...(choice ? { needsChoice: true } : {}),
    ref: selected ? referenceTo(selected) : null,
  };
}

export function planTask(input, assets, preferred = "") {
  const task = input.trim();
  const intent = understand(task);
  const q = intent.positive;
  const allowed = role => !intent.excluded.has(role);
  const available = filteredAssets(assets, intent);
  const found = searchAssets(available, q);
  const constraints = intent.negative.map(item => item.label);
  const top = found[0];
  if (top?.exact && top.terms.length === 1 && top.terms[0] === q) return selectAssetForTask(task, constraints, found, q);
  const hasUE = /\bue[45]?\b|unreal|虚幻|关卡|savegame/.test(q);
  const isGame = hasUE && (pickup.test(q) || save.test(q) || ui.test(q));
  const hasLiterature = paper.test(q);
  const isSynthesis = (hasLiterature || /报告|评读|研究证据/.test(q)) && synthesis.test(q) && allowed("synthesis");
  const isScreening = hasLiterature && screen.test(q);
  const isReview = hasLiterature && reviewPaper.test(q) && allowed("review") && !isSynthesis && !isScreening;
  const buildPage = buildWeb.test(q);
  const designPage = redesign.test(q);
  const isWeb = !isGame && web.test(q) && (designPage || buildPage || verifyWeb.test(q));
  const hasCorpus = existingCorpus.test(q) || reviewFinished.test(q);
  const gather = allowed("collect") && (searchPaper.test(q) || (isScreening && !hasCorpus && reviewScope.test(q)));
  const profiles = [];
  if (isSynthesis) {
    profiles.push({ id: "review-set", roles: [
      ...(gather || (allowed("collect") && !hasCorpus) ? ["collect-papers"] : []),
      ...(isScreening ? ["screen-abstracts"] : []),
      ...(allowed("review") && !reviewFinished.test(q) ? ["review-paper"] : []), "synthesize-evidence",
    ] });
  } else if (isScreening) {
    profiles.push({ id: "screening", roles: [...(gather ? ["collect-papers"] : []), "screen-abstracts"] });
  } else if (isReview) {
    profiles.push({ id: "review", roles: ["review-paper"] });
  } else if (hasLiterature && gather) {
    profiles.push({ id: "review-set", roles: ["collect-papers"], title: "收集一手文献" });
  }
  if (isGame) {
    const restore = save.test(q) && allowed("save");
    const alreadyPicked = /已经.{0,8}(捡|拾取)|捡到的物品|已(实现|完成)拾取/.test(q);
    const roles = [
      ...(pickup.test(q) && !alreadyPicked ? ["pickup-item"] : []),
      ...(ui.test(q) ? ["update-ui"] : []),
      ...(restore ? ["save-game", "verify-game"] : []),
    ];
    if (roles.length) profiles.push({ id: "ue", roles, title: restore ? "拾取物存读档" : "UE5 拾取与界面" });
  }
  if (isWeb) {
    const design = allowed("redesign") && (designPage || buildPage);
    profiles.push({
      id: "web", title: design ? (buildPage && !designPage ? "网页制作与验收" : labels.get("web")) : "网页验收",
      roles: [...(design ? ["design-web"] : []), "browse-web", "verify-web"],
    });
  }
  const choices = profiles.map(profile => ({ id: profile.id, label: profile.title || labels.get(profile.id) }));
  const profile = preferred ? profiles.find(item => item.id === preferred) : profiles.length === 1 ? profiles[0] : undefined;
  if (profile) {
    return { route: { task, title: profile.title || labels.get(profile.id), constraints,
      steps: profile.roles.map(id => buildStep(id, available, q)) }, choices: [], candidates: found.slice(0, 5) };
  }
  if (choices.length > 1) return { route: null, choices, candidates: [] };
  if (top && (top.exact || top.fuzzy || (top.score >= 11.5 && top.terms.length >= 2))) {
    return selectAssetForTask(task, constraints, found, q);
  }
  return { route: null, choices: [], candidates: [] };
}

export function candidatesForStep(route, step, assets, search = "") {
  const intent = understand(route.task);
  const available = filteredAssets(assets, intent);
  const preferred = roleDetails[step.id];
  if (search.trim()) return searchAssets(available, search).slice(0, 12);
  if (preferred?.needsPersonalRule) {
    return searchAssets(available.filter(acceptsScreening), intent.positive + " " + preferred.query).slice(0, 12);
  }
  return searchAssets(available, preferred?.query || intent.positive).slice(0, 8);
}

export function addStep(route, asset) {
  if (!route.steps.some(step => step.ref?.assetId === asset.id)) {
    const version = versionOf(asset);
    route.steps.push({
      id: "step-" + crypto.randomUUID(), title: version.title,
      input: "当前任务材料", output: version.summary, reason: "用户选入的个人库资产。", ref: referenceTo(asset),
    });
  }
}

export function formatTaskCard(route, assets) {
  const index = new Map(assets.map(asset => [asset.id, asset]));
  const constraints = route.constraints.length ? "\n\n## 限制\n" + route.constraints.map(text => "- " + text).join("\n") : "";
  const steps = route.steps.map((step, indexInRoute) => {
    const asset = step.ref && index.get(step.ref.assetId);
    const version = asset && versionOf(asset, step.ref.revision);
    const identity = version ? `${asset.kind === "Skill" && version.name ? version.name : version.title}（${asset.kind} v${version.number}）` : "待补资产";
    const path = version && asset.source.path ? `\n- 来源：${asset.source.label} · ${asset.source.path}` : "";
    const packageText=packageNotice(version?.package);
    const support=packageText?"\n- "+packageText:"";
    const evidence = version?.references.map(reference => {
      const url = materialURL(reference.url);
      return `- ${reference.materialName ? reference.materialName + " · " : ""}${reference.label} · ${reference.text}${url ? ` · <${url}>` : ""}`;
    }).join("\n");
    const body = version?.body && (asset.kind === "Prompt" || asset.draft) ? "\n\n" + version.body : "";
    return `### ${indexInRoute + 1}. ${step.title} — ${identity}\n- 输入：${step.input}\n- 输出：${step.output}\n- 理由：${step.reason}${path}${support}${body}${evidence ? "\n\n原文证据\n" + evidence : ""}`;
  }).join("\n\n");
  return `# ${route.title}\n\n${route.task}${constraints}\n\n## 候选步骤\n\n${steps}\n\n使用前在目标宿主核对 Skill 的可用状态。`;
}

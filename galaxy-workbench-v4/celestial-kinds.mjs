export const celestialArtifacts = [
  { id: "armillary-1", name: "三环浑天仪", english: "Triple-Ring Armillary", role: "L1 目录", detail: "三重星铜环相交，中心悬浮暖琥珀星核。" },
  { id: "armillary-2", name: "双环星仪", english: "Dual-Ring Armillary", role: "L2 目录", detail: "钛银双环交错，浅金晶核标出中心。" },
  { id: "armillary-3", name: "单环赤道仪", english: "Single-Ring Equatorial", role: "L3 目录", detail: "一条冰银环、两枚星锚和一枚淡蓝星核。" },
  { id: "star-arc-4", name: "开放星弧", english: "Open Star-Arc", role: "L4 目录", detail: "双弧打开环带，两枚星锚标明层级。" },
  { id: "star-arc-5", name: "开放星弧", english: "Open Star-Arc", role: "L5+ 目录", detail: "四枚星锚。L6 起每深一级缩至上一级的 85%。" },
  { id: "homing-nexus", name: "归位星枢", english: "Homing Nexus", role: "收起 / 返回", detail: "中空星门与四枚向心指针。点击中心回到上一层。" },
  { id: "astral-core", name: "星能棱核", english: "Astral Core", role: "Skill", detail: "青蓝双锥晶核悬在三片导能翼之间，上下各有接口。" },
  { id: "astral-stylus", name: "星刻羽针", english: "Astral Stylus", role: "Prompt", detail: "38° 斜置的黑曜石刻针，露出玫瑰金芯与笔尖星点。" },
  { id: "celestial-reliquary", name: "星穹晶匣", english: "Celestial Reliquary", role: "Prompt 内容包", detail: "四面镂空的切角星匣，托起三层晶片与星盘锁扣。" },
  { id: "constellation-conduit", name: "星轨连珠", english: "Constellation Conduit", role: "Workflow", detail: "三个星晶沿金色立体弧线串联，亮点依序经过各节点。" },
];

const models = new Set(celestialArtifacts.map(model => model.id));
const aliases = {
  archive: "armillary-1", folder: "armillary-1",
  skill: "astral-core", "skill-file": "astral-core",
  prompt: "astral-stylus", "prompt-file": "astral-stylus",
  "prompt-package": "celestial-reliquary", workflow: "constellation-conduit",
};

export const isCelestialArtifact = symbol => models.has(symbol);
export const celestialIcon = symbol => Object.hasOwn(aliases, symbol) ? aliases[symbol] : symbol;

export function folderArtifact(depth) {
  if (depth <= 3) return `armillary-${Math.max(1, depth)}`;
  return depth === 4 ? "star-arc-4" : "star-arc-5";
}

export function artifactDepthScale(depth) {
  return .85 ** Math.max(0, depth - 5);
}

export function promptHasPackage(info) {
  return Boolean(info && (info.totalFiles > 0 || /^prompt\.(md|txt)$/i.test(info.entry) || /^readme\.md$/i.test(info.entry)));
}

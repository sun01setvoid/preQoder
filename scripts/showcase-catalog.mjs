const samples = [
  ["brainstorming","requirements","梳理需求边界","把目标拆成可验收的条件","先写目标和使用场景，再列出明确的验收示例。"],
  ["playwright","quality","浏览器验收","检查网页和窄屏交互的关键路径","记录起点、操作、预期和实际结果。重复验证失败项。"],
  ["demo-release-notes","delivery","整理版本发布说明","汇总变更和验证记录","按用户可见的变化组织版本说明，附上验证入口。"],
  ["ue5-world-interaction","gameplay","道具拾取","设计 UE5 世界交互和可拾取道具","为道具保留稳定 ID，核对进入和离开触发范围时的状态。"],
  ["ue5-save-load-replication","persistence","存档与恢复","用 UE5 SaveGame 恢复拾取状态","保存稳定 ID 与状态，读档时恢复可见性并检查重复拾取。"],
  ["ue5-debug-validation","unreal-testing","关卡回归","复测重进关卡与读档场景","在新存档、已有存档和切换关卡时重复验证行为。"],
  ["ue5-ui-umg-slate","widget","拾取状态界面","让 UMG 状态随事件更新","将道具拾取事件映射为可观察的控件状态。"],
  ["research-lookup","papers","查找一手文献","记录出处、标题和摘要","保留原始来源入口，记录每项资料覆盖的主题或年份。"],
  ["academic-paper-review","papers","评读一篇论文","核对问题、方法与局限","逐项将结论对应到方法和原文位置。"],
  ["literature-review","papers","综合文献证据","按研究问题梳理一致发现和分歧","用证据表汇合条目，保留分歧和可查出处。"],
  ["demo-result-check","experiments","核对实验输出","按输入、配置和结果复查一次实验","使用固定样本复跑，记录版本和可复查的输出位置。"],
  ["frontend-design-workflow","ui","网页交互改版","梳理视觉层级、布局和动效","从真实用户操作开始，确保关键入口在窄屏仍可用。"],
  ["demo-lighting","imagery","产品布光笔记","保留渲染的构图和灯光设置","先定主光和边缘光，再录入相机、尺寸与材质。"],
  ["demo-meeting-summary","documents","会议纪要提取","生成含负责人、截止日期和证据的行动项表","读完纪要后，按任务、负责人、截止日期、证据四列输出。日期缺失时填待确认。","Prompt"],
  ["demo-explain","explain","解释项目术语","按例子说明术语的意思和上下文","先解释可观察的行为，再给一个具体例子。","Prompt"],
  ["demo-library-guide","find","查找可复用技能","按调用名、适用场景和标签搜索","用任务的动词和预期产物组合查询，检查技能说明。"],
  ["demo-skill-outline","author","撰写技能说明","从输入、步骤和验收组织 Skill","写清触发条件、输入、步骤、输出和一个例子。"],
];

export const showcaseAssets = samples.map(([id,group,title,summary,description,kind="Skill"]) => ({
  id, group, kind, tags:["演示样本"],
  source:{type:"snapshot",label:"演示样本",path:"demo/"+id+"/"+(kind==="Skill"?"SKILL.md":"prompt.md")},
  versions:[{ number:1,name:kind==="Skill"?id:"",title,summary,aliases:summary,description,
    body:kind==="Skill"?"---\nname: "+id+"\ndescription: "+summary+"\n---\n\n# "+title+"\n\n"+description:description,
    line:1,references:[] }],
}));

export const demoArticle = [
  "# 会议纪要行动项 · 展示样本",
  "",
  "第一步，读取给定会议纪要，标记需要执行的行动项。",
  "第二步，为每项行动摘录负责人、截止日期和支持结论的原句。",
  "输入：会议纪要正文。",
  "限制：保留原文依据。负责人或日期缺失时填待确认。",
  "输出：只输出任务、负责人、截止日期、证据原句四列的 Markdown 表格。",
  "",
].join("\n");

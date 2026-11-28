// 初始目录快照，仅含 Skill 元数据和相对文件位置。
export const categories = [
  {
    "id": "software",
    "label": "软件工程",
    "color": "#a8b6ff"
  },
  {
    "id": "ue",
    "label": "UE5 与游戏开发",
    "color": "#bca4ff"
  },
  {
    "id": "science",
    "label": "科研与数据",
    "color": "#90e9ed"
  },
  {
    "id": "visual",
    "label": "设计与影像",
    "color": "#e59ee8"
  },
  {
    "id": "learn",
    "label": "文档、教学与表达",
    "color": "#ffd39b"
  },
  {
    "id": "skills",
    "label": "技能与工具管理",
    "color": "#a0e0ad"
  }
];

export const groups = [
  {
    "id": "requirements",
    "label": "需求与设计",
    "category": "software"
  },
  {
    "id": "coordination",
    "label": "计划与协作",
    "category": "software"
  },
  {
    "id": "quality",
    "label": "测试调试与性能",
    "category": "software"
  },
  {
    "id": "delivery",
    "label": "评审与交付",
    "category": "software"
  },
  {
    "id": "architecture",
    "label": "入口与架构",
    "category": "ue"
  },
  {
    "id": "gameplay",
    "label": "玩法与关卡",
    "category": "ue"
  },
  {
    "id": "widget",
    "label": "游戏界面",
    "category": "ue"
  },
  {
    "id": "persistence",
    "label": "存档与联机",
    "category": "ue"
  },
  {
    "id": "unreal-testing",
    "label": "验证与发布",
    "category": "ue"
  },
  {
    "id": "papers",
    "label": "文献检索与综述",
    "category": "science"
  },
  {
    "id": "experiments",
    "label": "实验统计与信号",
    "category": "science"
  },
  {
    "id": "ui",
    "label": "界面与交互",
    "category": "visual"
  },
  {
    "id": "imagery",
    "label": "图像与提示词",
    "category": "visual"
  },
  {
    "id": "documents",
    "label": "文档处理",
    "category": "learn"
  },
  {
    "id": "explain",
    "label": "讲解与表达",
    "category": "learn"
  },
  {
    "id": "find",
    "label": "发现与使用",
    "category": "skills"
  },
  {
    "id": "author",
    "label": "制作与维护",
    "category": "skills"
  },
  {
    "id": "imports",
    "label": "待归类",
    "category": "skills"
  }
];

export const seedAssets = [
  {
    "id": "brainstorming",
    "kind": "Skill",
    "group": "requirements",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "brainstorming/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "brainstorming",
        "title": "需求澄清",
        "summary": "把想法变成经过确认的设计",
        "aliases": "需求 头脑风暴 设计",
        "description": "You MUST use this before any creative work - creating features, building components, adding functionality, or modifying behavior. Explores user intent, requirements and design before implementation.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "domain-modeling",
    "kind": "Skill",
    "group": "requirements",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "domain-modeling/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "domain-modeling",
        "title": "领域建模",
        "summary": "梳理代码库术语和设计决策",
        "aliases": "概念 术语 决策",
        "description": "Build and sharpen a project's domain model. Use when discussing codebase terminology, writing or editing a GLOSSARY.md, or recording or editing an ADR.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "grill-me",
    "kind": "Skill",
    "group": "requirements",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "grill-me/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "grill-me",
        "title": "逐项追问",
        "summary": "用连续追问补齐方案条件",
        "aliases": "追问 访谈",
        "description": "A relentless interview to sharpen a plan or design.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "grill-with-docs",
    "kind": "Skill",
    "group": "requirements",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "grill-with-docs/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "grill-with-docs",
        "title": "访谈与决策记录",
        "summary": "一边核对文档，一边记录决策",
        "aliases": "访谈 ADR 文档",
        "description": "A relentless interview to sharpen a plan or design, which also creates docs (ADR's and glossary) as we go.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "grilling",
    "kind": "Skill",
    "group": "requirements",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "grilling/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "grilling",
        "title": "方案压力测试",
        "summary": "查找一项计划的假设和漏洞",
        "aliases": "追问 论证",
        "description": "Grill the user relentlessly about a plan, decision, or idea. Use when the user wants to stress-test their thinking, or uses any 'grill' trigger phrases.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "dispatching-parallel-agents",
    "kind": "Skill",
    "group": "coordination",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "dispatching-parallel-agents/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "dispatching-parallel-agents",
        "title": "独立任务并行",
        "summary": "把互不依赖的问题分派给不同代理",
        "aliases": "并行 代理",
        "description": "Use when facing 2+ independent tasks that can be worked on without shared state or sequential dependencies",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "writing-plans",
    "kind": "Skill",
    "group": "coordination",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "writing-plans/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "writing-plans",
        "title": "拆解开发计划",
        "summary": "把规格拆成可执行任务和检查",
        "aliases": "计划 规格",
        "description": "Use when you have a spec or requirements for a multi-step task, before touching code",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "executing-plans",
    "kind": "Skill",
    "group": "coordination",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "executing-plans/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "executing-plans",
        "title": "按计划执行",
        "summary": "按既定计划逐步完成并检查",
        "aliases": "执行 检查点",
        "description": "Use when you have a written implementation plan to execute in a separate session with review checkpoints",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "subagent-driven-development",
    "kind": "Skill",
    "group": "coordination",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "subagent-driven-development/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "subagent-driven-development",
        "title": "子代理开发",
        "summary": "在当前会话分派独立开发任务",
        "aliases": "代理 计划",
        "description": "Use when executing implementation plans with independent tasks in the current session",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "codex-autoresearch",
    "kind": "Skill",
    "group": "quality",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "codex-autoresearch/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "codex-autoresearch",
        "title": "量化代码优化",
        "summary": "以版本和指标记录连续试验",
        "aliases": "优化 基准 指标",
        "description": "Run repeated, measured Git experiments toward a numeric target; keep improvements and revert failures. Use for autonomous optimization or managing an autoresearch run, not one-shot edits.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "playwright",
    "kind": "Skill",
    "group": "quality",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "playwright/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "playwright",
        "title": "网页自动化",
        "summary": "用浏览器完成交互、截图或验收",
        "aliases": "网页 浏览器 E2E 测试",
        "description": "Use when the task requires automating a real browser from the terminal (navigation, form filling, snapshots, screenshots, data extraction, UI-flow debugging) via `playwright-cli` or the bundled wrapper script.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "playwright-interactive",
    "kind": "Skill",
    "group": "quality",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "playwright-interactive/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "playwright-interactive",
        "title": "浏览器交互调试",
        "summary": "在持久会话内逐步检查网页",
        "aliases": "交互 浏览器",
        "description": "Persistent browser and Electron interaction through `js_repl` for fast iterative UI debugging.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "profile-model",
    "kind": "Skill",
    "group": "quality",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "profile-model/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "profile-model",
        "title": "GPU 性能剖析",
        "summary": "从 PyTorch 追踪文件寻找耗时和空闲",
        "aliases": "性能 GPU PyTorch trace 算子 耗时 内核 数据搬移",
        "description": "Analyze PyTorch profiler traces (.json/.json.gz). Use when the user wants to diagnose GPU performance issues, find slow kernels, identify idle time, analyze communication overhead, or debug training bottlenecks.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "systematic-debugging",
    "kind": "Skill",
    "group": "quality",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "systematic-debugging/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "systematic-debugging",
        "title": "系统排错",
        "summary": "先找异常根因，再验证修复",
        "aliases": "报错 调试 bug",
        "description": "Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "test-driven-development",
    "kind": "Skill",
    "group": "quality",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "test-driven-development/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "test-driven-development",
        "title": "测试驱动开发",
        "summary": "用失败测试描述新行为，随后实现",
        "aliases": "测试 TDD",
        "description": "Use when implementing any feature or bugfix, before writing implementation code",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "verification-before-completion",
    "kind": "Skill",
    "group": "quality",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "verification-before-completion/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "verification-before-completion",
        "title": "交付前验证",
        "summary": "在报告完成前收集新鲜验收证据",
        "aliases": "验证 验收 回归",
        "description": "Use when about to claim work is complete, fixed, or passing, before committing or creating PRs - requires running verification commands and confirming output before making any success claims; evidence before assertions always",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "receiving-code-review",
    "kind": "Skill",
    "group": "delivery",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "receiving-code-review/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "receiving-code-review",
        "title": "处理评审意见",
        "summary": "核对反馈后选择如何改代码",
        "aliases": "反馈 PR 评审",
        "description": "Use when receiving code review feedback, before implementing suggestions, especially if feedback seems unclear or technically questionable - requires technical rigor and verification, not performative agreement or blind implementation",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "requesting-code-review",
    "kind": "Skill",
    "group": "delivery",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "requesting-code-review/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "requesting-code-review",
        "title": "请求代码评审",
        "summary": "在集成前请人核查实现",
        "aliases": "代码 PR 评审",
        "description": "Use when completing tasks, implementing major features, or before merging to verify work meets requirements",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "security-ownership-map",
    "kind": "Skill",
    "group": "delivery",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "security-ownership-map/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "security-ownership-map",
        "title": "安全文件责任地图",
        "summary": "按 Git 历史查看敏感文件的维护人",
        "aliases": "责任人 Git 维护",
        "description": "Analyze git repositories to build a security ownership topology (people-to-file), compute bus factor and sensitive-code ownership, and export CSV/JSON for graph databases and visualization. Trigger only when the user explicitly wants a security-oriented ownership or bus-factor analysis grounded in git history (for example: orphaned sensitive code, security maintainers, CODEOWNERS reality checks for risk, sensitive hotspots, or ownership clusters). Do not trigger for general maintainer lists or non-security ownership questions.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "using-git-worktrees",
    "kind": "Skill",
    "group": "delivery",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "using-git-worktrees/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "using-git-worktrees",
        "title": "隔离工作树",
        "summary": "为独立开发建立 Git 工作树",
        "aliases": "Git worktree 工作区",
        "description": "Use when starting feature work that needs isolation from current workspace or before executing implementation plans - ensures an isolated workspace exists via native tools or git worktree fallback",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "finishing-a-development-branch",
    "kind": "Skill",
    "group": "delivery",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "finishing-a-development-branch/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "finishing-a-development-branch",
        "title": "开发分支收尾",
        "summary": "测试后选择合并、PR 或保留",
        "aliases": "Git 合并 提交",
        "description": "Use when implementation is complete, all tests pass, and you need to decide how to integrate the work - guides completion of development work by presenting structured options for merge, PR, or cleanup",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-auto-assistant",
    "kind": "Skill",
    "group": "architecture",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-auto-assistant/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-auto-assistant",
        "title": "UE5 入门引导",
        "summary": "为 Unreal 新手定位合适的技能和工具",
        "aliases": "新手 入门 虚幻",
        "description": "UE5.6/UE5.7 automatic assistant entry for beginners. Use when users ask Unreal questions without naming a specific skill. Auto-route to the most precise UE5 skill and recommend dedicated MCP tools.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-architecture",
    "kind": "Skill",
    "group": "architecture",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-architecture/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-architecture",
        "title": "UE5 模块架构",
        "summary": "划分模块和依赖，整理 C++ 边界",
        "aliases": "架构 模块 Build.cs",
        "description": "UE5.6/UE5.7 architecture planning and module boundary design for Unreal projects. Use when requests involve module layout, Build.cs dependencies, reflection exposure strategy, Public/Private API boundaries, naming conventions, and preventing circular dependencies.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-module-router",
    "kind": "Skill",
    "group": "architecture",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-module-router/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-module-router",
        "title": "UE5 模块选择",
        "summary": "按模块和开发意图缩小查找范围",
        "aliases": "模块 选型",
        "description": "Route UE5.6/UE5.7 questions to the most precise skill using module names, aliases, intent keywords, and layer context. Works for explicit module prompts (RenderCore, AIModule, AssetRegistry) and natural language requests.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-world-interaction",
    "kind": "Skill",
    "group": "gameplay",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-world-interaction/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-world-interaction",
        "title": "世界交互与拾取",
        "summary": "处理可拾取物、触发与世界对象交互",
        "aliases": "拾取 道具 宝箱 交互 重叠",
        "description": "UE5.6/UE5.7 world interaction systems for pickups, spawners, overlap/trace checks, and visual feedback. Use when requests involve interactive world actors, spawn logic, pickup behavior, interaction radius checks, success/failure feedback, and actor lifecycle control.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-blueprint-workflow",
    "kind": "Skill",
    "group": "gameplay",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-blueprint-workflow/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-blueprint-workflow",
        "title": "蓝图逻辑",
        "summary": "连接蓝图节点，检查输入和事件",
        "aliases": "蓝图 键盘 节点",
        "description": "UE5.6/UE5.7 Blueprint graph workflow for feature implementation, input events, node wiring, and graph validation. Use when requests involve adding Blueprint logic, keyboard input behavior, function chains, event graph edits, or pin-level connection guidance.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-cpp-gameplay",
    "kind": "Skill",
    "group": "gameplay",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-cpp-gameplay/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-cpp-gameplay",
        "title": "C++ 玩法",
        "summary": "编写 Unreal Actor、组件与玩法代码",
        "aliases": "CPP C++ Actor 组件",
        "description": "UE5.6/UE5.7 gameplay C++ implementation for Actors, Components, DataAssets, and gameplay logic. Use when requests ask to write .h/.cpp pairs, expose UPROPERTY/UFUNCTION to Blueprint, use GameplayTags, or build reusable component-based systems.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-pcg-building",
    "kind": "Skill",
    "group": "gameplay",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-pcg-building/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-pcg-building",
        "title": "PCG 建筑生成",
        "summary": "生成模块建筑和可重复关卡布局",
        "aliases": "PCG 程序化 关卡",
        "description": "UE5.6/UE5.7 PCG building generation workflow for modular buildings, blockouts, facade rules, and runtime generation. Use when requests involve Procedural Content Generation (PCG), Shape Grammar, lot-based building spawn, deterministic random seeds, density/filter pipelines, or converting designer constraints into reusable PCG graphs.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-ui-umg-slate",
    "kind": "Skill",
    "group": "widget",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-ui-umg-slate/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-ui-umg-slate",
        "title": "UMG 与 Slate",
        "summary": "处理游戏界面、输入焦点和生命周期",
        "aliases": "UMG Slate UI 界面",
        "description": "UE5.6/UE5.7 UI development workflow using UMG and Slate integration. Use when requests involve Widget Blueprint setup, Slate host widgets, lifecycle binding, input and focus handling, tooltip behavior, or viewport clamping logic.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-save-load-replication",
    "kind": "Skill",
    "group": "persistence",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-save-load-replication/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-save-load-replication",
        "title": "存档恢复与同步",
        "summary": "设计 SaveGame、读档恢复和网络复制",
        "aliases": "读档 存档 保存 数据 联机 同步 SaveGame",
        "description": "UE5.6/UE5.7 save/load and multiplayer replication workflow for gameplay systems. Use when requests involve SaveGame schema design, serialization, restore pipelines, RepNotify handling, RPC entry points, and server-authoritative validation.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-debug-validation",
    "kind": "Skill",
    "group": "unreal-testing",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-debug-validation/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-debug-validation",
        "title": "UE5 调试与回归",
        "summary": "用日志、最小复现和资产检查定位问题",
        "aliases": "UE5 回归 测试 复现 调试",
        "description": "UE5.6/UE5.7 debugging and validation workflow for logs, asset checks, and regression triage. Use when requests involve troubleshooting why gameplay does not work, validating expected output, narrowing minimal repro, and producing concrete fix steps.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "ue5-performance-packaging",
    "kind": "Skill",
    "group": "unreal-testing",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "ue5-performance-packaging/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "ue5-performance-packaging",
        "title": "UE5 性能与打包",
        "summary": "测试 PIE 性能并检查发布配置",
        "aliases": "PIE 性能 打包 发布",
        "description": "UE5.6/UE5.7 performance and packaging readiness workflow. Use when requests involve PIE performance checks, runtime stat review, pre-package validation, build configuration sanity, and release readiness checklists.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "research-lookup",
    "kind": "Skill",
    "group": "papers",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "research-lookup/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "research-lookup",
        "title": "查找一手文献",
        "summary": "查找可引用证据、相关研究和出处",
        "aliases": "搜索 查文献 一手 论文",
        "description": "Compiles current scholarly evidence for a scientific manuscript or research brief when the user explicitly asks to gather literature, references, background evidence, competing findings, or a manuscript research packet. Uses Parallel Search by default, Parallel Extract for source retrieval, Parallel Research for explicitly deep/exhaustive work, optional explicit Parallel Chat, and optional Perplexity only when requested or allowed as a failure fallback.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "academic-paper-review",
    "kind": "Skill",
    "group": "papers",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "academic-paper-review/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "academic-paper-review",
        "title": "单篇论文评审",
        "summary": "评读一篇论文的方法、数据和局限",
        "aliases": "单篇 评审 精读 文献",
        "description": "Use this skill when the user requests to review, analyze, critique, or summarize academic papers, research articles, preprints, or scientific publications. Supports comprehensive structured reviews covering methodology assessment, contribution evaluation, literature positioning, and constructive feedback generation. Trigger on queries involving paper URLs, uploaded PDFs, arXiv links, or requests like \"review this paper\", \"analyze this research\", \"summarize this study\", or \"write a peer review\".",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "literature-review",
    "kind": "Skill",
    "group": "papers",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "literature-review/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "scientific-thinking-literature-review",
        "title": "文献综述流程",
        "summary": "管理检索、筛选和跨论文证据综合",
        "aliases": "综述 研究现状 文献 筛选 literature review",
        "description": "Systematic literature-review workflow for academic, biomedical, technical, and scientific topics, including search planning, source screening, synthesis, citation checks, and evidence logging. Use when the task is to find, screen, synthesize, and cite a body of academic or technical literature.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "academic-research-suite",
    "kind": "Skill",
    "group": "papers",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "academic-research-suite/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "academic-research-suite",
        "title": "科研写作与筛选",
        "summary": "组织研究写作、研究筛选和证据检查",
        "aliases": "研究 草案 综述 写作",
        "description": "ARS-Codex research, writing, manuscript review, study screening, and experiments. Use for deep research, literature or systematic reviews, meta-analysis, research questions, drafts, revisions, roadmaps, abstracts, citations, integrity checks, peer review, research-to-paper. Screen records: sr-screener. Citation triggers: check citations, look over the refs, 檢查引用, 檢查參考文獻, 인용 확인, 인용 형식 검사. Korean: 논문 심사, 논문 수정, 초록 작성, 체계적 문헌고찰, 연구부터 논문까지. Español: revisión de literatura, revisar artículo, enmendar mi artículo, escribir resumen, investigación a artículo. Also use for ARS aliases: /ars-plan, /ars-outline, /ars-abstract, /ars-lit-review, /ars-citation-check, /ars-disclosure, /ars-format-convert, /ars-3w, /ars-revision-coach, /ars-revision, /ars-reviewer, /ars-mark-read, /ars-unmark-read, /ars-cache-invalidate, /ars-rebuttal-audit, /ars-full. Prompts, references, templates, and contracts live under ars/.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "experimental-design",
    "kind": "Skill",
    "group": "experiments",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "experimental-design/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "experimental-design",
        "title": "研究设计",
        "summary": "在采集前安排随机、分组和对照",
        "aliases": "实验 随机 分组",
        "description": "Designs experiments and studies BEFORE data is collected — choosing a design, randomizing, blocking, and laying out treatment combinations so results are interpretable. Use whenever someone is planning a study, asks how to assign subjects/samples to groups, mentions randomization, blocking, stratification, controls, factorial or fractional-factorial designs, design of experiments (DOE), screening many factors, response-surface optimization, crossover or repeated-measures or split-plot designs, cluster/group randomization, Latin squares, plate layouts, batch/run-order effects, replication vs. pseudoreplication, or sequential/adaptive/group-sequential designs. Trigger even for informal phrasings like \"how should I set up this experiment\", \"how do I avoid confounding\", \"what's the best way to test these 6 factors\", or \"assign these mice to conditions\". For computing the sample size or power once the design is chosen, use statistical-power; for analyzing data already collected, use statistical-analysis.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "statistical-analysis",
    "kind": "Skill",
    "group": "experiments",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "statistical-analysis/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "statistical-analysis",
        "title": "统计推断",
        "summary": "选择检验并报告效应量与不确定性",
        "aliases": "检验 统计 效应量",
        "description": "Guided statistical analysis for research data - test selection, assumption checking, effect sizes, power analysis, Bayesian alternatives, and APA-formatted reporting. Use whenever a user wants to compare groups, test a hypothesis, analyze experimental or survey data, check statistical assumptions, compute required sample sizes, or write up results - even if they never name a specific test. Covers t-tests, ANOVA, chi-square, correlation, regression, non-parametric and Bayesian methods. For low-level model APIs, see the statsmodels and pymc skills.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "neurokit2",
    "kind": "Skill",
    "group": "experiments",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "neurokit2/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "neurokit2",
        "title": "生理信号处理",
        "summary": "组织信号预处理、事件和多模态对齐",
        "aliases": "EEG ECG 生理 信号 事件",
        "description": "Builds and audits reproducible NeuroKit2 research workflows for physiological time-series preprocessing, event/interval analysis, multimodal alignment, variability, and complexity. Use when code imports neurokit2 or needs its current APIs, schemas, and method-aware validation—not for diagnosis or device validation.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "astryx",
    "kind": "Skill",
    "group": "ui",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "astryx/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "astryx",
        "title": "Astryx 组件系统",
        "summary": "选择界面布局、组件和主题",
        "aliases": "UI 设计系统 组件",
        "description": "Astryx, a design system and UI library, is available on this computer through the astryx command; use it when building or changing UI, choosing components, layout, styling or theming, working with a design system, or in any project that depends on @astryxdesign packages or mentions Astryx.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "frontend-design-workflow",
    "kind": "Skill",
    "group": "ui",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "frontend-design-workflow/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "frontend-design-workflow",
        "title": "前端视觉与动效",
        "summary": "从使用场景推导布局、风格和动效",
        "aliases": "网页 前端 视觉 动效 设计",
        "description": "Use for visual and interaction design of websites, product interfaces and startup animations from a theme or reference, including redesign and skin-only work. Triggers include 网页设计、界面改版、三套风格、换肤、动效设计.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "impeccable",
    "kind": "Skill",
    "group": "ui",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "impeccable/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "impeccable",
        "title": "界面体验打磨",
        "summary": "诊断并调整界面层级与交互细节",
        "aliases": "UX 界面 可读性",
        "description": "Use when the user wants to design, redesign, shape, critique, audit, polish, clarify, distill, harden, optimize, adapt, animate, colorize, extract, or otherwise improve a frontend interface. Covers websites, landing pages, dashboards, product UI, app shells, components, forms, settings, onboarding, and empty states. Handles UX review, visual hierarchy, information architecture, cognitive load, accessibility, performance, responsive behavior, theming, anti-patterns, typography, fonts, spacing, layout, alignment, color, motion, micro-interactions, UX copy, error states, edge cases, i18n, and reusable design systems or tokens. Also use for bland designs that need to become bolder or more delightful, loud designs that should become quieter, live browser iteration on UI elements, or ambitious visual effects that should feel technically extraordinary. Not for backend-only or non-UI tasks.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "gpt-image",
    "kind": "Skill",
    "group": "imagery",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "gpt-image/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "gpt-image",
        "title": "生成与编辑图像",
        "summary": "按参考和约束生成或改动图像",
        "aliases": "出图 图像 图片 图生图",
        "description": "Use this skill whenever a user asks to generate, create, draw, render, or edit images with GPT Image 2 / gpt-image-2, text-to-image, reference-image editing, inpainting, posters, typography, Chinese text, UI mockups, diagrams, or gallery prompts. Analyze the user's prompt, search the bundled Reference Gallery/craft files for matching design patterns, confer on direction when useful, then call the packaged `gpt-image` CLI or bundled `scripts/generate.py`. Do not write new image-generation code unless explicitly asked to modify this repo.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "get-prompt-from-image",
    "kind": "Skill",
    "group": "imagery",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "get-prompt-from-image/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "get-prompt-from-image",
        "title": "图片提示词分析",
        "summary": "从参考图提炼构图、光线和风格",
        "aliases": "识图 提示词 参考图",
        "description": "Analyze user-provided reference images and reverse-engineer high-fidelity AI image-generation prompts. Use when the user asks to recreate, imitate, reverse-engineer, or extract prompts from photographs, illustrations, 3D renders, products, characters, landscapes, typography, logos, posters, or other visual references. Do not use for requests that only require OCR or an ordinary image description.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "pdf",
    "kind": "Skill",
    "group": "documents",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "pdf/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "pdf",
        "title": "读取与渲染 PDF",
        "summary": "提取 PDF 内容并检查页面布局",
        "aliases": "PDF 文档 渲染",
        "description": "Use when tasks involve reading, creating, or reviewing PDF files where rendering and layout matter; prefer visual checks by rendering pages (Poppler) and use Python tools such as `reportlab`, `pdfplumber`, and `pypdf` for generation and extraction.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "teach",
    "kind": "Skill",
    "group": "explain",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "teach/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "teach",
        "title": "循序教学",
        "summary": "按主题、例子和练习组织学习",
        "aliases": "教学 初学 讲解",
        "description": "Teach the user a new skill or concept, within this workspace.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "answering-clearly",
    "kind": "Skill",
    "group": "explain",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "answering-clearly/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "answering-clearly",
        "title": "清晰讲解",
        "summary": "根据用户任务调整解释、引用和步骤",
        "aliases": "表达 写作 讲解",
        "description": "Use when responding in the user's preferred style across general questions, explanations, problem solving, troubleshooting, comparisons, writing, and authorized execution.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "find-skills",
    "kind": "Skill",
    "group": "find",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "find-skills/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "find-skills",
        "title": "查找合适的 Skill",
        "summary": "探索是否已有可用的 Agent Skill",
        "aliases": "发现 搜索 安装",
        "description": "Helps users discover and install agent skills when they ask questions like \"how do I do X\", \"find a skill for X\", \"is there a skill that can...\", or express interest in extending capabilities. This skill should be used when the user is looking for functionality that might exist as an installable skill.",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "using-superpowers",
    "kind": "Skill",
    "group": "find",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "using-superpowers/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "using-superpowers",
        "title": "技能工作流入口",
        "summary": "在开始任务时确认应使用的技能",
        "aliases": "流程 入口 触发",
        "description": "Use when starting any conversation - establishes how to find and use skills, requiring skill invocation before ANY response including clarifying questions",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  },
  {
    "id": "writing-skills",
    "kind": "Skill",
    "group": "author",
    "tags": [],
    "source": {
      "type": "snapshot",
      "path": "writing-skills/SKILL.md",
      "label": "E 盘技能库快照"
    },
    "versions": [
      {
        "number": 1,
        "name": "writing-skills",
        "title": "编写与验证 Skill",
        "summary": "创建、修订和验证可复用的 Skill",
        "aliases": "写技能 打包 测试",
        "description": "Use when creating new skills, editing existing skills, or verifying skills work before deployment",
        "line": 3,
        "body": "",
        "references": []
      }
    ]
  }
];


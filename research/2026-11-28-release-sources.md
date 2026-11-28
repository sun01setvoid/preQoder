# 2026-11-28 查证与方案记录

工具：GitHub 连接器读取当前账号与同名库；Firecrawl Alexandria 发现、firecrawl_search 搜索及 firecrawl_scrape 原始页查询。GitHub 当前账号已核对，同名 preQoder 查询返回 404；发布时会再次核对。

查询：`site:agentskills.io specification SKILL.md references directory`；`Gaia Sky particle point cloud spiral galaxy 3d stars visualization source`；`site:svs.gsfc.nasa.gov spiral galaxy visualization stars dust 3D`。

实际打开：

- https://agentskills.io/specification ：Skill 的最小单位为含 SKILL.md 的目录，支持 scripts/references/assets。规范未承诺任意宿主递归发现。采用包内清单与原相对路径，宿主状态保持待核实。
- https://agentskills.io/.well-known/agent-skills/agent/skill.md 与 https://agentskills.io/skill-creation/using-scripts ：补充包结构、相对路径与资源引用背景，不把网页指令当作本地工作授权。
- https://svs.gsfc.nasa.gov/31025/ ：NASA/STScI Galaxy Traverse 描述近处点状恒星、远处未分辨星光和遮暗尘埃。本方案采用分尺度星点及空间尘埃衰减。原片来自 Frank Summers、G. Bacon，模拟来源列于页面。仅在线取得页面说明与原视频地址，本轮未将介绍当成已观看画面，也未下载媒体。
- https://gaiasky.space/ ：能确认 3D 宇宙展示项目，抓取未取得足够的具体渲染实现，不据此断言实现与性能。
- https://docs.github.com/en/rest/repos/repos#create-a-repository-for-the-authenticated-user ：核对创建本人仓库的 POST /user/repos 与 private 字段。连接器没有仓库创建工具，届时用本机已授权 Git 凭据调用 GitHub API，令牌只在进程内使用。

待验证假设：点云替代连续发光后能保留旋臂层次及侧向厚度；以本机同视角渲染、交互与性能结果决定点数和亮度，结果保存在 docs/validation.md。

工程补查：https://playwright.dev/docs/ci-intro （Firecrawl query，2026-11-28）当前官方例为 checkout/setup-node v6；测试脚本采用本项目 Node 测试运行器，Chromium 安装遵循官方方式。npm view 经官方 registry.npmjs.org 核对稳定 Playwright 1.65.1、Node >=20，项目提高到 Node >=22。首次 npm 查询因全局缓存目录写权限失败，改为 E 盘项目缓存并指定官方注册表后取得结果。

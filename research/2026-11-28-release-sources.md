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

CI 补查（2026-11-28）：Firecrawl query 打开 Chromium 官方 SwiftShader 文档 https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md ，确认它是 CPU 的 OpenGL ES/Vulkan 实现及显式测试参数。首次 Ubuntu CI 安装、资源检查成功，浏览器交互超时；本机显式 SwiftShader 复现同类超时，诊断 renderer 为 ANGLE Vulkan SwiftShader Subzero。相同场景将 DPR 从 1 降到 0.125 后，三次业务点击通过（准备约 2.75 秒、操作约 6.35 秒），无页面错误。采用测试专用低像素密度，保留真实点云、着色器及所有原有断言；完整回归结果另记验收文档。没有改动产品渲染质量。

后续 CPU 对照中前 15 项完整场景测试均通过，但交互耗时显著增加。为避免在每项业务断言里重复软件光栅，CI 采用分层验证：普通业务在产品已有的无显卡回退界面运行，6 项工作台图形测试显式要求 ready 且结构完成，2 项星系观察继续真实渲染；三维结构与 64×64 独立 GL 断言保留。回退钩子只拒绝 .gw-space 的 WebGL，不改 2D/OCR/PDF 或独立 GL 画布。所有业务断言原样保留，默认本机路径不启用钩子。

分层本机试跑 75 项中 72 项通过，剩余三项集中于持续动画：固定 850ms 等待后仍有排队帧，或软件渲染时点击响应/移动目标稳定性超时。暂停改为有 15 秒上限的连续 2 秒静帧观察，再保留原停止和恢复断言；软件模式的中心回收用真实按钮键盘激活，本机仍保留鼠标。三个软件动态用例仅作为低帧率 GL 冒烟，帧间留 250ms 输入/IPC 调度窗口；相机含按帧插值，因此不将此配置视为原动效速度与中间帧的等价证明。默认本机正常帧调度与正常密度的完整回归仍为视觉交互依据。

最终补验：软件低帧率动态 3/3 通过；默认 NVIDIA D3D11 / DPR 1 / 原生 rAF 完整 75/75 通过。未在修复测试适配时更改产品源码、点数或着色器；云端结果继续从 Actions 原始日志核对。

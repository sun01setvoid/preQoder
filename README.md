# preQoder · 银河永恒

把 Skill、Prompt 和参考资料组织成可探索的三维星图，从眼前的任务找到可复用的技能流程。

![星仪天枢与银河星图](docs/images/celestial-galaxy.webp)

- **整理与管理**：按分类或来源浏览，多级目录、模糊检索、收藏、版本、重扫和备份。Skill 与 Prompt 包中的参考文件保留清单。
- **按任务选择**：从个人库组合候选步骤，说明选择理由、输入与输出；任务卡固定引用版本，并提醒提供包内支持文件。
- 在**素材提取**中粘贴网页或视频链接，也可选取本机视频、文本、字幕、PDF 和图片。从原文证据生成可编辑的 Prompt 或 Skill 草稿，确认后加入星图和任务路线。

银河由三维恒星粒子构成，保留核球、盘面、旋臂与空间尘埃遮挡。拖动改变观察方向，工具栏推拉。星仪天枢的目录环、棱核、羽针和晶匣由三维实体与表面粒子构成。沉浸星图可下滑阅读动效章节，点击图标进入可旋转图鉴。

![星仪天枢目录图鉴](docs/images/celestial-armillary.webp)

## 本机启动

需要 Node.js 22 或更高版本。运行界面使用仓库随附的浏览器组件，无需前端构建。

```sh
git clone https://github.com/sun01setvoid/preQoder.git
cd preQoder
npm ci
npm start
```

打开 **http://127.0.0.1:18767/**。展示入口为 **http://127.0.0.1:18767/?view=galaxy**，按 Escape 或「返回工作台」恢复面板。三维图鉴入口为 `http://127.0.0.1:18767/artifact-lab.html`。

已有服务占用该端口时可使用原预览，或运行 `npm start -- --port 18768`。浏览器工作区按地址和端口分别保存，换端口前可从「变更 → 备份工作区」导出 JSON。

`python galaxy-workbench-v4/serve.py` 可用于静态预览。链接提取使用 `npm start` 提供的本机接口。

## 五分钟走通一次

1. 首页点「导入目录」，选择 Skill 或 Prompt 文件夹。查看预览，确认需要的条目。附带 50 项演示 Skill 元数据可先用于浏览。
2. 搜索用途或调用名，或点击星图目录逐级展开。点击中心节点收起，找回上一级画面。
3. 进入「任务路线」，描述目标，审阅候选资产、原因和输入输出；也可从首页「试一条路线」。
4. 点「素材提取」或路线里的「从素材补齐」。粘贴链接并点「提取草稿」，或点「选取视频识别画面」。查看原文、编辑并勾选草稿后，点「确认加入星图」。
5. 保存路线，查看/导出任务卡；刷新后在「变更」继续。把任务卡交给目标 Agent 前核对 Skill 已加载。

![星系侧面的粒子与厚度](docs/images/galaxy-side.png)

## 已覆盖的输入

| 输入 | 当前处理 |
| --- | --- |
| Skill 目录 | 多级扫描 SKILL.md，保留声明名、正文和支持文件清单；宿主实际加载状态由目标宿主核实 |
| Prompt 目录 | 多级分类；prompt.md/txt 或带参考的叶级 README 作为包入口，松散 MD/TXT 也可导入 |
| MD、TXT、SRT、VTT | 本地读取；证据按行号或时间点定位；字幕可附加本机视频对照 |
| 带文字层 PDF | PDF.js 本地读取、按页保留证据 |
| PNG、JPG | 本地中英文 OCR、原图预览和可校正文字 |
| 普通网页或公开文本链接 | 提取公开正文、提示词片段、步骤或现有 `SKILL.md`，在工作台显示可审阅草稿 |
| 本机视频 | 自动查找画面变化并识别屏幕上的中文与英文，关键帧预览包含文字、时间点和截图 |
| B 站视频链接 | 识别视频和分享短链，保留分 P。读取公开字幕或转录音轨，并对允许下载且可取得的视频抽帧 |
| 抖音视频链接 | 识别作品和分享短链。实测样片的游客页面未提供可读取的画面或字幕。已有的视频文件可直接识别画面 |
| 受限网页和视频 | 可保存来源待补，或添加可访问的正文、SRT、VTT。工作台会显示本次实际读到的证据 |

任务选配使用本地检索与规则模板。确认草稿时会保留来源链接及所选证据，B 站视频证据可跳回对应分 P 与时间点。工作台保存在当前浏览器，可导出备份、Prompt、SKILL.md 和任务卡。[链接提取查证记录](research/2026-11-29-link-intake.md)

### 视频画面识别

浏览器后台顺序检查可解码帧，按镜头变化和局部笔画变化筛选候选。开源 PP-OCRv6 Tiny 首轮识别中英文，再用 Small 复核选中的提示词原帧及表格。模型按需从本机加载。关键帧预览同时显示截图、时间点、文字与可辨认的表格行列。不同的提示词会分别生成可编辑草稿，可按项确认入库。支持浏览器能播放的有限时长视频。本机视频最多 512 MiB，链接媒体最多 32 MiB，最长均为 10 分钟。浏览器无法顺序解码时会自动走兼容扫描。[关键帧识别实测](research/2026-11-29-video-keyframes.md)

### 可选的本机语音转录

无公开字幕的作品须允许下载，且能取得公开音轨。单次转录支持 10 分钟以内、32 MiB 以内的媒体。视频的语音在本机 CPU 上转录，工作台保留转录文本和时间点。只显示在画面里的文字进入独立的 OCR 证据，也可补入自己的字幕。

使用 Python 3.11 或更新版本，在 `output/link-transcription/venv` 创建虚拟环境，用其中的 Python 执行 `-m pip install -r scripts/link-transcription-requirements.txt`。将 [Systran faster-whisper-base 模型](https://huggingface.co/Systran/faster-whisper-base/tree/ebe41f70d5b6dfa9166e2c581c45c9c0cfc57b66) 的 `config.json`、`model.bin`、`tokenizer.json` 和 `vocabulary.txt` 放入 `output/link-transcription/model`。也可用 `PREQODER_TRANSCRIPTION_PYTHON` 和 `PREQODER_TRANSCRIPTION_MODEL_DIR` 指定 Python 与模型的绝对路径。

## 部署与隐私

可构建独立的静态展示版，或以 Node.js 自托管支持真实链接读取的完整版。发布物使用专门编写的示例库，访客可在自己的浏览器导入 Skill、Prompt 和素材。见 [部署与数据边界](docs/deployment.md)。

## 开发与验证

```sh
npm ci
npx playwright install chromium
npm run check
npm test
```

Windows 默认使用本机 Edge；macOS/Linux 使用 Playwright 的 Chromium。可用 `GALAXY_BROWSER_CHANNEL=chromium` 显式选择 Chromium。`npm run test:unit` 运行逻辑与本机服务检查，`npm run test:browser` 运行浏览器流程。修改模块或样式后运行 `npm run refresh` 更新内容版本。

完整使用方法见 [使用说明](docs/usage.md)，实现范围与本轮结果见 [验收记录](docs/validation.md)，第三方组件见 [来源与许可证](docs/THIRD_PARTY.md)。实现决策与原始来源记录位于 [方案](docs/plans/2026-11-28-usable-release.md) 和 [research](research/2026-11-28-release-sources.md)。

CI 的普通业务流程验证产品已有的无显卡回退界面；6 项视角、动效和布局测试及 2 项星系观察测试继续使用真实 WebGL，结构和单星像素断言也保留。通过 `GALAXY_TEST_SOFTWARE_RENDERER=1 GALAXY_TEST_PIXEL_RATIO=0.125 GALAXY_TEST_WORKBENCH_FALLBACK=1` 在 CPU 上复现。图形用例保留完整点数，仅降低测试画布像素密度；64×64 单星像素检查保持正常密度。CI 截图不作为画质验收，本机默认仍以正常密度运行完整场景。

三个持续动画专项在软件渲染模式下给帧间留 250ms 调度间隔，作为低帧率 GL 冒烟；保留位置、退场、暂停与恢复断言，但不等同于正常速度或中间帧画质验收。暂停以实际静帧验证，持续移动节点的回收通过键盘激活。本机默认无此节流，仍用原生帧调度和鼠标验证回收。

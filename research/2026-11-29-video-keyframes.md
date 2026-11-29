# 2026-11-29 自动关键帧与画面预览查证

## 原始来源和方案

联网查询包括 `Mediabunny VideoSampleSink sequential samples MP4 WebM WebCodecs`、`PySceneDetect AdaptiveDetector ContentDetector frame difference` 和 `requestVideoFrameCallback lower rate browser refresh`。使用联网查询和 Firecrawl developer search。逐帧解码依赖的 npm 网页返回 403，改用官方 npm Registry 读取 Mediabunny 1.66.5 元数据和发布包，包的 SHA-512 与 Registry 一致。

- PySceneDetect 的 ContentDetector 对比邻帧以发现镜头切换，AdaptiveDetector 参考滚动变化处理快速运动。在同一画面局部闪过文字的场景，还要看小区域的对比度变化。这里按低分辨率亮度差找切镜头，同时按网格统计新增高反差边缘，把局部字幕、弹窗或笔画突变作为候选。按时间分配候选，避免一段密集运动占满全部 OCR 名额。 [PySceneDetect 检测器](https://www.scenedetect.com/docs/latest/api/detectors.html)
- `requestVideoFrameCallback` 受视频与屏幕呈现速率约束，在加速播放时会跳过部分画面。采用 Mediabunny 的 MP4、WebM 解封装和 WebCodecs 原生顺序解码。Worker 只读取缩小到长边 224 像素的画面用于比较，OCR 和证据截图使用候选时刻的原画面。浏览器缺少可用解码器或 Worker 未及时完成时降为浏览器原生 seek 扫描。 [MDN 帧回调](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) · [Mediabunny VideoSampleSink](https://mediabunny.dev/api/VideoSampleSink)
- 媒体样本在其显示区间内选取时间点，避开帧边界和负向预卷。Chromium 的 MP4 时间轴可能保留正起始偏移；实际以原生视频 seek 回查。浏览器内执行，输入沿用已取得许可的视频或用户选择的文件。 [Chromium demuxer](https://chromium.googlesource.com/chromium/src/+/HEAD/media/filters/ffmpeg_demuxer.cc)
- 仅分发所用导出的浏览器模块，271,794 字节。固定版本、源码、原许可证和构建命令见自带依赖说明。 [Mediabunny 1.66.5](https://registry.npmjs.org/mediabunny/1.66.5) · [依赖说明](../galaxy-workbench-v4/vendor/mediabunny/README.md)

## 实测

- 自制 3 秒 WebM 共 72 帧，没有音轨。右下角的 Prompt 只在 0.750、0.792、0.833 和 0.875 秒开始的四帧出现，约 0.167 秒。解码检查用 PyAV 数出这四帧。前一版三个默认抽帧点为 0.100、1.500 和 2.900 秒，均看不到提示词。用 Edge 和实际 OCR 在新版预览捕获 `Only return JSON`。切换到开场和切回提示词时，截图与文字一同更新，未确认时星图保持 50 项。
- 用实际浏览器解码仓库 WebM，以及本地合成的普通 MP4、分片 MP4和首帧偏移 0.4 秒的分片 MP4。后者的所有测试时刻都能在 HTMLVideoElement seek 到对应画面，包括约 40 毫秒的短事件。Edge 首次在沙箱内启动时因管道权限失败，改用独立临时测试配置复测通过。
- 单元回归覆盖只活一帧的局部变化、整幅切换、静止视频和繁忙视频的片尾覆盖。OCR 只对代表性候选执行，受候选预算、画质和字体大小影响，兼容扫描也可能跳过时间点。
- 真链接用 Edge 打开 B 站客服《字幕功能操作指南》，浏览器顺序检查 9,437 帧，对 47 个候选运行 OCR，得到文字与 853×480 的来源画面。视频约 315 秒，单次实测从提交到预览用时约 123 秒，包含链接读取、语音转录、检测和 OCR。预览未入库，星图保持 50 项。 [实测视频](https://www.bilibili.com/video/av732569924/)
- 复核时发现现有材料可能被前段密集 OCR 提前填满。视频证据现在为字幕和简介保留原文空间，并扩大生成材料额度。用 46 组密集画面加末段 Prompt 验证了末段截图与旧字幕均保留。Worker 错误消息另测自动进入兼容扫描。

## 开源实现对照

追加查询 `FFmpeg select scene scdet`、`PySceneDetect adaptive_detector.py`、`Video Subtitle Extractor text detection keyframes duplicate`，并打开 FFmpeg 滤镜手册、PySceneDetect 原始检测器及 VSE 作者的文档。

| 方案 | 适合的问题 | 本次验证和取舍 |
| --- | --- | --- |
| [FFmpeg select](https://ffmpeg.org/ffmpeg-filters.html#select_002c-aselect) / [scdet](https://ffmpeg.org/ffmpeg-filters.html#scdet) | 从整幅画面找镜头切换 | 对四帧闪现样片，测试 `gt(scene,0.3)`、`gt(scene,0.05)`、`scdet t=10:s=1` 与 `t=1:s=1` 均未选中全画面的提示词。全幅的 `gt(scene,0.01)` 选中了出现的 0.750 秒，也把消失的 0.917 秒纳入。 |
| [PySceneDetect AdaptiveDetector](https://www.scenedetect.com/docs/latest/api/detectors.html#scenedetect.detectors.AdaptiveDetector) | 从镜头变化中减少快速摄像运动的误报 | 原始检测器参照附近帧的差值基线。沿用滚动变化基线的思路调节整幅镜头检测强度。此轮阅读源码和文档，未运行 PySceneDetect。 |
| [Video Subtitle Extractor](https://github.com/YaoFANGUK/video-subtitle-extractor/blob/main/README_en.md) | 找到硬字幕区域、识别文字并去重 | 作者项目采用文字位置检测、OCR、去重和带时间的输出。借鉴先缩小候选范围再做 OCR 的流程，并用全画面网格保留任意位置的弹窗与提示词。此轮核对作者文档，未运行 VSE 的模型。 |

实测使用现有 PyAV 18.1.1 的 FFmpeg 滤镜逐帧处理 [测试样片](../galaxy-workbench-v4/tests/fixtures/video-brief-prompt.webm)，读取滤镜输出帧的 PTS。用评测时已知区域做 `crop=400:150:510:290`，同样的 `gt(scene,0.05)` 能选出 0.750 秒和 0.917 秒。这项对照支持区域变化有利于捕获短文字的判断，裁剪坐标来自样片真值。实际功能自动检查各区域，浏览器可见样片在 0.771 秒给出截图，72 帧进入画面扫描，4 个候选进入 OCR。

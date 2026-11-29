# 2026-11-29 视频 OCR 与表格复核

## 查询与入口

- Firecrawl 查询「PaddleOCR PP-OCRv5 mobile RapidOCR ONNX Runtime open source OCR text detection recognition boxes Chinese documents」。打开快速部署和框坐标接口，并通过联网搜索补查「PaddleOCR.js browser worker」「PP-OCRv6 Tiny Small」「PP-StructureV3 SLANet table」。[RapidOCR](https://github.com/RapidAI/RapidOCR) · [PaddleOCR.js 浏览器部署](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/inference_deployment/cross_platform/browser.en.md) · [PP-StructureV3](https://github.com/PaddlePaddle/PaddleOCR/blob/main/docs/version3.x/algorithm/PP-StructureV3/PP-StructureV3.en.md)
- PaddleOCR.js 提供逐行文字、识别分数与四边形坐标，可在 Web Worker 里使用本机 ONNX Runtime Web。通过 PaddlePaddle 模型卡核对 Tiny、Small 权重的 Apache-2.0 许可。查看 npm 发布元数据，确定 PaddleOCR.js 0.4.2 的 Worker 已带运行环境代码，匹配 ONNX Runtime Web 1.24.3 的 WASM。[Tiny 模型卡](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_rec) · [Small 模型卡](https://huggingface.co/PaddlePaddle/PP-OCRv6_small_rec) · [ONNX Runtime Web 部署](https://onnxruntime.ai/docs/tutorials/web/deploy.html)
- npm 原仓下载大归档缓慢，改用公开 npm 镜像。按 npm 原仓发布的 SHA-512 核对 SDK 和运行时，再从 PaddlePaddle 官方储存地址获取模型。对实际随附的七个文件做 SHA-256 校验。ONNX Runtime 的许可文本取自 SHA-256 验证过的同版本 PyPI 发行。 [固定资产清单与许可](../galaxy-workbench-v4/vendor/paddleocr/README.md) · [ONNX Runtime 1.24.3 发布](https://pypi.org/project/onnxruntime/1.24.3/)
- 样片为 LongTalk 的 B 站《3分钟教你ChatGPT总结和提取的技巧》。前次作品详情的下载标记为 1。本次在工作台粘贴原链接，预览信息和画面两个请求均返回 200。PyAV 对同一公开视频流在内存独立解码，拿到 480×640 的原帧作为对照。 [B 站原视频](https://www.bilibili.com/video/BV1eN411a7UJ/)

## 同图对照

七张截图覆盖单条摘要、温度对照、示例输出、部门摘要、信息提取、批量指令和片尾表格，使用 Windows Edge 的本机 Worker、单线程 WASM，检测短边参数为 736。计时为各模型实跑这七张截图时，逐帧检测与识别的中位数。

| 模型 | 单帧中位耗时 | 观察 |
| --- | --- | --- |
| PP-OCRv5 Mobile | 5.16 秒 | 片尾 3×12 表齐全。99 秒截图把「提取」识成「提职」 |
| PP-OCRv6 Tiny | 2.04 秒 | 表结构和三十字等要求可读。片尾一格把「毛绒」识成「毛域」 |
| PP-OCRv6 Small | 6.64 秒 | 99 秒原帧的「提取所需」清楚识别。片尾四种商品、三列十二行均可读 |

另用 RapidOCR 3.10.0 与 OpenVINO 2026.4.1 在 CPU 上跑六帧，抽查 75 个文字区域、数值和格子。v5 Mobile 与 v6 Small 均命中 73 项。原生 ONNX Runtime 1.32.0 在本机仅导入即退出并报 0xC0000005，因此原生对照改用 OpenVINO。原生对照和浏览器基准各自采用上游提供的权重及配置。[RapidOCR 模型映射](https://github.com/RapidAI/RapidOCR/blob/v3.10.0/python/rapidocr/default_models.yaml)

## 实现取舍

- 用 Tiny 完成所有候选画面识别，再从不同提示词与可读表格里选取最多八帧用 Small 复核。复核文字与首轮证据有足够重合，且表格行列、格子和对应提示词均保留时，才采用复核文本。
- 通过文字框恢复列、行和空单元格，Markdown 原文随证据保存，预览渲染为表格。两张相邻表、右对齐数字列、裁剪与 VTT 往返用独立测试覆盖。
- 把有来源的不同指令保留在不同草稿卡上。画面编号需要明确动作才可成为 Skill 步骤。Tesseract 继续提供浏览器兼容识别。模型文件在首次读取视频画面时按需加载。

视频字幕、遮挡、字号和画面裁切仍会影响识别。上表是七张同图样本的对照，未计算全片字符准确率。

## 原链接复测

在真实浏览器粘贴样片链接，扫描 4,287 帧，取得 47 组画面文字，并精读 7 个画面。输出 5 项可审阅的 Prompt 和 69 段带时间点的转录。片尾恢复 3 列、12 行，36 个数据格均有文字。原识别中的编号乱码未生成 Skill。本机从打开页面到预览耗时约 194 秒。

独立解码对照九张浏览器证据截图，原帧 PTS 与对应预览时间差 16–25 毫秒。02:03.530 的四条评价占位均读出，细横线仍需对照截图。02:08.429 保留实际写出的分隔规则、30 字限制及三列输出规格。工作区停在确认前。

本机完成 174 项自动化测试和版本、许可证、模型散列校验。[原教程](https://www.bilibili.com/video/BV1eN411a7UJ/)

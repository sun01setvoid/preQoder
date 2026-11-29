# 2026-11-29 视频画面识别查证

## 来源与取舍

- Firecrawl 打开了 MDN `CanvasRenderingContext2D.drawImage`，核对 Canvas 可以读取已解码的视频帧。Firecrawl 打开 Tesseract.js GitHub 文档页时返回站点错误，改用联网工具读取原始仓库文档。文档涵盖创建多语言 worker、识别图像、接收进度与结束 worker。 [MDN Canvas](https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/drawImage) · [Tesseract.js 原始文档](https://raw.githubusercontent.com/naptha/tesseract.js/master/docs/examples.md)
- 用联网工具在 WHATWG HTML 标准中查找 `decoded enough data to play back that position`、`frame at the current playback position`，确认浏览器完成定位后可从当前播放位置绘制帧。采用 `seeked` 和实际可读帧状态，现有离线中英文 OCR 每次扫描只启动一个 worker。 [视频定位](https://html.spec.whatwg.org/multipage/media.html#seeking) · [Canvas 绘制](https://html.spec.whatwg.org/multipage/canvas.html#drawing-images-to-the-canvas)

## 实测

- B 站客服《字幕功能操作指南》在作品详情中明确允许下载。通过 preQoder 本机服务读取该分 P 的公开播放器清单，`qn=64`、`fnval=16` 返回 AVC1 480p 与 360p。画面请求返回 1,756,416 字节的 MP4。独立 Edge 测试解码为 853×480，显示时长 314.612 秒，并在第 42 秒读到非空 Canvas 像素。首次沙盒内 Edge 启动失败，改用独立临时浏览器配置完成本机验证。 [B 站样片](https://www.bilibili.com/video/av732569924/)
- 真实工作台用同一链接生成音轨转录和画面 OCR 预览。抽查 18 帧，取得 18 组识别文字。点击 `00:03:42.038` 后可见截图和识别出来的「第二步」。预览时演示库资产数保持在 50。
- 两条抖音公开样片在游客状态未提供可使用的下载许可。画面请求均返回 422，未读取到媒体，界面可选择已有本机视频。 [样片一](https://www.douyin.com/video/7470752747139222793) · [样片二](https://www.douyin.com/video/7680062474536683880)
- 仓库内 `video-screen-prompt.webm` 为自制 3 秒 WebM 测试素材，含 0 条音轨，1 秒后才出现两行 Prompt。Windows Edge 执行真实 OCR 后，两行原文进入可编辑预览，保存后刷新可回到对应截图，也可回查同一素材的开场截图。指定帧与其他不同 Prompt 的优先级、显式下载权限、大小上限均另有回归用例。

自动抽帧无法覆盖连续视频里的每一帧，因此提供指定秒数作为补查入口。测试仅核对上述画面及文字，未估计全片识别率。公开媒体只在本机服务和浏览器内存中获取，原视频未入库或随提交上传。

第一次 GitHub Actions 中，视频 OCR 用例通过，目录图标用例在点击保存后立即读取旧的霜蓝图标。用本机 Edge 的独立测试配置延迟 IndexedDB 提交完成回调复现，表单预览和提交完成后的图标均为冰青。用例现等待已保存的颜色和造型显示，再继续断言和刷新。

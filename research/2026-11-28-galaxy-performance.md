# 银河星图性能对照

日期 2026-11-28。基线提交 `5166efe`，使用 Git 归档只读副本与当前应用代码分别启动独立本机 HTTP 服务。每次导航用新 Playwright 浏览器上下文，在同一 Edge 进程交错跑旧版和新版。GPU 为 NVIDIA RTX 2060 Max-Q，Windows / ANGLE D3D11。

“完整星云”计时从导航开始至 Worker 数据到达。拖动为同一组 14 次实际指针移动，观测窗约 2.3 秒。统计的是 WebGL 场景绘制帧计数，P95 为观测到的绘制间隔第 95 百分位数。窄屏采用同一电脑上的 390×844、DPR 2 模拟。

| 场景 | 完整星云旧 → 新 | 拖动画面旧 → 新 | 拖动帧间隔 P95 旧 → 新 |
| --- | --- | --- | --- |
| 桌面 1440×900，DPR 1，第一次 | 17.47 → 4.53 秒 | 38.1 → 47.6 帧/秒 | 41.1 → 25.2 毫秒 |
| 桌面第二次 | 15.45 → 5.19 秒 | 32.1 → 49.4 帧/秒 | 34.0 → 33.4 毫秒 |
| 窄屏模拟 | 9.50 → 4.78 秒 | 29.1 → 52.4 帧/秒 | 41.6 → 30.7 毫秒 |

桌面两次的均值为 16.46 → 4.86 秒，35.1 → 48.5 帧/秒。同一场景两版都以 387,500 个星点完成桌面启动，窄屏为 120,500。浏览器第一帧也和进程预热有关，两次桌面首个 WebGL 帧分别为 7.11 → 2.72 秒、1.94 → 2.03 秒。结果应按测量范围理解。

首轮诊断在旧版做单变量对照。关闭尘埃后桌面拖动达 53.8 帧/秒，隐藏银河为 56.8 帧/秒。这两个状态用于定位负载。最终仍使用真实体积遮挡。把纹理的原 alpha 写入 R8，桌面传输 14 → 3.5 MiB。计算区间按照量化阈值裁掉必为零的层，着色器跳过空行但保留原采样位置。节点尺寸、标签碰撞和连线坐标一批读，按同一帧修正投影。窄屏在拖动、开场和转场时提高绘制频率。

## 外部查证

2026-11-28 用 Web Search 打开官方技术资料，入口为 WebGL best practices、Avoid large, complex layouts and layout thrashing、Three.js Data3DTexture。

- [MDN WebGL 最佳实践](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) 介绍减少绘制负担、着色器工作量、缓冲区像素与带宽。用实测确认尘埃是瓶颈，优先缩小纹理通道和采样范围。
- [Chrome 团队的布局性能指南](https://web.dev/articles/avoid-large-complex-layouts-and-layout-thrashing) 说明交替布局读写会强制刷新布局。节点集中测量，连线复用已计算的锚点。
- [Three.js Data3DTexture](https://threejs.org/docs/pages/Data3DTexture.html) 核对原始数组与体积尺寸、滤波选项。项目使用锁定的 Three.js 源，保留线性体积采样。

本机原始基准和截图见 `output/performance-20261128/`。Git 归档在 Windows 系统 tar 遇到 Unicode 测试材料路径错误，用 Python tarfile 重新展开应用资源，基准服务器无需测试素材。首次像素对照中，旧版实验室触发 15 秒回退。复测仅在独立旧版页面延长诊断等待时间，两边都需完成全量 Worker 才截取正斜视和侧视画面。

完成全量 Worker 后，1200×606 画布的斜视和侧视各一组 RGB 像素逐一相同。原图及比较结果见输出目录下的 `before-*.png`、`after-*.png` 和 `visual-diff.json`。

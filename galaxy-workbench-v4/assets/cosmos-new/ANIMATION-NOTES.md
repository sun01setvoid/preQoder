# 动效方案备忘（2026-11-28）

按 preQoder 的约束排的：无构建、离线、Three.js 0.187 已本地化、
桌面 387,500 个点、完整加载约 4.9 秒、拖动约 48 fps。

## 先做，0 KB

- CSS 滚动驱动动画：`animation-timeline: view()`，包在
  `@supports (animation-timeline: view())` 里，保留现有
  IntersectionObserver 做降级。做展览章节露出、卡片 stagger、进度条。
- `@property`：给 `--angle`、`--glow` 这类注册类型化自定义属性，
  做浑仪环旋转、金色光晕、进度环填充，不用 JS。
- 同文档 View Transitions：`document.startViewTransition()`，
  做展览 ↔ 图鉴切换、详情面板打开，特性检测 + 减动效时跳过。
  跨文档的先别用，Firefox 还没跟上。

## 再做，0 KB 额外

- Three.js 粒子变形：星系 → 浑仪环 / 器物剪影，shader 里两个位置属性
  + `uMorph` 插值，别在 CPU 上每帧改 38 万个点。
- 注意：`MeshSurfaceSampler` 不在现有 `vendor/three/` 里（只有 core），
  用的话要从 Three.js r187 单独 vendor 那一个 addon 文件，版本对齐。
- 相机飞入自己手写 tween 就够了：`THREE.Clock` + 缓动函数，
  插值 `camera.position` / `controls.target`，约 20 行。

## 想加 JS 引擎，先试 Anime.js v4

- Anime.js 4.5.0，MIT，0 依赖，按需导入约 10–15 KB gzip。
  v4.5 有 Three.js 适配器，正好做相机飞入和图鉴 60° 旋转的缓动。
  先只用在这两个地方，测了再扩大。CSS 仍负责简单露出。
- Lottie 只在有现成 After Effects 素材时才用：`lottie_light`
  懒加载，做 PDF 解析 / OCR 加载、空状态、成功打勾。没有 AE 素材就别加。

## 先别加

- GSAP + ScrollTrigger（约 45 KB gzip）：现在 CSS 已经能做露出，
  只有以后要做“固定章节 + 滚动 scrub / 画路线”时才值得。
  而且 GSAP 不是 MIT，是 GreenSock 免费许可，vendor 要留许可文件。
- Motion：体积小但 ESM 依赖多，不好塞进无构建 vendor 模式。

# 星仪天枢调研记录

日期 2026-11-28。用户定稿的剪影、材质与动效要求为实现依据。

| 查证入口 | 实际观察 | 采用的设计 |
| --- | --- | --- |
| [故宫博物院银镀金浑天仪](https://www.dpm.org.cn/collection/clock/234566.html) | 藏品说明给出由外到内的三层环架，并区分子午、赤道等环及可转动的内层。 | 以不同倾角和环数表达目录深度，近景增加刻度与独立轴向运动。 |
| [大英博物馆浑天仪](https://www.britishmuseum.org/collection/object/H_1855-1201-221) | 原目录描述镀金黄铜、固定地平环、可转动的环系和中央球体。 | 使用暗装甲、金属倒角和连续圆环，中心晶核从不同角度均具备厚度。 |
| [大都会博物馆星盘](https://www.metmuseum.org/art/collection/search/444408) | 原目录列明黄铜、穿孔、錾刻、银嵌等工艺。 | 在刻针尾羽和晶匣留出可穿视空间，小尺寸省去细纹。 |
| [hellohello 工作室](https://www.hellohello.is/) | 首页按作品主题组织内容，有独立标题与项目封面。抓取只核对页面结构，未验证现场动效。 | 以英文大标题、中文说明和非等宽图像编排章节。 |
| [Codrops 原作者演示说明](https://tympanus.net/codrops/2026/03/11/svg-mask-transitions-on-scroll-with-gsap-and-scrolltrigger/) | 示例用遮罩的细条和单元分时展开图像；查看文章、代码和示例说明。 | 采用标题裁切露出、卡片间时差、图片区遮罩三段顺序。 |
| [Three.js MeshSurfaceSampler 原始实现](https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/jsm/math/MeshSurfaceSampler.js) | 使用三角面积的累积分布择面，再在面内采样。 | 在模型不同材质的三角面抽取粒子；粒子跟随同一转轴，接近表面时接受实体深度遮挡。 |
| [GSAP ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/) · [MDN IntersectionObserver](https://developer.mozilla.org/en-US/docs/Web/API/Intersection_Observer_API) | 核对进入视口触发与一次触发的用法。 | 章节进入后播放一次。用 IntersectionObserver 和 CSS 编排，复用项目已有的本地静态结构。 |
| [Instrument Serif 字体源](https://github.com/google/fonts/tree/main/ofl/instrumentserif) | 从原源取得 70,012 字节字体和 SIL OFL 1.1 文本。 | 展览和图鉴的英文标题本地载入，字体与许可随站点。 |

查询使用 Firecrawl search / scrape 与 Web Search。检索词包括 `three.js points MeshSurfaceSampler`、`GSAP ScrollTrigger Reveal Animations stagger mask examples`、`British Museum armillary sphere rings openwork`、`site:dpm.org.cn 浑仪 赤道 环`。Firecrawl 对 Three.js 和 GSAP 的定向查询未读出内容，改为直读 Three.js 源文件与 GSAP 官方文档。未用网上图片代替应用自行渲染的三维图标。

原型验证过两种显示：纯点云在近景可以看见采样轮廓，在小节点上体积对比不足；实体与表面粒子叠合保留实体遮挡和几何剪影。工作台采用叠合，图鉴提供两层分别观察。滚动触发初样中，对被自身裁切的卡片观测不到有效交集。改为观测卡片框，裁切它的图片和图注，实测进入后可加载图片和打开任务路线。

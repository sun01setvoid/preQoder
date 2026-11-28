# cosmos-new — 新增星系素材（2026-11-28）

把这个文件夹整个放进仓库的 `galaxy-workbench-v4/assets/` 下面，
即 `galaxy-workbench-v4/assets/cosmos-new/`，然后在 `assets/cosmos/CREDITS.md`
里补上下面 CREDITS.md 的署名行。改完资产后按项目规矩跑 `npm run refresh`。

## 三张图

| 文件 | 内容 | 尺寸 | 大小 | 建议用途 |
|---|---|---|---|---|
| `m51-whirlpool.jpg` | M51 旋涡星系，Hubble ACS 可见光，正面旋臂 + 伴星系 NGC 5195 | 1600×2155 | 655 KB | 展览章节：旋臂结构 / 伴星系相互作用 |
| `ngc1300-barred.jpg` | NGC 1300 棒旋星系，Hubble ACS，2004 年 9 月拍摄 | 1600×913 | 210 KB | 展览章节：棒旋结构 / 银河形态对照（银河很可能也是棒旋） |
| `cartwheel-jwst.jpg` | 车轮星系，JWST NIRCam + MIRI 合成，环状星系 | 1600×1473 | 298 KB | 展览章节：非旋臂形态 / 碰撞环星系 |

三张都已从原图（2.7–30 MB）压到 1600 px 宽，离线本地使用，不走 CDN。
M51 因为是竖构图、细节多，压到 655 KB；另外两张在 300 KB 以内。

## 来源与版权

- M51：NASA/ESA, S. Beckwith (STScI), Hubble Heritage Team。来源
  https://science.nasa.gov/asset/hubble/hubble-acs-visible-image-of-m51/
  2005 年前的 Hubble 素材按 PD-Hubble 处理，仍需署名。
- NGC 1300：NASA, ESA, Hubble Heritage Team (STScI/AURA)。来源
  https://science.nasa.gov/asset/hubble/barred-spiral-galaxy-ngc-1300/
  同样是 2005 年前的 Hubble 素材，PD-Hubble，仍需署名。
- 车轮星系：NASA, ESA, CSA, STScI, Webb ERO Production Team。来源
  https://science.nasa.gov/asset/webb/cartwheel-galaxy-nircam-and-miri-composite-image/
  NASA/JWST 公共领域，仍需署名。

完整署名见同文件夹 `CREDITS.md`。

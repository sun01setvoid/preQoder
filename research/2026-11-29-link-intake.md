# 2026-11-29 链接提取查证

## 查询和来源

查询词包括 `Douyin open platform public video subtitle transcript authorized data API`、`site:douyin.com/video "提示词" "ChatGPT"`、`Bilibili /x/player/v2 subtitle subtitles download rights`、`OpenAI skills SKILL.md` 和 `faster-whisper base model CPU int8`。使用 Firecrawl 的搜索、抓取及 Alexandria 数据源发现，以及联网原页和本机 Node 接口。抖音公开页补用了 Windows 上的 Scrapling 0.5.1 Selector。测试使用游客可读取内容和平台返回的可下载标记。

- [MDN 的 Array.prototype.map() 中文页](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Array/map)经本机接口返回 4,390 字符正文，生成带原文证据的 Prompt 草稿。
- [OpenAI skill-creator 原始 SKILL.md](https://raw.githubusercontent.com/openai/skills/main/skills/.system/skill-creator/SKILL.md)经本机接口返回公开文本。浏览器预览识别到声明名 `skill-creator`，星图仍是 50 项演示资产。
- [B 站《线性代数的本质》第 2 P](https://www.bilibili.com/video/BV1ys411472E/?p=2)与 [B 站《字幕功能操作指南》](https://www.bilibili.com/video/av732569924/)实测能解析作品、分 P 或投稿者。前者的短链 `https://b23.tv/BV1ys411472E?p=2` 也定位到同一 P。两条样片游客字幕接口没有可取的字幕，已核对详情允许下载，播放器接口返回公开音轨。B 站分 P 和时间点跳转另由浏览器回归验证。
- [抖音开放平台视频数据文档](https://open.douyin.com/platform/resource/docs/openapi/data-open-service/video-data/get-basic-data/)列出授权要求。[抖音官方嵌入播放器文档](https://developer.open-douyin.com/docs/resource/zh-CN/dop/develop/openapi/video-management/douyin/iframe-player/get-iframe-by-video)提供播放器入口。公开样片 [7470752747139222793](https://www.douyin.com/video/7470752747139222793) 和 [7680062474536683880](https://www.douyin.com/video/7680062474536683880)经本机接口只返回待补原文。Scrapling 补查移动分享页和公开短链，虽返回 HTTP 200，页面只有导航或脚本外壳，没有对应作品的字幕、简介或可下载标记。官方嵌入页也只返回播放器外壳，普通详情请求触发平台访问限制。没取得可用于本站导入的实际视频内容。
- [Mozilla Readability 源码](https://github.com/mozilla/readability)用于普通网页正文提取。[faster-whisper 源码](https://github.com/SYSTRAN/faster-whisper)与 [Systran 多语 base 模型](https://huggingface.co/Systran/faster-whisper-base)用于本机音轨识别。转录模块输出时间段，服务转换为 VTT。

Firecrawl Alexandria 查到 B 站视频详情与流信息入口，本轮未取得可验证的抖音或 B 站字幕。于是页面和平台读取由本机服务执行，字幕缺失时只对明确允许下载的公开音轨启用本机转录。草稿来源保留为网页正文、公开字幕、音轨转录或简介，缺少正文则保留来源待补。识别预览与保存通过独立动作触发。

## 视频转录实测

第一次 Windows 实机测试读取到《字幕功能操作指南》的 2,582,581 字节公开音轨。较新 CTranslate2 在模型加载时崩溃，随后本机可选 Silero VAD 的运行库也出现原生出错。固定 [CTranslate2 4.6.0](https://pypi.org/project/ctranslate2/4.6.0/)，改用 Whisper 自带的无语音判断后，同一链接通过本机 API 转录成功，经接口返回 60 段 VTT，耗时约 30 秒，形成 Prompt 和 Skill 两项识别预览。转录为自动识别，开场存在专有名词的同音误识。媒体在内存和本机工作进程中处理，未写入工作区或提交到仓库。

本机 Python 虚拟环境和已核对哈希的模型共约 450 MiB，放在忽略的 `output/link-transcription`。仓库含依赖说明和代码。单元测试使用公开样例的脱机响应验证 B 站和抖音字幕、下载许可与访问限制。浏览器测试验证预览保持 50 项演示资产、只提交勾选项、已保存短链与分 P 时间点可回查。

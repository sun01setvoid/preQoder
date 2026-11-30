# 2026-11-30 展示站与隐私验收

## 来源与决定

- 联网查证「HTML input webkitdirectory relativePath」「GitHub Pages custom workflow static hosting」「Cloudflare Workers static asset limits」。目录选择器给页面相对于选中目录的路径，可在浏览器读取正文。新版桌面浏览器覆盖情况见目录选择器文档。初版 Sites 采用静态包与私有访问，完整公开来源读取沿用独立 Node 服务。[目录选择器](https://developer.mozilla.org/en-US/docs/Web/API/HTMLInputElement/webkitdirectory) · [相对路径](https://developer.mozilla.org/en-US/docs/Web/API/File/webkitRelativePath) · [静态资源](https://developers.cloudflare.com/workers/static-assets/) · [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- 通过 Git 检查工作台旧内置库，发现项目已有包含作者本机相对路径和描述的元数据。面向部署的两个构建包都以新编写的 17 个示例代替。资料夹、临时目录和环境文件在静态文件清单之外。构建检验来源路径、文件类型、内容版本和多种常见凭证格式。
- 静态包只接收资源读取。演示提取调用同站的样本文档。Node 包可受当前 HTTPS 源约束读取外部公开链接，并拦截常见凭证参数。访客本机素材与持久化由浏览器处理。

## 一致性与请求实测

- Edge 两个新浏览器配置各自从不同中文路径读入 `SKILL.md`。验证名称、正文、参考清单、收藏、刷新、备份、路线和确认加入星图。验证 PDF、图片 OCR、本机 WebM OCR 与画面预览。浏览器记录 181 和 155 个 HTTP 资源请求，异源请求、带正文的非读取请求、测试标记外传均为 0。
- Firefox 两个新浏览器配置重复 Skill 导入、Prompt 包、收藏、路线、备份和示例预览。记录 129 和 127 个 HTTP 资源请求，异源请求、带正文的非读取请求、测试标记外传均为 0。第二访客的 IndexedDB 中没有第一访客的 Skill。
- 发布构建为 371 个文件，100,979,739 字节。第一次查验曾把第三方 WASM 的嵌入 Base64 子串识别成凭证。以独立凭证边界复核后通过。最初浏览器验收把 Markdown 标题当作 YAML 标题，并把模糊搜索产生的其它结果当作第一访客的条目。修正测试后以具体资产和 IndexedDB 都核验。
- 本机首轮完整测试 179 项通过。跨机器复核由仓库动作触发 Linux Chromium 和 macOS WebKit 的独立访客目录导入测试。构建脚本、测试脚本和部署操作记录见 [部署与数据边界](../docs/deployment.md)。

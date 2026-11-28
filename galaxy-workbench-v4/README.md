# 银河永恒工作台

项目入口、截图和运行方法见上一级 [README](../README.md)。

在仓库根目录运行 `npm start`，打开 http://127.0.0.1:18767/ 。展示入口为 http://127.0.0.1:18767/?view=galaxy 。保留的 Python 入口为 `python galaxy-workbench-v4/serve.py`。

工作台由原生 ES modules 与随附的 Three.js、PDF.js、OCR 组件构成。三维粒子、图标、目录索引、任务选配和素材审阅均在本机浏览器运行。数据保存在当前浏览器的 IndexedDB，原始目录通过用户选择后读取。

使用方法见 [使用说明](../docs/usage.md)，组件来源见 [第三方清单](../docs/THIRD_PARTY.md)，验证见 [验收记录](../docs/validation.md)。

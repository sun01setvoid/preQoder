# PaddleOCR.js 视频画面识别

本目录通过同源 HTTP 提供按需加载的浏览器 Worker 和模型。应用使用 PaddleOCR.js 0.4.2 发布包预构建的 Worker，ONNX Runtime Web 1.24.3 的 JSEP JavaScript 与 WebAssembly，以及 PaddleOCR 官方 PP-OCRv6 Tiny 和 Small 检测与识别模型。

- [PaddleOCR.js 源码与许可证](https://github.com/PaddlePaddle/PaddleOCR/tree/e5046169b225bcdfbe25d45b4e809ff0f1a69c2c/paddleocr-js)
- [PaddleOCR.js 0.4.2 npm 发布包](https://registry.npmjs.org/@paddleocr/paddleocr-js/-/paddleocr-js-0.4.2.tgz)，Worker 原文件位于 package/dist/assets/worker-entry-C9UNuyOJ.js
- [ONNX Runtime Web 1.24.3 npm 发布包](https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.24.3.tgz)，JSEP 文件位于 package/dist
- [PaddleOCR.js 模型资产清单](https://github.com/PaddlePaddle/PaddleOCR/tree/e5046169b225bcdfbe25d45b4e809ff0f1a69c2c/paddleocr-js/packages/core/src)，四个 ONNX TAR 文件来自源码清单的 PaddlePaddle 模型存储地址
- Worker 发布包包含 [OpenCV.js](https://github.com/TechStark/opencv-js)、[Clipper](https://github.com/junmer/clipper-lib) 和 [JS-YAML](https://github.com/nodeca/js-yaml)。对应许可证在本目录。ONNX Runtime 主程序许可证及第三方许可附录提取自 [1.24.3 上游发行](https://pypi.org/project/onnxruntime/1.24.3/)

发布包和模型文件保留上游字节。用本目录 SHA256SUMS 可以校验工作线程、模型和 WASM。运行 npm run check 时会执行同样的校验。

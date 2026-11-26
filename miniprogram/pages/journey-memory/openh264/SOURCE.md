# OpenH264 首帧兼容解码器

微信基础库支持时优先使用系统 VideoDecoder。桌面开发者工具与缺少原生解码器的环境，使用包内的 OpenH264 解码 H.264 MP4 的首个 IDR 画面。兼容路径支持 avc1/avc3 的普通 MP4 与 8 位 YUV420。旋转按轨道矩阵应用。源文件留在设备内。遇到不支持的编码、损坏容器或无可读首帧时，界面仍可载入原视频。

- C/C++ 核心为 [Cisco OpenH264](https://github.com/cisco/openh264)，运行时返回版本 2.7.0。
- WebAssembly 构建及 C 接口来自 [Enaium/openh264-kmp 的发布提交](https://github.com/Enaium/openh264-kmp/tree/7bd9b8bd48a541d60a967d65ea44e961a2d6e0f2)。
- 发布包为 [@enaium/openh264-kmp 1.0.1-fixed.2.7.0](https://registry.npmjs.org/@enaium/openh264-kmp/-/openh264-kmp-1.0.1-fixed.2.7.0.tgz)，NPM gitHead 为 7bd9b8bd48a541d60a967d65ea44e961a2d6e0f2。
- 使用包内原始许可 BSD 2-Clause。完整版权声明见同目录 LICENSE.txt。
- 原 npm 压缩包完整性为 sha512-ozCjLcVFW0NRmPQOW+E/K6rMgmICEPo+YD6X87CtQ6udc3MvQpZwksXuxqz/6gW01eGa4SJg8parxRX3JE5AVQ==。
- 原文件 package/openh264_wasm.wasm 为 374852 字节，SHA-256 为 0134e4918f01399cbc1fe88acd522692ae70da391869e4512b81c2506d201d66。
- 安装包中 decoder.wasm.br 为 101836 字节，SHA-256 为 598687ecd443929e3e343743217f1608a0a7b950e8f4a65212519a70a0e2c160。

## 复现

下载并校对上述公开 npm 压缩包，然后解开 package/openh264_wasm.wasm。用 Node.js 的 zlib.brotliCompressSync 对整个 wasm 文件做标准 Brotli 压缩，文件名为 decoder.wasm.br。用 zlib.brotliDecompressSync 解压交付文件后，校验其 SHA-256 等于上述原 wasm SHA-256。应用使用 WXWebAssembly.instantiate 本地加载。

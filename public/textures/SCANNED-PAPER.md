# 游心纸张材质来源

纸面使用真实素材的裁切、尺寸优化与色调归一化。文字保持可选中、可编辑的真实文字；没有烘焙进图片。

## 纸纤维

- 作者：Kiwihug。
- 原图：https://unsplash.com/photos/plain-beige-cardboard-or-recycled-paper-texture-qv05FvdE26k
- 页面注明设备：EPSON Perfection 3200，发布于 2021-03-22。
- 授权：https://unsplash.com/license （2026-11-07 核验）。允许应用中使用和修改，不作为独立图库或素材包售卖。
- 应用文件：`paper-scan-grain.jpg`，灰度、亮度归一化及缩放后的纸张扫描。

## 撕边、压痕与胶带

- 来源：ambientCG / Lennart Demes，CardboardSet001。
- 原图与技术说明：https://ambientcg.com/view?id=CardboardSet001
- 制作方式：Surface Photogrammetry；下载 4K-JPG 版本的 Color 和 Opacity。
- 授权：CC0 1.0，https://docs.ambientcg.com/license/ （2026-11-07 核验）。
- 应用文件：`paper-scan-handled.jpg`（纸材表层压痕）、`paper-scan-edge-fresh.png` / `paper-scan-edge-worn.png`（实拍撕边透明轮廓）、`tape-scan.png`（实拍胶带裁片，色调处理）。

以上为摄影/扫描素材的应用合成，不宣称整张便签是未经处理的单次扫描。淡黄/藏青为应用配色；泛黄程度及新旧材料选择来自记录时间。缺失时间不伪造纸龄。原始下载保存在开发目录 `work/paper-scan-source`，不包含进客户端。

复现加工：`node scripts/prepare-scanned-paper.mjs`。小程序内联样式由 `scripts/sync-scanned-paper.mjs` 生成。

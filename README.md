# 游心 ROAMIND

**2.0.2 演示入口**　双击「演示游心.cmd」直接打开跟团摄影和顶部分类。安装包、小程序包、视频与现场操作路线见 [演示指南](deliverables/2.0.2-演示指南.md)。[Android 市场构建](docs/ANDROID-DISTRIBUTION.md) 与本机演示构建各有独立分发配置。

愿每一程都值得被记得。这个仓库包含原生微信小程序、原生 Android、Web/H5、统一业务后端与地脉运营工作台。

## 打开本地应用

Windows 可双击 `启动游心.cmd` 打开本机游心。用完双击 `停止游心.cmd`。自选端口和局域网参数见下文。
在 Windows 工程目录运行 `.\启动游心.ps1`，然后打开 http://127.0.0.1:4317/ 。使用 Node 24.22 或更新版本也可以直接运行 `node scripts/start-local.mjs`。初次使用无需购买、定位或模型凭据。独立账号入口在 /companion.html ，运营入口在 /ops/ 。本机回环模式附带用于测试的角色切换；通过局域网访问请使用 `.\启动游心.ps1 -Lan -Port 4319`。

记录页面保留旧版纸张手账和浮动导航。左侧胶囊内依次为回忆、跟团、游心服务；右侧独立圆钮打开记录。展开后左侧变为输入与发送，右侧圆钮关闭记录。AI 从页头进入。

## 工程入口
|使用场景|入口|
|---|---|
|本地部署、环境与演示数据|[本地部署](docs/LOCAL-DEPLOY.md)|
|微信开发者工具导入|[微信说明](docs/WECHAT.md)|
|Android 构建|[本地构建脚本](android/build-local.ps1)|
|账号、隐私、迁移、交易|[架构](ARCHITECTURE.md) · [数据库字典](docs/DATABASE.md) · [API](docs/API.md)|
|项目方、供应商与内容运营|[工作台](operations/README.md)|
|游心的人格、检索和模型设置|[旅行伙伴](docs/COMPANION.md)|
|历史依据、逐项验收和边界|[审计](LEGACY_AUDIT.md) · [需求矩阵](REQUIREMENTS_MATRIX.md) · [验收](ACCEPTANCE.md)|
|构建产物及证据|[本地交付目录](deliverables/) · [进展](PROGRESS.md)|

`node --test tests/*.test.mjs operations/tests/*.test.mjs` 运行主回归。浏览器、原生编译、模拟器、恢复演练及外部供应商需要分别验收。工程内的历史 docs/next-stage 记录保留当时背景，本次执行以根目录验收记录为准。


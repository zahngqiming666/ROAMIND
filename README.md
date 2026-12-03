# 游心 ROAMIND

**手机审稿入口**　Windows 双击 [启动手机审稿.cmd](启动手机审稿.cmd) 进入「定制全程」，可切换手账、行程和分享接收方。[手机审稿图与可读性实测](deliverables/mobile-review/)

在仓库根目录运行 `npm run review:mobile` 会构建并启动手机审稿服务，终端会显示实际访问地址。默认使用 43862 端口，该端口有其他版本运行时会选择空闲端口。要指定端口，可运行 `npm run review:mobile -- --port 43910`。本机审稿数据保存在 `work/mobile-review/review.sqlite`，在运行服务的终端按 Ctrl+C 可停止。

**2.0.4 演示入口**　双击「演示游心.cmd」。在「我的手账」打开或新建一本，从时间线进入片刻。运营人员可在地脉工作台预览项目、编辑线路及核对班期。[内页实录、入口与验收](deliverables/2.0.4-内页演示与验收.md)。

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


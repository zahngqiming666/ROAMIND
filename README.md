# 游心 · 第二阶段应用交付

这是基于V1.5.1的增量工程：独立私人记录与旅程、媒体、离线、协作、授权分享、服务、计划复制、回忆与导出。原DIY、按需服务、跟团、报价、支付退款、售后和供应商业务保留。

前台按应用程序组织：内容墙、紧密纸张磁贴、真实内容缩放画布、全屏详情、返回读位、底部记录抽屉和悬浮导航。颜色直接取样用户指定Portugal 2022作品，纸面使用本地OFL中文手写字库，随真实年代渐旧；效果不改写记录。Web与原生微信小程序共用业务和权限。

当前源码已在 2026-11-07 同步为腾讯云新版只读界面预览（`youxin-20261107T004750Z`），使用全新隔离示例数据。完整后端仍在本地；这次不是生产业务上线，其他历史 Sites 预览不代表当前版本。

## 腾讯云访问与二维码

Windows 双击根目录 `一键远程连接.cmd`，直接打开原有腾讯云 CloudBase 入口。`远程连接/打开远程连接.html`、`手机扫码连接.png`、`一键打开游心.url` 和 `访问地址.txt` 均指向同一个腾讯云地址：

https://panicky-wallaby-d6f786j7496ab30a-1258823183.tcloudbaseapp.com/#home

**版本边界：腾讯云已更新当前 UI 和只读预览适配；真实登录、云端记录保存、预约与付款后端尚未部署。** 180 个文件上传校验通过，原域名首页与发布包哈希一致，认证与管理入口保持原样。访问这个托管入口不依赖本机开机；首次访问如出现腾讯云测试域名提示，按服务商页面提示继续。发布与验证记录见 [腾讯云当前版本](docs/journal/TENCENT-CURRENT-RELEASE.md)。

运行 `node scripts/write-tencent-entry.mjs` 可重新生成交付入口。此前的 Cloudflare 临时连接已停用，相关脚本不再是默认访问方式；`停止远程连接.cmd` 仅用于关闭残留的旧临时通道，不会关闭腾讯云站点。

## 本地运行

需要Node.js 24.22或更高Node 24版本。统一API与本地应用无需第三方依赖：

```powershell
node server/local.mjs
```

打开 `http://127.0.0.1:4317`。数据库首次自动迁移至 `work/youxin.sqlite`，私有对象位于 `work/private-files`。默认空档案，不注入虚假旅程。账户头像菜单中的“本地测试身份”仅用于回环开发；生产没有该身份切换。

## 验证与构建

```powershell
npm ci
npm test
npm run build
node scripts/generate-api-docs.mjs
node scripts/verify-paired-restore.mjs
node scripts/verify-native.mjs
```

最后一项需要安装微信开发者工具，或用WECHAT_COMPILER_DIR指向其编译器。浏览器脚本需Playwright和Chrome，测试使用隔离库；包含录屏的脚本需Playwright ffmpeg。运行与验收细节见 [第二阶段进度](docs/next-stage/PROGRESS.md) 和 [验收矩阵](docs/next-stage/ACCEPTANCE.md)。

## 工程与数据

- `web/`：应用交互、媒体/离线引擎、Memory与纸张表现。
- `miniprogram/`：原生小程序页面、组件、权限与离线控制器。
- `server/`：共用API、身份/事务、记录/媒体/分享/复制/回忆及原交易系统。
- `db/`、`drizzle/`：131个实体模型、16个累计迁移；追加0009–0015，保留原迁移。
- `public/`：本地字体、样式、许可与原有摄影；用户参考作品图片不进入产品资源。
- `docs/next-stage/`：逐批实现、审查、编译、测试、设计与恢复证据。

[API](docs/API.md) · [数据与隐私](docs/next-stage/API-DATA-PRIVACY.md) · [部署](docs/DEPLOYMENT.md) · [备份与恢复](docs/OPERATIONS.md) · [外部接入](docs/INTEGRATIONS.md)

微信API v3支付与退款适配已实现，真实商户未联调。真实微信登录、模板/短信推送、外部地脉和模型服务仍需配置与实际联调；Memory当前使用来源可核对的确定性整理。WXML/WXSS实际编译通过不等于微信真机验收。当前touristappid被已登录开发者工具拒绝打开，必须换成用户自己有效的AppID才能继续该项验证。

数据默认私密，运营管理员没有私人档案旁路。数据库备份不包含附件，须停止相关写入/GC/调度后配对备份数据库和完整对象目录。真实部署前遵照上述部署和运维说明逐项核验。

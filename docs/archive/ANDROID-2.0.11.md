> 历史归档：下文保留 2.0.11 及 2.0.4 当时的入口、构建和验收说明。当前版本请使用 [Android 构建与入口说明](../../android/README.md)。这些历史验证不代表当前版本的验证结果。

# 游心 Android

## 2.0.11-demo 当前入口与构建

当前演示版为 `2.0.11-demo`，`versionCode 20011`，包名 `cn.roamind.journal`，最低 Android 8（API 26），目标 API 36。安装后桌面入口为 `ClientActivity`，展示 `android/stage-client.mjs` 生成的共享手机界面；系统文件、媒体保存和分享由 Android 桥接处理。源码中的旧 `MainActivity` 保留兼容逻辑。

底部导航为「回忆 / 在地行家 / 精选路线」。回忆顶部依次为「行程 / 手账 / 片刻」。游心 Logo 是侧栏开关。长按片刻可编辑标题与附文、查看批注和备注、移动所属行程、删除、保存原始素材和单独分享。删除需再次确认。录音仅由卡片左侧播放按钮启动。照片和视频在 Android 10 及以后保存到系统媒体库的「游心」目录；录音通过系统文件选择器保存。Android 8 / 9 的媒体保存也使用系统文件选择器。

文字分享会生成品牌卡，长文分为多张卡保留全文；随附媒体按当前片刻一起准备。分享不附带其他片刻、批注和私人备注。单个导出原文件的上限为 256 MB；系统分享的最终接收能力由接收应用决定。

游心 AI 使用独立滚动对话区、左右气泡与固定输入区，支持停止、失败重试及回到最新。未连接模型时，预置故事会明确标注。模型设置、记忆授权、历史来源和采用行程等已有入口保留。真实模型回复仍需要用户配置有效的服务连接或个人模型。

编辑片刻、手账资料和书页时，保存会保留当前表单与滚动位置。新记录保存后由用户选择「继续记录」或「查看片刻」。服务需求提交保留原表单并显示回执，失败保留输入；迟到的响应不会重新打开已离开的页面。加载指示仅用于实际等待，页面转场、面板尺寸变化和返回使用统一短过渡；系统启用减少动态效果时关闭这些动画。

当前访客界面以本机 WebView 的 localStorage / IndexedDB 保存记录与素材，并保留旧原生资料迁移入口。请通过设置导出完整 `.roamind` 备份。新机器生成的测试签名可能与旧 APK 不同；安装提示签名冲突时，先从旧版导出备份，确认备份文件存在，再决定是否卸载。卸载会删除未导出的本机数据。

### 标准 Gradle 构建

需要 Node.js、JDK 17 或更新版本、Android SDK Platform 36、Build Tools 36.0.0、Gradle 8.11.1。模块使用 Android Gradle Plugin 8.9.2。设置好 `JAVA_HOME` 与 `ANDROID_HOME` 后，在仓库根目录运行：

```bash
gradle -p android :app:assembleDebug
```

产物为 `android/app/build/outputs/apk/debug/app-debug.apk`。debug 默认包含演示内容，版本显示 `2.0.11-demo`；设置 `-ProamindShowDemoContent=false` 会关闭演示内容并使用 `-dev` 后缀。本次交付使用标准 Gradle debug 包，当前微调见 [2.0.11 验收记录](../DEMO-2.0.11.md)，基础版验收范围见 [2.0.8 演示版验收记录](../DEMO-2.0.8.md)。

### 独立 SDK 构建

Linux 可直接调用本地 SDK 工具。脚本从 `app/build.gradle` 读取 API、Build Tools 和版本号；测试签名存于指定的构建目录，不进入源码仓库。

```bash
bash android/build-local.sh \
  --sdk /path/to/android-sdk \
  --jdk /path/to/jdk-21 \
  --build-root /path/to/roamind-build
```

默认输出 `deliverables/ROAMIND-2.0.11-demo.apk`。该脚本执行资源编译、Java 编译、D8、zipalign、签名和验签；独立 SDK 流程已在 2.0.8 完整执行成功，本次交付使用上方的 Gradle 流程。Windows 继续使用下方的 `build-local.ps1`，版本号已同步到 2.0.11。

---

## 2.0.4 历史入口与验收资料

以下保留原生旧入口的历史说明和当时的验收链接。当前 2.0.11 APK 的入口与构建方式以上文为准。

2.0.4 的演示安装包为 `deliverables/ROAMIND-2.0.4-rc1.apk`，版本号 20004。已装同包名、同测试签名旧版的设备可覆盖升级。市场 APK 和 AAB 使用 API 36 release 构建。服务源站与正式签名见 [Android 分发说明](../ANDROID-DISTRIBUTION.md)。

应用包名为 `cn.roamind.journal`，最低 Android 8（API 26）。应用主体使用系统 Activity、SQLite、Android Keystore、录音机和播放器。分享预览使用关闭脚本、文件访问和网络请求的 WebView，展示后台已经裁剪的静态 HTML。

## 本版内页与实测

打开私人手账后，片刻按发生日期排列。点照片或一条笔记可查看原始媒体、地点和保存状态。点详情底部的「编辑」可修改正文、地点名称和心情，保存后回到同一片刻。在「游心服务」进入咨询，或通过「我的需求及订单」查看报价、履约与售后。AI 搜索和发送按钮随软键盘上移。

本次使用 Android 14 和 16 模拟器。最终演示 APK、市场 APK 与 AAB 的哈希和资源检查在 [包资源校验](../../deliverables/reports/android-2.0.4-package-assets.json)。[内页回放](../../deliverables/reports/android-2.0.4-interiors.json)覆盖访客手账、编辑、隐私与搜索。[订单回放](../../deliverables/reports/android-2.0.4-orders.json)使用隔离的本地服务端与合成供给。[市场包检查](../../deliverables/reports/android-2.0.4-market.json)使用临时测试签名执行安装验证。

## 安装与使用

1. 从工程的 `deliverables` 目录安装 `ROAMIND-2.0.4-rc1.apk`。这是本地测试签名，首次安装需允许对应文件管理器或浏览器安装应用。
2. 打开后点右下角独立记录按钮。输入文字、选取照片视频、拍摄或录音。输入栏左侧可补地点、心情、同行者、日期与手账名称，右侧箭头保存。空白日期按当前设备时区及时间保存，明确填“未知”则保留不确定性。访客状态无需服务器。
3. 点首页或「手账」右侧的「＋ 新建手账」，填写名称、选封面颜色、点创建。进入手账后点「写第一条记录」。保存即回到这本手账。空册可以离线保留，顶部「手账」可随时重新打开；同名手账分别保存。默认首页是「瞬间」。纸张内容墙保留本机片刻；左侧悬浮胶囊依次进入回忆、跟团、游心服务。页头提供游心伙伴、设置与账号。
4. 启动统一后端后，在「设置 → 连接测试服务器 / 登录」输入地址和账号。可创建独立测试账号。已有访客片刻可从「我的 → 导入本机访客片刻」明确复制到当前账号。不同地址或不同账号拥有各自的本地队列。
5. 模拟器连接开发电脑回环服务可填写 `http://10.0.2.2:4317`。USB 调试下也可使用 `adb reverse tcp:4317 tcp:4317`，再填写 `http://127.0.0.1:4317`。实体手机通过 Wi-Fi 时需填开发电脑的局域网地址，并使用已开启个人账号认证的局域网监听模式。默认仅绑定回环的开发服务不能直接供同网手机访问。
6. 在可信 LAN 测试个人账号时，服务端可设置 `LOCAL_ACCOUNT_ENABLED=true`、`LISTEN_HOST=<电脑局域网IP>` 并使用 `node server/local.mjs --production` 启动，使用单独的测试数据库和文件目录。此启动模式禁用开发身份模拟。账号会话和请求在 HTTP LAN 中没有传输加密；真实用户数据须接入 HTTPS。客户端仅允许对回环或 RFC1918 地址使用明文 HTTP，模型 Key 只接受 HTTPS。
7. 在「问游心」内直接查找片刻可打开真实来源，启用会话授权后可使用已配置的模型。模型密钥通过「我的 → 模型与记忆授权」交给 HTTPS 测试后端保管，设置前须配置后台凭据加密主密钥。界面不回显保存的密钥。

已登录账号可从「游心服务 → 行程、报价与售后」创建或编辑私人日程。计划保存后，点「转为定制咨询」核对要提交的目的地、日期、人数和预算，并另写给顾问的说明。收到报价后，可查看服务费用、有效期和退改条款，明确确认后即出现正式订单。订单详情显示履约进度，取消申请和退款工单分别提交，处理状态可刷新查看。

从「我的 → 管理在线分享 → 组合分享」选择旅程及自己写的片刻。逐条另写公开文案，可以分别隐藏人物和地点，指定要公开的媒体。生成预览后再次核对要公开的内容，随后可以发布和导出；可从在线分享管理中撤销链接。

## 本机构建

需要 JDK 17、Android SDK Platform 34 与 Build Tools 34.0.0。Windows PowerShell 可从工程根目录执行以下命令。BuildRoot 应使用非系统盘上的 ASCII 路径。

```powershell
.\android\build-local.ps1 -Sdk 'C:\devtools\android-sdk' -Jdk 'C:\devtools\jdk-17' -BuildRoot 'E:\ROAMIND\android-local\build-cache'
```

脚本将本项目源码复制至独立 staging 目录，依次运行 aapt2、javac、D8、zipalign 与 apksigner。测试签名存于 BuildRoot，不要将它提交仓库。每次构建使用独立的 build 目录，允许诊断以及人工清理已结束的构建。已安装相同签名 APK 可用 `adb install -r <APK>` 升级。新机器重新生成的签名与原机器不同。卸载将丢失未导出的访客记录。

也可用 Android Studio 打开此目录，使用 Android Gradle Plugin 8.9.2 / Gradle 8.11.1 并构建 app。Gradle 模块的正式变体默认拒绝所有明文连接，测试变体支持局域网 HTTP。本项目验收包由上述本地 SDK 工具脚本生成。

## 演示内容与正式服务

独立演示包和 Gradle debug 默认显示样书。Gradle release 默认关闭样书，并从 APK 和 AAB 的资源清单中排除样书 JSON 与三条演示手记正文。可使用 `SHOW_DEMO_CONTENT=true|false` 覆盖构建默认值，也可给 Gradle 传入 `-ProamindShowDemoContent=false`。原生各入口共用运行开关，覆盖回忆空页、书架、设置及跟团中的示例书。正式模式保留个人手账与有授权的目的地摄影手记。

`android/build-market.ps1` 接受 `-ProductionOrigin https://你的正式域名` 或 `ROAMIND_PRODUCTION_ORIGIN`。市场签名由运营方提供 `ROAMIND_STORE_FILE`、`ROAMIND_STORE_PASSWORD`、`ROAMIND_KEY_ALIAS`、`ROAMIND_KEY_PASSWORD`。带业务身份的上线构建还需完成 HTTPS 后端、账号方式及对外服务的正式参数配置。已交付的市场 APK 和 AAB 待正式签名。演示 APK 使用项目既有的内部测试签名。

## 发布签名

正式发布时，将新版本的 versionCode、versionName 和目标 Android API 要求同步到 app/build.gradle，使用独立的正式签名或应用商店上传密钥，装配 release 变体。以环境变量或本机密钥管理器提供密钥，将产物经 apksigner verify 验签，再做干净设备安装与既有版本升级测试。测试包的临时签名只能用于内部测试。

## 数据流

- 草稿、个人片刻、服务器版本和不可变操作保存在设备私有 SQLite。保存片刻及写入待办操作处于同一事务，记录提交无需依赖网络。
- 前台恢复连接时先推送，再按游标拉取所有当前有权访问的本人记录。创建和修改沿用业务 API 的幂等键、client_id 和版本条件。冲突保留本机副本供处理。
- 新建含文字和附件的记录先提交文本，再续传原件并绑定。纯媒体记录在本地即时保存，服务器确认分片、SHA-256 和媒体类型后才提交媒体关联。账号访问令牌使用 Android Keystore 加密。原始媒体保留在应用私有目录。
- 分享需联网读取实际服务器来源版本、获得固定预览后明确发布。HTML 导出通过系统文件选择器保存。已发布的链接可在「我的」管理，撤销不影响别人已保存的副本。

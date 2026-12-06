# 游心 Android

## 当前演示版 2.1.7

版本为 `2.1.7-demo`，`versionCode 20107`，包名 `cn.roamind.journal`，最低 Android 10（API 29），目标 API 36。桌面唯一启动入口是 `ClientActivity`，页面由 `android/stage-client.mjs` 组装共享手机界面，Android 桥接负责系统文件、媒体、分享和离线提醒的外部入口。

底部导航为「回忆 / 在地行家 / 精选路线」，回忆顶部为「行程 / 手账 / 片刻」。点击游心 LOGO 打开「我的游心」，其中有账号、免费行程 DIY、游心设置、资料备份、全部设置和侧栏开关。冷启动先显示同色品牌画面，初次可浏览介绍和公开示例；开始保存、编辑或发送时再登录，可取消并继续浏览。游客与已登录资料使用独立 origin，退出不会删除原账号资料。演示身份与真实服务账号分开显示。

顶部游心图标内部直接显示“AI”，点击区域保持 44×44 CSS px；对话标题及回复署名统一为“游心AI”。游心AI可以持续对话、推荐服务与路线卡、生成免费的行程 DIY，预览后保存为待出发行程。已保存方案的后续修改会先显示具体差异，再更新同一行程；生成中可继续输入，停止或断网保留部分回复。实时回答需要有效模型连接，预置演示明确标识。模型与记忆设置有直接入口，读取本人记录和参考城市需要授权。回忆、在地行家和精选路线各自选择位置，只筛选对应栏目。

片刻支持管理、编辑标题与文字、备注、移动、删除、保存原文件和单独分享。录音只由播放键启动。手账支持素材拖动、缩放旋转、页面缩放与预览、九套版式配色装饰，以及保存、存草稿和退出保护。封面表单的名称、日期、地点、封面作为一次修改保存，离开前处理未保存内容。

功能及真实连接边界见 [2.1.0 功能记录](../docs/DEMO-2.1.0.md)、[2.1.1 位置与备份验收](../docs/DEMO-2.1.1.md)、[2.1.2 易用性复查](../docs/DEMO-2.1.2.md)、[2.1.3 对话与全流程复查](../docs/DEMO-2.1.3.md)、[2.1.4 视觉与快捷入口](../docs/DEMO-2.1.4.md) 和 [2.1.5 启动、阅读与行程清单](../docs/DEMO-2.1.5.md)。2.1.6 记录见 [界面与游心回复修正](../docs/DEMO-2.1.6.md)。本轮变更及验证见 [2.1.7 语音输入、返回与品牌图标](../docs/DEMO-2.1.7.md)。这些记录逐版说明实际验证范围；浏览器桥接测试不能代替真机安装、外部应用和真实模型验证。2.1.5 最终 AI 标识包重新执行入口 15 项与游心可用性 10 项，并完成 9 项标识视觉/DOM 核对；此前候选包的 92 项完整页面回归单独保留，没有记为对最终包全部重跑。

手账默认逐页阅读，提供纸页转场、目录与页码，也可从阅读菜单切回连续阅读。记录片刻的定位、手选地点和补充地址属于该片刻，回忆页筛选独立；筛选外的新片刻提供明确的保存提示和恢复入口。

在地行家、精选路线的标签行右侧共用“清单”入口。日期、数量、间夜、待报价与已知参考金额分开核对；同日多班期按独立 ID 保存，已更新或到期的报价须重新确认。当前合并结账只生成本机演示订单，实际收款为 0，不调用支付、不占用名额；正式多商户合并支付仍需对应业务服务与商户配置。

## 构建 Android APK

标准工具链：Node.js 24.22 或更新版本、JDK 17 或更新版本、Android SDK Platform 36、Build Tools 36.0.0、Gradle 8.11.1。模块使用 Android Gradle Plugin 8.9.2。先配置 `JAVA_HOME` 与 `ANDROID_HOME`，再从仓库根目录运行：

```bash
gradle -p android :app:assembleDebug -ProamindShowDemoContent=true
```

产物为 `android/app/build/outputs/apk/debug/app-debug.apk`，版本后缀为 `-demo`。设置 `-ProamindShowDemoContent=false` 则关闭演示内容并使用 `-dev` 后缀。系统 WebView 应保持更新；最低 Android 版本不等于支持所有多年未更新的浏览器内核。当前安装包使用 Gradle debug 构建；实际文件哈希、签名和资源核对写入对应版本验收记录。

### 独立 SDK 构建

Linux 也可运行 SDK 构建脚本。API、Build Tools 和版本从 `app/build.gradle` 读取：

```bash
bash android/build-local.sh \
  --sdk /path/to/android-sdk \
  --jdk /path/to/jdk-21 \
  --build-root /path/to/roamind-build
```

默认输出 `deliverables/ROAMIND-2.1.7-demo.apk`。脚本完成资源编译、Java 编译、D8、zipalign、签名和验签；签名文件保存在指定构建目录。

Windows 使用对应 PowerShell 脚本，路径换为本机 SDK、JDK 和独立构建目录：

```powershell
.\android\build-local.ps1 -Sdk 'C:\devtools\android-sdk' -Jdk 'C:\devtools\jdk-21' -BuildRoot 'E:\ROAMIND\android-local\build-cache'
```

两套独立脚本保留为构建方式，不把历史成功构建算作当前版本已执行；本版执行情况以验收记录为准。当前仓库没有配置 GitHub Actions APK 工作流，本地构建不依赖 GitHub Actions。

## 本机资料、升级与外部服务

共享手机界面的记录与素材存于本机 WebView 的 localStorage / IndexedDB。设置中的「本机资料与备份」可导出完整 `.roamind` 文件，包含书页、关联片刻、原始媒体和录音机偏好。旧原生资料迁移及旧备份格式兼容继续保留；源码里的旧 `MainActivity` 未注册为桌面入口。

同包名、同签名且版本号更高的 APK 可覆盖安装。签名在构建机器上生成，换机器后必须复用既有签名才能覆盖升级。卸载会删除尚未导出的本机资料。

演示登录不需要伪造短信、微信或手机号验证。真正的微信、短信、账号密码登录与手机号绑定需要认证服务；跨设备同行需要服务账号。办了么使用已核验的离线协议并由用户在接收应用确认，也可导出整趟行程的日历文件。服务／路线的小程序链接与公开分享落地页需要部署后台并配置真实地址。具体连接及维护见 [离线提醒说明](../docs/BANLEME-OFFLINE-INTEGRATION.md) 和 [后台维护说明](../docs/OPERATIONS-MAINTENANCE-2.1.0.md)。

## 正式分发

市场构建使用 API 36 release，默认关闭演示样例。正式源站与签名从环境或本机密钥配置提供，参见 [Android 分发说明](../docs/ANDROID-DISTRIBUTION.md)。`android/build-market.ps1` 接受 `-ProductionOrigin` 或 `ROAMIND_PRODUCTION_ORIGIN`；市场签名变量为 `ROAMIND_STORE_FILE`、`ROAMIND_STORE_PASSWORD`、`ROAMIND_KEY_ALIAS`、`ROAMIND_KEY_PASSWORD`。本次交付为内部演示 APK，没有执行生产发布。

## 历史说明

[2.0.11 / 2.0.4 原入口与验收说明](../docs/archive/ANDROID-2.0.11.md) 单独归档，保留旧资料迁移及历史验收依据。当前操作、版本和构建方式以上文为准。

## 语音输入与品牌资源（2.1.7）

当前 `ClientActivity` 通过 `SpeechInput` / `SpeechInputSession` 接入系统 `SpeechRecognizer`。按住说话，松开只转成草稿；上滑或点“取消转写”会丢弃本次识别，保留原输入。首次麦克风授权完成后需重新按住，不自动开始。离开前台、关闭、换账号和页面重载会取消当前识别，迟到结果不能写回新页面。支持设备优先使用本机识别；其他系统服务可能联网，应用已提示。没有可用识别服务时说明原因并保留键盘输入。此能力不是微信小程序录音附件的转写能力。

图标源位于 `design/brand-icons.json` 与 `design/brand-lettering.json`；`scripts/generate-brand-icons.mjs` 输出 SVG、Android VectorDrawable 及 PNG/WebP。已有导出文件随源码保存，正常构建不依赖图标生成器。重生成需安装 `sharp`，或通过 `ROAMIND_SHARP` 指向其包；`--vectors-only` 只生成矢量资源。文字轮廓来自仓库已许可的 Source Han Sans 字体。

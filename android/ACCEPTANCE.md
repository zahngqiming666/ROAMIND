# Android 本地构建与验收记录

## 2.0.3 手账与发行包

`deliverables/ROAMIND-2.0.3-rc1.apk` 是同签名演示安装包，包含本机书架、独立命名手账、选择封面、入册记录及离线同步。升级及账号回传见 [Android 手账实测结果](../deliverables/reports/android-2.0.3-books.json)。市场变体采用 API 36、Gradle 8.11.1 和 AGP 8.9.2。两种分发的默认配置见 [Android 构建说明](README.md)。

## 2.0.1 安装包历史记录

| 项目 | 本次结果 |
|---|---|
| 文件 | `deliverables/ROAMIND-2.0.1-local-test.apk` |
| 大小 | 382,979 字节 |
| SHA-256 | `9612F786609FFC3C032D72664C1ACB55CA32CD64E643CFF6580163B77C675F0D` |
| 包名 / 版本 | cn.roamind.journal / 2.0.1-local（versionCode 20001） |
| 签名 | 本地内部测试 RSA 3072，APK Signature Scheme v2、v3 均通过 |
| 签名证书 SHA-256 | `9e8abf62b5a040a80a230b3840cc9ccf40c57cdfad9c79d57f98c14687c80ac7` |
| 构建 | Windows，Temurin JDK 17.0.21+9，Android SDK Platform 34、Build Tools 34.0.0 |
| JNI / ABI | 原生 Android Java UI 和平台媒体 API；未使用 JNI、NDK 或自带 .so |
| 最低 / 目标 Android | API 26 / API 34 |
| 设备 | 本次新建 roamind-test AVD，Google APIs x86_64，API 34，1080×2340，WHPX |
| 安装及启动 | adb 37.0.1 安装成功，最终包冷启动 Activity 445 ms；该单次数字仅描述本机模拟器 |
| 存储 | AVD 及隔离签名、SDK 构建 staging 在 E 盘。私钥不包含在交付目录中 |

## 已操作验证

以下操作在独立模拟器进行。网络端使用真实的本地 SQLite 业务服务；模型流的增量交付以明确标记的本地模型夹具验证。UI 自动化由 adb 输入、Android UIAutomator XML 及屏幕截取组成，完整用例在 `android/qa/ui-flow.mjs`。

| 路径 | 观察结果 |
|---|---|
| 三枚导航图标＋独立记录按钮 | 进入默认瞬间墙；从独立圆键打开记录抽屉。顶部历史及私密提示、四项媒体操作、底部文字编辑、提交和关闭同时可见。 |
| 飞行模式文本草稿 | 输入未提交文字，强制停止应用，重启后重新打开抽屉，文字完整恢复。 |
| 独立 Moment | 保持飞行模式保存、强制停止并重启；内容墙和详情出现相同文本，状态为“仅保存在此设备”。 |
| 登录、显式导入与去重 | 手机注册独立账号，在账号菜单确认复制访客记录；另以同一账号的 Bearer 登录读数据库 API，比对原文仅返回一条。 |
| 来源检索 | 在手机游心界面输入合成测试词，授权范围内的检索端点返回原始 Moment 来源卡。 |
| 独立 HTML | 手机端从已同步片刻新写公开说明，打开服务器生成的白名单预览，通过 Android 系统文件创建器导出。文件内容含公开说明，不含此次检验的私人原文。 |
| 系统离线打开 | 在飞行模式下打开系统 Downloads，点选已保存的 HTML；系统 HTML Viewer 实际打开。前台包 `com.android.htmlviewer`，无障碍树包含标题、`PublicCaption` 以及离线说明，已留真实截图。 |
| 录音、纯音频上传与播放器 | 确认麦克风授权、实际开始/结束 AAC 录制，无文字保存；打开片刻看到“已同步”，进入原生播放器播放，观察到暂停或播放完成状态。 |
| 模型设置 | 打开个人模型面板。测试 HTTP 地址输入合成 Key 后点击保存，界面留在设置、凭据被清空；应用代码在发请求前拒绝传输。 |
| 模型增量与停止 | 真实 Android 请求本地业务后端。合成供应商经后端转换为 NDJSON。结束消息发出前已观察到第一段，停止有反馈；再次发送后两段合并生成完整回答。 |
| 旅程及业务入口 | 模拟器通过「我的 → 旅程与同行」读取该账号的日常手账；跟团与游心服务页获取当时后台可见资源，空目录如实显示。 |
| 私人日程与咨询 | 通过服务页进入原生日程，创建行程、添加第 1 天的活动和私人备注，保存后重新打开并再次保存。本人计划 API 返回同一活动、备注和递增版本。另写的咨询说明成功提交，咨询记录中无私人日程或备注。 |
| 报价、正式订单与履约 | 用隔离业务后台确认合成供应商容量并发出报价。手机阅读费用与退改条款、明确确认报价。服务端创建一张正式订单，订单详情显示后台随后登记的「准备中」，实际付款记录为零。 |
| 退款工单与取消状态 | 在手机上填写退款说明，后台返回一条归属于同一订单的新工单。另提交取消原因后，手机与数据库 API 同时显示「取消办理中」。没有发生对外收款或退款。 |
| 多片刻组合与字段授权 | 模拟器只列当前账号可发布的片刻，两条均未预选，默认隐藏人物、时间与地点。选两条后分别填写公开文案，启用全局地区/时间，再将第二条的人物与地点隐藏。匿名预览与设置一致，手机撤销链接后同一匿名地址返回 404。独立 HTTP 检查另核对未经授权原文、同行者片刻、指定原图和已失效预览的处理。 |

关键截图位于 `deliverables/screenshots/android-*.png`，`android-offline-html-system.png` 是在系统查看器中打开文件的画面。测试账号和数据均为合成样本。模拟器不存在个人历史数据。

旅行事务专项结果在 `deliverables/reports/android-orders-emulator.json`。对应的六张截图位于 `deliverables/screenshots/android-travel-*.png`。

最终包在同一台 API 34 模拟器顺序运行了三套测试，原有原生流程 18 项、旅行事务 7 项、组合分享 11 项，合计 36 项通过。组合分享的 11 项包含 7 项 HTTP 契约和 4 组设备操作。设备安装文件与交付 APK 哈希一致。总览见 `deliverables/reports/android-final-emulator.json`。组合分享结果见 `deliverables/reports/android-multi-share-emulator.json`，截图见 `deliverables/screenshots/android-multi-share-*.png`。

## 可复现的设备测试

1. 准备已启动的专用 API 34 AVD，名称必须为 `roamind-test`。安装上面的 APK。
2. 从工程根目录设置 `ANDROID_QA_SERIAL` 与 `ANDROID_QA_ADB`。运行 `node android/qa/ui-flow.mjs`，使用 Node 24.22+。该用例会重置专用模拟器中的游心测试数据并操作飞行模式，需要开发电脑 14317 回环端口可用。
3. 用例创建独立测试 SQLite，用 adb reverse 将其转给专用模拟器。模型供应商是测试进程内的合成 SSE 夹具；模型端不会产生公网请求或收费。
4. 安装包可用 SDK 里的 `apksigner verify --verbose --print-certs <APK>` 验证。PowerShell 用 `Get-FileHash <APK> -Algorithm SHA256` 复核文件。
5. 同一台专用 AVD 上运行 `node android/qa/orders-ui.mjs`，开发电脑须开放本机回环 14318。脚本建独立账户和 SQLite，在设备上编辑日程、提交咨询，通过业务后台准备合成报价，再从客户端明确接受报价、查看履约、发起退款工单和申请取消。该用例会清空专用模拟器中的游心测试账号数据。
6. 运行 `node android/qa/multi-share-ui.mjs` 测试组合分享。该用例使用独立回环 14319，核对候选、默认隐藏、逐条字段、公开预览及撤销，也会校验已安装 APK 与交付 APK 的 SHA-256 相同。单独运行 `node android/qa/multi-share-ui.mjs --http-only` 可在端口 14329 核对七项服务端契约。以上设备用例顺序执行。

## 验收边界

- 客户端通过统一接口实现模型提供商、模型名、凭据、连接检测、记忆授权与流式取消。真实 DeepSeek / 通义凭据及服务可达性尚待外部联调；Android 系统查看器已完成离线 HTML 验证。
- 已实现原生 JPEG EXIF 候选确认、设备定位授权、日期/年度/坐标视图、版本冲突处理、语音/图像/视频采集、定向同行及授权 Copy 入口。相机真实传感器、跨时区真机切换、完整多账号同行与 Copy 的设备双端操作、含大媒体的低内存压测未逐项完成设备验收。
- 地点视图显示实有坐标；尚未实现 GPS 连续轨迹采集及离线底图。跟团、在地服务详情及人工取消入口已接入各自订单 API，跨业务全状态组合仍待核对。
- 测试使用内部签名。尚无实物 Android 手机安装结论、正式应用商店签名或生产环境验收。

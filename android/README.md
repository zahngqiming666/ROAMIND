# 游心 Android 3.0

`versionName=3.0`，`versionCode=30000`，最低 Android 10（API29），target/compile API36。App 常规启动入口为 `ClientActivity`；`android/stage-client.mjs` 组装共享 WebView 界面，原生桥接负责文件、媒体、模型、语音与系统分享。桌面快记另由独立透明 `QuickCaptureActivity` 承接，不创建主 WebView。当前工程没有 iOS target。

本轮功能见[项目 README](../README.md)，游游开发规则见 [YOUYOU_AI_DEV_SPEC](../YOUYOU_AI_DEV_SPEC.md)，具体阶段与验证范围见[逐阶段记录](../docs/YOUYOU-PHASES.md)和[3.0 交付记录](../docs/RELEASE-3.0.md)。

## 本地构建 APK

本轮使用独立 Android SDK 构建，**不在 GitHub 上构建**。需要 Node.js、完整 JDK17、Android SDK Platform36、Build Tools36.0.0；不需要 Gradle 下载依赖。

```bash
bash android/build-local.sh \
  --sdk /path/to/android-sdk \
  --jdk /path/to/jdk-17 \
  --build-root /path/to/private-roamind-build \
  --show-demo-content true \
  --output /path/to/ROAMIND-3.0.apk
```

版本及 SDK 要求均读取 `app/build.gradle`。脚本完成资源编译、Java17 编译、D8、素材打包、zipalign、签名与验签，并输出 SHA-256。示例开关控制附带内容，**不再改变用户看到的版本名 3.0**。

本轮 Linux 构建已实际执行；Windows 对应脚本同步读取相同版本与工具链要求，但未在 Windows 主机执行：

```powershell
.\android\build-local.ps1 -Sdk 'C:\devtools\android-sdk' -Jdk 'C:\devtools\jdk-17' -BuildRoot 'E:\private-roamind-build' -Output 'E:\ROAMIND-3.0.apk'
```

仍保留 Gradle 入口 `gradle -p android :app:assembleDebug -ProamindShowDemoContent=true`。本轮交付不依赖这个入口，也不把旧版本 Gradle 记录当作本轮已执行。

### 与旧版共存

找不到旧私钥时，同包名新签名不能覆盖安装。为保留旧版及其本机资料，可构建独立包：

```bash
bash android/build-local.sh \
  --sdk /path/to/android-sdk \
  --jdk /path/to/jdk-17 \
  --build-root /path/to/private-roamind-build \
  --application-id cn.roamind.journal.v3 \
  --label '游心 3.0' \
  --output /path/to/ROAMIND-3.0-coexist.apk
```

两个安装身份使用同一份功能代码。普通包为 `cn.roamind.journal`；共存包为 `cn.roamind.journal.v3`，桌面名称“游心 3.0”，数据空间独立，没有到期锁定。组件 Java 命名空间保持一致，安装包名、媒体 Provider authority 和系统资源查询按实际包身份处理。

已有资料可在旧版「本机资料与备份」导出 `.roamind`，再到共存版导入。此操作由用户主动完成；新包不会删除旧安装或读取其私有目录。卸载前应先导出尚未备份的资料。

### 复用签名

默认本地测试签名保存于指定构建目录的 `roamind-test.p12`，不会进入仓库或 APK。后续版本必须复用同一文件才能覆盖本轮同包名安装。默认别名 `roamind-test`，测试密码 `android`；此配置仅用于内部测试分发。

如有已有签名，可设置 `ROAMIND_STORE_FILE`、`ROAMIND_STORE_PASSWORD`、`ROAMIND_KEY_ALIAS`、`ROAMIND_KEY_PASSWORD` 四个环境变量；脚本以环境变量方式交给签名工具，不把密码写进源码。缺项或文件缺失会失败，不会悄悄生成替代签名。

## 本地资料与游游

书籍、行程、草稿、屏蔽标签与精简对话保存在本机资料域；原始照片/音视频使用 IndexedDB。账号与游客使用不同 WebView origin；退出不删除原账号资料。完整 `.roamind` 备份包含书页、相关片刻与原始媒体，**不包含 Android Keystore 中的 API Key**。

游游的本地调试配置支持 DeepSeek 与 Qwen 两套独立 Key。模型选择与 base URL 可编辑，分别测试与删除。Key 不回传 JS，不保存为表单草稿。当前模型默认值与配置依据见阶段记录；实际可用性仍取决于用户的供应商账号、余额及所选模型。

语音只在系统可用的端侧引擎上识别，结果回填可编辑文字后发送。Android10/11 或缺少端侧识别/语言资源的设备将回到文本输入，可使用输入法自带语音。App 不把录音原文件或音频流发送给大模型。

云备份与后台文字整理分别授权、默认关闭；原始素材先本地保存。同行共享池只包含明确给成员共享的内容。合并购物清单仍为演示交易流程，不实际扣款或占用商家名额。

## 桌面与办了么联动

新建行程保存成功后，可从轻提示进入两步添加：先「今日游心看板」，再「游游片刻快记」。每一步都需要点击并在系统界面确认；未收到可靠回调时只显示未确认，提供长按桌面手动添加的指引。设置里的入口可重新选择桌面行程、添加控件及重试收件。

桌面状态与原生待同步队列同次持久提交，快记包含文字或照片本机引用，不包含上传给模型的音频。JS读取队列后先持久保存，再按ID确认清除；账号切换不会把旧账号记录写给新账号。问路卡使用今日快照，离开时恢复窗口亮度。控件、Provider authority、跨任务快记身份均跟随安装包名，因此独立安装包与普通包互不串用。

「同步关键提醒到办了么」按JS三级规则生成预览，确认后才通过原生 `ACTION_VIEW` 打开 `banleme://import_tasks`。实际 scheme resolver 是支持依据，旧 `bangtask` 接收能力不等于支持本协议。系统日历后备逐条使用 `ACTION_INSERT`，不申请读写日历权限、不批量静默写入。请在接收应用或日历中核对并保存；原生日历提醒提前量仍需在其编辑页核对。

完整字段与接收端幂等约定见 [联动协议](../docs/BANLEME-IMPORT-PROTOCOL.md)，模块验证见 [桌面模块记录](../docs/DESKTOP-MODULES.md)。

## 验证与分发边界

Browser 测试实际执行打包 JS、Canvas、IndexedDB、媒体播放和离线 HTML；原生回调与模型响应使用合成夹具。纯 Java 测试验证生产解析器、任务取消与语音状态机。它们不能代替实体手机麦克风、国产 ROM 内核、微信文件接收器或真实付费模型联调。

正式市场分发仍需正式签名、HTTPS 源站与相应业务配置，参见 [Android 分发说明](../docs/ANDROID-DISTRIBUTION.md)。本轮为本地签名的内部测试 APK，没有执行生产部署。旧记录见 [Android 历史说明](../docs/archive/ANDROID-2.0.11.md)。

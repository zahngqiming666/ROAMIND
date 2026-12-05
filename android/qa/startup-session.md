# 原生启动与访客登录验收

`startup-session.mjs` 编译并运行实际 `ClientAuthState`、`StartupState` 类，使用合成身份、时钟和链接检查启动及登录边界。它不启动 Android，不连接真实账号，也不把 JVM 检查当成真机动画验收。

```sh
JAVA_HOME=/path/to/jdk \
ROAMIND_JSON_JAR=/path/to/json-20240303.jar \
node android/qa/startup-session.mjs --report /tmp/startup-session.json
```

测试所用 `org.json` JAR 的 SHA-256 在脚本内固定，依赖仅用于测试，不进入 APK。前端 `visitor-context.js` 和原生恢复动作的完整白名单必须一致。

## 启动边界

- Android 10 的窗口、日夜主题、WebView 及原生遮罩使用 `#0F1F18`。Android 12 以上系统启动页使用同色背景及现有标志；系统页退出后仍有原生遮罩。
- 首次启动的标志渐显约 520 ms；只有加载完成、原生收到最终握手并得到 `postVisualStateCallback` 后，遮罩才可淡出。启用动画时最少停留 600 ms，随后淡出 180 ms。加载更慢时继续等待实际完成。
- `ValueAnimator.areAnimatorsEnabled()` 为 false 时没有强制动画等待。普通 `onResume()` 不创建新的启动动画。
- `AndroidClient.incomingReady()` 表示分享监听已注册，可以投递真正收到的来访链接；它不会退掉遮罩。目标读者页或明确错误页准备好之后，前端才调用最终 `AndroidClient.ready()`。
- 主文档加载失败、WebView 渲染进程退出、前端 `startupFailed()` 或前台 15 秒看门狗，会留下可重试的遮罩。迟到的成功回调不能覆盖失败状态。重试创建新 WebView；关闭时取消回调和动画。
- 内容仍在遮罩后参与真实排版和绘制；遮罩显示时隐藏底下 WebView 的无障碍节点。重试按钮至少 48 dp，短屏可以滚动到按钮。

## 身份与恢复边界

- 已登录的域名派生算法保持旧版字节兼容，原有本机记录仍在原地址。访客域名加入独立的 `preview-v1` 命名空间。
- 每个 WebView 的 `profile()`、媒体代理及桥请求使用创建时的固定身份信息。登录过程不会改变旧访客页的身份或使它读到新账号的媒体缓存。
- 分享入口可以创建另一个 Activity。返回旧 Activity 时，`onResume()` 先比较已提交的本机身份；若另一个 Activity 已退出或换号，立即隐藏旧 WebView，再以同色遮罩载入新身份。普通同身份返回不重建、不重播动画。此检查不连接网络、不提交暂存登录，也不清空任何 origin 中的资料或草稿。
- 登录/注册仅验证后暂存。仍有效的登录页面调用 `reloadProfile()` 才写入会话并切换域名。`auth-cancel` 立即使暂存及迟到结果失效。写盘失败恢复原内存值并派发 `roamind:auth-commit-error`；前端保留输入以便重试。
- 恢复动作只有固定枚举、短 ID、限定书页索引或行程编辑控件；只有 `ai-chat` 可以携带不超过 1,800 字的纯文本草稿。恢复只打开页面，不提交、调用模型或请求权限。
- 草稿和恢复动作只放私有内存，最多 120 秒；只允许目标已登录域消费一次。退出和销毁清理它们。
- 公开来访 URI 可以在内存中暂留 120 秒，用于登录后重新展示。恢复 ID 必须与实际收到的来源匹配：离线快照使用原始 URI 的 SHA-256，公开阅读链接使用原 token，期刊链接使用 revision ID。取消登录不丢当前只读来源；它不会自动复制到用户行程。原有快照内容去重规则不变。
- `auth-cancel` 防止本机会话提交；它不承诺撤回服务器已经处理的注册请求。用户资料、旧 APK、备份和历史兼容读取均不被删除。

## 平台依据与实际设备复核

Android 文档说明 `onPageFinished` 不足以证明下一帧 DOM 已绘制；本实现使用 [WebView.postVisualStateCallback](https://developer.android.com/reference/android/webkit/WebView#postVisualStateCallback(long,%20android.webkit.WebView.VisualStateCallback))。系统启动主题参照 [Android SplashScreen](https://developer.android.com/develop/ui/views/launch/splash-screen)，动画开关使用 [ValueAnimator.areAnimatorsEnabled](https://developer.android.com/reference/android/animation/ValueAnimator#areAnimatorsEnabled())。

在可用 Android 10 与 12 以上设备上，应分别查看冷启动、后台返回、减少动画、深浅系统主题、分享直达、加载失败后重试以及账号退出后访客页。编译、JVM 状态机和静态 API 检查可验证代码路径与兼容性，但不能替代这些设备的绘制时序和系统转场观感。

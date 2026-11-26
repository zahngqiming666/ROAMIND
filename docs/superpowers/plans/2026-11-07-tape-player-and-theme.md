# 游心录像带播放器与颜色补漏

> Apply systematic-debugging, UI/UX Pro Max and verification-before-completion. Independent colour/native work is delegated under dispatching-parallel-agents; root implements Web player.

**Goal:** 修复仍未适配系统外观的可见界面，为声音和视频提供始终可见的实际进度与拖动定位，并将声音卡片设计为老式录像磁带。

**Design:** 保持现有原生应用式导航与淡黄/藏青信纸。声音使用深色塑料 VHS 外壳、双卷轴窗口和浅色手写标签，卷轴只在真实播放时转动。暂停、时长、进度不依赖悬浮触发。视频保留现有原生播放/全屏控制，并在画面下显示常驻进度条。未知时长不伪造；拖动不会意外开始播放。手写备注仍为独立信纸。

**Architecture:** Web 在现有 journey-media.js 的云端及本机加载路径共用播放器绑定与进度控制；独立 tape-player.css 最后加载。小程序接入 InnerAudioContext / VideoContext 的真实事件与 seek。主题补漏使用现有语义变量，保留媒体素材与纸张颜色。

## Work
- [x] 先建立播放、定位、未知时长与停止清理的失败回归，再改 Web 播放器。
- [x] 完成 VHS CSS，验证 320/390 瀑布流、详情及浅深两种外观。
- [x] 完成小程序播放器、状态隔离与相应回归。
- [x] 对剩余页面、表单、弹窗做真实颜色排查并修复，保留截图证据。
- [x] 用户追加：检索结果统一列表，日期/选择、内容、地点/打开入口分层；集中整理操作与实时选择数量。
- [x] 用户追加：服务及跟团搜索栏取消内矩形及双重焦点外环，保留单层胶囊和明确焦点。
- [x] 用户追加：对话底部改为手机输入组件，授权/订单/帮助移到顶部入口；保留真实授权状态。
- [x] 用户追加：新旅程独立对话，旧对话侧边归档，按旅程切换并保持账号隔离。
- [x] 用户追加：服务预约顶部固定上下文栏，显示城市、已选服务、当前位置/酒店、目的地，并可编辑及真实保存。
- [x] 跑回归、构建、原生编译并同步离线资源；记录真实验收边界。

## Final evidence
- 949/949 Node tests, 0 failures: `work/tape-final-tests.log`.
- Build passed; lint 0 errors and 63 existing warnings: `work/tape-final-{build,lint}.log`.
- Native official compilation passed: 40 WXML, 55 WXSS, `work/native-compile/result.json`.
- Media: 4 tape player browser groups plus 4 actual recording/upload/player groups, including finite timeline recovery for real recorder WebM, local draft playback, keyboard seek, mutually exclusive playback and departure cleanup.
- Legacy colours: 228 browser states, 696 token checks; focused commerce search: 36 states; memory layout after restructuring: 24 states/96 token checks and 6 current-preview layouts.
- Independent review found and fixed pending selection edits and a media player inside a navigation anchor. Both now have browser regression coverage in `tests/memory-result-interactions-browser.mjs` (2 groups).
- Journey conversations: 14 real API/browser checks; service request summary: 10 checks including submission/read/edit, owner isolation and sticky geometry.
- Existing preview at 4360 refreshed after SQLite backup, migration0019 applied. Final 10 preview route/theme checks passed without submitting records/orders.
- Desktop viewport/short-height emulation and native compilation do not establish physical iOS/Android/WeChat keyboard, decoder or touch behaviour. External model/weather/payments and production deployment are not claimed.

播放器 API 依据：[HTML media specification](https://html.spec.whatwg.org/multipage/media.html)、[MDN currentTime](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/currentTime)。实际验收以本地媒体与浏览器事件为准。

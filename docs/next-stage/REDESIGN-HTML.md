# 回忆分享与单文件 HTML · 2026-11-07

本轮新增独立 HTML 分享下载，保留已有 JSON/ZIP 私人档案备份、在线发布、撤销、成员范围和作者授权。

## 可操作路径

Web：回忆详情 → 旅程选项 → 选择分享 → 勾选片刻 → 独立公开文案 / 逐项选择原文与媒体 → 保存并预览 → 预览单文件 HTML → 确认下载 HTML。

原文与原片默认关闭。需要时点击“启用逐项原文与原片选择”，逐条选择原文、地点字段、同行者字段及每个媒体，并明确确认原件未经脱敏。选择列表可读取实际原件。未选片刻、取消的原文/情绪/地点字段/同行字段及媒体不会进入服务器快照或最终 HTML。原片可能仍包含人物、说话者、可识别地点和 EXIF；界面没有把“移除字段”声称为图像或声音匿名化。需要完整匿名时应先处理原件，或使用默认独立公开文案模式。

Web 完整文件预览使用禁止脚本的 sandbox iframe，srcdoc 是服务器生成的最终 HTML 字节。下载前重新验证当前身份、来源版本、权限和 preview_hash，并比较 SHA-256；实际下载使用同一份已看过的 HTML，不重新拼一套页面。

小程序分享页加入相同逐项选择，并支持“生成所选内容的单文件 HTML”及“另存 HTML 文件”。生成时校验 UTF-8 字节数和 SHA-256，账号或选择变化则中止。小程序本地不能完整渲染 HTML，界面明确说明使用系统浏览器核对；没有用原生内容列表冒充与 HTML 像素一致的预览。文件另存使用用户主动操作的 wx.shareFileMessage，设备支持情况会明确报错。该设备流程尚未宣称真机验收。

## 服务端与安全边界

- 新增 `GET /api/v1/journey-shares/:id/html?version=...&preview_hash=...`，仅草稿本人可访问，要求已有当前预览。不会自动发布，不创建无认证下载链接，不缓存大文件幂等响应。
- 每个媒体先检查类型与大小，再走原有绑定分享的真实原件读取，验证长度和 SHA-256；媒体读取后再次检查权限，生成结束再次校验来源与分享状态，并提交版本 guard。
- 每条选择支持 `exclude_text`（含情绪）、`exclude_location`、`exclude_people`、`media_ids`。媒体只能来自该片刻；重复、外来 ID、明确选媒体但全局关闭、仅文案授权却选媒体，均明确失败。
- HTML 内联完整 CSS 与 data URL 媒体；没有 JS、账户数据、原记录 ID、临时授权地址、外链资源或额外目录。CSP 阻止脚本、网络连接和表单。共享组件只从公开字段白名单渲染并转义文本。
- 在线分享继续沿用原来私密/同行/链接/公开权限与撤销机制。下载文件持有人可离线阅读；到期或撤销无法收回已下载副本，文件和确认页均有说明。
- 当前单个媒体上限 8 MiB，媒体总计 24 MiB，最终 HTML 34 MiB，最多 100 个媒体、50 个片刻。JPEG/PNG/WebP/GIF、MP3/M4A/WAV/OGG、MP4/WebM 可嵌入；超限、HEIC 等不支持类型、损坏或缺失原件、快照不一致均整体失败，不返回省略部分媒体的“成功文件”。具体音视频编解码支持仍取决于打开文件的浏览器，不做转码承诺。

## 视觉与维护

公开读者页、单文件页面和分享面板使用深炭灰、近白文字、少量品牌色及自然顺序阅读。图片完整 contain 显示，音频采用真实原生播放控件，手机留边约 18px，减少动态偏好继续生效。

`public/journey-share.css` 是样式来源。修改它之后执行 `node scripts/sync-share-theme.mjs`，同步供 Node/Worker 内联使用的 `server/journey-share-theme.js`。没有增加浏览器模块白名单。`server/local.mjs` 的应用 CSP 仅增加 data: 音视频与 self/blob iframe 支持；导出的 iframe 自身仍禁止脚本。Worker 没有另一处应用 CSP 定义需要同步。

## 验证证据

- 测试先失败：新增细粒度字段返回 JOURNEY_FIELD、HTML 路由不存在；实现后通过。自审再补两例失败：投影媒体与嵌入集不一致、全局关闭却显式选择媒体；已修复后通过。
- 分享相关 7 个测试文件：**85/85 通过**（随后独立审查另加 1 个原生分页回归测试，原生文件 24/24 通过）。日志：`evidence/redesign-html/sharing-suite.log`。涵盖字节级排除、实际嵌入原件、越权和过期预览、撤销中途读取、总量限制、文件类型限制、缺失原件、原有作者许可与撤销、原生文件写入及账号切换。
- 完整仓库测试曾运行：**764/765 通过**，失败为其他并行 Web 改造中的 `journey-ui.test.mjs` 第 121 行“archive escapes recorded text and follows server cursors without duplicate cards”（分页旧 key 与新 key 不一致）。已明确通知主代理处理；本文件不把该轮称为全绿。日志：`evidence/redesign-html/full-suite.log`。最终集成结果以主代理最新完整运行记录为准。
- 实际 Chrome 手机端任务：选择 JPEG + WAV，排除原文、地点、同行者和一个 PNG；完整 HTML iframe 中照片真实解码、声音真实播放；下载文件和 iframe srcdoc **逐字节相同**。
- 下载文件以 `file://` 打开并将浏览器网络设为 offline：图片仍解码，音频 currentTime 实际推进；360/390/448/768/1440 宽度均无横向溢出。无登录态、服务器或额外文件夹依赖。
- 最终浏览器证据目录：`evidence/redesign-html/2026-11-06T18-50-40-788Z-34492/`，包括 `report.json`、`html-preview-390.png`、五个 `offline-html-*.png`、可直接打开的 `selected-memory.html`。素材均为隔离验收数据，不是真实用户旅行经历。
- 可复跑：`node tests/journey-share-html-browser.mjs`（隔离 SQLite、端口 4366、真实 Chrome、阻止外网）。没有生产发布、真实微信转发或生产外部联调。

## 修改文件

服务端：`server/journey-sharing.js`、`server/journey-share-html.js`、`server/journey-share-page.js`、`server/journey-share-theme.js`、`server/local.mjs`（仅 CSP）。

Web：`web/journey-sharing.js`、`web/journey-published-view.js`、`public/journey-share.css`、`scripts/sync-share-theme.mjs`。

小程序：`miniprogram/utils/journey-sharing.js`、`miniprogram/utils/journey-sharing-controller.js`、`miniprogram/pages/journey/journey-sharing.wxml`、`miniprogram/pages/journey/journey-sharing.wxss`、`miniprogram/pages/journey-share/journey-share.wxss`。

测试：`tests/journey-share-html.test.mjs`、`tests/journey-share-html-browser.mjs`、`tests/journey-sharing-native.test.mjs`（新增两例）。离线 shell 镜像由现有 `sync-offline-assets.mjs` 自动更新。

## 独立审查补充

独立审查找到并修复：单片刻默认选择不应隐式勾选所有原件；分享候选分页不应消耗原生回忆阅读页的游标。现将初次单片刻选择显式初始化为媒体空列表及排除字段，旧草稿兼容对应全局开关；分享候选独占游标并保留原 dayFilter。实际浏览器增加单片刻仅文案预览闭环，还修复关闭分享 dialog 后旧 display:flex 规则拦截后续操作的问题。上述最终证据目录已包含这些修复。

# 批次 6 Web 选择分享与独立作品页

状态：Web 实现与定向测试完成；主代理最终真实 Chrome 6/6，包含举报输入在前台重绘后的保留、举报、撤下、申诉、恢复及撤销后的运营视图重验。产品范围限于本批分享，不包含下一批服务回流、Copy 或 Memory。

## 选择、预览、发布

Journey 与作者自己的 Moment 均有“选择分享”入口。单片刻采用 `/moments/:id/shares`，因此本人退出或原容器删除后，仍可另建自己的私人、持链接或公开分享；同行范围仍需有效容器关系。

`web/journey-sharing.js` 负责选择、设置、草稿、真实预览、发布、管理、作者授权与处理流程。四种范围为仅自己、同行者、持链接者、公开，默认仅自己。分享标题独立填写，默认“一段旅程”，不复制私人 Journey 标题。明确选择 1–50 条片刻，支持继续加载，不把后续新增内容自动加入。

“保存并预览”先持久化草稿，再获取后端裁剪结果与 `preview_hash`。发布只提交后端返回的当前版本与 hash；改动选择、文案或隐私设置会使本机预览门禁失效，必须重新预览。发布后建立新草稿才能改变内容。恢复未发布草稿时默认保留已有到期时间，避免把缺少 `expires_in_hours` 的管理项误改成永久有效。

用户页面使用“发布前，再看一眼”及隐私影响说明，不把接口或裁剪实现术语放进记录流程。

## 隐私与作者决定

默认隐藏地点、人物、具体时间、价格和已明确标记的酒店片刻，不自动猜酒店。严格隐藏时不携带原始自由文字、情绪或照片/视频/声音，只使用另行填写并明确核对的公开文案。

本人文字片刻提供“用原文起草”：只有点击才把原文复制到可编辑公开文案框，并清除此前文案确认勾选；不修改原文，不宣称已自动脱敏。他人授权片刻没有这个按钮。当前隐藏条件下没有任何可读内容时，提示补充文案或明确开放字段，不填入假文案。

要加入原文或原片，必须明确关闭所有严格隐藏、地点选完整，并确认没有做人脸、声音或 EXIF 脱敏。用户确认不能被解释为已经技术脱敏。服务端再次验证这些条件，HTML 渲染器不承担隐私裁剪。

共同作者许可是额外决定：作者先将该片刻明确设为同行可见，再授予已知有效成员指定版本、范围、内容模式和期限的许可。私人 Moment 的“授权分享”先说明两步决定并引导作者自行修改可见范围，不偷偷修改。授权模式为指定公开文案或明确未经脱敏的当前原文/原片。只有 active 且版本对应的许可可被选择；失效状态显示“已失效”，接收方不以旧缓存补回被撤回文案。

## 独立作品页

`web/journey-published-view.js` 是应用内预览、登录后发布视图和独立 HTML 共用的白名单渲染器，只读取后端 `view` 的 title/scope/items/notice 等明确发布字段。`server/journey-share-page.js` 导出 `renderJourneySharePage()` 和 `renderJourneyShareUnavailable()`；Node/Worker 与 HTTP 头由主代理接线。

作品采用纸白底、海蓝小字、顺序页号、少量沙色/苔色文字纸页及图文交替构成。照片保留原始比例，音视频是真实原件播放，不自动播放。没有私人应用侧栏、账户资料、源 ID、EXIF、文件名或序列化数据库行。社交标题和描述只取同一白名单内容。

媒体 URL 只接受本分享 token 下的 `/api/v1/published-journeys/:token/media/:asset`；拒绝原私人媒体地址、另一个分享 token、外域或任意脚本地址。预览与私人/同行发布视图通过认证 fetch Blob，切账号、页面变化或重新验证时中止读取并撤销临时 URL。独立公开页使用原生媒体地址与 controls。

独立页只加载 `public/journey-share.css` 和极小的 `public/journey-share.js`，没有内联脚本或样式。后者在 BFCache 恢复或重新前台时清空旧 DOM 并刷新，首次打开不循环重载。它不储存 view。HTTP 使用 no-store/no-referrer 及 CSP；不能因此承诺收回他人已经保存的副本。

未授权和不存在均使用不透露实际 scope 的安全说明。带安全登录目标的 404 也提供 `/#journey-share-view/:token` 入口，登录后通过同一 API 验证并渲染发布视图；不把 Bearer 放进 URL。

## 管理、举报与处理

- `#journey-shares`：本人分享、撤销、作者许可、撤销许可；被撤下管理项使用实际 `status=removed` 与 `moderation_reason`，可以发起作者申诉。
- `#journey-share-report/:token`：在应用内提交举报，真实持久化，不自动判罚。独立页只提供此入口。
- `#journey-share-moderation`：只有管理员显示入口并允许页面查询；展示举报、仍有效的公开裁剪视图、撤下理由表单，以及作者申诉和恢复/驳回表单。角色检查不能替代服务端权限验证。运营不读取私人原始数据。

管理与运营页面每次普通进入/render 重新读取数据，只有“加载更多”后的紧接一次 render 可以复用累计页。新请求失败不使用旧发布内容作为回退。重新前台时先清除已显示发布正文与 Blob，再受控读取，避免作者撤销后沿用旧运营视图。

举报编辑页不触发分享模块的前台自动重绘。根层会话验证仍可能重建页面，因此按账号与分享 token 临时保留内存中的说明、稳定 client_id、提交中状态和成功回执，每次 sharingPage 重建时复原；账号变化立即清空，不写入 localStorage 或 IndexedDB。成功后清除说明文字，仅保留本次会话回执，避免前台刷新把已提交表单变回可重复提交状态。

## 稳定选择器

- 分享：`jx-share-journey`、`jx-share-moment`、`#jx-share-form`；字段 title/scope/location/expires_in_hours 与 settings 同名复选项。
- 片刻：`[data-share-moment-id]`、`input[name=selected]`、`textarea[name=caption_<id>]`、`input[name=hotel_<id>]`、`jx-share-draft-original`。
- 预览：`.jx-share-preview`、`jx-share-back`、`jx-share-publish`；发布结果 `.jx-share-published`。
- 授权：`jx-share-grant`、`#jx-share-grant-form`、`jx-share-grant-revoke-confirm`。
- 举报：`#jx-share-report-form`；撤下：`#jx-share-takedown-form`；申诉：`#jx-share-appeal-form`；复核：`#jx-share-resolve-form`（decision=restore|reject）。

## 当前证据

新增 `tests/journey-sharing-ui.test.mjs` **18 项**，覆盖白名单 HTML/社交元数据、注入转义、私有媒体/跨分享 URL 拒绝、安全 404 登录入口、预览变更失效、严格隐藏与原件确认、发布版本/hash、真实 removed 申诉合同、草稿期限保留、私人 Moment 额外授权提示、运营缓存重新验证、明确原文起草、空裁剪提示、独立页生命周期，以及举报重绘保留输入/请求编号、账号隔离和成功回执。关键行为先红后绿；举报表单三项 RED 见 `evidence/batch6-report-focus-red.txt`。

联合前批 Web、协作、离线及媒体回归 **75/75**，`evidence/batch6-web-unit.txt`。

主代理最终真实 Chrome **6/6**、零页面错误，轮次 `2026-11-05T06-09-16-024Z-29680`，记录在 `evidence/batch6/latest-browser-report.json`。覆盖真实选择→预览→发布、真正匿名访问与裁剪 canary、私人与同行范围、后续记录不扩入快照、照片/10 秒声音/视频实际解码、额外作者许可与撤销、举报输入→前台会话刷新→页面重建后说明与 client_id 保留→实际提交、撤下→申诉→恢复→作者撤销→重新进入运营页无旧视图，以及旧 HTML/JSON/媒体停止访问。三种宽度均断言完整发布按钮位于 dialog 的可视边界内。

每轮 1440/768/390 截图覆盖预览与独立媒体页，另有运营页 1440/390。实现者亲看上一完整轮 `2026-11-05T05-59-38-062Z-484` 的 390 预览/媒体/运营，以及 1440 预览/媒体：预览的范围/确认动作清晰，原始横幅照片未被强制裁方，音视频使用真实控件，手机运营项无横向溢出。此前 05:58 轮曾在举报提交等待时超时，未采集举报方现场，不能把该次失败归因于后来证实的焦点重绘问题。

上一轮桌面预览按钮曾被下沿裁切；主代理将操作栏 sticky bottom 改为 0 后，最终轮新增边界断言通过。实现者亲看最终轮 1440 与 390 预览截图，按钮均完整显示，保持白底操作栏与明确发布范围。

后端代理此前全仓 Node 24 测试 **525/525**，证据 `evidence/batch6-backend-full.txt`；该计数不是最后封批计数，待原生报告头确认后由后端代理重跑。lint **0 errors / 61 warnings**，见 `evidence/batch6-backend-lint.txt`。主代理最终 Web/Worker 构建 exit 0，证据 `evidence/batch6-build.txt`。

测试使用隔离数据库、模拟身份与本地浏览器，不等同于生产或微信真机授权验收。

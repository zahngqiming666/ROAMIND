# 批次 0：Web 与原生小程序客户端审计

审计时间：2026-11-05。范围：本地解压源码，只运行依赖免费的客户端检查；未连接生产、未修改产品代码、未进行微信真机验收。

## 结论

现有「我的旅行」是交易资料的只读投影，不能独立创建 Journey 或 Moment。可以保留现有交易模块，在同一账号、API 和渲染体系中追加独立旅行记录模块。无需为了新功能重写交易客户端，也不能把既有本地测试身份称为真实微信登录。

推荐新增 Web `#journeys` / `#journey/:id` 与原生 `pages/journey/journey`，先完成创建、列表、记录闭环；既有 `#trips`、`#notebook/:line/:id`、`#travel-records` 和全部交易目的地继续可达。导航可以改为以记录为主，但旧深链接与订单入口必须继续工作。是否把原生「行程」标签改名为「旅程」是可逆 UI 选择，不改变旧业务数据含义。

## 已确认的结构

| 范围 | 真实源码 | 事实 / 复用边界 |
| --- | --- | --- |
| Web 运行入口 | `web/index.html`, `web/client.js`, `app/page.tsx` | 本地静态 Web 与 Vinext/React 外壳共享同一 ES module 客户端。页面主体使用 hash 路由和 HTML 模板。`app/page.tsx` 仅在 effect 中导入该客户端。 |
| Web 业务分派 | `web/client.js` | `render()` 按业务模块分派；`onAction()`、`submit()` 和 change/input 监听统一委派。新模块可参照 `initCompletion()` / `initServices()` 注入 API、转义、身份和刷新方法。 |
| Web 认证 | `web/client.js` | `api()` 走 `/api/v1`、同源请求与可选 `sessionStorage['yx-token']`。`/me` 决定身份；本地 persona 由 `/dev/session` 设置。新模块复用这些身份，不增加账号体系。 |
| 原生入口 | `miniprogram/app.json`, `miniprogram/app.js` | 15 个注册页面，五个标签：首页、发现、行程、客服、我的。API 地址目前是 `http://127.0.0.1:4317`，工程 AppID 为 `touristappid`。 |
| 原生认证 | `miniprogram/utils/api.js` | `wx.login` → `/auth/wechat`，token 存 `youxin-session`，401 会触发重新登录。新模块复用 `request()`，但稳定操作 ID 必须由队列显式传入。 |
| 既有手账 | `web/notebooks-ui.js`, `miniprogram/utils/notebooks.js` | 聚合七个本人接口：需求、旅行背景、方案、报价、订单、服务需求、服务预约。没有独立写入接口；空状态要求先提交需求或旅行背景。 |
| 共享纯模型 | `web/notebook-model.js`, `scripts/sync-notebook-model.mjs`, `miniprogram/utils/notebook-model.js` | Web 是生成来源；脚本移除 `export function` 后生成 CommonJS，仅导出 `buildNotebooks` 和 `notebookDays`。禁止只手改原生生成文件。 |
| 原生页面控制器 | `miniprogram/pages/trips/trips.js`, `miniprogram/pages/notebook/notebook.js` | 使用 `utils/notebooks` 的 board / reader 模式。`pages/travel-records` 仍负责旧报价订单列表。 |
| 图片 / 视频 | `web/client.js`, `web/completion-ui.js`, `miniprogram/utils/controller.js`, `miniprogram/utils/completion.js` | 图片为受保护业务附件（客户端 1 MiB），视频为现有上传会话（客户端 32 MiB），原生暂存文件与上传偏移只在页面内存。不能宣称跨重启恢复。未找到客户端录音链路。 |
| 品牌资产 | `public/brand/tokens.json`, `public/brand/*.svg`, `public/fonts`, `public/images`, `miniprogram/assets` | 已有红 / 林绿 / 纸白 / 墨色 tokens、正式 logo、摄影与授权记录；原生 assets 目录含 74 个文件。新记录页面可沿用色彩字形，不能拿云南氛围照片冒充用户旅行照片。 |

## 关键兼容与风险

1. `buildNotebooks()` 依据 `request:<id>` / `context:<id>` 建立稳定 key，过滤 AI handoff；默认目的地为「云南」。它应保留为旧交易投影，不能用于世界旅行记录默认地点，也不能把源需求自动转换成亲历 Moment。
2. `notebookDays()` 同时以循环 `n < 60` 和最终 `slice(0, 60)` 静默限制日期。后续应加明确分页/范围参数，避免先生成完整长区间；更新两端消费者和旧的「不超过 60」断言。新 Journey 的分页契约必须明确日期游标、空白日和未确定日期的处理。
3. 纯模型 `day()`、原生手账显示采用固定 `+28800000`，Web `time()` 固定 `Asia/Shanghai`。新记录应独立保留发生时刻、当地日期、IANA 时区、时间精度与记录时间；不要复用固定中国时间的格式器处理全球 Moment。
4. `enhanceVisualPage()` 会给几乎所有页面注入云南随机场景图片、面板装饰和「云端二维码分享」按钮；该二维码固定指向独立测试预览。新增 Journey/Memory/真实分享路由需显式跳过此装饰器，或让其按路由能力判断，防止假经历、促销和错误分享入口混入私人空间。
5. 全局 CSS 和动画覆盖多个历史主题；`installBookMotion()` 拦截 `#notebook/` 链接。新 Journey 使用独立路由与 `.journey-*` 样式作用域。新 CSS 必须同时接入 `web/index.html` 与 `app/globals.css`，否则本地和框架构建不一致。
6. Web `api()` 目前只在页面内存保留待重试幂等键；原生 `request()` 在调用方不传 key 时会生成新 key。它们不足以担当离线队列。队列应持久化 actor ID、local ID、operation ID、base version、payload 和媒体阶段；仅在当前账号与操作归属相同时发送。
7. 旧 Web 草稿 `youxin-trip-draft` 没有账号前缀；新私人档案不能沿用这个做法。退出、切换身份、401 以及成员撤权要清空可控展示缓存并停止错误归属的同步。
8. Web `needLogin()` 文案和链接固定指向 ChatGPT 登录，而独立部署的 header 已支持 `#login`。新模块需根据 `auth_mode` 使用实际可用登录入口，同时保留 return route；不要借复制该函数把新用户送往错误认证路径。
9. `refresh()` 将 `/me` 所有错误都作为未登录；新模块应区分离线 / 身份过期 / 权限不足，不要把网络失败说成云端保存成功或直接覆盖本地草稿。
10. 原生缺少真实 AppID、正式域名和已验证真机环境。JS/WXML 文件存在、控制器测试通过不等同微信编译、录音授权、媒体后台行为或支付已通过。

## 建议模块边界与具体文件

以下为推荐实施文件，实际命名须与后端最终 API 契约统一；本审计未创建这些产品文件。

| 批次 | 新增 / 修改位置 | 客户端交付与验收 |
| --- | --- | --- |
| 1 | 新增 `web/journey-model.js`、`scripts/sync-journey-model.mjs`、生成 `miniprogram/utils/journey-model.js`（如需要共享纯逻辑） | 日期/精度、草稿状态、服务状态和权限显示使用共同纯模型；Web 与原生等价测试。模型不代替服务端权限。 |
| 2 | 新增 `web/journeys-ui.js`, `public/journeys.css`, `miniprogram/utils/journeys.js`, `miniprogram/pages/journey/journey.{js,json,wxml,wxss}`；修改 `web/client.js`, `web/index.html`, `app/globals.css`, `miniprogram/app.json`、导航相关页面 | 无订单用户创建并再次打开旅程；Moment 支持一句话/情绪/地点和补记；显式私密、草稿恢复；移动布局与原生控制器验证。 |
| 2 | 修改 `web/notebook-model.js`, `web/notebooks-ui.js`, `scripts/sync-notebook-model.mjs`（只有导出契约变动时）, `miniprogram/utils/notebooks.js`, 生成模型, `tests/notebooks.test.mjs` | 旧投影 60 日限制改成按需日期窗口；之前晚于第 60 天的真实订单可达，保持计划/已预约区分。 |
| 3 | 新增 Journey 独立媒体适配模块，接入上述 Web/原生记录控制器；沿用已有私有媒体传输能力而不继承旧管理读取权限 | 照片、视频、录音独立成 Moment；媒体上传/关联完成才显示云端成功；取消与失败可重试。 |
| 4 | 新增共享队列纯模型 + Web IndexedDB 存储适配 + 原生 storage/file-system 适配；修改 `miniprogram/app.js` 前台/网络事件 | 账号隔离、稳定 key、冲突保留、重启恢复；原生临时文件先持久保存；没有坐标的记录仍成立；地图连线标示意。 |
| 5–6 | 扩展 `journeys-ui.js` / `utils/journeys.js`；新增 Web 公共分享视图模块；修改 `web/scene-design.js` 的旧预览分享入口适用范围 | 定向成员与个人所有权；发布预览使用后端裁剪结果；撤销后重新访问旧链接失败；私有 app 数据不得输出到游客页面。 |
| 7–8 | 扩展 Journey 模块的服务引用与 Copy 操作；继续导航到现有 `#catalog`, `#service-order/:id`, `#tour-order/:id`, `#travel-records` 和对应原生 services/tours/detail 页 | 原订单购买评价由原模块完成；复制只创建私密计划，保留允许公开的来源且不复制媒体/人物/真实经历。 |
| 9 | Journey 模块加入 Memory、筛选、导入确认、导出下载；分享与导出分别授权 | 真实记录可追溯，导出可打开，媒体权限与生命周期明确；不从计划产生回忆。 |
| 10 | 新增 `tests/journeys-client.test.mjs`、浏览器 E2E；补充原生静态/控制器检查与人工验收说明 | 360/390/768/1440 布局、完整记录路径、错误状态、离线重启、超 60 日、跨时区、交易导航回归；微信真机单列状态。 |

独立 Journey 客户端建议只依赖注入的 `api`、当前 `customer.id`、当前成员角色和服务端返回的能力字段。API 路径应由后端统一确定；不能先造成功响应或把 localStorage 当云端数据库。

## 本次验证证据

- 执行 `node --test tests/notebooks.test.mjs tests/native-completion.test.mjs`：**29 通过，0 失败，0 跳过**。证据：`evidence/client-tests-batch0.tap`。包含旧手账纯模型、原生只读投影、业务权限 UI、视频断点、支付参数、评价、跟团售后、目录过滤和原生首页导航控制器。
- 原生静态盘点：15 个注册页面均有 js/json/wxml/wxss；28 个 JS 使用 `vm.Script` 解析无错误；17 个 WXML，23 个 WXSS。证据：`evidence/client-static-batch0.json`。
- 共享手账生成内容在换行标准化后完全相同。最初字节比较失败，原因是 CRLF/LF；没有发现逻辑分叉，也没有运行会覆写文件的生成脚本。
- 当前 Node 是 `v22.14.0`，满足 package 的 `>=22.13.0`，低于 README 的 Node 24.22 文案。此检查不决定采用哪个生产运行时，应由总基线统一注明并以完整构建结果判定。
- 审计时未安装 `node_modules`。完整依赖安装与框架 build 由主任务统一执行，避免并发安装争用。此报告不声称框架构建、浏览器视觉或原生编译已经通过。

## 下一步

先锁定批次 1 的 Journey/Moment/媒体/成员 API 与权限返回契约，再按上述模块接缝实现双端。保留旧深链接，优先建立不买服务也能记录的真实闭环。任何后续视觉重写都要以旅程与本人记录为主，并对旧交易路径进行回归。

## 批次 1 追加记录：共享语义底座

本节是审计完成后的已实现增量，不修改前文的原始基线。

- 新增 `web/journey-model.js`、`scripts/sync-journey-model.mjs` 和生成的 `miniprogram/utils/journey-model.js`。后端可直接导入同一个无副作用模型；原生生成文件不要单独编辑。
- `localDate(instant, timezone)` 接收带 Z/UTC 偏移的 ISO 时刻和有效 IANA 时区；拒绝猜测本地时间、无效日期、无效时区与超界纪元。
- `normalizeMomentTime(input)` 返回 `{occurred_at, timezone, local_date, time_precision}`。精确时刻归一为 UTC ISO 并以所选时区归日；日/月/年分别保存 `YYYY-MM-DD` / `YYYY-MM` / `YYYY`，未知日期为 null。不精确日期的 `occurred_at` 必须为空，不填造午夜。
- `dateSpanPage(start,end,{offset=0,limit=31})` 返回 `{items:[{date,number}],offset,limit,total,next_offset,has_more}`。页大小可为 1–366；旅程本身没有 60 日限制。只生成当前窗口，包含闰日、跨年和公元 100 年以前日期。
- `normalizeMomentContent(input)` 保留原文字节（包括空格换行），复制地点和同行者注记，提供默认字段；`hasMomentContent(input)` 区分误触空记录与显式 `intentional_blank`。此内容判断不替代媒体关联和服务端字段/权限校验。
- `notebookDays(book,planItems,orderItems,{offset,limit})` 维持数组返回并新增可选窗口；计算窗口时不提前展开整段日期。旧无分页调用继续返回全部日期，不再截断第 60 天后的订单；后续 UI 需要使用窗口减少长手账渲染量。保留旧业务的中国时间语义，新 Journey 使用新的时区模型。
- 已运行两个同步脚本。`tests/journey-model.test.mjs` 与 `tests/notebooks.test.mjs` 先出现预期失败，再实现并转绿；另有跨公元边界的红/绿回归。
- 最新专项验证：`node --test tests/journey-model.test.mjs tests/notebooks.test.mjs tests/native-completion.test.mjs` **42 通过，0 失败**，见 `evidence/journey-model-green-batch1.tap`。红阶段见 `evidence/journey-model-red-batch1.tap` 与 `evidence/journey-time-era-red-batch1.tap`。
- 完整 `npm test` 在并行后端开发中执行的快照为 **219 测试，208 通过，11 失败**，见 `evidence/client-full-suite-batch1.tap`。失败包含 `tests/concurrency.test.mjs`：Node 22.14 的 `node:sqlite` 没有 `backup` 导出；以及当时正在红阶段的 `tests/journeys.test.mjs` 十个接口测试（`ROUTE_NOT_FOUND`）。这些失败已报主任务，须在支持的 Node 运行时与后端合入后重新整体验证；不可将本专项通过称为整批完成。

### 批次 1 复核修正

- `notebookDayPage(book,plans,orders,{offset,limit})` 新增返回 `{items,total,next_offset}`；默认 31 项。`notebookDays` 保留旧数组接口，但 **Web 与原生真实阅读器已改用单日加载**，不再调用全日期展开。
- Web 仅渲染概览、首日、当前日、末日、费用的有界目录。原生仅传当前页数据和至多 7 个目录项；使用 `pageCount` 保留总页数、`pageIndex` 保留绝对页号、`pickerIndex` 对应有限目录选项。原生 WXML 只调整这些数据绑定，外观未重做。上一页/下一页继续按绝对索引移动，末日后的费用页可达。
- 自动化使用公元 `0001-01-01` 至 `9999-12-31` 的 3,652,059 日区间，验证末日可达、仅生成所选日期、Web HTML 与原生页面状态各小于 12 KB；防止只是纯模型分页、真实消费者仍全量展开的回归。
- 发现 Node 24 的 ICU 对 `en-US-u-ca-iso8601` 即使指定 era 也不返回纪元字段。改用明确 Gregorian 日历获取纪元，拒绝 BCE 日期，不把时区跨界的公元前日期误记为公元后。Node 22 与 Node 24 均验证通过。
- 内容契约与后端收敛：文字保持原文且最多 20,000 字，情绪最多 80 字；同行者为最多 30 个非空字符串、每个最多 100 字；地点只允许 name/label/address/country/region/source（每项最多 300 字）与成对有效经纬度，不接受任意对象或未声明字段。
- 最新证据：`evidence/notebook-lazy-red-batch1.tap` 为懒加载与 Node 24 问题的红阶段；`evidence/journey-content-red-batch1.tap` 为严格内容契约的红阶段；`evidence/notebook-lazy-green-batch1.tap` 在 Node 24.22.0 验证 **46/46 通过**（共享模型、手账阅读器、原生既有业务）；`evidence/journey-model-node22-batch1.tap` 在 Node 22.14 验证共享模型和手账 **24/24 通过**。整体服务端与全部回归由主任务在 Node 24 上重新验收。

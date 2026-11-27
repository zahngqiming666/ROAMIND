# 游心需求与工程证据矩阵

## 2.0.4 · 内页验收增补

| 路径 | 核验记录 |
| --- | --- |
| 私人片刻、编辑保存、账户与软键盘 | [Android](deliverables/reports/android-2.0.4-interiors.json) · [H5](deliverables/reports/consumer-interiors-2.0.4.json) |
| 实选视频、离线保存与重开 | [浏览器三阶段解码](deliverables/reports/journal-web-2.0.4.json) |
| 地脉项目预览、运营线路目录、名额和撤下 | [运营](deliverables/reports/operations-interiors-2.0.4.json) · [浏览器流程](deliverables/screenshots/operations-2.0.4/checks.json) |
| 四种身份的手机和桌面导航、权限与返回 | [路由盘点](deliverables/reports/route-inventory-2.0.4.json) |

## 2.0.3 验收增补

| 需求 | 证据 |
| --- | --- |
| 独立建本、在本内写入、同名本及旧记录保留 | [原生](deliverables/reports/android-2.0.3-books.json) · [Web](deliverables/reports/journal-web-2.0.3.json) · [微信](deliverables/reports/wechat-2.0.3.json) |
| 后台替换公开封面后客户端更新 | [原生截图与比对](deliverables/reports/android-2.0.3-supplier-covers.json) |
| 本地演示与正式服务隔离 | [正式运行包](deliverables/reports/production-2.0.3.json) |

2.0.2 对第 6、7、9、14 章追加了实装验证。可从顶部分类筛选目的地、进入指定服务类型；在无账号设备翻开标为示例的摄影手账、查看原片、裁剪下发字段；拍摄视频后在草稿、回忆墙、详情播放，覆盖安装保留旧记录。对应端的证据和仍待实机项目见 [本轮演示指南](deliverables/2.0.2-演示指南.md) 及 [首帧验收](deliverables/reports/录像首帧验收.md)。

核对日期为 2026-11-27（北京时间）。核对对象包括本次完整指令、2026 年项目介绍画册、V1.0–1.4 业务规划、下一阶段分批提示词以及 11 月 7 日的系列产品决策。最新明确要求优先。例如，本次允许替换技术栈、要求交付本地构建的原生 Android 测试包，并保留四个用户入口。把旧订单投影成手账的历史实现不能证明用户实际到访。

**证据口径。** 下表的「本地回归」指运行代码和隔离数据库所得结果。涉及小程序时，测试还包含原生控制器、WXML、WXSS 或共享模型；涉及 Web 时，只有列出浏览器走查的行比较了真实渲染和交互。源码对应、外部接口和手机真机验证分别标记。旧报告中的截图、接口数量、既有腾讯预览和历史发布时间均不构成本版验收。

本矩阵另外执行了 Journey、交易、服务、平台运营、权限、恢复、容器依赖和本次运营台的 735 项针对性回归，735 项通过；这是所选集合。全套回归、设备安装和运行环境以最终验收报告为准。详见 [本次专项原始日志](deliverables/reports/requirements-regression.txt)、[运营台交互记录](deliverables/screenshots/operations/checks.json) 、[Chrome 离线记录与账号隔离](deliverables/reports/web-offline.json)、[Chrome 旅程关联、询价、履约与评价](deliverables/reports/web-journey-services.json)、[Edge 运营台交互](deliverables/screenshots/operations/edge/checks.json) 和 [小程序编译记录](deliverables/reports/wechat-compiler.json)。

## 产品约束、记录与回忆

| 对应需求 | 端与实现位置 | 证据、验收边界 |
|---|---|---|
| Journey、Travel、地脉三域与非强制消费闭环 | `server/journeys.js`、`journey-copy.js`、`journey-services.js`、`services.js`、`operations.js` | 本地回归覆盖各域之间的显式关联；未购买的用户可保存私密片刻。|
| 默认私密、保存与公开及商业使用分离；不做陌生人匹配、消费排名或按记忆条数收费 | 私有旅程授权、单独的分享投影、供给工作台独立查询；产品宪法 | 跨用户、协作、发布和导出范围有本地回归。商业授权不随分享产生。高成本媒体通过单独媒体规则管理。|
| 四入口、AI 次级入口、头像/个人中心/设置 | 小程序 tab、Web capture/回忆/团游/服务和原生 Android Activity | 三端有对应页面。各端交付范围不同，Android 高级流程见末节。|
| 独立 Journey、Day、Moment、发生/录入时间，跨年、长途、国际时区、历史日期精度 | `drizzle/0009*` 起的旅程领域、`web/journey-model.js`、`server/journey-core.js` | 本地回归覆盖超过 60 天、分页、时区和不确定性。旧团游线路天数规则属于销售产品。|
| 无标题、独立记录文字/地点/心情/同行/照片/视频/声音；新建、进行、结束、晚些整理 | `journeys.js`、`web/journeys-ui.js`、小程序 capture/journey-record、Android MainActivity/Store | 私有记录与媒体用例已回归。相机、麦克风、弱网和系统回收要按各端实测记录判断。|
| 自动草稿、重启、错误回执、重试、网络恢复、账户切换隔离 | Web IndexedDB 与离线壳、小程序持久化和前台重连队列、原生 Android 私有本地库 | Chrome 断网新建、关闭页重开、照片和十秒音频恢复、两标签并发、联网无重复、冲突、删除防复活与换号隔离 9/9 通过。另有 `journey-sync*` 和原生控制器回归。后台进程被系统关闭时不保证继续传输。|
| 多设备冲突、幂等、墓碑删除与撤销同步 | `journey-sync.js`、版本字段、账号上下文与幂等键 | 本地覆盖重复提交、过期版本、移动片刻及权限撤回。大规模真实多设备抖动未全面实测。|
| 本地持久媒体、分片/完整性/Range、进度/失败恢复、文字优先保存 | `journey-media*.js`、Web 与小程序媒体队列、Android Sync | 本地内容与权限用例覆盖部分损坏、重试、授权获取；另有本地 320 个媒体、2,032 个分片、全量与 Range 哈希及物理清零的压力测试。海量视频下的真机内存、耗电仍需量测。|
| 时间/地点授权、EXIF 候选、相册导入、手动修正 | `journey-media-metadata.js`、`journey-location-model.js`、小程序相关工具 | 日期地点候选与用户选择有回归。历史天气没有可靠来源时留空。|
| 时间轴、按日、封面、画廊、回忆卡片、声音播放、片刻编辑/移动/归并 | Web 和小程序旅程页面、`journey-gallery.js`、`journey-move.js`、纸张及录音播放器 | 共享模型、成员原件与离线移动有回归；逐页拖拽排序和任意跨旅程批量归并未逐端签收。|
| 地图节点、实际采样轨迹、用户标记与示意线区分 | `web/journey-map.js`、小程序地图模块、跟团 `route-view.js` | Web 已支持手动标记与主动导入的 GPX 轨迹分层显示、确认、分段与显式本机保存/清除。没有有效采样段时不计算距离。Chrome 在 390px 完成六组隔离、数据与权限检查。微信和 Android 的节点视图、后台 GPS 与真机长期能耗另计。|
| 时间轴、日历、那年今日、年度档案、按年份/月份/人物/地点/心情/主题查询、收藏与珍藏 | `journey-memory.js`、`journey-profile.js`、`journey-treasures`、Web/小程序回忆页 | 年档案、闰日、周年提醒、来源、收藏和排序有模型/接口回归。各分类的组合查询以及 Android 三种视图的等价性待逐项验收。|
| 共同旅行定向邀请、角色与作者标识、共同/私人视角、退组和撤权 | `journey-collaboration.js`、`journey-core.js`、原生/网页协作页面 | Android 的 JourneyDesk 对接同一接口。`journey-collaboration*` 覆盖邀请、撤权、所有权、不同用户可见范围；未将邀请变成对私有媒体的自动授权。|
| 原始表达与 AI 衍生稿分开，用户可修改、接受、拒绝和删除 | `journey-memory.js`、`journey-memories/*` | 本地回归年度归档、原文和衍生稿边界，来源不足不生成确定事实。|
| 基础导入、个人导出、账号删除缓冲、撤回与数据清理 | `journey-export.js`、`journey-zip.js`、`account-deletion*.js`、`account-local-cleanup.js` | JSON/ZIP、媒体、权限、注销和恢复回归。旧档案全格式一键回灌未找到完整验收证据。|

## 分享与计划

| 对应需求 | 端与实现位置 | 证据、验收边界 |
|---|---|---|
| 单片刻、旅程/手账，选择片刻与媒体、人物、时间、地名精度、酒店和消费可见性，发布前预览 | `journey-sharing.js`、Web、小程序 journey-sharing | 私密默认和选择字段由服务端投影。可识别的自由文本另行确认，不能假设系统已自动识别人名或酒店。|
| 独立移动画册、公开访问、有效期、撤销、举报、下架、申诉与多作者授权 | `journey-share-http.js`、`journey-share-html.js`、`journey-share-page.js` 与公开路径 `/s/` | `journey-sharing*`、`journey-share-html/http*` 验证内容、媒体授权与失效。真机打开体验另验。|
| 脱敏体现在 HTML 源码/API/媒体而非显示层，离线静态下载、媒体包及无法远程收回提示 | 同上，与本人归档导出分开 | 本地 HTML/流式文件及媒体保护有回归；所有媒体类型在不同手机浏览器断网打开的兼容性待全面验收。|
| Copy Journey 仅复制授权路线结构、允许服务引用，保留来源、私密计划、可进入咨询 | `journey-copy.js`、`journey-plan-model.js`、`journey-plan-consultation.js` | Android 支持从本站分享链接读取允许的模板、调整名称和日期、确认创建私人计划。`journey-copy*`、`journey-plan*` 验证计划、来源、授权和幂等。不会据此建已发生片刻、复制原作者私人媒体或自动下单。|

## AI 伙伴

| 对应需求 | 端与实现位置 | 证据、验收边界 |
|---|---|---|
| 「游心」人格、实用问题先给事实、倾诉不擅自定义关系、不编造回忆 | `server/dialogue.js`、`domestic-model.js`、`companion*.js` | 规则/模型降级与实际服务事实有本地用例。外部模型开放式表达质量须凭真实模型评测。|
| 新会话先欢迎，早到提问分开发送，页面切换不重复，历史查阅、删除、复制、失败重试 | 旧会话消息模型、Web `dialogue-ui.js`、原生 assistant，与 `public/companion-panel.js` | `dialogue*.test.mjs` 覆盖基础会话逻辑；每个端在异步竞态下的完整操作需看各端报告。|
| 真流式响应、用户停止、超时与模型状态 | `server/companion-stream.js`、`public/companion-panel.js` | 接入上游增量数据流。小程序具有增量响应、停止及完整回包回退控制器。实际供应商流式输出、弱网下真机取消和原生终端全路径以各端报告为准。|
| 结构化时间/人物/地点/文字/心情/媒体类型索引，中文自然语言、别名、候选、成组返回卡片与来源 | `server/companion.js`、`journey-memory.js`、数据库索引 | 有 FTS5、中文分词、时间推断、同义词、确认别名和模糊关系澄清。可选本地向量适配需配置模型，语义覆盖率和真实模型效果尚未验收。|
| 照片/声音/视频内容可选索引、跨旅程长期语义检索 | `server/media-index.js`、`0025_media_index.sql`、伙伴设置、可选向量适配 | 已测真实 PNG 分片上传绑定、按次同意、手工确认后检索、跨账号拒绝、解绑或删除清理，以及 Qwen 协议替身对草稿和失败的处理。可选 Qwen 支持限定格式的图片、音频和视频；真实识别质量、费用、音视频兼容性与本机向量模型均待实联。详见 `tests/roamind-media-index.test.mjs`。|
| 长期摘要、事实和推断分开、纠错、来源删除同步 | `journey-memory.js`、`journey-core.js`、账号清理和查询范围检查 | 本地原文、整理、接受、拒绝流程有回归。已有 10,001 条合成片刻的 SQLite 性能基准（`deliverables/reports/memory-benchmark.json`），尚缺真实长期记忆语料的召回率与模型事实一致性评测。|
| 授权后读取本人位置、行程与记录，建议交通或旅行服务，购买/共享/发布由人确认 | `journey-profile.js`、`journey-services.js`、`dialogue.js`、`recommendation-model.js` | 规则匹配和服务交接入口有实现；全球天气、车票、实时路况与第三方产品排名需独立数据来源。|
| DeepSeek / Qwen、模型选择、按账号保存/删除 Key、连接测试、无 Key 确定性回退 | `server/companion.js`、`companion_settings`、`public/companion*` | 后端受控凭据及状态接口；真实模型联调需本人提供 Key。用户自配模型各端设置完备性需看端侧记录。|
| 数据最小化与恶意文档隔离，关闭读取、跨账号隔离、删除衍生记录 | 记忆查询所属用户、模型授权、消息和来源模型 | 需以具体路径而非系统提示词证明授权。未完成外部模型对任意提示注入的系统性评测。|
| 办了么独立身份与未来授权协同 | 独立业务域和用户选择边界 | 没有默认跨产品传输。跨产品双向同意、撤销及授权交换协议的完整联调尚缺。|

## Travel、地脉与旧交易规则

| 对应需求 | 端与实现位置 | 证据、验收边界 |
|---|---|---|
| DIY 单项、按地点、一天和全程咨询；动态字段、线路、多人预算和旅行冲突 | `services.js`、`services-core.js`、`web/services-ui.js`、小程序对应页面 | 本地 `services*`、`business*`、`v12*` 回归；日期冲突不会自动覆盖既有旅程。|
| 目的地/体验、酒店、向导、包车接送、景区及体验、旅拍妆造等真实供给 | 资格核验、SKU、核价与档期，`server/api.js`、`services.js` | 本地覆盖资质有效期及无供给空状态。真正可售供给必须由实际项目方登记。|
| 跟团资质/授权主体、图片权利/出处、每日亮点、接送/住宿/用餐/包含与自理、日期与集合信息 | `server/tours.js`、`web/v12.js`、小程序 tours | 本地跟团测试中按资格、授权、每日来源、费用和合同核验发布。0030 迁移增加路线适合人群、每日活动强度与当地自由活动时段。Chrome 实操验证后台编辑、审核发布和移动宽度游客详情；未知、明确无时段、有效时间窗分别处理。小程序 tours 详情已绑定并重新原生编译。见 tests/roamind-tour-activity.test.mjs、deliverables/reports/tour-activity-browser.json。|
| 班期配置、价格有效期、配额及实时可用数、变更通知、报名/报价/订单分离 | `0020_operations_desk.sql`、`operations/desk.js`、`server/tours.js` | 本地并行争用、超配约束、过期确认释放、报名转单与取消回补。人工核验班期维持未知。Chrome 实际修改配额并重新读游客端确认。|
| 供应商单人和公司模式，成员授权、排班、服务项目、人员、逐个派单、接单及报价 | `services-core.js`、`services.js`、`sla.js`、`service-jobs.js` | `services-hardening`、`services`、`v12` 本地回归；实际人员响应时间、电话是否接通需业务事实。|
| 值守、分派转派、30 分钟 SLA、超时电话、行程变更、渠道回执 | `sla.js`、`jobs.js`、`platform-jobs.js` | 本地调度、去重和失败跟进；微信订阅/短信模板、网关授权及实际送达待联调。|
| 需求→供应商核验→报价→预约→合同→收款→履约→评价/售后，禁止伪造资金事实 | `api.js`、`tours.js`、`payment-routes.js`、`wechat-pay.js`、`aftercare.js` | 本地测试签名、回调、金额/归属、重复交付与真实凭证录入；商户实扣、实退未联调。|
| 到访核销、供应商/用户爽约、退改分项、爽约补偿与实际成本、黑名单及申诉 | `services.js`、`service-policies.js`、`aftercare.js` | 已复用历史业务状态机和事务。责任结论、礼品实发、资金进出需证据。|
| 推荐、收藏、加入计划、询价、报价、预约、支付、履约、完成、取消和售后各状态独立 | `journey-services.js`、`journey-orders.js`、原业务域 | 关联到旅程/片刻只代表用户创建的关联。前台推荐不能推断用户已到达或已购买。|
| 交易完成后主动选择记录与回忆整理，私人日记与公开服务反馈分离 | `journey-services.js`、`journey-orders.js`、`service_booking_reviews` | Chrome 服务端到端 5/5：已核验目录、加入计划、收藏、选定服务进入询价、实际确认/核销履约、另写评价；中途换号提交被拒。工作台查询只读服务评价。|
| 地脉资源验证、可服务区域、营业/档期/价格有效性、响应与履约质量、取消和投诉、变更历史 | `server/operations.js`、`services.js`、原供应事件与审计账 | 本地查询来自业务数据。跨平台地脉、第三方 OTA 库存/合同责任和实际评价数据待接入。|
| 旧发现线索、核验/奖励、CRM/知识库、渠道归因、运营成本、经营指标、可追溯海报 | 平台/运营/地脉原模块、`poster.js`、`operations-ui.js` | 原入口与代码保留。海报素材授权与撤销、关联归因有本地测试。真实渠道转化、奖励发放及所有管理按钮未全面实操。|

## 平台运营与项目方

| 对应需求 | 端与实现位置 | 证据、验收边界 |
|---|---|---|
| 平台超管、项目经理、供应商客服/操作员、内容运营根据职责访问 | 旧 staff 与 supplier_members；新版 `/ops/`、旧 `/#admin`、`/#service-provider`、`/#content-admin/home` | 本地跨企业、过期或撤权后重放、非经理编辑、审核角色均有权限验证。区分企业范围、业务负责人范围、系统管理员。|
| 运营总览、用户/企业、供应商、产品/路线、服务资源、团期库存、咨询/报价、订单/退款/售后 | 本地平台、客服、服务和团游后台，`operations/ui/` 在同一应用挂载 | 既有业务回归 + 新工作台本次 Chrome 走查。侧栏进入既有特殊流程，不能从新工作台若干交互推断所有后台已端到端签收。|
| 项目基本资料、位置、图文、体验、营业时间、到达方式、审核退回与发布 | `operations_projects`、`/ops/` 项目资料，Web 游心服务的在地项目 | Chrome 桌面/移动视口走通草稿→审核→公开；未审核更改保留上一版，资质过期隐藏。经理可上传授权封面并填写来源。浏览器生成无 EXIF 的缩略图，随草稿送审。公开缩略图由已发布快照、企业资质及版本摘要控制。|
| 项目方经营档期/名额、咨询、订单、核销、评价和项目数据 | 工作台聚合服务、团期、报名、咨询、到访、反馈；复用供应商核销接口 | 本地工作台列表、配额、可用数、角色范围有验证。数据来自当前企业；新工作台到访流程复用原服务核销。|
| 任务侧栏、真实统计、搜索/快捷筛选、保存过滤条件、字段管理、批量、导入导出、详情面板与错误反馈 | `operations/ui/desk.js`、`operations/desk.js` | 本次 Chrome、Edge 各两个视口验证筛选存取、CSV 下载、单项/批量名额编辑、深色主题和详情面板，各有 8 张截图。跨项目全域运营搜索和任意对象的批量操作覆盖范围有限。|
| 内容、举报/申诉、品牌编排、消息与通知、系统/操作审计、角色与权限 | `journey-sharing.js`、`v12.js`、`api.js`、`platform.js` | 内容/授权和通知有对应 API、页面及部分测试。未证明每类异常都能在同一工作台闭环。|
| AI 策略、使用量、媒体与存储 | 模型与用户授权配置、原媒体库与管理员审计；私人 Journey 使用独立所有者检查 | 模型准入策略与日配额已联入服务，管理员可核对按日、用途、供应商汇总的真实计量覆盖；无定价依据的费用显示未知。12 次并发抢 2 个名额仅允许 2 次，Chrome 完成管理员保存重载及移动视口检查。|
| 客服支持访问私人片刻 | 用户在 /support.html 选择本人单条片刻、当前版本、本人进行中的工单与指定受理人，选择允许字段和期限后预览确认。员工从 /ops/ 进入 /support.html?desk=1；主人可看查阅记录并撤销。 | Node + SQLite 回归及 Chrome 双会话走查通过。未获授权的超级管理员不能读取；每次读取按已授字段返回并保留审计。已覆盖过期、改稿、删除、撤销、转派、结案、人员失效和非本人片刻。工作人员界面关闭或失效后清除查阅内容。本地报告见 deliverables/reports/support-access.txt 及 support-browser.json。 |

## 工程、交付与验收

| 对应需求 | 端与实现位置 | 证据、验收边界 |
|---|---|---|
| 统一后端、稳定 ID、数据归属/版本、多租户权限、关系表、事务、幂等、事件与后台任务 | `server/core.js`、`server/sqlite.js`、`db/`、`drizzle/`、`server/jobs.js` | 实际 SQLite 迁移和所列业务回归。状态表、事件与时间精度以实际 schema 为准。|
| 重复迁移与数据保全、旧计划和订单不生成经历 | 追加 SQL、显式关联来源、`scripts/backup.mjs`、`verify-paired-restore.mjs` | 支持已有 schema 的追加迁移与独立恢复验证；真实用户库未纳入测试或发布，迁移前须对对应版本做备份恢复演练。|
| 私有媒体、上传验证、授权下载、日志、限流、最小上下文与服务器端身份校验 | 核心、媒体、旅程、分享、模型模块 | 本地访问拒绝与异常、授权撤销、文件内容检测有针对性测试。全栈性能/安全审计和各类第三方边界不能只凭测试总数签收。|
| 环境配置、隔离存储、可替换 DB 与对象存储、CDN、缓存/队列、转码、监控及备份 | Node/SQLite、本地私有文件、D1/bucket 入口与部署文档 | 本地实现可运行；S3 兼容适配已有 SigV4 本地协议测试，真实云端读写/权限及生产恢复、CDN 鉴权、转码队列和告警仍需分别验证。|
| 品牌、图标、开屏/加载、摄影、动效、字体、暖纸与深墨主题、弱动效与安全区 | 品牌资源、Web/原生主题模块、Android 资源、工作台 CSS、设计系统 | 工作台两种主题已截图。全页面字体放大、输入法、返回/手势、读屏和所有可交互控件仍需逐端逐页验收。|
| 原生微信小程序源码、可导入、连本地后端、真机使用 | `miniprogram/`、`project.config.json`（见小程序交付说明） | 腾讯原生编译器成功编译 42 个 WXML、57 个 WXSS；DevTools 的 cli open 打开工程窗口。cli auto 受 AppID 鉴权阻塞，模拟器交互和微信真机未签收。见 `docs/WECHAT.md`。|
| Android 独立应用、可配置局域网、离线重启/媒体、联网同步、用户凭据、跟团及服务 | `android/app/src/main/java/cn/roamind/journal/`、`android/build-local.ps1` | Android 2.0.1-local 在本机签包。联合包通过 36 项本地服务/模拟器检查，含 DIY、订单、退款申请与 1–50 条本人片刻的白名单分享。安装启动、设备型号和版本/哈希以 Android 当次报告为准。原生 JourneyDesk 支持定向邀约/撤回/接受/谢绝、角色、退出撤权、授权路线的两段预览与私密计划创建；团期详情显示日程、费用与可核准名额。两个真实独立账号的 HTTP 流程通过，APK 内逐步成员角色和 Copy 确认仍需端侧证据。见 [原生流程 API 验收](deliverables/reports/android-journey-http.json)。|
| Web/H5、独立 HTML、运营台的手机与电脑布局、浏览器兼容性 | `web/`、`public/`、`/s/`、`/ops/` | 地脉工作台 Chrome、Edge 已测 1440×960 和 390×844；移动视口与实际手机、其他浏览器兼容性分别记录。|
| 独立工程、分段提交、私有 GitHub、main、标签、发布说明；排除密钥与私人资料 | 工作树、Git 历史与交付报告 | 用 git 实际提交、remote 和远端读回确认。仓库连接成功不等于已创建或已推送，具体状态见最终交付报告。|
| 小程序包、APK、初始化与演示、启动/停止、配置、本地构建、部署说明、接口与数据库文档、证据和校验 | 根文档、`scripts/`、`operations/README.md`、`deliverables/` | 以交付目录清单、校验值和实际操作记录为准。回归使用隔离演示资料，不代表已有真实可售项目或真实收付款。|

## 验收结论的使用

历史版本的业务能力与本次新增工作在同一代码树中运行。上表保留了仍需开发、仍需真实设备验证以及仍待外部凭据三类事项。交付时应分别核对最终测试报告、Android 验收记录、小程序工具报告和远端 Git 结果；任何一个端通过都不能替其他端签收。

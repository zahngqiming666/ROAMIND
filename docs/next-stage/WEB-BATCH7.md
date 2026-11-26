# 批次 7 Web：旅程旁的真实服务

状态：Web 实现与真实浏览器验收完成，产品代码冻结。本批只做服务关联、真实状态、收藏及既有询价/购买/评价入口，不推进 Copy 或 Memory。

## 页面与行为

Journey 和本人 Moment 的服务入口打开轻量纸色面板。正文下的服务节点采用细行注脚，只展示本人明确关联的真实实体；共同成员不会取得其他人的预约、订单或消费信息。记录正文与媒体继续占据主要空间，不插入营销信息流。

面板区分目录中已经核验的服务、本人预约与订单、本人收藏，支持搜索/分页后明确选择。手填名称不能生成“游心服务”标识。目录项目显示“服务推荐”，明确关联后只保存计划关系；已预订、已履约及评价资格来自服务端真实业务状态。取消、过期、拒绝、售后处理中等 `business_status` 明确覆盖“已加入计划”，不能伪装成新的有效安排。失效服务保留历史引用，并说明当前不可预约；当前徽标只取 `badge.verified===true`，不沿用历史核验标识。删除关联不会删除订单。

调用现有交易动作：SKU 的实际详情为 `data-action=experience`，读取 `/experiences/:id` 并使用原预约申请表；按需服务为 `#service-request/single`，读取既有 `youxin-service-intent` 的必要服务字段；正式按需预约为 `#service-order/:id`，原评价为 `svc-review`；DIY 订单详情为 `order`，评价为 `review-new`。项目评价保留后端 `item_id`，通过 `data-item-id` 交给主代理补齐的原 `reviewDialog`，不改成整单评价。跟团已有 `#tour/:id`、`#tour-order/:id` 和售后/评价页，报名引用进入真实 `#tour-records`。不会发明未接线的 `#sku/:id` 路由。

询价预填仅来自明确选中的公开服务字段，不复制私人 Journey/Moment 的文字、情绪、同行信息或媒体。分享、共同可见与服务关联继续独立授权。当前订单或服务的日期、价格、库存由原交易流程重验。

没有合法 `service_type` 的原 DIY SKU 不开放按需 `service_request` 询价动作，不默认冒充旅拍或让用户绕过原 SKU 匹配规则。仍可打开真实服务详情；原咨询态详情提供进入既有 DIY 需求的入口。已知类型的按需询价才传递 `preferred_sku_id/service_type/destination` 和基于公开服务名的简短说明。

`#journey-services` 是本人服务关联与收藏档案，从“我的”和详情注脚均可到达。容器删除或退出后仍可查到自己的全局关联；订单和评价不随容器消失。Journey 查看者可以查看自己的关联，新增关联按钮按现有 Journey 编辑权限显示；本人 Moment 保持作者管理。

服务表现显示后端明确的指标名称、来源、周期与样本数。比例按 `unit=ratio` 显示百分比，评分按 `unit=rating` 显示 1–5 分；不足最低样本或 value=null 显示“未知”。投诉项是已核实争议中供给方责任占比，不能改称整体投诉率；没有独立到场核实依据时准时率未知。指标接口与实际外发由后端负责，Web 不把私人正文装入反馈。

## 实现与权限

新增 `web/journey-services.js`，在 `journeys-ui.js` 的详情末尾与动作代理接入，CSS 继续使用 `.jx-*`。所有新接口通过带身份头的 C.api，只在线读取/修改，不放入私人记录离线队列，也不进入发布快照。关联 POST 只提交 `{kind,business_id}`，不接受客户端伪造履约状态。写操作重试保持同一幂等键；账号变化拒绝迟到响应；关闭选择面板后未完成的目录请求不能重开面板。全局档案每次进入重新读取，不使用他人缓存或失败后的旧数据回退。

结构化 action 只接受冻结 type/target 白名单，不能执行任意 URL。真实评价必须同时来自 `review.eligible` 与后端 enabled action，继续使用原业务完成条件和去重。普通片刻文字从不自动填入评价表单。

## 选择器与证据

- 入口：`jx-services-open`、`.jx-services-panel`、`#jx-service-search-form`（q/line）。
- 来源：`jx-services-tab`，data-tab=catalog|mine|favorites；分页 `jx-services-more`、`jx-services-links-more`。
- 引用：`[data-service-ref="sku:<id>"]` 等；关联 `jx-service-link`、收藏 `jx-service-favorite`、询价 `jx-service-inquiry`。
- 本人节点：`[data-service-link-id]`；移除 `jx-service-unlink`；`#journey-services` 全局档案。
- 真实旧动作：experience、order、review-new（可带 data-item-id）、svc-review；指标 `jx-service-metrics`。

`tests/journey-services-ui.test.mjs` **11/11**，覆盖询价隐私最小化、未知类型拒绝静默映射、仅业务ID关联、不能伪造状态、幂等重试和身份变化、核验徽标、取消状态、真实旧动作/项目评价、指标未知语义、根点击代理兼容、关闭后的迟到响应、全局本人档案隔离。关键行为有 RED 证据；联合前批记录/媒体/离线/协作/分享测试 **86/86**，`evidence/batch7-web-unit.txt`。

主代理真实 Chrome **5/5**、零页面错误，最新已复核轮次 `2026-11-05T06-38-07-609Z-46620`，见 `evidence/batch7/latest-browser-report.json`。验证核验目录→明确加入私人计划且不创建订单、真实收藏、原详情/最小询价预填、原业务确认与履约、跨账号不可读订单节点，以及原评价表单只提交另写的服务反馈。

实现者已亲看该轮 1440/390 服务面板：加入旅程为唯一深色主操作，查看/询价/收藏降为次要，服务表现为弱化文字入口；简介缩短且取消底部重复承诺。1440/768/390 截图由主代理生成。原询价长表单仍复用旧页面，整体收敛留既定后续批次，本批不重建交易界面。

当前全仓证据 `evidence/batch7-full.txt` 为 **579/579**，lint **0 errors / 61 warnings**，Web/Worker 构建已完成；后端继续最后业务边界回归，最终封批计数以主代理记录为准。外部地脉、生产身份和微信真机不在本次本地浏览器证据内。

合同来源为 `BATCH7-CONTRACT.md` 与实际原服务/订单入口。独立审读发现的 DIY 核实工单遗漏已交主代理补齐；已取消订单项目被整单状态掩盖的问题已交后端做真实 RED 回归与修复，Web 不在客户端猜测这些事实。

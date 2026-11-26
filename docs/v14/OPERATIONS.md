# 跟团售后与统一经营分析

2026-11-01。本模块追加表，不修改旧订单、资金记录或品牌样式。已审核退改条款须由运营结合真实合同与事实录入；代码不自行推定责任分摊比例。

## 集成

- 在主API登记器调用 `installAftercareRoutes(add)`、`installOperationsRoutes(add)`。方法签名沿用 `add(method,path,fields,description,handler,options)`；原API处理幂等、身份与事务。
- Web导入 `initOperations(C)`、`operationsPage(page,parts)`、`operationsAction(el)`、`operationsSubmit(form)`。模块接受原 `api/btn/dialog/refresh/toast/can/esc/money/time/label/state/needLogin` 上下文。未处理页面返回null、动作返回false。
- 页面：`#operations`、`#operations-channels`、`#operations-policies`、`#operations-supplier/:id`、`#operations-company/:id`、`#tour-aftercare/:id`。全部动作以 `ops-` 开头；表单由原dialog处理。
- 成功提交咨询/旅行需求/报名后可调用 `operationsTrackInquiry()`，仅在当前来源明确同意且有随机令牌时记录inquiry，不附带身份或业务编号。
- 将 `operationsAttributionBanner()` 返回HTML插入主布局，访客通过来源URL的 `?ref=` 参数显式同意后才发送visit。QRCode复用现有 `/vendor/qrcode.mjs`，返回链接可直接打开。
- 主迁移收录 `db/operations.schema.ts`，追加生成正式迁移；`db/ddl/operations.sql` 为隔离验收与迁移对照的幂等建表定义。所有原表外键通过Drizzle thunk引用。
- 旧 `/admin/tour-orders/:id/status` 的取消校验需调用导出的 `tourCancellationResolution(c,orderId)`：净额为零沿用旧逻辑；有留存时，仅在本函数返回true时允许取消，并保留原状态机、权限和证据验证。函数核对已批准cancel方案、各分项已核验实际结算及原资金余额，并添加事务guard。不要直接删除旧净额校验。

共享退款上限：`tourRefundAllowance(c,orderId)`返回`{available_cents,net_paid_cents,retained_cents,approved_quote_id,approved_refund_remaining_cents}`，可用额取“实际净收款减已实际agency/platform结算”与“已批准退款额减报价后已退款额”的较小值，零以下截断。新报价快照保存此前已退款基线，缺基线的旧快照保守扣全部已退款。函数添加资金总额、留存总额和已批准报价版本/status事务guard。通用退款申请、原人工tour finance及支付实际结算必须在同一Context中调用并限制金额；支付模块还需保留其原有待处理退款占用校验。它不自行发起退款，也不把approved当作已执行。

`tourPendingRefunds(c,orderId,excludeId=null)`返回所有尚未succeeded/closed的微信退款请求占用额，并添加精确sum事务guard。人工新增退款结算须amount+pending不超过available_cents；旅行社/平台新增实际结算须amount+pending不超过原净收款减已实际留存，避免跨路径消耗已承诺退款的资金。关联已经存在且匹配的历史退款事实不再次占用。此pending规则不改变tourRefundAllowance.available_cents语义，支付模块须继续扣除其他待执行请求。

## 售后接口

| 方法与路径 | 内容 |
|---|---|
| GET /tour-bookings/:id | 本人/授权负责人报名与关联订单 |
| GET /tour-orders/:id/aftercare | 本人/负责人订单、工单、证据、评价、报价、实际资金和结算 |
| POST /tour-orders/:id/tickets | category=complaint/refund/change/emergency/other、description、evidence字符串数组 |
| POST /tour-tickets/:id/evidence | note、evidence数组，关闭后拒绝追加 |
| POST /admin/tour-tickets/:id/status | status、responsibility、result、evidence数组、reason |
| POST /tour-orders/:id/reviews | rating整数1–5、comment；本人、真实完成且行程结束、每订单一次 |
| GET/POST /admin/tour-policies | POST: name、public_text、rule、evidence、expires_at、reviewed=true、reason |
| POST /admin/tour-orders/:id/cancellation-quotes | kind=cancel/change、refund_cents、agency_cents、platform_cents、可选policy_id、evidence、reason |
| POST /admin/tour-cancellation-quotes/:id/approve | 管理员reason；检查原资金无变化 |
| POST /admin/tour-cancellation-quotes/:id/reject | 管理员reason；已有实际结算不可撤销 |
| POST /admin/tour-orders/:id/settlements | quote_id、kind=refund/agency/platform、amount_cents、provider_reference、evidence、reason |

工单状态：new→reviewing→awaiting_agency→reviewing/resolved→closed；reviewing也可直接resolved，resolved可重新reviewing。resolved/closed须有责任结论、结果及凭证。责任值为unverified/agency/platform/customer/shared/force_majeure，未核实不可结案。

政策rule为 `{tiers:[{min_hours:24,refund_bps:9000},{min_hours:0,refund_bps:5000}],exceptions:"特殊责任单独核实"}`。此处仅展示字段格式，比例由运营审核。必须存在零小时档，档位唯一，金额基于当前净实收；推荐额仅作核验参考。审批方案冻结合同、原订单快照、政策、基准实收和推荐额；实际批准分配仍须责任凭据。refund+agency+platform必须等于当前净实收。差额、过期政策、重复活跃方案均拒绝。

报价/批准都不产生资金。settlements只供管理员登记已经完成的实际资金凭证，必须属于本订单批准方案、分项不超批、实际退款不超原净收款，留存结算不超资金余额；退款进入旧tour_finance，不新建第二套收退款总账。若微信回调/旧人工退款入口已写入相同流水，仅在订单、类型及金额完全匹配时关联原事实，不再插入。结算流水全局唯一。旅行社/平台结算是责任留存的执行凭证，不作为新营业收款重复计入经营汇总。系统不会因批准或登记动作向银行转账。

## 经营、供应商与渠道接口

统一后台和渠道接口限定管理员；供应商公司管理成员只能读自己绑定且有效的供应商，没有跨公司路径。

| 方法与路径 | 内容 |
|---|---|
| GET /admin/operations | 三条业务线累计订单/订单额/完成数/实际收退款/净收款，含供应商选择列表 |
| GET /admin/operations/suppliers/:id | 响应、履约、工单、评价、当前SKU价、价格观察历史及复核 |
| GET /supplier/operations/:id | 自己公司manager汇总，剔除内部观察说明/证据与价格凭据 |
| POST /admin/operations/suppliers/:id/observations | kind=quality/price/complaint/response、note、evidence、reason |
| POST /admin/operations/observations/:id/review | status、conclusion、reason；observing→reviewing→resolved/restricted，可再复核 |
| POST /admin/operations/suppliers/:id/prices | sku_id、amount_cents、observed_at、evidence、reason；时间不晚于当前 |
| GET/POST /admin/operations/channels | GET含漏斗、成本、成交贡献、活动明细、旧线索状态；POST name、source、reason |
| POST /admin/operations/campaign-costs | channel_id、campaign、amount_cents、spent_on、evidence、reason |
| POST /admin/operations/referrals | channel_id、campaign、target_path、reason；返回稳定url |
| GET /referrals/:id | 公开且最小化的站内目标与活动 |
| POST /attribution/events | 只允许referral_id、event=visit/inquiry、anonymous_token、consent=true |
| POST /admin/operations/conversions | referral_id、line=lead/diy/service/tour、business_id、evidence、reason |

DIY只计payments/refunds的verified事实；单项服务只计service_payments与executed的service_refund_records；跟团只计tour_finance。支付意图、退款审批、组合、结算元数据不重复计入。净收款不等于利润。空均值/比例/未记录成本为null，价格趋势只来自有证据的观察样本，旧当前价不会伪装成历史。

供应商响应按supplier_tasks真实时间计算，履约分母包含待履约订单并明确告知；投诉为工单数而非已确认违约。评价合并DIY/单项评分与跟团真实订单评价。价格按SKU和观察时间展示以免混淆不同产品。

渠道旧线索通过lead_sources.channel与source关联，新归因需管理员核验真实业务ID，业务唯一归因。访客不能自报订单/支付转化。活动成交贡献重新读取原事实账，退款后自然回落，成本需真实凭据。线索状态提供实际流失阶段分布；不把访问或咨询意向冒充真实线索。访问令牌按来源及事件去重并只保存SHA摘要，不保存身份/IP/浏览器指纹；客户端使用crypto随机令牌，明确同意前无请求。浏览器更换、清除存储、拒绝统计及未登记归因都会造成样本缺失，界面提示此限制。

## 验收证据与外部事项

- 先执行专项：原3项因缺少operations/review/channel路由RED；随后补取消结案helper测试RED（缺少函数）、活动成交贡献RED（缺少contribution），各自修复后GREEN。
- `node --test tests/operations.test.mjs` 覆盖真实旧夹具、三线事实汇总、审批与实际结算分离、退款限额、政策冻结/陈旧审批、跟团完成评价防重、跨客户/跨供应商隔离、公司证据最小化、观察复核、渠道贡献与同意字段限制。
- 所有数据仅在SQLite内存隔离库，不启动服务、不调用真实资金、不导入生产。正式迁移、主入口挂接、浏览器端到端与原生接入由主任务统一验证。
- 实际合同、责任证据、价格记录、投放凭据与供应商资质由运营提供并审核；真实扫码、银行退款和微信支付通道仍需真实业务环境验收。

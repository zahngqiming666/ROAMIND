> 此文件保留 V1.0 历史记录。本轮新增功能与匠链视觉见 [V1.2 迭代报告](v12/README.md)。

# 架构与业务约束

## 一套业务后端

原生微信小程序、游客 Web、移动客服工作台共同使用 `/api/v1`。地脉在本版本中是独立业务模块，并提供可拆分的事件边界。API 的具体方法、字段、认证和错误包见 [API.md](API.md)。

浏览器页面不使用 localStorage 保存已提交需求、订单、报价或运营统计。localStorage 只保存未提交的本设备需求草稿；独立部署 Web 的短期访问凭证放在当前标签页的 sessionStorage。微信会话由小程序存储并在服务端按摘要、有效期及账号状态验证。

服务端身份分为两种部署模式。Sites 可信入口提供平台用户身份，业务数据库另行授予员工角色。独立 API 仅认可服务端会话；开发测试身份只在回环开发模式可用。角色可以兼任，员工离线、暂停及权限到期会影响分配与访问。

## 数据模型

`db/schema.ts` 定义全部 33 个需求实体以及必要支撑表，共 41 张表：

| 模块 | 表 |
|---|---|
| 客户与获客 | customers、leads、lead_sources、trip_requests |
| 规划与交易 | trip_plans、trip_plan_items、bookings、quotes、quote_items、orders、order_items、payments、refunds |
| 地脉供给 | suppliers、supplier_qualifications、service_skus、price_rules、availability、supplier_performance |
| 履约售后 | fulfillment_events、reminder_tasks、notification_records、service_tickets、ticket_actions、service_reviews |
| 发现者 | discovery_submissions、reward_ledger |
| 协同权限 | staff、role_permissions、task_assignments、audit_log |
| 智能与配置 | recommendation_logs、knowledge_articles、content_config |
| 支撑 | integration_events、integration_inbox、files、sessions、idempotency、transaction_guards、rate_limits |

业务表有主键、创建和更新时间及版本字段。客户归属、订单归属、供应商关联、报价版本、唯一服务评价、线索指纹和奖励阶段均有约束或索引。付款、退款和奖励不会通过覆盖已有付款流水抹掉历史；关键修改另外写审计。

`role_permissions` 预留持久化角色配置，当前权限定义以 `server/core.js` 中经过测试的 ROLES 为准；没有开放随意修改权限配置的操作端。`supplier_performance` 预留统计快照，当前统计 API 从真实履约、评价和已核实工单计算，并展示样本和时间范围，不虚构无样本的好评率。

## 事务与幂等

一次业务写入连同审计、站内通知、地脉 outbox 和幂等响应，在同一 `DB.batch` 中提交。独立 SQLite 适配使用 `BEGIN IMMEDIATE`；D1 使用原子 batch。版本和容量 guard 在该批次内复查，失败时整个批次回滚。

受认证写请求必须包含 `Idempotency-Key`。唯一范围为用户、方法、路径和键，另保存请求摘要。同键不同内容会拒绝；同键重试返回原业务结果。唯一报价订单、预约订单关联、银行流水、评价、发现指纹、奖励阶段和事件键提供额外保护。

## 关键状态

| 对象 | 主要迁移 |
|---|---|
| 预约 | pending_inquiry → awaiting_supplier → confirmed；可失败、取消或失效 |
| 报价 | sent → accepted；新版本使旧 sent 变为 superseded；可过期 |
| 订单 | awaiting_payment → confirmed → fulfilling → completed；取消走 cancelling → cancelled；可进入 after_sales |
| 服务 | confirmed → preparing → in_progress → completed；异常走 exception → replacement_needed / 恢复准备 / cancelled |
| 工单 | new → processing → awaiting_supplier / awaiting_customer → awaiting_confirmation → resolved → closed；可 disputed |
| 发现 | submitted → reviewing → verifying → verified → cooperating → productizing → operational；可补充、拒绝、暂停 |

报价接受时重新检查每项供应商确认、资质和产品状态。银行转账订单在足额净收款核验前不允许 confirmed；到店付只能用于供应商明确同意该付款方式的服务。系统不会把到店付订单等同已付款。

供应商临时不能履约时，关联订单服务进入 exception，并记录事实和通知客户。工作人员可查询同地区的已核验备选资源，重新询价和取得客户接受的新报价。**当前没有自动替换已承诺服务、自动抵扣差价或自动退款功能**；涉及旧订单的取消和退款由人工逐项确认并留痕。

## 提醒与事件

新订单按可配置提前小时数建立日期提醒；具体集合时间以工作人员确认安排为准，不会从“服务日期”编造精确集合时间。可以另外创建集合、变更和服务提醒。站内送达、已读和微信发送是不同概念；当前仅实现站内消息送达和显式阅读记录。

地脉 outbox 包含必要业务 ID、状态、金额和已核实评价指标，不包含客户姓名、联系方式、特殊需求或完整附件。内部模式幂等写入 integration_inbox。外部模式通过 HTTPS、专用 Bearer 和事件唯一键发送；超时 5 秒，失败指数退避，后台可人工重试。生产独立地脉联调仍待目标系统和凭证。

## 推荐与知识

先过滤核验、合作状态、服务区域、人数、日期容量、季节、预算和距离，再按兴趣、主动反馈、距离、预算及有样本的履约数据排序。无位置授权使用手动目的地；坐标不会写入推荐日志。默认不使用行为反馈历史，用户可开启并随时撤销。

当前解释由确定性模板生成，客服回答来自有效人工知识或当前用户的业务记录。无依据、敏感交易或紧急事项转人工。没有语言模型密钥，也没有允许模型执行任意数据库动作的入口。替换为实际模型时必须保留此业务权限边界，并补做超时、提示注入及来源约束验收。

可选只读模型网关现已实现候选知识选择、超时重试、授权失效降级、必要用量日志；具体协议见 [MODEL-GATEWAY.md](MODEL-GATEWAY.md)。没有配置或调用真实模型。

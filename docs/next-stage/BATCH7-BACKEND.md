# 批 7 后端交付与验证

本批只把现有真实服务接回 Journey/Moment，不实现 Copy Journey 或 Memory，不另建交易、评价或事件总线。精确接口见 BATCH7-CONTRACT.md。全仓最终验收以主代理的批 7 证据为准；下文记录后端独立验证。

## 实现位置与边界

- `server/journey-services.js`：8 种真实引用（SKU、跟团线路、DIY 预约/订单项目/订单、按需预约、跟团报名/订单），当前核验目录、本人订单索引、本人私密关联及持久收藏。只有固定类型和真实实体 ID 可写入，不接收客户端 verified/state/商家名字/私人文案。订单引用严格核对 customer_id，没有运营旁路。
- `server/services-core.js` 的 `verifiedServiceSku`：与旧 `/experiences/:id` 和 `/bookings` 复用同一 SKU/供应商/资质核验查询。`server/tours.js` 的 `readVerifiedTour` 复用原线路发布核验，包括旅行社、分销授权、图片素材、真实行程与有效班期。
- `server/journey-service-metrics.js`（主代理实现）：从旧业务事实聚合，最低 5 个样本，返回统计周期、来源、单位及不足依据时的 unknown。没有使用私人记录或重放事件计数。响应、终态、争议与评分分母不同，准时履约缺独立到场事实，始终 unknown。
- `server/api.js`：新服务前缀沿现有身份并核对可选 `X-Journey-Owner`；三类既有评价写路径也在读取幂等回执之前核对捕获账号。新增写入有 active customer 事务断言。
- `server/services.js`、`server/api.js` 的原评价路径增加实际完成状态/版本事务断言。`server/aftercare.js` 给既有 `tour_review.created` 补必要 review_id、supplier_id 和用户明确提交的数值 overall，未复制评论或原始记录。

Journey 级新增须 owner/editor，列表只返回当前本人的关联。Moment 级只有原作者可读写，退出、降级或容器删除后，原作者仍可从本人档案管理；关联删除不删除原文，不取消预约/订单。全局本人关联列表保留退出后的历史。

推荐与计划不会生成预订。booked/fulfilled 只从原状态派生；DIY 被取消项目优先保留自己的 cancelled 状态，即使整单 completed，也不会显示该项目已履约。整单取消/售后中断优先作为 business_status 告知；确认保留期已过的预约在维护作业运行前即投影 expired 并说明原因，不在 GET 写回业务状态。原订单六维、按需五维及跟团评分仍从原表单分别提交；Moment 内容不自动填入评价。

失效供给的已有关联只保留此前公开标题等最小快照，清除核验徽标与当前参考价格，不读取新改的隐藏资源标题。失效供给不能新增为目录计划。未知结构化服务类型的 DIY 资源禁用按需询价动作并解释原因，保留真实详情和原预约入口。

写入前的资源核验结果在提交事务中重验：SKU 状态/版本、供应商/资质与期限；跟团线路、授权、素材和所选有效班期。并发撤销核验不能提交一条声称已核验的计划。业务引用写入还校验实际业务版本和本人归属。幂等重放重新核对锚点权限、关联墓碑/版本，并重读当前安全服务投影。

## 追加迁移

`0013_journey_services.sql`、`0013_snapshot.json` 与 journal 第 13 项由隔离 Drizzle 输出生成；旧 0000–0012 SQL 未改。增加真实收藏表 `journey_service_favorites`，给既有 `journey_links` 添加 nullable moment_id、anchor_key 和安全 resource_snapshot，并将唯一约束调整为 `(journey_id,customer_id,anchor_key,kind,business_id)`。共同成员可分别私密关联同一 SKU，不相互抢占。

旧 source-conversion/itinerary links 的 ID、原字段、版本与时间保持不变；新服务列表只投影明确支持的服务 kind。没有重写旧种类或重建旧交易数据。测试核对实际 SQLite 的列、索引唯一性、外键目标，重复启动迁移无变化，foreign_key_check 为空。再运行隔离 schema generate 显示 `No schema changes, nothing to migrate`。

## 有意义的红绿证据

- `batch7-backend-red.txt`：7 个首次 API 合同测试实际 RED，随后实现通过。
- `batch7-backend-hardening-red.txt`：发现取消 DIY 项目误继承整单状态，以及解析资源后、事务提交前撤核验仍能新增计划，均有实际失败断言；两个问题修复后通过。
- `batch7-status-red.txt`：先复现整单售后被项目 completed 掩盖、过期保留仍呈现 confirmed 两项边界，再修复并通过最终回归。
- `batch7-backend-final.txt`：Node 24.22 最终后端定向 **143/143 PASS**，包含服务 API、并发/权限/迁移、主代理独立复核、指标和旧 DIY/按需/跟团/运营、媒体及同步迁移回归。
- `batch7-schema-parity.txt`：二次生成无 schema 差异。
- `batch7-backend-lint.txt`：定向 lint **0 errors / 16 既有 warnings**；新服务模块和测试无新增错误。
- 主代理 `batch7-review-green.txt`：额外验证旧迁移哈希、共同成员隔离、真实履约评价、私密 canary 不外发、同 event_key 重放去重，以及隔离 stub 的 503→failed/backoff→重试成功。无真实外网调用。

额外跟团正向测试使用五个独立账号的隔离历史订单，明确设置已结束日期和已完成历史状态，再执行真实旧评价 API、事件写入和 inbox；评分样本 5、平均 3，完成样本 5。此测试证明事实投影与事件链，不能当成真实商家或外部接入的验收。DIY 实际原履约状态机与按需 start/complete 另有回归。

## 实际限制

目录价格是当前核验参考价，日期、容量、付款、承接仍走原流程确认。业务终态指标对旧 DIY 项目/跟团使用末次变更时间作为现有观察时间，来源字段明确说明；争议责任比例不是所有订单投诉发生率。未配置地脉时只验证本地 inbox 与 stub 重试，不声称外部正式接入。私密服务节点不自动进入同行时间轴或公开分享快照。

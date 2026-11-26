# 批 7 冻结合同：真实服务的本人关联

复用 service_skus（公司 offerings 也是此表）、bookings/orders/order_items、service_bookings、tour_products/tour_bookings/tour_orders；不创建平行交易。recommendation_logs 的 favorite 只是偏好，不是假装收藏。本批新增最小本人收藏关系表，并扩展原 journey_links。

## 接口

下列接口均需本人身份，写入沿用 Idempotency-Key；journey-services / journey-service-links / journey-service-favorites 前缀核对 X-Journey-Owner。已有三类评价写路由在头存在时也核对捕获账号：orders/:id/reviews、service-bookings/:id/review、tour-orders/:id/reviews。

| 路径 | 方法/参数 | 返回 |
| --- | --- | --- |
| `/journey-services/catalog` | GET `line=all\|diy\|service\|tour&q&destination&cursor&limit` | `{items:service[],next_cursor}`；只当前核验有效的真实 SKU/线路；默认 20，最大 50 |
| `/journey-services/mine` | GET `kind=all\|booking\|order_item\|order\|service_booking\|tour_booking\|tour_order&cursor&limit` | 本人真实预约/订单引用，默认 all；默认 30，最大 100 |
| `/journey-services/references/:kind/:id` | GET | `{item:service}`；私人预约订单仅本人，无运营旁路 |
| `/journey-services/references/:kind/:id/metrics` | GET `days=30\|90\|365`，默认 90 | 来源、样本和周期明确的指标，详见下文 |
| `/journeys/:id/services` | GET；POST `{kind,business_id}` | GET `{items:link[],next_cursor}`；POST `{item:link}`。Journey 写入须 owner/editor，列表只当前本人关联 |
| `/moments/:id/services` | GET；POST `{kind,business_id}` | 同上，仅 Moment 作者；退出/降级/删容器后本人档案仍可管理 |
| `/journey-service-links` | GET `cursor&limit` | 本人全局关联档案；不因退出而丢失真实业务引用 |
| `/journey-service-links/:id` | GET；DELETE `{version}` | 仅关联者读/软删，删除关联绝不取消预约或订单 |
| `/journey-service-favorites` | GET `cursor&limit`；POST `{kind:'sku'\|'tour_product',business_id}` | `{items:favorite[],next_cursor}` / `{item:favorite}`，真实持久化 |
| `/journey-service-favorites/:id` | DELETE `{version}` | 仅本人取消收藏 |

引用 kind 固定为 sku、tour_product、booking、order_item、order、service_booking、tour_booking、tour_order。不得传入商家名字、客户端状态、私人文案或客户端 verified 标识。

`link={id,version,journey_id,moment_id,kind,business_id,visibility:'private',state,service}`；favorite={id,version,kind,business_id,service}。状态从实际业务读时派生，客户端不能修改为 booked/fulfilled。关联/收藏幂等，不自动生成订单、预约、评价或事件；显式删除后可用新操作重新添加，旧已删除回执不会复活。

0013 将旧唯一约束改为 `(journey_id,customer_id,anchor_key,kind,business_id)`，anchor_key 为 journey 或 moment:<id>，允许共同成员各自私密关联同一 SKU。旧 source-conversion/itinerary 等 links 原样保留，不拿它们冒充服务标识。增加 moment_id 与安全资源标题快照，历史引用失效时仍可识别。

## 服务投影与真实动作

```text
service = {
 reference:{kind,id}, title, line:'diy'|'service'|'tour', destination,
 service_type:null|string,
 badge:{verified:boolean,label:'游心服务'|null,basis,checked_at},
 availability:{available:boolean,status,reason,reference_price_cents,price_notice},
 state:'recommended'|'planned'|'booked'|'fulfilled', business_status:null|string,
 review:{eligible:boolean,existing_id:null|string,reason,action:null|action},
 actions:[action]
}
action = {
 type:'view'|'inquiry'|'purchase'|'review',
 target:'sku'|'service_request'|'order'|'service_booking'|'tour_product'|'tour_booking'|'tour_order',
 id,enabled:boolean,label,reason:null|string,
 sku_id?,order_id?,item_id?,service_type?,destination?
}
```

action 为显式白名单指令，不是任意可执行 URL。Web SKU 复用 experience 弹窗，DIY order/review-new、service-order/svc-review、tour/tour-order/aftercare 复用原入口；原生映射其现有 detail/services/tours/completion 页面。booking 无独立页面时查看其 sku；order_item 透传 parent order_id 与 item_id；tour_booking 指向真实报名详情。purchase 只进入原流程，不能显示“已购买”。service_request 仅用核验后的 SKU/service_type/destination 预填，description 不从 Moment 复制。

当前核验包含 SKU 状态、SKU 核验期、供应商 active/核验期/有效资质；跟团复用原线路资质、分销授权、素材、真实行程与班期核验。失效时 badge.verified=false、label=null，不沿用旧核验徽标。新 hidden/unverified catalog 引用 404；已关联历史保留冻结公开名称并提示当前不可预约。本人真实历史订单允许关联，但供给当前失效时也不伪挂核验徽标。

状态与评价：

- catalog 选择为 recommended，加入关联后为 planned；计划不创造购买事实。
- DIY booking 已有效 confirmed 可表示已确认的预约保留，不能暗示已付款；若已有订单/项目，优先按实际订单项目状态。订单 awaiting_payment 等仍 planned，confirmed/fulfilling 为 booked，completed 为 fulfilled；order_item 实际 completed 可 fulfilled，但评价仍服从原整单完成规则。
- service_booking confirmed/fulfilling 为 booked，completed 为 fulfilled。
- tour_booking 的 agency_confirmed 只是承接确认，未有正式有效订单仍 planned；关联正式 tour_order confirmed/travelling 为 booked，completed 为 fulfilled。
- cancelled/expired/rejected 等用 business_status 与 reason 明示，不能继续显示有效预订。
- DIY 评价沿 `/orders/:id/reviews`，整单完成且指定项目完成、六维评分、原 review_key 去重；按需沿 `/service-bookings/:id/review`，实际完成、五维评分、每预约唯一；跟团沿 `/tour-orders/:id/reviews`，订单完成且行程日期已结束、每订单唯一。

普通旅行感想不会转入评价。服务关联不自动填评价正文；用户进入原评价表单另行输入。本人已评价时 review.eligible=false 且 existing_id 指向真实评价，不再次生成“体验”评价。

## 指标与回流

metrics 返回 `{period:{from,to,days},minimum_samples:5,metrics:{response,cancellation,completion,punctuality,complaints,reviews},notice}`。每项 `{value:null|number,sample_count,source,label,reason,unit:'ratio'|'rating'}`，比例 0–1，评分 1–5。样本不足 5 返回 null/unknown，明确样本口径；没有核验后的实际履约开始时间时准时率 unknown，不把计划时间当实际准时。

响应采用真实 supplier_tasks 派发/首响时限；完成/取消采用原业务终态服务记录；投诉采用已结案且有责任结论的原工单口径，不把没有记录说成零投诉；评价来自真实评价表，不从可重放事件累加。返回来源和实际观察周期，不返回其他人的订单/评价正文或身份。

原 outbox/inbox、重试和审计继续使用。评价事件只含必要业务ID及用户明确提交的数值 ratings，跟团补齐已有 tour_review.created 的 review_id/ratings/供应商引用；不带 comment、attachments、Moment文字/情绪/媒体/同行、Journey ID或整份Journey。已履约事件沿旧业务状态机。关联/收藏本身不外发事件，内部审计不当外发 payload。重复发送同 event_key 的 inbox 不重复应用，指标直接读取唯一业务事实而非重复事件计数。

无地脉外部配置时只验证真实本地 outbox→inbox，不发真实外部请求。公开评价、内部履约反馈与私人记录是独立授权，不新增公开评价墙。

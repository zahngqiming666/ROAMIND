# V1.2 API 使用示例

基础路径 `/api/v1`。金额人民币分；时间 ISO 8601，页面按北京时间。生产请求使用真实会话，供应商还需有效成员绑定。修改请求提供唯一 `Idempotency-Key`；ID 从真实接口响应读取，不根据示例造记录。全部路径与字段见 [OpenAPI](../openapi.json)。

## 每日行程结构

`PUT /admin/tours/:id/itinerary`：days 数量和 day_number 连续性须与线路天数一致。每个停靠点需要来源；坐标必须成对，距离需要独立真实来源。

```json
{"days":[{"day_number":1,"title":"已核验的第一天安排","source":"旅行社确认文件及修订号","stops":[{"name":"已核验地点","description":"实际安排","source":"地点资料来源"}],"transport":"实际交通安排","accommodation":"实际住宿安排","meals":"实际用餐安排"}],"reason":"依据旅行社最新书面确认维护"}
```

坐标可选 latitude / longitude；距离可选 distance_km / distance_source。不填写时显示顺序，不自动补造。

## 跟团闭环

1. 管理员建立旅行社与合作授权、核验图片、创建线路和每日行程、创建并人工核验班期，然后审核发布。
2. 游客 `GET /tours?destination=大理&date=YYYY-MM-DD`；报名 `POST /tour-bookings`，例如 `{ "departure_id": "从实际列表读取", "people": 2, "notes": "实际需求" }`。重复提交受幂等键保护。
3. 旅行社经供应商端人工确认，或责任人员 `POST /admin/tour-bookings/:id/confirm` 代录，附 evidence、confirmed_total_cents、expires_at 和 reason。
4. `POST /admin/tour-bookings/:id/order` 提交 contract_text、contract_evidence 和 reason，建立含修订快照的待签合同订单。
5. 本人 `POST /tour-orders/:id/accept-contract`，`{ "accept_terms": true }`。这不是付款。
6. 管理员 `/admin/tour-orders/:id/finance` 登记真实 payment / refund、amount_cents、provider_reference、evidence、reason；系统校验净额和唯一流水。通过独立订单状态机确认、出行、完成或取消。

## 供应商响应

`GET /supplier/tasks` 和 `/supplier/tasks/:id` 只返回本人有效绑定的任务。`POST /supplier/tasks/:id/respond` action 支持 received、processing、confirm、needs_info、reject、fulfillment、exception；附人工 note，最终确认另需 evidence、confirmed_total_cents、expires_at。可提供 version 防止覆盖过期视图。

`GET /admin/supplier-response` 支持 supplier_id、type、destination、travel_date、owner_id、overdue_minutes 查询。`POST /admin/call-follow-ups/:id/record` 需要 outcome、note、next_action，电话确认另需真实证据，所有代录来源可追溯。

## 推荐、海报与健康

`POST /ai/recommendations` 增加 product_line: diy / tour / all、date、end_date、freedom；tour / all 需要日期。原 DIY 默认行为保留。推荐反馈允许真实 sku_id 或 tour_product_id，需属于本人实际推荐记录。

`POST /admin/tours/:id/posters` 提交有效 departure_id、channel（wechat 等渠道）和真实 target_url。获取快照后绘制、预览；`GET /admin/tour-posters/:id` 是导出前有效性复核。价格、班期、授权失效或修订变化则拒绝导出旧海报。

`GET /health/automation` 仅返回服务器时间和调度健康，不含客户资料。`last_cron_success_at` 只由 Worker 定时入口更新，管理员运行调度不会更新该字段。

# 通知、电话与后台调度

复用notification_deliveries、supplier_tasks与任务事件。独立在地任务reference_type为service_demand，旧旅行团/完整行程仍由原SLA维护。新旧处理器互相排除，不会将新供应商的“同意”误当旧最终确认。

## 网关约定

只在服务端配置真实授权的SMS_GATEWAY_URL / SMS_TOKEN / SMS_TEMPLATE_ID和WECHAT_NOTICE_GATEWAY_URL / WECHAT_NOTICE_TOKEN / WECHAT_NOTICE_TEMPLATE_ID。微信必须由网关根据实际账号能力、模板、用户授权核实可发送性；未开通返回失败，不伪造成功。URL必须HTTPS。

每次提交带Bearer网关凭证和Idempotency-Key=delivery_id。载荷包括delivery_id、template_id、audience、supplier_id或customer_id、任务编号、阶段、截止时间和需登录的页面路径。客户确认短信仅在客户自愿提供且授权手机号时发送该手机号，不将其发给供应商。任务路径不含凭证。

响应`{message_id, status:'accepted'|'delivered'}`。accepted只表示服务商接受；delivered必须有服务商可获得的送达依据。异常保存可识别原因、尝试次数、下次重试时间；发送租约避免重复并发发送，网关还需按delivery_id幂等。默认至多3次。

回执使用原`POST /api/v1/integrations/notifications/callback`，以NOTICE_CALLBACK_TOKEN鉴权，必须包含delivery_id、event_id、provider_id、delivered/failed状态。事件唯一，消息编号匹配；重复回调不会重复应用，已送达不被迟到失败覆盖。

## 业务时钟

首次站内实际送达或服务商接受邀请通知时记录first_dispatched_at；单个候选窗口默认5分钟，总响应SLA默认30分钟。供应商同意暂停后续派单，另设默认15分钟电话核实期限。拒绝、超时或核实失败释放并继续候选。

响应SLA到期、核实超时、所有通知失败、客户短信失败、没有候选等都创建独立电话或人工任务，记录实际责任人、开始期限、开始时间、电话结果和下一步。普通电话默认10分钟内开始，紧急和距服务不足2小时任务立即处理。未开始继续升级，不依赖浏览器在线。

次日登记提醒按北京时间每日时间、临近截止与截止未登记分阶段站内通知，使用稳定事件键去重。明确登记无空即视为已登记，不进入自动派单，也不当作缺填催促。允许服务前补登，但从不推断默认有空。

## 健康检查

`/api/v1/health/service-automation`返回最后成功运行时间、运行来源及最近worker_cron成功时间，内容不含客户和订单资料。本地和手动验收不能证明云端Cron开通，详见部署说明和待验收清单。

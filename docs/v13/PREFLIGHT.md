# V1.3 开发前核对

基线提交86e684d6cf953d2005c7f835f9aeb6dec3a6a729；V1.2.4，SQLite/D1、R2、Sites Worker与独立Node服务。已检查现有schema、164项API、完整行程与单SKU预约、跟团、供应商任务、通知、电话任务、客服权限、地脉事件、后台调度及小程序共享页面。

复用suppliers/service_skus/supplier_members/supplier_tasks/supplier_task_events/notification_deliveries、统一审计与地脉outbox、认证和幂等、现有首页品牌样式。完整行程与跟团原流程保留。新建可选旅行背景、独立服务需求、档期登记与时间片、逐个候选、统一服务预约、需求电话任务、退款政策/事实账和责任案件；个体与公司使用同一预约模型。旧订单不迁移重写，新表通过新迁移追加，不清空正式库。

本地检查与验收使用隔离数据库；未读取或覆盖线上客户资料。真实微信、短信、支付继续按账号/模板/商户授权状态启用。现有Worker scheduled和Node定时器将扩展为服务派单调度，并通过后端测试验证；线上触发需以健康记录确认。

# 迁移与部署

## 数据保护

追加`0002_local_services.sql`、`0003_reservation_segments.sql`、`0004_service_reviews.sql`，20张新表，旧58张表保留，共78张模型表。原`0000`和`0001`迁移未修改，不删除、覆盖或重写客户、供应商、既有预约、报价、订单及资金记录。派单复用旧supplier_tasks、任务事件与通知表，通过reference_type区分新旧业务。

新表：supplier_service_profiles、supplier_member_roles、supplier_workers、trip_contexts、service_demands、availability_registrations、service_availability、dispatch_candidates、cancellation_policies、service_bookings、service_demand_events、service_follow_ups、service_payments、service_refund_records、service_cases、service_compensation_gifts、service_bundles、service_bundle_items、service_reservation_segments、service_booking_reviews。

迁移日志保证重复启动不会重复应用。新预约与旧完整行程订单并行，不对旧订单做隐式转换。候选的部分唯一索引保证同一需求只能有一份invited/accepted；容量触发器拒绝负数与超额保留。

在独立数据库升级前，使用`node scripts/backup.mjs <原数据库> <全新备份路径>`，同时备份私有附件目录。禁止以示例库、浏览器夹具或源码包中的文件覆盖正式数据库。开发检查已为隔离预览库生成带完整性检查的备份；托管库只读取结构和调度配置，不读取客户订单内容。

## 独立Node生产运行

沿用根部署文档：Node24、持久化SQLite、HTTPS、生产认证及受保护附件目录。配置`.env`后运行`node --env-file=.env server/local.mjs --production`。使用服务管理器维持单实例常驻，后台每30秒执行维护；关闭浏览器不影响它，关闭服务进程会停止调度，恢复后处理积压任务。时间统一按北京时间业务日期和UTC时间戳保存。

供应商和客服使用真实会话及有效成员绑定，禁止在生产开启LOCAL_DEV或前端模拟身份。所有写请求使用JSON及Idempotency-Key。银行收款与退款只能凭实际流水人工核验登记，不代表已接通微信支付。

## Sites发布

保留`.openai/hosting.json`中的现有project_id、D1/R2绑定和所有者私有访问范围。构建、推送并打包同一提交，由Sites应用追加迁移并发布。发布不会初始化测试供应商、示例订单或自动审核退款政策。

代码提供Worker scheduled入口及每分钟Cron配置。必须读取`/api/v1/health/service-automation`或客服看板，确认近期`last_cron_success_at`后才能依赖托管站的无人值守SLA；原生Worker触发器是否实际由托管平台启用需单独核验。手动按钮、提交需求后的执行和本地node_interval不等于云端定时触发。若托管Cron未启用，应使用上述常驻Node生产服务，或在实际托管账户配置受支持后台触发器后验收；不能用前端倒计时替代。

## 初始业务配置

1. 在原供应商管理核验经营主体、合作授权、有效资质与服务项目。
2. 在服务供应商能力管理选择个体/公司、服务类型、区域和提前量；管理员为公司成员授予具体角色。
3. 个体在供应商工作台明确登记次日有空或无空，公司登记班期容量与营业时间；系统不根据历史补空。
4. 管理员审核并配置取消政策，明确比例、基准、手续费和例外，再用于新预约。未配置时由人工核实，默认不植入退款比例。
5. 确保实际值守员工在线且具备区域与响应权限，配置真实短信/微信通知授权并完成回执联调。

## 小程序

导入miniprogram，使用自有AppID，配置服务端AppSecret与合法HTTPS请求域名。将apiBase指向已迁移的生产API。新增pages/services/services；原10个页面保留，共11页。代码完成静态语法、事件与模板结构检查，仍需微信开发者工具及真机验收。公司完整维护、经营数据和后台设置也可通过响应式Web/H5工作台使用。

## 回退

可回退代码而保留新表和新记录。禁止通过删新表或导入旧空库“回退”。需要恢复整库时，先停止写入并备份当前库，明确备份时点之后记录的处理，按实际灾备流程操作。代码回退不会自动撤销实际支付、退款、短信或礼品发出。

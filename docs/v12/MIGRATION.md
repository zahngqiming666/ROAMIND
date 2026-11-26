# V1.2 迁移与部署

## 数据保留

保留原 `0000` SQL、快照和日志条目，追加 `drizzle/0001_windy_nuke.sql` 及元数据。新增 17 张表，原表不清空、不重命名，不复制既有客户和供应商。旅行社档案、供应商成员和任务引用既有 ID；响应统计复用既有供应商和履约事实。

新增表：travel_agencies、distribution_agreements、media_assets、tour_products、tour_itinerary_days、tour_departures、tour_bookings、tour_orders、tour_finance、tour_change_logs、tour_posters、sla_policies、supplier_members、supplier_tasks、supplier_task_events、notification_deliveries、call_follow_ups。

执行迁移前用原备份脚本建立数据库及附件快照。SQLite 本地服务启动自动按迁移日志执行缺失迁移；重复启动不会重复创建。自动验收验证原客户记录在迁移后保留。备份文件和用户微信开发者工具私有配置不进入交付源码仓库。

## 独立 Node 服务

Node 24.22+，沿用根目录部署文档的 HTTPS、认证及单实例规则。真实服务使用 `node --env-file=.env server/local.mjs --production`，开发身份只能在本地开发模式使用。每 30 秒执行后台维护，关闭浏览器不停止调度；关闭服务进程会停止调度，恢复后处理积压任务。应由操作系统服务管理器维持进程，并安排真实人员值守。

## Sites

沿用 `.openai/hosting.json` 的站点、D1/R2 绑定和原访问范围。构建打包后由 Sites 先应用托管迁移再上传 Worker。代码提供 `scheduled` 入口，构建配置声明每分钟触发。上线后检查 `/api/v1/health/automation` 的 `last_cron_success_at` 是否为近期时间；本地 `node_interval` 或管理员手工触发不能当作云端定时执行证据。触发器未运行时不得依赖其自动 SLA，应先配置可靠的后台进程/受支持定时器并验证。

## 回退

新增表不破坏旧业务。代码回退至 V1.0 时保留新增表及历史，不对正式库执行删表。若必须恢复整库，先停止写入、保存当前库及附件，明确恢复时间点和之后新增记录的处理，再按原备份恢复程序操作。数据库回退可能丢失备份之后的数据，不能把代码回退等同于整库覆盖。

## 小程序

导入 `miniprogram/`，使用运营方自有 AppID；把 `app.js` 的 API 地址改为配置过合法请求域名的 HTTPS 地址。AppSecret 和网关密钥仅留服务端。不得用关闭域名校验代替平台配置。供应商 H5 的登录凭证不放在 URL，普通任务地址只包含任务编号，仍须身份及有效成员绑定。

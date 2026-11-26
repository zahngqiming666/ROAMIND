# V1.4 部署与接入

## 迁移及启动

先备份现有数据库及私有文件，保留原`DATABASE_PATH`。原0000–0004迁移保持不变；新增0005–0008按顺序应用，不能只运行0008，也不要把模块测试DDL当作生产迁移替代。SQLite本地启动器自动记录并跳过已应用迁移；D1使用交付的迁移目录。不要向生产运行测试夹具或示例供应商。

```powershell
node server/local.mjs
# 独立正式服务：由服务管理器注入环境变量，并接入HTTPS反向代理
node server/local.mjs --production
```

Node环境需要支持node:sqlite；本轮使用Node26.13验证。网页框架使用`npm run build`，既有Sites构建入口和项目ID保持不变。环境变量示例见根目录`.env.example`；`.env`、PEM和实际密钥不进入源码。只运行Node统一API及静态网页不需要第三方包；框架构建需要依照锁文件安装依赖。

本地开发身份仅监听回环地址，不是微信用户。正式模式不接受开发身份头或身份切换。Sites保留所有者私有访问；不要把其他授权凭证当作客户会话。

## 微信及国内AI

微信小程序填写服务端`WECHAT_APP_ID`及`WECHAT_APP_SECRET`，客户端配置实际HTTPS API域名，并在微信平台登记request、upload/download等所需域名。小程序AppID不得替换为商户号；AppSecret只在服务端。开发者工具和真机另验登录失效、网络恢复与权限撤销。

商户申请期间保持`WECHAT_PAY_ENABLED=false`。开通后按[PAYMENTS.md](PAYMENTS.md)配置同一AppID、商户号、证书/可信平台公钥、APIv3密钥及两个HTTPS通知地址；先核对官方可信证书来源与商户授权再开关。客户端付款成功不确认订单，资金事实以服务端验真通知或查单为准。未配置时返回503，不生成测试收款。

国内模型选`AI_PROVIDER=qwen`或`deepseek`，在服务器填写对应密钥并显式设置`AI_MODEL_ENABLED=true`。用户仍需在新对话或推荐中明确同意最小字段处理。默认未配置时本地规则、已核验知识和人工任务继续可用。可用模型名、账户余额和地域权限在账户开通时核对，见[AI.md](AI.md)。本轮未创建或使用付费模型凭据。

## 后台调度

- 独立Node正式进程每30秒执行维护；必须由系统服务保持运行。
- Cloudflare Worker保留`scheduled()`及每分钟Cron配置。托管端是否启用，必须看`GET /api/v1/health/automation`的真实`last_cron_success_at`；不能以配置文件存在或手动运行代替实测。
- 另提供`POST /api/v1/internal/maintenance`专用接口，要求服务端`MAINTENANCE_TOKEN`；客户/管理员会话都不能替代该令牌。系统调度器可运行`node scripts/maintenance.mjs`，从环境读取`MAINTENANCE_BASE_URL`与令牌。私有托管入口如另有平台鉴权，调度器还需独立获准的入口凭证。不要把秘密写进任务参数。
- `last_unattended_success_at`区分最近无人值守执行，`run_source`明确worker_cron/external_token/node_interval/admin_manual；维护界面可手动运行和查看真实状态。源码交付不代表云端Cron已经启用。

作业使用真实数据库与消息唯一键、版本事务、持久租约和重试。提醒按最新日期/规则调整未送达安排，已送达不重复发；取消和条件变更撤销待送达。付款提醒只使用运营录入的真实付款截止，不从报价失效时间推定。外部通知必须同时具备渠道授权、模板与本人提醒同意。

## 通知和地脉

分别设置SMS/WECHAT_NOTICE的网关URL、TOKEN与TEMPLATE_ID，要求HTTPS；未授权会记录失败并可人工重试。`accepted`仅代表服务商受理。原派单通知回执为`/api/v1/integrations/notifications/callback`，V1.4通用提醒回执为`/api/v1/integrations/reminder-notifications/callback`，均使用独立`NOTICE_CALLBACK_TOKEN`并核对服务消息编号。接口请求与回执需由真实通知服务适配，不能把测试网关结果作真实送达。

未配置外部地脉时沿用内部事件收件箱；外部配置DIMAI_URL/TOKEN后以最小字段、稳定事件唯一键和原重试流程同步。外部地址不代表服务已验收。`GET /api/v1/admin/integration-readiness`仅管理员可看配置存在性，不返回秘密。

## 验证

`npm test`包含所有`tests/*.test.mjs`。`npm run test:browser:completion`需要已启动的隔离4321预览，详见测试脚本；不得指向生产站点。真实微信支付取消、回调通知、证书轮换、到账、短信、编解码和弱网等另在正式授权环境验收。

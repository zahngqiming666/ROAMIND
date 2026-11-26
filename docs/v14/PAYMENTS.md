# 微信支付APIv3接口交付

商户/小程序仍申请中。本轮只交付可配置接口，默认关闭；未提供真实凭据、未执行真实收退款、未声称完成商户授权或真机联调。

## 接口与接线

- `installPaymentRoutes(add)`沿用现有统一认证/事务/幂等登记器。主API将`POST /orders/:id/pay`委托`startLegacyPayment(c,b,p)`，将公开支付通知委托`paymentCallback(c,b)`，务必在JSON解析前保存`c.rawBody`原始UTF-8正文；退款通知由模块登记。
- `POST /commerce/payment-intents {line:'diy'|'service'|'tour',business_id}`仅本人、服务端核价。首次提交原子持久保存请求/操作/审计；重复提交返回同一商户单号。HTTP处理器不发付款网络请求。
- `GET /commerce/payment-intents/:id`仅本人或管理员，返回`{item,payment_params?}`。`payment_params`含appId/timeStamp/nonceStr/package/signType/paySign，可交`wx.requestPayment`；客户端成功回调仅用于刷新，不可确认实际付款。
- 管理员`POST /admin/refund-intents {payment_intent_id,amount_cents,reason,service_refund_id?}`；金额为分，必须有审批依据。可消费既有单项服务待退款记录，成功后回写该记录为executed。
- 管理员`GET /admin/refund-intents/:id`、`POST /admin/payment-intents/:id/query|retry|close`、`POST /admin/refund-intents/:id/query|retry`，维护写入需要reason。
- `GET /admin/payment-health`返回缺少配置名，不返回密钥。
- 公开通知`POST /payments/wechat/callback`、`POST /payments/wechat/refund-callback`在原事务中核验并落账，重复通知返回200。
- 后台调度调用`processPaymentJobs(env)`；应独立于浏览器每分钟运行。创建时同时登记延迟查询任务，支付未决及退款处理中持续查询，避免只依赖回调。每次最多20项，任务先持久领取60秒租约，再发微信请求；超时/验签错误保留原单号及指数退避任务。

## 配置

必须显式设置`WECHAT_PAY_ENABLED=true`和以下服务器配置：`WECHAT_APP_ID`、`WECHAT_PAY_MCH_ID`、`WECHAT_PAY_SERIAL`（商户证书序列号）、`WECHAT_PAY_PRIVATE_KEY`（PKCS8 PEM）、`WECHAT_PAY_PLATFORM_SERIAL`、`WECHAT_PAY_PLATFORM_PUBLIC_KEY`（SPKI PEM）、`WECHAT_PAY_API_V3_KEY`（32字节）、`WECHAT_PAY_NOTIFY_URL`、`WECHAT_PAY_REFUND_NOTIFY_URL`（HTTPS无参数）。平台密钥可使用微信支付官方公钥，或从已可信核验的平台证书提取SPKI公钥，并固定对应序列号。证书轮换须运维按官方可信渠道核验后更新，不能从未验签来报文自行信任证书。密钥不提交仓库。

微信登录与小程序付款必须使用同一个AppID，数据库客户身份由现有微信登录保存为`wechat:openid`，接口不接受客户端自报openid、金额或商户。

## 资金事实与恢复

支付请求、操作、退款请求、通知收件箱和唯一事实账分开记录。网络重试总用稳定`out_trade_no`/`out_refund_no`；收据ID和正文摘要拦截重复/冲突通知；平台交易ID、退款ID、意图事实唯一约束及版本事务防止重复入账。真实支付成功写原`payments`、`service_payments`或`tour_finance`，退款写原`refunds`、`service_refund_records`或`tour_finance`。订单履约确认继续遵循原合同及人工业务流程，不因客户端付款成功直接改订单。

退款累计成功加待执行不能超过原微信支付金额或业务实际净收款；异常退款保留金额占用并需人工核实，关闭才释放；成功终态不被迟到异常事件降级。退款通知官方未提供currency字段，币种继承此前已验真的CNY原交易，若上送currency则必须一致。签名、解密、主体、金额、付款人不符均不写资金事实。人工银行账与微信账冲突会阻止超收/超退并保留任务供复核，不能以接口重试修正实际银行资金差异。

关闭后的业务意图保留唯一商户单号；需要重新收款时须运维核实关闭事实和业务重开规则，当前不自动产生第二次收费单号。新环境先应用基线迁移再应用增量迁移；模块独立DDL仅供隔离测试。

## 协议依据与验证

实现依据官方[签名/验签规则](https://pay.wechatpay.cn/doc/v3/partner/4012365880)、[支付成功通知](https://pay.wechatpay.cn/doc/v3/partner/4012085146)、[退款通知](https://pay.wechatpay.cn/doc/v3/merchant/4012791906)。签名使用RSA-SHA256及精确换行串，通知核验固定平台公钥/序列号及5分钟时间窗，AES-256-GCM解密。微信正式接口仅`https://api.mch.weixin.qq.com`，禁止把客户端提供URL作为请求目标。

`node --test tests/payments.test.mjs`使用每次新生成的真实RSA测试密钥、独立Node签名验证、真实AES-GCM加密通知，网络以隔离函数代替。覆盖缺配置、请求/客户端签名、原文篡改、过期/未知序列号、密文篡改、金额不符、重复入账、退款超额/占用、官方退款字段/乱序事件及断网持久恢复。真实开户、证书材料、域名白名单、支付目录、小程序提审和真机联调仍属外部验收。

## 审核修复：退款代次与跟团资金占用

服务待退款记录关联使用部分唯一索引`payment_refund_active_service_unique`，仅`status <> 'closed'`的退款请求占用该记录；保留所有旧退款请求及原商户退款单号。微信确认CLOSED后，旧意图保持终态并把关联服务记录退回pending，管理员可使用同一`service_refund_id`、复核依据创建新的退款意图。新意图得到新商户退款单号；旧意图禁止retry。重复/迟到的旧CLOSED或ABNORMAL事件不再改动服务记录，不能把替代退款的processing/executed改回pending。已关闭意图收到矛盾SUCCESS时返回409，不自动重复落账。

跟团退款创建、提交微信前、成功事实落账前统一调用`tourRefundAllowance`：本次加其他尚未完成退款占用，不得超出扣除旅行社/平台实结资金后的余额，也不得超出已批准退改方案的剩余退款分项。结算时排除自己的预占，已成功退款由原tour_finance扣减，避免同一退款被重复占用。方案、资金事实、结算、其他待退款的快照均加入事务守卫；并发审批不能透支同一额度。人工退款与旅行社/平台结算入口同样应维护该共享边界。

若已验签真实SUCCESS与关闭终态、变更后的审批额度矛盾，回调返回409并停止资金事实写入，同时独立持久记录退款意图last_error、含微信退款流水号的`refund.reconciliation_required`审计、重新排队的查询任务，供管理员核对实际资金及替代退款。此异常记录独立于被拒绝的资金事务保存，不能假定银行资金因本地拒绝入账而未发生。后台查询遇到相同矛盾亦保留任务last_error重试，不擅自修改分项预算。

本次新增隔离回归：CLOSED→同待办替代→成功，旧事件不改替代状态、矛盾成功留审计；跟团审批分项及其他待退占用上限；派发及落账前审批变更；并发审批仅一次成功。支付专项共11项通过，无真实交易调用。旧版全局唯一索引须由正式追加迁移移除，再创建部分唯一索引，不能仅在生产重复运行CREATE TABLE IF NOT EXISTS脚本。

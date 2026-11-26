# 多轮只读旅行助手

新增server/dialogue.js、db/dialogue.schema.ts、db/ddl/dialogue.sql。主API调用 `installDialogueRoutes(add)`，主Drizzle schema收录新schema并追加生成迁移。原 `/ai/chat` 和所有旧交易接口保留。

## API

所有接口要求登录，严格本人：管理员和业务负责人也不能读写其他客户的助手会话或借会话查客户订单。

| 方法 | 路径 | 输入/返回 |
|---|---|---|
| POST | /ai/conversations | 必填model_consent:boolean，返回item |
| GET | /ai/conversations | 本人未过期items，按更新时间倒序 |
| GET | /ai/conversations/:id | 本人item及messages，按时间/插入顺序 |
| DELETE | /ai/conversations/:id | 本人删除会话及全部消息，返回deleted；已产生人工任务保留 |
| POST | /ai/dialogue | conversation_id、message；可选order_id、line=diy/service/tour |

POST /ai/dialogue返回conversation_id、answer、mode、slots、questions、sources、task_id、model_used、model（只含就绪元数据，不含密钥）及notice。模式为travel_intent/verified_knowledge/verified_model_selection/business_record/human_handoff/insufficient_evidence。所有需求字段都是草稿，不自动建立订单、改价格、支付、退款或确认可订性。

slots白名单：destination、start_date、end_date、people、budget_cents、interests。规则解析云南已知目的地、ISO日期、今天/明天/后天、数字/常用中文人数及带单位的预算。多轮保留已知字段，只追问缺项；仅补一个日期时可填先前缺失的结束日期，显式“出发/开始/改成”等则改开始日期。无法可靠理解的自然语言继续询问或转人工，禁止猜日期/价格。

每客户最多20个有效会话，每会话最多100轮，保留最近40条消息。创建后30天过期，不因聊天无限延长。接口成功处理时清理本人的过期会话（级联删除消息）；空闲用户的过期数据需部署维护任务定期清理，过期会话始终不可读写。DELETE是立即物理删除消息与同意记录，不撤销已经建立且需保留审计的客服任务。

## 国内模型和隐私

复用domestic-model.js的 `domesticJSON/domesticReadiness`。仅在会话创建明确model_consent=true且模型配置ready时可调用千问/DeepSeek，否则完全本地降级。创建新会话可重新选择同意；删除旧会话撤销其继续使用。

parse_travel_intent只收到本地解析后的白名单目的地、日期、人数、预算和兴趣重新拼成的最小文本。不会发送原始用户消息、完整历史、客户ID、订单ID、联系方式、合同或资金记录。模型结果还需通过既有国内适配器的输入溯源与字段白名单验证，不能生成自由交易事实。

知识来源仅来自已发布、已核验且未过期knowledge_articles。先在服务器按关键词匹配，模型仅在这批已有来源ID中选择；传给模型的匹配词用opaque topic编号投影，不发送用户原文、文章原文或标题，避免文章关键词夹带身份信息。模型选择后再次核验来源原版本仍已发布且未过期，并添加事务guard；撤回/变更/过期时转人工，不输出旧内容。最终answer始终由服务器取实际已核验文章content拼接，模型返回的自由答案不会被采用。无来源或非法选择时本地降级，不伪造知识。

业务上下文支持原orders/service_bookings/tour_orders，必须customer_id严格等于当前本人；读取的是实际状态和订单总额。上下文保存在本人会话内，后续每轮重新核验归属和最新订单，不发送模型。默认order_id兼容DIY，跨业务须明确line。

内部消息持久化对手机号、证件号、邮箱和“我叫/姓名”形式的姓名作脱敏；这不是通用PII分类器，因此对外模型完全不接收原始文本，不依赖单一正则作为外发保护。

## 人工跟进和验证

退款/退费、合同、投诉、变更/改期、紧急安全等风险问题，在任何外部模型调用前建立真实trip_requests和task_assignments，指派有效客服、保存必要脱敏说明并进入原审计/事件机制。同一会话仍在办理的人工任务重复使用，不为连续询问重复建单。没有可用客服时返回原NO_STAFF_AVAILABLE，不能声称已建立任务。紧急提示明确不能等待在线回复。

`runDialogue(c,body,fetcher=fetch)` 只以函数参数提供纯测试注入，不增加生产env代理/绕过开关。测试只用TEST-NOT-REAL-KEY及内存fake fetch，无真实模型调用或密钥写入。

TDD证据：最初4项因缺POST /ai/conversations而RED，后GREEN；追加单日期追问测试重现开始日期被覆盖的RED后修正。最新专项覆盖会话持久化/槽位补齐、严格本人、真实人工任务去重、未过期知识原文、显式同意和外发投影、订单上下文、20会话/100轮/40消息边界与级联删除。由主任务统一运行挂接后API、Web与原生端到端测试。

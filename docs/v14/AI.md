# 国内模型只读适配

`server/domestic-model.js`导出`domesticJSON(env,task,input,fetcher=fetch)`与`domesticReadiness(env)`。禁用、缺配置、非法提供方/地址、网络/格式错误、未知字段或输出无法溯源时统一返回`null`，由业务使用确定性规则/人工服务降级。无真实密钥、无本轮收费API调用。

## 配置

- `AI_MODEL_ENABLED=true`启用，`AI_PROVIDER=qwen|deepseek`，默认qwen。
- 千问：`DASHSCOPE_API_KEY`，`QWEN_MODEL`默认`qwen-plus`。`QWEN_BASE_URL`默认`https://dashscope.aliyuncs.com/compatible-mode/v1`；允许北京业务空间`https://<WorkspaceId>.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`。禁止国际域名、任意第三方代理、用户名/口令/参数/额外路径，禁止HTTP跳转。
- DeepSeek：`DEEPSEEK_API_KEY`，`DEEPSEEK_MODEL`默认`deepseek-flash`（正式开通时以账户可用模型复核）；固定`https://api.deepseek.com`。可选`DEEPSEEK_BASE_URL`只允许这个精确值。
- `AI_MODEL_TIMEOUT_MS`默认4000，每次限制100–8000ms；网络超时/429/5xx至多两次，其他4xx及无效结构不重复请求。
- readiness只返回提供方、配置状态和模型名，不返回密钥，ready只表示配置可用，不代表账户授权/余额/接口已联调。

## 三种任务契约

所有输入由后端授权后投影，非浏览器传入即可认为可信；候选应先经过真实资质、地点、服务日期、容量、价格有效性和访问范围过滤。

1. `select_verified_evidence`输入`{question?,text?,keywords?,sources:[{id,title?,content?}]}`。返回`{source_ids:string[]}`，最多2个且均须属于输入来源；后端依据来源原文渲染答案，模型不能返回自由文本答案或交易事实。
2. `parse_travel_intent`输入`{text,allowed_destinations:string[],allowed_interests:string[]}`，返回可选字段`{destination?,start_date?,end_date?,people?,budget_cents?,interests?}`。目的地/兴趣同时在允许列表和原文；日期需ISO原文且日期有效/前后有序；人数须原文数字加人/位；预算按原文数字元/分换算，未知不猜测。自然日期/中文人数等不能严格溯源时降级本地规则或人工确认。这些字段只是需求草稿，绝不直接产生预订/支付。
3. `explain_verified_candidates`输入`{text?,question?,candidates:[{id,reason_codes?:string[]}]}`；返回`{items:[{candidate_id,reason_codes:string[]}]}`。理由枚举固定为`verified,destination_match,date_match,capacity_match,budget_match,service_match`，每个返回理由还必须属于该候选由后端提供的reason_codes；未提供时仅允许verified。后端将代码渲染为已核验事实，模型不能输出自由解释/价格/伪造可订性。

## 数据与安全边界

请求采用Chat Completions JSON Object模式，system提示包含JSON及任务示例；响应需finish_reason=stop，无工具调用、未知键或自由文本字段。请求不定义任何工具。只发送任务所需字段，过滤客户ID、直接联系人和额外对象；正文中手机号、身份证和邮箱脱敏。源文最多3000字符，每次来源10条/候选20条，总投影最多16000字符。响应逐块读取最多32768字节，拒绝超长、截断、空白和畸形JSON。不向模型传整段客户档案或订单资金记录。

服务层可持久保存经授权的会话上下文，但传入该适配器的仍应是当前经过最小化的任务文本；不得把其他客户对话混入请求。模型结果只用于只读选择/需求提取，完整核验由业务层完成。

## 官方依据与验证

接口与地域白名单依据[阿里云兼容接口文档](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)，JSON模式依据[千问结构化输出](https://help.aliyun.com/zh/model-studio/qwen-structured-output)和[DeepSeek JSON Output](https://api-docs.deepseek.com/guides/json_mode/)。当前阿里云文档建议北京业务空间域名，原dashscope地址仍可使用；接口及密钥地域需一致。

`node --test tests/domestic-model.test.mjs`七项纯隔离测试覆盖禁用/地址控制、脱敏投影/无工具、伪造ID/自由事实/未知字段、429退避重试/超长体拒绝、候选理由与需求原文溯源。实际账户、开通模型、额度、真实延迟和生产问答质量仍需外部凭据后验收。


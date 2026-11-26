# 可替换模型网关

`server/model-adapter.js` 定义一个 HTTPS、服务端鉴权、只读的模型网关协议。默认关闭；未配置密钥时保持知识库与规则降级。**没有接通或验证任何真实模型服务。**

设置 `AI_MODEL_ENABLED=true`、`AI_MODEL_URL`、`AI_MODEL_TOKEN`、`AI_MODEL_NAME`，可选 `AI_MODEL_TIMEOUT_MS`（50—8000 毫秒，默认 4000）。网关实现者自行接入所选模型供应商。本项目不把任意供应商 API 地址当作已经兼容的网关。

POST 请求：

```json
{"task":"select_verified_evidence","model":"configured_gateway","keywords":["服务流程"],"sources":[{"id":"know_...","title":"已核验服务流程"}],"constraints":{"max_sources":2,"return_source_ids_only":true}}
```

响应：

```json
{"source_ids":["know_..."],"usage":{"input_tokens":100,"output_tokens":12,"estimated_cost_micros":80}}
```

鉴权为 `Authorization: Bearer <AI_MODEL_TOKEN>`。网关只收到命中关键词及最多五条已核验知识标题，不传用户原文、订单、电话、精确位置或全文。返回的 ID 必须来自候选清单，最多两条。应用直接呈现这些知识的已审核正文；忽略模型生成的自由文本，模型不能增加价格、库存、承诺或数据库操作。

429、5xx 和超时最多尝试两次；401 等授权失败不重试。响应体限制 16 KiB。错误、超时、错误 ID 和关闭状态均降级为当前知识原文；没有依据仍转人工。全局接口写限流同时约束此能力。`audit_log` 的 `ai.model_attempted` 记录结果、尝试次数和网关返回的可选用量/估算成本，不保存客户提问。估算成本不是账单。

测试使用受控假网关验证协议、超时状态、重试、授权失效及恶意 ID 拒绝，不代表真实供应商联调。推荐解释目前仍使用确定性模板；生成式推荐解释、向量检索和复杂对话记忆尚未实现。

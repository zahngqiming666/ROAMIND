# 游心 ROAMIND 2.0.1 API 参考

基础地址 `/api/v1`。本参考收录 448 项方法与路径。机器可读定义：[openapi.json](openapi.json)。

## 调用约定

独立部署可在 /auth/register 注册本地账号，或使用 /auth/login 登录。会话凭据使用 `Authorization: Bearer <session>`。微信客户端用 `/auth/wechat` 取得会话，员工 Web 的短期会话由服务器操作人员签发。Sites 私有部署使用平台登录会话，客户端不能自行声明管理员身份。地脉事件接收使用独立 `DIMAI_TOKEN`。

所有受认证写操作必须带 `Idempotency-Key`（不超过 150 字符）；同一用户、方法、路径、键的相同请求返回原结果，内容不同返回 409。前端网络失败会保留原键。所有写请求使用 JSON 对象。普通 JSON 请求不超过 64 KiB；项目封面随档案保存时请求上限为 128 KiB；业务附件 /files 的请求上限为 1.6 MB，原件不超过 1 MiB。Journey 大媒体遵循分片协议和独立配额。每个用户每分钟最多 90 次受认证写操作。

金额为人民币整数分；不要传入浮点元。日期为 `YYYY-MM-DD`，时间为带时区的 ISO 8601，事件时间按 UTC 存储；交易与旅程的展示时区分别取业务约定与旅程当地时区，历史补记保留已知精度。分页目前采用固定上限：目录 200，后台客户 200，通知 100，审计 200，事件 100。当前 API 不提供无限全量导出。

成功：`{request_id,item?,items?,message?,...业务字段}`。列表 `items` 是实体数组；数据表 JSON 文本在 API 中解码为对象或数组。详情组合：报价返回 `{item,items}`；订单 `{item,items,payments,changes}`；工单 `{item,actions}`；旅行方案 `{item,items}`；正式旅行时间轴 `{item,items,changes}`；`/me` 返回 `{customer,staff,permissions,integration_status}`；推荐返回 `{recommendation_id,mode,model_connected,location_used,items,message}`。文件下载返回带鉴权的二进制附件，不使用 JSON。

失败：`{error:{code,message},request_id}`。错误消息可展示给操作人员；不得把失败响应当作订单或付款成功。

| HTTP | 含义 | 常见业务错误码 |
|---|---|---|
| 401 | 身份验证失败 | UNAUTHENTICATED、WECHAT_CODE_INVALID、INTEGRATION_UNAUTHORIZED |
| 403 | 权限不足 | FORBIDDEN、SCOPE_DENIED、LOCATION_CONSENT_REQUIRED、ORIGIN_DENIED |
| 404 | 不存在或不属于当前用户 | NOT_FOUND、ROUTE_NOT_FOUND、FILE_NOT_FOUND |
| 409 | 状态或并发冲突 | INVALID_TRANSITION、QUOTE_EXPIRED、CAPACITY_UNAVAILABLE、CONCURRENT_OR_DUPLICATE、IDEMPOTENCY_CONFLICT、VERSION_CONFLICT、PAYMENT_REQUIRED、REFUND_UNRESOLVED、DUPLICATE_DISCOVERY、DUPLICATE_REVIEW |
| 422 | 参数校验失败 | VALIDATION、DATE_RANGE、BUDGET_RANGE、TERMS_REQUIRED、CONTACT_BASIS_REQUIRED、FILE_CONTENT |
| 429 | 写操作频繁 | RATE_LIMIT |
| 503 | 能力不可用 | NO_STAFF_AVAILABLE、PAYMENT_NOT_CONNECTED、WECHAT_NOT_CONFIGURED、STORAGE_UNAVAILABLE |

## 权限与业务范围

admin 拥有管理权限。reception 可接待、处理客户任务、报价、订单、工单、发现者初审及知识；planner 可规划、报价及处理授权订单；supplier_coordinator 可维护本人负责的供应商及确认授权预约；onsite 可处理授权任务、订单和工单。到期或 inactive 员工不再具备管理权限。人员授权、经营合作核验、实际收退款、奖励和审计等关键操作仅管理员可做。

客户只能操作自己的记录。普通员工受主负责人及有效任务授权范围限制；开放任务列表不返回客户编号和交接详情。所有管理写操作留审计记录。生产环境没有本地测试身份切换端点。

## 接口明细

### `GET /api/v1/health`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/config`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/me/preferences`

撤销反馈授权会清除已保存推荐历史；位置授权并不自动触发定位。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `location_consent` | 是 | boolean |
| `preferences` | 是 | Preferences |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/experiences`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

查询参数：`destination`、`category`、`season`、`budget_cents`、`audience`、`status`、`duration_minutes`、`sort`、`q`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/experiences/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/trip-requests`

至少一名成人（如填写）；日期和预算区间必须合理；无在线负责人时返回 503。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `destination` | 是 | string |
| `start_date` | 否 | string |
| `end_date` | 否 | string |
| `details` | 否 | TripRequestDetails |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/trip-requests`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/trip-requests/:id`

仅草稿、已提交、澄清或规划阶段可补充。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `details` | 是 | TripRequestDetails |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/bookings`

只接受已核验且可预约资源。缺少 request_id 时为当前用户建立新需求；人数不超过 SKU 容量。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `sku_id` | 是 | string |
| `request_id` | 否 | string |
| `date` | 是 | string |
| `people` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/bookings`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/quotes`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/quotes/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/quotes/:id/accept`

accept_terms 必须为 true；报价和所有供应商确认必须有效。到店付订单为 confirmed，银行转账订单为 awaiting_payment。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `accept_terms` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/orders`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/orders/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/orders/:id/cancel`

创建取消申请，并不表示服务已取消或退款已完成。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/orders/:id/pay`

兼容旧入口，创建本人DIY微信APIv3持久支付意图；未配置商户返回503，不写实际收款。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/payments/wechat/callback`

保留微信通知原文，校验固定平台公钥、序列号、时间戳和签名，AES-GCM解密后核对主体金额与订单归属；验真成功才原子落账，重复通知幂等。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `id` | 是 | string |
| `event_type` | 是 | string |
| `resource` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/trips`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/trips/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/trips/:id/timeline`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/notifications`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/notifications/:id/read`

仅由消息所属客户显式操作时记录 read_at。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/orders/:id/tickets`

如传 item_id，必须属于该订单。附件必须有访问权限；默认处理期限为 24 小时。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `item_id` | 否 | string |
| `category` | 否 | string |
| `description` | 是 | string |
| `attachments` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tickets`

无订单可创建一般问题或建议；有订单时必须属于当前用户。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `order_id` | 否 | string |
| `item_id` | 否 | string |
| `category` | 否 | string |
| `description` | 是 | string |
| `attachments` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/tickets`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/tickets/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tickets/:id/supplement`

confirm 用于确认结果，dispute 用于提出异议；状态由后端控制。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `note` | 否 | string |
| `confirm` | 否 | boolean |
| `dispute` | 否 | boolean |
| `attachments` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/orders/:id/reviews`

订单必须已完成。可评价整体或本订单已完成服务；同一目标只能评价一次。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `item_id` | 否 | string |
| `ratings` | 是 | Ratings |
| `comment` | 否 | string |
| `attachments` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/reviews`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/discoveries`

联系方式必须附合法持有依据；名称和地点规范化去重；授权不等于自动公开。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `destination` | 是 | string |
| `category` | 是 | string |
| `description` | 是 | string |
| `reason` | 否 | string |
| `source_url` | 否 | string |
| `contact` | 否 | string |
| `contact_basis` | 否 | string |
| `experienced` | 是 | boolean |
| `related_party` | 是 | boolean |
| `public_consent` | 是 | boolean |
| `attachments` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/discoveries`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/rewards`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/dashboard`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/staff`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/staff`

仅管理员；支持多个角色，默认离线。roles 为 admin/reception/planner/supplier_coordinator/onsite。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `customer_id` | 是 | string |
| `roles` | 是 | array |
| `areas` | 否 | array |
| `capabilities` | 否 | array |
| `expires_at` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/admin/staff/:id`

员工可修改自己的 presence（online/offline/paused）；其他权限字段仅管理员可改，不能撤销最后一个有效管理员。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `roles` | 否 | array |
| `areas` | 否 | array |
| `capabilities` | 否 | array |
| `presence` | 否 | string |
| `expires_at` | 否 | string |
| `active` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/customers`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/customers/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/leads`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/leads`

人工登记渠道线索；默认当前员工负责；负责人须在线且能力、地区匹配。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `customer_id` | 否 | string |
| `owner_id` | 否 | string |
| `channel` | 是 | string |
| `content_url` | 否 | string |
| `destination` | 是 | string |
| `summary` | 是 | string |
| `contact` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/leads/:id/assign`

需有该线索的业务范围权限；接收人员必须有效且在线。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `owner_id` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/trip-requests`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/trip-requests/:id/assign`

需有该需求的业务范围权限；接收人员必须有效且在线。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `owner_id` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tasks`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tasks`

必须关联需求或线索；目的地以关联记录为准。无 owner_id 为开放认领；任务类型 planning/supplier/reception/onsite。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `request_id` | 否 | string |
| `lead_id` | 否 | string |
| `owner_id` | 否 | string |
| `backup_id` | 否 | string |
| `type` | 否 | string |
| `destination` | 否 | string |
| `title` | 是 | string |
| `due_at` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tasks/:id/claim`

原子认领开放任务；到期、离线、暂停、地区或能力不匹配的人员不能认领。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tasks/:id/transfer`

保存交接时间、原负责人、新负责人及说明。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `owner_id` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tasks/:id/complete`

只能完成已认领或进行中的任务。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/suppliers`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/suppliers`

新档案状态为 pending，尚不进入公开目录。details 记录服务能力、合作情况及备用资源等私有业务资料。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `legal_name` | 是 | string |
| `destination` | 是 | string |
| `contact` | 是 | string |
| `details` | 否 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/suppliers/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/suppliers/:id/qualifications`

记录已经人工核验的资质及可追溯证据；系统不会自动把材料当作合法资质。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `type` | 是 | string |
| `evidence` | 是 | string |
| `expires_at` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/suppliers/:id/verify`

仅管理员；两项确认均须 true，且已有有效资质核验。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `expires_at` | 是 | string |
| `authorization_confirmed` | 是 | boolean |
| `legal_operation_confirmed` | 是 | boolean |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/suppliers/:id/suspend`

仅管理员；暂停合作并隐藏关联公开 SKU。已存在订单仍需逐项协调。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/skus`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/skus`

SKU 新建为 hidden；参考价格不能替代供应商确认价。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `title` | 是 | string |
| `destination` | 是 | string |
| `category` | 是 | string |
| `description` | 是 | string |
| `duration_minutes` | 是 | integer |
| `capacity` | 是 | integer |
| `min_price_cents` | 否 | integer |
| `details` | 是 | SkuDetails |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/skus/:id/publish`

status 为 hidden/consultation/bookable。照片来源、服务限制、取消规则等须完整；有效期不能晚于供应商核验期。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `status` | 是 | string |
| `expires_at` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/skus/:id/availability`

status 为 available/unavailable。容量不得低于已经确认占用的人数。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `date` | 是 | string |
| `capacity` | 是 | integer |
| `status` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/bookings`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/bookings`

为有权限的客户需求建立询价预约，状态 pending_inquiry。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `request_id` | 是 | string |
| `sku_id` | 是 | string |
| `date` | 是 | string |
| `people` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/bookings/:id/confirm`

从 pending_inquiry 到 awaiting_supplier，再到 confirmed；确认时金额、有效期和凭证必填，并原子占用容量。临时取消会标记已生成订单服务为异常。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `status` | 是 | string |
| `confirmed_price_cents` | 否 | integer |
| `expires_at` | 否 | string |
| `evidence` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/quotes`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/quotes`

items 是 {booking_id,service_fee_cents?} 数组。仅有效供应商确认可以报价；旧 sent 报价变为 superseded，新版本单独保存。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `request_id` | 是 | string |
| `expires_at` | 是 | string |
| `payment_mode` | 是 | string |
| `items` | 是 | array |
| `terms` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/orders`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/orders/:id/status`

状态机校验；银行转账需净收款足额，完成需有真实完成服务；取消需处理服务和退款。仅管理员可确认最终取消，约定不退款须明确事实说明。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `status` | 是 | string |
| `reason` | 是 | string |
| `refund_resolution` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/order-items/:id/status`

服务独立状态机；取消会释放容量。订单未确认时不能实际履约。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `status` | 是 | string |
| `starts_at` | 否 | string |
| `ends_at` | 否 | string |
| `details` | 否 | object |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/order-items/:id/schedule`

保存新旧时间、集合信息和注意事项，并创建站内变更通知。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `starts_at` | 是 | string |
| `ends_at` | 是 | string |
| `meeting_point` | 是 | string |
| `contact` | 是 | string |
| `notes` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/payments/manual`

仅管理员记录已实际收款的银行转账；正整数金额，不能重复流水或超收。不表示微信支付成功。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `order_id` | 是 | string |
| `provider_reference` | 是 | string |
| `amount_cents` | 是 | integer |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/refunds/manual`

仅管理员记录已实际退回的资金；退款累计不能超过原核验收款。系统不自动执行银行退款。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `payment_id` | 是 | string |
| `provider_reference` | 是 | string |
| `amount_cents` | 是 | integer |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/plans`

items 为 {title,starts_at,ends_at,sku_id?,booking_id?,details?}。未确认服务只显示 tentative；每次保存为新方案版本。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `request_id` | 是 | string |
| `title` | 是 | string |
| `items` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tickets`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tickets/:id/actions`

解决或关闭阶段需要处理结果；责任核验由管理员单独填写 unverified/supplier_confirmed/platform_confirmed/no_fault/disputed。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `status` | 是 | string |
| `note` | 是 | string |
| `result` | 否 | string |
| `responsibility` | 否 | string |
| `attachments` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/discoveries`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/discoveries/:id/review`

按发现者状态机逐步审核。核验通过后的关键阶段需管理员；公开运营必须具备内容授权及正式供应商记录。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `status` | 是 | string |
| `reason` | 是 | string |
| `supplier_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/discoveries/:id/convert`

仅管理员，把 verified 线索转为 pending 供应商并关联；仍须经营资质及产品化核验。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `legal_name` | 是 | string |
| `contact` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/rewards`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/rewards`

规则须启用；关联方线索不参加。stage 为 valid/verified/cooperation/first_fulfillment；type 为 points/voucher/gift/activity。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `discovery_id` | 是 | string |
| `stage` | 是 | string |
| `type` | 是 | string |
| `amount` | 是 | integer |
| `expires_at` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/rewards/:id/issue`

人工登记已经完成的发放，唯一线索和阶段不可重复；过期奖励不可发放。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/content`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/admin/content/:key`

key 支持 home/reminders/recommendation_weights。home 合并前端所需配置；编辑时请保留完整 home 对象。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `value` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/knowledge`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/knowledge`

status 为 draft/published。发布时需要人工核验和未来有效期；关键词匹配只引用未过期的已发布知识。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `title` | 是 | string |
| `content` | 是 | string |
| `keywords` | 否 | array |
| `status` | 否 | string |
| `expires_at` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/reminders`

创建站内提醒。微信模板尚未授权时不发送微信订阅消息。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `order_id` | 是 | string |
| `type` | 否 | string |
| `due_at` | 是 | string |
| `title` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/reminders`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/jobs/run`

仅管理员，触发到期提醒、任务升级、报价和未下单预约过期处理，以及事件同步。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/audit`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/supplier-performance`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`from`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/integrations/di-mai/status`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/integrations/di-mai/retry`

仅管理员，将未完成事件重置为待重试；已 applied 事件返回 already_applied。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `event_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/integrations/di-mai/events`

需要集成 Bearer 密钥。event_key 唯一；仅保留白名单业务字段，重复事件幂等返回。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `event_key` | 是 | string |
| `type` | 是 | string |
| `entity_id` | 是 | string |
| `payload` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/handoff`

创建真实需求及人工接待任务；无可用人员返回 503。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/chat`

只查询当前用户的订单，或返回已审核知识原文。缺少依据或涉及敏感交易转交人工；不会自动交易。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `message` | 是 | string |
| `order_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/parse-trip-request`

确定性提取目的地和人数，requires_user_confirmation=true，不自动提交需求。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `text` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/recommendations`

规则过滤、评分与真实资源解释。国内模型仅在显式同意时整理已验证理由代码；位置须事先授权，不保存坐标。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `destination` | 否 | string |
| `interests` | 否 | array |
| `date` | 否 | string |
| `end_date` | 否 | string |
| `people` | 否 | integer |
| `budget_cents` | 否 | integer |
| `location` | 否 | Location |
| `max_distance_km` | 否 | number |
| `order_id` | 否 | string |
| `product_line` | 否 | string |
| `freedom` | 否 | string |
| `model_consent` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/recommendation-feedback`

仅推荐所属用户和本次结果中的 SKU；类型 interested/not_interested/experienced/favorite/inquiry/not_suitable。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `recommendation_id` | 是 | string |
| `sku_id` | 否 | string |
| `tour_product_id` | 否 | string |
| `type` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/files`

最大 1 MiB 原始文件，JPEG/PNG/WebP/PDF；校验类型头，保存到私有存储，返回文件 ID。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `mime` | 是 | string |
| `base64` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/files/:id`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/auth/wechat`

仅独立部署。使用服务器端 AppID/Secret 调用 code2Session；返回 7 天 Bearer 会话，不返回 session_key。未配置则 503。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `code` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/auth/register`

独立账号注册

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `username` | 是 | string |
| `password` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/auth/login`

独立账号登录

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `username` | 是 | string |
| `password` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/model-policy`

平台模型准入策略

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/admin/model-policy`

更新平台模型准入策略

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `allowed_providers` | 是 | array |
| `daily_user_limit` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/model-usage`

平台级聚合调用量与已知计量

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/companion/index`

按用户授权在本地批量建立向量索引

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/companion/search`

本人主动检索原始片刻，按相关度返回候选与出处。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `q` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/companion/history`

搜索本人未删除的会话消息

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `q` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/companion/settings`

查看授权与模型状态

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/companion/settings`

保存授权和加密凭据，只返回配置状态

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `memory_consent` | 否 | boolean |
| `provider` | 否 | string |
| `model` | 否 | string |
| `api_key` | 否 | string |
| `remove_key` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/companion/aliases`

本人确认的人物及地点别名

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/companion/aliases`

确认别名对应的原始称呼

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `alias` | 是 | string |
| `canonical` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/companion/aliases/:id`

移除本人别名

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/companion/journal-layout`

根据已授权的目的地与素材类型生成手账排版预览。最多发送 8 个目的地及前 12 页的素材类型（photo、video、audio、text）。成功时返回 provider 和 design，后者包含封面主题 theme、首枚纸件 opening 和纸页布局序列 rhythm。用户在客户端确认后才保存。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `consent` | 是 | boolean |
| `places` | 是 | array |
| `pages` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/companion/connection`

向所选供应商发送一条无私人内容的测试请求

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/companion/media`

当前用户可确认说明的原始附件，按片刻和媒体标识分页

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/companion/media/suggest`

按次授权识别单个原件，返回未保存的候选

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `moment_id` | 是 | string |
| `media_id` | 是 | string |
| `confirm_original_to_qwen` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/companion/media/description`

用户确认检索说明；空白清除

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `moment_id` | 是 | string |
| `media_id` | 是 | string |
| `description` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/companion/stream`

按次发送用户输入，实时返回模型文字

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `message` | 是 | string |
| `conversation_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/tours`

已发布线路列表；只显示有效授权、资质、素材及班期。支持 q、destination、date、budget_cents。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

查询参数：`q`、`destination`、`date`、`budget_cents`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/tours/:id`

公开线路、真实每日行程、责任主体及班期；不宣称实时库存。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/travel-agencies`

旅行社资料与合作责任。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/travel-agencies`

在既有供应商档案上建立旅行社扩展，保持同一供应商 ID。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `license_number` | 是 | string |
| `license_evidence` | 是 | string |
| `contract_entity` | 是 | string |
| `payment_entity` | 是 | string |
| `refund_entity` | 是 | string |
| `responsibility` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/travel-agencies/:id/verify`

须核验既有供应商及资质，旅行社资质记录和主体责任齐全后确认。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `verified_until` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/distribution-agreements`

旅行社渠道授权及有效期。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/distribution-agreements`

记录合同/收款责任模式及素材渠道授权，不自动推定经营资格。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `agency_id` | 是 | string |
| `mode` | 是 | string |
| `evidence` | 是 | string |
| `valid_from` | 是 | string |
| `valid_until` | 是 | string |
| `channels` | 是 | array |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/distribution-agreements/:id/revoke`

撤销授权后关联线路自动退出公开目录，海报标为过期。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/media-assets`

素材及可追溯授权。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/media-assets`

登记真实图片/视频及授权凭证，未核验素材不发布。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `url` | 是 | string |
| `kind` | 是 | string |
| `author` | 是 | string |
| `license` | 是 | string |
| `evidence` | 是 | string |
| `valid_until` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tours`

全部线路管理；分角色授权。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tours`

新建草稿，未经审核不公开。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `agency_id` | 是 | string |
| `agreement_id` | 是 | string |
| `cover_asset_id` | 是 | string |
| `title` | 是 | string |
| `destination` | 是 | string |
| `days` | 是 | integer |
| `nights` | 是 | integer |
| `description` | 是 | string |
| `suitable_for` | 否 | string |
| `highlights` | 否 | array |
| `includes` | 是 | string |
| `excludes` | 是 | string |
| `cancellation_policy` | 是 | string |
| `contract_template` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tours/:id`

草稿预览包括每日行程、班期、海报与变更记录。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/admin/tours/:id`

编辑后回到草稿并增加线路修订号；旧订单快照保持，海报过期提醒。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `title` | 否 | string |
| `destination` | 否 | string |
| `days` | 否 | integer |
| `nights` | 否 | integer |
| `description` | 否 | string |
| `suitable_for` | 否 | string |
| `highlights` | 否 | array |
| `includes` | 否 | string |
| `excludes` | 否 | string |
| `cancellation_policy` | 否 | string |
| `contract_template` | 否 | string |
| `cover_asset_id` | 否 | string |
| `agency_id` | 否 | string |
| `agreement_id` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tours/:id/copy`

复制线路及行程为新草稿，不复制班期、库存、订单或发布状态。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `title` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/admin/tours/:id/itinerary`

完整替换此草稿的每日行程；坐标、距离及交通均须注明真实来源。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `days` | 是 | array |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tours/:id/status`

草稿→审核→发布；发布核验资质、授权、行程、素材、价格和班期。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `status` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tours/:id/departures`

班期与线路独立；价格未核验前只保存草稿。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `start_date` | 是 | string |
| `end_date` | 是 | string |
| `price_cents` | 否 | integer |
| `price_valid_until` | 否 | string |
| `min_people` | 是 | integer |
| `conditions` | 是 | string |
| `meeting_point` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/admin/tour-departures/:id`

班期变更清除核验；既有报名须重新确认，海报标记过期。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `start_date` | 否 | string |
| `end_date` | 否 | string |
| `price_cents` | 否 | integer |
| `price_valid_until` | 否 | string |
| `min_people` | 否 | integer |
| `conditions` | 否 | string |
| `meeting_point` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-departures/:id/verify`

仅管理员记录旅行社确认价、班期及成团条件；不产生虚构实时余位。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `evidence` | 是 | string |
| `status` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tour-bookings`

报名申请不等于订单；后端校验有效班期并派发旅行社确认任务。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `departure_id` | 是 | string |
| `people` | 是 | integer |
| `notes` | 否 | string |
| `conflict_acknowledged` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/tour-bookings`

本人跟团报名申请。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/tour-orders`

本人跟团订单独立于 DIY 订单。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tour-bookings`

授权报名待处理记录。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-bookings/:id/confirm`

工作人员复核或电话代录旅行社确认，明确证据；不冒充旅行社本人。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `status` | 是 | string |
| `confirmed_total_cents` | 否 | integer |
| `expires_at` | 否 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-bookings/:id/order`

确认有效后建立待签合同订单，快照保留产品、班期、行程及责任主体。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `contract_text` | 是 | string |
| `contract_evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tour-orders`

跟团订单及责任人员。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/tour-orders/:id`

本人或授权负责人订单、合同、快照及实际资金记录。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tour-orders/:id/accept-contract`

仅本人接受正式合同；此动作不代表付款成功。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `accept_terms` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tour-orders/:id/cancel`

本人申请取消，尚未执行退款或旅行社取消。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-orders/:id/finance`

仅管理员登记实际收款/退款凭证；限额、唯一流水和事务约束。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `amount_cents` | 是 | integer |
| `provider_reference` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-orders/:id/status`

跟团状态机独立于 DIY；确认须签合同且足额净收款，取消须净额清零或已审核退改分项全部实际结算。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `status` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tours/:id/posters`

用当前已核验线路与班期生成可追溯海报数据及品牌尺寸模板。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `departure_id` | 是 | string |
| `channel` | 是 | string |
| `target_url` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tour-posters/:id`

海报预览/导出前再次验证价格、班期和修订号，过期拒绝。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/sla-default`

选择自动派发任务的默认策略；历史任务快照不变。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `policy_id` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/suppliers/:id/response-policy`

为指定供应商约定工作时间及响应策略，优先于全局默认。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `policy_id` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/supplier-response/metrics`

最近30天供应商响应、最终确认、电话介入、实际履约与已核实投诉；没有样本不提供虚构比率。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/sla-policies`

响应时限、工作窗口及渠道配置。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/sla-policies`

创建并校验 SLA 策略。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `rule` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/admin/sla-policies/:id`

修改策略仅影响新派发任务，旧任务保留快照。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 否 | string |
| `rule` | 否 | object |
| `active` | 否 | boolean |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/supplier-members`

供应商账号绑定，仅管理员。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/supplier-members`

绑定已认证客户为供应商成员，不能获得员工权限。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `customer_id` | 是 | string |
| `expires_at` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/admin/supplier-members/:id`

撤销供应商账号即时生效。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `active` | 是 | boolean |
| `expires_at` | 否 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/supplier-tasks`

派发与真实业务关联的供应商任务；后端计算计时及工作窗口。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `reference_type` | 是 | string |
| `reference_id` | 是 | string |
| `type` | 是 | string |
| `title` | 是 | string |
| `travel_date` | 是 | string |
| `urgency` | 否 | string |
| `policy_id` | 否 | string |
| `owner_id` | 否 | string |
| `people` | 否 | integer |
| `note` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/tasks`

供应商只可读取本人有效绑定的原有业务任务，不包含客户身份资料；按需服务使用专用工作台。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/tasks/:id`

已认证且未过期的供应商任务详情。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/tasks/:id/respond`

人工收到、有效响应与最终确认分别记录。供应商本人动作留痕。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `action` | 是 | string |
| `note` | 是 | string |
| `evidence` | 否 | string |
| `confirmed_total_cents` | 否 | integer |
| `expires_at` | 否 | string |
| `version` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/supplier-response`

按供应商、任务类型、目的地、出行日、负责人、逾期分钟数筛选；指标包含样本与口径。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`supplier_id`、`type`、`destination`、`travel_date`、`owner_id`、`overdue_minutes`、`status`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/supplier-tasks/:id`

责任人员任务及通知、事件、电话跟进。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/supplier-tasks/:id/action`

转派、重发、通知主管、备用资源处理、关闭异常；均须责任范围。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `action` | 是 | string |
| `owner_id` | 否 | string |
| `note` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/call-follow-ups/:id/record`

电话结果与下一步动作必填；电话确认标记人工代录，不冒充供应商操作。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `outcome` | 是 | string |
| `note` | 是 | string |
| `next_action` | 是 | string |
| `supplier_action` | 否 | string |
| `evidence` | 否 | string |
| `confirmed_total_cents` | 否 | integer |
| `expires_at` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/supplier-tasks/:id/alternatives`

查询已核验的同地区备用供应商；启用后仍须重新派发确认任务。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/integrations/notifications/callback`

通知网关凭证鉴权；回执幂等，不把 accepted 当作送达。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `delivery_id` | 是 | string |
| `event_id` | 是 | string |
| `status` | 是 | string |
| `provider_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/health/service-automation`

只返回服务调度健康、运行来源和时间，不含业务或个人资料。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/service-config`

独立在地服务入口、最少字段和集成能力；不含私有配置。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/trip-contexts`

可选旅行背景，不会创建完整行程订单或成为服务需求前置。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `destination` | 否 | string |
| `start_date` | 否 | string |
| `end_date` | 否 | string |
| `itinerary` | 否 | object |
| `accommodation` | 否 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/trip-contexts`

读取本人可选旅行背景。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/service-demands`

可独立提交单项服务，日期地点等可稍后补充；不强制创建完整行程。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `service_type` | 是 | string |
| `description` | 是 | string |
| `destination` | 否 | string |
| `service_date` | 否 | string |
| `date_end` | 否 | string |
| `time_start` | 否 | string |
| `time_end` | 否 | string |
| `place_type` | 否 | string |
| `place` | 否 | string |
| `people` | 否 | integer |
| `budget_cents` | 否 | integer |
| `details` | 否 | object |
| `trip_context_id` | 否 | string |
| `preferred_sku_id` | 否 | string |
| `urgency` | 否 | string |
| `contact_phone` | 否 | string |
| `contact_consent` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/service-demands`

本人独立服务需求与正式预约摘要。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/service-demands/:id`

本人需求、无身份资料的事件与预约摘要。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/service-demands/:id`

仅尚未邀请或已释放候选的需求可补充；已有承接须先由客服协调释放。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 否 | integer |
| `service_type` | 否 | string |
| `description` | 否 | string |
| `destination` | 否 | string |
| `service_date` | 否 | string |
| `date_end` | 否 | string |
| `time_start` | 否 | string |
| `time_end` | 否 | string |
| `place` | 否 | string |
| `place_type` | 否 | string |
| `people` | 否 | integer |
| `details` | 否 | object |
| `budget_cents` | 否 | integer |
| `contact_phone` | 否 | string |
| `contact_consent` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/service-demands/:id/cancel`

未成立预约的需求可撤回并释放意向；正式预约须走取消售后。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/service-matches`

按具体酒店、景区、自选地点和真实档期硬过滤；结果只可咨询，不承诺预约。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `service_type` | 是 | string |
| `service_date` | 是 | string |
| `time_start` | 是 | string |
| `time_end` | 是 | string |
| `destination` | 是 | string |
| `place` | 是 | string |
| `people` | 否 | integer |
| `budget_cents` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/parse-service-demand`

提取单项服务意图，只追问匹配必要信息；不生成价格、库存或成功状态。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `text` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/service-bookings/:id/review`

仅真实完成预约可评价，同一预约不可重复；质量反馈同步地脉且不自动认定责任。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `ratings` | 是 | object |
| `comment` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/service-bookings/:id`

责任范围内正式预约与资金/政策/售后事实。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/service-bookings`

本人统一服务预约；与个体/公司供应商模式无关。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/service-bookings/:id`

本人预约、核销码、退款事实与售后记录。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/service-bookings/:id/cancel`

限制期内保留人工特殊申请；普通取消按公示快照计算，资金退款仍待实际办理。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |
| `assistance` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/service-bookings/:id/cases`

客户报告爽约、特殊情况或争议；未核实责任不自动处罚或套用不退款规则。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `description` | 是 | string |
| `evidence` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/services/workspace`

供应商按有效成员角色返回极简或增强工作台；任务只含服务判断必需信息。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/availability`

每日明确登记有空/无空；未登记不会进入该日期自动派单。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `date` | 是 | string |
| `status` | 是 | string |
| `slots` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/availability/batch`

公司供应商批量班期容量登记，权限与单日登记一致。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `dates` | 是 | array |
| `status` | 是 | string |
| `slots` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/availability/:supplier_id`

供应商档期和时间段，含真实占用。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-tasks/:id/respond`

只有同意、协商改期、拒绝；后端原子锁定，不能将同意当作预约确认。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `action` | 是 | string |
| `note` | 否 | string |
| `proposed_date` | 否 | string |
| `proposed_time` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-tasks/:id/withdraw`

已同意后无法履约须说明原因，释放意向并由平台寻找下一候选。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-tasks/:id/quote`

公司报价仅供平台与客户确认，不改变需求或生成正式预约。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `amount_cents` | 是 | integer |
| `note` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-tasks/batch`

公司可批量同意或拒绝所选任务；所有任务均校验有效成员、锁定与容量，任一无效则整体不提交。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `task_ids` | 是 | array |
| `action` | 是 | string |
| `note` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/supplier/services/hours`

公司配置营业时间，匹配时同时满足营业时间与已登记档期。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `open` | 是 | string |
| `close` | 是 | string |
| `days` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/services/offerings/:supplier_id`

公司已登记的服务项目与报价。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/services/offerings`

公司维护项目；变更进入隐藏待核验，不把自行填写视为已核验供给。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `sku_id` | 否 | string |
| `title` | 是 | string |
| `category` | 是 | string |
| `description` | 是 | string |
| `duration_minutes` | 是 | integer |
| `capacity` | 是 | integer |
| `min_price_cents` | 否 | integer |
| `details` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/services/workers/:supplier_id`

公司工作人员列表，不包含客户身份资料。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/services/workers`

公司管理员配置服务人员。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `name` | 是 | string |
| `service_types` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/services/members`

公司经理可绑定较低权限员工，不能授予平台权限或经理身份。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `supplier_id` | 是 | string |
| `customer_id` | 是 | string |
| `role` | 是 | string |
| `expires_at` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-bookings/:id/assign`

公司分配已核验能力的服务人员，并检查人员时间冲突。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `worker_id` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-bookings/:id/note`

供应商添加必要履约备注，不改变确认、价格或退款状态。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `note` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-bookings/:id/fulfill`

核销码由客户提供；开始和完成严格遵守已确认预约状态。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `action` | 是 | string |
| `code` | 否 | string |
| `evidence` | 否 | string |
| `note` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-bookings/:id/exception`

供应商反馈无法履约或客户未到场，须平台核实责任。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 否 | string |
| `description` | 是 | string |
| `evidence` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/supplier/service-bookings/:id/contact`

仅预约已确认且平台明确放行时提供履约必要联系渠道，访问留痕。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `purpose` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/service-dispatch`

需求、逐个候选、电话、逾期、售后、退款与调度健康统一看板。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/service-demands/:id`

需求完整处理资料、候选、通知、电话、事件与备用资源。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-demands/:id/assign`

明确分配实际值守人员；不因尚无人员丢弃客户初步需求。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `owner_id` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-demands/:id/dispatch`

安全释放无效承接并继续逐个邀请；已确认预约不能直接重派。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |
| `release_current` | 否 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-demands/:id/verify`

仅电话核实后正式确认；失败释放候选继续派单，同意和短信均不能替代本步骤。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `success` | 是 | boolean |
| `note` | 是 | string |
| `facts` | 否 | object |
| `total_cents` | 否 | integer |
| `payment_mode` | 否 | string |
| `terms` | 否 | string |
| `policy_id` | 否 | string |
| `customer_confirmed` | 否 | boolean |
| `customer_evidence` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-calls/:id/record`

电话开始、结果、下一步和责任人留痕；本接口不直接确认预约。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `outcome` | 是 | string |
| `note` | 是 | string |
| `next_action` | 是 | string |
| `assignee_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/admin/service-dispatch/settings`

配置单次5分钟、总30分钟等策略；历史需求保存原快照。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `invite_minutes` | 是 | integer |
| `response_minutes` | 是 | integer |
| `verify_minutes` | 是 | integer |
| `call_minutes` | 是 | integer |
| `registration_deadline` | 是 | string |
| `daily_reminder` | 是 | string |
| `last_reminder` | 是 | string |
| `channels` | 是 | array |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/suppliers/:id/service-profile`

显式配置个体/公司服务能力范围；不自动核验资质，不启用未经授权的自动确认。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `mode` | 是 | string |
| `service_types` | 是 | array |
| `areas` | 是 | array |
| `min_notice_minutes` | 否 | integer |
| `exclusive` | 否 | boolean |
| `business_hours` | 否 | object |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/supplier-members/:id/service-role`

管理员明确公司成员权限，供应商不能给自己提权。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `role` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/service-availability`

次日登记率、未登记/无空/有空三态、更新时间与实际履约样本。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/service-policies`

已配置取消政策与适用范围。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-policies`

后台明确审核退款档位、比例、基准、手续费与例外后启用，不内置未经审核的退款比例。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `service_types` | 是 | array |
| `rule` | 是 | object |
| `public_text` | 是 | string |
| `expires_at` | 是 | string |
| `reviewed` | 是 | boolean |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-policies/:id/default`

默认政策只影响新确认预约，历史公示快照保留。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-bookings/:id/payment`

仅记录已经真实收取的款项，不能替代支付或伪造微信支付。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `amount_cents` | 是 | integer |
| `provider_reference` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-refunds/:id/record`

仅实际退款后核验登记，唯一流水、累计不超过实付。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `provider_reference` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-cases/:id/review`

责任分别认定；供应商无正当理由爽约核实后全额退款、山珍礼品、暂停新派单和人工复核。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `responsibility` | 是 | string |
| `facts_verified` | 是 | boolean |
| `conclusion` | 是 | string |
| `cancel_confirmed` | 否 | boolean |
| `refund_cents` | 否 | integer |
| `fee_cents` | 否 | integer |
| `fee_evidence` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-gifts/:id/fulfill`

记录补偿礼品实际发出/送达、成本和凭证，不把承诺当已履约。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `status` | 是 | string |
| `cost_cents` | 是 | integer |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-bookings/:id/contact-release`

按具体履约需要放行/收回必要联系方式，保留审计。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `released` | 是 | boolean |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/suppliers/:id/breach-resolution`

供应商责任核实后人工复核可继续暂停、拉黑或终止合作；不自动恢复派单。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `case_id` | 是 | string |
| `action` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/services/metrics/:supplier_id`

公司经营真实样本，未发生不编造比率。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/service-supplier-metrics`

统一个体/公司供应商真实响应、履约、取消与责任表现。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/service-bundles`

仅已确认、同一客户、时间地点衔接和能力核验通过的服务可组成可执行方案。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `customer_id` | 是 | string |
| `booking_ids` | 是 | array |
| `title` | 是 | string |
| `handoff_minutes` | 是 | integer |
| `place_verified` | 是 | boolean |
| `capability_verified` | 是 | boolean |
| `connection_verified` | 是 | boolean |
| `evidence` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/service-bundles`

本人经核验的组合服务；任一预约失效时显示需重新核实。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/payment-deadlines`

已核实的付款截止记录，不以报价失效时间推定付款义务。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/payment-deadlines`

管理员根据真实付款约定录入或更正三条业务线付款截止，变更保留审计。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `line` | 是 | string |
| `business_id` | 是 | string |
| `due_at` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/media/uploads`

本人私有视频元数据列表，不暴露存储地址或他人文件。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/notification-preferences`

读取本人可撤销的外部提醒授权。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/me/notification-preferences`

仅显式授权外部提醒；站内消息保持可查看，关闭后阻止新外部投递。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `wechat` | 是 | boolean |
| `sms` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/reminder-deliveries/:id/retry`

管理员复核后重试失败投递，沿用相同消息幂等键。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/integrations/reminder-notifications/callback`

提醒网关服务端回执，凭证及服务编号双校验、事件幂等。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `event_id` | 是 | string |
| `delivery_id` | 是 | string |
| `provider_id` | 是 | string |
| `status` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/catalog/search`

带核验有效期、参考预算、时长、月份、人群与日期容量约束的在地体验筛选。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

查询参数：`q`、`destination`、`category`、`budget_min`、`budget_max`、`duration_min`、`duration_max`、`season`、`audience`、`status`、`available_on`、`party_size`、`sort`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/home-layout`

公开读取经过校验的首页入口与模块。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/home-layout`

管理员首页入口编辑配置。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/admin/home-layout`

保存有边界的站内入口、授权摄影、模块与审计。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `entries` | 是 | array |
| `modules` | 是 | array |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/reminder-rules`

提醒规则及最近投递结果，不把网关受理视作送达。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/reminder-rules`

创建提醒规则。外部渠道需要分别授权模板和服务端网关。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `type` | 是 | string |
| `trigger` | 是 | string |
| `hours_before` | 是 | integer |
| `channels` | 是 | array |
| `conditions` | 否 | object |
| `active` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/admin/reminder-rules/:id`

带版本校验修改或停用提醒规则。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `name` | 是 | string |
| `type` | 是 | string |
| `trigger` | 是 | string |
| `hours_before` | 是 | integer |
| `channels` | 是 | array |
| `conditions` | 否 | object |
| `active` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/media/uploads`

创建私有视频分片会话，32MiB上限，分片32KiB，24小时有效。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `mime` | 是 | string |
| `size` | 是 | integer |
| `sha256` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/media/uploads/:id/chunks/:index`

仅上传者可写固定位置分片，内容寻址避免并发覆盖，重复分片校验。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `base64` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/media/uploads/:id/complete`

核验分片长度、MP4/WebM文件头与完整哈希后完成。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/media/:id`

认证私有视频，按HTTP Range返回授权分片，不暴露存储地址。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/internal/maintenance`

专用服务端调度令牌调用；可供独立定时器调用，不能使用客户会话替代。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/integration-readiness`

管理员接入就绪状态，仅返回配置存在性，不返回任何密钥。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/commerce/payment-intents`

创建持久微信JSAPI支付请求；仅本人且服务端核价。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `line` | 是 | string |
| `business_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/commerce/payment-intents/:id`

本人支付状态及已签名小程序支付参数。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/payment-health`

微信支付配置检查，不暴露密钥。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/refund-intents`

管理员复核后创建持久退款请求并保留审核依据。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `payment_intent_id` | 是 | string |
| `amount_cents` | 是 | integer |
| `reason` | 是 | string |
| `service_refund_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/refund-intents/:id`

管理员查询退款请求及服务端任务状态。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/payment-intents/:id/query`

记录管理员支付维护请求，由后台持久任务执行。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/payment-intents/:id/retry`

记录管理员支付维护请求，由后台持久任务执行。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/payment-intents/:id/close`

记录管理员支付维护请求，由后台持久任务执行。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/refund-intents/:id/query`

记录管理员支付维护请求，由后台持久任务执行。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/refund-intents/:id/retry`

记录管理员支付维护请求，由后台持久任务执行。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/payments/wechat/refund-callback`

验签并解密退款通知后落原资金账。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/tour-orders/:id/aftercare`

本人或订单负责人读取售后证据、评价、报价及结算事实。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/tour-bookings/:id`

本人或负责人读取报名及关联订单。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tour-orders/:id/tickets`

针对原跟团订单建立售后工单；不创建资金事实。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `category` | 是 | string |
| `description` | 是 | string |
| `evidence` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tour-tickets/:id/evidence`

追加证据保留历史；已关闭工单不可修改。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `note` | 是 | string |
| `evidence` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-tickets/:id/status`

负责人核实责任并逐步处理；结论及证据齐备才能结案。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `status` | 是 | string |
| `responsibility` | 是 | string |
| `result` | 否 | string |
| `evidence` | 否 | array |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/tour-orders/:id/reviews`

仅本人对已完成且行程已结束的订单评价一次。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `rating` | 是 | integer |
| `comment` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/tour-policies`

已审核的跟团退改政策；无政策时不推定比例。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-policies`

管理员按合同审核分档政策；不内置责任分摊比例。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `public_text` | 是 | string |
| `rule` | 是 | object |
| `evidence` | 是 | string |
| `expires_at` | 是 | string |
| `reviewed` | 是 | boolean |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-orders/:id/cancellation-quotes`

冻结订单合同及经审核政策；报价不执行退款，责任分配须凭证。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `refund_cents` | 是 | integer |
| `agency_cents` | 是 | integer |
| `platform_cents` | 是 | integer |
| `policy_id` | 否 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-cancellation-quotes/:id/approve`

管理员批准已核实退改方案，仍不产生真实资金。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-cancellation-quotes/:id/reject`

驳回/撤销未结算方案以重新核实；已有结算不可撤销。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/tour-orders/:id/settlements`

核验实际退款/旅行社/平台结算凭证；退款仅入原tour_finance一次。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `quote_id` | 是 | string |
| `kind` | 是 | string |
| `amount_cents` | 是 | integer |
| `provider_reference` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/operations`

管理员跨DIY/单项/跟团统一经营实收退款统计。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/operations/suppliers/:id`

供应商全业务响应/履约/投诉/评价/历史价格与复核观察。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/supplier/operations/:id`

公司管理成员仅可读取自己供应商汇总，不含客户身份。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/operations/suppliers/:id/observations`

供应商风险/价格观察记录，需人工复核后结论。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `note` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/operations/observations/:id/review`

管理员复核观察；保留原记录。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `status` | 是 | string |
| `conclusion` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/operations/suppliers/:id/prices`

保存有证据的可比SKU价格观察，不回填虚构历史。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `sku_id` | 是 | string |
| `amount_cents` | 是 | integer |
| `observed_at` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/operations/channels`

渠道成本、来源、隐私去重访客与经核验漏斗。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/operations/channels`

维护渠道来源，复用旧线索渠道标识。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `source` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/operations/campaign-costs`

记录有凭据的实际投放成本。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `channel_id` | 是 | string |
| `campaign` | 是 | string |
| `amount_cents` | 是 | integer |
| `spent_on` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/operations/referrals`

创建稳定来源链接，二维码可编码返回url。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `channel_id` | 是 | string |
| `campaign` | 是 | string |
| `target_path` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/referrals/:id`

公开来源落地页，仅返回站内目标。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/attribution/events`

显式同意的最小访问统计；拒绝身份/IP/任意属性。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `referral_id` | 是 | string |
| `event` | 是 | string |
| `anonymous_token` | 是 | string |
| `consent` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/operations/conversions`

人工核验线索/订单来源，不允许访客自报成交。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `referral_id` | 是 | string |
| `line` | 是 | string |
| `business_id` | 是 | string |
| `evidence` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/ai/conversations/:id/consent`

本人显式调整本会话的国内模型授权。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `model_consent` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/journey-conversation`

打开本人旅程的独立私密对话，重复打开返回原会话。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `journey_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/conversations`

建立本人会话；是否同意国内模型处理最小字段必须明确选择。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `model_consent` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/ai/conversations`

本人旅程与归档会话及未过期普通会话；按旅程分组，不允许员工越权读取。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/ai/conversations/:id`

本人会话消息；旅程与归档会话保留现有完整历史至删除，普通会话保存30天及最近40条。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/ai/conversations/:id`

本人删除会话、消息及模型同意记录；既有人工作业任务保留审计。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/ai/dialogue`

本人多轮只读助手，保留需求草稿；无模型同意或配置时确定性降级。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `conversation_id` | 是 | string |
| `message` | 是 | string |
| `order_id` | 否 | string |
| `line` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/media/:id/bind`

上传者或管理员将完成的视频显式关联本人业务，支持证据授权。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `business_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/media/:id/bind`

上传者或管理员撤回显式业务授权，保留历史关联审计。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `business_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/media/:id/bindings`

上传者/管理员查看全部显式关联，工作人员仅查看自身负责且有权限的关联。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/business-media`

本人/管理员/实际负责人读取显式绑定且完成的视频元数据，无存储地址。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`kind`、`business_id`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/moments/:id/move`

作者把已保存片刻归入本人或可编辑旅程；不改原文时间原件，移入后仅自己可见，并撤回旧分享与授权。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `journey_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/me/profile`

仅修改本人昵称或头像；头像限本人已上传且仍可读取的1MB内JPEG、PNG、WebP，不覆盖其他偏好。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name?` | 否 | string,avatar_file_id? |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/avatar`

仅本人当前头像；使用当前绑定文件、鉴权和禁止缓存，不提供公开链接。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-orders`

本人真实服务与跟团业务记录，kind=all/services/tours，默认24条；正式跟团订单替代对应报名，未知价格为null。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`kind`、`limit`、`cursor`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/me/deletion`

本人15天注销安排与可撤回状态、实际支持电话和最小保留范围。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/me/deletion`

安排15天后注销，原因可跳过。未结订单、服务或未解除工作身份会阻止安排；不会立即停用账号。旧/me/deactivate为兼容别名。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `confirm` | 是 | string |
| `reason` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/me/deactivate`

安排15天后注销，原因可跳过。未结订单、服务或未解除工作身份会阻止安排；不会立即停用账号。旧/me/deactivate为兼容别名。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `confirm` | 是 | string |
| `reason` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/me/deletion/cancel`

在15天缓冲期结束前主动撤回注销；过期后不能撤销已开始的数据清理。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-capture-context`

仅本人的最近已知行政区与前24条待补地点记录，均排除已删除或撤权旅程。最近按保存顺序，不改写记录的发生时间。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-profile`

当前可访问的真实旅程数和本人私密珍藏数；不包含订单、社交关注或虚构数字。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-treasures`

本人私密收藏的仍可访问Journey，cursor/limit分页；封面按当前Moment和媒体权限投影。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`limit`、`cursor`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-treasures`

私密收藏当前可访问Journey，相同本人/旅程幂等；不修改旅程、订单或公开范围。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`limit`、`cursor`。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `journey_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-treasures/:id`

仅本人按版本移除自己的珍藏引用；旅程失效后仍可清理引用，不删除旅程或Moment。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys`

本人及有效同行成员的旅程，默认每页30条；cursor/limit游标分页。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys`

创建独立、默认私密的旅程，不要求订单、目的地或日期。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `title` | 否 | string |
| `color` | 否 | string |
| `destination` | 否 | string |
| `start_date` | 否 | string |
| `end_date` | 否 | string |
| `timezone` | 否 | string |
| `client_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/from-source`

仅将本人旧需求/旅行背景关联为独立旅程；dry_run返回预演，稳定来源不重复转换，不生成经历。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `source_type` | 是 | string |
| `source_id` | 是 | string |
| `dry_run` | 否 | boolean |
| `timezone` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys/:id`

读取独立旅程。运营角色不获得私人档案权限。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/journeys/:id`

按当前版本修改旅程信息，保留旧业务关联与个人记录所有权。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `title` | 否 | string |
| `color` | 否 | string |
| `destination` | 否 | string |
| `start_date` | 否 | string |
| `end_date` | 否 | string |
| `timezone` | 否 | string |
| `client_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journeys/:id`

仅创建者软删除容器；所有作者的个人Moment仍保留并可从本人档案读取。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys/:id/days`

按需建立的日期页，默认31项，最大366项/页；旅程长度不受限制。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/days`

按需保留本人日期与空白，默认私密；仅显式members日期说明对同行可见。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `local_date` | 是 | string |
| `intentional_blank` | 否 | boolean |
| `note` | 否 | string |
| `visibility` | 否 | string |
| `client_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys/:id/moments`

本人及明确对同行可见的Moment；cursor/limit分页，day可按当地日期过滤。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/moments`

保存个人原始记录，允许无标题、无文字、未知日期或明确空白。保存不会自动分享。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `text` | 否 | string |
| `emotion` | 否 | string |
| `place` | 否 | object |
| `companions` | 否 | array |
| `occurred_at` | 否 | string |
| `local_date` | 否 | string |
| `timezone` | 否 | string |
| `time_precision` | 否 | string |
| `intentional_blank` | 否 | boolean |
| `location_pending` | 否 | boolean |
| `visibility` | 否 | string |
| `media_ids` | 否 | array |
| `client_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/moments`

本人记录档案；包含退出或删除共同旅程后仍归本人所有的Moment。cursor/limit分页。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`kind`、`location_pending`、`limit`、`cursor`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/moments/:id`

作者可读取原文与修改历史；有效同行成员只能读明确共享的当前版本。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/moments/:id`

仅作者修改当前内容并新增版本；original_text不可改写，私有原文不交给其他同行。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `text` | 否 | string |
| `emotion` | 否 | string |
| `place` | 否 | object |
| `companions` | 否 | array |
| `occurred_at` | 否 | string |
| `local_date` | 否 | string |
| `timezone` | 否 | string |
| `time_precision` | 否 | string |
| `intentional_blank` | 否 | boolean |
| `location_pending` | 否 | boolean |
| `visibility` | 否 | string |
| `media_ids` | 否 | array |
| `client_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/moments/:id`

仅作者按版本软删除个人记录，保留同步墓碑与审计。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-media/quota`

本人媒体逻辑用量、上传预留、实际配置与待物理清理状态；不限制文字记录。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-media`

本人媒体管理列表，含未绑定原件与上传状态；cursor/limit分页，无存储地址。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-media/uploads`

创建私有可续传上传会话，按用户哈希去重并原子预留额度。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `mime` | 是 | string |
| `size` | 是 | integer |
| `sha256` | 是 | string |
| `client_id` | 是 | string |
| `journey_id` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-media/uploads/:id`

本人会话状态与已接收分片，用于重启后续传；过期不影响已保存原件。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/journey-media/uploads/:id/chunks/:index`

固定32KiB分片，校验长度和重复分片hash；内容寻址存储，权限与状态在提交时再次检查。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `base64` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-media/uploads/:id/complete`

验证全部分片、整体hash和真实容器结构后保存唯一原件版本；不伪称完成转码。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-media/uploads/:id`

取消未完成上传并释放预留，物理对象进入可重试清理；已经ready时不会删除去重成品。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-media/:id`

当前作者/显式可见Moment授权下的安全媒体元数据，不提供永久公开原片地址。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-media/:id/content`

认证读取真实原件，支持单段HTTP Range，所有内容禁止共享缓存；管理员不获得私人媒体权限。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-media/:id`

作者明确删除媒体，撤销所有引用读取并释放逻辑额度；实际对象清理有独立可重试状态。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/sync`

单条离线操作同步：复用原Journey/Moment验证、版本、墓碑与权限。Idempotency-Key等于op_id；创建必须有稳定client_id。409由客户端保留副本并读取当前云端，不能自动覆盖。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `op_id` | 是 | string |
| `action` | 是 | string |
| `entity_id` | 否 | string |
| `journey_id` | 否 | string |
| `payload` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/invitations`

仅创建者向明确的已知账号发送同行邀请；链接不是访问凭证。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `target_customer_id` | 是 | string |
| `role` | 是 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-invitations`

本人收到或发出的定向邀请。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-invitations/:id`

仅邀请双方可查看有效容器的最小邀请详情。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-invitations/:id/accept`

按当前版本处理本人定向邀请。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-invitations/:id/decline`

按当前版本处理本人定向邀请。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-invitations/:id/revoke`

按当前版本处理本人定向邀请。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys/:id/members`

有效同行成员；self_member 独立于分页用于本人退出版本。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/journeys/:id/members/:member`

仅创建者修改非创建者成员角色。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `role` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journeys/:id/members/:member`

创建者移除成员并撤回该作者旧分享，个人原文保留。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/leave`

本人退出，旧分享转回私密；重新加入也不会自动恢复分享。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/companions`

私人同行注记；账号关联必须由已接受同行邀请的目标另行同意。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `name` | 是 | string |
| `target_customer_id` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys/:id/companions`

本人创建或受邀关联的私人同行注记。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-companions`

本人收到或创建的同行账号关联请求。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-companions/:id`

仅关联双方及有效同行关系可读。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-companions/:id/request`

处理私人同行账号关联，关联不会改变记录可见范围。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `target_customer_id` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-companions/:id/accept`

处理私人同行账号关联，关联不会改变记录可见范围。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `target_customer_id` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-companions/:id/decline`

处理私人同行账号关联，关联不会改变记录可见范围。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `target_customer_id` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-companions/:id/revoke`

处理私人同行账号关联，关联不会改变记录可见范围。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `target_customer_id` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-companions/:id`

本人删除私人同行注记并撤回账号关联。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/shares`

建立明确选择的固定分享草稿，保存不等于发布。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `selection` | 是 | array |
| `settings` | 否 | object |
| `title` | 否 | string |
| `scope` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/moments/:id/shares`

作者从个人档案另建独立单片刻分享。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `selection` | 是 | array |
| `settings` | 否 | object |
| `title` | 否 | string |
| `scope` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-shares`

本人分享管理列表。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-shares/:id`

本人分享管理详情，不向管理员开放私人快照。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/journey-shares/:id`

修改草稿使旧预览失效。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `selection` | 否 | array |
| `settings` | 否 | object |
| `title` | 否 | string |
| `scope` | 否 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/preview`

持久化实际白名单预览，发布需提交此预览摘要。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-shares/:id/html`

本人下载前核对的单文件 HTML；只包含已预览选择，不发布链接。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/publish`

仅立即发布已看过的当前预览；不自动扩大选择。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `preview_hash` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/revoke`

立即撤销后续页面、JSON和媒体访问。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/published-journeys/:token`

只返回发布白名单，私有和同行范围需要当前身份。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/published-journeys/:token/media/:asset`

仅本分享绑定的选定原件，读取后再次检查授权。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/moments/:id/share-grants`

仅作者授予指定片刻版本的额外发布许可，可撤销。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `moment_version` | 是 | integer |
| `publisher_id` | 是 | string |
| `scope` | 是 | string |
| `mode` | 是 | string |
| `public_caption` | 否 | string |
| `confirm_unredacted` | 否 | boolean |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-share-grants`

本人收到或授予的指定版本发布许可。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-share-grants/:id`

仅授权双方查看许可。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-share-grants/:id/revoke`

仅作者撤销指定版本公开许可。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/published-journeys/:token/reports`

举报当前可见分享；举报本身不自动撤下。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `reason` | 是 | string |
| `client_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-share-reports`

运营只获得举报和已发布的裁剪视图。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/takedown`

运营撤下已发布的链接或公开分享，不能查看私人原始资料。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/appeal`

作者针对撤下提出真实申诉，不自动恢复访问。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-share-appeals`

运营申诉待办，仅含公开分享管理字段。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-share-appeals/:id/resolve`

人工复核恢复或驳回，恢复仍受来源与授权约束。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `decision` | 是 | string |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-services/catalog`

当前核验有效的真实多产品线服务。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-services/mine`

仅本人原有预约及订单，不创建购买事实。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-services/references/:kind/:id`

权限与核验后只返回安全服务投影。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-services/references/:kind/:id/metrics`

原业务事实聚合及明确样本口径。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys/:id/services`

只有本人能读取自己的服务节点。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/services`

仅关联真实服务，不发起交易或外传私人记录。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `business_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/moments/:id/services`

只有本人能读取自己的服务节点。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/moments/:id/services`

仅关联真实服务，不发起交易或外传私人记录。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `business_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-service-links`

本人的私密服务关联档案。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-service-links/:id`

读取本人关联。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-service-links/:id`

仅删除私人关联，不取消真实预约订单。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-service-favorites`

持久化的本人服务收藏。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-service-favorites`

收藏当前真实可用服务。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `kind` | 是 | string |
| `business_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-service-favorites/:id`

本人取消收藏。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journeys/:id/plan`

本人私密独立计划；不读取任何实际片刻内容。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/journeys/:id/plan`

保存明确填写的私人计划，版本0用于首次创建。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `plan` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journeys/:id/plan`

删除私人计划并撤销其复制许可，不删除旅行片刻或订单。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journeys/:id/plan/shares`

只建立明确填写标题的计划分享草稿；原发布确认与计划复制授权仍是独立步骤。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `title` | 是 | string |
| `scope` | 是 | string |
| `expires_in_hours` | 否 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-shares/:id/copy-template`

本人复制许可与最近预览，未许可时为null。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/copy-template/preview`

单独预览作者明确选择的公开计划，不改变现有复制许可。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `plan_version` | 是 | integer |
| `selection` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/copy-template/allow`

作者确认已看过的计划白名单并允许复制，原许可同时撤销。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `template_id` | 是 | string |
| `version` | 是 | integer |
| `preview_hash` | 是 | string |
| `confirm_public_plan` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-shares/:id/copy-template/revoke`

作者撤销复制许可，已复制的本人计划不被回收。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `template_id` | 是 | string |
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/published-journeys/:token/copy-template`

只读已明确允许复用的计划白名单，无原经历和身份。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-copies/preview`

本人在创建前调整日期预算和结构，不产生经历或交易。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `token` | 是 | string |
| `template_version` | 是 | integer |
| `plan` | 否 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-copies/confirm`

按同一操作原子创建默认私密的计划草稿与根/父来源。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `preview_id` | 是 | string |
| `preview_hash` | 是 | string |
| `client_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-memory/today`

回看本人明确日期的往年今日

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-memory/years`

本人真实记录的年份索引

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-memory/years/:year`

本人年度记录与定义明确的统计

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-memory/search`

五条件检索本人原记录

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-memory/settings`

独立的回看偏好和通知设置

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/journey-memory/settings`

明确同意或修改回看设置

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `learning_enabled` | 是 | boolean |
| `notifications_enabled` | 是 | boolean |
| `quiet_enabled` | 是 | boolean |
| `quiet_start` | 是 | string |
| `quiet_end` | 是 | string |
| `timezone` | 是 | string |
| `preferences` | 是 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-memory/preferences`

清除回看偏好并停止标签统计

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-memories`

明确选取本人片刻生成独立整理稿

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `moment_ids` | 是 | array |
| `title` | 否 | string |
| `client_id` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-memories`

本人整理稿分页

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-memories/:id`

读取整理稿并重验当前来源

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PATCH /api/v1/journey-memories/:id`

只编辑整理稿备注而不改原记录

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `title` | 否 | string |
| `notes` | 否 | string |
| `entries` | 否 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-memories/:id/accept`

接受本人整理稿

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-memories/:id/reject`

拒绝本人整理稿

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-memories/:id`

删除独立整理稿

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/journey-exports`

创建本人档案认证下载任务；15分钟有效，无公开URL、无原文临时包。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `journey_id?` | 否 | string |
| `format` | 是 | string |
| `include_media` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-exports`

分页读取本人的导出任务与失效状态。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-exports/:id`

读取本人导出任务状态。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `DELETE /api/v1/journey-exports/:id`

撤销导出任务，后续下载和仍在生成的流不再提供数据。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/journey-exports/:id/download`

按本人认证下载流式JSON或真实媒体ZIP；逐记录和媒体重验，禁止缓存。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/health/automation`

仅返回调度健康与服务器时间，不含客户或业务资料；私有站点仍受平台访问边界保护。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/visual-config`

首页双产品线视觉、摄影和模块；独立于原有首页配置。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/admin/visual-config`

维护首页视觉，保留原有内容配置和历史记录。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `title` | 是 | string |
| `subtitle` | 是 | string |
| `hero` | 是 | string |
| `secondary_image` | 是 | string |
| `editorial_image` | 是 | string |
| `modules` | 是 | array |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/desk/tenants`

已授权企业和项目。平台管理员可见全部企业。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/desk/:id/profile`

查看所属项目草稿和已发布版本。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/desk/:id/profile`

经理保存项目资料和授权封面，保留已发布版本。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `name` | 是 | string |
| `destination` | 是 | string |
| `cover` | 否 | object |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/desk/:id/review`

提交审核、发布、退回、撤下已发布内容。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `version` | 是 | integer |
| `action` | 是 | string |
| `note` | 否 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/travel/projects`

已发布且当前资质有效的项目介绍。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/travel/projects/:id/cover/:digest`

仅返回当前已发布并仍有资质的项目封面。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/desk/:id/work`

项目内业务检索、筛选、分页及业务统计。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/desk/:id/departures/:departure`

已配置名额、占用情况和凭证。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/desk/:id/allocations`

读取本项目最近一百个班期的配额编辑模板。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/desk/:id/allocations`

将同一企业的多项配额变更在一个事务中保存。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `rows` | 是 | array |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `PUT /api/v1/desk/:id/departures/:departure`

根据企业确认配额维护容量，不能减少至实际占用以下。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `capacity` | 是 | integer |
| `evidence` | 是 | string |
| `version` | 是 | integer |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/support/options`

本人进行中的工单与该工单唯一当前有效的受理人。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/support/grants`

给本人单条片刻的当前版本指定字段、指定工单受理人和有效期。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `moment_id` | 是 | string |
| `moment_version` | 是 | integer |
| `staff_id` | 是 | string |
| `ticket_id` | 是 | string |
| `fields` | 是 | array |
| `expires_at` | 是 | string |
| `confirm` | 是 | boolean |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/support/grants`

本人历史授权及逐条入口，只返回授权元数据。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/support/grants/:id/revoke`

主人随时撤销支持授权。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/support/grants/:id/history`

主人查看谁在何时通过该授权读取了数据。仅记录事件与字段，不保留原文。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/support/inbox`

只列分配给自己的有效逐条授权，无权查看私人档案列表。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/support/inbox/:id`

仅被授权且当前负责工单的工作人员可查看选定字段；每次读取提交审计后再响应。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/auth/logout`

撤销当前 Bearer 会话；Sites 浏览器登出使用平台 /signout-with-chatgpt 路由。

认证：客户会话；管理路径另须角色及业务范围校验。

请求 JSON：`{}`（无请求字段的操作）；具体外部能力以服务端配置为准。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/staff/recommendations`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

查询参数：`destination`、`type`。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/skus/:id/availability`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/skus/:id/price-rules`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `POST /api/v1/admin/skus/:id/price-rules`

价格规则作为询价参考，仍须本次供应商确认。

认证：客户会话；管理路径另须角色及业务范围校验。

| 请求字段 | 必填 | 类型 |
|---|---|---|
| `valid_from` | 是 | string |
| `valid_until` | 是 | string |
| `rule` | 是 | PriceRule |
| `reason` | 是 | string |

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/admin/suppliers/:id/alternatives`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：客户会话；管理路径另须角色及业务范围校验。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

### `GET /api/v1/openapi`

查询结果使用 Success 响应包，实体字段见数据库实体定义和 docs/API.md。

认证：公开读取或接口描述中指定的独立集成凭证/微信通知验签。

响应：常规JSON接口200时使用上述成功包；媒体和档案下载按Content-Type返回字节流；业务异常使用错误包。实体完整列定义见 `openapi.json#/components/schemas`，敏感字段按接口权限裁剪。

## 嵌套对象

`TripRequestDetails`：adults、children、budget_min、budget_max、budget_range、transport、stay、interests、wishes、avoid、special_needs、notes、attachments、privacy_consent_at。首期允许后续补充，非必要字段可以不填。

`SkuDetails`：image_url、image_source、audience、safety_notes、booking_requirements、cancellation_policy 必须完整才能发布；pay_on_arrival 为供应商已经同意的付款条件。可选 seasons（月份数组）、audiences、tags、latitude、longitude。私有合作信息应存入供应商档案，不放在公开产品详情中。

`Ratings`：agreement、quality、communication、timing、transparency、overall 均为 1–5 整数。

`home`：title、subtitle、hero、destination、support_phone、modules、categories、destinations、reward_rules。模块允许 journey/inspiration/experiences/discovery；reward_rules 包括 enabled、description、max_amount。`reminders` 包括 enabled、hours_before。`recommendation_weights` 包括 interest、location、budget、history、quality。

状态图、联调流程和取消退款例见 [ARCHITECTURE.md](ARCHITECTURE.md) 与 [OPERATIONS.md](OPERATIONS.md)。

## 私人档案边界

私人档案由主人授权，系统角色本身不能读取。本人可对具体工单及其受理人开放一条特定版本片刻的选定字段，并随时撤销。每次查阅记入审计。第二阶段独立模型、授权分享、复制和来源规则见 [数据与隐私](next-stage/API-DATA-PRIVACY.md)。
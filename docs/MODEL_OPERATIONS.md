# 平台模型策略与用量

在本机运营工作台以平台管理员身份进入「模型策略与用量」，地址为 `/model-operations.html`。项目方、供应商、普通用户和没有平台管理权限的客服不能读取统计或更改准入策略。

策略默认允许通义千问、DeepSeek，每个账号每天最多发起 100 个受控请求。管理员可以停用单家或全部供应商，或者将上限设为 0。策略以版本号更新，防止覆盖另一位管理员的修改。修改行为进入操作审计。

受控调用在业务授权及重放判定之后、实际联网之前执行 `admitModelRequest`。SQLite 在同一条写语句中读取当前策略、核对账号当日计数并记录本次准入。按 UTC 的日期与账号分别核算，所有受控功能共享该账号的总额。供应商收到请求后可能实际计费，即使出现错误，也不会返还本次准入次数。离线记录、确定性检索不占用模型额度。

只有供应商确实返回计量时才调用 `recordModelUsage`，未知 token 数保持空，真实零值保留 0。统计按日期、供应商、用途汇总，并显示有计量的覆盖次数。请求次数无法换算成费用，金额保留未知。后台页面和报告 API 均不提供用户身份、对话原文、附件、凭据或逐请求明细。

| API | 用途 |
|---|---|
| GET /api/v1/admin/model-policy | 当前供应商准入、每账号日配额、策略版本 |
| PUT /api/v1/admin/model-policy | 提交 version、allowed_providers、daily_user_limit |
| GET /api/v1/admin/model-usage?days=7 | 最近 1 至 365 个 UTC 自然日的用量汇总 |

数据表和索引由 0029_model_policy.sql 迁移，回归用例在 tests/roamind-model-policy.test.mjs。

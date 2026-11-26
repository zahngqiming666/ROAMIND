# 供应商响应与通知运行规则

## 计时与状态

默认首响 30 分钟；15 分钟提醒、25 分钟升级提醒、30 分钟记响应逾期并创建应在 10 分钟内开始的电话任务。默认工作窗口北京时间每天 09:00–18:00，可配置工作日及起止时间；普通任务只消耗工作窗口分钟。紧急任务按自然时间。默认普通最终确认 120 分钟，紧急最终确认 30 分钟；最终截止与首响截止分别保存。

点击“记录已收到”只保存收到事实；“收到，正在处理”等人工有效响应才写首响时间。处理中仍会继续检查最终确认截止。最终确认要求人工证据、确认金额和有效期；电话代录记录 operator/phone_proxy 来源，不冒充供应商本人。确认后仍可报告履约或异常。超时之后的处理保留逾期事实。

策略修改只影响新任务，旧任务保留策略快照。`#studio/policies` 可选择自动派发默认策略；指定供应商策略通过 `/admin/suppliers/:id/response-policy` 配置，优先于全局默认。工作时间与值守负责人须按真实合作约定维护。

## 真实通道状态

站内通知写入有效供应商成员的站内收件箱，送达不代表阅读。微信、短信使用 HTTPS 通知网关适配；没有配置时明确记录 `CHANNEL_NOT_AUTHORIZED`，不会伪称官方送达。网关已接收为 `accepted`；真实送达回执才记 `delivered`。发送失败按退避重试，最多 3 次；相同任务、阶段与渠道去重，领取发送任务使用租约防重复。

一个通知阶段全部渠道失败即创建电话任务，不等待 30 分钟。没有适任在线人员时记录未分配并通知责任人；任务未在 10 分钟内开始会升级给管理员。实际打电话和接听由人员执行，系统不会伪造呼叫结果。

服务端配置：

```dotenv
SMS_GATEWAY_URL=https://your-authorized-gateway.example/sms
SMS_TOKEN=
SMS_TEMPLATE_ID=
WECHAT_NOTICE_GATEWAY_URL=https://your-authorized-gateway.example/wechat
WECHAT_NOTICE_TOKEN=
WECHAT_NOTICE_TEMPLATE_ID=
NOTICE_CALLBACK_TOKEN=
```

这些地址是部署方实现并获得授权的网关，不是现成官方直连接口。不要把示例域名当可用服务。网关 POST 使用 Bearer 凭证，包含 delivery_id、template_id、supplier_id、task_reference、stage、deadline、authenticated_path、access_expires_at；`Idempotency-Key` 为 delivery_id。网关须把 supplier_id 映射到已核验且已授权的手机号或微信订阅对象，并返回 `{ "message_id": "真实服务商编号", "status": "accepted" }`。不发送完整客户资料。

回执 POST `/api/v1/integrations/notifications/callback`，使用 `Authorization: Bearer <NOTICE_CALLBACK_TOKEN>`，内容为 delivery_id、event_id、provider_id、status（delivered 或 failed）。核对消息归属并按 event_id 去重，原始运营轨迹保留。对接网关还须实际验证授权、模板、供应商同意、送达和供应商手动响应；受控测试不替代真实联调。

## 权限与统计

供应商必须是已有客户且被管理员绑定为有效供应商成员；访问任务时检查成员、账号、任务有效期。撤销立即生效，不赋予员工权限，不泄露同客户其他需求。独立服务可在服务器运行 `scripts/issue-supplier-session.mjs --customer-id <编号>` 签发最长 8 小时短期凭证；脚本不创建虚构账号，凭证只通过可信渠道交付并在登录页输入。

响应看板显示首响和最终确认逾期、通知失败、电话待办及样本数。今日首响平均/中位数为派发到人工有效响应的自然时间。`/admin/supplier-response/metrics` 提供最近 30 天供应商首响及时率、最终确认、电话介入、履约、取消和已核实投诉口径及人工复核建议；无样本返回 null。建议需要人工审核，不自动惩罚或伪造得分。

备用查询只展示已核验候选，采用备用仍须重新派发并取得供应商确认。手机端“未接听”等电话结果必须附下一步动作；不把未接听当已确认。

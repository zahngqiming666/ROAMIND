# 主要接口示例

统一基础路径`/api/v1`，受认证写入必须带`Idempotency-Key`。供应商、客服与管理员分别使用已认证身份及有效角色，不能在生产伪造开发请求头。金额单位为人民币分。

## 独立需求

`POST /service-demands`

```json
{"service_type":"photo","description":"只需要在酒店附近拍摄两小时","destination":"大理","place_type":"hotel","place":"客户指定的实际酒店","service_date":"2026-12-10","time_start":"14:00","time_end":"16:00","people":2,"details":{"style":"自然纪实","deliverables":"需客服协助核对"}}
```

日期、地点等未确定时可省略，不传trip_context_id即可独立存在。`PATCH /service-demands/:id`补充尚未锁定的需求。`POST /trip-contexts`可单独保存已有背景。按地点查找使用`POST /service-matches`，必须提供匹配所需时间和地点，响应咨询候选，不承诺预约。

## 档期与三项响应

`POST /supplier/availability`

```json
{"supplier_id":"实际有效供应商ID","date":"2026-12-10","status":"available","slots":[{"time_start":"09:00","time_end":"18:00","service_types":["photo"],"areas":["大理"],"capacity":4}]}
```

明确无空使用status=unavailable、slots=[]。公司批量日期使用`/supplier/availability/batch`，营业时间用`PUT /supplier/services/hours`。

`POST /supplier/service-tasks/:id/respond`使用`action=accept|reschedule|reject`。改期额外提供proposed_date/proposed_time/note，原客户需求不改变。公司批量操作使用`/supplier/service-tasks/batch`，task_ids至多10项，同意时容量与锁定原子校验，任一冲突则整批不提交。

## 电话核实

`POST /admin/service-demands/:id/verify`

```json
{"success":true,"note":"实际电话核实记录及关联凭证","facts":{"availability":true,"place_reachable":true,"service_scope":true,"people":true,"price_terms":true},"total_cents":60000,"payment_mode":"pay_on_arrival","terms":"实际确认的服务、费用和取消条款","customer_confirmed":true,"customer_evidence":"实际客户确认记录"}
```

失败使用success=false与明确note，释放承接及所有日期占用，继续派单。policy_id可引用已审核取消政策。只有此正式核实步骤能建立预约；短信状态独立。

## 履约与售后

客户`GET /service-bookings/:id`查看自己的核销码。供应商`POST /supplier/service-bookings/:id/fulfill`开始时提供action=start、客户提供的code；完成提供action=complete与实际evidence。公司可使用assign分配人员，后端检查人员能力与时间冲突。真实完成后客户可`POST /service-bookings/:id/review`。

客户取消用`POST /service-bookings/:id/cancel`；限制期内使用assistance=true申请人工特殊处理。`/cases`报告问题，`/admin/service-cases/:id/review`分别核实责任。退款决定生成pending记录，实际退回后由管理员在`/admin/service-refunds/:id/record`登记唯一资金流水与凭证。`/admin/service-gifts/:id/fulfill`分别记录山珍发出、送达和实际成本。

完整223项方法/路径、字段、权限和幂等约定见生成的OpenAPI。供应商工作台只返回必要服务信息；阶段内联系方式放行使用独立授权与留痕接口。

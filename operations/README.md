# 地脉运营工作台

启动本地业务服务后打开 `/ops/`。完整客服工作流在 `/#admin`，供应商移动履约在 `/#service-provider`，内容配置在 `/#content-admin/home`。平台主工作台侧栏可以进入地脉项目工作台。

## 使用流程

1. 平台管理员登记企业，填写真实经营主体、服务区域和业务联系方式。在供应商管理登记核验凭证、有效期和授权成员。仅绑定有效期内的所属项目出现在成员的下拉列表中。企业经理可维护档案和配额，操作员可根据原服务角色核销预约。
2. 项目经理在「项目资料」填写名称、营业地址、开放时间、图文介绍、可提供体验和到达方式，保存后送审。平台复核企业核验期限并签署审核意见。通过后资料出现在 Web「游心服务」的在地项目栏目。编辑下一版会保留上一版公开快照。退回需要原因；管理员可以撤下公开版本。
3. 在「团期与名额」核对经营方分配给平台的容量，录入确认来源。未分配名额的团期继续走人工核验。经旅行社确认的有效报名占用配额，转订单沿用同一报名，取消结算完成释放配额。过期且尚未转单的报名释放名额。普通提交仅提交需求。
4. 批量操作先下载该项目当前班期的 JSON 模板，修改配额及依据，保留需要更新的行。导入后逐行预览，确认后同一事务提交。版本冲突、跨项目或名额不足时整批回滚。工作台 CSV 包含当前项目符合筛选条件的业务，不包含私人日记、联系方式、核销码或私有媒体。
5. 到访核销沿用原预约与供应商授权。旅客出示码后方可开始；完成服务时上传或登记可核对的凭证。涉及合同、取消、资金与售后时，使用侧栏的原业务入口。真实支付、退款和外部通知需服务方凭据与联调。

## 数据与接口

追加迁移 `drizzle/0020_operations_desk.sql`。项目资料依附既有 `suppliers.id`，工作台沿用 `supplier_members` 的范围及到期时间。`departure_allocations` 对应原 `tour_departures.id`，可用量从报名与订单派生；`departure_occupants` 与 `operations_availability` 两个视图避免另建交易账本。写操作走原有身份、幂等、事务、版本和操作审计。线上公开目录只返回已审核的项目字段。Web 及后台不复制旅客个人数据进该模块。

| 路径（前缀 /api/v1） | 用途 |
|---|---|
| GET /desk/tenants | 当前账号的有效企业及角色 |
| GET、PUT /desk/:id/profile | 读取项目版本、保存草稿 |
| POST /desk/:id/review | 提交、发布、退回或撤回 |
| GET /travel/projects | 有效企业的公开项目 |
| GET /desk/:id/work | 企业内检索和实时统计，支持 kind、status、q、offset、limit |
| GET、PUT /desk/:id/departures/:departure | 名额占用、核准配额、依据与版本 |
| GET、POST /desk/:id/allocations | 下载模板、事务导入 |
| POST /supplier/service-bookings/:id/fulfill | 本项目授权人员凭码开始、凭据完成服务 |

## 工单支持授权

旅客在 `/support.html` 选择本人进行中的客服工单及其当前受理人，勾选愿意提供的单条片刻内容，核对字段与到期时间后确认。页面提供当前文字、心情、记录当地日期、地点名称四种可选字段，默认全部关闭。选中当前文字时，正文已经包含的姓名与地址也会显示在确认预览中。
    
有工单权限的受理人从企业工作台进入“工单授权查阅”或访问 `/support.html?desk=1`。打开一条有效授权时，系统仅取所选字段，在同一事务中复核访问范围并写入查阅记录。主人可在授权记录中查看读取人、读取时间并立即撤销。原片刻编辑或删除、工单转派或结案、授权到期、人员停用都会终止后续读取。工作台回到后台时清除已显示的内容，已打开对话框每四秒重新核验访问资格。

从项目根目录执行 `node --test tests/roamind-support.test.mjs` 验证隔离与失效；执行 `node tests/roamind-support-browser.mjs` 走查授权预览、查阅、审计与撤销。

## 本地验证

使用 Node 24.22.0 或仓库指定的兼容版本。从工程根目录运行 `node --test operations/tests/desk.test.mjs tests/v12.test.mjs tests/delivery-runtime.test.mjs`。

浏览器验收脚本 `node operations/tests/browser.mjs` 使用 Playwright、独立 SQLite 和监听回环地址的临时服务。允许通过 `PLAYWRIGHT_MODULE` 指定模块 URL，通过 `BROWSER_EXECUTABLE` 指定浏览器路径。脚本生成合成的测试主体，只向独立临时数据库写入。Chrome 和 Edge 的桌面与移动视口结果在 `deliverables/screenshots/operations/`。移动视口测试覆盖页面布局与触控控件，不包含微信或 Android 真机行为。


# 批次 4：离线同步后端合同

## 单操作同步

`POST /api/v1/journeys/sync` 要求当前有效身份，`Idempotency-Key` 与请求中的 `op_id` 完全一致。写入继续复用原 customers/sessions、Context 和 idempotency，不引入第二套同步所有权或数据库。

Journey、Moment、journey-media 的所有读写另支持 `X-Journey-Owner`：客户端传入该队列或当前读写所绑定的预期 customer ID。服务器在身份认证后、读取幂等回执或处理业务前，若该值与真实身份不符，返回 `401 ACCOUNT_CHANGED`，不写入另一账号，也不暴露其读取结果。该头只用于拒绝错配，不能用于登录或授予权限；缺少该头时兼容原有已认证调用。离线队列应固定捕获操作所属账号，不能在异步请求发出时改用另一个当前账号。Web/原生客户端必须在自身调用层使用此保护。

```json
{
  "op_id": "每次操作固定且不再修改的编号",
  "action": "moment.create",
  "journey_id": "已同步的服务端旅程编号",
  "payload": {
    "client_id": "这条本机记录的稳定编号",
    "text": "我记得的原话"
  }
}
```

| action | 附加顶层字段 | payload |
| --- | --- | --- |
| journey.create | 无 | 现有 Journey 创建字段，必须有稳定 client_id |
| journey.update | entity_id | version 与要修改的现有字段 |
| journey.delete | entity_id | version |
| moment.create | journey_id | 现有 Moment 创建字段，必须有稳定 client_id |
| moment.update | entity_id | version 与要修改的现有字段 |
| moment.delete | entity_id | version |

`op_id`、本机记录 client_id、服务端 entity_id 是三个不同标识。它们分别由队列、实体和服务端生成，客户端保存对应关系。所有标识受当前账号隔离。创建旅程成功后才能把其服务端 ID 用于创建 Moment；未同步本机 ID 不能直接冒充服务端 ID。

成功响应为 `{op_id,status:'applied',item}`，删除为 `{op_id,status:'applied',deleted:true,id}`；删除 Journey 另有 `personal_moments_preserved:true`。状态使用现有 HTTP 语义，失败不返回 applied。一次操作成功后重复同一个 op_id/请求体只返回该操作回执；同 op_id 更换内容返回 409。修改操作内容必须生成新的 op_id。

现有六个 Journey/Moment mutation handler 及各自 replay ACL 被 `server/journey-sync.js` 直接复用；同步和普通编辑走同一 Context、版本 guard、成员检查、媒体绑定检查、修订与审计事务。没有内部 HTTP、第二次提交或平行的业务验证。当前不需要追加迁移：现有 idempotency、按作者唯一的 client_id、version、deleted_at 足够保存回执与墓碑。

## 冲突、删除与媒体

- `409 VERSION_CONFLICT`：客户端保留未同步副本，读取当前云端版本，由用户选择采用云端或明确另存；不能自动拿最新 version 覆盖另一设备内容。
- `409 IDEMPOTENCY_CONFLICT`：同操作 ID 被用于不同内容，属于队列标识冲突；不能当成功处理。
- `409 CLIENT_ID_CONFLICT`：旧本机记录已经保存、删除或原创建内容不同；不能自动换 ID 复活内容。
- `409 CONCURRENT_OR_DUPLICATE`：原事务 guard 或唯一约束检测到并发变化；保留本机副本，先检查现有实体/回执，再由用户决定。
- 删除墓碑保留；旧创建操作回执遇删除后返回 404，换新 op_id 仍沿用旧 client_id 时返回 409。已成功的删除操作可以重复确认，不能读取删除前的内容。
- 删除/退出 Journey 不转移个人 Moment 所有权。作者仍可以在个人档案中读取、编辑已有 Moment，但不能向已删除或失去写入权限的 Journey 创建新记录。
- 文本可先创建成功，附件上传继续使用批次 3；附件 ready 后以新 op_id 和正确版本更新 media_ids。纯媒体在 ready 前留在本机，不能虚构一个云端已保存的空 Moment。上传失败不回滚先前成功的文本。

## 读取与客户端缓存语义

没有新增 pull 接口。刷新现有 `GET /journeys`、`GET /moments`、`GET /journeys/:id/moments`；已知实体需要精确核验时调用 `GET /journeys/:id` 或 `GET /moments/:id`。所有响应仍是 `Cache-Control: no-store`；Service Worker 不缓存 API。账号隔离的显式本机副本由客户端数据层管理。

| 读取结果 | 客户端应如何处理 |
| --- | --- |
| 200 | 仅写入刚刚核实的同一账号缓存；用 item.version 识别版本。若存在待解决本机版本，分别保存，不能用读取结果静默覆盖它。 |
| 401 | 身份未验证或过期；暂停同步与私人数据展示，取消该身份的当前可用标记。保留该账号自己的本机草稿/队列，重新核实同账号身份后才恢复。不能自动注册新身份继续写入。 |
| 403 | 当前账号不允许继续操作（例如被停用）；停止同步，清除可控的该账号远端响应缓存并标记不可用。本人未发送草稿与其他账号数据仍应隔离，不能显示给新账号。 |
| 404 | 实体不存在、被删除或当前身份已失去权限，共用同一种响应以避免存在性泄露。清除该实体的可控云端缓存并标记失效，不能自动创建替代实体或重放旧内容。 |
| 网络不可达/5xx | 不能据此认定删除。保留账号隔离的本机副本和未成功操作，展示明确离线/失败状态，等待前台联网或手动重试。 |

一个实体未出现在某页列表中，并不能证明其被删除，因为它可能位于后续游标页。分页缓存应按请求范围替换，不能依据第一页缺少某 ID 就删除该 ID。相反，精确 GET 返回的 404 必须使该实体缓存失效。幂等成功回执是原操作的结果快照；完成后应按需读取受控 GET 获取当前云端状态，不能把旧回执视为最新内容。

服务器无法让完全断网的设备立即获知撤权。离线展示必须以本机已核实账号分区为边界；恢复网络后重新核实身份和访问权限，404/403 后清除对应可控缓存。这里不声称能远程擦除用户已导出的文件、截图或断网设备。

## 启动身份与不同标签的会话

独立审查发现并修复跨标签退出后的迟到刷新、退出后的迟到登录响应，以及恢复离线身份后旧验证响应覆盖新账号的问题。`web/journey-bootstrap.js` 使用 generation/epoch 使旧操作失效；客户端登录/退出另有动作序号，旧成功不重新登录，旧失败不移除后来登录的凭证。

Cookie 会话继续以共享 localStorage 的最小 `{owner,name}` 档案恢复；跨标签 active-profile 事件调用 `handleStorage`，使旧刷新和身份验证失效，不删除另一标签刚写入的新档案。Bearer 会话的最小档案仅放在该标签的 sessionStorage，并用 SHA256 指纹绑定该标签现有凭证；不把 Bearer 原文或其私有身份档案复制到共享 localStorage，不同 Bearer 标签不会因共享 active-profile 互相触发刷新。缺失/不可用的 sessionStorage 不降级为共享存储。

Bearer 原标签刷新时可以恢复对应的已验证本机档案；新标签或丢失原 sessionStorage 时需要重新在线核实身份。Cookie 模式的离线关闭重开仍可恢复。以上只决定本机分区，绝不是服务端认证、员工权限或云端会话仍有效的证明。

## 已完成的后端证据

`tests/journey-sync.test.mjs` 先观察 11 项缺路由失败，再实现；追加账号错配保护测试也先 RED（`evidence/batch4-owner-header-red.txt`）后 GREEN，现 **12/12 通过**。覆盖并发精确重放、账号隔离、版本冲突、Journey/Moment 墓碑、成员撤销后的缓存重放、原文/日期/地点规则、未 ready 媒体、401/403、预期账号头，以及 SQLite 关闭重开后的回执和墓碑。证据为 `evidence/batch4-backend-red.txt`、`evidence/batch4-backend-targeted.txt`。

后端新增模块、注册和测试的 ESLint 无错误/警告：`evidence/batch4-backend-lint.txt`。全仓中间执行保留于 `evidence/batch4-backend-full.txt`；其中原生离线模块尚在 TDD 的缺文件阶段，因此该中间输出不作为本批最终通过证明。最终全仓与浏览器结果由批次 4 统一封闭验收记录。

独立客户端队列审查另有实际后端回归：原生端 4 项先 RED 再由原生负责人修复，重新执行 **4/4 通过**（`evidence/batch4-native-review-red.txt`、`evidence/batch4-native-review-green.txt`）；Web 端 5 项先 RED 再由 Web 负责人修复，覆盖撤权缓存、迟到读取、响应丢失与附件、未发送本机删除（`evidence/batch4-web-review-red.txt`、`evidence/batch4-web-review-green.txt`）。产品代码仍由各端负责人维护。

`tests/journey-offline-store-browser.mjs` 在隔离静态服务器与真实 Chrome 的两个标签页中运行两个独立引擎，实际 IndexedDB 保留两个已确认实体及两条操作。最终证据 `evidence/batch4-store/2026-11-05T04-53-48.513Z-50092/report.json`：通过、0 页面错误、0 外部网络请求、服务器已关闭。该项验证的是 Web 实际使用同一 readwrite 事务的原子存储；不把模块内共享锁冒充跨标签保证。此前两次测试基础设施问题分别记录为失败与中止，未据此声称产品失败或通过。

启动身份和生命周期独立审查测试执行真实 client.js 回调（UI 模块置为无行为测试适配器），先复现迟到恢复与会话分区错误，再验证修复。原 bootstrap 6 项、独立 review 8 项、Service Worker 3 项合计 **17/17**：`evidence/batch4-bootstrap-review-green.txt`；对应 RED 保存在 `batch4-bootstrap-review-red.txt`、`batch4-bootstrap-partition-red.txt`、`batch4-bearer-storage-red.txt`。定向 ESLint：`batch4-bootstrap-review-lint.txt`。

身份分区修改后的真实 Chrome 应用壳复验 **3/3**：`evidence/batch4-shell/2026-11-05T05-06-04-567Z-47360/report.json`，覆盖在线准备、关闭后断网重开、CacheStorage 不含私人 API/凭证/原片；0 页面错误，隔离服务器已结束。Service Worker 仅从生成的明确资源清单缓存应用 JS/CSS、字体和品牌资源；私有 API 不进入 CacheStorage。`server/local.mjs` 与框架 dev/build 启动均执行资源生成。本批没有新增或修改 schema/迁移，不需要生成下一编号。

本文件不代表 Web 离线缓存、微信真机、后台持续同步或整个批次已经验收。没有开始批次 5。

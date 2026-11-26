# 批次 5 后端：共同旅程与个人所有权

本批复用现有身份、Journey/Moment、媒体与同步事务；没有第二套认证、交易或公开分享系统。所有新写入要求账号作用域的 `Idempotency-Key`，新私有前缀 `/journey-invitations`、`/journey-companions` 同时接受并核对 `X-Journey-Owner`。该头只能拒绝身份不符，不能授予身份。

## 接口合同

| 路径 | 方法与请求 | 返回及边界 |
| --- | --- | --- |
| `/journeys/:id/invitations` | POST `{target_customer_id,role,expires_in_hours?}` | `{item}`；仅 owner；role 为 editor/viewer；有效期 1–720 小时，默认 168；必须是已知 active 账号，不提供搜索 |
| `/journey-invitations` | GET `direction=received\|sent&cursor&limit` | `{items,next_cursor}`，默认 received，30 条/页，最大 100 |
| `/journey-invitations/:id` | GET | `{item}`；仅邀请双方；容器失效或已接受成员退出后 404 |
| `/journey-invitations/:id/accept\|decline\|revoke` | POST `{version}` | `{item}`，accept 另含 `member`；目标本人接受/拒绝，owner 撤销 pending/expired。已接受关系使用成员移除 |
| `/journeys/:id/members` | GET `cursor&limit` | `{items,next_cursor,self_role,owner_id,self_member}`；self_member 不受当前分页影响 |
| `/journeys/:id/members/:memberId` | PATCH `{version,role}` / DELETE `{version}` | owner 管理非 owner 成员；角色修改返回 `{item}`；删除返回 removed/id/journey_id/personal_moments_preserved |
| `/journeys/:id/leave` | POST `{version:self_member.version}` | 非 owner 退出；owner 返回 409，可使用容器删除保留个人记录 |
| `/journeys/:id/companions` | GET；POST `{name,target_customer_id?,expires_in_hours?}` | 本人标签或关联双方的私人记录；无 target 为 unlinked，有 target 为 pending；目标必须已是 active 同行 |
| `/journey-companions` | GET `direction=received\|created&cursor&limit` | 本人的关联请求收件箱，默认 received |
| `/journey-companions/:id` | GET / DELETE `{version}` | 仅双方且本人仍有容器权限可读；仅标签创建者删除 |
| `/journey-companions/:id/request` | POST `{version,target_customer_id,expires_in_hours?}` | 标签创建者重新申请关联，必须先结束旧 pending/accepted 状态 |
| `/journey-companions/:id/accept\|decline\|revoke` | POST `{version}` | 目标接受/拒绝；双方均可撤销；关联不授予任何 Moment/媒体读取权 |

邀请 item 包含 id、journey_id、inviter_id、target_customer_id、role、status、version、expires_at，以及最小预览 journey_title/inviter_name。状态为 pending/accepted/declined/revoked/expired。终态预览为 null；`invite_url` 是 `/#journey-invite/<id>`。ID 为不可猜测的目标绑定标识，不是持有即授权的 bearer token。未知目标返回通用 404，不返回目标姓名。

成员投影包含 customer_id、display_name、role、status、version。Journey 列表及详情 `item.role` 表示当前角色；详情仍保留顶层 role。可见 Moment 投影含 author_name，但其他作者的 original_text、client_id 和 revisions 从不交给同行。

同行注记状态为 unlinked/pending/accepted/declined/revoked/expired。只有 accepted 才投影非空 customer_id；旧基础表中曾写入的 customer_id 也不被视为接受同意。普通 Moment.companions 继续是私人字符串注记，不自动转为账号关联。

## 授权与撤回

`journey-core.js` 的 activeParticipantSql/sharedMomentSql 统一检查容器未删除、容器主人 active、作者 active 且为当前主人或有效成员。时间轴、Day、Moment 精读和媒体引用使用同一作者授权条件。运营角色没有私人档案捷径。媒体在实际存储读取后再次检查授权，退出过程中在途读取也不能带回旧内容。

owner 管理容器；editor 可新增本人 Moment；viewer 不新增。所有作者均可在个人档案继续读取、修改、删除自己的既有内容。主人停用、退出或容器关闭后，个人档案编辑不需要重新获得容器授权；未明确要求再次分享的旧 members 内容会转为 private，显式请求 members 则必须具备当前关系。

leave/remove/容器删除/注销在同一事务调用 withdrawJourneyAuthor：旧 members Moment 和 Day 降为 private，版本递增；Moment 新增 collaboration_revoked revision，original_text 不变。相关 pending/accepted 同行账号关联被撤销，pending 邀请被撤销。重新加入只授权当时仍有效的成员分享，不自动恢复自己过去的分享。已有个人媒体保持作者所有权。

邀请接受、角色、Moment 创建等事务带当前容器、成员版本和 active 账号 guard。测试强制让退出/删除在在途创建或接受之前提交，迟到事务返回 409，不能恢复授权。重放校验还比较成员代次：移除后重新加入、降级后重试旧 accept/remove 不会返回旧 editor/removed 回执。新关系回执失效返回 409 COLLAB_CHANGED；已无访问关系返回 404；401/403 沿用身份/账号停用语义，客户端据此暂停同步或清理受控缓存。

## 追加迁移

`0011_journey_collaboration.sql` 新增 journey_invitations，并为 journey_companions 追加 target_customer_id/status/expires_at/accepted_at；索引、FK、状态约束同步到 `0011_snapshot.json` 与 journal。0000–0010 的 11 个 SQL SHA256 与开始时完全相同。

生成器首次错误地在复制旧 companions 表时 SELECT 新增列，真实旧库执行报 no such column。仅将数据复制改为 0010 已存在的 9 列，让新列使用 NULL/unlinked 默认；没有改变生成器最终 schema。独立 review 用真实旧库验证名字、ID、原时间、版本、customer_id 和软删行保留，API 不把旧 customer_id 视为同意。再次隔离生成报告 No schema changes；实际数据库 columns/indexes/FK/check 与 0011 元数据一致，重复 migrate 不损失数据。

## 验证证据

- 首轮 14 项接口 RED：`evidence/batch5-backend-red.txt`；首轮实现 14/14：`batch5-backend-first.txt`。
- 重加入旧回执和停用主人个人档案边界分别先失败后修复：`batch5-backend-races-red.txt`、`batch5-backend-disabled-red.txt`。
- 后端初轮相关测试 64/64：`batch5-backend-targeted.txt`；最终全部 Node 24 测试见 `batch5-backend-full.txt`（457/457，无 skipped）。
- 独立迁移/权限 review：`tests/journey-collaboration-review.test.mjs`，含真实旧库、元数据、旧哈希和实际在途媒体撤权。
- 生成器首次数据复制失败：`batch5-drizzle-initial-red.txt`；修正与旧哈希：`batch5-drizzle-generate.txt`；最终无 schema 差异：`batch5-drizzle-parity.txt`。
- 最终 lint 退出码 0，0 errors / 58 warnings，见 `batch5-backend-lint.txt`。修正了原有 acceptance-audit 与新增原生测试的局部变量 `module` 命名，未改变测试行为；本批后端文件无 lint 错误。

本批未实现公开分享、陌生人发现或 AI 内容加工。真实微信授权与生产部署不由本地 Node/浏览器证据替代。

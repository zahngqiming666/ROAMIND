# 批次 5 Web 共同旅程与个人所有权

状态：实现、定向行为测试与真实双账号 Chrome 联调完成，邀请页面及成员面板三种视口截图已亲自复核，主代理确认 Web 构建通过。仅包含本批共同旅程，不扩展外部分享或社区发现。

## 界面与角色

`web/journey-collaboration.js` 通过现有 `journeys-ui.js` 出口委派，不建立平行应用外壳。`#journey-invites` 展示自己的账号编号、收到/发出的定向邀请和同行账号关联请求；`#journey-invite/:id` 是可实际打开的定向邀请详情。链接本身不授予读取或加入权限，服务端仍核对目标账号。

Journey 的“共同成员”面板展示成员、明确角色和账号。创建者可以邀请、调整角色、移除成员；编辑者只能新增和修改自己的记录；查看者不能向该容器新增记录。创建者不会看到“退出”按钮，页面解释删除容器与个人原文保留的关系。非创建者退出前确认，退出成功后转到本人的私人档案。

邀请对象由双方自行交换的账号编号确定。界面没有陌生人搜索或推荐。邀请具备编辑者/查看者角色、1/7/30 天期限、接受、拒绝、撤销和终态说明；已接受邀请不再显示“撤销邀请”，需要移除成员时使用明确的成员管理动作。收到、发出及成员列表均支持服务端分页。

每条 Moment 使用独立的 `visibility=private|members` 单选项。新记录默认“仅自己”；明确选择“对同行可见”后才改变保存文案与有效成员可读说明。编辑已有记录保留当前值，冲突“另存”则强制新副本为私密。时间线与详情展示作者标签；编辑和删除判断以 `author_id` 为准，容器所有者不能以 `customer_id` 投影冒充作者。

## 同行名字与账号关联

共同成员面板中的同行名字首先是创建者自己的私人标签，可以不关联账号。可选账号仅来自当前已加入的成员。发出关联请求后显示等待确认，目标账号可以在“共同旅程与邀请”中接受或拒绝；双方可以撤销，标签作者可以删除名字。

关联不会加入旅程，不会额外开放姓名、照片、声音或 Moment。界面明确说明这些边界。关联接受前不把目标账号作为已确认身份展示。

## 网络、身份和缓存

成员、邀请与关联操作只在线执行，不进入个人离线同步队列。每次请求捕获当前账号并在返回时再次校验；网络中断后显式重试使用原操作的幂等键。切换账号会清除当前页面的邀请、面板和分页状态。写入错误显示在原表单，不谎报邀请、接受或退出成功。

本批修正了共同内容加入之后的离线边界：

- 个人档案的本机合并只取作者本人记录；可读同行记录仍可在所属 Journey 时间线中阅读，但不会混入自己的档案。
- 本机保存也检查作者、创建者和最后已知角色。编辑者不能修改容器或他人原文，查看者不能排入新的容器记录；最终权限仍由服务端重新验证。
- 前台同步先重新读取已缓存共同 Journey 的权限，401 暂停；403/404 级联清除其他作者的受控缓存，同时保留本人原文和本人尚未提交的新输入。退出操作立即触发相同清理及媒体临时 URL 撤销。
- 失效容器设立读取屏障，迟到时间线不能引入未曾缓存的他人正文。明确接受新邀请后，在线重新读取 Journey，再仅清除该容器的他人失效读取缓存。本人删除墓碑与未提交恢复档案不清除。
- 持久化 `read_epoch` 在撤权和重新授权时变化。网络响应开始时取得的 epoch 在返回、实体记忆及缓存事务中复核，阻止撤权前在途正文趁再次加入回填。离线缓存及其 epoch 从同一快照读取，不误伤无关的本人离线记录。
- 本人失效未提交档案沿用批 4 的全局恢复入口和下载能力，不自动恢复成服务端实体。

普通离线缓存表示上次已获准读取的本机副本，不能证明远端权限从未变化；网络恢复后会重新校验。没有宣称离线设备能够即时获知远端撤权。

## 接口与选择器

模块导出 `createCollaborationClient`、`initJourneyCollaboration`、`isCollaborationPage`、`collaborationPage`、`collaborationAction`、`collaborationSubmit`。邀请使用 `/journey-invitations`；成员与创建邀请使用 `/journeys/:id/members|invitations|leave`；名字及关联使用 `/journeys/:id/companions` 和 `/journey-companions`。参数与后端冻结合同一致，版本由已读取对象提供。

稳定选择器：

- `jx-members`、`.jx-members-panel`、`#jx-invite-form`（`target_customer_id`、`role`、`expires_in_hours`）。
- `.jx-member-row[data-member-id]`、`jx-member-role`、`#jx-member-role-form`、`jx-member-remove-confirm`、`jx-journey-leave-confirm`。
- `[data-invitation-id]`、`jx-invite-accept|decline|revoke`、`.jx-account-id`、`jx-invites-received|sent`。
- `#jx-companion-form`（`name`、`target_customer_id`）、`.jx-companion-row[data-companion-id]`、`jx-companion-accept|decline|revoke`、`#jx-companion-request-form`。
- Moment `input[name=visibility][value=private|members]` 与 `.jx-author-label`。

## 当前验证

`tests/journey-collaboration-ui.test.mjs` 新增 **16 项**：角色与作者保护、默认私密/显式同行、退出清理、个人档案过滤、重新授权、在途读取 epoch、本人墓碑/恢复档案保留、私密冲突副本、前台权限重验、账号/网络与幂等重试、定向邀请控制、角色界面、账号编号入口与删除确认的作者判断。测试先红后绿。

与 Web、离线和媒体旧批次回归共 **57/57**，证据 `evidence/batch5-web-unit.txt`。

真实双账号 Chrome **7/7**，`page_errors: []`，报告 `evidence/batch5/latest-browser-report.json`；最终实测轮次 **`2026-11-05T05-36-08-873Z-48772`**。覆盖定向目标约束与私人记录隔离、两位作者独立选择可见范围及媒体权限、同行关联明确同意、viewer 禁止容器新增但仍可修改本人私人记录、移除后撤销共享正文/媒体/同行关联、保留本人原文、重新加入不恢复旧共享范围及三种视口。主代理同时确认 Web 构建通过。

邀请视图已亲自打开前一轮 `2026-11-05T05-32-06-083Z-48788` 的 `directed-invitation-1440.png`、`directed-invitation-768.png`、`directed-invitation-390.png`：纸色邀请面板、角色与隐私说明、完整目标账号和有效期清楚可读；手机标题正常折行，接受/拒绝按钮并排可用，无内容横向溢出。最终轮次也重新生成了同名三张邀请截图。

最终轮次另已亲自打开 `members-1440.png`、`members-768.png`、`members-390.png`：桌面和平板使用居中白色面板，手机使用底部全宽面板；角色说明、成员身份、调整角色/移除操作、账号输入和角色/期限选择均可见可用。长账号在窄屏折行，没有横向溢出；更多内容在面板内滚动。截图随报告存于 `evidence/batch5/2026-11-05T05-36-08-873Z-48772/`。产品代码在此次证据更新中保持冻结。

浏览器使用独立上下文、隔离 SQLite 和模拟账号，外部网络被阻止；这些证据不等同于生产或微信真机验收。

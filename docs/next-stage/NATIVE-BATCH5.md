# 原生批次5：共同旅程

状态：原生实现与定向回归完成，等待整批后端联调/独立审查封闭；不推进批次6。

## 界面与数据边界

- Journey 详情新增成员面板；邀请列表通过旅程列表与「我的」进入独立非 tab 页面，主导航不增加。
- 只输入自行交换的已知账号编号；owner 管理容器/成员，editor 只新增或修改自己的记录，viewer 只读。
- Moment 默认「仅自己」，「旅程同行」独立选择并跟随本机草稿和同步队列；作者标签使用真实账号标识，绝不凭空填姓名。
- 同行文字注记和真实账号关联分开，后者需要双方接受；关联不代表授权公开头像、姓名、照片或声音。
- 邀请、回应、撤销、成员角色、移除、退出和账号关联仅联网执行；失败不作成功提示，不进入记录离线队列。

## 实施与验收顺序

1. 先写定向测试：默认私密/明确同行可见、viewer 禁写、账号切换阻断、邀请操作失败与幂等、撤权缓存清理及本人原文保留。
2. 使用后端冻结接口建立 `utils/journey-collaboration.js`；请求捕获 `X-Journey-Owner`，调用前后核对账号，不跨账号自动重试。
3. 原生控制器和纸色面板接入完整邀请、成员、账号关联生命周期；邀请入口与副本 WXML/WXSS 实际编译。
4. 成员权限恢复联网后重验，清理已撤权的他人记录和受控下载缓存；本人已保存记录与未提交原文保留，可明确另存个人记录。
5. 运行原生定向回归及既有离线/媒体回归，记录实际结果；微信真机权限与系统生命周期差异仍待联调。

## 验证证据

2026-11-05，Node 24.22.0 实际执行：

`node --test tests/journey-collaboration-native.test.mjs tests/journeys-native.test.mjs tests/journey-offline-native.test.mjs tests/journey-offline-native-review.test.mjs tests/journey-native-media.test.mjs`

67/67 通过（新增共同旅程18项）。证据：`evidence/batch5-native-tests.txt`。

`node scripts/verify-native.mjs` 使用已安装微信开发者工具实际 wcc/wcsc；21 WXML / 28 WXSS 全量通过。证据：`evidence/native-batch5-compile.json`。WXSS 以全部输入数量传 `-pc`，不只编译 app 根样式。

## 已完成的具体行为

- 非 tab「我的邀请」页注册到 app.json；旅程页与个人页都有入口，原四 tab 和服务/订单页面保留。
- 定向邀请含 editor/viewer、1–720小时有效期；查看收到/发出、接受、拒绝、撤销、原生目标限定转发。已接受邀请提示通过成员管理移除，不能把撤邀请伪装成移除成员。
- owner 可调整成员角色/移除；self_member.version 支持分页时退出。创建者不能退出留下无主容器。
- 同行注记可以不绑定账号；可选对已加入成员发关联请求，收件箱接受/拒绝、双方撤销、作者删除。关联不改变 Moment 可见范围。
- 每条新 Moment 默认 private；作者可以单独改为 members，草稿/队列保留选择。查看者不能向该旅程新增，仍可在本人档案修改自己的旧记录。
- 联网操作使用捕获的 owner、禁止跨账号自动重试；失败后的幂等键按账号持久保留，重开可重试同一操作，收到云端 ACK 后才提示成功。
- 成员权限在前台恢复时精确重验；revokeJourney 清他人缓存、受控下载文件与当前显示，保留本人原文/待提交 payload。持久 readEpoch 防止另一页面撤权再授权后，旧在途响应回填。重新受控读取仅清访问 gate，不清真实删除墓碑。
- 403/404 的单条共享 Moment 清当前展示与下载缓存；它的访问 gate 和本人真实删除墓碑分开。普通冲突副本及失效队列另存均强制 private，不继承旧 members 授权。

## 范围限制

测试使用真实原生控制器及存储/API mocks 验证事件、生命周期、状态与协议；不冒充微信真机的分享卡片、登录、网络/系统行为验收。此次实际编译不是应用发布。完整真实后端双账号验收由整批共享回归继续补充。

## 独立后端审查

本原生实现者另以 `tests/journey-collaboration-review.test.mjs` 审查后端，未修改后端产品文件；实际 SQLite + handleApi 6/6 通过，证据 `evidence/batch5-independent-review.txt`。

- 0000–0010 的 SHA256 与批5前快照逐文件一致。
- 从真实旧0010结构及带数据的同行表升级：live/deleted、原文空白、ID、版本、时间、旧 customer_id 逐值保留；新增状态 unlinked；API 投影 customer_id=null，不把旧值伪装成已同意关联。
- 0011 snapshot 的列/默认值/索引/外键/check 与实库一致，prevId/journal 续接正确，外键检查为空、重复 migrate 不重复数据。
- 移除后重加，旧移除回执不会错误报告当前成员已被移除；角色降级后旧接受回执不会返回旧编辑者权限。
- 实际退出操作阻断尚在读取的媒体内容。重加为 viewer 不恢复旧 members 可见范围，不允许新建，但本人仍能改自己的旧记录，original_text 保留。

本次独立审查没有发现尚待处理的实质缺陷。

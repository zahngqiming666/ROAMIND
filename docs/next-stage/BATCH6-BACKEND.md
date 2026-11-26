# 批 6 后端：明确选择的可撤销分享

接口完整字段见 [BATCH6-CONTRACT.md](BATCH6-CONTRACT.md)。本批服务端集中在 server/journey-sharing.js，复用现有认证、版本、事务 guard、幂等和审计。Node/Worker HTML 直接调用 readPublishedShare(request,env,token)，JSON 使用同一入口；公开页面不自行查私人表。

## 发布与裁剪

草稿默认 private，选定最多 50 条指定版本 Moment。Journey 公开标题不从原容器复制，公开文案是用户另行确认的输入。设置独立控制地点精度、人物、时间、价格风险和显式标记的酒店片刻。region 只投影 country/region；hidden 无地点；酒店按用户敏感标记排除，不根据字符串猜测。

任何严格隐藏仍打开时，原始自由文字、emotion 和原片都不能进入快照。原文/原片必须全部隐藏选项关闭、地点 full，并明确确认未经脱敏。服务端没有人脸、声音、EXIF 或原文自动脱敏，也不声称有。只分享独立文案的页面不展示原件风险提示；实际有原文/原片时才追加简短未脱敏说明，编辑确认页仍说明完整限制。

预览实际持久化 preview_hash；发布要求当前版本和同一 hash，并再次验证 source version、grant、媒体状态与当前关系。草稿改动使旧预览失效。发布后快照不自动接受新增或编辑：本人普通编辑保留先前明确发布的快照，删除该来源则撤回；他人的新版本不沿用旧指定版本许可，后续访问移除该项。

最终 view 明确列举字段；不展开内部数据库行或 snapshot 内部来源字段。无来源 Moment/Journey/作者账号编号、文件名、sha、原文历史、录入时间、EXIF 或存储 key。item/media 随机 key 仅在此分享中使用；每个媒体请求携带分享 token 与该分享内随机 asset key，不把私人媒体地址整体变公开。

## 授权、期限与撤销

四种 scope 都由相同 readPublishedShare 决定。link/public 可匿名；private 仅发布者；members 检查当前同行关系。没有有效身份时私有分享统一 404，运营角色不获得旁路。

共创内容需要作者本人另行建立指定 Moment/version/publisher/scope 的 grant。caption_only 只授予作者确认文案；original 需要作者确认原文原片未经脱敏。发布者不能篡改该授权文案。创建 grant 前来源必须已由作者设为 members；私密来源返回 422，不悄悄改变可见范围，也不返回一个无法消费的成功许可。

授权管理读取也遵守撤回：接收方在 revoked/expired/invalid 后不再获得 public_caption，只保留许可处理元数据。作者自己的历史仍可读。来源新版本、删除、停用或关系失效派生 invalid 状态，GET 不写库，避免把失效许可误显示为可用；双端只允许选择 active 且版本匹配的许可。

退出、移除、容器删除和注销事务同时撤销相关作者/发布者 grant，以及该发布者的 journey-mode 分享和 moment-mode members 分享。重新加入不会恢复旧许可或旧共同分享。独立 moment-mode 的本人 private/link/public 分享仍属于作者；作者可以从退出或删除容器后的个人档案另建新单片刻分享。

账号注销与普通退出区分：注销事务持久撤销本人所有模式的草稿/发布/撤下分享，包括独立 moment-mode link/public，不能仅依赖暂时的账号 inactive 读取过滤。个人原文仍保留；这也防止以后账号状态被恢复时旧发布自动复活。

读取动态过滤已经删除、停用、失去关系、许可到期/撤回或指定版本不符的来源。分享期限、主动撤销和人工撤下作用于 HTML、JSON、媒体和幂等旧发布回执。媒体支持真实 Range、no-store；存储读取后再次检查整个分享和选定绑定，测试刻意延迟读并在途中撤销，迟到原件返回 404。

## 举报、撤下、申诉

报告读取先检查分享可见权限，报告本身不自动判罚。匿名报告按分享限流，client_id 与内容 hash 保证同一次重试幂等；稳定报告 ID 和事务冲突 guard 覆盖第一次提交延迟、第二次先提交的实际竞态。

公开举报写路由具有单独的账号捕获检查：optional-auth 后若存在 X-Journey-Owner，必须与当前身份相同，否则 401 ACCOUNT_CHANGED；有身份时提交事务再检查 active。匿名无头仍可举报。root 实际 RED 复现 A 的报告草稿换 B 会话后被记到 B，修复证据为 batch6-report-owner-red.txt 和最终定向回归。公开 GET 的匿名/鉴权读取契约不变。

运营仅查看 link/public 已发布裁剪视图，不能借分享编号读取 private/members 内容。人工撤下保留可供申诉复核的已发布裁剪内容；作者主动 revoke 或分享过期后，运营报告也清空 view/title/token。作者申诉真实持久化，人工 restore/reject 留下结果和审计；恢复仍受当前来源、期限和授权限制，作者撤销后旧申诉不能恢复分享。

## 迁移

追加 0012_journey_sharing.sql；现有 journey_shares 只 ALTER ADD 字段，旧行、私有设置及潜在复制来源 FK 保留。新增 journey_share_grants、journey_share_reports、journey_share_appeals。生成 SQL、0012_snapshot 与 journal 同步，未修改 0000–0011 的 12 个迁移文件。

隔离再次生成报告 No schema changes。测试对实际 SQLite 检查新增表/列/默认值/索引/唯一性/FK/check 与生成元数据一致。root 独立 review 从真实 0011 数据库迁移，验证旧 Moment 原文、Journey 标题和旧分享设置逐字段保留，重复 migrate 幂等，foreign_key_check 为空。

历史测试只调整“当前迁移总数/最新 snapshot”引用；0009 的历史增量数量和 prevId、0011 的历史 journal 项、旧迁移 SHA256 都仍验证。

## 验证记录

- 初始 12 项后端 RED：evidence/batch6-backend-red.txt；首轮 12/12：batch6-backend-first.txt。
- 运营读取已撤销内容、私密来源无效授权：batch6-backend-review-red.txt，均先失败后修复。
- 延迟提交匿名举报重试竞态：batch6-report-race-red.txt，409 复现后修复为同一 200 receipt。
- 接收方失效授权仍返回作者文案的 RED：batch6-grant-view-red.txt；修正后派生状态及最小投影通过。
- 注销独立个人分享持久撤销的 RED：batch6-deactivation-red.txt，修复后原文保留且所有本人发布持久 revoked。
- 当前定向 31/31：batch6-backend-targeted.txt（22 项后端 + root 6 项独立 review + 原生负责人 3 项独立 review）。
- 双端与账号举报补充修复全部冻结后，最终 Node 24 全套 529/529 通过，0 skipped，命令退出码 0：batch6-backend-full.txt。最终 lint 0 errors / 61 warnings，退出码 0：batch6-backend-lint.txt。
- 原生负责人新增独立后端 review 3/3：tests/journey-sharing-native-review.test.mjs；逐项检查 0012 FK 目标/行为及部分索引、退出后旧许可不能恢复、人工申诉恢复不带回已撤作者内容。
- 生成与无差异证据：batch6-drizzle-generate.txt、batch6-drizzle-parity.txt；旧迁移独立基线：batch6-migration-before.json。

本批没有匿名化媒体处理或转码，没有公开搜索社区，没有自动公开定时任务，也未提前实现 Copy Journey 或 Memory。别人已经保存的副本不能通过撤销收回。

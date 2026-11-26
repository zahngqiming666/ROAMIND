# 批 9 后端交付与证据

本批后端实现本人记录的那年今日、年度分组、五条件检索、独立整理稿、单独同意的偏好/站内提醒，以及主代理导出模块接线。前台现按用户新的录屏参考继续重做；本文件只报告后端验证，不代表整批 UI 已验收或生产第三方已接通。

## 实现范围

- `server/journey-memory.js`：全部 `/journey-memory/*`、`/journey-memories` 路由；`memoryView(c,row)` 供受认证导出复用；`runJourneyMemoryMaintenance` 由原维护调度调用。
- `server/v12.js` 注册 Memory 与主代理的 `installJourneyExportRoutes`；`server/api.js` 为三组新私有 prefix 核对 `X-Journey-Owner` 并在写事务中检查账号仍有效。复用既有身份、idempotency、版本 guard、SQLite/D1 adapter。
- `server/journey-export.js` 本代理追加附件截止预检/流内检查，保留主代理所有 owner、session、源版本、Memory 来源、撤销及逐文件完整性校验；`journey-zip.js` 未改。
- `0015_journey_memory.sql` 由隔离 Drizzle 增量生成，追加三个表：`journey_memory_settings`（13 列）、`journey_memory_reminders`（7 列）、`journey_exports`（10 列）；扩展既有 `journey_memories` 的 mode/generated_at/edited_at/client_id/client_hash 和索引，无平行原文存储。旧预留行所有旧列不变，mode=legacy，不冒充新生成。

## 数据与权限规则

回看/搜索仅 author_id=当前账号的未删 Moment，不借成员读取许可或运营角色导入别人档案。容器删除、退出后本人原记录仍可回看。发生日期来自明确 local_date/precision：精度为 day/exact 才参与月日匹配和 recorded_days；month/year 仅参与已知年份；unknown 单列。Feb 29 不挪用 Feb 28。SQL 分页无总量页截断，地点仅明确标签，不推断国家、里程、喜好或已完成旅行。

整理稿只持久化来源 ID/原选版本、标题及本人另写的备注，不复制原文或媒体快照。最终一个 SQL 同时读取当前未删整理稿与当前本人来源，后续修改标 changed、删除标 deleted/null。接受有来源版本事务 guard；保存备注/拒绝响应里的可见源也有当前版本 guard，提交等待期间删源会整笔 409，旧正文不随成功回执返回。旧 idempotency 回执重新读取安全投影；整理稿修改后旧创建回执 409，删除后 404。client_id 绑定稳定记录 ID 与请求 hash，不同 HTTP 重试键并发仍只有一稿。

学习与通知分别默认关闭，设置独立于商业 customer.preferences/recommendation_logs。地点统计仅在单独同意后、按本人明确标签实时计数，最多显示 20 项，可用 excluded_places 更正；GET 最终将当前许可与标签统计放在同一 SQL 投影，早期读取后关闭许可不会继续统计。清空关闭学习，保留独立通知许可。没有外部模型调用或标签持久画像。

站内提醒需要当前 active 账号、通知许可和真实往年同月日来源；按设置的 IANA 时区执行跨午夜/全天安静时段。事务 INSERT 再检查设置版本、许可和真实来源，账号+日期唯一键确保并发只生成一条，标题没有原文、同行、地点或媒体。每次维护处理最多 100 个启用账号，按 last_evaluated_at 轮转，后续调度继续处理，不是账号总数上限。外部通道仍 not_connected。

导出集合以任务创建时间为上界，内容为读取时当前版本，非冻结数据库快照。已有 Moment 后来挂上任务之后的新媒体，响应前检查返回明确 HTTP 409，要求新任务；流中新增/撤销/删除则中断，不完成虚假的 ZIP。源内容和文件不会上传外部服务；下载后的本机副本无法远程收回。媒体格式解析沿批 3；本批没有 EXIF 提取、转码或生成虚构拍摄时间。

## 验证证据

- `evidence/batch9-memory-red.txt`：最初实际接口/模块缺失红测。
- `evidence/batch9-memory-race-red.txt`：两个具体竞态先失败：保存等待期间删源仍返旧正文、设置读取期间 opt-out 仍返回标签；均修复后通过。
- `evidence/batch9-memory-contract-red.txt`：API 合同注册类型错误先失败，改为既有 typed 字符串合同，保留回归。
- `evidence/batch9-export-new-media-red.txt` / `batch9-export-new-media-green.txt`：导出前新增附件的 HTTP 409 与流内新增附件终止，两项先红后绿；导出 7 + ZIP 2 共 9/9。
- `evidence/batch9-backend-targeted.txt`：Node 24.22 定向 95/95 PASS，包含 Memory 14、导出 7、ZIP 2，以及 Journey/Media/Sync/Collaboration/Copy 相关回归。
- `evidence/batch9-backend-lint.txt`：所改后端/schema/tests eslint exit 0，无输出。
- `evidence/batch9-schema-generate.txt` / `batch9-schema-parity.txt`：隔离生成 0015，二次生成无变化。`batch9-migration-before.json` 记录 0000–0014 原 SQL hashes；迁移测试核对全部不变、旧 Memory 原列值、表列/默认值/索引/外键目标及行为/check、prevId/journal 和二次 migrate。

主代理统一负责最终全仓测试、构建与新的前台视觉/交互验收。本代理没有启动批 10，没有在本批重复身份或交易系统，也未测试真实外部模型/推送/生产导出通道。

# 批 8 后端交付与验证

本批只实现独立私密计划及 Copy Journey，未实现 Memory。合同见 BATCH8-CONTRACT.md；最终全仓和实际浏览器验收由主代理统一记录，本文件保留后端定向证据。

## 结构与复用

- `server/journey-plan-model.js` 由主代理独立 TDD 实现。严格的多层字段白名单、真实日历/时区、预算/人数、稀疏节点顺序和 UTF-8 大小约束。最多 120 个计划节点，但计划天数支持 1–3652059，不逐日创建或截断。人物账号、媒体、订单、核销码、经纬度与客户端核验/价格字段不是计划字段。自由输入的计划文字仍须作者公开前自行核对，未宣称自动内容脱敏。
- `server/journey-copy.js`：本人计划读写、删除、独立计划分享草稿、作者明确选择字段/节点的预览与授权、匿名模板读取、复制者预览和最终确认。引用 `journey-core` 的身份/版本/日期规则、批 7 真实资源投影及提交 guard；不复造身份、交易或事件系统。
- `server/journey-sharing.js`：既有发布视图附最小 copy 摘要，无私人 Journey/根/父 ID。JSON、Node、Worker 仍复用同一个发布读取器。完整模板另由 `readPublishedCopy` 与匿名 GET 返回白名单。
- `server/api.js`：新私有前缀核对捕获账号；旧 `/trip-requests`、`/service-demands` 在明确携 `X-Journey-Owner` 时同样核对，防止跨会话把本人计划提交到另一账号。旧需求目的地/预算接收范围与合法计划一致，不扩大全局交易金额。

计划属于 Journey 创建者，成员/运营没有隐式权限。内容与实际 Moment/Day 物理分表，保存、复制均不读取原片刻正文，不生成 Day、Moment、媒体、同行关系、journey_links、订单或付款。新的 copy Journey 通过 source_type=copy 明确是计划草稿。

## 预览、授权与来源

默认不允许复制。作者只可为自己的有效 link/public Journey 分享选择一份自己的独立计划。作者预览保存固定白名单与 hash，不影响旧许可；明确 allow 时撤销旧许可并启用新 generation。公开 stop key 重新生成，不泄露私人节点标识。未选日期、预算、人数等使用空值/新计划默认值；未选时区用 UTC；必须先看预览，再明确允许公开计划文字和地点。

每个分享的 `template_version` 是递增授权 generation，不是模板行的 version，避免不同草稿行都从版本 1/2 开始导致旧客户端误认新授权。编辑私人计划不会扩大已允许的快照。删除计划会撤销所有对应许可；分享状态/版本、来源 Journey、作者账号或许可失效后，不再提供模板和复制回执。管理撤下后即使恢复分享，也需重新确认新计划许可，不自动恢复旧 generation。

复制前可以改完整计划。默认复制日期为空，预算未知为 null。确认在同一事务中创建 Journey、owner membership、journey_plans 和既有 journey_copy_sources。稳定 client_id 在账号内唯一；确定性目标 ID、唯一索引、请求 hash 和事务断言保证不同 HTTP 幂等键的同一操作并发仍只有一份。不同 client_id 可明确再次复制同一来源。已编辑或删除目标不会被旧确认回执覆盖/复活。

只有计划、没有实际片刻的 Journey 可用独立 `plan/shares` 创建旧分享草稿，再走原 preview/publish；此时只公开用户确认的标题，items 为空。之后作者另看计划白名单并 allow。旧片刻分享创建仍要求真实片刻选择，没有为了二代复制而制造经历。

来源表保留直接父 Journey/分享和原始根。两代复制已实际验证：直接父改变，根不变，复制品无需新建 Moment 即可再允许自己的计划复用。私人 sourceView 只在当前直接来源仍有效时显示选定标题/链接及受保护血缘；失效时仅返回“来源已不可用”及 null title/url，不泄露旧 token、标题或 lineage。底层来源关系仍保留，已复制的本人计划继续可编辑。

## 并发与服务引用

确认提交 guard 同时核对来源分享状态/版本、当前允许的模板 generation/版本、源计划未删除、账号与预览 hash/有效期。撤销发生在处理后、commit 前会整体回滚四类目标行。

公开模板读取在异步服务投影/计数完成后，再用一次联合 SQL 检查模板、分享、Journey、计划、账号全部条件。复制摘要同样复核；旧发布视图在新增摘要 await 后还会重新鉴权并比对分享版本。因此迟到读取不能带回已撤销模板或之前捕获的公开正文。

新的服务引用必须当前核验有效，并复用批 7 事务 guard。已在本人计划或授权来源中明确选择的历史引用失效后仍可保留名称/ID，但实时投影无旧价格和核验徽标。复制预览临时新增的引用不能在确认前伪装成已授权历史引用：首次创建前会再次核验。服务只代表计划兴趣，全部交易动作仍走原业务。

## 0014 与证据

0014 为追加迁移：新增 `journey_plans`、`journey_copy_templates`、`journey_copy_previews`，扩展原 `journey_copy_sources`；旧来源字段及行完全保留。schema 位于 `db/journey-copy.schema.ts`，原来源表定义迁至此文件统一维护，没有第二套来源关系。

- `batch8-backend-red.txt`：7 个首次真实 API RED。
- `batch8-backend-hardening-red.txt`：完整 plan 缺失仍能保存空计划的实际 RED，修复为 422；optional preview 仅在字段省略时采用默认，显式 null 拒绝。
- `batch8-copy-revocation-race.txt`、`batch8-publication-revocation-race.txt`（主代理）：可控 DB hook 实际复现迟到读取跨撤销；对应修复后 review 全绿。
- `batch8-inquiry-bounds-red.txt` / `batch8-inquiry-bounds-green.txt`：合法 200 字目的地、1e9 分需求预算从旧边界拒绝到保留提交，超限仍拒绝。
- `batch8-backend-final.txt`：Node 24.22 后端定向 **184/184 PASS**，包含新计划/复制/模型、独立复核、旧分享/授权/媒体/离线同步、Journey、服务和原 DIY/按需业务回归。
- `batch8-backend-lint.txt`：定向 lint 零输出，exit 0。
- `batch8-schema-parity.txt`：隔离再次生成显示 **No schema changes**。

硬化验证含：同 client 不同 HTTP 键并发一份、不同 payload 冲突、目标墓碑、commit 撤权零残留、未知/失效引用规则、授权 generation 替换、源撤下/过期/删除/注销/单片刻拒绝、捕获账号及旧咨询边界。0014 实库列/默认值/索引唯一性与部分索引 predicate/外键和元数据一致；重复迁移 FK check 为空。主代理独立复核旧 0000–0013 的 14 份 SQL 哈希不变、真实旧 provenance 行保留。

这里没有“真实走过次数”。公开 copy_count 只数创建过的私人计划草稿，包括后来编辑或删除的历史创建事实；不是旅行、成交或履约指标。无外部服务调用与自动发布。

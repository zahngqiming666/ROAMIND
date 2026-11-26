# 第二阶段 API、数据与隐私

全部路径位于 `/api/v1`。完整396操作及131实体字段由当前代码生成至 `docs/API.md`、OpenAPI；下表解释新增领域边界，不替代具体请求合同。

|领域|主要入口|实际含义|
|---|---|---|
|独立旅程|`/journeys`、`/journeys/:id`、days、moments|不依赖购买订单；支持长时间范围和分页|
|原始记录|`/moments/:id`、`/moments?owned=1`|发生/记录时间分离，原文和修订保留，未知时间不虚造|
|媒体|`/journey-media/uploads`、chunks、complete、content、quota|真实分片与SHA、格式校验、账户额度、鉴权Range；非永久公开URL|
|离线|`/journeys/sync`|client/op稳定幂等；草稿/队列按账号分区，冲突另存需本人决定|
|协作|旅程members、invitations与companions|定向邀请、编辑/查看角色、同行关联需同意；退出/删除容器不销毁作者原文|
|分享|`/journey-shares`、preview、publish、revoke|本人明确选择字段/记录的独立快照；共同作者授权独立；撤销/举报/申诉|
|公开读取|`/published-journeys/:token`|服务端投影，不将隐藏原文或私人媒体ID先发给客户端再隐藏|
|服务|`/journey-services`及Journey/Moment services|只引用已核验业务节点，沿用原询价/购买/履约/评价，不把片刻变评价|
|计划复制|Journey plans、分享copy-template、copy|仅复制明确授权的计划字段；独立私密草稿，无照片/同行/情绪/自动订单|
|回忆|`/journey-memory/today`、years、search|本人原始事实检索；闰日严格匹配，未知年代独立，不把计划当发生|
|整理稿|`/journey-memories`|独立笔记+源ID/版本；可编辑接受拒绝，不覆盖原文；源变化实时标记|
|提醒与偏好|`/journey-memory/settings`、preferences|默认关闭，独立授权、安静时段与去重，可清除/关闭，非营销画像|
|导出|`/journey-exports`、`:id/download`|本人所有数据JSON或ZIP64真实媒体；15分钟、认证/撤销、逐块权限检查|

独立Journey领域位于 `db/journey.schema.ts` 等模型并由总schema导出。原始0000–0008迁移保留，0009–0015按批追加。原`buildNotebooks`仍是旧订单手账投影，不作为独立Journey/Moment存储。已有journey_memories表增量扩展，不丢弃旧数据；旧整理记录标明来源差异。

## 必须保留的边界

运营管理员的管理权限不包括越过作者权限读取私人Journey、Moment、媒体、Memory或导出。账号变化、撤权、容器退出、迟到异步响应和离线重放均有服务端检查，客户端退出/切号清理私人瞬态。读位只保存账号内几何，不持久化私人DOM快照。

原片没有自动EXIF清除或转码。分享原片需要单独明确确认；只对正文做可见性裁剪不能替代媒体脱敏。已下载文件不能远程收回。导出不打包他人的成员可读记录；生成过程中新增媒体会拒绝旧任务或终止流，要求重新生成，避免“成功”ZIP缺附件。

回忆只基于可核对的本人记录；当前整理为确定性来源卡片与独立手写笔记，不声称已调用真实生成模型。计划、未知日期与规则推断不补成旅行事实。偏好统计需本人授权，撤销后不再返回旧学习结果。

## 验证入口

- `tests/journey*.test.mjs`：时间/权限/媒体/离线/成员/分享/复制/Memory/导出与竞态。
- `tests/*browser.mjs`：Chrome真实API、字节上传/播放/下载、账户/撤权及手机布局。
- `scripts/verify-paired-restore.mjs`：全新隔离库与对象配对恢复，验证SHA、权限、修订、Memory与续传。
- `scripts/verify-native.mjs`：腾讯原生编译器；与微信模拟器、真机、支付外联验证分开记录。

外部接入和生产状态见 `docs/INTEGRATIONS.md`。本轮没有生产部署、真实付款或外发通知。

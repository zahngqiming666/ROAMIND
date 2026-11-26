# 保存后再整理：移入旅程

## API

`POST /api/v1/moments/:id/move`

请求体：`{ "version": 2, "journey_id": "目标云端旅程ID" }`。沿用认证、Idempotency-Key 与 X-Journey-Owner 协议。禁止附带文字、媒体、visibility 等其他修改字段。

返回：`{ item, previous_journey_id, sharing_withdrawn: true, notice }`。item 是 version + 1 的原 Moment，journey_id/day_id 为新归属，visibility 始终 private。原文、当前文字、地点、情绪、同行者、时间、时区、时间精度、媒体 ID、创建时间与 client_id 均保持原值。按原当地日期、原时区取得或创建目标旅程中的作者日期页；未知/年/月精度不虚构日页。

作者可以把退出或已删除旅程中仍属于自己的记录移入新的可编辑旅程。目标必须是本人拥有或本人为 editor/owner 的活动旅程；viewer、陌生账号、管理员都不能越权。目标权限在提交时再次 guard；过期版本 409，隐藏资源或权限不足 404。

移入是范围变更：所有包含该 Moment 的旧 draft/published/removed 分享快照与其活动作者授权都会持久撤销；移回旧旅程也不恢复。记录关联的本人私密服务节点随 Moment 移动，真实订单不变。已经下载的副本无法收回。使用者需要在按钮附近明确显示“移入后仅自己可见；原分享和作者授权撤回”。

## Web 离线层

`offlineRequest('/moments/'+localOrCloudId+'/move', 'POST', {version, journey_id:localOrCloudTargetId})` 映射本机 ID 到云端 ID。

调用页面应先 `syncJourneyOffline()`，再 GET 当前 Moment，展示/提交对应最新版本。mapper 自身不偷换 version，也不排入离线队列。当前必须联网，来源和目标均 synced，无待同步媒体、操作或版本冲突；否则明确报错，保留用户选择。

成功后保持原 `_local_id`，同时更新 cloud 与独立的 row.journey_id，清理列表/日期等响应缓存，read_epoch 自增以拒绝移动前发出的迟到 GET。普通 remember 新云端 Moment 时也修正 journey_id，避免真实云端已移动、本机仍显示旧集合。页面自己的列表缓存由 UI 集成层失效处理。

## 实际验证

`tests/journey-move.test.mjs` 7/7：完整字段保留、正确日期页、默认私密、作者及目标角色限制、版本与幂等、快照/授权撤销及不能复活、从删除容器恢复、提交时目标撤权原子回滚、真实照片上传后移动仍可取得逐字节相同的原件且旧成员原片访问关闭。

`tests/journey-move-offline.test.mjs` 4/4：旧本机归属修正、本机 ID 映射、缓存/读 epoch 更新、待同步和离线拒绝、显式版本保护。

新增 API+mapper 与现有 offline/collaboration 组合测试曾 41/41 通过；随后追加真实照片检查后新增测试单独 11/11 通过。未在此分任务运行完整仓库测试，按主代理要求留待最终集成。Web/原生按钮操作及原生编译由对应集成任务验证。

修改：新增 `server/journey-move.js`、`tests/journey-move.test.mjs`、`tests/journey-move-offline.test.mjs`；`server/journeys.js` 仅新增 import/install 两处；`web/journey-offline.js` 增量加入 move mapper/reconcile。

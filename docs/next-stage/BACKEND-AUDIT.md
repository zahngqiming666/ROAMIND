# 批次 0：后端与持久化审计

审计日期：2026-11-05。仅针对解压源码与隔离测试，不证明外部服务或商业上线已完成。

## 实际基线

- 原始工程有 104 张业务表、9 个已发布 SQL 迁移（0000–0008）、288 个 API 路由。`SQLiteD1.migrate()` 重复执行后仍为 9 个迁移，无重复数据。
- 系统 Node v22.14.0 满足原 `package.json` 的 `>=22.13.0`，但无法导入 `node:sqlite` 的 `backup`，导致并发测试模块加载失败：196 通过、1 失败。README 的 Node 24.22 要求更接近实际需求。
- 使用本机已有 Node v24.22.0 重新执行 `node --test tests/*.test.mjs`：**209 项通过，0 失败**。未安装依赖，未读取真实凭证，未调用真实支付/通知/模型。
- 完整原始输出：`evidence/baseline-backend.txt`。独立 HTTP 子进程打印监听成功，但该次 Node fetch 轮询未取得成功响应；已结束该隔离子进程，HTTP 浏览器验证由主任务继续，不将其记为通过。

## 复用与扩展位置

| 领域 | 已核对代码与函数 | 下一阶段约束 |
| --- | --- | --- |
| 身份 | `server/core.js` `authenticate()`；`customers`、`sessions`、`staff`；`server/api.js` 微信登录/退出 | 继续引用 customer ID，不建立第二套用户系统。生产 standalone 使用 Bearer hash，Sites 依赖可信网关注入身份。 |
| 事务/版本 | `Context.insert/update/guard/commit`，`SQLiteD1.batch` | 新表遵守 id/created_at/updated_at/version 约定。更新使用版本 guard；写入排队后不能立即假设 SELECT 已看到该行。 |
| 幂等/API | `handleApi()`；`registerV12()` 的 `add()`；`registerContracts()` | 写接口保留 Idempotency-Key、body hash、唯一键和事务。Journey 新模块通过同一注册链安装，保留所有旧路径。 |
| 数据持久化 | `server/sqlite.js` `prepare/batch/migrate`；`drizzle.config.ts`；`db/*.schema.ts` | SQLite 与 D1 共用 prepare/bind/all/first/run/batch。只追加 0009 及后续迁移，并将模型加入配置。 |
| 部署 | `server/local.mjs`；`worker/index.ts`；`scripts/run-framework.mjs` | 本地原生 Node 服务可无需 npm 依赖运行；Sites/Vinext 构建另需锁定依赖。worker 将 `/api/v1/` 交同一后端。 |
| 私有附件 | `server/api.js` `/files` | JPEG/PNG/WebP/PDF，1 MiB，受保护存储；读取允许 CRM 业务权限路径，不能直接作为私人 Journey 媒体 ACL。 |
| 私有视频 | `server/platform.js` `ownedMedia`，`/media/uploads`；`server/media-bindings.js` | MP4/WebM、32 MiB、32 KiB 分片、SHA256、Range；owner/admin/显式业务授权逻辑用于旧证据。音频、旅行媒体版本和离线媒体需新增。 |
| 旧旅行来源 | `trip_requests`、`trip_contexts`、`trip_plans`、`service_demands` | 稳定 source_type/source_id 关联，不将计划与预订转换成已发生的 Moment；保留旧入口。 |
| DIY/服务/跟团 | `api.js`、`services.js`、`services-core.js`、`tours.js`、`payment-routes.js`、`aftercare.js`、`sla.js` | 已有需求/报价/确认/履约/售后/支付退款状态机，Journey 只能关联，不复制交易体系。 |
| 后台任务 | `jobs.js` `runMaintenance()`；`service-jobs.js`、`platform-jobs.js`；worker scheduled / Node interval / token endpoint | 复用 outbox/inbox、唯一键、重试和健康记录；私人原文、同行、媒体不可默认进入地脉事件。 |
| 模型 | `domestic-model.js`、`dialogue.js`、`recommendation-model.js` | 有配置检测与受限输入投影；旅行整理须另加明确用户授权，保留原文，缺少模型返回可理解状态。 |

## 私人档案的边界

1. `Context.scope()` 明确允许 admin；`ownedMedia()`、`uploader()` 也有 admin 放行。**Journey/Moment 不能继承这些权限判断**，需作者、容器成员和可见性专用 ACL。
2. 共同行程容器不转移个人 Moment 所有权。容器删除/退出后，应能在本人档案中找回自己的记录。
3. 通用事务与幂等可复用，但修改必须另外验证成员权限、版本、删除状态；默认私密，服务端投影分享字段。
4. 现有 `chinaDay/serviceStart/serviceEnd` 明确用于国内服务时区，不应直接用于全球 Moment；记录应保留 UTC instant、IANA timezone、local_date 与精度，日期未知时留空。
5. 旧视频分片上传先写对象存储再提交 DB；DB 失败可能产生未引用对象。新媒体需要清理策略、删除状态和对象授权，不直接暴露 storage_key。
6. 原代码的私人视频过期作业仅把未完成上传标记 expired，未证明物理对象删除。新档案删除和导出必须清楚区分可见性撤销、逻辑删除与资源清理。

## 外部阻塞与证据范围

微信身份、支付商户、通知模板/网关、真实模型、外部地脉和真机行为均未在本审计联调。已有单元/集成测试证明的是隔离适配器下的业务规则。原 `node_modules` 缺失，框架构建由主任务处理。没有这些外部授权仍可完成 Journey 核心、私密记录和隔离验收，但不能宣称正式上线。

## 批次 1 实施交接

已实施 `server/journey-core.js`、`server/journeys.js`，通过 `server/v12.js` 安装到原统一 API。`server/api.js` 新增可选 `reauthorizeReplay(context,body,params,cachedResponse)` 路由钩子，同时保护常规幂等重放与并发重复请求回放；旧交易路由行为保持兼容。

实际接口：

- `GET/POST /journeys`：独立创建、默认私密、本人及有效同行容器列表。
- `GET/PATCH/DELETE /journeys/:id`：版本修改、仅创建者删除容器，个人 Moment 保留。
- `GET/POST /journeys/:id/days`：按需创建，按日期分页；日期记录按作者所有，返回按当地日期聚合的可见日期。私人 Moment 的自动日期不向其他成员泄露。
- `GET/POST /journeys/:id/moments`：按发生当地日期、发生时刻、记录时刻及 ID 稳定分页；未知日期排在最后，`day` 可筛选。
- `GET /moments?owned=1`：本人档案，保留退出/删除容器后的个人记录，按记录时间倒序分页。
- `GET/PATCH/DELETE /moments/:id`：作者原文与历史；同行仅可读显式 members 当前内容，不能读原文/历史或改写他人记录。
- `POST /journeys/from-source`：`request` / `travel_context` 来源所有权验证、dry_run、稳定唯一关联，保留计划与业务入口，不生成虚假 Moment。

字段约定：颜色为 `paper/ocean/coral/sand/moss`；Moment 精度为 `exact/day/month/year/unknown`，与 `web/journey-model.js` 共用时间校验。`original_text` 原样不可修改，`text` 是当前版本，`recorded_at` 为 `created_at` 的响应别名。`place` 接受 name/label/address/country/region/source 与成对经纬度；companions 为字符串数组，最大 30 项。Journey 的来源/客户端标识不向其他成员投影。编辑、删除必须提供 version。

`db/journey.schema.ts` 与追加 `drizzle/0009_journey.sql` 建立 12 张表：journeys、journey_members、journey_days、moments、moment_revisions、journey_media、journey_media_versions、journey_links、journey_companions、journey_shares、journey_copy_sources、journey_memories。后 7 类中的媒体/分享/复制/Memory 等仅为后续批次所需的数据基础，不代表上传、公开分享、复制、生成回忆已经交付。

Drizzle 元数据已完整同步：从 0008 快照在隔离 `work/batch1-drizzle` 生成，仅新增上述 12 表；采用生成的 0009 SQL、0009 snapshot 和 journal 追加项，已发布的 0000–0008 SQL 经 SHA256 检查未改动。再次生成输出 `No schema changes`。自动化核对新表的字段、索引、外键与 CHECK 约束一致。

最终验证（Node v24.22.0）：

- `tests/journeys.test.mjs` 与共享模型共 **30/30** 通过，含越权、管理员旁路、撤权缓存重放、私人日期侧漏、输入原型键、年份 0000、原文/修订、长旅程、迁移重启与元数据一致性。
- 全部 `tests/*.test.mjs` **243/243** 通过；新后端/模型/测试 ESLint 通过。
- 证据：`evidence/batch1-backend-green.txt`、`evidence/batch1-backend-full.txt`、`evidence/batch1-drizzle-generate.txt`；有意义的失败阶段另存为对应 red 文件。

本批后端无未解决阻塞。界面、媒体上传、离线队列、真实成员邀请、公开分享等按后续批次继续，仍不宣称外部平台联调或正式上线。

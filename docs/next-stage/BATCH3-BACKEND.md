# 批次 3：私有媒体后端交接

验证日期：2026-11-05；运行时 Node v24.22.0。本文件记录后端及隔离适配器证据，Web 浏览器和微信客户端结果由各自验收文件记录，不代表真实微信身份、外部对象存储或真机联调。

## 已交付

`server/journey-media.js` 通过原 `server/v12.js` 注册到统一 API，继续使用原 customers/sessions、Context 事务、版本与幂等机制。Moment 继续使用 `media_ids`，只允许绑定本人已 ready 且未删除的媒体，提交时再次检查媒体版本。旧 `/files` 和 `/media` 业务权限及流程保持兼容。

| 接口（统一前缀 `/api/v1`） | 行为 |
| --- | --- |
| `GET /journey-media/quota` | 返回逻辑用量、上传预留、可用额度、待清理对象数量、实际类型/大小限制和存储连接状态。文字记录不受媒体额度限制。 |
| `GET /journey-media?cursor&limit` | 本人媒体管理列表，含未绑定 ready 原件与未完成/失败/取消/过期状态；不返回 storage_key。 |
| `POST /journey-media/uploads` | 参数 name/mime/size/sha256/client_id，可选 journey_id；创建 24 小时上传会话并原子预留额度，按同一用户的完整 hash、大小、MIME 去重。 |
| `GET /journey-media/uploads/:id` | 返回当前状态、chunk_size、received_indices、received_bytes，供重启后续传。 |
| `PUT /journey-media/uploads/:id/chunks/:index` | JSON `{base64}`，固定 32 KiB 分片（最后一片除外），验证长度、索引、重复内容的 hash。 |
| `POST /journey-media/uploads/:id/complete` | 校验全部分片、总大小、完整 SHA256 和真实容器结构，保存一个 actual original 版本；缺片 409，格式/hash 不符 422，存储故障 503。 |
| `DELETE /journey-media/uploads/:id` | 取消未完成上传、释放预留；已经 ready 返回 cancelled:false，不删除可能已被其他 Moment 使用的去重原件。 |
| `GET /journey-media/:id` | 返回安全元数据和真实原件版本。 |
| `GET /journey-media/:id/content` | 认证读取、单段 Range、private/no-store/nosniff；读存储后再次核对授权。 |
| `DELETE /journey-media/:id` | 明确传 version；作者撤销所有引用读取，释放逻辑占用，返回 cleanup_pending，物理删除独立重试。 |

所有写入要求原 Idempotency-Key。上传重放再次校验作者、当前容器权限和终止状态，删除或取消的对象不能通过旧缓存复活。分片使用每用户每分钟 2048 次的独立上传额度，其他写入仍为原 90 次；没有关闭限流。

默认总额度 256 MiB，单图片 20 MiB、视频 32 MiB、音频 20 MiB；可通过 `JOURNEY_MEDIA_QUOTA_BYTES`、`JOURNEY_IMAGE_MAX_BYTES`、`JOURNEY_VIDEO_MAX_BYTES`、`JOURNEY_AUDIO_MAX_BYTES` 明确配置。支持 JPEG/PNG/WebP、MP4/WebM，以及 MPEG/MP4/WAV/Ogg/WebM/AAC 音频。HEIC 不能仅修改 MIME 冒充 JPEG。实际支持情况以 `/quota` 返回为准。

## 权限与生命周期

默认只有作者能读。其他人只有在某个当前有效 Journey 内、一个明确标记 members 的未删除 Moment 引用该媒体，且其当前仍有容器权限时才能读。运营管理员没有私人媒体旁路。作者可在本人媒体管理中找回未绑定原件；原件不因上传会话到期而过期。

未完成上传的终态为 failed/expired/cancelled，旧 client_id 不复活；用户明确重试时创建新 client_id。网络或对象存储暂时失败保留上传会话、已提交分片和预留，后续可继续。完整性/格式不合格明确转 failed 并释放预留。容器删除或退出不会隐式删除作者已经保存的媒体。

对象存储与数据库不能组成跨服务事务，因此每次物理写入先登记 durable staging 对象，再写存储，最后由同一个业务事务启用该对象。每次尝试有独立对象地址；业务去重在数据库完成，旧清理任务无法删除重试的新地址。失败数据库提交留下的 staging 对象会回收；写入有短租约，取消或超时后的晚完成写入会重新登记待清理。删除接口先撤销访问和释放逻辑额度，绝不声称物理字节已被删除。

`runJourneyMediaMaintenance()` 接入原 jobs 调度。本人列表/额度/状态读取只做数据库内的有界过期处理：仅过期 uploading 会话、标记无效或超过 10 分钟的 staging。物理清理只在维护任务执行，每次最多 200 个对象、4 个并发，5 秒后停止领取新任务，单次存储操作最多等待 15 秒；远端删除故障不会拖慢用户列表。成功调用 BUCKET.delete 后才标记对象 deleted；故障保留 last_error 和退避重试时间。`server/local.mjs` 已提供受路径边界保护的 put/get/delete 适配器，并允许认证获取后生成的 blob 图片预览。远端实际 BUCKET 适配器仍需要实际提供 delete 能力；缺失或失败会保留待清理状态。

## 内容校验的实际范围

`server/journey-media-format.js` 由独立审查子任务实现，检查签名、容器边界、实际轨道种类、尺寸或容器音频信息。WebM/MP4 音频不能通过改 MIME 隐藏视频轨道。全文件和分片均核对 SHA256。

当前仅保存用户提供的真实原件，metadata 明确标记 `validation: container_structure`、`transcoding: not_performed`、`exif: not_extracted`。这不是完整的服务器端解码、转码、EXIF 提取或恶意内容扫描；没有声称生成不存在的缩略图/压缩版。内容 Range 当前从存储读取并校验完整原件后返回片段，受上述文件大小上限约束；尚未实现对象存储的流式范围读取优化。

## 迁移

追加 `drizzle/0010_journey_media.sql`，新增 journey_media_uploads、journey_media_chunks、journey_media_clients、journey_media_objects 四表，另为 journey_media 增加按作者/hash/大小/MIME 的活动内容部分唯一索引。`db/journey-media.schema.ts`、`db/journey.schema.ts`、drizzle 配置、0010 snapshot 与 journal 对应。

从 0009 metadata 在隔离 `work/batch3-drizzle` 实际生成，已发布 0000–0009 SQL 的 10 个 SHA256 均未改变。重复生成输出 `No schema changes, nothing to migrate`。测试逐项核对新增表及 journey_media 的列、索引、外键、CHECK，重复执行迁移后原件仍可读。

## 验证证据

- 先写 API 用例并观察接口缺失的 RED：`evidence/batch3-backend-red.txt`。
- 初始实现的 6 项失败均由手写 PNG 测试数据不合格触发，保留 `evidence/batch3-backend-initial.txt`；使用仓库真实 PNG 后验证成功，没有放宽格式校验。
- 独立审查发现并重现清理/重试竞态，修复后 API 与独立并发审查 **22/22 通过**：`evidence/batch3-backend-targeted.txt`。覆盖慢写取消、慢读撤权、并发完成、去重、并发额度、终态重放、Range、存储写/读/删除故障、过期边界、元数据一致性、用户读取不等待物理删除（该项 RED 在 `evidence/batch3-cleanup-read-red.txt`）。
- 当前全仓 Node 测试 **331/331 通过**：`evidence/batch3-backend-full.txt`。
- 本次后端、模型、迁移配置与测试的定向 ESLint 无错误/警告：`evidence/batch3-backend-lint.txt`。
- Drizzle 生成和再次核验：`evidence/batch3-drizzle-generate.txt`、`evidence/batch3-drizzle-parity.txt`。

本批后端暂无未解决的功能阻塞。以上是本地实际文件与隔离存储故障注入的证据；未宣称外部生产存储、真实微信会话或真机全部通过。批次 4 功能未提前实现。

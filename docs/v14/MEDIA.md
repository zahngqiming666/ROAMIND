# 私有视频与业务证据绑定

新增media_bindings元数据表，不复制或公开视频内容，不改写原媒体、订单、工单或发现者数据。引用原private_media，业务关联为稳定唯一(media_id,kind,business_id)，撤回后保留记录，重新关联沿用同一ID并留审计。

## 集成

- API调用 `installMediaBindingRoutes(add)`。
- 原platform.js的 `ownedMedia(c,id)` 保留上传者和管理员授权；其他情况调用 `await authorizedMedia(c,m)`，仅true时允许业务负责人读取媒体。现有GET /media/:id的ready、Range、存储校验及认证保持不变；不要把业务绑定许可扩展到分片上传或修改内容。
- Drizzle收录db/media-bindings.schema.ts；db/ddl/media-bindings.sql为隔离测试及正式追加迁移对照。
- Web操作台已复用 `cmp-library-play` 播放动作，现有completionAction会显示原受保护播放器。没有公开URL，仍从认证GET /media/:id获取。

## 接口

| 方法与路径 | 输入/返回 |
|---|---|
| POST /media/:id/bind | {kind,business_id}；返回item稳定关联，已有active关联返回already_bound |
| DELETE /media/:id/bind | {kind,business_id}；撤回关联，返回revoked；再次撤回幂等 |
| GET /media/:id/bindings | 上传者/admin查看本媒体关联历史；工作人员只看自己实际负责且有权限的active关联 |
| GET /business-media?kind=...&business_id=... | 本人/admin/实际业务负责人读取关联的ready媒体items |

kind仅支持：

| kind | 客户归属 | 非管理员业务负责人权限 |
|---|---|---|
| tour_ticket | tour_aftercare_tickets→tour_orders.customer_id | 当前tour_orders.owner_id且具备tours |
| discovery | discovery_submissions.customer_id | 当前发现者记录owner_id且具备discoveries |
| service_case | service_cases→service_bookings.customer_id | 当前service_bookings.owner_id且具备orders |
| diy_ticket | service_tickets.customer_id | 当前工单owner_id且具备tickets |

POST/DELETE只有上传者或管理员可执行。绑定时媒体必须ready，且业务客户始终等于原媒体上传客户；管理员也不能混绑不同客户的媒体和业务。绑定写入添加媒体状态/版本及业务版本事务guard，防止并发变更后仍写入旧授权。关联作为独立元数据证据指针，不通过任意文本编号推定权限。

`authorizedMedia(c,m)` 只处理额外的工作人员业务访问：必须有active显式关联、实际assigned owner、当前有效且未撤销的staff和对应权限，业务客户必须仍匹配媒体客户；其他情况返回false。它不授予管理员/上传者权限（原ownedMedia已有），不接受宽泛客户接待范围、曾负责记录或猜测媒体ID代替授权。业务负责人转派、staff到期/停用、权限撤销、绑定撤回后即时失去此路径。每次查询读取当前业务归属和staff记录。

列表仅返回id/name/mime/size/status/created_at/expires_at和关联元数据，不返回storage_key、分片地址、哈希、其他客户资料或公开下载链接。ready媒体的expires_at沿用原上传会话语义，不自行把已完成视频误删或设为公开资源。

## Web闭环

跟团售后提交和追加证据成功后，只识别每行完全符合 `/^pri_[a-f0-9]{32}$/` 的视频ID，去重后调用bind。先保存真实工单，再绑定媒体；普通证据编号不会被误当视频。

自动关联部分失败时明确提示“售后已保存，视频未关联”，用户在原工单“关联视频”里选择本人已完成的视频或填写已授权视频编号重试，不需要重新提交工单。每个工单通过business-media显示实际绑定视频，支持认证播放；上传者/admin可撤回业务授权，保留自己媒体库访问。上传入口沿用#media-library。

其他发现者/单项/DIY客户端在创建业务成功拿到原business_id后使用同样接口；展示证据调用业务列表，不把用户提交的任意媒体ID直接公开。原生/发现者Web绑定由主任务在共享页面集成。

## 验收

最初2项因缺authorizedMedia函数与绑定路由RED，后实现GREEN。专项 `node --test tests/media-bindings.test.mjs` 验证：

- 未绑定的工作人员不能访问；active显式关联、撤回、重新关联、staff撤销即时生效。
- 上传者/管理员都不能跨客户混绑；未完成上传拒绝；稳定唯一关联不重复。
- 跟团按当前order owner而非旧ticket owner；DIY按owner+ticket权限；单项按booking owner+orders权限。
- 业务列表与媒体关联列表保持范围隔离，不暴露存储位置。
- Web工单创建成功之后才绑定exact私有视频ID，去重并忽略其他证据文本。

测试全部为内存隔离数据库，无真实视频上传或生产变更。原GET媒体实际Range端到端、主路由挂接与追加迁移由主任务统一验收。

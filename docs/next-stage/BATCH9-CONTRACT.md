# 批 9 冻结合同：本人真实记录的回看、整理与导出

所有接口需当前本人身份，并核对X-Journey-Owner；写请求沿旧Idempotency-Key。无管理员私密旁路，无付费门槛，不写营销画像。Memory只看本人author_id且未删Moment，计划/订单/服务状态不作为经历。所有返回no-store。

## 那年今日、年度、检索

- GET /journey-memory/today?date=YYYY-MM-DD&timezone=IANA&cursor&limit -> {date,timezone,items:Moment[],next_cursor,total,leap_day_policy:'exact_date',notice}。date可省略为指定时区的当前当地日期，timezone省略取本人设置或Asia/Shanghai。只匹配time_precision=exact/day、local_date月日相同且年份严格早于参照日期；2月29日只在2月29日匹配，不挪用2月28日。精度不足不伪造某一天。
- GET /journey-memory/years -> {items:[{year,moment_count}],unknown_year_count,definitions}，年份降序。明确year/month/day/exact均能归入其记录年份；unknown单列，不用created_at代替发生年份。
- GET /journey-memory/years/:year?cursor&limit -> {year,summary:{moment_count,recorded_days,journey_count,place_count,media_count},places:[{label,count}],emotions:[{label,count}],items:Moment[],next_cursor,definitions}。year为0001..9999；recorded_days仅exact/day的不同当地日期，journey_count只数有本人Moment的容器，place_count是明确地点标签数不是地理去重/国家数，media_count只本人ready未删且该年Moment引用的不同媒体。places/emotions最多20个高频标签，另有summary完整计数；无里程、访问热度或计划“走过”数。
- GET /journey-memory/search?text&place&emotion&companion&from&to&year&precision&journey_id&cursor&limit -> {items:Moment[],next_cursor,total,filters,definitions}。文字匹配当前text或original_text；place只地点名字/标签/地址/地区/国家，emotion/companion匹配本人写入的标签。按字面子串匹配，不把%或_当通配符。from/to为有效YYYY-MM-DD，使用明确exact/day日期；month/year记录可用year/precision检索，不假造区间日。precision=exact|day|month|year|unknown。默认所有本人记录，包含退出或删除容器后的本人Moment。

Moment沿原momentView完整本人投影，含id、journey_id、original_text、text、明确的place/emotion/companions/media_ids、occurred_at/local_date/timezone/time_precision、created_at(记录时间)/updated_at/version。源跳转沿/moments/:id。分页默认30、最大100，cursor为不透明字符串；不静默截断全部记录。列表按发生日期降序、未知日期在后，以created_at/id稳定续页。

## 独立整理稿（确定性基础能力）

POST /journey-memories，body {moment_ids:[本人Moment ID],title?:string,client_id:string} -> {item:memoryView}。明确选1..100条，不把全部档案默默外发；此上限是单份整理选择数，不限制年度检索/导出。生成mode='deterministic_v1'，不调用收费模型，不写原文。默认标题“整理的N条片刻”，按真实发生时间顺序排列引用。

GET /journey-memories?cursor&limit -> {items:memoryView[],next_cursor}。
GET /journey-memories/:id -> {item:memoryView}。
PATCH /journey-memories/:id，body {version,title?:string,notes?:string,entries?:[{moment_id,note}]} -> {item:memoryView}。仅编辑整理稿自己的标题/备注，不能提交原文、发生时间、媒体或source_ids；条目必须来自已选择的来源，entries可以重新排序/取子集。title<=160，notes<=10000，entry.note<=1000；明确标作个人整理备注，不冒充原Moment事实。
POST /journey-memories/:id/accept，body {version} -> {item}。source_state必须current，否则409，请重新查看源；接受仅保存本人的整理稿，不发布。
POST /journey-memories/:id/reject，body {version} -> {item}，标记rejected，可从列表查看或删除。
DELETE /journey-memories/:id，body {version} -> {deleted:true}，软删除且旧回执不复活。

memoryView={id,version,title,status:'draft'|'accepted'|'rejected',mode:'deterministic_v1',generated_at,edited_at,source_state:'current'|'changed'|'deleted',notes,entries:[{moment_id,note}],sources:[{moment_id,source_version,status:'current'|'changed'|'deleted',moment:Moment|null}]}。
兼容旧预留表行：mode='legacy'、generated_at=null 时显示“历史整理稿”，不将旧内容声称为本次确定性生成。0015 保留所有旧字段值；安全投影仍只接受白名单备注和当前本人来源，不恢复旧快照正文。
只存来源ID/版本和整理稿自己备注，不持久复制原Moment文字/媒体快照。源版本改变时status=changed、moment返回当前本人源（明确不是生成时版本）；源删除/不再归本人时status=deleted、moment=null，不还原旧quote。总体source_state按deleted优先、再changed。memoryView(c,row)为导出可复用安全投影helper。只有current能accept；PATCH不改变来源版本，想基于新源再整理须明确生成新稿。

## 独立偏好与通知设置

GET /journey-memory/settings -> {item:settings,observed_places:[{label,count}],notifications:{channel:'in_app',external_status:'not_connected'},notice}。
PUT /journey-memory/settings，body {version:0(新建)/当前,learning_enabled:boolean,notifications_enabled:boolean,quiet_enabled:boolean,quiet_start:'HH:mm',quiet_end:'HH:mm',timezone:IANA,preferences:{places:[],interests:[],excluded_places:[]}} -> 同GET。所有布尔项须显式，places/interests/excluded_places每项<=100字符、最多30项。
默认version0，learning_enabled=false，notifications_enabled=false，quiet_enabled=true，22:00–08:00，timezone=Asia/Shanghai，偏好数组空。learning_enabled只允许本功能把本人明确地点标签计为observed_places，最多20项，不推断喜欢/去过，不从私人情绪或同行身份建画像；用户可修改自己places/interests并用excluded_places更正不希望计入的标签。关闭时observed_places=[]，统计不持久化，不写旧commercial preferences或recommendation_logs，不外发。
DELETE /journey-memory/preferences，body {version} -> 同GET，清空偏好及排除项并关闭learning_enabled，不改通知许可。

仅notifications_enabled=true且当前当地时钟不在安静时段时，维护作业才为真实那年今日生成一条站内提醒。quiet_start==quiet_end且quiet_enabled代表全天静音；跨午夜正确处理。按账号+当地日期去重，重复调度/关闭再打开不重复。标题仅“有一段过去的记录，可以回来看看”，不放原文、同行身份、旧地点或媒体。外部通道明确not_connected，不把站内提醒当推送已送达。关闭设置阻止后续提醒，已生成站内记录仍是历史事实。页面能查看不依赖许可。

## 基础媒体导入

不新增导入表/替代上传。沿批3真实媒体队列、类型/hash/额度校验，选择照片/视频/音频后由本人明确确认local_date/time_precision/timezone（可选择unknown）。不读取lastModified当拍摄事实，不声称提取EXIF。所有媒体ready后，沿既有POST /journeys/:id/moments保存private Moment与稳定client_id；用户编辑确认发生时间后才生成记忆依据。默认不从文件名、计划日期或上传日期推发生日期。

## 结构化与实际媒体导出（主代理实现）

POST /journey-exports {journey_id?:id|null,format:'json'|'zip',include_media:boolean} -> {item:{id,version,status,format,include_media,expires_at,url:'/api/v1/journey-exports/:id/download'}}。
GET /journey-exports?cursor&limit -> {items,next_cursor}；GET /journey-exports/:id -> {item}；DELETE /journey-exports/:id {version} -> revoked。
GET /journey-exports/:id/download：认证owner、X-Journey-Owner、no-store，创建15分钟内开始下载，真实JSON/ZIP流，无公共token或服务端原文临时包；json必须include_media=false，zip可选择是否含媒体。只有本人所有内容，成员可读或批6发布grant不代表获准导出别人的数据。具体旅程也允许本人已退出/容器已删除的原Moment，不读他人容器描述。

archive.json schema_version='youxin.archive.v1'，exported_at，scope:{journey_id,ownership:'author_only'}，read_consistency说明为逐条重验的实时读取而非数据库快照，journeys/days/moments/revisions/plans/service_links/companions/media/memories数组。保留原文、发生/记录/修改时间、精度/时区、版本及必要关系；没有storage_key、缓存、授权token。只有含实际媒体的ZIP有archive_path。下载读媒体前后再检查权限，源删除/停用/撤销终止后续字节；已下载副本无法远程收回。基础能力免费，不外发数据。
导出记录集合以任务创建时间为上界，各记录读取当前版本。如果集合内的旧 Moment 后来新增了创建时间晚于任务的本人 ready 媒体，下载开始前返回 HTTP 409 EXPORT_SOURCE_CHANGED，要求创建新任务，避免正文引用附件而 ZIP/清单没有文件；下载已经开始后才发生该变化，则停止流且不生成完整成功包，不能把已发出的 HTTP 200 改成 JSON 409。下载方必须将中断视为失败并丢弃未完成结果。

## 错误

401未登录或账号变化；404不是本人/已删除/不可读；409版本、旧回执或同client_id不同内容、整理来源过期不允许accept；422字段、日期/时间、容量错误。整理和设置不自动触发任何外部模型/通知/交易。年度公开分享未自动实现；需要另行明确选择原内容并走既有发布授权，不能把私人年度页直接变公共链接。

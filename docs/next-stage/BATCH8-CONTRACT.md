# 批 8 冻结合同：私密计划与明确授权的复制

所有新私有接口核对 X-Journey-Owner，写入沿旧 Idempotency-Key。计划明确接入旧 POST /trip-requests、/service-demands 时也核对可选捕获账号头；未携头旧流程不变。旧trip-requests目的地支持200字，需求预算支持0..1000000000分，与计划合法值一致；交易金额上限未改变。只 Journey 创建者能读写其计划和允许该计划复用，成员及管理员无旁路。计划与 moments/journey_days/媒体/交易表分离，不生成“已经历”的内容。新复制容器为 source_type='copy'，source_id 使用本次稳定操作标识，而非限制每人每来源只能复制一次。

## 私密计划

GET /journeys/:id/plan -> {item:null|planItem,source:null|sourceView}。
PUT /journeys/:id/plan，body {version:0(新建)/现版本,plan:<完整结构>} -> {item:planItem,source}。
DELETE /journeys/:id/plan，body {version} -> {deleted:true}；撤销此计划所有复制模板，但不删除 Journey 或记录。

planItem={id,journey_id,version,visibility:'private',plan,services:[]}; services 为按 reference 去重的批7安全 service 投影，过期保留已授权的公开标题且 available=false，无旧价或徽标，不包含真实订单引用。

plan={title:'',destination:null,start_date:null,end_date:null,timezone:'Asia/Shanghai',duration_days:1,budget_cents:null,party:{adults:1,children:0,seniors:0},interests:[],pace:'slow'|'balanced'|'full',stops:[]}
stop={key,day,title,note:'',place:null|{name,region?,country?},service_refs:[{kind:'sku'|'tour_product',id}]}

只有上述字段。title<=160，destination<=200；stop key<=80且唯一，title<=160必填、note<=500；place.name<=160必填，region/country<=100。没有经纬度、人名/账号、媒体、Moment ID、订单/核销码或旧价格字段。service ref 只收 kind/id，核验标题由服务端另行投影；同 stop 重复引用拒绝，跨 stop 可以重复安排。

最多120个stop，每stop最多5个service_refs、总计300个，interests最多20项每项80字。party成年人1..100，儿童/老人0..100且合计<=100；budget_cents为null或0..1000000000整数，未知不是0。pace默认balanced。duration_days支持1..3652059，不按天创建记录或展开空天。日期须成对有效0001..9999年YYYY-MM-DD且含首尾跨度等于duration_days；timezone为明确IANA。完整规范化结构UTF-8<=48KiB，超限明确422，不截断。

新服务引用必须经过真实目录核验；自己已保存或复制模板明确包含的旧引用失效后可以保留并编辑其他计划字段，但不得偷换新失效ID。计划保存不会加入批7 journey_links、创建订单或外发事件。

## 无经历的计划分享入口

POST /journeys/:id/plan/shares，body {title,scope:'link'|'public',expires_in_hours?}，只owner且已有计划可创建原journey_shares草稿。source_mode=journey、selection/snapshot=[]；旧preview.view仅标题/notice、items=[]，不含plan。用户明确“发布标题并预览可复制计划”后沿原share preview/publish发布标题，再copy-template preview展示实际白名单、另行明确allow。授权前不公开私人计划，不需要伪造Moment；旧shares创建接口仍要求选择真实片刻。双端可在一个向导连续完成两次明确确认。

## 作者明确允许复用

只支持自己创建的Journey，其自己发布且有效的link/public、source_mode=journey分享；private/members、单Moment、draft/revoked/removed/expired/deleted、源Journey删除、作者停用均拒绝。默认无复制许可。旧分享的原文/原片裁剪不变；此入口明确告知“以下计划内容将另外允许公开查看与复制，请核对计划文字及地点”。

GET /journey-shares/:id/copy-template -> {item:当前allowed模板|null,draft:最近draft|null}。
POST /journey-shares/:id/copy-template/preview，body {plan_version,selection:{include:[字段名],stop_keys:[明确选择的stop.key]}} -> {item:templateItem,preview_hash,view:templateView}。include固定枚举 title,destination,dates,timezone,budget_cents,party,interests,pace；duration_days是公开结构必需信息。未选字段使用新计划的空值/默认值；未选timezone为UTC，不继承来源时区。未选日期为空。未选节点不进模板。允许空节点的纯结构模板。

每次preview是独立draft，不改变现有allowed模板。公开stop.key由服务端重新生成，不公开私人节点标识。preview有效30分钟，存储真实预览hash及指定plan/share版本。修改私人计划或分享使旧draft不能确认。

POST /journey-shares/:id/copy-template/allow，body {template_id,version,preview_hash,confirm_public_plan:true} -> {item:templateItem,view:templateView}。只允许刚看过的指定版本白名单快照；同一分享旧allowed模板同时撤销，新模板成为唯一allowed。未来编辑私密计划不会扩大此固定快照。需要公开新结构则重新preview+allow。
POST /journey-shares/:id/copy-template/revoke，body {template_id,version} -> {item:templateItem}。只作者可撤销，旧确认/复制回执不能复活许可。

templateItem={id,version,status:'draft'|'allowed'|'revoked',plan_version,preview_hash,preview_expires_at,allowed_at,revoked_at,selection:{include,stop_keys}}（仅作者接口）。template_version是每分享递增的授权generation（不同于作者item.version）；新授权不会与旧授权复用同一generation。templateView={template_version,plan,services,copy_count,notice}（公开白名单，不带模板/私人Journey/plan/作者ID或私有selection.stop_keys）。复制次数只统计真实创建私人草稿，不宣称实际走过。

## 公开读与复制者预览

GET /published-journeys/:token/copy-template -> {view:templateView}，匿名可读且no-store；无当前许可统一404。
旧 GET /published-journeys/:token 的 view 增加 copy:{available:false} 或 {available:true,template_version,copy_count}。不含private/root/parent Journey ID。客户端用当前token构建 #journey-copy/:token 或原生token页；不依赖任意URL。
后端export readPublishedCopy(request,env,token)返回templateView，并让既有readPublishedShare附上述copy摘要，Node/Worker/JSON同一规则。

POST /journey-copies/preview（需登录），body {token,template_version,plan?:<复制前修改后的完整计划>} -> {preview_id,preview_hash,expires_at,view:templateView}。不传plan则使用授权模板但start_date/end_date一律null；传plan可调整完整私人计划与日期/预算/人数/兴趣/节奏/节点，服务新引用仍须真实核验。preview有效30分钟。不能增加未经核验的服务ID，但文字/地点是本人显式输入，不自动读取原Moment。
POST /journey-copies/confirm，body {preview_id,preview_hash,client_id} -> {item:journeyView,plan:planItem,source:sourceView,copied:true}。client_id必填<=150，账号内唯一；同一client_id与同一源授权/规范化计划重复只得到同一份草稿，不同内容409；新的client_id可以再次从同一来源创建不同草稿。

确认事务重新检查分享、授权generation、计划源存续及账号、预览hash/期限。Journey+plan+journey_copy_sources在同事务创建，绝不建立Moment/Day/媒体/同伴/订单。预览与确认间撤权返回404/409且无目标残留；幂等重放也重验源授权与目标墓碑，已删除目标不能被旧设备复活。已经编辑目标后旧确认回执返回409，前台GET当前本人计划；预览过期不影响已创建个人计划，旧回执仍必须满足来源授权。

## 来源与两代血缘

既有journey_copy_sources扩customer_id、root_journey_id/root_share_id、template_id/template_version、client_id/request_hash等最小字段；source_share_id=直接分享，source_journey_id=直接父Journey；root保持第一代来源。复制品再次发布自己明确选择的计划并允许复制时，第三人的直接父变为第二代，root不改。

sourceView仅本人计划/复制结果接口返回；有效时 {available:true,label:'来自获准复用的旅行计划',title,url:'/s/<当前有效token>',lineage:{root_journey_id,root_share_id,parent_journey_id,parent_share_id}}；失效时仅 {available:false,label:'来源已不可用',title:null,url:null}，不返回原标题/token/作者/lineage。底层血缘仍保留供下一代正确传递，不向公开模板暴露。

源删除、停用、撤销许可、授权generation更换或分享失效后，已经复制的本人私密计划仍可读写，不回收其显式保存内容；来源展示泛化。根来源已失效但直接父自己重新创作并明确允许当前计划复制时，允许新复制，root只作受保护血缘记录，不提供不可用根内容。

## 错误与范围

401账号变化/未登录；404不可见、无授权或失效；409版本/hash/同client不同内容/并发冲突；422字段及容量校验；不静默截断长旅程。所有新私有写在线确认，无后台代登录或自动发布。只批8，不提前实现Memory或社交流。

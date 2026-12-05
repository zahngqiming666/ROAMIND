import {installJourneyFolio} from './journey-folio.js';
import {installJourneyProfileRoutes,captureScopeSql} from './journey-profile.js';
import {fail,now,parse,sha,str} from './core.js';
import {JOURNEY_FIELDS,MOMENT_FIELDS,fields,version,clientId,journeyData,journeyView,momentView,journeyAccess,guardJourneyAccess,momentAccess,momentData,pageParams,cursorWhere,paged,ensureDay,revision,calendarDate,activeParticipantSql,sharedMomentSql} from './journey-core.js';
import {withdrawJourneyAuthor} from './journey-collaboration.js';
import {attachJourneyGallery,momentKindFilter} from './journey-gallery.js';
import {installJourneyMoveRoutes} from './journey-move.js';
import {createJourneyConversation} from './journey-dialogue.js';

async function newJourney(c,body,source={}){
 const data={...journeyData(body),visibility:'private',...source},client_id=clientId(body.client_id),client_hash=await sha(JSON.stringify(data));
 if(client_id){const prior=await c.one('SELECT * FROM journeys WHERE customer_id=? AND client_id=?',c.user.id,client_id);if(prior){if(prior.deleted_at||prior.client_hash!==client_hash)fail(409,'CLIENT_ID_CONFLICT','此本地记录已保存、删除或内容不同，请刷新后处理');return prior;}}
 const row=c.insert('journeys',{customer_id:c.user.id,...data,client_id,client_hash,deleted_at:null});
 c.insert('journey_members',{journey_id:row.id,customer_id:c.user.id,role:'owner',status:'active'});
 createJourneyConversation(c,row);
 c.audit('journey.created','journey',row.id);return row;
}
async function legacySource(c,body){
 if(typeof body.source_type!=='string'||!['request','travel_context'].includes(body.source_type))fail(422,'JOURNEY_SOURCE','请选择需求或旅行背景来源');
 const table={request:'trip_requests',travel_context:'trip_contexts'}[body.source_type];
 const row=await c.own(await c.get(table,str(body.source_id,'来源编号',100)));return {row,table};
}
const journeyReplay=async(c,b,p)=>{await journeyAccess(c,p.id,{write:true});};
const momentReplay=async(c,b,p)=>{await momentAccess(c,p.id,{write:true});};
const journeyFields=JOURNEY_FIELDS.split(' ').map(x=>x+':'+(['start_date','end_date'].includes(x)?'date':'string')).join(' ');
const momentFields='text:string emotion:string place:object companions:array occurred_at:date-time local_date:string timezone:string time_precision:string intentional_blank:boolean location_pending:boolean visibility:string media_ids:array client_id:string capture_time_adjusted:boolean';

export function installJourneyRoutes(add){
 installJourneyFolio(add);
 installJourneyMoveRoutes(add);
 installJourneyProfileRoutes(add);
 add('GET','/journeys','','本人及有效同行成员的旅程，默认每页30条；cursor/limit游标分页。',async c=>{
  const {limit,cursor}=pageParams(c),next=cursorWhere(cursor);
  const rows=await c.all(`SELECT journeys.*,(SELECT role FROM journey_members WHERE journey_id=journeys.id AND customer_id=?) AS role FROM journeys WHERE deleted_at IS NULL AND EXISTS(SELECT 1 FROM customers WHERE id=journeys.customer_id AND status='active') AND (customer_id=? OR EXISTS(SELECT 1 FROM journey_members m WHERE m.journey_id=journeys.id AND m.customer_id=? AND m.status='active' AND m.deleted_at IS NULL))${next.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,c.user.id,c.user.id,c.user.id,...next.args,limit+1);
  const result=paged(rows,limit,r=>journeyView(r,c.user.id));result.items=await attachJourneyGallery(c,result.items);return result;
 });
 add('POST','/journeys',journeyFields,'创建独立、默认私密的旅程，不要求订单、目的地或日期。',async(c,b)=>{fields(b,JOURNEY_FIELDS);return {item:journeyView(await newJourney(c,b),c.user.id)};},{reauthorizeReplay:async(c,b,p,response)=>{await journeyAccess(c,response.item.id,{owner:true});}});
 add('POST','/journeys/from-source','source_type!:string source_id!:string dry_run:boolean timezone:string','仅将本人旧需求/旅行背景关联为独立旅程；dry_run返回预演，稳定来源不重复转换，不生成经历。',async(c,b)=>{
  fields(b,'source_type source_id dry_run timezone');if(b.dry_run!==undefined&&typeof b.dry_run!=='boolean')fail(422,'JOURNEY_DRY_RUN','预演标记必须为布尔值');
  const {row:source,table}=await legacySource(c,b);
  const prior=await c.one('SELECT * FROM journeys WHERE customer_id=? AND source_type=? AND source_id=?',c.user.id,b.source_type,source.id);
  if(prior?.deleted_at)fail(409,'SOURCE_ALREADY_ARCHIVED','此来源已关联已删除的旅程，原记录仍保留，不重复创建');
  const candidate=journeyData({title:source.destination?source.destination+'的旅程':'',destination:source.destination,start_date:source.start_date,end_date:source.end_date,timezone:b.timezone||'Asia/Shanghai'});
  if(b.dry_run===true)return {dry_run:true,already_linked:!!prior,existing_id:prior?.id||null,preview:{...candidate,source_type:b.source_type,source_id:source.id},creates_moments:false};
  if(prior)return {item:journeyView(prior,c.user.id),already_linked:true};
  c.guard(`SELECT version=? AND customer_id=? FROM ${table} WHERE id=?`,source.version,c.user.id,source.id);
  const row=await newJourney(c,candidate,{source_type:b.source_type,source_id:source.id});
  c.insert('journey_links',{journey_id:row.id,customer_id:c.user.id,kind:b.source_type,business_id:source.id,state:'planned'});
  c.audit('journey.source_linked','journey',row.id,null,b.source_type);return {item:journeyView(row,c.user.id),already_linked:false};
 },{reauthorizeReplay:async(c,b,p,response)=>{await legacySource(c,b);if(response.item)await journeyAccess(c,response.item.id,{owner:true});}});
 add('GET','/journeys/:id','','读取独立旅程。运营角色不获得私人档案权限。',async(c,b,p)=>{const a=await journeyAccess(c,p.id);return {item:journeyView({...a.row,role:a.role},c.user.id),role:a.role};});
 add('PATCH','/journeys/:id','version!:integer '+journeyFields,'按当前版本修改旅程信息，保留旧业务关联与个人记录所有权。',async(c,b,p)=>{
  fields(b,'version '+JOURNEY_FIELDS.replace(' client_id',''));const access=await journeyAccess(c,p.id,{owner:true});version(access.row,b);guardJourneyAccess(c,access);
  const row=c.update('journeys',access.row,journeyData(b,access.row));c.audit('journey.updated','journey',row.id);return {item:journeyView(row,c.user.id)};
 },{reauthorizeReplay:async(c,b,p)=>{await journeyAccess(c,p.id,{owner:true});}});
 add('DELETE','/journeys/:id','version!:integer','仅创建者软删除容器；所有作者的个人Moment仍保留并可从本人档案读取。',async(c,b,p)=>{
  fields(b,'version');const access=await journeyAccess(c,p.id,{owner:true});version(access.row,b);guardJourneyAccess(c,access);withdrawJourneyAuthor(c,p.id);c.update('journeys',access.row,{deleted_at:now()});c.audit('journey.deleted','journey',p.id);return {deleted:true,id:p.id,personal_moments_preserved:true};
 },{reauthorizeReplay:async(c,b,p)=>{if(!await c.one('SELECT id FROM journeys WHERE id=? AND customer_id=?',p.id,c.user.id))fail(404,'NOT_FOUND','旅程不存在');}});
 add('GET','/journeys/:id/days','','按需建立的日期页，默认31项，最大366项/页；旅程长度不受限制。',async(c,b,p)=>{
  const access=await journeyAccess(c,p.id);const {limit,cursor}=pageParams(c,366,31);if(cursor)calendarDate(cursor);
  // Dates inferred from private Moments are private too. Group visible author-owned
  // day rows into calendar dates without exposing another author's private notes.
  const visible=`d.journey_id=? AND d.deleted_at IS NULL AND (d.created_by=? OR (d.visibility='members' AND ${activeParticipantSql('d.journey_id','d.created_by')}) OR EXISTS(SELECT 1 FROM moments m WHERE m.day_id=d.id AND m.deleted_at IS NULL AND (m.author_id=? OR ${sharedMomentSql('m')})))`;
  const dates=await c.all(`SELECT d.local_date FROM journey_days d WHERE ${visible}${cursor?' AND d.local_date>?':''} GROUP BY d.local_date ORDER BY d.local_date LIMIT ?`,p.id,c.user.id,c.user.id,...(cursor?[cursor]:[]),limit+1),items=[];
  for(const day of dates.slice(0,limit)){const row=await c.one(`SELECT d.* FROM journey_days d WHERE ${visible} AND d.local_date=? ORDER BY (d.created_by=?) DESC,(d.visibility='members') DESC,d.created_at LIMIT 1`,p.id,c.user.id,c.user.id,day.local_date,c.user.id);items.push(row.created_by===c.user.id?{...row,intentional_blank:!!row.intentional_blank}:{id:row.id,journey_id:p.id,local_date:row.local_date,timezone:access.row.timezone,visibility:'members',intentional_blank:row.visibility==='members'&&!!row.intentional_blank,note:row.visibility==='members'?row.note:''});}
  return {items,next_cursor:dates.length>limit?items.at(-1).local_date:null};
 });
 add('POST','/journeys/:id/days','local_date!:date intentional_blank:boolean note:string visibility:string client_id:string','按需保留本人日期与空白，默认私密；仅显式members日期说明对同行可见。',async(c,b,p)=>{
  fields(b,'local_date intentional_blank note visibility client_id');const access=await journeyAccess(c,p.id,{write:true});guardJourneyAccess(c,access);const local_date=calendarDate(b.local_date);
  if(b.intentional_blank!==undefined&&typeof b.intentional_blank!=='boolean')fail(422,'JOURNEY_BLANK','空白标记格式不正确');
  const visibility=b.visibility||'private';if(!['private','members'].includes(visibility))fail(422,'JOURNEY_VISIBILITY','日期可见范围无效');
  const prior=await c.one('SELECT * FROM journey_days WHERE journey_id=? AND created_by=? AND local_date=? AND deleted_at IS NULL',p.id,c.user.id,local_date);if(prior)return {item:{...prior,intentional_blank:!!prior.intentional_blank},already_exists:true};
  const row=c.insert('journey_days',{journey_id:p.id,created_by:c.user.id,local_date,timezone:access.row.timezone,intentional_blank:b.intentional_blank===true?1:0,note:str(b.note||'','日期备注',2000,false),visibility,client_id:clientId(b.client_id)});
  return {item:{...row,intentional_blank:!!row.intentional_blank}};
 },{reauthorizeReplay:journeyReplay});
 add('GET','/journeys/:id/moments','','本人及明确对同行可见的Moment；cursor/limit分页，day可按当地日期过滤。',async(c,b,p)=>{
  await journeyAccess(c,p.id);const {q,limit,cursor}=pageParams(c);const day=q.get('day');
  if(day&&!/^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(day))fail(422,'MOMENT_DATE','日期格式不正确');
  let position=[];if(cursor){position=parse(cursor,null);if(!Array.isArray(position)||position.length!==4||position.some(x=>typeof x!=='string'))fail(422,'JOURNEY_CURSOR','分页位置无效');}
  // A sorting sentinel places unknown dates last; it is never stored or presented as a date.
  const order="COALESCE(local_date,'9999-99-99'),COALESCE(occurred_at,''),created_at,id";
  const rows=await c.all(`SELECT moments.*,(SELECT name FROM customers WHERE id=moments.author_id) AS author_name FROM moments WHERE journey_id=? AND deleted_at IS NULL AND (author_id=? OR ${sharedMomentSql()})${day?' AND local_date=?':''}${cursor?` AND (${order})>(?,?,?,?)`:''} ORDER BY ${order} LIMIT ?`,p.id,c.user.id,...(day?[day]:[]),...position,limit+1);
  const items=rows.slice(0,limit),last=items.at(-1);return {items:items.map(row=>momentView(row,c.user.id)),next_cursor:rows.length>limit?JSON.stringify([last.local_date||'9999-99-99',last.occurred_at||'',last.created_at,last.id]):null};
 });
 add('POST','/journeys/:id/moments',momentFields,'保存个人原始记录，允许无标题、无文字、未知日期或明确空白。保存不会自动分享。',async(c,b,p)=>{
  fields(b,MOMENT_FIELDS);const access=await journeyAccess(c,p.id,{write:true});guardJourneyAccess(c,access);
  const data=await momentData(c,b,null,access.row.timezone),client_id=clientId(b.client_id),client_hash=await sha(JSON.stringify({journey_id:p.id,...data}));
  if(client_id){const prior=await c.one('SELECT * FROM moments WHERE author_id=? AND client_id=?',c.user.id,client_id);if(prior){const {location_pending,...legacyData}=data;const legacyHash=location_pending===0?await sha(JSON.stringify({journey_id:p.id,...legacyData})):null;if(prior.deleted_at||(prior.client_hash!==client_hash&&prior.client_hash!==legacyHash))fail(409,'CLIENT_ID_CONFLICT','此本地记录已保存、删除或内容不同，请刷新后处理');return {item:momentView(prior,c.user.id),already_exists:true};}}
  const day=await ensureDay(c,access.row,data.local_date,data.timezone);
  const row=c.insert('moments',{journey_id:p.id,day_id:day?.id||null,author_id:c.user.id,original_text:data.text,...data,deleted_at:null,client_id,client_hash});revision(c,row);c.audit('moment.created','moment',row.id);return {item:momentView({...row,author_name:c.user.name},c.user.id)};
 },{reauthorizeReplay:async(c,b,p,response)=>{await journeyAccess(c,p.id,{write:true});await momentAccess(c,response.item.id,{write:true});}});
 add('GET','/moments','','本人记录档案；包含退出或删除共同旅程后仍归本人所有的Moment。cursor/limit分页。',async c=>{
  const {q,limit,cursor}=pageParams(c),next=cursorWhere(cursor),filter=momentKindFilter(q.get('kind'));const pending=q.get('location_pending');if(pending!==null&&!['0','1'].includes(pending))fail(422,'MOMENT_LOCATION_PENDING','待补地点筛选无效');const rows=await c.all(`SELECT * FROM moments WHERE author_id=? AND deleted_at IS NULL${pending===null?'':` AND location_pending=${pending}${pending==='1'?` AND ${captureScopeSql}`:''}`}${filter.sql}${next.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,c.user.id,...filter.args,...next.args,limit+1);return paged(rows,limit,row=>momentView({...row,author_name:c.user.name},c.user.id));
 });
 add('GET','/moments/:id','','作者可读取原文与修改历史；有效同行成员只能读明确共享的当前版本。',async(c,b,p)=>{
  const row=await momentAccess(c,p.id);return {item:momentView(row,c.user.id),...(row.author_id===c.user.id?{revisions:(await c.all('SELECT id,revision_number,text,snapshot,kind,created_at FROM moment_revisions WHERE moment_id=? ORDER BY revision_number',row.id)).map(r=>({...r,snapshot:parse(r.snapshot)}))}:{})};
 });
 add('PATCH','/moments/:id','version!:integer '+momentFields,'仅作者修改当前内容并新增版本；original_text不可改写，私有原文不交给其他同行。',async(c,b,p)=>{
  fields(b,'version '+MOMENT_FIELDS.replace(' client_id',''));const prior=await momentAccess(c,p.id,{write:true});version(prior,b);const data=await momentData(c,b,prior,prior.timezone||'Asia/Shanghai');
  if(data.visibility==='members'){try{const access=await journeyAccess(c,prior.journey_id);guardJourneyAccess(c,access);}catch(error){if(error.status!==404||b.visibility==='members')throw error;data.visibility='private';}}
  let dayId=prior.day_id;if(data.local_date!==prior.local_date||data.timezone!==prior.timezone){dayId=null;if(prior.journey_id){let access;try{access=await journeyAccess(c,prior.journey_id,{write:true});}catch(error){if(error.status!==404)throw error;}if(access){guardJourneyAccess(c,access);dayId=(await ensureDay(c,access.row,data.local_date,data.timezone))?.id||null;}}}
  const row=c.update('moments',prior,{...data,day_id:dayId});revision(c,row);c.audit('moment.updated','moment',row.id);return {item:momentView(row,c.user.id)};
 },{reauthorizeReplay:momentReplay});
 add('DELETE','/moments/:id','version!:integer','仅作者按版本软删除个人记录，保留同步墓碑与审计。',async(c,b,p)=>{
  fields(b,'version');const row=await momentAccess(c,p.id,{write:true});version(row,b);c.update('moments',row,{deleted_at:now()});c.audit('moment.deleted','moment',row.id);return {deleted:true,id:row.id};
 },{reauthorizeReplay:async(c,b,p)=>{if(!await c.one('SELECT id FROM moments WHERE id=? AND author_id=?',p.id,c.user.id))fail(404,'NOT_FOUND','记录不存在');}});
}

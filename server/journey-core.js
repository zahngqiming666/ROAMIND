import {fail,str,num,parse} from './core.js';
import {normalizeMomentTime} from '../web/journey-model.js';

export const JOURNEY_COLORS=['paper','ocean','coral','sand','moss'];
export const JOURNEY_FIELDS='title color destination start_date end_date timezone client_id';
export const MOMENT_FIELDS='text emotion place companions occurred_at local_date timezone time_precision intentional_blank location_pending visibility media_ids client_id capture_time_adjusted';
export function fields(body,allowed){for(const key of Object.keys(body))if(!allowed.split(' ').includes(key))fail(422,'JOURNEY_FIELD','不支持修改字段：'+key);}
export function version(row,body){if(num(body.version,'记录版本',1)!==row.version)fail(409,'VERSION_CONFLICT','记录已更新，请刷新后重试');}
export function timezone(value){try{return normalizeMomentTime({timezone:value,time_precision:'unknown'}).timezone;}catch{fail(422,'JOURNEY_TIMEZONE','请使用有效的 IANA 时区');}}
export function calendarDate(value){try{return normalizeMomentTime({local_date:value,time_precision:'day'}).local_date;}catch{fail(422,'JOURNEY_DATE','请使用 0001 至 9999 年的有效当地日期');}}
export const clientId=value=>value==null?null:str(value,'客户端记录标识',150);
export function journeyData(body,prior={}){
 const item={title:prior.title??'',color:prior.color??'paper',destination:prior.destination??null,start_date:prior.start_date??null,end_date:prior.end_date??null,timezone:prior.timezone??'Asia/Shanghai'};
 if(body.title!==undefined)item.title=str(body.title,'旅程名称',160,false);
 if(body.color!==undefined){if(!JOURNEY_COLORS.includes(body.color))fail(422,'JOURNEY_COLOR','请选择有效的封面颜色');item.color=body.color;}
 if(body.destination!==undefined)item.destination=body.destination?str(body.destination,'目的地',200):null;
 for(const key of ['start_date','end_date'])if(body[key]!==undefined)item[key]=body[key]==null||body[key]===''?null:calendarDate(body[key]);
 if(item.start_date&&item.end_date&&item.end_date<item.start_date)fail(422,'DATE_RANGE','结束日期不能早于开始日期');
 if(body.timezone!==undefined)item.timezone=timezone(body.timezone);
 if(!item.timezone)fail(422,'JOURNEY_TIMEZONE','旅程需要明确时区');
 return item;
}
export function journeyView(row,userId){const {client_hash,...item}=row;void client_hash;if(row.customer_id===userId)item.role='owner';if(row.customer_id!==userId){delete item.source_type;delete item.source_id;delete item.client_id;}return item;}
export function momentView(row,userId){const {client_hash,...item}=row;void client_hash;for(const key of ['place','companions','media_ids'])item[key]=parse(row[key],key==='place'?null:[]);item.recorded_at=row.created_at;item.intentional_blank=!!row.intentional_blank;item.location_pending=!!row.location_pending;if(row.author_id!==userId){delete item.original_text;delete item.client_id;}return item;}

// Deliberately does not call Context.scope/isAdmin: operational roles grant no archive access.
// Expressions here are trusted SQL column identifiers, never request data.
export function activeParticipantSql(journey,user){return `EXISTS(SELECT 1 FROM journeys aj JOIN customers ao ON ao.id=aj.customer_id AND ao.status='active' JOIN customers au ON au.id=${user} AND au.status='active' WHERE aj.id=${journey} AND aj.deleted_at IS NULL AND (aj.customer_id=${user} OR EXISTS(SELECT 1 FROM journey_members am WHERE am.journey_id=aj.id AND am.customer_id=${user} AND am.status='active' AND am.deleted_at IS NULL)))`;}
export function sharedMomentSql(alias='moments'){return `(${alias}.visibility='members' AND ${activeParticipantSql(alias+'.journey_id',alias+'.author_id')})`;}
export async function journeyAccess(c,id,{write=false,owner=false}={}){
 const row=await c.one("SELECT j.* FROM journeys j JOIN customers o ON o.id=j.customer_id AND o.status='active' WHERE j.id=? AND j.deleted_at IS NULL",id);
 if(!row)fail(404,'NOT_FOUND','旅程不存在');
 if(row.customer_id===c.user.id)return {row,role:'owner',member:null};
 if(owner)fail(404,'NOT_FOUND','旅程不存在');
 const member=await c.one("SELECT * FROM journey_members WHERE journey_id=? AND customer_id=? AND status='active' AND deleted_at IS NULL",id,c.user.id);
 if(!member||(write&&!['owner','editor'].includes(member.role)))fail(404,'NOT_FOUND','旅程不存在');
 return {row,role:member.role,member};
}
export function guardJourneyAccess(c,access){
 c.guard("SELECT j.deleted_at IS NULL AND o.status='active' AND u.status='active' FROM journeys j JOIN customers o ON o.id=j.customer_id JOIN customers u ON u.id=? WHERE j.id=?",c.user.id,access.row.id);
 if(access.member)c.guard("SELECT version=? AND status='active' AND deleted_at IS NULL FROM journey_members WHERE id=? AND customer_id=?",access.member.version,access.member.id,c.user.id);
}
export async function momentAccess(c,id,{write=false}={}){
 const row=await c.one('SELECT m.*,(SELECT name FROM customers WHERE id=m.author_id) AS author_name FROM moments m WHERE id=? AND deleted_at IS NULL',id);
 if(!row)fail(404,'NOT_FOUND','记录不存在');
 if(row.author_id===c.user.id)return row;
 if(write||row.visibility!=='members'||!row.journey_id)fail(404,'NOT_FOUND','记录不存在');
 if(!await c.one(`SELECT id FROM moments WHERE id=? AND ${sharedMomentSql()}`,id))fail(404,'NOT_FOUND','记录不存在');
 await journeyAccess(c,row.journey_id);return row;
}
function contentText(value,label,max){if(typeof value!=='string'||value.length>max)fail(422,'MOMENT_CONTENT',label+'格式不正确');return value;}
function placeData(value){
 if(value==null)return null;
 if(typeof value!=='object'||Array.isArray(value))fail(422,'MOMENT_PLACE','地点格式不正确');
 const allowed=['name','label','address','country','country_code','region','province','province_code','city','city_code','source','latitude','longitude'],place={};
 for(const key of Object.keys(value)){if(!allowed.includes(key))fail(422,'MOMENT_PLACE','地点包含不支持字段');if(!['latitude','longitude'].includes(key))place[key]=str(value[key],'地点说明',300,false);}
 const lat=value.latitude,lng=value.longitude;
 if(lat!=null||lng!=null){if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||lat< -90||lat>90||lng< -180||lng>180)fail(422,'MOMENT_PLACE','经纬度须成对提供且在有效范围内');place.latitude=lat;place.longitude=lng;}
 return Object.values(place).some(x=>x!==''&&x!==null)?place:null;
}
export async function momentData(c,body,prior=null,fallbackTimezone='Asia/Shanghai'){
 const before=prior?momentView(prior,c.user.id):{text:'',emotion:null,place:null,companions:[],media_ids:[],intentional_blank:false,location_pending:false,visibility:'private'};
 const item={...before,...body};
 const text=contentText(item.text??'','文字',20000),emotion=item.emotion==null?null:(str(item.emotion,'情绪',80,false)||null),place=placeData(item.place);
 if(!Array.isArray(item.companions)||item.companions.length>30)fail(422,'MOMENT_COMPANIONS','同行人物最多 30 位');
 const companions=item.companions.map(v=>str(v,'同行人物',100));
 if(typeof item.intentional_blank!=='boolean')fail(422,'MOMENT_BLANK','请明确是否保留空白记录');
 if(typeof item.location_pending!=='boolean')fail(422,'MOMENT_LOCATION_PENDING','待补地点标记必须为布尔值');
 if(!['private','members'].includes(item.visibility))fail(422,'MOMENT_VISIBILITY','记录可见范围无效');
 if(!Array.isArray(item.media_ids)||item.media_ids.length>50||new Set(item.media_ids).size!==item.media_ids.length)fail(422,'MOMENT_MEDIA','媒体列表无效');
 const mediaIds=item.media_ids.map(v=>str(v,'媒体编号',100));
 for(const id of mediaIds){const media=await c.one("SELECT * FROM journey_media WHERE id=? AND customer_id=? AND status='ready' AND deleted_at IS NULL",id,c.user.id);if(!media)fail(404,'MOMENT_MEDIA','媒体不存在或尚未上传完成');c.guard("SELECT version=? AND status='ready' AND deleted_at IS NULL FROM journey_media WHERE id=?",media.version,media.id);}
 if(!text.trim()&&!emotion&&!place&&!companions.length&&!mediaIds.length&&!item.intentional_blank)fail(422,'MOMENT_EMPTY','记录一句话、地点、情绪或媒体，也可以明确保留空白');
 const timeInput={};for(const key of ['occurred_at','local_date','timezone','time_precision'])if(item[key]!==undefined)timeInput[key]=item[key];
 if(timeInput.timezone===undefined)timeInput.timezone=fallbackTimezone;
 let time;try{time=normalizeMomentTime(timeInput);}catch(error){fail(422,'MOMENT_TIME',error.message||'发生时间与日期格式不正确');}
 if(body.capture_time_adjusted){const age=Date.now()-Date.parse(time.occurred_at);if(!Number.isFinite(age)||age<0||age>7*86400000)fail(422,'CAPTURE_TIME_WINDOW','记录片刻只可改为过去七天内的时间');}
 return {text,emotion,place:place?JSON.stringify(place):null,companions:JSON.stringify(companions),media_ids:JSON.stringify(mediaIds),...time,intentional_blank:item.intentional_blank?1:0,location_pending:item.location_pending?1:0,visibility:item.visibility};
}
export function pageParams(c,max=100,defaultLimit=30){const q=new URL(c.request.url).searchParams;const limit=q.has('limit')?num(Number(q.get('limit')),'每页数量',1,max):defaultLimit;const cursor=q.get('cursor');if(cursor&&cursor.length>250)fail(422,'JOURNEY_CURSOR','分页位置无效');return {q,limit,cursor};}
export function cursorWhere(cursor,column='created_at'){
 if(!cursor)return {sql:'',args:[]};
 const split=cursor.indexOf('|');if(split<1||!cursor.slice(split+1))fail(422,'JOURNEY_CURSOR','分页位置无效');
 const at=cursor.slice(0,split),id=cursor.slice(split+1);return {sql:` AND (${column}<? OR (${column}=? AND id<?))`,args:[at,at,id]};
}
export function paged(rows,limit,view=x=>x){const more=rows.length>limit,items=rows.slice(0,limit);return {items:items.map(view),next_cursor:more?items.at(-1).created_at+'|'+items.at(-1).id:null};}
export async function ensureDay(c,journey,dateValue,timeZone){
 if(!dateValue||!/^\d{4}-\d{2}-\d{2}$/.test(dateValue))return null;
 const prior=await c.one('SELECT * FROM journey_days WHERE journey_id=? AND created_by=? AND local_date=?',journey.id,c.user.id,dateValue);
 if(prior)return prior;
 return c.insert('journey_days',{journey_id:journey.id,created_by:c.user.id,local_date:dateValue,timezone:timeZone||journey.timezone,intentional_blank:0,note:''});
}
export function revision(c,moment){return c.insert('moment_revisions',{moment_id:moment.id,author_id:c.user.id,revision_number:moment.version,text:moment.text,snapshot:JSON.stringify(momentView(moment,c.user.id)),kind:'user'});}

import {Context,fail,str,num,parse,now,sha} from './core.js';
import {fields,version,calendarDate,timezone,momentView,pageParams,cursorWhere,paged} from './journey-core.js';
import {localDate} from '../web/journey-model.js';

const missing=()=>fail(404,'NOT_FOUND','整理稿不存在');
const changed=()=>fail(409,'MEMORY_CHANGED','整理稿或来源已变化，请重新查看');
const own="m.author_id=? AND m.deleted_at IS NULL AND EXISTS(SELECT 1 FROM customers u WHERE u.id=m.author_id AND u.status='active')";
const dayPrecision="m.time_precision IN ('exact','day')";
const placeLabel="COALESCE(NULLIF(trim(json_extract(m.place,'$.name')),''),NULLIF(trim(json_extract(m.place,'$.label')),''),NULLIF(trim(json_extract(m.place,'$.address')),''),NULLIF(trim(json_extract(m.place,'$.region')),''),NULLIF(trim(json_extract(m.place,'$.country')),''))";
const definitions={moment_count:'本人未删除的片刻数；计划和订单不作为经历',recorded_days:'有明确当地日期的不同日子，不把年月精度补成某一天',journey_count:'包含本人片刻的不同容器数，不表示完成旅行',place_count:'本人明确写入的不同地点标签数，不作地理去重',media_count:'片刻引用的不同本人可用媒体数',year:'按发生日期的已知年份分组，未知年份不取记录时间代替',order:'发生日期降序、未知日期在后，以记录时间和编号稳定分页'};
const bool=(value,label)=>{if(typeof value!=='boolean')fail(422,'MEMORY_SETTINGS',label+'须明确选择');return value?1:0;};
const yearValue=value=>{if(!/^\d{1,4}$/.test(String(value)))fail(422,'MEMORY_YEAR','年份无效');return num(Number(value),'年份',1,9999);};
const yearText=value=>String(yearValue(value)).padStart(4,'0');
function object(value,label){if(!value||typeof value!=='object'||Array.isArray(value))fail(422,'MEMORY_FIELDS',label+'格式不正确');return value;}
function ownText(value,label,max){if(typeof value!=='string'||value.length>max)fail(422,'MEMORY_FIELDS',label+'格式不正确');return value;}

function dateCursor(cursor){
 if(!cursor)return {sql:'',args:[]};let value;try{value=JSON.parse(cursor);}catch{fail(422,'MEMORY_CURSOR','分页位置无效');}
 if(!Array.isArray(value)||value.length!==3||value.some(x=>typeof x!=='string')||!value[1]||!value[2])fail(422,'MEMORY_CURSOR','分页位置无效');
 const [date,at,id]=value;return {sql:" AND (COALESCE(m.local_date,'')<? OR (COALESCE(m.local_date,'')=? AND (m.created_at<? OR (m.created_at=? AND m.id<?))))",args:[date,date,at,at,id]};
}
async function momentPage(c,condition='',args=[]){
 const {limit,cursor}=pageParams(c),after=dateCursor(cursor),where=own+condition;
 const total=(await c.one('SELECT count(*) n FROM moments m WHERE '+where,c.user.id,...args)).n;
 const rows=await c.all("SELECT m.* FROM moments m WHERE "+where+after.sql+" ORDER BY COALESCE(m.local_date,'') DESC,m.created_at DESC,m.id DESC LIMIT ?",c.user.id,...args,...after.args,limit+1),items=rows.slice(0,limit),last=items.at(-1);
 return {items:items.map(m=>momentView(m,c.user.id)),next_cursor:rows.length>limit?JSON.stringify([last.local_date||'',last.created_at,last.id]):null,total};
}
const anniversary=(date)=>({sql:` AND ${dayPrecision} AND length(m.local_date)=10 AND substr(m.local_date,6)=? AND substr(m.local_date,1,4)<?`,args:[date.slice(5),date.slice(0,4)]});
async function today(c){const q=new URL(c.request.url).searchParams,s=await c.one('SELECT timezone FROM journey_memory_settings WHERE customer_id=?',c.user.id),tz=timezone(q.get('timezone')||s?.timezone||'Asia/Shanghai');const date=q.has('date')?calendarDate(q.get('date')):localDate(now(),tz),match=anniversary(date);return {date,timezone:tz,...await momentPage(c,match.sql,match.args),leap_day_policy:'exact_date',notice:'只回看本人明确记下的相同月日；精度不足或没有记录时不补写经历。'};}
async function years(c){const rows=await c.all("SELECT CASE WHEN m.time_precision<>'unknown' AND m.local_date IS NOT NULL THEN CAST(substr(m.local_date,1,4) AS INTEGER) ELSE NULL END year,count(*) moment_count FROM moments m WHERE "+own+' GROUP BY year ORDER BY year DESC',c.user.id);return {items:rows.filter(r=>r.year>=1&&r.year<=9999),unknown_year_count:rows.filter(r=>!r.year).reduce((n,r)=>n+r.moment_count,0),definitions};}
async function yearSummary(c,year){
 const y=yearText(year),condition=" AND m.time_precision<>'unknown' AND substr(m.local_date,1,4)=?",where=own+condition,args=[c.user.id,y];
 const summary=await c.one(`SELECT count(*) moment_count,count(DISTINCT CASE WHEN ${dayPrecision} THEN m.local_date END) recorded_days,count(DISTINCT m.journey_id) journey_count,count(DISTINCT ${placeLabel}) place_count FROM moments m WHERE ${where}`,...args);
 summary.media_count=(await c.one(`SELECT count(DISTINCT media.id) n FROM moments m JOIN json_each(m.media_ids) ref JOIN journey_media media ON media.id=ref.value AND media.customer_id=m.author_id AND media.status='ready' AND media.deleted_at IS NULL WHERE ${where}`,...args)).n;
 const places=await c.all(`SELECT ${placeLabel} label,count(*) count FROM moments m WHERE ${where} AND ${placeLabel} IS NOT NULL GROUP BY label ORDER BY count DESC,label LIMIT 20`,...args);
 const emotions=await c.all(`SELECT m.emotion label,count(*) count FROM moments m WHERE ${where} AND m.emotion IS NOT NULL AND trim(m.emotion)<>'' GROUP BY m.emotion ORDER BY count DESC,label LIMIT 20`,...args);
 return {year:Number(y),summary,places,emotions,...await momentPage(c,condition,[y]),definitions};
}
async function search(c){
 const q=new URL(c.request.url).searchParams,filters={},conditions=[],args=[];
 const substr=(sql,key,max=300)=>{if(!q.has(key)||!q.get(key))return;const value=str(q.get(key),key,max);filters[key]=value;conditions.push(sql);args.push(value);};
 substr("(instr(lower(COALESCE(m.text,'')||char(10)||COALESCE(m.original_text,'')),lower(?))>0)",'text',1000);
 substr("EXISTS(SELECT 1 FROM json_each(COALESCE(m.place,'{}')) p WHERE p.key IN ('name','label','address','country','region') AND p.type='text' AND instr(lower(p.value),lower(?))>0)",'place');
 substr("instr(lower(COALESCE(m.emotion,'')),lower(?))>0",'emotion',80);
 substr("EXISTS(SELECT 1 FROM json_each(m.companions) p WHERE p.type='text' AND instr(lower(p.value),lower(?))>0)",'companion',100);
 for(const key of ['from','to'])if(q.get(key)){filters[key]=calendarDate(q.get(key));conditions.push(`${dayPrecision} AND m.local_date${key==='from'?'>=':'<='}?`);args.push(filters[key]);}
 if(filters.from&&filters.to&&filters.to<filters.from)fail(422,'MEMORY_DATE_RANGE','结束日期不能早于开始日期');
 if(q.get('year')){filters.year=yearValue(q.get('year'));conditions.push("m.time_precision<>'unknown' AND substr(m.local_date,1,4)=?");args.push(yearText(filters.year));}
 if(q.get('precision')){const p=q.get('precision');if(!['exact','day','month','year','unknown'].includes(p))fail(422,'MEMORY_PRECISION','时间精度无效');filters.precision=p;conditions.push('m.time_precision=?');args.push(p);}
 if(q.get('journey_id')){filters.journey_id=str(q.get('journey_id'),'旅程编号',100);conditions.push('m.journey_id=?');args.push(filters.journey_id);}
 return {...await momentPage(c,conditions.length?' AND '+conditions.map(s=>'('+s+')').join(' AND '):'',args),filters,definitions};
}

function sourceRefs(row){const raw=parse(row.source_ids,[]);return Array.isArray(raw)?raw.slice(0,100).map(x=>typeof x==='string'?{id:x,version:null}:x).filter(x=>x&&typeof x.id==='string').map(x=>({id:x.id,version:Number.isSafeInteger(x.version)?x.version:null})):[];}
function content(row){const raw=parse(row.content,{}),ids=new Set(sourceRefs(row).map(x=>x.id));return {notes:typeof raw?.notes==='string'?raw.notes.slice(0,10000):'',entries:Array.isArray(raw?.entries)?raw.entries.filter(x=>x&&ids.has(x.moment_id)).slice(0,100).map(x=>({moment_id:x.moment_id,note:typeof x.note==='string'?x.note.slice(0,1000):''})):sourceRefs(row).map(x=>({moment_id:x.id,note:''}))};}
function projectMemory(row,moments,owner){
 const sources=sourceRefs(row).map(ref=>{const m=moments.find(m=>m.id===ref.id);return {moment_id:ref.id,source_version:ref.version,status:!m?'deleted':m.version===ref.version?'current':'changed',moment:m?momentView(m,owner):null};});
 return {id:row.id,version:row.version,title:row.title,status:['draft','accepted','rejected'].includes(row.status)?row.status:'draft',mode:row.mode==='deterministic_v1'?'deterministic_v1':'legacy',generated_at:row.generated_at||null,edited_at:row.edited_at||null,source_state:sources.some(s=>s.status==='deleted')?'deleted':sources.some(s=>s.status==='changed')?'changed':'current',...content(row),sources};
}
const momentColumns='id created_at updated_at version journey_id day_id author_id original_text text emotion place companions media_ids occurred_at local_date timezone time_precision intentional_blank visibility client_id'.split(' ');
// One final database statement reads both each current arrangement and all its
// live, owned sources. No persisted quote can bypass a later source deletion.
async function memoryViews(c,ids){
 if(!ids.length)return [];
 const sourceJSON="json_object("+momentColumns.map(k=>`'${k}',m.${k}`).join(',')+")";
 const rows=await c.all(`SELECT mm.*,(SELECT json_group_array(${sourceJSON}) FROM moments m WHERE m.author_id=mm.customer_id AND m.deleted_at IS NULL AND m.id IN (SELECT CASE WHEN j.type='text' THEN j.value ELSE json_extract(j.value,'$.id') END FROM json_each(CASE WHEN json_valid(mm.source_ids) THEN mm.source_ids ELSE '[]' END) j)) source_rows FROM journey_memories mm JOIN customers u ON u.id=mm.customer_id AND u.status='active' WHERE mm.customer_id=? AND mm.deleted_at IS NULL AND mm.id IN (SELECT value FROM json_each(?))`,c.user.id,JSON.stringify(ids));
 const byId=new Map(rows.map(row=>[row.id,projectMemory(row,parse(row.source_rows,[]),c.user.id)]));return ids.map(id=>byId.get(id)).filter(Boolean);
}
export async function memoryView(c,row){if(!row||row.customer_id!==c.user.id)missing();const item=(await memoryViews(c,[row.id]))[0];if(!item)missing();return item;}
async function memoryRow(c,id,{deleted=false}={}){const row=await c.one('SELECT * FROM journey_memories WHERE id=? AND customer_id=?'+(deleted?'':' AND deleted_at IS NULL'),id,c.user.id);if(!row)missing();return row;}
async function pendingView(c,row){const refs=sourceRefs(row),rows=await c.all('SELECT m.* FROM moments m WHERE '+own+' AND m.id IN (SELECT value FROM json_each(?))',c.user.id,JSON.stringify(refs.map(x=>x.id)));for(const m of rows)c.guard('SELECT version=? AND author_id=? AND deleted_at IS NULL FROM moments WHERE id=?',m.version,c.user.id,m.id);return projectMemory(row,rows,c.user.id);}
function guardSources(c,row){for(const ref of sourceRefs(row))c.guard('SELECT version=? AND author_id=? AND deleted_at IS NULL FROM moments WHERE id=?',ref.version,c.user.id,ref.id);}
async function replayMemory(c,b,p,response){
 const row=await memoryRow(c,p.id||response.item?.id),item=await memoryView(c,row);if(item.version!==response.item?.version)changed();
 if(new URL(c.request.url).pathname.endsWith('/accept')||!p.id){if(item.source_state!=='current')changed();}
 response.item=item;
}
async function createMemory(c,b){
 fields(b,'moment_ids title client_id');if(!Array.isArray(b.moment_ids)||b.moment_ids.length<1||b.moment_ids.length>100)fail(422,'MEMORY_SOURCES','请选择 1 至 100 条本人片刻');
 const ids=b.moment_ids.map(id=>str(id,'片刻编号',100));if(new Set(ids).size!==ids.length)fail(422,'MEMORY_SOURCES','来源不能重复');const client=str(b.client_id,'客户端标识',150),title=b.title===undefined?'整理的'+ids.length+'条片刻':str(b.title,'标题',160),hash=await sha(JSON.stringify({ids,title})),id='mem_'+(await sha(c.user.id+':'+client)).slice(0,40);
 const prior=await c.one('SELECT * FROM journey_memories WHERE customer_id=? AND client_id=?',c.user.id,client);if(prior){if(prior.deleted_at)missing();if(prior.client_hash!==hash||prior.version!==1)changed();const item=await memoryView(c,prior);if(item.source_state!=='current')changed();return {item};}
 const sources=await c.all("SELECT m.* FROM moments m WHERE "+own+" AND m.id IN (SELECT value FROM json_each(?)) ORDER BY CASE WHEN m.local_date IS NULL THEN 1 ELSE 0 END,m.local_date,m.created_at,m.id",c.user.id,JSON.stringify(ids));if(sources.length!==ids.length)fail(404,'MEMORY_SOURCE','部分本人片刻不存在');
 const t=now(),row={id,customer_id:c.user.id,title,source_ids:JSON.stringify(sources.map(m=>({id:m.id,version:m.version}))),content:JSON.stringify({notes:'',entries:sources.map(m=>({moment_id:m.id,note:''}))}),status:'draft',mode:'deterministic_v1',generated_at:t,edited_at:null,deleted_at:null,client_id:client,client_hash:hash,created_at:t,updated_at:t,version:1};
 guardSources(c,row);const keys=Object.keys(row);c.add(`INSERT INTO journey_memories (${keys.join(',')}) VALUES (${keys.map(()=>'?').join(',')}) ON CONFLICT(id) DO NOTHING`,...Object.values(row));c.guard('SELECT client_hash=? AND version=1 AND deleted_at IS NULL FROM journey_memories WHERE id=? AND customer_id=?',hash,id,c.user.id);return {item:projectMemory(row,sources,c.user.id)};
}
async function patchMemory(c,b,p){
 fields(b,'version title notes entries');const row=await memoryRow(c,p.id);version(row,b);const data=content(row),update={status:'draft',edited_at:now()};
 if(b.title!==undefined)update.title=str(b.title,'标题',160);if(b.notes!==undefined)data.notes=ownText(b.notes,'整理备注',10000);
 if(b.entries!==undefined){if(!Array.isArray(b.entries)||b.entries.length>100)fail(422,'MEMORY_ENTRIES','整理条目无效');const allowed=new Set(sourceRefs(row).map(x=>x.id)),seen=new Set();data.entries=b.entries.map(e=>{object(e,'整理条目');fields(e,'moment_id note');const id=str(e.moment_id,'片刻编号',100);if(!allowed.has(id)||seen.has(id))fail(422,'MEMORY_ENTRIES','条目须来自原选择且不能重复');seen.add(id);return {moment_id:id,note:ownText(e.note??'','条目备注',1000)};});}
 update.content=JSON.stringify(data);return {item:await pendingView(c,c.update('journey_memories',row,update))};
}
async function transitionMemory(c,b,p,status){fields(b,'version');const row=await memoryRow(c,p.id);version(row,b);const item=await memoryView(c,row);if(status==='accepted'){if(item.source_state!=='current')changed();guardSources(c,row);}const next=c.update('journey_memories',row,{status,edited_at:now()});return {item:await pendingView(c,next)};}

const emptyPreferences=()=>({places:[],interests:[],excluded_places:[]});
const defaults=()=>({version:0,learning_enabled:false,notifications_enabled:false,quiet_enabled:true,quiet_start:'22:00',quiet_end:'08:00',timezone:'Asia/Shanghai',preferences:emptyPreferences()});
function preferences(value){object(value,'偏好');fields(value,'places interests excluded_places');const result={};for(const key of ['places','interests','excluded_places']){if(!Array.isArray(value[key])||value[key].length>30)fail(422,'MEMORY_PREFERENCES','每类最多 30 项');result[key]=[...new Set(value[key].map(s=>str(s,'偏好标签',100)))];}return result;}
function settingsItem(row){return row?{version:row.version,learning_enabled:!!row.learning_enabled,notifications_enabled:!!row.notifications_enabled,quiet_enabled:!!row.quiet_enabled,quiet_start:row.quiet_start,quiet_end:row.quiet_end,timezone:row.timezone,preferences:parse(row.preferences,emptyPreferences())}:defaults();}
async function settingsView(c,row,{current=false}={}){
 let observed_places=[];
 if(current){row=await c.one(`SELECT s.*,CASE WHEN s.learning_enabled=1 THEN (SELECT json_group_array(json_object('label',label,'count',count)) FROM (SELECT ${placeLabel} label,count(*) count FROM moments m WHERE m.author_id=s.customer_id AND m.deleted_at IS NULL AND ${placeLabel} IS NOT NULL AND ${placeLabel} NOT IN (SELECT value FROM json_each(s.preferences,'$.excluded_places')) GROUP BY label ORDER BY count DESC,label LIMIT 20)) ELSE '[]' END observed_json FROM journey_memory_settings s JOIN customers u ON u.id=s.customer_id AND u.status='active' WHERE s.customer_id=?`,c.user.id);observed_places=parse(row?.observed_json,[]);}
 const item=settingsItem(row);
 if(!current&&item.learning_enabled)observed_places=await c.all(`SELECT ${placeLabel} label,count(*) count FROM moments m WHERE ${own} AND ${placeLabel} IS NOT NULL AND ${placeLabel} NOT IN (SELECT value FROM json_each(?)) GROUP BY label ORDER BY count DESC,label LIMIT 20`,c.user.id,JSON.stringify(item.preferences.excluded_places||[]));
 return {item,observed_places,notifications:{channel:'in_app',external_status:'not_connected'},notice:'只在单独同意后统计本人写入的地点标签，不推断喜好或已到访，不外发；外部通知未连接。'};
}
const settingsRow=c=>c.one('SELECT * FROM journey_memory_settings WHERE customer_id=?',c.user.id);
async function saveSettings(c,b){
 fields(b,'version learning_enabled notifications_enabled quiet_enabled quiet_start quiet_end timezone preferences');const prior=await settingsRow(c);if(num(b.version,'设置版本',0)!==(prior?.version||0))changed();
 const data={};for(const key of ['learning_enabled','notifications_enabled','quiet_enabled'])data[key]=bool(b[key],key);for(const key of ['quiet_start','quiet_end']){if(typeof b[key]!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(b[key]))fail(422,'MEMORY_QUIET','安静时段格式无效');data[key]=b[key];}data.timezone=timezone(b.timezone);if(!data.timezone)fail(422,'MEMORY_TIMEZONE','请选择有效时区');data.preferences=JSON.stringify(preferences(b.preferences));
 const row=prior?c.update('journey_memory_settings',prior,data):c.insert('journey_memory_settings',{customer_id:c.user.id,...data});return settingsView(c,row);
}
async function replaySettings(c,b,p,response){const view=await settingsView(c,null,{current:true});if(view.item.version!==response.item?.version)changed();Object.assign(response,view);}

export function installJourneyMemoryRoutes(add){
 add('GET','/journey-memory/today','','回看本人明确日期的往年今日',today);
 add('GET','/journey-memory/years','','本人真实记录的年份索引',years);
 add('GET','/journey-memory/years/:year','','本人年度记录与定义明确的统计',(c,b,p)=>yearSummary(c,p.year));
 add('GET','/journey-memory/search','','五条件检索本人原记录',search);
 add('GET','/journey-memory/settings','','独立的回看偏好和通知设置',async c=>settingsView(c,await settingsRow(c),{current:true}));
 add('PUT','/journey-memory/settings','version!:integer learning_enabled!:boolean notifications_enabled!:boolean quiet_enabled!:boolean quiet_start!:string quiet_end!:string timezone!:string preferences!:object','明确同意或修改回看设置',saveSettings,{reauthorizeReplay:replaySettings});
 add('DELETE','/journey-memory/preferences','version!:integer','清除回看偏好并停止标签统计',async(c,b)=>{fields(b,'version');const row=await settingsRow(c);if(!row){if(b.version!==0)changed();return settingsView(c,null);}version(row,b);return settingsView(c,c.update('journey_memory_settings',row,{learning_enabled:0,preferences:JSON.stringify(emptyPreferences())}));},{reauthorizeReplay:replaySettings});
 add('POST','/journey-memories','moment_ids!:array title:string client_id!:string','明确选取本人片刻生成独立整理稿',createMemory,{reauthorizeReplay:replayMemory});
 add('GET','/journey-memories','','本人整理稿分页',async c=>{const {limit,cursor}=pageParams(c),where=cursorWhere(cursor),rows=await c.all('SELECT * FROM journey_memories WHERE customer_id=? AND deleted_at IS NULL'+where.sql+' ORDER BY created_at DESC,id DESC LIMIT ?',c.user.id,...where.args,limit+1),page=paged(rows,limit);return {items:await memoryViews(c,page.items.map(r=>r.id)),next_cursor:page.next_cursor};});
 add('GET','/journey-memories/:id','','读取整理稿并重验当前来源',async(c,b,p)=>({item:await memoryView(c,await memoryRow(c,p.id))}));
 add('PATCH','/journey-memories/:id','version!:integer title:string notes:string entries:array','只编辑整理稿备注而不改原记录',patchMemory,{reauthorizeReplay:replayMemory});
 add('POST','/journey-memories/:id/accept','version!:integer','接受本人整理稿',async(c,b,p)=>transitionMemory(c,b,p,'accepted'),{reauthorizeReplay:replayMemory});
 add('POST','/journey-memories/:id/reject','version!:integer','拒绝本人整理稿',async(c,b,p)=>transitionMemory(c,b,p,'rejected'),{reauthorizeReplay:replayMemory});
 add('DELETE','/journey-memories/:id','version!:integer','删除独立整理稿',async(c,b,p)=>{fields(b,'version');const row=await memoryRow(c,p.id);version(row,b);c.update('journey_memories',row,{deleted_at:now()});return {deleted:true};},{reauthorizeReplay:async(c,b,p)=>{const row=await memoryRow(c,p.id,{deleted:true});if(!row.deleted_at||row.version!==b.version+1)changed();}});
}

function quietAt(settings,at){if(!settings.quiet_enabled)return false;const parts=new Intl.DateTimeFormat('en-GB',{timeZone:settings.timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(at)),value=parts.find(p=>p.type==='hour').value+':'+parts.find(p=>p.type==='minute').value;const start=settings.quiet_start,end=settings.quiet_end;return start===end||start<end?start===end||value>=start&&value<end:value>=start||value<end;}
export async function runJourneyMemoryMaintenance(env,{at=now(),customerId=null,limit=100}={}){
 if(typeof at!=='string'||!Number.isFinite(Date.parse(at)))fail(422,'MEMORY_JOB_TIME','调度时间无效');at=new Date(at).toISOString();limit=num(limit,'调度批量',1,100);
 const c=new Context(new Request('http://memory-jobs.local'),env),rows=await c.all("SELECT s.* FROM journey_memory_settings s JOIN customers u ON u.id=s.customer_id AND u.status='active' WHERE s.notifications_enabled=1"+(customerId?' AND s.customer_id=?':'')+" ORDER BY COALESCE(s.last_evaluated_at,''),s.id LIMIT ?",...(customerId?[customerId]:[]),limit);let delivered=0;
 for(const row of rows){
  const date=localDate(at,row.timezone),match=anniversary(date);await c.stmt('UPDATE journey_memory_settings SET last_evaluated_at=? WHERE id=?',at,row.id).run();if(quietAt(row,at))continue;
  const digest=(await sha(row.customer_id+':'+date)).slice(0,40),notification='mnot_'+digest,reminder='mrem_'+digest;
  const condition=`s.id=? AND s.version=? AND s.notifications_enabled=1 AND u.status='active' AND NOT EXISTS(SELECT 1 FROM journey_memory_reminders r WHERE r.customer_id=s.customer_id AND r.local_date=?) AND EXISTS(SELECT 1 FROM moments m WHERE m.author_id=s.customer_id AND m.deleted_at IS NULL ${match.sql})`;
  const result=await env.DB.batch([
   c.stmt(`INSERT OR IGNORE INTO notification_records(id,created_at,updated_at,version,customer_id,type,title,status) SELECT ?,?,?,1,s.customer_id,'journey_memory','有一段过去的记录，可以回来看看','delivered_in_app' FROM journey_memory_settings s JOIN customers u ON u.id=s.customer_id WHERE ${condition}`,notification,at,at,row.id,row.version,date,...match.args),
   c.stmt('INSERT OR IGNORE INTO journey_memory_reminders(id,created_at,updated_at,version,customer_id,local_date,notification_id) SELECT ?,?,?,1,?,?,? WHERE EXISTS(SELECT 1 FROM notification_records WHERE id=? AND customer_id=?)',reminder,at,at,row.customer_id,date,notification,notification,row.customer_id)
  ]);delivered+=result[0]?.meta?.changes||0;
 }
 return {checked:rows.length,delivered,more:rows.length===limit,external_status:'not_connected'};
}

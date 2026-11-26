import {fail,now,str,parse,sha} from './core.js';
import {fields,version,pageParams,cursorWhere,paged} from './journey-core.js';
import {zipStream,iterableStream,byteChunks} from './journey-zip.js';

const encode=value=>new TextEncoder().encode(value);
const base='id created_at updated_at version';
const pick=(row,keys)=>Object.fromEntries(keys.split(' ').map(key=>[key,row[key]??null]));
const extension={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','video/mp4':'mp4','video/webm':'webm','audio/mpeg':'mp3','audio/mp4':'m4a','audio/wav':'wav','audio/ogg':'ogg','audio/webm':'webm','audio/aac':'aac'};
const archivePath=row=>{if(!/^[A-Za-z0-9_-]+$/.test(row.id)||!extension[row.mime])fail(409,'EXPORT_MEDIA_FORMAT','媒体格式无法导出，请检查原记录');return `media/${row.id}.${extension[row.mime]}`;};
function owner(c){const expected=c.request.headers.get('x-journey-owner');if(expected&&expected!==c.user.id)fail(401,'ACCOUNT_CHANGED','账号已变化，请回原账号重新导出');}
function jobView(row){return {...pick(row,base+' journey_id format expires_at'),status:row.status==='revoked'?'revoked':row.expires_at<=now()?'expired':'ready',include_media:!!row.include_media,url:'/api/v1/journey-exports/'+encodeURIComponent(row.id)+'/download'};}
async function owned(c,id){owner(c);const row=await c.one('SELECT * FROM journey_exports WHERE id=? AND customer_id=?',id,c.user.id);if(!row)fail(404,'NOT_FOUND','导出任务不存在');return row;}
async function live(c,id){
 const row=await owned(c,id);if(row.status!=='ready'||row.expires_at<=now())fail(410,'EXPORT_EXPIRED','导出已失效，请重新创建');
 if(!await c.one("SELECT id FROM customers WHERE id=? AND status='active'",c.user.id))fail(403,'ACCOUNT_INACTIVE','账号已停用');
 const token=c.request.headers.get('authorization')?.replace(/^Bearer /,'');if(c.env.AUTH_MODE==='standalone'&&token){const hash=c.exportCredentialHash||(c.exportCredentialHash=await sha(token));if(!await c.one('SELECT id FROM sessions WHERE customer_id=? AND token_hash=? AND expires_at>?',c.user.id,hash,now()))fail(401,'UNAUTHENTICATED','登录已失效，请重新登录');}
 return row;
}
async function scopeAllowed(c,id){
 if(!id)return;
 if(!await c.one("SELECT id FROM journeys WHERE id=? AND customer_id=? AND deleted_at IS NULL UNION ALL SELECT id FROM moments WHERE journey_id=? AND author_id=? AND deleted_at IS NULL LIMIT 1",id,c.user.id,id,c.user.id))fail(404,'NOT_FOUND','没有可导出的本人旅程或记录');
}
function sourceSpec(table,job){
 let clause,args=[],ownerField='customer_id',hasDeleted=true;
 if(table==='moments'||table==='moment_revisions')ownerField='author_id';
 if(table==='journey_days')ownerField='created_by';
 if(table==='journey_companions')ownerField='created_by';
 clause=`r.${ownerField}=?`;
 if(table==='moment_revisions'){hasDeleted=false;clause+=' AND EXISTS(SELECT 1 FROM moments m WHERE m.id=r.moment_id AND m.author_id=r.author_id AND m.deleted_at IS NULL'+(job.journey_id?' AND m.journey_id=?':'')+')';if(job.journey_id)args.push(job.journey_id);}
 else if(table==='journey_memories'){if(job.journey_id){clause+=" AND EXISTS(SELECT 1 FROM json_each(r.source_ids) s JOIN moments m ON m.id=CASE WHEN s.type='object' THEN json_extract(s.value,'$.id') ELSE s.value END WHERE m.journey_id=? AND m.author_id=r.customer_id AND m.deleted_at IS NULL)";args.push(job.journey_id);}}
 else if(table==='journey_media'){
  clause+=" AND r.status='ready' AND (r.moment_id IS NULL OR EXISTS(SELECT 1 FROM moments m WHERE m.id=r.moment_id AND m.author_id=r.customer_id AND m.deleted_at IS NULL))";
  if(job.journey_id){clause+=' AND (r.journey_id=? OR EXISTS(SELECT 1 FROM moments m, json_each(m.media_ids) a WHERE a.value=r.id AND m.journey_id=? AND m.author_id=r.customer_id AND m.deleted_at IS NULL))';args.push(job.journey_id,job.journey_id);}
 }else if(job.journey_id){clause+=table==='journeys'?' AND r.id=?':' AND r.journey_id=?';args.push(job.journey_id);}
 if(table==='journey_plans')clause+=' AND EXISTS(SELECT 1 FROM journeys j WHERE j.id=r.journey_id AND j.customer_id=r.customer_id AND j.deleted_at IS NULL)';
 if(hasDeleted)clause+=' AND r.deleted_at IS NULL';
 return {clause,args};
}
// The archive intentionally excludes entities created after the task. A live
// Moment may have gained one since then; exporting that relationship while
// omitting its media would make a successful but incomplete archive.
const newerMedia=alias=>`EXISTS(SELECT 1 FROM json_each(${alias}.media_ids) attachment JOIN journey_media media ON media.id=attachment.value WHERE media.customer_id=${alias}.author_id AND media.deleted_at IS NULL AND media.status='ready' AND media.created_at>?)`;
async function checkMediaCutoff(c,job){
 const spec=sourceSpec('moments',job),row=await c.one(`SELECT r.id FROM moments r WHERE ${spec.clause} AND r.created_at<=? AND ${newerMedia('r')} LIMIT 1`,c.user.id,...spec.args,job.created_at,job.created_at);
 if(row)fail(409,'EXPORT_SOURCE_CHANGED','已有记录新增了附件，请重新创建导出任务，以包含完整媒体');
}
async function checkSource(c,job,table,row){
 await live(c,job.id);const spec=sourceSpec(table,job);
 const sourceGuard=table==='journey_memories'&&row.exportSources?' AND NOT EXISTS(SELECT 1 FROM json_each(?) source WHERE NOT EXISTS(SELECT 1 FROM moments m WHERE m.id=json_extract(source.value,\'$.id\') AND m.version=json_extract(source.value,\'$.version\') AND m.author_id=r.customer_id AND m.deleted_at IS NULL))':'';
 const mediaGuard=table==='moments'?' AND NOT '+newerMedia('r'):'';
 const valid=await c.one(`SELECT r.id FROM ${table} r WHERE r.id=? AND r.version=? AND ${spec.clause} AND EXISTS(SELECT 1 FROM journey_exports e JOIN customers u ON u.id=e.customer_id WHERE e.id=? AND e.customer_id=? AND e.status='ready' AND e.expires_at>? AND u.status='active')${sourceGuard}${mediaGuard}`,row.id,row.version,c.user.id,...spec.args,job.id,c.user.id,now(),...(sourceGuard?[JSON.stringify(row.exportSources)]:[]),...(mediaGuard?[job.created_at]:[]));
 if(!valid)fail(409,'EXPORT_SOURCE_CHANGED','记录或导出权限已变化，请重新导出');
}
async function* rows(c,job,table){
 let after='';const spec=sourceSpec(table,job);
 while(true){await live(c,job.id);const batch=await c.all(`SELECT r.* FROM ${table} r WHERE ${spec.clause} AND r.created_at<=? AND r.id>? ORDER BY r.id LIMIT 64`,c.user.id,...spec.args,job.created_at,after);if(!batch.length)return;
  for(const row of batch){await checkSource(c,job,table,row);yield row;}after=batch.at(-1).id;
 }
}
function momentView(row){return {...pick(row,base+' journey_id day_id author_id original_text text emotion occurred_at local_date timezone time_precision visibility'),recorded_at:row.created_at,intentional_blank:!!row.intentional_blank,place:parse(row.place,null),companions:parse(row.companions,[]),media_ids:parse(row.media_ids,[])};}
async function view(c,job,table,row){
 if(table==='moments')return momentView(row);
 if(table==='journeys')return pick(row,base+' title color destination start_date end_date timezone visibility source_type source_id');
 if(table==='journey_days')return {...pick(row,base+' journey_id local_date timezone note visibility'),intentional_blank:!!row.intentional_blank};
 if(table==='moment_revisions')return {...pick(row,base+' moment_id revision_number text kind'),snapshot:momentView(parse(row.snapshot,{}))};
 if(table==='journey_plans')return {...pick(row,base+' journey_id'),plan:parse(row.content),kind:'private_plan_not_experience'};
 if(table==='journey_links')return {...pick(row,base+' journey_id moment_id kind business_id state'),state_basis:'stored_relation; consult original service for current status'};
 if(table==='journey_companions')return pick(row,base+' journey_id name status');
 if(table==='journey_media')return {...pick(row,base+' journey_id moment_id name mime size sha256'),metadata:parse(row.metadata),archive_path:job.include_media?archivePath(row):null};
 if(table==='journey_memories'){const {memoryView}=await import('./journey-memory.js'),result=await memoryView(c,row);row.exportSources=result.sources.filter(source=>source.moment).map(source=>({id:source.moment.id,version:source.moment.version}));return result;}
 throw Error('Invalid export table');
}
const sections={journeys:'journeys',days:'journey_days',moments:'moments',revisions:'moment_revisions',plans:'journey_plans',service_links:'journey_links',companions:'journey_companions',media:'journey_media',memories:'journey_memories'};
async function* archive(c,job){
 const metadata={schema_version:'youxin.archive.v1',exported_at:now(),scope:{journey_id:job.journey_id,ownership:'author_only'},read_consistency:'Created before the export request; current versions revalidated before emission. Not an immutable database snapshot.',privacy:'Private archive. Plans are not experiences; other authors and storage credentials are excluded.'};
 yield encode(JSON.stringify(metadata).slice(0,-1));
 for(const [section,table] of Object.entries(sections)){yield encode(',"'+section+'":[');let first=true;for await(const row of rows(c,job,table)){const result=await view(c,job,table,row);await checkSource(c,job,table,row);if(table==='journey_media'&&job.include_media)(job.exportMedia||(job.exportMedia=[])).push(row);yield encode((first?'':',')+JSON.stringify(result));first=false;}yield encode(']');}
 await live(c,job.id);yield encode('}');
}
async function mediaBody(c,job,row){
 await checkSource(c,job,'journey_media',row);if(!c.env.BUCKET?.get)fail(503,'EXPORT_STORAGE','媒体存储尚未配置');
 let data,timer;try{data=await Promise.race([(async()=>{const object=await c.env.BUCKET.get(row.storage_key);if(!object)throw Error('missing');return object.body instanceof Uint8Array?object.body:new Uint8Array(await (object.arrayBuffer?object.arrayBuffer():new Response(object.body).arrayBuffer()));})(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Storage timeout')),15000);})]);}catch{fail(503,'EXPORT_STORAGE','原媒体暂时无法读取，请稍后重新导出');}finally{clearTimeout(timer);}
 await live(c,job.id);await checkSource(c,job,'journey_media',row);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data))).map(n=>n.toString(16).padStart(2,'0')).join('');if(data.byteLength!==row.size||hash!==row.sha256)fail(503,'EXPORT_INTEGRITY','原媒体校验失败，导出已停止');
 await checkSource(c,job,'journey_media',row);return data;
}
async function* mediaBytes(c,job,row){const data=await mediaBody(c,job,row);for await(const chunk of byteChunks(data)){await checkSource(c,job,'journey_media',row);yield chunk;}}
async function* entries(c,job){
 yield {name:'archive.json',body:archive(c,job)};
 yield {name:'README.txt',body:encode('游心本人档案 · youxin.archive.v1\narchive.json 使用 UTF-8，可由标准 JSON 工具读取。\n只含本人记录；共同可读不等于拥有或获得导出权。计划单独列出，不是经历。\n媒体路径见 media[].archive_path；SHA-256 与原文件一致。ZIP 使用无损 stored ZIP64。\n数据是请求创建之前的记录在下载时的当前版本，不是整库冻结快照。未知日期保留未知；没有估算里程。\n下载任务15分钟有效，撤销阻止后续下载，不能收回已下载的本机文件。请妥善保管此私人档案。\n')};
 // Use exactly the manifest emitted above. A later deletion must abort the
 // archive, not silently omit a file promised by archive.json.
 if(job.include_media)for(const row of job.exportMedia||[])yield {name:archivePath(row),body:mediaBytes(c,job,row)};
 await live(c,job.id);
}
export function installJourneyExportRoutes(add){
 add('POST','/journey-exports','journey_id?:string format!:string include_media!:boolean','创建本人档案认证下载任务；15分钟有效，无公开URL、无原文临时包。',async(c,b)=>{
  owner(c);fields(b,'journey_id format include_media');if(!['json','zip'].includes(b.format)||typeof b.include_media!=='boolean'||b.format==='json'&&b.include_media)fail(422,'EXPORT_FORMAT','请选择结构化JSON或媒体ZIP');const id=b.journey_id==null?null:str(b.journey_id,'旅程编号',100);await scopeAllowed(c,id);c.guard("SELECT status='active' FROM customers WHERE id=?",c.user.id);const item=c.insert('journey_exports',{customer_id:c.user.id,journey_id:id,status:'ready',format:b.format,include_media:b.include_media?1:0,expires_at:new Date(Date.now()+15*60000).toISOString()});return {item:jobView(item)};
 },{reauthorizeReplay:async(c,b,p,response)=>{const current=await live(c,response.item.id);if(current.version!==response.item.version)fail(409,'EXPORT_CHANGED','导出任务已变化，请重新创建');}});
 add('GET','/journey-exports','','分页读取本人的导出任务与失效状态。',async c=>{owner(c);const {limit,cursor}=pageParams(c,100,20),where=cursorWhere(cursor);return paged(await c.all('SELECT * FROM journey_exports WHERE customer_id=?'+where.sql+' ORDER BY created_at DESC,id DESC LIMIT ?',c.user.id,...where.args,limit+1),limit,jobView);});
 add('GET','/journey-exports/:id','','读取本人导出任务状态。',async(c,b,p)=>({item:jobView(await owned(c,p.id))}));
 add('DELETE','/journey-exports/:id','version!:integer','撤销导出任务，后续下载和仍在生成的流不再提供数据。',async(c,b,p)=>{fields(b,'version');const row=await owned(c,p.id);version(row,b);c.guard("SELECT status='active' FROM customers WHERE id=?",c.user.id);const item=c.update('journey_exports',row,{status:'revoked'});return {revoked:true,item:jobView(item)};},{reauthorizeReplay:async(c,b,p)=>{const row=await owned(c,p.id);if(row.status!=='revoked')fail(409,'EXPORT_CHANGED','导出状态已变化');}});
 add('GET','/journey-exports/:id/download','','按本人认证下载流式JSON或真实媒体ZIP；逐记录和媒体重验，禁止缓存。',async(c,b,p)=>{
  const job=await live(c,p.id);await checkMediaCutoff(c,job);await live(c,p.id);const body=job.format==='zip'?zipStream(entries(c,job)):iterableStream(archive(c,job));return new Response(body,{headers:{'Content-Type':job.format==='zip'?'application/zip':'application/json; charset=utf-8','Content-Disposition':`attachment; filename="youxin-archive-${job.id}.${job.format}"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Export-Format':'youxin.archive.v1'}});
 });
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,unlinkSync,rmdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {SQLiteD1} from '../server/sqlite.js';
import {handleApi} from '../server/api.js';
import {Context,uid} from '../server/core.js';

function fixture(filename=':memory:'){
 const db=new SQLiteD1(filename);db.migrate(new URL('../drizzle/',import.meta.url));const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true'};
 const call=async(route,method='GET',body={},persona='traveler',status=200,key=uid())=>{const response=await handleApi(new Request('http://test.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':key},body:method==='GET'?undefined:JSON.stringify(body)}),env),data=await response.json();assert.equal(response.status,status,`${method} ${route}: ${JSON.stringify(data)}`);return data;};
 const sync=(operation,persona='traveler',status=200,key=operation.op_id)=>call('/journeys/sync','POST',operation,persona,status,key);
 return {db,env,call,sync,close:()=>db.close()};
}
const op=(action,payload={},extra={})=>({op_id:uid('op'),action,payload,...extra});
const createJourney=(f,payload={},persona='traveler')=>f.sync(op('journey.create',{client_id:uid('local'),...payload}),persona);
const createMoment=(f,journey_id,payload={},persona='traveler')=>f.sync(op('moment.create',{client_id:uid('local'),text:'离线时留下的话',...payload},{journey_id}),persona);
async function member(f,journey,persona='other',role='editor'){
 const user=(await f.call('/me','GET',{},persona)).customer,c=new Context(new Request('http://test.local'),f.env);c.user={id:journey.customer_id};const row=c.insert('journey_members',{journey_id:journey.id,customer_id:user.id,role,status:'active'});await c.commit();return row;
}

test('sync creates independent Journey/Moment and reuses original content, time, privacy and revision rules',async()=>{
 const f=fixture();try{const j=(await createJourney(f,{title:'本机新建',timezone:'America/Los_Angeles'})).item,operation=op('moment.create',{client_id:'local-moment-1',text:' 原话 ',place:{name:'手动地点',latitude:34.1,longitude:-118.2},occurred_at:'2026-11-05T00:30:00Z',timezone:'America/Los_Angeles',time_precision:'exact'},{journey_id:j.id}),result=await f.sync(operation);
  assert.equal(result.op_id,operation.op_id);assert.equal(result.status,'applied');const m=result.item;assert.equal(m.visibility,'private');assert.equal(m.original_text,' 原话 ');assert.equal(m.local_date,'2026-11-04');assert.equal(m.recorded_at,m.created_at);
  const edited=(await f.sync(op('moment.update',{version:m.version,text:'补充内容'},{entity_id:m.id}))).item;assert.equal(edited.version,2);assert.equal(edited.original_text,' 原话 ');assert.equal((await f.call('/moments/'+m.id)).revisions.length,2);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM orders').get().n,0);
 }finally{f.close();}
});

test('operation identity and stable client identity prevent repeated inserts, including concurrent exact replay',async()=>{
 const f=fixture();try{const operation=op('journey.create',{title:'稳定旅程',client_id:'stable-local'}),results=await Promise.all([f.sync(operation),f.sync(operation)]);assert.equal(results[0].item.id,results[1].item.id);
  assert.equal((await f.sync({...operation,op_id:uid('op')})).item.id,results[0].item.id);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,1);
  assert.equal((await f.sync({...operation,payload:{...operation.payload,title:'同操作却换内容'}},'traveler',409)).error.code,'IDEMPOTENCY_CONFLICT');
  assert.equal((await f.sync({...operation,op_id:uid('op'),payload:{...operation.payload,title:'另一次改创建内容'}},'traveler',409)).error.code,'CLIENT_ID_CONFLICT');
  assert.equal((await f.call('/journeys/'+results[0].item.id)).item.title,'稳定旅程');
 }finally{f.close();}
});

test('operation IDs and local IDs are isolated by authenticated account',async()=>{
 const f=fixture();try{const operation=op('journey.create',{title:'相同本机编号',client_id:'shared-local-id'}),a=await f.sync(operation),b=await f.sync(operation,'other');assert.notEqual(a.item.id,b.item.id);assert.notEqual(a.item.customer_id,b.item.customer_id);
  for(const who of ['other','admin']){await f.sync(op('journey.update',{version:a.item.version,title:'越权'},{entity_id:a.item.id}),who,404);await f.sync(op('journey.delete',{version:a.item.version},{entity_id:a.item.id}),who,404);}
  assert.equal((await f.call('/journeys')).items.length,1);assert.equal((await f.call('/journeys','GET',{},'other')).items.length,1);
 }finally{f.close();}
});

test('stale update/delete returns 409 while the latest cloud version and immutable original remain readable',async()=>{
 const f=fixture();try{const j=(await createJourney(f)).item,m=(await createMoment(f,j.id)).item;const cloud=(await f.call('/moments/'+m.id,'PATCH',{version:m.version,text:'另一台设备的版本'})).item;
  const stale=op('moment.update',{version:m.version,text:'本机待解决版本'},{entity_id:m.id}),conflict=await f.sync(stale,'traveler',409);assert.equal(conflict.error.code,'VERSION_CONFLICT');assert.equal(conflict.item,undefined);
  await f.sync(op('moment.delete',{version:m.version},{entity_id:m.id}),'traveler',409);const fresh=(await f.call('/moments/'+m.id)).item;assert.equal(fresh.text,cloud.text);assert.equal(fresh.version,2);assert.equal(fresh.original_text,m.original_text);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM idempotency WHERE key=?').get(stale.op_id).n,0);const copied=(await createMoment(f,j.id,{text:stale.payload.text})).item;assert.notEqual(copied.id,m.id);assert.equal(copied.text,stale.payload.text);
 }finally{f.close();}
});

test('Moment tombstones defeat old create replay and new operation IDs, while delete retry remains idempotent',async()=>{
 const f=fixture();try{const j=(await createJourney(f)).item,create=op('moment.create',{client_id:'old-local-moment',text:'将被删除'},{journey_id:j.id}),m=(await f.sync(create)).item,remove=op('moment.delete',{version:m.version},{entity_id:m.id});
  assert.equal((await f.sync(remove)).deleted,true);assert.equal((await f.sync(remove)).deleted,true);await f.sync(create,'traveler',404);await f.sync({...create,op_id:uid('op')},'traveler',409);await f.sync(op('moment.update',{version:1,text:'旧设备复活'},{entity_id:m.id}),'traveler',404);
  assert.equal((await f.call('/moments')).items.length,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM moments').get().n,1);assert.ok(f.db.raw.prepare('SELECT deleted_at FROM moments WHERE id=?').get(m.id).deleted_at);
 }finally{f.close();}
});

test('Journey tombstones block new child creates but preserve the authors existing personal Moments',async()=>{
 const f=fixture();try{const create=op('journey.create',{client_id:'old-local-journey'}),j=(await f.sync(create)).item,m=(await createMoment(f,j.id)).item,remove=op('journey.delete',{version:j.version},{entity_id:j.id});
  assert.equal((await f.sync(remove)).personal_moments_preserved,true);await f.sync(create,'traveler',404);await f.sync({...create,op_id:uid('op')},'traveler',409);await f.sync(op('moment.create',{client_id:'new-child',text:'不可写入删除容器'},{journey_id:j.id}),'traveler',404);
  const own=(await f.sync(op('moment.update',{version:m.version,text:'仍归本人所有'},{entity_id:m.id}))).item;assert.equal(own.text,'仍归本人所有');assert.equal((await f.call('/moments')).items[0].id,m.id);assert.equal((await f.sync(remove)).deleted,true);
 }finally{f.close();}
});

test('revoked members cannot replay sync reads or mutations, and operational roles have no shortcut',async()=>{
 const f=fixture();try{const j=(await createJourney(f)).item,link=await member(f,j),edit=op('journey.update',{version:j.version,title:'同行不能改容器'},{entity_id:j.id});await f.sync(edit,'other',404);
  const ownCreate=op('moment.create',{client_id:'member-local',text:'同行自己的私密话'},{journey_id:j.id}),m=(await f.sync(ownCreate,'other')).item;
  await f.sync(op('moment.update',{version:m.version,text:'admin不可代改'},{entity_id:m.id}),'admin',404);
  f.db.raw.prepare("UPDATE journey_members SET status='removed',version=version+1 WHERE id=?").run(link.id);
  await f.sync(edit,'other',404);await f.sync(ownCreate,'other',404);await f.sync(op('journey.update',{version:j.version,title:'已离开'},{entity_id:j.id}),'other',404);
  assert.equal((await f.sync(op('moment.update',{version:m.version,text:'退出后个人档案可修改'},{entity_id:m.id}),'other')).item.text,'退出后个人档案可修改');
 }finally{f.close();}
});

test('malformed operations and mismatched Idempotency-Key cannot bypass the six allowed mutations',async()=>{
 const f=fixture();try{const valid=op('journey.create',{client_id:'valid-local'});await f.sync(valid,'traveler',422,'different-key');
  for(const action of ['constructor','toString','journey.from-source',['journey.create'],null])await f.sync({...valid,op_id:uid('op'),action},'traveler',422);
  for(const invalid of [op('journey.create',{}),op('journey.create',[]),op('journey.create',null),op('journey.create',{client_id:'x'},{entity_id:'injected'}),op('moment.create',{client_id:'m',text:'无容器'}),op('moment.update',{version:1,text:'无编号'}),op('journey.delete',{version:1},{entity_id:'x',journey_id:'extra'}),{...valid,op_id:uid('op'),unexpected:'field'}])await f.sync(invalid,'traveler',422);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,0);
 }finally{f.close();}
});

test('sync enforces shared validation and does not fake success for unready media',async()=>{
 const f=fixture();try{const j=(await createJourney(f)).item;await f.sync(op('moment.create',{client_id:'media-pending',media_ids:['not-ready']},{journey_id:j.id}),'traveler',404);assert.equal((await f.call('/moments')).items.length,0);
  await f.sync(op('moment.create',{client_id:'invalid-location',text:'文字',place:{latitude:100,longitude:1}},{journey_id:j.id}),'traveler',422);
  const m=(await createMoment(f,j.id,{text:'先保存文字'})).item;await f.sync(op('moment.update',{version:m.version,original_text:'改原话'},{entity_id:m.id}),'traveler',422);await f.sync(op('moment.update',{version:m.version,media_ids:['not-ready']},{entity_id:m.id}),'traveler',404);
  assert.equal((await f.call('/moments/'+m.id)).item.text,'先保存文字');assert.equal((await f.call('/moments/'+m.id)).item.version,1);
 }finally{f.close();}
});

test('unauthenticated and disabled accounts cannot consume or apply a queued operation',async()=>{
 const f=fixture();try{const operation=op('journey.create',{client_id:'identity-locked'});f.env.LOCAL_DEV='false';await f.sync(operation,'traveler',401);f.env.LOCAL_DEV='true';const user=(await f.call('/me')).customer;f.db.raw.prepare("UPDATE customers SET status='disabled' WHERE id=?").run(user.id);await f.sync(operation,'traveler',403);
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM idempotency WHERE key=?').get(operation.op_id).n,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,0);f.db.raw.prepare("UPDATE customers SET status='active' WHERE id=?").run(user.id);assert.equal((await f.sync(operation)).status,'applied');
 }finally{f.close();}
});

test('a restart preserves operation receipts, stable mappings and tombstones without another schema',async()=>{
 const directory=mkdtempSync(path.join(fileURLToPath(new URL('../work/',import.meta.url)),'batch4-sync-')),filename=path.join(directory,'test.sqlite');let f=fixture(filename);
 try{const operation=op('journey.create',{client_id:'restart-local'}),j=(await f.sync(operation)).item;f.close();f=fixture(filename);assert.equal((await f.sync(operation)).item.id,j.id);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM _youxin_migrations').get().n,readdirSync(new URL('../drizzle/',import.meta.url)).filter(name=>name.endsWith('.sql')).length);
  const remove=op('journey.delete',{version:j.version},{entity_id:j.id});await f.sync(remove);f.close();f=fixture(filename);await f.sync(operation,'traveler',404);assert.equal((await f.sync(remove)).deleted,true);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys').get().n,1);
 }finally{f.close();for(const name of readdirSync(directory))unlinkSync(path.join(directory,name));rmdirSync(directory);}
});

test('an expected-owner header rejects cross-account cookie races before Journey reads, writes or media reservations',async()=>{
 const f=fixture();try{const a=(await f.call('/me')).customer,b=(await f.call('/me','GET',{},'other')).customer;f.env.BUCKET={async put(){},async get(){return null;}};
  const callAs=async(route,method,payload,expectedOwner,persona='other')=>{const key=payload?.op_id||uid(),response=await handleApi(new Request('http://test.local/api/v1'+route,{method,headers:{'Content-Type':'application/json','x-local-persona':persona,'Idempotency-Key':key,'X-Journey-Owner':expectedOwner},body:method==='GET'?undefined:JSON.stringify(payload||{})}),f.env);return {status:response.status,data:await response.json()};};
  for(const [route,method,payload] of [['/journeys','POST',{client_id:'wrong-owner-journey'}],['/journeys/sync','POST',op('journey.create',{client_id:'wrong-owner-sync'})],['/journey-media/uploads','POST',{name:'private.png',mime:'image/png',size:10,sha256:'a'.repeat(64),client_id:'wrong-owner-upload'}],['/journeys','GET'],['/moments','GET'],['/journey-media/quota','GET']]){const result=await callAs(route,method,payload,a.id);assert.equal(result.status,401,route+' must reject a stale owner before it reaches the resource');assert.equal(result.data.error.code,'ACCOUNT_CHANGED');assert.equal(result.data.item,undefined);}
  assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journeys WHERE customer_id=?').get(b.id).n,0);assert.equal(f.db.raw.prepare('SELECT count(*) n FROM journey_media WHERE customer_id=?').get(b.id).n,0);
  assert.equal((await callAs('/journeys','POST',{client_id:'correct-owner'},b.id)).status,200);
  const j=(await createJourney(f)).item;assert.equal((await callAs('/journeys/'+j.id,'GET',null,a.id,'admin')).status,401);
  const invalidAuth=await callAs('/journeys','GET',null,a.id,'not-a-session');assert.equal(invalidAuth.status,401);assert.equal(invalidAuth.data.error.code,'UNAUTHENTICATED','the expected owner never authenticates or grants authority');
 }finally{f.close();}
});

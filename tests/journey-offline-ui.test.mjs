import test from 'node:test';
import assert from 'node:assert/strict';
const mod=await import('../web/journey-offline.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
const make=options=>{assert.equal(typeof mod.createOfflineEngine,'function');return mod.createOfflineEngine(options);};
function store(){const values=new Map();return {load:async owner=>structuredClone(values.get(owner)||null),commit:async(owner,value)=>{values.set(owner,structuredClone(value));}};}
function harness(extra={}){let owner='a',online=false;const disk=store(),calls=[],cloud=new Map();let count=0;const api=async(path,method='GET',body,key)=>{calls.push({path,method,body,key});if(path==='/me')return {customer:{id:owner}};if(path==='/journeys/sync'){assert.equal(key,body.op_id);if(body.action.endsWith('.delete'))return {op_id:body.op_id,status:'applied',deleted:true,id:body.entity_id};const prior=cloud.get(body.entity_id),item={...(prior||{}),...body.payload,id:body.entity_id||'server-'+(++count),version:(prior?.version||0)+1,customer_id:owner,author_id:owner,journey_id:body.journey_id||prior?.journey_id||null,original_text:prior?.original_text??body.payload.text??''};cloud.set(item.id,item);return {op_id:body.op_id,status:'applied',item};}const item=cloud.get(path.split('/').at(-1));if(item)return {item,role:'owner'};return {items:[],next_cursor:null};};return {disk,calls,cloud,get owner(){return owner;},set owner(value){owner=value;},set online(value){online=value;},engine:()=>make({store:disk,api,getOwner:()=>owner,isOnline:()=>online,...extra}),api};}

test('local commit is durable before success and another identity sees no queue or cached text',async()=>{
 const h=harness(),engine=h.engine();const journey=await engine.save({kind:'journey',payload:{title:'自己的旅程',client_id:'j1'}});const moment=await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'  原文\n ',time_precision:'unknown',client_id:'m1'}});
 assert.equal(moment._local_status,'pending');assert.equal((await h.engine().get('moment',moment.id)).text,'  原文\n ');h.owner='b';assert.deepEqual(await engine.list('moment'),[]);
 h.owner='a';assert.equal((await engine.list('moment'))[0].text,'  原文\n ');assert.equal(h.calls.length,0);
});

test('failed persistent commit never returns a saved record or leaves a phantom in memory',async()=>{
 const disk=store(),commit=disk.commit;let fail=true;disk.commit=async(...args)=>{if(fail)throw new Error('设备已满');return commit(...args);};
 const engine=make({store:disk,api:async()=>{},getOwner:()=> 'a',isOnline:()=>false});await assert.rejects(()=>engine.save({kind:'journey',payload:{title:'不能谎报成功'}}),/设备已满/);assert.deepEqual(await engine.list('journey'),[]);fail=false;assert.ok((await engine.save({kind:'journey',payload:{title:'可以保存'}})).id);
});

test('reopening and retrying preserves local ids, maps Journey before Moment and never replays an applied operation',async()=>{
 const h=harness();let engine=h.engine();const journey=await engine.save({kind:'journey',payload:{title:'离线出发',client_id:'stable-j'}}),moment=await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'出发',client_id:'stable-m',time_precision:'unknown'}});engine=h.engine();h.online=true;await engine.flush();await engine.flush();
 const operations=h.calls.filter(row=>row.path==='/journeys/sync');assert.deepEqual(operations.map(row=>row.body.action),['journey.create','moment.create']);assert.equal(operations[1].body.journey_id,'server-1');assert.equal((await engine.get('moment',moment.id))._cloud_id,'server-2');assert.equal((await engine.get('moment',moment.id)).original_text,'出发');
});

test('text reaches the server even when an attachment fails, while a media-only Moment waits locally',async()=>{
 const media={complete:async()=>{throw new Error('附件断网');},clear:async()=>{}};const h=harness({media}),engine=h.engine(),journey=await engine.save({kind:'journey',payload:{title:'离线'}});
 const text=await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'先保留文字',time_precision:'unknown'},mediaDraft:'d1',mediaPending:true});const only=await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'',time_precision:'unknown'},mediaDraft:'d2',mediaPending:true});h.online=true;await engine.flush();
 assert.ok((await engine.get('moment',text.id))._cloud_id);assert.equal((await engine.get('moment',only.id))._cloud_id,null);assert.equal(h.calls.filter(row=>row.body?.action==='moment.create').length,1);
});

test('completed attachments create a media-only Moment and later attach to text with a fresh versioned update',async()=>{
 let ready=false;const h=harness({media:{complete:async draft=>{if(!ready)throw new Error('附件待上传');return [draft+'-asset'];},clear:async()=>{}}}),engine=h.engine(),journey=await engine.save({kind:'journey',payload:{title:'带附件'}});
 const text=await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'文字',time_precision:'unknown'},mediaDraft:'d1',mediaPending:true});await engine.save({kind:'moment',journeyId:journey.id,payload:{text:'',time_precision:'unknown'},mediaDraft:'d2',mediaPending:true});h.online=true;await engine.flush();ready=true;await engine.flush();
 assert.deepEqual((await engine.get('moment',text.id)).media_ids,['d1-asset']);const updates=h.calls.filter(row=>row.body?.action==='moment.update');assert.equal(updates.length,1);assert.equal(updates[0].body.payload.version,1);assert.equal(h.calls.filter(row=>row.body?.action==='moment.create').length,2);
});

test('identity mismatch prevents all writes and 401 pauses without deleting the durable operation',async()=>{
 const h=harness(),engine=make({store:h.disk,api:async(path)=>{if(path==='/me')return {customer:{id:'b'}};throw new Error('must not upload');},getOwner:()=> 'a',isOnline:()=>true});await engine.save({kind:'journey',payload:{title:'本人'}});await engine.flush();assert.equal((await engine.status()).pending,1);assert.equal((await engine.status()).auth_required,true);
});

test('409 retains local and cloud versions and explicit save-as-copy uses a new stable identity',async()=>{
 const h=harness(),engine=h.engine(),journey=await engine.save({kind:'journey',payload:{title:'初稿'}});h.online=true;await engine.flush();h.online=false;await engine.save({kind:'journey',id:journey.id,payload:{title:'本机修改',version:1}});
 const cloud=h.cloud.get('server-1');h.cloud.set('server-1',{...cloud,title:'另一台设备修改',version:2});let conflict=true;const api=async(path,method,body,key)=>{if(path==='/journeys/sync'&&body.action==='journey.update'&&conflict){conflict=false;throw Object.assign(new Error('版本冲突'),{status:409});}return h.api(path,method,body,key);};
 const reopened=make({store:h.disk,api,getOwner:()=> 'a',isOnline:()=>true});await reopened.flush();const item=await reopened.get('journey',journey.id);assert.equal(item.title,'本机修改');assert.equal(item._conflict.cloud.title,'另一台设备修改');
 const copy=await reopened.resolveConflict('journey',journey.id,'copy');assert.notEqual(copy.id,journey.id);await reopened.flush();assert.equal((await reopened.get('journey',journey.id)).title,'另一台设备修改');assert.equal((await reopened.get('journey',copy.id)).title,'本机修改');
});

test('deleted or revoked cloud records become invalid and are never recreated by retry or copy',async()=>{
 const h=harness(),engine=h.engine(),journey=await engine.save({kind:'journey',payload:{title:'已存在'}});h.online=true;await engine.flush();h.online=false;await engine.save({kind:'journey',id:journey.id,payload:{title:'离线修改',version:1}});
 let attempted=0;const reopened=make({store:h.disk,getOwner:()=> 'a',isOnline:()=>true,api:async(path)=>{if(path==='/me')return {customer:{id:'a'}};attempted++;throw Object.assign(new Error('已删除'),{status:404});}});await reopened.flush();await reopened.flush();assert.equal(attempted,1);assert.equal((await reopened.get('journey',journey.id))._local_status,'invalid');await assert.rejects(()=>reopened.resolveConflict('journey',journey.id,'copy')); 
});

test('applied operations release duplicated prose while keeping predecessor versions for later edits',async()=>{
 const h=harness(),engine=h.engine();await engine.save({kind:'journey',payload:{title:'只保留实体的文本'}});h.online=true;await engine.flush();const state=await h.disk.load('a'),op=state.operations[0];assert.equal(op.applied_version,1);assert.equal(op.payload,undefined);assert.equal(op.request,undefined);assert.equal((await engine.list('journey'))[0].title,'只保留实体的文本');
});

test('invalidation retains only the authors new unsent changes in a private recovery archive, never revoked remote prose',async()=>{
 const h=harness(),engine=h.engine();await engine.remember('moment',{id:'mine',author_id:'a',text:'云端原话',emotion:null,version:1});await engine.save({kind:'moment',id:'mine',payload:{text:'本人尚未提交的新话',emotion:'',version:1}});await engine.invalidate('moment','mine');
 const local=await engine.get('moment','mine');assert.equal(local.text,undefined);assert.equal(local._unsent_archive.changes.text,'本人尚未提交的新话');const raw=await h.disk.load('a');assert.equal(raw.operations[0].payload,undefined);assert.equal(raw.operations[0].request,undefined);
 await engine.remember('moment',{id:'theirs',author_id:'b',text:'他人共享的远端原话',version:1});await engine.invalidate('moment','theirs');assert.equal((await engine.get('moment','theirs'))._unsent_archive,null);
 assert.deepEqual((await engine.status()).recoveries,[{id:'mine',kind:'moment'}]);assert.deepEqual(await engine.list('moment'),[]);h.online=true;await engine.flush();assert.equal(h.calls.filter(call=>call.path==='/journeys/sync').length,0);assert.doesNotMatch(JSON.stringify(await h.disk.load('a')),/云端原话|他人共享的远端原话/);
});

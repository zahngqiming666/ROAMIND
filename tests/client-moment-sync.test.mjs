import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfflineEngine} from '../web/journey-offline-engine.js';
import {createMomentSync} from '../android/client/moment-sync-model.js';

const clone=value=>structuredClone(value);
const record=(id='moment-1',extra={})=>({id,body:'  想起湖边的风\n很开心。',title:'不应发送的自动标题',createdAt:'2026-12-10T09:10:00+08:00',place:'湖边',city:'大理',visibility:'private',attachments:[],...extra});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
function disk(){const values=new Map(),locks=new Map();let fail=false;return {values,set fail(value){fail=value},load:async key=>clone(values.get(key)||null),mutate(key,change){const promise=(locks.get(key)||Promise.resolve()).catch(()=>{}).then(()=>{const state=clone(values.get(key)||{entities:[],operations:[],cache:{},auth_required:false}),result=change(state);if(fail)throw Error('设备空间不足');values.set(key,clone(state));return result});locks.set(key,promise);return promise}}}
function harness(options={}){
 let identity={base:'https://account-a.example',owner:'owner-a',signed:true},online=true,count=0;
 const store=options.store||disk(),calls=[],cloud=new Map(),operations=new Map(),uploads=[],digests=[],files=new Map(),links=new Map();
 const h={store,calls,cloud,operations,uploads,digests,files,links,apiHook:null,uploadHook:null,digestHook:null,get identity(){return identity},set identity(value){identity=value},get online(){return online},set online(value){online=value}};
 const api=async(path,method='GET',body,key)=>{
  const call={path,method,body:clone(body),key,owner:identity.owner};calls.push(call);
  if(h.apiHook){const value=await h.apiHook(call);if(value!==undefined)return value}
  if(path==='/me')return {customer:{id:identity.owner}};
  if(path==='/journeys/sync'){
   assert.equal(key,body.op_id);if(operations.has(key))return clone(operations.get(key));
   const prior=cloud.get(body.entity_id),item={...(prior||{}),...body.payload,id:body.entity_id||'cloud-'+(++count),version:(prior?.version||0)+1,customer_id:identity.owner,author_id:identity.owner,journey_id:body.journey_id||prior?.journey_id||null,original_text:prior?.original_text??body.payload.text??''};cloud.set(item.id,item);
   const result={status:'applied',item};operations.set(key,result);return clone(result);
  }
  const item=cloud.get(path.split('/').at(-1));if(!item)throw Object.assign(Error('不存在或没有权限'),{status:404});return {item:clone(item),role:item.role||'owner'};
 };
 h.api=api;
 h.create=()=>createMomentSync({core:{createOfflineEngine},store,getIdentity:()=>identity,isOnline:()=>online,api,
  readBlob:async file=>{h.fileReads=(h.fileReads||0)+1;return files.get(file)},
  upload:async(blob,opts)=>{uploads.push({blob,opts:clone(opts)});if(h.uploadHook)return h.uploadHook(blob,opts);return 'media-'+opts.clientId},
  digest:async clusters=>{digests.push(clone(clusters));if(h.digestHook)return h.digestHook(clusters);return clusters.map(row=>({cluster_id:row.id,caption:row.text.split('\n')[0],place:row.place,weather:'',emotion:''}))},linkedJourney:id=>links.get(id)||''});
 return h;
}

test('new captures are durable and local by default; settings never silently backfill older text or files',async()=>{
 const h=harness();let sync=h.create();await sync.ready;const original=record();await sync.accept(original);await sync.flush();assert.equal(h.calls.length,0);assert.equal((await sync.status()).jobs[0].cloudStatus,'local');
 sync.dispose();sync=h.create();await sync.ready;assert.equal((await sync.status()).jobs.length,1);
 await sync.setPreferences({cloud:true,ai:true});await sync.flush();assert.equal(h.calls.filter(call=>call.path==='/journeys/sync').length,0);assert.equal(h.digests.length,0);
 await sync.accept(original,{cloud:true,capture:false});await sync.flush();assert.equal((await sync.status()).jobs[0].cloudStatus,'synced');assert.equal(h.digests.length,0,'a per-record backup action must not grant text AI consent');assert.equal(original.body,'  想起湖边的风\n很开心。');
});

test('a failed durable commit does not enter a network queue or claim backup success',async()=>{
 const h=harness(),sync=h.create();await sync.ready;await sync.setPreferences({cloud:true,ai:true});h.store.fail=true;
 await assert.rejects(sync.accept(record()),/设备空间不足/);h.store.fail=false;assert.equal((await sync.status()).jobs.length,0);assert.equal(h.calls.length,0);
});

test('offline media references survive reopening; retry reuses the stable attachment ID and preserves original blobs',async()=>{
 const h=harness();h.online=false;const file=new Blob(['original audio bytes'],{type:'audio/webm'});h.files.set('audio-1',file);
 let sync=h.create();await sync.ready;await sync.setPreferences({cloud:true});await sync.accept(record('audio',{attachments:[{file:'audio-1',mime:'audio/webm',kind:'audio',transcript:'原有的手录文字',capturedAt:'2026-12-10T01:10:00.000Z',location:{name:'湖边'}}]}));await sync.flush();assert.equal(h.calls.length,0);
 sync.dispose();sync=h.create();await sync.ready;h.online=true;h.uploadHook=async()=>{throw Error('上传中断')};await sync.flush();const failed=(await sync.status()).jobs[0];assert.equal(failed.cloudStatus,'attachments');assert.match(failed.error,/上传中断/);assert.ok(failed.cloudId,'text may be backed up while the attachment waits');
 const stable=h.uploads[0].opts.clientId;sync.dispose();sync=h.create();await sync.ready;h.uploadHook=null;await sync.flush();const finished=(await sync.status()).jobs[0];assert.equal(finished.cloudStatus,'synced');assert.equal(h.uploads[1].opts.clientId,stable);assert.equal(h.files.get('audio-1'),file);assert.equal(h.digests.length,0);
 const remote=h.cloud.get(finished.cloudId);assert.deepEqual(remote.media_ids,['media-'+stable]);assert.equal(remote.text,record().body);assert.equal(remote.visibility,'private');
 const local=[...h.store.values.values()][0].client_moment_sync.jobs[0];assert.equal(local.source.attachments[0].transcript,'原有的手录文字');assert.equal(local.source.attachments[0].capturedAt,'2026-12-10T01:10:00.000Z');
});

test('lost acknowledgements replay one operation after restart instead of creating duplicates',async()=>{
 const h=harness();let sync=h.create();await sync.ready;await sync.setPreferences({cloud:true});await sync.accept(record());
 let lost=true;h.apiHook=async call=>{if(call.path==='/journeys/sync'&&call.body.action==='moment.create'&&lost){lost=false;h.apiHook=null;await h.api(call.path,call.method,call.body,call.key);h.online=false;throw Error('回应丢失')}};
 await sync.flush();assert.equal((await sync.status()).jobs[0].cloudStatus,'pending');sync.dispose();sync=h.create();await sync.ready;h.online=true;await sync.flush();
 assert.equal((await sync.status()).jobs[0].cloudStatus,'synced');assert.equal([...h.cloud.values()].filter(row=>row.text).length,1);const create=h.calls.filter(call=>call.body?.action==='moment.create');assert.equal(new Set(create.map(call=>call.key)).size,1);
});

test('account and service isolation prevent old responses from being committed into a new identity',async()=>{
 const h=harness(),sync=h.create();await sync.ready;await sync.setPreferences({cloud:true});await sync.accept(record());
 const held=deferred(),entered=deferred();h.apiHook=async call=>{if(call.path==='/journeys/sync'){entered.resolve();await held.promise;return {status:'applied',item:{id:'stale',version:1,customer_id:'owner-a',...call.body.payload}}}};
 const pending=sync.flush();await entered.promise;h.identity={...h.identity,owner:'owner-b'};held.resolve();await pending;
 const other=h.create();await other.ready;assert.equal((await other.status()).jobs.length,0);assert.deepEqual((await other.status()).preferences,{cloud:false,ai:false});assert.equal([...h.store.values.values()][0].entities.some(row=>row.server_id==='stale'),false);
 h.identity={...h.identity,owner:'owner-a',base:'https://different-service.example'};const server=h.create();await server.ready;assert.equal((await server.status()).jobs.length,0);await assert.rejects(sync.status(),/账号已变化/);
});

test('members visibility waits for the explicitly linked editable journey and never falls back to a private inbox',async()=>{
 const h=harness(),sync=h.create();await sync.ready;await sync.setPreferences({cloud:true});await sync.accept(record('shared',{visibility:'members',bookId:'book-1'}));await sync.flush();assert.equal(h.calls.some(call=>call.path==='/journeys/sync'),false);assert.equal((await sync.status()).jobs[0].cloudStatus,'blocked');
 h.links.set('book-1','shared-journey');h.cloud.set('shared-journey',{id:'shared-journey',title:'共同的旅程',customer_id:'someone-else',version:1,role:'editor'});await sync.flush();const call=h.calls.find(call=>call.body?.action==='moment.create');assert.equal(call.body.journey_id,'shared-journey');assert.equal(call.body.payload.visibility,'members');assert.equal(h.calls.some(call=>call.body?.action==='journey.create'),false);assert.equal((await sync.status()).jobs[0].cloudStatus,'synced');
});

test('AI uses a separately authorized text excerpt, never reads source media, and stores a separate summary',async()=>{
 const h=harness(),sync=h.create();await sync.ready;await sync.setPreferences({ai:true});const source=record('ai',{attachments:[{file:'do-not-read',kind:'audio',transcript:'已经写下的转写'}],location:{name:'湖边',latitude:25,longitude:100}});const original=clone(source);await sync.accept(source);await sync.flush();
 assert.equal(h.digests.length,1);assert.equal(h.fileReads||0,0);assert.equal(h.uploads.length,0);assert.equal(h.calls.some(call=>call.path==='/journeys/sync'),false);assert.doesNotMatch(JSON.stringify(h.digests),/不应发送的自动标题|latitude|longitude|do-not-read/);assert.match(h.digests[0][0].text,/已经写下的转写/);assert.equal(h.digests[0][0].text.length<=220,true);assert.deepEqual(source,original);
 const status=(await sync.status()).jobs[0];assert.equal(status.aiStatus,'ready');assert.equal(status.aiSummary.caption,'  想起湖边的风');assert.equal(status.cloudStatus,'local');
});

test('no transcript means no invented transcription; invalid AI content waits for an explicit retry',async()=>{
 const h=harness(),sync=h.create();await sync.ready;await sync.setPreferences({ai:true});await sync.accept(record('silent',{body:'',attachments:[{file:'audio-2',kind:'audio'}]}));await sync.flush();assert.equal(h.digests.length,0);assert.equal((await sync.status()).jobs[0].aiStatus,'needs-text');
 await sync.accept(record('prose'));h.digestHook=async()=>[{cluster_id:'cluster-0',caption:'编造的新故事',place:'',weather:'',emotion:''}];await sync.flush();assert.equal((await sync.status()).jobs[1].aiStatus,'failed');await sync.flush();assert.equal(h.digests.length,1,'focus/online wakeups must not repeatedly charge failed AI jobs');h.digestHook=null;await sync.flush({retry:true});assert.equal(h.digests.length,2);assert.equal((await sync.status()).jobs[1].aiStatus,'ready');
});

test('turning AI off pauses already queued work; sign-out discards an in-flight summary result',async()=>{
 const h=harness(),sync=h.create();await sync.ready;await sync.setPreferences({ai:true});await sync.accept(record('one'));await sync.accept(record('two'));const held=deferred(),entered=deferred();h.digestHook=async rows=>{entered.resolve();await held.promise;return rows.map(row=>({cluster_id:row.id,caption:'想起湖边的风',place:'',weather:'',emotion:''}))};
 const work=sync.flush();await entered.promise;await sync.setPreferences({ai:false});held.resolve();await work;assert.equal(h.digests.length,1);assert.equal((await sync.status()).jobs[1].aiStatus,'paused');
 await sync.setPreferences({ai:true});const held2=deferred(),entered2=deferred();h.digestHook=async rows=>{entered2.resolve();await held2.promise;return rows.map(row=>({cluster_id:row.id,caption:'很开心。',place:'',weather:'',emotion:''}))};const old=sync.flush();await entered2.promise;h.identity={...h.identity,signed:false,owner:''};held2.resolve();await old;
 const data=[...h.store.values.values()][0].client_moment_sync;assert.equal(data.jobs[1].aiSummary,undefined);const guest=h.create();await guest.ready;assert.equal((await guest.status()).jobs.length,0);
});

test('no configured service and a mismatched /me identity cannot produce cloud or AI success',async()=>{
 const h=harness();h.identity={base:'',owner:'',signed:false};let sync=h.create();await sync.ready;await sync.setPreferences({cloud:true,ai:true});await sync.accept(record());await sync.flush();assert.equal(h.calls.length,0);assert.equal((await sync.status()).jobs[0].cloudStatus,'unconfigured');
 h.identity={base:'https://configured.example',owner:'owner-a',signed:true};sync=h.create();await sync.ready;await sync.setPreferences({cloud:true,ai:true});await sync.accept(record());h.apiHook=async call=>call.path==='/me'?{customer:{id:'wrong-account'}}:undefined;await sync.flush();const state=await sync.status();assert.equal(state.queue.auth_required,true);assert.equal(h.calls.some(call=>call.path==='/journeys/sync'),false);assert.equal(h.digests.length,0);
});

test('signed-in demo uses only the separately authorized local model lane, waits for a Key, and stops on logout',async()=>{
 const h=harness();h.identity={base:'',owner:'',signed:false,demo:true,demoSigned:true,preview:false};const sync=h.create();await sync.ready;await sync.setPreferences({ai:true,cloud:true});await sync.accept(record('demo'));
 h.digestHook=async()=>{throw Error('请先在本机直连设置里保存 API Key')};await sync.flush();let state=await sync.status();assert.equal(state.jobs[0].aiStatus,'needs-model');assert.equal(state.jobs[0].cloudStatus,'unconfigured');assert.equal(h.calls.length,0,'demo must not require or call /me');assert.equal(h.uploads.length,0);
 h.digestHook=null;await sync.flush({retry:true});state=await sync.status();assert.equal(state.jobs[0].aiStatus,'ready');assert.equal(h.calls.length,0);
 h.identity={...h.identity,demoSigned:false,preview:true};await assert.rejects(sync.status(),/账号已变化/);const guest=h.create();await guest.ready;assert.equal((await guest.status()).jobs.length,0);assert.equal((await guest.status()).preferences.ai,false);
});

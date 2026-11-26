import test from 'node:test';
import assert from 'node:assert/strict';
import {createOfflineEngine,initJourneyOffline,offlineRequest} from '../web/journey-offline.js';
import {momentPayload} from '../web/journey-drafts.js';
import * as journeysUi from '../web/journeys-ui.js';
const collaboration=await import('../web/journey-collaboration.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
function fixture(){let owner='me';const states=new Map(),store={load:async key=>structuredClone(states.get(key)||null),commit:async(key,value)=>states.set(key,structuredClone(value))};const engine=createOfflineEngine({store,api:async()=>({customer:{id:owner}}),getOwner:()=>owner,isOnline:()=>false});return {engine,store,set owner(value){owner=value;}};}

test('Moment visibility is private unless its author explicitly chooses active Journey members',()=>{
 assert.equal(momentPayload({text:'默认私密'}).visibility,'private');assert.equal(momentPayload({text:'明确给同行看',visibility:'members'}).visibility,'members');assert.throws(()=>momentPayload({text:'非法范围',visibility:'public'}),/可见/);
});

test('revoking a Journey removes its other authors cached records and leaves personal originals available',async()=>{
 const {engine,store}=fixture();await engine.remember('journey',{id:'j',customer_id:'host',title:'共同旅程',version:1},{role:'editor'});
 await engine.remember('moment',{id:'other',journey_id:'j',author_id:'host',text:'已经撤权的同行文字',version:1});await engine.remember('moment',{id:'mine',journey_id:'j',author_id:'me',text:'本人的原文',original_text:'本人的原文',version:1});
 await engine.cache('/journeys/j/moments',{items:[{id:'other',text:'已经撤权的同行文字'},{id:'mine',text:'本人的原文'}]});await engine.cache('/moments/other',{item:{id:'other',text:'已经撤权的同行文字'}});
 await engine.invalidate('journey','j');assert.equal((await engine.get('moment','other'))._local_status,'invalid');assert.equal((await engine.get('moment','mine')).original_text,'本人的原文');assert.equal(await engine.cached('/moments/other'),null);assert.doesNotMatch(JSON.stringify(await store.load('me')),/已经撤权的同行文字/);
});

test('last-known editor role permits own records but cannot mutate the container or another author',async()=>{
 const {engine}=fixture();await engine.remember('journey',{id:'j',customer_id:'host',title:'共同旅程',version:1},{role:'editor'});assert.equal((await engine.get('journey','j'))._journey_role,'editor');
 await assert.rejects(()=>engine.save({kind:'journey',id:'j',payload:{title:'不能擅改',version:1}}),/创建者/);
 await engine.remember('moment',{id:'other',journey_id:'j',author_id:'host',text:'原文',version:1});await assert.rejects(()=>engine.save({kind:'moment',id:'other',payload:{text:'不能修改',version:1}}),/作者/);
 await assert.rejects(()=>engine.remove('moment','other',1),/作者/);await assert.rejects(()=>engine.remove('journey','j',1),/创建者/);
 assert.equal((await engine.save({kind:'moment',journeyId:'j',payload:{text:'自己的新记录',time_precision:'unknown'}})).author_id,'me');
});

test('viewer cannot queue new records into a known shared container',async()=>{
 const {engine}=fixture();await engine.remember('journey',{id:'j',customer_id:'host',version:1},{role:'viewer'});await assert.rejects(()=>engine.save({kind:'moment',journeyId:'j',payload:{text:'查看权限不能写',time_precision:'unknown'}}),/查看/);
});

test('personal archive filtering excludes readable shared records without removing them from Journey timelines',async()=>{
 const {engine}=fixture();await engine.remember('moment',{id:'shared',author_id:'other',text:'同行的记录',version:1});await engine.remember('moment',{id:'own',author_id:'me',text:'自己的记录',version:1});assert.deepEqual((await engine.list('moment',{owned:true})).map(item=>item.id),['own']);assert.equal((await engine.list('moment')).length,2);
});

test('late shared timeline reads stay revoked until a freshly authorized Journey explicitly resets access',async()=>{
 const {engine}=fixture();const journey={id:'j',customer_id:'host',version:1};await engine.remember('journey',journey,{role:'editor'});await engine.invalidate('journey','j');const shared={id:'late',journey_id:'j',author_id:'host',text:'迟到同行正文',version:1};await engine.remember('moment',shared);await engine.cache('/journeys/j/moments',{items:[shared]});assert.doesNotMatch(JSON.stringify(await engine.list('moment')),/迟到同行正文/);assert.doesNotMatch(JSON.stringify(await engine.cached('/journeys/j/moments')),/迟到同行正文/);
 await engine.authorizeJourney(journey,'viewer');await engine.remember('moment',shared);assert.equal((await engine.get('moment','late')).text,'迟到同行正文');assert.equal((await engine.get('journey','j'))._journey_role,'viewer');
});

test('a response started before revocation cannot refill shared text after explicit reauthorization',async()=>{
 const f=fixture(),journey={id:'j',customer_id:'host',version:1};await f.engine.remember('journey',journey,{role:'editor'});let release,started;const began=new Promise(resolve=>started=resolve);
 initJourneyOffline({state:{me:{customer:{id:'me'}}},offlineStore:f.store,api:async()=>{started();return new Promise(resolve=>release=resolve);}});
 const reading=offlineRequest('/moments/late');await began;await f.engine.invalidate('journey','j');await f.engine.authorizeJourney(journey,'viewer');release({item:{id:'late',journey_id:'j',author_id:'host',text:'撤权前在途正文',version:1}});await assert.rejects(()=>reading,error=>error.code==='STALE_READ');assert.deepEqual(await f.engine.list('moment'),[]);
});

test('reauthorization never clears the authors invalid personal recovery record',async()=>{
 const {engine}=fixture(),journey={id:'j',customer_id:'host',version:1};await engine.remember('journey',journey,{role:'editor'});await engine.remember('moment',{id:'own',journey_id:'j',author_id:'me',text:'原文',version:1});await engine.save({kind:'moment',id:'own',payload:{text:'本人未提交',version:1}});await engine.invalidate('moment','own');await engine.remember('moment',{id:'own-deleted',journey_id:'j',author_id:'me',text:'已经删除的本人原文',version:1});await engine.invalidate('moment','own-deleted');await engine.invalidate('journey','j');await engine.authorizeJourney(journey,'editor');assert.equal((await engine.get('moment','own'))._local_status,'invalid');assert.equal((await engine.get('moment','own'))._unsent_archive.changes.text,'本人未提交');assert.equal((await engine.get('moment','own-deleted'))._local_status,'invalid');
});

test('saving a conflicted shared Moment as a new copy defaults the copy to private',async()=>{
 const f=fixture();await f.engine.remember('moment',{id:'own',journey_id:'j',author_id:'me',text:'原文',visibility:'members',version:1});await f.engine.save({kind:'moment',id:'own',payload:{text:'本机版本',visibility:'members',version:1}});
 const engine=createOfflineEngine({store:f.store,getOwner:()=> 'me',isOnline:()=>true,api:async path=>{if(path==='/me')return {customer:{id:'me'}};if(path==='/journeys/sync')throw Object.assign(new Error('版本冲突'),{status:409});return {item:{id:'own',journey_id:'j',author_id:'me',text:'云端版本',visibility:'members',version:2}};}});await engine.flush();const copy=await engine.resolveConflict('moment','own','copy');assert.equal(copy.visibility,'private');
});

test('a foreground synchronization rechecks cached shared Journey access before processing the queue',async()=>{
 const f=fixture();await f.engine.remember('journey',{id:'j',customer_id:'host',version:1},{role:'editor'});await f.engine.remember('moment',{id:'shared',journey_id:'j',author_id:'host',text:'已撤权',version:1});const calls=[];
 const engine=createOfflineEngine({store:f.store,getOwner:()=> 'me',isOnline:()=>true,api:async path=>{calls.push(path);if(path==='/me')return {customer:{id:'me'}};throw Object.assign(new Error('已撤权'),{status:404});}});await engine.flush();assert.deepEqual(calls,['/me','/journeys/j']);assert.equal((await engine.get('moment','shared'))._local_status,'invalid');
});

test('a revoked shared Journey does not make unrelated personal cached records unreadable offline',async()=>{
 const f=fixture(),mine={id:'mine',author_id:'me',text:'本人的离线记录',version:1};await f.engine.remember('moment',mine);await f.engine.cache('/moments/mine',{item:mine,_read_epoch:0});await f.engine.remember('journey',{id:'shared-j',customer_id:'host',version:1},{role:'editor'});await f.engine.invalidate('journey','shared-j');
 const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator');Object.defineProperty(globalThis,'navigator',{value:{onLine:false},configurable:true});try{initJourneyOffline({state:{me:{customer:{id:'me'}}},offlineStore:f.store,api:async()=>{throw new Error('must remain offline');}});assert.equal((await offlineRequest('/moments/mine')).item.text,'本人的离线记录');}finally{if(previous)Object.defineProperty(globalThis,'navigator',previous);else delete globalThis.navigator;}
});

test('collaboration writes are online, owner-scoped and retain an idempotency key for explicit retry',async()=>{
 assert.equal(typeof collaboration.createCollaborationClient,'function');let owner='me',online=true,attempts=0;const calls=[];
 const client=collaboration.createCollaborationClient({getOwner:()=>owner,isOnline:()=>online,api:async(path,method,body,key)=>{calls.push({path,method,body,key});if(++attempts===1)throw new Error('network');return {item:{id:'invite'}};}});
 await assert.rejects(()=>client.send('/journeys/j/invitations','POST',{target_id:'known'},'invite:j'),/network/);await client.send('/journeys/j/invitations','POST',{target_id:'known'},'invite:j');assert.equal(calls[0].key,calls[1].key);
 online=false;await assert.rejects(()=>client.send('/journeys/j/invitations','POST',{target_id:'known'},'invite:j'),/联网/);assert.equal(calls.length,2);
 online=true;let release;const late=collaboration.createCollaborationClient({getOwner:()=>owner,isOnline:()=>true,api:async()=>new Promise(resolve=>release=resolve)}).send('/journey-invitations','GET');owner='elsewhere';release({items:[{secret:'old'}]});await assert.rejects(()=>late,/账号/);
});

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function uiContext(api,owner='me'){const c={api,esc,state:{me:{customer:{id:owner}}},toast(){},dialog(title,body){c.modal={title,body};},render:async()=>{}};return c;}
test('targeted invitation detail offers explicit acceptance only to its target and escapes server text',async()=>{
 assert.equal(typeof collaboration.initJourneyCollaboration,'function');const item={id:'inv',journey_id:'j',inviter_id:'host',target_customer_id:'me',role:'editor',status:'pending',version:2,journey_title:'<img src=x>',inviter_name:'同行',expires_at:'2026-12-01T00:00:00Z'};
 collaboration.initJourneyCollaboration(uiContext(async()=>({item})));let html=await collaboration.collaborationPage('journey-invite',['journey-invite','inv']);assert.match(html,/jx-invite-accept/);assert.match(html,/jx-invite-decline/);assert.match(html,/&lt;img src=x&gt;/);assert.doesNotMatch(html,/jx-invite-revoke/);
 collaboration.initJourneyCollaboration(uiContext(async()=>({item}),'host'));html=await collaboration.collaborationPage('journey-invite',['journey-invite','inv']);assert.doesNotMatch(html,/jx-invite-accept/);assert.match(html,/jx-invite-revoke/);
});
test('members panel explains roles and offers container management only to its owner',async()=>{
 const api=async path=>path.endsWith('/companions')?{items:[]}:path.includes('/members')?{items:[{id:'m',customer_id:'me',display_name:'我',role:'viewer',version:1},{id:'host-m',customer_id:'host',display_name:'创建者',role:'owner',version:1}],self_role:'viewer',owner_id:'host'}:{item:{id:'j',title:'共同旅程'}};
 const C=uiContext(api);collaboration.initJourneyCollaboration(C);await collaboration.collaborationAction({dataset:{action:'jx-members',id:'j'}});assert.match(C.modal.body,/查看者/);assert.match(C.modal.body,/jx-journey-leave/);assert.doesNotMatch(C.modal.body,/jx-invite-form|jx-member-remove|jx-member-role-form/);
});
test('invitation inbox exposes a private known account number without a stranger lookup form',async()=>{
 collaboration.initJourneyCollaboration(uiContext(async()=>({items:[],next_cursor:null})));const html=await collaboration.collaborationPage('journey-invites',['journey-invites']);assert.match(html,/jx-account-id/);assert.match(html,/我的账号编号/);assert.doesNotMatch(html,/推荐同行|陌生人|name="search"/);
});

test('a cached shared Moment cannot open a delete confirmation through the readers account projection',async()=>{
 const C=uiContext(async()=>({item:{id:'other',customer_id:'me',author_id:'host',text:'别人的原文',version:1}}));C.offline=false;let message='';C.toast=value=>message=value;journeysUi.initJourneys(C);await journeysUi.journeyAction({dataset:{action:'jx-delete-moment',id:'other'}});assert.equal(C.modal,undefined);assert.match(message,/自己/);
});

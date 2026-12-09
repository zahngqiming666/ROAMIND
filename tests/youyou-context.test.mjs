import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';

const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const files={context:source('android/client/youyou-context.js'),drafts:source('android/client/youyou-drafts.js'),protocol:source('android/client/youyou-protocol.js'),itinerary:source('mobile-review/itinerary-model.js')};
const plain=value=>JSON.parse(JSON.stringify(value));
const inRealm=(app,value)=>vm.runInContext('('+JSON.stringify(value)+')',app.ctx);
const book=()=>({id:'book-a',trip:'trip-a',kind:'plan',title:'昆明慢行',startDate:'2026-12-12',destinations:['昆明'],routes:[],services:[],pages:[{id:'page-a',title:'湖边',text:'原手账页短文',date:'2026-12-12',place:'翠湖',momentId:'moment-a'}],itinerary:{days:[{id:'day-a',title:'慢慢走'}],entries:[{id:'entry-a',dayId:'day-a',kind:'activity',refId:'',title:'去翠湖',time:'09:00',place:'翠湖',note:'慢慢走',leg:''}]}});
const moment=(patch={})=>({id:'moment-a',bookId:'book-a',trip:'trip-a',authorName:'我',body:'湖边的风很轻。',title:'湖边',local_date:'2026-12-12',place:'翠湖',capturedAt:1797033600000,visibility:'private',...patch});
const localSlot=(patch={})=>({slot_id:'slot-a',slot_type:'local_service',title:'附近午餐',reason:'顺路吃顿热饭',keywords:['餐厅','午餐'],category_tag:'餐饮',geo_anchor:{city:'昆明',poi_hint:'翠湖'},trigger_timing:'before_meal',external_provider_payload:null,...patch});
function boot({map=new Map(),books=[book()],rows=[moment()],owner='owner-a'}={}){
 const profile={owner,signed:true,demo:false,demoSigned:false,preview:false,base:'https://local.example',name:'本人'},bookMap=new Map(books.map(b=>[b.id,plain(b)])),calls={snapshot:[],reads:[],writes:[]};
 const localKey='local-moments.'+owner;if(!map.has(localKey))map.set(localKey,JSON.stringify({moments:rows}));let writeError=false,readError=false;
 const localStorage={getItem(key){calls.reads.push(key);if(readError)throw Error('synthetic read failure');return map.get(key)??null;},setItem(key,value){if(writeError)throw Error('synthetic quota failure');calls.writes.push(key);map.set(key,String(value));},removeItem(key){if(writeError)throw Error('synthetic storage failure');calls.writes.push(key);map.delete(key);}};
 const ctx={console,Date,Intl,TextEncoder,TextDecoder,crypto:webcrypto,localStorage,localKey,store:{moments:rows},RoamindAccount:{authenticated:true},Client:{origin:profile.base,profile:()=>profile},location:{origin:'https://local.example'},dispatchEvent(){},CustomEvent:class{constructor(type,init){this.type=type;Object.assign(this,init)}}};ctx.window=ctx;vm.createContext(ctx);
 // Same lazy dependency order as staged modules; no browser/model/vendor calls.
 vm.runInContext(files.context,ctx);vm.runInContext(files.protocol,ctx);vm.runInContext(files.itinerary,ctx);vm.runInContext(files.drafts,ctx);
 ctx.JourneyBooks={get(){throw Error('mutable get must not be used')},list(){throw Error('whole library must not be read')},actionSnapshot(id){calls.snapshot.push(id);const b=bookMap.get(id);return b?{book:plain(b),version:JSON.stringify(b)}:null;},commitAction(){throw Error('context must never commit')},actionReceipt:()=>null};
 const api=ctx.YouyouContext;return {ctx,api,map,calls,bookMap,profile,owner:()=>api.currentOwner(),rows:value=>{ctx.store.moments=value;map.set(ctx.localKey,JSON.stringify({moments:value}));},failWrites:value=>writeError=value,failReads:value=>readError=value,tagKey:()=>[...map.keys()].find(k=>k.startsWith('roamind.youyou.local.v1.dismissed.')),historyKey:()=>[...map.keys()].find(k=>k.startsWith('roamind.youyou.local.v1.history.'))};
}
async function record(app,{session='session-a',turn='turn-a',text='整理后的片刻',declined=false}={}){
 const scope=await app.ctx.YouyouDrafts.capture({session,turnId:turn,bookId:'book-a',momentIds:['moment-a']});
 const result=await app.ctx.YouyouDrafts.prepare({draft_id:'draft-a',draft_type:'journal_entry',summary_title:'模型标题',diff_preview:['模型预览'],payload:{operation:'append',journal_id:'book-a',entry:{title:'湖边',text,place:'翠湖',date:'2026-12-12',moment_ids:['moment-a']}}},scope);
 return declined?app.ctx.YouyouDrafts.decline(result):result;
}
const conversation=(patch={})=>({id:'session-a',bookId:'book-a',includeMoments:true,messages:[{id:'message-a',role:'user',text:'下一站去哪儿？',status:'complete'}],...patch});
const code=(expected)=>error=>error?.code===expected;

test('history retains offline-example and image-count metadata without retaining image bytes',async()=>{
 const app=boot();await app.api.saveConversation(conversation({messages:[{role:'assistant',text:'离线安排参考',status:'complete',demo:true},{role:'user',text:'帮我看看图片',status:'complete',imageCount:2,images:['data:image/png;base64,QUJD']},{role:'assistant',text:'可以先整理成草稿。',status:'complete',protocol:'youyou-v1',hadImages:true}]}),{owner:app.owner()});
 const stored=(await app.api.loadConversations())[0];assert.equal(stored.messages[0].demo,true);assert.equal(stored.messages[1].imageCount,2);assert.equal(stored.messages[2].hadImages,true);assert.ok(!app.map.get(app.historyKey()).includes('data:image'));
 const sent=app.api.build({messages:stored.messages}).history;assert.equal(sent.length,2);assert.ok(sent.every(row=>!row.text.includes('离线安排参考')));
});

test('dismissed tags persist across restart and remain isolated by owner',()=>{
 const app=boot(),ownerA=app.owner();assert.deepEqual(plain(app.api.getTags()),[]);app.api.dismiss(' 餐饮 ');app.api.dismiss('Ｔｒａｎｓｐｏｒｔ');app.api.dismiss('transport');assert.deepEqual(plain(app.api.getTags()),['餐饮','transport']);
 const restarted=boot({map:app.map});assert.deepEqual(plain(restarted.api.getTags()),['餐饮','transport']);restarted.profile.owner='owner-b';assert.deepEqual(plain(restarted.api.getTags()),[]);restarted.api.dismiss('旅拍');assert.throws(()=>restarted.api.clearDismissed({owner:ownerA}),code('OWNER_CHANGED'));restarted.profile.owner='owner-a';restarted.api.clearDismissed();assert.deepEqual(plain(restarted.api.getTags()),[]);restarted.profile.owner='owner-b';assert.deepEqual(plain(restarted.api.getTags()),['旅拍']);
});

test('tag failures are explicit and do not overwrite existing state',()=>{
 const app=boot();app.api.dismiss('餐饮');const key=app.tagKey(),before=app.map.get(key);app.failWrites(true);assert.throws(()=>app.api.dismiss('旅拍'),code('STORAGE_FAILED'));assert.equal(app.map.get(key),before);assert.throws(()=>app.api.clearDismissed(),code('STORAGE_FAILED'));app.failWrites(false);
 app.map.set(key,'{broken');assert.throws(()=>app.api.getTags(),code('DISMISSED_INVALID'));assert.throws(()=>app.api.build({}),code('DISMISSED_INVALID'));app.api.clearDismissed();assert.deepEqual(plain(app.api.getTags()),[]);
 for(let i=0;i<128;i++)app.api.dismiss('category-'+i);assert.throws(()=>app.api.dismiss('one-more'),code('DISMISSED_LIMIT'));assert.throws(()=>app.api.dismiss('x'.repeat(33)),code('INVALID_TAG'));app.failReads(true);assert.throws(()=>app.api.getTags(),code('STORAGE_READ_FAILED'));
});

test('slot filtering always reads current tags and preserves explicit-need and agency gates',()=>{
 const app=boot(),slot=localSlot(),filter=(slots,options)=>app.api.filterSlots(inRealm(app,slots),options);assert.deepEqual(plain(filter([slot],{request_text:'去昆明走走。'})),[]);assert.equal(filter([slot],{request_text:'请推荐翠湖附近午餐。'}).length,1);app.api.dismiss('餐饮');assert.deepEqual(plain(filter([slot],{request_text:'请推荐午餐。',dismissed_tags:[]})),[]);app.api.clearDismissed();assert.equal(filter([slot],{request_text:'请推荐午餐。'}).length,1);
 const agency={...slot,slot_type:'agency_package',category_tag:'旅行社',keywords:['包车'],agency_trigger_meta:{estimated_overlap_score:.74,detected_pain_points:['带老人跨城换乘太累'],saved_effort_pitch:'统一安排接驳，减少换乘折腾。'}};
 assert.equal(filter([agency],{request_text:'带老人跨城多次换乘太累，请找包车。'}).length,0);agency.agency_trigger_meta.estimated_overlap_score=.9;assert.equal(filter([agency],{request_text:'只是一个人随便逛。'}).length,0);assert.equal(filter([agency],{request_text:'带老人跨城多次换乘太累，需要包车，请帮我协调接驳。'}).length,1);
});

test('default context and unauthorized selection never enumerate or read local sources',()=>{
 const app=boot();app.calls.reads=[];app.api.build({messages:[]});app.api.build({bookId:'book-a',momentIds:['moment-a'],memoryAllowed:false});assert.deepEqual(app.calls.snapshot,[]);assert.ok(app.calls.reads.every(k=>!k.startsWith('local-moments')));
 const empty=app.api.selection({bookId:'book-a',includeMoments:true});assert.equal(empty.bookId,'');assert.equal(empty.momentIds.length,0);const allowed=app.api.build({bookId:'book-a',memoryAllowed:true});assert.equal(allowed.conversation_context.active_plan.id,'book-a');assert.deepEqual(app.calls.snapshot,['book-a']);
});

test('selection limits authorization to eight own matching moments, excluding shared and foreign caches',()=>{
 const rows=Array.from({length:10},(_,i)=>moment({id:'own-'+i,capturedAt:100+i}));rows.push(moment({id:'foreign',author_id:'owner-b'}),moment({id:'shared',journey_id:'shared-journey',authorName:''}),moment({id:'other-book',bookId:'book-b'}),moment({id:'deleted',_local_deleted:true}),moment({id:'unassigned',bookId:'',trip:''}));
 const app=boot({rows}),selection=app.api.selection({bookId:'book-a',includeMoments:true,explicitSelection:true});assert.equal(selection.totalMoments,10);assert.equal(selection.truncated,true);assert.deepEqual(plain(selection.momentIds),['own-9','own-8','own-7','own-6','own-5','own-4','own-3','own-2']);
 const request=app.api.build({bookId:selection.bookId,momentIds:selection.momentIds,explicitSelection:true});assert.deepEqual(plain(request.conversation_context.selected_moment_ids),plain(selection.momentIds));assert.deepEqual(plain(request.conversation_context.authorized_moments.map(m=>m.id)),plain(selection.momentIds));
});

test('build rereads authoritative snapshots after capture and fails on a changed moment selection',async()=>{
 const app=boot(),chosen=app.api.selection({bookId:'book-a',includeMoments:true,explicitSelection:true});await app.ctx.YouyouDrafts.capture({session:'session-a',turnId:'turn-a',bookId:chosen.bookId,momentIds:chosen.momentIds});app.bookMap.get('book-a').title='确认后读取的新标题';
 assert.equal(app.api.build({bookId:chosen.bookId,momentIds:chosen.momentIds,explicitSelection:true}).conversation_context.active_plan.title,'确认后读取的新标题');app.rows([moment({author_id:'owner-b'})]);assert.throws(()=>app.api.build({bookId:chosen.bookId,momentIds:chosen.momentIds,explicitSelection:true}),code('MOMENT_UNAVAILABLE'));
 app.rows([moment(),moment()]);assert.throws(()=>app.api.build({bookId:'book-a',momentIds:['moment-a'],explicitSelection:true}),code('MOMENT_UNAVAILABLE'));
});

test('independently selected own moments work without an automatically selected book',()=>{
 const app=boot(),result=app.api.build({momentIds:['moment-a'],explicitSelection:true});assert.equal(result.conversation_context.selected_book_id,'');assert.equal(result.conversation_context.authorized_moments[0].book_id,undefined);assert.deepEqual(app.calls.snapshot,[]);
 assert.throws(()=>app.api.build({momentIds:Array(9).fill('moment-a'),explicitSelection:true}),code('INVALID_SELECTION'));app.rows([moment({bookId:'book-b'})]);assert.throws(()=>app.api.build({bookId:'book-a',momentIds:['moment-a'],explicitSelection:true}),code('MOMENT_UNAVAILABLE'));
});

test('plan, journal and moment summaries are bounded and explicitly marked incomplete',()=>{
 const b=book();b.itinerary.days=Array.from({length:20},(_,i)=>({id:'day-'+i,title:'当天安排'}));b.itinerary.entries=Array.from({length:40},(_,i)=>({id:'entry-'+i,dayId:'day-'+(i%20),kind:'activity',refId:'',title:'标题'.repeat(100),time:'09:00',place:'昆明',note:'备注'.repeat(150),leg:''}));b.pages=Array.from({length:12},(_,i)=>({id:'page-'+i,title:'旧页',text:'长文'.repeat(200),momentId:'moment-a',date:'2026-12-12'}));
 const app=boot({books:[b],rows:[moment({body:'原文'.repeat(200)})]}),wire=app.api.build({bookId:'book-a',momentIds:['moment-a'],explicitSelection:true}).conversation_context;
 assert.equal(wire.active_plan.day_count,20);assert.equal(wire.active_plan.entry_count,40);assert.ok(wire.active_plan.itinerary.days.length<=16&&wire.active_plan.itinerary.entries.length<=32);assert.equal(wire.active_plan.complete,false);assert.equal(wire.active_plan_incomplete,true);
 assert.equal(wire.active_journal.page_count,12);assert.equal(wire.active_journal.pages.length,8);assert.equal(wire.active_journal.complete,false);assert.equal(wire.authorized_moments[0].text.length,240);assert.equal(wire.authorized_moments[0].complete,false);assert.equal(wire.context_incomplete,true);assert.ok(JSON.stringify(wire).length<=24000);
 // JSON escapes count towards the global wire budget, not only field lengths.
 const large=book();large.itinerary.days=Array.from({length:16},(_,i)=>({id:'day-'+i,title:'"'.repeat(80)}));large.itinerary.entries=Array.from({length:32},(_,i)=>({id:'entry-'+i,dayId:'day-'+(i%16),kind:'activity',refId:'',title:'"'.repeat(120),time:'09:00',place:'"'.repeat(100),note:'"'.repeat(160),leg:''}));app.bookMap.set('book-a',large);
 const bounded=app.api.build({bookId:'book-a',momentIds:['moment-a'],explicitSelection:true}).conversation_context;assert.equal(bounded.active_plan,undefined);assert.equal(bounded.active_plan_incomplete,true);assert.equal(bounded.context_incomplete,true);assert.deepEqual(plain(bounded.selected_moment_ids),['moment-a']);assert.equal(bounded.authorized_moments.length,1);assert.ok(JSON.stringify(bounded).length<=24000);
});

test('legacy foreign-source journal pages are excluded while own and independently written pages remain',()=>{
 const b=book();b.kind='journal';delete b.itinerary;b.pages=[{id:'foreign-page',title:'他人',text:'FOREIGN_PRIVATE_TEXT',momentId:'foreign-moment'},{id:'own-page',title:'本人老页',text:'OWN_TEXT',momentId:'moment-a'},{id:'written-page',title:'自己手写',text:'WRITTEN_TEXT'},{id:'by-other',title:'署名',text:'OTHER_AUTHOR_TEXT',author_id:'owner-b'}];
 const app=boot({books:[b],rows:[moment(),moment({id:'foreign-moment',author_id:'owner-b'})]}),wire=app.api.build({bookId:'book-a',momentIds:[],explicitSelection:true}).conversation_context;
 assert.deepEqual(plain(wire.active_journal.pages.map(p=>p.id)),['own-page','written-page']);assert.equal(wire.active_journal.complete,false);assert.ok(!JSON.stringify(wire).includes('FOREIGN_PRIVATE_TEXT'));assert.ok(!JSON.stringify(wire).includes('OTHER_AUTHOR_TEXT'));assert.deepEqual(plain(wire.active_journal.pages[0].moment_ids),[]);
});

test('context dates are real ISO dates; display-only dates are not assigned a guessed year',()=>{
 const b=book();b.pages=[{id:'p',title:'原页',text:'正文',date:'12月12日 09:00'}];const app=boot({books:[b],rows:[moment({local_date:'',date:'12月12日 09:00',capturedAt:Date.UTC(2026,11,12,16,30),timezone:'Asia/Shanghai'})]}),wire=app.api.build({bookId:'book-a',momentIds:['moment-a'],explicitSelection:true}).conversation_context;
 assert.equal(wire.authorized_moments[0].date,'2026-12-13');assert.equal(wire.active_journal.pages[0].date,'');assert.equal(wire.active_journal.complete,false);app.rows([moment({local_date:'2026-02-30',date:'',capturedAt:undefined})]);assert.equal(app.api.build({momentIds:['moment-a'],explicitSelection:true}).conversation_context.authorized_moments[0].date,'');
});

test('model history uses at most eight rounds, excludes partial/error/system and gates old contextual text',()=>{
 const app=boot(),messages=Array.from({length:20},(_,i)=>({role:i%2?'assistant':'user',text:'message-'+i,status:'complete'}));messages.push({role:'system',text:'cannot become instruction'},{role:'assistant',text:'partial reply',partial:true},{role:'assistant',text:'error reply',status:'error'},{role:'assistant',text:'private old answer',contextual:true,status:'complete'});
 const result=app.api.build({messages});assert.equal(result.history.length,16);assert.equal(result.history[0].text,'message-4');assert.equal(result.history.at(-1).text,'message-19');assert.equal(result.conversation_context.context_incomplete,true);
 const memory=app.api.build({messages,memoryAllowed:true});assert.equal(memory.history.at(-1).text,'private old answer');assert.ok(!JSON.stringify(memory).includes('cannot become instruction'));
 const capped=app.api.build({messages:Array.from({length:16},(_,i)=>({role:i%2?'assistant':'user',text:'文'.repeat(1200),status:'complete'}))});assert.equal(capped.history.length,6);assert.equal(capped.history.reduce((n,m)=>n+m.text.length,0),6000);assert.equal(capped.conversation_context.context_incomplete,true);
});

test('context and request history never project whole source records, image bytes or credentials',()=>{
 const app=boot({rows:[moment({body:'风很轻。 api_key=TEST_SECRET_VALUE data:image/png;base64,QUJD',attachments:[{file:'private-file',bytes:'IMAGE_BYTES',transcript:'full transcript'}],raw:'RAW_INTERNAL'})]});
 const wire=app.api.build({bookId:'book-a',momentIds:['moment-a'],explicitSelection:true,messages:[{role:'user',text:'sk-synthetic_test_only_0123456789',apiKey:'OTHER_SECRET',images:['IMAGE_BYTES']}]});const text=JSON.stringify(wire);
 for(const secret of ['TEST_SECRET_VALUE','data:image','private-file','IMAGE_BYTES','RAW_INTERNAL','OTHER_SECRET','sk-synthetic_test_only_0123456789'])assert.ok(!text.includes(secret),secret);assert.equal(wire.conversation_context.authorized_moments[0].complete,false);
});

test('UI history restarts with intact verified draft records and no duplicate action payload',async()=>{
 const app=boot(),draft=await record(app),before=plain(draft),saved=await app.api.saveConversation(conversation({messages:[{role:'assistant',text:'请确认后再写入。',status:'complete',protocol:'youyou-v1',prompt:'文'.repeat(2000),turnId:'turn-a',payload:{intent:'write_journal',action_draft:{payload:{apiKey:'NEVER_STORE'}},card_slots:[localSlot()]},draftRecord:draft}]}),{owner:app.owner()});
 assert.deepEqual(plain(saved.messages[0].draftRecord),before);assert.equal(saved.messages[0].payload.action_draft,null);assert.ok(!app.map.get(app.historyKey()).includes('NEVER_STORE'));
 const restart=boot({map:app.map}),loaded=await restart.api.loadConversations();assert.deepEqual(plain(loaded[0].messages[0].draftRecord),before);assert.equal(loaded[0].messages[0].protocol,'youyou-v1');assert.equal(loaded[0].messages[0].prompt.length,2000);assert.equal(loaded[0].bookId,'book-a');assert.equal(loaded[0].includeMoments,true);restart.ctx.YouyouDrafts.setContext({session:'session-a'});assert.equal((await restart.ctx.YouyouDrafts.status(loaded[0].messages[0].draftRecord)).status,'pending');
});

test('declined records remain declined after history roundtrip without modifying integrity',async()=>{
 const app=boot(),draft=await record(app,{declined:true});await app.api.saveConversation(conversation({messages:[{role:'assistant',text:'暂不采纳。',draftRecord:draft}]}),{owner:app.owner()});const restart=boot({map:app.map}),loaded=await restart.api.loadConversations();assert.equal(loaded[0].messages[0].draftRecord.declined,true);assert.equal(loaded[0].messages[0].draftRecord.integrity,draft.integrity);restart.ctx.YouyouDrafts.setContext({session:'session-a'});assert.equal((await restart.ctx.YouyouDrafts.status(loaded[0].messages[0].draftRecord)).status,'declined');
});

test('history strips raw/media/secret fields and unsafe slot text while retaining safe slots',async()=>{
 const app=boot(),key='sk-synthetic_test_only_0123456789',image='data:image/png;base64,QUJD';await app.api.saveConversation(conversation({apiKey:key,images:[image],messages:[{role:'user',text:'请看看 '+key+' '+image,prompt:'api_key=TEST_SECRET',raw:'RAW_PROTOCOL',image_url:image,apiKey:key},{role:'assistant',text:'普通回复\n---JSON_PAYLOAD---\n'+JSON.stringify({intent:'chat',action_draft:null,card_slots:[]}),raw:'RAW_AGAIN',payload:{intent:'recommend_only',card_slots:[localSlot({title:key}),localSlot({slot_id:'unsafe-media',geo_anchor:{city:'昆明',poi_hint:image}}),localSlot({slot_id:'safe'})]}}]}),{owner:app.owner()});
 const raw=app.map.get(app.historyKey());for(const secret of [key,image,'TEST_SECRET','RAW_PROTOCOL','RAW_AGAIN','image_url','apiKey'])assert.ok(!raw.includes(secret),secret);const saved=(await app.api.loadConversations())[0];assert.equal(saved.messages[1].text,'普通回复');assert.ok(saved.messages[1].payload.card_slots.every(s=>s.title!==key));
});

test('tampered, foreign-scope and sensitive complete records fail without changing prior history',async()=>{
 const app=boot(),draft=await record(app);await app.api.saveConversation(conversation(),{owner:app.owner()});const key=app.historyKey(),before=app.map.get(key),tampered=plain(draft);tampered.payload.entries[0].text='篡改';
 await assert.rejects(app.api.saveConversation(conversation({messages:[{role:'assistant',text:'旧文',draftRecord:tampered}]}),{owner:app.owner()}),code('DRAFT_RECORD_TAMPERED'));assert.equal(app.map.get(key),before);
 await assert.rejects(app.api.saveConversation(conversation({id:'other-session',messages:[{role:'assistant',text:'旧文',draftRecord:draft}]}),{owner:app.owner()}),code('DRAFT_SCOPE_INVALID'));assert.equal(app.map.get(key),before);
 const sensitive=await record(app,{text:'api_key=TEST_RECORD_SECRET'});await assert.rejects(app.api.saveConversation(conversation({messages:[{role:'assistant',text:'旧文',draftRecord:sensitive}]}),{owner:app.owner()}),code('DRAFT_RECORD_SENSITIVE'));assert.equal(app.map.get(key),before);
});

test('async history writes require the captured owner and cannot spill into a switched account',async()=>{
 const app=boot(),owner=app.owner(),draft=await record(app);let first=true;app.ctx.crypto={randomUUID:()=>webcrypto.randomUUID(),subtle:{async digest(...args){const result=await webcrypto.subtle.digest(...args);if(first){first=false;app.profile.owner='owner-b';}return result;}}};
 await assert.rejects(app.api.saveConversation(conversation({messages:[{role:'assistant',text:'账号A',draftRecord:draft}]}),{owner}),code('OWNER_CHANGED'));assert.equal(app.historyKey(),undefined);assert.deepEqual(plain(await app.api.loadConversations()),[]);
 assert.throws(()=>app.api.saveConversation(conversation()),code('OWNER_REQUIRED'));app.profile.owner='owner-a';await app.api.saveConversation(conversation(),{owner});app.profile.owner='owner-b';assert.deepEqual(plain(await app.api.loadConversations()),[]);assert.throws(()=>app.api.deleteConversation('session-a',{owner}),code('OWNER_CHANGED'));
});

test('concurrent saves are serialized and delete removes only its own conversation',async()=>{
 const app=boot(),owner=app.owner();await Promise.all([app.api.saveConversation(conversation({id:'chat-1'}),{owner}),app.api.saveConversation(conversation({id:'chat-2'}),{owner})]);assert.equal((await app.api.loadConversations()).length,2);await app.api.deleteConversation('chat-1',{owner});assert.deepEqual(plain((await app.api.loadConversations()).map(c=>c.id)),['chat-2']);
});

test('read, quota and corrupt storage failures are explicit and leave the previous bytes untouched',async()=>{
 const app=boot(),owner=app.owner();await app.api.saveConversation(conversation(),{owner});const key=app.historyKey(),before=app.map.get(key);app.failWrites(true);await assert.rejects(app.api.saveConversation(conversation({id:'new'}),{owner}),code('STORAGE_FAILED'));await assert.rejects(app.api.deleteConversation('session-a',{owner}),code('STORAGE_FAILED'));assert.equal(app.map.get(key),before);app.failWrites(false);
 app.failReads(true);await assert.rejects(app.api.loadConversations(),code('STORAGE_READ_FAILED'));app.failReads(false);app.map.set(key,'{bad');await assert.rejects(app.api.loadConversations(),code('HISTORY_INVALID'));await assert.rejects(app.api.saveConversation(conversation(),{owner}),code('HISTORY_INVALID'));assert.equal(app.map.get(key),'{bad');
});

test('retention bounds conversations/messages and flags shortened UI history',async()=>{
 const app=boot(),owner=app.owner();for(let i=0;i<22;i++)await app.api.saveConversation(conversation({id:'chat-'+i,messages:Array.from({length:45},(_,j)=>({role:j%2?'assistant':'user',text:'短消息 '+j}))}),{owner});const rows=await app.api.loadConversations();assert.equal(rows.length,20);assert.ok(rows.every(row=>row.messages.length===40&&row.truncated));assert.ok(!rows.some(row=>row.id==='chat-0'||row.id==='chat-1'));assert.ok(app.map.get(app.historyKey()).length<=app.api.LIMITS.storage);
 const big=await app.api.saveConversation(conversation({id:'large',messages:Array.from({length:40},(_,j)=>({role:j%2?'assistant':'user',text:'文字'.repeat(2500)}))}),{owner});assert.ok(big.messages.every(m=>m.text.length<=4000&&m.truncated));assert.ok(JSON.stringify(big).length<=app.api.LIMITS.conversation);assert.ok(app.map.get(app.historyKey()).length<=app.api.LIMITS.storage);
});

test('loading history never changes the active draft session or performs a book write',async()=>{
 const app=boot(),draft=await record(app);await app.api.saveConversation(conversation({messages:[{role:'assistant',text:'等待确认',draftRecord:draft}]}),{owner:app.owner()});app.ctx.YouyouDrafts.setContext({session:'different-session'});let calls=0;const setter=app.ctx.YouyouDrafts.setContext;app.ctx.YouyouDrafts.setContext=(...args)=>{calls++;return setter(...args)};const rows=await app.api.loadConversations();assert.equal(calls,0);assert.equal((await app.ctx.YouyouDrafts.status(rows[0].messages[0].draftRecord)).code,'SESSION_CHANGED');
});

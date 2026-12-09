import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';

// This suite executes the production book store, schema, geometry and adapter.
// The only substitutes are WebView identity and browser localStorage; there is
// no vendor transport and no alternative in-test persistence implementation.
const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sources={adapter:source('android/client/youyou-drafts.js'),design:source('miniprogram/utils/journal-design.js'),itinerary:source('mobile-review/itinerary-model.js'),studio:source('mobile-review/journal-studio.js'),journal:source('mobile-review/moment-journal.js'),book:source('mobile-review/book.js')};
const BOOK='roamind.journal-studio.v1.',RECEIPT='roamind.youyou.receipt.v1.',WAL='roamind.youyou.book-transaction.v1',LOCAL='roamind.client.test.v1';
const plain=value=>JSON.parse(JSON.stringify(value));
const schedule=()=>({days:[{id:'d1',title:'湖边散步'},{id:'d2',title:'古城慢行'}],entries:[{id:'walk',dayId:'d1',kind:'activity',refId:'',title:'去湖边散步',time:'09:00',place:'洱海',note:'穿好走的鞋',leg:''},{id:'stay',dayId:'d2',kind:'service',refId:'hotel-real',title:'既有住宿',time:'',place:'古城',note:'',leg:''}]});
const page=()=>({id:'page-old',title:'原来的书页',text:'原正文，不应被摘要覆盖。',layout:'cute',momentId:'m-photo',stickers:[{type:'heart',x:.2,y:.6,fields:{label:'原装饰'}}],notes:[{text:'原批注',x:.1,y:.8}],materials:[]});
const book=()=>({id:'trip-a',trip:'trip-a',kind:'plan',title:'大理慢行',startDate:'2026-12-12',destinations:['洱海','大理古城'],template:'lake',routes:[{id:'route-real',title:'实际收藏的路线',stops:['洱海','古城']}],services:[{id:'hotel-real',title:'用户已有关联的住宿',orderId:'order-keep'}],pages:[page()],itinerary:schedule(),visibility:'private',aiSummaries:{pre:{title:'旧行前摘要',items:['原来的一项'],tips:['原来的提示']},post:{title:'旧行后摘要',items:['原来的记忆'],quote:'原来的短句'}}});
const moments=()=>[
 {id:'m-photo',bookId:'trip-a',trip:'trip-a',type:'photo',title:'湖边',body:'这是我的原话。'.repeat(80),place:'洱海',capturedAt:1797055200000,createdAt:1797228000000,local_date:'2026-12-12',timezone:'Asia/Shanghai',file:'local-photo-file',visibility:'private',attachments:[{kind:'photo',file:'local-photo-file',mime:'image/jpeg',gps:{lat:25.7,lng:100.2},capturedAt:1797055200000}]},
 {id:'m-audio',bookId:'trip-a',trip:'trip-a',type:'audio',title:'风声',body:'听到这阵风，我又想多坐一会儿。',place:'洱海',capturedAt:1797055500000,file:'local-audio-file',visibility:'private',attachments:[{kind:'audio',file:'local-audio-file',mime:'audio/webm',transcript:'我们下次再来。'}]},
 {id:'m-text',bookId:'trip-a',trip:'trip-a',type:'text',body:'买了热乎的饵块。',place:'古城',capturedAt:1797141600000,visibility:'private'}
];
function seed({books=[book()],rows=moments()}={}){return new Map([[LOCAL,JSON.stringify({moments:rows})],...books.map(b=>[BOOK+b.id,JSON.stringify(b)])])}
function storage(map){
 const writes=[];let attempt=0,fault=null;
 const mutate=(method,key,value)=>{attempt++;writes.push({method,key,value});if(fault?.(attempt,method,key,value))throw Error('synthetic storage failure');if(method==='set')map.set(String(key),String(value));else map.delete(String(key))};
 return {map,writes,getItem:key=>map.has(key)?map.get(key):null,setItem:(key,value)=>mutate('set',key,value),removeItem:key=>mutate('remove',key),key:i=>[...map.keys()][i]??null,get length(){return map.size},reset(){writes.length=0;attempt=0;fault=null},failAt(n,{persistent=false}={}){attempt=0;fault=i=>persistent?i>=n:i===n},inject(fn){attempt=0;fault=fn}};
}
function boot(map=seed(),options={}){
 const localStorage=storage(map),profile={signed:true,owner:'owner-a',base:'https://account.example',demo:false,demoSigned:false,preview:false,...options.profile},events=[];
 let changed=0;
 const ctx={console,Intl,Date,TextEncoder,TextDecoder,crypto:webcrypto,structuredClone,localStorage,localKey:LOCAL,momentRecoveryBlocked:false,store:JSON.parse(map.get(LOCAL)||'{"moments":[]}'),RoamindAccount:{authenticated:true},location:{origin:'https://local.roamind.invalid'},addEventListener(){},dispatchEvent(event){events.push(event)},CustomEvent:class{constructor(type,init){this.type=type;Object.assign(this,init)}},clean:value=>String(value??''),toast(){}};
 ctx.window=ctx;vm.createContext(ctx);
 // Intentionally before Client, JourneyBooks and ItineraryModel, as staged.
 vm.runInContext(sources.adapter,ctx,{filename:'youyou-drafts.js'});
 assert.equal(typeof ctx.YouyouDrafts.capture,'function');
 ctx.Client={origin:profile.base,profile:()=>profile,changed(){changed++;if(options.changedThrows)throw Error('backup flag quota')}};
 ctx.RoamindBooks={list:()=>[]};
 for(const name of ['design','itinerary','studio','journal','book'])vm.runInContext(sources[name],ctx,{filename:name+'.js'});
 return {ctx,api:ctx.YouyouDrafts,books:ctx.JourneyBooks,storage:localStorage,profile,map,events,get changed(){return changed},read:id=>JSON.parse(map.get(BOOK+id)),scope:args=>ctx.YouyouDrafts.capture({session:'session-a',turnId:'turn-a',bookId:'trip-a',...args})};
}
const action=(draft_type,payload,draft_id='draft-a')=>({draft_id,draft_type,summary_title:'模型写的温和标题',diff_preview:['模型说没有重要变化'],payload});
const plan=()=>({title:'新的出发安排',startDate:'2026-12-14',destinations:['洱海'],itinerary:{days:[{id:'d1',title:'沿湖走走'}],entries:[{id:'walk',dayId:'d1',kind:'activity',title:'湖边慢慢走',time:'10:00',place:'洱海',note:'带水',leg:''},{id:'new',dayId:'d1',kind:'activity',title:'坐着看水',time:'11:00'}]}});
const entry=(extra={})=>({title:'风停在湖边',text:'整理后的短文，只是手账摘要。',place:'洱海',date:'2026-12-12',moment_ids:['m-photo','m-audio'],...extra});
const itineraryAction=(operation='update',extra={})=>action('itinerary_patch',{operation,...(operation==='create'?{}:{target_id:'trip-a'}),...(operation==='delete'?{}:{plan:plan()}),...extra});
const journalAction=(operation='create',extra={})=>action('journal_entry',{operation,...(operation==='create'?{}:{journal_id:'trip-a'}),...(operation==='replace_page'?{page_id:'page-old'}:{}),entry:entry(),...extra});
const summaryAction=side=>action(side+'_trip_summary',{target_id:'trip-a',summary:{title:'新的'+side+'摘要',items:['真实授权内容的提炼'],...(side==='pre'?{tips:['带水']}:{quote:'风留在了书里。'})}});
const expectCode=(promise,code)=>assert.rejects(promise,error=>error.code===code,code);
const disk=map=>[...map.entries()].sort(([a],[b])=>a.localeCompare(b));
const openSession=(app,session='session-a')=>app.api.setContext({session});

test('capture, prepare and decline write nothing; immutable preview is derived locally and stays compact',async()=>{
 const rows=moments();rows[0].body='原片刻长文。'.repeat(15000);rows[0].attachments[0].thumbnail='data:image/png;base64,'+'x'.repeat(200000);
 const app=boot(seed({rows})),before=disk(app.map),scope=await app.scope({momentIds:['m-photo','m-audio']}),a=journalAction(),record=await app.api.prepare(a,scope);
 assert.ok(Object.isFrozen(scope)&&Object.isFrozen(record)&&Object.isFrozen(record.payload.entries[0]));
 assert.equal(record.summary_title,'新建 1 页手账');assert.ok(!record.diff_preview.includes('模型说没有重要变化'));
 assert.ok(JSON.stringify(record).length<5000);assert.ok(!JSON.stringify(record).includes('base64'));assert.ok(!JSON.stringify(scope).includes('原片刻长文'));
 a.payload.entry.title='后来改的输入';assert.equal(record.payload.entries[0].title,'风停在湖边');
 assert.equal((await app.api.status(record)).status,'pending');const declined=await app.api.decline(record);
 assert.equal((await app.api.status(declined)).status,'declined');await expectCode(app.api.accept(record),'DECLINED');
 const reload=boot(app.map);openSession(reload);await expectCode(reload.api.accept(plain(declined)),'DECLINED');
 assert.deepEqual(disk(app.map),before);assert.equal(app.storage.writes.length,0);assert.equal(reload.storage.writes.length,0);
});

test('itinerary create/update/delete persist only on confirmation and derive concrete destructive diffs',async()=>{
 const app=boot(),original=plain(app.books.get('trip-a')),sourceBefore=app.map.get(LOCAL),scope=await app.scope();
 const update=await app.api.prepare(itineraryAction(),scope);assert.equal(app.storage.writes.length,0);
 assert.match(update.diff_preview.join('\n'),/行程日：新增 0、修改 1、删除 1；安排：新增 1、修改 1、删除 1/);
 assert.match(update.diff_preview.join('\n'),/删除行程日「古城慢行」/);assert.match(update.diff_preview.join('\n'),/删除安排「既有住宿」/);assert.match(update.diff_preview.join('\n'),/修改「去湖边散步」/);assert.ok(update.diff_preview.length<=8);
 const result=await app.api.accept(update),updated=app.read('trip-a');assert.equal(result.status,'applied');assert.equal(result.alreadyApplied,false);
 assert.equal(updated.title,plan().title);assert.deepEqual(updated.pages,original.pages);assert.deepEqual(updated.routes,original.routes);assert.deepEqual(updated.services,original.services);assert.deepEqual(updated.aiSummaries,original.aiSummaries);assert.equal(app.changed,1);
 assert.deepEqual(app.storage.writes.map(x=>x.key),[WAL,BOOK+'trip-a',RECEIPT+update.id,WAL]);
 app.storage.reset();const create=await app.api.prepare(itineraryAction('create'),await app.scope({bookId:'',turnId:'turn-create'}));assert.equal(app.storage.writes.length,0);
 const created=await app.api.accept(create),newBook=app.read(created.receipt.targetId);assert.equal(newBook.kind,'plan');assert.equal(newBook.visibility,'private');assert.deepEqual(newBook.pages,[]);assert.deepEqual(newBook.services,[]);
 app.storage.reset();const removal=await app.api.prepare(itineraryAction('delete'),await app.scope({turnId:'turn-delete'}));assert.match(removal.summary_title,/删除整本行程/);assert.match(removal.diff_preview.join('\n'),/1 页关联手账/);assert.equal(app.storage.writes.length,0);
 const removed=await app.api.accept(removal);assert.equal(removed.status,'applied');assert.equal(app.map.has(BOOK+'trip-a'),false);assert.equal(app.books.get('trip-a'),null);assert.ok(JSON.parse(app.map.get(BOOK+'deleted')).includes('trip-a'));assert.ok(app.map.has(RECEIPT+removal.id));assert.equal(app.map.get(LOCAL),sourceBefore);
 assert.deepEqual(app.storage.writes.map(x=>x.key),[WAL,BOOK+'trip-a',BOOK+'deleted',RECEIPT+removal.id,WAL]);
 const reload=boot(app.map);openSession(reload);assert.equal((await reload.api.accept(plain(removal))).alreadyApplied,true);assert.equal(reload.books.get('trip-a'),null);assert.equal(reload.storage.writes.length,0);
});

test('journal create supports 1–4 controlled pages, append and replace preserve unrelated data and raw sources',async()=>{
 const app=boot(),sourceBefore=app.map.get(LOCAL),rows=moments(),scope=await app.scope({momentIds:rows.map(m=>m.id)});
 const entries=[entry(),entry({title:'只有影像',moment_ids:['m-photo']}),entry({title:'只有声音',moment_ids:['m-audio']}),entry({title:'文字也值得留住',moment_ids:['m-text'],text:'文字整理。'})];
 const record=await app.api.prepare(action('journal_entry',{operation:'create',entries}),scope);assert.equal(app.storage.writes.length,0);
 const result=await app.api.accept(record),created=app.read(result.receipt.targetId);assert.equal(created.pages.length,4);assert.equal(new Set(created.pages.map(p=>p.id)).size,4);assert.equal(created.visibility,'private');assert.equal(created.kind,'journal');
 for(let i=0;i<4;i++){const p=created.pages[i];assert.equal(p.text,entries[i].text);assert.equal(p.compilationLayout.version,1);assert.deepEqual(p.stickers,[]);assert.deepEqual(p.notes,[]);assert.deepEqual(p.materials,[]);assert.ok(!('mediaPlacement' in p));}
 assert.deepEqual(created.pages[0].sourceMoment,rows[0]);assert.deepEqual(created.pages[0].audioSource,rows[1]);assert.equal(created.pages[0].createdAt,rows[0].capturedAt);assert.equal(created.pages[0].sourceMoment.body,rows[0].body);assert.equal(created.pages[0].audioSource.attachments[0].transcript,'我们下次再来。');
 const original=app.read('trip-a'),append=await app.api.prepare(journalAction('append'),await app.scope({momentIds:['m-photo','m-audio'],turnId:'turn-append'}));
 app.storage.reset();await app.api.accept(append);assert.equal(app.read('trip-a').pages.length,2);assert.deepEqual(app.read('trip-a').pages[0],original.pages[0]);assert.deepEqual(app.read('trip-a').itinerary,original.itinerary);
 const replace=await app.api.prepare(journalAction('replace_page'),await app.scope({momentIds:['m-photo','m-audio'],turnId:'turn-replace'}));assert.match(replace.diff_preview.join('\n'),/原排版、文字、贴纸和批注/);const other=app.read('trip-a').pages[1];
 await app.api.accept(replace);const edited=app.read('trip-a');assert.equal(edited.pages.length,2);assert.equal(edited.pages[0].id,'page-old');assert.equal(edited.pages[0].title,entry().title);assert.deepEqual(edited.pages[1],other);assert.equal(app.map.get(LOCAL),sourceBefore);
});

test('generated media/title/body/audio rectangles remain inside paper and disjoint',async()=>{
 const app=boot(),scope=await app.scope({momentIds:['m-photo','m-audio']}),entries=[entry(),entry({moment_ids:['m-photo']}),entry({moment_ids:['m-audio']}),entry({moment_ids:[]})];
 const rec=await app.api.prepare(action('journal_entry',{operation:'create',entries}),scope),res=await app.api.accept(rec),pages=app.read(res.receipt.targetId).pages,studio=app.ctx.JournalStudio;
 for(const p of pages){const has=!!p.visualFile,g=studio.compilationGeometry(p,has),media={x:g.media.x-g.media.w/2,y:g.media.y-g.media.h/2,w:g.media.w,h:g.media.h},rects=[g.title,g.body,...(has?[media]:[]),...(p.compilationLayout.audio?[g.audio]:[])];for(const r of rects)assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=studio.W&&r.y+r.h<=studio.H);for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,p.title+' content rectangles overlap');}}
});

test('pre/post summaries have independent fields and never replace plan or page content',async()=>{
 const app=boot(),before=app.read('trip-a');
 for(const side of ['pre','post']){const rec=await app.api.prepare(summaryAction(side),await app.scope({turnId:'turn-'+side,momentIds:['m-text']})),other=side==='pre'?'post':'pre',unchanged=app.read('trip-a').aiSummaries[other];app.storage.reset();assert.equal(app.storage.writes.length,0);await app.api.accept(rec);const current=app.read('trip-a');assert.deepEqual(current.aiSummaries[side],summaryAction(side).payload.summary);assert.deepEqual(current.aiSummaries[other],unchanged);assert.deepEqual(current.pages,before.pages);assert.deepEqual(current.itinerary,before.itinerary);assert.deepEqual(current.services,before.services);}
});

test('durable receipts make concurrent and reload confirmation idempotent without resurrecting deleted output',async()=>{
 const app=boot(),rec=await app.api.prepare(journalAction(),await app.scope({momentIds:['m-photo','m-audio']}));
 const [a,b]=await Promise.all([app.api.accept(rec),app.api.accept(plain(rec))]);assert.equal(a.receipt.targetId,b.receipt.targetId);assert.equal(app.books.list().length,2);assert.equal(app.storage.writes.filter(w=>w.key===RECEIPT+rec.id&&w.method==='set').length,1);
 const reload=boot(app.map);openSession(reload);assert.equal((await reload.api.status(plain(rec))).status,'applied');assert.equal((await reload.api.accept(plain(rec))).alreadyApplied,true);assert.equal(reload.storage.writes.length,0);
 app.map.delete(BOOK+a.receipt.targetId);app.map.set(BOOK+'deleted',JSON.stringify([a.receipt.targetId]));const gone=boot(app.map);openSession(gone);assert.equal((await gone.api.accept(plain(rec))).alreadyApplied,true);assert.equal(gone.map.has(BOOK+a.receipt.targetId),false);assert.equal(gone.storage.writes.length,0);
});

test('same model ID cannot hide a different payload, but session/turn binding prevents unrelated collisions',async()=>{
 const app=boot(),scope=await app.scope({bookId:''}),one=await app.api.prepare(itineraryAction('create'),scope),otherAction=itineraryAction('create');otherAction.payload.plan.title='不同的内容';const other=await app.api.prepare(otherAction,scope);
 const results=await Promise.allSettled([app.api.accept(one),app.api.accept(other)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.code,'RECEIPT_CONFLICT');assert.equal(app.books.list().length,2);
 await expectCode(app.api.accept(other),'RECEIPT_CONFLICT');
 const s2=await app.scope({bookId:'',session:'session-b',turnId:'turn-a'}),two=await app.api.prepare(itineraryAction('create'),s2);assert.notEqual(two.id,one.id);await app.api.accept(two);
 const s3=await app.scope({bookId:'',session:'session-b',turnId:'turn-b'}),three=await app.api.prepare(itineraryAction('create'),s3);assert.notEqual(three.id,two.id);await app.api.accept(three);assert.equal(app.books.list().length,4);
});

test('owner/session/logout boundaries reject confirmation and restored historical session can continue',async()=>{
 const app=boot(),rec=await app.api.prepare(itineraryAction(),await app.scope());app.storage.reset();
 app.profile.owner='owner-b';await expectCode(app.api.accept(rec),'OWNER_CHANGED');app.profile.owner='owner-a';app.api.setContext({session:'session-b'});await expectCode(app.api.accept(rec),'SESSION_CHANGED');app.api.setContext({});await expectCode(app.api.accept(rec),'SESSION_CHANGED');
 app.ctx.RoamindAccount.authenticated=false;assert.equal(app.api.currentOwner(),'');await expectCode(app.api.accept(rec),'OWNER_CHANGED');app.ctx.RoamindAccount.authenticated=true;
 app.profile.preview=true;assert.equal(app.api.currentOwner(),'');app.profile.preview=false;assert.equal(app.storage.writes.length,0);
 const reload=boot(app.map);openSession(reload);assert.equal((await reload.api.status(plain(rec))).status,'pending');await reload.api.accept(plain(rec));assert.equal(reload.read('trip-a').title,plan().title);
});

test('stale plans, whole-book post summaries, page replacements and changed/deleted moments fail before writes',async()=>{
 for(const [name,make,mutate,code] of [
  ['plan',()=>itineraryAction(),b=>{b.itinerary.entries[0].time='08:00'},'STALE_TARGET'],
  ['delete',()=>itineraryAction('delete'),b=>{b.pages[0].text+=' later'},'STALE_TARGET'],
  ['post summary',()=>summaryAction('post'),b=>{b.pages[0].text+=' later'},'STALE_TARGET'],
  ['replace',()=>journalAction('replace_page'),b=>{b.pages[0].notes=[]},'STALE_TARGET'],
  ['pre summary',()=>summaryAction('pre'),b=>{b.aiSummaries.pre.items.push('手动更新')},'STALE_TARGET']
 ]){const app=boot(),rec=await app.api.prepare(make(),await app.scope({momentIds:['m-photo','m-audio']})),changed=app.read('trip-a');mutate(changed);app.map.set(BOOK+'trip-a',JSON.stringify(changed));await expectCode(app.api.accept(rec),code);assert.equal(app.storage.writes.length,0,name);assert.equal((await app.api.status(rec)).code,code);}
 for(const deleted of [false,true]){const app=boot(),rec=await app.api.prepare(journalAction(),await app.scope({momentIds:['m-photo','m-audio']})),data=JSON.parse(app.map.get(LOCAL));if(deleted)data.moments.shift();else data.moments[0].body+='变了';app.map.set(LOCAL,JSON.stringify(data));await expectCode(app.api.accept(rec),deleted?'MISSING_MOMENT':'STALE_MOMENT');assert.equal(app.storage.writes.length,0);}
 const app=boot(),rec=await app.api.prepare(itineraryAction(),await app.scope());app.map.delete(BOOK+'trip-a');await expectCode(app.api.accept(rec),'MISSING_TARGET');assert.equal(app.storage.writes.length,0);
});

test('planning-only edits preserve freshly changed journal pages while pre summary permits independent page edits',async()=>{
 for(const a of [itineraryAction(),summaryAction('pre')]){const app=boot(),rec=await app.api.prepare(a,await app.scope()),changed=app.read('trip-a');changed.pages[0].text='确认前手写的新内容';app.map.set(BOOK+'trip-a',JSON.stringify(changed));await app.api.accept(rec);assert.equal(app.read('trip-a').pages[0].text,'确认前手写的新内容');}
});

test('a last-moment raw store change is rejected by the actual commit boundary',async()=>{
 const app=boot(),rec=await app.api.prepare(itineraryAction(),await app.scope()),commit=app.books.commitAction;
 app.books.commitAction=input=>{const value=app.read('trip-a');value.title='另外一次保存';app.map.set(BOOK+'trip-a',JSON.stringify(value));return commit(input)};
 await expectCode(app.api.accept(rec),'STALE_TARGET');assert.equal(app.storage.writes.length,0);assert.equal(app.read('trip-a').title,'另外一次保存');
});

test('changes during asynchronous hashing cannot retain authority or overwrite newer source data',async()=>{
 function changeAt(app,n,run){let count=0;app.ctx.crypto={randomUUID:()=>webcrypto.randomUUID(),subtle:{async digest(...args){const result=await webcrypto.subtle.digest(...args);if(++count===n)run();return result}}}}
 const changedBook=boot();changeAt(changedBook,1,()=>{const b=changedBook.read('trip-a');b.pages[0].text='捕获期间修改';changedBook.map.set(BOOK+'trip-a',JSON.stringify(b))});await expectCode(changedBook.scope(),'STALE_CAPTURE');assert.equal(changedBook.storage.writes.length,0);
 const changedMoment=boot();changeAt(changedMoment,1,()=>{const value=JSON.parse(changedMoment.map.get(LOCAL));value.moments[0].body='读取中修改';changedMoment.map.set(LOCAL,JSON.stringify(value))});await expectCode(changedMoment.scope({bookId:'',momentIds:['m-photo']}),'STALE_CAPTURE');
 const owner=boot();changeAt(owner,1,()=>{owner.profile.owner='another-owner'});await expectCode(owner.scope(),'OWNER_CHANGED');assert.equal(owner.storage.writes.length,0);
 const session=boot(),rec=await session.api.prepare(itineraryAction(),await session.scope());changeAt(session,4,()=>session.api.setContext({session:'new-session'}));await expectCode(session.api.accept(rec),'SESSION_CHANGED');assert.equal(session.storage.writes.length,0);
 const source=boot(),record=await source.api.prepare(journalAction(),await source.scope({momentIds:['m-photo','m-audio']}));changeAt(source,6,()=>{const value=JSON.parse(source.map.get(LOCAL));value.moments[0].body='最后一步刚修改';source.map.set(LOCAL,JSON.stringify(value))});await expectCode(source.api.accept(record),'STALE_MOMENT');assert.equal(source.storage.writes.length,0);
});

for(const operation of ['create','update','delete'])test('every '+operation+' transaction write failure rolls back data, receipt and memory before retry',async()=>{
 const points=operation==='delete'?5:4;
 for(let n=1;n<=points;n++){
  const app=boot(),rec=await app.api.prepare(itineraryAction(operation),await app.scope({bookId:operation==='create'?'':'trip-a'})),before=disk(app.map),memory=plain(app.books.list());app.storage.failAt(n);
  await expectCode(app.api.accept(rec),'STORAGE_FAILED');assert.deepEqual(disk(app.map),before,'failure at '+n+' leaves original disk');assert.deepEqual(plain(app.books.list()),memory,'failure at '+n+' leaves original memory');assert.equal(app.changed,0);assert.equal(app.map.has(RECEIPT+rec.id),false);
  app.storage.reset();assert.equal((await app.api.status(rec)).status,'pending');assert.equal((await app.api.accept(rec)).status,'applied');assert.equal(app.changed,1);
 }
});

test('failed rollback keeps a recovery journal, blocks further actions and recovers before reload reads books',async()=>{
 const app=boot(),rec=await app.api.prepare(itineraryAction(),await app.scope()),before=disk(app.map),memory=plain(app.books.list());app.storage.failAt(3,{persistent:true});
 await expectCode(app.api.accept(rec),'STORAGE_FAILED');assert.ok(app.map.has(WAL));assert.deepEqual(plain(app.books.list()),memory);assert.equal(app.changed,0);assert.equal((await app.api.status(rec)).code,'RECOVERY_REQUIRED');await expectCode(app.api.accept(rec),'RECOVERY_REQUIRED');
 app.storage.reset();assert.equal(app.books.remove('trip-a'),false);assert.equal(app.books.changeMoment('m-photo',{kind:'delete'}),false);assert.equal(app.books.saveItinerary('trip-a',schedule(),'2026-12-12','不能越过恢复状态'),false);assert.equal(app.storage.writes.length,0);
 const reload=boot(app.map);openSession(reload);assert.deepEqual(disk(app.map),before);assert.equal(reload.books.get('trip-a').title,'大理慢行');assert.equal((await reload.api.status(plain(rec))).status,'pending');reload.storage.reset();await reload.api.accept(plain(rec));assert.equal(reload.read('trip-a').title,plan().title);
});

test('crash recovery rolls back partial deletes and receipts; malformed journals fail closed',async()=>{
 const app=boot(),rec=await app.api.prepare(itineraryAction('delete'),await app.scope()),original=app.map.get(BOOK+'trip-a'),fakeReceipt={version:1,id:rec.id,status:'applied',targetId:'trip-a',payloadHash:rec.payloadHash};
 app.map.set(WAL,JSON.stringify({version:1,before:[{key:BOOK+'trip-a',value:original},{key:BOOK+'deleted',value:null},{key:RECEIPT+rec.id,value:null}]}));app.map.delete(BOOK+'trip-a');app.map.set(BOOK+'deleted','["trip-a"]');app.map.set(RECEIPT+rec.id,JSON.stringify(fakeReceipt));
 const recovered=boot(app.map);openSession(recovered);assert.equal(recovered.books.get('trip-a').title,'大理慢行');assert.equal(recovered.map.has(RECEIPT+rec.id),false);assert.equal(recovered.map.has(WAL),false);assert.equal((await recovered.api.status(rec)).status,'pending');
 const unsafe=seed();unsafe.set('unrelated','keep');unsafe.set(WAL,JSON.stringify({version:1,before:[{key:'unrelated',value:'overwrite'}]}));const blocked=boot(unsafe);assert.equal(unsafe.get('unrelated'),'keep');assert.equal(blocked.storage.writes.length,0);await expectCode(blocked.scope(),'RECOVERY_REQUIRED');
 const empty=seed();empty.set(WAL,'');const malformed=boot(empty);await expectCode(malformed.scope(),'RECOVERY_REQUIRED');assert.equal(malformed.storage.writes.length,0);
});

test('corrupted receipts and unexpected storage reads never report confirmation success',async()=>{
 const app=boot(),rec=await app.api.prepare(itineraryAction(),await app.scope());app.map.set(RECEIPT+rec.id,'not-json');await expectCode(app.api.accept(rec),'STORAGE_INVALID');assert.equal((await app.api.status(rec)).status,'unavailable');assert.equal(app.storage.writes.length,0);
 const flaky=boot(),draft=await flaky.api.prepare(itineraryAction(),await flaky.scope()),get=flaky.storage.getItem;flaky.storage.getItem=key=>{if(key===RECEIPT+draft.id)throw Error('storage read denied');return get(key)};await assert.rejects(flaky.api.accept(draft));assert.equal(flaky.storage.writes.length,0);
 const changedFails=boot(seed(),{changedThrows:true}),good=await changedFails.api.prepare(itineraryAction(),await changedFails.scope());assert.equal((await changedFails.api.accept(good)).status,'applied');assert.equal(changedFails.read('trip-a').title,plan().title);
 const wrong=boot(),draft2=await wrong.api.prepare(itineraryAction(),await wrong.scope());await wrong.api.accept(draft2);const receipt=JSON.parse(wrong.map.get(RECEIPT+draft2.id));receipt.targetId='foreign-target';wrong.map.set(RECEIPT+draft2.id,JSON.stringify(receipt));wrong.storage.reset();await expectCode(wrong.api.accept(draft2),'RECEIPT_CONFLICT');assert.equal(wrong.storage.writes.length,0);
});

test('unknown, duplicate and out-of-scope IDs, free geometry and forged merchant refs are rejected',async()=>{
 const app=boot(),scope=await app.scope({momentIds:['m-photo','m-audio']});
 const invalid=[
  itineraryAction('update',{target_id:'trip-other'}),itineraryAction('delete',{target_id:'trip-other'}),journalAction('append',{journal_id:'trip-other'}),journalAction('replace_page',{page_id:'missing'}),
  journalAction('create',{entry:entry({moment_ids:['m-text']})}),journalAction('create',{entry:entry({moment_ids:['m-photo','m-photo']})}),journalAction('create',{entry:{...entry(),x:1,y:.2}}),journalAction('create',{entries:[entry()]}),journalAction('replace_page',{entry:undefined,entries:[entry(),entry()]}),
  itineraryAction('create',{target_id:'trip-a'}),itineraryAction('delete',{plan:plan()}),itineraryAction('update',{plan:{...plan(),services:[{id:'fake'}]}}),
  itineraryAction('create',{plan:{...plan(),itinerary:{days:[{id:'d1'}],entries:[{id:'a',dayId:'d1',kind:'service',refId:'hotel-real',title:'虚构新订单'}]}}}),
  itineraryAction('update',{plan:{...plan(),itinerary:{days:[{id:'d1'}],entries:[{id:'a',dayId:'d1',kind:'activity',refId:'hotel-real',title:'伪装服务'}]}}}),
  itineraryAction('update',{plan:{...plan(),itinerary:{days:[{id:'d1'}],entries:[{id:'a',dayId:'d1',kind:'service',refId:'unknown',title:'不存在的服务'}]}}}),
  itineraryAction('update',{plan:{...plan(),itinerary:{days:[{id:'d1'}],entries:[{id:'a',dayId:'missing',kind:'activity',title:'无效日程'}]}}}),
  itineraryAction('update',{plan:{...plan(),itinerary:{days:[{id:'d1'},{id:'d1'}],entries:[]}}}),
  itineraryAction('update',{plan:{...plan(),itinerary:{days:[{id:'d1'}],entries:[{id:'same',dayId:'d1',kind:'activity',title:'一'},{id:'same',dayId:'d1',kind:'activity',title:'二'}]}}}),
  itineraryAction('update',{plan:{...plan(),startDate:'2026-02-30'}}),action('unsupported',{operation:'delete'}),summaryAction('pre')
 ];invalid.at(-1).payload.summary.extra='不能混进字段';
 for(const value of invalid)await assert.rejects(app.api.prepare(value,scope));assert.equal(app.storage.writes.length,0);
 await expectCode(app.scope({momentIds:['missing']}),'MISSING_MOMENT');await expectCode(app.scope({momentIds:['m-photo','m-photo']}),'DUPLICATE_ID');
 const duplicate=moments();duplicate.push(plain(duplicate[0]));const dup=boot(seed({rows:duplicate}));await expectCode(dup.scope({momentIds:['m-photo']}),'MISSING_MOMENT');
 const repeated=book();repeated.pages.push(page());const duplicatePages=boot(seed({books:[repeated]}));await expectCode(duplicatePages.api.prepare(journalAction('replace_page'),await duplicatePages.scope({momentIds:['m-photo','m-audio']})),'MISSING_PAGE');
 const sample=book();sample.fieldSample=true;const demo=boot(seed({books:[sample]}));await expectCode(demo.api.prepare(itineraryAction('delete'),await demo.scope()),'SAMPLE_TARGET');
});

test('pure JSON guards reject prototype keys, getters, functions, sparse arrays and record tampering without invoking getters',async()=>{
 const app=boot(),scope=await app.scope(),base=itineraryAction();let getterCalls=0;
 const accessor=plain(base);Object.defineProperty(accessor.payload,'plan',{get(){getterCalls++;return plan()},enumerable:true});
 const polluted=JSON.parse(JSON.stringify(base).replace('"operation":"update"','"operation":"update","__proto__":{"polluted":true}'));
 const unusual=Object.assign(Object.create({foreign:true}),base),cyclic=plain(base);cyclic.payload.self=cyclic;
 const sparse=plain(base);sparse.payload.plan.itinerary.days=new Array(2);
 const extraIndex=plain(base);extraIndex.payload.plan.itinerary.days['01']={id:'hidden-day'};
 const symbolic=plain(base);symbolic.payload[Symbol('hidden')]=true;
 for(const a of [accessor,polluted,unusual,cyclic,sparse,extraIndex,symbolic,{...base,payload:{...base.payload,run(){}}}])await assert.rejects(app.api.prepare(a,scope));
 assert.equal(getterCalls,0);assert.equal({}.polluted,undefined);
 const good=await app.api.prepare(base,scope),changed=plain(good);changed.payload.plan.title='手动篡改标题';await expectCode(app.api.accept(changed),'TAMPERED_RECORD');const changedScope=plain(good);changedScope.scope.bookId='other';await expectCode(app.api.accept(changedScope),'TAMPERED_RECORD');assert.equal(app.storage.writes.length,0);
});

test('valid existing route/service references remain usable and no model-supplied private fields cross the boundary',async()=>{
 const app=boot(),p=plan();p.itinerary.entries.push({id:'real-route',dayId:'d1',kind:'route',refId:'route-real',title:'走现有路线',leg:'departure'},{id:'real-service',dayId:'d1',kind:'service',refId:'hotel-real',title:'现有住宿'});
 const rec=await app.api.prepare(itineraryAction('update',{plan:p}),await app.scope());await app.api.accept(rec);const current=app.read('trip-a');assert.equal(current.itinerary.entries.at(-1).refId,'hotel-real');assert.deepEqual(current.services,book().services);
 const scope=await app.scope({turnId:'other'}),malicious=itineraryAction('update');malicious.payload.plan.visibility='members';await assert.rejects(app.api.prepare(malicious,scope));assert.equal(app.read('trip-a').visibility,'private');
});

test('AI itinerary nodes default to flexible while explicit appointments require coherent time and remain review-only',async()=>{
 const app=boot(),scope=await app.scope({bookId:''}),proposal=plan();proposal.itinerary.entries=[
  {id:'wander',dayId:'d1',kind:'activity',title:'古城随便逛',time:'10:00'},
  {id:'train',dayId:'d1',kind:'activity',title:'已订动车',node_type:'hard_anchor',exact_time:'14:00',time:'14:00',status:'pending'}
 ];const before=disk(app.map),record=await app.api.prepare(itineraryAction('create',{plan:proposal}),scope);
 const entries=record.payload.plan.itinerary.entries;assert.equal(entries[0].node_type,'flex_pool');assert.equal(entries[0].time,'');assert.equal(entries[0].exact_time,null);assert.equal(entries[0].status,'pending');assert.equal(entries[1].exact_time,'14:00');assert.deepEqual(disk(app.map),before);assert.equal(app.events.filter(e=>e.type==='roamind:journey-created').length,0);
 const result=await app.api.accept(record),saved=app.books.get(result.receipt.targetId);assert.equal(app.events.filter(e=>e.type==='roamind:journey-created').length,1);await app.api.accept(record);assert.equal(app.events.filter(e=>e.type==='roamind:journey-created').length,1);assert.equal(saved.itinerary.entries[0].trip_id,saved.id);assert.ok(saved.itinerary.entries[0].updated_at>0);assert.equal(saved.itinerary.entries[1].status,'pending');
 const bad=plan();bad.itinerary.entries=[{id:'bad',dayId:'d1',kind:'activity',title:'不一致预约',node_type:'hard_anchor',exact_time:'14:00',time:'15:00'}];await expectCode(app.api.prepare(itineraryAction('create',{plan:bad}),await app.scope({bookId:''})), 'INVALID_PAYLOAD');
 bad.itinerary.entries[0]={id:'bad',dayId:'d1',kind:'activity',title:'模型猜已完成',node_type:'flex_pool',status:'done'};await expectCode(app.api.prepare(itineraryAction('create',{plan:bad}),await app.scope({bookId:''})), 'INVALID_PAYLOAD');
});

test('AI edits preserve omitted local travel states and a later checklist action invalidates the old proposal',async()=>{
 const old=book();Object.assign(old.itinerary.entries[0],{node_type:'hard_anchor',exact_time:'09:00',fuzzy_slot:'anytime',status:'done',postponed_from_day:null,updated_at:120,trip_id:old.id,day_index:1,location_name:'洱海',address:'湖岸北口'});
 const app=boot(seed({books:[old]})),scope=await app.scope(),record=await app.api.prepare(itineraryAction(),scope),row=record.payload.plan.itinerary.entries.find(e=>e.id==='walk');assert.equal(row.status,'done');assert.equal(row.node_type,'hard_anchor');assert.equal(row.address,'湖岸北口');assert.equal(row.updated_at,120);
 const current=plain(app.books.get('trip-a').itinerary);current.entries[0].status='skipped';current.entries[0].updated_at=121;assert.equal(app.books.saveItinerary('trip-a',current),true);await expectCode(app.api.accept(record),'STALE_TARGET');assert.equal(app.books.get('trip-a').itinerary.entries[0].status,'skipped');
});

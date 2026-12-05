import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const prefix='roamind.journal-studio.v1.',recorderKey='roamind.recorder.v1',localKey='test.moments';
const source=readFileSync(new URL('../mobile-review/storage-settings.js',import.meta.url),'utf8');
const design=readFileSync(new URL('../miniprogram/utils/journal-design.js',import.meta.url),'utf8');
const recorder=readFileSync(new URL('../mobile-review/recorder.js',import.meta.url),'utf8');
const json=value=>JSON.parse(JSON.stringify(value));
const page=()=>({id:'page-one',momentId:'moment-one',title:'保存过的书页',text:'一段原文',layout:'botanic',colorTheme:'forest',studioVersion:2,mediaPlacement:{x:.31,y:.47,rotation:-17,scale:1.4,baseWidth:266,baseHeight:240},materials:[{id:'material-one',name:'自己的票根',src:'data:image/webp;base64,AQID',x:.67,y:.72,rotation:21,scale:.8},{id:'material-two',src:'asset:field-sprig',x:.2,y:.2,rotation:0,scale:1}],notes:[],stickers:[],strokes:[]});
const book=()=>({id:'book-one',title:'我的手账',template:'lake',pages:[page()]});
const moment=()=>({id:'moment-one',type:'text',title:'原始片刻',body:'原始文字'});
const preferences=()=>({version:1,global:{style:'cassette',width:'wide'},books:{'book-one':{style:'reel'}},moments:{'moment-one':{style:'classic',width:'narrow'}}});

// A transactional clips store: added blobs stay isolated until oncomplete, and
// abort discards them. This lets the real restore code exercise its rollback.
function clipsDatabase(initial=[],abortAfterPublish=false){
 const clips=new Map(initial);return {clips,transaction(_name,mode){
  let pending=0,aborted=false,settled=false;const staged=new Map(),tx={error:null};
  const fail=()=>{if(settled)return;settled=true;queueMicrotask(()=>tx.onabort?.());};
  tx.abort=()=>{aborted=true;fail();};
  tx.objectStore=()=>({get(key){const request={};queueMicrotask(()=>{request.result=clips.get(key);request.onsuccess?.();});return request;},add(blob,key){
   const request={};pending++;queueMicrotask(()=>{
    if(aborted)return;
    if(clips.has(key)||staged.has(key)){tx.error=Error('duplicate media');tx.abort();return;}
    staged.set(key,blob);request.onsuccess?.();pending--;
    if(!pending&&!aborted)queueMicrotask(()=>{
     if(aborted)return;if(abortAfterPublish){tx.error=Error('database commit rejected');tx.abort();return;}
     for(const [id,value]of staged)clips.set(id,value);settled=true;tx.oncomplete?.();
    });
   });return request;
  }});return tx;
 }};
}
function runtime({books=[],moments=[],prefs,files=[],failKey='',abortAfterPublish=false}={}){
 const values=new Map([[localKey,JSON.stringify({moments:json(moments)})]]),listeners=new Map(),events=[],database=clipsDatabase(files,abortAfterPublish);
 for(const b of books)values.set(prefix+b.id,JSON.stringify(b));if(prefs)values.set(recorderKey,JSON.stringify(prefs));
 let changes=0,armed=false;
 const storage={getItem:key=>values.get(key)??null,setItem(key,value){if(armed&&key===failKey)throw Error('quota rejected write');values.set(key,String(value));},removeItem:key=>values.delete(key),key:index=>[...values.keys()][index]??null,get length(){return values.size;}};
 const ctx={console,Blob,TextEncoder,TextDecoder,Uint8Array,DataView,Map,Set,Date,Intl,Promise,queueMicrotask,localStorage:storage,localKey,mediaArt:{},navigator:{},db:async()=>database,store:{moments:json(moments)},JourneyBooks:{list:()=>books,hasTemplate:key=>key==='lake'},Client:{changed(){changes++;}},StorageEvent:class{constructor(type,detail){this.type=type;Object.assign(this,detail);}},CustomEvent:class{constructor(type,detail){this.type=type;Object.assign(this,detail);}}};
 ctx.window=ctx;ctx.addEventListener=(type,fn)=>{const list=listeners.get(type)||[];list.push(fn);listeners.set(type,list);};ctx.dispatchEvent=event=>{events.push(event);for(const fn of listeners.get(event.type)||[])fn(event);};
 vm.createContext(ctx);vm.runInContext(design,ctx);vm.runInContext(recorder,ctx);
 // Expose the existing functions only inside this isolated test realm; the app's
 // public API and the implementation under test are otherwise unchanged.
 assert.ok(source.includes('return {settings,close,isOpen:'));
 vm.runInContext(source.replace('return {settings,close,isOpen:','return {archive,unpack,plan,commit,validate,settings,close,isOpen:'),ctx);
 return {api:ctx.JournalStorage,ctx,values,events,database,armFailure(){armed=true;},get changes(){return changes;}};
}
async function archiveOf(options){const r=runtime(options);return r.api.archive(()=>{});}

test('archive round-trip preserves material bytes, geometry, color and all recorder preference scopes',async()=>{
 const prefs=preferences();prefs.books.unrelated={style:'classic'};prefs.moments.unrelated={width:'auto'};
 const archive=await archiveOf({books:[book()],moments:[moment()],prefs});
 const target=runtime(),manifest=await target.api.unpack(archive,()=>{});
 assert.deepEqual(json(manifest.books[0].pages[0]),page());assert.deepEqual(json(manifest.recorder),preferences());
 await target.api.commit(manifest);
 assert.deepEqual(JSON.parse(target.values.get(prefix+'book-one')).pages[0],page());assert.deepEqual(JSON.parse(target.values.get(recorderKey)),preferences());
 assert.deepEqual(json(target.ctx.RoamindRecorder.resolve({bookId:'book-one',momentId:'moment-one'})),{style:'classic',width:'narrow',source:'moment'});assert.equal(target.changes,1);
});

test('conflicting book and moment IDs remap imported preferences while preserving current choices',async()=>{
 const incoming=await archiveOf({books:[book()],moments:[moment()],prefs:preferences()});
 const currentBook={...book(),title:'本机另一个版本'},currentMoment={...moment(),body:'本机另一个片刻版本'},currentPrefs={version:1,global:{style:'reel',width:'auto'},books:{'book-one':{style:'classic',width:'wide'}},moments:{'moment-one':{width:'wide'}}};
 const target=runtime({books:[currentBook],moments:[currentMoment],prefs:currentPrefs}),manifest=await target.api.unpack(incoming,()=>{}),restored=await target.api.commit(manifest);
 assert.equal(restored.newBooks.length,1);assert.equal(restored.newMoments.length,1);const b=restored.newBooks[0],m=restored.newMoments[0];assert.notEqual(b.id,'book-one');assert.notEqual(m.id,'moment-one');assert.equal(b.pages[0].momentId,m.id);
 const prefs=JSON.parse(target.values.get(recorderKey));assert.deepEqual(prefs.global,currentPrefs.global);assert.deepEqual(prefs.books['book-one'],currentPrefs.books['book-one']);assert.deepEqual(prefs.moments['moment-one'],currentPrefs.moments['moment-one']);assert.deepEqual(prefs.books[b.id],{style:'reel'});assert.deepEqual(prefs.moments[m.id],{style:'classic',width:'narrow'});
 target.ctx.RoamindRecorder.setPreference({scope:'book',bookId:b.id},{style:'cassette',width:'wide'});
 const again=await target.api.commit(manifest);assert.equal(again.newBooks.length,0);assert.equal(again.newMoments.length,0);assert.deepEqual(JSON.parse(target.values.get(recorderKey)).books[b.id],{style:'cassette',width:'wide'});
});

test('old archives without studio fields or preferences restore without changing existing recorder settings',async()=>{
 const oldBook=book();for(const key of ['materials','mediaPlacement','colorTheme','studioVersion'])delete oldBook.pages[0][key];oldBook.pages[0].layout='post';
 const incoming=await archiveOf({books:[oldBook],moments:[moment()]}),prefs=preferences(),target=runtime({prefs}),before=target.values.get(recorderKey),manifest=await target.api.unpack(incoming,()=>{});
 assert.equal(manifest.recorder,undefined);await target.api.commit(manifest);assert.deepEqual(JSON.parse(target.values.get(prefix+'book-one')),oldBook);assert.equal(target.values.get(recorderKey),before);assert.equal(target.changes,0);
});

test('invalid material sources, geometry and recorder entries are rejected before any storage write',()=>{
 const target=runtime(),base={books:[book()],moments:[moment()],files:[],recorder:preferences()},before=[...target.values];
 const invalid=[m=>m.books[0].pages[0].materials='broken',m=>m.books[0].pages[0].materials[0].src='https://untrusted.invalid/private',m=>m.books[0].pages[0].materials[0].scale='large',m=>m.books[0].pages[0].materials.push({...m.books[0].pages[0].materials[0]}),m=>m.books[0].pages[0].mediaPlacement=null,m=>m.books[0].pages[0].mediaPlacement.rotation=Infinity,m=>m.books[0].pages[0].colorTheme='unknown',m=>m.books[0].pages[0].layout=['post'],m=>m.books[0].pages[0].studioVersion=1.5,m=>m.recorder.global.style='unknown',m=>m.recorder.books=JSON.parse('{"__proto__":{"style":"reel"}}')];
 for(const mutate of invalid){const value=json(base);mutate(value);assert.throws(()=>target.api.validate(value),/备份/);}
 assert.deepEqual([...target.values],before);
});

test('a recorder preference write failure rolls back newly restored books and moments',async()=>{
 const incoming=await archiveOf({books:[book()],moments:[moment()],prefs:preferences()}),current={version:1,global:{style:'reel',width:'auto'},books:{},moments:{}},target=runtime({prefs:current,failKey:recorderKey}),before=[...target.values];
 const manifest=await target.api.unpack(incoming,()=>{});target.armFailure();await assert.rejects(()=>target.api.commit(manifest),/quota/);
 assert.deepEqual([...target.values],before);assert.equal(target.ctx.store.moments.length,0);assert.equal(target.events.length,0);
});

test('a media transaction abort restores prior preferences and leaves no books, moments or blobs',async()=>{
 const audio={...moment(),type:'audio',file:'original-audio'},blob=new Blob(['original audio bytes'],{type:'audio/wav'}),incoming=await archiveOf({books:[book()],moments:[audio],prefs:preferences(),files:[['original-audio',blob]]});
 const current={version:1,global:{style:'reel',width:'auto'},books:{},moments:{}},target=runtime({prefs:current,abortAfterPublish:true}),before=[...target.values],manifest=await target.api.unpack(incoming,()=>{});
 await assert.rejects(()=>target.api.commit(manifest),/database commit rejected/);assert.deepEqual([...target.values],before);assert.equal(target.database.clips.size,0);assert.equal(target.ctx.store.moments.length,0);assert.equal(target.events.length,0);
});

test('saving a recorder preference marks the Android file backup dirty through the shared change event',()=>{
 const target=runtime();assert.equal(target.ctx.RoamindRecorder.setPreference({scope:'global'},{style:'reel',width:'narrow'}),true);assert.equal(target.changes,1);
});

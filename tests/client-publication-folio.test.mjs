import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';

// The production sender and receiver run unchanged. API/storage/dialogs are isolated
// to exercise publication boundaries; real layout and offline files have browser tests.
function fixture({pages=2,upload}={}){
 const calls=[],sheets=[],uploaded=[],received=[],memory=new Map();let current=null,n=0;
 const book={id:'book',title:'去沙溪走走',pages:Array.from({length:pages},(_,i)=>({title:'第 '+(i+1)+' 页'})),destinations:['沙溪'],routes:[],services:[]};
 const edition={version:1,plan:{title:book.title},cover:'data:image/png;base64,Y292ZXI=',pages:book.pages.map((p,i)=>({...p,image:'data:image/png;base64,'+Buffer.from('page-'+i).toString('base64')}))};
 const context={console,TextEncoder,Uint8Array,DOMException,Image:class{},crypto:webcrypto,URL,window:null,
  clean:value=>String(value??''),localStorage:{getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)},
  ItineraryModel:{read:()=>({days:[],entries:[]})},JourneyShare:{edition:async()=>edition},
  fetch:async value=>({blob:async()=>new Blob([value])}),
  document:{createElement:()=>({getContext:()=>({fillRect(){},fillText(){}}),toDataURL:()=> 'data:image/png;base64,Z2VuZXJhdGVkLWNvdmVy'})},
  mediaArt:{'edition-lake':'sample-must-not-be-substituted'},
  openSheet(title,html,ready){if(current)current.form.isConnected=false;const button={disabled:false},status={dataset:{}},modal={open:true,dataset:{}},form={isConnected:true,elements:{plan:{checked:false}},reportValidity:()=>true,closest:()=>modal,querySelector:selector=>selector==='button'?button:status};const sheet={title,html,form,modal,button,status};sheets.push(sheet);current=sheet;ready?.({querySelector:selector=>selector==='form'?form:selector==='button'?button:selector==='section'?{append(){}}:status});},
  Client:{origin:'https://test.invalid',media:value=>value,showEdition:value=>received.push(value),upload:async blob=>{uploaded.push(blob);if(upload)await upload(blob);return 'media-'+(++n)},api:async(path,body)=>{
   calls.push({path,body});if(path==='/journeys')return {item:{id:'journey'}};
   if(path==='/journeys/journey/moments')return {item:{id:'moment-'+(++n),version:1}};
   if(path==='/journeys/journey/shares')return {item:{id:'share',version:1}};
   if(path==='/journey-shares/share/preview'){const selection=calls.find(c=>c.path==='/journeys/journey/shares').body.selection;return {item:{id:'share',version:1},preview_hash:'hash',view:{title:book.title,items:selection.map(i=>({public_caption:i.public_caption,folio_role:i.folio_role,media:i.media_ids}))}}}
   throw Error('Unexpected API '+path);
  }}
 };
 context.window=context;vm.runInNewContext(readFileSync(new URL('../android/client/publication.js',import.meta.url),'utf8'),context);
 return {context,book,edition,calls,sheets,uploaded,received,get current(){return current},prepare:()=>context.ClientPublication.prepare(book),submit:()=>current.form.onsubmit({preventDefault(){}})};
}

test('publication uploads a distinct cover with explicit roles and stops at the review step',async()=>{
 const f=fixture();f.prepare();assert.equal(f.calls.length,0);await f.submit();
 const draft=f.calls.find(c=>c.path==='/journeys/journey/shares').body;assert.deepEqual(Array.from(draft.selection,s=>s.folio_role),['cover','page','page']);assert.equal(f.uploaded.length,3);assert.equal(await f.uploaded[0].text(),f.edition.cover);assert.equal(f.current.title,'确认发布');assert.equal(f.calls.some(c=>c.path.endsWith('/publish')),false);assert.ok(f.current.html.includes('封面'));
});

test('oversize publication rejects before uploads and offers the complete file instead of dropping pages',async()=>{
 const f=fixture({pages:50});f.prepare();await f.submit();assert.equal(f.uploaded.length,0);assert.equal(f.calls.length,0);assert.match(f.current.status.textContent,/手账文件/);assert.equal(f.current.button.disabled,false);
});

test('leaving during an upload never opens a later publishing page or publishes a partial book',async()=>{
 let resolve,started;const waiting=new Promise(r=>started=r),gate=new Promise(r=>resolve=r);const f=fixture({upload:()=>{started();return gate}});f.prepare();const work=f.submit();await waiting;f.current.form.isConnected=false;f.current.modal.open=false;resolve();await work;assert.equal(f.sheets.length,1);assert.deepEqual(f.calls.map(c=>c.path),['/journeys']);
});

test('app receiver uses explicit cover metadata and preserves every legacy first page',async()=>{
 const f=fixture();const image=(url,role)=>({folio_role:role,public_caption:url,media:[{kind:'image',content_url:url}]});
 f.context.Client.api=async()=>({view:{title:'朋友的手账',items:[image('/page-1','page'),image('/original-cover','cover'),image('/page-2','page')]}});await f.context.ClientPublication.receive('token');
 assert.equal(f.received[0].cover,'/original-cover');assert.deepEqual(Array.from(f.received[0].pages,p=>p.image),['/page-1','/page-2']);
 f.context.Client.api=async()=>({view:{title:'旧分享',items:[image('/legacy-first'),image('/legacy-second')]}});await f.context.ClientPublication.receive('old');assert.deepEqual(Array.from(f.received[1].pages,p=>p.image),['/legacy-first','/legacy-second']);assert.notEqual(f.received[1].cover,'/legacy-first');assert.doesNotMatch(f.received[1].cover,/sample/);
});

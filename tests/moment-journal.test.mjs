import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {domesticJSON} from '../server/domestic-model.js';
const context={window:{},crypto:webcrypto,structuredClone,Intl,Date};vm.createContext(context);
vm.runInContext(readFileSync(new URL('../miniprogram/utils/journal-design.js',import.meta.url),'utf8'),context);
vm.runInContext(readFileSync(new URL('../mobile-review/journal-studio.js',import.meta.url),'utf8'),context);
vm.runInContext(readFileSync(new URL('../mobile-review/moment-journal.js',import.meta.url),'utf8'),context);
const mj=context.window.MomentJournal,plain=v=>JSON.parse(JSON.stringify(v));
const m=(id,day,place='大理',extra={})=>({id,bookId:'trip-a',body:'走到湖边，心里很平静。',place,capturedAt:Date.parse(day),createdAt:Date.parse('2026-12-11T00:00:00Z'),timezone:'Asia/Shanghai',...extra});
test('selection uses original capture time and timezone, not save/modified time',()=>{
 const rows=[m('a','2026-12-08T16:30:00Z'),m('b','2026-12-08T10:30:00Z'),m('c','2026-12-08T17:00:00Z','大理',{bookId:'trip-b'})];
 assert.deepEqual(plain(mj.select(rows,{bookId:'trip-a',from:'2026-12-09',to:'2026-12-09'})).map(v=>v.id),['a']);
 assert.equal(mj.day({attachments:[{capturedAt:'2026-12-06T01:00:00Z',sourceModifiedAt:1}],timezone:'Asia/Shanghai'}),'2026-12-06');
});
test('shared journal excludes every private record, including the current author',()=>{
 const rows=['private','members',undefined].map((visibility,i)=>m(String(i),'2026-12-08T10:00:00Z','大理',{visibility,journey_id:'shared-a',author_id:'myself'}));
 rows.push(m('foreign','2026-12-08T10:00:00Z','大理',{visibility:'members',journey_id:'shared-b'}));
 assert.deepEqual(plain(mj.select(rows,{sharedJourneyId:'shared-a'})).map(v=>v.id),['1']);
});
test('2–4 page clustering keeps every selected source, stable chronological order and no empty-photo filler',()=>{
 const rows=Array.from({length:12},(_,i)=>m(String(i),`2026-12-${String(1+i).padStart(2,'0')}T08:00:00Z`,i%2?'古城':'洱海'));
 for(const count of [2,3,4]){const groups=plain(mj.group(rows,count));assert.equal(groups.length,count);assert.deepEqual(groups.flat().map(x=>x.id),rows.map(x=>x.id));}
 const single=plain(mj.draft([rows[0]],{count:4,title:'一段回忆'}));assert.equal(single.pages.length,2);assert.equal(single.pages[1].momentId,'');assert.equal(single.compilation.method,'local');
});
test('local grouping uses original GPS even when every imported photo has the same generic place name',()=>{
 const rows=Array.from({length:4},(_,i)=>m(String(i),'2026-12-06T08:'+String(i*10).padStart(2,'0')+':00Z','拍摄位置',{location:{latitude:i<3?25.61+i*.0001:25.78,longitude:100.25,provenance:'exif'}}));
 assert.deepEqual(plain(mj.group(rows,2)).map(g=>g.map(v=>v.id)),[['0','1','2'],['3']]);
 const uncertain=rows.map(row=>({...row,location:{...row.location,accuracy:10000}}));
 assert.deepEqual(plain(mj.group(uncertain,2)).map(g=>g.map(v=>v.id)),[['0','1'],['2','3']]);
 assert.equal(plain(mj.draft(rows,{count:2})).pages[0].sourceMoment.location.provenance,'exif');
});
test('journal carries original text/transcript and never invents weather or rewrites sources',()=>{
 const row=m('source','2026-12-06T08:00:00Z','古城',{body:'路过一扇蓝色的门。',attachments:[{kind:'audio',file:'audio-key',transcript:'朋友说下次还来这里。'}]});
 const before=JSON.stringify(row),book=plain(mj.draft([row],{title:'蓝色的门',count:2}));
 assert.equal(JSON.stringify(row),before);assert.match(book.pages[0].text,/朋友说下次/);assert.equal(book.pages[0].weather,'');assert.equal(book.pages[0].emotion,'');assert.equal(book.pages[0].audioSource.id,'source');
 assert.ok(book.pages.every(p=>!p.stickers.some(s=>['sun','smile','cloud'].includes(s.type))));
});
test('AI digest refuses missing clusters and unsupported facts, preserving reviewable local originals',()=>{
 const clusters=[{id:'a',text:'今天雨后散步，很平静。',place:'大理',weather:''}];
 const good={pages:[{cluster_id:'a',caption:'雨后散步',place:'大理',weather:'雨后',emotion:'平静'}]};
 assert.equal(mj.validateDigest(good,clusters)[0].caption,'雨后散步');
 assert.throws(()=>mj.validateDigest({pages:[]},clusters));
 assert.throws(()=>mj.validateDigest({pages:[{...good.pages[0],weather:'晴朗'}]},clusters));
 assert.throws(()=>mj.validateDigest({pages:[{...good.pages[0],cluster_id:'foreign'}]},clusters));
});
test('generated media, title, text and audio zones stay disjoint with long mixed material',()=>{
 const studio=context.JournalStudio;
 for(const audio of [false,true])for(const has of [false,true]){
  const page={layout:has?'magazine':'verse',compilationLayout:{version:1,audio}},g=studio.compilationGeometry(page,has);
  const media={x:g.media.x-g.media.w/2,y:g.media.y-g.media.h/2,w:g.media.w,h:g.media.h};
  const rects=[g.title,g.body,...(has?[media]:[]),...(audio?[g.audio]:[])];
  for(const r of rects)assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=studio.W&&r.y+r.h<=studio.H);
  for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i],b=rects[j];assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'compiled zones must not overlap');}
  const source=m('long','2026-12-06T08:00:00Z','很长的地名'.repeat(16),{body:'多语种记录🙂。'.repeat(1000),type:has?'photo':'text',...(audio?{attachments:[{kind:'audio',file:'sound',transcript:'原始声音文字'}]}:{})});
  const book=mj.draft([source],{count:4});assert.equal(book.pages[0].text.includes(source.body),true);assert.ok(book.pages[0].title.length<29);assert.equal(book.pages[0].stickers.length,0);
 }
});
test('server model validator also rejects hallucinated weather and cross-cluster captions',async()=>{
 const env={AI_MODEL_ENABLED:'true',AI_PROVIDER:'qwen',DASHSCOPE_API_KEY:'test-not-a-real-key'},clusters=[{id:'a',text:'湖边散步。',place:'洱海',weather:''}];
 const fetcher=pages=>async()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({pages})}}]}),{headers:{'Content-Type':'application/json'}});
 assert.equal(await domesticJSON(env,'journal_digest',{clusters},fetcher([{cluster_id:'a',caption:'湖边散步',weather:'晴朗'}])),null);
 assert.equal((await domesticJSON(env,'journal_digest',{clusters},fetcher([{cluster_id:'a',caption:'湖边散步',place:'洱海',weather:'',emotion:''}]))).pages[0].caption,'湖边散步');
});

test('extractive tags never turn negated or hypothetical source phrases into facts',async()=>{
 const row=m('negated','2026-12-06T08:00:00Z','古城',{body:'今天并不开心，也不是晴天。希望明天晴朗，如果有微风会更好。'});
 const book=plain(mj.draft([row],{count:2}));assert.equal(book.pages[0].weather,'');assert.equal(book.pages[0].emotion,'');assert.equal(book.pages[0].text,row.body);
 const clusters=[{id:'a',text:row.body,place:'古城',weather:''}],bad={pages:[{cluster_id:'a',caption:'今天并不开心',place:'古城',weather:'晴天',emotion:'开心'}]};
 assert.throws(()=>mj.validateDigest(bad,clusters));
 assert.doesNotThrow(()=>mj.validateDigest({pages:[{...bad.pages[0],weather:'',emotion:'并不开心'}]},clusters));
 const env={AI_MODEL_ENABLED:'true',AI_PROVIDER:'qwen',DASHSCOPE_API_KEY:'test-not-a-real-key'};
 const fetcher=async()=>new Response(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify(bad)}}]}),{headers:{'Content-Type':'application/json'}});
 assert.equal(await domesticJSON(env,'journal_digest',{clusters},fetcher),null);
});

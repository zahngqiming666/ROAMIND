import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const bookSource=await readFile(new URL('../mobile-review/book.js',import.meta.url),'utf8');
const appSource=await readFile(new URL('../mobile-review/app.js',import.meta.url),'utf8');
const actionsSource=await readFile(new URL('../mobile-review/moment-actions.js',import.meta.url),'utf8');
const prefix='roamind.journal-studio.v1.',localKey='roamind.light-review.v2';
const source={id:'only-this',type:'text',title:'桥上的风',body:'第一段原文',trip:'one',bookId:'one',annotations:[{text:'私人的批注'}],remark:'私人备注'};
const another={id:'other',type:'photo',title:'不能分享的另一条',file:'private-other',trip:'one'};
function storage(initial={}){
 const values=new Map(Object.entries(initial));let writes=0,failAt=0,permanent=false;
 return {get length(){return values.size},key:i=>[...values.keys()][i],getItem:key=>values.has(key)?values.get(key):null,setItem(key,value){writes++;if(writes===failAt||permanent&&writes>=failAt)throw new Error('QuotaExceeded');values.set(key,String(value))},removeItem:key=>values.delete(key),failAfter:(n,always=false)=>{failAt=writes+n;permanent=always},allow:()=>{failAt=0;permanent=false},dump:()=>Object.fromEntries(values)};
}
function fixture(){
 const one={id:'one',trip:'one',title:'原行程',template:'lake',pages:[{id:'p1',momentId:source.id,title:source.title,text:source.body,strokes:[{color:'red'}]},{id:'p2',momentId:source.id,title:'手账自己的标题',text:'手账独立改写',notes:[{text:'旁注'}]},{id:'p3',momentId:another.id,title:'另一页',text:'保留'}]};
 const two={id:'two',trip:'two',title:'目标行程',template:'town',pages:[]};
 const state={moments:structuredClone([source,another])};
 const localStorage=storage({[localKey]:JSON.stringify(state),[prefix+'one']:JSON.stringify(one),[prefix+'two']:JSON.stringify(two)});
 const context={console,JSON,Map,Set,WeakMap,Date,crypto:{randomUUID:()=>Math.random().toString(36).slice(2)},localStorage,localKey,momentRecoveryBlocked:false,store:state,seed:[],clean:String,toast(){},RoamindBooks:{list:()=>[]},JournalDesign:{widgets:{}},ItineraryModel:{dateFor:()=>true},window:{addEventListener(){}}};
 context.window.window=context.window;vm.createContext(context);vm.runInContext(bookSource,context);
 return {context,books:context.window.JourneyBooks,localStorage};
}

test('editing updates the source and unchanged book text while preserving custom book writing and annotations',()=>{
 const {context,books}=fixture();assert.equal(books.changeMoment(source.id,{kind:'edit',title:'新标题',body:'新的完整原文'}),true);
 const m=context.store.moments.find(m=>m.id===source.id);assert.equal(m.title,'新标题');assert.equal(m.remark,'私人备注');assert.equal(m.annotations[0].text,'私人的批注');
 const pages=books.get('one').pages;assert.equal(pages[0].text,'新的完整原文');assert.equal(pages[0].strokes[0].color,'red');assert.equal(pages[1].text,'手账独立改写');assert.equal(pages[1].title,'手账自己的标题');assert.equal(pages[2].momentId,another.id);
});

test('moving changes only source ownership and preserves independent book pages',()=>{
 const {context,books}=fixture(),before=JSON.stringify(books.get('one').pages);
 assert.equal(books.changeMoment(source.id,{kind:'move',trip:'two'}),true);
 assert.equal(context.store.moments[0].bookId,'two');assert.equal(context.store.moments[0].trip,'two');assert.equal(context.store.moments[0].bookTitle,'目标行程');assert.equal(JSON.stringify(books.get('one').pages),before);
 assert.equal(books.changeMoment(source.id,{kind:'move',trip:'missing'}),false);assert.equal(context.store.moments[0].trip,'two');
});

test('deleting removes only the selected moment and its book references',()=>{
 const {context,books}=fixture();assert.equal(books.changeMoment(source.id,{kind:'delete'}),true);
 assert.equal(context.store.moments.length,1);assert.equal(context.store.moments[0].id,another.id);assert.equal(books.get('one').pages.length,1);assert.equal(books.get('one').pages[0].momentId,another.id);
});

test('failure during book write restores persistent records and does not mutate memory',()=>{
 const {context,books,localStorage}=fixture(),before=localStorage.dump(),momentBefore=JSON.stringify(context.store),pagesBefore=JSON.stringify(books.get('one'));
 localStorage.failAfter(3);assert.equal(books.changeMoment(source.id,{kind:'delete'}),false);
 assert.deepEqual(localStorage.dump(),before);assert.equal(JSON.stringify(context.store),momentBefore);assert.equal(JSON.stringify(books.get('one')),pagesBefore);
});

test('failure to stage the recovery journal leaves the original data untouched',()=>{
 const {context,books,localStorage}=fixture(),before=localStorage.dump();localStorage.failAfter(1);
 assert.equal(books.changeMoment(source.id,{kind:'edit',title:'new',body:'new'}),false);assert.deepEqual(localStorage.dump(),before);assert.equal(context.store.moments[0].title,source.title);
});

test('a failed rollback blocks further writes until startup recovery, preserving the pending original data',()=>{
 const {context,books,localStorage}=fixture();localStorage.failAfter(3,true);
 assert.equal(books.changeMoment(source.id,{kind:'delete'}),false);assert.equal(context.momentRecoveryBlocked,true);assert.ok(localStorage.getItem(localKey+'.moment-transaction'));
 localStorage.allow();assert.equal(books.create({title:'不能覆盖恢复资料的行程'}),null);assert.equal(books.changeMoment(source.id,{kind:'move',trip:'two'}),false);
 const elements=new Map(),document={getElementById(id){if(!elements.has(id))elements.set(id,{textContent:'{}'});return elements.get(id)}};
 localStorage.failAfter(1,true);
 const restarted={console,JSON,Map,Set,WeakMap,Date,localStorage,document,window:{},URL,clearTimeout,setTimeout};vm.createContext(restarted);vm.runInContext(appSource+'\nglobalThis.trySave=save;globalThis.inspect=()=>({store,momentRecoveryBlocked});',restarted);
 assert.equal(restarted.inspect().momentRecoveryBlocked,true);localStorage.allow();const pending=localStorage.getItem(localKey+'.moment-transaction');assert.equal(restarted.trySave(),false);assert.equal(localStorage.getItem(localKey+'.moment-transaction'),pending);
 const recovered={...restarted};vm.createContext(recovered);vm.runInContext(appSource+'\nglobalThis.inspect=()=>({store,momentRecoveryBlocked});',recovered);
 assert.equal(recovered.inspect().momentRecoveryBlocked,false);assert.ok(recovered.inspect().store.moments.some(m=>m.id===source.id));assert.equal(localStorage.getItem(localKey+'.moment-transaction'),null);
});

test('startup recovers an interrupted moment change before loading the source records',()=>{
 const before={moments:[source,another],referenceSamples:true,lakePhotoSamples:true};
 const localStorage=storage({[localKey]:JSON.stringify({moments:[another],referenceSamples:true,lakePhotoSamples:true}),[prefix+'one']:'changed',[localKey+'.moment-transaction']:JSON.stringify({version:1,before:[{key:localKey,value:JSON.stringify(before)},{key:prefix+'one',value:'original-book'}]})});
 const elements=new Map(),document={getElementById(id){if(!elements.has(id))elements.set(id,{textContent:'{}'});return elements.get(id)}};
 const context={console,JSON,Map,Set,WeakMap,Date,localStorage,document,window:{},URL,clearTimeout,setTimeout};vm.createContext(context);vm.runInContext(appSource+'\nglobalThis.inspect=()=>({store,momentRecoveryBlocked});',context);
 assert.equal(context.inspect().momentRecoveryBlocked,false);assert.equal(context.inspect().store.moments[0].id,source.id);assert.equal(localStorage.getItem(prefix+'one'),'original-book');assert.equal(localStorage.getItem(localKey+'.moment-transaction'),null);
});

function exportFixture(mime='audio/mp4'){
 const canvases=[],requests=[];
 const document={getElementById:()=>null,fonts:{ready:Promise.resolve()},createElement(type){assert.equal(type,'canvas');const canvas={width:0,height:0,rows:[],getContext(){return context},toBlob(done){done(new Blob(['card'],{type:'image/png'}))}};const context={font:'',measureText(text){return {width:Array.from(text).length*38}},fillText(text,x,y){canvas.rows.push({text,font:this.font,y})},fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}};canvases.push(canvas);return canvas}};
 const bytes=new Uint8Array([1,4,6,9,20]);
 const context={console,document,window:{},store:{moments:[source,another]},mediaArt:{},clean:String,Blob,WeakSet,Set,Map,Array,File:globalThis.File,URL,fetch:async path=>{requests.push(path);return {ok:true,blob:async()=>new Blob([bytes],{type:mime})}},fileURL:async key=>'blob:'+key};vm.createContext(context);vm.runInContext(actionsSource,context);
 return {actions:context.window.MomentActions,canvases,requests,bytes};
}

test('single moment media export includes its original attachments only and preserves the file bytes',async()=>{
 const {actions,requests,bytes}=exportFixture();const items=actions.mediaItems({id:source.id,type:'audio',file:'chosen-audio',title:source.title,poster:'fake-thumbnail',attachments:[{kind:'audio',file:'chosen-audio'},{kind:'photo',file:'chosen-photo'}]});
 assert.deepEqual(Array.from(items,item=>item.file),['chosen-audio','chosen-photo']);const file=await actions.originalFile(items[0]);assert.deepEqual(new Uint8Array(await file.blob.arrayBuffer()),bytes);assert.deepEqual(requests,['blob:chosen-audio']);assert.match(file.filename,/\.m4a$/);assert.equal(file.blob.type,'audio/mp4');
});

test('long text is split into complete sharing cards with every body character above the footer',async()=>{
 const {actions,canvases}=exportFixture();const body='山间走了很久，仍然记得桥上的风。'.repeat(550)+'最后这一句也必须保留。';
 const cards=await actions.textCards({...source,body,place:'洱海西岸',date:'2026年12月5日 16:20'});assert.ok(cards.length>1);
 const pages=canvases.filter(canvas=>canvas.width===1080),rows=pages.flatMap(page=>page.rows.filter(row=>row.font.startsWith('400 38px')));
 assert.equal(rows.map(row=>row.text).join(''),body);
 for(const page of pages)for(const row of page.rows.filter(row=>row.font.startsWith('400 38px')))assert.ok(row.y+40<page.height-162,'body must stay above the footer');
});

test('a text moment shares its complete branded cards and attached original recording, without other records',async()=>{
 const {actions,requests,bytes}=exportFixture();
 const files=await actions.prepareShare({...source,soundFile:'chosen-recording',attachments:[{kind:'audio',file:'chosen-recording',name:'桥上的风.m4a'}]});
 assert.equal(files.length,2);assert.equal(files[0].blob.type,'image/png');assert.equal(files[1].blob.type,'audio/mp4');assert.deepEqual(new Uint8Array(await files[1].blob.arrayBuffer()),bytes);assert.deepEqual(requests,['blob:chosen-recording']);
});

test('export retains imported AVIF and FLAC bytes and uses original names for additional media MIME types',async()=>{
 for(const [mime,name,suffix] of [['image/avif','相片.avif','avif'],['audio/flac','现场.flac','flac'],['audio/x-custom','现场.custom','custom'],['','现场.flac','flac']]){
  const {actions,bytes}=exportFixture(mime),items=actions.mediaItems({type:'audio',title:'片刻标题',file:'chosen',attachments:[{kind:'audio',file:'chosen',name}]});
  const file=await actions.originalFile(items[0]);assert.ok(file.filename.endsWith('.'+suffix));assert.deepEqual(new Uint8Array(await file.blob.arrayBuffer()),bytes);assert.equal(file.blob.type,mime||'audio/flac');
 }
 const {actions}=exportFixture('text/html');await assert.rejects(()=>actions.originalFile({file:'not-media',name:'payload.html'}),/媒体格式/);
});

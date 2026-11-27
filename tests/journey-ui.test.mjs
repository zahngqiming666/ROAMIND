import test from 'node:test';
import assert from 'node:assert/strict';

const helpers = await import('../web/journey-drafts.js').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});
const ui = await import('../web/journeys-ui.js').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});
const use = name => { assert.equal(typeof helpers[name], 'function', `${name} must exist`); return helpers[name]; };
function storage() { const values = new Map(); return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)}; }
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
test('content wall and fullscreen detail share a safe motion key while metadata stays in an inspector',async()=>{
 const moment={id:'moment-one',author_id:'a',text:'落日之后',original_text:'落日之后',media_ids:[],time_precision:'unknown'};
 ui.initJourneys(context(async path=>path.startsWith('/moments?')?{items:[moment]}:{item:moment}));
 const wall=await ui.journeyPage('moments',['moments']),detail=await ui.journeyPage('moment',['moment','moment-one']);
 assert.match(wall,/data-motion-key="moment-moment-one"/);assert.match(detail,/data-motion-key="moment-moment-one"/);
 assert.match(detail,/jx-focus-stage/);assert.match(detail,/jx-detail-inspector/);assert.match(detail,/jx-original/);
 assert.doesNotMatch(wall,/属于你自己的记录，不必写成完整故事/);
});
test('collection defaults to continuous reading and exposes canvas without expanding dates',async()=>{
 ui.initJourneys(context(async path=>path.includes('/moments?')?{items:[{id:'real',text:'实际记录'}]}:{item:{id:'j',customer_id:'a',title:'沿海',timezone:'UTC'},role:'owner'}));
 const html=await ui.journeyPage('journey',['journey','j']);assert.match(html,/jx-timeline/);assert.match(html,/data-action="jx-view-timeline"[^>]*aria-selected="true"/);assert.match(html,/jx-view-canvas/);assert.match(html,/jx-collection-menu/);
 await ui.journeyAction({dataset:{action:'jx-view-canvas',id:'j'}});const canvas=await ui.journeyPage('journey',['journey','j']);assert.match(canvas,/data-canvas-id="j"/);assert.equal((canvas.match(/data-moment-id="real"/g)||[]).length,1);
});
test('record composer initially shows prose and media while optional metadata is progressively disclosed',async()=>{
 let markup='';const c=context(async()=>({items:[]}));c.dialog=(_title,html)=>{markup=html;};ui.initJourneys(c);
 await ui.journeyAction({dataset:{action:'jx-record'}});assert.match(markup,/jx-compose-tools/);assert.match(markup,/<details class="jx-compose-option[^>]*data-compose-field="emotion"/);assert.match(markup,/name="visibility"/);assert.match(markup,/jx-media-files/);assert.match(markup,/私密保存/);
});
function context(api, owner='a') { return {api,esc,offline:false,state:{me:owner?{customer:{id:owner}}:null},icon:()=>'',dialog(){},toast(){},refresh:async()=>{},render:async()=>{},needLogin:()=>'<a href="#login">登录</a>'}; }

test('new capture in a journey uses the same timezone for its current clock and offset',async()=>{
 let markup='';const c=context(async path=>path.includes('/moments?')?{items:[]}:{item:{id:'zone-journey',customer_id:'zone-owner',timezone:'America/New_York',title:'时区验证'},role:'owner'},'zone-owner');c.dialog=(_title,body)=>{markup=body;};ui.initJourneys(c);
 await ui.journeyPage('journey',['journey','zone-journey']);await ui.journeyAction({dataset:{action:'jx-record',id:'zone-journey'}});
 const value={text:'跨时区留下的一刻',time_precision:'exact'};for(const key of ['timezone','local_date','local_time','utc_offset'])value[key]=markup.match(new RegExp('name="'+key+'"[^>]*value="([^"]*)"'))?.[1];
 assert.equal(value.timezone,'America/New_York');assert.doesNotThrow(()=>helpers.momentPayload(value));
});

test('invalid author records expose an escaped local recovery download without restoring edit or original cloud prose',async()=>{
 const item={id:'m',author_id:'a',_local_status:'invalid',_unsent_archive:{changes:{text:'  本机新输入 <script>\n ',emotion:'想家'},saved_at:'2026-11-05T00:00:00Z'}};
 ui.initJourneys(context(async()=>({item})));
 const html=await ui.journeyPage('moment',['moment','m']);
 assert.match(html,/jx-unsent-recovery/);assert.match(html,/本机新输入 &lt;script&gt;/);assert.match(html,/jx-download-unsent/);
 assert.doesNotMatch(html,/jx-edit-moment|jx-original|jx-conflict-copy/);
 ui.initJourneys(context(async()=>({item:{...item,_unsent_archive:null}})));
 assert.doesNotMatch(await ui.journeyPage('moment',['moment','m']),/jx-unsent-recovery|jx-download-unsent/);
});

test('private drafts remain isolated by account and retain original whitespace on failed or cancelled work', () => {
  const make = use('createDraftStore'), store = make(storage());
  store.write('a','moment','new',{text:'  这是原文\n ',client_id:'stable-a'});
  assert.equal(store.read('b','moment','new'),null);
  store.write('b','moment','new',{text:'另一位的草稿'});
  assert.equal(store.read('a','moment','new').text,'  这是原文\n ');
  store.remove('a','moment','new');
  assert.equal(store.read('a','moment','new'),null);
  assert.equal(store.read('b','moment','new').text,'另一位的草稿');
  assert.throws(()=>store.write('', 'moment','new',{text:'无账号'}));
});

test('failed device writes keep the newest in-memory draft and failed removal cannot revive stale content',()=>{
  const disk=storage();let blocked=false;
  const store=use('createDraftStore')({getItem:key=>disk.getItem(key),setItem:(key,value)=>{if(blocked)throw new Error('quota');disk.setItem(key,value);},removeItem:key=>{if(blocked)throw new Error('blocked');disk.removeItem(key);}});
  assert.equal(store.write('a','moment','new',{text:'旧稿'}),true);blocked=true;
  assert.equal(store.write('a','moment','new',{text:'  最新草稿\n '}),false);
  assert.equal(store.read('a','moment','new').text,'  最新草稿\n ');
  store.remove('a','moment','new');assert.equal(store.read('a','moment','new'),null);
});

test('composer payload preserves prose and approximate time without invented midnight or dates', () => {
  const payload = use('momentPayload');
  const result = payload({text:'  风很大\n ',emotion:' ',companions:'妈妈、朋友\n小陈',place_name:'河边',time_precision:'unknown',local_date:'2026-11-05',timezone:'Asia/Shanghai'});
  assert.equal(result.text,'  风很大\n ');assert.equal(result.local_date,null);assert.equal(result.occurred_at,null);
  assert.deepEqual(result.companions,['妈妈','朋友','小陈']);assert.equal(result.place.name,'河边');assert.equal(result.visibility,'private');
  assert.equal(payload({text:'六月',time_precision:'month',local_date:'2026-06'}).local_date,'2026-06');
  assert.throws(()=>payload({text:'日期错误',time_precision:'day',local_date:'2026-02-30'}));
});

test('manual coordinates alone form a valid private place Moment without a made-up blank flag',()=>{
 const result=helpers.momentPayload({text:'',latitude:'0',longitude:'174.76',time_precision:'unknown'});assert.deepEqual(result.place,{latitude:0,longitude:174.76});assert.equal(result.intentional_blank,false);
 assert.throws(()=>helpers.momentPayload({text:'',latitude:'',longitude:'174.76',time_precision:'unknown'}));
});

test('local media-only cards omit invented copy and coordinate-only cards show the entered coordinates',async()=>{
 ui.initJourneys(context(async()=>({items:[{id:'local-photo',text:'',media_ids:[],_media_draft:'new:photo',_media_pending:true,_local_status:'attachments'},{id:'coordinates',text:'',place:{latitude:0,longitude:0},media_ids:[]}],next_cursor:null})));
 const html=await ui.journeyPage('moments',['moments']);assert.doesNotMatch(html,/一段记录/);assert.match(html,/手动标注地点/);assert.match(html,/0, 0/);
});

test('wall time conversion respects selected timezone and rejects nonexistent or ambiguous DST times', () => {
  const convert = use('wallTimeToInstant');
  assert.equal(convert('2026-11-05','18:30','America/Los_Angeles'),'2026-11-06T02:30:00.000Z');
  assert.throws(()=>convert('2026-03-08','02:30','America/New_York'),/不存在/);
  assert.throws(()=>convert('2026-11-01','01:30','America/New_York'),/重复/);
  assert.equal(convert('2026-11-01','01:30','America/New_York','-04:00'),'2026-11-01T05:30:00.000Z');
  assert.equal(convert('2026-11-01','01:30','America/New_York','-05:00'),'2026-11-01T06:30:00.000Z');
});

test('quick notes use a stable private Journey identity across retries and storage reloads', async () => {
  const ensure = use('ensureQuickJourney'), store = use('createDraftStore')(storage());
  const rows=new Map(),created=[];
  const api=async(path,method='GET',body)=>{
    if(method==='POST'){created.push(body);let row=rows.get(body.client_id);if(!row){row={...body,id:'quick',visibility:'private'};rows.set(body.client_id,row);}return {item:row};}
    return {item:[...rows.values()][0]};
  };
  const one=await ensure(api,'a',store),two=await ensure(api,'a',store);
  assert.equal(one.id,two.id);assert.equal(rows.size,1);assert.equal(created[0].title,'随手记');assert.ok(created[0].client_id);
  assert.equal(store.read('b','quick','container'),null);
});

test('account changes during quick Journey creation stop the continuation', async()=>{
  const ensure=use('ensureQuickJourney'),store=use('createDraftStore')(storage());let active='a';
  await assert.rejects(()=>ensure(async()=>{active='b';return {item:{id:'a-private'}};},'a',store,()=>active==='a'),/账号/);
  assert.equal(store.read('b','quick','container'),null);
});

test('personal archive requires login and empty account contains no invented media or stats',async()=>{
  assert.equal(typeof ui.initJourneys,'function');
  let calls=0;ui.initJourneys(context(async()=>{calls++;return {items:[],next_cursor:null};},null));
  assert.match(await ui.journeyPage('home',['home']),/登录/);assert.equal(calls,0);
  const config=context(async()=>({items:[],next_cursor:null}));ui.initJourneys(config);
  assert.doesNotMatch(await ui.journeyPage('home',['home']),/example\/index\.html/);
  config.state.config={demo_content_enabled:true};
  const html=await ui.journeyPage('home',['home']);
  assert.match(html,/data-journey-screen="moments"/);assert.match(html,/新建手账/);
  const demo = html.match(/<a class="jx-field-book[^"]*"[^>]*>[\s\S]*?<\/a>/)?.[0];
  assert.match(demo, /游心示例手账/);
  assert.match(demo, /href="\/example\/index.html"/);
  assert.doesNotMatch(html.replace(demo,"").replace(/<nav class="rm-section-bar"[\s\S]*?<\/nav>/,""),/<img|10,000|成长|连续打卡/);
});

test('archive escapes recorded text and follows server cursors without duplicate cards',async()=>{
  assert.equal(typeof ui.initJourneys,'function');let calls=[];
  ui.initJourneys(context(async path=>{calls.push(path);return path.includes('cursor=')?{items:[{id:'m1',author_id:'a',text:'<script>危险</script>',time_precision:'unknown'},{id:'m2',author_id:'a',text:'后来'}],next_cursor:null}:{items:[{id:'m1',author_id:'a',text:'<script>危险</script>',time_precision:'unknown'}],next_cursor:'next|2'};}));
  let html=await ui.journeyPage('moments',['moments']);assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
  await ui.journeyAction({dataset:{action:'jx-more',key:'moments'}});
  html=await ui.journeyPage('moments',['moments']);
  assert.equal((html.match(/href="#moment\/m1"/g)||[]).length,1);assert.match(html,/#moment\/m2/);assert.ok(calls.some(p=>p.includes('cursor=')));
});

test('overlapping renders await the same pending archive request instead of publishing a false empty state',async()=>{
  let finish,calls=0;const response=new Promise(resolve=>finish=resolve);
  ui.initJourneys(context(async path=>{if(path==='/journey-capture-context')return {pending_count:0,pending:[],last_location:null};calls++;return response;}));
  const first=ui.journeyPage('moments',['moments']),second=ui.journeyPage('moments',['moments']);
  finish({items:[{id:'retained',text:'旅程删除后仍保留的记录'}],next_cursor:null});
  const pages=await Promise.all([first,second]);assert.equal(calls,1);
  for(const html of pages){assert.match(html,/data-moment-id="retained"/);assert.doesNotMatch(html,/第一段记录/);}
});

function composer(values={},id='') {
  const error={textContent:''},submit={disabled:false};
  const controls=Object.fromEntries(Object.entries({text:'原文',timezone:'Asia/Shanghai',time_precision:'unknown',...values}).map(([name,value])=>[name,{value,checked:value===true}]));
  return {id:'jx-moment-form',dataset:{owner:'a',id,version:id?'1':'',clientId:Math.random().toString(),visibility:'private'},elements:{namedItem:name=>controls[name]},querySelector:()=>error,querySelectorAll:()=>[submit],error,controls};
}
test('visibility choice updates the collapsed summary as well as the actual saved audience',async()=>{
 ui.initJourneys(context(async()=>({items:[]})));const form=composer({visibility:'members'}),summary={textContent:'仅自己 · 可见范围'},notice={textContent:''},submit={textContent:''};form.querySelector=selector=>selector.includes('data-compose-field')?summary:selector==='.jx-privacy-notice'?notice:selector==='button[type="submit"]'?submit:null;
 await ui.journeyChange({name:'visibility',closest:()=>form});assert.equal(summary.textContent,'对同行可见 · 可见范围');assert.equal(submit.textContent,'保存给同行');
 form.controls.visibility.value='private';await ui.journeyChange({name:'visibility',closest:()=>form});assert.equal(summary.textContent,'仅自己 · 可见范围');
});

test('saving from a paged gallery retains the loaded reading window',async()=>{
 const rows=Array.from({length:72},(_,i)=>({id:'m'+i,author_id:'a',text:'记录 '+i,media_ids:[]}));let rendered='';
 const c=context(async(path,method='GET')=>{if(method==='POST')return {item:{id:'new'}};const u=new URL(path,'https://test.local'),offset=Number(u.searchParams.get('cursor')||0);return {items:rows.slice(offset,offset+24),next_cursor:offset+24<rows.length?String(offset+24):null};});
 c.render=async()=>{rendered=await ui.journeyPage('moments',['moments']);};ui.initJourneys(c);await c.render();await ui.journeyAction({dataset:{action:'jx-more',key:'moments'}});await ui.journeyAction({dataset:{action:'jx-more',key:'moments'}});assert.match(rendered,/data-moment-id="m60"/);
 await ui.journeySubmit(composer({text:'新的片刻',journey_id:'j'}));assert.match(rendered,/data-moment-id="m60"/);assert.equal((rendered.match(/data-moment-id=/g)||[]).length,72);
});
test('actual repeated quick-save path uses GET for its existing container and preserves failed draft for retry',async()=>{
  const calls=[];let fail=true,posts=0;
  ui.initJourneys(context(async(path,method='GET',body)=>{
    calls.push({path,method,body});
    if(path==='/journeys'&&method==='POST')return {item:{id:'quick'}};
    if(path==='/journeys/quick'){assert.equal(method,'GET');return {item:{id:'quick'}};}
    if(path==='/journeys/quick/moments'){posts++;if(fail){fail=false;throw new Error('暂时离线');}return {item:{id:'saved-'+posts}};}
    throw new Error('unexpected '+path);
  }));
  const first=composer({text:'  原文\n '});await ui.journeySubmit(first);
  assert.match(first.error.textContent,/离线/);assert.equal(first.controls.text.value,'  原文\n ');assert.equal(first.dataset.busy,'false');
  await ui.journeySubmit(first);await ui.journeySubmit(composer({text:'第二次记录'}));
  assert.equal(posts,3);assert.equal(calls.filter(c=>c.path==='/journeys'&&c.method==='POST').length,1);
  assert.ok(calls.filter(c=>c.path==='/journeys/quick').every(c=>c.method==='GET'));
});

test('editing prose or place name retains existing place metadata while explicit clearing removes it',async()=>{
  const place={name:'海边',label:'旧标签',country:'PT',region:'Porto',address:'海岸路',source:'manual',latitude:41.1,longitude:-8.6};let patch;
  ui.initJourneys(context(async(path,method,body)=>method==='PATCH'?(patch=body,{item:{id:'m'}}):{item:{id:'m',author_id:'a',text:'以前',place,time_precision:'unknown',timezone:'Asia/Shanghai',version:1}}));
  await ui.journeyAction({dataset:{action:'jx-edit-moment',id:'m'}});
  await ui.journeySubmit(composer({text:'新的文字',place_name:'海边'},'m'));assert.deepEqual(patch.place,place);
  await ui.journeyAction({dataset:{action:'jx-edit-moment',id:'m'}});
  await ui.journeySubmit(composer({text:'新的文字',place_name:'远处海边'},'m'));assert.deepEqual(patch.place,{...place,name:'远处海边'});
  await ui.journeyAction({dataset:{action:'jx-edit-moment',id:'m'}});
  await ui.journeySubmit(composer({text:'新的文字',place_name:''},'m'));assert.equal(patch.place,null);
});

test('a late input from the prior editor cannot copy media associations from the newly opened record',async()=>{
 const disk=storage(),previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{value:disk,configurable:true});
 try{
  ui.initJourneys(context(async path=>{const id=path.endsWith('/old')?'old':'new';return {item:{id,author_id:'a',text:id,media_ids:[id+'-asset'],time_precision:'unknown',version:1}};}));
  await ui.journeyAction({dataset:{action:'jx-edit-moment',id:'old'}});const oldForm=composer({text:'旧编辑器仍有输入'},'old');
  await ui.journeyAction({dataset:{action:'jx-edit-moment',id:'new'}});ui.journeyInput({closest:()=>oldForm});
  const saved=helpers.createDraftStore(disk).read('a','moment','old');assert.deepEqual(saved.media_ids,['old-asset']);
 }finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});

test('discarded empty composer does not show a draft banner, but meaningful original text does',async()=>{
 const disk=storage(),previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{value:disk,configurable:true});
 try{
  const store=helpers.createDraftStore(disk);store.write('a','moment','new',{text:'  ',timezone:'Asia/Shanghai',time_precision:'unknown',client_id:'empty'});
  ui.initJourneys(context(async()=>({items:[],next_cursor:null})));assert.doesNotMatch(await ui.journeyPage('home',['home']),/jx-draft-notice/);
  store.write('a','moment','new',{text:'  留下这句话\n ',timezone:'Asia/Shanghai',time_precision:'unknown',client_id:'empty'});assert.match(await ui.journeyPage('home',['home']),/jx-draft-notice/);
 }finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});

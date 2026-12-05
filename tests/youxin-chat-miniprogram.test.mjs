import {miniReplyRequire} from './miniprogram-reply-fixture.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
// Mocked wx and model transport: these checks do not replace WeChat runtime testing.
const root=new URL('../miniprogram/',import.meta.url);
const readSource=file=>fs.readFileSync(new URL(file,root),'utf8');
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
function direct(){
 let definition,throwNext=false;const jobs=[];const app={};
 const settings=()=>({provider:'deepseek',model:'deepseek-flash',hasKey:true,consent:false});
 const gateway={settings,config:{deepseek:{model:'deepseek-flash'},qwen:{model:'qwen'}},forget(){},save(){return settings();},call(options){if(throwNext){throwNext=false;throw Error('供应商暂时不可达');}const d=deferred();const job={...d,options,result:d.promise,stopped:false,stop(){this.stopped=true;}};jobs.push(job);return job;}};
 const wx={getWindowInfo:()=>({windowHeight:700}),nextTick:fn=>fn(),createSelectorQuery:()=>({in(){return this;},select(){return this;},boundingClientRect(fn){fn({height:400});return this;},exec(){}}),hideKeyboard(){},navigateBack(){},setClipboardData(){}};
 const modules={'../../utils/assistant-display':miniReplyRequire('./assistant-display'),'./personal-model':gateway,'../../utils/edition-preview':true,'../../utils/appearance':{registerPage:p=>{definition=p;}},'../../utils/youxin-start':{welcome:()=> '欢迎',adoptTravel(){}},'../../utils/journal-design':{prompt:()=> 'design',parse:x=>x},'../../utils/field-books':{list:()=>[]},'../../utils/edition-library':{list:()=>[]}};
 vm.runInNewContext(readSource('pages/companion/direct.js'),{require:path=>{assert.ok(path in modules,path);return modules[path];},wx,getApp:()=>app});
 const p={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch);}};p.onLoad();p.onShow();
 return{p,jobs,throwNext(){throwNext=true;}};
}
test('direct: stopping and retrying rejects old chunks and old completion',async()=>{
 const {p,jobs}=direct();p.input({detail:{value:'第一句'}});const first=p.send();jobs[0].options.append('旧回答');assert.equal(p.data.stream,'旧回答');p.stop();assert.equal(p.data.message,'第一句');assert.equal(p.data.busy,false);assert.equal(jobs[0].stopped,true);
 p.input({detail:{value:'第二句'}});const second=p.send();jobs[1].options.append('新回答');jobs[0].options.append('不能出现');jobs[0].resolve({text:'旧结尾',provider:'test'});await first;
 assert.equal(p.data.stream,'新回答');assert.equal(p.data.busy,true);assert.equal(p.data.turns.length,0);
 jobs[1].resolve({text:'第二句的答复',provider:'test'});await second;assert.equal(p.data.turns.length,2);assert.equal(p.data.turns[0].text,'第二句');assert.equal(p.data.message,'');assert.equal(p.data.busy,false);
});
test('direct: synchronous transport failure releases composer and preserves draft',async()=>{
 const h=direct();h.p.input({detail:{value:'保留这一句'}});h.throwNext();await h.p.send();assert.equal(h.p.data.busy,false);assert.equal(h.p.data.error,true);assert.equal(h.p.data.message,'保留这一句');
 const retry=h.p.send();h.jobs[0].resolve({text:'收到',provider:'test'});await retry;assert.equal(h.p.data.turns.length,2);assert.equal(h.p.data.error,false);
});
test('direct: an unsuccessful turn can be retried once without duplicate user messages',async()=>{
 const {p,jobs}=direct();p.input({detail:{value:'去海边散步'}});const first=p.send();jobs[0].reject(Error('连接中断'));await first;assert.equal(p.data.message,'去海边散步');assert.equal(p.data.turns.length,0);
 const retry=p.send();jobs[1].resolve({text:'我们可以先想想哪段海岸。',provider:'test'});await retry;assert.equal(p.data.turns.length,2);
});
test('direct: scrolling up holds position while chunks arrive, latest resumes following',async()=>{
 const {p,jobs}=direct();p.input({detail:{value:'聊一段长旅程'}});const task=p.send();p.lastScrollTop=500;p.scrolled({detail:{scrollTop:100,scrollHeight:1200}});assert.equal(p.followLatest,false);assert.equal(p.data.showLatest,true);
 jobs[0].options.append('第一段');assert.equal(p.data.scrollTarget,'');p.latest();assert.equal(p.data.showLatest,false);const firstAnchor=p.data.scrollTarget;jobs[0].options.append('第一段，第二段');assert.notEqual(p.data.scrollTarget,firstAnchor);
 jobs[0].resolve({text:'完整回答',provider:'test'});await task;
});
test('direct: returning to the page cannot revive a hidden-page request',async()=>{
 const {p,jobs}=direct();p.input({detail:{value:'这一句稍后'}});const task=p.send();p.onHide();p.onShow();jobs[0].options.append('迟到的片段');jobs[0].resolve({text:'迟到的回复',provider:'test'});await task;
 assert.equal(p.data.stream,'');assert.equal(p.data.turns.length,0);assert.equal(p.data.message,'这一句稍后');assert.equal(p.data.busy,false);
});
test('direct: connection test leaves the chat draft and history intact',async()=>{
 const {p,jobs}=direct();p.input({detail:{value:'还没发送的想法'}});const task=p.test();jobs[0].options.append('测试数据');assert.equal(p.data.stream,'');jobs[0].resolve({text:'连接正常',provider:'test'});await task;assert.equal(p.data.message,'还没发送的想法');assert.equal(p.data.turns.length,0);assert.equal(p.data.status,'连接正常');
});
test('direct: journal generation never displays raw layout JSON and passes the complete layout to its parser',async()=>{
 const {p,jobs}=direct(),events=[];p.data.journal=true;p.layoutBrief={destination:'大理'};p.channel={emit:(name,value)=>events.push({name,value})};
 const raw='```json\n{"version":1,"pages":[{"title":"洱海"}]}\n```',task=p.send();jobs[0].options.append(raw);assert.equal(p.data.stream,'');
 jobs[0].resolve({text:'<think>不应显示</think>'+raw,provider:'DeepSeek'});await task;assert.equal(events[0].name,'layoutResult');assert.equal(events[0].value.design,raw);assert.equal(p.data.turns.length,0);
});
function home({featured}={}){
 let definition,audioCount=0;const events=[],navigation=[],scrolls=[];const source=deferred();const host={data:{accountId:'owner'},media:()=>({download:()=>source.promise})};const side={toggleRail(){this.data.railHidden=!this.data.railHidden;},railStart(){},railFinish(){}};
 const wx={createInnerAudioContext(){audioCount++;return{onEnded(){},onError(){},play(){},destroy(){}};},showToast(){},navigateTo(options){navigation.push(options);},pageScrollTo(options){scrolls.push(options);}};
 vm.runInNewContext(readSource('components/edition-home/index.js'),{Component:d=>{definition=d;},require:path=>path.endsWith('sidebar')?side:path.endsWith('edition-library')?{fetchFeatured:featured||(()=>Promise.resolve({card:null})),list:()=>[]}:{list:()=>[],date:()=> '2026-12-05'},wx,getCurrentPages:()=>[host]});
 const c={...definition.methods,data:{...structuredClone(definition.data),feed:[{id:'own',owned:true,kind:'audio',mediaId:'media'},{id:'example',owned:false,kind:'audio'}]},readyHome:true,setData(p,done){Object.assign(this.data,p);done?.();},triggerEvent(name,payload){events.push({name,payload});}};
 return{c,events,source,navigation,scrolls,audioCount:()=>audioCount};
}
test('home: long-press stops pending audio, opens management, and suppresses release taps',async()=>{
 const h=home();const e={currentTarget:{dataset:{id:'own',owned:true}}};const play=h.c.playOwned(e);h.c.manageMoment(e);h.source.resolve('/recording.mp3');await play;assert.equal(h.audioCount(),0);assert.equal(h.events.length,1);assert.equal(h.events[0].name,'managemoment');
 await h.c.playOwned(e);h.c.moment(e);assert.equal(h.audioCount(),0);assert.equal(h.events.length,1);
});
test('home: demo moments do not expose private management and plans do not toggle absent rails',()=>{
 const h=home();h.c.manageMoment({currentTarget:{dataset:{id:'example'}}});assert.equal(h.events.length,0);h.c.data.tab='plans';h.c.data.railHidden=false;h.c.toggleRail();assert.equal(h.c.data.railHidden,false);h.c.data.tab='all';h.c.toggleRail();assert.equal(h.c.data.railHidden,true);
});
function journey(){
 let definition;const base={};const wrappers={withGalleryPresentation:x=>x,withRecordComposer:x=>x,withUnreadBadge:x=>x,registerPage:x=>{definition=x;}};
 vm.runInNewContext(readSource('pages/journey/journey.js'),{require:path=>path.endsWith('/journeys')?()=>base:wrappers});
 const p={...definition,data:{accountId:'owner',view:'library'},toggleContext(){this.contextCalls=(this.contextCalls||0)+1;this.data.contextOpen=true;}};return p;
}
test('journey: management uses the selected owned moment and ignores account changes',async()=>{
 const p=journey();p.openMoment=async()=>{p.data.view='moment';p.data.selectedMoment={id:'moment',author_id:'owner'};};await p.editionManageMoment({detail:{id:'moment'}});assert.equal(p.contextCalls,1);
 p.data.contextOpen=false;const d=deferred();p.openMoment=()=>d.promise;const task=p.editionManageMoment({detail:{id:'moment'}});p.data.accountId='other';d.resolve();await task;assert.equal(p.contextCalls,1);
});
test('journey: an intervening ordinary tap cancels the pending management opening',async()=>{
 const p=journey();const d=deferred();p.openMoment=()=>d.promise;const manage=p.editionManageMoment({detail:{id:'one'}});p.editionMoment({detail:{id:'two'}});p.data.view='moment';p.data.selectedMoment={id:'one',author_id:'owner'};d.resolve();await manage;assert.equal(p.contextCalls,undefined);
});


test('direct: completing a multiline turn keeps the measured composer height until editing resumes',async()=>{
 const {p,jobs}=direct();p.inputRowHeight=132;p.input({detail:{value:'第一行\n第二行\n第三行'}});const task=p.send();assert.equal(p.data.composerFloor,132);jobs[0].resolve({text:'回复',provider:'test'});await task;assert.equal(p.data.message,'');assert.equal(p.data.composerFloor,132);p.input({detail:{value:'下一句'}});assert.equal(p.data.composerFloor,0);
});
test('home: duplicate native navigation is blocked and a completed attempt can be retried',()=>{
 const h=home();h.c.navigate('/pages/assistant/assistant');h.c.navigate('/pages/assistant/assistant');assert.equal(h.navigation.length,1);assert.equal(h.c.data.navigating,true);h.navigation[0].complete();h.c.navigate('/pages/assistant/assistant');assert.equal(h.navigation.length,2);
});
test('home: repeated tab taps keep position and returning to a tab restores its previous position',()=>{
 const h=home();h.c.rememberScroll(280);h.c.choose({currentTarget:{dataset:{key:'all'}}});assert.equal(h.scrolls.length,0);h.c.choose({currentTarget:{dataset:{key:'books'}}});h.c.rememberScroll(90);h.c.choose({currentTarget:{dataset:{key:'all'}}});assert.equal(h.scrolls.at(-1).scrollTop,280);
});
test('home: concurrent refreshes share one request and display existing private moments while it waits',async()=>{
 const d=deferred();let calls=0;const h=home({featured:()=>{calls++;return d.promise;}});h.c.data.moments=[{id:'private',text:'先保留这条',local_date:'2026-12-05'}];const first=h.c.refresh(),again=h.c.refresh();assert.equal(first,again);assert.equal(h.c.data.feed[0].id,'private');assert.equal(h.c.data.loading,true);await Promise.resolve();assert.equal(calls,1);d.reject(Error('网络暂时不可用'));await first;assert.equal(h.c.data.loading,false);assert.equal(h.c.data.feed[0].id,'private');assert.match(h.c.data.error,/网络/);
});
test('account assistant: concurrent history resumes share one request and an older completion cannot clear a new loading state',async()=>{
 let definition;const requests=[];const d={data:{busy:false,chatInput:''},resumeDialogue(){const task=deferred();requests.push(task);return task.promise;}};
 const identity=x=>x,modules={'../../utils/controller':()=>({data:{}}),'../../utils/youxin-start':{stories:[]},'../../utils/field-books':{},'../../utils/edition-library':{},'../../utils/journal-design':{},'../../utils/edition-preview':true,'../../utils/dialogue':()=>d,'../../utils/appearance':{registerPage:x=>{definition=x;}},'../../utils/ai-unread':{withDialogueRead:identity}};
 vm.runInNewContext(readSource('pages/assistant/assistant.js'),{require:path=>modules[path]});const p={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch);},stopStream(){},persistDialogue(){}};
 const first=p.resumeDialogue(),same=p.resumeDialogue();assert.equal(first,same);await Promise.resolve();assert.equal(requests.length,1);p.onHide();const next=p.resumeDialogue();await Promise.resolve();requests[0].resolve();await first;assert.equal(p.data.loadingHistory,true);requests[1].resolve();await next;assert.equal(p.data.loadingHistory,false);
});

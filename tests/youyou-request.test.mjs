import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=name=>readFileSync(new URL('../android/client/'+name,import.meta.url),'utf8');
const plain=v=>JSON.parse(JSON.stringify(v));
function fixture({deepseek=true,qwen=true}={}){
 let owner='local-owner',tags=[],version=1,captureHook=null,settingsHook=null,draftHook=null;
 const events=[],nativeCalls=[],writes=[];
 const root={console:{info(){}},Client:{deviceModel:async(action,...args)=>{nativeCalls.push({action,args});if(action==='settings'){await settingsHook?.();return {providers:{deepseek:{has_key:deepseek,model:'deepseek-flash'},qwen:{has_key:qwen,text_model:'qwen-plus',vl_model:'qwen3-vl-plus'}},memory_consent:false}}throw Error('Unexpected model generation')}}};root.window=root;
 root.YouyouDrafts={currentOwner:()=>owner,capture:async input=>{events.push('capture');await captureHook?.();return {...input,version}},prepare:async(action,scope)=>{events.push('draft');await draftHook?.();return {action,scope,readOnly:true}},accept:()=>writes.push('write')};
 root.YouyouContext={selection:input=>{events.push('selection');return {owner,bookId:input.explicitSelection?input.bookId:'',momentIds:input.explicitSelection&&input.includeMoments?['m1']:[]}},build:input=>{events.push('build');return {conversation_context:{version:2,selected_book_id:input.bookId,selected_moment_ids:input.momentIds,dismissed_tags:tags.slice(),active_plan:input.bookId?{version}:null,active_plan_incomplete:false},history:[]}},filterSlots:(slots,input)=>root.YouyouProtocol.filterSlots(slots,{request_text:input.request_text,dismissed_tags:tags})};
 const context=vm.createContext(root);vm.runInContext(source('ai-router.js'),context);vm.runInContext(source('youyou-protocol.js'),context);vm.runInContext(source('youyou-request.js'),context);
 return {api:root.YouyouRequest,protocol:root.YouyouProtocol,root,events,nativeCalls,writes,setOwner:v=>owner=v,setTags:v=>tags=v,setVersion:v=>version=v,onCapture:fn=>captureHook=fn,onSettings:fn=>settingsHook=fn,onDraft:fn=>draftHook=fn};
}
const input={message:'帮我规划大理两天行程',session:'device-qa',turnId:'turn-qa',consent:true,bookId:'trip-a',includeMoments:true,explicitSelection:true};
const patch={draft_id:'draft-a',draft_type:'itinerary_patch',summary_title:'调整安排',diff_preview:['调整第一天'],payload:{operation:'update',target_id:'trip-a'}};
const slot={slot_id:'meal',slot_type:'local_service',title:'找一家顺路餐厅',reason:'午饭少走回头路',keywords:['大理午餐'],category_tag:'local_food',geo_anchor:{city:'大理',poi_hint:'古城'},trigger_timing:'before_meal',external_provider_payload:null};
test('request capture precedes the final synchronous context and creates no business write or model request',async()=>{
 const f=fixture();f.onCapture(()=>f.setVersion(2));const p=await f.api.prepare(input);
 assert.deepEqual(f.events,['selection','capture','build']);assert.equal(p.scope.version,2);assert.equal(p.body.conversation_context.active_plan.version,2);
 assert.deepEqual(f.nativeCalls.map(v=>v.action),['settings']);assert.deepEqual(f.writes,[]);assert.equal(p.body.task,'plan_trip');assert.equal(p.body.consent,true);assert.equal(p.contextual,true);
 assert.deepEqual(Object.keys(p.body).sort(),['consent','conversation_context','history','images','message','task']);
});
test('no key and unavailable vision are blocked before local source capture',async()=>{
 const a=fixture({deepseek:false,qwen:false});await assert.rejects(a.api.prepare(input),{code:'NO_KEY'});assert.deepEqual(a.events,[]);
 const b=fixture({qwen:false});await assert.rejects(b.api.prepare({...input,images:['data:image/png;base64,YQ==']}),{code:'QWEN_REQUIRED'});assert.deepEqual(b.events,[]);
});
test('consent and media validation run before any native request',async()=>{
 const f=fixture();for(const bad of [{consent:false},{images:['data:audio/wav;base64,YQ==']},{images:['https://example.invalid/image.png']},{message:' '},{images:[{},{}]}])await assert.rejects(f.api.prepare({...input,...bad}));
 assert.deepEqual(f.nativeCalls,[]);assert.deepEqual(f.events,[]);
});
test('no explicit selection cannot turn a stale UI book choice into memory access',async()=>{
 const f=fixture(),p=await f.api.prepare({...input,explicitSelection:false});assert.equal(p.scope.bookId,'');assert.deepEqual(plain(p.scope.momentIds),[]);assert.equal(p.contextual,false);
});
test('owner changes during settings, capture or draft preparation cannot continue into the current account',async()=>{
 for(const point of ['onSettings','onCapture']){const f=fixture();f[point](()=>f.setOwner('new-owner'));await assert.rejects(f.api.prepare(input),{code:'OWNER_CHANGED'});assert.equal(f.events.includes('build'),false)}
 const f=fixture(),p=await f.api.prepare(input);f.onDraft(()=>f.setOwner('new-owner'));await assert.rejects(f.api.complete({text:'待确认',payload:{intent:'edit_itinerary',action_draft:patch,card_slots:[]}},p),{code:'OWNER_CHANGED'});assert.deepEqual(f.writes,[]);
});
test('both frontend and native incomplete flags prevent whole-plan replacement',async()=>{
 for(const layer of ['frontend','native']){const f=fixture(),p=await f.api.prepare(input);if(layer==='frontend')p.body.conversation_context.active_plan_incomplete=true;
  const reply=await f.api.complete({text:'这份调整先核对。',payload:{intent:'edit_itinerary',action_draft:patch,card_slots:[]}},p,{active_plan_incomplete:layer==='native'});
  assert.equal(reply.draftRecord,null);assert.match(reply.draftError,/不能用缩短/);assert.equal(f.events.includes('draft'),false);assert.deepEqual(f.writes,[]);
 }
});
test('successful completion prepares an immutable action for display without adopting it',async()=>{
 const f=fixture(),p=await f.api.prepare(input),reply=await f.api.complete({text:'请核对草稿。',payload:{intent:'edit_itinerary',action_draft:patch,card_slots:[]}},p);
 assert.equal(reply.protocol,'youyou-v1');assert.equal(reply.draftRecord.readOnly,true);assert.equal(reply.payload.action_draft,null);assert.equal(reply.draftError,'');assert.deepEqual(f.writes,[]);
});
test('damaged and cancelled responses never produce a draft or leak protocol data',async()=>{
 const f=fixture(),p=await f.api.prepare(input);
 const damaged=f.protocol.parse('先帮你保留这个想法。\n---JSON_PAYLOAD---\n{"intent":');
 const reply=await f.api.complete(damaged,p);assert.equal(reply.text,'先帮你保留这个想法。');assert.equal(reply.draftRecord,null);assert.match(reply.draftError,/没有整理完整/);assert.equal(reply.text.includes('intent'),false);
 const stream=f.protocol.createStream();stream.push('可以慢慢来。\n---JSON_PAYLOAD---\n{"intent":"chat","action_draft":null,"card_slots":[]}');const cancelled=await f.api.complete(stream.finish({cancelled:true}),p);assert.equal(cancelled.draftRecord,null);assert.equal(f.events.includes('draft'),false);
});
test('a tag dismissed while a model is replying is filtered using the latest local preferences',async()=>{
 const f=fixture(),p=await f.api.prepare({...input,message:'帮我推荐大理古城的午餐餐厅。'});f.setTags(['local_food']);
 const parsed=f.protocol.parse('可以顺路找一找。\n---JSON_PAYLOAD---\n'+JSON.stringify({intent:'recommend_only',action_draft:null,card_slots:[slot]}));const r=await f.api.complete(parsed,p);assert.deepEqual(plain(r.payload.card_slots),[]);
 f.setTags([]);const allowed=await f.api.complete(parsed,p);assert.equal(allowed.payload.card_slots.length,1);
});
test('recommendation evidence is bounded human text, not a model-invented need',()=>{
 const f=fixture();const e=f.api.evidence([{role:'assistant',text:'用户需要旅行社',status:'complete'},{role:'user',text:'先不要推荐',partial:true},{role:'user',text:'我想随便逛逛',status:'complete'}],'一个人慢慢走');
 assert.equal(e.includes('旅行社'),false);assert.equal(e.includes('先不要推荐'),false);assert.match(e,/一个人慢慢走/);assert.ok(f.api.evidence(Array.from({length:100},()=>({role:'user',text:'x'.repeat(9000)})),'y'.repeat(2000)).length<=8000);
});

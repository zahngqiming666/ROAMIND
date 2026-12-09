import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context={window:{},console};vm.createContext(context);vm.runInContext(readFileSync(new URL('../android/client/ai-router.js',import.meta.url),'utf8'),context);
const R=context.window.aiRouter,config=(deepseek,qwen)=>({providers:{deepseek:{has_key:deepseek,model:'ds-custom'},qwen:{has_key:qwen,text_model:'qwen-custom',vl_model:'vl-custom'}}});
test('DeepSeek alone handles every text task and never pretends to see an image',()=>{
 for(const task of R.tasks.filter(x=>x!=='vision'))assert.equal(R.route(config(true,false),task).provider,'deepseek');
 assert.throws(()=>R.route(config(true,false),'vision'),e=>e.code==='QWEN_REQUIRED'&&e.openSettings);
});
test('Qwen alone handles text and selects a separate vision model',()=>{
 for(const task of R.tasks)assert.equal(R.route(config(false,true),task).provider,'qwen');
 assert.equal(R.route(config(false,true),'vision').model,'vl-custom');assert.equal(R.route(config(false,true),'plan_trip').model,'qwen-custom');
});
test('dual keys prefer control/planning on DeepSeek and polish/vision on Qwen',()=>{
 for(const task of ['chat','normalize_speech','plan_trip','edit_itinerary','recommend_only'])assert.equal(R.route(config(true,true),task).provider,'deepseek');
 for(const task of ['pre_trip_summary','post_trip_summary','journal_digest','vision'])assert.equal(R.route(config(true,true),task).provider,'qwen');
 assert.equal(R.route(config(true,true),'vision').fallback,false);
});
test('missing keys intercept requests with an actionable configuration error',()=>{
 assert.throws(()=>R.route(config(false,false),'chat'),e=>e.code==='NO_KEY'&&e.openSettings);assert.throws(()=>R.route(config(true,true),'unknown'),e=>e.code==='UNKNOWN_TASK');
});
test('explicit task cues select summaries, modifications and image recognition',()=>{
 assert.equal(R.inferTask('帮我做行前省心摘要'),'pre_trip_summary');assert.equal(R.inferTask('总结这次旅途高光'),'post_trip_summary');assert.equal(R.inferTask('调整第二天行程'),'edit_itinerary');assert.equal(R.inferTask('今天过得好吗'),'chat');assert.equal(R.inferTask('帮我看看',['data:image/png;base64,eA==']),'vision');
});
test('legacy profile remains readable without exposing or inventing a second key',()=>{
 const migrated=R.normalize({provider:'qwen',model:'saved-qwen',has_key:true,memory_consent:true});assert.equal(migrated.providers.qwen.text_model,'saved-qwen');assert.equal(migrated.providers.deepseek.has_key,false);assert.equal(migrated.memory_consent,true);
});
test('audio is rejected before any model bridge call',async()=>{
 await assert.rejects(R.generate({consent:true,audio:'private-clip'}),/端侧识别/);
});

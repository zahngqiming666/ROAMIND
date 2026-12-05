import test from 'node:test';
import assert from 'node:assert/strict';
import Reply from '../miniprogram/utils/assistant-reply.js';
import Journey from '../mobile-review/ai-journey-model.js';
import {streamDeltas} from '../server/companion-stream.js';

const plan={version:1,intent:'plan',journey:{title:'湖边半日',destinations:['大理'],days:[{title:'留白',items:[{kind:'activity',title:'湖边坐一会儿',time:'15:30',place:'洱海',note:'带一本书。'}]}]}};
const json=JSON.stringify(plan),fence=(body=json,label='roamind-journey')=>'```'+label+'\n'+body+'\n```';

test('every streaming prefix hides reasoning tags and contents while preserving the final answer',()=>{
 for(const tag of ['think','THINK','analysis','reasoning','reasoning_content']){
  const raw='<'+tag+'>只能在模型内部使用的内容</'+tag+'><final>可以先坐下来，慢慢说。</final>';
  for(let i=0;i<=raw.length;i++){
   const text=Reply.visible(raw.slice(0,i),true);
   assert.doesNotMatch(text,/模型内部|内容|[<>]|think|analysis|reasoning|final/i,'prefix '+i+' of '+tag);
   assert.ok('可以先坐下来，慢慢说。'.startsWith(text));
  }
  assert.equal(Reply.visible(raw),'可以先坐下来，慢慢说。');
 }
 assert.equal(Reply.visible('前文。<think>内部<analysis>更深的内部</analysis>继续</think>后文。'),'前文。后文。');
 assert.equal(Reply.visible('<think>未闭合的思考'),'');
});

test('split bare, fenced and explicit-delimiter plan payloads never flash as text',()=>{
 for(const raw of [json,fence(),fence(json,'JSON'),fence(json,'RoAmInD-Journey'),fence(json,''),'~~~roamind-journey\n'+json+'\n~~~','<ROAMIND_JOURNEY>'+json+'</ROAMIND_JOURNEY>']){
  for(let i=0;i<=raw.length;i++)assert.equal(Reply.visible(raw.slice(0,i),true),'','prefix '+i+' of '+raw.slice(0,30));
  const parsed=Reply.inspect(raw);assert.deepEqual(parsed.data,plan);assert.equal(parsed.hasProtocol,true);assert.equal(parsed.invalid,false);assert.equal(parsed.text,'');
 }
});

test('projection preserves prose before and after the protocol and reads quoted JSON accurately',()=>{
 const complex=structuredClone(plan);complex.journey.days[0].items[0].note='文中出现 { }、转义引号 "、```、<think> 是原始字符串。';
 const raw='给你留出一个下午。\n'+fence(JSON.stringify(complex))+'\n如果下雨，我们再换成室内。',result=Reply.inspect(raw);
 assert.equal(result.text,'给你留出一个下午。\n\n如果下雨，我们再换成室内。');assert.deepEqual(result.data,complex);
 assert.equal(Reply.stripReasoning('<think>不展示</think>'+raw),raw);
 assert.deepEqual(Reply.inspect('```json '+json+'```').data,plan);
 assert.deepEqual(Reply.inspect(fence(json,'javascript')).data,plan);
});

test('ordinary prose, JSON, code and literal tag examples remain available',()=>{
 const values=['我思考了一下，可以先分析交通，再决定住哪里。','{"version":1,"theme":"dark"}','{"note":"<think>是我输入的标签</think>"}','```python\nprint("hello")\n```','```js\nconst value = {theme: "dark"};\n```','示例 `<think>这个标签</think>` 可以保留。','```json\n{"version":1,"pages":[{"title":"手账设计"}]}\n```'];
 for(const value of values){const result=Reply.inspect(value);assert.equal(result.text,value);assert.equal(result.hasProtocol,false);assert.equal(result.data,null);}
 const ordinary='```json\n{"version":1,"theme":"dark"}\n```';assert.equal(Reply.visible(ordinary),ordinary);assert.equal(Reply.visible('```json\n{"version":',true),'');
});

test('malformed, incomplete, oversized and ambiguous protocols expose no saveable plan',()=>{
 const values=[fence('{"version":1,"journey":oops}'),fence('{"version":2,"journey":{}}'),fence(json).slice(0,-4),fence('{"version":1,"intent":"plan","padding":"'+'x'.repeat(24001)+'"}'),fence()+'\n'+fence(),fence('{"version":1,')+'\n'+fence(),'```roam','{"version":','{"intent":"plan","journey":{"days":[]}}'];
 for(const value of values){const projected=Reply.inspect(value),parsed=Journey.parse(value,[]);assert.equal(projected.text,'');assert.equal(projected.hasProtocol,true);assert.equal(projected.invalid,true);assert.equal(parsed.journey,null);assert.equal(parsed.invalid,true);}
 for(const value of ['```roamind-journey\n{"version":','<roamind-journey>{"version":1'])assert.equal(Reply.visible(value,true),'');
 assert.equal(Journey.parse(fence(JSON.stringify({version:1,intent:'talk'})),[]).invalid,true);
});

test('unknown references and invalid full replacements stay subject to the existing validator',()=>{
 const unknown=structuredClone(plan);unknown.journey.days[0].items.push({kind:'service',id:'invented-service'});
 for(const value of [fence(JSON.stringify(unknown),'json'),JSON.stringify(unknown)]){
  const parsed=Journey.parse(value,[]);assert.equal(parsed.omitted,1);assert.equal(parsed.journey.days[0].items.length,1);
 }
 const malformed=structuredClone(plan);malformed.intent='revise';malformed.journey.days[0].items.push({kind:'activity',title:'新安排',time:'36:70'});
 assert.equal(Journey.parse(JSON.stringify(malformed),[]).journey,null);assert.equal(Journey.parse(JSON.stringify(malformed),[]).invalid,true);
});

test('assistant history hides reasoning and protocol while user-authored JSON and tags remain exact',()=>{
 const own='<think>这是我写的原文</think> '+json,raw='<think>内部判断</think>给你留一点空白。\n'+fence();
 const result=Journey.dialogue([{role:'user',text:own},{role:'assistant',raw,text:raw,status:'complete'}]);
 assert.equal(result.history[0].text,own);assert.equal(result.history[1].text,'给你留一点空白。');assert.equal(result.context.active_plan.days[0].items[0].title,'湖边坐一会儿');
});

test('reasoning_content envelopes expose only their answer, including protocol projection',()=>{
 assert.equal(Reply.visible(JSON.stringify({reasoning_content:'内部过程',content:'可以先休息一下。'})),'可以先休息一下。');
 const result=Reply.inspect(JSON.stringify({reasoning_content:'内部过程',content:fence()}));assert.equal(result.text,'');assert.deepEqual(result.data,plan);
});

test('provider reasoning_content is ignored upstream and length termination remains a partial failure',async()=>{
 const source=reason=>new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode([
  'data: '+JSON.stringify({choices:[{delta:{reasoning_content:'不可见的思考'}}]}),
  'data: '+JSON.stringify({choices:[{delta:{content:'完整的可读部分。'}}]}),
  'data: '+JSON.stringify({choices:[{delta:{},finish_reason:reason}]}),'data: [DONE]',''
 ].join('\n')));controller.close();}});
 const complete=[];for await(const piece of streamDeltas(source('stop')))complete.push(piece);assert.deepEqual(complete,['完整的可读部分。']);
 const partial=[];await assert.rejects(async()=>{for await(const piece of streamDeltas(source('length')))partial.push(piece);},/长度上限/);assert.deepEqual(partial,['完整的可读部分。']);
});

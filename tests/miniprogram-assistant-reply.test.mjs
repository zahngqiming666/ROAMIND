import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {miniReplyRequire} from './miniprogram-reply-fixture.mjs';

const source=name=>readFileSync(new URL('../miniprogram/'+name,import.meta.url),'utf8');
const plan={version:1,intent:'plan',journey:{title:'洱海慢行',destinations:['大理'],days:[{title:'沿湖散步',items:[{kind:'activity',title:'坐在湖边看夕阳',time:'17:00',place:'洱海',note:'带一件薄外套。'}]}]}};
const protocol='```roamind-journey\n'+JSON.stringify(plan)+'\n```';

test('direct model deltas hide split reasoning and plan JSON but preserve complete protocol for explicit consumers',async()=>{
 const exposed=[],pieces=['<thi','nk>不应展示的推演','</think>','可以先沿湖走走。\n',...Array.from(protocol)],events=[{choices:[{delta:{reasoning_content:'隐藏的供应商推演'}}]},...pieces.map(content=>({choices:[{delta:{content}}]}))];
 const wx={request(options){let chunk;const task={onChunkReceived:fn=>{chunk=fn;},abort(){}};queueMicrotask(()=>{
  const bytes=new TextEncoder().encode(events.map(value=>'data: '+JSON.stringify(value)+'\n\n').join('')+'data: [DONE]\n\n');
  for(let at=0;at<bytes.length;at+=2)chunk({data:bytes.slice(at,at+2).buffer});options.success({statusCode:200});
 });return task;}};
 const module={exports:{}};vm.runInNewContext(source('pages/companion/personal-model.js'),{module,wx,getApp:()=>({globalData:{customer:{id:'one'}}}),require:miniReplyRequire,Uint8Array});
 module.exports.save('deepseek','test-only-key-123','',false);const answer=await module.exports.call({message:'安排一段散步',append:text=>exposed.push(text)}).result;
 assert.equal(exposed[0],'');assert(exposed.every(text=>!/[`{}]|不应展示|供应商推演|think>/.test(text)));assert.match(answer.text,/roamind-journey/);assert.doesNotMatch(answer.text,/推演|think>/);
 const display=miniReplyRequire('./assistant-display'),visible=display.visible(answer.text);assert.match(visible,/可以先沿湖走走/);assert.match(visible,/建议行程（尚未保存）/);assert.match(visible,/17:00 坐在湖边看夕阳/);assert.doesNotMatch(visible,/[`{}]|"version"/);
});

test('gateway stream hides partial protocol and reasoning before the final readable suggestion',()=>{
 const exposed=[],module={exports:{}};vm.runInNewContext(source('utils/companion-stream.js'),{module,require:miniReplyRequire,Uint8Array});const reader=module.exports.reader(text=>exposed.push(text));
 const data=new TextEncoder().encode(['<think>内部思路</think>',...Array.from(JSON.stringify(plan))].map(delta=>JSON.stringify({delta})+'\n').join('')+'{"done":true}\n');
 for(const byte of data)reader.bytes(Uint8Array.of(byte).buffer);const raw=reader.finish();assert(exposed.every(text=>text===''));assert.doesNotMatch(raw,/内部思路/);assert.match(miniReplyRequire('./assistant-display').visible(raw),/洱海慢行/);
});

test('assistant history and cached reload are cleaned while user-authored text stays exact',async()=>{
 const user='<think>这是我自己输入的原文</think> ```json {"a":1}```',storage=new Map(),app={globalData:{token:'token',customer:{id:'one'}}},module={exports:{}};
 vm.runInNewContext(source('utils/dialogue.js'),{module,require:miniReplyRequire,getApp:()=>app,wx:{getStorageSync:key=>storage.get(key),setStorageSync:(key,value)=>storage.set(key,structuredClone(value))}});
 const api={key:()=>'key',request:async path=>path==='/ai/conversations'?{items:[]}:{item:{id:'conversation'},messages:[{role:'user',content:user},{role:'assistant',content:'<think>内部推演</think>'+protocol}]}};
 const page=module.exports(api);page.data=structuredClone(page.data);page.setData=value=>Object.assign(page.data,value);page.dialogueIdentity={owner:'one',token:'token'};await page.loadConversation('conversation');
 assert.equal(page.data.messages[0].text,user);assert.match(page.data.messages[1].text,/尚未保存/);assert.doesNotMatch(JSON.stringify(page.data.messages[1]),/内部推演|<think>/);
 storage.set('youxin-dialogue-v2:one',{expires:Date.now()+60000,messages:[{role:'user',text:user},{role:'assistant',text:'<think>旧思考</think>'+protocol}],chatInput:'尚未发送'});
 page.dialogueIdentity=null;page.data.conversationId='';await page.resumeDialogue();assert.equal(page.data.messages[0].text,user);assert.match(page.data.messages[1].text,/尚未保存/);assert.doesNotMatch(JSON.stringify(page.data.messages[1]),/旧思考|<think>/);assert.equal(page.data.chatInput,'尚未发送');
 assert.match(miniReplyRequire('./assistant-display').message({role:'assistant',text:'<think>只有推演</think>'}).text,/没有整理完整/);
});

test('journal design keeps raw JSON for its parser and malformed chat protocols receive a readable failure',()=>{
 const display=miniReplyRequire('./assistant-display'),journal='```json\n{"version":1,"pages":[{"title":"湖边"}]}\n```';
 assert.equal(display.raw('<think>不展示</think>'+journal),journal);const malformed=display.visible('```roamind-journey\n{"version":1,');assert.match(malformed,/没有整理完整/);assert.doesNotMatch(malformed,/[`{}]/);
});

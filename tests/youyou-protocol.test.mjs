import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../android/client/youyou-protocol.js',import.meta.url),'utf8');
const module={exports:{}};vm.runInThisContext('(function(module){'+source+'\n})',{filename:'youyou-protocol.js'})(module);
const P=module.exports,clone=value=>JSON.parse(JSON.stringify(value));
const reply=(patch={})=>({intent:'chat',action_draft:null,card_slots:[],...patch});
const action=(type='itinerary_patch')=>({draft_id:'draft_001',draft_type:type,summary_title:'安排第二天的行程',diff_preview:['先到翠湖，再慢慢吃午饭。'],payload:{operation:'create',plan:{title:'昆明两日',itinerary:{days:[{id:'day_1',title:'第一天'}],entries:[]}}}});
const local=(patch={})=>({slot_id:'local_1',slot_type:'local_service',title:'翠湖附近午饭',reason:'顺路吃顿热饭',keywords:['午饭','餐厅'],category_tag:'餐饮',geo_anchor:{city:'昆明',poi_hint:'翠湖'},trigger_timing:'before_meal',external_provider_payload:null,...patch});
const agency=(patch={})=>({slot_id:'agency_1',slot_type:'agency_package',title:'跨城接驳协助',reason:'减少带老人换乘的折腾',keywords:['包车','跨城接驳'],category_tag:'旅行社',geo_anchor:{city:'昆明',poi_hint:''},trigger_timing:'pre_trip_3d',agency_trigger_meta:{estimated_overlap_score:.82,detected_pain_points:['带老人跨城换乘太累'],saved_effort_pitch:'统一安排跨城接驳，减少换乘负担。'},external_provider_payload:null,...patch});
const wire=(data=reply(),text='可以，留点时间慢慢走 🦦。')=>text+'\n'+P.MARKER+'\n'+JSON.stringify(data);
const noSurrogate=text=>!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text);

test('exports the same small API to CommonJS and the browser global',()=>{
 const context={window:{}};vm.createContext(context);vm.runInContext(source,context);assert.equal(context.window.YouyouProtocol.MARKER,P.MARKER);assert.equal(typeof P.parse,'function');assert.equal(typeof P.filterSlots,'function');assert.ok(Object.isFrozen(P));
});

test('every split of a dual-section response keeps structured data out of partial text',()=>{
 const text='可以，留点时间慢慢走 🦦。',data=reply({intent:'plan_trip',action_draft:action()});data.action_draft.payload.note='括号 { }、转义引号 " 与 \n---JSON_PAYLOAD--- 只是字段内容';
 const raw=wire(data,text),expected=P.parse(raw);assert.equal(expected.invalid,false);
 for(let i=0;i<=raw.length;i++){
  const changes=[],stream=P.createStream({onText:value=>changes.push(value)});
  for(const chunk of [raw.slice(0,i),raw.slice(i)]){const visible=stream.push(chunk);assert.ok(text.startsWith(visible),'split '+i);assert.ok(noSurrogate(visible));assert.ok(!visible.includes('action_draft'));}
  assert.deepEqual(stream.finish(),expected,'split '+i);assert.equal(changes.at(-1),text);
 }
});

test('single UTF-16 code-unit chunks and all UTF-8 byte boundaries preserve Chinese and emoji',()=>{
 const text='玉龙雪山 🏔️，水獭 🦦 与 🚆。',raw=wire(reply(),text),stream=P.createStream();
 for(let i=0;i<raw.length;i++){const visible=stream.push(raw[i]);assert.ok(noSurrogate(visible));assert.ok(text.startsWith(visible));}
 assert.equal(stream.finish().text,text);
 const bytes=Buffer.from(raw);
 for(let i=0;i<=bytes.length;i++){const decoder=new TextDecoder(),s=P.createStream();s.push(decoder.decode(bytes.subarray(0,i),{stream:true}));s.push(decoder.decode(bytes.subarray(i),{stream:true}));s.push(decoder.decode());assert.equal(s.finish().text,text,'UTF-8 split '+i);}
});

test('JSON-only and JSON fences stay hidden until complete and use reply_text',()=>{
 const data=reply({reply_text:'我在，慢慢说。'}),json=JSON.stringify(data);
 for(const raw of [json,'  '+json,'```json\n'+json+'\n```','```\n'+json+'\n```','```JSON\n'+json+'\n```','```json'+json+'```']){
  for(let i=0;i<=raw.length;i++){const s=P.createStream();assert.equal(s.push(raw.slice(0,i)),'');assert.equal(s.push(raw.slice(i)),'');const result=s.finish();assert.equal(result.invalid,false,raw);assert.equal(result.text,'我在，慢慢说。');}
 }
});

test('a generic outer fence may wrap both natural text and the structured section',()=>{
 const raw='```\n'+wire()+'\n```',s=P.createStream();for(const c of raw)assert.equal(s.push(c),'');assert.equal(s.finish().text,'可以，留点时间慢慢走 🦦。');assert.equal(s.finish().invalid,false);
});

test('CRLF, indentation and a payload fence remain parseable',()=>{
 const raw='一起看看。\r\n  '+P.MARKER+'\r\n```json\r\n'+JSON.stringify(reply())+'\r\n```';
 assert.equal(P.parse(raw).text,'一起看看。');assert.equal(P.parse(raw).invalid,false);
 const s=P.createStream();for(const c of raw)assert.ok('一起看看。'.startsWith(s.push(c)));assert.equal(s.finish().invalid,false);
});

test('missing markers still hide root payload objects and JSON fences at every split',()=>{
 const prefix='我把建议留在下面。',json=JSON.stringify(reply({intent:'write_journal',action_draft:action('journal_entry')}));
 for(const raw of [prefix+'\n'+json,prefix+'\n```json\n'+json+'\n```',prefix+'\n```\n'+json+'\n```']){
  for(let i=0;i<=raw.length;i++){const s=P.createStream();assert.ok(prefix.startsWith(s.push(raw.slice(0,i))));assert.ok(prefix.startsWith(s.push(raw.slice(i))));const result=s.finish();assert.equal(result.text,prefix);assert.equal(result.payload.intent,'write_journal');}
 }
});

test('malformed JS-style protocol objects and inline objects cannot leak into a bubble',()=>{
 const objects=['{intent:"chat",action_draft:null,card_slots:[]}',"{'intent':'chat','action_draft':null,'card_slots':[]}",'{"intent":"chat","action_draft":null,"card_slots":[]}'];
 for(const object of objects)for(const prefix of ['', '保留正文。\n','保留正文。 ']){
  const raw=prefix+object,s=P.createStream();for(const c of raw){const text=s.push(c);assert.ok(prefix.trim().startsWith(text));assert.ok(!text.includes('intent'));}
  const result=s.finish();assert.equal(result.text,prefix.trim());assert.ok(!result.text.includes('action_draft'));if(!object.startsWith('{"'))assert.equal(result.invalid,true);
 }
 assert.equal(P.parse('示例 const item = { answer: 42 };').text,'示例 const item = { answer: 42 };');
});

test('leading BOM and root-array mistakes never leak protocol data at any chunk boundary',()=>{
 for(const raw of ['\uFEFF'+P.MARKER+'\n'+JSON.stringify(reply()),'保留正文。\n['+JSON.stringify(reply())+']','保留正文。 ['+JSON.stringify(reply())+']']){
  const expected=raw.startsWith('\uFEFF')?'':'保留正文。';for(let i=0;i<=raw.length;i++){const s=P.createStream();assert.equal(s.push(raw.slice(0,i)),expected.slice(0,s.text.length));assert.ok(expected.startsWith(s.push(raw.slice(i))));const result=s.finish();assert.equal(result.text,expected);if(!raw.startsWith('\uFEFF')){assert.equal(result.invalid,true);assert.equal(result.payload,null);}}
 }
 assert.equal(P.parse('数组示例 [1, 2, 3] 可以原样展示。').text,'数组示例 [1, 2, 3] 可以原样展示。');
});

test('ordinary braces, nested protocol-like words and non-JSON code examples remain ordinary text',()=>{
 const examples=['变量 { value } 可以作为示例。','示例：\n{ answer: 42 }','示例：\n{"example":{"intent":"chat"},"note":"action_draft"}','示例：\n{"note":"intent","nested":{"card_slots":[]}}','示例：\n```js\n{"intent":"chat"}\n---JSON_PAYLOAD---\n```\n这只是代码。'];
 for(const raw of examples){const s=P.createStream();for(const c of raw)s.push(c);assert.deepEqual(s.finish(),{text:raw,payload:null,invalid:false},raw);}
});

test('malformed JSON preserves natural text and never becomes an adoptable action',()=>{
 const malformed=['{','{"intent":','{"intent":"chat",}',JSON.stringify(reply())+' trailing explanation','```json\n{"intent":'];
 for(const suffix of malformed){const result=P.parse('先保留这句。\n'+P.MARKER+'\n'+suffix);assert.equal(result.text,'先保留这句。');assert.equal(result.payload,null);assert.equal(result.invalid,true);}
 for(const raw of ['{','{"intent":','```json','```json\n{','先保留这句。\n{"int']){const result=P.parse(raw);assert.equal(result.payload,null);assert.equal(result.invalid,true,raw);assert.ok(!result.text.includes('{')&&!result.text.includes('```'));}
});

test('plain text is usable without a payload and inline delimiter quotations are ordinary text',()=>{
 for(const raw of ['你好，今天想去哪里？','在文中提到 '+P.MARKER+' 不代表另起协议段。','这行末尾有 --'])assert.deepEqual(P.parse(raw),{text:raw,payload:null,invalid:false});
 assert.equal(P.parse('').invalid,false);assert.equal(P.visible('你好'),'你好');
});

test('cancel and truncation never return an action, even when the whole JSON arrived',()=>{
 const data=reply({intent:'plan_trip',action_draft:action()}),raw=wire(data);
 for(const flag of [{cancelled:true},{truncated:true},{complete:false}]){const s=P.createStream();s.push(raw);const result=s.finish(flag);assert.equal(result.payload,null);assert.equal(result.invalid,true);assert.equal(result.text,'可以，留点时间慢慢走 🦦。');assert.equal(s.push('later'),result.text);assert.equal(s.finish().payload,null);}
 const completed=P.createStream();completed.push(raw);assert.ok(completed.finish().payload.action_draft);assert.equal(completed.cancel().payload,null);
 for(let i=0;i<P.MARKER.length;i++){const s=P.createStream();s.push('保留正文。\n'+P.MARKER.slice(0,i));assert.equal(s.cancel().text,'保留正文。');}
 assert.equal(P.parse('保留正文。\n---JSON_PAY').text,'保留正文。');assert.equal(P.parse('保留正文。\n---JSON_PAY').invalid,true);
});

test('visible partial mode uses the same safety boundary as streaming',()=>{
 assert.equal(P.visible(wire(reply()),{partial:true}),'可以，留点时间慢慢走 🦦。');assert.equal(P.visible(JSON.stringify(reply({reply_text:'你好'})),{partial:true}),'');assert.equal(P.visible(JSON.stringify(reply({reply_text:'你好'}))),'你好');
 assert.equal(P.visible('正文\n---JS',{partial:true}),'正文');assert.equal(P.parse(null).invalid,true);
});

test('leading think tags stay hidden at every split and preserve the real payload boundary',()=>{
 const natural='沿着湖边慢慢走 🦦。',data=reply({intent:'plan_trip',action_draft:action()}),raw='<think>内部推演 🏔️，先核对地点与日期。</think>\n'+wire(data,natural),expected=P.parse(wire(data,natural));
 for(let i=0;i<=raw.length;i++){
  const changes=[],s=P.createStream({onText:value=>changes.push(value)});for(const chunk of [raw.slice(0,i),raw.slice(i)])assert.ok(natural.startsWith(s.push(chunk)),'split '+i);
  assert.deepEqual(s.finish(),expected,'split '+i);assert.ok(changes.every(value=>natural.startsWith(value)&&!value.includes('内部推演')));
 }
 const s=P.createStream();for(let i=0;i<raw.length;i++){assert.ok(natural.startsWith(s.push(raw[i])));assert.ok(noSurrogate(s.text));}assert.deepEqual(s.finish(),expected);
});

test('multiple leading thinking blocks ignore internal JSON markers and support JSON-only replies',()=>{
 const hidden='\uFEFF \n<THINK>内部一\n'+P.MARKER+'\n'+JSON.stringify(reply({reply_text:'不能显示的内部回复'}))+'</THINK>\r\n <think>内部二 {"intent":"chat"}</think>\n',natural='最终可见回复。',raw=hidden+wire(reply(),natural);
 for(let i=0;i<=raw.length;i++){const s=P.createStream();assert.ok(natural.startsWith(s.push(raw.slice(0,i))));assert.ok(natural.startsWith(s.push(raw.slice(i))));const result=s.finish();assert.equal(result.text,natural);assert.equal(result.invalid,false);assert.equal(result.payload.intent,'chat');}
 assert.equal(P.parse(hidden+JSON.stringify(reply({reply_text:natural}))).text,natural);
 assert.equal(P.visible(hidden+natural,{partial:true}),natural);assert.equal(P.visible(hidden),'');
});

test('unclosed thinking, partial tags and cancellation never reveal hidden content or drafts',()=>{
 for(const raw of ['<','<t','<thi','<think','<think>内部推演','<think>内部推演</thi','<think>完整隐藏</think> <thi','<think>\n'+P.MARKER+'\n'+JSON.stringify(reply())]){
  const s=P.createStream();for(const c of raw)assert.equal(s.push(c),'');const result=s.finish();assert.equal(result.text,'');assert.equal(result.payload,null);assert.equal(result.error,'incomplete_thinking');assert.equal(P.visible(raw,{partial:true}),'');
 }
 const prefix='<think>不能泄露的推演\n'+P.MARKER+'\n'+JSON.stringify(reply())+'</think>\n',natural='保留自然回复。',raw=prefix+wire(reply({intent:'plan_trip',action_draft:action()}),natural);
 for(let i=0;i<=raw.length;i++){const s=P.createStream(),changes=[];s.push(raw.slice(0,i));const before=s.text;const result=s.cancel();changes.push(s.push(raw.slice(i)));assert.equal(result.payload,null);assert.equal(result.text,before);assert.ok(natural.startsWith(result.text));assert.ok(changes.every(value=>natural.startsWith(value)));if(i<=prefix.length)assert.equal(result.text,'');}
 for(const options of [{truncated:true},{complete:false}]){const result=P.parse(raw,options);assert.equal(result.text,natural);assert.equal(result.payload,null);}
 assert.equal(P.parse(prefix+natural+'\n---JSON_PAY').error,'incomplete_marker');
});

test('think-tag examples in ordinary prose and code remain unchanged',()=>{
 const examples=['这里的 <think>示例</think> 是普通正文。','`<think>示例</think>`','```html\n<think>示例</think>\n```','```\n<think>示例</think>\n```','<thinker>这不是保留标签。</thinker>','普通正文。\n<think>这里也只是示例。</think>'];
 for(const raw of examples){const s=P.createStream();for(const c of raw)s.push(c);assert.deepEqual(s.finish(),{text:raw,payload:null,invalid:false},raw);}
 const natural='正文中的 <think>示例</think> 保留。';assert.equal(P.parse('<think>隐藏</think>'+natural).text,natural);
});

test('hidden thinking still counts toward the raw limit but not the visible text limit',()=>{
 const within='<think>'+'思'.repeat(P.LIMITS.text+1)+'</think>'+wire(reply(),'正常回复。');assert.equal(P.parse(within).invalid,false);assert.equal(P.parse(within).text,'正常回复。');
 const huge='<think>'+'思'.repeat(P.LIMITS.raw)+'</think>'+wire(reply({intent:'plan_trip',action_draft:action()}));const s=P.createStream();assert.equal(s.push(huge),'');const result=s.finish();assert.equal(result.error,'response_limit');assert.equal(result.text,'');assert.equal(result.payload,null);assert.equal(s.push('继续的文字'),'');
});

test('root contract is exact and JSON-only requires a natural reply_text',()=>{
 for(const data of [[],null,{intent:'chat'},reply({intent:'invented'}),reply({action_draft:undefined}),reply({card_slots:{}}),reply({extra:'not permitted'}),reply({reply_text:12})])assert.equal(P.normalize(data).invalid,true);
 assert.equal(P.parse(JSON.stringify(reply())).error,'reply_text_required');assert.equal(P.normalize(reply()).invalid,false);assert.equal(P.normalize(reply({reply_text:'  清楚的回应  '})).payload.reply_text,'清楚的回应');
});

test('every intent and draft type combination is checked; null action remains a valid clarification',()=>{
 const map={chat:null,recommend_only:null,plan_trip:'itinerary_patch',edit_itinerary:'itinerary_patch',write_journal:'journal_entry',summarize_pre_trip:'pre_trip_summary',summarize_post_trip:'post_trip_summary'};
 for(const [intent,allowed] of Object.entries(map)){
  assert.equal(P.normalize(reply({intent})).invalid,false);
  for(const type of ['itinerary_patch','journal_entry','pre_trip_summary','post_trip_summary']){const draft=action(type);if(intent==='edit_itinerary')draft.payload.operation='update';const result=P.parse(wire(reply({intent,action_draft:draft}),'仍可阅读的正文'));assert.equal(result.invalid,type!==allowed,intent+' / '+type);assert.equal(result.text,'仍可阅读的正文');if(type!==allowed)assert.equal(result.payload,null);}
 }
});

test('draft IDs, title and previews are bounded without inventing payload semantics',()=>{
 for(const patch of [{draft_id:'../evil'},{draft_id:'x'.repeat(81)},{summary_title:''},{summary_title:'长'.repeat(81)},{diff_preview:[]},{diff_preview:Array(9).fill('更改')},{diff_preview:['长'.repeat(201)]},{payload:[]},{extra:1}])assert.equal(P.normalize(reply({intent:'plan_trip',action_draft:{...action(),...patch}})).invalid,true);
 const data=reply({intent:'plan_trip',action_draft:action()});data.action_draft.payload={operation:'create',future_field:{nested:[1,true,null,'纯JSON']}};const result=P.normalize(data);assert.equal(result.invalid,false);assert.deepEqual(result.payload.action_draft.payload,data.action_draft.payload);assert.notEqual(result.payload.action_draft.payload,data.action_draft.payload);
});

test('planning cannot smuggle deletion and itinerary edits cannot become creation',()=>{
 for(const [intent,operation,valid] of [['plan_trip','create',true],['plan_trip','delete',false],['plan_trip','update',false],['edit_itinerary','create',false],['edit_itinerary','update',true],['edit_itinerary','delete',true]]){
  const draft=action();draft.payload.operation=operation;const result=P.parse(wire(reply({intent,action_draft:draft}),'先核对改动。'));assert.equal(result.invalid,!valid);assert.equal(result.text,'先核对改动。');if(!valid)assert.equal(result.payload,null);
 }
});

test('safe JSON rejects pollution keys, duplicate keys, cycles, accessors and non-plain objects',()=>{
 const raw=wire(reply()).replace('"card_slots":[]','"card_slots":[],"__proto__":{"polluted":true}');assert.equal(P.parse(raw).payload,null);assert.equal({}.polluted,undefined);
 for(const key of ['__proto__','constructor','prototype']){const data=reply({intent:'plan_trip',action_draft:action()});data.action_draft.payload=JSON.parse('{"nested":{"'+key+'":{"bad":1}}}');assert.equal(P.normalize(data).invalid,true,key);}
 const duplicate='{"reply_text":"仍可读","intent":"chat","intent":"plan_trip","action_draft":null,"card_slots":[]}';assert.equal(P.parse(duplicate).error,'duplicate_key');assert.equal(P.parse('正文\n'+P.MARKER+'\n'+duplicate).text,'正文');
 const escaped='{"reply_text":"正文","intent":"chat","action_draft":null,"card_slots":[],"constr\\u0075ctor":{}}';assert.equal(P.parse(escaped).error,'unsafe_key');
 let reads=0;const accessor=reply();Object.defineProperty(accessor,'action_draft',{enumerable:true,get(){reads++;return null}});assert.equal(P.normalize(accessor).invalid,true);assert.equal(reads,0);
 const cycle=reply({intent:'plan_trip',action_draft:action()});cycle.action_draft.payload.self=cycle;assert.equal(P.normalize(cycle).invalid,true);
 const inherited=Object.assign(Object.create({inherited:true}),reply());assert.equal(P.normalize(inherited).invalid,true);
 for(const value of [Infinity,NaN,BigInt(1),new Date(),()=>1,undefined]){const data=reply({intent:'plan_trip',action_draft:action()});data.action_draft.payload.extra=value;assert.equal(P.normalize(data).invalid,true);}
});

test('response, depth, nodes, field, object and array limits fail closed',()=>{
 const huge=P.parse('正文\n'+P.MARKER+'\n'+' '.repeat(P.LIMITS.raw));assert.equal(huge.error,'response_limit');assert.equal(huge.payload,null);assert.equal(huge.text,'正文');
 assert.equal(P.parse('文'.repeat(P.LIMITS.text+1)).error,'text_limit');
 const cases=[];let nested={};for(let i=0;i<20;i++)nested={child:nested};cases.push(nested,{many:Array(129).fill(0)},{large:'x'.repeat(8193)},{nodes:Array.from({length:128},()=>Array(40).fill(0))},Object.fromEntries(Array.from({length:65},(_,i)=>['key'+i,0])));
 for(const payload of cases)assert.equal(P.normalize(reply({intent:'plan_trip',action_draft:{...action(),payload}})).invalid,true);
 const s=P.createStream();s.push('正文\n'+P.MARKER);s.push('x'.repeat(1000000));assert.equal(s.finish().payload,null);assert.equal(s.text,'正文');
});

test('slots need real anchors, timing, keywords and a 25-code-point reason',()=>{
 const variants=[{geo_anchor:{city:'',poi_hint:''}},{geo_anchor:{city:'昆明'}},{trigger_timing:'someday'},{keywords:[]},{keywords:Array(7).fill('附近')},{reason:'字'.repeat(26)},{slot_id:'bad/id'},{slot_type:'external_business'},{title:''}];
 for(const patch of variants){const result=P.normalize(reply({card_slots:[local(patch)]}));assert.equal(result.invalid,false);assert.deepEqual(result.payload.card_slots,[]);}
 const valid=P.normalize(reply({card_slots:[local({reason:'🦦'.repeat(25),geo_anchor:{city:'',poi_hint:'翠湖'}})]}));assert.equal(valid.payload.card_slots.length,1);
});

test('at most two local slots and one agency survive, with unique IDs and null external data',()=>{
 const original=reply({card_slots:[local(),local({slot_id:'local_2'}),local({slot_id:'local_3'}),agency(),agency({slot_id:'agency_2'})]});original.card_slots[0].external_provider_payload={url:'https://example.invalid',merchant:'not trusted'};const before=clone(original),result=P.normalize(original);
 assert.equal(result.payload.card_slots.length,3);assert.equal(result.payload.card_slots.filter(s=>s.slot_type==='local_service').length,2);assert.equal(result.payload.card_slots[0].external_provider_payload,null);assert.deepEqual(original,before);
 assert.equal(P.normalize(reply({card_slots:[local(),local()]})).payload.card_slots.length,1);assert.equal(P.normalize(reply({card_slots:Array.from({length:9},(_,i)=>local({slot_id:'s'+i}))})).invalid,true);
});

test('agency metadata must meet overlap, actual burden and concrete effort-saving requirements',()=>{
 const base=agency().agency_trigger_meta;
 for(const meta of [undefined,{...base,estimated_overlap_score:.749},{...base,estimated_overlap_score:1.01},{...base,estimated_overlap_score:'0.9'},{...base,detected_pain_points:[]},{...base,detected_pain_points:['喜欢旅游']},{...base,detected_pain_points:['交通很方便']},{...base,saved_effort_pitch:'美好旅程从这里开始'}])assert.equal(P.normalize(reply({card_slots:[agency({agency_trigger_meta:meta})]})).payload?.card_slots.length||0,0);
 assert.equal(P.normalize(reply({card_slots:[agency({title:'同款跟团游'})]})).payload.card_slots.length,0);
 assert.equal(P.normalize(reply({card_slots:[agency({agency_trigger_meta:{...base,estimated_overlap_score:.75}})]})).payload.card_slots.length,1);
});

test('local slots require an explicit matching service need from the user',()=>{
 const slots=[local(),local({slot_id:'car',title:'包车接送',keywords:['包车'],category_tag:'交通'})];
 for(const request_text of ['', '明天去昆明随便逛逛。','帮我规划成都三天行程。','我喜欢美食。','我想吃火锅。','帮我写手账：今天在大理吃饭，然后回酒店睡觉。'])assert.deepEqual(P.filterSlots(slots,{request_text}),[],request_text);
 assert.deepEqual(P.filterSlots(slots,{request_text:'请推荐翠湖附近的午饭餐厅。'}).map(s=>s.slot_id),['local_1']);assert.deepEqual(P.filterSlots(slots,{request_text:'需要去机场，帮我找包车。'}).map(s=>s.slot_id),['car']);
});

test('later refusals override earlier positive local requests and dismissed tags match canonically',()=>{
 const car=local({title:'包车接送',keywords:['包车'],category_tag:'Transport'});
 for(const request_text of ['需要包车。现在不需要包车。','请推荐包车。不用推荐了。','推荐包车，后来不想找包车。','不需要包车，只是想随便逛逛。'])assert.deepEqual(P.filterSlots([car],{request_text}),[],request_text);
 assert.deepEqual(P.filterSlots([car],{request_text:'请推荐包车。',dismissed_tags:[' ｔｒａｎｓｐｏｒｔ ']}),[]);
 assert.equal(P.filterSlots([local()],{request_text:'不需要包车，推荐翠湖附近的午餐。'}).length,1);
});

test('agency recommendations cannot rely on model-invented pain for a simple trip',()=>{
 for(const request_text of ['想去昆明玩两天，帮我规划行程。','只是一个人随便逛，推荐旅行社。','没带老人，一个人逛昆明，请推荐包车。','请推荐旅行社。我没有老人要照顾，也不需要换乘。'])assert.deepEqual(P.filterSlots([agency()],{request_text}),[],request_text);
});

test('complex explicit transport help permits a grounded agency slot but refusals still win',()=>{
 const request_text='带老人跨城多次换乘太累，需要包车，请帮我协调接驳。';assert.equal(P.filterSlots([agency()],{request_text}).length,1);
 assert.deepEqual(P.filterSlots([agency()],{request_text:request_text+'不过别推荐旅行社。'}),[]);assert.deepEqual(P.filterSlots([agency()],{request_text:request_text+'现在不用推荐了。'}),[]);assert.deepEqual(P.filterSlots([agency()],{request_text,dismissed_tags:['旅行社']}),[]);
 const fabricated=agency();fabricated.agency_trigger_meta.detected_pain_points=['带老人跨城换乘太累','语言不通，协调住宿很困难'];assert.deepEqual(P.filterSlots([fabricated],{request_text}),[]);
 assert.deepEqual(P.filterSlots([agency()],{request_text:'带老人同城接送有点累，需要找司机协调一下。'}),[]);
 assert.deepEqual(P.filterSlots([agency()],{request_text:'带老人多次换乘太麻烦，帮我安排同城包车。'}),[]);
 assert.deepEqual(P.filterSlots([agency()],{request_text:'带老人跨城换乘太累，需要包车，请帮我协调接驳。'}),[]);
});

test('pain evidence must hold in its own clause and a denial beats an unrelated burden',()=>{
 const candidate=agency();candidate.agency_trigger_meta={estimated_overlap_score:.9,detected_pain_points:['换乘太麻烦'],saved_effort_pitch:'统一安排接驳，减少换乘折腾'};
 for(const request_text of ['换乘不麻烦，想请旅行社帮我解决订房困难。','跨城换乘很轻松，只是订票困难，需要旅行社。','之前说换乘麻烦。现在换乘不难，请推荐旅行社。'])assert.deepEqual(P.filterSlots([candidate],{request_text}),[],request_text);
});

test('XSS-looking text is inert; slots and previews reject markup and external payloads are erased',()=>{
 const attack='<img src=x onerror="globalThis.protocolPwned=true">';const parsed=P.parse(JSON.stringify(reply({reply_text:attack})));assert.equal(parsed.text,attack);assert.equal(globalThis.protocolPwned,undefined);
 assert.deepEqual(P.normalize(reply({card_slots:[local({title:attack}),local({slot_id:'encoded',reason:'&#60;script&#62;'})]})).payload.card_slots,[]);
 assert.equal(P.normalize(reply({intent:'plan_trip',action_draft:{...action(),diff_preview:[attack]}})).invalid,true);
 const safe=P.filterSlots([local({external_provider_payload:{html:attack,url:'javascript:alert(1)'}})],{request_text:'请推荐附近的午饭餐厅。'});assert.equal(safe[0].external_provider_payload,null);assert.equal(globalThis.protocolPwned,undefined);
});

test('invalid Unicode and control characters cannot enter an adoptable payload',()=>{
 for(const value of ['\uD83D','\uDC00','有\u0000控制字']){const data=reply({intent:'plan_trip',action_draft:action()});data.action_draft.payload.note=value;assert.equal(P.parse(wire(data)).payload,null);}
 const s=P.createStream();assert.equal(s.push('水獭 \uD83E'),'水獭');assert.equal(s.push('\uDDA6'),'水獭 🦦');assert.equal(s.finish().text,'水獭 🦦');
});

/* Double-section AI replies. Returned text is plain, unescaped text: render it
   with textContent. This module never renders HTML, executes payloads or writes
   a draft. The local draft adapter must validate action_draft.payload again. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.YouyouProtocol=api;
})(typeof window==='object'?window:null,function(){
 'use strict';
 const MARKER='---JSON_PAYLOAD---';
 const LIMITS=Object.freeze({raw:65536,text:8192,depth:16,nodes:4096,array:128,keys:64,slots:8});
 const intents=new Set(['chat','plan_trip','edit_itinerary','write_journal','summarize_pre_trip','summarize_post_trip','recommend_only']);
 const draftFor={plan_trip:'itinerary_patch',edit_itinerary:'itinerary_patch',write_journal:'journal_entry',summarize_pre_trip:'pre_trip_summary',summarize_post_trip:'post_trip_summary'};
 const rootKeys=['reply_text','intent','action_draft','card_slots'];
 const timings=new Set(['pre_trip_3d','before_meal','on_route','anytime']);
 const poison=new Set(['__proto__','prototype','constructor']);
 const controls=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
 const markup=/<\/?[a-z][^>]*>|&(?:lt|gt|#(?:x[0-9a-f]+|\d+));|(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/i;
 const idPattern=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
 const sameTour=/(?:同款|同版|一模一样).{0,8}(?:跟团|团游|旅行团)/;
 const bad=error=>({payload:null,invalid:true,error});
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
 const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
 function reject(code){throw new Error(code);}
 function points(text){return Array.from(text).length;}
 function validUnicode(text){return !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?:^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(text);}
 function field(value,max,{empty=false,plain=true}={}){
  if(typeof value!=='string'||!validUnicode(value)||controls.test(value))return null;
  const text=value.trim();if((!empty&&!text)||points(text)>max||plain&&markup.test(text))return null;
  return text;
 }
 function exact(value,allowed,required=allowed){return record(value)&&Object.keys(value).every(k=>allowed.includes(k))&&required.every(k=>own(value,k));}
 function list(value,maxItems,maxText){
  if(!Array.isArray(value)||value.length<1||value.length>maxItems)return null;
  const items=value.map(v=>field(v,maxText));return items.some(v=>v===null)?null:items;
 }
 function cloneJSON(value){
  let nodes=0,characters=0;const seen=new Set();
  function clone(v,depth){
   if(++nodes>LIMITS.nodes||depth>LIMITS.depth)reject('payload_limit');
   if(v===null||typeof v==='boolean')return v;
   if(typeof v==='number'){if(!Number.isFinite(v))reject('non_json_value');return v;}
   if(typeof v==='string'){characters+=v.length;if(v.length>LIMITS.text||characters>LIMITS.raw||controls.test(v)||!validUnicode(v))reject('string_limit');return v;}
   if(typeof v!=='object'||seen.has(v))reject('non_json_value');
   const array=Array.isArray(v),proto=Object.getPrototypeOf(v);
   if(proto!==(array?Array.prototype:Object.prototype)&&proto!==null)reject('non_plain_object');
   const descriptors=Object.getOwnPropertyDescriptors(v),keys=Reflect.ownKeys(descriptors);
   if(keys.some(k=>typeof k!=='string'||poison.has(k)))reject('unsafe_key');
   if(array){if(v.length>LIMITS.array||keys.length!==v.length+1)reject('array_limit');}
   else if(keys.length>LIMITS.keys)reject('object_limit');
   seen.add(v);const result=array?[]:{};
   for(const key of keys){
    if(array&&key==='length')continue;
    const descriptor=descriptors[key];if(!own(descriptor,'value')||!descriptor.enumerable)reject('non_json_property');
    if(array&&!/^(?:0|[1-9]\d*)$/.test(key))reject('non_json_property');
    characters+=key.length;if(characters>LIMITS.raw)reject('payload_limit');
    result[key]=clone(descriptor.value,depth+1);
   }
   seen.delete(v);return result;
  }
  return clone(value,0);
 }

 const painGroups=[
  ['transit',/换乘|接驳|转机|转车|转场|跨城|跨省|多地|多城|交通衔接|transfer|connections?/i],
  ['care',/老人|长辈|孩子|带娃|儿童|轮椅|行动不便|elderly|children|wheelchair/i],
  ['driving',/开车|驾驶|自驾|山路|夜路|长途驾驶|driving|drive/i],
  ['booking',/订票|订房|预约|预订|票务|酒店协调|住宿协调|bookings?|reservations?/i],
  ['coordination',/协调|行李|多人|luggage|coordination/i],
  ['language',/多语言|语言不通|语言障碍|language barrier/i]
 ];
 const burden=/难|累|不便|赶|紧|折腾|麻烦|复杂|不会|不敢|找不到|来不及|不想|负担|频繁|多次|多段|长途|没有时间|没时间|体力|照顾|协调|行动不便|跨城换乘|带(?:着)?(?:老人|长辈)|困难|hard|tiring|difficult|unable|cannot|struggle/i;
 const serviceGroups=[
  ['transport',/包车|接送|接机|送机|接驳|租车|司机|charter|airport transfer|car rental|driver/i],
  ['meal',/餐厅|餐馆|饭店|餐饮|美食|午饭|午餐|晚饭|晚餐|早饭|早餐|吃饭|火锅|restaurant|dining|lunch|dinner|breakfast/i],
  ['stay',/酒店|住宿|民宿|旅馆|客栈|hotel|lodging|accommodation/i],
  ['guide',/向导|导游|讲解|导览|guide|guided tour/i],
  ['photo',/旅拍|摄影|拍摄|拍照服务|photograph|photo shoot/i],
  ['ticket',/门票|预约入场|订票|票务|ticket|admission/i],
  ['luggage',/行李寄存|寄存行李|寄存处|luggage storage/i]
 ];
 function families(text){return painGroups.filter(([,pattern])=>pattern.test(text)).map(([name])=>name);}
 function agencyMeta(value){
  if(!exact(value,['estimated_overlap_score','detected_pain_points','saved_effort_pitch']))return null;
  const score=value.estimated_overlap_score,pains=list(value.detected_pain_points,5,100),pitch=field(value.saved_effort_pitch,160);
  if(typeof score!=='number'||!Number.isFinite(score)||score<.75||score>1||!pains||!pitch)return null;
  if(pains.some(p=>!families(p).length||!burden.test(p))||!families(pitch).length||!/省|减少|免|代|统一|协调|安排|衔接|集中|帮|接驳|接送|避免|reduce|save|arrange|coordinate/i.test(pitch))return null;
  const all=families(pains.join(' '));if(!families(pitch).some(f=>all.includes(f)))return null;
  if(sameTour.test(pains.join(' ')+pitch))return null;
  return {estimated_overlap_score:score,detected_pain_points:pains,saved_effort_pitch:pitch};
 }
 function slot(value){
  const keys=['slot_id','slot_type','title','reason','keywords','category_tag','geo_anchor','trigger_timing','agency_trigger_meta','external_provider_payload'];
  if(!exact(value,keys,keys.filter(k=>!['agency_trigger_meta','external_provider_payload'].includes(k))))return null;
  if(typeof value.slot_id!=='string'||!idPattern.test(value.slot_id)||!['local_service','agency_package'].includes(value.slot_type))return null;
  const title=field(value.title,80),reason=field(value.reason,25),keywords=list(value.keywords,6,32),tag=field(value.category_tag,32);
  if(!title||!reason||!keywords||!tag||!exact(value.geo_anchor,['city','poi_hint'])||!timings.has(value.trigger_timing))return null;
  const city=field(value.geo_anchor.city,60,{empty:true}),poi=field(value.geo_anchor.poi_hint,100,{empty:true});
  if(city===null||poi===null||!city&&!poi)return null;
  const result={slot_id:value.slot_id,slot_type:value.slot_type,title,reason,keywords:[...new Set(keywords)],category_tag:tag,geo_anchor:{city,poi_hint:poi},trigger_timing:value.trigger_timing,external_provider_payload:null};
  if(value.slot_type==='agency_package'){
   const meta=agencyMeta(value.agency_trigger_meta);if(!meta||sameTour.test([title,reason,tag,...keywords].join(' ')))return null;
   result.agency_trigger_meta=meta;
  }
  return result;
 }
 function safeSlots(values){
  if(!Array.isArray(values)||values.length>LIMITS.slots)return [];
  const result=[],seen=new Set();let local=0,agency=0;
  for(const value of values){const next=slot(value);if(!next||seen.has(next.slot_id))continue;
   if(next.slot_type==='local_service'&&local>=2||next.slot_type==='agency_package'&&agency>=1)continue;
   seen.add(next.slot_id);if(next.slot_type==='local_service')local++;else agency++;result.push(next);
  }
  return result;
 }
 function normalize(value){
  try{
   const data=cloneJSON(value);
   if(!exact(data,rootKeys,['intent','action_draft','card_slots'])||!intents.has(data.intent))return bad('invalid_root');
   if(!Array.isArray(data.card_slots)||data.card_slots.length>LIMITS.slots)return bad('invalid_slots');
   const reply=own(data,'reply_text')?field(data.reply_text,LIMITS.text,{empty:true,plain:false}):undefined;
   if(reply===null)return bad('invalid_reply_text');
   let draft=null;
   if(data.action_draft!==null){
    const d=data.action_draft;
    if(!exact(d,['draft_id','draft_type','summary_title','diff_preview','payload'])||typeof d.draft_id!=='string'||!idPattern.test(d.draft_id)||d.draft_type!==draftFor[data.intent]||!record(d.payload))return bad('invalid_action_draft');
    if(data.intent==='plan_trip'&&d.payload.operation!=='create'||data.intent==='edit_itinerary'&&!['update','delete'].includes(d.payload.operation))return bad('intent_operation_mismatch');
    const title=field(d.summary_title,80),preview=list(d.diff_preview,8,200);
    if(!title||!preview)return bad('invalid_action_draft');
    draft={draft_id:d.draft_id,draft_type:d.draft_type,summary_title:title,diff_preview:preview,payload:d.payload};
   }
   const payload={intent:data.intent,action_draft:draft,card_slots:safeSlots(data.card_slots)};
   if(reply!==undefined)payload.reply_text=reply;
   return {payload,invalid:false};
  }catch(error){return bad(error?.message||'invalid_payload');}
 }

 function tagKey(value){return typeof value==='string'?value.trim().normalize('NFKC').toLowerCase():'';}
 const requestVerb=/推荐|找|需要|要个|要一|想订|想找|预订|订票|预约|安排|帮|请|哪里|哪家|有没有|能否|可以.*(?:包车|接送|接驳)|允许|愿意|recommend|find|book|reserve|need|help|where|arrange|looking for/i;
 const globalRefusal=/不用[^。！？!?\n;；，,]{0,4}推荐|不(?:要|用|需要|想要|想)[^。！？!?\n;；，,]{0,5}(?:推荐|服务|推销|广告)|别[^。！？!?\n;；，,]{0,4}(?:推荐|推销)|停止推荐|拒绝推荐|no recommendations|do not recommend|don't recommend/i;
 const negative=/不(?:要|用|需要|想|考虑|接受|打算)|无需|不用|不要|别|拒绝|没(?:有)?(?:带|请|要)|没有.{0,3}(?:老人|孩子|负担)|只.{0,3}(?:自由行|自己安排)|no need|do not|don't|without|not bringing/i;
 function denied(text,pattern){return text.split(/[。！？!?\n;；，,]/).some(part=>negative.test(part)&&pattern.test(part));}
 function absentPain(text,pattern){return text.split(/[。！？!?\n;；，,]/).some(part=>/没(?:有)?带|不带|不涉及|不存在|无需|不用照顾|不需要换乘|没有老人|没有孩子|不(?:是)?(?:特别|太|怎么|算|很)?(?:麻烦|累|难|复杂|困难|折腾)|不担心|不怕|没有.{0,4}(?:困难|负担|麻烦)|很方便|很轻松|without|not bringing/i.test(part)&&pattern.test(part));}
 function requestedServices(text){
  const positive=text.split(/[。！？!?\n;；，,]/).filter(part=>/推荐|找|预订|订票|预约|安排|协调|需要|要个|要一|想订|想找|哪里|哪家|有没有|允许|愿意|可以|recommend|find|book|reserve|need|where|arrange|looking for/i.test(part));
  return serviceGroups.filter(([,pattern])=>positive.some(part=>pattern.test(part))&&!denied(text,pattern)).map(([name])=>name);
 }
 function filterSlots(values,{dismissed_tags=[],request_text=''}={}){
  try{
   const slots=safeSlots(cloneJSON(values)),request=typeof request_text==='string'?request_text.slice(-LIMITS.text):'';
   if(!request.trim()||globalRefusal.test(request))return [];
   const dismissed=new Set((Array.isArray(dismissed_tags)?dismissed_tags:[]).slice(0,128).map(tagKey)),services=requestedServices(request);
   const genericLocal=/推荐.{0,6}(?:当地|本地|附近).{0,4}服务|(?:需要|帮我找).{0,6}(?:当地|本地|附近).{0,4}服务/.test(request)&&!negative.test(request);
   const requestPain=painGroups.filter(([,pattern])=>!absentPain(request,pattern)&&request.split(/[。！？!?\n;；，,]/).some(part=>pattern.test(part)&&burden.test(part))).map(([name])=>name);
   const agencyTerms=/旅行社|旅行团|跟团|小团|包团|定制团|定制方案|打包|套餐|代订|代办|统一安排|tour operator|travel agency|package tour/i;
   const agencyRefused=denied(request,agencyTerms)||/同城|单城|不出城|市内接送|城内接送|只(?:是)?(?:一个人|一人).{0,6}(?:随便|逛)|只.{0,4}(?:自由行|自己安排)/.test(request);
   const agencyAsked=requestVerb.test(request)&&agencyTerms.test(request);
   const complexHelp=requestPain.includes('care')&&requestPain.includes('transit')&&/跨城|跨省|多城|多个城市/.test(request)&&/多次换乘|多段换乘|连续换乘|几次换乘|换乘.{0,4}[2-9二三四五六七八九]次/.test(request)&&services.includes('transport');
   return slots.filter(item=>{
    if(dismissed.has(tagKey(item.category_tag)))return false;
    if(item.slot_type==='local_service'){
     const words=[item.category_tag,item.title,...item.keywords].join(' '),groups=serviceGroups.filter(([,pattern])=>pattern.test(words)).map(([name])=>name);
     return genericLocal||groups.some(group=>services.includes(group));
    }
    if(agencyRefused||!burden.test(request)||!agencyAsked&&!complexHelp)return false;
    const meta=item.agency_trigger_meta;
    return meta.detected_pain_points.every(p=>families(p).every(f=>requestPain.includes(f)))&&families(meta.saved_effort_pitch).some(f=>requestPain.includes(f));
   });
  }catch{return [];}
 }

 function stripLeadingThinking(raw){
  // Some compatible providers put their reserved reasoning block in content.
  // Only consume it before the first ordinary character, never inside prose
  // or a code fence. Partial openers remain buffered until they disambiguate.
  let offset=0;
  while(offset<raw.length){
   while(offset<raw.length&&/\s/.test(raw[offset]))offset++;
   const opener=raw.slice(offset,offset+7).toLowerCase();
   if(opener&&'<think>'.startsWith(opener)&&opener.length<7)return {processedRaw:'',offset:raw.length,incomplete:true};
   if(opener!=='<think>')break;
   const close=/<\/think>/ig;close.lastIndex=offset+7;const match=close.exec(raw);
   if(!match)return {processedRaw:'',offset:raw.length,incomplete:true};
   offset=match.index+match[0].length;
  }
  return {processedRaw:raw.slice(offset),offset,incomplete:false};
 }
 function textValue(raw,{partial=false}={}){
  let text=raw.replace(/^\uFEFF/,'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim();
  if(partial&&/[\uD800-\uDBFF]$/.test(text))text=text.slice(0,-1);
  text=text.slice(0,LIMITS.text);if(/[\uD800-\uDBFF]$/.test(text))text=text.slice(0,-1);
  return text.trimEnd();
 }
 function stripFences(raw){
  let text=raw.trim().replace(/^\uFEFF/,'');
  const open=/^```(?:json)?[ \t]*(?:\r?\n|(?=[{[]))/i.exec(text);
  if(open){text=text.slice(open[0].length);text=text.replace(/(?:\r?\n)?[ \t]*```[ \t]*$/,'');}
  return text.trim();
 }
 function rootFragment(raw){
  // Inspect only root object keys, never words inside strings or nested data.
  let depth=0,string=false,escape=false,start=0,key=false,wantsKey=false,quote='';
  for(let i=0;i<raw.length;i++){
   const c=raw[i];
   if(string){if(escape){escape=false;continue;}if(c==='\\'){escape=true;continue;}if(c===quote){
     string=false;if(key)try{const name=quote==='"'?JSON.parse(raw.slice(start,i+1)):raw.slice(start+1,i);if(rootKeys.includes(name))return true;}catch{}key=false;
    }continue;}
   if(c==='"'||c==="'"){string=true;quote=c;start=i;key=depth===1&&wantsKey;wantsKey=false;continue;}
   if(depth===1&&wantsKey&&/[A-Za-z_$]/.test(c)){
    const token=/^[A-Za-z_$][A-Za-z0-9_$]*/.exec(raw.slice(i))[0],rest=raw.slice(i+token.length);
    if(rootKeys.includes(token)&&/^\s*(?::|$)/.test(rest)||!rest&&rootKeys.some(k=>k.startsWith(token)))return true;
    i+=token.length-1;wantsKey=false;continue;
   }
   if(c==='{'||c==='['){depth++;if(depth===1)wantsKey=c==='{';}else if(c==='}'||c===']'){depth--;if(depth===0)break;}
   else if(c===','&&depth===1)wantsKey=true;
  }
  if(string&&key){const fragment=raw.slice(start+1);if(fragment&&rootKeys.some(k=>k.startsWith(fragment)))return true;}
  return false;
 }
 function codeRanges(raw){
  const ranges=[],fence=/^[ \t]*```([^\n]*)$/gm;let opened=null,match;
  while((match=fence.exec(raw))){const label=match[1].trim();if(opened!==null){if(!label){ranges.push([opened,fence.lastIndex]);opened=null;}}else if(label&&!/^json(?:\s|[{[]|$)/i.test(label)&&!/^[{[]/.test(label))opened=match.index;}
  if(opened!==null)ranges.push([opened,raw.length]);return ranges;
 }
 function inspectKeys(raw){
  const stack=[];let string=false,escape=false,start=0,key=false;
  for(let i=0;i<raw.length;i++){
   const c=raw[i],top=stack.at(-1);
   if(string){if(escape){escape=false;continue;}if(c==='\\'){escape=true;continue;}if(c==='"'){
     string=false;if(key){const name=JSON.parse(raw.slice(start,i+1));if(poison.has(name))reject('unsafe_key');if(top.keys.has(name))reject('duplicate_key');top.keys.add(name);top.expectsKey=false;}key=false;
    }continue;}
   if(c==='"'){string=true;start=i;key=!!top?.expectsKey;continue;}
   if(c==='{'||c==='[')stack.push({keys:new Set(),expectsKey:c==='{',object:c==='{'});
   else if(c==='}'||c===']')stack.pop();else if(c===','&&top?.object)top.expectsKey=true;
  }
 }
 function containerEnd(raw,start){
  let depth=0,quote='',escape=false;
  for(let i=start;i<raw.length;i++){
   const c=raw[i];if(quote){if(escape)escape=false;else if(c==='\\')escape=true;else if(c===quote)quote='';continue;}
   if(c==='"'||c==="'")quote=c;else if(c==='{'||c==='[')depth++;else if((c==='}'||c===']')&&--depth===0)return i+1;
  }
  return raw.length;
 }
 function arrayProtocol(raw){
  let quote='',escape=false;
  for(let i=1;i<raw.length;i++){
   const c=raw[i];if(quote){if(escape)escape=false;else if(c==='\\')escape=true;else if(c===quote)quote='';continue;}
   if(c==='"'||c==="'")quote=c;
   else if(c==='{'){if(rootFragment(raw.slice(i)))return true;i=containerEnd(raw,i)-1;}
  }
  return false;
 }
 function naturalBoundary(raw){
  const excluded=codeRanges(raw),inCode=at=>excluded.some(([from,to])=>at>=from&&at<=to),markers=/(?:^|\n)[ \t]*---JSON_PAYLOAD---/g;let marker;
  while((marker=markers.exec(raw))){const start=marker.index+(raw[marker.index]==='\n'?1:0);if(!inCode(start))return {text:raw.slice(0,start),json:raw.slice(marker.index+marker[0].length),kind:'marker'};}
  const leading=raw.trimStart(),offset=raw.length-leading.length;
  if(/^[{[]\s*(?:["}\]{[\d\-]|true\b|false\b|null\b|$)/.test(leading))return {text:'',json:leading,kind:'json'};
  const fence=/(?:^|\n)[ \t]*```(?:json)?[ \t]*(?:\r?\n|(?=[{[])|$)/ig;let match;
  while((match=fence.exec(raw))){
   const start=match.index+(raw[match.index]==='\n'?1:0),body=stripFences(raw.slice(start));
   if(inCode(start))continue;
   if(/```json/i.test(match[0])||/^[{[]/.test(body)&&rootFragment(body)||start===offset&&/^[{[]/.test(body))return {text:raw.slice(0,start),json:body,kind:'fence'};
  }
  let cursor=0;
  while(cursor<raw.length){
   const relative=raw.slice(cursor).search(/[{[]/);if(relative<0)break;const start=cursor+relative,end=containerEnd(raw,start),container=raw.slice(start,end);
   if(!inCode(start)&&(raw[start]==='{'?rootFragment(container):arrayProtocol(container)))return {text:raw.slice(0,start),json:raw.slice(start),kind:'json'};
   cursor=end;
  }
  return null;
 }
 function decode(raw){
  let content=raw.replace(/^\uFEFF/,'');
  // A generic outer fence sometimes wraps the entire two-section response.
  if(/^\s*```(?:json)?[ \t]*\r?\n/i.test(content)&&/(?:^|\n)[ \t]*---JSON_PAYLOAD---/.test(content))content=stripFences(content);
  const boundary=naturalBoundary(content);
  if(!boundary)return content.trim().length>LIMITS.text?{text:textValue(content),...bad('text_limit')}:{text:textValue(content),payload:null,invalid:false};
  const natural=textValue(boundary.text),json=stripFences(boundary.json);let data;
  if(boundary.text.trim().length>LIMITS.text)return {text:natural,...bad('text_limit')};
  try{data=JSON.parse(json);inspectKeys(json);}catch(error){return {text:natural,...bad(['unsafe_key','duplicate_key'].includes(error.message)?error.message:'invalid_json')};}
  const normalized=normalize(data),reply=typeof data?.reply_text==='string'?textValue(data.reply_text):'';
  if(!natural&&boundary.kind!=='marker'&&!reply)return {text:'',...bad('reply_text_required')};
  return {text:natural||reply,...normalized};
 }

 function scanner(){
  let at=0,safe=0,buffered=false,line=true;
  return {
   scan(raw){
    if(buffered)return safe;
    while(at<raw.length){
     const c=raw[at];
     if(at===0&&c==='\uFEFF'){at++;safe=at;continue;}
     if(line&&c==='-'){
      const candidate=raw.slice(at,at+MARKER.length);
      if(MARKER.startsWith(candidate)){if(candidate.length===MARKER.length)buffered=true;return safe;}
     }
     if(line&&c==='`'){
      const tail=raw.slice(at),breakAt=tail.indexOf('\n');
      if('```'.startsWith(tail)||/^```(?:json)?[ \t\r]*$/i.test(tail))return safe;
      if(/^```(?:json)?[ \t\r]*\n/i.test(tail)||/^```(?:json)?[ \t]*(?=[{[])/i.test(tail)){buffered=true;return safe;}
      if(breakAt<0&&/^```(?:j|js|jso)$/i.test(tail))return safe;
     }
     if(c==='{'||c==='['){
      buffered=true;return safe;
     }
     at++;safe=at;if(c==='\n')line=true;else if(!/[ \t\r]/.test(c))line=false;
    }
    return safe;
   }
  };
 }
 function createStream({onText}={}){
  let raw='',processedRaw='',text='',failure='',finished=null,thinkingIncomplete=false,prefixOffset=0,scan=scanner();
  function publish(next){if(next!==text){text=next;if(typeof onText==='function')onText(text);}return text;}
  function push(chunk){
   if(finished||failure)return text;
   if(typeof chunk!=='string'){failure='invalid_chunk';return text;}
   const room=LIMITS.raw-raw.length;raw+=chunk.slice(0,room);if(chunk.length>room)failure='response_limit';
   const leading=stripLeadingThinking(raw);processedRaw=leading.processedRaw;thinkingIncomplete=leading.incomplete;
   if(leading.offset!==prefixOffset){prefixOffset=leading.offset;scan=scanner();}
   return publish(textValue(processedRaw.slice(0,scan.scan(processedRaw)),{partial:true}));
  }
  function finish({cancelled=false,truncated=false,complete=true}={}){
   if(failure||cancelled||truncated||!complete){finished={text,...bad(failure||(cancelled?'cancelled':'truncated'))};return finished;}
   if(finished)return finished;
   if(thinkingIncomplete){finished={text,...bad('incomplete_thinking')};return finished;}
   const result=decode(processedRaw);
   // An unfinished reserved delimiter is not ordinary chat text.
   const tail=/(?:^|\n)[ \t]*(-[^\n]*)$/.exec(processedRaw);
   if(tail&&tail[1].length>=3&&MARKER.startsWith(tail[1])&&tail[1]!==MARKER){finished={text,...bad('incomplete_marker')};return finished;}
   if(result.text.length>LIMITS.text){finished={text,...bad('text_limit')};return finished;}
   publish(result.text);finished={...result,text};return finished;
  }
  return Object.freeze({push,finish,cancel:()=>finish({cancelled:true}),get text(){return text;}});
 }
 function parse(raw,options={}){const stream=createStream();stream.push(raw);return stream.finish(options);}
 function visible(raw,{partial=false}={}){const stream=createStream();const text=stream.push(raw);return partial?text:stream.finish().text;}
 return Object.freeze({MARKER,LIMITS,createStream,parse,visible,normalize,filterSlots});
});

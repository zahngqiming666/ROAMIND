/* Read-only previews and explicit adoption. A model payload is never a write
   authority: only a record rechecked by YouyouDrafts can enable the buttons. */
(function(root){
 'use strict';
 const mounts=new WeakMap(),validStates=new Set(['pending','applying','applied','declined']);
 const text=value=>typeof value==='string'?value:'';
 const clean=value=>text(value).replace(/data:[^\s"'<>]*,[^\s"'<>]+/gi,'[媒体已省略]').replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g,'[密钥已隐藏]').replace(/(?:api[_ -]?key|authorization|access[_ -]?token|refresh[_ -]?token|password)\s*["']?\s*[:=]\s*["']?[^\s"',;}]+/gi,'[敏感配置已隐藏]').replace(/\bBearer\s+[A-Za-z0-9._~+\/-]{8,}/gi,'[凭据已隐藏]').replace(/[A-Za-z0-9+/_-]{256,}={0,2}/g,'[编码内容已省略]');
 const privateText=value=>typeof value==='string'&&clean(value)!==value;
 function privateValue(value){return typeof value==='string'?privateText(value):!!value&&typeof value==='object'&&Object.values(value).some(privateValue);}
 const errorText=error=>clean(typeof error==='string'?error:error?.message||'暂时未能完成，请稍后重试。').slice(0,500);
 const invalid=()=>{throw new Error('这份草稿的预览不完整，请重新生成后核对。')};
 function strings(values){if(!Array.isArray(values)||values.some(v=>typeof v!=='string'))invalid();return values.slice();}
 function dayDate(start,index){
  if(!/^\d{4}-\d\d-\d\d$/.test(start))return '';
  const date=new Date(start+'T12:00:00Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==start)return '';
  date.setUTCDate(date.getUTCDate()+index);return date.toISOString().slice(0,10);
 }
 function review(record){
  if(!record||typeof record.summary_title!=='string'||!record.payload)invalid();
  const p=record.payload,type=record.draft_type,sections=[],result={title:record.summary_title,diff:strings(record.diff_preview),sections,destructive:type==='itinerary_patch'&&p.operation==='delete',label:'待你确认',acceptText:'确认写入',previewLabel:'展开完整内容'};
  if(type==='itinerary_patch'){
   if(p.operation==='delete'){
    result.acceptText='确认删除整本行程';result.previewLabel='展开删除范围';
    sections.push({title:'删除范围',paragraphs:result.diff.slice()});
   }else{
    const plan=p.plan;if(!plan||!Array.isArray(plan.itinerary?.days)||!Array.isArray(plan.itinerary.entries))invalid();
    sections.push({title:plan.title,meta:['出发日期：'+(plan.startDate||'待定'),'目的地：'+(strings(plan.destinations).join('、')||'待定')]});
    const entries=plan.itinerary.entries,seen=new Set();
    const item=e=>{
     if(!e||typeof e.title!=='string'||typeof e.note!=='string')invalid();
     const meta=[e.node_type==='hard_anchor'?'固定预约 '+e.exact_time:e.node_type==='flex_pool'?'随缘 · '+({morning:'上午',afternoon:'下午',evening:'晚上',anytime:'随时'}[e.fuzzy_slot]||'随时'):e.time,e.status==='done'?'去了':e.status==='skipped'?'随缘跳过':'',e.postponed_from_day?'从第 '+e.postponed_from_day+' 天挪来':'',e.place,e.address,{route:'关联路线',service:'关联服务',activity:'活动'}[e.kind],{departure:'出发',return:'返程'}[e.leg]].filter(Boolean);
     return {title:e.title,meta,paragraphs:e.note?[e.note]:[]};
    };
    plan.itinerary.days.forEach((day,i)=>{
     seen.add(day.id);const items=entries.filter(e=>e.dayId===day.id).map(item),date=dayDate(plan.startDate,i);
     sections.push({title:'第 '+(i+1)+' 天'+(day.title?' · '+day.title:''),meta:date?[date]:[],items,paragraphs:items.length?[]:['这一天暂未安排事项。']});
    });
    const unassigned=entries.filter(e=>!e.dayId);if(unassigned.length)sections.push({title:'待安排日期',items:unassigned.map(item)});
    if(entries.some(e=>e.dayId&&!seen.has(e.dayId)))invalid();
    result.previewLabel='展开完整行程';result.acceptText=p.operation==='create'?'确认创建行程':'确认更新行程';
   }
  }else if(type==='journal_entry'){
   if(!Array.isArray(p.entries)||!p.entries.length)invalid();
   p.entries.forEach((entry,i)=>{
    if(typeof entry.title!=='string'||typeof entry.text!=='string'||!Array.isArray(entry.moment_ids))invalid();
    sections.push({title:'第 '+(i+1)+' 页 · '+entry.title,meta:[entry.date,entry.place,entry.moment_ids.length?'引用 '+entry.moment_ids.length+' 条授权片刻':'独立文字页'].filter(Boolean),paragraphs:[entry.text||'这一页没有新增文字。']});
   });
   result.previewLabel='展开手账全文';result.acceptText=p.operation==='replace_page'?'确认替换这一页':p.operation==='create'?'确认创建手账':'确认追加书页';
  }else if(type==='pre_trip_summary'||type==='post_trip_summary'){
   const summary=p.summary;if(!summary||typeof summary.title!=='string')invalid();
   sections.push({title:summary.title,bullets:strings(summary.items)});
   if(type==='pre_trip_summary')sections.push({title:'出发前的准备',bullets:strings(summary.tips)});
   else {if(typeof summary.quote!=='string')invalid();sections.push({title:'回忆短句',paragraphs:[summary.quote]});}
   result.previewLabel='展开摘要全文';result.acceptText='确认保存'+(type==='pre_trip_summary'?'行前':'行后')+'摘要';
  }else invalid();
  return result;
 }
 function safeSlot(slot){
  // Only the protocol's inert demand fields can appear in optional debug JSON.
  if(!slot||privateValue(slot))return null;
  const next={slot_id:slot.slot_id,slot_type:slot.slot_type,title:slot.title,reason:slot.reason,category_tag:slot.category_tag,keywords:(slot.keywords||[]).filter(v=>typeof v==='string').slice(0,6),geo_anchor:{city:text(slot.geo_anchor?.city),poi_hint:text(slot.geo_anchor?.poi_hint)},trigger_timing:slot.trigger_timing,external_provider_payload:null};
  if(slot.slot_type==='agency_package'){const meta=slot.agency_trigger_meta;next.agency_trigger_meta={estimated_overlap_score:meta?.estimated_overlap_score,detected_pain_points:(meta?.detected_pain_points||[]).filter(v=>typeof v==='string').slice(0,5),saved_effort_pitch:text(meta?.saved_effort_pitch)};}
  return next;
 }
 function mount(host,message,options={}){
  if(!host?.appendChild)throw new TypeError('请提供卡片容器。');
  mounts.get(host)?.dispose();
  const doc=host.ownerDocument,owner=options.owner??root.YouyouContext?.currentOwner?.()??root.YouyouDrafts?.currentOwner?.(),expanded=new Set();
  let disposed=false,epoch=0,busy=false,checking=false,source=null,checked=null,state=null,actionError='',saveError='',savePending=false,again=false;
  const node=(tag,className,value)=>{const e=doc.createElement(tag);if(className)e.className=className;if(value!==undefined)e.textContent=String(value);return e;};
  const wrapper=node('div','yy-cards'),errorHost=node('div','yy-cards-errors'),draftHost=node('div','yy-draft-host'),slotsHost=node('div','yy-slots');
  wrapper.append(errorHost,draftHost,slotsHost);host.append(wrapper);
  const currentOwner=()=>root.YouyouDrafts?.currentOwner?.()??root.YouyouContext?.currentOwner?.();
  function live(){try{return !disposed&&mounts.get(host)===api&&host.isConnected&&!!owner&&currentOwner()===owner&&(typeof options.alive!=='function'||options.alive());}catch{return false;}}
  const same=record=>live()&&message.draftRecord===record;
  function tell(value){if(live())options.notice?.(errorText(value));}
  function note(target,value,role='status'){if(!value)return;const p=node('p','yy-card-note',errorText(value));p.setAttribute('role',role);target.append(p);}
  function button(label,attribute,fn,className=''){const b=node('button','yy-card-button '+className,label);b.type='button';b.setAttribute(attribute,'');b.onclick=fn;return b;}
  function details(label,key,attribute){
   const box=node('details','yy-card-details'),summary=node('summary','',label);box.setAttribute(attribute,'');box.open=expanded.has(key);box.append(summary);
   box.addEventListener('toggle',()=>{if(box.open)expanded.add(key);else expanded.delete(key);});return box;
  }
  function renderErrors(){errorHost.replaceChildren();if(message.draftError)note(errorHost,message.draftError);}
  function paragraph(parent,value,className=''){const p=node('p',className,value);parent.append(p);return p;}
  function renderSection(section){
   const block=node('section','yy-review-section');block.append(node('h5','',section.title));
   if(section.meta?.length)paragraph(block,section.meta.join(' · '),'yy-review-meta');
   for(const value of section.paragraphs||[])paragraph(block,value,'yy-review-text');
   if(section.bullets?.length){const list=node('ol','yy-review-list');for(const value of section.bullets)list.append(node('li','',value));block.append(list);}
   if(section.items?.length){const list=node('ol','yy-review-items');for(const item of section.items){const li=node('li','');li.append(node('strong','',item.title));if(item.meta?.length)paragraph(li,item.meta.join(' · '),'yy-review-meta');for(const value of item.paragraphs||[])paragraph(li,value,'yy-review-text');list.append(li);}block.append(list);}
   return block;
  }
  function renderDraft(){
   if(!live())return;draftHost.replaceChildren();if(!message.draftRecord)return;
   const card=node('article','yy-draft');card.setAttribute('data-youyou-draft','');card.setAttribute('aria-busy',String(busy||checking));draftHost.append(card);
   if(!checked){card.append(node('strong','yy-card-title','草稿确认'));const status=node('p','yy-card-note',state?.message||'正在核对这份草稿…');status.setAttribute('data-draft-status','');status.setAttribute('role','status');card.append(status);return;}
   let view;try{view=review(checked);}catch(error){note(card,error);return;}
   card.dataset.destructive=String(view.destructive);card.append(node('span','yy-card-eyebrow',view.destructive?'删除确认':'草稿确认'),node('h4','yy-card-title',view.title));
   const status=node('p','yy-draft-status');status.setAttribute('data-draft-status','');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   const applied=state?.status==='applied',declined=state?.status==='declined';
   status.textContent=busy?'正在处理…':checking?'正在核对…':applied?(view.destructive?'已确认删除':'已采纳，内容已写入'):declined?'已暂不采纳，未写入':state?.status==='applying'?'正在写入，请稍候':'待你确认，尚未写入';
   card.append(status);const diff=node('ul','yy-draft-diff');for(const line of view.diff)diff.append(node('li','',line));card.append(diff);
   const full=details(view.previewLabel,'draft:'+checked.id,'data-draft-preview'),body=node('div','yy-review-body');for(const section of view.sections)body.append(renderSection(section));full.append(body);card.append(full);
   if(actionError)note(card,actionError);if(saveError)note(card,saveError);
   const actions=node('div','yy-card-actions');
   if(state?.status==='pending'||state?.status==='applying'){
    const accept=button(view.acceptText,'data-draft-accept',()=>act('accept'),view.destructive?'yy-card-danger':'yy-card-primary'),decline=button('暂不采纳','data-draft-decline',()=>act('decline'));
    accept.disabled=decline.disabled=busy||checking||state.status!=='pending';actions.append(accept,decline);
   }else if(applied&&!view.destructive&&state.receipt&&typeof options.openTarget==='function'){
    const open=button('打开'+(checked.draft_type==='itinerary_patch'?'行程':checked.draft_type==='journal_entry'?'手账':'摘要'),'data-draft-open',openTarget,'yy-card-primary');open.disabled=busy||checking;actions.append(open);
   }
   if(savePending){const retry=button('重试保存对话','data-draft-retry-save',retrySave);retry.disabled=busy||checking;actions.append(retry);}
   if(actions.childElementCount)card.append(actions);
  }
  function requestText(){const value=typeof options.requestText==='function'?options.requestText():options.requestText;return typeof value==='string'?value:'';}
  function filter(){return (root.YouyouContext?.filterSlots?.(message.payload?.card_slots||[],{owner,request_text:requestText()})||[]).map(safeSlot).filter(Boolean);}
  function renderSlots(){
   if(!live())return;slotsHost.replaceChildren();if(message.protocol!=='youyou-v1')return;
   let slots;try{slots=filter();}catch{note(slotsHost,'暂时无法读取推荐偏好，需求卡尚未显示。');return;}
   for(const slot of slots){
    const card=node('article','yy-slot');card.setAttribute('data-youyou-slot',slot.slot_id);card.dataset.category=slot.category_tag;
    const top=node('div','yy-slot-top');top.append(node('span','yy-card-eyebrow',slot.slot_type==='agency_package'?'行程协助需求':'当地服务需求'));
    const dismiss=button('不感兴趣','data-slot-dismiss',async()=>{
     if(!live()||dismiss.disabled)return;dismiss.disabled=true;
     try{await root.YouyouContext.dismiss(slot.category_tag,{owner});if(!live())return;renderSlots();options.changed?.();}
     catch(error){if(live()){dismiss.disabled=false;tell(error);}}
    },'yy-slot-dismiss');dismiss.setAttribute('aria-label','不再推荐'+slot.category_tag);top.append(dismiss);card.append(top);
    const box=details(slot.title,'slot:'+slot.slot_id,'data-slot-details'),summary=box.querySelector('summary');summary.append(node('span','yy-slot-reason',slot.reason));
    const content=node('div','yy-slot-content'),geo=[slot.geo_anchor?.city,slot.geo_anchor?.poi_hint].filter(Boolean).join(' · ');
    const facts=node('dl','yy-slot-facts');for(const [label,value] of [['范围',geo],['关键词',(slot.keywords||[]).join('、')],['适合何时',{pre_trip_3d:'出发前准备',before_meal:'用餐前',on_route:'旅途中',anytime:'按需安排'}[slot.trigger_timing]]])if(value){facts.append(node('dt','',label),node('dd','',value));}content.append(facts);
    if(slot.agency_trigger_meta){const meta=slot.agency_trigger_meta;content.append(node('h5','','想减少的麻烦'));const pains=node('ul','');for(const pain of meta.detected_pain_points||[])pains.append(node('li','',pain));content.append(pains);paragraph(content,meta.saved_effort_pitch,'yy-slot-pitch');}
    const debug=details('调试：需求元数据','debug:'+slot.slot_id,'data-slot-debug');debug.classList.add('yy-slot-debug');debug.append(node('pre','',JSON.stringify(slot,null,2)));content.append(debug);box.append(content);card.append(box);slotsHost.append(card);
    let wasOpen=box.open;box.addEventListener('toggle',()=>{
     const opening=box.open&&!wasOpen;wasOpen=box.open;if(!opening||!box.isConnected||!live())return;
     const detail={owner,slot:JSON.parse(JSON.stringify(slot))};host.dispatchEvent(new CustomEvent('roamind:youyou-slot-open',{bubbles:true,detail}));
     try{options.onSlotOpen?.(detail);}catch(error){tell(error);}
    });
   }
  }
  async function persist(){
   try{await options.persist?.();if(!live())return false;savePending=false;saveError='';return true;}
   catch(error){if(!live())return false;savePending=true;saveError=(state?.status==='applied'?'内容已经写入；':state?.status==='declined'?'已暂不采纳；':'')+'对话记录未能保存，可重试保存。';tell(saveError);return false;}
  }
  async function act(kind){
   if(!live()||busy||checking||state?.status!=='pending'||!checked)return;
   const input=source;busy=true;actionError='';renderDraft();
   try{
    const latest=await root.YouyouDrafts.status(input);if(!same(input))return;
    if(latest.status!=='pending'){state=latest;if(!validStates.has(latest.status)){checked=null;state.message=errorText(latest.message||'资料已经变化，请重新生成草稿。');}return;}
    const result=await root.YouyouDrafts[kind](input);if(!same(input))return;
    if(result?.draft_type&&result.integrity){message.draftRecord=result;source=result;checked=result;state={status:result.declined?'declined':'pending'};}
    else if(result?.status==='applied'&&result.receipt)state=result;
    else throw new Error('没有收到写入结果，请重新核对草稿状态。');
    const saved=await persist();if(!live())return;if(saved)options.changed?.();
   }catch(error){if(same(input)){actionError=errorText(error);const latest=await root.YouyouDrafts.status(input);if(same(input)){state=latest;if(!validStates.has(latest.status)){checked=null;state.message=actionError;}}}}
   finally{busy=false;if(live()){renderDraft();if(again){again=false;void refresh();}}}
  }
  async function retrySave(){if(!live()||busy||!savePending)return;busy=true;renderDraft();try{const saved=await persist();if(saved&&live())options.changed?.();}finally{busy=false;if(live())renderDraft();}}
  async function openTarget(){
   if(!live()||busy||!checked||state?.status!=='applied'||!state.receipt)return;const input=source;busy=true;renderDraft();
   try{const latest=await root.YouyouDrafts.status(input);if(!same(input))return;if(latest.status!=='applied'||!latest.receipt)throw new Error('当前草稿状态已变化，请重新打开对话。');await options.openTarget(latest.receipt);}
   catch(error){if(same(input)){actionError=errorText(error);tell(error);}}finally{busy=false;if(live())renderDraft();}
  }
  async function refresh(){
   if(!live())return;if(busy){again=true;return;}const mark=++epoch;
   wrapper.hidden=message.protocol!=='youyou-v1';if(wrapper.hidden)return;
   renderErrors();renderSlots();const input=message.draftRecord;
   if(!input){source=null;checked=null;state=null;renderDraft();return;}
   if(input!==source){source=input;checked=null;state=null;actionError='';saveError='';savePending=false;}
   checking=true;renderDraft();
   try{
    const result=await root.YouyouDrafts.status(input);if(!same(input)||mark!==epoch)return;
    state=result;if(validStates.has(result.status)&&!privateValue(input)){review(input);checked=input;}
    else{checked=null;state={status:'unavailable',message:privateValue(input)?'草稿含有敏感配置或媒体编码，请移除后重新生成。':errorText(result.message||'这份草稿暂时不能采纳，请重新生成。')};}
   }catch(error){if(same(input)&&mark===epoch){checked=null;state={status:'unavailable',message:errorText(error)};}}
   finally{if(mark===epoch&&live()){checking=false;renderDraft();}}
  }
  function onContext(){if(live())renderSlots();}
  function dispose(){if(disposed)return;disposed=true;epoch++;root.removeEventListener?.('roamind:youyou-context-changed',onContext);wrapper.remove();if(mounts.get(host)===api)mounts.delete(host);}
  const api={dispose,refresh};mounts.set(host,api);root.addEventListener?.('roamind:youyou-context-changed',onContext);
  Promise.resolve().then(refresh).catch(error=>tell(error));return api;
 }
 root.YouyouCards={mount,review};if(typeof module!=='undefined'&&module.exports)module.exports=root.YouyouCards;
})(typeof window==='undefined'?globalThis:window);

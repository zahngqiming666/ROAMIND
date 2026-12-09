/* One bounded, read-only request snapshot. Rendering and explicit adoption
   remain separate: neither prepare nor complete writes a journey or journal. */
(function(root){
 'use strict';
 const fail=(code,message)=>{throw Object.assign(new Error(message),{code})};
 const clone=value=>JSON.parse(JSON.stringify(value));
 function ownerMatches(owner){if(!owner||root.YouyouDrafts.currentOwner()!==owner)fail('OWNER_CHANGED','账号已变化，请重新打开这段对话。')}
 function evidence(messages,message){
  return [...(Array.isArray(messages)?messages:[]).filter(m=>m?.role==='user'&&!m.partial&&!m.demo&&(!m.status||m.status==='complete')).slice(-6).map(m=>String(m.text||'').slice(0,1000)),message].filter(Boolean).join('\n').slice(-8000);
 }
 async function prepare({message,images=[],messages=[],session,turnId,bookId='',includeMoments=false,explicitSelection=false,consent=false}={}){
  if(consent!==true)fail('CONSENT_REQUIRED','请先允许模型处理本次提问。');
  if(typeof message!=='string'||!message.trim()||message.trim().length>2000)fail('INVALID_MESSAGE','请填写 2000 字以内的问题。');
  if(!Array.isArray(images)||images.length>4||images.some(v=>typeof v!=='string'||v.length>2800000||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(v))||images.reduce((n,v)=>n+v.length,0)>8400000)fail('INVALID_IMAGES','请选择最多四张 JPEG、PNG 或 WebP 图片，并缩小较大的图片。');
  images=images.slice();message=message.trim();const owner=root.YouyouDrafts.currentOwner();ownerMatches(owner);
  const settings=await root.aiRouter.settings();ownerMatches(owner);
  const task=root.aiRouter.inferTask(message,images),route=root.aiRouter.route(settings,task,images);
  const selection=root.YouyouContext.selection({owner,bookId,includeMoments,memoryAllowed:settings.memory_consent,explicitSelection});
  // Capture authority before constructing the final synchronous data view.
  // A source changed afterwards is rejected by the confirmed-write adapter.
  const scope=await root.YouyouDrafts.capture({owner,session,turnId,bookId:selection.bookId,momentIds:selection.momentIds});
  ownerMatches(owner);
  const context=root.YouyouContext.build({owner,bookId:selection.bookId,momentIds:selection.momentIds,messages,memoryAllowed:settings.memory_consent,explicitSelection});
  ownerMatches(owner);
  return {
   owner,scope,selection:clone(selection),route,request_text:evidence(messages,message),
   body:{message,images:images.slice(),task:route.task,consent:true,history:context.history,conversation_context:context.conversation_context},
   contextual:!!(context.conversation_context.selected_book_id||context.conversation_context.selected_moment_ids?.length)
  };
 }
 async function complete(parsed,prepared,nativeResult={}){
  ownerMatches(prepared.owner);
  const reply={protocol:'youyou-v1',text:String(parsed?.text||''),contextual:prepared.contextual,payload:null,draftRecord:null,draftError:'',requestEvidence:prepared.request_text};
  if(parsed?.invalid){reply.draftError='这次的结构化内容没有整理完整，回复已保留，可以重新生成。';return reply}
  const payload=parsed?.payload;if(!payload)return reply;
  const slots=root.YouyouContext.filterSlots(payload.card_slots||[],{owner:prepared.owner,request_text:prepared.request_text});
  reply.payload={intent:payload.intent,action_draft:null,card_slots:slots};
  if(payload.action_draft){
   try{
    if(payload.action_draft.draft_type==='itinerary_patch'&&payload.action_draft.payload?.operation==='update'&&(prepared.body.conversation_context.active_plan_incomplete===true||nativeResult.active_plan_incomplete===true))fail('INCOMPLETE_PLAN','这段行程的资料超过本次摘要范围，不能用缩短的安排覆盖原行程。请先在行程页调整，或分成较短的行程再整理。');
    reply.draftRecord=await root.YouyouDrafts.prepare(payload.action_draft,prepared.scope);
   }catch(error){
    if(error.code==='OWNER_CHANGED'||error.code==='SESSION_CHANGED')throw error;
    reply.draftError=error.message||'这份草稿还不能写入，请重新生成后核对。';
   }
  }
  ownerMatches(prepared.owner);return reply;
 }
 root.YouyouRequest={prepare,complete,evidence};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.YouyouRequest;
})(typeof window==='undefined'?globalThis:window);

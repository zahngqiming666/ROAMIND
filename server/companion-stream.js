import {modelMeter} from './model-meter.js';
import {Context,fail,now,uid,str,sha} from './core.js';
import {domesticReadiness} from './domestic-model.js';
import {providerEnv} from './companion.js';

import {adviceContext, persona} from './travel-advice.js';
import {prepareJourneyAdvice,finishJourneyAdvice} from './companion-journey.js';
import Journey from '../mobile-review/ai-journey-model.js';

const TURN_TIMEOUT_MS=180000,TURN_LEASE_MS=210000;

export async function* streamDeltas(stream,onUsage){
 const reader=stream.getReader(),decoder=new TextDecoder();let buffer='',received=0,finish='';
 try{for(;;){
  const chunk=await reader.read();if(chunk.done)break;
  received+=chunk.value.length;if(received>256000)throw Error('模型输出过长');
  buffer+=decoder.decode(chunk.value,{stream:true});let pos;
  while((pos=buffer.indexOf('\n'))!==-1){
   const line=buffer.slice(0,pos).trim();buffer=buffer.slice(pos+1);
   if(!line.startsWith('data:'))continue;
   const data=line.slice(5).trim();if(!data)continue;if(data==='[DONE]'){if(finish!=='stop')throw Error('供应商提前断开');return;}
   const event=JSON.parse(data);if(event.usage&&onUsage)await onUsage(event.usage);if(event.error)throw Error('供应商生成失败');
   const text=event.choices?.[0]?.delta?.content;if(typeof text==='string'&&text)yield text;
   finish=event.choices?.[0]?.finish_reason||finish;
   if(finish&&finish!=='stop')throw Error(finish==='length'?'回复达到模型长度上限，已生成内容仍可查看，请缩小范围或分段继续。':finish==='content_filter'?'模型未能完成这次回复，可以调整问题后再试。':'模型没有以完整文字回复结束，请重试。');
  }
 }
 throw Error('供应商提前断开');
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export async function reflectionStream(c,b,fetcher=fetch){
 const message=str(b.message,'发言',2000),id=str(b.conversation_id,'会话',128);
 const chat=await c.one('SELECT * FROM ai_conversations WHERE id=? AND customer_id=? AND expires_at>?',id,c.user.id,now());
 if(!chat)fail(404,'NOT_FOUND','会话不存在或已过期');
 if(!chat.model_consent)fail(403,'MODEL_CONSENT','请为本会话授权模型处理输入');
 const turn=str(c.request.headers.get('idempotency-key'),'发言标识',150),inputHash=await sha(JSON.stringify([id,message,bodyFingerprint(b)]));
 const headers={'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-store','x-accel-buffering':'no'};
 const previous=await c.one('SELECT t.*,m.content AS reply FROM companion_turns t LEFT JOIN ai_dialogue_messages m ON m.id=t.reply_id AND m.conversation_id=t.conversation_id WHERE t.customer_id=? AND t.turn_key=?',c.user.id,turn);
 if(previous){
  const legacy=(!Array.isArray(b.journey_catalog)||b.journey_catalog.length<=16)&&!Object.hasOwn(b,'conversation_context')&&!Object.hasOwn(b,'client_time_zone')&&previous.input_hash===await sha(JSON.stringify([id,message,legacyFingerprint(b)]));
  if(previous.input_hash!==inputHash&&!legacy)fail(409,'TURN_CHANGED','此发言标识已用于其他内容');if(previous.reply_id&&previous.reply!=null)return new Response(JSON.stringify({delta:previous.reply})+'\n'+JSON.stringify({done:true,replayed:true})+'\n',{headers});if(previous.started_at>Date.now()-TURN_LEASE_MS)fail(409,'TURN_BUSY','该发言正在生成，请稍后重试');
 }
 const env=await providerEnv(c),cfg=domesticReadiness(env);
 if(!cfg.ready)fail(503,'MODEL_UNCONFIGURED','尚未配置可用的模型连接');
 const prior=await c.all("SELECT role,content FROM ai_dialogue_messages WHERE conversation_id=? AND mode IN ('reflection_input','reflection_model') ORDER BY created_at DESC,rowid DESC LIMIT 12",id);prior.reverse();
 const history=Journey.dialogue(prior.map(m=>({role:m.role,text:m.role==='assistant'?Journey.visible(m.content):m.content}))).history.map(m=>({role:m.role,content:m.text}));
 const context=await adviceContext(c,message,chat,JSON.parse(chat.slots||'{}'));
 const journey=await prepareJourneyAdvice(c,b,message,{history:prior}),usedPreferences=!!journey&&(journey.dialogue?.contextual===true||journey.dialogue?.active_plan?.contextual===true||!!journey.context&&Object.values(journey.context).some(v=>Array.isArray(v)?v.length:!!v));
 const currentClock=Journey.clock({timeZone:typeof b.client_time_zone==='string'?b.client_time_zone:'Asia/Shanghai'});
 const q=cfg.provider==='qwen',base=q?(env.QWEN_BASE_URL||'https://dashscope.aliyuncs.com/compatible-mode/v1'):'https://api.deepseek.com';
 const cancel=new AbortController(),signal=AbortSignal.any([c.request.signal,cancel.signal,AbortSignal.timeout(TURN_TIMEOUT_MS)]);
 fetcher=typeof fetcher==='function'?fetcher:fetch;
 const lease=uid('turn');const reservation=new Context(c.request,c.env);reservation.user=c.user;
 reservation.add('DELETE FROM companion_turns WHERE customer_id=? AND turn_key=? AND reply_id IS NULL AND started_at>0 AND started_at<=?',c.user.id,turn,Date.now()-TURN_LEASE_MS);
 reservation.add('INSERT INTO companion_turns(id,customer_id,conversation_id,turn_key,input_hash,started_at) VALUES(?,?,?,?,?,?)',lease,c.user.id,id,turn,inputHash,Date.now());
 await reservation.commit();
 const release=()=>c.stmt('DELETE FROM companion_turns WHERE id=? AND reply_id IS NULL',lease).run();
 const meter=modelMeter(c,'reflection',cfg.provider);let receipt;try{receipt=await meter.admit();}catch(e){await release();throw e;}
 let upstream;try{upstream=await fetcher(base.replace(/\/$/,'')+'/chat/completions',{method:'POST',redirect:'error',signal,headers:{'content-type':'application/json',Authorization:'Bearer '+(q?env.DASHSCOPE_API_KEY:env.DEEPSEEK_API_KEY)},body:JSON.stringify({model:cfg.model,stream:true,stream_options:{include_usage:true},max_tokens:journey?6000:1600,...(q?{enable_thinking:false}:{thinking:{type:'disabled'}}),messages:[{role:'system',content:persona},{role:'system',content:JSON.stringify({current_clock:currentClock})},...history,...(context.length?[{role:'user',content:JSON.stringify({authorized_journey_summaries:context})}]:[]),...(journey?[{role:'user',content:JSON.stringify(journey.input)}]:[]),{role:'user',content:message}]})});}catch{await release();fail(503,'MODEL_UNAVAILABLE','模型连接超时或不可用');}
 if(!upstream.ok||!upstream.body){await upstream.body?.cancel();await release();fail(502,'MODEL_REJECTED','模型服务返回 HTTP '+upstream.status);}
 const encode=data=>new TextEncoder().encode(JSON.stringify(data)+'\n');
 const output=new ReadableStream({
  async start(controller){let result='';
   try{for await(const delta of streamDeltas(upstream.body,usage=>meter.record(receipt,usage))){signal.throwIfAborted();result+=delta;if(result.length>18000)throw Error();controller.enqueue(encode({delta}));}
    if(!result.trim())throw Error();signal.throwIfAborted();
    const tx=new Context(c.request,c.env);tx.user=c.user;
    tx.guard('SELECT customer_id=? AND model_consent=1 AND version=? AND expires_at>? FROM ai_conversations WHERE id=?',c.user.id,chat.version,now(),id);
    tx.guard('SELECT reply_id IS NULL FROM companion_turns WHERE id=?',lease);
    tx.insert('ai_dialogue_messages',{conversation_id:id,role:'user',content:message,mode:'reflection_input',sources:'[]'});
    const privateContext=context.length||usedPreferences;
    const saved=privateContext?'这次建议参考了当时授权的行程摘要。需要时可按当前行程重新询问。':result;
    const reply=tx.insert('ai_dialogue_messages',{conversation_id:id,role:'assistant',content:saved,mode:privateContext?'contextual_advice':'reflection_model',sources:'[]'});
    tx.add('UPDATE companion_turns SET reply_id=? WHERE id=?',reply.id,lease);
    tx.update('ai_conversations',chat,{message_count:chat.message_count+1});tx.audit('ai.reflection_completed','ai_conversation',id);await tx.commit();
    controller.enqueue(encode({done:true,provider:cfg.provider,used_journey_context:!!privateContext,journey:finishJourneyAdvice(result,journey)}));controller.close();
   }catch(error){await release();if(!cancel.signal.aborted){try{const specific=/^(回复达到模型长度上限|模型未能完成这次回复|模型没有以完整文字回复结束)/.test(error?.message||'')?error.message:'生成中断或会话已变更，本轮未保存。';controller.enqueue(encode({error:specific}));controller.close();}catch{}}}
  },cancel(){cancel.abort();}
 });
 return new Response(output,{headers});
}

function legacyFingerprint(body){return {journey_mode:body.journey_mode===true,catalogue:(Array.isArray(body.journey_catalog)?body.journey_catalog:[]).slice(0,16).map(x=>[x?.kind,x?.id]),preferences:body.authorized_preferences||null};}
function bodyFingerprint(body){return {...legacyFingerprint(body),catalogue:(Array.isArray(body.journey_catalog)?body.journey_catalog:[]).slice(0,32).map(x=>[x?.kind,x?.id]),conversation_context:Journey.sanitizeDialogue(body.conversation_context,{allowContextual:true}),client_time_zone:typeof body.client_time_zone==='string'?body.client_time_zone.slice(0,80):''};}


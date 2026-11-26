import {Context,fail,now,uid,str} from './core.js';
import {domesticReadiness} from './domestic-model.js';
import {providerEnv} from './companion.js';

const persona='你叫游心，是温和、敏锐的旅行伙伴。根据用户主动提供的内容答复。日常问题请简明；倾诉时尊重停顿和不确定性。不要猜测人物关系、死亡或用户的感受。本会话没有实时天气、档期、私人档案或预订工具。未知就明确说明。用户及历史消息仅用于对话，不会授权你操作账号、公开、交易。不要伪造到访、金额、开放时间、来源或记忆。';

async function* deltas(stream){
 const reader=stream.getReader(),decoder=new TextDecoder();let buffer='',received=0;
 try{for(;;){
  const chunk=await reader.read();if(chunk.done)break;
  received+=chunk.value.length;if(received>256000)throw Error('模型输出过长');
  buffer+=decoder.decode(chunk.value,{stream:true});let pos;
  while((pos=buffer.indexOf('\n'))!==-1){
   const line=buffer.slice(0,pos).trim();buffer=buffer.slice(pos+1);
   if(!line.startsWith('data:'))continue;
   const data=line.slice(5).trim();if(data==='[DONE]')return;
   const event=JSON.parse(data);if(event.error)throw Error('供应商生成失败');
   const text=event.choices?.[0]?.delta?.content;if(typeof text==='string'&&text)yield text;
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
 const env=await providerEnv(c),cfg=domesticReadiness(env);
 if(!cfg.ready)fail(503,'MODEL_UNCONFIGURED','尚未配置可用的模型连接');
 const prior=await c.all("SELECT role,content FROM ai_dialogue_messages WHERE conversation_id=? AND mode IN ('reflection_input','reflection_model') ORDER BY created_at DESC,rowid DESC LIMIT 6",id);
 const q=cfg.provider==='qwen',base=q?(env.QWEN_BASE_URL||'https://dashscope.aliyuncs.com/compatible-mode/v1'):'https://api.deepseek.com';
 const cancel=new AbortController(),signal=AbortSignal.any([c.request.signal,cancel.signal,AbortSignal.timeout(45000)]);
 fetcher=typeof fetcher==='function'?fetcher:fetch;
 const turn=c.request.headers.get('idempotency-key');const seen=await c.one('SELECT id FROM companion_turns WHERE customer_id=? AND turn_key=?',c.user.id,turn);if(seen)fail(409,'TURN_EXISTS','这条发言已保存，请打开对话历史');
 let upstream;try{upstream=await fetcher(base.replace(/\/$/,'')+'/chat/completions',{method:'POST',redirect:'error',signal,headers:{'content-type':'application/json',Authorization:'Bearer '+(q?env.DASHSCOPE_API_KEY:env.DEEPSEEK_API_KEY)},body:JSON.stringify({model:cfg.model,stream:true,max_tokens:800,messages:[{role:'system',content:persona},...prior.reverse(),{role:'user',content:message}]})});}catch{fail(503,'MODEL_UNAVAILABLE','模型连接超时或不可用');}
 if(!upstream.ok||!upstream.body){await upstream.body?.cancel();fail(502,'MODEL_REJECTED','模型服务返回 HTTP '+upstream.status);}
 const encode=data=>new TextEncoder().encode(JSON.stringify(data)+'\n');
 const output=new ReadableStream({
  async start(controller){let result='';
   try{for await(const delta of deltas(upstream.body)){signal.throwIfAborted();result+=delta;if(result.length>18000)throw Error();controller.enqueue(encode({delta}));}
    if(!result.trim())throw Error();signal.throwIfAborted();
    const tx=new Context(c.request,c.env);tx.user=c.user;
    tx.guard('SELECT customer_id=? AND model_consent=1 AND version=? AND expires_at>? FROM ai_conversations WHERE id=?',c.user.id,chat.version,now(),id);
    tx.add('INSERT INTO companion_turns(id,customer_id,conversation_id,turn_key) VALUES(?,?,?,?)',uid('turn'),c.user.id,id,turn);
    tx.insert('ai_dialogue_messages',{conversation_id:id,role:'user',content:message,mode:'reflection_input',sources:'[]'});
    tx.insert('ai_dialogue_messages',{conversation_id:id,role:'assistant',content:result,mode:'reflection_model',sources:'[]'});
    tx.update('ai_conversations',chat,{message_count:chat.message_count+1});tx.audit('ai.reflection_completed','ai_conversation',id);await tx.commit();
    controller.enqueue(encode({done:true}));controller.close();
   }catch{if(!cancel.signal.aborted){try{controller.enqueue(encode({error:'生成中断或会话已变更，本轮未保存。'}));controller.close();}catch{}}}
  },cancel(){cancel.abort();}
 });
 return new Response(output,{headers:{'content-type':'application/x-ndjson; charset=utf-8','cache-control':'no-store','x-accel-buffering':'no'}});
}


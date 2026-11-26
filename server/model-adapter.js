import {domesticJSON} from './domestic-model.js';
// 服务端只读模型只能选择已核验知识ID；原网关协议保留兼容。
export async function selectEvidence(env,articles,keywords,fetcher=fetch){
 if(env.AI_MODEL_ENABLED!=='true')return {status:'disabled',attempts:0};
 if(env.AI_PROVIDER||env.DASHSCOPE_API_KEY||env.DEEPSEEK_API_KEY){const result=await domesticJSON(env,'select_verified_evidence',{keywords,sources:articles.slice(0,5).map(a=>({id:a.id,title:a.title}))},fetcher);return result?.source_ids?.length?{status:'selected',source_ids:result.source_ids,attempts:1}:{status:'unavailable',attempts:1}}
 if(!env.AI_MODEL_URL||!env.AI_MODEL_TOKEN)return {status:'not_configured',attempts:0};
 let url;try{url=new URL(env.AI_MODEL_URL);if(url.protocol!=='https:')throw new Error()}catch{return {status:'invalid_configuration',attempts:0}}
 const timeout=Math.max(50,Math.min(8000,Number(env.AI_MODEL_TIMEOUT_MS)||4000));
 const ids=new Set(articles.map(a=>a.id));let status='unavailable';
 for(let attempt=1;attempt<=2;attempt++){
  try{
   const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${env.AI_MODEL_TOKEN}`},signal:AbortSignal.timeout(timeout),body:JSON.stringify({task:'select_verified_evidence',model:env.AI_MODEL_NAME||'configured_gateway',keywords:keywords.slice(0,12),sources:articles.slice(0,5).map(a=>({id:a.id,title:a.title})),constraints:{max_sources:2,return_source_ids_only:true}})});
   if(!response.ok){status='http_'+response.status;if(response.status===429||response.status>=500)continue;return {status,attempts:attempt}}
   const length=Number(response.headers.get('content-length')||0);if(length>16000)return {status:'invalid_response',attempts:attempt};
   const reader=response.body.getReader();const chunks=[];let size=0;for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>16000){await reader.cancel();return {status:'invalid_response',attempts:attempt}}chunks.push(value)}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}const data=JSON.parse(new TextDecoder().decode(bytes));
   if(!Array.isArray(data.source_ids)||!data.source_ids.length||data.source_ids.length>2||data.source_ids.some(id=>!ids.has(id)))return {status:'invalid_sources',attempts:attempt};
   const usage={};for(const k of ['input_tokens','output_tokens','estimated_cost_micros'])if(Number.isSafeInteger(data.usage?.[k])&&data.usage[k]>=0)usage[k]=data.usage[k];
   return {status:'selected',source_ids:[...new Set(data.source_ids)],usage,attempts:attempt};
  }catch(error){status=error?.name==='TimeoutError'||error?.name==='AbortError'?'timed_out':'unavailable'}
 }
 return {status,attempts:2};
}

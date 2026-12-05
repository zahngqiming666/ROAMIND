// NDJSON lines may cross arbitrary byte boundaries, including the middle of a UTF-8 character.
const display=require('./assistant-display');
function reader(onDelta){
 let pending=[],total=0,answer='',done=false,fault='';
 const line=text=>{
  if(!text.trim())return;
  const e=JSON.parse(text);
  if(e.error){fault=typeof e.error==='string'?e.error:'生成中断';throw Error(fault);}
  if(e.delta){if(done||typeof e.delta!=='string')throw Error('模型响应格式错误');answer+=e.delta;if(answer.length>20000)throw Error('模型响应过长');onDelta(display.visible(answer,true));}
  if(e.done===true)done=true;
 };
 const flush=()=>{if(!pending.length)return;const encoded=pending.map(b=>'%'+b.toString(16).padStart(2,'0')).join('');pending=[];line(decodeURIComponent(encoded));};
 return {
  bytes(chunk){const view=new Uint8Array(chunk);total+=view.length;if(total>256000)throw Error('模型响应过长');for(const b of view){if(b===10)flush();else pending.push(b);}},
  text(value){if(value.length>256000)throw Error('模型响应过长');for(const l of value.split('\n'))line(l);},
  finish(){flush();const value=display.raw(answer,false);if(fault||!done||!value.trim())throw Error(fault||'连接提前结束，请查看会话后重试');return value;}
 };
}
function start({base,token,owner,message,conversationId,key,onDelta,valid}){
 let task,settled=false,rejectResult,received=false;
 const parser=reader(text=>{if(valid())onDelta(text);});
 function abort(reason){
  if(settled)return;settled=true;
  rejectResult(Error(reason));task?.abort?.();
 }
 const result=new Promise((resolve,reject)=>{
  rejectResult=reject;
  try{
   task=wx.request({
    url:base+'/api/v1/companion/stream',method:'POST',enableChunked:true,responseType:'arraybuffer',dataType:'text',timeout:70000,
    header:{Authorization:'Bearer '+token,'X-Journey-Owner':owner,'Idempotency-Key':key,'Content-Type':'application/json',Accept:'application/x-ndjson'},
    data:{message,conversation_id:conversationId},
    success(res){
     if(settled)return;
     if(!valid()){abort('账号或页面已变化，已停止生成');return;}
     try{
      if(res.statusCode<200||res.statusCode>=300)throw Error(res.statusCode===503?'模型未配置或暂时不可用':'模型请求失败（HTTP '+res.statusCode+'）');
      if(!received&&res.data){if(typeof res.data==='string')parser.text(res.data);else parser.bytes(res.data);}
      const value=parser.finish();settled=true;resolve(value);
     }catch(e){abort(e.message);}
    },
    fail(){if(!settled)abort('网络请求失败，生成已停止');}
   });
   task?.onChunkReceived?.(event=>{
    if(settled)return;if(!valid()){abort('账号或页面已变化，已停止生成');return;}
    try{received=true;parser.bytes(event.data);}catch(e){abort(e.message);}
   });
  }catch(e){abort(e.message);}
 });
 return {result,stop:()=>abort('已停止生成')};
}
module.exports={reader,start};

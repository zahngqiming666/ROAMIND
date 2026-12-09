/* Native text-only speech input. A future offline engine can implement the same
   five operations; this provider never falls back to an online recognizer. */
(function(root){
 'use strict';
 const kind='system-on-device',requestTimeout=12000,permissionTimeout=65000;
 const unavailable='这台设备暂不支持端侧语音，可以继续打字，或使用系统输入法的语音键。';
 function failure(code,message,extra={}){return {...extra,kind,ok:false,code,message,fallback:'text'};}
 function create({request}={}){
  const transport=request||((...args)=>Client.speech(...args)),retired=new Set(),starting=new Map();
  const closed=id=>retired.has(id);
  const cancelled=id=>({kind,ok:false,status:'cancelled',sessionId:id,code:'session_expired'});
  function retire(id){if(!id)return;retired.add(id);while(retired.size>256)retired.delete(retired.values().next().value);}
  async function invoke(operation,payload={}){
   let timer;
   // Only the native session identifier and language cross this boundary. There
   // is deliberately no audio/blob/base64 parameter or model transport here.
   const data=operation==='status'?{}:{sessionId:payload.sessionId};
   if(operation==='start')data.language=payload.language||'zh-CN';
   try{
    const reply=await Promise.race([
     Promise.resolve().then(()=>transport(operation,data)),
     new Promise(resolve=>{timer=setTimeout(()=>resolve(failure('bridge_timeout','语音服务暂时没有回应，可以继续打字。')),operation==='prepare'?permissionTimeout:requestTimeout);})
    ]);
    if(!reply||typeof reply!=='object')return failure('bridge_unavailable',unavailable);
    if(reply.ok!==true&&reply.status!=='cancelled')return failure(reply.code||'speech_unavailable',reply.message||unavailable,reply);
    return {...reply,kind};
   }catch{return failure('bridge_unavailable','暂时无法使用端侧语音，可以继续打字，或使用系统输入法的语音键。');}
   finally{clearTimeout(timer);}
  }
  function capable(reply){
   if(reply.ok!==true)return reply;
   if(reply.available!==true||reply.onDevice!==true)return failure(reply.code||'on_device_unavailable',reply.message||unavailable,{...reply,available:false});
   return reply;
  }
  const status=async()=>capable(await invoke('status'));
  async function prepare(payload={}){
   const id=payload.sessionId;if(closed(id))return cancelled(id);
   const availability=await status();if(closed(id))return cancelled(id);if(!availability.ok)return availability;
   if(availability.permission==='denied')return failure('permission_denied','麦克风未获允许，可以继续打字，或在系统设置中允许麦克风。',{sessionId:id});
   const result=capable(await invoke('prepare',payload));return closed(id)?cancelled(id):result;
  }
  async function start(payload={}){
   const id=payload.sessionId;if(closed(id))return cancelled(id);
   const pending={launched:false};starting.set(id,pending);
   try{
    const availability=await status();if(closed(id))return cancelled(id);if(!availability.ok)return availability;
    if(availability.permission!=='granted')return failure('permission_required','麦克风尚未允许，可以继续打字，或先允许麦克风。',{sessionId:id});
    pending.launched=true;const result=capable(await invoke('start',payload));
    if(closed(id))return cancelled(id);
    // Do not keep a recognizer alive if a mismatched native implementation
    // acknowledges an engine that cannot be verified as on-device.
    if(!result.ok){retire(id);void invoke('cancel',{sessionId:id});}
    return result;
   }finally{if(starting.get(id)===pending)starting.delete(id);}
  }
  function cancel(payload={}){retire(payload.sessionId);return invoke('cancel',payload);}
  function stop(payload={}){
   const pending=starting.get(payload.sessionId);
   // Releasing while the extra capability check is pending cannot start a
   // microphone later. A recognizer already launched receives the normal stop.
   if(pending&&!pending.launched)return cancel(payload);
   if(closed(payload.sessionId))return Promise.resolve(cancelled(payload.sessionId));
   return invoke('stop',payload);
  }
  return Object.freeze({kind,status,prepare,start,stop,cancel});
 }
 root.VoiceInputProvider=Object.freeze({kind,create});
})(window);

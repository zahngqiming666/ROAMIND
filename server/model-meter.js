import {admitModelRequest,recordModelUsage} from './model-policy.js';
export function modelMeter(c,operation,provider){
 return {
  admit:()=>admitModelRequest(c,{provider,operation}),
  async record(receipt,usage){
   if(!receipt||!usage)return;
   const valid=x=>Number.isSafeInteger(x)&&x>=0?x:null;
   await recordModelUsage(c,receipt.id,{inputTokens:valid(usage.prompt_tokens),outputTokens:valid(usage.completion_tokens)});
  }
 };
}
export function meteredEnvironment(c,env){
 return {...env,MODEL_METER:modelMeter(c,'dialogue',env.AI_PROVIDER||'qwen')};
}


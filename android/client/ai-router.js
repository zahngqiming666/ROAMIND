/* Local configuration and task routing. Credentials never cross the native boundary. */
(function(root){
 'use strict';
 const DEFAULTS={deepseek:{base_url:'https://api.deepseek.com',model:'deepseek-flash'},qwen:{base_url:'https://dashscope.aliyuncs.com/compatible-mode/v1',text_model:'qwen-plus',vl_model:'qwen3-vl-plus'}};
 const tasks=new Set(['chat','normalize_speech','plan_trip','edit_itinerary','recommend_only','vision','pre_trip_summary','post_trip_summary','journal_digest']);
 const polishing=new Set(['pre_trip_summary','post_trip_summary','journal_digest']);
 function failure(code,message){return Object.assign(new Error(message),{code,openSettings:true})}
 function normalize(config={}){
  const providers={deepseek:{...DEFAULTS.deepseek,has_key:false},qwen:{...DEFAULTS.qwen,has_key:false}};
  for(const key of Object.keys(providers))if(config.providers?.[key])providers[key]={...providers[key],...config.providers[key],has_key:config.providers[key].has_key===true};
  // Read-only compatibility for a profile that has not yet migrated natively.
  if(!config.providers&&config.has_key&&['deepseek','qwen'].includes(config.provider))providers[config.provider]={...providers[config.provider],has_key:true,...(config.provider==='qwen'?{text_model:config.model||DEFAULTS.qwen.text_model}:{model:config.model||DEFAULTS.deepseek.model})};
  return {providers,has_key:providers.deepseek.has_key||providers.qwen.has_key,memory_consent:config.memory_consent===true};
 }
 function inferTask(message='',images=[]){
  if(images.length)return 'vision';
  const s=String(message);
  if(/(?:行前|出发前|准备出发|省心决策).*(?:摘要|总结|提醒|清单)|(?:摘要|总结).*(?:行前|出发前)/.test(s))return 'pre_trip_summary';
  if(/(?:行后|旅行结束|旅后|回来后|高光回忆).*(?:摘要|总结|回忆|手账)|(?:摘要|总结).*(?:行后|旅后|旅途|高光)/.test(s))return 'post_trip_summary';
  if(/(?:修改|调整|删除|取消|替换|改成|改为).*(?:行程|安排|第.{0,3}天|day\s*\d)|(?:行程|安排).*(?:修改|调整|删除|取消|替换)/i.test(s))return 'edit_itinerary';
  if(/规划|安排行程|制定行程|计划.{0,8}旅行|做.{0,4}攻略|行程DIY/i.test(s))return 'plan_trip';
  if(/推荐.{0,12}(?:包车|住宿|美食|向导|旅拍|服务)/.test(s))return 'recommend_only';
  return 'chat';
 }
 function route(config,task='chat',images=[]){
  if(!tasks.has(task))throw failure('UNKNOWN_TASK','这项任务暂不支持，请换一种说法。');
  if(images.length)task='vision';
  const cfg=normalize(config),has=key=>cfg.providers[key].has_key;
  if(!cfg.has_key)throw failure('NO_KEY','先在「游游 AI 调试配置」保存一个 Key，游游就能陪你一起整理了。');
  if(task==='vision'&&!has('qwen'))throw failure('QWEN_REQUIRED','配置好千问 Key 后，游游就能帮你看图记手账啦。');
  const preferred=task==='vision'||polishing.has(task)?'qwen':'deepseek',provider=has(preferred)?preferred:preferred==='qwen'?'deepseek':'qwen',value=cfg.providers[provider];
  return {task,provider,model:provider==='deepseek'?value.model:task==='vision'?value.vl_model:value.text_model,fallback:provider!==preferred};
 }
 const bridge=()=>{if(typeof Client==='undefined')throw Error('请在游心 App 中打开游游。');return Client};
 async function settings(){return normalize(await bridge().deviceModel('settings'))}
 async function prepare(task,images=[]){return route(await settings(),task,images)}
 async function generate(input,turn){
  if(!input||input.consent!==true)throw Error('请先允许模型处理本次文字或图片。');
  if(input.audio||input.input_audio||input.audio_url)throw Error('语音请先使用手机端侧识别转成文字。');
  const images=Array.isArray(input.images)?input.images:[],selected=await prepare(input.task||inferTask(input.message,images),images);
  // Only task/model metadata is logged; never the question, image, URL or key.
  console.info('[游游 aiRouter]',selected.task,selected.provider,selected.model,selected.fallback?'fallback':'preferred');
  const result=await bridge().deviceModel('generate',{...input,task:selected.task},turn);
  return {...result,route:result.route||selected};
 }
 root.aiRouter={DEFAULTS,normalize,inferTask,route,settings,prepare,generate,tasks:[...tasks]};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.aiRouter;
})(typeof window==='undefined'?globalThis:window);

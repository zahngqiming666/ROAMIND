const gateway=require('./personal-model');
const preview=require('../../utils/edition-preview');
const {registerPage}=require('../../utils/appearance');
const seeds=require('../../utils/youxin-start');
const providers=['deepseek','qwen'];
registerPage({
 data:{enabled:preview,labels:['DeepSeek','通义千问 · 北京'],index:0,model:'deepseek-flash',hasKey:false,scope:false,edit:true,nonce:[0],message:'',turns:[],stream:'',busy:false,pending:false,status:'',welcome:seeds.welcome()},
 onLoad(q={}){if(q.journal==='1'){this.channel=this.getOpenerEventChannel();this.channel.on('layoutBrief',brief=>{this.layoutBrief=brief;this.setData({journal:true})});}
  if(q.trip==='1')this.setData({trip:true});this.secret='';const s=gateway.settings();this.saved(s);this.setData({edit:!s.hasKey});const a=getApp();if(a._youxinDirectDraft){this.setData({message:a._youxinDirectDraft});delete a._youxinDirectDraft;}},
 onHide(){this.visible=false;this.stop();this.secret='';this.setData({nonce:[Date.now()]});},onShow(){this.visible=true;const s=gateway.settings();if(!s.hasKey&&this.data.hasKey)this.setData({hasKey:false,edit:true,turns:[],message:''});},
 onUnload(){this.onHide();gateway.forget();},
 saved(s){this.setData({index:Math.max(0,providers.indexOf(s.provider)),model:s.model,hasKey:s.hasKey,scope:s.consent,dirty:false,nonce:[Date.now()]});},
 pick(e){const i=Number(e.detail.value);this.secret='';this.setData({dirty:true,index:i,model:gateway.config[providers[i]].model,nonce:[Date.now()]});},
 key(e){this.secret=e.detail.value;this.setData({dirty:true});},model(e){this.setData({dirty:true,model:e.detail.value});},scope(e){this.setData({dirty:true,scope:!!e.detail.value});},input(e){this.setData({message:e.detail.value});},
 save(){try{this.saved(gateway.save(providers[this.data.index],this.secret.trim(),this.data.model.trim(),this.data.scope));this.secret='';this.setData({edit:false,status:'个人密钥已留在本次小程序进程中。'});}catch(e){this.setData({status:e.message});}},
 forget(){this.stop();gateway.forget();this.secret='';this.saved(gateway.settings());this.setData({edit:true,status:'已从内存移除密钥。',turns:[],stream:''});},
 settings(){this.stop();this.setData({edit:true});},backChat(){if(this.data.hasKey){this.secret='';this.saved(gateway.settings());this.setData({edit:false,status:''});}},
 async run(test){
  if(!preview||this.data.busy)return;
  const design=require('../../utils/journal-design'),message=this.data.journal&&this.layoutBrief?design.prompt(this.layoutBrief):this.data.message.trim();if(!test&&!message)return;
  const destinations=[];
  if(!test&&!this.data.journal&&gateway.settings().consent&&/推荐|怎么安排|如何安排|交通衔接|交通方式|下一程|规划|换乘/.test(message)){
   try{const own=[...require('../../utils/field-books').list().map(b=>({destinations:b.places||[]})),...require('../../utils/edition-library').list()];const ordered=own.flatMap(b=>b.destinations||[]).filter(p=>typeof p==='string').sort((a,b)=>Number(message.includes(b))-Number(message.includes(a)));destinations.push(...new Set(ordered));}catch{}
  }
  this.setData({busy:true,pending:!test,stream:'',status:test?'正在直接测试所选供应商…':'正在连接所选供应商…'});
  let job;
  try{job=gateway.call({test,message,history:this.data.journal?[]:this.data.turns,destinations,append:stream=>{if(this.visible)this.setData({stream});}});this.job=job;const r=await job.result;if(this.job!==job||!this.visible)return;
   if(test)this.setData({status:r.text});else if(this.data.journal){this.channel.emit('layoutResult',{design:design.parse(r.text)});wx.navigateBack();}else this.setData({turns:[...this.data.turns,{role:'user',text:message},{role:'assistant',text:r.text,contextual:r.used}].slice(-40),message:'',status:'在线 · '+r.provider+(r.used?' · 已参考授权目的地':'')});}
  catch(e){if(this.visible&&(!job||this.job===job))this.setData({status:e.message});}finally{if(this.job===job){this.job=null;this.setData({busy:false,pending:false,stream:''});}}
 },
 test(){return this.run(true);},send(){return this.run(false);},stop(){this.job?.stop();this.job=null;this.setData({busy:false,pending:false,stream:''});},
 adopt(e){const text=this.data.turns[Number(e.currentTarget.dataset.index)]?.text;if(this.data.trip&&text)seeds.adoptTravel(text);},
 copy(e){const m=this.data.turns[Number(e.currentTarget.dataset.index)];if(m)wx.setClipboardData({data:m.text});}
});

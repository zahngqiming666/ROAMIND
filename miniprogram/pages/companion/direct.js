const gateway=require('./personal-model');
const display=require('../../utils/assistant-display');
const preview=require('../../utils/edition-preview');
const {registerPage}=require('../../utils/appearance');
const seeds=require('../../utils/youxin-start');
const providers=['deepseek','qwen'];
registerPage({
 data:{enabled:preview,labels:['DeepSeek','通义千问 · 北京'],index:0,model:'deepseek-flash',hasKey:false,scope:false,edit:true,nonce:[0],message:'',turns:[],stream:'',busy:false,pending:false,pendingMessage:'',status:'',error:false,welcome:seeds.welcome(),composerFloor:0,keyboardHeight:0,viewportHeight:0,scrollTarget:'',showLatest:false},
 onLoad(q={}){
  if(q.journal==='1'){this.channel=this.getOpenerEventChannel();this.channel.on('layoutBrief',brief=>{this.layoutBrief=brief;this.setData({journal:true});});}
  if(q.trip==='1')this.setData({trip:true});
  this.secret='';this.followLatest=true;this.measureViewport();
  const s=gateway.settings();this.saved(s);this.setData({edit:!s.hasKey});
  const a=getApp();if(a._youxinDirectDraft){this.setData({message:a._youxinDirectDraft});delete a._youxinDirectDraft;}
 },
 onShow(){this.visible=true;this.measureViewport();const s=gateway.settings();if(!s.hasKey&&this.data.hasKey)this.setData({hasKey:false,edit:true,turns:[],message:''});this.measureReading();},
 onHide(){this.visible=false;this.cancelRequest(true);this.secret='';this.setData({nonce:[Date.now()],keyboardHeight:0});},
 onUnload(){this.onHide();gateway.forget();},
 onResize(e){if(!this.data.keyboardHeight){this.windowHeight=e.size?.windowHeight||this.windowHeight;this.measureViewport();this.measureReading();}},
 measureViewport(height=0){const info=wx.getWindowInfo?.()||{};if(!height)this.windowHeight=info.windowHeight||this.windowHeight||0;this.setData({keyboardHeight:height,viewportHeight:Math.max(0,(this.windowHeight||0)-height)});},
 keyboard(e){this.measureViewport(Math.max(0,Number(e.detail.height)||0));this.measureReading();},
 measureReading(){wx.nextTick?.(()=>{if(!this.visible||this.data.edit)return;wx.createSelectorQuery().in(this).select('.direct-reading').boundingClientRect(rect=>{this.readingHeight=rect?.height||0;if(this.followLatest)this.latest();}).exec();});},
 scrolled(e){const top=Number(e.detail.scrollTop)||0,near=this.readingHeight>0&&e.detail.scrollHeight-top-this.readingHeight<64;
  if(near)this.followLatest=true;else if(this.lastScrollTop!=null&&top<this.lastScrollTop-3)this.followLatest=false;
  this.lastScrollTop=top;
  if(this.data.showLatest===this.followLatest)this.setData({showLatest:!this.followLatest});
  if(!this.followLatest&&this.data.scrollTarget)this.setData({scrollTarget:''});
 },
 chatUpdate(patch){if(this.followLatest){this.bottomAnchor=!this.bottomAnchor;patch={...patch,scrollTarget:this.bottomAnchor?'direct-bottom-a':'direct-bottom-b',showLatest:false};}this.setData(patch);},
 latest(){this.followLatest=true;this.chatUpdate({showLatest:false});},
 composerLines(){if(this.data.busy||this.data.composerFloor)return;wx.createSelectorQuery().in(this).select('.input-wrap').boundingClientRect(rect=>{if(rect&&!this.data.busy&&!this.data.composerFloor)this.inputRowHeight=rect.height;}).exec();},
 saved(s){this.setData({index:Math.max(0,providers.indexOf(s.provider)),model:s.model,hasKey:s.hasKey,scope:s.consent,dirty:false,nonce:[Date.now()]});},
 pick(e){const i=Number(e.detail.value);this.secret='';this.setData({dirty:true,index:i,model:gateway.config[providers[i]].model,nonce:[Date.now()]});},
 key(e){this.secret=e.detail.value;this.setData({dirty:true});},model(e){this.setData({dirty:true,model:e.detail.value});},scope(e){this.setData({dirty:true,scope:!!e.detail.value});},input(e){if(!this.data.busy)this.setData({message:e.detail.value,composerFloor:0});},
 save(){try{this.saved(gateway.save(providers[this.data.index],this.secret.trim(),this.data.model.trim(),this.data.scope));this.secret='';this.setData({edit:false,error:false,status:''});wx.hideKeyboard?.();this.measureViewport();this.measureReading();}catch(e){this.setData({status:e.message,error:true});}},
 forget(){this.cancelRequest(true);gateway.forget();this.secret='';this.saved(gateway.settings());this.setData({edit:true,error:false,status:'已从内存移除密钥。',turns:[],stream:''});},
 settings(){this.cancelRequest(true);wx.hideKeyboard?.();this.measureViewport();this.setData({edit:true,status:'',error:false});},
 backChat(){if(this.data.hasKey){this.secret='';this.saved(gateway.settings());this.setData({edit:false,status:'',error:false});wx.hideKeyboard?.();this.measureViewport();this.measureReading();}},
 async run(test){
  if(!preview||this.data.busy)return;
  const design=require('../../utils/journal-design'),message=this.data.journal&&this.layoutBrief?design.prompt(this.layoutBrief):this.data.message.trim();
  if(!test&&!message)return;
  const destinations=[];
  if(!test&&!this.data.journal&&gateway.settings().consent&&/推荐|怎么安排|如何安排|交通衔接|交通方式|下一程|规划|换乘/.test(message)){
   try{const own=[...require('../../utils/field-books').list().map(b=>({destinations:b.places||[]})),...require('../../utils/edition-library').list()];const ordered=own.flatMap(b=>b.destinations||[]).filter(p=>typeof p==='string').sort((a,b)=>Number(message.includes(b))-Number(message.includes(a)));destinations.push(...new Set(ordered));}catch{}
  }
  const ticket=this.requestEpoch=(this.requestEpoch||0)+1;
  if(!test)this.followLatest=true;
  this.chatUpdate({composerFloor:test?this.data.composerFloor:(this.inputRowHeight||56),busy:true,pending:!test,pendingMessage:test?'':message,stream:'',error:false,status:test?'正在直接测试所选供应商…':''});
  let job;
  try{
   job=gateway.call({test,message,history:this.data.journal?[]:this.data.turns,destinations,append:stream=>{if(!test&&this.visible&&ticket===this.requestEpoch)this.chatUpdate({stream:this.data.journal?'':display.visible(stream,true)});}});
   this.job=job;const r=await job.result;
   if(this.job!==job||!this.visible||ticket!==this.requestEpoch)return;
   if(test)this.setData({status:r.text});
   else if(this.data.journal){this.channel.emit('layoutResult',{design:design.parse(display.raw(r.text,false))});wx.navigateBack();}
   else this.chatUpdate({turns:[...this.data.turns,{role:'user',text:message},display.message({role:'assistant',text:r.text,contextual:r.used})].slice(-40),message:this.data.message.trim()===message?'':this.data.message,status:'游心AI 已回复'+(r.used?' · 已参考授权目的地':'')});
  }catch(e){if(this.visible&&ticket===this.requestEpoch)this.setData({status:e.message||'暂时没连上，刚才的话还在。',error:true});}
  finally{if(ticket===this.requestEpoch){this.job=null;this.setData({busy:false,pending:false,pendingMessage:'',stream:''});}}
 },
 test(){return this.run(true);},send(){return this.run(false);},
 cancelRequest(silent){const active=this.data.busy,pending=this.data.pending,job=this.job;this.requestEpoch=(this.requestEpoch||0)+1;this.job=null;job?.stop();this.setData({busy:false,pending:false,pendingMessage:'',stream:'',...(active&&!silent?{status:pending?'已停止，刚才的话留在输入框里。':'连接测试已停止。',error:false}:{})});},
 stop(){this.cancelRequest(false);},
 adopt(e){const text=this.data.turns[Number(e.currentTarget.dataset.index)]?.text;if(this.data.trip&&text)seeds.adoptTravel(text);},
 copy(e){const m=this.data.turns[Number(e.currentTarget.dataset.index)];if(m)wx.setClipboardData({data:m.text});}
});

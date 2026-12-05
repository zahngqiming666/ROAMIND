const api=require('../../utils/api');
const {registerPage}=require('../../utils/appearance');
const providers=['qwen','deepseek'];
const defaults=['qwen-plus','deepseek-flash'];
function secureKeyTransport(base){
 return /^https:\/\//i.test(base)||(/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(base)&&wx.getDeviceInfo?.().platform==='devtools');
}
function reset(){
 return {mode:'search',ready:false,busy:false,notice:'',query:'',rows:[],hasResults:false,aliases:[],alias:'',canonical:'',
  aliasesOpen:false,dirty:false,labels:['通义千问 · 北京','DeepSeek'],providerIndex:0,model:defaults[0],hasKey:false,consent:false,keyFields:[0]};
}
registerPage({
 data:reset(),
 onLoad(options={}){this.initialMode=options.mode==='settings'?'settings':'search';},
 async onShow(){
  this.visible=true;this.keyRevision=0;
  this.setData({...reset(),mode:this.initialMode});
  const token=getApp().globalData.token;
  if(!token){this.setData({notice:'登录后可以检索账号内的回忆和配置模型。本机访客手记可以在回忆页搜索。'});return;}
  const seq=this.generation=(this.generation||0)+1;
  this.setData({busy:true});
  try{
   const me=await api.request('/me','GET',undefined,true,false);
   if(!this.visible||seq!==this.generation||getApp().globalData.token!==token)return;
   this.owner=me.customer.id;this.token=token;
   const [settings,aliases]=await Promise.all([this.request('/companion/settings'),this.request('/companion/aliases')]);
   if(!this.current(seq))return;
   this.settings(settings);this.setData({aliases:aliases.items,ready:true});
  }catch(error){if(this.visible&&seq===this.generation)this.setData({notice:error.message});}
  finally{if(this.visible&&seq===this.generation)this.setData({busy:false});}
 },
 onHide(){this.visible=false;this.generation=(this.generation||0)+1;this.secret='';this.owner=null;this.token='';this.setData(reset());},
 onUnload(){this.onHide();},
 current(seq){
  const auth=getApp().globalData;
  return !!this.visible&&seq===this.generation&&!!this.owner&&this.token===auth.token&&(!auth.customer?.id||auth.customer.id===this.owner);
 },
 async request(path,method='GET',body){
  const seq=this.generation;if(!this.current(seq))throw Error('账号已变化，请重新打开。');
  const result=await api.request(path,method,body,true,false,undefined,{owner:this.owner});
  if(!this.current(seq))throw Error('账号已变化，请重新打开。');
  return result;
 },
 async action(fn){
  if(this.data.busy||!this.data.ready)return;
  const seq=this.generation;
  this.setData({busy:true,notice:''});
  try{await fn();}catch(error){if(this.current(seq))this.setData({notice:error.message});}
  finally{if(this.current(seq))this.setData({busy:false});}
 },
 tab(e){const mode=e.currentTarget.dataset.mode;if(!this.data.busy&&['settings','search'].includes(mode)){this.initialMode=mode;this.setData({mode,notice:''});}},
 field(e){const name=e.currentTarget.dataset.field;if(['query','model','alias','canonical'].includes(name))this.setData({[name]:e.detail.value,...(name==='model'?{dirty:true}:{})});},
 aliasesToggle(){this.setData({aliasesOpen:!this.data.aliasesOpen});},
 key(e){this.secret=e.detail.value;this.setData({dirty:true});},
 consent(e){this.setData({dirty:true,consent:!!e.detail.value});},
 provider(e){const index=Number(e.detail.value);if(providers[index]){this.secret='';this.setData({dirty:true,providerIndex:index,model:defaults[index],keyFields:[++this.keyRevision]});}},
 settings(result){
  this.savedProvider=result.provider;
  const index=Math.max(0,providers.indexOf(result.provider));
  this.setData({dirty:false,providerIndex:index,model:result.model||defaults[index],hasKey:!!result.has_key,consent:!!result.memory_consent,keyFields:[++this.keyRevision]});
 },
 save(){return this.action(async()=>{
  if(this.secret&&!secureKeyTransport(getApp().globalData.apiBase))throw Error('保存密钥需要 HTTPS，或在本机开发者工具连接回环地址。');
  const key=this.secret||'';
  const before=this.savedProvider;
  if(this.data.hasKey&&before&&before!==providers[this.data.providerIndex]&&!key)throw Error('切换供应商时请填写对应的新密钥');
  if(this.data.hasKey&&before&&before!==providers[this.data.providerIndex]&&!await this.confirm('切换模型供应商？','原供应商保存的密钥会移除。'))return;
  const result=await this.request('/companion/settings','PUT',{provider:providers[this.data.providerIndex],model:this.data.model.trim(),memory_consent:this.data.consent,...(key?{api_key:key}:{})});
  this.secret='';this.settings(result);this.setData({notice:'设置已保存。'});
 });},
 confirm(title,content){return new Promise(resolve=>wx.showModal({title,content,success:r=>resolve(!!r.confirm),fail:()=>resolve(false)}));},
 removeKey(){return this.action(async()=>{
  if(!await this.confirm('移除已保存的密钥？','该账号之后需要重新配置个人模型密钥。'))return;
  const result=await this.request('/companion/settings','PUT',{remove_key:true});this.secret='';this.settings(result);this.setData({notice:'已移除个人模型密钥。'});
 });},
 testConnection(){return this.action(async()=>{const result=await this.request('/companion/connection','POST',{});this.setData({notice:result.connected?'已连接 '+result.model:'未能确认连接，请检查凭据和模型。'});});},
 saveAlias(){return this.action(async()=>{
  const alias=this.data.alias.trim(),canonical=this.data.canonical.trim();if(!alias||!canonical)throw Error('请填写别名和对应的原称呼。');
  if(!await this.confirm('确认称呼对应关系？',alias+' 对应 '+canonical))return;
  await this.request('/companion/aliases','PUT',{alias,canonical});
  const result=await this.request('/companion/aliases');this.setData({aliases:result.items,alias:'',canonical:'',notice:'已保存你确认的称呼。'});
 });},
 removeAlias(e){return this.action(async()=>{
  const id=e.currentTarget.dataset.id;if(!this.data.aliases.some(x=>x.id===id)||!await this.confirm('移除这个别名？','原始记录中的称呼会保留。'))return;
  await this.request('/companion/aliases/'+encodeURIComponent(id),'DELETE',{});this.setData({aliases:this.data.aliases.filter(x=>x.id!==id),notice:'已移除别名。'});
 });},
 search(){return this.action(async()=>{
  const query=this.data.query.trim();this.setData({rows:[],hasResults:false});if(!query)throw Error('写下想找的片刻、人物或地点。');
  const r=await this.request('/companion/search?q='+encodeURIComponent(query));
  const rows=(r.items||[]).map(x=>({id:x.id,text:(x.text||'').slice(0,160)||x.emotion||x.place?.name||'查看这条媒体记录',date:x.local_date||'日期不详',place:x.place?.name||''}));
  this.setData({rows,hasResults:true,notice:r.ambiguous_person?'“她”或“他”指的是谁？可以补充名字，或在设置中确认别名。':rows.length?'':'没有找到符合描述的原始记录。'});
 });},
 open(e){const id=e.currentTarget.dataset.id;if(this.current(this.generation)&&this.data.rows.some(x=>x.id===id))wx.navigateTo({url:'/pages/journey-record/journey-record?moment_id='+encodeURIComponent(id)});},
});

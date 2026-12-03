const {BASE_KEY,normalizeBase,currentBase}=require('../../utils/connection');
const {registerPage}=require('../../utils/appearance');
const modal=(title,content)=>new Promise(resolve=>wx.showModal({title,content,success:r=>resolve(r.confirm),fail:()=>resolve(false)}));

registerPage({
 data:{base:'',username:'',password:'',busy:false,status:'',connected:false,guestSummary:null},
 onShow(){this.visible=true;this.setData({busy:false,base:currentBase(),connected:!!getApp().globalData.token,password:'',guestSummary:null});void this.refreshGuest();},
 onHide(){this.visible=false;this.setData({password:'',guestSummary:null});},
 onUnload(){this.onHide();},
 async refreshGuest(){
  const app=getApp().globalData, token=app.token; if(!token)return;
  try{
   const api=require('../../utils/api');
   const me=await api.request('/me','GET',undefined,true,false);
   if(!this.visible||token!==app.token||!me.customer?.id)return;
   app.customer=me.customer;
   this.setData({guestSummary:require('../../utils/guest-transfer').summary(me.customer.id,app.apiBase)});
  }catch{if(this.visible&&token===app.token)this.setData({guestSummary:null});}
 },
 async importGuest(){
  if(this.data.busy)return;
  const app=getApp().globalData,token=app.token,base=app.apiBase,owner=app.customer?.id;
  if(!token||!owner)return;
  const importer=require('../../utils/guest-transfer'),s=importer.summary(owner,base);
  if(!s.journeys&&!s.moments){this.setData({status:'没有待迁入的访客手记。'});return;}
  if(!await modal('迁入当前账号？',s.journeys+' 本旅程、'+s.moments+' 条片刻、'+s.media+' 份附件将复制到此账号并同步至 '+base+'。原设备副本保留，未提交草稿不会上传。'))return;
  if(!this.visible||app.token!==token||app.customer?.id!==owner)return;
  this.setData({busy:true,status:'正在核对文件并迁入…'});
  try{
   const r=await importer.transfer({owner,token,base,api:require('../../utils/api')});
   if(this.visible&&app.token===token)this.setData({status:r.pending?'本机已迁入，此账号还有 '+r.pending+' 项待同步。':'本次迁入的记录已同步。'});
  }catch(e){if(this.visible&&app.token===token)this.setData({status:e.message+' 原记录仍在，重新点迁入可继续。'});}
  finally{if(this.visible&&app.token===token){this.setData({busy:false});await this.refreshGuest();}}
 },
 input(e){this.setData({[e.currentTarget.dataset.key]:e.detail.value,status:''});},
 accountMode(event){this.setData({registering:event.currentTarget.dataset.mode==='register',password:'',status:''});},
 async saveBase() {
  let address;try{address=normalizeBase(this.data.base);}catch(e){this.setData({status:e.message});return false;}
  const app=getApp().globalData;
  if(app.apiBase===address)return true;
  if(app.token){this.setData({status:'更换服务地址前，请先退出当前账号。'});return false;}
  wx.setStorageSync(BASE_KEY,address);app.apiBase=address;
  this.setData({base:address,status:'连接地址已保存'});return true;
 },
 async submit(e) {
  if(this.data.busy)return;
  const mode=e.currentTarget.dataset.mode;
  if(!['login','register','wechat'].includes(mode))return;
  this.setData({busy:true,status:''});
  try{
   if(!await this.saveBase())return;
   const api=require('../../utils/api'), app=getApp().globalData;
   if(mode==='wechat'){await api.login();}
   else{
    if(!this.data.username.trim()||!this.data.password)throw Error('请输入用户名和密码');
    const result=await api.request('/auth/'+mode,'POST',{username:this.data.username.trim(),password:this.data.password},false,false);
    if(!result.token||!result.customer?.id)throw Error('服务返回的账号信息不完整');
    require('../../utils/storage-policy').initialize(result.customer.id);wx.setStorageSync('youxin-session',result.token);wx.removeStorageSync('youxin-signed-out');app.token=result.token;app.customer=result.customer;app.signedOut=false;
   }
   this.setData({password:'',status:'已登录。设备访客手记仍保存在原空间。',connected:true});await this.refreshGuest();
  }catch(error){this.setData({status:error.message});}finally{this.setData({busy:false});}
 },
 async logout(){
  if(this.data.busy||!await modal('退出当前账号？','本机账号草稿将保留，重新登录同一账号可继续。'))return;
  this.setData({busy:true});const app=getApp().globalData;
  try{
   await require('../../utils/api').request('/auth/logout','POST',{},true,false);
  }catch(e){if(e.status!==401){this.setData({busy:false,status:'暂时无法撤销会话，请恢复连接后重试。'});return;}}
  wx.removeStorageSync('youxin-session');wx.removeStorageSync('youxin:journey-identity:v1');wx.setStorageSync('youxin-signed-out',true);
  app.customer=null;app.token='';app.signedOut=true;
  wx.reLaunch({url:'/pages/journey/journey'});
 }
});

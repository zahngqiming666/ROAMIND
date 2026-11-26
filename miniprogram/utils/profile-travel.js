const createMedia=require('./journey-media');
const {consentKey}=require('./journey-travel-context');
const {DEFAULT_AVATAR,resolveProfileAvatar,clearProfileAvatar}=require('./profile-avatar');
module.exports=function(base,injected){const api=injected||require('./api'),account=require('./profile-account')(api);return {...base,...account,
 data:{...base.data,...account.data,privacyText:'只收集完成服务所需的信息。位置推荐与当前城市识别分别授权，均可在设置中撤回。注销申请有15天缓冲期；必要交易与审计记录按服务端公示规则最小保留。',profile:null,avatarPath:DEFAULT_AVATAR,profileTab:'journeys',profileJourneys:[],profileTreasures:[],profileRows:[],journeyCount:null,treasureCount:null,journeyCursor:null,treasureCursor:null,settingsOpen:false,sharedOpen:false,appearanceOpen:false,servicesOpen:false,profileEditOpen:false,profileName:'',cityLookupConsent:false,reducedMotion:false},
 onLoad(){if(getApp().globalData.signedOut){this.setData({signedOut:true,loading:false});return}this.load()},
 onShow(){this.profileHidden=false;if(getApp().globalData.signedOut){this.clearProfile();this.setData({signedOut:true,loading:false});return}this.getTabBar?.()?.setData({selected:3,hidden:false});const current=getApp().globalData.customer?.id;if(current&&this.data.profile?.id!==current)this.clearProfile();if(this.initialLoaded)this.load()},
 onHide(){this.profileHidden=true;this.profileGeneration=(this.profileGeneration||0)+1;this.profileMedia?.suspend();this.setData({loading:false,busy:false})},
 onUnload(){this.profileGeneration=(this.profileGeneration||0)+1;this.profileMedia?.dispose()},
 clearProfile(){clearProfileAvatar();this.getTabBar?.()?.setData({avatarPath:DEFAULT_AVATAR});this.profileMedia?.dispose();this.profileMedia=null;this.setData({...account.data,profile:null,avatarPath:DEFAULT_AVATAR,staff:null,profileJourneys:[],profileTreasures:[],profileRows:[],journeyCount:null,treasureCount:null,journeyCursor:null,treasureCursor:null,form:{},cityLookupConsent:false,settingsOpen:false,sharedOpen:false,appearanceOpen:false,servicesOpen:false,profileEditOpen:false,profileName:''})},
 profileCurrent(owner,generation){return !this.profileHidden&&this.profileGeneration===generation&&this.data.profile?.id===owner&&(!getApp().globalData.customer?.id||getApp().globalData.customer.id===owner)},
 async profileRequest(path,method='GET',body){const owner=this.data.profile?.id,generation=this.profileGeneration,token=getApp().globalData.token;if(!owner||!this.profileCurrent(owner,generation))throw Error('账号已变化，请重新打开我的页面');const result=await api.request(path,method,body,true,false,method==='GET'?undefined:api.key(),{owner});if(token!==getApp().globalData.token||!this.profileCurrent(owner,generation))throw Error('账号已变化，已停止显示原账号资料');return result},
 async load(){
  const generation=this.profileGeneration=(this.profileGeneration||0)+1,token=getApp().globalData.token;this.setData({loading:true,error:''});
  try{
   const me=await api.request('/me');if(generation!==this.profileGeneration||this.profileHidden||(token&&token!==getApp().globalData.token))return;
   const owner=me.customer?.id;if(!owner||getApp().globalData.customer?.id&&getApp().globalData.customer.id!==owner)throw Error('账号已变化，请重新打开');if(this.data.profile?.id!==owner)this.clearProfile();
   const preferences=me.customer.preferences||{};this.setData({profile:me.customer,profileName:me.customer.name||'',staff:me.staff,location_consent:!!me.customer.location_consent,history_enabled:!!preferences.history_enabled,form:{destination:preferences.destination||'云南',interests:(preferences.interests||[]).join('、')},cityLookupConsent:wx.getStorageSync(consentKey(owner))===true,reducedMotion:!!wx.getStorageSync('youxin:reduce-motion')});
   getApp().globalData.customer=me.customer;this.setData({avatarPath:DEFAULT_AVATAR});void this.loadProfileAvatar(owner,generation);
   // Clear previous ACL-sensitive covers until this page has been revalidated.
   this.setData({profileJourneys:[],profileTreasures:[],profileRows:[],journeyCount:null,treasureCount:null});
   const [counts,journeys,treasures]=await Promise.all([this.profileRequest('/journey-profile'),this.profileRequest('/journeys?limit=24'),this.profileRequest('/journey-treasures?limit=24')]);
   if(!this.profileCurrent(owner,generation))return;
   this.setData({journeyCount:counts.journey_count,treasureCount:counts.treasure_count,profileJourneys:(journeys.items||[]).map(item=>this.profileCard(item)),profileTreasures:(treasures.items||[]).map(row=>this.profileCard(row.journey,row)),journeyCursor:journeys.next_cursor||null,treasureCursor:treasures.next_cursor||null});this.refreshProfileRows();this.initialLoaded=true;await this.hydrateProfileCovers(owner,generation);
  }catch(error){if(generation===this.profileGeneration&&!this.profileHidden)this.setData({error:error.message})}finally{if(generation===this.profileGeneration)this.setData({loading:false})}
 },
 profileCard(item,treasure){return {...item,display_title:item.title||item.destination||'未命名旅程',cover_images:[],treasure_id:treasure?.id||'',treasure_version:treasure?.version||0}},
 refreshProfileRows(){this.setData({profileRows:this.data.profileTab==='treasures'?this.data.profileTreasures:this.data.profileJourneys})},
 profileTabChanged(event){const tab=event.currentTarget.dataset.tab;if(!['journeys','treasures'].includes(tab))return;this.setData({profileTab:tab});this.refreshProfileRows()},
 async hydrateProfileCovers(owner,generation){
  if(!this.profileMedia)this.profileMedia=createMedia({api,getOwner:()=>this.data.profile?.id,onChange(){}});const manager=this.profileMedia;
  const rows=[...this.data.profileJourneys,...this.data.profileTreasures];await Promise.all(rows.map(async row=>{const cover=(row.cover_media||[]).find(x=>x.kind==='image'||String(x.mime||'').startsWith('image/'));if(!cover)return;try{const path=await manager.download(cover.id);if(!this.profileCurrent(owner,generation))return;const update=items=>items.map(x=>x.id===row.id?{...x,cover_images:[{id:cover.id,path}]}:x);this.setData({profileJourneys:update(this.data.profileJourneys),profileTreasures:update(this.data.profileTreasures)});this.refreshProfileRows()}catch{}}));
 },
 async moreProfileRows(){if(this.data.busy)return;const treasure=this.data.profileTab==='treasures',cursor=treasure?this.data.treasureCursor:this.data.journeyCursor;if(!cursor)return;this.setData({busy:true,error:''});const owner=this.data.profile?.id,generation=this.profileGeneration;try{const r=await this.profileRequest((treasure?'/journey-treasures':'/journeys')+'?limit=24&cursor='+encodeURIComponent(cursor)),key=treasure?'profileTreasures':'profileJourneys';this.setData({[key]:[...this.data[key],...(r.items||[]).map(row=>treasure?this.profileCard(row.journey,row):this.profileCard(row))],[treasure?'treasureCursor':'journeyCursor']:r.next_cursor||null});this.refreshProfileRows();await this.hydrateProfileCovers(owner,generation)}catch(e){if(this.profileCurrent(owner,generation))this.setData({error:e.message})}finally{if(this.profileCurrent(owner,generation))this.setData({busy:false})}},
 async removeTreasure(event){if(this.data.busy)return;const item=this.data.profileTreasures.find(x=>x.treasure_id===event.currentTarget.dataset.id);if(!item)return;const owner=this.data.profile.id,generation=this.profileGeneration;this.setData({busy:true,error:''});try{await this.profileRequest('/journey-treasures/'+encodeURIComponent(item.treasure_id),'DELETE',{version:item.treasure_version});await this.load()}catch(e){if(this.profileCurrent(owner,generation))this.setData({error:e.message})}finally{this.setData({busy:false})}},
 openProfileJourney(event){wx.navigateTo({url:'/pages/journeys/journeys?journey_id='+encodeURIComponent(event.currentTarget.dataset.id)})},
 createProfileJourney(){wx.navigateTo({url:'/pages/journeys/journeys?create=1'})},
 async loadProfileAvatar(owner=this.data.profile?.id,generation=this.profileGeneration){const avatarPath=await resolveProfileAvatar(this.data.profile);if(this.profileCurrent(owner,generation)){this.setData({avatarPath});this.getTabBar?.()?.refreshAvatar?.()}},
 profileAvatarError(){this.setData({avatarPath:DEFAULT_AVATAR})},
 async chooseProfileAvatar(){
  if(this.data.busy)return;const owner=this.data.profile?.id,token=getApp().globalData.token;let generation=this.profileGeneration;if(!owner)return;
  try{
   const chosen=await new Promise((resolve,reject)=>wx.chooseMedia({count:1,mediaType:['image'],sizeType:['compressed'],sourceType:['album','camera'],success:resolve,fail:reject}));
   if(getApp().globalData.token!==token||getApp().globalData.customer?.id!==owner||this.data.profile?.id!==owner||this.profileHidden)return;generation=this.profileGeneration;const file=chosen.tempFiles?.[0];if(!file)return;if(file.size>1048576)throw Error('请选择 1 MB 以内的头像图片');
   this.setData({busy:true,error:''});const base64=await new Promise((resolve,reject)=>wx.getFileSystemManager().readFile({filePath:file.tempFilePath,encoding:'base64',success:r=>resolve(r.data),fail:reject}));
   if(!this.profileCurrent(owner,generation))return;
   const mime=base64.startsWith('/9j/')?'image/jpeg':base64.startsWith('iVBORw0KGgo')?'image/png':base64.startsWith('UklGR')?'image/webp':'';if(!mime)throw Error('请选择 JPEG、PNG 或 WebP 图片');
   const uploaded=await this.profileRequest('/files','POST',{name:'头像'+(mime==='image/png'?'.png':mime==='image/webp'?'.webp':'.jpg'),mime,base64});
   const result=await this.profileRequest('/me/profile','PATCH',{avatar_file_id:uploaded.id});getApp().globalData.customer=result.customer;this.setData({profile:result.customer});await this.loadProfileAvatar(owner,generation);wx.showToast?.({title:'头像已保存',icon:'none'});
  }catch(error){if(this.profileCurrent(owner,generation)&&!String(error.errMsg||'').includes('cancel'))this.setData({error:error.message||'头像未保存，请重试'});}finally{if(this.profileCurrent(owner,generation))this.setData({busy:false});}
 },
 openAppearance(){this.setData({appearanceOpen:true})},
 closeAppearance(){this.setData({appearanceOpen:false})},
 toggleProfileServices(){this.setData({servicesOpen:!this.data.servicesOpen})},
 async openProfileSettings(){this.setData({settingsOpen:true,sharedOpen:false,appearanceOpen:false});if(!this.data.signedOut)await this.loadAccountSettings()},
 closeProfileSettings(){this.setData({settingsOpen:false,sharedOpen:false,appearanceOpen:false,servicesOpen:false,profileEditOpen:false,deletionOpen:false,supportOpen:false})},
 openSharedMemories(){this.setData({sharedOpen:true,settingsOpen:false})},
 editProfileName(){this.setData({profileEditOpen:true,profileName:this.data.profile?.name||''})},
 profileNameInput(event){this.setData({profileName:event.detail.value})},
 async saveProfileName(){if(this.data.busy)return;const name=this.data.profileName.trim();if(!name){this.setData({error:'请填写昵称'});return}this.setData({busy:true,error:''});try{await this.profileRequest('/me/profile','PATCH',{name});this.setData({profileEditOpen:false});await this.load()}catch(e){this.setData({error:e.message})}finally{this.setData({busy:false})}},
 toggleProfileMotion(event){wx.setStorageSync('youxin:reduce-motion',!!event.detail.value);this.setData({reducedMotion:!!event.detail.value})},
 revokeCityLookup(){const owner=this.data.profile?.id;if(!owner||!this.profileCurrent(owner,this.profileGeneration))return;wx.setStorageSync(consentKey(owner),false);this.setData({cityLookupConsent:false});wx.showToast?.({title:'城市识别授权已撤回',icon:'none'})},
 async savePreferences(){if(this.data.busy)return;this.setData({busy:true,error:''});try{await this.profileRequest('/me/preferences','PATCH',{location_consent:!!this.data.location_consent,preferences:{destination:this.data.form.destination||'云南',interests:(this.data.form.interests||'').split(/[、,，]/).filter(Boolean),history_enabled:!!this.data.history_enabled}});await this.load()}catch(e){this.setData({error:e.message})}finally{this.setData({busy:false})}}
}}

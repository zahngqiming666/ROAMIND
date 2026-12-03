// Device-only appearance. Never coupled to account, consent or server data.
const STORAGE_KEY='youxin:appearance';
const modes=['system','light','dark'];
const palettes={
 light:{bg:'#f5f2eb',surface:'#eee9e0',raised:'#fcfaf6',text:'#161917',muted:'#625f57',line:'#dcd6cc',accent:'#ab3733','on-accent':'#ffffff',danger:'#a33e30','danger-bg':'#fff1ec','paper-stock':'#f3e5ad','paper-handled':'#efdfa9','paper-old':'#e9d6a3','paper-aged':'#e2cc9c','paper-ink':'#282d35','paper-muted':'#59606a','paper-rule':'rgba(123,107,61,.15)'},
 dark:{bg:'#11231e',surface:'#1b322b',raised:'#263e35',text:'#f4eddf',muted:'#bccac0',line:'#40574d',accent:'#e4c797','on-accent':'#15291f',danger:'#ffada0','danger-bg':'#321e1b','paper-stock':'#24354b','paper-handled':'#28394f','paper-old':'#2d3e53','paper-aged':'#34455a','paper-ink':'#f4ead0','paper-muted':'#c2c9cc','paper-rule':'rgba(202,209,221,.14)'}
};
function createAppearanceController(api, defaultPreference='system'){
 let preference=defaultPreference,system='light',started=false;const subscribers=new Set();
 function readSystem(){try{const value=api.getAppBaseInfo?.().theme||api.getSystemInfoSync?.().theme;if(value==='dark'||value==='light')system=value}catch{}}
 function snapshot(){const appearance=preference==='system'?system:preference,p=palettes[appearance];return {appearance,appearancePreference:preference,appearanceStyle:Object.entries(p).map(([k,v])=>'--ui-'+k+':'+v).join(';')+';background-color:'+p.bg+';color:'+p.text+';',appearanceAccent:p.accent}}
 function applyChrome(){const state=snapshot(),p=palettes[state.appearance];try{api.setNavigationBarColor?.({frontColor:state.appearance==='dark'?'#ffffff':'#000000',backgroundColor:p.bg,fail(){}})}catch{}try{api.setBackgroundColor?.({backgroundColor:p.bg,backgroundColorTop:p.bg,backgroundColorBottom:p.bg,fail(){}})}catch{}}
 function publish(){const state=snapshot();for(const listener of subscribers)listener(state);applyChrome()}
 function onSystem(event){if(event?.theme==='dark'||event?.theme==='light')system=event.theme;publish()}
 return {snapshot,applyChrome,
  start(){if(started)return;started=true;try{const value=api.getStorageSync?.(STORAGE_KEY);if(modes.includes(value))preference=value}catch{}readSystem();try{api.onThemeChange?.(onSystem)}catch{}publish()},
  refresh(){readSystem();publish()},
  setPreference(value){if(!modes.includes(value))throw Error('Invalid appearance preference');preference=value;readSystem();let saved=true;try{if(!api.setStorageSync)throw Error('storage unavailable');api.setStorageSync(STORAGE_KEY,value)}catch{saved=false}publish();return saved},
  subscribe(listener){subscribers.add(listener);listener(snapshot());return ()=>subscribers.delete(listener)},
  dispose(){try{api.offThemeChange?.(onSystem)}catch{}subscribers.clear();started=false}
 };
}
let shared;
function getAppearance(){if(!shared){shared=createAppearanceController(typeof wx==='undefined'?{}:wx,'dark');shared.start()}return shared}
function withAppearance(base,controller){
 const current=()=>controller||getAppearance();
 function attach(){if(this.appearanceUnsubscribe)return;const appearance=current();appearance.start();this.appearanceUnsubscribe=appearance.subscribe(state=>{this.setData(state);this.getTabBar?.()?.setData(state)})}
 function detach(){this.appearanceUnsubscribe?.();this.appearanceUnsubscribe=null}
 return {...base,data:{interiorGroups:{},...base.data,...current().snapshot()},
  onLoad(...args){attach.call(this);return base.onLoad?.apply(this,args)},
  onShow(...args){attach.call(this);current().refresh();return base.onShow?.apply(this,args)},
  onHide(...args){detach.call(this);return base.onHide?.apply(this,args)},
  onUnload(...args){detach.call(this);return base.onUnload?.apply(this,args)},
  resetNavigationHome(){
   if(this.route==='pages/journey/journey'){
    if(this.draft)this.persistDraft?.();
    this.stopInlineMedia?.();
    this.setData({view:'library',privateLibrary:false,selectedMoment:null,journey:null,contextOpen:false},
      ()=>this.selectComponent?.('#edition-home')?.reset());
   }else if(this.route==='pages/services-home/services-home'){
    this.setData({mode:'gateway',catalogQuery:'',notice:'',error:''});
    this.pickServiceCategory({currentTarget:{dataset:{id:'all'}}});
   }else if(this.route==='pages/tours-home/tours-home'){
    this.setData({mode:'list',id:'',item:null,search:'',destination:'',filtersOpen:false,error:''});
    this.pickTourCategory({currentTarget:{dataset:{id:'all'}}});
   }
  },
  toggleInteriorGroup(event){
   const group=event.currentTarget.dataset.group;
   if(['preferences','filters','location','dates','password','endpoint','terms'].includes(group)){
    this.setData({['interiorGroups.'+group]:!this.data.interiorGroups?.[group]});
   }
  },
  chooseAppearance(event){const saved=current().setPreference(event.currentTarget.dataset.appearance);if(!saved&&typeof wx!=='undefined')wx.showToast?.({title:'已切换；当前设备暂时无法保存偏好',icon:'none'})}
 };
}
function registerPage(definition){
 const page=withAppearance(definition), onShow=page.onShow;
 page.onShow=function(...args){this.setData({demoEnabled:require('./product-mode').demoEnabled()});return onShow.apply(this,args)};
 return Page(page);
}
module.exports={createAppearanceController,getAppearance,withAppearance,registerPage,STORAGE_KEY};

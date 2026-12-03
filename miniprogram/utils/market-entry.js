const library=require('./edition-library');
const market=require('./market-page');
const handoff='roamind:market:open';
const dialogueKey='youxin-dialogue-service';
const services=['progress','booking','provider','company','admin','supplier','refund'];
function target(scope,options){
 const mode=options.mode||'',id=options.id||'';
 if(scope==='tour'&&mode==='order'||scope==='service'&&(services.includes(mode)||mode==='request'&&id))return null;
 let action='home';
 if(mode==='detail'||!mode&&id)action='detail';
 if(['records','orders','mine'].includes(mode))action='records';
 if(scope==='service'&&['request','place','day','custom'].includes(mode))action=mode;
 const msg={requestId:Date.now().toString(36)+Math.random().toString(36).slice(2),scope,action,id,sku:options.sku_id||'',type:options.type||'',assistant:options.from==='assistant'};
 if(msg.assistant&&action==='request'){
  const saved=wx.getStorageSync(dialogueKey);wx.removeStorageSync(dialogueKey);
  const account=getApp().globalData.customer?.id||'';
  if(!saved||account!==saved.owner){msg.action='unavailable';msg.message='原对话询价已失效，请回到对话重新选择。'}
  else{msg.fields=saved.fields||{};msg.sku=msg.fields.preferred_sku_id||msg.sku}
 }
 try{msg.owner=library.scope()}catch{}
 return msg;
}
module.exports=function entry(scope,business){
 const current=market(scope),tab='/pages/'+(scope==='tour'?'tours':'services')+'-home/'+(scope==='tour'?'tours':'services')+'-home';
 const page={...business,data:{...business.data,businessPage:false,marketAlias:false,bridgeError:''}};
 for(const key of Object.keys(current)){
  if(typeof current[key]!=='function')continue;
  page[key]=function(...args){return (this.data.marketAlias?current[key]:business[key])?.apply(this,args)};
 }
 page.onLoad=function(options={}){
  const msg=target(scope,options);
  if(!msg){this.setData({businessPage:true});return business.onLoad?.call(this,options)}
  const pages=typeof getCurrentPages==='function'?getCurrentPages():[];
  const previous=pages[pages.length-2]?.route;
  if(msg.assistant||previous==='pages/assistant/assistant'){
   this.directMarketLink=msg;this.setData({...current.data,marketAlias:true});current.onLoad.call(this);this.setData({safeTop:0});return;
  }
  this.redirectMarket=msg;this.followMarket();
 };
 page.onShow=function(...args){wx.setNavigationBarColor?.({frontColor:'#ffffff',backgroundColor:'#172b23'});wx.setBackgroundColor?.({backgroundColor:'#172b23'});if(this.data.marketAlias)return current.onShow.apply(this,args);if(this.data.businessPage)return business.onShow?.apply(this,args)};
 page.followMarket=function(){if(!this.redirectMarket)return;const msg=this.redirectMarket;wx.setStorageSync(handoff,msg);wx.switchTab({url:tab,fail:()=>{if(wx.getStorageSync(handoff)?.requestId===msg.requestId)wx.removeStorageSync(handoff);this.setData({bridgeError:'栏目暂时未能打开，请重试。'})}})};
 return page;
};

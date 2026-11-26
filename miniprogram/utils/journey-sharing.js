const scopes=['private','members','link','public'];
const defaults=()=>({title:'一段旅程',scope:'private',hours:168,selected:[],captions:{},grants:{},hotels:[],exclusions:{},location:'hidden',hidePeople:true,hideTime:true,hidePrices:true,hideHotels:true,includeOriginal:false,includeMedia:false,confirmOriginal:false,confirmCaption:false});
function payload(form,candidates){
 if(!scopes.includes(form.scope))throw Error('请选择分享范围');if(!form.selected.length||form.selected.length>50)throw Error('请明确选择 1 至 50 条片刻');
 const selection=form.selected.map(id=>{const item=candidates.find(x=>x.id===id);if(!item||!Number.isInteger(item.version))throw Error('片刻版本不可用，请联网刷新');return {moment_id:id,version:item.version,...(form.captions[id]?{public_caption:form.captions[id]}:{}),...(form.grants[id]?{grant_id:form.grants[id].trim()}:{}),sensitive_hotel:form.hotels.includes(id),...(form.exclusions?.[id]||{})}});
 const settings={location:form.location,hide_people:!!form.hidePeople,hide_time:!!form.hideTime,hide_prices:!!form.hidePrices,hide_hotels:!!form.hideHotels,include_original_text:!!form.includeOriginal,include_media:!!form.includeMedia,confirm_original_unredacted:!!form.confirmOriginal,confirm_public_caption:!!form.confirmCaption};
 if((settings.include_original_text||settings.include_media)&&(settings.location!=='full'||settings.hide_people||settings.hide_time||settings.hide_prices||settings.hide_hotels||!settings.confirm_original_unredacted))throw Error('原文或原片可能含敏感信息。需关闭所有严格隐藏项，并确认未做人脸、声音或 EXIF 脱敏');
 if(selection.some(x=>x.public_caption)&&!settings.confirm_public_caption)throw Error('请核对独立填写的公开文案并确认');
 const hours=form.hours===''||form.hours==null?null:Number(form.hours);if(hours!==null&&(!Number.isInteger(hours)||hours<1||hours>8760))throw Error('有效期需为 1 至 8760 小时，或留空');
 return {title:form.title||'一段旅程',scope:form.scope,expires_in_hours:hours,selection,settings};
}
function webUrl(relative){const app=getApp(),base=app.globalData.shareBase||app.globalData.apiBase;if(!/^https:\/\//i.test(base)||/https:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(base))throw Error('当前为本地联调地址。其他设备访问需要已部署的 HTTPS 分享地址');if(!/^\/s\/[A-Za-z0-9_-]+$/.test(relative||''))throw Error('尚无可用的已发布地址');return base.replace(/\/$/,'')+relative}
module.exports=function createSharing({api,getOwner,isOffline=()=>false}){
 const owner=getOwner(),storageKey='youxin:journey-sharing:v1:'+owner;
 function guard(){if(!owner||owner!==getOwner()||(getApp().globalData.customer?.id&&getApp().globalData.customer.id!==owner))throw Object.assign(Error('账号已变化，请重新打开分享'),{status:401});if(isOffline())throw Error('分享与授权操作需要联网，尚未发布')}
 async function request(path,method='GET',body){guard();const signature=JSON.stringify([path,method,body]),journal=wx.getStorageSync(storageKey)||{};let key;if(method!=='GET'){key=journal[signature]||api.key();journal[signature]=key;wx.setStorageSync(storageKey,Object.fromEntries(Object.entries(journal).slice(-80)))}const result=await api.request(path,method,body,true,false,key,{owner});guard();if(key){const latest=wx.getStorageSync(storageKey)||{};delete latest[signature];wx.setStorageSync(storageKey,latest)}return result}
 const e=encodeURIComponent,version=v=>{if(!Number.isInteger(v)||v<1)throw Error('请刷新后使用最新版本');return {version:v}};
 return {
  create:(source,body)=>request('/'+(source.kind==='moment'?'moments':'journeys')+'/'+e(source.id)+'/shares','POST',body),
  preview:(id,v)=>request('/journey-shares/'+e(id)+'/preview','POST',version(v)),
  html:(id,v,hash)=>request('/journey-shares/'+e(id)+'/html?version='+version(v).version+'&preview_hash='+e(hash)),
  publish:(id,v,hash)=>{if(!hash)throw Error('请先获取实际预览');return request('/journey-shares/'+e(id)+'/publish','POST',{...version(v),preview_hash:hash})},
  list:(cursor)=>request('/journey-shares?limit=30'+(cursor?'&cursor='+e(cursor):'')),
  detail:id=>request('/journey-shares/'+e(id)),
  revoke:(id,v)=>request('/journey-shares/'+e(id)+'/revoke','POST',version(v)),
  appeal:(id,v,reason)=>request('/journey-shares/'+e(id)+'/appeal','POST',{...version(v),reason}),
  grants:(direction='created',momentId,cursor)=>request('/journey-share-grants?limit=30&direction='+(direction==='received'?'received':'created')+(momentId?'&moment_id='+e(momentId):'')+(cursor?'&cursor='+e(cursor):'')),
  grant:(id,body)=>request('/moments/'+e(id)+'/share-grants','POST',body),
  revokeGrant:(id,v)=>request('/journey-share-grants/'+e(id)+'/revoke','POST',version(v))
 };
};
module.exports.defaults=defaults;module.exports.payload=payload;module.exports.webUrl=webUrl;module.exports.scopes=scopes;

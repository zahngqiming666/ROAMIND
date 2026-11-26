// Collaboration changes require an online server ACK; they are never queued as records.
module.exports=function createCollaboration({api,getOwner,isOffline=()=>false}){
 const owner=getOwner(),storageKey='youxin:journey-collaboration:v1:'+owner;
 const id=value=>{if(typeof value!=='string'||!value.trim())throw Error('请填写已知账号或记录编号');return encodeURIComponent(value.trim())};
 function guard(){if(!owner||getOwner()!==owner||(getApp().globalData.customer?.id&&getApp().globalData.customer.id!==owner))throw Object.assign(Error('账号已变化，请重新打开邀请'),{status:401});if(isOffline())throw Error('此操作需要联网，尚未发送或接受邀请')}
 function version(value){if(!Number.isInteger(value)||value<1)throw Error('请刷新后使用最新版本');return {version:value}}
 function role(value){if(!['editor','viewer'].includes(value))throw Error('请选择编辑者或查看者');return value}
 function target(value){id(value);if(value.trim()===owner)throw Error('无需邀请或关联自己');return value.trim()}
 function expiry(hours){const n=Number(hours||168);if(!Number.isInteger(n)||n<1||n>720)throw Error('有效期需为 1 至 720 小时');return n}
 async function request(path,method='GET',body){guard();let key,signature;if(method!=='GET'){signature=JSON.stringify([path,method,body]);const journal=wx.getStorageSync(storageKey)||{};key=journal[signature]||api.key();journal[signature]=key;const entries=Object.entries(journal).slice(-100);wx.setStorageSync(storageKey,Object.fromEntries(entries))}
  const result=await api.request(path,method,body,true,false,key,{owner});guard();if(signature){const journal=wx.getStorageSync(storageKey)||{};delete journal[signature];wx.setStorageSync(storageKey,journal)}return result;
 }
 const page=(prefix,direction,cursor)=>prefix+'?limit=30&direction='+direction+(cursor?'&cursor='+encodeURIComponent(cursor):'');
 return {
  invitations:(direction='received',cursor)=>request(page('/journey-invitations',direction==='sent'?'sent':'received',cursor)),
  invitation:invitationId=>request('/journey-invitations/'+id(invitationId)),
  invite:(journeyId,customerId,memberRole='viewer',hours=168)=>request('/journeys/'+id(journeyId)+'/invitations','POST',{target_customer_id:target(customerId),role:role(memberRole),expires_in_hours:expiry(hours)}),
  respond:(invitationId,action,v)=>{if(!['accept','decline','revoke'].includes(action))throw Error('无效邀请操作');return request('/journey-invitations/'+id(invitationId)+'/'+action,'POST',version(v))},
  members:(journeyId,cursor)=>request('/journeys/'+id(journeyId)+'/members?limit=30'+(cursor?'&cursor='+encodeURIComponent(cursor):'')),
  memberRole:(journeyId,memberId,v,value)=>request('/journeys/'+id(journeyId)+'/members/'+id(memberId),'PATCH',{...version(v),role:role(value)}),
  removeMember:(journeyId,memberId,v)=>request('/journeys/'+id(journeyId)+'/members/'+id(memberId),'DELETE',version(v)),
  leave:(journeyId,v)=>request('/journeys/'+id(journeyId)+'/leave','POST',version(v)),
  companions:(journeyId,cursor)=>request('/journeys/'+id(journeyId)+'/companions?limit=30'+(cursor?'&cursor='+encodeURIComponent(cursor):'')),
  companionInbox:(direction='received',cursor)=>request(page('/journey-companions',direction==='created'?'created':'received',cursor)),
  createCompanion:(journeyId,name,customerId,hours=168)=>{if(typeof name!=='string'||!name.trim()||name.length>100)throw Error('请填写 1 至 100 字的本人同行注记');return request('/journeys/'+id(journeyId)+'/companions','POST',{name,...(customerId?{target_customer_id:target(customerId),expires_in_hours:expiry(hours)}:{})})},
  companionAction:(companionId,action,v,customerId,hours=168)=>{if(!['request','accept','decline','revoke','delete'].includes(action))throw Error('无效关联操作');return request('/journey-companions/'+id(companionId)+(action==='delete'?'':'/'+action),action==='delete'?'DELETE':'POST',{...version(v),...(action==='request'?{target_customer_id:target(customerId),expires_in_hours:expiry(hours)}:{})})}
 };
};

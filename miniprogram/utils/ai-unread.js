const readKey=owner=>'youxin:ai-read:v1:'+owner;
const cache=new Map();
const identity=()=>({owner:getApp().globalData.customer?.id||'',token:getApp().globalData.token||''});
const same=(a,b)=>a.owner===b.owner&&a.token===b.token;
async function unread(api,who){
 if(!who.owner||!who.token)return false;const list=await api.request('/ai/conversations','GET',undefined,true,false,undefined,{owner:who.owner});if(!same(who,identity()))return false;
 const read=wx.getStorageSync(readKey(who.owner))||{},state=cache.get(who.owner)||new Map();cache.set(who.owner,state);const active=new Set((list.items||[]).map(x=>x.id));for(const key of state.keys())if(!active.has(key))state.delete(key);
 for(const row of list.items||[]){const stamp=String(row.version||'')+'|'+(row.updated_at||''),saved=state.get(row.id);let latest=saved?.stamp===stamp?saved.id:null;if(!saved||saved.stamp!==stamp){const result=await api.request('/ai/conversations/'+encodeURIComponent(row.id),'GET',undefined,true,false,undefined,{owner:who.owner});if(!same(who,identity()))return false;latest=(result.messages||[]).filter(x=>x.role==='assistant'&&x.id).at(-1)?.id||null;state.set(row.id,{stamp,id:latest})}if(latest&&read[row.id]!==latest)return true}
 return false;
}
function markVisible(page){const who=identity();if(page.aiPageHidden||!who.owner||page.dialogueIdentity?.owner!==who.owner||page.dialogueIdentity?.token!==who.token||!page.data.conversationId)return;const latest=(page.data.messages||[]).filter(x=>x.role==='assistant'&&x.id).at(-1);if(!latest)return;const read=wx.getStorageSync(readKey(who.owner))||{};read[page.data.conversationId]=latest.id;wx.setStorageSync(readKey(who.owner),Object.fromEntries(Object.entries(read).slice(-200)))}
function withUnreadBadge(base,injected){const api=injected||require('./api');return {...base,data:{...base.data,aiUnread:false},
 async refreshAIUnread(){const who=identity(),serial=this.aiBadgeSerial=(this.aiBadgeSerial||0)+1;if(this.aiBadgeOwner!==who.owner){this.aiBadgeOwner=who.owner;this.setData({aiUnread:false})}if(!who.owner){this.setData({aiUnread:false});return}try{const value=await unread(api,who);if(serial===this.aiBadgeSerial&&!this.aiBadgeHidden&&same(who,identity()))this.setData({aiUnread:value})}catch{if(serial===this.aiBadgeSerial&&!same(who,identity()))this.setData({aiUnread:false})}},
 async load(...args){const result=await base.load?.apply(this,args);await this.refreshAIUnread();return result},
 async onShow(...args){this.aiBadgeHidden=false;clearInterval(this.aiBadgeTimer);this.aiBadgeTimer=setInterval(()=>this.refreshAIUnread(),30000);const result=await base.onShow?.apply(this,args);await this.refreshAIUnread();return result},
 onHide(...args){this.aiBadgeHidden=true;this.aiBadgeSerial=(this.aiBadgeSerial||0)+1;clearInterval(this.aiBadgeTimer);return base.onHide?.apply(this,args)},
 onUnload(...args){this.aiBadgeHidden=true;clearInterval(this.aiBadgeTimer);return base.onUnload?.apply(this,args)}
}}
function withDialogueRead(base){return {...base,
 async loadConversation(...args){const result=await base.loadConversation.apply(this,args);await new Promise(resolve=>this.setData({},resolve));markVisible(this);return result},
 async sendChat(...args){const owner=identity();const result=await base.sendChat.apply(this,args);if(this.skipNextModelReload){this.skipNextModelReload=false;markVisible(this);return result;}if(!this.aiPageHidden&&same(owner,identity())&&this.data.conversationId&&!this.pendingTurn&&!this.data.error){try{await this.loadConversation(this.data.conversationId)}catch{}}return result},
 onLoad(...args){this.aiPageHidden=false;return base.onLoad?.apply(this,args)},
 onShow(...args){this.aiPageHidden=false;return base.onShow?.apply(this,args)},
 onHide(...args){this.aiPageHidden=true;return base.onHide?.apply(this,args)},
 onUnload(...args){this.aiPageHidden=true;return base.onUnload?.apply(this,args)}
}}
module.exports={unread,markVisible,withUnreadBadge,withDialogueRead};

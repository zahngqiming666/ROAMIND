const sha256=require('./sha256');
const blockedKey=owner=>'youxin:account-blocked:v1:'+owner;
const terminal=error=>['ACCOUNT_DELETION_DUE','ACCOUNT_DELETED'].includes(error?.code);
const prefixes=['youxin:field-publish:v1:','roamind:field-books:1:','youxin:auto-sync:v1:','youxin:edition-plans:v1:','youxin:journey-covers:v1:','youxin:journey-offline:v1:','youxin:journey-draft:v1:','youxin:journey-media:v1:','youxin:journey-services:v1:','youxin:journey-sharing:v1:','youxin:memory-operations:v1:','youxin:journey-plan:operations:v1:','youxin-dialogue-v2:','youxin:ai-read:v1:','youxin:city-consent:v1:'];
function boundOwner(options={}){const app=getApp().globalData;if(options.owner)return options.owner;if(app.customer?.id)return app.customer.id;const saved=wx.getStorageSync('youxin:journey-identity:v1'),token=app.token;if(token&&saved?.session===sha256(Uint8Array.from(Array.from(token).map(x=>x.charCodeAt(0)))))return saved.owner;return null}
function purgeAccount(owner){
 if(!owner)return;const activeOwner=boundOwner();try{wx.setStorageSync(blockedKey(owner),true)}catch{}
 const entries=wx.getStorageSync('youxin:journey-media:v1:'+owner)||[],root=String(wx.env?.USER_DATA_PATH||'').replace(/\\/g,'/').replace(/\/$/,''),hash=sha256(Uint8Array.from(Array.from(owner).map(c=>c.charCodeAt(0)&255))).slice(0,16);
 for(const file of entries){const path=String(file.path||'').replace(/\\/g,'/');if(file.owner===owner&&root&&path.startsWith(root+'/journey-'+hash+'-')&&!path.slice(root.length+1).includes('/')&&!path.includes('/../'))try{const manager=wx.getFileSystemManager?.();manager?.unlink({filePath:file.path,fail(){}});if(file.posterPath===file.path+'.cover.png')manager?.unlink({filePath:file.posterPath,fail(){}})}catch{}}
 for(const path of wx.getStorageSync('youxin:journey-covers:v1:'+owner)||[]){if(typeof path==='string'&&root&&path.startsWith(root+'/journey-'+hash+'-remote-')&&/^[a-f0-9]{64}\.png$/.test(path.split('-remote-').pop()))try{wx.getFileSystemManager()?.unlink({filePath:path,fail(){}})}catch{}}
 let keys=[];try{keys=wx.getStorageInfoSync?.().keys||[]}catch{}
 const scoped=new Set([...prefixes.map(prefix=>prefix+owner),...keys.filter(key=>prefixes.some(prefix=>key===prefix+owner)||key.startsWith('youxin:journey-plan:copy:v1:'+owner+':'))]);for(const key of scoped)try{wx.removeStorageSync(key)}catch{}
 for(const key of ['youxin:journey-identity:v1','youxin-dialogue-service'])if(wx.getStorageSync(key)?.owner===owner)wx.removeStorageSync(key);
 lockAccount(owner,{activeOwner,purged:true});
}
function lockAccount(owner,{activeOwner=boundOwner(),purged=false}={}){
 if(!owner)return;try{wx.setStorageSync(blockedKey(owner),true)}catch{}
 const pages=typeof getCurrentPages==='function'?getCurrentPages():[];
 for(const page of pages){const belongs=[page.data?.accountId,page.data?.profile?.id,page.data?.owner,page.owner,page.dialogueIdentity?.owner].includes(owner);if(!belongs)continue;try{page.clearSharePreviewFiles?.();page.exportManager?.dispose();page.profileMedia?.dispose();page.mediaManager?.dispose();page.offlineManager?.dispose();page.clearPrivate?.();page.clearProfile?.();if(page.resetIdentity)page.resetIdentity('');page.generation=(page.generation||0)+1;page.dialogueEpoch=(page.dialogueEpoch||0)+1;page.dialogueIdentity=null;page.pendingTurn=null;page.setData?.({messages:[],chat:[],items:[],orders:[],profile:null,form:{},conversationId:'',chatInput:'',accountId:'',error:purged?'账号已注销，本机私密缓存已清理':'账号已停用，本机草稿已保留并锁定',signedOut:true})}catch{}}
 const app=getApp().globalData;if(activeOwner===owner){app.customer=null;app.token='';app.signedOut=true;wx.removeStorageSync('youxin-session');wx.setStorageSync('youxin-signed-out',true);require('./profile-avatar').clearProfileAvatar();for(const page of pages)try{void page.getTabBar?.()?.refreshAvatar?.()}catch{}}
}
function handle(error,owner){if(owner)try{if(terminal(error))purgeAccount(owner);else if(error?.code==='ACCOUNT_INACTIVE')lockAccount(owner)}catch{}return error}
module.exports={terminal,boundOwner,purgeAccount,lockAccount,handle,blockedKey};

const DEFAULT_AVATAR='/assets/avatar-frog.png';
let cached=null;
function identity(customer){const app=getApp().globalData;return {owner:customer?.id||'',file:customer?.preferences?.avatar_file_id||'',token:app.token||'',base:app.apiBase};}
const key=value=>JSON.stringify([value.owner,value.file,value.token]);
function removeFile(path){if(path&&path!==DEFAULT_AVATAR)try{wx.getFileSystemManager?.().unlink({filePath:path,fail(){}})}catch{}}
function clearProfileAvatar(){if(cached?.path)removeFile(cached.path);cached=null;}
async function resolveProfileAvatar(customer=getApp().globalData.customer){
 const captured=identity(customer),capturedKey=key(captured);
 if(cached?.key!==capturedKey)clearProfileAvatar();
 if(!captured.owner||!captured.file||!captured.token)return DEFAULT_AVATAR;
 if(!cached){
  const entry={key:capturedKey,path:null,promise:null};cached=entry;
  entry.promise=new Promise(resolve=>wx.downloadFile({url:captured.base+'/api/v1/me/avatar?file_id='+encodeURIComponent(captured.file),header:{Authorization:'Bearer '+captured.token,'X-Journey-Owner':captured.owner},success(res){
   if(res.statusCode<200||res.statusCode>=300||cached!==entry||key(identity(getApp().globalData.customer))!==capturedKey){removeFile(res.tempFilePath);resolve(DEFAULT_AVATAR);return;}
   entry.path=res.tempFilePath;resolve(entry.path||DEFAULT_AVATAR);
  },fail(){resolve(DEFAULT_AVATAR);}}));
 }
 const entry=cached,path=await entry.promise;
 if(path===DEFAULT_AVATAR&&cached===entry)cached=null;
 return cached===entry&&key(identity(getApp().globalData.customer))===capturedKey?path:DEFAULT_AVATAR;
}
module.exports={DEFAULT_AVATAR,resolveProfileAvatar,clearProfileAvatar};

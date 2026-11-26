const sha256=require('./sha256');
const invoke=(target,name,args)=>new Promise((resolve,reject)=>target[name]({...args,success:resolve,fail:e=>reject(Error(e.errMsg||e.message||'设备文件操作失败'))}));
const arrays=['journeys','days','moments','revisions','plans','service_links','companions','media','memories'];
module.exports=function({api,getOwner,onChange=()=>{}}){
 const owner=getOwner(),session=getApp().globalData.token,files=new Map(),active=new Map(),tasks=new Set(),fs=wx.getFileSystemManager();let dead=false;
 function identity(){const data=getApp().globalData;return !dead&&owner&&owner===getOwner()&&session===data.token&&(!data.customer?.id||owner===data.customer.id);}
 function guard(){if(!identity())throw Object.assign(Error('账号或页面已变化，已停止读取本人导出文件'),{status:401});}
 const unlink=path=>path?invoke(fs,'unlink',{filePath:path}).catch(()=>{}):Promise.resolve();
 function items(){return identity()?[...files.values()].map(x=>({...x})):[];}
 function emit(){if(identity())onChange(items());}
 async function removeLocal(id){const entry=files.get(id);files.delete(id);await unlink(entry?.path);emit();}
 async function request(path,method='GET',body,key){guard();const r=await api.request(path,method,body,true,false,key,{owner});guard();return r;}
 function valid(item){if(!item||item.status!=='ready'||!Number.isFinite(Date.parse(item.expires_at))||Date.parse(item.expires_at)<=Date.now())throw Error('导出已到期、撤销或失效，请重新创建');if(!['json','zip'].includes(item.format)||!/^[A-Za-z0-9_-]+$/.test(item.id)||item.url!=='/api/v1/journey-exports/'+item.id+'/download')throw Error('导出文件地址或格式无效');return item;}
 async function current(id){try{return valid((await request('/journey-exports/'+encodeURIComponent(id))).item);}catch(e){await removeLocal(id);throw e;}}
 async function create(body,key){if(body.format==='json'&&body.include_media)throw Error('JSON不包含媒体字节，请选择ZIP');return request('/journey-exports','POST',body,key||api.key());}
 async function list(cursor){return request('/journey-exports?limit=20'+(cursor?'&cursor='+encodeURIComponent(cursor):''));}
 async function revoke(item,key){const result=await request('/journey-exports/'+encodeURIComponent(item.id),'DELETE',{version:item.version},key||api.key());await removeLocal(item.id);return result;}
 async function download(item){guard();if(active.has(item.id))return active.get(item.id);const work=(async()=>{let temporary=null,saved=null;try{
  const fresh=await current(item.id);let task;const response=await new Promise((resolve,reject)=>{task=wx.downloadFile({url:getApp().globalData.apiBase+fresh.url,header:{Authorization:'Bearer '+session,'X-Journey-Owner':owner},success:resolve,fail:e=>reject(Error(e.errMsg||'下载中断，请重新下载'))});tasks.add(task);}).finally(()=>tasks.delete(task));temporary=response.tempFilePath;guard();if(response.statusCode!==200||!temporary)throw Error('未能取得完整的本人导出文件');
  let summary=null;if(fresh.format==='json'){const data=await invoke(fs,'readFile',{filePath:temporary,encoding:'utf8'});guard();let content;try{content=JSON.parse(data.data);}catch{throw Error('下载内容不是可读取的JSON档案');}if(content.schema_version!=='youxin.archive.v1'||content.scope?.ownership!=='author_only'||arrays.some(k=>!Array.isArray(content[k])))throw Error('下载内容不是受支持的本人档案格式');summary={schema_version:content.schema_version,exported_at:content.exported_at,...Object.fromEntries(arrays.map(k=>[k,content[k].length]))};}
  else{const data=await invoke(fs,'readFile',{filePath:temporary,position:0,length:4}),bytes=new Uint8Array(data.data);guard();if(bytes[0]!==80||bytes[1]!==75||bytes[2]!==3||bytes[3]!==4)throw Error('下载内容不是有效ZIP文件');const stat=await invoke(fs,'stat',{path:temporary}),size=stat.stats?.size;if(!Number.isSafeInteger(size)||size<102)throw Error('ZIP文件未完整下载');const end=await invoke(fs,'readFile',{filePath:temporary,position:size-98,length:98}),tail=new Uint8Array(end.data),sig=(at,b,c)=>tail[at]===80&&tail[at+1]===75&&tail[at+2]===b&&tail[at+3]===c;if(tail.length!==98||!sig(0,6,6)||!sig(56,6,7)||!sig(76,5,6)||tail[96]!==0||tail[97]!==0)throw Error('ZIP文件未完整下载，缺少完整目录尾部');guard();}
  await current(item.id);guard();const safeOwner=sha256(Uint8Array.from(Array.from(owner).map(x=>x.charCodeAt(0)&255))).slice(0,16),path=wx.env.USER_DATA_PATH+'/journey-export-'+safeOwner+'-'+fresh.id+'-'+Date.now()+'.'+fresh.format;saved=path;await invoke(fs,'saveFile',{tempFilePath:temporary,filePath:path});temporary=null;guard();await removeLocal(item.id);const entry={id:fresh.id,path,format:fresh.format,expires_at:fresh.expires_at,summary,name:'游心本人档案.'+fresh.format};files.set(item.id,entry);emit();return {...entry};
 }catch(e){await unlink(temporary);await unlink(saved);throw e;}})();active.set(item.id,work);try{return await work;}finally{active.delete(item.id);}}
 async function share(id){guard();await current(id);const item=files.get(id);if(!item)throw Error('请先完整下载并核对档案');if(typeof wx.shareFileMessage!=='function')throw Error('此微信环境不支持文件转发，请使用Web下载带走档案');guard();await invoke(wx,'shareFileMessage',{filePath:item.path,fileName:item.name});guard();return {shared:true};}
 function dispose(){dead=true;for(const task of tasks)task?.abort?.();for(const file of files.values())unlink(file.path);files.clear();}
 return {items,list,current,create,revoke,download,share,removeLocal,dispose};
};


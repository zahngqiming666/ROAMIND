const sha256=require('./sha256');
const makeQueue=require('./journey-offline');
const makeMedia=require('./journey-media');
const {DEVICE_OWNER}=require('./connection');
const CLAIMS='roamind:guest-imports:v1';
const JOURNAL='youxin:journey-offline:v1:';
const MEDIA='youxin:journey-media:v1:';
const digest=value=>sha256(Uint8Array.from(Array.from(value).flatMap(c=>{
 const escaped=encodeURIComponent(c);return escaped.startsWith('%')?escaped.slice(1).split('%').map(v=>parseInt(v,16)):[c.charCodeAt(0)];
})));
const shortId=(scope,kind,id)=>'guest_'+digest(JSON.stringify([scope,kind,id])).slice(0,45);
let active=false;

function source(){
 const state=wx.getStorageSync(JOURNAL+DEVICE_OWNER);
 const empty={journeys:[],moments:[],media:[]};
 if(!state||state.owner!==DEVICE_OWNER)return empty;
 const live=(row,kind)=>row.author_id===DEVICE_OWNER||kind==='journey'&&row.customer_id===DEVICE_OWNER;
 const list=kind=>(state.records?.[kind]||[]).filter(row=>live(row,kind)&&
  !(state.tombstones||[]).some(t=>t===kind+':'+row.id||t===kind+':'+row.local_id));
 return {journeys:list('journey'),moments:list('moment'),media:(wx.getStorageSync(MEDIA+DEVICE_OWNER)||[]).filter(x=>x.owner===DEVICE_OWNER)};
}
function fingerprint(owner,base){return digest(base+'|'+owner);}
function available(rows,claims,scope){return rows.filter(row=>{const c=claims[row.id];return !c||(c.scope===scope&&!c.done);});}
function summary(owner,base){
 if(!owner||!base)return {journeys:0,moments:0,media:0};
 const snapshot=source(),claims=wx.getStorageSync(CLAIMS)||{},scope=fingerprint(owner,base);
 const moments=available(snapshot.moments,claims,scope);
 return {journeys:available(snapshot.journeys,claims,scope).length,moments:moments.length,media:new Set(moments.flatMap(x=>x.local_media_ids||[])).size};
}
const pick=(obj,keys)=>Object.fromEntries(keys.filter(k=>obj[k]!=null).map(k=>[k,obj[k]]));
const fileCall=(fs,name,options)=>new Promise((resolve,reject)=>fs[name]({...options,success:resolve,fail:()=>reject(Error('附件读写失败。请确认文件仍在本机，并检查剩余空间。'))}));

async function transfer({owner,token,base,api}){
 if(active)throw Error('正在迁入，请稍候。');
 const guard=()=>{const app=getApp().globalData;if(!owner||!token||app.token!==token||app.apiBase!==base||app.customer?.id!==owner||wx.getStorageSync('youxin:account-blocked:v1:'+owner))throw Error('账号或服务已变化，迁入已暂停。');};
 guard();active=true;
 let queue,manager;
 try{
  const me=await api.request('/me','GET',undefined,true,false,undefined,{owner});guard();if(me.customer?.id!==owner)throw Error('当前账号无法核实，迁入已暂停。');
  const scope=fingerprint(owner,base),snapshot=source(),claims=wx.getStorageSync(CLAIMS)||{};
  const journeys=available(snapshot.journeys,claims,scope),moments=available(snapshot.moments,claims,scope);
  const claim=(id,done)=>{guard();const now=wx.getStorageSync(CLAIMS)||{};if(now[id]&&now[id].scope!==scope)throw Error('这条手记已有目标账号。');now[id]={scope,done};wx.setStorageSync(CLAIMS,now);};
  const queueRecord=(kind,item,body,options={})=>{
   guard();const localId=shortId(scope,kind,item.id);
   if(!queue.items(kind).some(row=>row.local_id===localId||row.client_id===localId))queue.enqueue(kind,body,{localId,opId:shortId(scope,kind+'-op',item.id),...options});
   claim(item.id,true);
  };
  const transferFile=async id=>{
   guard();const file=snapshot.media.find(entry=>entry.localId===id);
   if(!file)throw Error('有一份访客附件缺失，已保留原记录，可重新选择附件后再试。');
   const localId=shortId(scope,'media',id),entries=wx.getStorageSync(MEDIA+owner)||[];
   if(entries.some(x=>x.owner===owner&&x.localId===localId))return localId;
   const fs=wx.getFileSystemManager(),root=wx.env.USER_DATA_PATH+'/journey-';
   const originalPrefix=root+digest(DEVICE_OWNER).slice(0,16)+'-';
   if(!file.path.startsWith(originalPrefix)||!/^[-a-zA-Z0-9_]+\.[a-zA-Z0-9]+$/.test(file.path.slice(originalPrefix.length)))throw Error('无法核实访客附件来源。');
   const ext=file.path.split('.').at(-1),ownerHash=sha256(Uint8Array.from(Array.from(owner).map(c=>c.charCodeAt(0)&255))).slice(0,16);
   const path=root+ownerHash+'-'+localId+'.'+ext;
   const data=await fileCall(fs,'readFile',{filePath:file.path});guard();
   if(sha256(new Uint8Array(data.data))!==file.sha256)throw Error('附件校验未通过，已保留原文件。');
   await fileCall(fs,'writeFile',{filePath:path,data:data.data});
   try{
    guard();const saved=await fileCall(fs,'readFile',{filePath:path});guard();
    if(sha256(new Uint8Array(saved.data))!==file.sha256)throw Error('写入附件后校验失败。');
    let posterPath='';if(file.posterPath===file.path+'.cover.png'){try{const frame=await fileCall(fs,'readFile',{filePath:file.posterPath});guard();await fileCall(fs,'writeFile',{filePath:path+'.cover.png',data:frame.data});posterPath=path+'.cover.png';guard()}catch{guard()}}
    const current=wx.getStorageSync(MEDIA+owner)||[];
    if(!current.some(x=>x.localId===localId))wx.setStorageSync(MEDIA+owner,[...current,{...pick(file,['name','mime','size','sha256','duration','recorded_here']),owner,localId,path,...(posterPath?{posterPath}:{}),clientId:shortId(scope,'media-client',id),operationId:shortId(scope,'media-op',id),status:'local',mediaId:null,receivedBytes:0,error:''}]);
   }catch(error){for(const filePath of [path,path+'.cover.png'])await fileCall(fs,'unlink',{filePath}).catch(()=>{});throw error;}
   return localId;
  };
  queue=makeQueue({api,getOwner:()=>getApp().globalData.customer?.id===owner?owner:'',media:()=>manager});
  for(const item of journeys){
   claim(item.id,false);
   queueRecord('journey',item,pick(item,['title','destination','start_date','end_date','timezone','color']));
  }
  for(const item of moments){
   claim(item.id,false);
   const parent=item.journey_id;
   let journeyRef=parent?shortId(scope,'journey',parent):null;
   const parentExists=parent&&queue.items('journey').some(x=>x.local_id===journeyRef||x.client_id===journeyRef);
   if(!parentExists){
    const orphanId='guest-unfiled';
    journeyRef=shortId(scope,'journey',orphanId);
    if(!queue.items('journey').some(x=>x.local_id===journeyRef||x.client_id===journeyRef))queue.enqueue('journey',{title:'访客手记',timezone:item.timezone||'UTC',color:'paper'},{localId:journeyRef,opId:shortId(scope,'journey-op',orphanId)});
   }
   const mediaLocalIds=[];for(const id of item.local_media_ids||[])mediaLocalIds.push(await transferFile(id));
   const body={...pick(item,['text','emotion','place','companions','time_precision','local_date','occurred_at','timezone','intentional_blank','location_pending']),visibility:'private',media_ids:[]};
   queueRecord('moment',item,body,{journeyRef,mediaLocalIds});
  }
  guard();manager=makeMedia({api,getOwner:()=>getApp().globalData.customer?.id===owner?owner:''});
  await queue.sync();guard();
  return {journeys:journeys.length,moments:moments.length,pending:queue.status().pending};
 }finally{queue?.dispose();manager?.dispose();active=false;}
}
module.exports={summary,transfer};

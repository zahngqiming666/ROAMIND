// Explicit online organization. The server owns ACL, version and share withdrawal.
module.exports=api=>({
 data:{moveOpen:false,moveBusy:false,moveTargets:[],moveLabels:[],moveIndex:0,moveError:'',moveSource:null},
 resetMoveMoment(){this.moveKey=null;this.moveIntent=null;this.setData({moveOpen:false,moveBusy:false,moveTargets:[],moveLabels:[],moveIndex:0,moveError:'',moveSource:null})},
 refreshMoveTargets(){const selected=this.data.moveTargets[this.data.moveIndex]?.id,source=this.data.moveSource,items=this.data.journeys.filter(item=>item.id!==source?.journey_id&&(!item.sync_status||item.sync_status==='synced')&&!String(item.id).startsWith('local_')&&(item.customer_id===this.data.accountId||['owner','editor'].includes(item.role||item._role)));this.setData({moveTargets:items,moveLabels:items.map(item=>item.display_title||item.title||item.destination||'未命名旅程'),moveIndex:Math.max(0,items.findIndex(item=>item.id===selected))})},
 async beginMoveMoment(){
  if(this.data.busy||this.data.selectedMoment?.author_id!==this.data.accountId)return;
  if(this.data.offline){this.setData({error:'移入旅程需要联网核对权限；原记录与草稿仍保留'});return}
  const owner=this.data.accountId,selected=this.data.selectedMoment,epoch=this.presentationEpoch||0;
  this.setData({busy:true,moveError:'',contextOpen:false});
  try{
   await this.syncQueue();if(owner!==this.data.accountId||epoch!==(this.presentationEpoch||0)||this.isHidden)return;
   const local=this.offline().items('moment').find(x=>x.id===selected.id||x.local_id===selected.local_id),id=local?.server_id||(!selected.sync_status||selected.sync_status==='synced'?selected.server_id||selected.id:null);
   if(!id||local&&local.sync_status!=='synced'||this.offline().status().jobs.some(job=>job.kind==='moment'&&(job.serverId===id||job.localId===local?.local_id)))throw Error('请先完成这条记录的同步，并处理附件或版本冲突，再移入旅程');
   const result=await this.request('/moments/'+encodeURIComponent(id));await this.loadJourneys(false);
   if(owner!==this.data.accountId||epoch!==(this.presentationEpoch||0)||this.isHidden)return;
   if(result.item?.author_id!==owner)throw Error('只有作者可以移入自己的记录');
   this.moveKey=null;this.moveIntent=null;this.setData({moveOpen:true,moveSource:result.item,moveError:''});this.refreshMoveTargets();
  }catch(error){if(owner===this.data.accountId&&!this.isHidden)this.setData({error:error.message})}finally{if(owner===this.data.accountId)this.setData({busy:false})}
 },
 closeMoveMoment(){if(this.data.moveBusy)return;this.setData({moveOpen:false,moveError:''})},
 pickMoveJourney(event){if(this.data.moveBusy)return;const index=Number(event.detail.value);if(!Number.isInteger(index)||!this.data.moveTargets[index])return;this.moveKey=null;this.moveIntent=null;this.setData({moveIndex:index,moveError:''})},
 async moreMoveJourneys(){if(this.data.moveBusy)return;await this.moreJourneys();if(this.data.moveOpen)this.refreshMoveTargets()},
 async confirmMoveMoment(){
  if(this.data.busy||this.data.moveBusy)return;const source=this.data.moveSource,target=this.data.moveTargets[this.data.moveIndex],owner=this.data.accountId;
  if(!source||source.author_id!==owner||!target)return;
  if(this.data.offline){this.setData({moveError:'当前离线，尚未移入。联网后可重试'});return}
  const intent=source.id+':'+source.version+':'+target.id;if(intent!==this.moveIntent){this.moveIntent=intent;this.moveKey=api.key()}
  this.setData({busy:true,moveBusy:true,moveError:''});
  try{
   const pending=this.offline().status().jobs.some(job=>job.kind==='moment'&&(job.serverId===source.id||job.localId===source.id));if(pending)throw Error('这条记录出现了新的本机修改，请先同步后重新选择旅程');
   const result=await this.request('/moments/'+encodeURIComponent(source.id)+'/move','POST',{version:source.version,journey_id:target.id},true,false,this.moveKey);
   if(owner!==this.data.accountId)return;
   if(result.item?.id!==source.id||result.item?.journey_id!==target.id||result.item?.visibility!=='private'||!result.sharing_withdrawn)throw Error('尚未确认完整的整理结果，请刷新核对原记录');
   const reconciled=this.offline().acceptMovedMoment(result.item);this.clearSharePreviewFiles?.();this.resetSharing?.();
   this.canvasPositions={};this.needsCollectionReload=true;this.needsJourneyReload=true;this.setData({journeys:this.data.journeys.map(item=>{const next={...item};delete next.cover_media;delete next.cover_images;delete next.visible_moment_count;return next})});
   if(this.data.selectedMoment?.id===source.id)this.setData({selectedMoment:{...this.data.selectedMoment,...result.item},moments:this.data.journey&&this.data.journey.id!==target.id?this.data.moments.filter(item=>item.id!==source.id):this.data.moments,moveOpen:false,moveSource:null,notice:reconciled.conflict?'已移入旅程，仅自己可见；新的本机修改需解决版本冲突':'已移入旅程，仅自己可见；原分享与作者授权已撤回'});
   this.moveKey=null;this.moveIntent=null;
  }catch(error){if(owner===this.data.accountId&&!this.isHidden)this.setData({moveError:error.message})}finally{if(owner===this.data.accountId)this.setData({busy:false,moveBusy:false})}
 }
});

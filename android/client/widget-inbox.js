/* Durable native inbox -> existing JS stores. Never acknowledges before saving.
   Quick captures remain trip/day-linked source fragments, ready for the journal
   compiler; importing a capture does not overwrite an already designed page. */
(function(root){
 'use strict';
 function createWidgetInbox(deps={}){
  const owner=deps.owner||(()=>root.YouyouDrafts?.currentOwner?.()||'');
  const send=deps.send||((operation,payload)=>Client.widgets(operation,payload));
  const books=deps.books||(()=>root.JourneyBooks),model=deps.model||(()=>root.ItineraryState);
  const state=deps.state||(()=>store),saveState=deps.save||(()=>save());
  const writeMedia=deps.writeMedia||((key,blob)=>writeFile(key,blob));
  const poster=deps.poster||((blob)=>mediaPoster(blob,'photo'));
  const dateFor=deps.dateFor||((date,index)=>ItineraryModel.dateFor(date,index));
  const now=deps.now||(()=>Date.now());
  const notify=deps.notify||(result=>{
   if(result.imported.length){
    root.dispatchEvent?.(new CustomEvent('roamind:widget-imported',{detail:{count:result.imported.length}}));
    if(typeof RefMemory!=='undefined')RefMemory.noteSaved?.(result.imported.at(-1));
    if(typeof area!=='undefined'&&area==='memory'&&typeof panel!=='undefined'&&!panel.open&&typeof content==='function')content();
    if(typeof toast==='function')toast('已收好 '+result.imported.length+' 条桌面片刻',undefined,'success');
   }
   for(const id of result.changedTrips)root.ItineraryView?.refresh?.(id);
  });
  let running=null,lastError='';
  const validId=value=>typeof value==='string'&&/^[\w-]{1,160}$/.test(value)&&!['__proto__','prototype','constructor','deleted'].includes(value);
  const stamp=value=>Number.isSafeInteger(value)&&value>=0&&Number.isFinite(+new Date(value));
  const guard=expected=>{if(!expected||owner()!==expected)throw Error('账号已变化，桌面记录仍保存在原账号。');};
  const copy=value=>JSON.parse(JSON.stringify(value));
  const cut=(value,max)=>Array.from(String(value||'')).slice(0,max).join('');
  function list(result,expected){guard(expected);if(result?.owner!==expected||!Array.isArray(result.items)||result.items.length>512)throw Error('桌面收件箱暂未读取完整，请稍后重试。');return result.items;}
  function persist(next,expected){guard(expected);const current=state(),previous={...current};Object.keys(current).forEach(key=>delete current[key]);Object.assign(current,next);try{if(saveState()===false)throw Error();}catch{Object.keys(current).forEach(key=>delete current[key]);Object.assign(current,previous);throw Error('本机空间不足，桌面记录仍在收件箱中，请清理后重试。');}}
  async function acknowledge(operation,ids,expected){if(!ids.length)return;guard(expected);const result=await send(operation,{ids});guard(expected);if(result?.ok!==true)throw Error('桌面记录已在本机保存，稍后会自动重试确认收件。');}
  async function deltas(expected,result){
   const rows=list(await send('read-deltas'),expected),ack=[];
   for(const row of rows){
    guard(expected);
    if(!validId(row?.id)||!validId(row.trip_id)||!validId(row.item_id)||!['done','skipped'].includes(row.status)||!stamp(row.base_updated_at)||!stamp(row.changed_at)||row.changed_at<=row.base_updated_at||!Number.isInteger(row.day_index)||row.day_index<1||row.day_index>3660)throw Error('一条桌面清单变更格式不完整，已保留等待重试。');
    const book=books()?.get?.(row.trip_id);
    if(!book||book.fieldSample){ack.push(row.id);result.stale++;continue;}
    const schedule=model().read(book),item=schedule.entries.find(entry=>entry.id===row.item_id);
    // A deleted, moved or subsequently edited item wins over an old desktop tap.
    if(!item||item.day_index!==row.day_index){ack.push(row.id);result.stale++;continue;}
    if(item.updated_at===row.changed_at&&item.status===row.status){ack.push(row.id);result.changedTrips.add(row.trip_id);continue;}
    if(item.updated_at!==row.base_updated_at){ack.push(row.id);result.stale++;continue;}
    const change=model().change(book,row.item_id,row.status,{now:row.changed_at});
    // A repeated target state still advances the acknowledged native version;
    // the next queued tap may refer to that version as its base.
    if(!change.changed)change.itinerary.entries.find(entry=>entry.id===row.item_id).updated_at=row.changed_at;
    if(books().saveItinerary(row.trip_id,change.itinerary)===false)throw Error('桌面勾选还没保存到本机，原变更仍在收件箱中。');
    guard(expected);ack.push(row.id);result.changedTrips.add(row.trip_id);
   }
   await acknowledge('ack-deltas',ack,expected);return rows.length;
  }
  function validCapture(row){
   if(row?.version!==1||!validId(row.id)||!['text','voice','photo'].includes(row.kind)||typeof row.text!=='string'||row.text.length>8192||!stamp(row.captured_at)||!dateFor(row.local_date,0)||typeof row.trip_id!=='string'||row.trip_id&&!validId(row.trip_id)||!Number.isInteger(row.day_index)||row.day_index<0||row.day_index>3660||row.visibility!=='private')throw Error('一条桌面片刻资料不完整，原件仍在收件箱中。');
   if(row.kind!=='photo'&&!row.text.trim())throw Error('桌面文字尚未完整，原记录仍在收件箱中。');
   if(row.kind==='photo'&&(!row.media||!['image/jpeg','image/png','image/webp'].includes(row.media.mime)||!Number.isSafeInteger(row.media.size)||row.media.size<1||row.media.size>20*1024*1024))throw Error('照片格式或大小不受支持，原件仍在收件箱中。');
  }
  async function photo(row,expected){
   const chunks=[];let offset=0;
   while(offset<row.media.size){
    guard(expected);const chunk=await send('read-media',{id:row.id,offset});guard(expected);
    if(chunk?.length!==row.media.size||chunk.mime!==row.media.mime||typeof chunk.data!=='string'||chunk.data.length>87384||! /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(chunk.data))throw Error('照片读取中断，原件仍保留，可稍后重试。');
    let bytes;try{bytes=Uint8Array.from(atob(chunk.data),c=>c.charCodeAt(0));}catch{throw Error('照片读取中断，原件仍保留。');}
    if(!bytes.length||bytes.length>65536||offset+bytes.length>row.media.size)throw Error('照片读取长度不完整，原件仍保留。');
    chunks.push(bytes);offset+=bytes.length;
   }
   const blob=new Blob(chunks,{type:row.media.mime}),key='widget-media-'+row.id;
   guard(expected);await writeMedia(key,blob);guard(expected);
   let preview='';try{preview=await poster(blob);}catch{}guard(expected);
   return {key,preview,blob};
  }
  function fragment(row,media){
   const candidate=books()?.get?.(row.trip_id),book=candidate&&!candidate.fieldSample?candidate:null;
   let dayIndex=0;if(book?.startDate){const first=dateFor(book.startDate,0);if(first){const index=Math.round((Date.parse(row.local_date+'T12:00:00Z')-Date.parse(first+'T12:00:00Z'))/86400000)+1;try{if(index>=1&&index<=model().read(book).days.length)dayIndex=index;}catch{}}}
   // An undated plan may retain its captured explicit day; a dated trip always
   // derives its day from the actual capture date, including a midnight rollover.
   if(book&&!book.startDate&&row.day_index>0){try{if(row.day_index<=model().read(book).days.length)dayIndex=row.day_index;}catch{}}
   const title=cut(row.text.trim().split('\n')[0]||(row.kind==='photo'?'此刻的照片':'旅途片刻'),46);
   const moment={id:'widget-'+row.id,desktopCaptureId:row.id,source:'desktop',inputMethod:row.kind,createdAt:row.captured_at,capturedAt:row.captured_at,local_date:row.local_date,date:row.local_date,visibility:'private',authorName:'我',type:media?'photo':'text',title,body:row.text.trim(),trip:book?.trip||book?.id||'',bookId:book?.id||'',bookTitle:book?.title||'',day_index:dayIndex,sourceTripId:row.trip_id,place:'',attachments:[]};
   if(typeof row.timezone==='string'&&row.timezone.length<=64)moment.timezone=row.timezone;
   if(media){Object.assign(moment,{file:media.key,poster:media.preview});moment.attachments=[{kind:'photo',file:media.key,name:title,poster:media.preview,mime:row.media.mime,capturedAt:row.captured_at,local_date:row.local_date}];}
   return moment;
  }
  async function captures(expected,result){
   const rows=list(await send('read-inbox'),expected),ack=[];
   for(const row of rows){
    guard(expected);validCapture(row);const current=state(),receipts=current.desktopCaptureReceipts||{};
    const receipt=receipts[row.id],existing=current.moments.find(moment=>moment.id==='widget-'+row.id);
    if(receipt){if(receipt.owner!==expected)throw Error('桌面记录的账号归属不一致，原件已保留。');ack.push(row.id);continue;}
    if(existing&&existing.desktopCaptureId!==row.id)throw Error('片刻编号发生冲突，原件已保留。');
    const media=!existing&&row.kind==='photo'?await photo(row,expected):null;guard(expected);
    const moment=existing||fragment(row,media),latest=state(),next=copy(latest);
    if(!next.moments.some(item=>item.id===moment.id))next.moments.unshift(moment);
    next.desktopCaptureReceipts={...(next.desktopCaptureReceipts||{}),[row.id]:{owner:expected,at:now()}};
    // ACKed receipts also protect a deliberately deleted moment from resurrection
    // if Android redelivers an old capture. Keep a bounded recent history.
    const keys=Object.keys(next.desktopCaptureReceipts);if(keys.length>4096)for(const id of keys.sort((a,b)=>next.desktopCaptureReceipts[a].at-next.desktopCaptureReceipts[b].at).slice(0,keys.length-4096))delete next.desktopCaptureReceipts[id];
    persist(next,expected);ack.push(row.id);if(!existing)result.imported.push(moment);
   }
   await acknowledge('ack-inbox',ack,expected);return rows.length;
  }
  function drain(){
   if(running)return running;const expected=owner();if(!expected)return Promise.resolve({imported:[],changedTrips:[],stale:0});
   const result={imported:[],changedTrips:new Set(),stale:0};
   running=(async()=>{
    // A bounded pass avoids monopolizing the UI. A later resume retries remaining
    // rows; native sync refuses to replace a snapshot with unacknowledged deltas.
    for(let pass=0;pass<16;pass++){const a=await deltas(expected,result),b=await captures(expected,result);if(a===0&&b===0)break;}
    guard(expected);lastError='';return {...result,changedTrips:[...result.changedTrips]};
   })().catch(error=>{lastError=error?.message||'桌面记录暂未完成回流，原件仍在本机。';throw error;}).finally(()=>{running=null;if(owner()===expected)try{notify({...result,changedTrips:[...result.changedTrips]});}catch{}});return running;
  }
  return {drain,status:()=>({lastError})};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={createWidgetInbox};
 else root.widgetInbox=createWidgetInbox();
})(typeof window!=='undefined'?window:globalThis);

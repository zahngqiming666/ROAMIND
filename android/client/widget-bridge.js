/* JS owns schedule projection. Native only persists and renders the snapshot. */
(function(root){
 'use strict';
 function createWidgetBridge(deps={}){
  const owner=deps.owner||(()=>root.YouyouDrafts?.currentOwner?.()||'');
  const books=deps.books||(()=>root.JourneyBooks);
  const model=deps.model||(()=>root.ItineraryState);
  const storage=deps.storage||(()=>root.localStorage);
  const now=deps.now||(()=>Date.now());
  const send=deps.send||((operation,payload)=>Client.widgets(operation,payload));
  const schedule=deps.schedule||((fn,ms)=>setTimeout(fn,ms));
  const cancel=deps.cancel||clearTimeout;
  let running=null,queued=false,timer=null,started=false,lastError='',lastSnapshot=null;
  const key=id=>'roamind.widget.active-trip.v1.'+encodeURIComponent(id);
  const usable=book=>book&&!book.fieldSample&&(book.kind==='plan'||book.itinerary);
  function choose(id){
   const current=owner();if(!current)return null;
   const list=books()?.list?.().filter(usable)||[];
   let selected=id; if(!selected)try{selected=storage().getItem(key(current))||'';}catch{}
   const explicit=list.find(book=>book.id===selected);if(explicit)return explicit;
   // Select a dated active trip first. Calendar decisions remain in JS.
   const date=new Date(now()),today=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
   const candidates=list.map(book=>{
    const snapshot=model().snapshot(book,{now:now(),today});
    return {book,rank:snapshot.day_index>0?0:book.startDate>=today?1:!book.startDate?2:3};
   });
   candidates.sort((a,b)=>a.rank-b.rank||String(a.book.startDate||'').localeCompare(String(b.book.startDate||''))||a.book.id.localeCompare(b.book.id));
   return candidates[0]?.book||null;
  }
  function selectTrip(id){
   const current=owner(),book=books()?.get?.(id);
   if(!current||!usable(book))return false;
   try{storage().setItem(key(current),id);}catch{throw Error('未能保存桌面行程选择，请检查本机空间后重试。');}
   requestSync();return true;
  }
  function empty(){const date=new Date(now());return {trip_id:'',trip_title:'',day_index:0,city:'',date:[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-'),items:[],next_hard_anchor:null,wayfinder_next:null};}
  async function once(){
   const current=owner();if(!current)return null;
   if(root.widgetInbox)await root.widgetInbox.drain();
   if(owner()!==current)return null;
   const selected=choose(),value=selected?model().snapshot(selected,{now:now()}):empty();
   const payload={...value,version:1,owner:current,generated_at:now()};
   if(owner()!==current)return null;
   const result=await send('sync',payload);
   if(owner()!==current)return null;
   if(result?.ok===false)throw Object.assign(Error(result.message||'桌面行程暂未更新，稍后打开游心会再试。'),{code:result.code});
   lastSnapshot=payload;lastError='';return payload;
  }
  function syncTodaySnapshot(){
   if(timer!==null){cancel(timer);timer=null;}
   queued=true;if(running)return running;
   running=(async()=>{
    let result=null,retries=0;
    while(queued){queued=false;try{result=await once();}catch(error){lastError=error?.message||'桌面行程暂未更新。';if(error.code==='pending_deltas'&&retries++<3){queued=true;continue;}throw error;}}
    return result;
   })().finally(()=>{running=null;if(queued)requestSync();});
   return running;
  }
  function requestSync(){
   if(!owner())return;
   if(running){queued=true;return;}
   if(timer!==null)cancel(timer);
   timer=schedule(()=>{timer=null;syncTodaySnapshot().catch(()=>{});},120);
  }
  function start(){
   if(started)return;started=true;
   root.addEventListener?.('roamind:local-data-changed',requestSync);
   root.addEventListener?.('roamind:native-resume',requestSync);
   root.addEventListener?.('roamind:signed-in',requestSync);
   root.document?.addEventListener('visibilitychange',()=>{if(root.document.visibilityState==='visible')requestSync();});
   requestSync();
  }
  return {start,selectTrip,syncTodaySnapshot,requestSync,status:()=>({lastError,lastSnapshot:lastSnapshot?JSON.parse(JSON.stringify(lastSnapshot)):null})};
 }
 if(typeof module!=='undefined'&&module.exports)module.exports={createWidgetBridge};
 else root.widgetBridge=createWidgetBridge();
})(typeof window!=='undefined'?window:globalThis);

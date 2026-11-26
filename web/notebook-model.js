const object=v=>{if(v&&typeof v==='object')return v;try{return JSON.parse(v||'{}')}catch{return {}}};
const names={photo:'旅拍',makeup:'妆造',charter:'包车',transfer:'接送',guide:'向导',stay:'住宿',experience:'在地体验'};
const day=v=>{if(!v)return null;if(/^\d{4}-\d{2}-\d{2}$/.test(v))return v;const t=Date.parse(v);return Number.isFinite(t)?new Date(t+28800000).toISOString().slice(0,10):null};
export function buildNotebooks(input={}){
 const {requests=[],contexts=[],plans=[],quotes=[],orders=[],demands=[],bookings=[]}=input;
 const source=[...requests.filter(r=>!['ai_handoff','ai_dialogue_handoff'].includes(object(r.details).source)).map(r=>({id:r.id,line:'request',record:r})),...contexts.map(r=>({id:r.id,line:'context',record:r}))];
 return source.map(({id,line,record:r})=>{const ds=line==='context'?demands.filter(x=>x.trip_context_id===id):[];const key=line+':'+id,hash=[...key].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,0);return {key,id,line,color:['teal','red','blue','sand'][hash%4],destination:r.destination||'云南',start_date:r.start_date||null,end_date:r.end_date||null,created_at:r.created_at||'',record:r,details:object(line==='request'?r.details:r.itinerary),quotes:line==='request'?quotes.filter(x=>x.request_id===id).sort((a,b)=>b.revision-a.revision):[],orders:line==='request'?orders.filter(x=>x.request_id===id):[],plans:line==='request'?plans.filter(x=>x.request_id===id).sort((a,b)=>b.revision-a.revision):[],demands:ds,bookings:line==='context'?bookings.filter(x=>ds.some(d=>d.id===x.demand_id)):[]}}).sort((a,b)=>b.created_at.localeCompare(a.created_at));
}
export function notebookDayPage(book,planItems=[],orderItems=[],options={}){
 const entries=[...planItems.filter(x=>!x.booking_id||!orderItems.some(o=>o.booking_id===x.booking_id)).map(x=>({...x,date:day(x.starts_at),source:'plan'})),...orderItems.map(x=>({...x,date:day(x.date||x.starts_at),source:'order'})),...book.bookings.map(x=>{const d=book.demands.find(d=>d.id===x.demand_id)||{};return {...x,title:names[d.service_type]||'在地服务',place:d.place,date:day(x.starts_at||d.service_date),source:'service'}})];
 const dates=[...new Set(entries.map(x=>x.date).filter(Boolean))].sort(),start=day(book.start_date),end=day(book.end_date);
 const first=start&&Date.parse(start+'T00:00:00Z'),last=end&&Date.parse(end+'T00:00:00Z');
 const range=Number.isFinite(first)&&Number.isFinite(last)&&end>=start?Math.floor((last-first)/86400000)+1:0;
 const before=range?dates.filter(date=>date<start):dates,after=range?dates.filter(date=>date>end):[];
 const total=before.length+range+after.length,{offset=0,limit=31}=options;
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1)throw new RangeError('手账分页参数无效');
 const count=Math.min(limit,Math.max(0,total-offset));
 const items=Array.from({length:count},(_,i)=>{const index=offset+i,date=index<before.length?before[index]:index<before.length+range?new Date(first+(index-before.length)*86400000).toISOString().slice(0,10):after[index-before.length-range];return {date,number:index+1,items:entries.filter(x=>x.date===date).sort((a,b)=>(a.starts_at||'').localeCompare(b.starts_at||''))}});
 return {items,total,next_offset:offset+count<total?offset+count:null};
}
// Compatibility API; interactive readers use notebookDayPage and request one day.
export function notebookDays(book,planItems=[],orderItems=[],options={}){
 return notebookDayPage(book,planItems,orderItems,{limit:Number.MAX_SAFE_INTEGER,...options}).items;
}

window.TourCatalog=(()=>{
 let records=[];
 function apply(base){
   const published=records.map(row=>{
     const calendar=(row.departures||[]).map(d=>({id:d.id,date:d.start_date,unit:(d.price_cents||0)/100,capacity:d.available_seats??100,remaining:d.available_seats??null,manual:d.available_seats==null,joined:0}));
     const days=(row.itinerary||[]).map((d,i)=>[d.title||('第 '+(i+1)+' 天'),d.destination||row.destination||'',d.description||d.content||'']);
     const agency=row.agency||{};
     return {...base[0],id:row.id,published:true,title:row.title,trip:row.destination||'all',area:row.destination||'',place:row.destination||'',image:'tour-poster-xizhou',
       poster:Client.media(row.cover_url),summary:row.description||'',dates:'',days,departures:calendar,itinerary:row.itinerary||[],kind:row.theme||'旅行社线路',length:days.length>1?days.length+'日':'一日',times:[['09:00',row.meeting_point||row.destination||'集合地点以合同为准']],blocks:[],yuan:calendar[0]?.unit||0,
       supplier:{...base[0]?.supplier,name:agency.name||'旅行社',contract:agency.contract_entity,payee:agency.payment_entity,refund:agency.refund_entity,prep:agency.responsibility||'',extra:'请查看旅行服务合同',includes:'按旅行服务合同约定'},featured:false};
   });
   const result=published.length?published:Client.demo?base:[];
   if(result.length)result[0].featured=true;
   return result;
 }
 async function refresh(){if(!Client.origin)return;try{const data=await Client.api('/tours');records=data.items||[];window.dispatchEvent(new Event('roamind:tour-catalog'))}catch{}}
 return {apply,refresh,image:src=>typeof src==='string'&&(src.startsWith('/remote-media/')||src.startsWith('data:image/'))?src:mediaArt[src]||''};
})();


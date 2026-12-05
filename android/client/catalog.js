window.TourCatalog=(()=>{
 let records=[];
 function apply(base){
   const published=records.map(row=>{
     const calendar=(row.departures||[]).filter(d=>Number.isSafeInteger(d.price_cents)&&d.price_cents>=0).map(d=>({id:d.id,date:d.start_date,endDate:d.end_date,unit:d.price_cents/100,priceValidUntil:d.price_valid_until||null,capacity:d.available_seats??null,remaining:d.available_seats??null,manual:d.available_seats==null,minimum:d.min_people,conditions:d.conditions||'',meetingPoint:d.meeting_point||''}));
     const days=(row.itinerary||[]).map((d,i)=>{
       const stops=Array.isArray(d.stops)?d.stops:[];
       return [d.title||('第 '+(i+1)+' 天'),stops.map(s=>s.name||s.place||s.title).filter(Boolean).join(' · ')||d.destination||row.destination||'',
         [d.description||d.content,...stops.map(s=>s.description||s.note),d.transport&&'交通：'+d.transport,d.accommodation&&'住宿：'+d.accommodation,d.meals&&'餐食：'+d.meals].filter(Boolean).join('\n')];
     });
     const agency=row.agency||{};
     const dayCount=Number.isInteger(row.days)&&row.days>0?row.days:days.length||null;
     return {id:row.id,published:true,title:row.title,trip:row.destination||'all',area:row.destination||'',place:row.destination||'',image:'',posterName:row.destination||row.title,
       poster:Client.media(row.cover_url),summary:row.description||'',dates:'',days,departures:calendar,itinerary:row.itinerary||[],kind:row.theme||'精选路线',length:dayCount?(dayCount===1?'一日':dayCount+'日'):'天数待确认',durationKnown:Boolean(dayCount),times:[['',row.destination||'']],blocks:[],yuan:calendar[0]?.unit??null,priceUnit:'人',
       supplier:{name:agency.name||'承办方名称待提供',contract:agency.contract_entity||'',payee:agency.payment_entity||'',refund:agency.refund_entity||'',responsibility:agency.responsibility||'',extra:row.excludes||'',includes:row.includes||'',cancellationPolicy:row.cancellation_policy||''},featured:false};
   });
   const result=published.length?published:Client.demo?base:[];
   if(result.length)result[0].featured=true;
   return result;
 }
 async function refresh(){if(!Client.origin)return;try{const data=await Client.api('/tours');records=data.items||[];window.dispatchEvent(new Event('roamind:tour-catalog'))}catch{}}
 return {apply,refresh,image:src=>typeof src==='string'&&(src.startsWith('/remote-media/')||src.startsWith('data:image/'))?src:mediaArt[src]||''};
})();


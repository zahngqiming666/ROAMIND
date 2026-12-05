const catalogue = require('./market-catalog');
const api = require('./api');
const library = require('./edition-library');
const cities = catalogue.cities;
const art = key => /^(https?:\/\/|\/)/.test(key || '') ? key : '/market/art/' + (key || 'street') + (key==='ai'||key==='profile'?'.png':'.jpg');
const pair = (id, label) => ({id, label});
const pairs = values => Object.entries(values).map(([id, label]) => pair(id, label));
const scope = area => 'roamind:market:v2:' + library.scope() + ':' + area;
function saved(area){const value=wx.getStorageSync(scope(area));return {favorites:[],records:[],drafts:{},...(value||{})}}
function store(area,value){wx.setStorageSync(scope(area),value)}
function edition(){
 const global=getApp().globalData;
 if (/^https:\/\//i.test(global.apiBase || '') || wx.getStorageSync('roamind:gateway')) return false;
 return Boolean(require('./edition-preview') && wx.getAccountInfoSync?.().miniProgram.envVersion==='develop');
}
const iso = d => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function demoDates(item){
 const date=new Date();date.setHours(12,0,0,0);date.setDate(date.getDate()+((6-date.getDay()+7)%7||7));
 return [0,7].map((delta,index)=>{const start=new Date(date);start.setDate(start.getDate()+delta);const end=new Date(start);end.setDate(end.getDate()+(item.days?.length||1)-1);
 return {id:item.id+'-'+iso(start),start_date:iso(start),end_date:iso(end),price_cents:item.price*100,remaining:8-index};});
}
const shortDate = date=>String(date||'').slice(5).replace('-','月')+'日';
const durationKey=o=>o.days?.length>1?'multi':o.length==='一日'?'day':o.length==='半日'?'half':'short';
const hourKey=o=> {const hour=Number((o.times?.[0]?.[0]||o.start_time||'09').slice(0,2));return hour<9?'early':hour<12?'morning':'afternoon'};
const status={submitted:'待确认',processing:'处理中',agency_confirmed:'旅行社已确认',awaiting_contract:'待签合同',awaiting_payment:'待核验收款',ordered:'已生成订单',confirmed:'已确认',travelling:'出行中',completed:'已完成',cancelling:'取消处理中',cancelled:'已取消',new:'本机演示 · 待答复',quoted:'本机演示 · 参考回复',withdrawn:'已撤回',customer_cancelled:'已撤回',needs_info:'待补充资料',matching:'匹配中',awaiting_supplier:'等待服务方响应',refunding:'退款处理中'};
const gallerySets={
 photo:[['svc-portrait','巷口光影'],['svc-camera','古镇午后','video'],['svc-alley','转角的午后']],
 makeup:[['svc-hair','发饰与盘发'],['svc-makeup','妆发准备'],['svc-camera','古镇午后','video']],
 film:[['svc-camera','古镇午后','video'],['svc-alley','转角的午后'],['svc-portrait','自然光人像']],
 stay:[['svc-room','院落客房'],['svc-alley','古镇街巷']],
 charter:[['svc-car','包车出行'],['snowpeak','山麓沿途']],transfer:[['svc-car','接送用车'],['svc-train','抵达滇西']]
};
function decorate(o,tour){
 const dep=(o.departures||(tour&&o.sample?demoDates(o):[])).map(d=>({...d,remaining:d.available_seats??d.remaining??null,label:shortDate(d.start_date)+(d.end_date!==d.start_date?' – '+shortDate(d.end_date):''),amount:d.price_cents/100}));
 const price=tour?(dep[0]?.amount??o.price):o.price;
 const local=o.type==='project'||o.type==='site'||o.type==='custom';
 const gallery=(o.sample&&gallerySets[o.type]||[[o.image,o.title]]).map(([key,title,kind])=>({photo:art(key),title,kind:kind||'photo'}));
 const categoryLabel=tour?[o.kind,o.length].filter(Boolean).join(' · '):[catalogue.groups.find(g=>g.id===o.group)?.label,catalogue.projects.find(p=>p.id===o.type)?.title].filter(Boolean).join(' · ');
 return {...o,categoryLabel,gallery,photo:art(o.image),price,priceText:price==null||local?'按需咨询':'¥'+price,quote:price==null||local?'按需咨询':'¥'+price+' 起 / '+(o.unit||'人'), departText:dep.length?shortDate(dep[0].start_date)+' 出发':'暂无可订班期',departures:dep,
  days:(o.days||[]).map((d,i)=>Array.isArray(d)?{index:i+1,title:d[0],place:d[1],note:d[2]}:d),blocks:(o.blocks||[]).map(b=>({...b,photo:b.image?art(b.image):''})),lengthKey:durationKey(o),hourKey:hourKey(o)};
}
const demo=area=>(area==='tour'?[...catalogue.tours,require('./travel-discovery').sampleTour()]:catalogue.services).map(o=>decorate({...o,sample:true},area==='tour'));
function remoteImage(value,fallback){if(!value)return fallback;if(/^https?:\/\//.test(value))return value;return value.startsWith('/')?(getApp().globalData.apiBase+value):fallback}
function liveTour(p){
 const itinerary=p.itinerary||[],days=itinerary.map((d,i)=>({index:i+1,title:d.title||d.name||'当天安排',place:d.destination||'',note:[d.description||d.summary,d.transport,d.meals,d.accommodation].filter(Boolean).join(' · '),stops:(d.stops||[]).map(s=>({time:s.time||s.start||'',title:s.name||s.title||s.place||'',description:s.description||'',photo:s.image_url?remoteImage(s.image_url,''):'',credit:s.image_credit||''}))}));
 return decorate({id:p.id,title:p.title,area:p.destination||'',trip:p.destination||'',provider:p.agency_name||p.agency?.name||'承办旅行社',summary:p.description||'',kind:p.theme||'精选路线',image:remoteImage(p.cover_url,'tour-poster-lake'),posterName:p.destination||p.title,
 supplier:{includes:p.includes||'',extra:p.excludes||'',prep:p.notes||''},place:p.meeting_point||p.destination,days,itinerary,departures:p.departures||[],length:days.length>1?days.length+'日':'一日',unit:'人',times:[],blocks:[]},true);
}
async function live(area){
 if(area==='tour')return (await api.request('/tours','GET',undefined,false)).items.map(liveTour);
 const rows=[];let cursor='';
 do{const response=await api.request('/journey-services/catalog?line=service&limit=50'+(cursor?'&cursor='+encodeURIComponent(cursor):''));rows.push(...response.items);cursor=response.next_cursor}while(cursor);
 return rows.map(row=>{const s=row.service||row,p=catalogue.projects.find(v=>v.id===s.service_type)||catalogue.projects.find(v=>v.id==='project');
 return decorate({id:s.reference.id,title:s.title,type:s.service_type||'project',group:p.group,image:p.image,provider:s.supplier?.name||s.provider_name||'合作服务方',area:s.destination||'',city:s.destination||'',place:s.destination||'',summary:s.summary||'',price:s.availability?.reference_price_cents==null?null:s.availability.reference_price_cents/100,unit:'项'},false);});
}
async function records(area){
 const groups=await Promise.all((area==='tour'?['/me/tour-bookings','/me/tour-orders']:['/me/service-demands','/me/trip-requests','/me/service-bookings']).map(url=>api.request(url)));
 return groups.flatMap((r,i)=>(r.items||[]).map(x=>({...x,kind:area==='tour'?(i?'order':'booking'):['demand','custom','serviceBooking'][i],group:catalogue.projects.find(p=>p.id===x.service_type)?.group||(i===1?'custom':''),area:x.destination||x.place||'',title:x.title||x.snapshot?.product?.title||x.description||(i===1?x.destination+' · 行程 DIY':'在地服务需求'),stage:x.status,stageText:status[x.status]||x.status})));
}
function previewQuote(record,offer){
 const values=record.values||{},people=Number(values.people)||1;
 const span=values.date&&values.end?Math.max(1,Math.round((Date.parse(values.end)-Date.parse(values.date))/86400000)):1;
 const count=offer.type==='stay'?(values.rooms||1)*span:offer.unit==='人'?people:1;
 const lines=[{title:offer.type==='custom'?'路线设计':offer.title,quantity:count,unit:offer.unit||'份',price:offer.price||0}];
 const stops=[];
 if(offer.type==='custom'){
  for(const type of values.extras||[]){const service=catalogue.services.find(o=>o.type===type&&o.area===(values.arrival||values.origin))||catalogue.services.find(o=>o.type===type);if(!service)continue;
   const quantity=type==='stay'?Math.ceil(people/2)*span:service.unit==='人'?people:Math.max(1,Math.ceil(people/(service.capacity||1)));
   lines.push({title:service.title,quantity,unit:service.unit,price:service.price});stops.push(service.title);
  }
 }
 const days=offer.type==='custom'?Array.from({length:Math.min(60,offer.id==='custom-day'?1:span+1)},(_,i)=>({number:i+1,title:i===0?(values.arrival||values.origin||offer.area)+'集合':i===span?'返程与自由安排':'当地自由安排',items:[]})):[];
 stops.forEach((name,i)=>days[Math.floor(i*days.length/stops.length)].items.push(name));
 return {lines:lines.map(l=>({...l,total:l.quantity*l.price})),total:lines.reduce((a,l)=>a+l.quantity*l.price,0),days};
}
function projectPlan(owner,area,o,id){
 const plans=library.list(owner), existing=plans.find(p=>p.id===id);
 const ref='market-'+area+'-'+o.id,kind=area==='tour'?'route':'service';
 if(existing?.itinerary.entries.some(e=>e.refId===ref))return existing;
 const addition=area==='tour'?{id:ref,title:o.title,provider:o.provider,place:o.place,stops:(o.days||[]).map(d=>d.place),segments:(o.days||[]).map(d=>({where:d.place,when:d.title,note:d.note}))}:{id:ref,title:o.title,provider:o.provider,place:o.place,duration:o.duration||'',includes:o.includes||''};
 const key=area==='tour'?'routes':'services',days=existing?.itinerary.days?.length?existing.itinerary.days:[{id:'day1',title:'第一天'}];
 const entry={id:ref,dayId:days[0].id,kind,refId:ref,title:o.title,time:'',place:o.place||o.area||'',note:o.summary||''};
 if(existing)return library.save(owner,{...existing,[key]:[...(existing[key]||[]),addition],itinerary:{days,entries:[...existing.itinerary.entries,entry]}});
 const plan={title:o.area+'行程',destinations:[o.area],routes:[],services:[],[key]:[addition],itinerary:{days,entries:[entry]}};
 return library.copy({key:'market-plan/'+area+'/'+o.id,book:{plan}},owner);
}
module.exports={catalogue,art,pair,pairs,scope,saved,store,edition,iso,shortDate,status,demo,liveTour,live,records,previewQuote,projectPlan};


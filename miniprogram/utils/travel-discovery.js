/* Shared by the native WeChat page and the staged Android client. */
const TravelDiscovery = (() => {
  const geography = {
    '大理周边':['大理','喜洲','洱海','沙溪','剑川','双廊','苍山'],
    '丽江周边':['丽江','玉龙雪山','蓝月谷','玉湖村','白水河','束河','白沙'],
    '迪庆周边':['迪庆','香格里拉','德钦','梅里雪山'],
    '昆明周边':['昆明','滇池','石林'], '滇南':['西双版纳','景洪','普洱','建水','元阳']
  };
  const periods=[['all','不限时长'],['hours','2小时以内'],['half','半日'],['1','一日'],['2','两天'],['3','三天'],['4-6','4–6天'],['7+','7天以上']];
  const fresh = () => ({include:[],exclude:[],period:'all',date:'',people:0,theme:'',maxPrice:'',sort:'editorial'});
  function places(row) {
    const days=row.itinerary||row.days||[];
    const declared=[row.destination,row.area,...(row.destinations||[]),...days.map(d=>Array.isArray(d)?d[1]:d.destination||d.place)].filter(Boolean);
    const other=[row.place,row.meeting_point,...days.flatMap(d=>(d.stops||[]).map(s=>s.place||s.name||s.title)),...(row.times||[]).map(p=>p[1])].filter(Boolean);
    const text=[...declared,...other].join(' · ');
    const tags=Object.values(geography).flat().filter(name=>text.includes(name));
    for(const part of declared.flatMap(d=>String(d).split(/[、，,；;·→/／｜|—]+/))){
      const name=part.trim();
      if(name&&name.length<=30&&!tags.some(t=>name.includes(t))&&!tags.includes(name))tags.push(name);
    }
    return tags;
  }
  function regions(rows) {
    const tags=[...new Set(rows.flatMap(places))],groups=[];
    for (const [name,names] of Object.entries(geography)){
      const values=names.filter(t=>tags.includes(t));
      if(values.length)groups.push({name,values});
    }
    const known=Object.values(geography).flat(),other=tags.filter(t=>!known.includes(t));
    if(other.length)groups.push({name:'其他地区',values:other});
    return groups;
  }
  function dayCount(o) {return Math.max(o.days?.length||o.itinerary?.length||0,Number(String(o.length||'').match(/(\d+)\s*[日天]/)?.[1]||1))}
  function periodOf(o){
    if(o.durationKnown===false)return 'unknown';
    const days=dayCount(o);if(days>1)return days>=7?'7+':days>=4?'4-6':String(days);
    if(/半[日天]/.test(o.length||''))return 'half';
    if(/(?:\d+(?:\.\d+)?)\s*小时/.test(o.length||''))return parseFloat(o.length)<=2?'hours':'half';
    return '1';
  }
  function slotMatch(d,f) {
    const remaining=d.remaining??d.available_seats;
    const price=d.unit??d.amount??(d.price_cents!=null?d.price_cents/100:null);
    return (remaining==null||remaining>0)&&(!f.date||(d.date||d.start_date)===f.date)&&(!f.people||(remaining!=null&&remaining>=f.people))&&(f.maxPrice===''||f.maxPrice==null||price!=null&&price<=Number(f.maxPrice));
  }
  function matches(row,f,slots=row.departures||[]) {
    const tags=places(row);
    const group=f.region&&regions([row]).find(r=>r.name===f.region);
    return (!f.region||Boolean(group))&&f.include.every(p=>tags.includes(p))&&!f.exclude.some(p=>tags.includes(p))&&
      (!f.theme||f.theme===(row.kind||row.theme||'综合线路'))&&
      (f.period==='all'||periodOf(row)===f.period)&&(!(f.date||f.people||f.maxPrice!=='')||slots.some(slot=>slotMatch(slot,f)));
  }
  function sorted(rows,f,calendar){
    if(f.sort!=='price'&&f.sort!=='soon')return rows;
    const key=row=>{const ds=calendar(row).filter(d=>slotMatch(d,f));return Math.min(Infinity,...ds.map(d=>f.sort==='price'?Number(d.unit??d.amount??d.price_cents/100):Date.parse(d.date||d.start_date)))};
    return rows.slice().sort((a,b)=>key(a)-key(b));
  }
  function setPlace(f,place,mode){
    return {...f,include:f.include.filter(x=>x!==place).concat(mode==='include'?[place]:[]),exclude:f.exclude.filter(x=>x!==place).concat(mode==='exclude'?[place]:[])};
  }
  function splitPlaces(text){return [...new Set(String(text||'').split(/[、，,；;→\n]+/).map(s=>s.trim()).filter(Boolean))]}
  function tripPayload(v) {
    const dest=splitPlaces(v.stops||v.specific);
    return {destination:[...new Set([v.arrival,...dest].filter(Boolean))].join('、'),start_date:v.date,end_date:v.end||v.date,
      details:{source:'custom_itinerary',origin:v.origin,arrival:v.arrival,destinations:dest,adults:Number(v.people),children:0,
        ...(v.budget!==''&&v.budget!=null?{budget_max:Math.round(Number(v.budget)*100)}:{}),transport:v.retained||v.extra||'',
        interests:v.extras||v.details||[],notes:[v.description||v.notes,v.advice&&'游心建议：'+v.advice].filter(Boolean).join('\n'),wishes:v.requirements||v.wishes||'',transport_advice_only:true}};
  }
  const aiContext=v=>({question:'请帮我梳理城际交通和在地行程的衔接，保留已订安排。'+((v.extra||v.retained)?'已订：'+(v.extra||v.retained):''),origin:v.origin,arrival:v.arrival,destinations:splitPlaces(v.stops||v.specific),startDate:v.date,endDate:v.end||v.date,people:Number(v.people)});
  // Go directly to the part of the catalogue that still requires a decision.
  function projectEntry(offers,preferred=[],hasPreference=false){
    const cities=[...new Set(offers.map(o=>o.city).filter(Boolean))];
    const matches=cities.filter(id=>preferred.includes(id));
    const city=matches.length===1?matches[0]:!hasPreference&&cities.length===1?cities[0]:'';
    const options=city?offers.filter(o=>o.city===city):[];
    return {city,offer:options.length===1?options[0]:null};
  }
  function sampleTour(){
    return {id:'three-stops-yunnan',title:'从洱海慢走到雪山',area:'大理、丽江',trip:'dianxi',place:'喜洲古镇',kind:'山水慢行',length:'3天2夜',
      image:'tour-poster-xizhou',poster:'tour-poster-xizhou',posterName:'洱海与雪山',yuan:1280,price:1280,provider:'苍洱慢行旅行社',
      summary:'在喜洲湖边留宿，第二天穿过沙溪街市，第三天从玉湖村望雪山。',minimum:1,
      days:[['听洱海的风','大理 · 喜洲 · 洱海','从喜洲村口步行至湖岸，傍晚记下渔船收网的声音。'],['沙溪的午后','剑川 · 沙溪','把午后留给寺登街和玉津桥，傍晚抵达丽江。'],['看山再返程','丽江 · 玉湖村','在山脚散步，午后送至丽江城区。']],
      times:[['09:00','喜洲集市集合']],supplier:{name:'苍洱慢行旅行社',includes:'当地带队、两晚住宿与沿途接驳',extra:'城际往返车票、机票及正餐',prep:'请带便于步行的鞋。',policyHours:48,lateRate:.8}};
  }
  return {projectEntry,sampleTour,fresh,places,regions,periods,periodOf,slotMatch,matches,sorted,setPlace,splitPlaces,tripPayload,aiContext};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=TravelDiscovery;

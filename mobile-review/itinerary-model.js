/* The mobile workspace, lightweight reader and HTTP boundary share the same schedule contract. */
(function(){
  'use strict';
  const fail=message=>{throw new TypeError(message)};
  const text=(value,limit,label)=>{
    if(typeof value!=='string'||value.length>limit)fail(label+'格式有误');
    return value.trim();
  };
  const id=(value,label)=>{
    if(typeof value!=='string'||!/^[\w-]{1,160}$/.test(value))fail(label+'编号无效');
    return value;
  };
  const timePattern=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
  const owns=(value,key)=>Object.prototype.hasOwnProperty.call(value,key);
  function stateFields(entry,result,plan,days){
    // Optional on the stored v1 shape. ItineraryState provides the complete
    // derived view without rewriting legacy data merely because it was read.
    if(owns(entry,'node_type')){
      if(!['hard_anchor','flex_pool'].includes(entry.node_type))fail('安排的硬锚点或弹性池类型无效');
      result.node_type=entry.node_type;
    }
    if(owns(entry,'exact_time')){
      if(entry.exact_time!==null&&(typeof entry.exact_time!=='string'||!timePattern.test(entry.exact_time)))fail('固定时间应为有效的 24 小时时间');
      result.exact_time=entry.exact_time;
    }
    if(result.node_type==='hard_anchor'){
      if(!timePattern.test(result.exact_time||''))fail('硬锚点需要填写固定时间');
      if(result.time&&result.time!==result.exact_time)fail('固定时间与原时间不一致');
      result.time=result.exact_time;
    }else if(result.node_type==='flex_pool'&&(result.time||result.exact_time!=null))fail('弹性池不能包含固定时间，请先清空时间');
    if(owns(entry,'fuzzy_slot')){
      if(!['morning','afternoon','evening','anytime'].includes(entry.fuzzy_slot))fail('弹性时段无效');
      result.fuzzy_slot=entry.fuzzy_slot;
    }
    if(owns(entry,'status')){
      if(!['pending','done','skipped'].includes(entry.status))fail('安排状态无效');
      result.status=entry.status;
    }
    if(owns(entry,'postponed_from_day')){
      if(entry.postponed_from_day!==null&&(!Number.isSafeInteger(entry.postponed_from_day)||entry.postponed_from_day<1||entry.postponed_from_day>3660))fail('原行程日无效');
      result.postponed_from_day=entry.postponed_from_day;
    }
    if(owns(entry,'updated_at')){
      if(!Number.isSafeInteger(entry.updated_at)||entry.updated_at<0)fail('安排更新时间无效');
      result.updated_at=entry.updated_at;
    }
    for(const key of ['location_name','address'])if(owns(entry,key))result[key]=text(entry[key],1000,key==='address'?'地址':'地点名称');
    if(owns(entry,'trip_id')){
      if(entry.trip_id!=='')id(entry.trip_id,'所属行程');
      result.trip_id=plan.id?id(plan.id,'所属行程'):entry.trip_id;
    }
    if(owns(entry,'day_index')){
      if(!Number.isSafeInteger(entry.day_index)||entry.day_index<0||entry.day_index>3660)fail('安排日序无效');
      result.day_index=result.dayId?days.findIndex(day=>day.id===result.dayId)+1:0;
    }
    return result;
  }
  const clipped=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
  const newId=()=>globalThis.crypto?.randomUUID?.()||'item-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
  function dateFor(startDate,index){
    if(!/^\d{4}-\d\d-\d\d$/.test(startDate)||!Number.isSafeInteger(index)||index<0)return '';
    const date=new Date(startDate+'T12:00:00Z');
    if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==startDate)return '';
    date.setUTCDate(date.getUTCDate()+index);
    return Number.isFinite(+date)&&date.getUTCFullYear()<=9999?date.toISOString().slice(0,10):'';
  }
  function validate(value,plan){
    if(!value||!Array.isArray(value.days)||value.days.length>3660||!Array.isArray(value.entries)||value.entries.length>30000)fail('行程安排格式或大小有误');
    const ids=new Set(),dayIds=new Set();
    const sources={route:new Set((plan.routes||[]).map(r=>r.id)),service:new Set((plan.services||[]).map(s=>s.id))};
    const days=value.days.map(d=>{
      const key=id(d?.id,'行程日');if(dayIds.has(key))fail('行程日编号重复');dayIds.add(key);
      return {id:key,title:text(d.title??'',200,'当天标题')};
    });
    const entries=value.entries.map(e=>{
      const key=id(e?.id,'行程项目');if(ids.has(key))fail('行程项目编号重复');ids.add(key);
      const dayId=e.dayId??'',kind=e.kind,refId=e.refId??'';
      if(dayId!==''&&!dayIds.has(dayId))fail('找不到这项安排对应的行程日');
      if(!['route','service','activity'].includes(kind))fail('行程安排类型无效');
      if(kind==='activity'?refId!=='':!sources[kind].has(refId))fail('关联的路线或服务不存在');
      const title=text(e.title,1000,'项目名称'),time=text(e.time??'',5,'时间');
      if(!title||time&&!timePattern.test(time))fail('请填写项目名称和有效时间');
      const leg=e.leg==null||e.leg===''?'':e.leg;
      if(!['','plan','departure','return'].includes(leg))fail('行程安排的出发或返程标记无效');
      if(kind==='service'&&(leg==='departure'||leg==='return'))fail('付费服务不能当作免费行程的出发或返程');
      return stateFields(e,{id:key,dayId,kind,refId,title,time,place:text(e.place??'',1000,'地点'),note:text(e.note??'',2000,'安排说明'),leg:kind==='service'?'':leg},plan,days);
    });
    return {days,entries};
  }
  function fromSource(kind,source){
    const refId=id(source.id,'来源'),name=clipped(source.title,1000);
    const base={dayId:'',kind,refId,title:name,place:clipped(source.place,1000),time:'',note:''};
    if(kind==='service')return [{...base,id:'service-'+refId}];
    const stops=Array.isArray(source.stops)?source.stops:[];
    const segments=source.segments?.length?source.segments:stops.map(where=>({where}));
    if(!segments.length)return [{...base,id:'route-'+refId+'-0'}];
    return segments.map((segment,i)=>{
      const when=clipped(segment.when,500),where=clipped(segment.where,1000);
      const time=timePattern.test(when)?when:'';
      const title=where||(!time&&when)||name;
      const note=[!time&&when&&when!==title?when:'',clipped(segment.note,2000)].filter(Boolean).join('\n');
      return {...base,id:'route-'+refId+'-'+i,time,title,place:where||base.place,note:note.slice(0,2000)};
    });
  }
  function read(plan){
    if(plan.itinerary!=null)return validate(plan.itinerary,plan);
    return {days:[{id:'day-1',title:''}],entries:[
      ...(plan.routes||[]).flatMap(item=>fromSource('route',item)),
      ...(plan.services||[]).flatMap(item=>fromSource('service',item))
    ]};
  }
  const model={read,validate,fromSource,dateFor,newId};
  if(typeof module!=='undefined'&&module.exports)module.exports=model;
  else globalThis.ItineraryModel=model;
})();

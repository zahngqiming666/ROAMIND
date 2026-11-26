import {normalizeMomentTime} from '../web/journey-model.js';

export const JOURNEY_PLAN_LIMITS=Object.freeze({max_days:3652059,max_stops:120,max_refs_per_stop:5,max_refs:300,max_interests:20,max_people:100,max_budget_cents:1000000000,max_bytes:48*1024});
const rootKeys=['title','destination','start_date','end_date','timezone','duration_days','budget_cents','party','interests','pace','stops'];

function object(value,keys,label){
 if(!value||typeof value!=='object'||Array.isArray(value)||![null,Object.prototype].includes(Object.getPrototypeOf(value)))throw new TypeError(label+'须为普通对象');
 for(const key of Reflect.ownKeys(value))if(typeof key!=='string'||!keys.includes(key))throw new TypeError(label+'包含不支持的字段：'+String(key));
 return value;
}
function text(value,label,max,{empty=false}={}){
 if(typeof value!=='string')throw new TypeError(label+'须为文字');const result=value.trim();
 if(result.length>max||(!empty&&!result))throw new RangeError(label+`须为${empty?'0':'1'}至${max}个字符`);return result;
}
function integer(value,label,min,max){if(!Number.isSafeInteger(value)||value<min||value>max)throw new RangeError(label+`须为${min}至${max}之间的整数`);return value;}
function list(value,label,max){if(!Array.isArray(value))throw new TypeError(label+'须为列表');if(value.length>max)throw new RangeError(label+`最多${max}项`);for(let i=0;i<value.length;i++)if(!Object.hasOwn(value,i))throw new TypeError(label+'不能含空缺条目');return value;}
function calendar(value){if(value==null||value==='')return null;return normalizeMomentTime({local_date:value,time_precision:'day'}).local_date;}
function place(value){
 if(value==null)return null;object(value,['name','region','country'],'计划地点');const result={name:text(value.name,'地点名称',160)};
 for(const key of ['region','country'])if(value[key]!==undefined)result[key]=text(value[key],key==='region'?'地区':'国家',100,{empty:true});
 return result;
}

// A plan is explicitly authored structure, never a projection of actual Moments.
// Database ownership, resource verification and copy consent belong to the routes.
export function normalizeJourneyPlan(input={}){
 object(input,rootKeys,'旅行计划');const limits=JOURNEY_PLAN_LIMITS;
 const timezone=input.timezone===undefined?'Asia/Shanghai':input.timezone;
 if(typeof timezone!=='string'||!timezone)throw new TypeError('计划需要有效的 IANA 时区');
 const normalizedZone=normalizeMomentTime({timezone,time_precision:'unknown'}).timezone;
 const start_date=calendar(input.start_date),end_date=calendar(input.end_date),duration_days=integer(input.duration_days===undefined?1:input.duration_days,'计划天数',1,limits.max_days);
 if(Boolean(start_date)!==Boolean(end_date))throw new RangeError('计划出发与结束日期需要一起填写，或都暂不确定');
 if(start_date){const span=(Date.parse(end_date+'T00:00:00Z')-Date.parse(start_date+'T00:00:00Z'))/86400000+1;if(span!==duration_days)throw new RangeError('计划日期范围与计划天数不一致');}
 const partyInput=input.party===undefined?{}:object(input.party,['adults','children','seniors'],'同行人数结构');
 const party={adults:integer(partyInput.adults===undefined?1:partyInput.adults,'成人人数',1,limits.max_people),children:integer(partyInput.children===undefined?0:partyInput.children,'儿童人数',0,limits.max_people),seniors:integer(partyInput.seniors===undefined?0:partyInput.seniors,'老人人数',0,limits.max_people)};
 if(party.adults+party.children+party.seniors>limits.max_people)throw new RangeError('同行总人数不能超过100人');
 const pace=input.pace===undefined?'balanced':input.pace;if(!['slow','balanced','full'].includes(pace))throw new RangeError('请选择缓慢、均衡或充实的计划节奏');
 const keys=new Set();let referenceCount=0;
 const stops=list(input.stops===undefined?[]:input.stops,'计划地点',limits.max_stops).map(value=>{
  object(value,['key','day','title','note','place','service_refs'],'计划条目');const key=text(value.key,'计划条目标识',80);if(keys.has(key))throw new RangeError('计划条目标识不能重复');keys.add(key);
  const references=new Set(),service_refs=list(value.service_refs===undefined?[]:value.service_refs,'条目的服务引用',limits.max_refs_per_stop).map(reference=>{
   object(reference,['kind','id'],'计划服务引用');if(!['sku','tour_product'].includes(reference.kind))throw new RangeError('计划只能引用公开服务或跟团产品');const id=text(reference.id,'服务编号',100),signature=reference.kind+':'+id;
   if(references.has(signature))throw new RangeError('同一计划条目不能重复引用同一服务');references.add(signature);referenceCount++;return {kind:reference.kind,id};
  });
  return {key,day:integer(value.day,'条目的计划日',1,duration_days),title:text(value.title,'计划条目标题',160),note:text(value.note===undefined?'':value.note,'计划说明',500,{empty:true}),place:place(value.place),service_refs};
 });
 if(referenceCount>limits.max_refs)throw new RangeError('一份计划最多包含300个服务引用');
 const result={title:text(input.title===undefined?'':input.title,'计划标题',160,{empty:true}),destination:input.destination==null||input.destination===''?null:text(input.destination,'计划目的地',200),start_date,end_date,timezone:normalizedZone,duration_days,budget_cents:input.budget_cents==null?null:integer(input.budget_cents,'计划预算（分）',0,limits.max_budget_cents),party,interests:list(input.interests===undefined?[]:input.interests,'旅行兴趣',limits.max_interests).map(value=>text(value,'旅行兴趣',80)),pace,stops};
 if(new TextEncoder().encode(JSON.stringify(result)).byteLength>limits.max_bytes)throw new RangeError('计划内容过长，请将公开计划说明缩短到48KiB以内');
 return result;
}

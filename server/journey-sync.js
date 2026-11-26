import {fail,str} from './core.js';
import {fields} from './journey-core.js';
import {installJourneyRoutes} from './journeys.js';

// Capture the existing mutation handlers, including their replay ACLs. The sync
// envelope uses the same Context and outer transaction; it never makes nested
// HTTP requests, commits twice, or maintains another set of ownership rules.
const actionRoutes=new Map([
 ['POST /journeys','journey.create'],
 ['PATCH /journeys/:id','journey.update'],
 ['DELETE /journeys/:id','journey.delete'],
 ['POST /journeys/:id/moments','moment.create'],
 ['PATCH /moments/:id','moment.update'],
 ['DELETE /moments/:id','moment.delete'],
]);
const operations=new Map();
installJourneyRoutes((method,path,contract,description,handler,options={})=>{
 const action=actionRoutes.get(method+' '+path);if(action)operations.set(action,{handler,reauthorizeReplay:options.reauthorizeReplay});
});

function operation(c,body){
 const op_id=str(body.op_id,'同步操作标识',150);
 if(op_id!==body.op_id||c.request.headers.get('idempotency-key')!==op_id)fail(422,'SYNC_OP_ID','Idempotency-Key 必须与稳定的 op_id 完全一致');
 if(typeof body.action!=='string'||!operations.has(body.action))fail(422,'SYNC_ACTION','不支持此同步操作');
 if(!body.payload||typeof body.payload!=='object'||Array.isArray(body.payload))fail(422,'SYNC_PAYLOAD','同步内容必须是对象');
 const create=body.action.endsWith('.create'),momentCreate=body.action==='moment.create';
 fields(body,'op_id action payload'+(momentCreate?' journey_id':create?'':' entity_id'));
 if(create)str(body.payload.client_id,'稳定的本机记录标识',150);
 const params=create?(momentCreate?{id:str(body.journey_id,'已同步的旅程编号',100)}:{}):{id:str(body.entity_id,'已同步的记录编号',100)};
 return {op_id,payload:body.payload,params,...operations.get(body.action)};
}

export function installJourneySyncRoutes(add){
 add('POST','/journeys/sync','op_id!:string action!:string entity_id:string journey_id:string payload!:object','单条离线操作同步：复用原Journey/Moment验证、版本、墓碑与权限。Idempotency-Key等于op_id；创建必须有稳定client_id。409由客户端保留副本并读取当前云端，不能自动覆盖。',async(c,body)=>{
  const current=operation(c,body),result=await current.handler(c,current.payload,current.params);
  return {...result,op_id:current.op_id,status:'applied'};
 },{reauthorizeReplay:async(c,body,params,response)=>{
  const current=operation(c,body);await current.reauthorizeReplay(c,current.payload,current.params,response);
 }});
}

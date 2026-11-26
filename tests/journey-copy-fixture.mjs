import {serviceFixture} from './service-fixture.mjs';
export const planBody=(overrides={})=>({title:'可以重新安排的下一程',destination:'大理',start_date:null,end_date:null,timezone:'Asia/Shanghai',duration_days:100,budget_cents:250000,party:{adults:2,children:1,seniors:0},interests:['古城','山水'],pace:'slow',stops:[{key:'PRIVATE_STOP_KEY',day:100,title:'最后一日的计划',note:'计划停留，不代表经历',place:{name:'古城',region:'云南'},service_refs:[]}],...overrides});
export async function copyFixture(options={}){
 const f=await serviceFixture({providers:0,...options});
 f.journey=async(persona='customer')=>(await f.call('/journeys','POST',{title:'PRIVATE_SOURCE_JOURNEY'},persona)).item;
 f.save=async(j,plan=planBody(),version=0,persona='customer')=>(await f.call('/journeys/'+j.id+'/plan','PUT',{version,plan},persona)).item;
 f.publish=async(j,{scope='link',persona='customer',planOnly=false}={})=>{
  let draft;if(planOnly)draft=(await f.call('/journeys/'+j.id+'/plan/shares','POST',{title:'明确选择的计划分享',scope},persona)).item;
  else{const m=(await f.call('/journeys/'+j.id+'/moments','POST',{text:'PRIVATE_MOMENT_CANARY',emotion:'PRIVATE_EMOTION_CANARY',companions:['PRIVATE_PERSON_CANARY']},persona)).item;draft=(await f.call('/journeys/'+j.id+'/shares','POST',{title:'获准复用的计划',scope,selection:[{moment_id:m.id,version:m.version,public_caption:'明确选择的公开一句话'}],settings:{confirm_public_caption:true}},persona)).item;}
  const preview=await f.call('/journey-shares/'+draft.id+'/preview','POST',{version:draft.version},persona);return f.call('/journey-shares/'+draft.id+'/publish','POST',{version:preview.item.version,preview_hash:preview.preview_hash},persona);
 };
 f.authorize=async(share,plan,{persona='customer',selection={include:['title','destination','budget_cents','party','interests','pace'],stop_keys:plan.plan.stops.map(x=>x.key)}}={})=>{
  const preview=await f.call('/journey-shares/'+share.item.id+'/copy-template/preview','POST',{plan_version:plan.version,selection},persona);return f.call('/journey-shares/'+share.item.id+'/copy-template/allow','POST',{template_id:preview.item.id,version:preview.item.version,preview_hash:preview.preview_hash,confirm_public_plan:true},persona);
 };
 f.prepare=async(share,allowed,{persona='outsider',plan}={})=>f.call('/journey-copies/preview','POST',{token:share.token,template_version:allowed.view.template_version,...(plan?{plan}:{})},persona);
 f.copy=async(share,allowed,client_id='copy-operation-1',options={})=>{const preview=await f.prepare(share,allowed,options);return f.call('/journey-copies/confirm','POST',{preview_id:preview.preview_id,preview_hash:preview.preview_hash,client_id},options.persona||'outsider');};
 return f;
}

import {fail,now,str} from './core.js';
import {fields,version,momentAccess,momentView,journeyAccess,guardJourneyAccess,ensureDay} from './journey-core.js';

export function installJourneyMoveRoutes(add){
 add('POST','/moments/:id/move','version!:integer journey_id!:string','作者把已保存片刻归入本人或可编辑旅程；不改原文时间原件，移入后仅自己可见，并撤回旧分享与授权。',async(c,b,p)=>{
  fields(b,'version journey_id');
  const prior=await momentAccess(c,p.id,{write:true});version(prior,b);
  const target=await journeyAccess(c,str(b.journey_id,'目标旅程',100),{write:true});guardJourneyAccess(c,target);
  let day=await ensureDay(c,target.row,prior.local_date,prior.timezone);
  if(day?.deleted_at)day=c.update('journey_days',day,{deleted_at:null,visibility:'private'});
  const row=c.update('moments',prior,{journey_id:target.row.id,day_id:day?.id||null,visibility:'private'}),at=now();
  // Version-limited author permission must never revive if the record is moved back.
  c.add("UPDATE journey_share_grants SET status='revoked',revoked_at=?,updated_at=?,version=version+1 WHERE moment_id=? AND author_id=? AND status='active'",at,at,row.id,c.user.id);
  // Own published snapshots do not normally follow Moment edits. A container move
  // is an explicit scope change, so withdraw every snapshot containing this record.
  c.add("UPDATE journey_shares SET status='revoked',revoked_at=?,updated_at=?,version=version+1 WHERE status IN ('draft','published','removed') AND EXISTS(SELECT 1 FROM json_each(journey_shares.selection) selected WHERE json_extract(selected.value,'$.moment_id')=?)",at,at,row.id);
  c.add('UPDATE journey_links SET journey_id=?,updated_at=?,version=version+1 WHERE moment_id=? AND customer_id=? AND deleted_at IS NULL',target.row.id,at,row.id,c.user.id);
  c.insert('moment_revisions',{moment_id:row.id,author_id:c.user.id,revision_number:row.version,text:row.text,snapshot:JSON.stringify(momentView(row,c.user.id)),kind:'moved'});
  c.audit('moment.moved','moment',row.id,prior.journey_id,target.row.id);
  return {item:momentView(row,c.user.id),previous_journey_id:prior.journey_id,sharing_withdrawn:true,notice:'已加入这段旅程，仅自己可见。原分享及作者授权已撤回，下载副本无法收回。'};
 },{reauthorizeReplay:async(c,b,p,response)=>{
  const row=await momentAccess(c,p.id,{write:true});await journeyAccess(c,b.journey_id,{write:true});
  if(row.version!==response.item?.version||row.journey_id!==b.journey_id||row.visibility!=='private')fail(409,'MOMENT_MOVED','片刻已再次变化，请重新读取');
 }});
}

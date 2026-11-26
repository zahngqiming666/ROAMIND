import {installAccountDeletionRoutes} from './account-deletion.js';
import {fail,now,str} from './core.js';
import {activeParticipantSql,fields,version,journeyAccess,guardJourneyAccess,journeyView,momentView,pageParams,cursorWhere,paged} from './journey-core.js';
import {attachJourneyGallery} from './journey-gallery.js';
import {installJourneyOrderRoutes} from './journey-orders.js';

// These projections never grant access: they are filtered through the same
// live participant predicate used for the original private Journey archive.
export const captureScopeSql=`moments.deleted_at IS NULL AND ${activeParticipantSql('moments.journey_id','moments.author_id')}`;
const knownLocationSql="json_valid(place) AND (trim(COALESCE(json_extract(place,'$.province'),''))<>'' OR trim(COALESCE(json_extract(place,'$.province_code'),''))<>'' OR trim(COALESCE(json_extract(place,'$.city'),''))<>'' OR trim(COALESCE(json_extract(place,'$.city_code'),''))<>'')";
const treasureScope=`t.customer_id=? AND t.deleted_at IS NULL AND ${activeParticipantSql('t.journey_id','t.customer_id')}`;
function treasureView(row,journey){return {id:row.id,journey_id:row.journey_id,version:row.version,created_at:row.created_at,updated_at:row.updated_at,...(journey?{journey}:{})};}
async function ownedTreasure(c,id){const row=await c.one('SELECT * FROM journey_treasures WHERE id=? AND customer_id=?',id,c.user.id);if(!row)fail(404,'NOT_FOUND','珍藏不存在');return row;}

export function installJourneyProfileRoutes(add){
 installJourneyOrderRoutes(add);
 installAccountDeletionRoutes(add);
 add('GET','/journey-capture-context','','仅本人的最近已知行政区与前24条待补地点记录，均排除已删除或撤权旅程。最近按保存顺序，不改写记录的发生时间。',async c=>{
  const last=await c.one(`SELECT * FROM moments WHERE author_id=? AND ${captureScopeSql} AND location_pending=0 AND ${knownLocationSql} ORDER BY created_at DESC,id DESC LIMIT 1`,c.user.id);
  const pending=await c.all(`SELECT * FROM moments WHERE author_id=? AND ${captureScopeSql} AND location_pending=1 ORDER BY created_at DESC,id DESC LIMIT 24`,c.user.id);
  const count=await c.one(`SELECT count(*) n FROM moments WHERE author_id=? AND ${captureScopeSql} AND location_pending=1`,c.user.id);
  const view=last?momentView(last,c.user.id):null;
  return {last_location:view?{place:view.place,journey_id:view.journey_id,moment_id:view.id,recorded_at:view.created_at}:null,pending_count:count.n,pending:pending.map(row=>momentView(row,c.user.id))};
 });
 add('GET','/journey-profile','','当前可访问的真实旅程数和本人私密珍藏数；不包含订单、社交关注或虚构数字。',async c=>{
  const journeys=await c.one(`SELECT count(*) n FROM journeys j JOIN customers viewer ON viewer.id=? WHERE ${activeParticipantSql('j.id','viewer.id')}`,c.user.id);
  const treasures=await c.one(`SELECT count(*) n FROM journey_treasures t WHERE ${treasureScope}`,c.user.id);
  return {journey_count:journeys.n,treasure_count:treasures.n};
 });
 add('GET','/journey-treasures','','本人私密收藏的仍可访问Journey，cursor/limit分页；封面按当前Moment和媒体权限投影。',async c=>{
  const {limit,cursor}=pageParams(c),next=cursorWhere(cursor);
  // Apply the cursor in a subquery to keep existing cursor column identifiers
  // unambiguous; count always refers to the entire currently accessible set.
  const rows=await c.all(`SELECT * FROM (SELECT t.* FROM journey_treasures t WHERE ${treasureScope}) WHERE 1=1${next.sql} ORDER BY created_at DESC,id DESC LIMIT ?`,c.user.id,...next.args,limit+1);
  const total=await c.one(`SELECT count(*) n FROM journey_treasures t WHERE ${treasureScope}`,c.user.id);
  const result=paged(rows,limit),journeys=[];
  for(const row of result.items){const access=await journeyAccess(c,row.journey_id);journeys.push(journeyView({...access.row,role:access.role},c.user.id));}
  const enriched=await attachJourneyGallery(c,journeys);
  return {...result,items:result.items.map((row,index)=>treasureView(row,enriched[index])),total:total.n};
 });
 add('POST','/journey-treasures','journey_id!:string','私密收藏当前可访问Journey，相同本人/旅程幂等；不修改旅程、订单或公开范围。',async(c,b)=>{
  fields(b,'journey_id');const id=str(b.journey_id,'旅程编号',100),access=await journeyAccess(c,id);guardJourneyAccess(c,access);
  const prior=await c.one('SELECT * FROM journey_treasures WHERE customer_id=? AND journey_id=?',c.user.id,id);
  if(prior&&!prior.deleted_at)return {item:treasureView(prior),already_exists:true};
  const row=prior?c.update('journey_treasures',prior,{deleted_at:null}):c.insert('journey_treasures',{customer_id:c.user.id,journey_id:id,deleted_at:null});
  c.audit('journey_treasure.saved','journey_treasure',row.id);return {item:treasureView(row),already_exists:false};
 },{reauthorizeReplay:async(c,b,p,response)=>{const row=await ownedTreasure(c,response.item.id);if(row.deleted_at||row.version!==response.item.version)fail(409,'VERSION_CONFLICT','珍藏已更新，请刷新');await journeyAccess(c,row.journey_id);}});
 add('DELETE','/journey-treasures/:id','version!:integer','仅本人按版本移除自己的珍藏引用；旅程失效后仍可清理引用，不删除旅程或Moment。',async(c,b,p)=>{
  fields(b,'version');const row=await ownedTreasure(c,p.id);version(row,b);if(row.deleted_at)fail(404,'NOT_FOUND','珍藏不存在');
  c.update('journey_treasures',row,{deleted_at:now()});c.audit('journey_treasure.deleted','journey_treasure',row.id);return {deleted:true,id:row.id};
 },{reauthorizeReplay:async(c,b,p)=>{const row=await ownedTreasure(c,p.id);if(!row.deleted_at||row.version!==b.version+1)fail(409,'VERSION_CONFLICT','珍藏已更新，请刷新');}});
}

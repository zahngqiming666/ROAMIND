import {fail,str} from './core.js';
import {activeParticipantSql,fields,guardJourneyAccess,journeyAccess,momentAccess,sharedMomentSql,version} from './journey-core.js';

function denied(){fail(404,'FOLIO_NOT_FOUND','没有这本手账的访问权限');}
async function permissions(c,journeyId,owner) {
 const access=await journeyAccess(c,journeyId);if(c.request.method!=='GET')guardJourneyAccess(c,access);
 if(owner===c.user.id)return;
 const grant=await c.one(`SELECT g.* FROM journey_folio_grants g JOIN journey_members m ON m.journey_id=g.journey_id AND m.customer_id=g.editor_id
 WHERE g.journey_id=? AND g.owner_id=? AND g.editor_id=? AND g.active=1 AND m.status='active' AND m.deleted_at IS NULL AND g.member_version=m.version AND ${activeParticipantSql('g.journey_id','g.owner_id')}`,journeyId,owner,c.user.id);
 if(!grant)denied();
 if(c.request.method!=='GET')c.guard('SELECT active=1 AND version=? FROM journey_folio_grants WHERE id=?',grant.version,grant.id);
}
function visibleSources(){return `m.deleted_at IS NULL AND ((m.author_id=? AND m.author_id=l.owner_id) OR ${sharedMomentSql('m')})`;}
async function memberGrant(c,journeyId,editor) {
 const member=await c.one("SELECT * FROM journey_members WHERE journey_id=? AND customer_id=? AND deleted_at IS NULL AND status='active'",journeyId,editor);
 if(!member||editor===c.user.id)denied();
 return member;
}
export function installJourneyFolio(add){
 add('GET','/moments/:id/annotations','','当前用户针对可见片刻的私人备注与批注。',async(c,b,p)=>{
  await momentAccess(c,p.id);return {items:await c.all('SELECT id,kind,text,created_at FROM moment_annotations WHERE customer_id=? AND moment_id=? ORDER BY created_at,id',c.user.id,p.id)};
 });
 add('POST','/moments/:id/annotations','remark!:string annotation:string','更新本人的备注，并可追加一条批注。',async(c,b,p)=>{
  fields(b,'remark annotation');const m=await momentAccess(c,p.id);c.guard('SELECT version=? AND deleted_at IS NULL FROM moments WHERE id=?',m.version,m.id);
  const remark=str(b.remark||'','备注',300,false),note=str(b.annotation||'','批注',1500,false);
  c.add("INSERT INTO moment_annotations(id,customer_id,moment_id,kind,text,created_at,updated_at) VALUES(?,?,?,'remark',?,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP) ON CONFLICT(customer_id,moment_id) WHERE kind='remark' DO UPDATE SET text=excluded.text,updated_at=excluded.updated_at,version=version+1",crypto.randomUUID(),c.user.id,p.id,remark);
  if(note)c.insert('moment_annotations',{customer_id:c.user.id,moment_id:p.id,kind:'annotation',text:note});
  return {saved:true};
 },{reauthorizeReplay:async(c,b,p)=>{await momentAccess(c,p.id)}});
 const access=(c,b,p)=>permissions(c,p.id,p.owner);
 add('GET','/journeys/:id/folios/:owner','','本人手账或经本人授权的共同编辑手账。',async(c,b,p)=>{
  await access(c,b,p);
  const leaves=await c.all(`SELECT l.*,m.text AS source_text,m.author_id,a.name AS author_name,m.local_date,m.place,m.media_ids
   FROM journey_folio_leaves l JOIN moments m ON m.id=l.moment_id AND m.journey_id=l.journey_id JOIN customers a ON a.id=m.author_id
   WHERE l.journey_id=? AND l.owner_id=? AND ${visibleSources()} ORDER BY m.local_date,m.occurred_at,l.created_at,l.id`,p.id,p.owner,c.user.id);
  const ids=[...new Set(leaves.flatMap(l=>JSON.parse(l.media_ids||'[]')))];const meta=new Map();
  for(let i=0;i<ids.length;i+=64){const batch=ids.slice(i,i+64),rows=await c.all("SELECT id,mime FROM journey_media WHERE deleted_at IS NULL AND status='ready' AND id IN ("+batch.map(()=>'?').join(',')+")",...batch);for(const r of rows)meta.set(r.id,r.mime.split('/')[0]);}
  return {owner_id:p.owner,leaves:leaves.map(l=>{const media_ids=JSON.parse(l.media_ids||'[]');return {...l,place:JSON.parse(l.place||'null'),media_ids,media:media_ids.filter(id=>meta.has(id)).map(id=>({id,kind:meta.get(id)}))};})};
 });
 add('POST','/journeys/:id/folios/:owner/accept','moment_ids!:array','逐一确认署名素材，批量收入自己的手账。',async(c,b,p)=>{
  fields(b,'moment_ids');await access(c,b,p);if(p.owner!==c.user.id)denied();
  if(!Array.isArray(b.moment_ids)||!b.moment_ids.length||b.moment_ids.length>60||b.moment_ids.some(v=>typeof v!=='string'))fail(422,'FOLIO_SELECTION','每次请选择 1 至 60 条片刻');
  const ids=[...new Set(b.moment_ids)];
  for(const id of ids){
   const row=await momentAccess(c,id);if(row.journey_id!==p.id)denied();
   c.guard('SELECT version=? AND deleted_at IS NULL FROM moments WHERE id=?',row.version,id);
   c.add(`INSERT INTO journey_folio_leaves(id,journey_id,owner_id,moment_id,layout,created_at,updated_at)
    VALUES(?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'),strftime('%Y-%m-%dT%H:%M:%fZ','now')) ON CONFLICT(journey_id,owner_id,moment_id) DO NOTHING`,crypto.randomUUID(),p.id,p.owner,id,JSON.parse(row.media_ids||'[]').length?'slip':'ruled');
  }
  return {moment_ids:ids};
 },{reauthorizeReplay:async(c,b,p)=>{await access(c,b,p);for(const id of b.moment_ids)await momentAccess(c,id)}});
 add('POST','/journeys/:id/folios/:owner/edit','leaf_id!:string version!:integer title:string note:string layout:string sticker:string show_media:boolean','编辑获授权的手账页，保留原始片刻和署名。',async(c,b,p)=>{
  fields(b,'leaf_id version title note layout sticker show_media');await access(c,b,p);
  const l=await c.one('SELECT * FROM journey_folio_leaves WHERE id=? AND journey_id=? AND owner_id=?',b.leaf_id,p.id,p.owner);
  if(!l)denied();const m=await momentAccess(c,l.moment_id);if(m.journey_id!==p.id||p.owner!==c.user.id&&m.visibility!=='members')denied();version(l,b);
  c.guard('SELECT deleted_at IS NULL AND version=? FROM moments WHERE id=?',m.version,m.id);
  if(!['ruled','grid','slip'].includes(b.layout))fail(422,'FOLIO_LAYOUT','请选择手账排版');
  const leaf=c.update('journey_folio_leaves',l,{show_media:b.show_media===undefined?l.show_media:b.show_media?1:0,title:str(b.title||'','页标题',100,false),note:str(b.note||'','手账文字',6000,false),layout:b.layout,sticker:str(b.sticker||'','贴纸',40,false)});
  return {id:leaf.id,version:leaf.version};
 },{reauthorizeReplay:access});
 add('GET','/journeys/:id/folio-grants','','我已授权或收到编辑权限的手账。',async(c,b,p)=>{
  await journeyAccess(c,p.id);
  return {items:await c.all(`SELECT g.owner_id,g.editor_id FROM journey_folio_grants g JOIN journey_members m ON m.journey_id=g.journey_id AND m.customer_id=g.editor_id AND m.status='active' AND m.deleted_at IS NULL AND m.version=g.member_version
   WHERE g.journey_id=? AND g.active=1 AND (g.owner_id=? OR g.editor_id=?) AND ${activeParticipantSql('g.journey_id','g.owner_id')}`,p.id,c.user.id,c.user.id)};
 });
 add('POST','/journeys/:id/folio-grants','editor_id!:string active!:boolean','手账主人单独授权或撤回已加入行程的旅伴编辑权。',async(c,b,p)=>{
  fields(b,'editor_id active');const a=await journeyAccess(c,p.id);guardJourneyAccess(c,a);
  if(typeof b.active!=='boolean')fail(422,'FOLIO_GRANT','请明确是否授权');
  const m=await memberGrant(c,p.id,b.editor_id);c.guard("SELECT version=? AND status='active' AND deleted_at IS NULL FROM journey_members WHERE id=?",m.version,m.id);
  const prior=await c.one('SELECT * FROM journey_folio_grants WHERE journey_id=? AND owner_id=? AND editor_id=?',p.id,c.user.id,b.editor_id);
  const next={member_version:m.version,active:b.active?1:0};
  if(prior)c.update('journey_folio_grants',prior,next);else c.insert('journey_folio_grants',{journey_id:p.id,owner_id:c.user.id,editor_id:b.editor_id,...next});
  return {editor_id:b.editor_id,active:b.active};
 },{reauthorizeReplay:async(c,b,p)=>{await journeyAccess(c,p.id);await memberGrant(c,p.id,b.editor_id);}});
}

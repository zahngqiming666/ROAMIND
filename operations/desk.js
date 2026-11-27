import {fail, now, num, parse, str} from '../server/core.js';
import {projectCover, publicProject, publicProjectCover} from './project-cover.js';
import {registerContracts} from '../server/contracts.js';

const activeMember = `FROM supplier_members m LEFT JOIN supplier_member_roles r ON r.member_id=m.id
 WHERE m.customer_id=? AND m.supplier_id=? AND m.active=1 AND m.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')`;

async function scope(c,supplierId,write=false) {
  const supplier=await c.get('suppliers',supplierId);
  if(c.isAdmin()){
    if(write) c.guard("SELECT active=1 AND (expires_at IS NULL OR expires_at>?) AND EXISTS (SELECT 1 FROM json_each(roles) WHERE value='admin') FROM staff WHERE id=?",now(),c.staff.id);
    return {supplier,role:'admin'};
  }
  const auth=await c.one("SELECT coalesce(r.role,'operator') role "+activeMember,c.user.id,supplierId);
  if(!auth) fail(403,'SUPPLIER_SCOPE','当前账户没有该项目的授权');
  if(write){
    if(auth.role!=='manager') fail(403,'MANAGER_REQUIRED','需要项目经理权限');
    c.guard("SELECT EXISTS(SELECT 1 "+activeMember+" AND r.role='manager')",c.user.id,supplierId);
  }
  return {supplier,role:auth.role};
}

function profileValues(b) {
  const values={};
  for(const [key,label,max] of [
    ['name','项目名称',100],['destination','目的地',100],['address','营业地址',300],['overview','项目介绍',4000],
    ['hours','营业时间',300],['experiences','可提供的体验',2000],['transport','到访交通',1000],['image','项目图片',1000]
  ]) values[key]=str(b[key]??'',label,max,['name','destination'].includes(key));
  if(values.image && !/^\/images\/[a-z0-9_./-]+\.(?:jpe?g|webp|png)$/i.test(values.image)) fail(422,'ASSET_PATH','请使用站内已授权的 /images/ 图片');
  if(values.image.includes('..')) fail(422,'ASSET_PATH','图片路径无效');
  return values;
}

function requireVersion(row,version) {
  if(num(version,'版本',0)!==(row?.version??0)) fail(409,'STALE_DESK','记录已变化，请刷新后继续');
}

const feed=`
SELECT 'task' kind,t.id,t.supplier_id,t.title,t.status,t.travel_date day, NULL amount,
 t.destination note,t.updated_at FROM supplier_tasks t
UNION ALL SELECT 'visit',b.id,b.supplier_id,s.title,b.status,b.starts_at,b.total_cents,
 printf('%d 人',b.people),b.updated_at FROM service_bookings b JOIN service_skus s ON s.id=b.sku_id
UNION ALL SELECT 'departure',d.id,a.supplier_id,p.title,d.status,d.start_date,d.price_cents,
 coalesce('可用 '||v.available_seats||' / '||v.capacity||' 位','余位待人工核验'),d.updated_at
 FROM tour_departures d JOIN tour_products p ON p.id=d.product_id JOIN travel_agencies a ON a.id=p.agency_id
 LEFT JOIN operations_availability v ON v.departure_id=d.id
UNION ALL SELECT 'resource',s.id,s.supplier_id,s.title,s.status,substr(s.verification_expires_at,1,10),s.min_price_cents,
 s.category||' · '||s.destination,s.updated_at FROM service_skus s
UNION ALL SELECT 'review',r.id,r.supplier_id,s.title,'reviewed',r.created_at,NULL,r.comment,r.updated_at
 FROM service_booking_reviews r JOIN service_bookings b ON r.booking_id=b.id JOIN service_skus s ON s.id=b.sku_id
UNION ALL SELECT 'inquiry',b.id,s.supplier_id,s.title,b.status,b.date,b.confirmed_price_cents,printf('%d 人',b.people),b.updated_at
 FROM bookings b JOIN service_skus s ON s.id=b.sku_id
UNION ALL SELECT 'enrollment',b.id,a.supplier_id,p.title,b.status,d.start_date,b.confirmed_total_cents,printf('%d 人',b.people),b.updated_at
 FROM tour_bookings b JOIN tour_departures d ON d.id=b.departure_id JOIN tour_products p ON p.id=d.product_id JOIN travel_agencies a ON a.id=p.agency_id
`;
const kinds=new Set(['task','visit','departure','resource','review','inquiry','enrollment']);
const fields='kind,id,title,status,day,amount,note,updated_at';
const saved=async(c,id)=>await c.one('SELECT * FROM operations_projects WHERE supplier_id=?',id);
function item(r) { return r && {...r,draft:parse(r.draft),published:parse(r.published,null)}; }

export function installOperationsDesk(route) {
  function add(method,path,fields,description,fn,options){
    registerContracts({[method+' '+path]:[fields,description]});
    route(method,path,fn,options);
  }
  const reauthorizeReplay=async(c,b,p)=>{await scope(c,p.id,true)};
  add('GET','/desk/tenants','','已授权企业和项目。平台管理员可见全部企业。',async c=>{
    let rows;
    if(c.isAdmin()) rows=await c.all("SELECT id,name,destination,status,'admin' role FROM suppliers ORDER BY name,id");
    else rows=await c.all(`SELECT s.id,s.name,s.destination,s.status,coalesce(r.role,'operator') role FROM suppliers s JOIN supplier_members m ON m.supplier_id=s.id
      LEFT JOIN supplier_member_roles r ON r.member_id=m.id WHERE m.customer_id=? AND m.active=1 AND m.expires_at>? ORDER BY s.name,s.id`,c.user.id,now());
    return {items:rows,user:{id:c.user.id,name:c.user.name},is_admin:c.isAdmin(),staff:!!c.staff,local_demo:c.env.LOCAL_DEV==='true'};
  });
  add('GET','/desk/:id/profile','','查看所属项目草稿和已发布版本。',async(c,b,p)=>{
    const {supplier,role}=await scope(c,p.id);
    return {item:item(await saved(c,p.id)),supplier:{id:supplier.id,name:supplier.name,destination:supplier.destination,status:supplier.status},role};
  });
  add('PUT','/desk/:id/profile','version!:integer name!:string destination!:string cover:object','经理保存项目资料和授权封面，保留已发布版本。',async(c,b,p)=>{
    await scope(c,p.id,true);
    const row=await saved(c,p.id);
    requireVersion(row,b.version);
    const fields=profileValues(b);
    const cover=await projectCover(b.cover, row && parse(row.draft).cover);
    if(cover) fields.cover=cover;
    const data={draft:JSON.stringify(fields),status:'draft',review_note:''};
    const r=row?c.update('operations_projects',row,data):c.insert('operations_projects',{supplier_id:p.id,...data});
    c.audit('desk.project.saved','operations_project',r.id,row?.status??null,'draft');
    return {id:r.id,version:r.version};
  },{reauthorizeReplay});
  add('POST','/desk/:id/review','version!:integer action!:string note:string','提交审核、发布、退回、撤下已发布内容。',async(c,b,p)=>{
    const {supplier}=await scope(c,p.id,true);
    const row=await saved(c,p.id);
    if(!row) fail(404,'NO_PROJECT','尚未保存项目资料');
    requireVersion(row,b.version);
    let data;
    if(b.action==='submit'){
      if(!['draft','returned'].includes(row.status)) fail(409,'PROJECT_STATE','当前不能提交');
      const v=parse(row.draft);
      if(!v.overview||!v.address||!v.hours||!v.experiences) fail(422,'INCOMPLETE','请补全项目介绍、地址、营业时间和体验');
      data={status:'review',review_note:''};
    }else{
      c.permission('*');
      if(b.action==='withdraw' && row.published) data={status:'draft',published:null,review_note:str(b.note,'撤下原因',800)};
      else if(row.status!=='review') fail(409,'PROJECT_STATE','请先提交待审核版本');
      else if(b.action==='return') data={status:'returned',review_note:str(b.note,'退回原因',800)};
      else if(b.action==='publish'){
        if(supplier.status!=='active'||!supplier.verification_expires_at||supplier.verification_expires_at<=now()) fail(409,'VERIFICATION','发布前须完成有效企业核验');
        c.guard("SELECT status='active' AND verification_expires_at>? FROM suppliers WHERE id=?",now(),supplier.id);
        data={status:'published',published:row.draft,review_note:str(b.note,'审核意见',800)};
      } else fail(422,'ACTION','审核动作无效');
    }
    const next=c.update('operations_projects',row,data);
    c.audit('desk.project.'+b.action,'operations_project',row.id,row.status,next.status,data.review_note);
    return {id:row.id,version:next.version,status:next.status};
  },{reauthorizeReplay:async(c,b,p)=>{await scope(c,p.id,true);if(b.action!=='submit')c.permission('*')}});
  add('GET','/travel/projects','','已发布且当前资质有效的项目介绍。',async c=>{
    const rows=await c.all(`SELECT p.id,p.supplier_id,p.published FROM operations_projects p JOIN suppliers s ON p.supplier_id=s.id
      WHERE p.published IS NOT NULL AND s.status='active' AND s.verification_expires_at>? ORDER BY s.name`,now());
    return {items:rows.map(publicProject)};
  },{public:true});
  add('GET','/travel/projects/:id/cover/:digest','','仅返回当前已发布并仍有资质的项目封面。',async(c,b,p)=>{
    const row=await c.one("SELECT p.published FROM operations_projects p JOIN suppliers s ON s.id=p.supplier_id WHERE p.id=? AND p.published IS NOT NULL AND s.status='active' AND s.verification_expires_at>?",p.id,now());
    return publicProjectCover(row,p.digest);
  },{public:true});
  add('GET','/desk/:id/work','','项目内业务检索、筛选、分页及业务统计。',async(c,b,p)=>{
    const {role}=await scope(c,p.id);
    const query=new URL(c.request.url).searchParams, kind=query.get('kind'),status=query.get('status'),q=query.get('q');
    const where=['supplier_id=?'],args=[p.id];
    if(kind){if(!kinds.has(kind))fail(422,'KIND','无效分类');where.push('kind=?');args.push(kind);}
    if(status==='pending_tasks' && kind==='task'){where.push("status IN ('awaiting_response','escalated','received')");}
    else if(status){where.push('status=?');args.push(str(status,'状态',80));}
    if(q){const term=str(q,'关键词',120);where.push('(instr(title,?)>0 OR instr(id,?)>0 OR instr(note,?)>0)');args.push(term,term,term);}
    const from=' FROM ('+feed+') WHERE '+where.join(' AND ');
    const offset=num(Number(query.get('offset')||0),'分页位置',0,10000000);
    const limit=num(Number(query.get('limit')||50),'每页行数',1,200);
    const list=await c.all('SELECT '+fields+from+' ORDER BY updated_at DESC,kind,id LIMIT ? OFFSET ?',...args,limit,offset);
    const total=(await c.one('SELECT count(*) n'+from,...args)).n;
    const counts=await c.all('SELECT kind,status,count(*) n FROM ('+feed+') WHERE supplier_id=? GROUP BY kind,status',p.id);
    return {items:list,total,counts,role};
  });
  add('GET','/desk/:id/departures/:departure','','已配置名额、占用情况和凭证。',async(c,b,p)=>{
    await scope(c,p.id);
    return {item:await allocation(c,p)};
  });
  add('GET','/desk/:id/allocations','','读取本项目最近一百个班期的配额编辑模板。',async(c,b,p)=>{
    const {role}=await scope(c,p.id);
    if(!['manager','admin'].includes(role))fail(403,'MANAGER_REQUIRED','需要项目经理权限');
    return {rows:await c.all(`SELECT d.id AS departure_id,t.title,d.start_date,coalesce(a.version,0) version,a.capacity,coalesce(a.evidence,'') evidence
      FROM tour_departures d JOIN tour_products t ON t.id=d.product_id JOIN travel_agencies s ON s.id=t.agency_id
      LEFT JOIN departure_allocations a ON a.departure_id=d.id WHERE s.supplier_id=? ORDER BY d.start_date DESC,d.id LIMIT 100`,p.id)};
  });
  add('POST','/desk/:id/allocations','rows!:array','将同一企业的多项配额变更在一个事务中保存。',async(c,b,p)=>{
    await scope(c,p.id,true);
    if(!Array.isArray(b.rows)||!b.rows.length||b.rows.length>100)fail(422,'BATCH_SIZE','每次可导入 1 到 100 条配额');
    const seen=new Set();
    for(const row of b.rows){
      if(!row||typeof row!=='object')fail(422,'ROW_FORMAT','配额行格式不正确');
      const departure=str(row.departure_id,'班期编号',128);
      if(seen.has(departure))fail(422,'DUPLICATE_DEPARTURE','同一文件中班期重复');
      seen.add(departure);
      await saveAllocation(c,{...p,departure},row);
    }
    return {updated:seen.size};
  },{reauthorizeReplay});
  add('PUT','/desk/:id/departures/:departure','capacity!:integer evidence!:string version!:integer','根据企业确认配额维护容量，不能减少至实际占用以下。',async(c,b,p)=>{
    await scope(c,p.id,true);
    return await saveAllocation(c,p,b);
  },{reauthorizeReplay});
}

async function saveAllocation(c,p,b){
    const current=await allocation(c,p);
    requireVersion(current,b.version);
    const capacity=num(b.capacity,'核准名额',0,100000);
    if(capacity<current.occupied) fail(409,'SEATS_COMMITTED','配额小于已占用人数');
    const data={capacity,evidence:str(b.evidence,'确认来源',1000)};
    c.guard('SELECT coalesce(sum(people),0)<=? FROM departure_occupants WHERE departure_id=?',capacity,p.departure);
    const row=current.id?c.update('departure_allocations',current,data):c.insert('departure_allocations',{departure_id:p.departure,...data});
    c.audit('desk.departure.allocated','tour_departure',p.departure,String(current.capacity??'manual'),String(capacity),data.evidence);
    return {version:row.version,capacity};
}

async function allocation(c,p){
  const d=await c.one(`SELECT d.id FROM tour_departures d JOIN tour_products t ON t.id=d.product_id
    JOIN travel_agencies a ON a.id=t.agency_id WHERE d.id=? AND a.supplier_id=?`,p.departure,p.id);
  if(!d) fail(404,'DEPARTURE_SCOPE','该项目中没有此班期');
  const row=await c.one('SELECT * FROM departure_allocations WHERE departure_id=?',d.id);
  const occupied=(await c.one('SELECT coalesce(sum(people),0) n FROM departure_occupants WHERE departure_id=?',d.id)).n;
  return {...(row||{id:null,version:0,capacity:null,evidence:''}),occupied};
}

// Check again inside the business transaction, alongside booking confirmation or conversion.
export async function checkSeats(c,departure,people,bookingId='') {
  const sql=`SELECT NOT EXISTS(SELECT 1 FROM departure_allocations a WHERE a.departure_id=?
    AND a.capacity-COALESCE((SELECT SUM(people) FROM departure_occupants o WHERE o.departure_id=a.departure_id AND o.booking_id<>?),0)<?) AS ok`;
  if(!(await c.one(sql,departure,bookingId,people)).ok) fail(409,'TOUR_SOLD_OUT','可用名额不足，请调整人数或班期');
  c.guard(sql,departure,bookingId,people);
}


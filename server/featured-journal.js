import demo from './featured-demo.json' with {type:'json'};
import {arr,date,fail,now,num,str} from './core.js';
import {registerContracts} from './contracts.js';

const path = '/desk/featured-journal';
const table = 'featured_journal';
const invalid = message => fail(422,'INVALID_FEATURED_JOURNAL',message);
const text = (value,name,limit=160,required=false) => str(value??'',name,limit,required);
const object = value => {
  if (!value || typeof value!=='object' || Array.isArray(value)) invalid('请检查手账字段');
  return value;
};
function key(value) {
  if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,90}$/.test(value)) invalid('条目标识无效');
  return value;
}
function media(value,demoAllowed,required=false) {
  const src=text(value,'媒体地址',1500,required);
  if(!src)return '';
  if(src.startsWith('/')) {
    const allow=demoAllowed?/^\/(?:images|media|example\/featured)\//:/^\/(?:images|media)\//;
    if(!allow.test(src)||!/^\/[a-zA-Z0-9_.\-/]+$/.test(src)||src.split('/').some(segment=>segment==='..'||segment==='.')) invalid('请使用公开媒体目录或 HTTPS 素材地址');
  } else {
    let url;try{url=new URL(src)}catch{invalid('媒体地址无效')}
    if(url.protocol!=='https:'||url.username||url.password)invalid('外部素材需要公开 HTTPS 地址');
  }
  return src;
}
function list(value,name,limit,mapper) {
  return arr(value??[],name,limit).map(item=>mapper(object(item)));
}
function ids(rows,name) {
  const keys=new Set(rows.map(r=>r.id));
  if(keys.size!==rows.length) invalid(name+'中有重复的条目');
  return keys;
}
function geometry(raw) {
  if(!raw)return undefined;
  const frame=object(raw), bounds={cx:[-500,1000],cy:[-500,1500],width:[1,1500],height:[1,2000],angle:[-180,180]};
  const values={};
  for(const [field,[min,max]] of Object.entries(bounds)){
    const n=frame[field];if(!Number.isFinite(n)||n<min||n>max)invalid('动态影像位置无效');
    values[field]=n;
  }
  return {...values,fit:frame.fit==='contain'?'contain':'cover'};
}
export function featuredDocument(raw,demoAllowed) {
  const value=object(raw), plan=object(value.plan), itinerary=object(plan.itinerary);
  const title=r=>text(r.title,'标题',160,true);
  const url=(v,required=false)=>media(v,demoAllowed,required);
  if(value.version!==1)invalid('手账格式版本无效');
  const blocks=value=>list(value,'图文段落',20,r=>({title:text(r.title,'段落标题'),body:text(r.body,'段落内容',1800),image:url(r.image)}));
  const time=v=>{const t=text(v,'时间',5);if(t&&!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))invalid('时间格式应为 09:30');return t};
  const routes=list(plan.routes,'路线',30,r=>{
    const segments=list(r.segments,'路线站点',60,s=>({when:time(s.when),where:text(s.where,'站点',160,true),note:text(s.note,'说明',500)}));
    return {id:key(r.id),title:title(r),provider:text(r.provider,'旅行社'),place:text(r.place,'集合点'),image:url(r.image),blocks:blocks(r.blocks),
      stops:segments.map(s=>s.where),segments,priceHint:text(r.priceHint,'参考价')};
  });
  const services=list(plan.services,'服务',50,r=>({id:key(r.id),title:title(r),provider:text(r.provider,'服务商'),place:text(r.place,'地点'),duration:text(r.duration,'时长'),
    includes:text(r.includes,'包含内容',1200),priceHint:text(r.priceHint,'参考价'),image:url(r.image),blocks:blocks(r.blocks)}));
  const days=list(itinerary.days,'日程',90,r=>({id:key(r.id),title:title(r)}));
  const routeKeys=ids(routes,'路线'),serviceKeys=ids(services,'服务'),dayKeys=ids(days,'日程');
  const entries=list(itinerary.entries,'行程节点',200,r=>{
    const dayId=text(r.dayId,'日程编号',90),refId=text(r.refId,'条目编号',90);
    if(dayId&&!dayKeys.has(dayId))invalid('行程节点所属日期不存在');
    if(!['route','service','activity'].includes(r.kind)||(r.kind==='route'&&!routeKeys.has(refId))||(r.kind==='service'&&!serviceKeys.has(refId))||(r.kind==='activity'&&refId))invalid('行程节点关联无效');
    return {id:key(r.id),dayId,kind:r.kind,refId,title:title(r),time:time(r.time),place:text(r.place,'地点'),note:text(r.note,'备注',800)};
  });
  ids(entries,'行程节点');
  const pages=list(value.pages,'手账页',60,r=>{
    const page={title:title(r),image:url(r.image,true),credit:text(r.credit,'来源',250),caption:text(r.caption,'页内文字',1400)};
    if(r.audio)page.audio=url(r.audio);
    if(r.motion){
      const m=object(r.motion);
      if(!['video','live'].includes(m.kind))invalid('请选择视频或动态照片');
      page.motion={kind:m.kind,src:url(m.src,true),overlay:url(m.overlay),frame:geometry(m.frame)};
    }
    return page;
  });
  if(!pages.length)invalid('手账至少需要一页');
  return {version:1,plan:{title:title(plan),startDate:plan.startDate?date(plan.startDate,'出发日期'):'',
    destinations:arr(plan.destinations,'目的地',30).map(d=>text(d,'目的地',100,true)),template:text(plan.template,'封面模板',50),
    itinerary:{days,entries},routes,services},cover:url(value.cover,true),pages};
}
function admin(c) {
  c.permission('*');
  c.guard("SELECT active=1 AND (expires_at IS NULL OR expires_at>?) AND EXISTS(SELECT 1 FROM json_each(roles) WHERE value='admin') FROM staff WHERE id=?",now(),c.staff.id);
}
const isDemo=c=>c.env.ROAMIND_DEMO_CONTENT==='true';
const record=c=>c.one("SELECT * FROM featured_journal WHERE id='featured'");
const save=(c,row,fields)=>row?c.update(table,row,fields):c.insert(table,{id:'featured',...fields});
function version(row,v){if(num(v,'草稿版本')!==(row?.version??0))fail(409,'STALE_FEATURED','内容已由其他运营人员更新，请刷新后继续')}
export function installFeaturedJournal(route){
  function add(method,where,fields,description,fn,options){registerContracts({[method+' '+where]:[fields,description]});route(method,where,fn,options)}
  add('GET','/travel/featured-journal','','读取当前公开手账，或使用 revision 读取已有分享版本。',async c=>{
    const raw=new URL(c.request.url).searchParams.get('revision');
    if(raw!==null&&(!/^\d{1,10}$/.test(raw)||!Number.isSafeInteger(Number(raw))))invalid('发布版本无效');
    const requested=raw===null?null:Number(raw);
    // The public pointer and the document are read in one snapshot, including during withdrawal.
    const row=await c.one("SELECT j.published_revision,j.demo_revoked,r.document,r.revision FROM featured_journal j LEFT JOIN featured_journal_revisions r ON r.revision=COALESCE(?,j.published_revision) WHERE j.id='featured'",requested);
    if(row?.document)return {item:JSON.parse(row.document),revision:row.revision};
    const sample=isDemo(c)&&!row?.demo_revoked&&(requested===0||(requested===null&&!row?.published_revision));
    return sample?{item:demo,revision:0}:{item:null,revision:null};
  },{public:true});
  add('GET',path,'','查看平台精选手账草稿及发布状态。',async c=>{
    admin(c);const row=await record(c), example=isDemo(c);
    return {draft:row?.draft?JSON.parse(row.draft):example?demo:null,version:row?.version??0,
      publishedRevision:row?.published_revision??(example&&!row?.demo_revoked?0:null),demo:example};
  });
  add('PUT',path,'version!:integer item!:object','保存手机端精选手账与行程草稿。',async(c,b)=>{
    admin(c);const row=await record(c);version(row,b.version);
    const document=featuredDocument(b.item,isDemo(c));
    const next=save(c,row,{draft:JSON.stringify(document)});
    c.audit('featured.saved','featured_journal','featured');
    return {version:next.version};
  },{reauthorizeReplay:admin});
  add('POST',path+'/publication','version!:integer action!:string','发布已保存的版本，或撤下全部公开快照。',async(c,b)=>{
    admin(c);const row=await record(c);version(row,b.version);
    if(b.action==='withdraw'){
      if(!row?.published_revision&&(!isDemo(c)||row?.demo_revoked))fail(409,'NO_PUBLICATION','当前没有公开版本');
      c.add('DELETE FROM featured_journal_revisions');
      const next=save(c,row,{published_revision:null,demo_revoked:1});
      c.audit('featured.withdrawn','featured_journal','featured');
      return {version:next.version,publishedRevision:null};
    }
    if(b.action!=='publish')invalid('发布动作无效');
    if(!row?.draft)fail(409,'NO_DRAFT','请先保存手账草稿');
    const revision=row.version+1;
    c.add('INSERT INTO featured_journal_revisions(revision,document,published_at) VALUES(?,?,?)',revision,row.draft,now());
    const next=save(c,row,{published_revision:revision});
    c.audit('featured.published','featured_journal','featured',null,String(revision));
    return {version:next.version,publishedRevision:revision};
  },{reauthorizeReplay:admin});
}

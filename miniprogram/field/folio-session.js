/* Shared by the native mini program and the bundled Android client. */
function createFolioSession({request,readDemo,writeDemo,demo=false}){
 const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
 const key=value=>encodeURIComponent(value);
 const initial=()=>({self:'demo-me',journeys:[{id:'lake',title:'滇西同路 · 洱海到沙溪',role:'owner'},{id:'mountain',title:'玉龙山麓的两天',role:'owner'}],moments:{
  lake:[{id:'a',visibility:'members',author_id:'demo-ning',author_name:'阿宁',text:'最后一班船离岸时，大家突然都安静了。',local_date:'2026-11-26'},{id:'b',visibility:'members',author_id:'demo-he',author_name:'小禾',text:'沙溪清晨，摊主用铜壶给我们添了三次茶。',local_date:'2026-11-27'}],
  mountain:[{id:'c',visibility:'members',author_id:'demo-ning',author_name:'阿宁',text:'天还没亮，山尖先有了一道金边。',local_date:'2026-11-28'}]},leaves:{}});
 const membersOnly=rows=>rows.filter(m=>m.visibility==='members'&&!m.deleted_at);
 let local,me,journey,owner;
 const model={};
 const path=()=>'/journeys/'+key(journey);
 const ed=()=>path()+'/folios/'+key(owner);
 const all=async url=>{const rows=[];let cursor;do{const data=await request(url+(url.includes('?')?'&':'?')+'limit=100'+(cursor?'&cursor='+key(cursor):''));rows.push(...data.items);cursor=data.next_cursor;}while(cursor);return rows;};
 async function sharedMoments({includeMedia=false}={}){
  const id=journey,read=async()=>membersOnly(demo?local.moments[id]||[]:await all('/journeys/'+key(id)+'/moments'));
  let rows=await read();
  if(!includeMedia||demo)return rows.map(m=>({...m}));
  const ids=[...new Set(rows.flatMap(m=>Array.isArray(m.media_ids)?m.media_ids:[]))],metadata=new Map();
  for(let i=0;i<ids.length;i+=4)await Promise.all(ids.slice(i,i+4).map(async mediaId=>{
   try{const {item}=await request('/journey-media/'+key(mediaId));if(item?.status==='ready'&&!item.deleted_at)metadata.set(mediaId,item);}catch{/* A missing or revoked attachment is not an imported original. */}
  }));
  // Recheck the shared feed after attachment I/O, including the author's own
  // visibility changes. A revoked Journey fails this read instead of using a cache.
  rows=await read();
  return rows.map(m=>{const ids=Array.isArray(m.media_ids)?m.media_ids:[];return {...m,media:ids.filter(id=>metadata.has(id)).map(id=>metadata.get(id)),mediaUnavailable:ids.filter(id=>!metadata.has(id))};});
 }
 async function list(){
  if(demo){local=readDemo()||initial();me=local.self;return {me,journeys:local.journeys,invitations:[],sent:local.sent||[],demo:true};}
  const [user,journeys,invs,sent]=await Promise.all([request('/me'),all('/journeys'),all('/journey-invitations?direction=received'),all('/journey-invitations?direction=sent')]);
  me=user.customer.id;return {me,journeys,invitations:invs.filter(i=>i.status==='pending'),sent,demo:false};
 }
 async function open(id,bookOwner){
  journey=id;owner=bookOwner||me;
  let moments,leaves,members,grants,role;
  if(demo){
   const record=local.journeys.find(j=>j.id===id);if(!record||owner!==me)throw Error('找不到这趟示例行程');
   moments=local.moments[id]||[];leaves=local.leaves[id]||[];members=(local.sent||[]).filter(i=>i.journey_id===id&&i.status==='accepted').map(i=>({customer_id:i.target_customer_id,display_name:'小岚'}));grants=[];role='owner';
  }else{
   const [feed,folio,people,allowed]=await Promise.all([all(path()+'/moments'),request(ed()),request(path()+'/members?limit=100'),request(path()+'/folio-grants')]);
   moments=feed;leaves=folio.leaves;members=people.items;grants=allowed.items;role=people.self_role;
  }
  // The API also returns the current author's private moments. They belong to
  // the personal timeline, never to this pool or its collaborative AI input.
  const pool=membersOnly(moments),included=new Set(leaves.map(l=>l.moment_id));
  return {id,me,owner,role,demo,canInvite:role==='owner',canWrite:role!=='viewer',mine:owner===me,
   pool,pending:owner===me?pool.filter(m=>!included.has(m.id)):[],leaves:leaves.map(l=>({...l,body:l.note??l.source_text,heading:l.title||l.local_date||'旅行片刻'})),
   members:members.filter(m=>m.customer_id!==me).map(m=>({...m,granted:grants.some(g=>g.editor_id===m.customer_id&&g.owner_id===me),mayOpen:grants.some(g=>g.owner_id===m.customer_id&&g.editor_id===me)}))};
 }
 Object.assign(model,{list,open,sharedMoments,async create(title){
  title=title.trim();if(!title)throw Error('请填写行程名称');if(demo){const id=uid();local.journeys.unshift({id,title,role:'owner'});writeDemo(local);return id;}
  return (await request('/journeys','POST',{title,timezone:'Asia/Shanghai'})).item.id;
 },async accept(ids){
  if(!ids.length)throw Error('先选出要收入手账的片刻');
  const current=await open(journey,owner),allowed=new Set(current.pool.map(m=>m.id));
  if(!current.mine||!current.canWrite)throw Error('当前没有整理这本手账的权限');
  if(ids.some(id=>!allowed.has(id)))throw Error('所选片刻已不在同行共享池中，请刷新后重新选择');
  if(demo){const leaves=local.leaves[journey]||=[];for(const m of local.moments[journey]||[]){if(ids.includes(m.id)&&!leaves.some(l=>l.moment_id===m.id))leaves.push({id:uid(),moment_id:m.id,version:1,source_text:m.text,local_date:m.local_date,author_name:m.author_name,layout:'ruled'});}writeDemo(local);}
  else await request(ed()+'/accept','POST',{moment_ids:ids});
 },async post(text,{visibility='private'}={}){
  if(!['private','members'].includes(visibility))throw Error('请选择片刻的可见范围');
  text=text.trim();if(!text)throw Error('请写下一句片刻');const stamp=new Date().toISOString();
  if(demo){(local.moments[journey]||=[]).push({id:uid(),author_id:me,author_name:'我',text,visibility,occurred_at:stamp,local_date:stamp.slice(0,10)});writeDemo(local);}
  else return request(path()+'/moments','POST',{text,visibility,time_precision:'exact',occurred_at:stamp,timezone:'Asia/Shanghai'});
 },async edit(leaf,data){
  if(demo){const row=local.leaves[journey].find(l=>l.id===leaf.id);Object.assign(row,data,{show_media:data.show_media===false?0:1,version:row.version+1});writeDemo(local);}
  else await request(ed()+'/edit','POST',{leaf_id:leaf.id,version:leaf.version,...data});
 },async invite(target){
  target=String(target||'').trim();if(!target||target===me)throw Error('请填写旅伴的邀请编号');
  if(!demo)return (await request(path()+'/invitations','POST',{target_customer_id:target,role:'editor'})).item;
  if(target!=='demo-lan')throw Error('请选择示例旅伴小岚');
  const sent=local.sent||=[];const previous=sent.find(i=>i.journey_id===journey&&i.target_customer_id===target);
  if(previous)return previous;
  const item={id:uid(),journey_id:journey,target_customer_id:target,status:'pending',version:1};
  sent.push(item);writeDemo(local);return item;
 },async acceptDemoPreview(inv){
  if(!demo)throw Error('仅适用于本机邀请预览');
  const row=local.sent?.find(i=>i.id===inv.id&&i.journey_id===journey&&i.target_customer_id==='demo-lan');
  if(!row)throw Error('找不到这份示例邀请');
  row.status='accepted';writeDemo(local);
 },
 async join(inv){await request('/journey-invitations/'+key(inv.id)+'/accept','POST',{version:inv.version});},
 async grant(editor,active){await request(path()+'/folio-grants','POST',{editor_id:editor,active});}
 });return model;
}
if(typeof module!=='undefined'&&module.exports)module.exports=createFolioSession;
else window.createFolioSession=createFolioSession;

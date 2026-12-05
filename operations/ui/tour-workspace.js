const statusName={draft:'草稿',reviewing:'审核中',published:'已发布',offline:'已下架',open:'已核验',unverified:'待核验',closed:'已关闭'};
const titles={product:'线路资料',days:'每日图文',dates:'班期与价格',release:'审核发布'};
const dayDefaults=()=>({title:'',transport:'',meals:'',accommodation:'',source:'',stops:[{name:'',description:'',source:''}]});
const el=(tag,cls='',value='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!==''&&value!=null)n.textContent=value;return n};
const action=(title,run,cls='')=>{const b=el('button',cls,title);b.type='button';b.onclick=run;return b};
const encode=encodeURIComponent;
function src(raw){try{const u=new URL(raw,location.origin);return raw&&(u.origin===location.origin||u.protocol==='https:')&&!u.username&&!u.password?u.href:''}catch{return ''}}
const price=d=>d?.price_cents==null?'待核价':'¥'+(d.price_cents/100).toLocaleString('zh-CN',{maximumFractionDigits:2});
const asLocal=raw=>{if(!raw)return '';const d=new Date(raw);return Number.isFinite(d.getTime())?new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,16):''};
function field(host,label,object,key,change,options={}){
 const box=el('label','tw-field'+(options.full?' tw-full':''));box.append(el('span','',label));let input;
 if(options.choices){input=el('select');for(const [id,name] of options.choices)input.add(new Option(name,id))}
 else if(options.multiline){input=el('textarea');input.rows=options.rows||3}
 else{input=el('input');input.type=options.type||'text'}
 input.name=key;input.value=object[key]??'';input.required=Boolean(options.required);
 if(options.min!=null)input.min=options.min;if(options.max)input.max=options.max;if(options.step)input.step=options.step;
 input.oninput=()=>{object[key]=input.type==='number'&&input.value!==''?Number(input.value):input.value;change?.(input.value)};
 box.append(input);host.append(box);return input;
}
function options(rows,label,empty='选择…'){return [['',empty],...rows.map(r=>[r.id,label(r)])]}
function photo(parent,url,cls=''){const clean=src(url);if(!clean)return;const image=el('img',cls);image.src=clean;image.alt='';image.loading='lazy';parent.append(image)}
export async function showTourWorkspace(host,ctx,list){
 const {api,message,isAdmin}=ctx;const [agencies,agreements,media]=await Promise.all(['/admin/travel-agencies','/admin/distribution-agreements','/admin/media-assets'].map(url=>api(url)));
 if(!ctx.current())return;
 let products=list.items||[],current=null,docs=[],deps=[],original=null,tab='product',dayIndex=0,depIndex=0,active=0,busy=false,dirty=false,filter='',evidence='',reason='',serial=0;
 const assets=media.items.filter(a=>a.kind==='image');
 const root=el('section','tw-root'),aside=el('section','tw-directory'),editor=el('section','tw-editor'),preview=el('section','tw-preview');root.append(aside,editor,preview);host.replaceChildren(root);
 const clean=()=>!dirty||window.confirm('离开当前编辑区并放弃尚未保存的修改？');
 const changed=()=>{dirty=true;drawPhone();const status=editor.querySelector('.tw-edited');if(status)status.textContent='有未保存的修改'};
 function selectCandidate(raw){
  original=structuredClone(raw);current=structuredClone(raw.item);docs=structuredClone(raw.itinerary||[]);deps=structuredClone(raw.departures||[]);
  if(!current.id){current.agency_id||=agencies.items.find(a=>a.status==='verified')?.id||'';current.agreement_id||=agreements.items.find(a=>a.agency_id===current.agency_id&&a.status==='active')?.id||'';current.cover_asset_id||=assets.find(a=>a.status==='verified')?.id||''}
  dirty=false;reason='';evidence='';dayIndex=0;depIndex=0;draw();
 }
 async function open(id,force=false){if(!force&&(busy||current?.id===id||!clean()))return;const seq=++serial;editor.inert=true;
  try{const data=await api('/admin/tours/'+encode(id));if(seq===serial&&ctx.current())selectCandidate(data)}
  catch(err){if(seq===serial)message(err.message)}finally{if(seq===serial)editor.inert=false}
 }
 function create(){if(!clean())return;++serial;tab='product';selectCandidate({item:{title:'',destination:'',status:'draft',days:2,nights:1,description:'',includes:'',excludes:'',cancellation_policy:'',contract_template:'',highlights:[]},itinerary:[],departures:[]})}
 function drawList(){
  aside.replaceChildren();const head=el('div','tw-section-title');head.append(el('h2','','线路目录'),action('新建线路',create,'tw-add'));aside.append(head);
  const input=el('input','tw-filter');input.type='search';input.placeholder='查找线路或目的地';input.setAttribute('aria-label','查找线路');input.value=filter;const rows=el('div','tw-rows');
  const paint=()=>{rows.replaceChildren();for(const p of products.filter(v=>(v.title+' '+v.destination).includes(filter.trim()))){const b=action('',()=>open(p.id),'tw-list-item');if(current?.id===p.id)b.setAttribute('aria-current','true');photo(b,p.cover_url,'tw-thumb');const words=el('div');words.append(el('b','',p.title),el('small','',p.destination+' · '+(statusName[p.status]||p.status)));b.append(words);rows.append(b)}if(!rows.children.length)rows.append(el('p','tw-help','暂无符合条件的线路。'))};
  input.oninput=()=>{filter=input.value;paint()};aside.append(input,rows);paint();
 }
 function tabs(){
  const nav=el('div','tw-tabs');for(const [id,label] of Object.entries(titles)){const b=action(label,()=>{if(id===tab||!clean())return;const oldDay=dayIndex,oldDep=depIndex;const snapshot=original;tab=id;selectCandidate(snapshot);dayIndex=oldDay;depIndex=oldDep;drawEditor();drawPhone()});b.disabled=!current.id&&id!=='product';if(id===tab)b.setAttribute('aria-current','page');nav.append(b)}return nav;
 }
 function form(){
  const f=el('form','tw-fields');f.addEventListener('submit',async e=>{e.preventDefault();if(busy)return;await write(e.submitter?.value||tab)});editor.append(f);return f;
 }
 function changeNote(f){const data={reason};field(f,'本次变更说明',data,'reason',value=>{reason=value},{full:true,required:true})}
 function submitButton(f,label,kind){const b=el('button','primary',label);b.type='submit';b.value=kind;b.disabled=busy;f.append(b);return b}
 function drawProduct(f){
  field(f,'线路名称',current,'title',changed,{required:true,full:true});field(f,'目的地',current,'destination',changed,{required:true});
  field(f,'竖版海报素材',current,'cover_asset_id',changed,{choices:options(assets,a=>(a.author||'素材')+' · '+(a.license||a.id)+' · '+(a.status==='verified'?'已核验':'待核验')),required:true});
  field(f,'天数',current,'days',changed,{type:'number',min:1,max:60,required:true});field(f,'晚数',current,'nights',changed,{type:'number',min:0,max:60,required:true});
  field(f,'承办旅行社',current,'agency_id',()=>{current.agreement_id=agreements.items.find(v=>v.agency_id===current.agency_id&&v.status==='active')?.id||'';changed();drawEditor()},{choices:options(agencies.items,a=>a.name||a.contract_entity),required:true});
  field(f,'渠道合作授权',current,'agreement_id',changed,{choices:options(agreements.items.filter(a=>a.agency_id===current.agency_id),a=>(a.channels||[]).join(' · ')+' / '+String(a.valid_until).slice(0,10)),required:true});
  field(f,'线路介绍',current,'description',changed,{required:true,full:true,multiline:true});field(f,'适合人群',current,'suitable_for',changed,{full:true});
  for(const [k,label] of [['includes','费用包含'],['excludes','费用不含'],['cancellation_policy','退改规则'],['contract_template','合同条款']])field(f,label,current,k,changed,{required:true,multiline:true});
  changeNote(f);submitButton(f,current.id?'保存线路资料':'创建草稿','product');
 }
 function drawDays(f){
  const n=Number(current.days)||1;while(docs.length<n)docs.push(dayDefaults());dayIndex=Math.min(dayIndex,n-1);
  const choose=el('div','tw-days tw-full');docs.slice(0,n).forEach((d,i)=>{const b=action('第 '+(i+1)+' 天',()=>{dayIndex=i;drawEditor();drawPhone()});if(i===dayIndex)b.setAttribute('aria-current','page');choose.append(b)});f.append(choose);
  const d=docs[dayIndex];for(const [key,name] of [['title','当天主题'],['source','行程资料来源'],['transport','交通'],['accommodation','住宿'],['meals','餐食']])field(f,name,d,key,changed,{required:true,full:key==='title'});
  const reveal=el('div','tw-full tw-blockhead');reveal.append(el('h3','','沿途停靠与图文'),action('添加停靠点',()=>{d.stops.push({name:'',description:'',source:''});changed();drawEditor()}));f.append(reveal);
  d.stops.forEach((stop,i)=>{const g=el('fieldset','tw-stop tw-full');g.append(el('legend','','停靠 '+(i+1)));field(g,'地点',stop,'name',changed,{required:true});field(g,'资料来源',stop,'source',changed);field(g,'图文说明',stop,'description',changed,{multiline:true,full:true});field(g,'配图',stop,'media_asset_id',changed,{choices:options(assets.filter(a=>a.status==='verified'||a.id===stop.media_asset_id),a=>a.author+' · '+a.license,'不配图')});
   const tools=el('div','tw-actions');if(i)tools.append(action('上移',()=>{[d.stops[i-1],d.stops[i]]=[d.stops[i],d.stops[i-1]];changed();drawEditor()}));if(d.stops.length>1)tools.append(action('移除',()=>{d.stops.splice(i,1);changed();drawEditor()}));g.append(tools);f.append(g)});
  changeNote(f);submitButton(f,'保存每日行程','days');
 }
 function drawDates(f){
  const picker=el('div','tw-days tw-full');deps.forEach((d,i)=>{const b=action(d.start_date||'新班期',()=>{if(!clean())return;const snapshot=original;selectCandidate(snapshot);depIndex=i;drawEditor();drawPhone()});if(i===depIndex)b.setAttribute('aria-current','page');picker.append(b)});picker.append(action('添加班期',()=>{if(!clean())return;deps.push({start_date:'',end_date:'',price_cents:null,price_valid_until:'',min_people:1,conditions:'',meeting_point:'',status:'unverified'});depIndex=deps.length-1;dirty=true;drawEditor();drawPhone()}));f.append(picker);
  const d=deps[depIndex];if(!d)return;const amount={price:d.price_cents==null?'':d.price_cents/100,valid:asLocal(d.price_valid_until)};
  field(f,'出发日期',d,'start_date',changed,{type:'date',required:true});field(f,'结束日期',d,'end_date',changed,{type:'date',required:true});
  field(f,'每人价格（元）',amount,'price',v=>{d.price_cents=v===''?null:Math.round(Number(v)*100);changed()},{type:'number',min:0,step:'.01'});
  field(f,'报价有效期',amount,'valid',v=>{d.price_valid_until=v?new Date(v).toISOString():'';changed()},{type:'datetime-local'});
  field(f,'最低成团人数',d,'min_people',changed,{type:'number',min:1,required:true});field(f,'集合地点',d,'meeting_point',changed,{required:true});field(f,'成团与服务条件',d,'conditions',changed,{full:true,multiline:true,required:true});
  changeNote(f);submitButton(f,'保存班期草稿','dates');
  if(d.id&&isAdmin){const g=el('div','tw-full');g.append(el('h3','','班期核验'));f.append(g);field(f,'旅行社确认凭证',{evidence},'evidence',v=>{evidence=v},{full:true});submitButton(f,'核验并开放班期','verify')}
 }
 function drawRelease(f){
  f.append(el('p','tw-help tw-full','当前状态 · '+(statusName[current.status]||current.status)));
  const pendingDays=docs.filter(d=>d.title&&d.source&&d.stops?.length).length,verified=deps.filter(d=>d.status==='open'&&new Date(d.price_valid_until)>new Date()).length;
  f.append(el('p','tw-full','分日行程 '+pendingDays+' / '+current.days+' 天 · 有效班期 '+verified+' 个'));
  changeNote(f);
  const choices=({draft:[['reviewing','提交审核']],reviewing:[...(isAdmin?[['published','发布线路']]:[]),['draft','退回草稿']],published:[['offline','下架线路']],offline:[['draft','恢复草稿']]})[current.status]||[];
  choices.forEach(([k,v])=>submitButton(f,v,k));
 }
 function drawEditor(){editor.replaceChildren();if(!current){editor.append(el('p','tw-help','从左侧选择线路，或新建一条草稿。'));return}
  const h=el('div','tw-section-title');h.append(el('h2','',current.title||'新线路'),el('small','tw-edited',dirty?'有未保存的修改':statusName[current.status]||'草稿'));editor.append(h,tabs());
  const f=form();({product:drawProduct,days:drawDays,dates:drawDates,release:drawRelease})[tab](f)
 }
 function drawPhone(){preview.replaceChildren();preview.append(el('h2','','手机预览'));if(!current)return;
  const phone=el('div','tw-phone');phone.append(el('div','tw-notch'));const page=el('div','tw-phone-body'),image=assets.find(a=>a.id===current.cover_asset_id),d=deps[depIndex],poster=el('div','tw-poster');
  photo(poster,image?.url||current.cover_url);poster.append(el('small','tw-poster-meta',(current.destination||'目的地')+' ─ '+(current.days||1)+' 天'),el('b','tw-poster-name',current.destination||'目的地'),el('span','tw-price',price(d)+(d?.price_cents!=null?' / 人':'')));
  page.append(poster,el('small','tw-supplier',(agencies.items.find(a=>a.id===current.agency_id)?.name||current.contract_entity||'旅行社')+' 承办'),el('h3','',current.title||'线路名称'),el('p','',current.description||''));
  for(const [i,day] of docs.entries()){const block=el('div','tw-phone-day');block.append(el('small','','第 '+(i+1)+' 天'),el('b','',day.title||'当天行程'));for(const s of day.stops||[]){const img=assets.find(a=>a.id===s.media_asset_id);if(img)photo(block,img.url);if(s.name)block.append(el('strong','',s.name));if(s.description)block.append(el('p','',s.description))}page.append(block)}
  phone.append(page);preview.append(phone)
 }
 function draw(){drawList();drawEditor();drawPhone()}
 async function write(kind){if(busy)return;const id=current.id,base='/admin/tours'+(id?'/'+encode(id):''),d=deps[depIndex];let next=id;
  if(!reason.trim()){message('请填写本次变更说明');return}
  busy=true;editor.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   if(kind==='product'){
    if(current.nights>current.days)throw Error('晚数不能大于天数');
    const body={};for(const key of ['title','destination','agency_id','agreement_id','cover_asset_id','days','nights','description','suitable_for','includes','excludes','cancellation_policy','contract_template'])body[key]=current[key]??'';
    const r=await api(base,id?'PATCH':'POST',{...body,highlights:current.highlights||[],...(id?{version:current.version}:{}),reason});next=r.item.id;
   }else if(kind==='days'){
    if(docs.some(d=>!d.title||!d.source||!d.transport||!d.accommodation||!d.meals||!d.stops?.length||d.stops.some(s=>!s.name)))throw Error('请补齐各日主题、来源、交通、食宿及停靠点');
    await api(base+'/itinerary','PUT',{days:docs,version:current.version,reason});
   }else if(kind==='dates'){
    const {start_date,end_date,min_people,conditions,meeting_point,price_cents,price_valid_until}=d;
    await api(d.id?'/admin/tour-departures/'+encode(d.id):base+'/departures',d.id?'PATCH':'POST',{start_date,end_date,min_people,conditions,meeting_point,price_cents,price_valid_until:price_valid_until||null,reason});
   }else if(kind==='verify'){if(dirty)throw Error('请先保存班期的修改，再核验实际报价');if(!evidence.trim())throw Error('请填写旅行社确认凭证');await api('/admin/tour-departures/'+encode(d.id)+'/verify','POST',{status:'open',evidence,reason})}
   else{if(kind==='offline'&&!window.confirm('下架后该线路将停止对外展示，确认继续？'))return;await api(base+'/status','POST',{status:kind,reason})}
   const refreshed=await api('/admin/tours');if(!ctx.current())return;products=refreshed.items;dirty=false;await open(next,true);message('已保存 · '+(statusName[current.status]||'线路更新'));
  }catch(err){message(err.message)}finally{busy=false;if(ctx.current())drawEditor()}
 }
 drawList();const initial=products.find(x=>x.id===ctx.initialId)||products[0];if(initial)await open(initial.id,true);else create();
}

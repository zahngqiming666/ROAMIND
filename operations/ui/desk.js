import {showTourWorkspace} from './tour-workspace.js';
import {showCatalogMaintenance,showCustomerMaintenance} from './catalog-maintenance.js';
import {showFeaturedJournal} from './featured-journal.js';
import {projectEditor,wireProjectPreview} from './project-editor.js';
import {editCover} from './project-cover.js';
const $=s=>document.querySelector(s);
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
const views={maintenance:'资源维护',customers:'用户资料维护',tours:'精选路线',featured:'手机端精选手账',work:'业务工作台',profile:'项目资料',visit:'到访与核销',departure:'团期与名额',review:'服务反馈'};
const kinds={task:'供应商待办',visit:'到访核销',departure:'团期',resource:'体验资源',review:'服务反馈',inquiry:'预约咨询',enrollment:'跟团报名'};
const statuses={awaiting_response:'待回复',submitted:'已提交',open:'开放报名',closed:'已关闭',confirmed:'已确认',fulfilling:'履约中',completed:'已完成',cancelled:'已取消',reviewed:'已评价',pending_inquiry:'待询价',awaiting_supplier:'待供应商确认',bookable:'可申请预订',consultation:'可咨询',draft:'草稿',review:'待审核',returned:'已退回',published:'已发布',hidden:'已隐藏',processing:'处理中',agency_confirmed:'旅行社已确认',ordered:'已建单',active:'已核验',pending:'待核验',suspended:'已暂停',rejected:'已拒绝',unverified:'待核验',available:'可用',needs_info:'待补充'};
const statusText=x=>x==='pending_tasks'?'待处理':statuses[x]||x;
const state={view:'work',tenant:'',me:null,work:null,profile:null,q:'',kind:'',status:'',offset:0,serial:0,cols:{day:true,amount:true,status:true},theme:localStorage.getItem('roamind.ops.theme')||'dark'};
const pending=new Map();
function theme(){
 document.documentElement.dataset.theme=state.theme;
 $('#theme').textContent={system:'跟随系统',light:'浅色',dark:'深色'}[state.theme];
}
$('#theme').onclick=()=>{state.theme=({system:'light',light:'dark',dark:'system'})[state.theme];localStorage.setItem('roamind.ops.theme',state.theme);theme()};
theme();
function keyFor(key){return 'roamind.ops.'+state.me.user.id+'.'+state.tenant+'.'+key}
function remember(key,value){localStorage.setItem(keyFor(key),JSON.stringify(value))}
function recall(key){try{return JSON.parse(localStorage.getItem(keyFor(key)))}catch{return null}}
async function api(path,method='GET',body){
 const headers={};
 const token=sessionStorage.getItem('yx-token');if(token)headers.Authorization='Bearer '+token;
 let signature;
 if(body){
  signature=method+path+JSON.stringify(body);headers['Content-Type']='application/json';
  if(!pending.has(signature))pending.set(signature,crypto.randomUUID());
  headers['Idempotency-Key']=pending.get(signature);
 }
 const res=await fetch('/api/v1'+path,{method,headers,credentials:'same-origin',body:body?JSON.stringify(body):undefined,cache:'no-store'});
 const data=await res.json();
 if(!res.ok){if(res.status<500)pending.delete(signature);throw Error(data.error?.message||'请求失败，请刷新重试')}
 pending.delete(signature);
 return data;
}
const endpoint=s=>'/desk/'+encodeURIComponent(state.tenant)+'/'+s;
const message=t=>{$('#feedback').textContent=t};
const panelMessage=t=>{$('#panelStatus').textContent=t};
function openPanel(title,html){$('#panel').dataset.kind=title.includes('详情')?'detail':'form';$('#panelTitle').textContent=title;$('#panelBody').innerHTML=html;panelMessage('');if(!$('#panel').open)$('#panel').showModal()}
$('#close').onclick=()=>$('#panel').close();
$('#panel').addEventListener('close',()=>{$('#panelBody').replaceChildren();panelMessage('')});
function bindForm(selector,fn){
 const form=$(selector);if(!form)return;
 form.onsubmit=async e=>{e.preventDefault();const button=e.submitter;if(button)button.disabled=true;
  try{await fn(Object.fromEntries(new FormData(form)),button?.value)}catch(err){($('#panel').open?panelMessage:message)(err.message)}
  finally{if(button)button.disabled=false}
 };
}
function formField(key,label,value='',type='text',required=false){
 const caption=esc(label)+(required?' *':'');
 return '<label>'+caption+(type==='textarea'?'<textarea name="'+key+'" '+(required?'required':'')+'>'+esc(value)+'</textarea>':'<input name="'+key+'" type="'+type+'" value="'+esc(value)+'" '+(type==='number'?'min="0" step="1"':'')+' '+(required?'required':'')+'>')+'</label>';
}
const compactNav=matchMedia('(max-width:700px)');
compactNav.addEventListener('change',()=>{$('#more').open=!compactNav.matches});
function links(){
 $('#more').open=!compactNav.matches;
 const staff=state.me?.staff, tenant=state.me?.items.find(x=>x.id===state.tenant);
 const items=[...(staff?[['运营总览','/#admin'],['产品与线路','/#studio/tours'],['订单与售后','/#admin/orders'],['工单授权查阅','/support.html?desk=1'],['内容运营','/#content-admin/home'],['地脉分析','/#operations']]:[]),...(state.me?.is_admin?[['模型策略与用量','/model-operations.html']]:[]),...(tenant?[['供应商履约','/#service-provider']]:[]),['返回游心','/']];
 $('#links').innerHTML=items.map(([name,href])=>'<a href="'+href+'">'+name+'</a>').join('');
}
async function init(){
 const serial=++state.serial;
 try{
  const data=await api('/desk/tenants');if(serial!==state.serial)return;state.me=data;
  document.querySelector('[data-view=featured]').hidden=!data.is_admin;
  for(const view of ['maintenance','customers'])document.querySelector('[data-view='+view+']').hidden=!data.is_admin;
  if(['maintenance','customers'].includes(state.view)&&!data.is_admin)state.view='work';
  let canTours=data.is_admin;
  if(data.staff&&!canTours){try{await api('/admin/tours');canTours=true}catch{} if(serial!==state.serial)return}
  document.querySelector('[data-view=tours]').hidden=!canTours;
  if(state.view==='tours'&&!canTours)state.view='work';
  if(state.view==='featured'&&!data.is_admin)state.view='work';
  if(!data.items.some(t=>t.id===state.tenant))state.tenant=data.items[0]?.id||'';
  $('#tenant').innerHTML=data.items.length?data.items.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join(''):'<option>暂无已授权项目</option>';
  $('#tenant').disabled=!data.items.length;$('#tenant').value=state.tenant;links();
  $('#account').innerHTML=esc(data.user.name)+(data.local_demo?' · 本地测试':'');
  if(data.local_demo&&!data.is_admin){const button=document.createElement('button');button.textContent='本地运营身份';button.onclick=async()=>{try{const r=await fetch('/dev/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({persona:'admin'})});if(!r.ok)throw Error('身份切换失败');location.reload()}catch(e){message(e.message)}};$('#account').append(button)}
  await load();
 }catch(e){message(e.message);$('#content').setAttribute('aria-busy','false');$('#content').innerHTML='<p><a href="/">前往游心登录</a></p>'}
}
function resetFilters(){state.kind='';state.status='';state.q='';state.offset=0}
$('#tenant').onchange=e=>{state.tenant=e.target.value;resetFilters();$('#panel').close();links();load()};
$('#refresh').onclick=()=>init();
document.querySelectorAll('[data-view]').forEach(el=>el.onclick=()=>{state.view=el.dataset.view;resetFilters();load()});
function newSupplier(){
 openPanel('登记企业','<form id="supplierForm" class="fields">'+[['name','项目或企业简称'],['legal_name','经营主体全称'],['destination','目的地或覆盖范围'],['contact','业务联系渠道']].map(([k,v])=>formField(k,v,'','text',true)).join('')+'<button class="primary">保存企业档案</button></form>');
 bindForm('#supplierForm',async values=>{const r=await api('/admin/suppliers','POST',values);state.tenant=r.item.id;$('#panel').close();await init();message('已建立档案，可在平台供应商管理中核验。')});
}
async function load(){
 const serial=++state.serial;message('');
 document.querySelectorAll('[data-view]').forEach(el=>{if(el.dataset.view===state.view)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
 document.body.dataset.view=state.view;
 $('#heading').textContent=views[state.view];$('#location').textContent=state.me?.items.find(t=>t.id===state.tenant)?.destination||'游心 · 地脉';
 if(!state.tenant&&!['featured','tours','maintenance','customers'].includes(state.view)){$('#content').innerHTML='<section class="empty"><h2>暂无已授权项目</h2><p>'+(state.me?.is_admin?'先登记企业，再核验资质和配置可供服务。':'获得项目成员授权后，即可在这里处理业务。')+'</p>'+(state.me?.is_admin?'<button class="primary" id="createTenant">登记企业</button>':'')+'</section>';$('#content').setAttribute('aria-busy','false');$('#createTenant')?.addEventListener('click',newSupplier);return}
 $('#content').setAttribute('aria-busy','true');
 try{
  if(state.view==='maintenance'){
   $('#location').textContent='游心 · 资源维护';
   await showCatalogMaintenance($('#content'),{api,message,current:()=>serial===state.serial,openTour:id=>{state.tourFocus=id;state.view='tours';load()}});
  }else if(state.view==='customers'){
   $('#location').textContent='游心 · 用户资料与授权';
   await showCustomerMaintenance($('#content'),{api,message,current:()=>serial===state.serial});
  }else if(state.view==='tours'){
   $('#location').textContent='游心 · 旅行社渠道';
   const list=await api('/admin/tours');if(serial!==state.serial)return;
   await showTourWorkspace($('#content'),{api,message,isAdmin:state.me.is_admin,initialId:state.tourFocus,current:()=>serial===state.serial},list);
  }else if(state.view==='featured'){
   $('#location').textContent='游心 · 全平台内容';
   const data=await api('/desk/featured-journal');if(serial!==state.serial)return;
   showFeaturedJournal($('#content'),data,{api,message});
  }else if(state.view==='profile'){
   const data=await api(endpoint('profile'));if(serial!==state.serial)return;state.profile=data;drawProfile();
  }else{
   const params=new URLSearchParams({q:state.q,status:state.status,kind:state.view==='work'?state.kind:state.view,offset:String(state.offset),limit:'30'});
   const data=await api(endpoint('work')+'?'+params);if(serial!==state.serial)return;state.work=data;state.cols={day:true,status:true,amount:true,...recall('columns')};drawWork();
  }
 }catch(e){if(serial!==state.serial)return;message(e.message);$('#content').innerHTML='<p>未能读取这个项目。</p>'}
 finally{if(serial===state.serial)$('#content').setAttribute('aria-busy','false')}
}
const fmtMoney=v=>v==null?'—':new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'}).format(v/100);
function drawWork(){
 const {items,total,counts}=state.work,summary=(kind,states)=>counts.filter(x=>x.kind===kind&&(!states||states.includes(x.status))).reduce((n,x)=>n+x.n,0);
 const options=(pairs,value)=>pairs.map(([v,l])=>'<option value="'+esc(v)+'" '+(v===value?'selected':'')+'>'+esc(l)+'</option>').join('');
 const statusesForView=new Set(counts.filter(x=>state.view==='work'&&!state.kind||x.kind===(state.kind||state.view)).map(x=>x.status));
 if(state.status)statusesForView.add(state.status);
 const columns=Object.entries(state.cols).filter(([,on])=>on).map(([k])=>k);
 const labels={day:'日期',amount:'金额',status:'状态'};
 function cell(r,k){if(k==='amount')return fmtMoney(r.amount);if(k==='status')return statusText(r.status);return (r.day||'—').slice(0,10)}
 const metrics=[['待处理任务',summary('task',['awaiting_response','escalated','received'])],['待到访预约',summary('visit',['confirmed'])],['开放班期',summary('departure',['open'])]];
 $('#content').innerHTML=(state.view==='work'?'<section class="metrics" aria-label="项目概览">'+metrics.map(([l,n],i)=>'<button type="button" class="metric" data-work-queue="'+i+'"><small>'+l+'</small><strong>'+n+'</strong><span aria-hidden="true">↗</span></button>').join('')+'</section>':'')+'<section class="work-list"><div class="row-tools"><h2>业务明细</h2><div class="actions"><button id="saveFilter">保存筛选</button><button id="restoreFilter">恢复筛选</button><button id="export">导出 CSV</button>'+(state.view==='departure'&&['manager','admin'].includes(state.work.role)?'<button id="batch">批量维护名额</button>':'')+'</div></div>'+
 '<form class="filters" id="filters"><label>搜索<input type="search" name="q" placeholder="名称、业务编号或备注" value="'+esc(state.q)+'" maxlength="120"></label>'+
 (state.view==='work'?'<label>业务类型<select name="kind">'+options([['','全部类型'],...Object.entries(kinds)],state.kind)+'</select></label>':'')+
 '<label>状态<select name="status">'+options([['','全部状态'],...Array.from(statusesForView,s=>[s,statusText(s)])],state.status)+'</select></label><button class="primary">筛选</button></form>'+
 '<details class="columns"><summary>显示字段</summary>'+Object.entries(labels).map(([k,v])=>'<label><input type="checkbox" data-col="'+k+'" '+(state.cols[k]?'checked':'')+'>'+v+'</label>').join('')+'</details>'+
 (items.length?'<div class="scroll"><table><thead><tr><th scope="col">业务名称</th><th scope="col">类型</th>'+columns.map(k=>'<th scope="col">'+labels[k]+'</th>').join('')+'</tr></thead><tbody>'+items.map((r,i)=>'<tr><td><button class="record" data-row="'+i+'">'+esc(r.title)+'</button></td><td>'+esc(kinds[r.kind])+'</td>'+columns.map(k=>'<td class="'+(k==='status'?'status':'')+'" data-label="'+labels[k]+'">'+(k==='status'?'<span class="state-label">'+esc(cell(r,k))+'</span>':esc(cell(r,k)))+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<div class="empty"><h3>没有符合条件的业务</h3><p>可修改筛选，或前往相应业务入口登记资源和接收需求。</p></div>')+
 '<div class="pager"><span class="meta">共 '+total+' 条 · 第 '+(Math.floor(state.offset/30)+1)+' 页</span><button id="prev" '+(!state.offset?'disabled':'')+'>上一页</button><button id="next" '+(state.offset+30>=total?'disabled':'')+'>下一页</button></div></section>';
 document.querySelectorAll('[data-work-queue]').forEach(el=>el.onclick=()=>{
   const queue=[['task','pending_tasks'],['visit','confirmed'],['departure','open']][Number(el.dataset.workQueue)];
   resetFilters();state.view='work';[state.kind,state.status]=queue;load();
 });
 bindForm('#filters',async v=>{state.q=v.q;state.status=v.status;state.kind=v.kind||'';state.offset=0;await load()});
 $('#saveFilter').onclick=()=>{remember('filter.'+state.view,{q:state.q,status:state.status,kind:state.kind});message('已保存本项目当前筛选。')};
 $('#restoreFilter').onclick=()=>{const f=recall('filter.'+state.view);if(!f){message('还没有保存过筛选。');return}Object.assign(state,{q:f.q,status:f.status,kind:f.kind,offset:0});load()};
 document.querySelectorAll('[data-col]').forEach(el=>el.onchange=()=>{state.cols[el.dataset.col]=el.checked;remember('columns',state.cols);drawWork();$('.columns').open=true});
 $('#next').onclick=()=>{state.offset+=30;load()};$('#prev').onclick=()=>{state.offset=Math.max(0,state.offset-30);load()};
 document.querySelectorAll('[data-row]').forEach(el=>el.onclick=()=>detail(items[Number(el.dataset.row)]).catch(e=>message(e.message)));
 $('#batch')?.addEventListener('click',()=>batchPanel().catch(e=>message(e.message)));
 $('#export').onclick=()=>exportCsv().catch(e=>message(e.message));
}
async function batchPanel(){
 const serial=state.serial;
 const {rows}=await api(endpoint('allocations'));
 if(state.serial!==serial)return;
 openPanel('批量维护名额','<p>下载当前班期的 JSON 模板，填写配额及依据，再导入核对。模板最多包含 100 个班期。只保留本次需要修改的行。</p><button id="template">下载项目模板</button><form id="batchForm" class="fields"><label>选择已填写的模板<input type="file" id="batchFile" required accept=".json,application/json"></label><div id="batchPreview"></div><button class="primary" disabled>确认导入配额</button></form>');
 $('#template').onclick=()=>{const file=new Blob([JSON.stringify({rows},null,2)],{type:'application/json'});const u=URL.createObjectURL(file),a=document.createElement('a');a.href=u;a.download='班期配额.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500)};
 let imported=null;
 $('#batchFile').onchange=async e=>{
   const button=$('#batchForm button');button.disabled=true;imported=null;$('#batchPreview').replaceChildren();
   try{
    const file=e.target.files[0];if(!file||file.size>128000)throw Error('请选择小于 128 KB 的 JSON 模板');
    const obj=JSON.parse(await file.text());
    if(!Array.isArray(obj.rows)||!obj.rows.length||obj.rows.length>100)throw Error('请填写 1 至 100 个班期');
    const items=obj.rows.map(r=>{
      if(!r||typeof r.departure_id!=='string'||!Number.isInteger(r.version)||!Number.isInteger(r.capacity)||r.capacity<0||typeof r.evidence!=='string'||!r.evidence.trim())throw Error('请检查班期编号、版本、配额和依据');
      return {departure_id:r.departure_id,capacity:r.capacity,evidence:r.evidence,version:r.version};
    });
    $('#batchPreview').innerHTML='<p>请核对 '+items.length+' 项变更</p><ul>'+items.map(r=>'<li>'+esc(r.departure_id)+' · '+r.capacity+' 位 · '+esc(r.evidence)+'</li>').join('')+'</ul>';
    imported=items;button.disabled=false;panelMessage('');
   }catch(err){panelMessage(err.message)}
 };
 bindForm('#batchForm',async()=>{if(!imported)throw Error('请先核对模板');const r=await api(endpoint('allocations'),'POST',{rows:imported});$('#panel').close();await load();message('已更新 '+r.updated+' 个班期的名额。')});
}
async function exportCsv(){
 const original=state.serial,kind=state.view==='work'?state.kind:state.view;
 const lines=[['业务编号','业务类型','业务名称','状态','日期','人民币分','备注']];
 let offset=0;
 for(;;){
  const data=await api(endpoint('work')+'?'+new URLSearchParams({q:state.q,status:state.status,kind,offset:String(offset),limit:'200'}));
  if(original!==state.serial)throw Error('工作区已变化，导出已停止');
  for(const r of data.items)lines.push([r.id,kinds[r.kind],r.title,statusText(r.status),r.day,r.amount,r.note]);
  offset+=data.items.length;if(!data.items.length||offset>=data.total)break;
 }
 const encode=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'};
 const blob=new Blob(['\uFEFF'+lines.map(row=>row.map(encode).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='地脉业务明细.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);message('已导出 '+(lines.length-1)+' 条业务。');
}
function drawProfile(){
 const {item,supplier,role}=state.profile;const values=item?.draft||{name:supplier.name,destination:supplier.destination};

 $('#content').innerHTML=projectEditor(state.profile,{esc,statusText,formField});
 wireProjectPreview({esc});
 const cover=editCover($('#profile'),values.cover);
 bindForm('#profile',async v=>{await api(endpoint('profile'),'PUT',{...v,...cover(),version:item?.version||0});await load();message('已保存项目草稿。')});
 document.querySelectorAll('[data-review]').forEach(el=>el.onclick=()=>{const action=el.dataset.review;
 openPanel(el.textContent,'<p>将处理当前保存的项目版本。</p><form id="reviewForm" class="fields">'+(action==='submit'?'':formField('note','处理依据','','textarea',true))+'<button class="primary">确认'+esc(el.textContent)+'</button></form>');
 bindForm('#reviewForm',async v=>{await api(endpoint('review'),'POST',{action,version:item.version,...v});$('#panel').close();await load();message('项目状态已更新。')});
 });$('#newSupplier')?.addEventListener('click',newSupplier);
}
async function detail(row){
 const serial=state.serial;
 const dataRows=(pairs)=>pairs.filter(([,value])=>value!=null&&value!=="").map(([label,value])=>"<div><dt>"+esc(label)+"</dt><dd>"+esc(value)+"</dd></div>").join("");
 let html=`<div class="record-hero"><p>${esc(kinds[row.kind])} · ${esc(statusText(row.status))}</p><h3>${esc(row.title)}</h3><div class="record-facts">${row.day?"<span>"+esc(row.day.slice(0,10))+"</span>":""}${row.amount!=null?"<span>"+esc(fmtMoney(row.amount))+"</span>":""}</div></div>`;
 const reference=`<details class="record-reference"><summary>业务凭据与编号</summary><dl>${dataRows([["业务编号",row.id],["备注",row.note],["最近更新",row.updated_at?.slice(0,10)]])}</dl></details>`;
 let allocation;
 if(row.kind==='departure'){
  allocation=(await api(endpoint('departures/'+encodeURIComponent(row.id)))).item;
  const available=allocation.capacity==null?'待核准':String(Math.max(0,allocation.capacity-allocation.occupied));
  html+='<div class="seat-ledger"><div><strong>'+esc(available)+'</strong><span>可用名额</span></div><div><strong>'+esc(allocation.occupied)+'</strong><span>已占用</span></div><div><strong>'+esc(allocation.capacity??'—')+'</strong><span>核准配额</span></div></div>';
  if(['admin','manager'].includes(state.work.role))html+='<form class="fields" id="capacityForm">'+formField('capacity','旅行社核准的平台名额',allocation.capacity??'','number',true)+formField('evidence','配额确认依据',allocation.evidence,'textarea',true)+'<button class="primary">保存名额</button></form>';
 }else if(row.kind==='visit'&&['confirmed','fulfilling'].includes(row.status)&&!['admin','viewer'].includes(state.work.role)){
  html+='<form id="visitForm" class="fields">'+(row.status==='confirmed'?formField('code','旅客出示的核销码','','text',true):formField('evidence','服务完成凭证','','textarea',true))+'<button class="primary">'+(row.status==='confirmed'?'核销并开始服务':'确认完成服务')+'</button></form>';
 }else{
  const paths={task:'/#service-provider',visit:'/#service-admin',resource:'/#admin/suppliers',inquiry:'/#admin/bookings',enrollment:'/#studio/tours'};
  if(paths[row.kind]&&(state.me.staff||row.kind==='task'))html+='<a class="button" href="'+paths[row.kind]+'">进入业务处理</a>';
 }
 if(serial!==state.serial)return;
 openPanel(kinds[row.kind]+'详情',html+reference);
 bindForm('#capacityForm',async v=>{await api(endpoint('departures/'+row.id),'PUT',{capacity:Number(v.capacity),evidence:v.evidence,version:allocation.version});$('#panel').close();await load();message('已保存平台配额。')});
 bindForm('#visitForm',async v=>{await api('/supplier/service-bookings/'+row.id+'/fulfill','POST',{action:row.status==='confirmed'?'start':'complete',...v});$('#panel').close();await load();message('履约状态已更新。')});
}
init();

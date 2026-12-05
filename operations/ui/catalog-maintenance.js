const labels={incomplete:'待完善',ready:'待发布',published:'已发布',disabled:'停用'};
const stateName={active:'正常',suspended:'已暂停',deactivated:'用户已停用',deleted:'已注销',hidden:'未发布',bookable:'可预约',consultation:'可咨询',draft:'草稿',reviewing:'审核中',published:'已发布',offline:'已下架'};
const e=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==''&&text!=null)n.textContent=text;return n};
const button=(text,run,cls='')=>{const n=e('button',cls,text);n.type='button';n.onclick=run;return n};
const encode=encodeURIComponent;
const json=value=>{try{return JSON.parse(value)}catch{return {}}};
const stamp=value=>{if(!value)return '尚未记录';const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString('zh-CN',{hour12:false}):String(value)};
const chinaDateTime=value=>{const d=new Date(value);return Number.isFinite(d.getTime())?new Date(d.getTime()+28800000).toISOString().slice(0,19):''};
const endpoint=(kind,id)=>'/admin/catalog-maintenance/'+kind+'/'+encode(id);
function field(host,label,name,value='',options={}){
 const box=e('label',options.full?'cm-full':'');box.append(e('span','',label));let input;
 if(options.choices){input=e('select');for(const [id,text] of options.choices)input.add(new Option(text,id))}
 else if(options.multiline){input=e('textarea');input.rows=options.rows||3}
 else{input=e('input');input.type=options.type||'text'}
 input.name=name;input.value=value??'';if(options.required)input.required=true;if(options.max)input.maxLength=options.max;if(options.min!=null)input.min=options.min;if(options.step)input.step=options.step;if(options.disabled)input.disabled=true;
 box.append(input);host.append(box);return input;
}
function messageBox(host){const n=e('p','cm-feedback');n.setAttribute('role','status');n.setAttribute('aria-live','polite');host.append(n);return n}
function note(host,text,cls='cm-note'){host.append(e('p',cls,text))}
function facts(host,items){const dl=e('dl','cm-facts');for(const [label,value] of items){dl.append(e('dt','',label),e('dd','',value||'未填写'))}host.append(dl);return dl}
function auditView(host,rows){
 const box=e('details','cm-audit');box.append(e('summary','','维护与授权记录 · '+rows.length));const list=e('ol');
 const names={'catalog.metadata_updated':'维护来源与负责人','catalog.service_updated':'编辑服务资料','catalog.service_publish':'发布服务','catalog.service_disable':'停用服务','catalog.duplicate_review':'重复线路人工核对','admin.customer_profile_updated':'维护用户资料','privacy.notification_consent':'用户修改通知授权','preferences.updated':'用户修改偏好与授权','sku.published':'服务发布核验','tour.created':'新建线路'};
 for(const row of rows){const li=e('li');li.append(e('b','',names[row.action]||row.action),e('small','',stamp(row.created_at)+' · '+(row.actor_name||'系统记录')));if(row.reason)li.append(e('p','',row.reason));list.append(li)}
 if(!rows.length)list.append(e('li','','尚无维护记录'));box.append(list);host.append(box);
}
async function submit(form,status,run,after){
 if(form.dataset.pending)return;form.dataset.pending='true';form.setAttribute('aria-busy','true');
 const controls=[...form.querySelectorAll('button')];for(const b of controls)b.disabled=true;status.textContent='正在保存，请稍候…';
 try{const result=await run();if(form.isConnected)await after(result)}catch(error){if(form.isConnected)status.textContent=error.message}
 finally{delete form.dataset.pending;form.removeAttribute('aria-busy');for(const b of controls)if(b.isConnected)b.disabled=false}
}

export async function showCatalogMaintenance(host,ctx){
 let kind='services',filter='',query='',data=null,selected=null,selectedId='',listSeq=0,detailSeq=0;
 const dirtyForms=new Set();
 const root=e('section','cm-root'),toolbar=e('form','cm-toolbar'),kindSelect=field(toolbar,'资源类型','kind',kind,{choices:[['services','在地行家'],['tours','精选路线']]}),search=field(toolbar,'搜索名称、区域或编号','q','',{type:'search'});
 toolbar.append(button('查询',()=>loadList(),'primary'));toolbar.onsubmit=event=>{event.preventDefault();loadList()};
 const queue=e('div','cm-queues'),workspace=e('div','cm-workspace'),directory=e('div','cm-directory'),detail=e('section','cm-detail');workspace.append(directory,detail);root.append(toolbar,queue,workspace);host.replaceChildren(root);
 const isCurrent=()=>ctx.current()&&root.isConnected;
 const mayLeave=()=>!dirtyForms.size||window.confirm('当前资料尚未保存，离开并放弃这些输入？');
 kindSelect.onchange=()=>{if(!mayLeave()){kindSelect.value=kind;return}kind=kindSelect.value;filter='';selected=null;selectedId='';dirtyForms.clear();++detailSeq;detail.replaceChildren();loadList()};
 async function loadList(){
  const seq=++listSeq;query=search.value.trim();directory.setAttribute('aria-busy','true');
  if(!directory.children.length)note(directory,'正在读取维护队列…');
  try{const result=await ctx.api('/admin/catalog-maintenance?'+new URLSearchParams({kind,q:query,state:filter}));if(!isCurrent()||seq!==listSeq)return;data=result;paintQueue();paintList();if(!selectedId&&result.items[0])await choose(result.items[0].id)}
  catch(error){if(isCurrent()&&seq===listSeq){ctx.message(error.message);directory.replaceChildren(e('p','cm-note','暂时无法读取，可点击查询重试。'))}}
  finally{if(isCurrent()&&seq===listSeq)directory.removeAttribute('aria-busy')}
 }
 function paintQueue(){
  queue.replaceChildren();const total=Object.values(data.counts).reduce((a,b)=>a+b,0);
  for(const [id,label] of [['','全部'],...Object.entries(labels)]){const b=button('',()=>{filter=id;loadList()},'cm-queue');b.append(e('small','',label),e('strong','',id?data.counts[id]:total));if(filter===id)b.setAttribute('aria-pressed','true');else b.setAttribute('aria-pressed','false');queue.append(b)}
  if(kind==='tours')queue.append(button('重复线路检查',duplicates,'cm-duplicate-toggle'));
 }
 function paintList(){
  directory.replaceChildren();const heading=e('div','cm-list-heading');heading.append(e('h2','',kind==='services'?'在地行家目录':'精选路线目录'),e('small','',data.items.length+' 条'));directory.append(heading);
  if(data.truncated)note(directory,'当前显示最近 300 条匹配记录，可用名称或区域继续定位。');
  for(const row of data.items){const card=button('',()=>choose(row.id),'cm-record');if(row.id===selectedId)card.setAttribute('aria-current','true');
   const top=e('div','cm-record-top');top.append(e('b','',row.title||'待补充名称'),e('span','cm-state',labels[row.state]));
   card.append(top,e('p','',row.destination+' · '+row.supplier_name),e('small','',row.owner_name+' · '+stamp(row.updated_at)));
   if(row.issue_count)card.append(e('small','cm-issue',(row.attention_required?'已发布资料需复核 · ':'')+row.issue_count+' 项待完善'));
   directory.append(card);
  }
  if(!data.items.length)note(directory,'这个队列暂时没有匹配记录。');
 }
 async function choose(id){
  if(id===selectedId&&selected||!mayLeave())return;const seq=++detailSeq;selectedId=id;selected=null;dirtyForms.clear();paintList();detail.setAttribute('aria-busy','true');detail.replaceChildren(e('p','cm-note','正在读取资料与发布检查…'));
  try{const result=await ctx.api(endpoint(kind,id));if(!isCurrent()||seq!==detailSeq)return;selected=result;drawDetail()}
  catch(error){if(isCurrent()&&seq===detailSeq){detail.replaceChildren(e('p','cm-note',error.message),button('重新读取',()=>{selectedId='';choose(id)}))}}
  finally{if(isCurrent()&&seq===detailSeq)detail.removeAttribute('aria-busy')}
 }
 function drawChecks(target,summary){target.replaceChildren();for(const item of summary.checks){const li=e('li',item.ok?'is-ready':'is-missing');li.append(e('span','cm-check-symbol',item.ok?'✓':'待办'),e('div','',item.label));if(!item.ok)li.append(e('small','',item.message));target.append(li)}}
 function drawDetail(){
  detail.replaceChildren();const ownSeq=detailSeq,ownId=selectedId,ownKind=kind,header=e('header','cm-detail-heading'),title=e('h2','',selected.summary.title||'待完善资料'),badge=e('span','cm-state',labels[selected.summary.state]);header.append(title,badge);detail.append(header);
  const info=e('div');facts(info,[['当前业务状态',stateName[selected.row.status]||selected.row.status],['来源',selected.summary.source],['负责人',selected.summary.owner_name],['最近维护',stamp(selected.summary.updated_at)]]);detail.append(info);
  const checklist=e('details','cm-checklist');checklist.open=!selected.summary.complete;const checkTitle=e('summary','','发布前检查 · '+selected.summary.issue_count+' 项待完善'),checks=e('ul');drawChecks(checks,selected.summary);checklist.append(checkTitle,checks);detail.append(checklist);
  const local=()=>isCurrent()&&detailSeq===ownSeq&&selectedId===ownId&&kind===ownKind;
  async function refresh(savedForm){const result=await ctx.api(endpoint(ownKind,ownId));if(!local())return false;selected=result;dirtyForms.delete(savedForm);title.textContent=result.summary.title||'待完善资料';badge.textContent=labels[result.summary.state];info.replaceChildren();facts(info,[['当前业务状态',stateName[result.row.status]||result.row.status],['来源',result.summary.source],['负责人',result.summary.owner_name],['最近维护',stamp(result.summary.updated_at)]]);drawChecks(checks,result.summary);checkTitle.textContent='发布前检查 · '+result.summary.issue_count+' 项待完善';auditHost.replaceChildren();auditView(auditHost,result.audit);await loadList();return local()}
  const meta=e('form','cm-form');meta.append(e('h3','cm-full','来源与负责人'));
  field(meta,'负责人','owner_id',selected.summary.owner_id||'',{choices:[['','暂未分配'],...selected.staff.map(x=>[x.id,x.name])]});
  field(meta,'来源资料或核对凭据','source',selected.summary.source,{multiline:true,max:2000});field(meta,'该项目已发布的小程序链接','mini_program_url',selected.metadata.mini_program_url||'',{full:true,max:2000});note(meta,'可留空。仅填写微信平台已生成的真实 HTTPS URL Link；留空时公开页显示未启用。','cm-note cm-full');field(meta,'本次维护依据','reason','',{required:true,full:true,max:2000});
  meta.append(button('保存来源与负责人',()=>meta.requestSubmit(),'primary'));const metaStatus=messageBox(meta);detail.append(meta);
  meta.oninput=()=>dirtyForms.add(meta);meta.onsubmit=event=>{event.preventDefault();const values=Object.fromEntries(new FormData(meta));submit(meta,metaStatus,()=>ctx.api(endpoint(ownKind,ownId)+'/metadata','PUT',{...values,owner_id:values.owner_id||null,version:selected.row.version,metadata_version:selected.metadata.version}),async()=>{if(await refresh(meta))metaStatus.textContent='来源、负责人和小程序链接已保存；发布状态保持原样。'})};
  if(ownKind==='services'){
   const row=selected.row,d=json(row.details),form=e('form','cm-form');form.append(e('h3','cm-full','服务资料'));
   note(form,'资料修改后会回到待发布状态，既有预约和订单保留。','cm-note cm-full');
   for(const [key,label,max] of [['title','服务名称',150],['destination','覆盖区域',100],['category','服务类别',50]])field(form,label,key,row[key],{max});
   field(form,'服务说明','description',row.description,{multiline:true,full:true,max:5000});field(form,'时长（分钟）','duration_minutes',row.duration_minutes,{type:'number',min:1,required:true});field(form,'最多接待人数','capacity',row.capacity,{type:'number',min:1,required:true});field(form,'参考价格（元，可留空）','price',row.min_price_cents==null?'':row.min_price_cents/100,{type:'number',min:0,step:'0.01'});
   const names={image_url:'展示图片地址',image_source:'图片来源与授权依据',cancellation_policy:'取消规则',safety_notes:'安全说明',audience:'适用人群',booking_requirements:'预约要求'};
   for(const [key,label] of Object.entries(names))field(form,label,key,d[key]||'',{multiline:key!=='image_url',max:2000});
   field(form,'本次编辑依据','reason','',{required:true,full:true,max:2000});form.append(button('保存服务资料',()=>form.requestSubmit(),'primary'));const saveStatus=messageBox(form);detail.append(form);
   form.oninput=()=>dirtyForms.add(form);form.onsubmit=event=>{event.preventDefault();const values=Object.fromEntries(new FormData(form)),body={version:selected.row.version,metadata_version:selected.metadata.version,reason:values.reason,details:{}};
    for(const key of ['title','destination','category','description'])body[key]=values[key];for(const key of ['duration_minutes','capacity'])body[key]=Number(values[key]);body.min_price_cents=values.price===''?null:Math.round(Number(values.price)*100);for(const key of Object.keys(names))body.details[key]=values[key];
    submit(form,saveStatus,()=>ctx.api(endpoint('services',ownId),'PATCH',body),async()=>{if(await refresh(form))saveStatus.textContent='服务资料已保存，请核对发布前检查后再发布。'});
   };
   const publish=e('form','cm-form');publish.append(e('h3','cm-full','发布与停用'));
   field(publish,'发布方式','status','consultation',{choices:[['consultation','可咨询，人工确认'],['bookable','可申请预约']]});field(publish,'核验有效期（北京时间）','expires',chinaDateTime(selected.row.verification_expires_at||selected.row.supplier_expires_at),{type:'datetime-local',step:'1'});field(publish,'本次发布或停用依据','reason','',{required:true,full:true,max:2000});
   const publishButton=button('核验并发布',()=>publish.requestSubmit(),'primary'),disableButton=button('停用服务',async()=>{
    if(dirtyForms.size){publishStatus.textContent='请先保存当前资料，再停用服务。';return}if(!publish.reportValidity())return;if(!window.confirm('停用后将停止对外展示，已有预约与订单保留。确认继续？'))return;
    const values=Object.fromEntries(new FormData(publish));submit(publish,publishStatus,()=>ctx.api(endpoint('services',ownId)+'/status','POST',{version:selected.row.version,metadata_version:selected.metadata.version,action:'disable',reason:values.reason}),async()=>{if(await refresh())publishStatus.textContent='服务已停用，原记录与历史业务均已保留。'});
   });publish.append(publishButton,disableButton);const publishStatus=messageBox(publish);detail.append(publish);
   publish.onsubmit=event=>{event.preventDefault();if(dirtyForms.size){publishStatus.textContent='请先保存当前资料，再执行发布。';return}const values=Object.fromEntries(new FormData(publish));if(!values.expires){publishStatus.textContent='请选择核验有效期。';return}
    const expiry=new Date(values.expires+'+08:00');if(!Number.isFinite(expiry.getTime())){publishStatus.textContent='有效期格式不正确。';return}
    submit(publish,publishStatus,()=>ctx.api(endpoint('services',ownId)+'/status','POST',{version:selected.row.version,metadata_version:selected.metadata.version,action:'publish',status:values.status,expires_at:expiry.toISOString(),reason:values.reason}),async()=>{if(await refresh())publishStatus.textContent='已完成核验并发布。'});
   };
  }else{
   const actions=e('section','cm-tour-actions');note(actions,'线路图文、班期、核价和审核发布沿用现有线路编辑工作区。');actions.append(button('进入这条线路的编辑与发布',()=>{if(mayLeave())ctx.openTour(ownId)},'primary'));detail.append(actions);
  }
  const auditHost=e('div');auditView(auditHost,selected.audit);detail.append(auditHost);
 }
 async function duplicates(){
  if(!mayLeave())return;const seq=++detailSeq;selectedId='';selected=null;dirtyForms.clear();detail.replaceChildren(e('p','cm-note','正在核对重复线路…'));
  try{const result=await ctx.api('/admin/catalog-maintenance/duplicates?'+new URLSearchParams({q:query}));if(!isCurrent()||seq!==detailSeq)return;detail.replaceChildren(e('h2','','重复线路人工核对'));note(detail,'这里只给出核对建议。不会自动删除资料、合并订单或下架线路。');
   if(!result.groups.length)note(detail,'当前范围未发现同名同天数或相同停靠顺序的线路。');
   for(const group of result.groups){const section=e('section','cm-duplicate-group');section.append(e('h3','',group.reason));for(const item of group.items){const row=e('div','cm-duplicate-item');row.append(e('div','',item.title+' · '+item.destination+' · '+(stateName[item.status]||item.status)),button('维护这条',()=>choose(item.id)));section.append(row)}
    const form=e('form','cm-form');field(form,'人工核对结论','decision','keep_separate',{choices:[['keep_separate','分别保留'],['recommend_merge','建议人工合并资料'],['recommend_offline','建议人工下架核对']]});field(form,'核对依据','reason','',{multiline:true,required:true});form.append(button('记录核对建议',()=>form.requestSubmit(),'primary'));const status=messageBox(form);section.append(form);detail.append(section);
    form.onsubmit=event=>{event.preventDefault();const values=Object.fromEntries(new FormData(form));submit(form,status,()=>ctx.api('/admin/catalog-maintenance/duplicate-reviews','POST',{...values,ids:group.items.map(x=>x.id)}),async()=>{status.textContent='建议已记录；原线路、班期和订单均未改变。'})};
   }
   if(result.reviews.length){const previous=e('details','cm-audit');previous.append(e('summary','','已有人工结论 · '+result.reviews.length));for(const review of result.reviews)note(previous,stamp(review.reviewed_at)+' · '+({keep_separate:'分别保留',recommend_merge:'建议人工合并资料',recommend_offline:'建议人工下架核对'}[review.decision]||review.decision)+' · '+review.reason);detail.append(previous)}
  }catch(error){if(isCurrent()&&seq===detailSeq)detail.replaceChildren(e('p','cm-note',error.message))}
 }
 await loadList();
}

export async function showCustomerMaintenance(host,ctx){
 let offset=0,seq=0,selectedId='',detailSeq=0,dirty=false;
 const root=e('section','cm-root'),toolbar=e('form','cm-toolbar'),search=field(toolbar,'用户姓名或编号','q','',{type:'search'}),state=field(toolbar,'账号状态','status','',{choices:[['','全部'],['active','正常'],['suspended','已暂停'],['deactivated','用户已停用'],['deleted','已注销']]}),workspace=e('div','cm-workspace'),directory=e('div','cm-directory'),detail=e('section','cm-detail');workspace.append(directory,detail);toolbar.append(button('查询',()=>{offset=0;load()},'primary'));root.append(toolbar,workspace);host.replaceChildren(root);
 const current=()=>ctx.current()&&root.isConnected;toolbar.onsubmit=event=>{event.preventDefault();offset=0;load()};
 async function load(){const own=++seq;directory.setAttribute('aria-busy','true');try{const result=await ctx.api('/admin/customer-maintenance?'+new URLSearchParams({q:search.value.trim(),status:state.value,offset:String(offset),limit:'30'}));if(!current()||own!==seq)return;directory.replaceChildren();
   for(const row of result.items){const b=button('',()=>choose(row.id),'cm-record');if(row.id===selectedId)b.setAttribute('aria-current','true');b.append(e('b','',row.name),e('p','',stateName[row.status]||row.status),e('small','','手机号未绑定 · '+stamp(row.updated_at)));directory.append(b)}
   if(!result.items.length)note(directory,'没有符合条件的用户。');const pager=e('div','cm-pager'),previous=button('上一页',()=>{offset=Math.max(0,offset-30);load()}),next=button('下一页',()=>{offset+=30;load()});previous.disabled=offset===0;next.disabled=offset+30>=result.total;pager.append(previous,e('span','','共 '+result.total+' 人'),next);directory.append(pager);if(!selectedId&&result.items[0])await choose(result.items[0].id);
  }catch(error){if(current()&&own===seq)ctx.message(error.message)}finally{if(current()&&own===seq)directory.removeAttribute('aria-busy')}}
 async function choose(id){if(id===selectedId&&detail.querySelector('h2'))return;if(dirty&&!window.confirm('当前用户资料尚未保存，离开并放弃这些输入？'))return;const own=++detailSeq;selectedId=id;dirty=false;detail.replaceChildren(e('p','cm-note','正在读取有限用户资料…'));try{const result=await ctx.api('/admin/customer-maintenance/'+encode(id));if(!current()||own!==detailSeq)return;let item=result.item;const heading=e('h2','',item.name),info=e('div'),auditHost=e('div');detail.replaceChildren(heading,info);
   const paintInfo=()=>{heading.textContent=item.name;info.replaceChildren();facts(info,[['账号来源',item.account_type],['账号状态',stateName[item.status]||item.status],['手机号绑定','未绑定'],['业务联系电话',item.phone.masked_contact?item.phone.masked_contact+' · 未核验':'未留存'],['最近更新',stamp(item.updated_at)]]);note(info,item.phone.notice)};paintInfo();
   const consent=e('section','cm-consent');consent.append(e('h3','','用户授权 · 只读'));facts(consent,[['定位',item.consent.location?'已授权':'未授权'],['推荐历史',item.consent.history?'已授权':'未授权'],['微信提醒',item.consent.notifications.wechat?'已授权':'未授权'],['短信提醒',item.consent.notifications.sms?'已授权':'未授权']]);note(consent,'维护人员不能在此替用户开启授权或核验手机号。');detail.append(consent);
   if(item.deletion)note(detail,'账号已有注销流程：'+item.deletion.status+'；此页不改变该流程。');
   if(item.editable){const form=e('form','cm-form');form.append(e('h3','cm-full','维护资料'));field(form,'姓名或昵称','name',item.name,{required:true,max:80});field(form,'账号状态','status',item.status,{choices:[['active','正常'],['suspended','已暂停']],disabled:item.staff_account});field(form,'常用目的地','destination',item.preferences.destination,{max:100});field(form,'旅行兴趣（以顿号或逗号分隔）','interests',item.preferences.interests.join('、'));field(form,'本次维护依据','reason','',{multiline:true,required:true,full:true,max:2000});form.append(button('保存用户资料',()=>form.requestSubmit(),'primary'));const status=messageBox(form);detail.append(form);
    form.oninput=()=>{dirty=true};form.onsubmit=event=>{event.preventDefault();const values=Object.fromEntries(new FormData(form)),body={version:item.version,name:values.name,preferences:{destination:values.destination,interests:values.interests.split(/[、,，\n]/).map(x=>x.trim()).filter(Boolean)},reason:values.reason};if(!item.staff_account)body.status=values.status;
     if(body.status==='suspended'&&item.status!=='suspended'&&!window.confirm('暂停后该用户将不能登录使用，资料与历史业务仍保留。确认继续？'))return;
     submit(form,status,()=>ctx.api('/admin/customer-maintenance/'+encode(id),'PATCH',body),async()=>{const fresh=await ctx.api('/admin/customer-maintenance/'+encode(id));if(!current()||own!==detailSeq)return;item=fresh.item;dirty=false;paintInfo();auditHost.replaceChildren();auditView(auditHost,fresh.audit);status.textContent='用户资料已保存；授权与手机号绑定状态未改变。';await load()});
    };
   }else note(detail,'账号处于专用停用或注销流程，资料维护入口已锁定。');
   auditView(auditHost,result.audit);detail.append(auditHost);
  }catch(error){if(current()&&own===detailSeq)detail.replaceChildren(e('p','cm-note',error.message))}}
 await load();
}

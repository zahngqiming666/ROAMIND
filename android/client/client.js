const Client=(()=>{
 const bridge=window.AndroidClient;
 const settings=()=>JSON.parse(bridge.profile());
 const pending=new Map();
 let seq=0,featured=null,revision='',published=false,offers=null,commitFailure=null;
 window.addEventListener('roamind:auth-commit-error',event=>{document.documentElement.classList.remove('ra-switching');commitFailure?.(event.detail?.message||'登录状态未能保存，请重试。')});
 function request(action,...args){
   return new Promise((resolve,reject)=>{
     const id=String(++seq);pending.set(id,{resolve,reject});
     try{bridge.request(id,action,JSON.stringify(args))}catch(e){pending.delete(id);reject(e)}
   });
 }
 window.roamindResult=(id,ok,result)=>{
   const item=pending.get(id);if(!item)return;pending.delete(id);
   if(ok)item.resolve(result);else item.reject(new Error(result||'连接失败，请重试'));
 };
 const api=(path,body,operation)=>request('api',path,body??null,operation||'');
 function pendingButton(button,label){
   const text=button.textContent,width=button.style.minWidth;
   button.style.minWidth='min('+Math.ceil(button.getBoundingClientRect().width)+'px,100%)';button.textContent=label;button.disabled=true;button.classList.add('ui-busy');button.setAttribute('aria-busy','true');button.dataset.pending='true';
   return (next=text,disabled=false)=>{button.classList.remove('ui-busy');button.removeAttribute('aria-busy');delete button.dataset.pending;button.textContent=next;button.disabled=disabled;button.style.minWidth=width};
 }
 function prepareForms(root){
   const forms=root.matches?.('form')?[root]:Array.from(root.querySelectorAll('form'));
   for(const form of forms){
     if(!form.querySelector('[data-svc-submit],.ct-primary[type=submit]'))continue;
     let status=form.querySelector('[role=status]');if(!status){status=document.createElement('p');status.setAttribute('role','status');status.setAttribute('aria-live','polite');form.append(status)}
     status.classList.add('client-submit-status','ui-status');
   }
 }
 function media(value){if(!value)return '';try{const state=settings(),url=new URL(value,state.preview?'https://roamind.invalid':state.base);if(state.preview)return /^\/api\/v1\/published-journeys\/[\w-]+\/media\/[\w-]+$/.test(url.pathname)?'/remote-media/'+encodeURIComponent(url.pathname+url.search):'';return url.origin===state.base?'/remote-media/'+encodeURIComponent(url.pathname+url.search):''}catch{return ''}}
 const registerOffers=list=>{offers=list};
 async function refreshOffers(){
   if(!offers||!settings().base)return;
   const result=await api('/catalog/search');
   const cityNames={喜洲:'dianxi',大理:'dianxi',沙溪:'shaxi',玉龙:'snow',丽江:'snow'};
   const cats=[['住宿|客房|民宿|酒店','stay','stay'],['包车','transport','charter'],['接机|接送','transport','transfer'],['旅拍|摄影','photo','photo'],['妆造|妆发','photo','makeup'],['导游|向导','guide','guide']];
   const live=(result.items||[]).map(p=>{const [_,group,type]=cats.find(([pattern])=>new RegExp(pattern).test((p.category||'')+p.title))||['','experience','experience'];
     const photo=media(p.details?.image_url),image='published-'+p.id;if(photo)mediaArt[image]=photo;
     const city=Object.entries(cityNames).find(([key])=>p.destination?.includes(key))?.[1]||p.destination||'all';
     return {id:p.id,published:true,group,type,city,title:p.title||'在地项目',provider:p.supplier_name||'服务方未填写',image:photo?image:'',place:p.destination||'',duration:p.duration_minutes?p.duration_minutes+' 分钟':'待核实',summary:p.description||'',includes:Array.isArray(p.details?.includes||p.details?.deliverables)?(p.details.includes||p.details.deliverables).filter(v=>typeof v==='string').join('；'):typeof (p.details?.includes||p.details?.deliverables)==='string'?(p.details.includes||p.details.deliverables):'',excludes:typeof p.details?.excludes==='string'?p.details.excludes:'',qualifications:typeof p.details?.qualifications==='string'?p.details.qualifications:'',contractTerms:typeof p.details?.contract_terms==='string'?p.details.contract_terms:'',disclaimer:typeof p.details?.disclaimer==='string'?p.details.disclaimer:'',audience:p.details?.audience||(p.details?.audiences||[]).join('、'),cancellationPolicy:p.details?.cancellation_policy||'',price:Number.isSafeInteger(p.min_price_cents)?p.min_price_cents/100:null,unit:'次',capacity:p.capacity||1};
   });
   if(live.length||!settings().demo)offers.splice(0,offers.length,...live);
   if(area==='service'&&!panel.open)content();
 }
 async function migrate(){
   if(localStorage.getItem('roamind.client.legacy-v1'))return;
   const old=await request('legacy');if(!old.books?.length&&!old.moments?.length){localStorage.setItem('roamind.client.legacy-v1','1');return}
   const map=JSON.parse(localStorage.getItem('roamind.client.old-books')||'{}');
   for(const b of old.books){if(JourneyBooks.get(map[b.id]))continue;const p=b.plan||{};const copy=JourneyBooks.create({...p,title:b.title,kind:b.plan?'plan':'journal',template:'lake',widgetPrompt:false});if(!copy)throw Error('旧手账资料未能载入');map[b.id]=copy.id;localStorage.setItem('roamind.client.old-books',JSON.stringify(map))}
   for(const row of old.moments){const id='native-'+row._id;if(store.moments.some(x=>x.id===id))continue;
     const m={id,title:row.text?.split('\n')[0]?.slice(0,50)||row.emotion||'旅行片刻',body:row.text||'',type:'text',date:row.local_date||'',place:row.place?.name||'',trip:map[row.book_id]||'all',bookId:map[row.book_id]||'',createdAt:row.occurred_at||row.local_date||''};
     if(row.file){const pieces=[];let pos=0;do{const part=await request('legacy-media',row._id,pos);const bytes=Uint8Array.from(atob(part.data),c=>c.charCodeAt(0));pieces.push(bytes);pos+=bytes.length;if(pos>=part.length||!bytes.length)break}while(true);
       const blob=new Blob(pieces,{type:row.mime||'application/octet-stream'});m.type=blob.type.startsWith('video')?'video':blob.type.startsWith('audio')?'audio':'photo';m.file=id;await writeFile(id,blob);if(m.type!=='audio')try{m.poster=await mediaPoster(blob,m.type)}catch{}
     }
     store.moments.unshift(m);if(!save())throw Error('旧片刻导入失败');if(m.bookId)JourneyBooks.addMoment(m.bookId,m);
   }
   localStorage.setItem('roamind.client.legacy-v1','1');content();
 }
 function localEdition(edition,bundled){
   const x=structuredClone(edition);
   const asset=v=>!v?'':bundled&&v.startsWith('asset:journal/')?'/journal/'+v.slice(14):media(v);
   x.cover=asset(x.cover);for(const p of x.pages){p.image=asset(p.image);if(p.audio)p.audio=asset(p.audio);if(p.motion){p.motion.src=asset(p.motion.src);p.motion.overlay=asset(p.motion.overlay)}}
   return x;
 }
 async function refresh(){
   if(!settings().base){if(settings().demo){const r=await fetch('/journal/edition.json');if(r.ok){featured=localEdition(await r.json(),true);revision='local-demo';}}}
   else {try{const r=await api('/travel/featured-journal');featured=r.item?localEdition(r.item,false):null;revision=String(r.revision);published=!!r.item}catch{if(!featured&&settings().demo){const r=await fetch('/journal/edition.json');if(r.ok){featured=localEdition(await r.json(),true);revision='local-demo'}}}}
 }
 function showEdition(edition,id){
   if(!edition)return;
   FolioReceiver.reader(id,edition,0,'book',{onClose:()=>FolioReceiver.close()});
 }
 async function readCopy(book){
   if(featured&&book.id==='dianxi'){showEdition(featured,'featured-'+revision);return}
   try{const edition=await JourneyShare.edition(book);showEdition(edition,'local-'+book.id)}catch(e){toast(e.message)}
 }
 async function backup(blob,mode='save'){const key=await request('backup-start');try{for(let pos=0;pos<blob.size;pos+=128*1024){const bytes=new Uint8Array(await blob.slice(pos,pos+128*1024).arrayBuffer());await request('backup-write',key,btoa(Array.from({length:Math.ceil(bytes.length/16384)},(_,i)=>String.fromCharCode(...bytes.subarray(i*16384,(i+1)*16384))).join('')))}await request('backup-'+mode,key)}catch(e){await request('backup-cancel',key);throw e}}
 const syncPref='roamind.file-autobackup',dirty='roamind.file-backup-pending';
 let timer=null,writing=false;
 function changed(){window.dispatchEvent(new Event('roamind:local-data-changed'));if(localStorage.getItem(syncPref)!=='on')return;localStorage.setItem(dirty,'1');clearTimeout(timer);timer=setTimeout(flush,1800)}
 async function flush(){if(writing||localStorage.getItem(syncPref)!=='on'||!localStorage.getItem(dirty)||!window.JournalStorage)return;
   writing=true;localStorage.removeItem(dirty);
   try{await backup(await JournalStorage.archive(()=>{}),'update');localStorage.setItem('roamind.backup-at',new Date().toISOString())}
   catch(e){localStorage.setItem(dirty,'1');toast('自动备份未完成。'+e.message)}
   finally{writing=false}
 }
 async function storage(d){
   window.ClientMomentSync?.settings(d);
   window.WidgetGuide?.settings(d);
   const btn=d.querySelector('[data-js-sync]'),desc=d.querySelector('#jsSyncDesc'),quota=d.querySelector('.js-quota'),badge=d.querySelector('.js-cloud-title small');
   const paint=()=>{const on=localStorage.getItem(syncPref)==='on';btn.setAttribute('aria-checked',String(on));desc.textContent=on?'手账更改后自动更新你选择的文件。上次保存 '+(localStorage.getItem('roamind.backup-at')||'').slice(0,16).replace('T',' '):'选择手机或云盘上的备份文件。修改手账后会自动更新这个文件。';};
   paint();btn.onclick=async()=>{if(localStorage.getItem(syncPref)==='on'){localStorage.removeItem(syncPref);localStorage.removeItem(dirty);clearTimeout(timer);paint();return}
     btn.disabled=true;try{desc.textContent='请选择备份文件的保存位置。';await backup(await JournalStorage.archive(()=>{}),'choose');localStorage.setItem(syncPref,'on');localStorage.setItem('roamind.backup-at',new Date().toISOString());paint()}catch(e){desc.textContent=e.message}finally{btn.disabled=false}
   };
   if(!settings().signed){badge.textContent='未登录';quota.textContent='本机手账可离线保存。登录后可查询账号的媒体云空间。';return}
   try{const q=await api('/journey-media/quota'),v=q.quota;badge.textContent=q.storage_configured?'已连接':'未开通';quota.textContent='账号媒体空间：已用 '+(v.used_bytes/1048576).toFixed(1)+' MB / '+Math.round(v.limit_bytes/1048576)+' MB。备份文件使用所选文件提供方的存储空间。'}catch(e){badge.textContent='未连接';quota.textContent=e.message}
 }
 function connectAccount(back,options={}){
   const state=settings();
   let cancel=()=>{},handoff=false;
   openSheet('账号与服务连接','<form class="client-form"><p>'+clean(state.name||'本机访客')+'</p><label>服务地址<input name="base" type="url" required placeholder="https://"></label><label>账号<input name="email" type="text" autocomplete="username" required></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label><button type="submit">连接并登录</button><button type="submit" value="register">注册个人演示账号</button>'+(state.signed?'<button type="button" data-logout>退出账号</button>':'')+'<small role="status"></small></form>',h=>{
     const f=h.querySelector('form');f.elements.base.value=state.base||'';if(state.fixed)f.elements.base.readOnly=true;
     let connecting=false,live=true,finishSubmit=null;
     const failed=message=>{if(!live||!f.isConnected)return;handoff=false;connecting=false;finishSubmit?.();f.querySelectorAll('button').forEach(b=>b.disabled=false);f.querySelector('[role=status]').dataset.tone='error';f.querySelector('[role=status]').textContent=message;};commitFailure=failed;
     cancel=()=>{if(!live)return;live=false;if(commitFailure===failed)commitFailure=null;if(connecting&&!handoff)request('auth-cancel').catch(()=>{});if(!handoff)options.onCancel?.();};
     f.querySelector('[role=status]').classList.add('ui-status');
     f.onsubmit=async e=>{e.preventDefault();if(connecting||!live)return;connecting=true;const b=e.submitter||f.querySelector('[type=submit]'),buttons=Array.from(f.querySelectorAll('button')),finish=pendingButton(b,e.submitter?.value==='register'?'正在注册…':'正在连接…');finishSubmit=finish;buttons.forEach(n=>n.disabled=true);f.querySelector('[role=status]').dataset.tone='progress';f.querySelector('[role=status]').textContent='正在连接你的账号。';try{await request(e.submitter?.value==='register'?'register':'login',f.elements.base.value,f.elements.email.value,f.elements.password.value,options.intent||null);if(!live||!f.isConnected)return;handoff=true;document.documentElement.classList.add('ra-switching');bridge.reloadProfile()}catch(err){failed(err.message)}};
     const logout=f.querySelector('[data-logout]');if(logout)logout.onclick=async()=>{try{await request('logout');bridge.reloadProfile()}catch(e){toast(e.message)}};
   },{back:back?async()=>{cancel();await closeSheet('back');back()}:undefined,beforeClose:()=>{cancel();return true},onClose:cancel});
 }
 function account(){return window.RoamindAccount?RoamindAccount.open():connectAccount()}
 async function submit(path,payload,button){
   if(button.dataset.pending==='true'||button.dataset.submitted)return;
   if(!settings().signed){toast('草稿已保存，请登录后提交。',undefined,'warning');account();return}
   const form=button.closest('form');if(form)prepareForms(form);
   const status=form?.querySelector('[role=status]'),dialog=button.closest('dialog'),alive=()=>button.isConnected&&(!dialog||dialog.open&&!dialog.dataset.closing);
   const finish=pendingButton(button,'正在提交…');if(status){status.dataset.state='pending';status.textContent='正在提交…'}
   try{
     const key='roamind.submit.'+path+JSON.stringify(payload),op=localStorage.getItem(key)||crypto.randomUUID();localStorage.setItem(key,op);
     const value=await api(path,payload,op);try{localStorage.removeItem(key)}catch{}
     button.dataset.submitted=op;finish('已提交',true);
     if(alive()){const message=value.message||'申请已提交。可在订单或咨询记录里查看进度。';if(status){status.dataset.state='success';status.textContent=message}else toast(message)}
     return value;
   }catch(e){finish();if(alive()){if(status){status.dataset.state='error';status.textContent=e.message}else toast(e.message)}}
 }
 function inquire(o,v,b){
   if(o.type==='custom')return submit('/trip-requests',TravelDiscovery.tripPayload(v),b);
   const type=({stay:'stay',photo:'photo',film:'photo',makeup:'makeup',transfer:'transfer',charter:'charter',guide:'guide'})[o.type]||'experience';
   const fields=type==='stay'?{checkin:v.date,checkout:v.end,room_type:[v.specific,v.rooms?'房间数：'+v.rooms:''].filter(Boolean).join(' · ')}:type==='transfer'?{pickup:v.specific,destination:v.extra,flight_number:v.more}:type==='charter'?{pickup:v.specific,destination:v.extra,duration:v.more}:type==='photo'?{style:v.specific,deliverables:v.extra}:type==='makeup'?{style:v.specific,delivery_mode:v.extra,special_requirements:v.notes}:type==='guide'?{theme:v.specific}:{project:v.specific,conditions:v.extra};
   const details=Object.fromEntries(Object.entries(fields).filter(([,value])=>value!==undefined&&value!==null&&value!==''));
   const city=v.city||o.city,destination=o.published?o.place:({dianxi:'喜洲',shaxi:'沙溪',snow:'丽江'})[city]||city||o.place||'';
   return submit('/service-demands',{service_type:type,description:[o.title,v.specific,v.extra,v.more,v.notes,type==='stay'&&v.rooms?'房间数：'+v.rooms:'',...(v.details||[])].filter(Boolean).join(' · '),destination,people:Number(v.people)||1,details,
     ...(v.date?{service_date:v.date}:{}),...(v.end?{date_end:v.end}:{}),...(v.time?{time_start:v.time}:{}),...(v.start||['transfer','charter'].includes(type)&&v.specific?{place:v.start||v.specific}:{}),
     ...(v.budget!==''&&v.budget!==undefined&&v.budget!==null?{budget_cents:Math.round(Number(v.budget)*100)}:{}),...(o.published?{preferred_sku_id:o.id}:{})},b);
 }
 function bookTour(p,d,n,notes,b){if(!p.published||!d.id){toast('这是示例日期。请选择可预订的出发日期。');return}return submit('/tour-bookings',{departure_id:d.id,people:n,notes},b)}
 function ask(localSearch){YouXin.open({localSearch});markScreen('A01','游心','panel');}
 function askTravel(context,back,apply){YouXin.open({prefill:YouXinData.travelPrompt(context),back,apply});}
 async function commercialList(host,kind){
   const targets=kind==='tour'?['/me/tour-bookings','/me/tour-orders']:['/me/service-demands','/me/service-bookings','/me/trip-requests'];
   host.querySelector('.client-request-list[data-record-kind="'+kind+'"]')?.remove();
   const section=document.createElement('section');section.className='client-form client-request-list';section.dataset.recordKind=kind;section.innerHTML='<h3>'+(kind==='tour'?'我的路线订单':'我的服务预约')+'</h3><p class="ui-status" role="status" aria-live="polite"></p><div data-request-items></div>';host.append(section);
   if(!settings().signed){const b=document.createElement('button');b.dataset.uiAction='secondary';b.innerHTML=(window.RoamindUI?.icon('user')||'')+'<span>连接服务账号</span>';b.onclick=()=>connectAccount(()=>closeSheet());section.append(b);return}
   const status=section.querySelector('[role=status]'),items=section.querySelector('[data-request-items]');let loading=false;
   const statusNames={submitted:'已提交，等待确认',needs_info:'待补充信息',dispatching:'正在联系服务方',redispatching:'正在重新联系服务方',awaiting_supplier:'待服务方答复',pending_phone_verification:'待人工核实',manual_required:'待工作人员跟进',awaiting_reschedule:'待协调时间',confirmed:'已确认',fulfilling:'服务中',completed:'已完成',customer_cancelled:'已取消',cancelled:'已取消',awaiting_contract:'待核对合同',awaiting_payment:'待付款',travelling:'出行中',cancelling:'取消申请处理中',refunding:'退款办理中',refunded:'已退款',declined:'未承接',expired:'已失效'};
   const typeNames={stay:'住宿',transfer:'接送',charter:'包车',photo:'旅拍',makeup:'妆造',guide:'向导',experience:'在地体验'};
   const label=row=>statusNames[row.status]||'查看详情';
   const tone=row=>['confirmed','completed'].includes(row.status)?'success':['fulfilling','travelling','dispatching','redispatching','cancelling','refunding'].includes(row.status)?'progress':['needs_info','manual_required','awaiting_reschedule','expired'].includes(row.status)?'warning':row.status==='declined'?'error':['cancelled','customer_cancelled','refunded'].includes(row.status)||!statusNames[row.status]?'neutral':'pending';
   const title=row=>row.title||row.snapshot?.product?.title||row.description||(typeNames[row.service_type]?'我的'+typeNames[row.service_type]+'服务':kind==='tour'?'路线记录':row.destination?'行程 DIY · '+row.destination:'服务记录');
   const date=value=>{if(!value)return '';if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value;const d=new Date(value);return Number.isFinite(+d)?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(d):String(value)};
   const fields=row=>[
    ['状态',label(row)],['需求内容',row.description],['地点',row.destination||row.place||row.snapshot?.product?.destination],['出行日期',date(row.service_date||row.travel_date||row.snapshot?.departure?.start_date)],['结束日期',date(row.date_end||row.snapshot?.departure?.end_date)],
    ['开始时间（北京时间）',date(row.starts_at)],['结束时间（北京时间）',date(row.ends_at)],['期望时间',[row.time_start,row.time_end].filter(Boolean).join(' — ')],['人数',row.people?row.people+' 人':''],['记录金额',Number.isSafeInteger(row.total_cents)?'¥'+(row.total_cents/100).toLocaleString('zh-CN'):''],['预算上限',Number.isSafeInteger(row.budget_cents)?'¥'+(row.budget_cents/100).toLocaleString('zh-CN'):''],['服务约定',row.terms],['备注',row.notes]
   ].filter(([,value])=>value!==undefined&&value!==null&&value!=='');
   function detail(row){
    openSheet('记录详情','<section class="client-form client-record-detail"><h3>'+clean(String(title(row)).slice(0,160))+'</h3><dl>'+fields(row).map(([key,value])=>'<div><dt>'+clean(key)+'</dt><dd'+(key==='状态'?' data-tone="'+tone(row)+'"':'')+'>'+clean(String(value))+'</dd></div>').join('')+'</dl><details><summary>记录编号与状态代码</summary><small>'+clean(row.id||'')+' · '+clean(row.status||'未提供状态')+'</small></details></section>',null,{back:()=>closeSheet()});
   }
   async function load(){
     if(loading)return;loading=true;section.querySelector('[data-request-retry]')?.remove();status.dataset.state='pending';status.textContent='正在读取记录…';status.classList.add('ui-busy');status.setAttribute('aria-busy','true');
     try{const all=(await Promise.all(targets.map(p=>api(p)))).flatMap(v=>v.items||[]);if(!section.isConnected)return;items.replaceChildren();status.dataset.state='success';status.textContent=all.length?all.length+' 条记录':'还没有记录。';for(const row of all){const b=document.createElement('button');b.type='button';b.className='client-record-entry';b.innerHTML='<span><b>'+clean(String(title(row)).slice(0,160))+'</b><small class="client-record-status" data-tone="'+tone(row)+'">'+clean([label(row),date(row.service_date||row.travel_date||row.starts_at||row.snapshot?.departure?.start_date)].filter(Boolean).join(' · '))+'</small></span>'+(window.RoamindUI?.icon('arrow')||'');b.onclick=()=>detail(row);items.append(b)}}
     catch(e){if(section.isConnected){status.dataset.state='error';status.textContent=e.message;const retry=document.createElement('button');retry.type='button';retry.dataset.requestRetry='';retry.textContent='重新加载';retry.onclick=load;section.append(retry)}}
     finally{loading=false;status.classList.remove('ui-busy');status.removeAttribute('aria-busy')}
   }
   await load();
 }
 function ready(){
   window.WidgetGuide?.start();
   window.widgetBridge?.start();
   window.addEventListener('roamind:widget-open-trip',async event=>{
    const id=event.detail?.trip_id,owner=window.YouyouDrafts?.currentOwner?.();
    if(!owner||typeof id!=='string'||! /^[\w-]{1,160}$/.test(id))return;
    const book=window.JourneyBooks?.get(id);if(!book||book.fieldSample)return;
    if(panel.open&&await closeSheet('navigate')===false)return;
    if(window.YouyouDrafts?.currentOwner?.()!==owner||!window.JourneyBooks?.get(id))return;
    enterPlan(id);
   });
   window.ClientMomentSync?.start();
   document.addEventListener('click',async event=>{
     const link=event.target.closest('a[href]');if(!link)return;
     const url=new URL(link.href,location.href);
     if(url.origin!==location.origin||decodeURIComponent(url.pathname)!=='/旅行影像来源.html')return;
     event.preventDefault();event.stopPropagation();
     try{
       const response=await fetch('/credits.html');if(!response.ok)throw Error('暂时无法读取素材来源');
       const doc=new DOMParser().parseFromString(await response.text(),'text/html');
       const article=doc.getElementById(decodeURIComponent(url.hash.slice(1)))||doc.querySelector('main');
       article.querySelectorAll('button,script').forEach(n=>n.remove());
       openSheet('影像与声音','<section class="client-form" data-client-credits>'+article.outerHTML+'</section>',h=>{
         for(const a of h.querySelectorAll('a[href]'))a.onclick=e=>{e.preventDefault();request('credit-link',a.href).catch(err=>toast(err.message))};
       });
     }catch(e){toast(e.message)}
   },true);
   async function preference(){if(!RoamindAccount.authenticated)return;try{const p=await request('device-model','settings');window.AIJourney?.setMemoryConsent(p.memory_consent);if(area==='tour'&&!panel.open)content()}catch{window.AIJourney?.setMemoryConsent(false)}}
   window.addEventListener('roamind:signed-in',preference);preference();
   TourCatalog.refresh();refreshOffers().catch(()=>{});refresh().catch(()=>{});if(RoamindAccount.authenticated)migrate().catch(e=>toast('旧资料仍保存在本机。'+e.message));else window.addEventListener('roamind:signed-in',()=>migrate().catch(e=>toast(e.message)),{once:true});
   window.addEventListener('roamind:shared',async e=>{try{const {revision:r}=e.detail;const res=await api('/travel/featured-journal?revision='+encodeURIComponent(r));if(!res.item)throw Error('该分享已撤下');showEdition(localEdition(res.item,false),'featured-'+res.revision)}catch(err){openSheet('朋友分享','<section class="client-form"><h3>暂时无法打开分享</h3><p>'+clean(err.message)+'</p></section>')}finally{window.dispatchEvent(new Event('roamind:incoming-ready'))}});
   window.addEventListener('online',flush);if(localStorage.getItem(dirty)&&RoamindAccount.authenticated)setTimeout(flush,1800);RoamindAccount.ready();
   const shown=()=>window.RoamindStartup?RoamindStartup.ready(()=>bridge.ready()):bridge.ready();
   if(settings().hasIncoming&&typeof bridge.incomingReady==='function'){
     window.addEventListener('roamind:incoming-ready',shown,{once:true});
     try{bridge.incomingReady()}catch(e){openSheet('朋友分享','<section class="client-form"><h3>暂时无法打开分享</h3><p>'+clean(e.message)+'</p></section>');shown()}
   }else shown();
 }
 function shareBook(book,button,status){if(settings().signed)return ClientPublication.prepare(book,button,status);return window.RoamindShare?.open({kind:JourneyBooks.isPlanOnly(book)?'journey':'book',id:book.id});}
 async function upload(blob,{clientId=''}={}){const key=await request('backup-start');try{for(let pos=0;pos<blob.size;pos+=32768){const bytes=new Uint8Array(await blob.slice(pos,pos+32768).arrayBuffer());await request('backup-write',key,btoa(String.fromCharCode(...bytes)))}return await request('backup-upload',key,blob.type.split(';')[0],clientId)}catch(err){try{await request('backup-cancel',key)}catch{}throw err}}
 async function exportMoment(files,{mode='share',title='',text=''}={}){
   if(!Array.isArray(files)||!files.length||files.length>32||!['share','save'].includes(mode))throw Error('本次分享的文件数量无效。');
   if(mode==='save'&&files.length!==1)throw Error('请逐份选择要保存的原文件。');
   const keys=[];
   try{
     for(const file of files){
       if(!(file.blob instanceof Blob)||!file.blob.size)throw Error('原始文件为空。');
       const key=await request('moment-start',file.filename,file.blob.type.split(';')[0]);keys.push(key);
       for(let pos=0;pos<file.blob.size;pos+=32768){const bytes=new Uint8Array(await file.blob.slice(pos,pos+32768).arrayBuffer());await request('moment-write',key,btoa(String.fromCharCode(...bytes)))}
     }
     return mode==='save'?await request('moment-save',keys[0]):await request('moment-share',keys,String(title).slice(0,80),String(text).slice(0,16000));
   }catch(error){for(const key of keys)try{await request('moment-cancel',key)}catch{}throw error}
 }
 async function openLink(id){try{await ClientPublication.receive(id)}finally{window.dispatchEvent(new Event('roamind:incoming-ready'))}}
 async function resumePublic(id){if(settings().hasIncoming)return;if(String(id).startsWith('featured-')){if(!featured)await refresh();showEdition(featured,id)}else if(String(id).startsWith('snapshot:'))toast('请重新打开朋友发来的分享，再确认保存。尚未保存任何行程。',undefined,'warning');else await openLink(id)}
 return {profile:settings,connectAccount,demoLogin:intent=>request('demo-login',intent||null),cancelLogin:()=>request('auth-cancel'),takeLoginIntent:()=>request('auth-resume'),reloadAccount:()=>bridge.reloadProfile(),signOut:()=>request('logout'),resumePublic,shareText:text=>request('share-text',text),copyText:text=>request('copy-text',text),reminderApps:()=>request('reminder-apps'),sendReminder:(text,pkg)=>request('reminder-send',text,pkg||''),openExternal:url=>request('open-external',url),get demo(){return settings().demo},get signed(){return settings().signed},banleme:(...args)=>request('banleme',...args),widgets:(...args)=>request('widgets',...args),deviceModel:(...args)=>request('device-model',...args),speech:(...args)=>request('speech-input',...args),aiRequest:(...args)=>request('companion-api',...args),aiStream:(body,turn)=>request('companion-stream',body,turn),stopAI:()=>bridge.stopAdvice(),stopModel:task=>typeof bridge.stopModel==='function'?bridge.stopModel(task):bridge.stopAdvice(),askTravel,get origin(){return settings().base},api,media,account,backup,storage,changed,ask,inquire,bookTour,readCopy,commercialList,ready,showEdition,shareBook,registerOffers,upload,exportMoment,openLink,prepareForms,shareInvite:id=>request('share-invite',id),share:link=>request('share',link)};
})();





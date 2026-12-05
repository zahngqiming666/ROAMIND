const Client=(()=>{
 const bridge=window.AndroidClient;
 const settings=()=>JSON.parse(bridge.profile());
 const pending=new Map();
 let seq=0,featured=null,revision='',published=false,offers=null;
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
 function media(value){if(!value)return '';try{const url=new URL(value,settings().base);return url.origin===settings().base?'/remote-media/'+encodeURIComponent(url.pathname+url.search):''}catch{return ''}}
 const registerOffers=list=>{offers=list};
 async function refreshOffers(){
   if(!offers||!settings().base)return;
   const result=await api('/catalog/search');
   const cityNames={喜洲:'dianxi',大理:'dianxi',沙溪:'shaxi',玉龙:'snow',丽江:'snow'};
   const cats=[['住宿|客房|民宿|酒店','stay','stay'],['包车','transport','charter'],['接机|接送','transport','transfer'],['旅拍|摄影','photo','photo'],['妆造|妆发','photo','makeup'],['导游|向导','guide','guide']];
   const live=(result.items||[]).map(p=>{const [_,group,type]=cats.find(([pattern])=>new RegExp(pattern).test((p.category||'')+p.title))||['','experience','experience'];
     const photo=media(p.details?.image_url),image='published-'+p.id;if(photo)mediaArt[image]=photo;
     const city=Object.entries(cityNames).find(([key])=>p.destination?.includes(key))?.[1]||p.destination||'all';
     return {id:p.id,published:true,group,type,city,title:p.title||'在地项目',provider:p.destination||'在地行家',image:photo?image:({stay:'svc-room',transport:'svc-car',photo:'street'})[group]||'shaxi',place:p.destination||'',duration:p.duration_minutes?p.duration_minutes+' 分钟':'待核实',summary:p.description||'',includes:p.details?.audience||'',excludes:p.details?.cancellation_policy||'由项目方核实',price:(p.min_price_cents||0)/100,unit:'次',capacity:p.capacity||1};
   });
   if(live.length||!settings().demo)offers.splice(0,offers.length,...live);
   if(area==='service'&&!panel.open)content();
 }
 async function migrate(){
   if(localStorage.getItem('roamind.client.legacy-v1'))return;
   const old=await request('legacy');if(!old.books?.length&&!old.moments?.length){localStorage.setItem('roamind.client.legacy-v1','1');return}
   const map=JSON.parse(localStorage.getItem('roamind.client.old-books')||'{}');
   for(const b of old.books){if(JourneyBooks.get(map[b.id]))continue;const p=b.plan||{};const copy=JourneyBooks.create({...p,title:b.title,kind:b.plan?'plan':'journal',template:'lake'});if(!copy)throw Error('旧手账资料未能载入');map[b.id]=copy.id;localStorage.setItem('roamind.client.old-books',JSON.stringify(map))}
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
   decorate();
 }
 function decorate(){
   const existing=main.querySelector('.client-edition');
   if(!featured||area!=='memory'||(tab!=='books'&&tab!=='latest')||main.querySelector('.rr-room,.jr-coverform,.jr-host[data-view=detail],.jr-host[data-view=create],.jr-host[data-view=edit]')){existing?.remove();return}
   if(existing)return;
   const tile=document.createElement('button');tile.type='button';tile.className='client-edition';
   tile.innerHTML='<b></b><small>阅读手账 · 播放书页影音 · 复制行程安排　›</small>';tile.querySelector('b').textContent=featured.plan.title;tile.onclick=()=>showEdition(featured,'featured-'+revision);main.append(tile);
 }
 function showEdition(edition,id){
   if(!edition)return;
   FolioReceiver.reader(id,edition);
   const root=document.getElementById('wxfReader');
   function back(){
     if(root.querySelector('.client-receiver-close'))return;
     const b=document.createElement('button');b.className='client-receiver-close';b.textContent='返回';b.onclick=()=>FolioReceiver.close();root.append(b);
   }
   back();new MutationObserver((_,watch)=>{if(!root.isConnected){watch.disconnect();return}back()}).observe(root,{childList:true});
 }
 async function readCopy(book){
   if(featured&&book.id==='dianxi'){showEdition(featured,'featured-'+revision);return}
   try{const edition=await JourneyShare.edition(book);showEdition(edition,'local-'+book.id)}catch(e){toast(e.message)}
 }
 async function backup(blob,mode='save'){const key=await request('backup-start');try{for(let pos=0;pos<blob.size;pos+=128*1024){const bytes=new Uint8Array(await blob.slice(pos,pos+128*1024).arrayBuffer());await request('backup-write',key,btoa(Array.from({length:Math.ceil(bytes.length/16384)},(_,i)=>String.fromCharCode(...bytes.subarray(i*16384,(i+1)*16384))).join('')))}await request('backup-'+mode,key)}catch(e){await request('backup-cancel',key);throw e}}
 const syncPref='roamind.file-autobackup',dirty='roamind.file-backup-pending';
 let timer=null,writing=false;
 function changed(){if(localStorage.getItem(syncPref)!=='on')return;localStorage.setItem(dirty,'1');clearTimeout(timer);timer=setTimeout(flush,1800)}
 async function flush(){if(writing||localStorage.getItem(syncPref)!=='on'||!localStorage.getItem(dirty)||!window.JournalStorage)return;
   writing=true;localStorage.removeItem(dirty);
   try{await backup(await JournalStorage.archive(()=>{}),'update');localStorage.setItem('roamind.backup-at',new Date().toISOString())}
   catch(e){localStorage.setItem(dirty,'1');toast('自动备份未完成。'+e.message)}
   finally{writing=false}
 }
 async function storage(d){
   const btn=d.querySelector('[data-js-sync]'),desc=d.querySelector('#jsSyncDesc'),quota=d.querySelector('.js-quota'),badge=d.querySelector('.js-cloud-title small');
   const paint=()=>{const on=localStorage.getItem(syncPref)==='on';btn.setAttribute('aria-checked',String(on));desc.textContent=on?'手账更改后自动更新你选择的文件。上次保存 '+(localStorage.getItem('roamind.backup-at')||'').slice(0,16).replace('T',' '):'可选择手机或云盘文件，在修改手账后自动保存完整可还原的副本。';};
   paint();btn.onclick=async()=>{if(localStorage.getItem(syncPref)==='on'){localStorage.removeItem(syncPref);localStorage.removeItem(dirty);clearTimeout(timer);paint();return}
     btn.disabled=true;try{desc.textContent='正在整理书页，请选择备份文件的存放位置。';await backup(await JournalStorage.archive(()=>{}),'choose');localStorage.setItem(syncPref,'on');localStorage.setItem('roamind.backup-at',new Date().toISOString());paint()}catch(e){desc.textContent=e.message}finally{btn.disabled=false}
   };
   if(!settings().signed){badge.textContent='未登录';quota.textContent='本机手账可离线保存。登录后可查询账号的媒体云空间。';return}
   try{const q=await api('/journey-media/quota'),v=q.quota;badge.textContent=q.storage_configured?'已连接':'未开通';quota.textContent='账号媒体空间：已用 '+(v.used_bytes/1048576).toFixed(1)+' MB / '+Math.round(v.limit_bytes/1048576)+' MB。备份文件使用所选文件提供方的存储空间。'}catch(e){badge.textContent='未连接';quota.textContent=e.message}
 }
 function connectAccount(back){
   const state=settings();
   openSheet('账号与服务连接','<form class="client-form"><p>'+clean(state.name||'本机访客')+'</p><label>服务地址<input name="base" type="url" required placeholder="https://"></label><label>账号<input name="email" type="text" autocomplete="username" required></label><label>密码<input name="password" type="password" autocomplete="current-password" required></label><button type="submit">连接并登录</button><button type="submit" value="register">注册个人演示账号</button>'+(state.signed?'<button type="button" data-logout>退出账号</button>':'')+'<small role="status"></small></form>',h=>{
     const f=h.querySelector('form');f.elements.base.value=state.base||'';if(state.fixed)f.elements.base.readOnly=true;
     let connecting=false;
     f.querySelector('[role=status]').classList.add('ui-status');
     f.onsubmit=async e=>{e.preventDefault();if(connecting)return;connecting=true;const b=e.submitter||f.querySelector('[type=submit]'),buttons=Array.from(f.querySelectorAll('button')),finish=pendingButton(b,e.submitter?.value==='register'?'正在注册…':'正在连接…');buttons.forEach(n=>n.disabled=true);f.querySelector('[role=status]').textContent='正在连接你的账号。';try{await request(e.submitter?.value==='register'?'register':'login',f.elements.base.value,f.elements.email.value,f.elements.password.value);bridge.reloadProfile()}catch(err){if(f.isConnected)f.querySelector('[role=status]').textContent=err.message;finish();buttons.forEach(n=>n.disabled=false);connecting=false}};
     const logout=f.querySelector('[data-logout]');if(logout)logout.onclick=async()=>{try{await request('logout');bridge.reloadProfile()}catch(e){toast(e.message)}};
   },{back,beforeClose:()=>true,onClose:()=>{if(!window.RoamindAccount?.authenticated)RoamindAccount?.login()}});
 }
 function account(){return window.RoamindAccount?RoamindAccount.open():connectAccount()}
 async function submit(path,payload,button){
   if(button.dataset.pending==='true'||button.dataset.submitted)return;
   if(!settings().signed){toast('请先连接账号，填写的草稿已保存在本机');account();return}
   const form=button.closest('form');if(form)prepareForms(form);
   const status=form?.querySelector('[role=status]'),dialog=button.closest('dialog'),alive=()=>button.isConnected&&(!dialog||dialog.open&&!dialog.dataset.closing);
   const finish=pendingButton(button,'正在提交…');if(status){status.dataset.state='pending';status.textContent='正在提交，请稍候。'}
   try{
     const key='roamind.submit.'+path+JSON.stringify(payload),op=localStorage.getItem(key)||crypto.randomUUID();localStorage.setItem(key,op);
     const value=await api(path,payload,op);try{localStorage.removeItem(key)}catch{}
     button.dataset.submitted=op;finish('已提交',true);
     if(alive()){const message=value.message||'已收到你的申请。可在对应的订单或咨询记录中查看进度。';if(status){status.dataset.state='success';status.textContent=message}else toast(message)}
     return value;
   }catch(e){finish();if(alive()){if(status){status.dataset.state='error';status.textContent=e.message}else toast(e.message)}}
 }
 function inquire(o,v,b){if(o.type==='custom')return submit('/trip-requests',TravelDiscovery.tripPayload(v),b);const type=({stay:'stay',photo:'photo',makeup:'makeup',transfer:'transfer',charter:'charter',guide:'guide'})[o.type]||'experience';return submit('/service-demands',{service_type:type,description:[o.title,v.specific,v.extra,v.notes,...(v.details||[])].filter(Boolean).join(' · '),destination:v.city||o.place||'',people:Number(v.people)||1,...(v.date?{service_date:v.date}:{})},b)}
 function bookTour(p,d,n,notes,b){if(!p.published||!d.id){toast('示例班期仅供浏览。正式预订需选择已发布班期。');return}return submit('/tour-bookings',{departure_id:d.id,people:n,notes},b)}
 function ask(localSearch){YouXin.open({localSearch});markScreen('A01','游心','panel');}
 function askTravel(context,back,apply){YouXin.open({prefill:YouXinData.travelPrompt(context),back,apply});}
 async function commercialList(host,kind){
   const targets=kind==='tour'?['/me/tour-bookings','/me/tour-orders']:['/me/service-demands','/me/service-bookings','/me/trip-requests'];
   const section=document.createElement('section');section.className='client-form client-request-list';section.innerHTML='<h3>'+(kind==='tour'?'我的订单':'咨询与预约')+'</h3><p class="ui-status" role="status" aria-live="polite"></p><div data-request-items></div>';host.append(section);
   if(!settings().signed){const b=document.createElement('button');b.textContent='登录后查看';b.onclick=account;section.append(b);return}
   const status=section.querySelector('[role=status]'),items=section.querySelector('[data-request-items]');let loading=false;
   async function load(){
     if(loading)return;loading=true;section.querySelector('[data-request-retry]')?.remove();status.textContent='正在读取记录…';status.classList.add('ui-busy');status.setAttribute('aria-busy','true');
     try{const all=(await Promise.all(targets.map(p=>api(p)))).flatMap(v=>v.items||[]);if(!section.isConnected)return;items.replaceChildren();status.textContent=all.length?'':'还没有记录。';for(const row of all){const b=document.createElement('button');b.textContent=row.title||row.description||row.service_type||(row.destination?row.destination+' · 行程 DIY':row.id);b.onclick=()=>openSheet('记录详情','<section class="client-form"><h3>'+clean(b.textContent)+'</h3><p>'+clean(row.status||'')+'</p><small>'+clean(row.id)+'</small></section>');items.append(b)}}
     catch(e){if(section.isConnected){status.textContent=e.message;const retry=document.createElement('button');retry.type='button';retry.dataset.requestRetry='';retry.textContent='重新加载';retry.onclick=load;section.append(retry)}}
     finally{loading=false;status.classList.remove('ui-busy');status.removeAttribute('aria-busy')}
   }
   await load();
 }
 function ready(){
   document.addEventListener('click',async event=>{
     const link=event.target.closest('a[href]');if(!link)return;
     const url=new URL(link.href,location.href);
     if(url.origin!==location.origin||decodeURIComponent(url.pathname)!=='/旅行影像来源.html')return;
     event.preventDefault();event.stopPropagation();
     try{
       const response=await fetch('/credits.html');if(!response.ok)throw Error('素材署名暂时无法读取');
       const doc=new DOMParser().parseFromString(await response.text(),'text/html');
       const article=doc.getElementById(decodeURIComponent(url.hash.slice(1)))||doc.querySelector('main');
       article.querySelectorAll('button,script').forEach(n=>n.remove());
       openSheet('影像与声音','<section class="client-form" data-client-credits>'+article.outerHTML+'</section>',h=>{
         for(const a of h.querySelectorAll('a[href]'))a.onclick=e=>{e.preventDefault();request('credit-link',a.href).catch(err=>toast(err.message))};
       });
     }catch(e){toast(e.message)}
   },true);
   new MutationObserver(()=>decorate()).observe(main,{childList:true,subtree:true});
   async function preference(){if(!RoamindAccount.authenticated)return;try{const p=settings().demo?await request('device-model','settings'):await request('companion-api','GET','/companion/settings',null);window.AIJourney?.setMemoryConsent(p.memory_consent);if(area==='tour'&&!panel.open)content()}catch{window.AIJourney?.setMemoryConsent(false)}}
   window.addEventListener('roamind:signed-in',preference);preference();
   TourCatalog.refresh();refreshOffers().catch(()=>{});refresh().catch(()=>{});if(RoamindAccount.authenticated)migrate().catch(e=>toast('旧资料仍保存在本机。'+e.message));else window.addEventListener('roamind:signed-in',()=>migrate().catch(e=>toast(e.message)),{once:true});
   window.addEventListener('roamind:shared',async e=>{try{const {revision:r}=e.detail;const res=await api('/travel/featured-journal?revision='+encodeURIComponent(r));if(!res.item)throw Error('该分享已撤下');showEdition(localEdition(res.item,false),'featured-'+res.revision)}catch(err){toast(err.message)}});
   window.addEventListener('online',flush);if(localStorage.getItem(dirty)&&RoamindAccount.authenticated)setTimeout(flush,1800);RoamindAccount.ready();bridge.ready();
 }
 function shareBook(book,button,status){if(settings().signed)return ClientPublication.prepare(book,button,status);return window.RoamindShare?.open({kind:JourneyBooks.isPlanOnly(book)?'journey':'book',id:book.id});}
 async function upload(blob){const key=await request('backup-start');try{const bytes=new Uint8Array(await blob.arrayBuffer());for(let pos=0;pos<bytes.length;pos+=32768)await request('backup-write',key,btoa(String.fromCharCode(...bytes.subarray(pos,pos+32768))));return await request('backup-upload',key,blob.type.split(';')[0])}catch(err){await request('backup-cancel',key);throw err}}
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
 function openLink(id){return requireSignedIn(()=>ClientPublication.receive(id));}
 return {profile:settings,connectAccount,demoLogin:()=>request('demo-login'),signOut:async()=>{await request('logout');if(!settings().demo)bridge.reloadProfile()},shareText:text=>request('share-text',text),copyText:text=>request('copy-text',text),reminderApps:()=>request('reminder-apps'),sendReminder:(text,pkg)=>request('reminder-send',text,pkg||''),openExternal:url=>request('open-external',url),get demo(){return settings().demo},get signed(){return settings().signed},deviceModel:(...args)=>request('device-model',...args),aiRequest:(...args)=>request('companion-api',...args),aiStream:(body,turn)=>request('companion-stream',body,turn),stopAI:()=>bridge.stopAdvice(),askTravel,get origin(){return settings().base},api,media,account,backup,storage,changed,ask,inquire,bookTour,readCopy,commercialList,ready,showEdition,shareBook,registerOffers,upload,exportMoment,openLink,prepareForms,shareInvite:id=>request('share-invite',id),share:link=>request('share',link)};
})();





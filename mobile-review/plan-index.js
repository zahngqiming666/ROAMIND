window.PlanIndex=(()=>{
 const prefsKey='roamind.journey-cover.v1';
 const prefs=()=>{try{return JSON.parse(localStorage.getItem(prefsKey)||'{}')}catch{return {}}};
 const imageSource=item=>{const src=item.poster||mediaArt[item.cover];return typeof src==='string'&&/^(?:data:image\/|blob:|\/art\/|\/remote-media\/)/.test(src)?src:''};
 function sources(b){
  if(!b)return [];const ids=new Set((b.pages||[]).map(p=>p.momentId).filter(Boolean)),items=[],seen=new Set();
  const add=(moment,item,id)=>{if(!['photo','image','video','live'].includes(item.kind||item.type))return;const src=imageSource(item);if(!src)return;const key=moment.id+'/'+(item.file||src);if(seen.has(key))return;seen.add(key);items.push({...item,id,momentId:moment.id,title:item.name||moment.title,src})};
  for(const m of store.moments){
   if(!(m.bookId===b.id||m.trip===b.id||b.trip&&m.trip===b.trip||ids.has(m.id)))continue;
   add(m,m,m.id);
   for(const [index,attachment] of (m.attachments||[]).entries())add(m,attachment,m.id+'::'+(attachment.id||attachment.file||'attachment-'+index));
  }
  return items.sort((a,b)=>Number(!!b.file)-Number(!!a.file));
 }
 function selectedCover(b,items){
  const preferred=b&&prefs()[b.id];if(!preferred)return null;
  const choices=items||sources(b);return choices.find(m=>m.id===preferred)||choices.find(m=>m.momentId===preferred)||null;
 }
 function cover(b){const items=sources(b),chosen=selectedCover(b,items)||items.find(m=>m.poster)||items[0];return chosen?.src||'';}
 function mount(host,{enter,back,missing}){
  const rank=b=>{const p=ItineraryModel.read(b);return (cover(b)?4:0)+(p.entries.length?2:0)+(b.fieldSample?-1:0);};
  const books=JourneyBooks.list().slice().sort((a,b)=>rank(b)-rank(a)||String(b.startDate||'').localeCompare(String(a.startDate||'')));
  function create(){return requireSignedIn(()=>{
   openSheet('新建行程','<form class="pi-create"><label>行程名称<input name="title" maxlength="60" required placeholder="给这趟旅行起个名字"></label><label>目的地 <small>选填，可填多个</small><input name="places" placeholder="例如 喜洲、沙溪"></label><label>出发日 <small>选填</small><input name="start" type="date"></label><label class="pi-invite"><input type="checkbox" name="invite"><span><b>邀请同行，一起记录</b><small>创建后再选择旅伴并发送邀请</small></span></label><p role="status" aria-live="polite"></p><button class="pi-primary" type="submit">创建待出发行程</button><button type="button" data-pi-ai>交给游心安排 · 免费 DIY</button><div class="pi-created-actions" hidden><button class="pi-primary" type="button" data-pi-open>查看我的行程</button><button type="button" data-pi-invite hidden>选择同行旅伴</button></div></form>',paper=>{
    const form=paper.querySelector('form');let created=null,working=false;
    form.querySelector('[data-pi-ai]').onclick=()=>AIJourney.openDIY({prefill:form.elements.places.value?'帮我安排去'+form.elements.places.value+'的行程':''});
    form.onsubmit=e=>{e.preventDefault();if(created||working)return;working=true;const values=form.elements,b=form.querySelector('[type=submit]');b.disabled=true;
     try{created=JourneyBooks.create({kind:'plan',title:values.title.value.trim(),destinations:JourneyBooks.places(values.places.value),startDate:values.start.value});if(!created)throw Error('请填写有效的行程名称和日期，并检查本机剩余空间。');
      form.querySelector('[role=status]').textContent='待出发行程已创建，可以继续查看和调整。';b.hidden=true;form.querySelector('[data-pi-ai]').hidden=true;form.querySelector('.pi-created-actions').hidden=false;
      const invitation=form.querySelector('[data-pi-invite]');invitation.hidden=!values.invite.checked;invitation.onclick=()=>window.ClientFolio?.inviteJourney?ClientFolio.inviteJourney(created):toast('同行邀请请在 App 中体验');
      form.querySelector('[data-pi-open]').onclick=async()=>{await closeSheet();enter(created.id)};
      for(const input of form.querySelectorAll('input'))input.disabled=true;mount(host,{enter,back,missing:false});
     }catch(err){form.querySelector('[role=status]').textContent=err.message;b.disabled=false}finally{working=false}
    };
   },{kind:'itinerary'});
  });}
  const todayIso=new Date(Date.now()+28800000).toISOString().slice(0,10);
  const countdownFor=d=>{
   if(!d||!/^\d{4}-\d{2}-\d{2}$/.test(d))return '';
   const diff=Math.round((Date.parse(d+'T00:00:00Z')-Date.parse(todayIso+'T00:00:00Z'))/86400000);
   if(diff===0)return '今天出发 ✦';
   if(diff===1)return '明天出发';
   if(diff>1&&diff<=365)return '还有 '+diff+' 天出发';
   return '';
  };
  const cards=books.map(b=>{const plan=ItineraryModel.read(b),image=cover(b),places=(b.destinations||[]).join(' → '),date=b.startDate?b.startDate.replaceAll('-','.'):'出发日待定',recorded=store.moments.some(m=>m.bookId===b.id||m.trip===b.id)&&(!b.startDate||b.startDate<=todayIso);
   const cd=countdownFor(b.startDate),paired=(b.routes?.length||0)+(b.services?.length||0);
   return '<article class="pi-card"><button type="button" class="pi-card-open" data-pi-plan="'+clean(b.id)+'"><div class="pi-photo'+(image?'':' pi-photo-empty')+'">'+(image?'<img src="'+clean(image)+'" alt="'+clean(b.title)+'的旅行素材" loading="lazy">':'<span>下一程<br><small>等你留下第一张风景</small></span>')+'<small class="pi-state">'+(recorded?'旅途回忆':'待出发')+'</small>'+(cd?'<small class="pi-countdown">'+clean(cd)+'</small>':'')+'</div><div class="pi-card-copy"><span class="pi-dateline">'+clean(date)+'</span><strong>'+clean(b.title)+'</strong><span>'+clean(places||'目的地待定')+'</span><small>'+plan.days.length+' 天 · '+plan.entries.length+' 项安排'+(paired?' · 已配 '+paired+' 项行家/路线':' · 可顺手配在地行家')+'</small></div></button><div class="pi-card-actions"><button type="button" data-pi-share="'+clean(b.id)+'">分享</button><button type="button" data-pi-remind="'+clean(b.id)+'">提醒</button>'+(sources(b).length>1?'<button type="button" data-pi-cover="'+clean(b.id)+'">首图</button>':'')+'<button type="button" class="pi-card-delete" data-pi-delete="'+clean(b.id)+'">删除</button></div></article>';
  }).join('');
  host.innerHTML='<section class="pi-index"><header class="pi-heading"><div class="pi-top"><h1>我的行程</h1><button type="button" class="pi-new" data-pi-create>＋ 新建行程</button></div><small>用自己的风景，留住走过的每一程。</small></header>'+(missing?'<p role="status">当前设备没有这趟行程，可以从朋友分享中复制。</p>':'')+(cards||'<div class="pi-empty"><b>下一程，想去哪里？</b><p>新建一趟行程，或请游心陪你安排。</p><button type="button" class="pi-primary" data-pi-empty>免费行程 DIY</button></div>')+'</section>';
  host.querySelector('[data-pi-create]').onclick=create;host.querySelector('[data-pi-empty]')?.addEventListener('click',()=>AIJourney.openDIY());
  for(const b of host.querySelectorAll('[data-pi-plan]'))b.onclick=()=>enter(b.dataset.piPlan);
  for(const b of host.querySelectorAll('[data-pi-share]'))b.onclick=()=>RoamindShare.open({kind:'journey',id:b.dataset.piShare,back:()=>closeSheet()});
  for(const b of host.querySelectorAll('[data-pi-remind]'))b.onclick=()=>RoamindReminders.open({journeyId:b.dataset.piRemind});
  for(const b of host.querySelectorAll('[data-pi-cover]'))b.onclick=()=>{const book=JourneyBooks.get(b.dataset.piCover),items=sources(book);openSheet('选择行程首图','<div class="pi-cover-grid">'+items.map(m=>'<button type="button" data-cover-moment="'+clean(m.id)+'"><img alt="" src="'+clean(m.src)+'"><span>'+clean(m.title||'旅行素材')+'</span></button>').join('')+'</div>',h=>{h.onclick=e=>{const x=e.target.closest('[data-cover-moment]');if(!x)return;try{localStorage.setItem(prefsKey,JSON.stringify({...prefs(),[book.id]:x.dataset.coverMoment}));mount(host,{enter,back,missing});closeSheet()}catch{toast('首图未保存，请检查本机空间。')}}});};
  for(const b of host.querySelectorAll('[data-pi-delete]'))b.onclick=()=>{JourneyBooks.confirmRemove(b.dataset.piDelete,{kind:'trip',onRemoved:()=>mount(host,{enter,back,missing:false})});};
 }
 return {mount,cover,selectedCover};
})();

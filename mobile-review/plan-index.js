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
 const mapArt=()=>mediaArt['trip-map']||'/art/trip-map.webp';
 function selectedCover(book,items,preferences=prefs()){
  const preferred=book&&preferences[book.id];
  if(!preferred||preferred==='@map')return null;
  const choices=items||sources(book);
  return choices.find(item=>item.id===preferred)||choices.find(item=>item.momentId===preferred)||null;
 }
 function currentPhoto(book,items,preferences){
  if(preferences[book.id]==='@map')return null;
  return selectedCover(book,items,preferences)||items.find(item=>item.poster)||items[0]||null;
 }
 function cover(book){return book?currentPhoto(book,sources(book),prefs())?.src||'':'';}
 function dateLabel(iso){return Number(iso.slice(5,7))+'月'+Number(iso.slice(8,10))+'日';}
 function dates(book,days){
  const first=ItineraryModel.dateFor(book.startDate,0),last=ItineraryModel.dateFor(book.startDate,Math.max(0,days-1));
  if(!first)return '<span>日期待定</span>';
  const line=(iso,prefix)=>'<time datetime="'+iso+'" aria-label="'+iso+'">'+prefix+dateLabel(iso)+'</time>';
  return line(first,'')+(last&&last!==first?line(last,'至 '):'');
 }
 function countdown(first,today){
  if(!first)return '';
  const diff=(Date.parse(first+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
  if(diff===0)return '今天出发';
  if(diff===1)return '明天出发';
  return diff>1&&diff<=365?'还有 '+diff+' 天出发':'';
 }
 function card(info,index,today){
  const {book,plan,photo,recorded}=info,id=clean(book.id),title=clean(book.title),days=plan.days.length;
  const remaining=countdown(book.startDate,today)||(info.group===0?'行程中':'');
  const state=recorded?'旅途回忆':!book.startDate?'日期待定':book.startDate<today?'过往行程':'待出发';
  const places=(book.destinations||[]).map(place=>RoamindUI.cityLabel(place,place)).join(' · ');
  const paired=(book.routes?.length||0)+(book.services?.length||0);
  return `<article class="pi-card">
   <button type="button" class="pi-card-open" data-pi-plan="${id}" aria-label="查看行程：${title}">
    <span class="pi-photo"><img src="${clean(photo?.src||mapArt())}" alt="" loading="${index?'lazy':'eager'}" decoding="async"></span>
    <span class="pi-card-body"><span class="pi-dateline">${RoamindUI.icon('calendar',17)}${dates(book,days)}</span>
     <span class="pi-card-copy"><strong>${title}</strong>${places?'<span class="pi-places">'+clean(places)+'</span>':''}
      <span class="pi-facts"><span>${days} 天</span><span>${plan.entries.length} 项安排</span>${paired?'<span>已选 '+paired+' 项服务</span>':''}</span>
      <span class="pi-state pi-sr">${state}</span>${remaining?'<span class="pi-countdown">'+remaining+'</span>':''}
     </span></span>
   </button><button class="pi-more" data-pi-more="${id}" type="button" aria-label="${title}的更多操作" aria-haspopup="dialog"><svg width="24" height="24" viewBox="0 0 24 24" focusable="false" aria-hidden="true" fill="currentColor"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg></button>
  </article>`;
 }
 function mount(host,{enter,back,missing}){
  const preferences=prefs(),recordedIds=new Set(store.moments.flatMap(m=>[m.bookId,m.trip]).filter(Boolean));
  const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const upcomingLimit=ItineraryModel.dateFor(today,30);
  const rows=JourneyBooks.list().map(book=>{
   const items=sources(book),photo=currentPhoto(book,items,preferences),plan=ItineraryModel.read(book);
   const rank=(photo?4:0)+(plan.entries.length?2:0)-(book.fieldSample?1:0);
   const first=ItineraryModel.dateFor(book.startDate,0),last=ItineraryModel.dateFor(first,Math.max(0,plan.days.length-1));
   const group=first&&first<=today&&last>=today?0:first>today&&first<=upcomingLimit?1:2;
   return {book,items,photo,plan,rank,group,recorded:recordedIds.has(book.id)&&(!book.startDate||book.startDate<=today)};
  }).sort((a,b)=>{
   if(a.group!==b.group)return a.group-b.group;
   if(a.group<2)return a.book.startDate.localeCompare(b.book.startDate);
   return b.rank-a.rank||String(b.book.startDate||'').localeCompare(String(a.book.startDate||''));
  });
  function create(){return requireSignedIn(()=>{
   openSheet('新建行程','<form class="pi-create"><label>行程名称<input name="title" maxlength="60" required placeholder="例如 大理周末"></label><label>目的地 <small>选填，多个地点用顿号「、」或逗号隔开</small><input name="places" placeholder="例如 喜洲、沙溪、洱海"></label><label>出发日 <small>选填</small><input name="start" type="date"></label><label class="pi-invite"><input type="checkbox" name="invite"><span><b>邀请同行</b><small>创建后选择同行人</small></span></label><p role="status" aria-live="polite"></p><button class="pi-primary" type="submit">创建行程</button><button type="button" data-pi-ai>规划行程</button><div class="pi-created-actions" hidden><button class="pi-primary" type="button" data-pi-open>查看行程</button><button type="button" data-pi-invite hidden>选择同行人</button></div></form>',paper=>{
    const form=paper.querySelector('form');let created=null,working=false;
    form.querySelector('[data-pi-ai]').onclick=()=>AIJourney.openDIY({prefill:form.elements.places.value?'帮我安排去'+form.elements.places.value+'的行程':''});
    form.onsubmit=e=>{e.preventDefault();if(created||working)return;working=true;const values=form.elements,b=form.querySelector('[type=submit]');b.disabled=true;
     try{created=JourneyBooks.create({kind:'plan',title:values.title.value.trim(),destinations:JourneyBooks.places(values.places.value),startDate:values.start.value});if(!created)throw Error('请填写有效的行程名称和日期，并检查本机剩余空间。');
      form.querySelector('[role=status]').textContent='行程已创建。';b.hidden=true;form.querySelector('[data-pi-ai]').hidden=true;form.querySelector('.pi-created-actions').hidden=false;
      const invitation=form.querySelector('[data-pi-invite]');invitation.hidden=!values.invite.checked;invitation.onclick=()=>window.ClientFolio?.inviteJourney?ClientFolio.inviteJourney(created):toast('请在游心 App 中邀请同行人');
      const next=form.querySelector('[data-pi-open]');next.onclick=async()=>{await closeSheet();enter(created.id)};next.focus({preventScroll:true});
      for(const input of form.querySelectorAll('input'))input.disabled=true;mount(host,{enter,back,missing:false});
     }catch(err){form.querySelector('[role=status]').textContent=err.message;b.disabled=false}finally{working=false}
    };
   },{kind:'itinerary'});
  });}
  function openOptions(row){
   const {book}=row,id=clean(book.id);
   const paired=[book.routes?.length?book.routes.length+' 条路线':'',book.services?.length?book.services.length+' 项在地服务':''].filter(Boolean).join(' · ');
   const action=(key,label,icon)=>`<button type="button" data-pi-${key}="${id}">${RoamindUI.icon(icon,21)}<span>${label}</span></button>`;
   openSheet('行程操作',`<div class="pi-options"><p>${clean(book.title)}${paired?'<small>'+paired+'</small>':''}</p>${action('share','分享行程','arrow')}${action('remind','行程提醒','calendar')}${action('cover','更换封面','image')}${action('delete','删除行程','close')}</div>`,paper=>{
    const again=()=>openOptions(row);
    paper.querySelector('[data-pi-share]').onclick=()=>RoamindShare.open({kind:'journey',id:book.id,back:again});
    paper.querySelector('[data-pi-remind]').onclick=()=>RoamindReminders.open({journeyId:book.id,back:again});
    paper.querySelector('[data-pi-cover]').onclick=()=>chooseCover(row,again);
    paper.querySelector('[data-pi-delete]').onclick=()=>JourneyBooks.confirmRemove(book.id,{kind:'trip',onRemoved:()=>mount(host,{enter,back,missing:false})});
   },{kind:'itinerary'});
  }
  function chooseCover({book,items,photo},goBack){
   const choices=[...items,{id:'@map',src:mapArt(),title:'折页地图'}],active=photo?.id||'@map';
   const html=choices.map(item=>{
    const selected=item.id===active;
    return `<button type="button" aria-pressed="${selected}" data-cover-moment="${clean(item.id)}"><img src="${clean(item.src)}" alt="" loading="lazy"><span>${clean(item.title||'旅行素材')}${selected?RoamindUI.icon('check',18):''}</span></button>`;
   }).join('');
   const note=items.length?'':'<p class="pi-cover-note">添加行程照片或视频后，可选择封面。</p>';
   openSheet('选择行程封面',note+'<div class="pi-cover-grid">'+html+'</div>',paper=>{
    paper.onclick=async event=>{
     const choice=event.target.closest('[data-cover-moment]');if(!choice)return;
     try{localStorage.setItem(prefsKey,JSON.stringify({...prefs(),[book.id]:choice.dataset.coverMoment}));}
     catch{toast('封面未保存，请检查本机空间。');return;}
     await closeSheet();
     const scroll=host.scrollTop;
     mount(host,{enter,back,missing});host.scrollTop=scroll;
     host.querySelector('[data-pi-more="'+CSS.escape(book.id)+'"]')?.focus({preventScroll:true});
    };
   },{kind:'itinerary',back:goBack});
  }
  const totalDays=rows.reduce((sum,r)=>sum+(r.plan?.days?.length||0),0);
  const heroArt=mediaArt['atelier-itinerary']||mapArt();
  host.innerHTML='<section class="pi-index"><header class="pi-heading jr-library-head"><div class="jr-shelf-scene rm-atelier-hero"><div class="jr-shelf-title"><h1>我的行程</h1><p>'+rows.length+' 趟行程'+(totalDays?' · '+totalDays+' 天安排':'')+'</p><button type="button" class="pi-new" data-pi-create aria-label="新建行程">'+(window.RoamindUI?.icon('plus',17)||'')+'新建行程</button></div><img class="jr-shelf-art" src="'+clean(heroArt)+'" alt="" width="160" height="140" decoding="async"></div></header>'+
   (missing?'<p role="status">本机没有这趟行程，可从分享文件复制。</p>':'')+
   (rows.length?'<div class="pi-list">'+rows.map((row,index)=>card(row,index,today)).join('')+'</div>':'<div class="pi-empty"><img src="'+clean(mapArt())+'" alt=""><h2>暂无行程</h2><p>新建行程，或输入目的地和日期开始规划。</p><button type="button" class="pi-primary" data-pi-empty>规划行程</button></div>')+'</section>';
  host.querySelector('[data-pi-create]').onclick=create;
  host.querySelector('[data-pi-empty]')?.addEventListener('click',()=>AIJourney.openDIY());
  host.querySelector('.pi-list')?.addEventListener('click',event=>{
   const target=event.target.closest('button');if(!target)return;
   if(target.hasAttribute('data-pi-plan'))enter(target.dataset.piPlan);
   else if(target.hasAttribute('data-pi-more')){const row=rows.find(({book})=>book.id===target.dataset.piMore);if(row)openOptions(row);}
  });
 }
 return {mount,cover,selectedCover};
})();

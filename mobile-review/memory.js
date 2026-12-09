/* The film mounts, portable recorder, loose paper and relief atlas follow the approved mobile drawings. */
window.RefMemory=(()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const tripTitles={all:'全部行程',dianxi:'滇西慢行',snow:'雪山周末',shaxi:'沙溪古镇'};
 const remembered=new WeakMap();
 const selection={scope:'all',sub:{all:'all',book:'all',trip:'all'},day:'',range:null};
 let feedSession=null,recentSavedId='';
 function noteSaved(moment){recentSavedId=typeof moment?.id==='string'?moment.id:''}
 function clearFilters(){
  const previous={...selection,sub:{...selection.sub}};resetBrowse();
  if(window.PlacePicker&&!PlacePicker.clear('memory')){Object.assign(selection,previous);return false}
  return true;
 }
 const portraitSamples=[
  {id:'xy-valley-portrait',type:'video',title:'山脚下的蓝月谷',body:'水面微微晃了一下，倒影比山先动。',trip:'snow',place:'蓝月谷',date:'11月26日 14:38',cover:'xy-valley-poster',clip:'xy-valley-film',width:360,height:640,duration:'0:03',credit:'影像示例由 Liuxingy 的《丽江玉龙蓝月谷 04》摄影衍生，裁成竖幅并加入运镜。CC BY-SA 4.0。'},
  {id:'xy-shaxi-portrait',type:'photo',title:'沙溪街巷',body:'顺着街边的树荫，走回古镇中央。',trip:'shaxi',place:'沙溪古镇',date:'11月25日 10:32',cover:'xy-shaxi-photo',width:450,height:600,credit:'摄影 Matthieu Lelievre，原作《Shaxi, Yunnan, China》，竖幅裁切。CC BY-SA 2.0。'}
 ];
 function installSamples(data,persist){
  if(data.xyPortraitSamples)return;
  const existing=new Set(data.moments.map(m=>m.id));
  portraitSamples.forEach(m=>{if(!existing.has(m.id))data.moments.push({...m})});
  data.xyPortraitSamples=true;persist();
 }
 installSamples(store,save);
 const levels=[12,22,30,16,35,23,55,46,88,72,45,35,60,42,27,40,51,29,19,34,25,17,32,20,26,16,13,17,25,12,18,10,14,9,7,13];
 function stocks(art){
  for(const [name,key] of [['forest','bg'],['key','brass-key'],['paper','paper'],['grain','grain'],['atlas','terrain']]){
   if(art[key])document.documentElement.style.setProperty('--rm-'+name,'url("'+art[key]+'")');
  }
  if(art['paper-pinned'])document.documentElement.style.setProperty('--rm-bound-note','url("'+art['paper-pinned']+'")');
 }
 function poster(m,art){
  return m.poster&&/^data:image\//.test(m.poster)?m.poster:(art[m.cover]||'');
 }
 function tripTitle(id){return window.JourneyBooks?.get(id)?.title||tripTitles[id]}
 function meta(m){return [m.date,tripTitle(m.trip)||m.place].filter(Boolean).join(' · ')}
 function applyAspect(mount,w,h){
  if(!(w>0&&h>0)||!mount)return;
  const ratio=w/h;
  if(mount.hasAttribute('data-cine-format'))mount.dataset.cineFormat=ratio<1?'portrait':'wide';
  else mount.dataset.rmShape=ratio<1?'portrait':ratio<1.25?'square':'landscape';
  mount.style.setProperty('--rm-image-ratio',String(ratio));
 }
 function proofAspect(el,w,h){
  if(!el.matches('.pc-proof>video,.pc-proof>img,video.lt-original,img.original-photo')||!(w>0&&h>0))return;
  el.dataset.rmPreview=w<h?'portrait':'landscape';el.style.setProperty('--rm-preview-ratio',String(w/h));
 }
 document.addEventListener('load',e=>{
  const el=e.target,wrap=el.closest?.('[data-auto-aspect]');
  if(el.tagName==='IMG'&&wrap)applyAspect(wrap,el.naturalWidth,el.naturalHeight);
  if(el.tagName==='IMG')proofAspect(el,el.naturalWidth,el.naturalHeight);
 },true);
 document.addEventListener('loadedmetadata',e=>{
  const el=e.target;if(el.tagName==='VIDEO'){applyAspect(el.closest('.rm-mounted,.cine-card'),el.videoWidth,el.videoHeight);proofAspect(el,el.videoWidth,el.videoHeight)}
 },true);
 function picture(m,art,caption=false){
  const isFilm=m.type==='video'||m.type==='live',src=poster(m,art);
  const clock=m.duration&&m.duration!=='LIVE'?m.duration:'';
  const ratio=Number(m.width)/Number(m.height),size=Number.isFinite(ratio)&&ratio>0?' data-rm-shape="'+(ratio<1?'portrait':ratio<1.25?'square':'landscape')+'" style="--rm-image-ratio:'+ratio+'"':' data-auto-aspect';
  return '<div class="rm-mounted"'+size+'><div class="rm-frame'+(isFilm?' rm-movie':'')+'"><div class="rm-filmface">'+
   '<button class="rm-imagekey" '+(isFilm?'data-media':'data-detail')+'="'+esc(m.id)+'" aria-label="'+(isFilm?'播放':'打开')+'：'+esc(m.title)+'">'+
   (src?'<img src="'+esc(src)+'" alt="">':'<span class="rm-imageless">'+(isFilm?'视频':'照片')+'</span>')+
   (m.place?'<span class="cine-place rm-picture-place">'+esc(m.place)+'</span>':'')+
   (caption&&m.type!=='live'?'<span class="rm-filmtitle">'+esc(m.title)+'</span>':'')+
   (isFilm?'<span class="cine-run rm-picture-run" data-kind="'+(m.type==='live'?'live':'video')+'"><i aria-hidden="true"></i>'+esc(m.type==='live'?'LIVE':clock||'播放')+'</span>':'')+
   '</button></div></div><aside class="rm-margin-caption" aria-label="片刻手记">'+window.PortraitNote.markup(m,tripTitle(m.trip))+'</aside>'+
   '<div class="rm-print-label cine-caption"><span>'+esc(m.date||'')+(m.date&&tripTitle(m.trip)?'<i></i>':'')+esc(tripTitle(m.trip)||'')+'</span><button type="button" data-detail="'+esc(m.id)+'">'+esc(m.title)+'</button>'+(m.body&&m.body!==m.title?'<p>'+esc(m.body)+'</p>':'')+'</div></div>';
 }
 function audioCard(m,art){
  if(window.RoamindRecorder)return RoamindRecorder.markup(m,{bookId:m.bookId||m.trip,art,showMemo:true});
  const duration=m.duration||(m.clip==='voice'?'00:26':'');
  return '<div class="rm-deck-wrap"><div class="rm-recorder" data-audio-id="'+esc(m.id)+'" aria-label="录音：'+esc(m.title)+'">'+
    '<img alt="" src="'+esc(art.recorder)+'"><span class="rm-lcd"><b>'+esc(m.title)+'</b><span class="rm-lcd-foot"><i class="rm-wave" aria-hidden="true">'+levels.map(h=>'<i style="height:'+h+'%"></i>').join('')+'</i><em>'+esc(duration)+'</em></span></span>'+
    '<button class="rm-audio-play" type="button" data-media="'+esc(m.id)+'" aria-pressed="false" aria-label="播放录音：'+esc(m.title)+'"><i aria-hidden="true"></i><small class="rm-sr">播放录音</small></button></div>'+
    (m.body?'<p class="rm-audio-memo">'+esc(m.body)+'</p>':'')+'</div>';
 }
 function syncTape(e){
  if(e.target.tagName!=='AUDIO')return;
  const a=e.target,b=a.closest('.rm-recorder');if(!b||b.classList.contains('rec-device'))return;
  const active=!a.paused&&!a.ended;
  b.setAttribute('aria-pressed',String(active));
  const play=b.querySelector('.rm-audio-play');play?.setAttribute('aria-pressed',String(active));
  play?.setAttribute('aria-label',(active?'暂停录音：':'播放录音：')+(b.querySelector('.rm-lcd b')?.textContent||''));
  const seconds=a.ended?a.duration:a.currentTime;if(!Number.isFinite(seconds))return;
  b.querySelector('.rm-lcd em').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(Math.floor(seconds)%60).padStart(2,'0');
 }
 for(const type of ['play','pause','timeupdate','ended'])document.addEventListener(type,syncTape,true);
 function note(m,pinned){
  return MemoryStock.slip(m,pinned);
 }
 function element(m,art,inBook=false){
  if(m.type==='audio')return audioCard(m,art);
  if(m.type==='text')return note(m,inBook);
  return picture(m,art,inBook&&m.type!=='live');
 }
 function timeline(moments,art,inBook=false,projection=null){
  return '<div class="rm-timeline">'+moments.map(m=>{
   const featured=projection?.[0]?.id===m.id;
   const entry=featured?MemoryCinema.render(projection,art,tripTitle(m.trip)||m.place||'最近片刻'):'<div class="rm-entry-bar"><button class="rm-time" data-detail="'+esc(m.id)+'" aria-label="查看片刻：'+esc(m.title)+'">'+esc(inBook?[m.date,m.place].filter(Boolean).join(' · '):meta(m))+'</button><button type="button" class="rm-quick-3d" data-rm-holo="'+esc(m.id)+'" aria-label="为「'+esc(m.title)+'」制作 旅行明信片">制卡</button></div>'+element(m,art,inBook);
   return '<article class="rm-entry'+(featured?' cine-feature':'')+'" data-rm-id="'+esc(m.id)+'">'+entry+'</article>';
  }).join('')+'</div>';
 }
 const demoIds=new Set([...seed,...portraitSamples].map(m=>m.id));
 const calendar=m=>{
  const raw=m.createdAt;
  const stamp=typeof raw==='number'||typeof raw==='string'&&/^\d{12,}$/.test(raw)?Number(raw):typeof raw==='string'?Date.parse(raw):NaN;
  const created=Number.isFinite(stamp)&&stamp>0?new Date(stamp):null;
  const date=String(m.date||'')||(created?created.getFullYear()+'年'+(created.getMonth()+1)+'月'+created.getDate()+'日':'');
  const parts=date.match(/(?:(\d{4})[年\/.-])?(\d{1,2})[月\/.-](\d{1,2})(?:日|(?=$|\D))/);
  if(!parts)return {key:'unknown',monthKey:'unknown',monthName:'时间待补',label:'时间待补',short:'—',day:'待补',order:-1};
  const month=Number(parts[2]),day=Number(parts[3]);
  const year=Number(parts[1])||created?.getFullYear()||(demoIds.has(m.id)?2026:0);
  const prefix=year?year+'年':'',monthName=prefix+month+'月';
  return {year,iso:year?year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0'):'',key:(year||'')+'-'+month+'-'+day,monthKey:(year||'')+'-'+month,monthName,label:monthName+day+'日',short:month+'月',day,epoch:year?Date.UTC(year,month-1,day):null,order:((year||new Date().getFullYear())*100+month)*100+day};
 };
 function timeOrder(m){const t=String(m.date||'').match(/(\d{1,2}):(\d{2})/);return t?Number(t[1])*60+Number(t[2]):-1}
 function belongs(m,book){return window.XYBook?.hasMoment?XYBook.hasMoment(book.id,m.id):m.trip===book.trip&&(m.bookId||m.trip)===book.id}
 function scopeTrip(){
  const group=selection.scope,id=selection.sub[group];
  if(group==='trip'&&id!=='all')return id;
  if(group==='book'&&id!=='all')return RoamindBooks.get(id)?.trip||'all';
  return 'all';
 }
 function assignBook(m){
  if(!m)return;
  if(!m.createdAt)m.createdAt=Date.now();
  if(selection.scope==='book'&&selection.sub.book!=='all'&&RoamindBooks.get(selection.sub.book)?.trip===m.trip)m.bookId=selection.sub.book;
 }
 const folded=s=>String(s||'').normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
 function search(moments,query){
  const tokens=folded(query).split(/\s+/).filter(Boolean);
  const matches=(...fields)=>{const stack=folded(fields.filter(Boolean).join(' '));return tokens.every(t=>stack.includes(t))};
  const books=RoamindBooks.list();
  const typeName={audio:'录音',text:'文字',video:'视频',live:'LIVE 动图',photo:'照片'};
  return [...moments.filter(m=>matches(m.title,m.body,m.place,m.date,calendar(m).label,tripTitle(m.trip),...books.filter(b=>belongs(m,b)).map(b=>b.title),typeName[m.type])).map(m=>({
   id:m.id,kind:'moment',title:m.title||'未命名片刻',subtitle:[typeName[m.type],m.place||tripTitle(m.trip),m.date].filter(Boolean).join(' · ')
  })),...books.filter(b=>matches(b.title,b.place,tripTitle(b.trip),'手账',({lake:'湖畔放映',snow:'雪线来信',town:'古镇漫游'})[b.template],...moments.filter(m=>belongs(m,b)).map(m=>m.date))).map(b=>({id:b.id,kind:'book',title:b.title,subtitle:['手账',b.place].filter(Boolean).join(' · ')}))];
 }
 function secondaryOptions(group,moments,books){
  if(group==='book')return [['all','全部手账'],...books.map(b=>[b.id,b.title])];
  if(group==='trip'){
   const present=new Set([...books.map(b=>b.id),...moments.map(m=>m.bookId||m.trip)].filter(k=>k&&k!=='all'));
   return [['all','全部行程'],...Array.from(present,id=>[id,books.find(b=>b.id===id)?.title||tripTitles[id]||'未命名行程'])];
  }
  const months=new Map();
  for(const m of moments){const c=calendar(m);if(!months.has(c.monthKey))months.set(c.monthKey,c)}
  return [['all','全部时间'],['week','近7天'],['month','近30天'],...Array.from(months.values()).sort((a,b)=>b.order-a.order).map(c=>[c.monthKey,c.monthName])];
 }
 function scopedList(moments,group,id,books){
  const book=group==='book'&&books.find(b=>b.id===id);
  const now=new Date(),today=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate());
  const list=moments.filter(m=>{
   if(selection.range){const iso=calendar(m).iso;if(!iso||iso<selection.range.from||iso>selection.range.to)return false;}
   if(group==='book')return book?belongs(m,book):books.some(b=>belongs(m,b));
   if(id==='all')return true;
   if(group==='trip')return (m.bookId||m.trip)===id;
   const c=calendar(m);
   if(id==='month'||id==='week')return c.epoch!=null&&c.epoch<=today&&today-c.epoch<(id==='week'?7:30)*86400000;
   return c.monthKey===id;
  });
  return list.sort((a,b)=>calendar(b).order-calendar(a).order||timeOrder(b)-timeOrder(a));
 }
 function leave(){feedSession?.abort();feedSession=null}
 function feed(host,o){
  leave();stocks(o.art);
  const events=new AbortController();feedSession=events;
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:events.signal});
  const rail=document.getElementById('ltRail'),tabs=document.getElementById('ltTabs');
  const group=selection.scope,books=group==='trip'?JourneyBooks.list():RoamindBooks.list(),subs=secondaryOptions(group,o.moments,books);
  if(!subs.some(([id])=>id===selection.sub[group]))selection.sub[group]='all';
  const id=selection.sub[group],selectedBook=group==='book'&&id!=='all'?books.find(b=>b.id===id):null;
  const place=window.PlacePicker?.current('memory'),located=o.moments.filter(m=>!window.PlacePicker||PlacePicker.matchesMoment(m));
  const list=scopedList(located,group,id,books),days=new Map();
  const recent=o.moments.find(m=>m.id===recentSavedId),hiddenRecent=recent&&!list.some(m=>m.id===recent.id);
  const hiddenReason=hiddenRecent?(place&&!PlacePicker.matchesMoment(recent)?'它'+(recent.place?'记录在「'+recent.place+'」':'未填写地点')+'，当前只显示「'+place.name+'」。':'它不在当前的时间或行程筛选范围内。'):'';
  for(const moment of list){const d=calendar(moment);if(!days.has(d.key))days.set(d.key,{...d,items:[]});days.get(d.key).items.push(moment)}
  const dayEntries=Array.from(days.values());
  tabs.setAttribute('aria-label','回忆导航');
  tabs.innerHTML=RoamindUI.memoryTabs('latest',true);
  for(const row of tabs.children){
   let start=null;
   listen(row,'pointerdown',e=>{if(e.isPrimary&&e.button===0&&row.scrollWidth<=row.clientWidth+1)start={id:e.pointerId,x:e.clientX,y:e.clientY}});
   listen(row,'pointercancel',()=>{start=null});
   listen(row,'pointerup',e=>{
    if(!start||e.pointerId!==start.id)return;
    const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;
    if(Math.abs(dx)<32||Math.abs(dx)<1.35*Math.abs(dy))return;
    const items=Array.from(row.children),index=items.findIndex(b=>b.getAttribute('aria-pressed')==='true');
    const next=items[index+(dx<0?1:-1)];
    if(next){e.preventDefault();next.click()}
   });
   if(row.scrollWidth<=row.clientWidth+1)row.style.touchAction='pan-y';
  }
  listen(tabs,'click',e=>{
   const b=e.target.closest('[data-rm-scope],[data-rm-sub]');if(!b||b.getAttribute('aria-pressed')==='true'&&!(b.dataset.rmScope==='all'&&group!=='all'))return;
   if(b.dataset.rmScope==='book'){o.openLibrary();return;}
   if(b.dataset.rmScope==='vault'){o.openVault?.();return;}
   if(b.dataset.rmScope==='trip'){o.openPlans();return;}
   if(b.dataset.rmScope)selection.scope=b.dataset.rmScope;else selection.sub[group]=b.dataset.rmSub;
   selection.range=null;
   selection.day='';host.scrollTop=0;feed(host,o);
   const selector=b.dataset.rmScope?'[data-rm-scope][aria-pressed=true]':'[data-rm-sub][aria-pressed=true]';
   tabs.querySelector(selector)?.focus({preventScroll:true});
  });
  rail.setAttribute('aria-label','按时间查找片刻');rail.dataset.rmRail='time';
  let lastYear=null;
  rail.innerHTML='<button type="button" class="rm-time-filter lt-rail-caption" data-rm-date-picker aria-haspopup="dialog" aria-label="选择日期或日期范围">'+RoamindUI.icon('calendar',19)+'<span>选日期</span></button>'+dayEntries.map(d=>{const year=d.year||'未知';const divider=lastYear!==year?'<div class="rm-year-cell" aria-label="'+esc(year)+'年">'+esc(year)+'</div>':'';lastYear=year;return divider+'<button type="button" data-rm-day="'+esc(d.key)+'" aria-label="'+esc(d.label)+'"><small>'+esc(d.short)+'</small><b>'+esc(d.day)+'</b></button>'}).join('');
  const activeSubLabel=(subs.find(([val])=>val===id)?.[1])||'全部时间';
  function datePicker(){
   const quickPills='<div class="rm-date-presets" role="group" aria-label="快捷时间段">'+subs.map(([val,label])=>'<button type="button" data-rm-preset="'+esc(val)+'" aria-pressed="'+(val===id&&!selection.range)+'">'+esc(label)+'</button>').join('')+'</div>';
   openSheet('按日期筛选','<form class="rm-date-form">'+quickPills+'<label>开始日期<input type="date" name="from" required></label><label>结束日期 <small>不填则只看当天</small><input type="date" name="to"></label><p role="status"></p><button type="submit" class="pi-primary">查看片刻</button><button type="button" data-rm-clear-date>显示全部时间</button></form>',h=>{const f=h.querySelector('form');f.elements.from.value=selection.range?.from||'';f.elements.to.value=selection.range?.to||'';
    h.querySelectorAll('[data-rm-preset]').forEach(btn=>btn.onclick=()=>{selection.range=null;selection.sub[group]=btn.dataset.rmPreset;selection.day='';closeSheet();host.scrollTop=0;feed(host,o)});
    f.onsubmit=e=>{e.preventDefault();const from=f.elements.from.value,to=f.elements.to.value||from;if(!from||to<from){f.querySelector('[role=status]').textContent='结束日期不能早于开始日期。';return}selection.range={from,to};selection.sub[group]='all';selection.day='';closeSheet();host.scrollTop=0;feed(host,o)};
    h.querySelector('[data-rm-clear-date]').onclick=()=>{selection.range=null;selection.sub[group]='all';selection.day='';closeSheet();feed(host,o)};
   });
  }
  rail.querySelector('[data-rm-date-picker]').onclick=datePicker;
  const contextBook=!!selectedBook,contextTrip=group==='trip'&&id!=='all';
  const lead=list.find(m=>(m.type==='video'||m.type==='live')&&(m.poster||o.art[m.cover]));
  const projection=lead?[lead,...list.filter(m=>m!==lead&&lead.trip&&lead.trip!=='all'&&m.trip===lead.trip&&['video','photo','live'].includes(m.type)&&(m.poster||o.art[m.cover])).slice(0,4)]:null;
  const momentsArt=o.art['atelier-moments']||'';
  const timeBadge=selection.range?(selection.range.from===selection.range.to?selection.range.from:selection.range.from+' 至 '+selection.range.to):activeSubLabel;
  const showFeedTools=id!=='all'||Boolean(selection.range)||contextTrip||contextBook;
  host.innerHTML='<div class="rm-feed">'+
   '<header class="rm-moments-hero jr-library-head"><div class="jr-shelf-scene rm-atelier-hero"><div class="jr-shelf-title"><h1 class="rm-feed-count">旅行片刻</h1><p>共 '+list.length+' 条片刻'+(id!=='all'||selection.range?' · '+esc(timeBadge):'')+'</p><button type="button" class="rm-key" data-rm-create>'+(window.RoamindUI?.icon('plus',17)||'')+'整理手账</button></div>'+(momentsArt?'<img class="jr-shelf-art" src="'+esc(momentsArt)+'" alt="" width="160" height="140" decoding="async">':'')+'</div></header>'+
   (showFeedTools?'<div class="rm-feed-tools">'+(id!=='all'||selection.range?'<button type="button" class="rm-time-chip" data-rm-open-time>'+RoamindUI.icon('calendar',15)+'<span>'+esc(timeBadge)+'</span><i aria-hidden="true">▾</i></button>':'<span></span>')+'<div class="rm-book-actions">'+(contextTrip?'<button data-rm-plans>这趟行程 ›</button>':'')+(contextBook?'<button data-rm-library>翻开这本 ›</button>':'')+'</div></div>':'')+
   (hiddenRecent?'<section class="rm-saved-notice" aria-label="刚保存的片刻"><div><span aria-hidden="true">✓</span><strong>片刻已保存</strong></div><p>'+esc(hiddenReason)+'</p><div class="rm-saved-actions"><button type="button" data-detail="'+esc(recent.id)+'">查看片刻 <span aria-hidden="true">↗</span></button><button type="button" data-rm-show-all>查看全部</button></div></section>':'')+
   (place?'<div class="rm-place-summary"><span>片刻位置 · '+esc(place.name)+'<small>'+list.length+' 条片刻</small></span><button type="button" data-rm-clear-place>清除位置</button></div>':'')+
   (selection.range?'<button type="button" class="rm-range-summary" data-rm-range>'+esc(selection.range.from===selection.range.to?selection.range.from:selection.range.from+' — '+selection.range.to)+' · '+list.length+' 条片刻　编辑</button>':'')+
   (dayEntries.length?dayEntries.map(d=>'<section class="rm-day-group" data-rm-group="'+esc(d.key)+'" aria-label="'+esc(d.label)+'">'+timeline(d.items,o.art,false,projection)+'</section>').join(''):'<section class="rm-empty"><p>'+(place||selection.range||id!=='all'?'没有符合当前筛选的片刻。':'还没有片刻')+'</p><div class="rm-empty-actions">'+(selection.range||id!=='all'?'<button type="button" data-rm-all-time>查看全部时间</button><button type="button" data-rm-adjust-time>调整时间</button>':'')+(!place&&!selection.range&&id==='all'&&o.record?'<button type="button" data-rm-record>记录片刻</button>':'')+'</div></section>')+'</div>';
  MemoryCinema.bind(host,events.signal);
  host.querySelector('[data-rm-range]')?.addEventListener('click',datePicker);
  host.querySelector('[data-rm-open-time]')?.addEventListener('click',datePicker);
  host.querySelector('[data-rm-adjust-time]')?.addEventListener('click',datePicker);
  host.querySelector('[data-rm-all-time]')?.addEventListener('click',()=>{selection.range=null;selection.sub[group]='all';selection.day='';host.scrollTop=0;feed(host,o)});
  host.querySelector('[data-rm-record]')?.addEventListener('click',()=>o.record());
  host.querySelector('[data-rm-clear-place]')?.addEventListener('click',()=>{if(!PlacePicker.clear('memory'))toast('位置未能保存，请重试')});
  host.querySelector('[data-rm-show-all]')?.addEventListener('click',()=>{if(!clearFilters()){toast('筛选未能清除，请重试');return}host.scrollTop=0;if(feedSession===events)feed(host,o)});
  host.querySelector('[data-rm-create]').onclick=()=>window.MomentJournal?MomentJournal.open({bookId:selectedBook?.id||(contextTrip?id:''),from:selection.range?.from||'',to:selection.range?.to||''}):o.createBook?.();
  listen(host,'click',e=>{
   const hBtn=e.target.closest('[data-rm-holo]');
   if(!hBtn)return;
   const item=o.moments.find(m=>m.id===hBtn.dataset.rmHolo);
   if(item){window.RoamindTactile?.dialTick?.();window.RoamindVault?.openForMoment?.(item);}
  });
  host.querySelector('[data-rm-plans]')?.addEventListener('click',()=>o.openPlans?.(id));
  host.querySelector('[data-rm-library]')?.addEventListener('click',()=>o.openBook?.(selectedBook.id));
  const groups=Array.from(host.querySelectorAll('[data-rm-group]'));
  const buttons=new Map(Array.from(rail.querySelectorAll('[data-rm-day]'),b=>[b.dataset.rmDay,b]));
  function highlight(key){
   if(!buttons.has(key))return;selection.day=key;
   buttons.forEach((btn,k)=>btn.setAttribute('aria-current',String(k===key)));
  }
  function jump(key){
   const section=groups.find(s=>s.dataset.rmGroup===key);if(!section)return;
   const first=section===groups[0];
   const top=first?0:host.scrollTop+section.getBoundingClientRect().top-host.getBoundingClientRect().top-4;
   host.scrollTo({top,behavior:'instant'});highlight(key);
  }
  function updateBottom(){
   if(host.firstElementChild)host.firstElementChild.style.paddingBottom='14px';
  }
  if(groups.length){
   updateBottom();
   const observer=new ResizeObserver(updateBottom);observer.observe(host);observer.observe(groups.at(-1));
   events.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
   if(buttons.has(selection.day))jump(selection.day);else highlight(groups[0].dataset.rmGroup);
  }
  let queued=false;
  listen(host,'scroll',()=>{
   if(queued)return;queued=true;requestAnimationFrame(()=>{
    queued=false;if(events.signal.aborted||!groups.length)return;
    const edge=host.getBoundingClientRect().top+8;
    let current=groups[0];for(const node of groups){if(node.getBoundingClientRect().top>edge)break;current=node}
    if(selection.day!==current.dataset.rmGroup)highlight(current.dataset.rmGroup);
   });
  });
  listen(rail,'click',e=>{const b=e.target.closest('[data-rm-day]');if(b)jump(b.dataset.rmDay)});
  let pointer=null;
  const pointKey=e=>{
   const rect=rail.getBoundingClientRect();
   if(e.clientY<rect.top+22)rail.scrollTop-=14;else if(e.clientY>rect.bottom-22)rail.scrollTop+=14;
   const x=rect.left+Math.min(rect.width/2,24),y=Math.max(rect.top+1,Math.min(rect.bottom-1,e.clientY));
   return document.elementFromPoint(x,y)?.closest('[data-rm-day]')?.dataset.rmDay;
  };
  listen(rail,'pointerdown',e=>{
   const b=e.target.closest('[data-rm-day]');if(!b||e.button!==0||e.pointerType==='touch')return;
   e.preventDefault();pointer=e.pointerId;rail.setPointerCapture(pointer);window.RoamindTactile?.dialTick?.();jump(b.dataset.rmDay);b.focus({preventScroll:true});
  });
  listen(rail,'pointermove',e=>{if(e.pointerId===pointer){const key=pointKey(e);if(key&&key!==selection.day){window.RoamindTactile?.dialTick?.();jump(key)}}});
  listen(rail,'pointerup',e=>{if(pointer===e.pointerId)pointer=null});
  listen(rail,'lostpointercapture',()=>pointer=null);
  events.signal.addEventListener('abort',()=>{delete rail.dataset.rmRail},{once:true});
 }
 function period(moments){
  const dates=[...new Set(moments.map(m=>String(m.date||'').split(/\s/)[0]).filter(Boolean))];
  if(dates.length<=1)return dates[0]||'';
  return dates[dates.length-1]+' – '+dates[0];
 }
 function bookTimeline(book,moments,art){
  if(!moments.length)return '<p class="rm-empty">这本手账还没有片刻。</p>';
  const lead=moments.find(m=>m.type==='video'||m.type==='live')||moments.find(m=>m.type==='photo');
  if(!lead)return timeline(moments,art,true);
  const entries=moments.filter(m=>m!==lead);
  const title=lead.title||'',body=lead.body||'';
  const jot=body&&!entries.some(m=>m.type==='text')?
   '<article class="rm-entry"><div class="rm-time">'+esc([lead.date,lead.place].filter(Boolean).join(' · '))+'</div>'+note({id:lead.id,title,body},true)+'</article>':'';
  return '<div class="rm-book-hero">'+picture(lead,art,true)+'</div><div class="rm-timeline">'+jot+entries.map(m=>'<article class="rm-entry"><button data-detail="'+esc(m.id)+'" class="rm-time" aria-label="查看片刻：'+esc(m.title)+'">'+esc([m.date,m.place].filter(Boolean).join(' · '))+'</button>'+element(m,art,true)+'</article>').join('')+'</div>';
 }
 function detail(holder,s){
  const book=s.book,collection=s.moments,art=s.art;
  holder.classList.remove('rm-open-atlas');
  const existing=holder.querySelector('.bk-minibook')?.outerHTML||s.mini||'';
  if(existing)s.mini=existing;
  holder.innerHTML='<header class="bk-folio-head rm-book-head"><div><h2 class="rm-sr" tabindex="-1">'+esc(book.title)+'</h2>'+
   '<nav class="rm-bookbar"><button class="bk-action" data-bk-action="library">‹ 书架</button><button data-ref-route>路线手记 ›</button></nav>'+
   '<span class="rm-bookmeta">'+esc([period(collection),book.place].filter(Boolean).join(' · '))+'</span></div>'+
   '<button type="button" class="rm-cover-edit" data-bk-action="edit" aria-label="编辑手账封面">'+existing+'<span>编辑封面</span></button></header>'+
   bookTimeline(book,collection,art);
  holder.querySelector('[data-ref-route]').onclick=()=>showRoute(holder,s);
 }
 function setPaper(holder,on){const main=holder.closest('#ltMain');if(main)main.classList.toggle('rm-paper-atlas',on)}
 function showRoute(holder,s){
  const {book,moments,art}=s;
  s.route=true;s.originalScroll=holder.closest('#ltMain')?.scrollTop||0;
  const points=[...new Set(moments.map(m=>m.place).filter(Boolean))],mapped=book.trip==='dianxi';
  const atlasPhoto=mapped?art.terrain:art[book.trip==='snow'?'snowpeak':'shaxi'];
  const stops=points.slice(0,3).map((name,i)=>'<button type="button" class="rm-pin rm-pin-'+i+'" data-rm-stop="'+i+'" aria-label="翻到'+esc(name)+'的片刻"><i>'+(i+1)+'</i><span>'+esc(name)+'</span></button>').join('');
  const ordered=moments.slice().reverse();
  holder.classList.add('rm-open-atlas');setPaper(holder,true);
  holder.innerHTML='<div class="rm-atlas">'+
   '<div class="rm-mapimage'+(mapped?'':' rm-map-photo')+'" style="background-image:url(&quot;'+esc(atlasPhoto)+'&quot;)"><button class="rm-maplabel" type="button" data-ref-back aria-label="返回手账片刻">‹ 手账片刻</button>'+(!mapped?'<small class="rm-maplabel-hint">地点索引</small>':'')+stops+
   '<div class="rm-mapbook">'+(s.mini||'')+'</div></div><div class="rm-atlas-sheet"><header><h2 tabindex="-1">路线手记</h2><span>'+esc(book.place)+'</span></header>'+
   (ordered.length?'<div class="rm-stations">'+ordered.map(m=>{
    const place=m.place||'未记地点';return '<section class="rm-station" data-place="'+esc(place)+'"><small>'+esc(m.date)+'</small><h3>'+esc(place)+' · '+esc(m.title)+'</h3>'+
     (m.type==='text'?'<p>'+esc(m.body)+'</p>':element(m,art,false))+
     (m.type==='text'?'<button class="rm-stationmore" data-detail="'+esc(m.id)+'">查看原片刻 ›</button>':'')+'</section>';
   }).join('')+'</div>':'<p class="rm-empty">这本手账还没有地点记录。</p>')+'</div></div>';
  holder.querySelector('[data-ref-back]').onclick=()=>back(holder);
  holder.querySelectorAll('[data-rm-stop]').forEach(b=>b.onclick=()=>{
   const target=Array.from(holder.querySelectorAll('.rm-station')).find(el=>el.dataset.place===points[+b.dataset.rmStop]);
   if(target){target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});target.tabIndex=-1;target.focus({preventScroll:true})}
  });
  holder.closest('#ltMain')?.scrollTo(0,0);s.onRoute?.(true,book.id);
 }
 function back(holder){
  const s=holder&&remembered.get(holder);if(!s?.route)return false;
  s.route=false;setPaper(holder,false);detail(holder,s);
  holder.closest('#ltMain')?.scrollTo(0,s.originalScroll||0);
  holder.querySelector('[data-ref-route]')?.focus({preventScroll:true});
  s.onRoute?.(false,s.book.id);return true;
 }
 function decorateBook(holder,o){
  if(!holder)return;
  stocks(o.art);holder.classList.add('rm-book');holder.dataset.rmView=o.view;
  const old=remembered.get(holder);
  setPaper(holder,false);
  if(o.view!=='detail'){
   remembered.delete(holder);holder.classList.remove('rm-open-atlas');
   if(o.view==='shelf')for(const tile of holder.querySelectorAll('.bk-tile')){
    const b=RoamindBooks.get(tile.querySelector('[data-bk-id]')?.dataset.bkId),caption=tile.querySelector('.bk-caption small');
    if(b&&caption)caption.textContent=[b.place||'私人手账',o.moments.filter(m=>belongs(m,b)).length+' 则片刻'].join(' · ');
   }
   return;
  }
  const book=window.RoamindBooks.get(o.id||'dianxi');if(!book)return;
  const collection=o.moments.filter(m=>belongs(m,book)).sort((a,b)=>calendar(b).order-calendar(a).order||timeOrder(b)-timeOrder(a));
  const state={book,moments:collection,art:o.art,onRoute:o.onRoute,mini:old?.book.id===book.id?old.mini:'',route:false};
  remembered.set(holder,state);
  detail(holder,state);
 }
 function resetBrowse(){
  selection.scope='all';selection.sub={all:'all',book:'all',trip:'all'};selection.day='';selection.range=null;
 }
 function showTrip(id){selection.scope=id==='all'?'all':'trip';selection.sub[selection.scope]=id;selection.day=''}
 return {feed,decorateBook,back,leave,search,scopeTrip,assignBook,resetBrowse,showTrip,noteSaved,clearFilters};
})();

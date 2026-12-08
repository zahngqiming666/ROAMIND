/* Travel journal covers and bound-page preview. This module is local to the design prototype. */
const RoamindBooks = (() => {
  const templates = {
    lake: {name:'湖岸布册', place:'洱海', image:'sunset', imprint:'ERHAI LAKE'},
    snow: {name:'雪峰影集', place:'雪山', image:'snowpeak', imprint:'MOUNTAIN FIELD NOTES'},
    town: {name:'古镇札记', place:'沙溪', image:'shaxi', imprint:'SHAXI · YUNNAN'}
  };
  const initial = [
    {id:'dianxi',title:'滇西慢行',template:'lake',dates:'11.14 — 11.16',place:'喜洲 · 洱海',entries:[
      {date:'11月14日',location:'喜洲',title:'在湖岸等落日',text:'船靠岸了，水面还留着一线金光。',image:'sunset'},
      {date:'11月15日',location:'喜洲古镇',title:'老街的午后',text:'巷口的花越过了白墙。',image:'street'}]},
    {id:'snow',title:'雪山周末',template:'snow',dates:'11.21 — 11.22',place:'玉龙雪山',entries:[
      {date:'11月21日',location:'雪山山麓',title:'第一束晨光',text:'日头挨上山脊时，风忽然静了一会儿。',image:'weekend-live'}]},
    {id:'shaxi',title:'沙溪古镇',template:'town',dates:'11.28 — 11.29',place:'剑川 · 沙溪',entries:[
      {date:'11月28日',location:'沙溪',title:'走进寺登街',text:'午后的影子斜过砖地，沿着旧屋檐慢慢挪。',image:'shaxi'}]}
  ];
  const trips=Object.fromEntries(initial.map(b=>[b.id,b]));
  const cleanTrip=t=>Object.hasOwn(trips,t)?t:'all';
  const books = new Map(initial.map(b=>[b.id,{...b,trip:b.id}]));
  const storagePrefix='roamind.design.books.20261202.v2.';
  function acceptSaved(id,raw) {
    if(!Object.hasOwn(trips,id)&&!/^local-[0-9a-z-]{4,}$/i.test(id))return;
    const value=JSON.parse(raw);
    if(typeof value?.title!=='string'||!value.title.trim()||!Object.hasOwn(templates,value.template)||!Object.hasOwn(trips,value.trip))return;
    const base=trips[id]||{entries:[],dates:''};
    books.set(id,{...base,id,title:value.title.slice(0,30),trip:value.trip,template:value.template,place:trips[value.trip].place});
  }
  try {
    for(let i=0;i<localStorage.length;i++){
      const k=localStorage.key(i);if(!k?.startsWith(storagePrefix))continue;
      try{acceptSaved(k.slice(storagePrefix.length),localStorage.getItem(k));}catch{}
    }
  }catch{}
  window.addEventListener('storage',event=>{
    if(event.key?.startsWith(storagePrefix)&&event.newValue){try{acceptSaved(event.key.slice(storagePrefix.length),event.newValue)}catch{}}
  });
  const mounts = new WeakMap(), openings = new WeakSet();
  const safe = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const getAssets = assets => assets || (typeof art!=='undefined'?art:{});
  const asset = (assets,key) => safe(getAssets(assets)[key]||'');
  const photo = (assets,key,cls,alt='')=>'<img class="'+cls+'" alt="'+safe(alt)+'" draggable="false" src="'+asset(assets,key)+'">';
  const lookup = id=>books.get(id) || books.get('dianxi');
  const readBook = id=>{const b=books.get(id);return b?{id:b.id,title:b.title,template:b.template,place:b.place,trip:b.trip}:null};

  function binding(book,assets) {
    const t=templates[book.template]||templates.lake;
    const label='<span class="bk-lettering"><strong>'+safe(book.title||'未命名手账')+'</strong></span>';
    let art;
    if(book.template==='snow'){
      art=photo(assets,t.image,'bk-expanse')+'<span class="bk-bluewash"></span><small class="bk-atlas">'+t.imprint+'</small>'+label+'<span class="bk-ridgeband"><i></i>'+safe(book.dates||'旅行手账')+'</span>';
    }else if(book.template==='town'){
      art='<small class="bk-towncode">'+t.imprint+'</small><span class="bk-print">'+photo(assets,t.image,'bk-printimage')+'</span><i class="bk-tape"></i>'+label+'<span class="bk-tail">'+safe(book.dates||'旅行手账')+'</span>';
    }else{
      art='<small class="bk-lakecode">'+t.imprint+'</small>'+label+'<span class="bk-lakeprint">'+photo(assets,t.image,'bk-printimage')+'</span><span class="bk-lakefoot"><i></i>'+safe(book.dates||'旅行手账')+'</span>';
    }
    const relief=getAssets(assets)['paper-hills']?photo(assets,'paper-hills','bk-relief'):'';
    return '<span class="bk-book bk-'+safe(book.template)+'"><span class="bk-pageblock"></span><span class="bk-firstleaf"><small>扉页</small><strong>'+safe(book.title||'未命名手账')+'</strong><i></i></span><span class="bk-lid"><span class="bk-face">'+art+relief+'</span><span class="bk-inside"></span></span></span>';
  }
  function cover(id, options={}) {
    const book=lookup(id);
    return '<button type="button" class="bk-card" data-bk-id="'+safe(book.id)+'" aria-label="翻开《'+safe(book.title)+'》">'+binding(book,options.assets)+'</button>';
  }
  function openCard(element, callback) {
    const button=element?.closest('.bk-card');
    if(!button || openings.has(button))return;
    openings.add(button);
    const lid=button.querySelector('.bk-lid'), id=button.dataset.bkId;
    let done=false,timer;
    function finish(){
      if(done)return;
      done=true; clearTimeout(timer);lid?.removeEventListener('animationend',ended); openings.delete(button);
      if(!button.isConnected)return;
      try {callback?.(id);} finally {button.classList.remove('bk-opening');}
    }
    function ended(e){if(e.target===lid && e.animationName==='bk-turn')finish();}
    if(matchMedia('(prefers-reduced-motion: reduce)').matches || !lid){queueMicrotask(finish);return;}
    lid.addEventListener('animationend',ended);
    button.classList.add('bk-opening');
    timer=setTimeout(finish,850);
  }
  function visibleBooks(s){
    if(/空书架|没有私人手账/.test(s.state))return [];
    if(/访客示例/.test(s.state))return [lookup('dianxi')];
    return Array.from(books.values()).filter(b=>s.trip==='all'||s.trip===b.trip);
  }
  const control=(a,label,cls='')=>'<button type="button" class="bk-action '+cls+'" data-bk-action="'+a+'">'+safe(label)+'</button>';
  const heading=(title,extra='')=>'<header class="bk-head"><h2 tabindex="-1">'+safe(title)+'</h2>'+extra+'</header>';
  function shelf(s){
    const list=visibleBooks(s);
    return (s.onExit?control('exit','‹ 首页'):'')+heading('我的手账',control('create','＋ 新建手账','bk-create-link'))+
      (list.length?'<div class="bk-grid">'+list.map(book=>'<div class="bk-tile">'+cover(book.id,{assets:s.assets})+'<span class="bk-caption"><b>'+safe(book.title)+'</b><small>'+safe(book.place||'私人手账')+' · '+entriesFor(book,s).length+' 则片刻</small></span></div>').join('')+'</div>':
      '<div class="bk-empty"><h3>书架上还没有手账</h3><p>为第一段行程选一张封面。</p>'+control('create','新建第一本手账')+'</div>');
  }
  function preview(s){
    return '<div class="bk-editor-book" aria-hidden="true">'+binding(s.draft,s.assets)+'</div><span class="bk-proofnote"><b>'+templates[s.draft.template].name+'</b><small>封面预览</small></span>';
  }
  function editor(s){
    const edit=s.view==='edit',d=s.draft;
    return heading(edit?'编辑手账':'新建手账',control('library','返回书架'))+
      '<div class="bk-proof">'+preview(s)+'</div><label class="bk-field">手账名称<input maxlength="30" data-bk-name placeholder="给这段行程起个名字" value="'+safe(d.title)+'"></label>'+
      '<p class="bk-error" role="status">'+safe(s.error||'')+'</p>'+
      (!edit?'<label class="bk-trip-field">所属行程<select data-bk-trip>'+initial.map(b=>'<option value="'+b.id+'" '+(b.id===s.draft.trip?'selected':'')+'>'+safe(b.title)+'</option>').join('')+'</select></label>':'')+
      '<fieldset class="bk-templates"><legend>封面模板</legend><div>'+Object.entries(templates).map(([key,t])=>'<button type="button" data-bk-template="'+key+'" aria-pressed="'+(d.template===key)+'" aria-label="'+t.name+'"><span class="bk-swatch" aria-hidden="true">'+binding({title:'',template:key,dates:''},s.assets)+'</span><span>'+t.name+'</span></button>').join('')+'</div></fieldset>'+
      control('save',edit?'保存修改':'创建手账','bk-save');
  }
  function entriesFor(book,s) {
    const moments=Array.isArray(s.moments)?s.moments.filter(m=>m&&m.trip===book.trip&&(!m.bookId||m.bookId===book.id)).map(m=>({
      id:m.id,date:m.date,location:m.place||book.place,title:m.title||'旅行片刻',text:m.body||'',type:m.type,image:m.poster||m.cover||m.image||''
    })):[];
    return Array.isArray(s.moments)?moments:book.entries;
  }
  function entry(e,s){
    const isFile=typeof e.image==='string'&&/^data:image\/(?:png|jpeg|gif|webp|avif);base64,/i.test(e.image);
    const displayImage=isFile?'<img class="bk-entry-photo" alt="'+safe(e.title)+'" src="'+safe(e.image)+'">':e.image&&Object.hasOwn(s.assets,e.image)?photo(s.assets,e.image,'bk-entry-photo',e.title):'';
    return '<section class="bk-entry"><small>'+safe(e.date)+'　·　'+safe(e.location)+'</small><h3>'+safe(e.title)+'</h3>'+displayImage+(e.text?'<p>'+safe(e.text)+'</p>':'')+
      (e.id!=null&&s.onMoment?'<button type="button" class="bk-action" data-bk-moment="'+safe(e.id)+'">查看片刻　›</button>':'')+'</section>';
  }
  function detail(s) {
    const book=lookup(s.id),t=templates[book.template];
    const entries=/私人空册|空册|零片刻/.test(s.state)?[]:entriesFor(book,s);
    return '<div class="bk-detailbar">'+control('library','‹ 我的手账')+(/只读/.test(s.state)?'<small>只读</small>':control('edit','编辑封面'))+'</div>'+
      '<div class="bk-folio-head bk-theme-'+book.template+'"><div class="bk-minibook">'+binding(book,s.assets)+'</div><div><small>'+t.name+'</small><h2 tabindex="-1">'+safe(book.title)+'</h2><span>'+safe(book.place||'私人手账')+'</span></div></div>'+
      (entries.length?entries.map(e=>entry(e,s)).join(''):'<div class="bk-empty"><h3>第一张书页</h3><p>这本手账还没有片刻。</p></div>');
  }
  function make(view,id,state='',assets,trip='all'){
    const b=lookup(id);
    trip=cleanTrip(trip);const forTrip=trips[trip]||trips.dianxi;
    const edit=view==='edit',blank=/未命名|名称为空|缺少名称|输入未完整/.test(state);
    return {view,id:b.id,state,assets:getAssets(assets),trip,draft:edit?{...b}:{title:blank||!state?'':'雪山周末',template:forTrip.template,trip:forTrip.id,dates:'',place:forTrip.place,entries:[]},error:/名称为空|缺少名称|输入未完整/.test(state)?'请先填写手账名称。':''};
  }
  function inside(s){return s.view==='shelf'?shelf(s):s.view==='detail'?detail(s):editor(s);}
  function go(host,view,id,focus=true){
    const prev=mounts.get(host), s=Object.assign(make(view,id,'',prev.assets,prev.trip),{onChange:prev.onChange,onExit:prev.onExit,onMoment:prev.onMoment,moments:prev.moments,returnFocus:prev.returnFocus,navigating:false});
    mounts.set(host,s);host.innerHTML=inside(s);
    if(focus){
      const restore=view==='shelf'&&s.returnFocus?host.querySelector('.bk-card[data-bk-id="'+s.returnFocus+'"]'):null;
      (restore||host.querySelector('h2'))?.focus({preventScroll:true});
      if(!restore)host.closest('.gbody')?.scrollTo(0,0);
    }
    s.onChange?.({view,id:s.id});
  }
  function mount(host,options={}) {
    if(!host)return;
    host.classList.add('bk-host');
    const s=Object.assign(make(options.view||'shelf',options.id||'dianxi',options.state||'',options.assets,options.trip),{onChange:options.onChange,onExit:options.onExit,onMoment:options.onMoment,moments:options.moments});
    mounts.set(host,s);host.innerHTML=inside(s);
    return {show:(view,id)=>go(host,view,id),setTrip:trip=>{const current=mounts.get(host);current.trip=cleanTrip(trip);go(host,'shelf',current.id);},setMoments:moments=>{const current=mounts.get(host);current.moments=moments;if(['shelf','detail'].includes(current.view))host.innerHTML=inside(current);},close:()=>{mounts.delete(host);host.replaceChildren();}};
  }
  function context(host){
    if(!mounts.has(host))mounts.set(host,make(host.dataset.bkView||'shelf',host.dataset.bkInitial||'dianxi',host.dataset.bkState||''));
    return mounts.get(host);
  }
  function updateProof(host,s){host.querySelector('.bk-proof').innerHTML=preview(s);}
  document.addEventListener('change',e=>{
    const field=e.target.closest('[data-bk-trip]');if(!field)return;
    const host=field.closest('.bk-host'),s=context(host),trip=trips[field.value];if(!trip)return;
    s.draft.trip=trip.id;s.draft.place=trip.place;
    if(!s.customTemplate){
      s.draft.template=trip.template;updateProof(host,s);
      host.querySelectorAll('[data-bk-template]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.bkTemplate===trip.template)));
    }
  });
  document.addEventListener('input',e=>{
    if(!e.target.matches('[data-bk-name]'))return;
    const host=e.target.closest('.bk-host'); if(!host)return;
    const s=context(host);s.draft.title=e.target.value;s.error='';
    host.querySelector('.bk-error').textContent='';updateProof(host,s);
  });
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button'),host=btn?.closest('.bk-host');if(!host)return;
    const s=context(host);
    if(s.navigating)return;
    if(btn.matches('.bk-card')){
      s.returnFocus=btn.dataset.bkId;s.navigating=true;
      openCard(btn,id=>{go(host,'detail',id);});return;
    }
    if(btn.dataset.bkTemplate){
      s.customTemplate=true;s.draft.template=btn.dataset.bkTemplate;updateProof(host,s);
      host.querySelectorAll('[data-bk-template]').forEach(x=>x.setAttribute('aria-pressed',String(x===btn)));return;
    }
    const a=btn.dataset.bkAction;
    if(btn.dataset.bkMoment!=null){s.onMoment?.(btn.dataset.bkMoment);return;}
    if(a==='exit'){s.onExit?.();return;}
    if(a==='library')go(host,'shelf',s.id);
    if(a==='create'||a==='edit')go(host,a,s.id);
    if(a==='save'){
      const title=s.draft.title.trim(),name=host.querySelector('[data-bk-name]');
      if(!title){
        host.querySelector('.bk-error').textContent='请先填写手账名称。';name.focus();return;
      }
      const id=s.view==='edit'?s.id:'local-'+(window.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
      const saved={title,template:s.draft.template,trip:s.draft.trip};
      try{localStorage.setItem(storagePrefix+id,JSON.stringify(saved));}
      catch{host.querySelector('.bk-error').textContent='此浏览器未能保存手账。名称和封面选择已保留，可重试。';return;}
      books.set(id,{...s.draft,title,id});if(s.trip!=='all')s.trip=saved.trip;s.returnFocus=id;go(host,'detail',id);
    }
  });
  function forPage(p,st='') {
    if(!['小程序','Android','Web'].includes(p.platform))return null;
    const key=p.id||p.route, map={
      'wx-shelf':'shelf','wx-createbook':'create','wx-journal':'detail','android/books':'shelf','android/books/create':'create','android/books/detail':'detail',
      '/#journeys':'shelf','/#journeys · 新建手账':'create','/#journey/:id':'detail'
    };
    let view=map[key]||map[p.route];
    if(!view)return null;
    if(view==='create'&&/编辑/.test(st))view='edit';
    const s=make(view,'dianxi',st);
    return '<article class="graphic light bk-screen'+(p.platform==='Web'?' webjournal':'')+'"><div class="gbar">'+img('brand','brandasset','游心')+'<div class="tools">'+(p.platform==='小程序'?'<span class="wxmenu">••• │ ⊙</span>':img('profile','','我的'))+'</div></div><div class="gbody"><div class="bk-host" data-bk-view="'+view+'" data-bk-initial="dianxi" data-bk-state="'+safe(st)+'">'+inside(s)+'</div></div>'+dock(p)+'</article>';
  }
  return {mount,cover,openCard,forPage,get:readBook,list:()=>Array.from(books.keys()).map(readBook)};
})();
window.RoamindBooks=RoamindBooks;
function bookFace(p,st){return RoamindBooks.forPage(p,st);}

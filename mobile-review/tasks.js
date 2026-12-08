window.LiteTasks = (() => {
  const trips={dianxi:'滇西',snow:'雪山',shaxi:'沙溪'};
  const types={audio:'录音',video:'视频',live:'LIVE 图',photo:'照片',text:'文字'};
  const safe=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
  const identifier=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2,9);
  const selection=(trip,c)=>c.trip==='all'||c.trip===trip;
  const day=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  const formatDate=s=>{const [y,m,d]=String(s||'').split('-');return y&&m&&d?Number(m)+'月'+Number(d)+'日':s||'待商量'};
  const dates=()=>{const first=new Date();first.setHours(12,0,0,0);first.setDate(first.getDate()+((6-first.getDay()+7)%7||7));const second=new Date(first);second.setDate(second.getDate()+7);return [day(first),day(second)]};
  const tours=[
    {trip:'shaxi',title:'沙溪古镇与茶马古道',image:'shaxi',place:'沙溪 · 寺登街戏台前',kind:'古镇步行',length:'半日',yuan:180,summary:'从老戏台走到玉津桥，在马帮穿过的街巷里停一停。',times:[['09:00','寺登街会合'],['10:00','古巷与茶马驿道'],['11:30','玉津桥散团']]},
    {trip:'dianxi',title:'喜洲稻田到洱海',image:'sunset',place:'喜洲 · 四方街街口',kind:'湖岸漫游',length:'一日',yuan:260,summary:'穿过喜洲的街巷和稻田，到洱海边等傍晚的光。',times:[['10:00','喜洲四方街会合'],['13:30','稻田慢行'],['17:00','洱海西岸散团']]},
    {trip:'snow',title:'雪山下的村落',image:'snowpeak',place:'丽江 · 玉湖村游客中心',kind:'村落探访',length:'半日',yuan:220,summary:'沿着玉湖村的石巷慢慢走，到村外草甸看山。',times:[['09:30','玉湖村会合'],['10:20','沿石巷入村'],['12:00','草甸观景后返回']]},
    {trip:'shaxi',variant:'dusk',title:'玉津桥的黄昏',image:'tourphoto',place:'沙溪 · 玉津桥西岸',kind:'黄昏散步',length:'2 小时',yuan:120,summary:'顺着黑潓江步行，等一束夕光落在桥面上。',times:[['16:00','玉津桥西岸会合'],['17:00','河岸取景'],['18:00','回到古桥']]},
    {trip:'dianxi',variant:'town',title:'喜洲街巷晨行',image:'street',place:'喜洲 · 四方街街口',kind:'古镇步行',length:'半日',yuan:160,summary:'穿过晨间的街市，沿白族民居的院墙去稻田边散步。',times:[['08:30','四方街会合'],['09:30','白族民居街巷'],['11:00','稻田旁散团']]},
    {trip:'snow',variant:'lake',title:'蓝月谷湖畔慢走',image:'bluevalley',place:'丽江 · 蓝月谷观景区入口',kind:'湖畔步行',length:'半日',yuan:180,summary:'从湖畔步道望向玉龙雪山，经过浅滩和林边的休息点。',times:[['10:00','观景区入口会合'],['10:40','湖畔步道'],['12:30','原处返回']]}
  ];
  const services=[
    {trip:'shaxi',key:'guide',title:'沙溪古镇向导',kind:'当地向导',image:'shaxi',place:'沙溪 · 寺登街戏台前',summary:'让熟悉马帮旧路的向导带你走进古镇。',includes:'约定会合地点、步行时长与想听的故事。',hint:'例如，想带家人走一段平缓的古道。'},
    {trip:'dianxi',key:'ride',title:'喜洲出发的接送',kind:'交通接送',image:'street',place:'喜洲 · 四方街街口',summary:'从喜洲出发，商量到大理站的接送。',includes:'确认出发地、目的地、人数与行李。',hint:'例如，两人一只行李箱，想在上午到大理站。'},
    {trip:'snow',key:'plan',title:'玉湖村行前咨询',kind:'行程协助',image:'snowpeak',place:'丽江 · 玉湖村游客中心',summary:'出发前梳理进村路线、步行时长和同行需要。',includes:'可咨询会合方式、路线选择和沿途休息点。',hint:'例如，同行有长辈，想了解平缓的步行路线。'},
    {trip:'shaxi',key:'ride',title:'沙溪古镇接送',kind:'交通接送',image:'tourphoto',place:'沙溪 · 古镇东门',summary:'从古镇东门接人，商量下一站的接送安排。',includes:'确认上下车地点、车辆需求与会合时间。',hint:'例如，想在东门接三位同行人。'},
    {trip:'dianxi',key:'guide',title:'喜洲湖岸向导',kind:'当地向导',image:'sunset',place:'喜洲 · 洱海西岸',summary:'和向导沿湖岸走走，留下自己的停靠点。',includes:'可约散步或拍照路线，具体时长另议。',hint:'例如，想在傍晚找一段安静的湖岸。'},
    {trip:'snow',key:'ride',title:'玉湖村往返接送',kind:'交通接送',image:'bluevalley',place:'丽江 · 玉湖村口',summary:'按同行人数安排到村口的往返接送。',includes:'核对上下车地点、同行人数与行李。',hint:'例如，从丽江城区出发，当天往返。'}
  ];
  function mount(host,html){host.innerHTML='<section class="lt-view">'+html+'</section>';return host.firstElementChild}
  function scopeName(c){return c.trip==='all'?'全部行程':trips[c.trip]+'行程'}
  function fact(label,value){return '<div><dt>'+safe(label)+'</dt><dd>'+RoamindUI.moneyTextHtml(value)+'</dd></div>'}
  function btn(text,attr=''){return '<button class="mk-primary" '+attr+'>'+safe(text)+'</button>'}
  function stamp(text){return '<span class="mk-stamp">'+safe(text)+'</span>'}
  function thumb(c,t,cl=''){return '<img class="'+cl+'" src="'+safe(c.art[t.image]||c.art.shaxi)+'" alt="">'}
  function prefix(isTour){return isTour?'T':'S'}
  function note(isTour){return isTour?'演示报名保存在本机，不产生扣款。':'演示需求保存在本机，服务方不会收到。'}
  function show(c,id,title,html,setup,back,subject=title,trip=c.trip){
    c.openSheet(title,'<section class="mk-sheet" data-review-subject="'+safe(subject)+'" data-review-trip="'+safe(trip)+'">'+html+'</section>',setup,back?{back}:undefined);
    c.markScreen?.(id,title);
  }
  function heading(s,scope){return '<header class="mk-heading"><h1>'+safe(s)+'</h1><small>'+safe(scope)+'</small></header>'}
  function row(c,t,i,isTour){
    const attr=isTour?'data-tour':'data-service';
    if(!isTour&&i===0){
      const [region,meeting]=t.place.split(' · ');
      return '<button class="mk-offer mk-service-card" data-service="0" aria-label="查看'+safe(t.title)+'"><span class="mk-service-address">'+
        thumb(c,t,'mk-service-photo')+'<span><small>服务地点</small><b>'+safe(meeting||region)+'</b><span>'+safe(region)+'</span></span></span>'+
        '<span class="mk-cardtext"><span class="mk-kicker">'+safe(t.kind)+'</span><strong>'+safe(t.title)+'</strong><span class="mk-service-desc">'+safe(t.summary)+'</span></span></button>';
    }
    const price=isTour?'<strong class="mk-cost">'+RoamindUI.moneyHtml(t.yuan,'/ 人')+'</strong>':'<span class="mk-more">查看服务 ›</span>';
    return '<button class="mk-offer '+(i===0?'featured':'compact')+'" '+attr+'="'+i+'" aria-label="查看'+safe(t.title)+'">'+
      thumb(c,t,'mk-cover')+'<span class="mk-cardtext"><span class="mk-kicker">'+trips[t.trip]+'<i>·</i>'+safe(t.kind)+'</span><strong>'+safe(t.title)+'</strong>'+
      '<span class="mk-endline"><span>'+safe(isTour?t.length+' · '+t.times[0][0]+' 集合':t.place.split(' · ').pop())+'</span>'+price+'</span></span></button>';
  }
  function browse(c,isTour){
    if(c.tab==='mine')return saved(c,isTour);
    const list=(isTour?tours:services).filter(t=>selection(t.trip,c));
    const root=mount(c.host,'<div class="mk-market">'+heading(isTour?'精选路线':'在地行家',scopeName(c))+'<div class="mk-offers">'+list.map((t,i)=>row(c,t,i,isTour)).join('')+'</div></div>');
    c.markScreen?.(prefix(isTour)+'01',isTour?'精选路线':'在地行家');
    root.onclick=e=>{const b=e.target.closest(isTour?'[data-tour]':'[data-service]');if(b)detail(c,list[Number(isTour?b.dataset.tour:b.dataset.service)],isTour)};
  }
  function detail(c,t,isTour){
    const track=isTour?'<h3>沿途安排</h3><ol class="mk-track">'+t.times.map(([at,place])=>'<li><time>'+at+'</time>'+safe(place)+'</li>').join('')+'</ol>':
      '<h3>服务内容</h3><p>'+safe(t.includes)+'</p>';
    const key=isTour?'集合地点':'服务地点';
    const top=thumb(c,t,'mk-cover mk-detail-photo')+'<div class="mk-detail-meta">'+stamp(trips[t.trip])+'<span>'+safe(t.kind)+(isTour?' · '+safe(t.length):'')+'</span></div>';
    const call=isTour?'<div class="mk-terms"><small>示例团费</small><strong>'+RoamindUI.moneyHtml(t.yuan,'/ 人')+'</strong></div>':'';
    show(c,prefix(isTour)+'02',t.title,top+'<p>'+safe(t.summary)+'</p><dl class="mk-facts">'+fact(key,t.place)+
      (isTour?fact('可选班期',dates().map(formatDate).join('、')):'')+'</dl>'+track+
      '<div class="mk-foot">'+call+btn(isTour?'选择日期与人数':'填写需求','type="button" data-forward')+'</div>',host=>{
        host.querySelector('[data-forward]').onclick=()=>isTour?book(c,t):request(c,t);
      },()=>{c.closeSheet();c.markScreen?.(prefix(isTour)+'01',isTour?'精选路线':'在地行家')},t.title,t.trip);
  }
  function draft(c,key,defaults){
    return c.store.taskDrafts[key]??={...defaults,id:identifier()};
  }
  function summary(c,t){return '<div class="mk-summary">'+thumb(c,t)+'<div><span>'+trips[t.trip]+' · '+safe(t.kind)+'</span><b>'+safe(t.title)+'</b></div></div>'}
  function book(c,t){
    const key='tour:'+t.trip+(t.variant?':'+t.variant:''),choices=dates(),d=draft(c,key,{date:choices[0],count:'1'});
    if(!choices.includes(d.date))d.date=choices[0];
    const count=Math.min(6,Math.max(1,Number(d.count)||1));
    const field='<fieldset class="mk-dates"><legend>出发班期</legend>'+choices.map(k=>'<label><input type="radio" name="date" value="'+k+'" '+(k===d.date?'checked':'')+'><span>'+formatDate(k)+'<small>周六</small></span></label>').join('')+'</fieldset>';
    show(c,'T03','确认报名',summary(c,t)+'<form class="mk-form">'+field+
      '<label for="mk-guests" class="mk-label">同行人数<select name="count" id="mk-guests">'+[1,2,3,4,5,6].map(n=>'<option value="'+n+'" '+(n===count?'selected':'')+'>'+n+' 人</option>').join('')+'</select></label>'+
      '<dl class="mk-facts">'+fact('集合',t.place)+'<div><dt>示例合计</dt><dd data-total>'+RoamindUI.moneyHtml(t.yuan*count)+'</dd></div></dl><small class="mk-notice">'+note(true)+'</small>'+
      btn('确认登记','type="submit"')+'</form>',host=>{
       const f=host.querySelector('form');
       f.onchange=()=>{d.date=f.elements.date.value;d.count=f.elements.count.value;f.querySelector('[data-total]').innerHTML=RoamindUI.moneyHtml(Number(d.count)*t.yuan);c.save()};
       f.onsubmit=e=>{e.preventDefault();if(!f.reportValidity())return;const n=Number(f.elements.count.value),v=f.elements.date.value;if(!choices.includes(v)||!Number.isInteger(n)||n<1||n>6)return;
          commit(c,key,{id:d.id,title:t.title,date:v,count:n,total:t.yuan*n,trip:t.trip,place:t.place},true,f)};
      },()=>detail(c,t,true),t.title,t.trip);
  }
  function request(c,t){
    const key='service:'+t.key+':'+t.trip,d=draft(c,key,{trip:t.trip,place:t.place,date:'',notes:''});
    const fields='<label class="mk-label">需要的帮助<textarea required rows="3" name="notes" maxlength="300" placeholder="'+safe(t.hint)+'">'+safe(d.notes)+'</textarea></label>'+
      '<label class="mk-label">会合地点<input required name="place" maxlength="60" value="'+safe(d.place)+'"></label>'+
      '<label class="mk-label"><span>希望日期 <small>可稍后商量</small></span><input type="date" name="date" min="'+day(new Date())+'" value="'+safe(d.date)+'"></label>';
    show(c,'S03','填写服务需求',summary(c,t)+'<form class="mk-form">'+fields+'<small class="mk-notice">'+note(false)+'</small>'+btn('保存需求','type="submit"')+'</form>',host=>{
      const f=host.querySelector('form'), sync=()=>{for(const k of ['notes','place','date'])d[k]=f.elements[k].value;c.save()};
      f.oninput=e=>{e.target.setCustomValidity?.('');sync()};f.onchange=sync;
      f.onsubmit=e=>{e.preventDefault();for(const k of ['notes','place']){if(!f.elements[k].value.trim()){f.elements[k].setCustomValidity('请补充'+(k==='notes'?'需要的帮助':'会合地点'));f.elements[k].reportValidity();return}}if(!f.reportValidity())return;
        commit(c,key,{...d,title:t.title,trip:t.trip,date:f.elements.date.value,notes:f.elements.notes.value.trim(),place:f.elements.place.value.trim()},false,f)};
    },()=>detail(c,t,false),t.title,t.trip);
  }
  function commit(c,k,entry,isTour,f){
    const submit=f.querySelector('[type=submit]');if(submit.disabled)return;
    submit.disabled=true;const source=isTour?c.store.bookings:c.store.requests,d=c.store.taskDrafts[k],existing=source.find(x=>x.id===entry.id);
    if(!existing)source.unshift(entry);delete c.store.taskDrafts[k];
    if(c.save()===false){if(!existing)source.splice(source.indexOf(entry),1);c.store.taskDrafts[k]=d;submit.disabled=false;c.toast('保存失败，已保留当前输入。');return}
    receipt(c,existing||entry,isTour);
  }
  function receipt(c,x,isTour){
    const label=isTour?'报名已登记':'需求已保存';const id=prefix(isTour)+'04';
    show(c,id,label,'<div class="mk-receipt"><span class="mk-seal" aria-hidden="true">✓</span><h3>'+safe(x.title)+'</h3><p>'+note(isTour)+'</p></div><dl class="mk-facts">'+fact('行程',trips[x.trip])+fact(isTour?'班期':'日期',formatDate(x.date))+(isTour?fact('人数与合计',x.count+' 人 · ¥'+x.total):fact('会合地点',x.place))+'</dl>'+btn(isTour?'查看我的报名':'查看我的需求','type="button" data-mine'),host=>{
      host.querySelector('[data-mine]').onclick=()=>{c.closeSheet();c.setTab('mine')};
    },()=>{c.closeSheet();c.setTab('mine')},x.title+' · '+x.id,x.trip);
  }
  function saved(c,isTour){
    const name=isTour?'我的报名':'我的需求',list=(isTour?c.store.bookings:c.store.requests).filter(x=>selection(x.trip,c)),id=prefix(isTour)+'05';
    c.markScreen?.(id,name);
    const items=list.map((x,i)=>'<button data-saved="'+i+'" class="mk-saved"><small>'+safe(trips[x.trip])+' · '+safe(formatDate(x.date))+'</small><strong>'+safe(x.title)+'</strong><span>本机'+(isTour?'已登记':'已保存')+'　›</span></button>').join('');
    const root=mount(c.host,'<div class="mk-market">'+heading(name,scopeName(c))+(items||'<div class="mk-empty"><b>还没有'+(isTour?'报名':'需求')+'</b><p>当前行程的'+(isTour?'报名回执':'服务需求')+'将在这里显示。</p>'+btn(isTour?'浏览路线':'浏览服务','type="button" data-browse')+'</div>')+'</div>');
    root.onclick=e=>{if(e.target.closest('[data-browse]'))return c.setTab('browse');const b=e.target.closest('[data-saved]');if(!b)return;
      const x=list[Number(b.dataset.saved)], t=tours.find(t=>t.trip===x.trip);
      const data=isTour?fact('出发班期',formatDate(x.date))+fact('人数与合计',x.count+' 人 · ¥'+x.total)+fact('集合',x.place||t?.place||'待核对'):
        fact('希望日期',formatDate(x.date))+fact('会合地点',x.place)+fact('需要的帮助',x.notes);
      show(c,prefix(isTour)+'06',x.title,'<div class="mk-detail-meta">'+stamp(trips[x.trip]||'游心')+'<strong>'+(isTour?'报名回执':'需求进度')+'</strong></div><dl class="mk-facts">'+data+'</dl><ol class="mk-track"><li><b class="mk-dot"></b>'+(isTour?'本机已登记':'本机已保存')+'</li></ol><p class="mk-notice">'+note(isTour)+'</p>',null,()=>{c.closeSheet();c.markScreen?.(id,name)},x.title+' · '+x.id,x.trip);
    };
  }
  const toursPage=c=>browse(c,true),servicesPage=c=>browse(c,false);
  function searchMoments(c,query) {
    const normalized=query.toLowerCase().replace(/帮我|找找|找一找|查找|想找|找回|找|一段|一条|几张|看看|看一看|那段|这段|最近|哪些|有没有|我的|一下|关于|里边|里面|的|在|吗/g,' ').trim();
    const media=[['录音|声音|音频',['audio']],['照片|相片|图片',['photo','live']],['视频|录像',['video']],['影像',['video','photo','live']],['live|实况',['live']],['文字|随笔',['text']]];
    const accept=new Set();let words=normalized;
    for(const [pattern,kinds] of media){const rx=new RegExp(pattern,'g');if(rx.test(words)){for(const k of kinds)accept.add(k);words=words.replace(rx,' ');}}
    const tokens=words.split(/[ ，。、！？：,.;!?]+/u).filter(Boolean);
    return c.store.moments.filter(m=>selection(m.trip,c)&&(!accept.size||accept.has(m.type))&&tokens.every(t=>
      [m.title,m.body,m.place,m.date,trips[m.trip],types[m.type]].some(field=>String(field||'').toLowerCase().includes(t))));
  }
  function ask(c) {
    const st=c.store.taskSearch[c.trip]??={draft:'',submitted:''};
    const root=mount(c.host,'<form class="lt-ask"><label for="lt-query">搜索本机片刻</label>'+
      '<div><input id="lt-query" type="search" name="query" maxlength="100" required value="'+safe(st.draft)+'" placeholder="输入地点、片刻标题或类型"><button type="submit">查找</button></div></form>'+
      '<div class="lt-prompts">'+['找一段录音','沙溪','最近的影像'].map(q=>'<button type="button" data-prompt="'+q+'">'+q+'</button>').join('')+'</div><div data-results></div>');
    const f=root.querySelector('form'),input=f.elements.query,target=root.querySelector('[data-results]');
    function results(){
      if(!st.submitted){target.innerHTML='';return;}
      const list=searchMoments(c,st.submitted);
      target.innerHTML='<p class="lt-count" role="status">'+safe(st.submitted)+' · '+list.length+' 条片刻</p>'+
        (list.length?'<div class="lt-ledger">'+list.map(m=>'<button type="button" data-moment="'+safe(m.id)+'" class="lt-line"><span><b>'+
        safe(m.title||m.body||types[m.type]||'片刻')+'</b><small>'+safe([m.place||trips[m.trip],types[m.type]].filter(Boolean).join(' · '))+
        '</small></span><span aria-hidden="true">›</span></button>').join('')+'</div>':'<p class="lt-empty">没有找到片刻。请换个地点或关键词。</p>');
    }
    function run(){const q=input.value.trim();if(!q){input.setCustomValidity('请输入关键词');input.reportValidity();return;}
      st.draft=q;st.submitted=q;c.save();results();}
    f.onsubmit=e=>{e.preventDefault();run();};
    input.oninput=()=>{input.setCustomValidity('');st.draft=input.value;c.save();};
    root.onclick=e=>{const p=e.target.closest('[data-prompt]'),m=e.target.closest('[data-moment]');
      if(p){input.value=p.dataset.prompt;input.setCustomValidity('');run();}
      if(m){const source=c.store.moments.find(v=>String(v.id)===m.dataset.moment);if(source)c.openMoment(source.id);}
    };
    results();
  }
  function render(c) {
    c.store.bookings??=[];c.store.requests??=[];c.store.taskDrafts??={};c.store.taskSearch??={};
    if(c.area==='tour')toursPage(c);
    else if(c.area==='service')servicesPage(c);
    else if(c.area==='ai')ask(c);
  }
  return {render,tours,services,detail,saved};
})();

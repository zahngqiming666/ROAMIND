/* Memory and commercial destinations remain separate. Services and routes share
   one commercial destination; the companion reference city is session-only. */
window.PlacePicker=(()=>{
 const catalog=[
  ['dali','大理','大理白族自治州','dali dl 云南 大理市 大理州',25.607,100.266,'dali'],
  ['lijiang','丽江','云南省丽江市','lijiang lj 云南 古城 玉龙县',26.873,100.231,'lijiang'],
  ['kunming','昆明','云南省','kunming km 云南',25.038,102.719],
  ['beijing','北京','北京市','beijing bj',39.904,116.407],
  ['shanghai','上海','上海市','shanghai sh',31.230,121.474],
  ['guangzhou','广州','广东省','guangzhou gz 广东',23.129,113.264],
  ['chengdu','成都','四川省','chengdu cd 四川',30.573,104.067],
  ['hangzhou','杭州','浙江省','hangzhou hz 浙江',30.274,120.155],
  ['shenzhen','深圳','广东省','shenzhen sz 广东',22.543,114.058],
  ['chongqing','重庆','重庆市','chongqing cq',29.564,106.552],
  ['suzhou','苏州','江苏省','suzhou sz 江苏',31.299,120.585],
  ['nanjing','南京','江苏省','nanjing nj 江苏',32.060,118.797],
  ['xian','西安','陕西省','xian xa 陕西',34.342,108.940],
  ['xiamen','厦门','福建省','xiamen xm 福建',24.480,118.089],
  ['dongguan','东莞','广东省','dongguan dg 广东',23.021,113.752],
  ['guilin','桂林','广西','guilin gl 广西',25.274,110.290],
  ['dianxi','喜洲','大理州 · 大理市','xizhou xz 喜洲古镇 大理 dali',25.852,100.126,'dali'],
  ['shaxi','沙溪','大理州 · 剑川县','shaxi sx jianchuan jc 沙溪古镇 大理 dali 剑川',26.317,99.850,'dali'],
  ['snow','丽江城区与玉龙周边','丽江市 · 古城区 / 玉龙县','lijiang lj yuhu yulong 玉湖村 蓝月谷 雪山 丽江',26.873,100.231,'lijiang']
 ].map(([id,name,subtitle,terms,lat,lng,region=id])=>({id,name,subtitle,terms,lat,lng,region}));
 const sites=new Set(['dianxi','shaxi','snow']),places=new Map(catalog.map(p=>[p.id,p]));
 const storageKey='roamind.review.place.v2',legacyKey='roamind.review.place.v1',listeners=new Set();
 const fold=v=>String(v||'').normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icons={
  pin:'<path d="M12 21s7-6.3 7-12A7 7 0 0 0 5 9c0 5.7 7 12 7 12Z"/><circle cx="12" cy="9.3" r="2.6"/>',
  aim:'<circle cx="12" cy="12" r="7.3"/><circle cx="12" cy="12" r="2.3"/><path d="M12 1.5V5m0 14v3.5M1.5 12H5m14 0h3.5"/>',
  search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5.2 5.2"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
  next:'<path d="m9 5 7 7-7 7"/>',check:'<path d="m5 12 4.3 4.3L19 6.5"/>'
 };
 const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>';
 const empty=()=>({selected:null,recent:[]}),fresh=()=>({version:2,memory:empty(),service:empty()});
 let state=fresh(),companion=empty(),dialog=null,session=null;
 const scopeKey=(scope='memory')=>{if(!['memory','service','companion'].includes(scope))throw Error('未知的位置范围');return scope};
 const bucket=scope=>scopeKey(scope)==='companion'?companion:state[scopeKey(scope)];
 function valid(v){return v&&typeof v.id==='string'&&v.id.length>0&&v.id.length<=160&&!/[\u0000-\u001f\u007f]/.test(v.id)&&typeof v.name==='string'&&v.name.trim()&&v.name.length<=40&&!/[\u0000-\u001f\u007f]/.test(v.name)}
 function record(p,source=p?.source){const item=places.get(p?.id)||p;return {id:item.id,name:item.name,source:source==='geo'?'geo':'manual'}}
 function readBucket(v){return {selected:valid(v?.selected)?record(v.selected):null,recent:Array.isArray(v?.recent)?v.recent.filter(valid).slice(0,4).map(p=>record(p)):[]}}
 function load(raw){try{const v=JSON.parse(raw||'{}');state={version:2,memory:readBucket(v.memory),service:readBucket(v.service)}}catch{state=fresh()}}
 try{
  const raw=localStorage.getItem(storageKey);
  if(raw!==null)load(raw);
  else{const old=JSON.parse(localStorage.getItem(legacyKey)||'{}');state.memory=readBucket({selected:old.home,recent:old.recent});localStorage.setItem(storageKey,JSON.stringify(state))}
 }catch{}
 function persist(next){try{localStorage.setItem(storageKey,JSON.stringify(next));state=next;return true}catch{return false}}
 function current(scope='memory'){const h=bucket(scope).selected;if(!h)return null;const p=places.get(h.id)||h;return {id:p.id,name:p.name,region:p.region||p.id,source:h.source}}
 function broadcast(scope){for(const item of listeners)if(item.scope===scope)item.fn(current(scope),scope)}
 window.addEventListener('storage',e=>{if(e.key!==storageKey&&e.key!==null)return;const prior=state;load(e.newValue);for(const scope of ['memory','service'])if(JSON.stringify(prior[scope])!==JSON.stringify(state[scope])){if(session?.scope===scope&&!session.recording)close();broadcast(scope)}});
 function subscribe(scope,fn){if(typeof scope==='function'){fn=scope;scope='memory'}const item={scope:scopeKey(scope),fn};listeners.add(item);return ()=>listeners.delete(item)}
 function servicePlaces(ids){
  const available=[...new Set(ids)].filter(id=>typeof id==='string'&&id&&id!=='all');
  for(const id of available)if(!places.has(id))places.set(id,{id,name:id.slice(0,40),region:id,subtitle:'已收录服务地点'});
  return available.map(id=>places.get(id));
 }
 const aliases={dali:['大理','喜洲','洱海','沙溪','剑川','双廊','苍山','玉津桥','寺登街'],lijiang:['丽江','玉龙','蓝月谷','玉湖','白水河','束河','白沙'],dianxi:['喜洲'],shaxi:['沙溪','玉津桥','寺登街'],snow:['丽江','玉龙','蓝月谷','玉湖','白水河','束河','白沙']};
 function locationText(value){if(Array.isArray(value))return value.map(locationText).filter(Boolean).join(' · ');if(value&&typeof value==='object')return [value.name,value.city,value.region,value.district,value.address].filter(v=>typeof v==='string').join(' · ');return typeof value==='string'?value:''}
 function matchLocation(selected,value){if(!selected)return true;const text=fold(locationText(value));if(!text)return false;return [selected.name,...(aliases[selected.id]||[])].some(name=>name&&text.includes(fold(name)))}
 function matchesMoment(moment){return matchLocation(current('memory'),[moment.place,moment.city,moment.location])}
 function matchesService(offer){return matchLocation(current('service'),[places.get(offer.city)?.name||offer.city,offer.place])}
 function matchesTour(route){return matchLocation(current('service'),[places.get(route.trip)?.name||route.trip,route.area,route.place,route.destinations])}
 function openCommercial(options={}){return open({scope:'service',mode:'catalog',available:[...(window.CommerceService?.catalog?.()||[]).map(o=>o.city),...(window.CommerceTours?.destinationIds?.()||[])],...options})}
 function scopeSites(scope='memory'){const h=current(scope);return h?[...places.values()].filter(p=>p.id===h.id||matchLocation(h,[p.name,p.subtitle])).map(p=>p.id):[]}
 function resolve(item){return places.get(item?.id)||item}
 function commit(scope,p,source){
  scope=scopeKey(scope);const old=bucket(scope),selected=p?record(p,source):null;
  const next={selected,recent:p?[selected,...old.recent.filter(x=>x.id!==p.id)].slice(0,4):old.recent};
  if(scope==='companion')companion=next;else if(!persist({...state,[scope]:next}))return false;
  broadcast(scope);return true;
 }
 function clear(scope='memory'){
  scope=scopeKey(scope);const pending=session,saved=commit(scope,null);
  // A late GPS response must not restore a filter the user has just cleared.
  if(saved&&session===pending&&session?.scope===scope&&!session.recording)close();
  return saved;
 }
 function matches(p,q){
  const text=fold(p.name+' '+p.subtitle+' '+(p.terms||''));
  return q.split(/\s+/).filter(Boolean).every(t=>text.includes(t));
 }
 function km(a,b,p){
  const rad=Math.PI/180,h=Math.sin((a-p.lat)*rad/2)**2+Math.cos(a*rad)*Math.cos(p.lat*rad)*Math.sin((b-p.lng)*rad/2)**2;
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
 }
 function nearby(ids,ok,fail){
  if(!navigator.geolocation){fail('当前环境无法获取定位，可搜索或手动选择。');return}
  try{navigator.geolocation.getCurrentPosition(({coords})=>{
   const {latitude,longitude,accuracy}=coords;
   if(![latitude,longitude,accuracy].every(Number.isFinite)||Math.abs(latitude)>90||Math.abs(longitude)>180||accuracy<0||accuracy>10000){fail('定位精度不足，可重新定位或手动选择。');return}
   const ranked=ids.map(id=>places.get(id)).filter(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)).map(p=>({p,d:km(latitude,longitude,p)})).sort((a,b)=>a.d-b.d);
   if(!ranked.length||ranked[0].d>25){fail('附近 25 公里暂无已收录地点，可手动搜索目的地。');return}
   ok(ranked[0].p);
  },e=>fail(e.code===1?'定位未获授权，可直接搜索或手动选择。':e.code===3?'定位超时，可重试或手动选择。':'暂时无法定位，可手动选择。'),{enableHighAccuracy:false,timeout:10000,maximumAge:300000})}
  catch{fail('当前环境无法获取定位，可手动选择。')}
 }
 function locateMoment(ok,fail){
  if(!navigator.geolocation){fail('当前环境无法获取定位，可搜索地点并补充具体位置。');return}
  try{navigator.geolocation.getCurrentPosition(({coords})=>{
   const {latitude,longitude,accuracy}=coords;
   if(![latitude,longitude,accuracy].every(Number.isFinite)||Math.abs(latitude)>90||Math.abs(longitude)>180||accuracy<0||accuracy>10000){fail('定位精度不足，请重试或手动选择地点。');return}
   const closest=catalog.filter(p=>p.id!=='snow').map(p=>({p,d:km(latitude,longitude,p)})).sort((a,b)=>a.d-b.d)[0];
   const p=closest?.d<=25?closest.p:{id:'geo:'+latitude.toFixed(4)+','+longitude.toFixed(4),name:'当前位置',region:''};
   ok({id:p.id,name:p.name,region:p.region||'',source:'geo',latitude,longitude,accuracy});
  },e=>fail(e.code===1?'定位未获授权，可以手动选择地点。':e.code===3?'定位超时，可以重试或手动选择地点。':'暂时无法定位，可以手动选择地点。'),{enableHighAccuracy:true,timeout:10000,maximumAge:60000})}
  catch{fail('当前环境无法获取定位，可以手动选择地点。')}
 }
 function mount(){
  if(dialog)return;
  dialog=document.createElement('dialog');dialog.id='placePicker';dialog.setAttribute('aria-labelledby','placeTitle');dialog.setAttribute('aria-modal','true');
  document.body.append(dialog);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close()}});
 }
 function close(){session=null;if(dialog?.open)dialog.close()}
 function open({scope='memory',mode='home',project='',available=[],counts={},value=null,onPick=null,autoLocate=false,focusSearch=false}={}){
  scope=scopeKey(scope);mount();if(dialog.open)close();
  const recording=mode==='moment',service=mode==='service',catalogOnly=mode==='catalog'||service,city=recording?(valid(value)?value:null):current(scope),recent=recording?[]:bucket(scope).recent;
  const supplied=catalogOnly?servicePlaces(service?Object.keys(counts).filter(id=>counts[id]>0):available):[];
  const recorded=scope==='memory'?[...new Map(available.map(name=>{const text=locationText(name).trim().slice(0,40);return catalog.find(p=>fold(p.name)===fold(text))||{id:'custom:'+text,name:text,subtitle:'片刻中记录的位置'}}).filter(p=>p.name).map(p=>[p.id,p])).values()]:[];
  let options=catalogOnly?supplied:catalog.filter(p=>p.id!=='snow');
  if(mode==='catalog')options=[...catalog.filter(p=>!sites.has(p.id)&&supplied.some(item=>item.region===p.id)),...options];
  if(scope==='memory')options=[...recorded,...options];
  options=[...new Map(options.map(p=>[p.id,p])).values()];
  const s={scope,recording,request:0};session=s;dialog.dataset.placeMode=mode;dialog.dataset.placeScope=recording?'moment':scope;
  const label=recording?'记录地点':scope==='memory'?'片刻位置':scope==='service'?'目的地':'AI 参考城市';
  const title=recording?'选择记录地点':scope==='memory'?'筛选片刻位置':scope==='service'?'选择目的地':'AI 参考城市';
  const hint=recording?'仅用于这条片刻。选定后可补充街道或店名。':scope==='memory'?'按地点筛选片刻。':scope==='service'?'在地行家与精选路线共用此目的地，片刻和回忆地点保持独立。':'仅用于本次 AI 行程建议。';
  const placeholder=recording?'输入城市、古镇或街道名称':scope==='service'?'输入目的地城市或古镇':scope==='companion'?'输入城市名称':'输入城市、古镇或片刻地点';
  dialog.innerHTML='<div class="pp-head"><div>'+(project&&project!==title?'<p>'+esc(project)+'</p>':'')+'<h2 id="placeTitle">'+title+'</h2></div><button type="button" data-place-close aria-label="关闭地点选择">'+icon('close')+'</button></div>'+
   '<p class="pp-scope-note">'+esc(hint)+'</p><label class="pp-search">'+icon('search')+'<input type="search" id="placeQuery" aria-label="搜索地点" autocomplete="off" maxlength="40" placeholder="'+placeholder+'"></label>'+
   '<div class="pp-scroll"><button type="button" class="pp-locate" data-place-locate data-svc-locate>'+icon('aim')+'<span><b>使用当前位置</b><small>'+(recording?'记录本机定位，可补充具体位置':scope==='companion'?'只提供匹配的城市名，不发送坐标':'按附近已收录地点筛选本栏')+'</small></span>'+icon('next')+'</button><p class="pp-status" role="status" aria-live="polite"></p><div class="pp-content"></div></div>'+
   '<footer class="pp-footer"><div class="pp-current"><span>'+esc(label)+'</span><strong>'+esc(city?.name||'未选择位置')+'</strong></div><button type="button" class="pp-clear-position" data-place-reset'+(city?'':' disabled')+'>'+icon('close')+'<span>'+(scope==='service'&&!recording?'全部目的地':'清除位置')+'</span></button><small>'+(recording?'清除这条片刻的地点和具体位置。':scope==='companion'?'移除本次对话的参考城市。':scope==='service'?'同时显示全部行家服务与精选路线。':'清除当前栏目的地点筛选。')+'</small></footer>';
  const input=dialog.querySelector('#placeQuery'),content=dialog.querySelector('.pp-content'),status=dialog.querySelector('.pp-status'),locate=dialog.querySelector('[data-place-locate]');
  const active=recording?city?.id:value||city?.id,shown=new Map();
  function chip(p){shown.set(p.id,p);return '<button type="button" class="pp-chip" data-place-id="'+esc(p.id)+'" aria-pressed="'+(p.id===active)+'">'+esc(p.name)+'</button>'}
  function row(p){shown.set(p.id,p);return '<button type="button" class="pp-place" data-place-id="'+esc(p.id)+'" '+(service?'data-svc-city="'+esc(p.id)+'"':'')+' aria-pressed="'+(p.id===active)+'"><span class="pp-marker">'+icon('pin')+'</span><span class="pp-row-title"><b>'+esc(p.name)+'</b><small>'+esc(p.subtitle||'手选地点')+'</small></span>'+(service?'<em>'+counts[p.id]+' 项</em>':'')+icon(p.id===active?'check':'next')+'</button>'}
  const heading=(text,extra='')=>'<div class="pp-label"><h3>'+esc(text)+'</h3>'+extra+'</div>';
  function render(){
   shown.clear();const q=fold(input.value),found=options.filter(p=>matches(p,q));
   if(q){
    const list=[...new Map([...found,...(!catalogOnly?recent.map(resolve).filter(p=>matches(p,q)):[])].map(p=>[p.id,p])).values()];
     content.innerHTML=heading('搜索结果')+(list.length?list.map(row).join(''):catalogOnly?'<p class="pp-empty">此地暂无服务。请更换地点或清除筛选。</p>':row({id:'custom:'+input.value.trim(),name:input.value.trim(),subtitle:recording?'用这个名称记录地点':scope==='memory'?'按片刻记录的位置筛选':'用于本次 AI 建议'}));return;
   }
   let html='';
   if(catalogOnly){
    const preferred=city?options.filter(p=>scopeSites(scope).includes(p.id)):[],other=options.filter(p=>!preferred.includes(p));
    if(preferred.length)html+=heading('已选目的地 · '+city.name)+preferred.map(row).join('');
    html+=heading(preferred.length?'其他目的地':'已收录目的地')+(other.map(row).join('')||(!preferred.length?'<p class="pp-empty">暂无已发布的服务地点。</p>':''));
   }else{
    if(recent.length)html+=heading('最近选择','<button type="button" data-place-history-clear>清除记录</button>')+'<div class="pp-chips">'+recent.map(resolve).map(chip).join('')+'</div>';
    if(recorded.length)html+=heading('片刻中记录的位置')+recorded.slice(0,24).map(row).join('');
    html+=heading('常用城市')+'<div class="pp-chips">'+catalog.slice(0,8).map(chip).join('')+'</div>'+heading('古镇与目的地')+catalog.filter(p=>sites.has(p.id)&&p.id!=='snow').map(row).join('')+heading('更多城市')+'<div class="pp-chips">'+catalog.slice(8).filter(p=>!sites.has(p.id)).map(chip).join('')+'</div>';
   }
   content.innerHTML=html;
  }
  function choose(p,source='manual'){
   if(session!==s)return;
   if(recording){
    const selected=p?(source==='geo'?{...p}:{id:p.id,name:p.name,region:p.region||'',source:'manual'}):null;
    close();onPick?.(selected,source);return;
   }
   if(!commit(scope,p,source)){status.textContent='位置未能保存，请检查本机空间后重试。';return}
   close();onPick?.(p,source);
  }
  content.onclick=e=>{
   if(e.target.closest('[data-place-history-clear]')){const next={...bucket(scope),recent:[]};if(scope==='companion')companion=next;else if(!persist({...state,[scope]:next})){status.textContent='选择记录未能清除，请重试。';return}s.request++;locate.disabled=false;status.textContent='';recent.splice(0,recent.length);render();input.focus();return}
   const b=e.target.closest('[data-place-id]');if(b)choose(shown.get(b.dataset.placeId));
  };
  input.oninput=()=>{s.request++;locate.disabled=false;status.textContent='';render();dialog.querySelector('.pp-scroll').scrollTop=0};dialog.querySelector('[data-place-close]').onclick=close;
  dialog.querySelector('[data-place-reset]').onclick=()=>choose(null);
  locate.onclick=()=>{const request=++s.request;locate.disabled=true;status.textContent=recording?'正在获取当前位置…':'正在匹配附近地点…';const ok=p=>{if(session===s&&s.request===request)choose(p,'geo')},fail=msg=>{if(session!==s||s.request!==request)return;status.textContent=msg;locate.disabled=false};if(recording)locateMoment(ok,fail);else nearby(options.map(p=>p.id),ok,fail)};
  render();dialog.showModal();(focusSearch?input:dialog.querySelector('[data-place-close]')).focus({preventScroll:true});if(autoLocate)locate.click();
  return ()=>{if(session===s)close()};
 }

 return {open,openCommercial,close,isOpen:()=>!!dialog?.open,current,subscribe,sites:scopeSites,clear,matchesMoment,matchesService,matchesTour,currentLocation:()=>current('companion')};
})();

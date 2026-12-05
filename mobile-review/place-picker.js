/* City preferences and service destinations have separate scopes. GPS is matched on-device. */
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
 const storageKey='roamind.review.place.v1',listeners=new Set();
 const fold=v=>String(v||'').normalize('NFKC').toLocaleLowerCase('zh-CN').trim();
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const icons={
  pin:'<path d="M12 21s7-6.3 7-12A7 7 0 0 0 5 9c0 5.7 7 12 7 12Z"/><circle cx="12" cy="9.3" r="2.6"/>',
  aim:'<circle cx="12" cy="12" r="7.3"/><circle cx="12" cy="12" r="2.3"/><path d="M12 1.5V5m0 14v3.5M1.5 12H5m14 0h3.5"/>',
  search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5.2 5.2"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
  next:'<path d="m9 5 7 7-7 7"/>',check:'<path d="m5 12 4.3 4.3L19 6.5"/>'
 };
 const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+icons[k]+'</svg>';
 let state={home:null,recent:[]},dialog=null,session=null;
 function load(raw){
  try{const v=JSON.parse(raw||'{}');state={home:valid(v?.home)?v.home:null,recent:Array.isArray(v?.recent)?v.recent.filter(valid).slice(0,4):[]}}
  catch{state={home:null,recent:[]}}
 }
 function valid(v){return v&&typeof v.id==='string'&&(places.has(v.id)||v.id.startsWith('custom:')&&typeof v.name==='string'&&v.name.length<=40&&v.name.trim())}
 try{load(localStorage.getItem(storageKey))}catch{}
 function save(){try{localStorage.setItem(storageKey,JSON.stringify(state))}catch{}}
 function current(){const h=state.home;if(!h)return null;const p=places.get(h.id)||h;return {id:p.id,name:p.name,region:p.region||p.id,source:h.source==='geo'?'geo':'manual'}}
 function broadcast(){for(const fn of listeners)fn(current())}
 window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){load(e.newValue);broadcast()}});
 function subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
 function servicePlaces(ids){
  const available=[...new Set(ids)].filter(id=>typeof id==='string'&&id&&id!=='all');
  for(const id of available)if(!places.has(id))places.set(id,{id,name:id,region:id,subtitle:'已收录服务地点'});
  return available.map(id=>places.get(id));
 }
 function homeSites(){
  const h=current();if(!h)return [];
  if(sites.has(h.id)||!catalog.some(p=>p.id===h.id))return [h.id];
  return catalog.filter(p=>sites.has(p.id)&&p.region===h.region).map(p=>p.id);
 }
 function resolve(item){return places.get(item?.id)||item}
 function record(p,source){return {id:p.id,name:p.name,source}}
 function homeCommit(p,source){
  state.home=p?record(p,source):null;
  if(p)state.recent=[record(p,source),...state.recent.filter(x=>x.id!==p.id)].slice(0,4);
  save();broadcast();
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
   if(![latitude,longitude,accuracy].every(Number.isFinite)||accuracy>10000){fail('定位精度不足，可重新定位或手动选择。');return}
   const ranked=ids.map(id=>places.get(id)).filter(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)).map(p=>({p,d:km(latitude,longitude,p)})).sort((a,b)=>a.d-b.d);
   if(!ranked.length||ranked[0].d>25){fail('附近 25 公里暂无已收录地点，可手动搜索目的地。');return}
   ok(ranked[0].p);
  },e=>fail(e.code===1?'定位未获授权，可直接搜索或手动选择。':e.code===3?'定位超时，可重试或手动选择。':'暂时无法定位，可手动选择。'),{enableHighAccuracy:false,timeout:10000,maximumAge:300000})}
  catch{fail('当前环境无法获取定位，可手动选择。')}
 }
 function mount(){
  if(dialog)return;
  dialog=document.createElement('dialog');dialog.id='placePicker';dialog.setAttribute('aria-labelledby','placeTitle');dialog.setAttribute('aria-modal','true');
  document.body.append(dialog);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const rect=dialog.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close()}});
 }
 function close(){if(!dialog?.open)return;session=null;dialog.close()}
 function open({mode='home',project='',available=[],counts={},value=null,onPick=null,autoLocate=false,focusSearch=false}={}){
  mount();if(dialog.open)close();
  const service=mode==='service',catalogOnly=mode==='catalog'||service,city=current(),scope=service?servicePlaces(Object.keys(counts).filter(id=>counts[id]>0)):mode==='catalog'?servicePlaces(available):catalog.filter(p=>p.id!=='snow');
  const s={};session=s;dialog.dataset.placeMode=service?'service':'home';
  const title=service?'选择服务地点':'选择位置';
  dialog.innerHTML='<div class="pp-head"><div><p>'+esc(service?(project||'在地行家'):mode==='catalog'?'在地行家 · 选项目':'首页位置')+'</p><h2 id="placeTitle">'+title+'</h2></div><button type="button" data-place-close aria-label="关闭地点选择">'+icon('close')+'</button></div>'+
   (catalogOnly?'':'<label class="pp-search">'+icon('search')+'<input type="search" id="placeQuery" aria-label="搜索地点" autocomplete="off" maxlength="40" placeholder="输入城市、古镇或拼音"></label>')+
   '<div class="pp-scroll"><button type="button" class="pp-locate" data-place-locate data-svc-locate>'+icon('aim')+'<span><b>使用当前位置</b><small>查找附近已收录的地点</small></span>'+icon('next')+'</button><p class="pp-status" role="status" aria-live="polite"></p><div class="pp-content"></div></div>'+
   '<footer class="pp-footer"><span>'+esc(city?'首页位置 · '+city.name:'首页位置 · 未设置')+'</span>'+(!service&&city?'<button type="button" data-place-reset>取消位置选择</button>':'')+'</footer>';
  const input=dialog.querySelector('#placeQuery'),content=dialog.querySelector('.pp-content'),status=dialog.querySelector('.pp-status'),locate=dialog.querySelector('[data-place-locate]');
  const active=value||(!service?city?.id:null),shown=new Map();
  function chip(p){shown.set(p.id,p);return '<button type="button" class="pp-chip" data-place-id="'+esc(p.id)+'" aria-pressed="'+(p.id===active)+'">'+esc(p.name)+'</button>'}
  function row(p){
   shown.set(p.id,p);
   return '<button type="button" class="pp-place" data-place-id="'+esc(p.id)+'" '+(service?'data-svc-city="'+esc(p.id)+'"':'')+' aria-pressed="'+(p.id===active)+'"><span class="pp-marker">'+icon('pin')+'</span><span class="pp-row-title"><b>'+esc(p.name)+'</b><small>'+esc(p.subtitle||'手选地点')+'</small></span>'+(service?'<em>'+counts[p.id]+' 项</em>':'')+icon(p.id===active?'check':'next')+'</button>';
  }
  const heading=(text,extra='')=>'<div class="pp-label"><h3>'+esc(text)+'</h3>'+extra+'</div>';
  function render(){
   shown.clear();const q=fold(input?.value||''),found=scope.filter(p=>matches(p,q));
   if(q){
    let list=found.slice();if(!service)for(const p of state.recent.map(resolve))if(!places.has(p.id)&&matches(p,q))list.push(p);
    let html=heading('搜索结果');
    if(list.length)html+=list.map(row).join('');
    else if(service)html+='<p class="pp-empty">这个项目暂未收录「'+esc(input.value.trim())+'」。可清除搜索，查看其他可约地点。</p>';
    else{const name=input.value.trim();html+=row({id:'custom:'+name,name,subtitle:'设为手选地点 · 供给以项目为准'})}
    content.innerHTML=html;return;
   }
   let html='';
   if(service){
    const preferred=city?scope.filter(p=>homeSites().includes(p.id)):[],first=preferred;
    const other=scope.filter(p=>!preferred.includes(p));
    if(city){html+=heading('首页所选 · '+city.name);if(first.length)html+=first.map(row).join('');else html+='<p class="pp-empty">「'+esc(city.name)+'」当前没有这项示例服务。</p>'}
    if(other.length)html+=heading(city?'其他可约地点':'可约地点')+other.map(row).join('');
   }else if(catalogOnly){
    html+=heading('选择城市或古镇')+(scope.map(row).join('')||'<p class="pp-empty">暂无已发布的服务地点。</p>');
   }else{
    if(state.recent.length)html+=heading('最近选择','<button type="button" data-place-history-clear>清除</button>')+'<div class="pp-chips">'+state.recent.map(resolve).map(chip).join('')+'</div>';
    html+=heading('常用城市')+'<div class="pp-chips">'+scope.slice(0,8).map(chip).join('')+'</div>'+
      heading('古镇与目的地')+scope.filter(p=>sites.has(p.id)).map(row).join('')+heading('更多城市')+'<div class="pp-chips">'+scope.slice(8).filter(p=>!sites.has(p.id)).map(chip).join('')+'</div>';
   }
   content.innerHTML=html;
  }
  function choose(p,source='manual'){
   if(!p||session!==s)return;
   close();if(!service)homeCommit(p,source);onPick?.(p,source);
  }
  content.onclick=e=>{if(e.target.closest('[data-place-history-clear]')){state.recent=[];save();render();input.focus();return}const b=e.target.closest('[data-place-id]');if(b)choose(shown.get(b.dataset.placeId))};
  if(input)input.oninput=()=>{render();dialog.querySelector('.pp-scroll').scrollTop=0};
  dialog.querySelector('[data-place-close]').onclick=close;
  const reset=dialog.querySelector('[data-place-reset]');if(reset)reset.onclick=()=>{close();homeCommit(null)};
  locate.onclick=()=>{
   locate.disabled=true;status.textContent='正在匹配附近地点…';
   nearby(scope.map(p=>p.id),p=>{if(session===s)choose(p,'geo')},msg=>{if(session!==s)return;status.textContent=msg;locate.disabled=false});
  };
  render();dialog.showModal();(focusSearch?input:dialog.querySelector('[data-place-close]')).focus({preventScroll:true});if(autoLocate)locate.click();
 }
 return {open,close,isOpen:()=>!!dialog?.open,current,subscribe,homeSites};
})();

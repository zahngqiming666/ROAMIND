/* Offline channel-sales review. All supplier, inventory and money events are local fixtures. */
window.CommerceTours=(()=>{
 const agencies={
  shaxi:{name:'茶马山径旅行社',short:'茶马山径',includes:'古道讲解、带队与沿途茶歇',extra:'往返古镇的交通、正餐与个人消费',strength:'古镇石板路，缓步约 3 公里',audience:'喜欢历史街巷、能连续步行约一小时的旅客',prep:'穿防滑步行鞋，带水及薄外套。'},
  dianxi:{name:'苍洱慢行旅行社',short:'苍洱慢行',includes:'湖岸带队、村落讲解与路线资料',extra:'前往喜洲的交通、餐费与自行租车',strength:'村道与湖岸步行，以平路为主',audience:'偏爱村落摄影与轻量徒步的旅客',prep:'携带遮阳帽、饮水，湖边风大可备轻便外套。'},
  snow:{name:'玉龙山麓旅行社',short:'玉龙山麓',includes:'当地领队、沿途讲解与徒步指引',extra:'景区入园票、景交车、餐费与个人消费',strength:'高海拔山麓步道，有少量坡段',audience:'已适应当地海拔、能独立完成山麓步行的旅客',prep:'准备保暖衣物，提前核对入园票及交通安排。'}
 };
 const places={shaxi:'沙溪',dianxi:'喜洲',snow:'丽江'};
 // Titles, rates, day headings, fee scope, 4-person minimum and 8 assigned seats
 // mirror the original offline catalogue in outputs/ROAMIND/scripts/demo-catalog.mjs.
 const photoAgency={
  includes:'两日摄影主题安排、现场导览。',extra:'到达交通、住宿、门票及餐费自行承担。',strength:'轻步行，沿湖岸、山麓或古镇街巷分段停留。',audience:'喜欢轻步行与旅行摄影的成人。',prep:'穿便于步行的鞋，携带饮水、相机或手机；出发前安排一晚住宿。'};
 // The historic seeder used a single house-branded sandbox agency. Distinct fictional
 // sellers and seller-specific sample terms demonstrate this edition's distribution role.
 const sellers={
  'lake-story':{name:'丽江清溪旅行社',policyHours:48,lateRate:.8},
  'town-story':{name:'剑川茶马旅行社',policyHours:72,lateRate:.9},
  'ridge-story':{name:'玉龙山麓旅行社',policyHours:72,lateRate:.85}
 };
 const shortTerms={shaxi:{policyHours:48,lateRate:.9},dianxi:{policyHours:24,lateRate:.8},snow:{policyHours:72,lateRate:.85}};
 function refundTerms(o){
  return '出发前满 '+o.policyHours+' 小时可全退，不足 '+o.policyHours+' 小时按已付金额的 '+Math.round(o.lateRate*100)+'% 测算；出发后由本单旅行社核算。';
 }
 const editions=[
  {id:'lake-story',trip:'snow',title:'湖水里的倒影',image:'bluevalley',yuan:690,area:'丽江 · 蓝月谷',kind:'湖畔摄影',place:'蓝月谷湖岸',summary:'在蓝月谷的水边取景，再走进树林，用两天收集同一片湖的不同颜色。',days:[['湖岸的颜色','蓝月谷湖岸','沿湖步行，练习把人物与雪山倒影放进同一幅画面。'],['林间的光','蓝月谷步道','从林荫走向湖岸，在光线转折处选片。']]},
  {id:'town-story',trip:'shaxi',title:'沙溪巷口的晚光',image:'shaxi',yuan:780,area:'大理 · 剑川沙溪',kind:'古镇摄影',place:'沙溪古镇东门',summary:'从第一天的巷口晚光走到第二天的木窗与屋檐，在同一座古镇里慢看两次。',days:[['走进街巷','沙溪古镇','沿石板街拍摄院门前的逆光。'],['慢看屋檐','沙溪老街','观察木构屋檐的阴影，整理一页老街手账。']]},
  {id:'ridge-story',trip:'snow',title:'白水河畔看雪山',image:'snowpeak',yuan:880,area:'丽江 · 玉龙雪山',kind:'山野摄影',place:'白水河观景区域',summary:'先沿白水河找远山的前景，再从山麓看清晨的雪线。',days:[['白水河边','白水河观景区域','在河边练习用碎石与河岸作前景。'],['山脚的清晨','玉龙雪山山麓','从不同高度观察山体和雪线的关系。']]}
 ].map(p=>({...p,length:'2天1夜',supplier:{...photoAgency,...sellers[p.id]},minimum:4,times:[['09:00',p.place+'集合']]}));
 const orderKey='tourChannelOrders',draftKey='tourChannelDrafts';
 const stages={submitted:'待旅行社确认',awaiting_contract:'待签合同',awaiting_payment:'待支付',confirmed:'已确认出行',travelling:'出行中',completed:'已完成',cancelling:'退订处理中',refunded:'已退款',cancelled:'已取消',declined:'旅行社未承接',expired:'班期或报价已失效'};
 const groups={all:'全部',pending:'待办理',travel:'待出行',after:'售后',closed:'已结束'};
 const filter={primary:'all',secondary:'all',rail:'all',minePlace:'all',mineGroup:'all'};
 let ctx,selectedId='',refreshLayer=null,stopTracking=null;
 const options=values=>Object.entries(values).map(([id,label])=>({id,label}));
 const sampleBlocks={
  'lake-story':[
   {day:1,title:'把岸线留在画面里',image:'tour-poster-lake',caption:'湖岸与雪山倒影 · 竖幅取景示意',text:'走到水面较平静的一段，回头看看刚走过的岸线。让岸线从画面一角伸向远处，给倒影留出下半幅。'},
   {day:1,title:'当天的手账',text:'选一张有风、一张无风的湖面。写下你更想记住哪一刻。'},
   {day:2,title:'从林边望向远山',image:'snowpeak',caption:'山脚的云影 · 横幅取景示意',text:'在林边停一站。先用近处的枝叶框住远山，再往前走几步，用横幅拍下山谷两侧的轮廓。'},
   {day:2,title:'把两天排成一页',text:'把第一天的竖幅和今天的横幅放在一起。给每张照片写上拍摄时间，看看湖水的颜色变了多少。'}
  ],
  'town-story':[{day:1,image:'shaxi',caption:'沙溪古镇的木构屋檐。'},{day:2,image:'tour-poster-town',caption:'街巷取景示意。'}],
  'ridge-story':[{day:1,image:'snowpeak',caption:'从山脚远望玉龙雪山。'}]
 };
 function baseProducts(){
  const items=[...editions,TravelDiscovery.sampleTour(),...LiteTasks.tours.map((p,i)=>({...p,id:p.trip+'-'+(p.variant||'main'),index:i,supplier:{...agencies[p.trip],...shortTerms[p.trip]}}))];
  return items.map((p,i)=>{const [poster,posterName]=TourPosters.seed(p);return {...structuredClone(p),poster,posterName,featured:i===0,priceUnit:'人',area:p.area||places[p.trip],blocks:structuredClone(sampleBlocks[p.id]||[])}});
 }
 function products(){
  const base=baseProducts(),published=window.TourCatalog?TourCatalog.apply(base):base;
  return published.map(p=>Array.isArray(p.days)&&!p.days.length?{...p,days:undefined}:p);
 }
 const product=id=>products().find(p=>p.id===id);
 const unit=TourPosters.measure;
 const countUnit=p=>unit(p)==='车'?'辆':unit(p);
 const minimum=(p,d)=>unit(p)==='人'?(p.published?(Number.isInteger(d?.minimum)&&d.minimum>0?d.minimum:null):(p.minimum||1)):1;
 const icon=(name,size=18)=>window.RoamindUI?.icon(name,size)||'';
 const hourKey=p=>{const hour=Number(p.times[0][0].slice(0,2));return hour<9?'early':hour<12?'morning':'afternoon'};
 const lengthKey=p=>p.days?'multi':p.length==='半日'?'half':p.length==='一日'?'day':'short';

 const shortDate=date=>{const parts=String(date||'').split('-');return parts.length===3?Number(parts[1])+'月'+Number(parts[2])+'日':date||'待确认'};
 const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
 function dateRange(date,days=1){
  if(days<=1)return shortDate(date);
  const [y,m,d]=date.split('-').map(Number),end=new Date(y,m-1,d+days-1,12);
  return shortDate(date)+'–'+shortDate(iso(end));
 }
 const startTime=o=>new Date(o.date+'T'+o.time+':00+08:00').getTime();
 function outdated(o){
  if(!['submitted','awaiting_contract','awaiting_payment'].includes(o.status))return false;
  return startTime(o)<=Date.now()||!!(o.expiresAt&&o.expiresAt<=Date.now());
 }
 function departures(p){
  if(Array.isArray(p.departures)){
   const today=new Date(Date.now()+28800000).toISOString().slice(0,10);
   return p.departures.filter(d=>p.published?d.date>=today:startTime({date:d.date,time:p.times[0][0]})>Date.now()).map(d=>({...d,unit:d.unit??p.yuan,joined:p.published?null:d.joined||0})).sort((a,b)=>a.date.localeCompare(b.date));
  }
  const next=new Date();next.setHours(12,0,0,0);next.setDate(next.getDate()+((6-next.getDay()+7)%7||7));
  return (p.days?[7,28]:[0,7,14]).map((offset,i)=>{
   const day=new Date(next);day.setDate(day.getDate()+offset);
   return {date:iso(day),unit:p.yuan+(!p.days&&i===1?20:0),capacity:p.days?8:i===2?0:(i===0?6:8),joined:p.days?(i===0?3:4):0};
  });
 }
 const listOrders=()=>ctx?.store[orderKey]||[];
 const reserved=new Set(['awaiting_contract','awaiting_payment','confirmed','travelling','completed','cancelling']);
 const seats=(p,d)=>p.published?(d.manual?100:Math.max(0,Number(d.remaining??d.capacity)||0)):Math.max(0,d.capacity-(d.joined||0)-listOrders().filter(o=>o.productId===p.id&&o.date===d.date&&reserved.has(o.status)&&!outdated(o)).reduce((n,o)=>n+o.count,0));
 const joined=(p,d)=>(d.joined||0)+listOrders().filter(o=>o.productId===p.id&&o.date===d.date&&['confirmed','travelling','completed'].includes(o.status)).reduce((n,o)=>n+o.count,0);
 function orderGroup(order){
  if(order.legacy)return 'pending';
  if(order.aftercare?.status==='open'||['cancelling','refunded'].includes(order.status))return 'after';
  if(['submitted','awaiting_contract','awaiting_payment'].includes(order.status))return 'pending';
  if(['confirmed','travelling'].includes(order.status))return 'travel';
  return 'closed';
 }
 function saved(){
  return [...listOrders(),...(ctx?.store.bookings||[]).map(b=>({...b,legacy:true}))];
 }
 const narrow=(items,allowed)=>items.filter(x=>x.id==='all'||allowed.has(x.id));
 const valid=(id,items)=>items.some(x=>x.id===id)?id:'all';
 const TD=TravelDiscovery;
 const choiceKey='roamind.tour.filters.v1';
 function readChoice(raw){
  try{const v=JSON.parse(raw||'{}'),names=key=>Array.isArray(v[key])?[...new Set(v[key].filter(x=>typeof x==='string'&&x.trim()&&x.length<=60))].slice(0,24):[];
   return {...TD.fresh(),region:typeof v.region==='string'?v.region.slice(0,60):'',include:names('include'),exclude:names('exclude').filter(x=>!names('include').includes(x)),period:TD.periods.some(([id])=>id===v.period)?v.period:'all',date:typeof v.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)?v.date:'',people:Number.isInteger(v.people)&&v.people>=0&&v.people<=100?v.people:0,theme:typeof v.theme==='string'?v.theme.slice(0,60):'',maxPrice:v.maxPrice!==''&&v.maxPrice!=null&&Number.isFinite(Number(v.maxPrice))&&Number(v.maxPrice)>=0&&Number(v.maxPrice)<=10000000?String(v.maxPrice):'',sort:['editorial','soon','price'].includes(v.sort)?v.sort:'editorial'};
  }catch{return TD.fresh()}
 }
 let choice;try{choice=readChoice(localStorage.getItem(choiceKey))}catch{choice=TD.fresh()}
 function rememberChoice(next){try{localStorage.setItem(choiceKey,JSON.stringify(next));choice=next;return true}catch{ctx?.toast('线路筛选未能保存，请检查本机空间后重试。');return false}}
 function placeLabel(){return PlacePicker.current('service')?.name||''}
 // Geographic choices now live in the shared commercial bucket. Legacy route
 // location filters cannot invisibly narrow the newly selected destination.
 const sharedChoice=value=>({...value,region:'',include:[],exclude:[]});
 PlacePicker.subscribe('service',()=>{if(ctx?.tab==='browse'&&ctx.host.querySelector('.to-options'))ctx.refresh()});
 window.addEventListener('storage',e=>{if(e.key!==choiceKey&&e.key!==null)return;choice=readChoice(e.newValue);if(ctx?.host.querySelector('.to-options'))ctx.refresh()});
 const themes=rows=>[...new Set(rows.map(p=>p.kind||'综合线路'))];
 function axes(tab){
  const mine=tab==='mine',s=filter;
  const primary=[{id:'browse',label:'精选路线'},{id:'mine',label:'我的订单'}];
  if(mine){
   const rows=saved(),secondary=narrow(options({all:'全部地点',...places}),new Set(rows.map(o=>o.trip)));
   s.minePlace=valid(s.minePlace,secondary);
   const matching=rows.filter(o=>s.minePlace==='all'||o.trip===s.minePlace);
   const rail=narrow(options(groups),new Set(matching.map(orderGroup)));
   s.mineGroup=valid(s.mineGroup,rail);
   return {primary,primaryId:'mine',secondary,secondaryId:s.minePlace,secondaryLabel:'目的地',rail,railId:s.mineGroup,railLabel:'状态'};
  }
  return {primary,primaryId:'browse',secondary:[{id:'period',label:TD.periods.find(p=>p[0]===choice.period)?.[1]||'时长',dropdown:true},{id:'party',label:(choice.date?shortDate(choice.date):'出发日期')+' · '+(choice.people?choice.people+'人':'人数'),dropdown:true}],
    secondaryId:'',secondaryLabel:'筛选线路',rail:[{id:'all',label:'全部'},...themes(products()).map(id=>({id,label:id}))],railId:choice.theme||'all',railLabel:'主题'};
 }
 function openFilters(mode){
  const c=ctx,rows=products(),groups=TD.regions(rows),region=groups.find(g=>g.name===mode);
  const geo=mode==='location'||mode==='all'||Boolean(region),party=mode==='party';
  let draft={...choice,include:[...choice.include],exclude:[...choice.exclude]};
  if(geo&&mode!=='location')draft.region=region?.name||'';
  let area=region?.name||draft.region||groups[0]?.name,rule='include',peopleText=String(draft.people||''),peopleError='';
  const calendar=new Map(rows.map(row=>[row.id,departures(row).map(d=>({...d,remaining:d.manual?null:seats(row,d)}))]));
  const dates=[...new Set([...calendar.values()].flat().map(d=>d.date).filter(Boolean))].sort();
  if(draft.date&&!dates.includes(draft.date))dates.push(draft.date);
  const chip=(key,value,label,active,extra='')=>'<button type="button" data-'+key+'="'+clean(String(value))+'" aria-pressed="'+active+'" '+extra+'>'+clean(label)+'</button>';
  const group=(title,buttons)=>'<fieldset><legend>'+title+'</legend><div class="tf-chips">'+buttons+'</div></fieldset>';
  const title=geo?'筛选路线位置':party?'出发日期与人数':'线路时长';
  c.openSheet(title,'<form class="tr-filter">'+(geo?'<p class="tf-scope-note">可选择想去或想避开的地点，只筛选精选路线。</p>':'')+'<div class="tf-fields"></div><footer class="tf-actions"><button type="button" data-tr-clear>'+(geo?'清除位置':'重置本项')+'</button><button type="submit"></button></footer></form>',h=>{
   const f=h.querySelector('form'),fields=f.querySelector('.tf-fields');
   function count(){
    const total=rows.filter(row=>PlacePicker.matchesTour(row)&&TD.matches(row,sharedChoice(draft),calendar.get(row.id))).length;
    f.querySelector('[type=submit]').textContent='查看 '+total+' 条线路';
    const hint=f.querySelector('.tf-match');if(hint)hint.textContent=total?'':'当前条件没有匹配线路，可减少人数或调整班期。';
   }
   function paint(){
    if(geo){
     const chosen=['include','exclude'].flatMap(k=>draft[k].map(p=>chip('remove',p,(k==='include'?'要去 · ':'避开 · ')+p+' ×',true,'data-tone="'+k+'"')));
     fields.innerHTML=(!region&&groups.length>1?'<div class="tf-regions" role="group" aria-label="切换地区">'+groups.map(g=>chip('region',g.name,g.name,g.name===area)).join('')+'</div>':'')+
      (area?chip('limit','region','只看'+area,draft.region===area):'')+
      '<div class="tf-rule" role="group" aria-label="地点筛选方式">'+chip('rule','include','要去',rule==='include')+chip('rule','exclude','避开',rule==='exclude','data-tone="exclude"')+'</div>'+
      group(rule==='include'?'线路须经过所选地点':'线路须避开所选地点',(groups.find(g=>g.name===area)?.values||[]).map(p=>{
       const tone=draft.include.includes(p)?'include':draft.exclude.includes(p)?'exclude':'';
       return chip('tr-place',p,(tone==='include'?'✓ ':tone==='exclude'?'− ':'')+p,Boolean(tone),'data-tone="'+tone+'"');
      }).join(''))+(chosen.length?group('已选地点',chosen.join('')):'');
    }else if(party){
     fields.innerHTML=group('可出发的班期',chip('date','','不限日期',!draft.date)+dates.map(v=>chip('date',v,(v.slice(0,4)!==String(new Date().getFullYear())?v.slice(0,4)+'年':'')+shortDate(v),draft.date===v,'aria-label="'+clean(v)+'"')).join(''))+
      '<fieldset><legend>同行人数</legend><div class="tf-step"><label class="tf-quantity"><input name="people" type="text" inputmode="numeric" pattern="[0-9]{1,3}" maxlength="3" placeholder="不限" aria-label="同行人数，最多100人，留空不限" value="'+clean(peopleText)+'"><span>人</span></label><button type="button" data-step="-1" aria-label="减少人数" '+(!draft.people?'disabled':'')+'>−</button><button type="button" data-step="1" aria-label="增加人数" '+(draft.people===100?'disabled':'')+'>＋</button></div><small class="tf-match" role="status"></small></fieldset>';
    }else{
     fields.innerHTML=group('旅行天数',TD.periods.map(([v,l])=>chip('period',v,l,draft.period===v)).join(''))+group('排序',[['editorial','推荐顺序'],['soon','最近出发'],['price','价格从低到高']].map(([v,l])=>chip('sort',v,l,draft.sort===v)).join(''))+
      '<label class="tf-price">每份报价上限（元）<input name="maxPrice" type="number" inputmode="decimal" min="0" max="10000000" step=".01" placeholder="不限金额" value="'+clean(draft.maxPrice)+'"></label>';
    }
    f.querySelector('[type=submit]').disabled=Boolean(peopleError);count();
    if(peopleError){fields.querySelector('[name=people]').setCustomValidity(peopleError);fields.querySelector('.tf-match').textContent=peopleError;}
   }
   f.oninput=e=>{
    if(e.target.name==='maxPrice'){draft.maxPrice=e.target.value;count()}
    if(e.target.name==='people'){
     const input=e.target,value=input.value;peopleText=value;peopleError='';
     if(!/^\d{0,3}$/.test(value)||Number(value)>100){
      peopleError='请输入 0 到 100 之间的整数';input.setCustomValidity(peopleError);
      f.querySelector('.tf-match').textContent=input.validationMessage;f.querySelector('[type=submit]').disabled=true;return;
     }
     input.setCustomValidity('');draft.people=Number(value);
     f.querySelector('[data-step="-1"]').disabled=!draft.people;
     f.querySelector('[data-step="1"]').disabled=draft.people===100;
     f.querySelector('[type=submit]').disabled=false;count();
    }
   };
   f.onclick=e=>{
    const b=e.target.closest('button[type=button]');if(!b)return;
    const a=b.dataset;
    if('trClear' in a){if(geo){if(rememberChoice({...choice,include:[],exclude:[],region:''})){c.closeSheet();c.refresh()}return}else if(party){draft.date='';draft.people=0;peopleText='';peopleError=''}else Object.assign(draft,{period:'all',maxPrice:'',sort:'editorial'})}
    else if('region' in a)area=a.region;
    else if('limit' in a)draft.region=draft.region===area?'':area;
    else if('rule' in a)rule=a.rule;
    else if('trPlace' in a)draft=TD.setPlace(draft,a.trPlace,draft[rule].includes(a.trPlace)?'':rule);
    else if('remove' in a)draft=TD.setPlace(draft,a.remove,'');
    else if('date' in a)draft.date=a.date;
    else if('step' in a){draft.people=Math.max(0,Math.min(100,draft.people+Number(a.step)));peopleText=String(draft.people||'');peopleError='';}
    else if('period' in a)draft.period=a.period;
    else if('sort' in a)draft.sort=a.sort;
    paint();
    const key=Object.keys(a)[0];if(key)Array.from(f.querySelectorAll('button')).find(el=>el.dataset[key]===a[key])?.focus({preventScroll:true});
   };
   f.onsubmit=e=>{e.preventDefault();if(rememberChoice(draft)){c.closeSheet();c.refresh()}};
   paint();
  },{kind:'route-filter'});
 }
 function select(level,id){
  if(level==='primary'&&id==='mine')return 'mine';
  if(level==='primary'&&id==='browse')return 'browse';
  if(ctx?.tab==='mine'&&level!=='primary'){filter[level==='rail'?'mineGroup':'minePlace']=id;return 'mine'}
  if(level==='rail')rememberChoice({...choice,theme:id==='all'?'':id});else queueMicrotask(()=>openFilters(id));
  return 'browse';
 }
 function mainTitle(title,aside){return '<header class="ct-pagehead"><h1>'+title+'</h1>'+aside+'</header>'}
 function photo(c,p){const src=TourPosters.source(c,p);return src?'<img src="'+clean(src)+'" alt="" draggable="false">':'<span class="ct-brand-placeholder" aria-label="线路封面待补充">'+icon('route',30)+'</span>'}
 const routeStops=p=>p.days?p.days.map(day=>day[1]):p.times.map(stop=>stop[1]);
 function availability(p){
  const slots=departures(p).filter(d=>seats(p,d)>0),filtered=slots.filter(d=>TD.slotMatch({...d,remaining:d.manual?null:seats(p,d)},choice));
  const available=choice.date||choice.people||choice.maxPrice!==''?filtered:slots;
  return {first:available[0],rate:available.length?Math.min(...available.map(d=>d.unit)):null};
 }
 const fact=(key,value)=>value===null||value===undefined||value===''?'':'<div><dt>'+key+'</dt><dd>'+RoamindUI.moneyTextHtml(value)+'</dd></div>';
 const facts=html=>'<dl class="ct-facts">'+html+'</dl>';
 const action=(id,text,primary=false)=>'<button type="button" data-tour-action="'+id+'" class="'+(primary?'ct-primary':'ct-link')+'">'+icon('arrow')+'<span>'+text+'</span></button>';
 const feedback='<p class="ct-feedback" role="status" aria-live="polite"></p>';
 function sheet(c,screen,title,body,setup,back,subject,trip,options){
  stopTracking?.();stopTracking=null;refreshLayer=null;
  c.openSheet(title,'<article class="ct-sheet mk-sheet" data-ct-screen="'+screen+'" data-review-subject="'+clean(subject||title)+'" data-review-trip="'+clean(trip||'all')+'">'+body+'</article>',setup,{...options,back});
  c.markScreen(screen,title);
 }
 function decorate(p){return {...p,area:p.area||places[p.trip]||p.place,...availability(p)}}
 function visible(){
  const slots=p=>departures(p).map(d=>({...d,remaining:d.manual?null:seats(p,d)}));
  const matches=products().filter(p=>PlacePicker.matchesTour(p)&&TD.matches(p,sharedChoice(choice),slots(p)));
  if(choice.sort!=='editorial')return TD.sorted(matches,choice,slots);
  const featured=matches.find(p=>p.featured);
  return featured?[featured,...matches.filter(p=>p.id!==featured.id)]:matches;
 }
 function render(c){
  ctx=c;c.store[orderKey]??=[];c.store[draftKey]??={};
  if(c.tab==='mine'){showMine(c,axes(c.tab));return}
  const items=visible();
  TourPosters.render({host:c.host,art:c.art,routes:items.map(decorate),
   open:id=>detail(c,product(id),null,choice.date||availability(product(id)).first?.date),reset:()=>{if(rememberChoice(TD.fresh())&&PlacePicker.clear('service'))c.refresh()},summary:[placeLabel(),choice.maxPrice!==''?'¥'+choice.maxPrice+'以内':'',choice.date,choice.people?choice.people+'人':''].filter(Boolean).join(' · '),
   compare:()=>compare(c,items)
  });
  if(selectedId)markSelection(c,selectedId);
  c.markScreen('T01','精选路线');
 }
 function markSelection(c,id){
  selectedId=id;
  c.host.querySelector('[data-tour][aria-current="true"]')?.removeAttribute('aria-current');
  const card=c.host.querySelector('[data-tour="'+CSS.escape(id)+'"]');card?.setAttribute('aria-current','true');return card;
 }
 function compare(c,results,chosen){
  const ids=chosen||[results[0].id,(results.find(p=>lengthKey(p)!==lengthKey(results[0]))||results[1]).id];
  const entries=ids.map(product);
  const pick=i=>'<label>线路'+(i?'二':'一')+'<select data-ct-choose="'+i+'">'+results.map(p=>'<option value="'+p.id+'" '+(p.id===ids[i]?'selected':'')+'>'+clean(p.title)+'</option>').join('')+'</select></label>';
  const row=(title,values)=>'<div class="ct-compare-row"><h3>'+title+'</h3>'+values.map(value=>'<span>'+RoamindUI.moneyTextHtml(value)+'</span>').join('')+'</div>';
  const rates=entries.map(availability);
  const body='<section class="ct-comparison"><div class="ct-compare-picks">'+pick(0)+pick(1)+'</div><div class="ct-compare-photos">'+entries.map(p=>photo(c,p)).join('')+'</div>'+
   row('路线时长',entries.map(p=>p.length+' · '+p.kind))+row('沿途看点',entries.map(p=>routeStops(p).join(' → ')))+
   row('最近出发',entries.map((p,i)=>rates[i].first?[shortDate(rates[i].first.date),p.published?'':p.times[0][0]].filter(Boolean).join(' '):'暂无可订班期'))+
   row('线路售价',rates.map((a,i)=>a.rate===null?'暂无可订班期':RoamindUI.money(a.rate)+' 起 / '+unit(entries[i])))+row('第三方承办',entries.map(p=>p.supplier.name))+
   '<div class="ct-compare-open">'+entries.map(p=>'<button type="button" class="ct-primary" data-ct-open="'+p.id+'">查看行程 ›</button>').join('')+'</div></section>';
  sheet(c,'T09','比较线路',body,h=>{
   h.querySelectorAll('[data-ct-choose]').forEach(select=>select.onchange=()=>{
    const i=Number(select.dataset.ctChoose),next=ids.slice();if(select.value===ids[1-i])next[1-i]=ids[i];next[i]=select.value;
    compare(c,results,next);h.querySelector('[data-ct-choose="'+i+'"]')?.focus({preventScroll:true});
   });
   h.querySelectorAll('[data-ct-open]').forEach(b=>b.onclick=()=>detail(c,product(b.dataset.ctOpen),()=>compare(c,results,ids)));
  },c.closeSheet);
 }
 const guideVoices={
  'lake-story':{light:'09:00 前后（示例建议）',guide:'领队阿松 · 蓝月谷',audio:'demo-shore',duration:'0:09',quote:'“早九点风还没起，蓝月谷像一块静下来的玉，我们绕开大巴团，走林边那段安静水岸。”'},
  'town-story':{light:'16:30 后（示例建议）',guide:'向导阿禾 · 沙溪古镇',audio:'demo-yunnan-birds',duration:'0:09',quote:'“四点半后的西斜光照在戏台屋檐上最温柔，我带你从东门小巷慢慢走进去。”'},
  'ridge-story':{light:'清晨（示例建议）',guide:'领队老周 · 白水河',audio:'demo-yunnan-birds',duration:'0:09',quote:'“清晨云还没遮住雪线，先在碎石岸找好前景，不用赶路，等光线落下来再按快门。”'}
 };
 function guideVoiceFor(p){return p.published?null:guideVoices[p.id]||null}
 function sampleFolioSpecs(c,p){
  const heroSrc=TourPosters.source(c,p)||c.art[p.image]||'';
  const pages=[];
  pages.push({
   kind:'cover',
   tag:(p.area||places[p.trip]||'在地精选')+' · '+p.length,
   title:p.title,
   subtitle:p.supplier.name+' 提供',
   note:p.summary,
   stamp:'探路样书',
   image:heroSrc
  });
  const blockMap=new Map();
  (p.blocks||[]).forEach(b=>{const k=Number(b.day||1);if(!blockMap.has(k))blockMap.set(k,b)});
  if(p.days?.length){
   p.days.forEach(([title,stop,desc],i)=>{
    const blk=blockMap.get(i+1);
    const key=String(blk?.image||'');
    const img=(/^data:image\/(?:webp|jpeg|png);base64,/i.test(key)?key:c.art[key])||'';
    pages.push({
     kind:'day',
     tag:'第 '+(i+1)+' 天 · '+(stop||p.place),
     title:blk?.title||title,
     subtitle:stop||p.place,
     note:blk?.text||desc,
     stamp:'第 '+(i+1)+' 日',
     image:img
    });
   });
  }else{
   (p.times||[]).filter(([time,stop])=>time||stop).forEach(([time,stop],i)=>{
    pages.push({
     kind:'day',
     tag:time+' · 沿途经停',
     title:stop,
     subtitle:p.place+' · '+p.length,
     note:i===0?p.summary:(p.supplier.strength||''),
     stamp:'手记 0'+(i+1),
     image:''
    });
   });
  }
  if(p.supplier.includes||p.supplier.prep)pages.push({
   kind:'note',
   tag:'出发前',
   title:'费用和行前准备',
   subtitle:p.supplier.name,
   note:'费用包含：'+(p.supplier.includes||'待服务方补充')+'。'+((p.supplier.prep||'')?'行前建议：'+p.supplier.prep:''),
   stamp:'行前须知',
   image:''
  });
  return pages;
 }
 function loadImageSafe(src){
  return new Promise(resolve=>{
   if(!src){resolve(null);return}
   const img=new Image();img.crossOrigin='anonymous';
   img.onload=()=>resolve(img);img.onerror=()=>resolve(null);
   img.src=src;
  });
 }
 function wrapCanvasLines(ctx,text,maxW,maxLines){
  const chars=[...String(text||'').trim()],lines=[];let line='';
  for(const ch of chars){
   const next=line+ch;
   if(ctx.measureText(next).width>maxW&&line){
    lines.push(line);line=ch;
    if(lines.length>=maxLines-1)break;
   }else line=next;
  }
  if(line&&lines.length<maxLines){
   if(lines.length===maxLines-1&&chars.length>lines.join('').length+line.length)line=line.slice(0,Math.max(1,line.length-1))+'…';
   lines.push(line);
  }
  return lines;
 }
 async function renderSampleLeafCanvas(spec,index,total){
  const W=720,H=500,cv=document.createElement('canvas');
  cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');
  // Warm laid cotton paper base
  const bg=ctx.createLinearGradient(0,0,W,H);
  bg.addColorStop(0,'#f7f0e0');bg.addColorStop(.55,'#f1e7d2');bg.addColorStop(1,'#e7dabf');
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  // Subtle laid horizontal paper ribs
  ctx.strokeStyle='rgba(128,108,78,0.065)';ctx.lineWidth=1;
  for(let y=8;y<H;y+=7){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
  // Left book spine shadow
  const spine=ctx.createLinearGradient(0,0,34,0);
  spine.addColorStop(0,'rgba(24,33,26,0.18)');spine.addColorStop(1,'rgba(24,33,26,0)');
  ctx.fillStyle=spine;ctx.fillRect(0,0,34,H);
  // Hairline editorial frame
  ctx.strokeStyle='rgba(146,120,82,0.34)';ctx.lineWidth=1.2;
  ctx.strokeRect(20,18,W-40,H-36);

  const img=await loadImageSafe(spec.image);
  // Left/top photo card frame with gentle tape detail
  const px=38,py=40,pw=316,ph=384;
  ctx.save();
  ctx.fillStyle='#ffffff';
  ctx.shadowColor='rgba(26,34,27,0.18)';ctx.shadowBlur=16;ctx.shadowOffsetY=7;
  ctx.fillRect(px,py,pw,ph);
  ctx.restore();
  if(img){
   const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
   const targetW=pw-18,targetH=ph-52;
   const scale=Math.max(targetW/iw,targetH/ih),sw=targetW/scale,sh=targetH/scale;
   const sx=(iw-sw)/2,sy=(ih-sh)/2;
   ctx.drawImage(img,sx,sy,sw,sh,px+9,py+9,targetW,targetH);
  }else{
   ctx.fillStyle='#2a4037';ctx.fillRect(px+9,py+9,pw-18,ph-52);
  }
  // Photo polaroid caption line
  ctx.fillStyle='#6c614c';ctx.font='500 17px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText(String(spec.subtitle||'').slice(0,18),px+14,py+ph-16);
  // Translucent kraft washi tape at photo top-center
  ctx.save();
  ctx.translate(px+pw/2,py+2);ctx.rotate(-0.04);
  ctx.fillStyle='rgba(218,192,146,0.68)';
  ctx.fillRect(-46,-11,92,22);
  ctx.restore();

  // Right editorial copy column
  const rx=384,rw=W-rx-38;
  ctx.fillStyle='#8c623d';ctx.font='600 17px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText(spec.tag||'探路样书',rx,74);
  // Thin gold rule
  ctx.fillStyle='#c4a26c';ctx.fillRect(rx,88,52,2);
  // Heading
  ctx.fillStyle='#1d3028';ctx.font='700 30px "Source Han Serif SC","Songti SC",serif';
  const titleLines=wrapCanvasLines(ctx,spec.title,rw,2);
  titleLines.forEach((line,i)=>ctx.fillText(line,rx,132+i*40));
  // Body note
  const noteTop=132+titleLines.length*40+18;
  ctx.fillStyle='#465040';ctx.font='400 20px "Source Han Serif SC","Songti SC",serif';
  const noteLines=wrapCanvasLines(ctx,spec.note,rw,6);
  noteLines.forEach((line,i)=>ctx.fillText(line,rx,noteTop+i*32));

  // Sculpted crimson stamp seal at bottom-right
  const sxSeal=W-126,sySeal=H-98;
  ctx.save();
  ctx.translate(sxSeal,sySeal);ctx.rotate(-0.08);
  ctx.strokeStyle='#9b3328';ctx.lineWidth=2.2;
  ctx.strokeRect(0,0,82,36);
  ctx.strokeStyle='rgba(155,51,40,0.45)';ctx.lineWidth=1;
  ctx.strokeRect(3,3,76,30);
  ctx.fillStyle='#9b3328';ctx.font='700 16px "Source Han Serif SC","Songti SC",serif';
  ctx.textAlign='center';ctx.fillText(spec.stamp||'探路样书',41,24);
  ctx.restore();

  // Page folio index
  ctx.fillStyle='#83755a';ctx.font='600 16px Georgia,serif';
  ctx.fillText(String(index+1).padStart(2,'0')+' / '+String(total).padStart(2,'0'),rx,H-42);
  return cv;
 }
 function pairedLocalExperts(p){
  const catalog=window.CommerceService?.catalog?.().filter(o=>o&&o.type!=='custom'&&(o.city===p.trip||RoamindUI.cityLabel(o.city)===RoamindUI.cityLabel(p.trip)))||[];
  if(!catalog.length)return [];
  const roleOrder=['transfer','photo','guide','charter','experience','stay'];
  return catalog.slice().sort((a,b)=>{
   const am=a.city===p.trip?0:1,bm=b.city===p.trip?0:1;
   if(am!==bm)return am-bm;
   const ra=roleOrder.indexOf(a.type),rb=roleOrder.indexOf(b.type);
   return (ra<0?99:ra)-(rb<0?99:rb);
  }).slice(0,2);
 }
 function serviceReference(o){return {id:o.id,title:o.title,provider:o.provider||'',place:o.place||'',duration:o.duration||'',includes:typeof o.includes==='string'?o.includes:'',priceHint:Number.isFinite(o.price)?'保存时参考 '+o.price+' 元':'报价待确认'}}
 function routePlan(p){
  const daily=Array.isArray(p.days)?p.days:[],times=(p.times||[]).filter(([time,place])=>time||place);
  const segments=daily.length?daily.map(([name,where,note],i)=>({when:'第'+(i+1)+'天 · '+name,where:where||'',note:note||''})):times.map(([when,where])=>({when,where,note:''}));
  const route={id:p.id,title:p.title,provider:p.supplier?.name||'',place:p.place||'',stops:routeStops(p),segments};
  const days=daily.length?daily.map(([title],i)=>({id:'day-'+(i+1),title:title||''})):[{id:'day-1',title:''}];
  const entries=daily.length?daily.map(([title,place,note],i)=>({id:ItineraryModel.newId(),dayId:days[i].id,kind:'route',refId:p.id,title:title||place||p.title,place:place||'',time:'',note:note||''})):ItineraryModel.fromSource('route',route).map(e=>({...e,dayId:days[0].id}));
  // A multi-day route's undated clock entries stay unscheduled rather than
  // assigning an invented date or moving a meeting time onto a photo stop.
  if(daily.length)for(const [time,place] of times)if(time)entries.push({id:ItineraryModel.newId(),dayId:'',kind:'route',refId:p.id,title:place||p.title,place:place||'',time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)?time:'',note:'原路线提供的时刻，日期待安排'});
  const catalog=window.CommerceService?.catalog?.()||[],services=(p.services||[]).map(v=>typeof v==='string'?catalog.find(o=>o.id===v):v).filter(v=>v?.id&&v.title).map(serviceReference);
  for(const service of services)entries.push(...ItineraryModel.fromSource('service',service));
  return {kind:'plan',title:p.title.slice(0,60),destinations:JourneyBooks.places([p.area||p.place||places[p.trip]||'']),template:p.trip==='snow'?'snow':p.trip==='shaxi'?'town':'lake',routes:[route],services,itinerary:{days,entries}};
 }
 function clonedRoute(c,p,id,back){
  const book=JourneyBooks.get(id);if(!book)return;
  const catalog=window.CommerceService?.catalog?.().filter(o=>o.type!=='custom'&&(o.city===p.trip||RoamindUI.cityLabel(o.city)===RoamindUI.cityLabel(p.trip)))||[];
  const choices=[...new Map([...book.services,...catalog].map(o=>[o.id,o])).values()];
  sheet(c,'T11','已复刻到我的行程','<section class="ct-clone-plan" data-cloned-book="'+clean(id)+'"><h3>'+clean(book.title)+'</h3><p class="ct-clone-summary" data-clone-summary role="status" aria-live="polite"></p><label>出发日期（选填）<input type="date" name="cloneDate" value="'+clean(book.startDate)+'"></label><h4>按需选择或替换关联服务</h4><p>勾选后加入这趟行程，取消勾选即可移除。档期与费用需另行确认。</p><div class="ct-clone-services">'+(choices.length?choices.map(o=>'<label><input type="checkbox" data-clone-service="'+clean(o.id)+'" '+(book.services.some(s=>s.id===o.id)?'checked':'')+'><span><b>'+clean(o.title)+'</b><small>'+clean([o.provider,o.includes].filter(Boolean).join(' · '))+'</small></span></label>').join(''):'<p>当前没有这条路线的关联服务，可稍后在行程安排里添加。</p>')+'</div><button type="button" class="ct-primary" data-clone-open>查看我的行程</button><div data-clone-itinerary></div></section>',h=>{
   function reflect(){const current=JourneyBooks.get(id),schedule=ItineraryModel.read(current);h.querySelector('[data-clone-summary]').textContent=schedule.days.length+' 天 · '+schedule.entries.length+' 项安排 · 已选 '+current.services.length+' 项服务';h.querySelector('[data-clone-itinerary]').innerHTML=JourneyShare.listMarkup(current);}
   for(const box of h.querySelectorAll('[data-clone-service]'))box.onchange=()=>{const offer=choices.find(o=>o.id===box.dataset.cloneService);if(!JourneyBooks.savePlanItem(id,'services',serviceReference(offer),!box.checked)){box.checked=!box.checked;c.toast('服务安排未能保存，请重试');return}reflect()};
   h.querySelector('[name=cloneDate]').onchange=e=>{const current=JourneyBooks.get(id);if(!JourneyBooks.saveItinerary(id,ItineraryModel.read(current),e.target.value)){e.target.value=current.startDate;c.toast('出发日期未能保存，请重试')}reflect()};
   h.querySelector('[data-clone-open]').onclick=async()=>{await c.closeSheet();window.switchTo('memory','itinerary',id)};
   reflect();
  },back,p.title,p.trip);
 }
 function cloneRoute(c,p,back,date){return requireSignedIn(()=>{
  try{const book=JourneyBooks.create({...routePlan(p),startDate:date||''});if(!book)throw Error('未能保存行程副本，请检查本机空间后重试');clonedRoute(c,p,book.id,back)}catch(error){c.toast(error.message||'行程未能复刻，请重试')}
 })}
 function routeBody(c,p,preferredDate){
  const s=p.supplier,slots=departures(p),leading=slots.find(d=>d.date===preferredDate&&seats(p,d)>0)||p.first;
  const published=p.published,meeting=leading?.meetingPoint||'集合安排待旅行社核实',groupSize=minimum(p,leading);
  const departureNote=leading?(published?(leading.manual?'余位由旅行社核实。':'可申请余位 '+seats(p,leading)+' '+countUnit(p)+'。')+(groupSize?' 最低成团人数 '+groupSize+' 人。':''):leading.manual?'余位由旅行社核实。':'本班期余 '+seats(p,leading)+' '+countUnit(p)+(groupSize>1?'，已报 '+joined(p,leading)+' 人，'+groupSize+' 人成团':'')+'。'):'';
  const preparation=published?fact('集合说明',meeting)+fact('班期条件',leading?.conditions||'具体成团与服务条件待旅行社核实')+fact('服务责任',s.responsibility):fact('强度',s.strength)+fact('适合',s.audience)+fact('集合',p.place)+fact('准备',s.prep)+fact('自由活动','沿途停留时间以领队现场安排为准。');
  const priceTerms=published?fact('费用包含',s.includes||'费用包含项目待旅行社核实')+fact('费用不含',s.extra||'另行收费项目待旅行社核实')+fact('退改条款',s.cancellationPolicy||'退改条款待旅行社提供，请在确认前核对'):fact('费用含',s.includes)+fact('自理',s.extra)+fact('食宿',p.days?(s.extra||'食宿安排以旅行社说明为准。'):'当日结束，无住宿安排。')+fact('示例条款',s.name+' 本线路合同约定：'+refundTerms(s));
  const blocks=day=>(p.blocks||[]).filter(b=>Number(b.day||1)===day).map(block=>{
   const key=String(block.image||''),src=/^data:image\/(?:webp|jpeg|png);base64,/i.test(key)?key:c.art[key];
   return '<section class="ct-day-block" data-block-day="'+day+'">'+(block.title?'<h4>'+clean(block.title)+'</h4>':'')+
    (src?'<figure><img loading="lazy" src="'+clean(src)+'" alt="'+clean(block.caption||block.title||'路线影像')+'">'+(block.caption?'<figcaption>'+clean(block.caption)+'</figcaption>':'')+'</figure>':'')+
    (block.text?'<p>'+clean(block.text)+'</p>':'')+'</section>';
  }).join('');
  const itinerary=p.days?.length?'<ol class="ct-days ct-thread">'+p.days.map(([title,stop,description],i)=>'<li><span>第'+(i+1)+'天</span><div><small>'+clean(stop)+'</small><strong>'+clean(title)+'</strong><p>'+clean(description)+'</p>'+blocks(i+1)+'</div></li>').join('')+'</ol>':published?'<p class="ct-muted">每日行程待旅行社补充。</p>':'<ol class="ct-stops ct-thread">'+p.times.map(([time,stop])=>'<li><time>'+clean(time)+'</time><b>'+clean(stop)+'</b></li>').join('')+'</ol>'+blocks(1);
  const section=(title,inner)=>'<details class="ct-fold"><summary>'+title+'</summary>'+inner+'</details>';
  const voice=guideVoiceFor(p),voiceSrc=voice?c.art[voice.audio]||'':'';
  const points=[...new Set([p.place,...(p.days||[]).map(d=>d[1])].filter(Boolean))];
  const declaredTimes=(p.times||[]).filter(([time])=>time).map(([time,stop])=>time+' '+stop).join('；');
  const scoutFacts='<dl class="ct-scout-facts"><div><dt>路线地点</dt><dd>'+clean(points.join(' · ')||'地点待补充')+'</dd></div><div><dt>光线建议</dt><dd>'+clean(voice?.light||'光线时段待补充')+'</dd></div><div><dt>已载时刻</dt><dd>'+clean(declaredTimes||'具体时刻待补充')+'</dd></div><div><dt>样书来源</dt><dd>'+(published?'按已发布路线资料编排':'预置路线示例，非现场踩点证明')+'</dd></div></dl>';
  const sampleCount=sampleFolioSpecs(c,p).length;
  const postcardSaved=Boolean(window.RoamindVault?.list?.().some(card=>card.kind==='tour-promo'&&card.promo?.refId===p.id));
  const capacity=Number.isInteger(leading?.capacity)&&leading.capacity>0?leading.capacity:null;
  const groupRule=(groupSize>1?groupSize+' 人成团，':'')+(capacity?'最多 '+capacity+' '+countUnit(p):'容量待旅行社确认');
  const refundShort=published?(s.cancellationPolicy?'见合同退改条款':'确认前核对退改条款'):('出发前 '+s.policyHours+'h 全额退');
  const contractCard='<section class="ct-contract-card" aria-label="参团须知">'+
   '<header class="ct-contract-head"><div><h4>参团须知</h4></div><span class="ct-contract-seal">'+RoamindUI.sign('contract',16)+(published?'旅行社提供':'示例条款')+'</span></header>'+
   '<div class="ct-contract-grid">'+
   '<div><small>成团人数</small><b>'+clean(groupRule)+'</b></div>'+
   '<div><small>履约机构</small><b>'+clean(s.name)+'</b></div>'+
   '<div><small>购物安排</small><b>'+(published?'以机构合同明细为准':'无购物安排')+'</b></div>'+
   '<div><small>退改条件</small><b>'+clean(refundShort)+'</b></div>'+
   '</div>'+
   '<p class="ct-contract-foot">含：'+clean((s.includes||'费用包含项目待旅行社补充').slice(0,48))+'</p>'+
   '</section>';
  const folioWidget='<section class="ct-folio-box ct-scout-first" data-ct-folio aria-label="探路样书预览">'+
   '<header class="ct-folio-head"><div><h3>探路样书</h3><p class="ct-scout-title">'+clean(p.title)+'</p></div><span class="ct-folio-count" data-folio-count>01 / '+String(sampleCount).padStart(2,'0')+'</span></header>'+scoutFacts+
   '<div class="ct-folio-stage" data-folio-stage><canvas class="ct-folio-canvas" data-folio-canvas width="720" height="500" aria-label="路线探路样书页面"></canvas></div>'+
   '<div class="ct-folio-bar"><button type="button" class="ct-folio-nav" data-folio-dir="-1" disabled>‹ 上一页</button><span class="ct-folio-hint">左右滑动翻页</span><button type="button" class="ct-folio-nav" data-folio-dir="1">下一页 ›</button></div>'+
   (voiceSrc?'<div class="ct-voice-bar" data-ct-voice><button type="button" class="ct-voice-play" data-voice-toggle aria-pressed="false" aria-label="播放环境音"><i aria-hidden="true"></i></button><div class="ct-voice-meta"><div class="ct-voice-top"><strong>样书音频示例</strong><span data-voice-time>原声 · '+clean(voice.duration)+'</span></div><p>'+clean(voice.quote)+'</p><div class="ct-voice-waves" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div></div><audio preload="none" src="'+clean(voiceSrc)+'"></audio></div>':'<p class="ct-scout-missing">尚未提供这条路线的现场环境音。</p>')+
   '<button type="button" class="ct-primary ct-clone" data-route-action="clone">一键复刻到我的行程</button></section>';
  const experts=pairedLocalExperts(p);
  const {cityLabel}=RoamindUI;
  const pairShelf=experts.length?'<section class="ct-pair-experts" aria-label="同城行家"><header><div><h4>同城行家</h4></div></header><div class="ct-pair-list">'+experts.map(o=>'<div class="ct-pair-row"><div class="ct-pair-info"><small>'+clean(cityLabel(o.city))+' · '+clean(o.provider)+'</small><b>'+clean(o.title)+'</b><span>'+RoamindUI.serviceMoneyHtml(o)+'</span></div><div class="ct-pair-btns"><button type="button" data-route-pair-open="'+clean(o.id)+'">看作品</button><button type="button" class="is-gold" data-route-pair-cart="'+clean(o.id)+'">加入清单</button></div></div>').join('')+'</div></section>':'';
  return '<div class="ct-journey">'+folioWidget+'<div class="ct-pass">'+TourPosters.detailPoster(c,p,false)+
   '<section class="ct-booking-panel" aria-label="班期与报价"><div class="ct-buyline"><span><small>最近班期</small><strong class="ct-next-date">'+(leading?[shortDate(leading.date),published?'':p.times[0][0]].filter(Boolean).join(' '):'暂无可订班期')+'</strong></span><span><small>参考单价</small><strong class="ct-fare">'+(RoamindUI.moneyHtml(leading?.unit,'/ '+unit(p),'待核对'))+'</strong></span></div>'+
   '<div class="ct-cta-row"><button type="button" class="ct-primary" data-route-action="book" '+(!leading?'disabled':'')+'>'+icon('calendar')+'<span>'+(unit(p)==='人'?'选班期与人数':'选班期与数量')+'</span></button>'+
   '<button type="button" class="tc-add-detail" data-route-action="cart">加入清单</button></div></section>'+
   '<div class="ct-route-actions" aria-label="路线操作"><button type="button" class="ct-link" data-route-action="quote"><span>报价单</span></button><button type="button" class="ct-link" data-route-action="keep" aria-label="加入行程安排"><span>加入行程</span></button><button type="button" class="ct-link" data-route-action="share" aria-label="分享这条路线"><span>分享</span></button><button type="button" class="ct-link" data-route-action="promo-card" aria-pressed="'+postcardSaved+'" aria-label="旅途影笺'+(postcardSaved?'，已存入珍藏':'，制作旅行明信片')+'"><span>旅途影笺</span></button></div></div>'+
   '<div class="ct-manual"><p class="ct-provider"><b>'+clean(s.name)+' 承办</b><small>第三方旅行社 · '+(published?'已发布':'演示')+'</small></p>'+
   contractCard+
   '<section class="ct-plan"><p>'+clean(p.summary)+'</p><h3>行程安排</h3>'+itinerary+'</section>'+
   (departureNote?'<p class="ct-slotnote">'+clean(departureNote)+'</p>':'')+
   section('行前与活动安排',facts(preparation))+
   section('费用与退改',facts(priceTerms))+
   section('签约、收款与服务责任',facts(fact('销售渠道','游心')+fact('签约主体',s.contract||(published?'待旅行社提供':s.name))+fact('履约机构',s.name)+fact('收款主体',s.payee||(published?'待旅行社提供':s.name))+fact('退款主体',s.refund||(published?'待旅行社提供':s.name))+fact('售后说明',published?'请按已确认合同向签约旅行社申请退改；记录可在“我的订单”查看。':'我的订单 → 退订或联系售后，由游心受理并协同旅行社处理。')))+pairShelf+'</div></div>';
 }
 function quickQuote(c,p,back,preferredDate){
  const slots=departures(p),first=slots.find(d=>d.date===preferredDate&&seats(p,d)>0)||slots.find(d=>seats(p,d)>0)||slots[0];
  const baseUnit=first?.unit??p.yuan;
  const dateOpts=slots.length?slots.map(d=>'<option value="'+clean(d.date)+'" '+(d===first?'selected':'')+'>'+clean(dateRange(d.date,p.days?.length))+' · '+RoamindUI.money(d.unit)+'/'+unit(p)+'</option>').join(''):'<option value="">暂无可选班期</option>';
  const body='<section class="ct-quote-sheet"><div class="ct-quote-card" data-quote-card><header class="ct-contract-head"><div><h4>'+clean(p.title)+'</h4></div><span class="quote-reference">参考报价</span></header>'+
   '<form class="ct-quote-form"><div class="ct-quote-inputs"><label>出发班期<select name="date">'+dateOpts+'</select></label>'+
   '<label>同行人数<div class="ct-quote-party" role="group" aria-label="选择同行人数">'+[1,2,3,4,6].map(n=>'<button type="button" data-qp="'+n+'" aria-pressed="'+(n===2)+'">'+n+' 人</button>').join('')+'</div></label>'+
   '<div class="ct-quote-summary"><div><small>参考单价</small><b data-q-unit>'+RoamindUI.moneyHtml(baseUnit,'/ '+unit(p))+'</b></div><div><small data-q-label>2 人参考合计</small><strong data-q-total>'+RoamindUI.moneyHtml(Number.isFinite(baseUnit)?baseUnit*2:null)+'</strong></div></div>'+
   '<p class="ct-quote-note">履约方：'+clean(p.supplier.name)+' · '+clean(p.supplier.includes||'待服务方补充')+'。最终费用由旅行社确认。</p>'+
   '<div class="ct-quote-actions"><button type="button" class="ct-quote-save-png" data-q-png>保存报价单</button><button type="button" class="ct-link" data-q-book>选择班期</button></div></div><footer class="ct-quote-submit"><button type="button" class="ct-primary" data-q-cart>加入清单</button></footer>'+
   '</form></div></section>';
  sheet(c,'T07','报价单',body,h=>{
   const f=h.querySelector('.ct-quote-form');let people=2;
   function currentUnit(){const s=slots.find(d=>d.date===f.elements.date.value);return s?.unit??baseUnit}
   function paint(){
    const u=currentUnit(),total=Number.isFinite(u)?(unit(p)==='车'?u:u*people):null,per=total===null?null:Math.round(total*100/people)/100;
    h.querySelector('[data-q-unit]').innerHTML=RoamindUI.moneyHtml(u,'/ '+unit(p))+(unit(p)==='车'?' （约 '+RoamindUI.moneyHtml(per,'/ 人')+'）':'');
    h.querySelector('[data-q-label]').textContent=people+' 人参考合计';
    h.querySelector('[data-q-total]').innerHTML=RoamindUI.moneyHtml(total);
    h.querySelectorAll('[data-qp]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.qp)===people)));
   }
   f.elements.date.onchange=paint;
   f.onclick=async e=>{
    const qp=e.target.closest('[data-qp]');
    if(qp){people=Number(qp.dataset.qp);window.RoamindTactile?.tick?.();paint();return}
    if(e.target.closest('[data-q-png]')){
     const btn=e.target.closest('[data-q-png]');if(btn.disabled)return;btn.disabled=true;
     const u=currentUnit(),total=Number.isFinite(u)?(unit(p)==='车'?u:u*people):null,per=total===null?null:Math.round(total*100/people)/100;
     const dVal=f.elements.date.value;
     try{
      window.RoamindTactile?.stamp?.();
      const sig=window.RoamindAccount?.partnerSignature?.(p.supplier.name)||p.supplier.name;
      await window.RoamindShare?.exportQuotePNG?.({
       title:p.title,
       subtitle:sig+' · '+(p.length||'精选路线'),
       seal:'参考报价',
       people,
       total:RoamindUI.money(total),
       perPerson:per===null?'待报价':RoamindUI.money(per)+' / 人',
       dateNote:'意向班期：'+(dVal?dateRange(dVal,p.days?.length):'待旅行社核实'),
       items:[{title:p.title,meta:(dVal?dateRange(dVal,p.days?.length)+' · ':'')+people+' 人 · '+p.supplier.name,price:RoamindUI.money(total)}],
       note:'包含：'+(p.supplier.includes||'待服务方补充')+'。联系人：'+sig+'。最终费用由旅行社确认。'
      });
      c.toast('报价单已生成',undefined,'success');
     }catch(err){if(err?.name!=='AbortError')c.toast(err?.message||'未能生成报价单，请重试',undefined,'warning')}
     finally{if(btn.isConnected)btn.disabled=false}
     return;
    }
    if(e.target.closest('[data-q-cart]')){window.RoamindTactile?.sealStamp?.();window.TravelCart?.addTour(p,{back:()=>quickQuote(c,p,back,f.elements.date.value),preferredPeople:people,preferredDate:f.elements.date.value});return}
    if(e.target.closest('[data-q-book]')){checkout(c,p,back,f.elements.date.value);}
   };
   paint();
  },back,p.title,p.trip);
 }
 function detail(c,initial,back,preferredDate){
  if(!initial){c.toast('这条线路已下架。');return}
  let items=visible();
  if(!items.some(p=>p.id===initial.id))items=[initial];
  items=items.map(decorate);
  let index=items.findIndex(p=>p.id===initial.id);
  const pageAt=i=>items[i],tracks=items.map(p=>'<article class="ct-route-page" data-ct-product="'+clean(p.id)+'" inert></article>').join('');
  const tools=items.length>1?'<nav class="ct-route-steps" aria-label="切换线路"><button type="button" data-route-step="-1" aria-label="上一条线路">‹</button><span aria-live="polite"><b></b> / '+items.length+' 条线路</span><button type="button" data-route-step="1" aria-label="下一条线路">›</button></nav>':'';
  const body=tools+'<div class="ct-route-track" aria-label="可左右滑动的线路详情">'+tracks+'</div>';
  const goBack=back||c.closeSheet;
  sheet(c,'T02','线路详情',body,h=>{
   const track=h.querySelector('.ct-route-track'),pages=[...track.children],nav=h.querySelector('.ct-route-steps');
   const obs=new ResizeObserver(()=>fit());
   let frame=0,cleanups=new Map();
   const actKeys={book:'data-forward',enlarge:'data-to-enlarge',keep:'data-ct-keep'};
   function fit(){const y=pages[index].offsetHeight;if(y&&Math.abs(track.clientHeight-y)>1)track.style.height=y+'px'}
   function mountPageCraft(i){
    const pageEl=pages[i],p=pageAt(i);
    if(!pageEl||cleanups.has(pageEl))return;
    const teardown=[];
    // 1. Mount tactile 《探路样书》 sample flipbook
    const folioBox=pageEl.querySelector('[data-ct-folio]');
    if(folioBox){
     const stage=folioBox.querySelector('[data-folio-stage]');
     const canvas=folioBox.querySelector('[data-folio-canvas]');
     const countEl=folioBox.querySelector('[data-folio-count]');
     const prevBtn=folioBox.querySelector('[data-folio-dir="-1"]');
     const nextBtn=folioBox.querySelector('[data-folio-dir="1"]');
     const specs=sampleFolioSpecs(c,p),cache=new Map();
     let leafIdx=0,disposed=false;
     const getLeaf=async idx=>{
      if(cache.has(idx))return cache.get(idx);
      const rendered=await renderSampleLeafCanvas(specs[idx],idx,specs.length);
      cache.set(idx,rendered);return rendered;
     };
     async function drawCurrent(){
      const leaf=await getLeaf(leafIdx);if(disposed||!canvas.isConnected)return;
      const g=canvas.getContext('2d');g.clearRect(0,0,canvas.width,canvas.height);g.drawImage(leaf,0,0,canvas.width,canvas.height);
      if(countEl)countEl.textContent=String(leafIdx+1).padStart(2,'0')+' / '+String(specs.length).padStart(2,'0');
      if(prevBtn)prevBtn.disabled=leafIdx<=0;
      if(nextBtn)nextBtn.disabled=leafIdx>=specs.length-1;
     }
     drawCurrent();
     // Pre-warm next page for instant zero-lag curl
     if(specs.length>1)getLeaf(1);
     const turner=window.RoamindPageTurn?.attach({
      surface:stage,
      getIndex:()=>leafIdx,
      getCount:()=>specs.length,
      getBounds:()=>canvas.getBoundingClientRect(),
      getSource:idx=>getLeaf(idx),
      getPaperWeight:()=>'heavy',
      onState:({state})=>{if(state==='dragging'||state==='settling')track.style.overflowX='hidden';else if(state==='idle')track.style.overflowX='';},
      onCommit:async next=>{leafIdx=next;await drawCurrent();if(next+1<specs.length)getLeaf(next+1);}
     });
     prevBtn?.addEventListener('click',()=>{if(leafIdx>0)turner?turner.turn(-1):(leafIdx--,drawCurrent())});
     nextBtn?.addEventListener('click',()=>{if(leafIdx<specs.length-1)turner?turner.turn(1):(leafIdx++,drawCurrent())});
     teardown.push(()=>{disposed=true;turner?.destroy?.();track.style.overflowX='';});
    }
    // 2. Wire guide voice player
    const voiceBox=pageEl.querySelector('[data-ct-voice]');
    if(voiceBox){
     const audio=voiceBox.querySelector('audio'),btn=voiceBox.querySelector('[data-voice-toggle]');
     const syncVoice=()=>{
      const playing=audio&&!audio.paused&&!audio.ended;
      voiceBox.classList.toggle('is-playing',Boolean(playing));
      btn?.setAttribute('aria-pressed',String(Boolean(playing)));
      btn?.setAttribute('aria-label',playing?'暂停环境音':'播放环境音');
     };
     audio?.addEventListener('play',()=>{document.querySelectorAll('audio,video').forEach(el=>{if(el!==audio&&!el.paused)el.pause()});syncVoice()});
     audio?.addEventListener('pause',syncVoice);
     audio?.addEventListener('ended',()=>{if(audio)audio.currentTime=0;syncVoice()});
     btn?.addEventListener('click',()=>{
      if(!audio)return;
      if(audio.paused){window.RoamindTactile?.tapePress?.();audio.play().catch(()=>c.toast('音频未能播放，请重试'));}
      else{window.RoamindTactile?.tapeRelease?.();audio.pause();}
     });
     teardown.push(()=>{if(audio&&!audio.paused)audio.pause();});
    }
    cleanups.set(pageEl,()=>teardown.forEach(fn=>fn()));
   }
   function pauseAllAudio(){pages.forEach(el=>el.querySelectorAll('audio').forEach(a=>{if(!a.paused)a.pause()}))}
   function enable(i,enabled){
    const page=pages[i];page.inert=!enabled;page.toggleAttribute('data-ct-current',enabled);
    for(const [action,attr] of Object.entries(actKeys))page.querySelector('[data-route-action="'+action+'"]')?.toggleAttribute(attr,enabled);
   }
   function display(i){
    const last=index,entered=pages[i];enable(last,false);obs.unobserve(pages[last]);if(last!==i)pauseAllAudio();index=i;
    for(const k of [i-1,i,i+1]){
     if(pages[k]&&!pages[k].firstChild){pages[k].innerHTML=routeBody(c,pageAt(k),pageAt(k).id===initial.id?preferredDate:undefined);mountPageCraft(k);}
    }
    enable(i,true);obs.observe(entered);
    if(last!==i){
     if(pages[last].contains(document.activeElement))nav?.querySelector('[data-route-step]:not(:disabled)')?.focus({preventScroll:true});
     h.scrollTop=0;
    }
    const p=pageAt(i);h.firstElementChild.dataset.reviewSubject=p.title;h.firstElementChild.dataset.reviewTrip=p.trip;markSelection(c,p.id);
    if(nav){nav.querySelector('b').textContent=i+1;nav.firstChild.disabled=i===0;nav.lastChild.disabled=i===items.length-1}
    fit();
   }
   function locationIndex(){return Math.min(items.length-1,Math.max(0,Math.round(track.scrollLeft/Math.max(1,track.clientWidth))))}
   function scrollTo(i,smooth){
    if(i<0||i>=items.length)return;
    track.scrollTo({left:pages[i].offsetLeft-pages[0].offsetLeft,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
   }
   display(index);scrollTo(index,false);
   track.onscroll=()=>{if(frame||!track.isConnected||!track.clientWidth)return;frame=requestAnimationFrame(()=>{frame=0;if(!track.isConnected||!track.clientWidth)return;const next=locationIndex();if(next!==index)display(next)})};
   if(nav)nav.onclick=e=>{const b=e.target.closest('[data-route-step]');if(b)scrollTo(index+Number(b.dataset.routeStep),true)};
   h.firstElementChild.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)&&!e.target.matches('select,textarea,input')){e.preventDefault();scrollTo(index+(e.key==='ArrowLeft'?-1:1),true)}};
   track.onclick=e=>{
    const pairOpen=e.target.closest('[data-route-pair-open]');
    const pairCart=e.target.closest('[data-route-pair-cart]');
    if((pairOpen||pairCart)&&e.target.closest('.ct-route-page')===pages[index]){
     const p=pageAt(index),date=p.id===initial.id?preferredDate:undefined,oldScroll=h.scrollTop;
     const restore=()=>{detail(c,product(p.id),back,date);h.scrollTop=oldScroll};
     if(pairOpen){window.CommerceService?.openItem?.(pairOpen.dataset.routePairOpen,restore);return}
     const offer=window.CommerceService?.catalog?.().find(x=>x.id===pairCart.dataset.routePairCart);
     if(offer)window.TravelCart?.addService?.(offer,{back:restore});
     return;
    }
    const action=e.target.closest('[data-route-action]');if(!action||action.closest('.ct-route-page')!==pages[index])return;
    const p=pageAt(index),date=p.id===initial.id?preferredDate:undefined,oldScroll=h.scrollTop;
    const restore=()=>{detail(c,product(p.id),back,date);h.scrollTop=oldScroll};
    if(action.dataset.routeAction==='share')return RoamindShare.open({kind:'tour',id:p.id,back:restore});
    if(action.dataset.routeAction==='promo-card')return window.RoamindVault?.openForTour?.(p,{back:restore});
    if(action.dataset.routeAction==='quote')return quickQuote(c,p,restore,date);
    if(action.dataset.routeAction==='clone')return cloneRoute(c,p,restore,date);
    if(action.dataset.routeAction==='cart')return window.TravelCart?.addTour(p,{back:restore});
    if(action.dataset.routeAction==='book')return checkout(c,p,back,date);
    if(action.dataset.routeAction==='enlarge'){
     const returnTo=()=>{restore();h.querySelector('[data-to-enlarge]')?.focus({preventScroll:true})};
     sheet(c,'T10','完整海报',TourPosters.proof(c,p),null,returnTo,p.title,p.trip,{kind:'route-poster',beforeClose:()=>{returnTo();return false}});
     refreshLayer={id:p.id,reopen:()=>detail(c,product(p.id),back,date)};return;
    }
    if(action.dataset.routeAction==='keep'){
     const segments=p.days?p.days.map(([name,where,note],i)=>({when:'第'+(i+1)+'天 · '+name,where,note})):p.times.map(([when,where])=>({when,where,note:''}));
     JourneyShare.picker({id:p.id,title:p.title,provider:p.supplier.name,place:p.place,stops:routeStops(p),segments},restore);
    }
   };
   stopTracking=()=>{track.onscroll=null;obs.disconnect();cancelAnimationFrame(frame);cleanups.forEach(fn=>fn());cleanups.clear();};
   refreshLayer={get id(){return pageAt(index).id},reopen:()=>detail(c,product(pageAt(index).id),back)};
  },goBack,initial.title,initial.trip,{onDispose:()=>{stopTracking?.();stopTracking=null;refreshLayer=null},onClose:()=>{
   requestAnimationFrame(()=>{const card=markSelection(c,selectedId);if(card){card.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});card.focus({preventScroll:true})}});
  }});
 }
 function persist(c,restore){
  if(c.save()!==false)return true;
  restore();c.toast('本机存储未能写入，请释放空间后重试。');return false;
 }
 function checkout(c,p,back,preferredDate){
  const slots=departures(p),draft=c.store[draftKey][p.id]||{};
  const fits=d=>seats(p,d)>0&&(!choice.people||!d.manual&&seats(p,d)>=choice.people);
  const selectionContext=JSON.stringify([choice.date,choice.people,choice.maxPrice]);
  const sameSelection=draft.selectionContext?draft.selectionContext===selectionContext:!choice.date&&!choice.people&&choice.maxPrice==='';
  const savedDate=sameSelection&&slots.find(d=>d.date===draft.date&&fits(d));
  const start=savedDate||slots.find(d=>d.date===preferredDate&&fits(d))||slots.find(fits)||slots.find(d=>seats(p,d)>0);
  if(!start){c.toast('当前班期已满。');detail(c,p,back);return}
  const fields=slots.map(d=>{
   const left=seats(p,d),groupSize=minimum(p,d),dates=p.published&&d.endDate&&d.endDate!==d.date?shortDate(d.date)+'–'+shortDate(d.endDate):dateRange(d.date,p.days?.length);return '<label class="ct-slot"><input type="radio" name="date" value="'+clean(d.date)+'" '+(d===start?'checked ':'')+(!left?'disabled':'')+'><span><b>'+dates+'</b><small>'+RoamindUI.moneyHtml(d.unit,'/ '+unit(p))+' · '+(d.manual?'名额待核实':left?'余 '+left+' '+countUnit(p):'满团')+'</small>'+(groupSize>1?'<small>'+(p.published?'最低成团 '+groupSize+' 人':'已报 '+joined(p,d)+' / '+groupSize+' 人成团')+'</small>':'')+'</span></label>';
  }).join('');
  const previewOnly=typeof Client!=='undefined'&&!p.published;
  const body='<form class="ct-form mf-application"><div class="mf-fields"><header class="mf-hero">'+photo(c,p)+'<div><small>'+clean(p.supplier.name)+(p.published?' · 已发布线路':' · 示例承接方')+'</small><h3>'+clean(p.title)+'</h3><span data-mf-unit></span></div></header>'+
   '<fieldset><legend>选择出发班期</legend><div class="ct-slots">'+fields+'</div></fieldset>'+
   '<label class="ct-inputline">'+(unit(p)==='人'?'同行人数':'预订数量')+'<select name="count" required></select></label>'+
   (p.published?'<div class="ct-departure-facts" data-departure-facts></div>':'')+
   '<label class="ct-inputstack"><span>给领队的备注 <small>选填</small></span><textarea name="notes" rows="2" maxlength="250" placeholder="例如同行长辈的步行需要">'+clean(draft.notes||'')+'</textarea></label>'+
   '<p class="ct-disclosure">'+(previewOnly?'这是演示路线，可查看行程安排。':p.published?'提交后由旅行社核实余位、成团条件与报价，不会自动确认出行或扣款。':'本机演示，提交不会占用真实名额或扣款。')+'</p></div>'+
   '<footer class="mf-submit mf-priced"><div class="ct-total"><span>'+(p.published?'申请参考金额':'示例金额')+'</span><b data-total></b></div><button class="ct-primary" type="submit" '+(previewOnly?'disabled':'')+'>'+icon('ticket')+'<span>'+(previewOnly?'示例日期，暂不可订':'提交预订申请')+'</span></button>'+feedback+'</footer></form>';
  sheet(c,'T03','班期与预订',body,h=>{
   const f=h.querySelector('form'),selectCount=f.elements.count;
   function current(){return slots.find(d=>d.date===f.elements.date.value)}
   function countOptions(chosen){const max=Math.min(p.published?100:Infinity,seats(p,current()));selectCount.innerHTML=Array.from({length:max},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+' '+countUnit(p)+'</option>').join('');selectCount.value=String(Math.max(1,Math.min(max,Number(chosen)||1)))}
   function update(){const count=Number(selectCount.value),slot=current();h.querySelector('[data-mf-unit]').innerHTML=RoamindUI.moneyHtml(slot.unit,'/ '+unit(p));f.querySelector('[data-total]').innerHTML=RoamindUI.moneyHtml(Number.isFinite(slot.unit)?slot.unit*count:null);const details=f.querySelector('[data-departure-facts]');if(details)details.innerHTML=facts(fact('集合说明',slot.meetingPoint||'待旅行社核实')+fact('班期条件',slot.conditions||'待旅行社核实'));c.store[draftKey][p.id]={date:slot.date,count,notes:f.elements.notes.value,selectionContext};c.save()}
   countOptions(sameSelection?draft.count||choice.people||1:choice.people||1);update();
   f.onchange=e=>{if(e.target.name==='date')countOptions(selectCount.value);update()};f.elements.notes.oninput=update;
   f.onsubmit=e=>{e.preventDefault();const button=f.querySelector('[type=submit]');if(button.disabled)return;
    const d=current(),count=Number(selectCount.value);if(!d||!Number.isInteger(count)||count<1||count>seats(p,d)){f.querySelector('.ct-feedback').textContent='请按可用余位重新选择人数。';return}
    const fresh=product(p.id),slot=fresh&&departures(fresh).find(item=>item.date===d.date);
    if(!fresh||!slot||slot.unit!==d.unit||unit(fresh)!==unit(p)||seats(fresh,slot)<count){c.toast('线路或班期已更新，请重新核对。');if(fresh)detail(c,fresh,back);else c.closeSheet();return}
    button.disabled=true;
    const id=globalThis.crypto?.randomUUID?.()||String(Date.now())+Math.random().toString(36).slice(2);
    const order={id,number:'YX'+id.replaceAll('-','').slice(0,9).toUpperCase(),productId:p.id,title:p.title,trip:p.trip,date:d.date,days:p.days?.length||1,unit:d.unit,count,total:d.unit*count,capacity:d.capacity,
     supplier:p.supplier.name,priceUnit:unit(p),contract:p.supplier.contract||p.supplier.name,payee:p.supplier.payee||p.supplier.name,refunder:p.supplier.refund||p.supplier.name,place:p.place,time:p.times[0][0],minimum:minimum(p),alreadyJoined:d.joined||0,policyHours:p.supplier.policyHours,lateRate:p.supplier.lateRate,notes:f.elements.notes.value.trim(),status:'submitted',paid:0,refunded:0,created:new Date().toISOString()};
    const before=c.store[draftKey][p.id];c.store[orderKey].unshift(order);delete c.store[draftKey][p.id];
    if(!persist(c,()=>{c.store[orderKey].splice(c.store[orderKey].indexOf(order),1);c.store[draftKey][p.id]=before})){button.disabled=false;return}
    render(c);orderDetail(c,order,null,true);
   };
  },()=>detail(c,p,back,preferredDate),p.title,p.trip);
  refreshLayer={id:p.id,reopen:()=>checkout(c,product(p.id),back)};
 }
 function myOrders(c){c.closeSheet();if(c.tab==='mine')c.refresh();else c.setTab('mine')}
 function historicalOrder(c,o,back){
  const price=value=>typeof value==='number'&&Number.isFinite(value)?RoamindUI.money(value):'';
  const body='<div class="ct-history-heading"><small>本机历史记录 · 只读保留</small><h3>'+clean(o.title||'历史线路记录')+'</h3></div>'+facts(
   fact('原记录状态',o.legacy?'历史报名记录':stages[o.status]||'本机已保存')+fact('记录编号',o.number||o.id)+fact('班期',o.date?dateRange(o.date,o.days||1):'')+fact('人数',o.count?o.count+' 人':'')+fact('集合地点',o.place)+fact('时刻',o.time)+fact('原记录承办方',o.supplier)+fact('原记录金额',price(o.total))+fact('备注',o.notes)
  )+'<p class="ct-disclosure">原记录内容保留在本机。如需继续办理，请重新联系承办方核对。</p>';
  sheet(c,'T06','历史线路记录',body,null,back||c.closeSheet,o.title,o.trip);
 }
 function showMine(c,a){
  const orders=saved().filter(o=>(a.secondaryId==='all'||o.trip===a.secondaryId)&&(a.railId==='all'||orderGroup(o)===a.railId));
  c.host.innerHTML='<section class="ct-market">'+mainTitle(typeof Client!=='undefined'?'本机历史线路记录':'跟团订单','<span class="ct-muted">'+orders.length+' 笔</span>')+
   (orders.length?orders.map((o,i)=>'<button type="button" class="ct-booked" data-saved="'+i+'"><small>'+clean(shortDate(o.date))+' · '+clean(places[o.trip]||'目的地')+'</small><strong>'+clean(o.title)+'</strong><span>'+clean(o.legacy?'历史报名 · 仅登记':o.aftercare?.status==='open'?'售后已受理':stages[o.status])+'</span></button>').join(''):
    '<div class="ct-empty"><h2>暂无跟团订单</h2><p>选好线路和班期后，可在这里查合同、出行凭证和售后进度。</p>'+action('browse','浏览线路',true)+'</div>')+'</section>';
  c.host.firstChild.onclick=e=>{if(e.target.closest('[data-tour-action=browse]'))return c.setTab('browse');const b=e.target.closest('[data-saved]');if(b)orderDetail(c,orders[Number(b.dataset.saved)])};
  c.markScreen('T05','跟团订单');
 }
 function transition(c,o,from,patch){
  const source=listOrders().find(x=>x.id===o.id);if(!source||source.status!==from){c.toast('订单状态已更新，请重新查看。');return false}
  const snapshot={...source};Object.assign(source,patch);
  return persist(c,()=>{Object.keys(source).forEach(k=>delete source[k]);Object.assign(source,snapshot)});
 }
 function testEvent(label,actionHTML){return '<details class="ct-sandbox"><summary>'+label+' · 演示控制</summary>'+actionHTML+'</details>'}
 function statusCopy(o){
  const s=o.supplier;
  return {submitted:'预订申请已提交，等待'+s+' 核对班期和价格。',
   awaiting_contract:s+' 已确认名额与总价，请阅读本单合同摘要。',
   awaiting_payment:'合同已确认。演示支付后可查看本单出行凭证。',
   confirmed:'已完成演示支付，请按下方集合时间和地点赴约。',
   travelling:'旅行社已在本机演示核销，若行程有变可从此单联系售后。',
   completed:'本单行程已结束，合同与金额仍可在这里查阅。',
   cancelling:'游心已记录退订请求，等待旅行社核算及退款回执。',
   refunded:'演示退款记录已保存，可在本单核对金额。',
   cancelled:'本次预订已取消。',declined:'本次申请未获旅行社承接，可返回重新选择团期。',expired:'本次保留已结束，请重新查看可用班期和最新报价。'}[o.status];
 }
 function orderDetail(c,o,back,receipt=false){
  if(!o)return;
  if(o.legacy){
   sheet(c,'T06',o.title,'<p class="ct-productname">历史报名登记</p>'+facts(fact('登记班期',shortDate(o.date))+fact('人数',o.count+' 人')+fact('集合地点',o.place||'待补充')+fact('登记金额',o.total!=null?RoamindUI.money(o.total):'未记录'))+'<p class="ct-disclosure">上版只记录了报名信息，未记录合同或支付流水。</p>',null,back||c.closeSheet,o.title+' · '+o.id,o.trip);return;
  }
  if(outdated(o))transition(c,o,o.status,{status:'expired'});
  const state=o.status,close=back||c.closeSheet,refresh=()=>{render(c);orderDetail(c,o,back)};
  const go=(from,patch)=>{if(transition(c,o,from,patch))refresh()};
  let controls='';
  if(state==='submitted')controls=testEvent('旅行社回执',action('confirm','模拟旅行社确认余位与价格',true)+action('decline','模拟旅行社未承接'));
  if(state==='awaiting_contract')controls='<div class="ct-contract"><h3>本单合同摘要</h3><p>由'+clean(o.supplier)+'承接《'+clean(o.title)+'》。按申请时确认的班期、人数、价格及以下退订条款履行。</p>'+
   '<label><input name="terms" type="checkbox">我已核对合同主体、费用和退订条款</label>'+action('sign','接受示例合同',true)+'</div>';
  if(state==='awaiting_payment')controls='<div class="ct-pay">'+action('pay','演示支付 '+RoamindUI.money(o.total),true)+'<small>本机模拟收款，实际扣款为零。</small></div>';
  if(state==='confirmed'||state==='travelling')controls='<div class="ct-voucher"><small>出行凭证 · 仅供演示</small><b>'+clean(o.number)+'</b><span>'+clean(shortDate(o.date)+' '+o.time+' · '+o.place)+'</span></div>'+
    testEvent('履约回执',state==='confirmed'?action('depart','模拟旅行社核销出发',true):action('complete','模拟旅行社确认行程结束',true));
  if(state==='cancelling')controls=testEvent('退款回执',action('refund','模拟旅行社退款到账',true));
  if(o.aftercare?.status==='open')controls+=testEvent('售后答复',action('reply','查看模拟处理回执',true));
  const cancel=['submitted','awaiting_contract','awaiting_payment','confirmed'].includes(state);
  const rule='本单由'+o.supplier+'提供的示例合同条款：'+refundTerms(o);
  const body='<div class="ct-status"><small>精选路线 · 本机演示单</small><h3>'+stages[state]+'</h3><p>'+clean(statusCopy(o))+'</p></div><p class="ct-productname">'+clean(o.title)+'</p>'+
   facts(fact('日期 / 数量',dateRange(o.date,o.days)+' · '+o.count+' '+countUnit(o))+fact('单价 / 总额',RoamindUI.money(o.unit)+' / '+unit(o)+'　合计 '+RoamindUI.money(o.total))+fact('履约旅行社',o.supplier)+
    (o.formedCount?fact('成团回执','演示班期已报 '+o.formedCount+' 人，达到 '+o.minimum+' 人成团条件。'):'')+
    (o.expiresAt&&['awaiting_contract','awaiting_payment'].includes(state)?fact('报价保留至',new Date(o.expiresAt).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})): '')+
    (o.paid?fact('演示已付',RoamindUI.money(o.paid)):'')+(o.refunded?fact('演示已退',RoamindUI.money(o.refunded)):'')+(state==='cancelling'?fact('拟退金额',RoamindUI.money(o.refundQuote)):'')+(o.cancelReason?fact('退订原因',o.cancelReason):'')+(o.notes?fact('预订备注',o.notes):''))+
   '<details class="ct-fold mf-order-meta" '+(state==='awaiting_contract'?'open':'')+'><summary>合同主体、订单编号与退订条款</summary>'+facts(fact('签约主体',o.contract||o.supplier)+fact('收款主体',o.payee||o.supplier)+fact('退款主体',o.refunder||o.supplier))+'<p>'+clean(o.number)+'<br>'+clean(rule)+'</p></details>'+controls+feedback+
   (o.aftercare?'<div class="ct-care"><small>售后记录 · '+(o.aftercare.status==='replied'?'已有示例回复':'本机已受理')+'</small><p>'+clean(o.aftercare.reason)+'</p>'+(o.aftercare.reply?'<p>'+clean(o.aftercare.reply)+'</p>':'')+'</div>':'')+
   '<div class="ct-orderlinks">'+(cancel?action('cancel',o.paid?'申请退订':'取消申请'):'')+(!o.aftercare&&['confirmed','travelling','completed','refunded','cancelling'].includes(state)?action('care','联系售后'):'')+
   '<button type="button" data-mine class="ct-link">查看我的订单 ›</button></div>';
  sheet(c,receipt?'T04':'T06',receipt?'已提交预订':o.title,body,h=>{
   const feedback=h.querySelector('.ct-feedback');h.querySelector('[data-mine]').onclick=()=>myOrders(c);
   h.querySelector('.ct-sheet').onclick=e=>{
    const b=e.target.closest('[data-tour-action]');if(!b)return;
    const name=b.dataset.tourAction;
    if(outdated(o)){go(state,{status:'expired'});return}
    if(name==='confirm'){
     const p=product(o.productId),d=p&&(departures(p).find(span=>span.date===o.date)||{date:o.date,capacity:o.capacity,joined:o.alreadyJoined||0});
     if(!d||seats(p,d)<o.count){feedback.textContent='本期余位不足，旅行社暂无法承接这次申请。';return}
     go('submitted',{status:'awaiting_contract',expiresAt:Math.min(startTime(o),Date.now()+86400000)});
    }else if(name==='decline')go('submitted',{status:'declined'});
    else if(name==='sign'){if(!h.querySelector('[name=terms]').checked){feedback.textContent='请先核对并勾选示例合同。';return}go('awaiting_contract',{status:'awaiting_payment',signedAt:new Date().toISOString()})}
    else if(name==='pay'){
     const group=joined({id:o.productId},{joined:o.alreadyJoined||0,date:o.date})+o.count;
     if(group<o.minimum){feedback.textContent='本班期尚未达到合同约定的成团人数，请等待旅行社复核后再支付。';return}
     go('awaiting_payment',{status:'confirmed',paid:o.total,formedCount:o.minimum>1?group:null});
    }
    else if(name==='depart')go('confirmed',{status:'travelling'});
    else if(name==='complete')go('travelling',{status:'completed'});
    else if(name==='refund')go('cancelling',{status:o.refundQuote>0?'refunded':'cancelled',refunded:o.refundQuote});
    else if(name==='reply'&&o.aftercare?.status==='open')go(state,{aftercare:{...o.aftercare,status:'replied',reply:'模拟答复：旅行社已收到说明；如需变更费用，须由旅行社另行提供书面核算。'}});
    else if(name==='cancel'||name==='care')aftercare(c,o,name,back);
   };
  },close,o.title+' · '+o.id,o.trip);
 }
 function aftercare(c,o,kind,back){
  const cancel=kind==='cancel',state=o.status;
  const when=new Date(o.date+'T'+o.time+':00+08:00').getTime(),due=when-Date.now();
  const manual=cancel&&o.paid&&due<0;
  const rate=due>=o.policyHours*3600000?1:o.lateRate;
  const quote=cancel&&o.paid?Math.round(o.paid*rate*100)/100:0;
  const desc=manual?'出发时间已过，需由旅行社人工核算。':cancel?(o.paid?'按本单示例条款，预计退还 '+RoamindUI.money(quote)+'，最终以旅行社回执为准。':'本单尚无付款记录，取消后释放已确认的余位。'):'可在游心留下情况说明，由游心协同该旅行社处理。';
  const body='<p class="ct-productname">'+clean(o.title)+'</p><p>'+clean(desc)+'</p>'+facts(fact('服务方',o.supplier)+fact('受理入口','游心线路订单'))+
   '<form class="ct-form"><label class="ct-inputstack">'+(cancel?'退订原因':'遇到的问题')+'<textarea required maxlength="300" rows="3" name="reason" placeholder="请写明需要协助的情况"></textarea></label><p class="ct-disclosure">这条记录只保存在本机。</p><button type="submit" class="ct-primary">'+(cancel?'确认提交退订':'提交售后记录')+'</button>'+feedback+'</form>';
  sheet(c,'T08',cancel?'退订与退款':'订单售后',body,h=>{const f=h.querySelector('form');f.onsubmit=e=>{
   e.preventDefault();const reason=f.elements.reason.value.trim();if(!reason){f.querySelector('.ct-feedback').textContent='请填写原因。';return}
   const patch=cancel&&!manual?{status:o.paid?'cancelling':'cancelled',refundQuote:quote,cancelReason:reason}:{aftercare:{status:'open',reason,created:new Date().toISOString()}};
   if(transition(c,o,state,patch)){render(c);orderDetail(c,o,back)}
  }},()=>orderDetail(c,o,back),o.title+' · '+o.id,o.trip);
 }
 function search(query){
  if(!ctx)return [];
  const tokens=String(query||'').toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches=items=>tokens.every(t=>items.some(v=>String(v||'').toLowerCase().includes(t)));
  const catalogue=products().filter(p=>matches([p.title,p.summary,p.place,p.area,p.kind,p.length,p.supplier.name,p.supplier.includes,places[p.trip],'跟团线路',...(p.days||[]).flat(),...p.times.flat()])).map(p=>({title:p.title,subtitle:p.supplier.name+' · '+p.length,open:back=>detail(ctx,p,back)}));
  const orders=saved().filter(o=>matches([o.title,o.supplier,o.number,places[o.trip],o.date,shortDate(o.date),o.place,o.notes,o.legacy?'历史报名':stages[o.status],'跟团订单',o.aftercare?'售后':''])).map(o=>({title:o.title,subtitle:(o.legacy?'历史报名':stages[o.status])+' · '+shortDate(o.date),open:back=>orderDetail(ctx,o,back)}));
  return [...catalogue,...orders];
 }
 function openItem(id,back){
  const p=product(id);if(!p)return false;
  const c={...taskOptions(main),area:'tour',tab:'browse',setTab:t=>switchTo('tour',t,'all')};ctx=c;detail(c,p,back);return true;
 }
 window.addEventListener('roamind:tour-catalog',()=>{
  if(!ctx||!document.querySelector('[data-area=tour][aria-current=true]'))return;
  const panel=document.querySelector('#ltDialog'),layer=refreshLayer,screen=document.body.dataset.screen;
  if(!panel.open){ctx.refresh();return}
  if(layer&&['T02','T03','T10'].includes(screen)){
   ctx.refresh();
   if(product(layer.id))layer.reopen();
   else{sheet(ctx,'T02','线路已下架','<p>这条线路已停止销售。</p>',null,ctx.closeSheet);ctx.closeSheet()}
  }else panel.addEventListener('close',()=>{if(document.querySelector('[data-area=tour][aria-current=true]'))ctx.refresh()},{once:true});
 });
 const baseDepartures=id=>{const p=baseProducts().find(item=>item.id===id);return p?departures(p):[]};
 return {cartProduct(id){const p=product(id);return p?{...p,priceUnit:unit(p),departures:departures(p).map(d=>({...d,remaining:seats(p,d)}))}:null},baseProducts,baseDepartures,axes,select,render,search,openItem,openPlaceFilter:()=>PlacePicker.openCommercial(),placeLabel,destinationIds:()=>products().map(p=>p.trip||p.area).filter(Boolean),resetBrowse(){Object.assign(filter,{primary:'all',secondary:'all',rail:'all',minePlace:'all',mineGroup:'all'})}};
})();


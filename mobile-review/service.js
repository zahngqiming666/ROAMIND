/* Mobile review projection of the original seven supply types and four request paths. */
window.CommerceService=(()=>{
 const groups=[
  ['stay','住宿','酒店民宿','svc-room'],['transport','交通','接送与包车','svc-car'],
  ['photo','影像','旅拍与妆造','svc-makeup'],['experience','体验','景区与体验','svc-indigo'],
  ['guide','向导','当地向导','svc-guide'],['custom','DIY','免费行程 DIY','terrain'],['project','项目','在地项目','street']
 ];
 const cities={dianxi:'喜洲',shaxi:'沙溪',snow:'丽江'};
 const modeNames={single:'预约单项',place:'按地点找',day:'安排一天',full:'规划多日行程'};
 const typeNames={stay:'住宿',photo:'旅拍写真',makeup:'妆发造型',film:'短片跟拍',charter:'包车',transfer:'接送',guide:'向导',experience:'文旅体验',site:'景区服务',custom:'行程 DIY',project:'项目咨询'};
 const projects=[
  ['photo','旅拍写真','自然光人像','svc-portrait'],['makeup','妆发造型','妆面与发饰','svc-hair'],
  ['film','短片跟拍','旅行影像','svc-camera'],['stay','酒店民宿','院落与客房','svc-room'],
  ['transfer','接机接站','单程接送','svc-train'],['charter','包车用车','半日 · 含司机','svc-car'],
  ['guide','当地向导','街巷与村落','svc-guide'],['experience','手作体验','在地工艺','svc-indigo'],
  ['site','景区游览','开放与入园','bluevalley'],['project','场地到访','工作室与接待','street'],
  ['custom','行程 DIY','按天规划','svc-path']
 ];
 const places={
  dianxi:{address:'大理州 · 大理市'},
  shaxi:{address:'大理州 · 剑川县'},
  snow:{address:'丽江市 · 古城区 / 玉龙县'}
 };
 const data=[
  ['shaxi-photo','photo','photo','shaxi','巷口人像散步','沙溪巷口影像室','street','寺登街与古戏台','90 分钟','一起沿街巷取景，拍摄自然光人像。','一组拍摄与 3 张精修电子照片','服装、妆造及额外精修',180,'组',4],
  ['xizhou-inn','stay','stay','dianxi','喜洲院落客房','喜洲院落民宿','svc-room','喜洲古镇','双人房','住进白族院落，从晨间街市步行到稻田。','一间双人客房住宿','餐食、接送与加床',368,'间夜',4],
  ['shaxi-inn','stay','stay','shaxi','古镇东门小院','东门小院接待处','svc-room','古镇东门','庭院双床','在古镇东门留宿，步行可到玉津桥。','庭院双床房一间','餐食、接送与延迟退房',298,'间夜',3],
  ['xizhou-transfer','transport','transfer','dianxi','喜洲接站与送机','滇西用车服务站','svc-train','喜洲与大理交通枢纽','单程','按班次和行李安排专车，可选择接站、接机或返程。','单程车辆、司机与基本行李位','超时等待、临时绕行',160,'车',4],
  ['snow-charter','transport','charter','snow','玉湖村半日包车','玉湖用车服务站','bluevalley','丽江城区 · 玉湖村','4 小时','从城区接人，按约定顺序停靠村口与草甸。','带司机用车 4 小时','门票、餐饮与超时用车',420,'车',6],
  ['shaxi-makeup','photo','makeup','shaxi','古镇妆发与造型','沙溪妆造工作室','street','沙溪古镇工作室','约 60 分钟','先约妆面和发型，也可单独咨询上门服务。','基础妆面与一次发型','服装租赁、饰品押金与上门交通',128,'人',4],
  ['shaxi-film','photo','film','shaxi','古镇午后的旅行短片','沙溪巷口影像室','svc-camera','沙溪古镇 · 寺登街','约 2 小时','和摄像师沿古镇街巷慢走，先看分镜和光线，再确定拍摄方案。','两小时跟拍、一支约 45 秒竖屏短片与一次调整','额外时长、多场地交通与加急剪辑',460,'组',4],
  ['xizhou-photo','photo','photo','dianxi','喜洲院落光影写真','喜洲院落摄影室','svc-photo','喜洲古镇 · 院巷','约 60 分钟','在院落和木门之间，用自然侧光记录旅行人像。','一小时拍摄与 3 张精修照片','服装、妆发及额外精修',220,'组',4],
  ['xizhou-print','experience','experience','dianxi','白族甲马拓印','喜洲手作院','shaxi','喜洲手作院','约 90 分钟','了解甲马纹样和纸张，手工完成一幅拓印。','导师、工具和一份材料','加购材料与邮寄',98,'人',8],
  ['snow-scenic','experience','site','snow','蓝月谷游览咨询','蓝月谷在地咨询台','bluevalley','蓝月谷景区','开放信息核对','按游览日期核对交通、入园要求和可预约体验。','游览动线、入园方式与开放信息答复','门票、景交车票和任何代收费用',0,'次',6],
  ['shaxi-guide','guide','guide','shaxi','屋檐与木窗导览','沙溪巷口影像室','tourphoto','沙溪古镇','90 分钟','跟当地向导辨认古镇街巷里的屋脊、门廊和木窗。','一次古镇步行讲解','餐食及另行收费的场馆',180,'组',6],
  ['snow-guide','guide','guide','snow','玉湖村山脚散步','玉湖村在地向导','snowpeak','玉湖村口','半日','按同行人的步行能力，协商一段村落慢走路线。','村内半日步行讲解','交通、装备和高山登攀',240,'组',6],
  ['custom-day','custom','custom','dianxi','为旅程补上一天','游心行程顾问','sunset','滇西','单日安排','保留已经订好的安排，补上当天需要的交通、体验或休息时间。','一份单日动线与衔接方案','方案中每项住宿、用车、体验的实际消费',0,'份',12],
  ['custom-trip','custom','custom','snow','设计整段旅行','游心行程顾问','terrain','丽江及滇西沿线','规划多日行程','按目的地、日期和预算一起编排多日路线，再确认各项服务是否可订。','一份免费行程与分日预算建议','各项在地服务的实际预订及消费',0,'份',12],
  ['shaxi-project','project','project','shaxi','沙溪巷口影像室','沙溪巷口影像室','street','沙溪古镇 · 寺登街','到访咨询','在这里安排巷口旅拍、建筑观察，或为小组咨询到访时段。','开放时段、到达方式与接待条件答复','场地、拍摄、团体接待费用另议',0,'次',16]
 ];
 const offers=data.map(([id,group,type,city,title,provider,image,place,duration,summary,includes,excludes,price,unit,capacity])=>({id,group,type,city,title,provider,image,place,duration,summary,includes,excludes,price,unit,capacity}));
 const scenes={photo:'svc-portrait',makeup:'svc-hair',film:'svc-camera',transfer:'svc-train',charter:'svc-car',guide:'svc-guide',experience:'svc-indigo',custom:'svc-path'};
 for(const o of offers)if(scenes[o.type]&&!o.image.startsWith('svc-'))o.image=scenes[o.type];
 const itemBy=id=>offers.find(o=>o.id===id);
 const groupBy=id=>groups.find(g=>g[0]===id);
 const inquiryOnly=o=>o.type==='project'||o.type==='site';
 const supplyRole=o=>o.type==='custom'?'游心顾问提供行程建议':inquiryOnly(o)?'项目方提供信息，游心协助咨询':'合作方提供服务，游心协助预约';
 const declared=value=>typeof value==='string'?value.trim():Array.isArray(value)?value.filter(v=>typeof v==='string').join('；'):'';
 const delivery=o=>declared(o.includes)||declared(o.deliverables)||'交付内容待服务方确认';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const money=RoamindUI.money;
 const statuses={new:'咨询中',quoted:'已报价',booked:'已预订 · 待付款',paid:'已支付',active:'履约中',done:'已完成',cancelled:'已取消',after:'售后处理中',refundOffer:'待确认退款方案',refunding:'退款处理中',refunded:'已退款',replied:'已答复'};
 const filters={all:'全部状态',fav:'收藏',plan:'已入计划',new:'咨询中',quoted:'已报价',booked:'待付款',paid:'已支付',active:'履约中',done:'已完成',after:'售后',cancelled:'已取消'};
 const nav={group:'all',mode:'catalog',mineGroup:'all',filter:'all'};
 let ctx=null;
 PlacePicker.subscribe('service',()=>{if(ctx?.tab==='browse'&&ctx.host.querySelector('.svc-index'))ctx.refresh()});
 function state(c){
  return c.store.serviceCommerce??={favorites:[],plans:[],requests:[],drafts:{}};
 }
 function allRecords(c){
  return [...state(c).requests,...(c.store.requests||[]).map(r=>({...r,legacy:true,stage:'new',city:r.trip,group:/接送|用车/.test(r.title)?'transport':/向导/.test(r.title)?'guide':'custom'}))];
 }
 function activeRecords(c){
  const s=state(c);
  const extras=[...s.favorites.map(id=>({key:'fav',id})),...s.plans.map(p=>({key:'plan',id:p.offerId,plan:p}))].filter(v=>itemBy(v.id));
  return [...allRecords(c).map(r=>({key:r.stage==='replied'?'done':['after','refundOffer','refunding','refunded'].includes(r.stage)?'after':r.stage,record:r,group:r.group,title:r.title,sub:statuses[r.stage]||'历史需求'})),
   ...extras.map(v=>({...v,group:itemBy(v.id).group,title:itemBy(v.id).title,sub:v.key==='fav'?'已收藏':('计划 · '+(v.plan.trip?cities[v.plan.trip]||v.plan.trip:'未指定行程'))}))];
 }
 const axis=(id,label)=>({id,label});
 function axes(tab){
  const mine=tab==='mine',groupKey=mine?'mineGroup':'group';
  if(mine&&ctx&&nav.filter!=='all'&&!activeRecords(ctx).some(v=>v.key===nav.filter))nav.filter='all';
  const contents=mine?(ctx?activeRecords(ctx).filter(v=>nav.filter==='all'||v.key===nav.filter):[]):scopedOffers();
  const groupsNow=mine?groups.filter(g=>contents.some(e=>e.group===g[0])):groups.filter(([id])=>['stay','transport','photo','experience','guide'].includes(id));
  if(nav[groupKey]!=='all'&&!groupsNow.some(g=>g[0]===nav[groupKey]))nav[groupKey]='all';
  return {primary:[axis('browse','找行家'),axis('plan','行程 DIY'),axis('mine','我的服务')],primaryId:mine?'mine':nav.mode==='plan'?'plan':'browse',
   secondary:mine?Object.entries(filters).filter(([k])=>k==='all'||ctx&&activeRecords(ctx).some(v=>v.key===k)).map(([k,v])=>axis(k,v)):nav.mode==='plan'?[]:[axis('catalog','选项目'),axis('nearby','附近推荐')],
   secondaryId:mine?nav.filter:nav.mode,secondaryLabel:mine?'办理状态':'查找方式',railId:nav[groupKey],railLabel:mine?'类型':'分类',
   rail:[axis('all','全部'),...groupsNow.map(([id,label])=>axis(id,label))]};
 }
 function select(level,id){
  const tab=ctx?.tab||'browse';
  if(level==='primary'){if(id!=='mine'){nav.mode=id==='plan'?'plan':'catalog';nav.group='all'}return id==='mine'?'mine':'browse'}
  if(level==='secondary'){nav[tab==='mine'?'filter':'mode']=id;if(tab!=='mine')nav.group='all'}
  if(level==='rail'){nav[tab==='mine'?'mineGroup':'group']=id;if(tab!=='mine')nav.mode='catalog'}
  return tab;
 }
 function art(c,key){return esc(c.art[key]||c.art.street)}
 const icon=(name,size=18)=>window.RoamindUI?.icon(name,size)||'';
 const btn=(attr,text,style='',symbol='')=>'<button type="button" '+attr+' class="svc-btn '+style+'">'+(symbol?icon(symbol):'')+'<span>'+esc(text)+'</span></button>';
 const act=(key,text,style)=>btn('data-svc-action="'+key+'"',text,style,({inquire:'message',plan:'calendar',fav:'book',share:'up',remove:'close',mine:'tasks',browse:'compass'})[key]||'');
 const facts=rows=>'<dl class="svc-facts">'+rows.filter(r=>r[1]!==null&&r[1]!==undefined&&r[1]!=='').map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+RoamindUI.moneyTextHtml(v)+'</dd></div>').join('')+'</dl>';
 function panel(c,id,title,subject,trip,html,onClick,back){
  c.openSheet(title,'<section class="svc-paper" data-svc-screen="'+id+'" data-review-subject="'+esc(subject)+'" data-review-trip="'+esc(trip||'all')+'">'+html+'</section>',host=>onClick?.(host.querySelector('.svc-paper')),back?{back}:undefined);
  c.markScreen(id,title);
 }
 const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 const uid=()=>crypto.randomUUID?.()||String(Date.now())+String(Math.random()).slice(2,7);
 const refPrice=o=>inquiryOnly(o)||o.type==='custom'||!Number.isFinite(o.price)?'按需咨询':money(o.price)+' 起 / '+o.unit;
 const offerImage=(c,o,cls='')=>o.published&&!o.image?'<span class="svc-media-placeholder '+cls+'" aria-label="暂无服务照片">'+icon('compass',28)+'</span>':'<img class="'+cls+'" src="'+art(c,o.image)+'" alt="">';
 function formCover(c,o){
  return '<header class="mf-hero">'+offerImage(c,o)+'<div><small>'+esc(o.provider)+'</small><h3>'+esc(o.title)+'</h3><span>'+RoamindUI.moneyTextHtml(o.type==='custom'?'行程 DIY 功能免费':refPrice(o))+'</span></div></header>';
 }
 function save(c,fn){
  const prior=JSON.stringify(state(c));fn(state(c));
  if(c.save()!==false)return true;
  c.store.serviceCommerce=JSON.parse(prior);c.toast('本机未能保存，请重试');return false;
 }
 function productRow(c,o){
  return '<button data-svc-offer="'+o.id+'" type="button" class="svc-row">'+offerImage(c,o)+'<span><small>'+esc((cities[o.city]||o.city)+' · '+typeNames[o.type])+'</small><b>'+esc(o.title)+'</b><em>'+esc(o.provider+' · '+o.duration)+'</em><span class="svc-delivery">'+esc(delivery(o))+'</span>'+(o.cancellationPolicy?'<small class="svc-delivery-policy">'+esc(o.cancellationPolicy)+'</small>':'')+'</span><strong>'+RoamindUI.moneyTextHtml(refPrice(o))+'</strong></button>';
 }
 const matching=(type,city)=>offers.filter(o=>(!type||o.type===type)&&(!city||o.city===city));
 const scopedOffers=()=>offers.filter(o=>o.type==='custom'||PlacePicker.matchesService(o));
 const projectBy=type=>projects.find(p=>p[0]===type);
 const featuredProjects=['stay','charter','photo','experience'];
 const catalogShelves=[
  ['旅拍与影像',['makeup','film']],
  ['出行与向导',['transfer','guide']],
  ['游览与定制',['site','project','custom']]
 ];
 let swipeDir=0;
 function bindServiceSwipe(root){
  if(!root)return;
  if(swipeDir&&root.animate&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
   const d=swipeDir;swipeDir=0;
   root.animate([{opacity:.76,transform:'translateX('+(d*22)+'px)'},{opacity:1,transform:'none'}],{duration:220,easing:'cubic-bezier(.22,.82,.28,1)'});
  }else swipeDir=0;
  let start=null,swallowUntil=0;
  root.addEventListener('pointerdown',e=>{
   if(!e.isPrimary||(e.button&&e.button!==0))return;
   if(e.target.closest('input,textarea,select,video,audio,.svc-gallery-strip,[data-no-swipe]'))return;
   start={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now()};
  },{passive:true});
  root.addEventListener('pointercancel',()=>{start=null},{passive:true});
  root.addEventListener('pointerup',e=>{
   const s=start;start=null;
   if(!s||s.id!==e.pointerId)return;
   const dx=e.clientX-s.x,dy=e.clientY-s.y;
   if(Math.abs(dx)<46||Math.abs(dx)<Math.abs(dy)*1.35)return;
   const dir=dx<0?1:-1;
   const tabs=document.getElementById('ltTabs');if(!tabs)return;
   const stepIn=sel=>{
    const btns=Array.from(tabs.querySelectorAll(sel));
    if(btns.length<2)return null;
    const cur=btns.findIndex(b=>b.getAttribute('aria-current')==='true');
    return cur>=0?btns[cur+dir]||null:null;
   };
   const target=stepIn('[data-band="secondary"] button')||stepIn('[data-band="primary"] button');
   if(!target)return;
   swallowUntil=performance.now()+260;
   swipeDir=dir;
   window.RoamindTactile?.dialTick?.();
   target.click();
  },{passive:true});
  root.addEventListener('click',e=>{
   if(performance.now()<swallowUntil){e.preventDefault();e.stopImmediatePropagation()}
  },true);
 }
 function projectTile(c,[type,title,sub,image]){
  return '<button type="button" class="svc-project-entry" data-svc-project="'+type+'"><span class="svc-project-photo"><img src="'+art(c,image)+'" alt=""></span>'+
   '<span class="svc-project-caption"><b>'+esc(title)+'</b><small>'+esc(sub)+'</small></span></button>';
 }
 function projectDirectory(c,list,overview){
  const tiles=items=>items.map(p=>projectTile(c,p)).join('');
  if(!overview){
   return '<section class="svc-project-shelf" aria-label="'+esc(groupBy(nav.group)?.[2]||'在地项目')+'"><div class="svc-project-wall svc-curated" data-svc-featured>'+tiles(list)+'</div></section>';
  }
  const byType=new Map(list.map(p=>[p[0],p]));
  const featured=featuredProjects.map(t=>byType.get(t)).filter(Boolean);
  const used=new Set(featured.map(p=>p[0]));
  const sections=[];
  for(const [heading,types] of catalogShelves){
   const items=types.map(t=>byType.get(t)).filter(p=>p&&!used.has(p[0]));
   if(items.length){items.forEach(p=>used.add(p[0]));sections.push([heading,items])}
  }
  const rest=list.filter(p=>!used.has(p[0]));
  if(rest.length)sections.push(['更多在地项目',rest]);
  return (featured.length?'<section class="svc-project-shelf" aria-label="当季精选"><div class="svc-project-wall svc-curated" data-svc-featured>'+tiles(featured)+'</div></section>':'')+
   sections.map(([heading,items])=>'<section class="svc-project-shelf svc-other-projects"><h2><span>'+esc(heading)+'</span><em>'+items.length+' 项</em></h2><div class="svc-project-wall">'+tiles(items)+'</div></section>').join('');
 }
 function localOffer(c,o){
  const picture=o.image;
  return '<button type="button" data-svc-offer="'+o.id+'" class="svc-local-offer">'+
   offerImage(c,o,'svc-offer-cover')+'<span class="svc-local-copy"><small>'+esc(o.provider)+'</small><b>'+esc(o.title)+'</b>'+
   '<strong class="svc-delivery">'+esc(delivery(o))+'</strong>'+(o.cancellationPolicy?'<small class="svc-delivery-policy">'+esc(o.cancellationPolicy)+'</small>':'')+'<span class="svc-local-spec"><span>'+esc(o.duration)+'</span><strong>'+RoamindUI.moneyTextHtml(refPrice(o))+'</strong></span></span></button>';
 }
 function benefits(c,o=null,back){
  const sections=[
   ['服务方与资质',o?[[o.published?'服务方':'示例服务方',o.provider],['资质资料',declared(o.qualifications)||'尚未展示资质文件，请在确认前核对服务方主体及适用许可。']]:[['资质资料','各项服务的主体与资质资料分别核对，请从具体服务查看已提供的信息。']]],
   ['合同与退改',o?[['交付内容',delivery(o)],['另计项目',declared(o.excludes)||'待服务方列明'],['合同细则',declared(o.contractTerms)||'尚未提供具体合同细则，签约前核对报价、档期和履约范围。'],['取消与改期',declared(o.cancellationPolicy)||'尚未提供退改标准，以本项服务确认的条款为准。']]:[['合同细则','交付、费用、档期及退改以具体服务的报价和合同为准，不同服务不共用一套承诺。']]],
   ['免责声明与适用范围',o?[['适合人群',o.audience],['适用说明',declared(o.disclaimer)||'服务方尚未提供专项免责声明；活动适用条件与责任范围需在确认前核对。']]:[['责任与适用条件','服务方负责约定范围内的履约，具体适用条件与免责说明见该项服务资料。']]]
  ];
  panel(c,'S22','服务说明',o?.title||'在地行家',o?.city||'all','<div class="svc-benefits">'+(o?'<p>'+esc(o.title)+'</p>':'')+sections.map(([title,rows])=>'<details class="svc-terms-fold"><summary>'+esc(title)+'</summary>'+facts(rows)+'</details>').join('')+'</div>',null,back);
 }
 function home(c){
  if(nav.mode==='nearby'){nearbyHome(c);return}
  const planning=nav.mode==='plan',overview=nav.group==='all',title=planning?'行程 DIY':overview?'在地行家':groupBy(nav.group)?.[2]||'在地行家';
  const list=projects.filter(([type])=>(overview||offers.some(o=>o.group===nav.group&&o.type===type))&&(type==='custom'||scopedOffers().some(o=>o.type===type)));
  const intro='<header class="svc-sign"><h1>'+esc(title)+'</h1>'+
   (overview&&!planning?'<button type="button" data-svc-about>服务说明</button>':'')+'</header>';
  const here=PlacePicker.current('service');
  const locationBar=here?'<div class="svc-filter-summary"><span>目的地 · '+esc(here.name)+'</span><button type="button" data-svc-clear-place>显示全部</button></div>':'';
  const noServices=here&&!offers.some(o=>o.type!=='custom'&&PlacePicker.matchesService(o));
  const catalog=locationBar+(noServices?'<p class="svc-introline">这个位置暂未收录在地服务，可切换顶部位置，或先免费安排一段行程。</p>':'')+projectDirectory(c,list,overview);
  const plan='<p class="svc-introline">行程 DIY 功能免费。已有车票和酒店可以保留；住宿、用车等服务按所选项目另行付费。</p><div class="svc-plans">'+
   [['day','只安排一天','接送、向导和体验安排在一天内','svc-guide'],['full','设计整段旅行','查看每天的路线和预计费用','svc-path']].map(([k,l,s,img])=>'<button type="button" data-svc-mode="'+k+'"><img src="'+art(c,img)+'" alt=""><span><b>'+l+'</b><small>'+s+'</small></span></button>').join('')+'</div>';
  c.host.innerHTML='<section class="svc-index svc-studio">'+intro+(planning?plan:catalog)+'</section>';
  bindServiceSwipe(c.host.firstChild);
  c.host.firstChild.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.hasAttribute('data-svc-about'))benefits(c);
   if(b.hasAttribute('data-svc-clear-place')&&!PlacePicker.clear('service'))c.toast('位置未能保存，请重试');
   if(b.dataset.svcProject){
    const type=b.dataset.svcProject,pref=PlacePicker.current('service');if(type==='custom')return startMode(c,'full');
    const matched=matching(type).filter(o=>PlacePicker.matchesService(o));
    const entry=TravelDiscovery.projectEntry(matched,PlacePicker.sites('service'),Boolean(pref));
    if(entry.offer)detail(c,entry.offer,c.closeSheet,false,0,true);
    else if(entry.city)locationResults(c,type,entry.city,pref?.source);
    else if(matched.length)locationResults(c,type,null,null);
    else destination(c,type);
   }
   if(b.dataset.svcMode)startMode(c,b.dataset.svcMode);
  };
  c.markScreen('S01',title);
 }
 function destination(c,type,forNearby=false,autoLocate=false,selected=null){
  const counts={};
  for(const offer of matching(type))counts[offer.city]=(counts[offer.city]||0)+1;
  PlacePicker.open({scope:'service',mode:'service',project:forNearby?'附近推荐':projectBy(type)[1],counts,value:selected,autoLocate,onPick:(place,source)=>{
   if(!place||forNearby)return;
   {
    const offers=matching(type,place.id);
    if(offers.length===1)detail(c,offers[0],c.closeSheet,false,0,true);
    else locationResults(c,type,place.id,source);
   }
  }});
 }
 function locationResults(c,type,city,source){
  const list=matching(type,city),project=projectBy(type)[1],title=(city?(cities[city]||city):'全部地点')+' · '+project;
  const locationMeta=city?(places[city]?.address||'服务地点')+(source==='geo'?' · 附近匹配':''):'共 '+list.length+' 项 · 可按地点筛选';
  panel(c,'S19',title,project,city||'all','<div class="svc-result"><div class="svc-local-head"><span>'+esc(locationMeta)+'</span>'+btn('data-svc-switch-place',city?'换地点':'按地点筛选')+'</div>'+list.map(o=>localOffer(c,o)).join('')+'</div>',h=>h.onclick=e=>{
   if(e.target.closest('[data-svc-switch-place]'))destination(c,type,false,false,city);
   const b=e.target.closest('[data-svc-offer]');if(b)detail(c,itemBy(b.dataset.svcOffer),()=>locationResults(c,type,city,source));
  },c.closeSheet);
 }
 function nearbyHome(c){
  const pref=PlacePicker.current('service'),city=pref?.id;
  const local=pref?offers.filter(o=>o.type!=='custom'&&PlacePicker.matchesService(o)):[];
  const chosen=pref?.name;
  const welcome='<div class="svc-map-well"><img src="'+art(c,'terrain')+'" alt=""><span class="svc-compass" aria-hidden="true">✥</span></div>';
  const caption=pref?(pref.source==='geo'?'定位所选 · ':'目的地 · ')+pref.name:'';
  c.host.innerHTML='<section class="svc-index svc-studio"><header class="svc-sign"><h1>附近推荐</h1></header>'+
   (chosen?'<p class="svc-introline">'+esc(caption)+'</p>':welcome+'<p class="svc-introline">看看当前位置附近，有哪些行家可以预约。</p>')+
   '<div class="svc-near-actions">'+btn('data-svc-locate',pref?.source==='geo'?'重新定位':'使用当前位置','solid')+btn('data-svc-manual',chosen?'换地点':'手动选地点')+'</div>'+
   (chosen&&!local.length?'<p class="svc-introline">「'+esc(chosen)+'」暂未收录匹配的服务，请更换地点。</p>':'')+
   local.map(o=>productRow(c,o)).join('')+'</section>';
  const root=c.host.firstChild;
  bindServiceSwipe(root);
  root.querySelector('[data-svc-locate]').onclick=()=>destination(c,null,true,true,city);
  root.querySelector('[data-svc-manual]').onclick=()=>destination(c,null,true,false,city);
  root.onclick=e=>{const b=e.target.closest('[data-svc-offer]');if(b)detail(c,itemBy(b.dataset.svcOffer),undefined,true)};
  c.markScreen('S20','附近推荐');
 }
 const atelier={
  portrait:['image','svc-portrait','巷口光影','自然光人像'],
  hair:['image','svc-hair','发饰与盘发','造型细节'],
  makeup:['image','svc-makeup','妆发准备','发饰细节'],
  alley:['image','svc-alley','转角的午后','环境取景'],
  film:['video','svc-atelier','古镇午后','动态分镜样片']
 };
 function galleryItems(o){
  if(o.published)return o.image?[['image',o.image,o.title,'服务目录提供的影像']]:[];
  const works={photo:['portrait','film','alley'],makeup:['hair','makeup','film'],film:['film','alley','portrait']};
  if(works[o.type])return works[o.type].map(k=>atelier[k]);
  if(o.type==='stay')return [['image','svc-room','院落客房','客房示意'],['image','svc-alley','古镇街巷','周边场景示意']];
  if(o.type==='charter')return [['image','svc-car','包车出行','车辆示意'],['image','snowpeak','山麓沿途','沿途场景示意']];
  if(o.type==='transfer')return [['image','svc-car','接送用车','车辆示意'],['image','svc-train','抵达滇西','交通场景示意']];
  return [['image',o.type==='experience'?'svc-alley':o.image,o.title,'场景示意']];
 }
 function gallery(c,o,expanded=false){
  const items=galleryItems(o);
  if(!items.length)return '<section class="svc-gallery svc-gallery-placeholder">'+icon('compass',34)+'<strong>在地服务</strong><span>暂无服务照片</span></section>';
  const pager=items.length>1?'<div class="svc-gallery-nav" aria-label="图片与短片分页"><i aria-live="polite"></i>'+items.map((item,i)=>'<button type="button" data-svc-frame="'+i+'" aria-label="显示第 '+(i+1)+' 项：'+esc(item[2])+'" aria-pressed="'+(i===0)+'"><span></span></button>').join('')+'</div>':'';
  return '<section class="svc-gallery'+(expanded?' is-expanded':'')+'" aria-label="服务影像"><div class="svc-gallery-strip" tabindex="0" aria-label="横向浏览服务影像">'+items.map(([kind,key,title,desc],i)=>{
   const cover=art(c,'svc-alley');
   const media=kind==='video'?'<video data-svc-player playsinline preload="none" poster="'+cover+'" aria-label="'+esc(title+' · '+desc)+'" src="'+art(c,key)+'"></video><button type="button" class="svc-play" data-svc-play aria-label="播放'+esc(title+' · '+desc)+'"><span aria-hidden="true"></span></button>':
    expanded?'<img src="'+art(c,key)+'" alt="'+esc(desc)+'">':'<button type="button" data-svc-expand="'+i+'" aria-label="放大'+esc(title)+'"><img src="'+art(c,key)+'" alt="'+esc(desc)+'"></button>';
   return '<figure data-svc-media="'+kind+'"><div class="svc-media">'+media+'</div><figcaption><span>'+esc(desc)+'</span><b>'+esc(title)+'</b></figcaption></figure>';
  }).join('')+'</div>'+pager+'</section>';
 }
 function wireGallery(h,c,o,back,initial=0,expanded=false,onFrame){
  const strip=h.querySelector('.svc-gallery-strip');if(!strip)return;
  const pages=[...strip.children],buttons=[...h.querySelectorAll('[data-svc-frame]')],counter=h.querySelector('.svc-gallery-nav i');
  let at=0;
  const players=new Map(),lifecycle=new AbortController(),signal=lifecycle.signal;
  for(const page of pages){
   const video=page.querySelector('[data-svc-player]'),button=page.querySelector('[data-svc-play]');if(!video||!button)continue;
   const label=button.getAttribute('aria-label');let revision=0,loading=false;
   const active=()=>h.isConnected&&!document.hidden&&pages[at]===page;
   function paint(){
    button.hidden=video.controls||(!video.paused&&!video.ended&&!loading);button.disabled=loading;
    if(loading)button.setAttribute('aria-busy','true');else button.removeAttribute('aria-busy');
    button.setAttribute('aria-label',loading?'正在载入影像':label);
   }
   function stop(){revision++;loading=false;video.pause();video.controls=false;paint()}
   players.set(page,stop);
   video.addEventListener('play',()=>{if(!active()){stop();return}document.querySelectorAll('video,audio').forEach(other=>{if(other!==video&&!other.paused)other.pause()})},{signal});
   video.addEventListener('playing',()=>{if(!active()){stop();return}loading=false;video.controls=true;paint()},{signal});
   video.addEventListener('pause',()=>{loading=false;paint()},{signal});
   video.addEventListener('ended',stop,{signal});
   video.addEventListener('error',()=>{const requested=loading||video.controls;stop();if(requested&&active())c.toast('这段影像暂时无法播放，点按可重试')},{signal});
   button.onclick=async()=>{
    if(loading||!active())return;
    const request=++revision;loading=true;paint();
    try{await video.play();if(request!==revision||!active()){video.pause();return}loading=false;video.controls=true;paint()}
    catch(error){if(request!==revision)return;stop();if(error.name!=='AbortError'&&active())c.toast('这段影像暂时无法播放，点按可重试')}
   };
   paint();
  }
  if(players.size){
   const stopAll=()=>players.forEach(stop=>stop());
   document.addEventListener('visibilitychange',()=>{if(document.hidden)stopAll()},{signal});
   const removed=new MutationObserver(()=>{if(!h.isConnected){stopAll();lifecycle.abort();removed.disconnect()}});
   removed.observe(h.parentElement,{childList:true});
  }
  function display(){const left=strip.getBoundingClientRect().left;at=pages.reduce((index,el,i)=>Math.abs(el.getBoundingClientRect().left-left)<Math.abs(pages[index].getBoundingClientRect().left-left)?i:index,0);
   if(counter)counter.textContent=(at+1)+' / '+pages.length;
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===at)));
   pages.forEach((el,i)=>{if(i!==at)players.get(el)?.()});
   onFrame?.(at);
  }
  function go(i,smooth=true){const item=pages[Math.max(0,Math.min(i,pages.length-1))];if(item)strip.scrollBy({left:item.getBoundingClientRect().left-strip.getBoundingClientRect().left,behavior:smooth&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'auto'})}
  strip.addEventListener('scroll',display,{passive:true});buttons.forEach((button,i)=>button.onclick=()=>go(i));
  strip.onkeydown=e=>{if(e.target!==strip)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();go(at+(e.key==='ArrowLeft'?-1:1))}};
  if(!expanded)strip.onclick=e=>{const b=e.target.closest('[data-svc-expand]');if(!b)return;
   let selected=Number(b.dataset.svcExpand);
   panel(c,'S21','影像预览',o.title,o.city,gallery(c,o,true),p=>wireGallery(p,c,o,back,selected,true,i=>{selected=i}),()=>back(selected))};
  display();if(initial)requestAnimationFrame(()=>go(initial,false));
 }
 function expertGreeting(o){
  const quotes={
   photo:'“我更喜欢在巷口刚斜下来的自然光里抓拍，不摆拍不催赶，走完刚好能收一整页手账。”',
   makeup:'“出发前先聊好服装和光线，保留你原本的气质，海风吹起时也依然自然舒服。”',
   film:'“不用对着镜头表演，把散步、喝茶和湖风声录下来，剪成一段以后会反复看的小短片。”',
   transfer:'“出站口提前十五分钟等你，行李我来搬，沿途想停下来看云或买杯热茶随时说。”',
   charter:'“比导航更熟哪段湖岸人少、几点光线最柔和，整天节奏都按你们的体力慢慢来。”',
   guide:'“不背枯燥的导游词，我带你从老木门、茶马旧道和院落故事里真正读懂这座古镇。”',
   stay:'“院子安静、被褥晒过高原太阳，傍晚回院里可以一起喝壶热茶聊聊明天的路。”'
  };
  const isLake=o.city==='dianxi'||/喜洲|洱海|大理/.test((o.place||'')+(o.title||''));
  return {
   label:o.provider+' · 行家介绍',
   audio:isLake?'demo-shore':'demo-yunnan-birds',
   duration:'0:09',
   quote:quotes[o.type]||'“可以先告诉我出行日期和人数，我会和你确认具体安排。”'
  };
 }
 function detail(c,o,back,fromPlace=false,mediaIndex=0,fromProject=false){
  if(o.type==='custom')return startMode(c,o.id==='custom-day'?'day':'full');
  const s=state(c),fav=s.favorites.includes(o.id),plan=s.plans.some(x=>x.offerId===o.id&&(!window.planCatalogTarget||(x.bookId||x.trip)===window.planCatalogTarget));
  const price=inquiryOnly(o)?'需询价':o.type==='custom'?'行程 DIY 功能免费':'参考 '+refPrice(o);
  const restore=(index=mediaIndex)=>detail(c,o,back,fromPlace,index,fromProject);
  const stay=o.type==='stay',transport=o.group==='transport';
  const booking=inquiryOnly(o)?'咨询项目':o.type==='custom'?'免费安排行程':stay?'询问房价':transport?'询问车费':'询问档期和报价';
  const changePlace=fromProject&&new Set(matching(o.type).map(row=>row.city)).size>1?act('change-place','换地点'):'';
  const greet=expertGreeting(o),voiceSrc=o.published?'':c.art[greet.audio];
  const verifyCard='<section class="svc-verify-card" aria-label="本项服务交付"><header><div><h4>本项交付</h4></div><span class="svc-verify-seal">'+RoamindUI.sign('dossier',16)+(o.published?'服务方资料':'示例内容')+'</span></header><p class="svc-delivery">'+esc(delivery(o))+'</p>'+(o.cancellationPolicy?'<p class="svc-delivery-policy">退改：'+esc(o.cancellationPolicy)+'</p>':'')+act('notes','服务说明')+'</section>';
  const voiceBar=voiceSrc?'<div class="svc-voice-bar" data-svc-voice><button type="button" class="svc-voice-play" data-svc-voice-btn aria-pressed="false" aria-label="播放环境音"><i aria-hidden="true"></i></button><div class="svc-voice-copy"><div><strong>'+esc(greet.label)+'</strong><span>环境音 · '+esc(greet.duration)+'</span></div><p>'+esc(greet.quote)+'</p></div><audio preload="none" src="'+esc(voiceSrc)+'"></audio></div>':'';
  const routes=window.CommerceTours?.baseProducts?.()||[];
  const pairRoute=routes.find(r=>r.trip===o.city);
  const pairTourHtml=pairRoute?'<section class="svc-pair-tour"><h3>同城路线</h3><div><b>'+esc(pairRoute.title)+'</b><span>'+esc(pairRoute.supplier?.name||'游心合作旅行社')+' · '+esc(pairRoute.length)+' · '+RoamindUI.moneyHtml(pairRoute.yuan,'起')+'</span></div><button type="button" data-svc-pair-tour="'+esc(pairRoute.id)+'">查看路线</button></section>':'';
  const html='<article class="svc-dossier" data-svc-detail="'+esc(o.type)+'" data-svc-id="'+esc(o.id)+'"><div class="svc-pass">'+gallery(c,o)+'<div class="svc-provider"><span>'+(o.published?'服务方':'示例服务方')+'</span><strong>'+esc(o.provider)+'</strong>'+changePlace+'</div></div>'+
   '<section class="svc-booking-panel" aria-label="服务安排与报价"><div class="svc-detail-spec"><div><small>'+esc(stay?'房型':transport?'用车规格':'服务安排')+'</small><strong>'+esc(o.duration)+'</strong></div><div><small>'+esc(stay?'入住地点':transport?'接送范围':'服务地点')+'</small><strong>'+esc(o.place)+'</strong></div></div>'+
   '<div class="svc-price svc-offer-price"><span><strong>'+RoamindUI.moneyTextHtml(price)+'</strong></span></div><div class="svc-cta-row">'+act('inquire',booking,'solid')+'<button type="button" class="tc-add-detail" data-svc-action="cart">加入清单</button></div></section>'+
   verifyCard+voiceBar+
   '<p class="svc-summary">'+esc(o.summary)+'</p><section class="svc-detail-includes"><h3>费用说明</h3>'+facts([['包含',o.includes||(o.published?'由服务方在报价中列明':'')],['另计',o.excludes||(o.published?'另行收费项目需事先核对':'')],['适合人群',o.audience],['退改说明',o.cancellationPolicy]])+'</section>'+
   '<div class="svc-actions">'+act('fav',fav?'已收藏':'收藏')+act('plan',plan?'管理行程安排':'加入行程安排')+act('promo-card','旅行明信片')+act('share','分享服务')+'</div>'+pairTourHtml+'<p class="svc-help">'+esc(supplyRole(o))+(o.published?'。':'。本页为示例，部分图片和短片由 AI 生成。')+'档期和最终费用由服务方确认。</p></article>';
  panel(c,'S02',o.title,o.title,o.city,html,h=>{
   wireGallery(h,c,o,restore,mediaIndex,false,i=>{mediaIndex=i});
   const vBox=h.querySelector('[data-svc-voice]');
   if(vBox){
    const audio=vBox.querySelector('audio'),vBtn=vBox.querySelector('[data-svc-voice-btn]');
    const syncV=()=>{const on=Boolean(audio&&!audio.paused&&!audio.ended);vBox.classList.toggle('is-playing',on);vBtn?.setAttribute('aria-pressed',String(on));vBtn?.setAttribute('aria-label',on?'暂停环境音':'播放环境音');};
    audio?.addEventListener('play',()=>{document.querySelectorAll('audio,video').forEach(el=>{if(el!==audio&&!el.paused)el.pause()});syncV()});
    audio?.addEventListener('pause',syncV);
    audio?.addEventListener('ended',()=>{if(audio)audio.currentTime=0;syncV()});
    vBtn?.addEventListener('click',()=>{
     if(!audio)return;
     if(audio.paused){window.RoamindTactile?.tapePress?.();audio.play().catch(()=>c.toast('音频未能播放，请重试'));}
     else{window.RoamindTactile?.tapeRelease?.();audio.pause();}
    });
    const obs=new MutationObserver(()=>{if(!h.isConnected){if(audio&&!audio.paused)audio.pause();obs.disconnect()}});
    if(h.parentElement)obs.observe(h.parentElement,{childList:true});
   }
   h.onclick=e=>{
    const pairTour=e.target.closest('[data-svc-pair-tour]');
    if(pairTour){window.CommerceTours?.openItem?.(pairTour.dataset.svcPairTour,restore);return}
    const key=e.target.closest('[data-svc-action]')?.dataset.svcAction;
    if(key==='change-place')destination(c,o.type,false,false,o.city);
    if(key==='cart')return window.TravelCart?.addService(o,{back:restore});
    if(key==='notes')return benefits(c,o,restore);
    if(key==='promo-card')return window.RoamindVault?.openForService?.(o,{back:restore});
    if(key==='inquire')requestForm(c,o,o.id==='custom-day'?'day':o.id==='custom-trip'?'full':fromPlace?'place':'single',restore);
    if(key==='plan')planForm(c,o,restore);
    if(key==='share')RoamindShare.open({kind:'service',id:o.id,back:restore});
    if(key==='fav'&&save(c,d=>{d.favorites=fav?d.favorites.filter(id=>id!==o.id):[o.id,...d.favorites]})){restore();if(c.tab==='mine')c.refresh()}
   };
  },back);
 }
 function planForm(c,o,back){
  const s=state(c),preferred=window.planCatalogTarget,prev=s.plans.find(p=>p.offerId===o.id&&(!preferred||(p.bookId||p.trip)===preferred)),trip=preferred||prev?.bookId||prev?.trip||o.city;
  const options=JourneyBooks.list().map(book=>'<option value="'+esc(book.id)+'" '+(trip===book.id?'selected':'')+'>'+esc(book.title)+'</option>').join('');
  panel(c,'S11','加入行程安排',o.title,o.city,formCover(c,o)+'<form class="svc-form"><label>选择行程<select name="trip">'+options+'</select></label><label>关联片刻（选填）<select name="moment"></select></label><p class="svc-help">保存后可在「行程安排」里为服务选择日期和时间。</p><div class="svc-actions"><button class="svc-btn solid" type="submit">保存到行程</button>'+(prev?act('remove','从行程移除'):'')+'</div></form>',h=>{
   const f=h.querySelector('form');
   const moments=()=>{const book=JourneyBooks.get(f.elements.trip.value);f.elements.moment.innerHTML='<option value="">不关联片刻</option>'+c.store.moments.filter(m=>m.bookId===book?.id||book?.pages.some(p=>p.momentId===m.id)||(!m.bookId&&m.trip===book?.id)).map(m=>'<option value="'+esc(m.id)+'" '+(m.id===prev?.moment?'selected':'')+'>'+esc(m.title)+'</option>').join('')};
   moments();f.elements.trip.onchange=moments;
   function write(remove){
    const book=JourneyBooks.get(f.elements.trip.value);if(!book)return;
    const ref={id:o.id,title:o.title,provider:o.provider,place:o.place,duration:o.duration,includes:o.includes,priceHint:'保存时参考 '+refPrice(o)},prior=book.services.find(v=>v.id===o.id);
    if(!JourneyBooks.savePlanItem(book.id,'services',ref,remove))return;
    const ok=save(c,d=>{d.plans=d.plans.filter(p=>p.offerId!==o.id||(p.bookId||p.trip)!==book.id);if(!remove)d.plans.unshift({offerId:o.id,bookId:book.id,trip:book.trip,moment:f.elements.moment.value})});
    if(!ok){
     const restored=JourneyBooks.savePlanItem(book.id,'services',prior||ref,!prior);
     if(restored&&book.itinerary)JourneyBooks.saveItinerary(book.id,book.itinerary);
     return;
    }
    if(!remove&&window.returnToPlanIfChoosing?.(book.id))return;
    back();c.toast(remove?'已从行程移除':'已加入「'+book.title+'」的行程安排');if(c.tab==='mine')c.refresh();
   }
   f.onsubmit=e=>{e.preventDefault();write(false)};
   const b=h.querySelector('[data-svc-action=remove]');if(b)b.onclick=()=>write(true);
  },back);
 }
 function startMode(c,mode){return requireSignedIn(()=>window.AIJourney?.openDIY({mode:mode==='day'?'day':'full'}));
 }
 const profiles={
  stay:[['specific','房型','双床或大床、希望的房间数'],['extra','入住偏好','安静、楼层或加床需求']],
  transfer:[['specific','上车地点','机场、车站或酒店'],['extra','送达地点','酒店、车站或具体目的地'],['more','班次与行李','航班、车次与行李件数']],
  charter:[['specific','上车地点','从哪里出发'],['extra','停靠地点','想停留的地方及先后顺序'],['more','用车时长','半日、全日或具体时间']],
  photo:[['specific','拍摄风格','街巷纪实、自然光或其他偏好'],['extra','交付要求','拍摄时长、精修张数或交付时间']],
  film:[['specific','拍摄设想','想拍的人物、地点和影像风格'],['extra','成片需求','横版或竖版、成片时长、交付日期']],
  makeup:[['specific','造型风格','服装搭配、妆面或发型偏好'],['extra','到店或上门','需上门可填写酒店或所在区域']],
  guide:[['specific','语言与主题','讲解语言、建筑、文化或自然'],['extra','步行偏好','希望步行多久、休息频率等']],
  experience:[['specific','参与偏好','工艺、主题或参与者年龄'],['extra','需要的协助','如儿童适龄、无障碍通行等']],
  site:[['specific','想核对的问题','开放时间、入园方式、景交或项目预约']],
  project:[['specific','到访目的','开放时间、场地接待或小组合作']],
  custom:[['specific','想去的地方','城市、景点与想做的事'],['extra','已经订好的安排','交通、酒店或必须保留的活动']]
 };
 function input(d,key,label,placeholder='',type='text',attr=''){
  const control='<input name="'+key+'" type="'+type+'" value="'+esc(d[key]??'')+'" placeholder="'+esc(placeholder)+'" '+attr+'>';
  if(type==='date'||type==='time')return '<label>'+esc(label)+'<span class="mf-native-time" data-empty="'+(!d[key])+'">'+control+'<span aria-hidden="true">'+(type==='date'?'选择日期':'选择时间')+'</span></span></label>';
  return '<label>'+esc(label)+control+'</label>';
 }
 const modeField=(label,values)=>'<label>'+esc(label)+'<select name="people">'+values+'</select></label>';
 const days=(d,end)=>{if(!d||!end)return 1;return Math.round((Date.parse(end+'T12:00:00Z')-Date.parse(d+'T12:00:00Z'))/86400000)};
 function customReceipt(c,r,back){
  panel(c,'S04','历史行程需求',r.title,r.city,'<div class="svc-status"><small>历史记录 · 只读保留</small><h3>'+esc(r.origin+' → '+r.arrival)+'</h3></div>'+facts([['沿途目的地',r.stops],['出行',r.date+' — '+r.end+' · '+r.people+'人'],['已有安排',r.extra],['偏好',r.notes],['游心建议',r.advice]])+act('mine','查看我的服务','solid'),h=>h.querySelector('[data-svc-action=mine]').onclick=()=>{c.closeSheet();c.setTab('mine')},back);
 }
 function historicalReceipt(c,r,back){
  if(r?.mode==='full'||r?.mode==='day')return customReceipt(c,r,back);
  const offer=itemBy(r?.offerId),fields=profiles[offer?.type]||[['specific','需求内容'],['extra','补充要求'],['more','其他安排']];
  const title=r?.title||offer?.title||'历史服务记录';
  panel(c,'S06','历史服务记录',title,r?.city,'<div class="svc-status"><small>历史记录 · 只读保留</small><h3>'+esc(title)+'</h3></div>'+facts([
   ['原记录状态',statuses[r.stage]||'本机已保存'],['服务日期',[r.date,r.end].filter(Boolean).join(' — ')],['期望时刻',r.time],['人数',r.people?r.people+' 人':''],['房间数',r.rooms],['地点',r.start||r.place||(cities[r.city]||r.city)],
   ...fields.map(([key,label])=>[label,r[key]]),['备注',r.notes]
  ])+'<p class="svc-help">保留这份记录的原始内容。如需继续办理，可重新咨询服务方。</p>'+act('mine','查看我的服务','solid'),h=>{
   h.querySelector('[data-svc-action=mine]').onclick=()=>{c.closeSheet();c.setTab('mine')};
  },back||c.closeSheet);
 }
 function requestForm(c,o,mode='single',back,start,record=null){
  if(o.type==='custom')return startMode(c,mode==='day'?'day':'full');
  const s=state(c),key=record?'edit-'+record.id:mode+'/'+o.id;
  const initial={people:1,details:[],start:start||'',date:'',end:'',notes:'',city:o.city};
  const d={...initial,...(record||{}),...s.drafts[key]};if(start)d.start=start;
  const fields=profiles[o.type],hasEnd=o.type==='stay';
  const title=record?'补充办理信息':mode==='single'?(inquiryOnly(o)?'咨询项目':'提交询价'):modeNames[mode];
  const rooms=o.type==='stay'?input(d,'rooms','房间数','1','number','min="1" max="8"'):'';
  const countLabel=o.type==='stay'?'入住人数':'同行人数';
  const max=o.capacity||8;
  const quantities=Array.from({length:max},(_,i)=>'<option value="'+(i+1)+'" '+(+d.people===i+1?'selected':'')+'>'+(i+1)+' 人</option>').join('');
  const when=hasEnd?'起始日期':'希望日期';
  const dates='<div class="svc-duo">'+input(d,'date',o.type==='stay'?'入住日期':when,'','date','min="'+today()+'"')+
   (hasEnd?input(d,'end',o.type==='stay'?'退房日期':'结束日期','','date','min="'+(d.date||today())+'"'):input(d,'time','期望时刻','','time'))+'</div>';
  const sizes='<div class="svc-duo">'+modeField(countLabel,quantities)+(rooms||input(d,'budget','预算上限','元 / 选填','number','min="0" max="9999999" step="0.01"'))+'</div>';
  const professional=fields.map(([field,label,placeholder])=>input(d,field,label,placeholder));
  const notes='<label>其他需求<textarea name="notes" maxlength="300" rows="2" placeholder="还有什么需要提前知道？">'+esc(d.notes)+'</textarea></label>';
  const submit='<button class="svc-btn solid" type="submit" data-svc-submit>'+(record?'保存补充信息':'提交'+(inquiryOnly(o)?'咨询':'需求'))+'</button>';
  const place=(mode==='place'?input(d,'start','所在地点','酒店、民宿或景区'):'');
  const details=(label,content,open=false)=>'<details class="mf-more" '+(open?'open':'')+'><summary>'+label+'</summary><div>'+content+'</div></details>';
  const foot='<p class="svc-help mf-demo">本机演示 · 提交后可预览顾问回执。</p>';
  const simple=place+professional[0]+dates+sizes+details('补充偏好与备注',professional.slice(1).join('')+notes,Boolean(d.extra||d.more||d.notes));
  const html='<form class="svc-form mf-application"><div class="mf-fields">'+formCover(c,o)+simple+
   '</div><footer class="mf-submit">'+foot+submit+'<p role="status" aria-live="polite"></p></footer></form>';
  panel(c,'S03',title,o.title,o.city,html,h=>{
   const f=h.querySelector('form');
   function reveal(el){
    const fold=el.closest('details');if(fold)fold.open=true;
   }
   function keepDraft(){s.drafts[key]=collect();c.save()}
   f.addEventListener('invalid',e=>reveal(e.target),true);
   function collect(){
    const values=new FormData(f),payload={...d};for(const [k,v] of values)if(k!=='details')payload[k]=String(v).trim();
    delete payload.formStep;payload.people=Number(payload.people)||1;payload.rooms=payload.rooms===''||payload.rooms==null?'':Number(payload.rooms);payload.details=values.getAll('details');
    return payload;
   }
   f.oninput=e=>{const native=e.target.closest('.mf-native-time');if(native)native.dataset.empty=String(!e.target.value);e.target.setCustomValidity?.('');f.elements.specific.setCustomValidity('');if(f.elements.date&&f.elements.end){f.elements.end.setCustomValidity('');f.elements.end.min=f.elements.date.value||today()}keepDraft()};
   f.onsubmit=e=>{
    e.preventDefault();if(!f.reportValidity())return;
    const v=collect();
    const warn=(name,msg)=>{const el=f.elements[name];reveal(el);el.setCustomValidity(msg);el.reportValidity()};
    if(!v.specific&&!v.extra&&!v.notes&&!v.details.length&&!v.date&&!v.start){warn('specific','请先补一项需求，方便顾问跟进。');return}
    if(v.date&&v.end&&(days(v.date,v.end)<(o.type==='stay'?1:0)||days(v.date,v.end)>30)){warn('end',o.type==='stay'?'退房日应晚于入住日，跨度不超过 30 天。':'结束日期需在出发后 30 天内。');return}
    const r={...v,id:record?.id||uid(),offerId:o.id,mode,group:o.group,city:o.city,title:o.title,stage:'new',created:record?.created||Date.now()};
    if(!save(c,data=>{data.requests=[r,...data.requests.filter(x=>x.id!==r.id)];delete data.drafts[key]}))return;
    f.querySelector('[data-svc-submit]').disabled=true;receipt(c,r,back);
    if(c.tab==='mine')c.refresh();
   };
  },back);
 }
 function quoteNeeds(r,o){
  if(inquiryOnly(o))return !r.specific&&!r.notes?'请填写咨询内容':'';
  if(!r.date)return '请选择服务日期';
  if(r.date<today())return '服务日期已过，请重新选择';
  if((o.type==='stay'||r.mode==='full')&&!r.end)return o.type==='stay'?'请选择退房日期':'请选择结束日期';
  if(o.type==='stay'&&r.people>r.rooms*2)return '示例房型每间可住两人，请核对房间数';
  if(r.mode==='full'&&r.details?.some(id=>itemBy(id)?.city!==r.city)&&days(r.date,r.end)<1)return '跨城往返方案至少需要两天，请调整日期或服务项目';
  if(o.type==='transfer'&&(!r.specific||!r.extra))return '请填写上车和送达地点';
  if(o.type==='charter'&&(!r.specific||!r.extra))return '请填写上车和停靠地点';
  return '';
 }
 function estimate(r,o){
  const count=o.type==='stay'?days(r.date,r.end)*(r.rooms||1):o.unit==='人'?r.people:1;
  const lines=[{name:o.type==='custom'?'路线设计':o.title,count,unit:o.unit,price:o.price}];
  if(o.type==='custom'){
   for(const id of r.details||[]){
    const offer=itemBy(id);if(!offer)continue;
    const hotel=offer.type==='stay',n=hotel?Math.max(0,days(r.date,r.end))*Math.ceil(r.people/2):offer.unit==='人'?r.people:Math.max(1,Math.ceil(r.people/offer.capacity));
    if(hotel&&(!r.end||r.mode==='day')||!n)continue;
    lines.push({name:offer.title,count:n,unit:offer.unit,price:offer.price});
   }
   if(r.details?.some(id=>itemBy(id)?.city!==r.city))
    lines.push({name:'喜洲至沙溪当日往返包车',count:Math.ceil(r.people/6),unit:'车',price:560});
  }
  return {lines,total:lines.reduce((n,l)=>n+l.price*l.count,0),until:Date.now()+48*3600000};
 }
 function itinerary(r){
  if(!['day','full'].includes(r.mode))return '';
  const total=r.mode==='day'?1:r.date&&r.end?Math.max(1,days(r.date,r.end)+1):0;
  if(!total)return '';
  const list=(r.details||[]).map(itemBy).filter(Boolean),p=list.filter(x=>x.type!=='stay'&&x.type!=='transfer');
  const cross=p.filter(x=>x.city!==r.city),local=p.filter(x=>x.city===r.city),excursion=Math.max(0,Math.min(total-1,Math.floor(total/2)));
  const finish=r.extra?'衔接已订安排：'+r.extra:'留出返程交通时间（自理）';
  const outline=Array.from({length:total},(_,i)=>{
   if(total===1)return [r.specific||'当地游览',...p.map(x=>x.title),finish].join(' · ');
   const day=[];if(i===0)day.push(list.some(x=>x.type==='transfer')?'大理站接站至喜洲':(cities[r.city]||r.city)+'集合');
   if(i===0&&list.some(x=>x.type==='stay'))day.push('入住'+list.find(x=>x.type==='stay').title);
   if(i===excursion&&cross.length)day.push('喜洲乘车至沙溪',...cross.map(x=>x.title),'傍晚乘车返回喜洲');
   for(let j=0;j<local.length;j++)if(Math.min(total-1,Math.floor(j*total/local.length))===i)day.push(local[j].title);
   if(i===total-1)day.push(finish);
   if(!day.length)day.push(r.specific||'自由活动与短途散步');
   return day.join(' · ');
  });
  return '<details class="svc-days" open><summary>每日安排 · '+total+' 天</summary>'+outline.map((v,i)=>'<p><b>D'+(i+1)+'</b>'+esc(v)+'</p>').join('')+'</details>';
 }
 function pricing(q){
  if(!q)return '';
  return '<div class="svc-pricing"><h3>分项报价</h3>'+q.lines.map(l=>'<div><span>'+esc(l.name)+'<small>'+RoamindUI.moneyTextHtml(money(l.price)+' × '+l.count+' '+l.unit)+'</small></span><b>'+RoamindUI.moneyHtml(l.price*l.count)+'</b></div>').join('')+'<div class="svc-total"><span>合计</span><strong>'+RoamindUI.moneyHtml(q.total)+'</strong></div></div>';
 }
 function receipt(c,initial,back){
  const r=state(c).requests.find(x=>x.id===initial.id)||initial,o=itemBy(r.offerId);
  if(r.mode==='day'||r.mode==='full'||o?.type==='custom')return customReceipt(c,r,back);
  if(r.legacy||!o){
   panel(c,'S06','历史服务需求',r.title,r.city,facts([['服务',r.title],['会合地点',r.place],['日期',r.date],['需求',r.notes],['状态','本机已保存']]),null,back);return;
  }
  const isNew=r.stage==='new',quoted=r.stage==='quoted',paid=['paid','active','done','refunding','refundOffer','refunded','after'].includes(r.stage);
  const need=quoteNeeds(r,o),expired=quoted&&r.quote?.until<Date.now();
  const buttons=[];
  if(isNew){buttons.push(act('quote',inquiryOnly(o)?'模拟项目方回复':'模拟服务方报价','solid'),act('edit','补充信息'),act('cancel','撤回需求'))}
  else if(quoted){buttons.push(act(expired?'requote':'accept',expired?'重新询价':'接受报价并预订','solid'),act('cancel','放弃报价'))}
  else if(r.stage==='booked'){buttons.push(act('pay','模拟支付 '+money(r.quote.total),'solid'),act('cancel','取消预约'))}
  else if(r.stage==='paid'){buttons.push(act('begin','模拟到访核销','solid'),act('aftercare','申请改期或退款'))}
  else if(r.stage==='active'){buttons.push(act('finish','确认服务完成','solid'),act('aftercare','联系售后'))}
  else if(r.stage==='after'&&!r.afterReply){buttons.push(act('resolve','模拟售后回复','solid'))}
  else if(r.stage==='refundOffer'){buttons.push(act('acceptRefund','接受退款方案','solid'))}
  else if(r.stage==='refunding'){buttons.push(act('refund','模拟退款到账','solid'))}
  else if(r.stage==='done'){buttons.push(act('aftercare','联系售后'));if(!r.review)buttons.push(act('review','写服务评价'))}
  const reply=o.type==='project'?'示例接待说明：沙溪古镇寺登街步行到访，展示时段 09:00–17:00。小组请补充日期和人数，由接待方确认周末时段及容量。':'示例咨询答复：景区游览需分别核对入园时段与景交安排，实际开放和票务以景区当日信息为准。';
  const notes={
   new:need||'需求已保存，等待核对服务方能力、日期和容量。',quoted:'供应方报价与平台复核均为本机示例。',booked:'预约已在本机预留，等待模拟付款。',paid:'本机模拟付款成功，按约定日期和地点到访。',active:'已模拟到访核销，服务进行中。',done:'已完成本机服务流程。',after:r.afterReply?'等待人工核对履约记录与实际成本。':'售后申请已保存在本机，等待示例答复。',refundOffer:'请核对示例退费方案，再决定是否接受。',refunding:'示例退款已受理，尚待模拟到账。',refunded:'本机演示已退回核对的退款金额。',replied:'示例项目方答复：建议在预定到访前复核开放时间、接待人数和地点。',cancelled:'该笔需求或预约已撤回。'
  };
  const id=isNew?'S04':quoted?'S08':['after','refundOffer','refunding','refunded'].includes(r.stage)?'S10':r.stage==='replied'?'S06':'S09';
  const quotes=r.quote&&!isNew;
  const title=isNew?'需求已保存':quoted?'服务报价':inquiryOnly(o)?'项目咨询':'我的服务单';
  const nextLabel=inquiryOnly(o)?'项目答复':'服务方确认日期和费用后会回复报价';
  const html='<div class="svc-ticket"><small>本机演示 · '+esc(statuses[r.stage])+'</small><h3>'+esc(r.title)+'</h3><p>'+esc(r.stage==='replied'?reply:notes[r.stage]||'')+'</p></div>'+
   (quotes?pricing(r.quote)+itinerary(r):'')+
   facts([['承接方',o.provider],['出发地',(cities[r.city]||r.city)],['希望日期',[r.date,r.end].filter(Boolean).join(' — ')||'待补充'],['同行',r.people+' 人'],['后续办理',isNew?nextLabel:null]])+
   '<details class="mf-order-meta"><summary>需求明细与服务条款</summary>'+facts([['需求受理','游心服务台（示例）'],['服务提供方',supplyRole(o)],['时刻',r.time],['所在地点',r.start],
    ...profiles[o.type].map(([k,name])=>[name,r[k]]),['预算上限',r.budget?money(r.budget):null],['一起安排',r.details?.map(id=>itemBy(id)?.title).filter(Boolean).join('、')],['备注',r.notes],
    ['报价有效期',quoted&&r.quote?new Date(r.quote.until).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):null],
    ['包含',quotes?(o.type==='custom'?'行程设计与本报价列明的服务和交通衔接':o.includes):null],['另计',quotes?(o.type==='custom'?'未列明的餐食、门票、交通与个人消费':o.excludes):null],['退款/改期',quotes?'按报价约定核对服务进度和实际成本，再确认处理方案。':null],
    ['售后事由',r.afterText],['售后答复',r.afterReply],['服务评价',r.review],['已模拟支付',paid&&r.quote?money(r.quote.total):null],['模拟可退',r.refundAmount!=null?money(r.refundAmount):null]])+'</details>'+
   (quotes&&o.type==='custom'?'<p class="svc-help">以上为示例报价。其他项目需另行确认。</p>':'')+
   '<div class="svc-actions">'+buttons.join('')+act('mine','查看我的服务')+'</div>';
  panel(c,id,title,r.title+' · '+r.id,r.city,html,h=>h.onclick=e=>{
   const key=e.target.closest('[data-svc-action]')?.dataset.svcAction;if(!key)return;
   if(key==='mine'){nav.filter='all';nav.mineGroup='all';c.closeSheet();c.setTab('mine');c.refresh();return}
   if(key==='edit'){requestForm(c,o,r.mode,()=>receipt(c,r,back),null,r);return}
   if(key==='aftercare'||key==='review'){responseForm(c,r,key,back);return}
   const locked=state(c).requests.find(v=>v.id===r.id);if(!locked||locked.stage!==r.stage)return;
   if(key==='quote'&&need){c.toast(need);requestForm(c,o,r.mode,()=>receipt(c,r,back),null,r);return}
   if(key==='accept'&&r.quote.until<Date.now()){c.toast('报价已过期，请重新询价');receipt(c,r,back);return}
   const changes={
    edit:null,cancel:{stage:'cancelled'},quote:inquiryOnly(o)?{stage:'replied'}:{stage:'quoted',quote:estimate(r,o)},accept:{stage:'booked'},requote:{stage:'new',quote:null},pay:{stage:'paid'},
    begin:{stage:'active'},finish:{stage:'done'},resolve:r.afterKind==='退款'?
     (r.priorStage==='paid'&&r.date>today()?{stage:'refundOffer',refundAmount:r.quote?.total,afterReply:'示例核对：服务尚未开始，未发生不可退成本。可退金额为本单实付。'}:{stage:'after',afterReply:'该服务已临近或进入履约，需要供应方逐项提供实际成本凭证。'}) :
     {stage:r.priorStage||'paid',afterReply:r.afterKind==='改期'?'示例承接方已确认新日期。':'示例客服已跟进意见，保留原服务单。',...(r.afterKind==='改期'?{date:r.changeDate,...(r.end&&r.changeDate?{end:plusDate(r.changeDate,days(r.date,r.end))}:{})}:{})},acceptRefund:{stage:'refunding'},refund:{stage:'refunded'}
   };
   if(changes[key]&&save(c,d=>{Object.assign(d.requests.find(x=>x.id===r.id),changes[key])})){receipt(c,r,back);if(c.tab==='mine')c.refresh()}
  },back);
 }
 function plusDate(v,n){const d=new Date(v+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
 function responseForm(c,r,key,back){
  const review=key==='review',title=review?'写服务评价':'申请售后';
  const canMove=r.stage==='paid'&&r.date>=today();
  panel(c,'S10',title,r.title,r.city,'<h3>'+esc(r.title)+'</h3><form class="svc-form">'+(review?'<p>评价将单独保存在这笔服务单下。</p>':'<label>办理事项<select name="kind">'+(canMove?'<option>改期</option>':'')+'<option>退款</option><option>服务问题</option></select></label><label data-change '+(canMove?'':'hidden')+'>新的服务日期<input name="newDate" type="date" min="'+today()+'" '+(canMove?'required':'')+'></label>')+'<label>'+(review?'评价内容':'情况说明')+'<textarea name="message" rows="3" maxlength="300" required></textarea></label><button type="submit" class="svc-btn solid">提交'+(review?'评价':'申请')+'</button></form>',h=>{
   const f=h.querySelector('form');
   if(!review)f.elements.kind.onchange=()=>{const asDate=f.elements.kind.value==='改期';f.querySelector('[data-change]').hidden=!asDate;f.elements.newDate.required=asDate};
   f.onsubmit=e=>{e.preventDefault();const message=f.elements.message.value.trim();if(!f.reportValidity()||!message)return;
    const x=state(c).requests.find(v=>v.id===r.id);if(!x||x.stage!==r.stage)return;
    if(save(c,d=>{const target=d.requests.find(v=>v.id===r.id);Object.assign(target,review?{review:message}:{priorStage:x.stage,stage:'after',afterKind:f.elements.kind.value,afterText:message,changeDate:f.elements.newDate.value,afterReply:'',refundAmount:null})})){
     receipt(c,r,back);if(c.tab==='mine')c.refresh()
    }};
  },()=>receipt(c,r,back));
 }
 function mine(c){
  const a=axes('mine'),all=activeRecords(c),items=all.filter(i=>(nav.filter==='all'||i.key===nav.filter)&&(a.railId==='all'||i.group===a.railId));
  c.host.innerHTML='<section class="svc-index"><header class="svc-intro"><h1>我的服务</h1><small>'+items.length+' 项</small></header>'+
   (items.length?items.map((v,i)=>'<button type="button" data-svc-record="'+i+'" class="svc-line"><span><small>'+esc(groupBy(v.group)?.[2]||'在地服务')+'</small><b>'+esc(v.title)+'</b></span><em>'+esc(v.sub)+'</em></button>').join(''):'<div class="svc-empty"><h3>暂无服务记录</h3><p>可在此查看收藏、询价与预约。</p>'+act('browse','查看在地服务','solid')+'</div>')+'</section>';
  bindServiceSwipe(c.host.firstChild);
  c.host.firstChild.onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.svcAction==='browse'){c.setTab('browse');return}const v=items[Number(b.dataset.svcRecord)];if(!v)return;
   if(v.record)receipt(c,v.record);else if(v.plan)planForm(c,itemBy(v.id),()=>{c.closeSheet();c.refresh()});else detail(c,itemBy(v.id));
  };c.markScreen('S05','我的服务');
 }
 function render(c){ctx=c;state(c);if(c.tab==='mine')mine(c);else home(c)}
 function search(q){
  if(!ctx)return [];const c=ctx,tokens=String(q).toLowerCase().trim().split(/\s+/).filter(Boolean),match=s=>tokens.every(t=>s.toLowerCase().includes(t));
  const keywords={photo:'摄影 写真 拍照 人像 旅拍与妆造',makeup:'妆造 化妆 发型 造型师 旅拍与妆造',film:'视频拍摄 视频跟拍 摄影摄像 录像 短视频 旅拍与妆造',stay:'住宿 房间 客栈',transfer:'机场 接机 送机 接送站',charter:'用车 司机',site:'景区 门票',custom:'DIY 定制'};
  const results=offers.filter(o=>match([o.title,typeNames[o.type],groupBy(o.group)[1],projectBy(o.type)?.[1],keywords[o.type],o.summary,o.provider,(cities[o.city]||o.city),o.place].join(' ')))
   .map(o=>({title:o.title,subtitle:(cities[o.city]||o.city)+' · '+typeNames[o.type]+' · '+refPrice(o),open:back=>detail(c,o,back)}));
  for(const v of activeRecords(c))if(match([v.title,v.sub,v.record?.notes||'',v.record?.date||'',v.record?.specific||''].join(' ')))results.push({title:v.title,subtitle:'我的服务 · '+v.sub,open:back=>v.record?receipt(c,v.record,back):v.plan?planForm(c,itemBy(v.id),back):detail(c,itemBy(v.id),back)});
  return results;
 }
 function openItem(id,back){
  const o=itemBy(id);if(!o)return false;
  const c={...taskOptions(main),area:'service',tab:'browse',setTab:t=>switchTo('service',t,'all')};ctx=c;detail(c,o,back);return true;
 }
 return {axes,select,render,search,openItem,openPlaceFilter:(options={})=>PlacePicker.openCommercial(options),catalog(){return offers.map(o=>({...o}))},resetBrowse(){Object.assign(nav,{group:'all',mode:'catalog',mineGroup:'all',filter:'all'})}};
})();


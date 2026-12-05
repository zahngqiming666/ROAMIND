window.AIJourney=(()=>{
 'use strict';
 const M=AIJourneyModel,saving=new Map();let memoryConsent=null,explicitPreferences=[];
 const node=(tag,cls,value,tone)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!=null)el.textContent=value;if(tone)el.dataset.tone=tone;return el;};
 const feedback=(el,text,tone='info')=>{el.textContent=text;el.dataset.tone=tone;};
 const button=(label,action,cls='')=>{const el=node('button',cls,label);el.type='button';el.onclick=action;return el;};
 const art=key=>typeof mediaArt==='undefined'?'':mediaArt[key]||'';
 const client=()=>typeof Client==='undefined'?null:Client;
 const money=item=>item.priceCents==null?'费用待核实':'参考 ¥'+(item.priceCents/100).toLocaleString('zh-CN',{maximumFractionDigits:2})+' / '+item.priceUnit;
 const chinaToday=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
 function setMemoryConsent(value){memoryConsent=value===true;if(!memoryConsent)explicitPreferences=[];}
 function getRecommendationContext(){return memoryConsent===true&&(!window.RoamindAccount||RoamindAccount.authenticated)?M.profile({allowed:true,preferences:explicitPreferences,books:typeof JourneyBooks==='undefined'?[]:JourneyBooks.list(),moments:typeof store==='undefined'?[]:store.moments||[],place:window.PlacePicker?.currentLocation?.()||null,today:chinaToday()}):null;}
 function filterRecommendedTours(routes){
  const context=getRecommendationContext(),ids=new Set(),signatures=new Set(),items=[];
  for(const p of routes||[]){
   if(ids.has(p.id))continue;ids.add(p.id);
   const stops=M.list(p.days?.length?p.days.map(d=>Array.isArray(d)?d[1]:d.destination):p.times?.map(d=>d[1])||[p.area||p.place]);
   const ref={kind:'tour',id:p.id,destination:p.area||p.place,places:stops};
   const signature=[p.supplier?.name||'',p.length||'',p.kind||'',stops.length>1?stops.join('→'):p.title].join('|');
   if(signatures.has(signature)||M.overlap(ref,context))continue;
   signatures.add(signature);items.push(p);
  }
  return {items,hiddenCount:(routes?.length||0)-items.length,contextUsed:!!context};
 }
 function sampleCatalogue(){
  const services=(window.CommerceService?.catalog?.()||[]).filter(p=>!p.published&&p.type!=='custom').map(p=>({kind:'service',id:p.id,title:p.title,destination:p.place||p.city,provider:p.provider,description:p.summary,image:art(p.image),category:p.type,duration:p.duration,priceCents:Number.isFinite(p.price)?Math.round(p.price*100):null,priceUnit:p.unit||'次',places:[p.place],tags:[p.type],sample:true,available:true}));
  const tours=(window.CommerceTours?.baseProducts?.()||[]).map(p=>({kind:'tour',id:p.id,title:p.title,destination:p.area||p.place,provider:p.supplier?.name,description:p.summary,image:art(p.poster||p.image),category:p.kind,duration:p.length,priceCents:Number.isFinite(p.yuan)?Math.round(p.yuan*100):null,priceUnit:p.priceUnit||'人',places:p.days?p.days.map(x=>x[1]):p.times?.map(x=>x[1]),tags:[p.kind],sample:true,available:true}));
  return M.catalogue([...services,...tours]);
 }
 async function loadCatalogue(){
  const c=client();if(!c?.origin)return {items:[],notice:'当前未连接真实目录。可以先做自助安排，项目费用与档期需连接目录后核实。'};
  if(typeof window.requireSignedIn==='function'){let authorized=false;window.requireSignedIn(()=>{authorized=true;});if(!authorized)throw Error('请先登录，再读取真实服务目录。');}
  const results=await Promise.allSettled([c.api('/catalog/search'),c.api('/tours')]),items=[],at=new Date().toISOString();
  if(results[0].status==='fulfilled')for(const p of results[0].value.items||[]){
   items.push({kind:'service',id:p.id,title:p.title,destination:p.destination,provider:p.supplier?.name||p.provider_name||'在地行家',description:p.description,image:c.media(p.details?.image_url),category:p.category,duration:p.duration_minutes?p.duration_minutes+' 分钟':'时长待核实',priceCents:p.min_price_cents,priceUnit:p.price_unit||'次',places:[p.destination],tags:p.details?.tags||[],available:['bookable','consultation'].includes(p.status),checkedAt:at,serviceType:p.details?.service_type});
  }
  if(results[1].status==='fulfilled')for(const p of results[1].value.items||[]){
   const departures=p.departures||[],prices=departures.map(x=>x.price_cents).filter(x=>Number.isSafeInteger(x)&&x>=0),days=p.itinerary||[];
   items.push({kind:'tour',id:p.id,title:p.title,destination:p.destination,provider:p.agency?.name,description:p.description,image:c.media(p.cover_url),category:p.theme||'精选路线',duration:days.length?days.length+' 天':'班期中核实',priceCents:prices.length?Math.min(...prices):null,priceUnit:'人',places:[p.destination,...days.flatMap(d=>[d.destination,...(d.stops||[]).map(s=>s.place||s.name||s.title)])],tags:[p.theme].filter(Boolean),available:departures.length>0,checkedAt:at});
  }
  return {items:M.catalogue(items),notice:results.some(x=>x.status==='rejected')?'部分目录暂未读到，只展示本次已核实的项目。':'',failed:results.every(x=>x.status==='rejected')};
 }
 async function prepare(message,{device=false,force=false}={}){
  if(!force&&!M.wantsJourney(message))return null;
  const c=client(),[settings,catalogue]=await Promise.allSettled([device?c.deviceModel('settings'):c.aiRequest('GET','/companion/settings',null),loadCatalogue()]);
  if(settings.status==='fulfilled')setMemoryConsent(settings.value.memory_consent);else memoryConsent=null;
  if(memoryConsent&&c.signed&&c.origin)try{const me=await c.api('/me');const prefs=me.customer?.preferences;explicitPreferences=(typeof prefs==='string'?JSON.parse(prefs):prefs)?.interests||[];}catch{explicitPreferences=[];}
  const context=getRecommendationContext();
  const loaded=catalogue.status==='fulfilled'?catalogue.value:{items:[],notice:'目录暂未连接，这次只能先整理自助安排。'};
  const items=M.shortlist(loaded.items,message,context),projected=M.prompt(items,context);
  return {catalogue:items,context,mode:'model',notice:loaded.notice,request:{journey_mode:true,journey_catalog:projected.catalogue,...(context?{authorized_preferences:projected.authorized_preferences}:{})}};
 }
 function complete(raw,prepared,result={}){
  if(!prepared&&!String(raw).includes(M.MARKER))return null;
  const catalogue=M.catalogue(result.journey?.catalogue||prepared?.catalogue||[]).map(item=>({...item,image:safeImage(item.image)||client()?.media(item.image)||''}));
  const parsed=M.parse(raw,catalogue);
  return parsed.hasProtocol?{...parsed,catalogue,mode:'model',notice:prepared?.notice||''}:null;
 }
 function safeImage(value){return typeof value==='string'&&(/^\/(?:art|remote-media)\//.test(value)||/^art\//.test(value)||/^data:image\/(?:png|jpeg|webp);base64,/.test(value))?value:'';}
 function openItem(item,back){
  const module=item.kind==='tour'?window.CommerceTours:window.CommerceService;
  if(module?.openItem?.(item.id,back))return;
  openSheet(item.title,'<article class="aj-detail"></article>',h=>{
   const host=h.querySelector('.aj-detail');host.append(node('small','aj-origin',item.sample?'预置演示项目':'目录项目 · 当前参考信息'),node('h3','',item.title),node('p','',item.description||'具体安排请在项目目录核实。'),node('p','',money(item)),node('p','aj-note','日期、实际费用与承接情况需在原服务流程确认。'));
   host.append(button(item.kind==='tour'?'到精选路线查看':'到在地行家查看',()=>{closeSheet();switchTo(item.kind==='tour'?'tour':'service','browse','all');},'aj-primary'));
  },{back,kind:'ai-journey'});
 }
 function card(item,reason,options){
  const el=button('',()=>{options.exit?.();openItem(item,options.back);},'aj-catalog-card');
  const image=safeImage(item.image),figure=node('span','aj-photo'+(item.kind==='tour'?' aj-photo--tour':''));
  if(image){const img=node('img');img.src=image;img.alt='';img.loading='lazy';img.onerror=()=>{img.remove();figure.append(node('span','',item.kind==='tour'?'路线':'体验'));};figure.append(img);}else figure.append(node('span','',item.kind==='tour'?'路线':'体验'));
  figure.append(node('small','aj-badge',item.sample?'预置示例':item.kind==='tour'?'精选路线':'在地服务'));
  const copy=node('span','aj-card-copy');copy.append(node('strong','',item.title),node('small','aj-place',[item.destination,item.duration].filter(Boolean).join(' · ')));
  if(item.provider&&item.provider!=='在地行家')copy.append(node('small','aj-place',item.provider));
  if(reason)copy.append(node('span','aj-reason',reason));copy.append(node('span','aj-price',money(item)),node('small','aj-note',item.sample?'示例费用 · 不可据此预约':'参考费用 · 档期需核实'));
  el.append(figure,copy);return el;
 }
 function appendPlan(host,proposal,options){
  const plan=proposal.journey,box=node('section','aj-plan');box.append(node('small','aj-origin',proposal.mode==='preset'?'预置演示 · 可编辑的行程草稿':'行程 DIY · 免费规划'),node('h3','',plan.title),node('p','aj-place',plan.destinations.join(' → ')));
  const days=node('ol','aj-days');for(const [i,day]of plan.days.entries()){const row=node('li');row.append(node('span','aj-day-number',String(i+1)),node('div',''));row.lastChild.append(node('strong','',day.title),node('small','',day.items.map(x=>x.title).join(' · ')));days.append(row);}box.append(days);
  box.append(node('p','aj-note','这是待确认的出发计划。规划免费，实际服务费用按产品计算。','pending'));
  box.append(button('预览并保存为待出发',()=>{options.exit?.();preview(proposal,{back:options.back});},'aj-primary'));
  host.append(box);
 }
 function render(host,proposal,options={}){
  host.replaceChildren();host.classList.add('aj-proposal');
  if(proposal.mode==='preset')host.append(node('p','aj-origin','预置演示 · 本段没有调用模型，项目与价格均为示例。','warning'));
  const known=new Map(proposal.catalogue.map(x=>[M.key(x),x]));
  if(proposal.cards.length){const grid=node('div','aj-cards');for(const ref of proposal.cards){const item=known.get(M.key(ref));if(item)grid.append(card(item,ref.reason,options));}host.append(grid);}
  if(proposal.journey)appendPlan(host,proposal,options);
  if(proposal.omitted)host.append(node('p','aj-note','有项目未在当前目录找到，已从推荐中移除。保存前还会核对一次。','warning'));
  if(proposal.invalid)host.append(node('p','aj-note','这次回复没有形成完整的可保存草稿，可以请游心继续补全。','warning'));
  if(proposal.notice)host.append(node('p','aj-note',proposal.notice,'warning'));options.changed?.();
 }
 async function decorate(host,message,options={}){
  const raw=message.raw||message.text||'';if(!message.proposal&&!raw.includes(M.MARKER))return;
  const region=node('div','aj-proposal');host.append(region);
  try{
   if(!message.proposal){region.append(node('p','aj-note ui-busy','正在核对记录里的项目…','progress'));const loaded=await loadCatalogue();if(options.alive&&!options.alive()||!region.isConnected)return;message.proposal={...M.parse(raw,loaded.items),catalogue:loaded.items,mode:'model',notice:loaded.notice};}
   if(options.alive&&!options.alive()||!region.isConnected)return;render(region,message.proposal,options);
  }catch{if(region.isConnected){region.replaceChildren(node('p','aj-note','项目暂未核实，回复文字仍然保留。','error'));options.changed?.();}}
 }
 async function fingerprint(proposal){
  const bytes=new TextEncoder().encode(JSON.stringify({mode:proposal.mode,journey:proposal.journey}));
  const result=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');
 }
 function toBook(proposal,values,catalogue){
  const checked=M.validate({version:1,cards:proposal.cards,journey:proposal.journey},catalogue);
  if(!checked.journey||checked.omitted)throw Error('有项目的目录状态已变化，请重新生成或核实草稿。');
  const title=M.text(values.title||checked.journey.title,60),startDate=values.startDate||'';
  if(!title||startDate&&(!ItineraryModel.dateFor(startDate,0)||startDate<chinaToday()))throw Error('请填写名称，并选择今天或之后的出发日；也可以先留空。');
  const known=new Map(catalogue.map(x=>[M.key(x),x])),routes=[],services=[],seen=new Set(),days=[],entries=[];
  checked.journey.days.forEach((day,i)=>{
   const dayId='ai-day-'+(i+1);days.push({id:dayId,title:day.title});
   day.items.forEach((entry,j)=>{
    const isActivity=entry.kind==='activity',kind=entry.kind==='tour'?'route':entry.kind,refId=isActivity?'':entry.id;
    if(!isActivity&&!seen.has(M.key(entry))){const item=known.get(M.key(entry));seen.add(M.key(entry));(kind==='route'?routes:services).push({id:item.id,title:item.title,provider:item.provider,place:item.destination,priceHint:money(item)+(item.sample?'（演示）':''),sample:item.sample,reference:{kind:kind==='route'?'tour_product':'sku',id:item.id}});}
    entries.push({id:'ai-entry-'+i+'-'+j,dayId,kind,refId,title:entry.title,time:entry.time,place:entry.place,note:[entry.note,!isActivity?'待出发计划，尚未预订。':'',proposal.mode==='preset'?'预置演示安排，可自行调整。':''].filter(Boolean).join('\n')});
   });
  });
  return {kind:'plan',title,startDate,destinations:checked.journey.destinations,routes,services,itinerary:ItineraryModel.validate({days,entries},{routes,services})};
 }
 async function save(proposal,values={},active=()=>true){
  if(!(window.RoamindAccount?RoamindAccount.authenticated:client()?.signed))throw Error('请先登录，再保存待出发行程。');
  const hash=await fingerprint(proposal),sourcePlan=(proposal.mode==='preset'?'ai-demo:':'ai:')+hash;
  const existing=JourneyBooks.list().find(b=>b.sourcePlan===sourcePlan);if(existing)return existing;
  if(saving.has(sourcePlan))return saving.get(sourcePlan);
  const task=(async()=>{
   const refs=proposal.journey?.days.flatMap(d=>d.items).filter(x=>x.kind!=='activity')||[];
   let catalogue=proposal.catalogue;
   if(proposal.mode!=='preset'&&refs.length){const fresh=await loadCatalogue();if(fresh.failed)throw Error('目录暂时无法核实，草稿仍保留，请稍后重试。');catalogue=fresh.items;}
   if(!active())return null;
   const found=JourneyBooks.list().find(b=>b.sourcePlan===sourcePlan);if(found)return found;
   const data=toBook(proposal,values,catalogue),book=await JourneyBooks.create({...data,sourcePlan});if(!book)throw Error('未能保存行程，草稿仍在，请检查本机存储后重试。');client()?.changed?.();return book;
  })();saving.set(sourcePlan,task);try{return await task;}finally{saving.delete(sourcePlan);}
 }
 function gate(action){if(typeof window.requireSignedIn==='function')return window.requireSignedIn(action);if(client()?.signed)return action();client()?.account();}
 function preview(proposal,{back=()=>YouXin.open(),values={}}={}){
  let live=true;
  openSheet('确认待出发行程','<section class="aj-preview"><p class="aj-origin"></p><div class="aj-saved-summary" hidden></div><form class="aj-save-form"><div class="aj-draft-fields"><label>行程名称<input name="title" maxlength="60" required></label><label>出发日 <small>可先留空</small><input name="start" type="date"></label></div><p class="ui-status" role="status" data-tone="progress" aria-live="polite"></p><div class="aj-saved-actions" hidden></div><details class="aj-preview-itinerary" open><summary>每日安排</summary><div class="aj-preview-days"></div></details><p class="aj-fee">行程 DIY 规划免费；商品服务按各自价格结算。保存计划不会下单或占用名额。</p><button type="submit" class="aj-primary" disabled>保存为待出发行程</button></form></section>',h=>{
   const section=h.querySelector('.aj-preview'),form=h.querySelector('form'),status=h.querySelector('[role=status]'),submit=form.querySelector('[type=submit]'),actions=h.querySelector('.aj-saved-actions'),alive=()=>live&&section.isConnected;
   feedback(section.querySelector('.aj-origin'),proposal.mode==='preset'?'预置演示 · 可编辑，未调用模型':'游心建议 · 请按实际出行意愿确认',proposal.mode==='preset'?'warning':'pending');
   form.elements.title.value=values.title||proposal.journey.title;form.elements.start.value=values.startDate||'';form.elements.start.min=chinaToday();
   const days=h.querySelector('.aj-preview-days');function paintDays(items){days.replaceChildren();for(const [i,day]of items.entries()){
    const part=node('section','aj-preview-day');part.append(node('h3','',`第 ${i+1} 天 · ${day.title}`));
    for(const item of day.items){const line=node('div','aj-stop');line.append(node('strong','',[item.time,item.title].filter(Boolean).join(' · ')),node('span','',item.place),node('p','',item.note));part.append(line);}days.append(part);
   }}paintDays(proposal.journey.days);
   let busy=false;
   const saved=book=>{
    const current=JourneyBooks.get?.(book.id)||book,plan=ItineraryModel.read(current),summary=section.querySelector('.aj-saved-summary'),returnHere=()=>preview(proposal,{back});
    form.elements.title.value=current.title;form.elements.start.value=current.startDate||'';
    form.elements.title.disabled=true;form.elements.start.disabled=true;form.querySelector('.aj-draft-fields').hidden=true;
    summary.hidden=false;summary.replaceChildren(node('small','aj-origin','已保存到我的行程'),node('h2','',current.title),node('p','',current.startDate?current.startDate+' 出发':'出发日待定'),node('p','aj-note',(current.destinations||[]).join(' → ')));
    feedback(status,'计划已保存，尚未预订。需要调整时点「编辑行程」。','success');submit.textContent='已保存';submit.disabled=true;submit.hidden=true;actions.hidden=false;
    paintDays(plan.days.map(day=>({title:day.title,items:plan.entries.filter(entry=>entry.dayId===day.id)})));section.querySelector('.aj-preview-itinerary').open=false;
    actions.replaceChildren(button('编辑行程',async()=>{await closeSheet();enterPlan(current.id);}),button('分享行程',()=>window.RoamindShare?.open({kind:'journey',id:current.id,back:returnHere})),button('办了么提醒',()=>window.RoamindReminders?.open({journeyId:current.id,back:returnHere})));
   };
   feedback(status,'正在核对保存状态…','progress');status.classList.add('ui-busy');form.elements.title.disabled=true;form.elements.start.disabled=true;
   fingerprint(proposal).then(hash=>{if(!alive())return;const book=JourneyBooks.list().find(b=>b.sourcePlan===(proposal.mode==='preset'?'ai-demo:':'ai:')+hash);if(book)saved(book);else{feedback(status,'请确认行程名称、日期与安排。','pending');submit.disabled=false;form.elements.title.disabled=false;form.elements.start.disabled=false;}}).catch(()=>{if(alive())feedback(status,'暂时无法核对保存状态，请返回后重试。','error');}).finally(()=>{if(alive())status.classList.remove('ui-busy');});
   form.onsubmit=e=>{e.preventDefault();if(busy||submit.disabled)return;const input={title:form.elements.title.value.trim(),startDate:form.elements.start.value};
    gate(async()=>{if(!alive()){preview(proposal,{back,values:input});return;}if(busy)return;busy=true;submit.disabled=true;submit.classList.add('ui-busy');feedback(status,'正在核对项目并保存行程…','progress');
     try{const book=await save(proposal,input,alive);if(alive()&&book)saved(book);}catch(error){if(alive()){feedback(status,error.message,'error');submit.disabled=false;}}finally{busy=false;if(alive())submit.classList.remove('ui-busy');}
    });
   };
  },{kind:'ai-journey',back:()=>{live=false;back();},beforeClose:()=>{live=false;}});
 }
 function example(){
  const catalogue=sampleCatalogue(),chosen=catalogue.filter(p=>p.kind==='service'&&/喜洲|大理|洱海/.test(p.destination+' '+p.title)).slice(0,2),route=catalogue.find(p=>p.kind==='tour'&&/喜洲|洱海/.test(p.title+' '+p.destination));
  const data={version:1,cards:[...chosen,...(route?[route]:[])].map(p=>({kind:p.kind,id:p.id,reason:'预置展示项目，可查看原示例详情。'})),journey:{title:'洱海边的两日留白（演示）',destinations:['喜洲','洱海'],days:[{title:'先安顿，再走进街巷',items:[{kind:'activity',title:'抵达后安顿行李',place:'喜洲',note:'预置安排；先按实际抵达时间留出余量。'},...(chosen[0]?[{kind:'service',id:chosen[0].id,note:'预置项目，仅演示怎样把服务接进行程。'}]:[]),{kind:'activity',title:'街巷慢走与自由记录',place:'喜洲',note:'没有预约的留白，不产生费用或订单。'}]},{title:'湖边留白与返程',items:[{kind:'activity',title:'湖岸散步',place:'洱海',note:'按实际天气和体力调整。'},...(chosen[1]?[{kind:'service',id:chosen[1].id,note:'示例体验，实际服务需另行核实。'}]:[]),{kind:'activity',title:'核实返程与接驳',place:'大理',note:'自行核对真实车次、站点及接驳时间。'}]}]}};
  return {...M.validate(data,catalogue),catalogue,mode:'preset',text:'这是一份预置的两日行程示例，没有调用模型。你可以看看服务卡片和按天安排，再决定是否保存为自己的待出发草稿。'};
 }
 function openDIY(options={}){return gate(()=>showDIY(options));}
 function showDIY({prefill='',back}={}){
  openSheet('行程 DIY','<form class="aj-diy-form"><small class="aj-origin">和游心一起，把下一程慢慢排好</small><h3>你的下一程，想怎么走？</h3><p>规划与定制文案免费。可以只找一项服务，也可以安排整段旅行；实际服务费用按产品计算。</p><label>想去哪里，或需要什么<textarea name="brief" rows="4" maxlength="1500" placeholder="例如：从昆明出发去大理三天，想试一次手作，晚上留些空闲。" required></textarea></label><p class="aj-note">在线建议须由你授权模型处理。本机模型调用费用由你的供应商账户决定。</p><button type="submit" class="aj-primary">和游心一起安排</button><button type="button" data-example>先看预置演示</button></form>',h=>{
   const form=h.querySelector('form');form.elements.brief.value=prefill;form.onsubmit=e=>{e.preventDefault();const brief=form.elements.brief.value.trim();if(!brief)return;YouXin.open({prefill:'请帮我做免费的行程 DIY：'+brief,diy:true,back:()=>openDIY({prefill:brief,back})});};
   const demo=form.querySelector('[data-example]');demo.hidden=!client()?.demo;demo.onclick=()=>YouXin.open({example:true,diy:true,back:()=>openDIY({prefill:form.elements.brief.value,back})});
  },{kind:'ai-journey',...(back?{back}:{})});
 }
 return {prepare,complete,decorate,render,preview,openDIY,example,save,toBook,loadCatalogue,sampleCatalogue,setMemoryConsent,getRecommendationContext,filterRecommendedTours,visible:M.visible};
})();

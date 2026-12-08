window.AIJourney=(()=>{
 'use strict';
 const M=AIJourneyModel,saving=new Map(),proposalState=new WeakMap(),savedProposals=new Map(),diyDrafts=new Map(),serviceSuggestions=window.AIServiceSuggestions?.createTracker();let memoryConsent=null,explicitPreferences=[],catalogueCache=null;
 const node=(tag,cls,value,tone)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(value!=null)el.textContent=value;if(tone)el.dataset.tone=tone;return el;};
 const feedback=(el,text,tone='info')=>{el.textContent=text;el.dataset.tone=tone;el.dataset.error=String(tone==='error');};
 const button=(label,action,cls='')=>{const el=node('button',cls,label);el.type='button';el.onclick=action;return el;};
 const art=key=>typeof mediaArt==='undefined'?'':mediaArt[key]||'';
 const client=()=>typeof Client==='undefined'?null:Client;
 const owner=()=>{const c=client(),p=c?.profile?.()||{};return JSON.stringify([c?.origin||'',!!c?.signed,p.id||p.accountId||p.name||'']);};
 const moneyNode=item=>{const el=node('span','aj-price');el.innerHTML=RoamindUI.moneyTextHtml(money(item));return el;};
 const money=item=>item.priceCents==null?'费用待核实':'参考 '+RoamindUI.money(item.priceCents/100)+' / '+item.priceUnit;
 const chinaToday=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
 const deviceTimeZone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Shanghai';}catch{return 'Asia/Shanghai';}};
 const deviceToday=()=>M.clock({now:Date.now(),timeZone:deviceTimeZone()}).date;
 const originalDate=proposal=>{try{return JSON.parse(proposalState.get(proposal)?.revisionTarget?.expected||'{}').startDate||'';}catch{return '';}};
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
  const services=(window.CommerceService?.catalog?.()||[]).filter(p=>!p.published&&p.type!=='custom').map(p=>({kind:'service',id:p.id,title:p.title,destination:p.place||p.city,provider:p.provider,description:p.summary,image:art(p.image),category:p.type,duration:p.duration,priceCents:Number.isFinite(p.price)?Math.round(p.price*100):null,priceUnit:p.unit||'次',places:[p.place,({dianxi:'喜洲',shaxi:'沙溪',snow:'丽江'})[p.city]||p.city],tags:[p.type],sample:true,available:true}));
  const tours=(window.CommerceTours?.baseProducts?.()||[]).map(p=>({kind:'tour',id:p.id,title:p.title,destination:p.area||p.place,provider:p.supplier?.name,description:p.summary,image:art(p.poster||p.image),category:p.kind,duration:p.length,priceCents:Number.isFinite(p.yuan)?Math.round(p.yuan*100):null,priceUnit:p.priceUnit||'人',places:p.days?p.days.map(x=>x[1]):p.times?.map(x=>x[1]),tags:[p.kind],sample:true,available:true}));
  return M.catalogue([...services,...tours]);
 }
 async function loadCatalogue({fresh=false,passive=false}={}){
  const c=client();if(!c?.origin)return {items:[],notice:'暂时无法读取服务列表。可以先规划行程，费用和日期稍后确认。'};
  if(passive&&window.RoamindAccount&&!RoamindAccount.authenticated)return {items:[],notice:''};
  if(typeof window.requireSignedIn==='function'){let authorized=false;window.requireSignedIn(()=>{authorized=true;});if(!authorized)throw Error('请先登录，再查看可预订的服务。');}
  const account=c.profile?.()||{},cacheKey=[c.origin,c.signed,account.id||account.accountId||account.name||''].join('|');
  if(!fresh&&catalogueCache?.key===cacheKey&&Date.now()-catalogueCache.at<60000)return catalogueCache.value;
  const results=await Promise.allSettled([c.api('/catalog/search'),c.api('/tours')]),items=[],at=new Date().toISOString();
  if(results[0].status==='fulfilled')for(const p of results[0].value.items||[]){
   items.push({kind:'service',id:p.id,title:p.title,destination:p.destination,provider:p.supplier?.name||p.provider_name||'在地行家',description:p.description,image:c.media(p.details?.image_url),category:p.category,duration:p.duration_minutes?p.duration_minutes+' 分钟':'时长待核实',priceCents:p.min_price_cents,priceUnit:p.price_unit||'次',places:[p.destination],tags:p.details?.tags||[],available:['bookable','consultation'].includes(p.status),checkedAt:at,serviceType:p.details?.service_type});
  }
  if(results[1].status==='fulfilled')for(const p of results[1].value.items||[]){
   const departures=p.departures||[],prices=departures.map(x=>x.price_cents).filter(x=>Number.isSafeInteger(x)&&x>=0),days=p.itinerary||[];
   items.push({kind:'tour',id:p.id,title:p.title,destination:p.destination,provider:p.agency?.name,description:p.description,image:c.media(p.cover_url),category:p.theme||'精选路线',duration:days.length?days.length+' 天':'见班期说明',priceCents:prices.length?Math.min(...prices):null,priceUnit:'人',places:[p.destination,...days.flatMap(d=>[d.destination,...(d.stops||[]).map(s=>s.place||s.name||s.title)])],tags:[p.theme].filter(Boolean),available:departures.length>0,checkedAt:at});
  }
  const value={items:M.catalogue(items),notice:results.some(x=>x.status==='rejected')?'部分服务未能加载，当前显示已查到的项目。':'',failed:results.every(x=>x.status==='rejected')};
  if(!value.failed)catalogueCache={key:cacheKey,at:Date.now(),value};return value;
 }
 function activePlan(book,proposal){
  const itinerary=ItineraryModel.read(book);
  return {title:book.title,destinations:book.destinations||[],startDate:book.startDate||'',brief:proposal?.journey?.brief||[],assumptions:proposal?.journey?.assumptions||[],saved:true,days:itinerary.days.map(day=>({title:day.title,items:itinerary.entries.filter(e=>e.dayId===day.id).map(e=>({kind:e.kind==='route'?'tour':e.kind,...(e.refId?{id:e.refId}:{}),title:e.title,time:e.time,place:e.place,note:e.note}))}))};
 }
 function bookContext(book,proposal){
  const itinerary=ItineraryModel.read(book),incomplete=itinerary.entries.some(e=>!e.dayId||e.title.length>120||e.place.length>100||e.note.length>500)||itinerary.days.some(d=>d.title.length>80)||(book.destinations||[]).length>8;
  return {plan:activePlan(book,proposal),incomplete,target:{id:book.id,title:book.title,expected:JourneyBooks.planVersion?.(book.id)||''}};
 }
 async function savedBook(proposal){
  const state=proposalState.get(proposal),hash=await fingerprint(proposal),id=state?.savedId||savedProposals.get(hash);
  const source=(proposal.mode==='preset'?'ai-demo:':'ai:')+hash;
  return (id&&JourneyBooks.get?.(id))||JourneyBooks.list().find(b=>b.sourcePlan===source||b.aiSourcePlans?.includes(source))||null;
 }
 async function currentPlan(messages){
  for(const message of [...messages].reverse()){
   if(message.role!=='assistant'||message.partial||message.status&&message.status!=='complete'||message.contextual&&memoryConsent!==true)continue;
   const proposal=message.proposal;if(!proposal?.journey)continue;
   const state=proposalState.get(proposal),book=await savedBook(proposal);
   if(book)return bookContext(book,proposal);
   if(!message.demo)return {plan:null,target:state?.revisionTarget||null};
  }
  return {plan:null,target:null};
 }
 async function prepare(message,{device=false,messages=[],session='default',turnId='',bookId=''}={}){
  const c=client(),[settings,catalogue]=await Promise.allSettled([device?c.deviceModel('settings'):c.aiRequest('GET','/companion/settings',null),loadCatalogue()]);
  if(settings.status==='fulfilled')setMemoryConsent(settings.value.memory_consent);else memoryConsent=null;
  if(memoryConsent&&c.signed&&c.origin)try{const me=await c.api('/me');const prefs=me.customer?.preferences;explicitPreferences=(typeof prefs==='string'?JSON.parse(prefs):prefs)?.interests||[];}catch{explicitPreferences=[];}
  const context=getRecommendationContext();
  const loaded=catalogue.status==='fulfilled'?catalogue.value:{items:[],notice:'暂时无法读取服务列表，可先自行安排行程。'};
  const historyMessages=messages.map(m=>m.role==='assistant'&&!m.proposal&&M.hasProtocol(m.raw||m.text)?{...m,proposal:{...M.parse(m.raw||m.text,loaded.items),catalogue:loaded.items,mode:'model'}}:m);
  const selected=bookId&&JourneyBooks.get?.(bookId);if(bookId&&!selected)throw Error('这趟行程已不在本机，请重新选择。');
  const current=selected?bookContext(selected):await currentPlan(historyMessages),dialogue=M.dialogue(historyMessages,{allowContextual:memoryConsent===true,activePlan:current.plan});
  if(current.incomplete){delete dialogue.context.active_plan;dialogue.context.active_plan_incomplete=true;}
  const activeBook=selected||(current.target?.id&&JourneyBooks.get?.(current.target.id));
  const serviceContext=serviceSuggestions?.begin({session,owner:owner(),turnId,message,messages:historyMessages,plan:current.plan||dialogue.context.active_plan,bookId:current.target?.id||'',question:dialogue.context.previous_question,selectedServices:activeBook?.services||[],today:chinaToday()});
  const retained=(dialogue.context.active_plan?.days||[]).flatMap(d=>d.items||[]),pool=serviceContext?serviceSuggestions.filter(serviceContext,loaded.items,retained):loaded.items;
  const items=M.shortlist(pool,message,context,dialogue.context),projected=M.prompt(items,context),incomplete=dialogue.context.active_plan_incomplete;
  const notice=incomplete?'这趟行程超过单次调整范围，可到行程页分段编辑；不会用不完整建议覆盖原安排。':loaded.notice;
  const timeZone=deviceTimeZone();
  return {catalogue:items,serviceContext,context,history:dialogue.history,dialogue:dialogue.context,revisionTarget:incomplete?null:current.target,activeBookId:current.target?.id||'',mode:'model',notice,request:{journey_mode:true,journey_catalog:projected.catalogue,conversation_context:dialogue.context,client_time_zone:timeZone,...(context?{authorized_preferences:projected.authorized_preferences}:{})}};
 }
 function complete(raw,prepared,result={}){
  if(!prepared&&!M.hasProtocol(raw))return null;
  let catalogue=M.catalogue(result.journey?.catalogue||prepared?.catalogue||[]).map(item=>({...item,image:safeImage(item.image)||client()?.media(item.image)||''}));
  const parsed=M.parse(raw,catalogue);
  if(prepared?.serviceContext&&client()?.demo&&!client()?.origin)catalogue=M.catalogue([...catalogue,...sampleCatalogue().filter(x=>x.kind==='service')]);
  const serviceSuggestion=prepared?.serviceContext?serviceSuggestions.choose(prepared.serviceContext,{items:catalogue,proposal:parsed}):null;
  if(!parsed.hasProtocol&&!serviceSuggestion)return null;
  if(!parsed.hasProtocol)parsed.invalid=false;
  if(prepared?.serviceContext){const included=new Set((parsed.journey?.days||[]).flatMap(d=>d.items||[]).filter(x=>x.kind==='service').map(M.key));parsed.cards=parsed.cards.filter(ref=>ref.kind!=='service'||included.has(M.key(ref)));}
  const proposal={...parsed,catalogue,serviceSuggestion,mode:'model',notice:serviceSuggestion?.sample?'':prepared?.notice||''};
  const incomplete=prepared?.dialogue?.active_plan_incomplete===true||result.active_plan_incomplete===true||result.journey?.active_plan_incomplete===true;
  proposalState.set(proposal,{revisionTarget:parsed.intent==='revise'&&!incomplete?prepared?.revisionTarget||null:null,incompleteRevision:parsed.intent==='revise'&&incomplete,activeBookId:prepared?.activeBookId||'',serviceContext:prepared?.serviceContext});
  return proposal;
 }
 function copyText(message){
  const p=message.proposal,parts=[M.visible(message.raw||message.text||'',message.partial===true)];if(!p)return parts[0];
  if(p.journey){parts.push(p.journey.title,(p.journey.destinations||[]).join(' → '),p.journey.startDate?'出发日：'+p.journey.startDate:'出发日待定',...(p.journey.brief||[]).map(x=>'出行要求：'+x),...(p.journey.assumptions||[]).map(x=>'其他条件：'+x));p.journey.days.forEach((d,i)=>parts.push('第 '+(i+1)+' 天 · '+d.title,...d.items.map(x=>[x.time,x.title,x.place,x.note].filter(Boolean).join(' · '))));}
  const known=new Map((p.catalogue||[]).map(item=>[M.key(item),item]));for(const ref of [...(p.cards||[]),...(p.serviceSuggestion?.status==='offered'?p.serviceSuggestion.items:[])]){const item=known.get(M.key(ref));if(item)parts.push([item.sample?'示例':'目录项目',item.title,item.destination,money(item),ref.reason].filter(Boolean).join(' · '));}
  if(p.question?.text)parts.push(p.question.text);return parts.filter(Boolean).join('\n\n');
 }
 function safeImage(value){return typeof value==='string'&&(/^\/(?:art|remote-media)\//.test(value)||/^art\//.test(value)||/^data:image\/(?:png|jpeg|webp);base64,/.test(value))?value:'';}
 function openItem(item,back){
  const module=item.kind==='tour'?window.CommerceTours:window.CommerceService;
  const sameSource=item.kind!=='service'||module?.catalog?.().some(value=>value.id===item.id&&(item.sample?!value.published:value.published));
  if(sameSource&&module?.openItem?.(item.id,back))return;
  openSheet(item.title,'<article class="aj-detail"></article>',h=>{
   const host=h.querySelector('.aj-detail');host.append(node('small','aj-origin',item.sample?'示例项目':'项目详情'),node('h3','',item.title),node('p','',item.description||'具体安排请在项目目录核实。'),moneyNode(item),node('p','aj-note','请向服务方确认日期和最终费用。'));
   host.append(button(item.kind==='tour'?'查看路线':'查看行家',()=>{closeSheet();switchTo(item.kind==='tour'?'tour':'service','browse','all');},'aj-primary'));
  },{back,kind:'ai-journey'});
 }
 function card(item,reason,options){
  const el=button('',()=>{options.exit?.();openItem(item,options.back);},'aj-catalog-card');
  const image=safeImage(item.image),figure=node('span','aj-photo'+(item.kind==='tour'?' aj-photo--tour':''));
  if(image){const img=node('img');img.src=image;img.alt='';img.loading='lazy';img.onerror=()=>{img.remove();figure.append(node('span','',item.kind==='tour'?'路线':'体验'));};figure.append(img);}else figure.append(node('span','',item.kind==='tour'?'路线':'体验'));
  figure.append(node('small','aj-badge',item.sample?'示例':item.kind==='tour'?'精选路线':'在地服务'));
  const copy=node('span','aj-card-copy');copy.append(node('strong','',item.title),node('small','aj-place',[item.destination,item.duration].filter(Boolean).join(' · ')));
  if(item.provider&&item.provider!=='在地行家')copy.append(node('small','aj-place',item.provider));
  if(reason)copy.append(node('span','aj-reason',reason));const end=node('span','aj-card-end'),action=node('small','aj-card-action','查看');if(window.RoamindUI){const icon=node('span');icon.innerHTML=RoamindUI.icon('arrow',14);action.append(icon);}end.append(moneyNode(item),action);copy.append(end,node('small','aj-note',item.sample?'示例费用 · 不可据此预约':'参考费用 · 档期需核实'));
  el.append(figure,copy);return el;
 }
 function serviceRequest(suggestion,catalogue){
  const known=new Map(catalogue.map(item=>[M.key(item),item]));
  const choices=suggestion.items.map(ref=>{const item=known.get(M.key(ref));return (ref.day?'第 '+ref.day+' 天的':'')+'「'+item.title+'」';}).join('、');
  return suggestion.sample?'请参考'+choices+'的服务类型，帮我加入这份行程；这是示例，不当作真实可预约项目，请用自助安排给出预览。':'请帮我安排这些服务：'+choices+'。加入这份行程，其他安排保持不变。先给我预览，档期和最终费用待核实，不要代为预订。';
 }
 function renderServiceSuggestion(host,suggestion,catalogue,options={}){
  const section=node('section','aj-service-suggestions');section.dataset.serviceSuggestion='';host.append(section);
  const paint=()=>{
   section.replaceChildren();
   if(suggestion.status==='dismissed'){section.append(node('p','aj-note','好，这趟先按你的安排来。'));options.changed?.();return;}
   section.append(node('h4','',suggestion.sample?'这里有个服务示例，要看看怎么安排吗？':'要我帮你把服务加入行程吗？'));
   const known=new Map(catalogue.map(item=>[M.key(item),item])),grid=node('div','aj-cards');
   for(const ref of suggestion.items){const item=known.get(M.key(ref));if(item)grid.append(card(item,ref.reason,options));}section.append(grid);
   const actions=node('div','aj-service-actions');
   const request=button(suggestion.sample?'参考示例安排':'请游心安排',()=>{const prompt=serviceRequest(suggestion,catalogue);if(options.request)options.request(prompt);else options.reply?.(prompt);},'aj-service-accept');request.dataset.serviceAccept='';
   const decline=button('暂不需要',()=>{serviceSuggestions.dismiss(suggestion);paint();});decline.dataset.serviceDecline='';actions.append(request,decline);section.append(actions);options.changed?.();
  };paint();return section;
 }
 async function suggestForItinerary(host,book,{dayIndex=null,alive=()=>host.isConnected,back=()=>closeSheet()}={}){
  if(!serviceSuggestions||window.RoamindAccount&&!RoamindAccount.authenticated)return;
  try{
   const loaded=await loadCatalogue({passive:true});if(!alive()||!host.isConnected)return;
   const catalogue=loaded.items.length?loaded.items:client()?.demo&&!client()?.origin?sampleCatalogue().filter(x=>x.kind==='service'):[];
   const plan=activePlan(book),context=serviceSuggestions.begin({session:'itinerary:'+book.id,owner:owner(),turnId:JSON.stringify([book.startDate,dayIndex,plan]),message:'',plan,bookId:book.id,currentDay:dayIndex,selectedServices:book.services||[],today:chinaToday()});
   const suggestion=serviceSuggestions.choose(context,{items:catalogue});if(!suggestion)return;
   renderServiceSuggestion(host,suggestion,catalogue,{back,exit:()=>{},request:prompt=>YouXin.open({prefill:prompt,submit:true,bookId:book.id,diy:true,back})});host.hidden=false;
  }catch{/* A background directory read never opens an error sheet or blocks the itinerary. */}
 }
 function appendPlan(host,proposal,options){
  const plan=proposal.journey,state=proposalState.get(proposal)||{},box=node('section','aj-plan');box.append(node('small','aj-origin',state.revisionTarget?'行程修改':proposal.mode==='preset'?'示例行程':'行程 DIY 功能免费'),node('h3','',plan.title),node('p','aj-place',plan.destinations.join(' → ')),node('p','aj-plan-meta',plan.days.length+' 天 · '+plan.days.reduce((n,d)=>n+d.items.length,0)+' 项安排'+(plan.startDate?' · '+plan.startDate+' 出发':' · 日期待定')));
  const details=node('details','aj-plan-outline'),summary=node('summary','', '展开每日安排');details.append(summary);
  const days=node('ol','aj-days');for(const [i,day]of plan.days.entries()){const row=node('li');row.append(node('span','aj-day-number',String(i+1)),node('div',''));row.lastChild.append(node('strong','',day.title),node('small','',day.items.map(x=>x.title).join(' · ')));days.append(row);}details.append(days);box.append(details);
  const facts=[...(plan.brief||[]),...(plan.assumptions||[]).map(x=>'其他条件：'+x)];if(facts.length){const about=node('details','aj-plan-facts');about.append(node('summary','','出行条件'));const list=node('ul');facts.forEach(x=>list.append(node('li','',x)));about.append(list);box.append(about);}
  if(state.incompleteRevision){box.append(node('p','aj-note','暂时无法读取完整行程，请到行程页分段调整。','warning'));if(state.activeBookId)box.append(button('打开原行程编辑',()=>{options.exit?.();closeSheet().then(()=>enterPlan(state.activeBookId));},'aj-primary'));}
  else if(proposal.omitted)box.append(node('p','aj-note','部分项目无法确认，请重新生成行程再保存。','warning'));
  else box.append(button(state.revisionTarget?'查看修改':'预览行程',()=>{if(!window.RoamindAccount||RoamindAccount.authenticated)options.exit?.();preview(proposal,{back:options.back});},'aj-primary'));
  host.append(box);
 }
 function render(host,proposal,options={}){
  host.replaceChildren();host.classList.add('aj-proposal');
  if(proposal.mode==='preset')host.append(node('p','aj-origin','行程、项目和价格均为示例。','warning'));
  const known=new Map(proposal.catalogue.map(x=>[M.key(x),x]));
  if(proposal.question){const question=node('section','aj-question');question.append(node('strong','',proposal.question.text));const choices=node('div','aj-options');for(const item of proposal.question.options||[])choices.append(button(item.label,()=>options.reply?.(item.message)));question.append(choices);host.append(question);}
  if(proposal.journey)appendPlan(host,proposal,options);
  if(proposal.serviceSuggestion)renderServiceSuggestion(host,proposal.serviceSuggestion,proposal.catalogue,options);
  if(proposal.cards.length){
   const group=node('section','aj-recommendations');group.append(node('h4','',proposal.journey?'可以搭配的项目':'这些项目可以单独了解'));
   const items=proposal.cards.flatMap(ref=>{const item=known.get(M.key(ref));return item?[{item,reason:ref.reason}]:[];});
   const grid=node('div','aj-cards');for(const entry of items.slice(0,proposal.journey?1:2))grid.append(card(entry.item,entry.reason,options));group.append(grid);
   const rest=items.slice(proposal.journey?1:2);if(rest.length){const more=node('details','aj-more-cards');more.append(node('summary','','再看 '+rest.length+' 个项目'));const list=node('div','aj-cards');rest.forEach(x=>list.append(card(x.item,x.reason,options)));more.append(list);group.append(more);}host.append(group);
  }
  if(proposal.omitted)host.append(node('p','aj-note','有项目未在当前目录找到，已从推荐中移除。保存前还会核对一次。','warning'));
  if(proposal.invalid&&!proposal.warnings?.length)host.append(node('p','aj-note','行程内容不完整，请重新生成。','warning'));
  if((proposal.invalid||proposal.omitted)&&options.reply)host.append(button('重新生成行程',()=>options.reply('请重新整理刚才的完整安排；保留已确认的条件，未核实的商品不要加入行程。'),'aj-primary'));
  for(const warning of proposal.warnings||[])host.append(node('p','aj-note',warning,'warning'));
  if(proposal.notice&&(proposal.journey||proposal.cards.length))host.append(node('p','aj-note',proposal.notice,'warning'));
  if(proposal.followups?.length){const choices=node('div','aj-options aj-followups');for(const item of proposal.followups)choices.append(button(item.label,()=>options.reply?.(item.message)));host.append(choices);}host.hidden=!host.childElementCount;options.changed?.();
 }
 async function decorate(host,message,options={}){
  const raw=message.raw||message.text||'';if(message.role==='user'||!message.proposal&&!M.hasProtocol(raw))return;
  const region=node('div','aj-proposal');host.append(region);
  try{
   if(!message.proposal){region.append(node('p','aj-note ui-busy','正在核对记录里的项目…','progress'));const loaded=await loadCatalogue();if(options.alive&&!options.alive()||!region.isConnected)return;message.proposal={...M.parse(raw,loaded.items),catalogue:loaded.items,mode:'model',notice:loaded.notice};}
   if(options.alive&&!options.alive()||!region.isConnected)return;render(region,message.proposal,options);
  }catch{if(region.isConnected){region.replaceChildren(node('p','aj-note','项目暂未核实，回复文字仍然保留。','error'));options.changed?.();}}
 }
 async function fingerprint(proposal){
  const p=proposal.journey,journey=p?{title:p.title,destinations:p.destinations,days:p.days,...(p.startDate?{startDate:p.startDate}:{}),...(p.brief?.length?{brief:p.brief}:{}),...(p.assumptions?.length?{assumptions:p.assumptions}:{})}:p;
  const bytes=new TextEncoder().encode(JSON.stringify({mode:proposal.mode,journey}));
  const result=await crypto.subtle.digest('SHA-256',bytes);return Array.from(new Uint8Array(result),x=>x.toString(16).padStart(2,'0')).join('');
 }
 function toBook(proposal,values,catalogue){
  if(!proposal.journey)throw Error('这份安排尚未完整生成，请重新整理后再保存。');
  if(proposal.omitted)throw Error('有项目尚未核实，请重新整理完整草稿后再保存。');
  const checked=M.validate({version:1,cards:proposal.cards,journey:proposal.journey},catalogue);
  if(!checked.journey||checked.omitted)throw Error('有项目的目录状态已变化，请重新生成或核实草稿。');
  const title=M.text(values.title||checked.journey.title,60),startDate=Object.hasOwn(values,'startDate')?values.startDate:checked.journey.startDate||'';
  if(!title||startDate&&(!ItineraryModel.dateFor(startDate,0)||startDate<deviceToday()&&startDate!==originalDate(proposal)))throw Error('请填写名称，新出发日请选择设备所在时区的今天或之后；已开始行程可以保留原日期，也可以留空。');
  const known=new Map(catalogue.map(x=>[M.key(x),x])),routes=[],services=[],seen=new Set(),days=[],entries=[];
  checked.journey.days.forEach((day,i)=>{
   const dayId='ai-day-'+(i+1);days.push({id:dayId,title:day.title});
   day.items.forEach((entry,j)=>{
    const isActivity=entry.kind==='activity',kind=entry.kind==='tour'?'route':entry.kind,refId=isActivity?'':entry.id;
    if(!isActivity&&!seen.has(M.key(entry))){const item=known.get(M.key(entry));seen.add(M.key(entry));(kind==='route'?routes:services).push({id:item.id,title:item.title,provider:item.provider,place:item.destination,priceHint:money(item)+(item.sample?'（演示）':''),sample:item.sample,reference:{kind:kind==='route'?'tour_product':'sku',id:item.id}});}
    entries.push({id:'ai-entry-'+i+'-'+j,dayId,kind,refId,title:entry.title,time:entry.time,place:entry.place,note:[entry.note,!isActivity&&!entry.note?.includes('待出发计划，尚未预订。')?'待出发计划，尚未预订。':'',proposal.mode==='preset'&&!entry.note?.includes('示例安排，可以修改。')?'示例安排，可以修改。':''].filter(Boolean).join('\n')});
   });
  });
  return {kind:'plan',title,startDate,destinations:checked.journey.destinations,routes,services,itinerary:ItineraryModel.validate({days,entries},{routes,services})};
 }
 async function save(proposal,values={},active=()=>true){
  if(!(window.RoamindAccount?RoamindAccount.authenticated:client()?.signed))throw Error('请先登录，再保存待出发行程。');
  const state=proposalState.get(proposal)||{};if(state.incompleteRevision)throw Error('没有拿到完整的原行程，请到行程页分段调整。');
  const rememberServices=book=>{serviceSuggestions?.linkPlan({context:proposal.serviceSuggestion?.context||state.serviceContext,plan:proposal.journey,bookId:book.id,bookPlan:activePlan(book)});return book;};
  const hash=await fingerprint(proposal),sourcePlan=(proposal.mode==='preset'?'ai-demo:':'ai:')+hash,existing=await savedBook(proposal);if(existing)return rememberServices(existing);
  const target=state.revisionTarget,key=target?'revise:'+target.id+':'+hash:sourcePlan;
  if(target&&!target.expected)throw Error('未能确认原行程的版本，请重新打开后再调整。');
  if(saving.has(key))return saving.get(key);
  const task=(async()=>{
   const refs=proposal.journey?.days.flatMap(d=>d.items).filter(x=>x.kind!=='activity')||[];
   let catalogue=proposal.catalogue;
   if(proposal.mode!=='preset'&&refs.length){const fresh=await loadCatalogue({fresh:true});if(fresh.failed)throw Error('目录暂时无法核实，草稿仍保留，请稍后重试。');catalogue=fresh.items;}
   if(!active())return null;
   const found=await savedBook(proposal);if(found)return rememberServices(found);if(!active())return null;
   const data=toBook(proposal,values,catalogue),book=target?JourneyBooks.revisePlan(target.id,{...data,aiSourcePlan:sourcePlan},target.expected):await JourneyBooks.create({...data,sourcePlan});
   if(!book)throw Error('未能保存行程，草稿仍在，请检查本机存储后重试。');proposalState.set(proposal,{...state,savedId:book.id});savedProposals.set(hash,book.id);rememberServices(book);window.ItineraryView?.refresh?.(book.id);client()?.changed?.();return book;
  })();saving.set(key,task);try{return await task;}finally{saving.delete(key);}
 }
 function gate(action){if(typeof window.requireSignedIn==='function')return window.requireSignedIn(action);if(client()?.signed)return action();client()?.account();}
 function revisionChanges(proposal,values){
  const target=proposalState.get(proposal)?.revisionTarget;if(!target)return [];
  const before=JSON.parse(target.expected),after=toBook(proposal,values,proposal.catalogue),changes=[],details=[];
  if(before.title!==after.title)changes.push('名称：'+before.title+' → '+after.title);
  if((before.startDate||'')!==after.startDate)changes.push('出发日：'+(before.startDate||'待定')+' → '+(after.startDate||'待定'));
  const entry=e=>[e.kind,e.refId||'',e.title,e.time,e.place,e.note],old=before.itinerary,newPlan=after.itinerary,changed=[];
  for(let i=0;i<Math.max(old.days.length,newPlan.days.length);i++){
   const a=old.days[i],b=newPlan.days[i],left=a?{title:a.title,items:old.entries.filter(e=>e.dayId===a.id).map(entry)}:null,right=b?{title:b.title,items:newPlan.entries.filter(e=>e.dayId===b.id).map(entry)}:null;
   if(JSON.stringify(left)!==JSON.stringify(right)){
    changed.push('第 '+(i+1)+' 天'+(!a?'（新增）':!b?'（移除）':''));
    const oldItems=a?old.entries.filter(e=>e.dayId===a.id):[],newItems=b?newPlan.entries.filter(e=>e.dayId===b.id):[];
    for(let j=0;j<Math.max(oldItems.length,newItems.length);j++){
     const previous=oldItems[j],next=newItems[j];if(previous&&next&&JSON.stringify(entry(previous))===JSON.stringify(entry(next)))continue;
     const label=x=>[x.time,x.title,x.place].filter(Boolean).join(' · '),prefix='第 '+(i+1)+' 天：';
     details.push(!previous?prefix+'新增「'+label(next)+'」':!next?prefix+'移除「'+label(previous)+'」':label(previous)!==label(next)?prefix+label(previous)+' → '+label(next):prefix+next.title+'的安排说明调整为「'+next.note.slice(0,100)+(next.note.length>100?'…':'')+'」');
    }
   }
  }
  if(changed.length)changes.push('安排变化：'+changed.join('、'));
  const key=e=>[e.kind,e.refId||'',e.title,e.place].join('\u0001'),counts=new Map();old.entries.forEach(e=>counts.set(key(e),(counts.get(key(e))||0)+1));let added=0;
  newPlan.entries.forEach(e=>{const k=key(e),n=counts.get(k)||0;if(n)counts.set(k,n-1);else added++;});const removed=[...counts.values()].reduce((n,v)=>n+v,0);
  changes.push('新增 '+added+' 项 · 移除 '+removed+' 项');if(!changed.length)changes.push('每日安排未变化');return {summary:changes,details};
 }
 function preview(proposal,{back=()=>YouXin.open(),values={}}={}){
  if(window.RoamindAccount&&!RoamindAccount.authenticated)return window.requireSignedIn(null,{v:1,action:proposal.mode==='preset'?'ai-example':'ai-chat'});
  let live=true,guard;const state=proposalState.get(proposal)||{},target=state.revisionTarget;
  openSheet(target?'确认这次行程调整':'确认行程','<section class="aj-preview"><p class="aj-origin"></p><div class="aj-saved-summary" hidden></div><form class="aj-save-form"><div class="aj-draft-fields"><label>行程名称<input name="title" maxlength="60" required></label><label>出发日 <small>可先留空</small><input name="start" type="date"></label></div><aside class="aj-revision-summary" hidden></aside><p class="ui-status" role="status" data-tone="progress" aria-live="polite"></p><div class="aj-saved-actions" hidden></div><details class="aj-preview-itinerary"><summary>查看每日安排</summary><div class="aj-preview-days"></div></details><div class="aj-preview-footer"><p class="aj-fee">行程 DIY 功能免费。实际服务费用另行核实，保存计划不会下单或占用名额。</p><button type="submit" class="aj-primary" disabled>保存行程</button></div></form></section>',h=>{
   const section=h.querySelector('.aj-preview'),form=h.querySelector('form'),status=h.querySelector('[role=status]'),submit=form.querySelector('[type=submit]'),actions=h.querySelector('.aj-saved-actions'),alive=()=>live&&section.isConnected;
   feedback(section.querySelector('.aj-origin'),target?'将更新已保存的《'+target.title+'》，请核对变化。':proposal.mode==='preset'?'可编辑的示例行程':'请核对出行日期和每天的安排。',proposal.mode==='preset'?'warning':'pending');
   form.elements.title.value=values.title??proposal.journey.title;form.elements.start.value=values.startDate??proposal.journey.startDate??'';
   const today=deviceToday(),oldDate=originalDate(proposal);form.elements.start.min=oldDate&&oldDate<today?oldDate:today;
   if(oldDate&&oldDate<today)form.elements.start.closest('label').querySelector('small').textContent='可保留原出发日；改期请选择今天或之后';
   const days=h.querySelector('.aj-preview-days');function paintDays(items){days.replaceChildren();for(const [i,day]of items.entries()){
    const part=node('details','aj-preview-day');part.append(node('summary','',`第 ${i+1} 天 · ${day.title} · ${day.items.length} 项`));
    for(const item of day.items){const line=node('div','aj-stop');line.append(node('strong','',[item.time,item.title].filter(Boolean).join(' · ')),node('span','',item.place));if(item.note)line.append(node('p','',item.note));part.append(line);}days.append(part);
   }}paintDays(proposal.journey.days);
   const input=()=>({title:form.elements.title.value.trim(),startDate:form.elements.start.value});
   function paintChanges(){
    if(!target)return;const box=section.querySelector('.aj-revision-summary');box.hidden=false;box.replaceChildren(node('strong','','修改详情'));
    try{const diff=revisionChanges(proposal,input()),list=node('ul');diff.summary.forEach(text=>list.append(node('li','',text)));box.append(list);const items=node('ol','aj-change-list');diff.details.slice(0,3).forEach(text=>items.append(node('li','',text)));if(items.childElementCount)box.append(items);if(diff.details.length>3){const more=node('details','aj-more-changes');more.append(node('summary','','另有 '+(diff.details.length-3)+' 处项目变化'));const rest=node('ol','aj-change-list');diff.details.slice(3).forEach(text=>rest.append(node('li','',text)));more.append(rest);box.append(more);}}catch(error){box.append(node('p','aj-note',error.message,'warning'));}
   }
   paintChanges();form.addEventListener('input',paintChanges);
   let busy=false;
   const saved=book=>{
    guard?.saved();guard?.dispose();guard=null;
    const current=JourneyBooks.get?.(book.id)||book,plan=ItineraryModel.read(current),summary=section.querySelector('.aj-saved-summary'),returnHere=()=>preview(proposal,{back});
    form.elements.title.value=current.title;form.elements.start.value=current.startDate||'';
    form.elements.title.disabled=true;form.elements.start.disabled=true;form.querySelector('.aj-draft-fields').hidden=true;section.querySelector('.aj-revision-summary').hidden=true;
    summary.hidden=false;summary.replaceChildren(node('small','aj-origin',target?'调整已保存到原行程':'已保存到我的行程'),node('h2','',current.title),node('p','',current.startDate?current.startDate+' 出发':'出发日待定'),node('p','aj-note',(current.destinations||[]).join(' → ')));
    feedback(status,target?'这次调整已保存，没有新增另一趟行程。':'计划已保存，尚未预订。需要调整时点「编辑行程」。','success');submit.textContent='已保存';submit.disabled=true;submit.hidden=true;actions.hidden=false;section.querySelector('.aj-preview-footer').hidden=true;
    paintDays(plan.days.map(day=>({title:day.title,items:plan.entries.filter(entry=>entry.dayId===day.id)})));section.querySelector('.aj-preview-itinerary').open=false;
    actions.replaceChildren(button('编辑行程',async()=>{await closeSheet();enterPlan(current.id);}),button('分享行程',()=>window.RoamindShare?.open({kind:'journey',id:current.id,back:returnHere})),button('行程提醒',()=>window.RoamindReminders?.open({journeyId:current.id,back:returnHere})));
   };
   async function saveChanges(){
    if(busy||!alive())return false;busy=true;submit.disabled=true;submit.classList.add('ui-busy');feedback(status,target?'正在核对原行程并保存调整…':'正在核对项目并保存行程…','progress');
    try{const book=await save(proposal,input(),alive);if(!alive()||!book)return false;saved(book);return true;}
    catch(error){if(alive()){feedback(status,error.message,'error');submit.disabled=false;}return error.message;}
    finally{busy=false;if(alive())submit.classList.remove('ui-busy');}
   }
   feedback(status,'正在核对保存状态…','progress');status.classList.add('ui-busy');form.elements.title.disabled=true;form.elements.start.disabled=true;
   Promise.all([fingerprint(proposal),savedBook(proposal)]).then(([hash,book])=>{
    if(!alive())return;if(book){saved(book);return;}
    if(state.incompleteRevision){feedback(status,'原行程没有完整提供，请返回行程页分段编辑。','warning');return;}
    feedback(status,target?'核对这些变化后，再更新原行程。':'请确认行程名称、日期与安排。','pending');submit.textContent=target?'确认更新这趟行程':'保存行程';submit.disabled=false;form.elements.title.disabled=false;form.elements.start.disabled=false;
    guard=JournalEditor.protectForm(form,{key:'roamind.ai-preview.'+hash,draft:'memory',read:input,write:value=>{form.elements.title.value=value.title||proposal.journey.title;form.elements.start.value=value.startDate||'';paintChanges();},save:saveChanges,status,title:'行程草稿还没保存',message:target?'可以保存这次调整，或暂存本次会话的草稿。':'先保存行程，或把修改暂存在本次会话里。'});
   }).catch(()=>{if(alive())feedback(status,'暂时无法核对保存状态，请返回后重试。','error');}).finally(()=>{if(alive())status.classList.remove('ui-busy');});
   form.onsubmit=e=>{e.preventDefault();if(busy||submit.disabled)return;const value=input();gate(()=>{if(!alive()){preview(proposal,{back,values:value});return;}guard?guard.save():saveChanges();});};
  },{kind:'ai-journey',back:()=>guard?guard.run(()=>{live=false;back();},'back'):(live=false,back()),beforeClose:async reason=>{if(guard&&!await guard.requestLeave(reason))return false;live=false;return true;},onClose:()=>guard?.dispose()});
 }
 function example(){
  const catalogue=sampleCatalogue(),chosen=catalogue.filter(p=>p.kind==='service'&&/喜洲|大理|洱海/.test(p.destination+' '+p.title)).slice(0,2),route=catalogue.find(p=>p.kind==='tour'&&/喜洲|洱海/.test(p.title+' '+p.destination));
  const data={version:1,cards:[...chosen,...(route?[route]:[])].map(p=>({kind:p.kind,id:p.id,reason:'可查看示例项目的详细安排。'})),journey:{title:'洱海边的两日游（演示）',destinations:['喜洲','洱海'],days:[{title:'先安顿，再走进街巷',items:[{kind:'activity',title:'抵达后安顿行李',place:'喜洲',note:'请按抵达时间调整当天安排。'},...(chosen[0]?[{kind:'service',id:chosen[0].id,note:'示例项目，可加入行程。'}]:[]),{kind:'activity',title:'街巷慢走与自由记录',place:'喜洲',note:'自由活动，无需预约。'}]},{title:'湖边散步与返程',items:[{kind:'activity',title:'湖岸散步',place:'洱海',note:'按实际天气和体力调整。'},...(chosen[1]?[{kind:'service',id:chosen[1].id,note:'示例体验，实际服务需另行核实。'}]:[]),{kind:'activity',title:'核实返程与接驳',place:'大理',note:'自行核对真实车次、站点及接驳时间。'}]}]}};
  return {...M.validate(data,catalogue),catalogue,mode:'preset',text:'这是一份两日示例行程。可以查看每天的安排，修改后保存。'};
 }
 function openDIY(options={}){return typeof window.requireSignedIn==='function'?window.requireSignedIn(()=>showDIY(options),{v:1,action:'ai-diy'}):gate(()=>showDIY(options));}
 function showDIY(options={}){
  const {back}=options;let mode=options.mode||'';
  mode=['day','full'].includes(mode)?mode:'';
  const c=client(),profile=c?.profile?.()||{},owner=JSON.stringify([c?.origin||'',!!c?.signed,profile.id||profile.accountId||profile.name||'']);
  const prefill=Object.hasOwn(options,'prefill')?String(options.prefill||''):diyDrafts.get(owner)||'';
  const placeholder=mode==='day'
   ?'例：喜洲、洱海西岸 · 1天慢游 · 上午拍稻田，下午去码头看日落，需要包车'
   :'例：大理、喜洲、沙溪 · 3天2晚 · 2人慢游，想住小院和拍写真，不赶早';
  const templates=mode==='day'
   ?['喜洲、洱海西岸 · 1天 · 上午逛古镇和稻田，下午湖边看落日','沙溪古镇 · 1天 · 慢逛寺登街与玉津桥，想约当地向导讲解','丽江、蓝月谷 · 1天 · 需要往返包车，下午回古城喝咖啡']
   :['大理、喜洲、沙溪 · 3天2晚 · 2人慢游，想住白族小院并看洱海日落','丽江、玉湖村、蓝月谷 · 2天1晚 · 轻松看雪山，需要半日包车','喜洲、沙溪 · 4天3晚 · 亲子出行，安排手作拓印和古镇轻旅拍'];
  const guideHtml='<div class="aj-diy-guide">'+
   '<strong>填写指引</strong>'+
   '<ul>'+
    '<li><b>怎么写：</b>依次写清「目的地 + 天数/日期 + 节奏或偏好」即可自动生成分日路线</li>'+
    '<li><b>分隔符号：</b>多个地点用顿号「<b>、</b>」或空格隔开，不同需求用逗号「<b>，</b>」或「<b>·</b>」隔开</li>'+
   '</ul>'+
   '<div class="aj-diy-chips" role="group" aria-label="一键填入行程模板">'+
    templates.map(t=>'<button type="button" data-diy-tpl="'+t.replace(/"/g,'&quot;')+'">'+t.split(' · ').slice(0,2).join(' · ')+'</button>').join('')+
   '</div>'+
  '</div>';
  openSheet('行程 DIY','<form class="aj-diy-form"><h3>'+(mode==='day'?'规划一天':mode==='full'?'规划多日行程':'规划行程')+'</h3><p>规划免费，住宿、用车等服务另行计费。</p>'+guideHtml+'<label>想去哪里，或需要什么<textarea name="brief" rows="4" maxlength="1500" placeholder="'+placeholder+'" required></textarea></label><p class="aj-note">在线建议须由你授权模型处理。你连接的模型如有调用费用，按供应商账户规则计算。</p><button type="submit" class="aj-primary">生成行程</button><button type="button" data-example>查看示例</button></form>',h=>{
   const form=h.querySelector('form'),input=form.elements.brief;input.value=prefill;const remember=()=>diyDrafts.set(owner,input.value);input.oninput=remember;remember();
   form.querySelectorAll('[data-diy-tpl]').forEach(btn=>btn.onclick=()=>{input.value=btn.dataset.diyTpl;remember();input.focus({preventScroll:true});});
   form.onsubmit=e=>{e.preventDefault();remember();const brief=input.value.trim();if(!brief)return;YouXin.open({prefill:brief,diy:true,diyScope:mode,back:()=>openDIY({prefill:input.value,mode,back})});};
   const demo=form.querySelector('[data-example]');demo.hidden=!client()?.demo;demo.onclick=()=>YouXin.open({example:true,diy:true,diyScope:mode,back:()=>openDIY({prefill:form.elements.brief.value,mode,back})});
  },{kind:'ai-journey',...(back?{back}:{})});
 }
 return {prepare,complete,decorate,render,preview,openDIY,example,save,toBook,copyText,loadCatalogue,sampleCatalogue,suggestForItinerary,setMemoryConsent,getRecommendationContext,filterRecommendedTours,visible:M.visible};
})();

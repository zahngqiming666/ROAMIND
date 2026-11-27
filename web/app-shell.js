import {renderProfileTravel} from './profile-travel.js';
import {dockIcon} from './dock-icons.js';
import {avatarMarkup} from './profile-avatar.js';
// The visitor shell separates private memories from travel commerce and operations.
const paths={
 moments:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V10Z',
 history:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 6v7H7',
 journeys:'M5 3h13a2 2 0 0 1 2 2v16H6a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2Zm1 0v18M10 7h6M10 11h4',
 memories:'M4 7H1V4M2 7a10 10 0 1 1 0 10M12 6v6l4 2',
 travel:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM16 8l-3 5-5 3 3-5 5-3Z',
 profile:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21v-2a8 8 0 0 1 16 0v2',
 message:'M4 3h16v13H9l-5 5V3ZM8 7h8M8 11h5',
 work:'M3 7h18v14H3zM8 7V3h8v4M3 13h18M10 11h4v4h-4z',
 plus:'M12 5v14M5 12h14', arrow:'M5 12h14M14 7l5 5-5 5',
 search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0ZM15 15l6 6',
 leaf:'M5 19C-1 6 8 3 21 3c0 13-3 22-16 16Zm0 0L17 7',
 tours:'M6 7h12l2 14H4L6 7ZM9 7V5a3 3 0 0 1 6 0v2',
 services:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2c5 5 5 15 0 20-5-5-5-15 0-20Z',
 assistant:'M12 3c0 5-4 9-9 9 5 0 9 4 9 9 0-5 4-9 9-9-5 0-9-4-9-9Z',
};
export const shellIcon=(name,size=20)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.leaf}"/></svg>`;
const destinations=[['moments','回忆'],['tours','跟团'],['services','游心服务']];
export function shellArea(page){if(['home','moments','moment','record-history'].includes(page))return 'moments';if(page==='journeys'||page.startsWith('journey-')||page==='journey'||page.startsWith('memor'))return 'journeys';if(['profile','profile-settings','my-orders','privacy','journal-settings'].includes(page))return 'profile';if(['admin','studio','operations','service-admin','content-admin','supplier'].includes(page))return 'work';if(page==='tours'||page.startsWith('tour-')||page==='tour')return 'tours';return 'services';}
function routeLink(key,label,active,customer){return `<a class="yx-dock-item ${active===key?'is-current':''}" href="#${key}" aria-label="${label}" title="${label}" ${active===key?'aria-current="page"':''}>${key==='profile'?avatarMarkup(customer,'yx-dock-avatar'):dockIcon(key)}<span>${label}</span></a>`;}
export function appHeader(page,state){
 if(page==='moment'||page==='assistant'||page==='profile'||page==='tour')return '<a class="yx-skip" href="#yx-main">跳到内容</a>';
 const unread=Number.isSafeInteger(state?.assistantUnreadCount)&&state.assistantUnreadCount>0?state.assistantUnreadCount:0;
 const contextual={
  'profile-settings':['profile','我的','设置'], 'profile-support':['profile','我的','联系与帮助'], 'my-orders':['profile','我的','我的订单'],
  'privacy':['profile-settings','设置','隐私授权'], 'messages':['profile','我的','消息'], 'tickets':['profile-support','联系与帮助','投诉与建议'],
  'reviews':['profile','我的','我的评价'], 'trips':['profile','我的','行程档案'], 'service-orders':['profile','我的','在地预约'],
  'tour-records':['profile','我的','跟团记录'], 'tour-order':['tour-records','跟团记录','跟团订单'], 'service-order':['service-orders','在地预约','预约详情'],
  'service-request':['services','游心服务','预约需求'], 'travel-records':['profile','我的','旅行安排'], 'journey-shares':['journeys','手账','分享管理'],
  'memories':['profile','我的','我的回忆'], 'memory':['memories','我的回忆','整理稿'], 'memory-search':['memories','我的回忆','查找片刻'],
  'memory-settings':['memories','我的回忆','回忆偏好'], 'memory-year':['memories','我的回忆','年度回望'], 'memory-exports':['memories','我的回忆','我的导出'],
  'memory-import':['memories','我的回忆','导入片刻'], 'journey-invites':['profile?view=ours','分享与同行','共同旅程'],
  'journey-invite':['journey-invites','共同旅程','邀请详情'], 'journey-services':['profile','我的','服务关联与收藏'],
  'journey-plan':['journeys','手账','私人计划'], 'journey-copy':['journeys','手账','复用计划'],
  'journey-share-view':['journey-shares','分享管理','分享内容'], 'journey-share-report':['journey-shares','分享管理','内容反馈'],
  'catalog':['services','游心服务','在地体验'], 'media-library':['profile','我的','业务附件'],
  'payment':['my-orders','我的订单','支付与核验'], 'tour-aftercare':['tour-records','跟团记录','跟团售后'],
  'my-discoveries':['profile','我的','我的发现'], 'rewards':['profile','我的','奖励记录']
 }[page];
 if(contextual){
  const [href,parent,label]=contextual;
  return '<header class="rm-interior-bar"><a class="rm-return" href="#'+href+'" aria-label="返回'+parent+'"><span aria-hidden="true">‹</span>'+parent+'</a><span>'+label+'</span><a class="yx-assistant-entry" href="#assistant" aria-label="问问游心'+(unread?'，有 '+unread+' 条未读消息':'')+'">'+shellIcon('message',21)+(unread?'<span class="sx-assistant-unread" aria-hidden="true"></span>':'')+'</a></header>';
 }
 const memory=page==='journeys'||page==='journey'||page.startsWith('memory')||page==='memories';
 const tabs='<a href="#moments" class="rm-journal-signature" aria-label="游心，回到记录">游心 <small>ROAMIND</small></a>';
 const title=page==='profile'?'我的':page==='my-orders'?'我的订单':page==='profile-settings'?'设置':shellArea(page)==='tours'?'跟团旅行':'游心服务';
 const center=['home','moments','journeys','journey','record-history'].includes(page)||memory?tabs:'<span class="sx-header-title">'+title+'</span>';
 const menu='<a class="yx-brand" href="#memory-search" aria-label="游心 · 搜索记录"><img src="/brand/roamind-mark.svg" alt=""></a>';
 return '<header class="yx-topbar">'+menu+center+'<div class="roamind-header-tools"><a class="roamind-profile" href="#profile" aria-label="我的">'+avatarMarkup(state?.me?.customer,'yx-dock-avatar')+'</a><a class="yx-assistant-entry" href="#assistant" aria-label="问问游心'+(unread?'，有 '+unread+' 条未读消息':'')+'"><svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.4-4A8.5 8.5 0 1 1 20 11.5Z"/><path d="M8 11h.01M12 11h.01M16 11h.01"/></svg>'+(unread?'<span class="sx-assistant-unread" aria-hidden="true"></span>':'')+'<span class="sr-only">问问游心</span></a></div></header>';
}
export function appMobileNav(page,state){
 const active=shellArea(page);if(['moment','assistant'].includes(page)||active==='work')return '';
 return '<div class="yx-dock-wrap sx-reference-dock"><nav class="yx-bottom-nav" aria-label="主要导航">'+destinations.map(([key,label])=>routeLink(key,label,active==='journeys'?'moments':active,state?.me?.customer)).join('')+'</nav><button type="button" class="sx-record-button" data-action="jx-record" aria-label="记录" title="记录">'+dockIcon('record',26)+'</button></div>';
}

export async function travelPage(C){
 const {api,esc}=C;const result=await api('/catalog/search?sort=recommended'),cards=result.items.slice(0,12);
 return `<main id="yx-main" class="yx-travel" data-travel-screen><nav class="yx-travel-filters" aria-label="旅行方式"><a href="#catalog">在地体验</a><a href="#tours">精选跟团</a><a href="#service-request/single">按需服务</a><a href="#diy-full">定制旅行</a></nav><section class="yx-travel-wall" aria-label="旅行灵感与真实服务"><a class="yx-travel-lead" href="#diy-full"><img src="/images/v13/shaxi-old-town.jpg" alt="旅行灵感 · 云南沙溪古镇"><span class="yx-photo-source">旅行灵感 · 沙溪</span><div><span>让下一程慢一点</span><h1>走出去。<br>遇见生活。</h1><span class="yx-lead-cta">定制旅行 ${shellIcon('arrow',20)}</span></div></a><a class="yx-travel-paper yx-paper-lime" href="#service-request/single"><span>属于你的节奏</span><h2>半天，<br>也可以是一趟旅行。</h2><span>找一项在地服务 ${shellIcon('arrow',18)}</span></a>${cards.map((item,i)=>`<a class="yx-experience ${item.details?.image_url?'':'yx-paper-'+['blue','coral','moss'][i%3]}" href="#catalog" data-action="experience" data-id="${esc(item.id)}">${item.details?.image_url?`<img src="${esc(item.details.image_url)}" alt="${esc(item.title)}" loading="lazy">`:''}<div><span>${esc(item.destination)}</span><h2>${esc(item.title)}</h2><p>${item.min_price_cents==null?'价格待询问':'参考 ¥'+(item.min_price_cents/100).toLocaleString('zh-CN')}</p></div></a>`).join('')}${!cards.length?'<div class="yx-travel-paper yx-paper-blue"><span>在地体验</span><h2>好的安排，<br>从认真核实开始。</h2><p>目前没有已核验的服务可展示。可以先留下需求，等待日期、价格和服务确认。</p></div>':''}</section><details class="yx-travel-archive"><summary>出行与服务记录 ${shellIcon('arrow',16)}</summary><nav><a href="#travel-records">我的需求与订单</a><a href="#trips">原有行程与手账</a><a href="#tour-records">跟团订单</a><a href="#service-orders">在地服务订单</a><a href="#discovery">推荐在地发现</a><a href="/images/v13/photo-credits.json" target="_blank" rel="noopener">摄影署名</a></nav></details></main>`;
}

export async function profilePage(C){ return renderProfileTravel(C); }

let installed=false;
export function installAppMotion(){
 if(installed||typeof window==='undefined')return;installed=true;
 document.addEventListener('click',event=>{
  const button=event.target.closest?.('[data-action="rm-tour-section"]');
  if(!button)return;
  const target=document.getElementById(button.dataset.id);
  if(!target)return;
  if(target.tagName==='DETAILS')target.open=true;
  target.scrollIntoView({block:'start',behavior:'instant'});
  (target.querySelector('summary')||target).focus({preventScroll:true});
 });


 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 document.addEventListener('click',event=>{for(const menu of document.querySelectorAll('.yx-account-menu[open]'))if(!menu.contains(event.target))menu.open=false;});
 document.addEventListener('keydown',event=>{if(event.key==='Escape')for(const menu of document.querySelectorAll('.yx-account-menu[open]'))menu.open=false;});
 document.addEventListener('click',event=>{if(!event.target.closest('.yx-skip'))return;event.preventDefault();const main=document.querySelector('#youxin-root main');if(main){main.tabIndex=-1;main.focus();main.scrollIntoView({block:'start'});}});
 document.addEventListener('pointerdown',event=>{const target=event.target.closest('button:not(:disabled),.yx-record');if(!target||reduced.matches)return;target.animate([{transform:'scale(1)'},{transform:'scale(.98)'},{transform:'scale(1)'}],{duration:160,easing:'ease-out'});},{passive:true});
}

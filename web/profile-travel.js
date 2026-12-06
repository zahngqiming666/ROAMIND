import {mediaMarkup} from './journey-media.js';
import {appearanceChoicesMarkup,setAppearance} from './app-appearance.js';
import {avatarMarkup} from './profile-avatar.js';

// Keep only navigation state in memory. Every visit reauthorizes the collections;
// private journey content is never cached by the profile page.
let view={owner:null,picking:false,windows:{journeys:24,treasures:24,picker:24}};
const icons={
 orders:'M7 3h10v3h4v15H3V6h4V3ZM7 6h10M8 11h8M8 15h5',
 share:'M12 16V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3',
 search:'M16 10a6 6 0 1 1-12 0 6 6 0 0 1 12 0Zm-1 5 6 6',
 settings:'m9 3-1 3-3 1-2 5 2 5 3 1 1 3h6l1-3 3-1 2-5-2-5-3-1-1-3H9ZM16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
 appearance:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18',
 plus:'M12 4v16M4 12h16', arrow:'m9 5 7 7-7 7',
 travel:'M5 4h14v17H5zM9 4v17M12 8h4M12 12h4',
 lock:'M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4',
 bookmark:'M6 3h12v18l-6-4-6 4V3Z', close:'m6 6 12 12M18 6 6 18'
};
const icon=(name,size=24)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]||icons.travel}"/></svg>`;
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ownerOf=C=>C.state.me?.customer?.id||null;
function scope(C){const owner=ownerOf(C);if(view.owner!==owner)view={owner,picking:false,windows:{journeys:24,treasures:24,picker:24}};return view;}
function assertOwner(C,owner){if(!owner||owner!==ownerOf(C))throw new Error('账号已变化，请重新打开当前账号的个人页');}
async function request(C,owner,path,method='GET',body){assertOwner(C,owner);const value=await C.api(path,method,body);assertOwner(C,owner);return value;}
const query=()=>new URLSearchParams(globalThis.location?.hash?.split('?')[1]||'');
const currentTab=()=>query().get('tab')==='treasures'?'treasures':'journeys';
const count=value=>Number.isSafeInteger(value)&&value>=0?String(value):'—';
const nameOf=item=>item.title||item.destination||'未命名旅程';
const journeyHref=item=>'#'+(item.source_type==='copy'?'journey-plan':'journey')+'/'+encodeURIComponent(item.id);
const action=(text,name,extra='',classes='pt-small-button')=>`<button type="button" class="${classes}" data-action="pt-${name}" ${extra}>${text}</button>`;
function topControls(signedIn=true){return `<div class="pt-top-controls">${signedIn?`<nav class="pt-share-toolbar" aria-label="分享与同行"><a class="pt-tool" href="#profile?view=ours" aria-label="分享与同行">${icon('share')}</a></nav>`:'<span></span>'}<nav class="pt-top-right" aria-label="外观与设置">${action(icon('appearance',20)+'<span>外观</span>','open-appearance','aria-haspopup="dialog"','pt-top-button')}<a class="pt-top-button" href="#profile-settings" aria-label="设置">${icon('settings',20)}<span>设置</span></a></nav></div>`;}
function errorMarkup(message){return `<div class="pt-error" role="alert"><p>${escape(message)}</p>${action('重新读取','retry')}</div>`;}

async function loadWindow(C,owner,endpoint,target){
 const list={items:[],next:null,error:null};const seen=new Set();
 try{
  do{
   const result=await request(C,owner,endpoint+(list.next?'&cursor='+encodeURIComponent(list.next):''));
   if(!Array.isArray(result.items))throw new Error('旅行列表暂时无法读取，请重试');
   list.items=[...new Map([...list.items,...result.items].map(item=>[(item.source||'')+':'+item.id,item])).values()];
   list.next=result.next_cursor||null;
   if(list.next&&seen.has(list.next))throw new Error('分页未能继续，请重新读取');
   if(list.next)seen.add(list.next);
  }while(list.next&&list.items.length<target);
 }catch(error){assertOwner(C,owner);list.error=error.message||'暂时无法读取旅行';}
 return list;
}

function cover(item){
 const image=item.cover_media?.find(media=>media?.id);
 return image?mediaMarkup({media_ids:[image.id]}):`<div class="pt-cover-empty">${icon('travel',36)}<span>还没有封面</span></div>`;
}
function card(row,treasured=false){
 const item=treasured?row.journey:row;if(!item?.id)return '';
 const moments=count(item.visible_moment_count),meta=[item.destination,moments==='—'?'片刻数量待读取':moments+' 个片刻'].filter(Boolean).join(' · ');
 // Media can contain its own audio/video controls, so it must not be nested in a link.
 return `<article class="pt-card" data-journey-id="${escape(item.id)}"><div class="pt-cover">${cover(item)}</div><a class="pt-card-caption" href="${escape(journeyHref(item))}"><h2>${escape(nameOf(item))}</h2><p>${escape(meta)}</p></a>${treasured?action('移出珍藏','remove',`data-id="${escape(row.id)}" data-version="${escape(row.version)}" aria-label="${escape('将「'+nameOf(item)+'」移出特别珍藏')}"`,'pt-remove'):''}</article>`;
}
function addCard(treasured){return `<button type="button" class="pt-card pt-add-card" data-action="${treasured?'pt-pick':'jx-new-journey'}"><span class="pt-cover">${icon('plus',38)}</span><span class="pt-add-title">${treasured?'添加珍藏':'新的旅行'}</span><span class="pt-add-note">${treasured?'选一段想要重温的旅程':'给下一程留个位置'}</span></button>`;}
function more(list,key){return list.error?errorMarkup(list.error):list.next?`<div class="pt-list-end">${action('继续查看','more',`data-list="${key}"`)}</div>`:'';}
function picker(list){return `<section class="pt-picker" aria-labelledby="pt-picker-title"><div class="pt-section-heading"><div><h2 id="pt-picker-title" tabindex="-1">选择一段旅行</h2><p>珍藏只对你可见，原旅程的访问权限保持不变。</p></div>${action(icon('close',20),'cancel-pick','aria-label="返回特别珍藏"','pt-tool')}</div>${list.items.length?'<div class="pt-pick-list">'+list.items.map(item=>`<div class="pt-pick-row"><a href="${escape(journeyHref(item))}"><strong>${escape(nameOf(item))}</strong><span>${escape(item.destination||'未填写目的地')}</span></a>${action('珍藏','save',`data-id="${escape(item.id)}" aria-label="${escape('珍藏「'+nameOf(item)+'」')}"`)}</div>`).join('')+'</div>':!list.error?'<p class="pt-empty-copy">还没有可选择的旅行。先创建一段，再慢慢记录。</p><button type="button" class="pt-small-button" data-action="jx-new-journey">创建旅行</button>':''}${more(list,'picker')}</section>`;}

export async function renderProfileTravel(C){
 const session=scope(C),owner=session.owner;
 if(!owner)return `<main id="yx-main" class="pt-profile pt-signed-out">${topControls(false)}<h1>我的</h1>${C.needLogin()}</main>`;
 const tab=currentTab(),picking=tab==='treasures'&&session.picking,key=picking?'picker':tab;
 const [summaryResult,listResult]=await Promise.allSettled([
  request(C,owner,'/journey-profile'),
  loadWindow(C,owner,key==='treasures'?'/journey-treasures?limit=24':'/journeys?limit=24',session.windows[key])
 ]);
 assertOwner(C,owner);
 const summary=summaryResult.status==='fulfilled'?summaryResult.value:{},list=listResult.status==='fulfilled'?listResult.value:{items:[],next:null,error:listResult.reason?.message||'暂时无法读取旅行'};
 const name=C.state.me.customer.name||'旅行者',treasured=tab==='treasures';
 const collection=picking?picker(list):`<section id="pt-collection" aria-label="${treasured?'特别珍藏':'我的旅行'}">${treasured?'<p class="pt-private-note">'+icon('lock',14)+'只对你可见</p>':''}${!list.items.length&&!list.error?`<p class="pt-empty-copy">${treasured?'把值得重温的旅行，放在这里。':'从一段旅行开始，慢慢收集沿途的片刻。'}</p>`:''}<div class="pt-grid">${list.items.map(row=>card(row,treasured)).join('')}${!list.error?addCard(treasured):''}</div>${more(list,key)}</section>`;
 return `<main id="yx-main" class="pt-profile" data-journey-screen="profile" data-profile-owner="${escape(owner)}">${topControls()}<section class="pt-identity" aria-labelledby="pt-name"><button type="button" class="pt-avatar pt-avatar-button" data-action="pt-edit-avatar" aria-label="更换头像">${avatarMarkup(C.state.me.customer,'pt-avatar-image')}<span class="pt-avatar-label">更换头像</span></button><div><h1 id="pt-name">${escape(name)}</h1><p>在游心，收集自己的旅途。</p>${action('编辑个人资料','edit-profile','','pt-edit-profile')}</div></section><nav class="pt-account-links" aria-label="个人账号"><a href="#my-orders">我的订单</a></nav><p class="pt-stats"><span><strong>${count(summary.journey_count)}</strong> 段旅行</span><span aria-hidden="true">·</span><span><strong>${count(summary.treasure_count)}</strong> 份珍藏</span></p>${summaryResult.status==='rejected'?'<p class="pt-count-status" role="status">数量暂时无法读取</p>':''}<div class="pt-primary-actions"><a class="pt-primary" href="#memories">我的回忆</a></div>${query().get('view')==='ours'?ourMemories():`<nav class="pt-tabs" aria-label="旅行与珍藏"><a href="#profile" ${!treasured?'aria-current="page"':''}>我的旅行 <span aria-label="${count(summary.journey_count)} 段旅行">${count(summary.journey_count)}</span></a><a href="#profile?tab=treasures" ${treasured?'aria-current="page"':''}>特别珍藏 <span aria-label="${count(summary.treasure_count)} 份珍藏">${count(summary.treasure_count)}</span></a></nav>${collection}`}${profileServices(C)}</main>`;
}

const orderStatuses={draft:'待完善',submitted:'已提交',pending:'待处理',confirmed:'已确认',paid:'已付款',unpaid:'待付款',pending_payment:'待付款',awaiting_payment:'待付款',partial_paid:'已付部分款项',partially_paid:'已付部分款项',fulfilled:'已履约',fulfilling:'履约中',completed:'已完成',cancelled:'已取消',customer_cancelled:'已撤回',refunding:'退款处理中',refunded:'已退款',closed:'已关闭',disputed:'争议处理中',pending_confirmation:'待确认',accepted:'已受理',rejected:'未受理',expired:'已过期',requested:'申请已提交',needs_info:'待补充信息',pending_contract:'待确认合同',awaiting_contract:'待确认合同',agency_confirmed:'旅行社已确认',processing:'处理中',contracted:'合同已确认',departed:'已出发',settled:'已结算'};
function orderDate(value){if(!value||!Number.isFinite(Date.parse(value)))return '创建时间未提供';return new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));}
function orderCard(item){
 const route=typeof item.web_route==='string'&&/^#(?:service-order\/|tour-order\/|tour-records$|travel-records$)/.test(item.web_route)?item.web_route:(item.kind==='tours'?'#tour-records':'#service-orders');
 const price=Number.isSafeInteger(item.price_cents)&&item.price_cents>=0?'¥'+(item.price_cents/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2}):'金额待确认';
 return `<article class="pt-order-card"><div class="pt-order-meta"><span>${item.kind==='tours'?'跟团游':'游心服务'}</span><time datetime="${escape(item.created_at||'')}">${escape(orderDate(item.created_at))}</time></div><h2>${escape(item.title||'旅行订单')}</h2><div class="pt-order-bottom"><span class="pt-order-status">${escape(orderStatuses[item.status]||'查看处理进度')}</span><strong>${price}</strong></div><a class="pt-order-link" href="${escape(route)}" ${item.source==='orders'?`data-action="order" data-id="${escape(item.id)}"`:''} aria-label="${escape('查看订单：'+(item.title||'旅行订单'))}">查看订单 ${icon('arrow',16)}</a></article>`;
}
export const isProfileTravelPage=page=>['my-orders','profile-settings','profile-support'].includes(page);
export async function renderProfileTravelPage(C,page){
 if(!isProfileTravelPage(page))return null;
 const session=scope(C),owner=session.owner;
 if(!owner)return `<main id="yx-main" class="pt-orders"><h1>${page==='profile-settings'?'设置':page==='profile-support'?'联系与帮助':'我的订单'}</h1>${page==='profile-settings'?appearanceChoicesMarkup():''}${C.needLogin()}</main>`;
 if(page==='profile-settings')return renderSettingsPage(C,owner);
 if(page==='profile-support')return renderSupportPage(C,owner);
 const kind=['services','tours'].includes(query().get('kind'))?query().get('kind'):'all',key='orders_'+kind;
 const list=await loadWindow(C,owner,'/journey-orders?kind='+kind+'&limit=24',session.windows[key]||24);assertOwner(C,owner);
 return `<main id="yx-main" class="pt-orders" data-profile-owner="${escape(owner)}"><div class="pt-section-heading"><div><h1>我的订单</h1><p>按创建时间，从新到旧。</p></div><a class="pt-small-button" href="#profile">返回我的</a></div><nav class="pt-order-filters" aria-label="订单类型">${[['all','全部'],['services','游心服务'],['tours','跟团游']].map(([value,label])=>`<a href="#my-orders${value==='all'?'':'?kind='+value}" ${kind===value?'aria-current="page"':''}>${label}</a>`).join('')}</nav><section class="pt-order-list" aria-label="${kind==='services'?'游心服务订单':kind==='tours'?'跟团游订单':'全部订单'}">${list.items.map(orderCard).join('')||(!list.error?'<div class="rm-order-empty"><img src="/travel-icons/suitcase.png" alt=""><h2>还没有'+(kind==='services'?'游心服务':kind==='tours'?'跟团游':'')+'订单</h2><p>已确认的订单和处理进度会显示在这里。</p><a href="'+(kind==='tours'?'#tours':'#services')+'">'+(kind==='tours'?'浏览跟团线路':'看看游心服务')+' ›</a></div>':'')}</section>${more(list,key)}</main>`;
}

const settingsRow=(title,note,to)=>`<a class="pt-setting-row" href="#${to}"><span><strong>${title}</strong><small>${note}</small></span>${icon('arrow',18)}</a>`;
function settings(C){return `<div class="pt-settings">${appearanceChoicesMarkup()}<section><h3>隐私与授权</h3>${settingsRow('隐私与提醒偏好','管理位置、兴趣与外部提醒授权','privacy')}<button type="button" class="pt-setting-row" data-action="tc-city-revoke"><span><strong>自动识别城市</strong><small>撤回当前设备的城市识别授权，之后仍可手动填写</small></span>${icon('arrow',18)}</button></section><details><summary>账号信息</summary><p>客户编号：${escape(C.state.me.customer.id)}</p></details>${C.state.config?.local_dev?'<details><summary>本地开发身份</summary><p>仅用于本机验收，不代表真实微信登录。</p><div class="pt-personas">'+['traveler','other','admin','parttime'].map((id,i)=>`<button type="button" class="pt-small-button" data-action="persona" data-id="${id}">${['旅行者','另一位旅行者','运营管理员','兼职客服'][i]}</button>`).join('')+'</div></details>':''}</div>`;}
function profileServices(C){const row=settingsRow;return `<section class="rm-profile-shortcuts"><h2>旅行服务</h2><nav aria-label="旅行服务快捷入口">${[['service-orders','/travel-icons/calendar.png','我的预约'],['messages','/travel-icons/bell.png','消息'],['assistant','/brand/youxin-ai.svg','旅行助手'],['profile-support','/travel-icons/van.png','联系与帮助']].map(([dest,asset,label])=>`<a href="#${dest}"><img src="${asset}" alt=""><span>${label}</span></a>`).join('')}</nav></section><details class="pt-more-services"><summary>更多服务</summary><nav aria-label="更多服务">${row('全部片刻','查看自己的文字、影像与声音','moments')+row('旅行安排','需求、方案与报价','travel-records')+row('原有行程与手账','此前保存的行程档案','trips')+row('服务关联与收藏','旅程关联的服务','journey-services')+row('在地服务订单','预约与履约进度','service-orders')+row('跟团记录','订单与旅行安排','tour-records')+row('消息','订单进度与已授权提醒','messages')+row('旅行助手','旅行想法与人工协助','assistant')+row('联系与帮助','客服、投诉与留言','profile-support')+row('投诉与建议','实际处理进度','tickets')+row('我的评价','已体验服务的反馈','reviews')+row('我的发现','查看在地资源核验','my-discoveries')+row('发现奖励记录','实际奖励状态','rewards')+row('业务附件','受保护的业务材料','media-library')+row('供应商工作台','服务与履约任务','service-provider')+(C.state.me.staff?.roles?.includes('admin')?row('分享举报与申诉','公开作品与作者申诉','journey-share-moderation'):'')+(C.state.me.staff?row('工作台与地脉','需求、供给和运营管理','admin'):'')}</nav></details>`;}
async function renderSettingsPage(C,owner){
 let deletion=null,deletionError='';try{deletion=await request(C,owner,'/me/deletion');}catch(error){assertOwner(C,owner);deletionError=error.message||'注销状态暂时无法读取';}

 return `<main id="yx-main" class="pt-settings-page" data-profile-owner="${escape(owner)}"><div class="pt-section-heading"><h1>设置</h1><a class="pt-small-button" href="#profile">返回我的</a></div><button type="button" class="rm-settings-identity" data-action="pt-edit-profile">${avatarMarkup(C.state.me.customer,'rm-identity-avatar')}<span><strong>${escape(C.state.me.customer.name||'旅行者')}</strong><small>编辑个人资料</small></span>${icon('arrow',18)}</button>${settings(C)}<section class="pt-account-management"><h2>账号管理</h2><button type="button" class="pt-setting-row" data-action="logout"><span><strong>退出登录</strong><small>退出当前账号，已保存的记录仍保留</small></span>${icon('arrow',18)}</button>${deletionError?errorMarkup('注销状态暂时无法读取：'+deletionError):deletionMarkup(deletion,owner)}</section></main>`;
}
async function renderSupportPage(C,owner){
 let deletion=null;try{deletion=await request(C,owner,'/me/deletion');}catch{assertOwner(C,owner);}
 const help=query().get('help'),phone=String(deletion?.support_phone||C.state.config?.home?.support_phone||'').trim(),callable=/^[+\d][\d\s()+-]{4,29}$/.test(phone);
 const support=`<section class="pt-account-management"><h2>我们愿意听你说</h2>${callable?`<a class="pt-setting-row" href="tel:${escape(phone.replace(/[\s()-]/g,''))}"><span><strong>致电客服</strong><small>${escape(phone)}</small></span>${icon('arrow',18)}</a>`:'<p class="pt-empty-copy">暂未提供可拨打的客服电话。你可以提交留言，或查看已有反馈。</p>'}<a class="pt-setting-row" href="#profile-support?help=complaint"><span><strong>服务问题与投诉</strong><small>把遇到的问题交给服务团队处理</small></span>${icon('arrow',18)}</a><a class="pt-setting-row" href="#assistant"><span><strong>聊聊此刻</strong><small>和游心助手说说心情与旅途</small></span>${icon('arrow',18)}</a><a class="pt-setting-row" href="#profile-support?help=question"><span><strong>给我们留言</strong><small>主动提交后，才会建立服务留言</small></span>${icon('arrow',18)}</a>${['complaint','question'].includes(help)?`<form id="pt-support-form" data-owner="${escape(owner)}" class="pt-edit-form pt-support-form"><input type="hidden" name="category" value="${help}"><label for="pt-support-description">${help==='complaint'?'遇到了什么服务问题':'你想对我们说什么'}</label><textarea id="pt-support-description" name="description" required maxlength="4000" rows="5"></textarea><p>提交后可在“投诉与建议”查看实际处理进度。不会因为你选择注销原因而自动提交。</p><div class="form-error" role="alert"></div><button type="submit" class="pt-primary">提交${help==='complaint'?'投诉':'留言'}</button></form>`:''}</section>`;
 return `<main id="yx-main" class="pt-settings-page" data-profile-owner="${escape(owner)}"><div class="pt-section-heading"><h1>联系与帮助</h1><a class="pt-small-button" href="#profile">返回我的</a></div>${support}</main>`;
}
function deletionMarkup(result,owner){
 const record=result?.request,notice=result?.retention_notice||'个人内容将按注销流程清理；必要交易与审计记录按适用要求最小化保留。';
 if(record?.status==='pending'||record?.status==='processing')return `<section class="pt-deletion-status" aria-labelledby="pt-deletion-title"><h3 id="pt-deletion-title">${record.status==='pending'?(result.can_cancel?'注销申请已登记':'等待账号清理'):'账号清理处理中'}</h3><p>${record.status==='pending'?'预计清理时间：'+escape(orderDate(record.delete_after))+(result.can_cancel?'。15 天等待期内仍可使用账号，并主动撤回申请。':'。可撤回期限已结束，等待系统完成清理。'):'已进入账号清理流程，当前状态以服务端记录为准。'}</p><p>${escape(notice)}</p>${result.can_cancel?action('撤回注销申请','cancel-deletion',`data-version="${escape(record.version)}"`):''}</section>`;
 return `<details class="pt-deletion-panel"><summary>注销账号</summary><p>提交后有 15 天等待期，期间仍可使用并撤回申请。期满后会清理你的个人内容、媒体、偏好、会话与授权。</p><p>${escape(notice)}</p><form id="pt-deletion-form" class="pt-edit-form" data-owner="${escape(owner)}"><label for="pt-deletion-reason">离开的原因（可跳过）</label><select id="pt-deletion-reason" name="reason"><option value="skip">跳过，不填写</option><option value="service_problem">服务问题</option><option value="mood">心情不好</option><option value="other">其他</option></select><p>原因只随注销申请保存，不会自动投诉或联系任何人。</p><label for="pt-deletion-confirm">输入“注销账号”确认申请</label><input id="pt-deletion-confirm" name="confirm" required pattern="注销账号" autocomplete="off" placeholder="注销账号"><div class="form-error" role="alert"></div><button type="submit" class="pt-small-button">申请注销（15 天内可撤回）</button></form></details>`;
}
function ourMemories(){return `<section class="pt-ours" aria-labelledby="pt-ours-title"><div class="pt-section-heading"><div><h2 id="pt-ours-title">分享与同行</h2><p>同行的记录，分享的边界，都由你来决定。</p></div><a class="pt-tool" href="#profile" aria-label="返回我的旅行">${icon('close',20)}</a></div><nav aria-label="共同回忆入口"><a class="pt-setting-row" href="#journey-invites"><span><strong>共同旅程与邀请</strong><small>查看邀请，管理同行与记录权限</small></span>${icon('arrow',18)}</a><a class="pt-setting-row" href="#journeys"><span><strong>旅程与同行记录</strong><small>打开可访问的旅程，查看已授权的同行记录</small></span>${icon('arrow',18)}</a><a class="pt-setting-row" href="#journey-shares"><span><strong>分享与作者授权</strong><small>管理分享链接、作者授权与撤销</small></span>${icon('arrow',18)}</a></nav></section>`;}
async function redraw(C,owner,selector){
 const top=globalThis.scrollY||0;await C.render();assertOwner(C,owner);
 globalThis.window?.scrollTo?.({top,behavior:'instant'});
 if(selector)globalThis.document?.querySelector?.(selector)?.focus?.({preventScroll:true});
}
export async function profileTravelAction(el,C){
 const name=el?.dataset?.action;if(!name?.startsWith('pt-'))return false;
 if(name==='pt-open-appearance'){C.dialog('外观',`<div class="pt-appearance-dialog">${appearanceChoicesMarkup()}<p>选择会保存在当前设备，随时可以切换。</p></div>`);const dialog=globalThis.document?.querySelector?.('dialog');if(dialog){dialog.classList.add('pt-settings-dialog');dialog.setAttribute('aria-label','外观');dialog.querySelector('[aria-pressed="true"]')?.focus();}return true;}
 if(name==='pt-appearance'){const saved=setAppearance(el.dataset.appearanceChoice);if(saved===false)C.toast?.('外观已切换；当前设备无法保存这个选择');return true;}
 const session=scope(C),owner=session.owner;assertOwner(C,owner);
 const renderedOwner=el.closest?.('[data-profile-owner]')?.dataset.profileOwner;
 if(renderedOwner&&renderedOwner!==owner)throw new Error('账号已变化，请重新打开当前账号的个人页');
 if(name==='pt-settings'){
  globalThis.location.hash='#profile-settings';await redraw(C,owner);
 }else if(name==='pt-cancel-deletion'){
  const version=Number(el.dataset.version);if(!Number.isSafeInteger(version)||version<1)throw new Error('注销状态已变化，请重新读取');
  await request(C,owner,'/me/deletion/cancel','POST',{version});C.toast?.('注销申请已撤回');await redraw(C,owner);
 }else if(name==='pt-edit-profile'){
  C.dialog('编辑个人资料',`<form id="pt-profile-form" data-owner="${escape(owner)}" class="pt-edit-form"><label for="pt-profile-name">昵称</label><input id="pt-profile-name" name="name" value="${escape(C.state.me.customer.name)}" maxlength="80" required autocomplete="nickname"><p>这个名字用于你自己的记录与已授权的同行页面。</p><div class="form-error" role="alert"></div><button type="submit" class="pt-primary">保存个人资料</button></form>`);
  const dialog=globalThis.document?.querySelector?.('dialog');if(dialog){dialog.classList.add('pt-settings-dialog');dialog.setAttribute('aria-label','编辑个人资料');dialog.querySelector('input')?.focus();}
 }else if(name==='pt-edit-avatar'){
  C.dialog('更换头像',`<form id="pt-avatar-form" class="pt-edit-form" data-owner="${escape(owner)}"><label for="pt-avatar-file">选择一张图片</label><input id="pt-avatar-file" name="avatar" type="file" accept="image/jpeg,image/png,image/webp" required><p>支持 JPEG、PNG、WebP（原图不超过 12 MB）。头像会裁为正方形并压缩后保存。</p><div class="form-error" role="alert"></div><button type="submit" class="pt-primary">保存头像</button>${C.state.me.customer.preferences?.avatar_file_id?action('恢复默认青蛙','reset-avatar'):''}</form>`);
  const dialog=globalThis.document?.querySelector?.('dialog');if(dialog){dialog.classList.add('pt-settings-dialog');dialog.setAttribute('aria-label','更换头像');dialog.querySelector('input')?.focus();}
 }else if(name==='pt-reset-avatar'){
  const result=await request(C,owner,'/me/profile','PATCH',{avatar_file_id:null});C.state.me.customer=result.customer;globalThis.document?.querySelector?.('dialog')?.close();C.toast?.('已恢复默认青蛙头像');if(C.refresh)await C.refresh();else await redraw(C,owner);
 }else if(name==='pt-pick'||name==='pt-cancel-pick'){
  session.picking=name==='pt-pick';await redraw(C,owner,session.picking?'#pt-picker-title':'.pt-tabs [aria-current]');
 }else if(name==='pt-more'){
  const key=el.dataset.list;if(!['journeys','treasures','picker','orders_all','orders_services','orders_tours'].includes(key))throw new Error('列表已变化，请重新读取');
  session.windows[key]=(session.windows[key]||24)+24;await redraw(C,owner,`[data-action="pt-more"][data-list="${key}"]`);
 }else if(name==='pt-save'){
  if(!el.dataset.id)throw new Error('请先选择一段旅行');
  await request(C,owner,'/journey-treasures','POST',{journey_id:el.dataset.id});
  session.picking=false;C.toast?.('已加入特别珍藏');await redraw(C,owner,'.pt-tabs [aria-current]');
 }else if(name==='pt-remove'){
  const version=Number(el.dataset.version);if(!el.dataset.id||!Number.isSafeInteger(version)||version<1)throw new Error('珍藏已变化，请重新读取');
  try{await request(C,owner,'/journey-treasures/'+encodeURIComponent(el.dataset.id),'DELETE',{version});}
  catch(error){assertOwner(C,owner);if([403,404,409,410].includes(error.status))await redraw(C,owner);throw error;}
  C.toast?.('已移出珍藏，原旅程仍保留');await redraw(C,owner,'.pt-tabs [aria-current]');
 }else if(name==='pt-retry'){await redraw(C,owner);}
 else return false;
 return true;
}
export async function profileTravelSubmit(form,C){
 if(form?.id==='pt-avatar-form'){
  const owner=ownerOf(C);assertOwner(C,owner);if(form.dataset.owner!==owner)throw new Error('账号已变化，请重新选择头像');
  const file=form.elements.namedItem('avatar')?.files?.[0];if(!file)throw new Error('请先选择图片');
  const image=await prepareProfileAvatar(file);assertOwner(C,owner);
  const uploaded=await request(C,owner,'/files','POST',image);if(!uploaded.id)throw new Error('头像上传未完成，请重试');
  const result=await request(C,owner,'/me/profile','PATCH',{avatar_file_id:uploaded.id});C.state.me.customer=result.customer;
  globalThis.document?.querySelector?.('dialog')?.close();C.toast?.('头像已保存');if(C.refresh)await C.refresh();else await redraw(C,owner);return true;
 }
 if(['pt-tour-search','pt-service-search','pt-service-filter'].includes(form?.id)){
  const values=new FormData(form),params=query(),tours=form.id==='pt-tour-search';
  for(const key of ['q','destination'])if(values.has(key)){const value=String(values.get(key)||'').trim();if(value)params.set(key,value);else params.delete(key);}
  globalThis.location.hash='#'+(tours?'tours':'services')+(params.toString()?'?'+params:'');await C.render();return true;
 }
 if(['pt-deletion-form','pt-support-form'].includes(form?.id)){
  const owner=ownerOf(C);assertOwner(C,owner);if(form.dataset.owner!==owner)throw new Error('账号已变化，请重新打开设置');
  const values=new FormData(form);
  if(form.id==='pt-deletion-form'){
   const confirm=String(values.get('confirm')||'').trim(),reason=String(values.get('reason')||'skip');
   if(confirm!=='注销账号')throw new Error('请输入“注销账号”确认申请');
   if(!['service_problem','mood','other','skip'].includes(reason))throw new Error('请选择有效原因，或跳过');
   await request(C,owner,'/me/deletion','POST',{confirm,reason});C.toast?.('注销申请已登记，15 天内可撤回');await redraw(C,owner);
  }else{
   const category=String(values.get('category')||''),description=String(values.get('description')||'').trim();
   if(!['complaint','question'].includes(category)||!description)throw new Error('请填写你想提交的内容');
   await request(C,owner,'/tickets','POST',{category,description,attachments:[]});C.toast?.('已提交，可在投诉与建议查看进度');globalThis.location.hash='#tickets';await C.render();
  }return true;
 }
 if(form?.id!=='pt-profile-form')return false;
 const owner=ownerOf(C);assertOwner(C,owner);if(form.dataset.owner!==owner)throw new Error('账号已变化，请重新打开个人资料');
 const name=String(new FormData(form).get('name')||'').trim();if(!name||name.length>80)throw new Error('请填写 1–80 字的昵称');
 const result=await request(C,owner,'/me/profile','PATCH',{name});
 const customer=result.customer?.name?result.customer:(await request(C,owner,'/me')).customer;
 if(typeof customer?.name!=='string')throw new Error('资料已提交，请重新读取个人页确认');
 assertOwner(C,owner);C.state.me.customer={...C.state.me.customer,name:customer.name};
 globalThis.document?.querySelector?.('dialog')?.close();C.toast?.('个人资料已保存');await redraw(C,owner);return true;
}
export async function prepareProfileAvatar(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('请选择 JPEG、PNG 或 WebP 图片');
 if(!file.size||file.size>12*1024*1024)throw new Error('原图须在 12 MB 以内');
 let bitmap;try{bitmap=await createImageBitmap(file);}catch{throw new Error('图片无法读取，请换一张图片');}
 try{const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const context=canvas.getContext('2d');if(!context)throw new Error('当前浏览器无法处理图片');context.fillStyle='#ffffff';context.fillRect(0,0,512,512);const side=Math.min(bitmap.width,bitmap.height);context.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,512,512);const data=canvas.toDataURL('image/jpeg',.88),base64=data.split(',')[1];if(!base64||base64.length>1400000)throw new Error('图片压缩未完成，请换一张较小的图片');return {name:'头像.jpg',mime:'image/jpeg',base64};}finally{bitmap.close();}
}

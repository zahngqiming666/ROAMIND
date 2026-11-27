import {jacket,createBookButton,exampleLink,emptyBooks,bookToolbarLink} from './journal-design.js';
import {memoriesBar} from './travel-sections.js';
import {deviceJournalContext} from './journey-bootstrap.js';
import {dateSpanPage} from './journey-model.js';
import {createDraftStore, momentPayload, localTimeFields, ensureQuickJourney} from './journey-drafts.js';
import {initJourneyMedia,mediaMarkup,localMediaMarkup,mediaComposerMarkup,mountJourneyMedia,unmountMedia,openMediaComposer,prepareMediaComposer,completeMediaComposer,mediaDraftIds,hasMediaDraft,mediaAction,mediaChange} from './journey-media.js';
import {initJourneyOffline,offlineRequest,offlineOwnerChanged,offlineStatus,syncJourneyOffline,resolveOfflineConflict,invalidateOfflineJourney,reauthorizeOfflineJourney} from './journey-offline.js';
import {initJourneyCollaboration,isCollaborationPage,collaborationPage,collaborationAction,collaborationSubmit} from './journey-collaboration.js';
import {initJourneySharing,isSharingPage,sharingPage,sharingAction,sharingSubmit,sharingInput,sharingChange,mountJourneySharing} from './journey-sharing.js';
import {buildPlaceSketch} from './journey-map.js';
import {trackMarkup,mountTrack,clearTrackSession} from './journey-track.js';
import {initJourneyServices,isJourneyServicePage,journeyServicesPage,journeyServiceNotes,journeyServicesAction,journeyServicesSubmit,mountJourneyServices} from './journey-services.js';
import {initJourneyCopy,isJourneyCopyPage,journeyCopyPage,journeyCopyAction,journeyCopySubmit,journeyCopyInput,journeyCopyChange,mountJourneyCopy} from './journey-copy.js';
import {initJourneyMemory,isJourneyMemoryPage,journeyMemoryPage,journeyMemoryAction,journeyMemorySubmit,journeyMemoryInput,journeyMemoryChange,mountJourneyMemory} from './journey-memory.js';
import {initJourneyCanvas,canvasMarkup,mountJourneyCanvas,unmountJourneyCanvas,journeyCanvasAction} from './journey-canvas.js';
import {paperAge} from './journey-paper.js';
import {shellIcon} from './app-shell.js';
import {mountCaptureLayout,updateCapturePrivacy} from './capture-layout.js';
import {initTravelContext,mountTravelCapture,prepareTravelCapture,pendingLocationBanner,pendingLocationPage,travelContextAction,travelContextSubmit} from './journey-travel-context.js';
import {hasAdministrativePlace} from './journey-location-model.js';

let C, scopedOwner, drafts, editor = null, current = {page:'home',id:null};
let detailKeysInstalled=false;
let collectionPreview=null;
const recentlyWritten=new Map();
const lists = new Map(), objects = new Map(), modes = new Map(), returnRoutes=new Map(), listWindows=new Map();
const colors = ['paper','ocean','coral','sand','moss'];
const noteColors=['coral','ocean','sand','moss','lilac'];
const colorNames = {paper:'纸白',ocean:'海蓝',coral:'珊瑚',sand:'沙色',moss:'苔绿'};
const emotions = ['久违','舍不得','松弛','安心','想家','今天很好','有点累','风很舒服'];
export const journeyHooks = {card:null,detail:null,composer:null,afterSave:null};
const who = () => C?.state.me?.customer?.id || null;
const e = value => C.esc(value ?? '');
const url = value => encodeURIComponent(value);
const uniqueId = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const q = (selector, root = globalThis.document) => root?.querySelector?.(selector);
const button = (text, action, id = '', style = '', extra = '') => `<button type="button" class="jx-button ${style}" data-action="${action}" data-id="${e(id)}" ${extra}>${text}</button>`;

export function initJourneys(context) {
  const accountContext=context;
  if(context.allowDeviceJournal) context=deviceJournalContext(context);
  clearCollectionPreview();clearTrackSession();C = context; scopedOwner = who(); lists.clear(); objects.clear(); modes.clear(); recentlyWritten.clear(); returnRoutes.clear(); listWindows.clear();editor = null;
  let storage; try { storage = globalThis.localStorage; } catch { /* use session memory */ }
  drafts = createDraftStore(storage);
  initJourneyMedia(context);
  initTravelContext({...context,who,request,saveDraft,invalidate,redraw});
  initJourneyOffline(context,{onChange:()=>{invalidate();if(globalThis.document&&!q('dialog[open]'))void redraw();}});
  initJourneyCollaboration(accountContext,{changed:async()=>{invalidate();unmountMedia();await redraw();},revoked:invalidateOfflineJourney,accepted:reauthorizeOfflineJourney});
  initJourneySharing(accountContext);
  initJourneyServices(accountContext);
  initJourneyCopy(accountContext);
  initJourneyMemory(accountContext);
  initJourneyCanvas(context);
}
function scope() {
  const owner = who();
  if (owner !== scopedOwner) {
    scopedOwner = owner; clearTrackSession(); lists.clear(); objects.clear(); modes.clear(); recentlyWritten.clear(); returnRoutes.clear(); listWindows.clear();editor = null; unmountJourneyCanvas();clearCollectionPreview();
    q('dialog.jx-dialog')?.close();
  }
  return owner;
}
function assertOwner(owner) { if (!owner || owner !== who()) throw new Error('账号已变化，请重新打开当前账号的记录'); }
async function request(path, method = 'GET', body, owner = scope()) {
  assertOwner(owner); const result = await offlineRequest(path,method,body); assertOwner(owner); return result;
}
async function redraw(keepPosition = true) {
  const top = globalThis.scrollY || 0;
  await C.render?.();
  if (keepPosition && globalThis.window?.scrollTo) window.scrollTo({top,behavior:'instant'});
}
function invalidate() { for(const [key,list]of lists)if(list.items.length)listWindows.set(key,list.items.length);lists.clear(); objects.clear(); }
function screen(kind, body) { return `<main class="jx-main" data-journey-screen="${kind}"${kind==='journey'?` data-journey-id="${e(current.id)}"`:''}>${syncBanner()}${body}</main>`; }
function localStatus(item){if(C.deviceGuest?.())return '';const state=item._local_status;if(!state||state==='synced')return '';const label=state==='invalid'?'云端已删除或权限失效':state==='conflict'?'存在版本冲突，请选择保留方式':state==='attachments'?(item._cloud_id?'文字已保存 · 附件待同步':'已保存在本机 · 附件待同步'):'已保存在本机 · 待同步';return `<p class="jx-local-status" data-local-status="${e(state)}" data-cloud-id="${e(item._cloud_id||'')}">${label}${item._local_error?`<span>${e(item._local_error)}</span>`:''}</p>`;}
function syncBanner(){if(C.deviceGuest?.()||!who()||C.offline===false)return '';const s=offlineStatus(),state=s.auth_required?'auth':s.conflicts?'conflict':s.invalid?'invalid':!s.online?'offline':s.pending||s.attachments?'pending':'synced';if(state==='synced')return '';const text=state==='auth'?'登录状态需要确认，本机记录仍保留。':state==='invalid'?'有记录已删除或权限失效，旧缓存已停止展示。':state==='conflict'?'有本机版本与云端不同，请在记录中明确选择。':!s.online?'当前离线，记录先保存在本机。':'本机记录正在等待同步，附件会单独补传。';return `<section class="jx-sync-banner" data-sync-state="${state}" role="status"><div class="jx-sync-copy">${text}${s.recoveries?.length?`<details class="jx-recovery-links"><summary>查看本机未提交内容（${s.recoveries.length}）</summary>${s.recoveries.map((row,index)=>`<a href="#${row.kind}/${url(row.id)}">${row.kind==='journey'?'旅程':'片刻'} ${index+1} · 查看并下载</a>`).join('')}</details>`:''}</div>${state==='auth'?'<a class="jx-button" href="#login">重新登录</a>':button('重试同步','jx-sync-retry')}</section>`;}
function conflictPanel(item,kind){if(!item._conflict)return '';const value=item._conflict.local,cloud=item._conflict.cloud,describe=body=>kind==='journey'?[body?.title,body?.destination,body?.start_date,body?.end_date].filter(Boolean).join('\n'):[body?.text,body?.emotion,body?.place?.name].filter(Boolean).join('\n')||'保留了注记或附件';return `<section class="jx-conflict" aria-label="版本冲突"><h2>两份内容都保留，由你决定。</h2><div><section><h3>本机版本</h3><pre>${e(describe(value))}</pre></section><section><h3>云端版本</h3><pre>${e(cloud?describe(cloud):'暂时无法读取')}</pre></section></div><p>使用云端版本会停止提交本机改动；另存会建立一条独立记录。</p>${button('使用云端版本','jx-conflict-cloud',item.id,'',`data-kind="${kind}"`)}${button('将本机版本另存','jx-conflict-copy',item.id,'jx-primary',`data-kind="${kind}"`)}</section>`;}
function heading(title, subtitle = '', action = '') {
  return `<div class="jx-heading"><div><h1>${e(title)}</h1>${subtitle?`<p>${e(subtitle)}</p>`:''}</div>${action}</div>`;
}
function unsentRecovery(item,kind){const archive=item._unsent_archive;if(!archive)return '';const changes=archive.changes||{},prose=changes.text??changes.title??changes.destination;return `<section class="jx-unsent-recovery"><h2>你尚未提交的内容，还在本机。</h2><p>这里只保留你自己的未提交改动。可以下载留存；它不会自动恢复已失效的云端记录。</p>${typeof prose==='string'?`<pre>${e(prose||'这次修改清空了文字。')}</pre>`:''}${button('下载本机未提交内容','jx-download-unsent',item.id,'',`data-kind="${kind}"`)}</section>`;}
function unsentText(changes){const labels={text:'文字',title:'旅程名称',destination:'目的地',start_date:'开始日期',end_date:'结束日期',timezone:'时区',color:'封面颜色',emotion:'心情',place:'地点',companions:'同行',occurred_at:'发生时间',local_date:'当地日期',time_precision:'时间精度',intentional_blank:'特意留白',visibility:'可见范围',media_ids:'已上传附件编号'};return Object.entries(changes).map(([key,value])=>`${labels[key]||key}\n${typeof value==='string'?value:value==null?'（已清空）':JSON.stringify(value,null,2)}`).join('\n\n');}
function errorBlock(message, action = 'jx-reload') {
  return `<section class="jx-error" role="alert"><p>${e(message)}</p>${button('重新读取',action)}</section>`;
}
function dateLabel(value) {
  if (!value) return '日期不详';
  if (/^\d{4}$/.test(value)) return value+'年';
  if (/^\d{4}-\d{2}$/.test(value)) return value.slice(0,4)+'年'+Number(value.slice(5))+'月';
  return value.replace(/^(\d{4})-(\d{2})-(\d{2})$/,(_,y,m,d)=>`${y}年${Number(m)}月${Number(d)}日`);
}
function stamp(value, timezone) {
  if (!value) return '未提供';
  try { return new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',...(timezone?{timeZone:timezone}:{})}).format(new Date(value)); }
  catch { return '时间无法显示'; }
}
function nameOf(item) { return item.title || item.destination || '未命名手账'; }
function colorOf(value) { return colors.includes(value) ? value : 'paper'; }
function paperAttrs(item){const age=paperAge(item);return `data-paper-source="${age.source}" data-paper-age="${age.level}" data-paper-approximate="${age.approximate}" style="--paper-wear:${age.wear};--paper-warm:${Math.round(age.wear*26)}%" title="${e(age.label)}"`;}
function noteColor(item) { return noteColors[[...item.id].reduce((n,c)=>n+c.charCodeAt(0),0)%noteColors.length]; }
function coordinates(place){return typeof place?.latitude==='number'&&Number.isFinite(place.latitude)&&typeof place.longitude==='number'&&Number.isFinite(place.longitude)?place.latitude+', '+place.longitude:'';}
function clearCollectionPreview(){if(!collectionPreview)return;collectionPreview.observer?.disconnect();collectionPreview.target.replaceChildren();collectionPreview=null;}
function mountCollectionPreview(){const target=q('[data-collection-preview]');if(collectionPreview?.target===target)return;clearCollectionPreview();if(!target||!who())return;const source=q('.jx-masonry,.jx-canvas-world,.jx-timeline'),value={target,source,owner:who(),observer:null,signature:''};collectionPreview=value;if(!source)return;const update=()=>{if(collectionPreview!==value||value.owner!==who()||!target.isConnected)return;const photos=[...source.querySelectorAll('img[data-media-loaded="true"]')].filter(node=>node.src.startsWith('blob:')).slice(0,3),signature=photos.map(photo=>photo.src).join('|');if(signature===value.signature)return;value.signature=signature;target.replaceChildren(...photos.map(photo=>{const img=document.createElement('img');img.src=photo.src;img.alt='';img.draggable=false;return img;}));target.classList.toggle('has-photos',photos.length>0);};update();if(globalThis.MutationObserver){value.observer=new MutationObserver(update);value.observer.observe(source,{childList:true,subtree:true});}}
function authorLabel(item){return item.author_id===who()?'我写下的':item.author_name||'作者 · '+(item.author_id||'未知账号');}
function journeyRole(item){return item.customer_id===who()?'owner':item.role||item._journey_role||'viewer';}
function visibilityFields(value){if(C.deviceGuest?.())return '<input type="hidden" name="visibility" value="private"><p>本机手账仅自己可见。</p>';const selected=value.visibility||'private';return `<fieldset class="jx-visibility-field"><legend>谁可以看这条记录</legend><label><input type="radio" name="visibility" value="private"${selected==='private'?' checked':''}><span><strong>仅自己</strong><small>保存在私人档案，不对同行展示</small></span></label><label><input type="radio" name="visibility" value="members"${selected==='members'?' checked':''}><span><strong>对同行可见</strong><small>仅这段旅程当前有效成员可读</small></span></label></fieldset>`;}

async function getList(key, endpoint) {
  let list = lists.get(key);
  if (!list) {
    list = {endpoint,items:[],next:null,error:null}; lists.set(key,list);
    list.pending=(async()=>{
      try { const result = await request(endpoint); list.items=result.items||[];list.next=result.next_cursor||null;const target=listWindows.get(key)||0,seen=new Set();while(list.next&&list.items.length<target&&!seen.has(list.next)){seen.add(list.next);const next=await request(endpoint+'&cursor='+url(list.next));list.items=[...new Map([...list.items,...next.items].map(item=>[item.id,item])).values()];list.next=next.next_cursor||null;} }
      catch (error) { list.error=error.message; }
      finally { list.pending=null; }
    })();
  }
  if(list.pending)await list.pending;
  return list;
}
async function getObject(type,id) {
  const key=type+':'+id;
  if (!objects.has(key)){const result=await request('/'+type+'/'+url(id));if(type==='journeys'&&result.role)result.item._journey_role=result.role;objects.set(key,result);}
  return objects.get(key);
}
function more(list,key) {
  return `<div class="jx-list-end">${list.error?errorBlock(list.error):list.next?button('继续查看','jx-more','','',`data-key="${e(key)}"`):list.items.length?'<p>这些是目前的全部记录。</p>':''}</div>`;
}
function momentCard(item, timeline = false) {
  const coordinate=coordinates(item.place),place=item.place?.name||item.place?.label||item.place?.address||(coordinate?'手动标注地点':'');
  const secondary=item.emotion||place||(item.companions?.length?'与 '+item.companions.join('、'):'');
  const text=item.text || (item.intentional_blank?'这一刻，留了白。':secondary || (item.media_ids?.length||item._media_draft||item._media_pending?'':'一段记录'));
  const annotation=item.text?secondary:coordinate;
  const copy=text?`<p class="jx-note-copy ${text.length<45?'jx-note-short':''}"><span class="jx-label-paper">${e(text)}</span></p>`:'';
  const hasMedia=!!(item.media_ids?.length||item._media_draft||item._media_pending);
  return `<article class="jx-note jx-${noteColor(item)} ${hasMedia?'jx-note-with-media':'jx-note-paper jx-aged-paper'} ${timeline?'jx-note-timeline':''}" ${paperAttrs(item)} data-moment-id="${e(item.id)}" data-local-date="${e(item.local_date||'')}" data-motion-key="moment-${e(item.id)}">${mediaMarkup(item)}${localMediaMarkup(item)}${journeyHooks.card?.(item)||''}<a href="#moment/${url(item.id)}" data-action="jx-open-moment" data-id="${e(item.id)}" class="jx-note-link" aria-label="${e((text||'打开这一刻').slice(0,80))}"><div class="jx-note-content ${hasMedia&&item.text?'jx-paper-caption jx-aged-paper':''}">${copy}${annotation?`<p class="jx-note-annotation">${e(annotation)}</p>`:''}${localStatus(item)}<div class="jx-note-foot"><span>${e(dateLabel(item.local_date))}</span>${item.author_id&&item.author_id!==who()?`<span class="jx-author-label">${e(authorLabel(item))}</span>`:item.visibility==='members'?'<span>同行可见</span>':''}</div></div></a></article>`;
}
function journeyCard(item) {

 const covers=item.cover_media||[],title=nameOf(item),info=[item.destination,item.start_date?dateLabel(item.start_date):''].filter(Boolean);
 const cover=covers.length?mediaMarkup({media_ids:[covers[0].id]}):item._cover_draft?localMediaMarkup(item._cover_draft):jacket(item.color,title,e);
 return '<a class="jx-journey-card rm-shelf-book" data-motion-key="journey-'+e(item.id)+'" href="#'+(item.source_type==='copy'?'journey-plan':'journey')+'/'+url(item.id)+'"><div class="rm-shelf-cover" data-has-photo="'+!!(covers.length||item._cover_draft)+'">'+cover+'</div><div class="rm-book-caption"><h2>'+e(title)+'</h2><p>'+e([...info,Number(item.visible_moment_count||0)+' 个片刻'].join(' · '))+'</p>'+localStatus(item)+'</div></a>';
}
function emptyArchive() {
 return emptyBooks(e)+(C.state.config?.demo_content_enabled===true?exampleLink():'');
}
async function draftNotice() {
  const draft=drafts.read(who(),'moment','new');if(!draft)return '';
  const content=['text','emotion','companions',...(draft.auto_place?[]:['place_name'])].some(key=>String(draft[key]||'').trim())||draft.intentional_blank||draft.media_ids?.length||await hasMediaDraft(draft.client_id);
  return content?`<div class="jx-draft-notice"><span>有一段尚未保存的记录。</span>${button('继续写','jx-record')}</div>`:'';
}
async function archivePage() {
 const query=new URLSearchParams(globalThis.location?.hash?.split('?')[1]||''),kind=['image','audio','text','video'].includes(query.get('kind'))?query.get('kind'):'all',key='moments:'+kind;
 const list=await getList(key,'/moments?limit=24'+(kind==='all'?'':'&kind='+kind));
 const filters=[['all','全部'],['image','照片'],['audio','声音'],['text','文字']].map(([value,label])=>'<a href="#moments'+(value==='all'?'':'?kind='+value)+'" class="'+(kind===value?'is-selected':'')+'" '+(kind===value?'aria-current="page"':'')+'>'+label+'</a>').join('');
 const title='<div class="jx-canvas-topline rm-books-topline"><div><h1>记录</h1><p>我的片刻与旅行手账</p></div>'+createBookButton(shellIcon('plus',17))+'</div><div class="gx-record-toolbar"><nav class="gx-filters" aria-label="记录类型">'+filters+'</nav><a class="gx-search" href="#memory-search" aria-label="查找记录">'+shellIcon('search',20)+'</a></div>';
 return screen('moments',memoriesBar('moments')+title+await pendingLocationBanner()+await draftNotice()+(list.error&&!list.items.length?errorBlock(list.error):list.items.length?'<section class="jx-masonry" aria-label="我的片刻">'+list.items.map(item=>momentCard(item)).join('')+'</section>':kind==='all'?emptyArchive():'<section class="gx-filter-empty"><h2>还没有这类记录</h2><p>随手留下，以后都能在这里找到。</p>'+button('记下这一刻','jx-record','','jx-primary')+'</section>')+more(list,key));
}
async function journeysPage() {
 const list=await getList('journeys','/journeys?limit=24');
 const header='<div class="jx-canvas-topline rm-books-topline"><div><h1>我的手账</h1><p>'+ (C.deviceGuest?.()?'保存在此浏览器':'私人书架') +'</p></div>'+createBookButton(shellIcon('plus',17))+'</div>';
 const shelves=list.items.length?'<section class="jx-journey-grid rm-shelf" aria-label="我的旅程">'+list.items.map(journeyCard).join('')+'</section>':emptyBooks(e)+(C.state.config?.demo_content_enabled===true?exampleLink():'');
 const shortcuts='<nav class="rm-books-shortcuts" aria-label="回忆整理"><a href="#memory-search">'+shellIcon('search',17)+'所有片刻</a><a href="#memories">'+shellIcon('memories',17)+'那年今日</a><a href="#journey-shares">'+shellIcon('arrow',17)+'我的分享</a></nav>';
 return screen('journeys',memoriesBar('journeys')+header+(list.error?errorBlock(list.error):shelves)+more(list,'journeys')+shortcuts);
}
async function guestArchivePage(page){
 const list=await getList('guest-archive','/moments?limit=100'),recall=page==='memories';
 const today=new Date(),monthDay=String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
 const query=new URLSearchParams(globalThis.location?.hash?.split('?')[1]||'').get('q')||'';
 const term=query.trim().toLocaleLowerCase();
 const visible=list.items.filter(note=>recall?note.local_date?.slice(5)===monthDay&&Number(note.local_date.slice(0,4))<today.getFullYear():[note.text,note.original_text,note.emotion,note.place?.name,note.place?.city,...(note.companions||[])].some(value=>String(value||'').toLocaleLowerCase().includes(term)));
 const search=recall?'':'<form id="jx-device-search" class="rm-device-search"><label for="rm-guest-query">关键词</label><div><input id="rm-guest-query" name="q" type="search" placeholder="文字、地点或心情" value="'+e(query)+'"><button type="submit" class="rm-book-create">查找</button></div></form>';
 return screen(page,bookToolbarLink()+heading(recall?'那年今日':'查找记录','保存在此浏览器的片刻')+search+(list.error?errorBlock(list.error):visible.length?'<section class="jx-masonry">'+visible.map(item=>momentCard(item)).join('')+'</section>':'<section class="jx-journey-empty"><p>'+(recall?'往年今天还没有留下片刻。':term?'没有找到相符的片刻。':'这里将显示你的本机记录。')+'</p></section>'));
}
async function recordHistoryPage(){
 const list=await getList('record-history','/moments?limit=24');
 const rows=list.items.map(item=>`<article class="sx-history-item"><span>${e(stamp(item.recorded_at||item.created_at))}</span>${momentCard(item)}</article>`).join('');
 return screen('record-history',`<div class="jx-canvas-topline"><div><h1>记录顺序</h1><p>按保存时间，重新看见留下的片刻。</p></div>${button('继续记录','jx-record','','jx-primary')}</div><nav class="sx-history-nav"><a href="#moments">← 瞬间</a><a href="#memory-search">查找记录</a></nav>${list.error?errorBlock(list.error):rows?`<section class="sx-history">${rows}</section>`:'<section class="jx-empty"><h2>还没有保存过片刻</h2><p>下一句、下一张，都可以从现在开始。</p></section>'}${more(list,'record-history')}`);
}
function timeline(items) {
  const groups=new Map();
  for(const item of items){const key=item.local_date||'';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);}
  return `<div class="jx-timeline">${[...groups].map(([day,rows])=>`<section class="jx-time-group"><h3>${e(day?dateLabel(day):'日期不详的片刻')}</h3><div>${rows.map(item=>momentCard(item,true)).join('')}</div></section>`).join('')}</div>`;
}
async function daysView(journey, state, writable) {
  let calendar=null;
  if(journey.start_date&&journey.end_date) calendar=dateSpanPage(journey.start_date,journey.end_date,{offset:state.offset||0,limit:21});
  const known=await getList('days:'+journey.id,'/journeys/'+url(journey.id)+'/days?limit=31');
  const items=calendar?.items||known.items;
  const selected=state.day||items[0]?.date||items[0]?.local_date;
  const controls=calendar?`<div class="jx-calendar-paging"><span>第 ${calendar.offset+1}–${calendar.offset+calendar.items.length} 天 / 共 ${calendar.total} 天</span><div>${button('前 21 天','jx-days-prev',journey.id,'',calendar.offset?'':'disabled')}${button('后 21 天','jx-days-next',journey.id,'',calendar.has_more?'':'disabled')}</div></div>`:'';
  const calendarHtml=items.length?`<div class="jx-day-grid">${items.map(item=>{const date=item.date||item.local_date;return button(`<span>${e(date.slice(5).replace('-',' / '))}</span>${item.number?`<small>第 ${item.number} 天</small>`:''}`,'jx-select-day',journey.id,selected===date?'is-selected':'',`data-date="${e(date)}" aria-pressed="${selected===date}"`);}).join('')}</div>`:'<p class="jx-muted">尚未确定日期。可以在记录时补上日期，也可以保留一个空白日。</p>';
  let records='';
  if(selected){
    const key='day-moments:'+journey.id+':'+selected,list=await getList(key,'/journeys/'+url(journey.id)+'/moments?limit=24&day='+url(selected));
    const ownDay=known.items.find(item=>item.local_date===selected);
    records=`<div class="jx-day-heading"><h3>${e(dateLabel(selected))}</h3>${writable?button('记录这一天','jx-record',journey.id,'',`data-date="${e(selected)}"`):''}</div>${ownDay?.note?`<p class="jx-day-note">${e(ownDay.note)}</p>`:''}${list.error?errorBlock(list.error):list.items.length?timeline(list.items):`<div class="jx-day-empty"><p>${ownDay?.intentional_blank?'这一天，特意留了白。':'这一天还没有可见记录。'}</p>${writable?button('保留空白','jx-blank-day',journey.id,'',`data-date="${e(selected)}"`):''}</div>`}${more(list,key)}`;
  }
  return `<section class="jx-days">${controls}${calendarHtml}${calendar?'':more(known,'days:'+journey.id)}${records}${writable?button('添加一个日期','jx-add-day',journey.id):''}</section>`;
}
async function journeyDetail(id) {
  const data=await getObject('journeys',id), item=data.item, state=modes.get(id)||{mode:'timeline',offset:0};modes.set(id,state);
  if(item._local_status==='invalid')return screen('journey',localStatus(item)+unsentRecovery(item,'journey')+'<a class="jx-back" href="#journeys">返回旅程</a>');
  const writable=['owner','editor'].includes(data.role||journeyRole(item)), owner=item.customer_id===who(),cloudId=item._cloud_id||(!String(item.id).startsWith('local_')?id:null);
  const list=await getList('timeline:'+id,'/journeys/'+url(id)+'/moments?limit=24');
  const cards=list.items.map(row=>momentCard(row)).join('');
  const content=state.mode==='days'?await daysView(item,state,writable):state.mode==='map'?placeSketch(list.items)+more(list,'timeline:'+id):list.error?errorBlock(list.error):list.items.length?(state.mode==='canvas'?canvasMarkup(id,cards):state.mode==='timeline'?timeline(list.items):`<section class="jx-masonry" aria-label="这段旅程的片刻">${cards}</section>`)+more(list,'timeline:'+id):`<section class="jx-journey-empty rm-first-page"><span aria-hidden="true">✎</span><div><h2>第一页还空着</h2><p>写入的照片、声音和文字，会按日期排在这里。</p></div></section>`;
  const menu=`<details class="jx-collection-menu"><summary aria-label="旅程选项">•••</summary><div class="jx-context-panel">${cloudId?button('共同成员','jx-members',cloudId):''}${owner?`<a class="jx-button" href="#assistant?journey=${url(id)}">聊聊这段旅程</a><a class="jx-button" href="#journey-plan/${url(cloudId||id)}">私人计划</a>`+button('删除旅程','jx-delete-journey',id,'jx-text-button'):''}${cloudId?journeyServiceNotes('journey',cloudId,{writable}):''}<p>${e(item.timezone||'')} · ${owner?'我的旅程':'同行旅程'}</p></div></details>`;
  const count=Math.max(Number(item.visible_moment_count)||0,list.items.length);
  const newest=recentlyWritten.get(id),recent=newest&&!list.items.some(note=>note.id===newest)?'<p class="rm-recent-note">刚写入手账 <a href="#moment/'+url(newest)+'">查看这一刻 ›</a></p>':'';
  const meta=[item.destination,item.start_date?dateLabel(item.start_date):'',count+' 个片刻'].filter(Boolean).join(' · ');
  const intro=`<header class="rm-book-detail"><div class="rm-book-top-actions">${bookToolbarLink()}${menu}</div><div class="rm-book-hero"><div data-collection-preview class="rm-book-photo" aria-hidden="true"></div><div class="rm-detail-jacket" data-motion-key="journey-${e(id)}">${jacket(item.color,nameOf(item),e)}</div><div class="rm-book-intro"><small>${owner?'我的手账':'同行手账'}</small><h1>${e(nameOf(item))}</h1><p>${e(meta)}</p></div></div><div class="rm-book-command">${writable?button(shellIcon('plus',16)+'写入片刻','jx-record',id,'rm-book-create'):''}${cloudId?button('分享此手账','jx-share-journey',cloudId,'rm-secondary-command'):''}${owner?button('修改手账','jx-edit-journey',id,'rm-secondary-command'):''}</div></header>`;
  return screen('journey',intro+localStatus(item)+conflictPanel(item,'journey')+`<div class="jx-viewbar rm-book-view"><div class="jx-tabs" role="tablist" aria-label="阅读方式">${[['timeline','阅读'],['wall','画廊'],['days','日期'],['map','地点'],['canvas','空间']].map(([mode,label])=>button(label,'jx-view-'+mode,id,state.mode===mode?'is-selected':'',`role="tab" aria-selected="${state.mode===mode}"`)).join('')}</div></div>${recent}${content}`);
}
async function momentDetail(id) {
  const {item}=await getObject('moments',id),mine=item.author_id===who();
  if(item._local_status==='invalid')return screen('moment',localStatus(item)+unsentRecovery(item,'moment')+'<a class="jx-back" href="#moments">返回我的片刻</a>');
  let journey=null;if(item.journey_id){try{journey=(await getObject('journeys',item.journey_id)).item;}catch{/* The author's record survives its container. */}}
  const cloudId=item._cloud_id||(!String(item.id).startsWith('local_')?id:null),hasMedia=!!(item.media_ids?.length||item._media_draft||item._media_pending),back=returnRoutes.get(id)||(journey?'#journey/'+url(journey.id):'#moments');
  const prose=item.text||(item.intentional_blank?'这一刻，留了白。':item.emotion||item.place?.name||(coordinates(item.place)?'手动标注地点 · '+coordinates(item.place):''));
  const facts=`<dl class="jx-detail-facts"><div><dt>作者</dt><dd>${e(authorLabel(item))}</dd></div>${item.emotion?`<div><dt>心情</dt><dd>${e(item.emotion)}</dd></div>`:''}${item.place?`<div><dt>地点</dt><dd>${e((item.place.name||item.place.label||item.place.address||'手动标注地点')+(coordinates(item.place)?' · '+coordinates(item.place):''))}</dd></div>`:''}${item.companions?.length?`<div><dt>同行</dt><dd>${e(item.companions.join('、'))}</dd></div>`:''}<div><dt>发生时间</dt><dd>${e(item.time_precision==='exact'?stamp(item.occurred_at,item.timezone):dateLabel(item.local_date))}${item.timezone?' · '+e(item.timezone):''}</dd></div><div><dt>记录于</dt><dd>${e(stamp(item.recorded_at||item.created_at))}</dd></div><div><dt>所属旅程</dt><dd>${journey?`<a href="#journey/${url(journey.id)}">${e(nameOf(journey))}</a>`:(item.journey_id?'原旅程已归档或不可访问，记录仍归作者所有。':'随手记')}</dd></div></dl>`;
  const date=dateLabel(item.local_date),place=item.place?.name||item.place?.label||item.place?.address;
  const privacy=item.visibility==='members'?'同行可见':'仅自己可见';
  const collection=journey?`<a class="rm-note-source" href="#journey/${url(journey.id)}">${shellIcon('journeys',17)}${e(nameOf(journey))}<span aria-hidden="true">›</span></a>`:'<span class="rm-note-source">随手记</span>';
  return screen('moment',`<article class="jx-moment-detail rm-reader ${hasMedia?'rm-reader-media jx-focus-media':'rm-reader-text jx-focus-note'}">
    <header class="rm-reader-bar jx-focus-header"><a class="rm-return jx-back" href="${e(back)}" data-motion-return="moment-${e(id)}" aria-label="返回刚才的内容"><span aria-hidden="true">‹</span> 返回</a><span>片刻</span><small>${e(privacy)}</small></header>
    ${localStatus(item)}${conflictPanel(item,'moment')}
    <div class="rm-reading-column"><header class="rm-dateline"><div>${collection}<h1>${e(date)}</h1><p>${e([authorLabel(item),place].filter(Boolean).join(' · '))}</p></div></header>
    <div class="rm-note-stage jx-focus-stage" data-motion-key="moment-${e(id)}">${mediaMarkup(item,true)}${localMediaMarkup(item,true)}${journeyHooks.detail?.(item)||''}
    ${prose?`<div class="jx-focus-paper jx-aged-paper rm-reading-leaf" ${paperAttrs(item)}><div class="jx-full-prose">${e(prose)}</div>${item.emotion&&item.text?`<p class="rm-emotion">${e(item.emotion)}</p>`:''}</div>`:''}</div>
    <div class="rm-note-command jx-focus-actions">${mine?button('编辑记录','jx-edit-moment',id,'jx-focus-edit')+button('移入旅程','jx-move-moment',id,'jx-quiet-button')+(cloudId?button('选择分享','jx-share-moment',cloudId,'jx-quiet-button'):''):''}</div>
    <details class="jx-detail-inspector rm-note-inspector"><summary>更多 <span>记录信息与原文</span></summary><div class="rm-note-facts"><h2>这一刻的细节</h2>${facts}${mine&&typeof item.original_text==='string'?`<details class="jx-original"><summary>查看最初的原文</summary><pre>${e(item.original_text||'最初未附加文字。')}</pre></details>`:''}<div class="jx-inspector-actions">${mine?(cloudId?button('授权分享','jx-share-grant',cloudId):'')+button('删除','jx-delete-moment',id,'jx-text-button'):''}</div>${mine&&cloudId?journeyServiceNotes('moment',cloudId):''}</div></details></div></article>`);
}
function placeSketch(items){const sketch=buildPlaceSketch(items);return `<section class="jx-place-sketch"><div class="jx-place-caption"><h2>走过的地点</h2><p>${e(sketch.caption)}</p><span>仅展示当前已加载记录中的手动地点。</span></div>${sketch.points.length?`<div class="jx-place-canvas" aria-label="手动坐标相对位置示意"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="${sketch.points.map(point=>point.x+','+point.y).join(' ')}" fill="none" stroke="currentColor" stroke-width=".35" stroke-dasharray="1.2 1.6"/></svg>${sketch.points.map(point=>`<a class="jx-place-point" href="#moment/${url(point.id)}" style="left:${point.x}%;top:${point.y}%" data-place-id="${e(point.id)}" aria-label="${e(point.label)}"><span>${point.index}</span></a>`).join('')}</div>`:'<div class="jx-place-empty">还没有手动坐标。地点名称仍会保留在下面的列表中。</div>'}<ol class="jx-place-list">${sketch.points.map(point=>`<li><a href="#moment/${url(point.id)}"><span class="jx-place-number">${point.index}</span><div><strong>${e(point.label)}</strong><span>${e(dateLabel(point.local_date))} · ${point.latitude}, ${point.longitude}</span></div></a></li>`).join('')}${sketch.unlocated.map(point=>`<li><a href="#moment/${url(point.id)}"><span class="jx-place-number">·</span><div><strong>${e(point.label)}</strong><span>${e(dateLabel(point.local_date))} · 尚未填写坐标</span></div></a></li>`).join('')}</ol></section>`+trackMarkup(sketch.points);}

export function isJourneyPage(page) { return ['home','moments','journeys','journey','moment','record-history','location-pending'].includes(page)||isCollaborationPage(page)||isSharingPage(page)||isJourneyServicePage(page)||isJourneyCopyPage(page)||isJourneyMemoryPage(page); }
export async function journeyPage(page,parts=[]) {
  if(!isJourneyPage(page)) return '';
  const owner=scope(),id=parts[1]?decodeURIComponent(parts[1]):null;current={page,id};
  if(C.deviceGuest?.()&&['memory-search','memories'].includes(page))return guestArchivePage(page);
  if(C.deviceGuest?.()&&(isCollaborationPage(page)||isSharingPage(page)||isJourneyServicePage(page)))return screen(page,C.needLogin());
  if(isJourneyMemoryPage(page))return screen(page,await journeyMemoryPage(page,parts));
  if(isJourneyCopyPage(page))return screen(page,await journeyCopyPage(page,parts));
  if(!owner&&page==='journey-share-moderation'&&C.state.me?.staff)return screen(page,await sharingPage(page,parts));
  if(!owner) return screen(page==='home'?'moments':page,heading('留住自己的片刻','登录后，记录会保存在你的私人档案里。')+`<section class="jx-login">${C.needLogin()}</section>`);
  try { let html;if(isJourneyServicePage(page))html=screen(page,await journeyServicesPage());else if(isSharingPage(page))html=screen(page,await sharingPage(page,parts));else if(isCollaborationPage(page))html=screen(page,await collaborationPage(page,parts));else if(page==='location-pending')html=await pendingLocationPage();else if(page==='record-history')html=await recordHistoryPage();else if(page==='home'||page==='moments')html=await archivePage();else if(page==='journeys')html=await journeysPage();else{if(!id)throw new Error('没有找到这条记录');html=page==='journey'?await journeyDetail(id):await momentDetail(id);}assertOwner(owner);return html; }
  catch(error){if(owner!==who())return '';return screen(page,heading('暂时无法打开')+errorBlock(error.message)+'<a class="jx-back" href="#moments">返回我的片刻</a>');}
}

const fields=['title','destination','start_date','end_date','timezone','color','text','emotion','place_name','companions','time_precision','local_date','local_time','utc_offset','journey_id','note','latitude','longitude','visibility'];
function fieldValue(form,name) { return form.elements?.namedItem?.(name)?.value ?? form.elements?.[name]?.value ?? ''; }
function readForm(form) {
  const value=Object.fromEntries(fields.map(name=>[name,fieldValue(form,name)]));
  for(const name of ['country','country_code','province','province_code','city','city_code','place_source','location_pending'])if(form.elements?.namedItem?.(name))value[name]=fieldValue(form,name);
  value.intentional_blank=!!(form.elements?.namedItem?.('intentional_blank')||form.elements?.intentional_blank)?.checked;
  value.visibility=value.visibility||form.dataset.visibility||'private';
  value.client_id=form.dataset.clientId;value.media_ids=mediaDraftIds(form)??objects.get('moments:'+form.dataset.id)?.item?.media_ids??[];return value;
}
function input(name,label,value='',type='text',extra='') {
  return `<label class="jx-field"><span>${label}</span><input name="${name}" type="${type}" value="${e(value)}" ${extra}></label>`;
}
function showDialog(title,body,details) {
  editor={...details,saved:false};C.dialog(title,body);mountJourneys();
}
function formFoot(label,notice='保存到你的私人档案，不会自动分享。',editingMoment=false) {
  if(editingMoment)return `</div><div class="jx-form-error" role="alert" aria-live="polite"></div><div class="jx-form-foot rm-edit-foot"><div><p class="jx-privacy-notice">${e(notice)}</p><span class="jx-draft-state" aria-live="polite">自动保存草稿</span></div><button type="submit" class="jx-button jx-primary">${e(label)}</button></div>`;
  return `<p class="jx-privacy-notice">${e(notice)}</p><div class="jx-form-error" role="alert" aria-live="polite"></div><div class="jx-form-foot"><span class="jx-draft-state" aria-live="polite">自动保存草稿</span><button type="submit" class="jx-button jx-primary">${label}</button></div>`;
}
async function openJourney(id) {
  const owner=scope();assertOwner(owner);
  const item=id?(await getObject('journeys',id)).item:{timezone:zone(),color:'moss'};
  if(id&&item.customer_id!==owner)throw new Error('只有创建者可以编辑旅程信息');
  const saved=drafts.read(owner,'journey',id||'new'),value={...item,...saved};
  const body=`<form id="jx-journey-form" class="rm-book-form" data-owner="${e(owner)}" data-id="${e(id||'')}" data-version="${e(value.version||item.version||'')}" data-client-id="${e(value.client_id||uniqueId())}"><div class="rm-cover-editor">${jacket(value.color,value.title,e)}<div>${input('title','手账名称',value.title,'text','required maxlength="160" autocomplete="off" placeholder="比如：沿着海岸慢慢走"')}</div></div><fieldset class="jx-color-field"><legend>封面的颜色</legend>${colors.map(color=>`<label class="jx-swatch jx-${color}"><input type="radio" name="color" value="${color}" ${value.color===color?'checked':''}><span>${colorNames[color]}</span></label>`).join('')}</fieldset><details class="rm-book-dates"><summary>日期与地点 <span>选填</span></summary><div class="jx-form-grid">${input('destination','目的地（可选）',value.destination,'text','maxlength="200"')}${input('timezone','旅程时区',value.timezone,'text','required list="jx-zones"')}${input('start_date','出发日期（可选）',value.start_date,'date')}${input('end_date','结束日期（可选）',value.end_date,'date')}</div></details>${zoneOptions()}${formFoot(id?'保存修改':'创建手账',C.deviceGuest?.()?'仅自己可见 · 保存在此浏览器。':'仅自己可见')}</form>`;
  showDialog(id?'编辑手账':'新建手账',body,{owner,kind:'journey',id:id||'new'});
  const form=q('#jx-journey-form');updateBookCover(form);form?.elements?.namedItem('title')?.focus();
}
async function openMove(id) {
  const owner=scope();assertOwner(owner);await syncJourneyOffline();invalidate();
  const {item}=await getObject('moments',id);
  if(item.author_id!==owner)throw new Error('只能整理自己留下的记录');
  if(item._local_status&&item._local_status!=='synced')throw new Error('这条记录尚未完成同步，请联网同步后再移入旅程');
  const list=await getList('move-journeys','/journeys?limit=100');if(list.error)throw new Error(list.error);
  const choices=list.items.filter(x=>journeyRole(x)!=='viewer'&&!['pending','attachments','conflict','invalid'].includes(x._local_status)&&x.id!==item.journey_id&&x._cloud_id!==item.journey_id);
  if(!choices.length&&!list.next){showDialog('移入旅程','<p>还没有可以移入的其他旅程。先在“回忆”中创建一段旅程，这条记录会留在原处。</p><a class="jx-button jx-primary" href="#journeys">去回忆整理</a>',{owner,kind:'move',id});return;}
  showDialog('移入旅程',`<form id="jx-move-form" data-owner="${e(owner)}" data-id="${e(id)}" data-version="${item.version}"><label class="jx-field"><span>选择旅程</span><select name="journey_id" required>${choices.map(x=>`<option value="${e(x.id)}">${e(nameOf(x))}</option>`).join('')}</select></label><div class="jx-move-more">${list.next?button('加载更多旅程','jx-move-more'):''}</div><p class="jx-privacy-notice">原文、附件和发生时间保持不变。移入后仅自己可见，旧的在线分享会撤回；已下载的副本不受影响。</p><div class="jx-form-error" role="alert"></div><div class="jx-form-foot"><button type="submit" class="jx-button jx-primary">移入旅程</button></div></form>`,{owner,kind:'move',id});
}
function zoneOptions(){return '<datalist id="jx-zones"><option value="Asia/Shanghai">中国</option><option value="Asia/Tokyo">日本</option><option value="Europe/Lisbon">葡萄牙</option><option value="Europe/Paris">法国</option><option value="America/New_York">纽约</option><option value="America/Los_Angeles">洛杉矶</option><option value="Pacific/Auckland">新西兰</option><option value="UTC">协调世界时</option></datalist>';}
function journeyOptions(value,items,known) {
  const rows=items.filter(item=>journeyRole(item)!=='viewer');if(value.journey_id&&!rows.some(item=>item.id===value.journey_id)&&(!known||journeyRole(known)!=='viewer'))rows.push({id:value.journey_id,title:known?.id===value.journey_id?nameOf(known):'草稿中的旅程'});
  return `<option value="">随手记 · 不必先创建旅程</option>${rows.map(item=>`<option value="${e(item.id)}" ${item.id===value.journey_id?'selected':''}>${e(nameOf(item))}</option>`).join('')}`;
}
async function openMoment(id='',journeyId='',date='') {
  const owner=scope();assertOwner(owner);
  const item=id?(await getObject('moments',id)).item:{};
  if(id&&item.author_id!==owner)throw new Error('只能修改自己写下的记录');
  const draftKey=id||(journeyId?'book:'+journeyId:'new'),draft=drafts.read(owner,'moment',draftKey),known=objects.get('journeys:'+journeyId)?.item;
  if(!id&&known&&journeyRole(known)==='viewer')throw new Error('你在这段旅程中只有查看权限，可以从片刻页面记录自己的内容');
  const nowFields=!id&&!date&&!draft?{time_precision:'exact',...localTimeFields(new Date().toISOString(),item.timezone||known?.timezone||zone())}:{};
  const value={text:'',emotion:'',place_name:item.place?.name||item.place?.label||item.place?.address||'',companions:(item.companions||[]).join('、'),timezone:item.timezone||known?.timezone||zone(),time_precision:date?'day':'unknown',local_date:date,journey_id:journeyId,...item,...(item.occurred_at?localTimeFields(item.occurred_at,item.timezone):{}),...nowFields,...draft};
  if(journeyId&&!id)value.journey_id=journeyId;
  value.province??=item.place?.province||'';value.city??=item.place?.city||'';value.location_pending??=id?!!item.location_pending:true;
  if(Array.isArray(value.companions))value.companions=value.companions.join('、');value.latitude??=item.place?.latitude??'';value.longitude??=item.place?.longitude??'';
  const choices=lists.get('journeys')||{items:[]};
  const body=`<form id="jx-moment-form" data-owner="${e(owner)}" data-id="${e(id)}" data-version="${e(value.version||item.version||'')}" data-client-id="${e(value.client_id||uniqueId())}" data-draft-key="${e(draftKey)}" data-book-id="${e(journeyId)}" data-book-title="${e(known?nameOf(known):'')}" data-visibility="${e(item.visibility||'private')}">${id?'<div class="rm-edit-scroll">':''}<input type="hidden" name="location_pending" value="${value.location_pending}">${id?'<div class="rm-edit-intro"><span>片刻正文</span><small>修改后保留最初的原文</small></div>':''}${!id?mediaComposerMarkup({compact:true,capture:true}):''}<label class="jx-field jx-prose-field"><span class="jx-sr-only">想留下什么？</span><textarea name="text" rows="3" maxlength="20000" placeholder="此刻，想留下什么？">${e(value.text)}</textarea></label>${id?'<h3 class="rm-edit-group">影像与声音</h3>'+mediaComposerMarkup({compact:true,capture:false})+'<h3 class="rm-edit-group">记录信息</h3>':''}<div class="jx-compose-tools"><details class="jx-compose-option" data-compose-field="emotion" ${!id&&value.emotion?'open':''}><summary>心情${value.emotion?' · '+e(value.emotion):''}</summary><div class="jx-compose-option-body"><div class="jx-emotion-row" aria-label="心情快捷选择">${emotions.map(emotion=>button(emotion,'jx-emotion','','',`data-value="${emotion}"`)).join('')}</div>${input('emotion','也可以自己写',value.emotion,'text','maxlength="80"')}</div></details><details class="jx-compose-option" data-compose-field="place" ${!id&&(value.place_name||value.latitude!=='')?'open':''}><summary>地点${value.place_name?' · '+e(value.place_name):''}</summary><div class="jx-compose-option-body">${input('province','省 / 州',value.province,'text','maxlength="120" placeholder="例如：云南省"')}${input('city','城市',value.city,'text','maxlength="120" placeholder="例如：大理市"')}${input('place_name','在哪里',value.place_name,'text','maxlength="300" placeholder="手动记下一个地点"')}<div class="jx-form-grid">${input('latitude','纬度（可选）',value.latitude,'number','step="any" min="-90" max="90"')}${input('longitude','经度（可选）',value.longitude,'number','step="any" min="-180" max="180"')}</div></div></details><details class="jx-compose-option jx-more-fields" data-compose-field="time" ${!id&&value.time_precision!=='unknown'?'open':''}><summary>时间${value.local_date?' · '+e(dateLabel(value.local_date)):''}</summary><div class="jx-compose-option-body jx-form-grid"><label class="jx-field"><span>记得多准确？</span><select name="time_precision">${[['unknown','日期不详'],['day','记得哪一天'],['month','大约哪个月'],['year','大约哪一年'],['exact','记得具体时间']].map(([key,label])=>`<option value="${key}" ${value.time_precision===key?'selected':''}>${label}</option>`).join('')}</select></label><div class="jx-date-field">${input('local_date','发生日期',value.local_date,value.time_precision==='month'?'month':value.time_precision==='year'?'text':'date')}</div><div class="jx-exact-field">${input('local_time','当地时间',value.local_time,'time','step="0.001"')}</div>${input('timezone','发生地点的时区',value.timezone,'text','list="jx-zones"')}<div class="jx-exact-field">${input('utc_offset','时差（时间重复时填写）',value.utc_offset,'text','placeholder="例如 -04:00"')}</div></div></details><details class="jx-compose-option" data-compose-field="companions" ${!id&&value.companions?'open':''}><summary>同行${value.companions?' · '+e(value.companions):''}</summary><div class="jx-compose-option-body">${input('companions','同行的人（顿号或逗号分隔）',value.companions,'text')}</div></details><details class="jx-compose-option" data-compose-field="collection"><summary>放入旅程</summary><div class="jx-compose-option-body"><label class="jx-field"><span>放进哪段旅程</span><select name="journey_id" ${id||journeyId?'disabled':''}>${journeyOptions(value,choices.items,known)}</select></label>${!id?'<div class="jx-picker-more"></div>':''}</div></details><details class="jx-compose-option" data-compose-field="visibility"><summary>${value.visibility==='members'?'对同行可见':'仅自己'} · 可见范围</summary><div class="jx-compose-option-body">${visibilityFields(value)}<label class="jx-check"><input type="checkbox" name="intentional_blank" ${value.intentional_blank?'checked':''}><span>特意留白，不补上文字</span></label></div></details></div>${zoneOptions()}${journeyHooks.composer?.(value)||''}${formFoot(id?'保存修改':value.visibility==='members'?'保存给同行':'私密保存',value.visibility==='members'?'只对这段旅程的当前成员可见。':'仅自己 · 保存不会自动分享。',!!id)}</form>`;
  showDialog(id?'编辑这一刻':'记下一刻',body,{owner,kind:'moment',id:id||'new',source:item});
  if(value.auto_place&&q('#jx-moment-form'))q('#jx-moment-form').dataset.autoPlace='true';
  if(!id){mountCaptureLayout(q('#jx-moment-form'));mountTravelCapture(q('#jx-moment-form'),value);}
  const mediaForm=q('#jx-moment-form');if(mediaForm)await openMediaComposer(mediaForm,value.media_ids||[],()=>saveDraft(mediaForm),item._media_draft||null);
  configureTime(q('#jx-moment-form'));
  if(!id&&!lists.has('journeys')){
    const list=await getList('journeys','/journeys?limit=24');assertOwner(owner);
    const select=q('#jx-moment-form select[name="journey_id"]');
    if(select&&editor?.owner===owner){select.innerHTML=journeyOptions({...value,journey_id:select.value||value.journey_id},list.items,known);renderPickerMore(list);}
  }else if(!id)renderPickerMore(choices);
}
function renderPickerMore(list){const target=q('.jx-picker-more');if(target)target.innerHTML=list.next?button('查找更多旅程','jx-picker-more'):list.error?`<p class="jx-muted">旅程列表未能读取。可先保存到随手记。</p>`:'';}
function configureTime(form) {
  if(!form)return;const precision=fieldValue(form,'time_precision');
  form.querySelectorAll?.('.jx-date-field').forEach(node=>node.hidden=precision==='unknown');
  form.querySelectorAll?.('.jx-exact-field').forEach(node=>node.hidden=precision!=='exact');
  const input=form.elements?.namedItem?.('local_date');
  if(input){const old=input.value;input.type=precision==='month'?'month':precision==='year'?'text':'date';input.value=precision==='month'?old.slice(0,7):precision==='year'?old.slice(0,4):old;input.required=precision!=='unknown';input.placeholder=precision==='year'?'例如 2026':'';}
  const time=form.elements?.namedItem?.('local_time');if(time)time.required=precision==='exact';
}
function formError(form,error){const target=q('.jx-form-error',form);if(target){target.textContent=error.message||String(error);target.focus?.();}}
function saveDraft(form) {
  if(!form||!['jx-journey-form','jx-moment-form'].includes(form.id))return;
  const owner=form.dataset.owner;if(owner!==who())return;
  const kind=form.id==='jx-moment-form'?'moment':'journey';
  const value={...readForm(form),auto_place:form.dataset.autoPlace==='true',version:Number(form.dataset.version)||undefined};
  const persistent=drafts.write(owner,kind,form.dataset.draftKey||form.dataset.id||'new',value);
  const status=q('.jx-draft-state',form);if(status)status.textContent=persistent?'草稿已留在当前设备 · 尚未保存到档案':'草稿暂留在本页，设备存储不可用';
}
function updateBookCover(form){
 if(form?.id!=='jx-journey-form')return;
 const title=fieldValue(form,'title').trim(),cover=q('.rm-book-jacket',form),save=q('[type=submit]',form);
 if(cover){cover.dataset.coverTone=fieldValue(form,'color')||'paper';cover.querySelector('strong').textContent=title||'游心';}
 if(save)save.disabled=!title;
}
export function journeyInput(el){if(journeyMemoryInput(el)||journeyCopyInput(el)||sharingInput(el))return;const form=el?.closest?.('form');updateBookCover(form);saveDraft(form);}
export async function journeyChange(el){if(journeyCopyChange(el))return true;if(sharingChange(el))return true;if(await mediaChange(el))return true;if(journeyMemoryChange(el))return true;const form=el?.closest?.('form');if(!form?.id?.startsWith('jx-'))return false;updateBookCover(form);if(el.name==='time_precision')configureTime(form);if(el.name==='timezone'){const offset=form.elements.namedItem('utc_offset');if(offset)offset.value='';}if(el.name==='visibility'){const shared=fieldValue(form,'visibility')==='members',notice=q('.jx-privacy-notice',form),submit=q('button[type="submit"]',form),summary=q('[data-compose-field="visibility"] > summary',form);if(summary)summary.textContent=(shared?'对同行可见':'仅自己')+' · 可见范围';if(notice)notice.textContent=shared?'你已明确选择对这段旅程的当前有效成员可见。':'保存到你的私人档案，不会自动分享。';if(submit&&!form.dataset.id&&!form.dataset.captureMounted)submit.textContent=shared?'保存给同行':'私密保存';updateCapturePrivacy(form);}saveDraft(form);return true;}
export function mountJourneys() {
  if(!detailKeysInstalled&&globalThis.document?.addEventListener){detailKeysInstalled=true;document.addEventListener('keydown',event=>{if(event.key!=='Escape'||q('dialog[open]')||!q('.jx-focus-detail'))return;event.preventDefault();const inspector=q('.jx-detail-inspector[open]');if(inspector){inspector.open=false;q('summary',inspector)?.focus();}else q('.jx-focus-header .jx-back')?.click();});}
  mountJourneyMemory();
  mountJourneyCopy();
  offlineOwnerChanged();
  mountJourneyMedia();
  mountJourneySharing();
  mountJourneyServices();
  mountJourneyCanvas();mountCollectionPreview();
  const trackOwner=scope();mountTrack(trackOwner,current.page==='journey'?current.id:null,who);
  const dialog=q('dialog');if(!dialog||(!q('form[id^="jx-"]',dialog)&&!q('.jx-delete-confirm',dialog)))return;
  dialog.classList.add('jx-dialog');
  if(q('#jx-moment-form',dialog))dialog.classList.add('jx-record-sheet');
  const close=q('.dialog-close',dialog);if(close)close.innerHTML='<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  if(!dialog.dataset.jxMounted){dialog.dataset.jxMounted='1';const owner=editor?.owner;dialog.addEventListener('close',()=>{if(!editor?.saved&&editor?.owner===owner)saveDraft(q('form',dialog));});dialog.addEventListener('cancel',event=>{const form=q('form',dialog);if(form?.dataset.busy==='true'){event.preventDefault();return;}saveDraft(form);});}
}

export async function journeySubmit(form) {
  if(form?.id==='jx-device-search'&&C.deviceGuest?.()){const value=fieldValue(form,'q').trim();globalThis.location.hash='#memory-search'+(value?'?q='+url(value):'');return true;}
  if(await travelContextSubmit(form))return true;
  if(await journeyMemorySubmit(form))return true;
  if(await journeyCopySubmit(form))return true;
  if(await journeyServicesSubmit(form))return true;
  if(await sharingSubmit(form))return true;
  if(await collaborationSubmit(form))return true;
  if(!form?.id?.startsWith('jx-'))return false;
  if(form.dataset.busy==='true')return true;
  const owner=form.dataset.owner||who();
  const controls=[...(form.querySelectorAll?.('button[type="submit"]')||[]),...(form.closest?.('dialog')?.querySelectorAll?.('.dialog-close,.sx-capture-close')||[])];
  form.dataset.busy='true';controls.forEach(control=>control.disabled=true);saveDraft(form);
  try {
    assertOwner(owner);const value=readForm(form),id=form.dataset.id;let result,kind;
    if(form.id==='jx-move-form'){
      await request('/moments/'+url(id)+'/move','POST',{version:Number(form.dataset.version),journey_id:value.journey_id},owner);
      if(editor)editor.saved=true;q('dialog.jx-dialog')?.close();invalidate();C.toast('已移入旅程，仅自己可见');await redraw();return true;
    }else if(form.id==='jx-journey-form'){
      kind='journey';if(!value.title.trim())throw Error('请填写手账名称');const body={title:value.title.trim(),destination:value.destination||null,start_date:value.start_date||null,end_date:value.end_date||null,timezone:value.timezone,color:value.color||'paper'};
      if(body.start_date&&body.end_date)dateSpanPage(body.start_date,body.end_date,{limit:1});
      result=await request('/journeys'+(id?'/'+url(id):''),id?'PATCH':'POST',{...body,...(id?{version:Number(form.dataset.version)}:{client_id:value.client_id})},owner);
    }else if(form.id==='jx-moment-form'){
      kind='moment';const media=C.offline===false?null:await prepareMediaComposer(form);if(media)value.media_ids=media.media_ids;else{const mediaIds=await completeMediaComposer(form);if(mediaIds!==null)value.media_ids=mediaIds;}
      const original=id?objects.get('moments:'+id)?.item?.place:null;value.original_place=original;
      if(original&&!form.elements?.namedItem?.('latitude')){if(value.place_name){value.latitude=original.latitude??'';value.longitude=original.longitude??'';}else value.original_place=null;}
      const body=momentPayload(value,{allowPendingMedia:!!media?.mediaPending});if(media)body._offline_media={mediaDraft:media.mediaDraft,mediaPending:media.mediaPending};
      if(id&&body.location_pending&&hasAdministrativePlace(body.place))body.location_pending=false;
      const captureJourney=id?value.journey_id:await prepareTravelCapture(form,body);

      if(id){result=await request('/moments/'+url(id),'PATCH',{...body,version:Number(form.dataset.version)},owner);}
      else{const journeyId=captureJourney||value.journey_id||(await ensureQuickJourney((path,method='GET',body)=>request(path,method,body,owner),owner,drafts,()=>who()===owner)).id;assertOwner(owner);result=await request('/journeys/'+url(journeyId)+'/moments','POST',{...body,client_id:value.client_id},owner);}
    }else if(form.id==='jx-day-form'){
      await request('/journeys/'+url(id)+'/days','POST',{local_date:value.local_date,note:value.note,intentional_blank:true},owner);
      editor.saved=true;q('dialog.jx-dialog')?.close();invalidate();C.toast('已私密保留这个日期');await redraw();return true;
    }else return false;
    drafts.remove(owner,kind,form.dataset.draftKey||id||'new');if(editor)editor.saved=true;q('dialog.jx-dialog')?.close();invalidate();
    C.toast(C.deviceGuest?.()?'已保存在此浏览器':result.local_saved?'已保存在本机，联网后同步':id?'修改已保存':result.item?.visibility==='members'?'已保存，对同行可见':'已保存到私人档案');await journeyHooks.afterSave?.(kind,result.item);assertOwner(owner);
    if(kind==='journey'&&!id){location.hash='#journey/'+url(result.item.id);return true;}
    if(kind==='moment'&&!id&&form.dataset.bookId){const book=result.item.journey_id||form.dataset.bookId;recentlyWritten.set(book,result.item.id);location.hash='#journey/'+url(book);}
    await redraw();
  }catch(error){formError(form,error);}
  finally{form.dataset.busy='false';controls.forEach(control=>control.disabled=false);}
  return true;
}

export async function journeyAction(el) {
  if(await travelContextAction(el))return true;
  if(journeyCanvasAction(el))return true;
  if(await journeyMemoryAction(el))return true;
  if(await journeyCopyAction(el))return true;
  if(await journeyServicesAction(el))return true;
  if(await sharingAction(el))return true;
  if(await collaborationAction(el))return true;
  if(await mediaAction(el))return true;
  const action=el?.dataset?.action;if(!action?.startsWith('jx-'))return false;
  const owner=scope();if(!owner){if(globalThis.location)location.hash='#login';return true;}
  const id=el.dataset.id||'';
  try {
    if(action==='jx-open-moment'){const hash=globalThis.location?.hash;if(hash&&!hash.startsWith('#moment/'))returnRoutes.set(id,hash);if(globalThis.location)location.hash='#moment/'+url(id);return true;}
    if(action==='jx-download-unsent'){const kind=el.dataset.kind,{item}=await getObject(kind==='journey'?'journeys':'moments',id);assertOwner(owner);if(!item._unsent_archive)throw new Error('这条记录没有本机未提交内容');const content=unsentText(item._unsent_archive.changes||{}),href=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'})),link=document.createElement('a');link.href=href;link.download='游心-本机未提交内容.txt';link.click();setTimeout(()=>URL.revokeObjectURL(href),1000);return true;}
    if(action==='jx-sync-retry'){el.disabled=true;try{await syncJourneyOffline();invalidate();await redraw();}finally{el.disabled=false;}return true;}
    if(action==='jx-conflict-cloud'||action==='jx-conflict-copy'){el.disabled=true;try{const item=await resolveOfflineConflict(el.dataset.kind,id,action==='jx-conflict-copy'?'copy':'cloud');invalidate();C.toast(action==='jx-conflict-copy'?'已另存为独立的本机记录':'已采用云端版本');if(globalThis.location)location.hash='#'+el.dataset.kind+'/'+url(item.id);await redraw();}finally{el.disabled=false;}return true;}
    if(action==='jx-record-history'){const dialog=q('dialog');if(dialog){saveDraft(q('form',dialog));dialog.dataset.captureHistory='true';dialog.close();}if(globalThis.location)location.hash='#record-history';return true;}
    if(action==='jx-record'){await openMoment('',id||(current.page==='journey'?current.id:''),el.dataset.date||'');return true;}
    if(action==='jx-new-journey'||action==='jx-edit-journey'){await openJourney(action==='jx-edit-journey'?id:'');return true;}
    if(action==='jx-edit-moment'){await openMoment(id);return true;}
    if(action==='jx-move-moment'){await openMove(id);return true;}
    if(action==='jx-move-more'){
      const list=lists.get('move-journeys');if(!list?.next||list.busy)return true;el.disabled=true;list.busy=true;
      try{const result=await request(list.endpoint+'&cursor='+url(list.next));list.items.push(...result.items);list.next=result.next_cursor;const form=q('#jx-move-form'),selected=form?.elements.namedItem('journey_id');if(selected){const before=selected.value;for(const item of result.items)if(journeyRole(item)!=='viewer'&&!String(item.id).startsWith('local_')){const option=document.createElement('option');option.value=item.id;option.textContent=nameOf(item);selected.append(option);}selected.value=before;}if(!list.next)el.remove();}finally{list.busy=false;el.disabled=false;}return true;
    }
    if(action==='jx-emotion'){const form=el.closest('form');form.elements.namedItem('emotion').value=el.dataset.value;saveDraft(form);return true;}
    if(action==='jx-reload'){invalidate();await redraw();return true;}
    if(action==='jx-more'||action==='jx-picker-more'){
      const key=action==='jx-picker-more'?'journeys':el.dataset.key==='moments'?'moments:all':el.dataset.key,list=lists.get(key);if(!list?.next||list.busy)return true;
      list.busy=true;el.disabled=true;
      try{const result=await request(list.endpoint+'&cursor='+url(list.next));list.items=[...new Map([...list.items,...result.items].map(item=>[item.id,item])).values()];list.next=result.next_cursor||null;list.error=null;
        if(action==='jx-picker-more'){const select=q('#jx-moment-form select[name="journey_id"]');if(select)select.innerHTML=journeyOptions({journey_id:select.value},list.items);renderPickerMore(list);}else await redraw();
      }catch(error){list.error=error.message;if(action==='jx-picker-more')renderPickerMore(list);else await redraw();}finally{list.busy=false;el.disabled=false;}return true;
    }
    if(['jx-view-wall','jx-view-canvas','jx-view-timeline','jx-view-days','jx-view-map','jx-days-prev','jx-days-next','jx-select-day'].includes(action)){
      const state=modes.get(id)||{mode:'timeline',offset:0};
      if(action.startsWith('jx-view-'))state.mode=action.slice('jx-view-'.length);
      if(action==='jx-days-prev'||action==='jx-days-next'){state.offset=Math.max(0,(state.offset||0)+(action==='jx-days-next'?21:-21));state.day=null;}
      if(action==='jx-select-day')state.day=el.dataset.date;
      modes.set(id,state);await redraw();return true;
    }
    if(action==='jx-blank-day'){el.disabled=true;try{await request('/journeys/'+url(id)+'/days','POST',{local_date:el.dataset.date,intentional_blank:true});invalidate();C.toast('已私密保留这一天');await redraw();}finally{el.disabled=false;}return true;}
    if(action==='jx-add-day'){
      showDialog('保留一个日期',`<form id="jx-day-form" data-owner="${e(owner)}" data-id="${e(id)}">${input('local_date','日期','','date','required')}${input('note','给这一天的一句备注（可选）','','text','maxlength="2000"')}${formFoot('保留空白')}</form>`,{owner,kind:'day',id});return true;
    }
    if(action==='jx-delete-journey'||action==='jx-delete-moment'){
      const kind=action==='jx-delete-journey'?'journey':'moment',data=await getObject(kind==='journey'?'journeys':'moments',id),item=data.item;
      if((kind==='journey'?item.customer_id:item.author_id)!==owner)throw new Error('只能删除自己的记录');
      showDialog(kind==='journey'?'删除这段旅程？':'删除这一刻？',`<div class="jx-delete-confirm"><p>${kind==='journey'?'旅程容器将被删除。你和同行者各自写下的原始记录仍保留在各自的私人档案。':'这条记录将从你的档案中移除。请确认删除的就是这段内容。'}</p><blockquote>${e(kind==='journey'?nameOf(item):(item.text||dateLabel(item.local_date)).slice(0,160))}</blockquote><div class="jx-form-error" role="alert"></div>${button('确认删除','jx-confirm-delete',id,'jx-danger',`data-kind="${kind}" data-version="${item.version}"`)}</div>`,{owner,kind:'delete',id});return true;
    }
    if(action==='jx-confirm-delete'){
      el.disabled=true;try{await request('/'+(el.dataset.kind==='journey'?'journeys':'moments')+'/'+url(id),'DELETE',{version:Number(el.dataset.version)});if(editor)editor.saved=true;q('dialog')?.close();invalidate();C.toast('已删除');if(globalThis.location)location.hash=el.dataset.kind==='journey'?'#journeys':'#moments';await C.refresh?.();}catch(error){formError(q('.jx-delete-confirm')||{},error);}finally{el.disabled=false;}return true;
    }
  }catch(error){C.toast(error.message||'操作未完成，请重试');}
  return true;
}

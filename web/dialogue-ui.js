import {offlineRequest,syncJourneyOffline} from './journey-offline.js';
import {createDialogueUnread} from './dialogue-unread.js';
let C,unread,pollTimer;
function updateUnread(count){if(!C)return;C.state.assistantUnreadCount=count;const entry=globalThis.document?.querySelector('.yx-assistant-entry');if(!entry)return;entry.setAttribute('aria-label','问问游心'+(count?'，有 '+count+' 条未读消息':''));let dot=entry.querySelector('.sx-assistant-unread');if(count&&!dot){dot=document.createElement('span');dot.className='sx-assistant-unread';dot.setAttribute('aria-hidden','true');entry.append(dot);}if(!count)dot?.remove();}
const readingDialogue=()=>globalThis.location?.hash?.split('?')[0]==='#assistant'&&globalThis.document?.visibilityState==='visible'&&!!$('#chatlog');
function markVisible(){if(readingDialogue()&&C.state.dialogueOwner===C.state.me?.customer?.id)unread?.markRead(C.state.conversationId,C.state.chat.filter(x=>x.role==='assistant'&&x.id).map(x=>x.id));}
export async function pollDialogueUnread(){if(!unread)return;await unread.refresh();if(readingDialogue()&&!C.state.dialogueBusy&&unread.hasUnread(C.state.conversationId)){await dialogueTools().then(()=>paint()).catch(()=>{});}}
const STORE = 'youxin-dialogue-v2:';
const serviceRoute = hash => /^#(?:service-(?:request|orders?|provider)(?:[/?]|$)|tour\/|tour-order\/|tour-records(?:[/?]|$))/.test(hash);
const returnRoute = hash => typeof hash === 'string' && hash.startsWith('#') && !['#', '#assistant', '#assistant/', '#journey', '#journey/'].includes(hash.split('?')[0]) ? hash : '#moments';
const $ = selector => globalThis.document?.querySelector(selector);
const welcome = s => ({ role: 'assistant', kind: 'welcome', text: s.me?.customer?.preferences?.destination ? `欢迎回来。你保存的目的地偏好是${s.me.customer.preferences.destination}。想继续聊行程，还是解决一项旅行需要？` : ['你好，我是游心。今天想从哪里出发？','你好，我是游心。想留住刚才的片刻，还是找一段过去的旅程？','你好，我是游心。有什么想慢慢说的，或需要我帮忙查的？'][(new Date().getDate()+Math.floor(new Date().getHours()/8))%3] });
function storage() { try {
    return globalThis.sessionStorage;
}
catch {
    return null;
} }
function persist() { const s = C.state; if (!s.dialogueOwner)
    return; try {
    storage()?.setItem(STORE + s.dialogueOwner, JSON.stringify({ expires: Date.now() + 30 * 86400000, conversationId: s.conversationId, dialogueJourneyId:s.dialogueJourneyId, dialogueJourneyTitle:s.dialogueJourneyTitle,dialogueNewestJourney:s.dialogueNewestJourney, dialogueNew: s.dialogueNew, chat: s.chat, dialogueDraft: s.dialogueDraft, dialogueScroll: s.dialogueScroll, dialogueSlots: s.dialogueSlots, dialogueConsent: s.dialogueConsent, dialoguePending: s.dialoguePending, dialogueRecommendations: s.dialogueRecommendations, dialogueReturn: s.dialogueReturn, dialogueExcursion: s.dialogueExcursion }));
}
catch { } }
function owner() { const s = C.state, id = s.me?.customer?.id || null; if (s.dialogueOwner !== id) {
    s.dialogueEpoch = (s.dialogueEpoch || 0) + 1;
    Object.assign(s, { dialogueOwner: id, conversationId: null, dialogueJourneyId:null, dialogueJourneyTitle:'', dialogueRouteJourney:null,dialogueNewestJourney:null,dialogueCheckJourney:false,dialogueEntryActive:false, dialogueNew: false, chat: [], dialogueDraft: '', dialogueScroll: null, dialogueSlots: {}, dialogueConsent: false, dialoguePending: null, dialogueBusy: false, dialogueError: '', dialogueLoaded: false, dialogueLoading: false, dialogueHistory: [], dialogueRecommendations: [], dialogueReturn: '#moments', dialogueExcursion: false });
    try {
        const saved = JSON.parse(storage()?.getItem(STORE + id) || 'null');
        if (saved?.expires > Date.now())
            Object.assign(s, saved);
    }
    catch { }
} if (!s.chat.length)
    s.chat = [welcome(s)]; return id; }
function fresh(id, epoch) { if (C.state.me?.customer?.id !== id) {
    owner();
    paint();
    return false;
} return C.state.dialogueEpoch === epoch; }
const starters=[
 ['map','规划行程','目的地、天数和同行人','想规划一段旅行，帮我从目的地、天数和人数开始梳理。'],
 ['van','找在地服务','接送、向导和在地体验','我想找当地的向导或交通服务，需要先确定哪些信息？'],
 ['book','整理旅行想法','把零散想法变成行程','我有几个旅行想法，想把它们整理成一个可执行的安排。']
];
function starterMarkup(){if(!C.state.chat.every(x=>x.kind==='welcome'))return '';return '<section class="rm-chat-starters" aria-label="从一个问题开始">'+starters.map(([asset,label,note],index)=>'<button type="button" data-action="dlg-prompt" data-id="'+index+'"><img src="/travel-icons/'+asset+'.png" alt=""><span>'+label+'<small>'+note+'</small></span><b aria-hidden="true">↗</b></button>').join('')+'</section>';}
function messageHTML() { return C.state.chat.map((x,index) => `<article class="bubble ${x.role === 'user' ? 'user' : 'assistant'}" ${x.kind === 'welcome' ? 'data-welcome="true"' : ''}>${x.kind==='welcome'?'<img class="rm-assistant-object" src="/travel-icons/compass.png" alt="">':''}<span class="dialogue-speaker">${x.role === 'user' ? '你' : '游心'}</span><div>${C.esc(x.text)}</div>${x.kind==='welcome'?'':'<button type="button" class="dialogue-copy" data-action="dlg-copy" data-id="'+index+'">复制</button>'}${(x.sources||[]).filter(v=>v.type==='moment').map((v,i)=>'<a class="memory-source" href="#moment/'+encodeURIComponent(v.id)+'">查看原始片刻 '+(i+1)+'</a>').join('')}${x.pending ? '<small>等待回复</small>' : ''}</article>`).join('')+starterMarkup(); }
function historyMarkup(){const s=C.state,groups=new Map();for(const item of s.dialogueHistory){const key=item.journey_id||'general';if(!groups.has(key))groups.set(key,{title:item.journey_id?(item.journey_title||'未命名旅程'):'较早的对话',items:[]});groups.get(key).items.push(item);}return [...groups.values()].map(group=>'<section class="dialogue-history-group"><h3>'+C.esc(group.title)+'</h3>'+group.items.map(item=>'<button type="button" class="btn ghost" data-action="dlg-open" data-id="'+C.esc(item.id)+'" aria-current="'+(item.id===s.conversationId)+'"><span>'+C.esc(item.slots?.destination||'旅行对话')+'</span><small>'+C.esc((item.updated_at||'').slice(0,10))+(item.id===s.conversationId?' · 当前':'')+'</small></button>').join('')+'</section>').join('')||'<p class="dialogue-status">还没有历史对话。</p>';}
function toolbar(){const s=C.state;return '<details class="dialogue-options"><summary aria-label="对话选项">•••</summary><div class="dialogue-menu"><div id="dialogue-consent">'+dialogueConsent()+'</div><p class="dialogue-status" id="dialogue-status">'+C.esc(s.dialogueNotice||'使用本地规则与已核验知识；天气和档期需要另行核实。')+'</p><p class="dialogue-status">不会自动读取位置或私人旅行素材。</p>'+C.btn('请人工客服协助','handoff','','ghost')+'<a href="/companion.html">模型与记忆设置</a><a href="#service-orders">我的服务进度</a><a href="#travel-records">我的旅行订单</a>'+(s.conversationId?C.btn('删除这段对话','dlg-delete',s.conversationId,'ghost'):'')+'</div></details>';}
function historyPanel(){return '<details class="dialogue-history"><summary aria-label="对话历史"><span aria-hidden="true">☰</span></summary><div class="dialogue-history-scrim" data-action="dlg-close-history"></div><aside class="dialogue-history-drawer" aria-label="按旅程整理的对话"><div class="dialogue-history-top"><h2>对话历史</h2><button type="button" data-action="dlg-close-history" aria-label="关闭对话历史">×</button></div>'+C.btn('开始新对话','dlg-new','','outline')+'<label class="chat-history-search">搜索历史消息<input type="search" id="roamind-history-search" maxlength="120"></label><div id="roamind-history-hits"></div><div id="dialogue-history-list">'+historyMarkup()+'</div><small>旅程对话与已归档对话保留至你删除；普通对话保存 30 天。</small></aside></details>';}
function growInput(input){if(!input?.style)return;input.style.height='auto';input.style.height=Math.min(160,input.scrollHeight)+'px';}
export function beginJourneyDialogue(journeyId,title=''){if(!C)return;owner();const s=C.state;if(s.dialogueJourneyId===journeyId)return;s.dialogueEpoch++;Object.assign(s,{dialogueJourneyId:journeyId,dialogueJourneyTitle:title,conversationId:null,dialogueNew:true,dialogueConsent:false,chat:[welcome(s)],dialogueDraft:'',dialogueScroll:null,dialogueSlots:{},dialoguePending:null,dialogueBusy:false,dialogueError:'',dialogueLoaded:false,dialogueLoading:false,dialogueRecommendations:[],dialogueRecommendationNotice:''});persist();}
async function ensureJourneyConversation(id,epoch){const s=C.state;if(!s.dialogueJourneyId||s.conversationId)return;let journeyId=s.dialogueJourneyId;if(journeyId.startsWith('local_')){await syncJourneyOffline();const r=await offlineRequest('/journeys/'+encodeURIComponent(journeyId));if(!fresh(id,epoch))return;journeyId=r.item._cloud_id;if(!journeyId)throw Error('旅程已保存在本机，联网同步后即可继续这段对话');}const r=await C.api('/ai/journey-conversation','POST',{journey_id:journeyId});if(!fresh(id,epoch))return;s.conversationId=r.item.id;s.dialogueJourneyId=journeyId;s.dialogueNew=false;s.dialogueConsent=!!r.item.model_consent;persist();}
function recommendations() { const s = C.state, slots = s.dialogueSlots || {}; return `${slots.destination ? `<div class="dialogue-next"><span>${C.esc([slots.destination, slots.start_date, slots.people ? slots.people + '人' : ''].filter(Boolean).join(' · '))}</span><div>${C.btn('找相关服务', 'dlg-recommend', '', 'outline')}${C.btn('带着需求去咨询', 'dlg-service', '', 'ghost')}</div></div>` : ''}${(s.dialogueRecommendations || []).slice(0, 2).map((x, i) => `<article class="dialogue-recommendation"><small>${x.product_line === 'tour' ? '游心 · 跟团线路' : '游心 · 已核验资源'}${x.provider_name ? ' · ' + C.esc(x.provider_name) : ''}</small><h3>${C.esc(x.title)}</h3><p>${C.esc(x.explanation || '价格和档期需在服务详情中核实')}</p>${C.btn('查看并确认需求', 'dlg-resource', String(i), 'outline')}</article>`).join('')}${s.dialogueRecommendationNotice ? `<p class="dialogue-status">${C.esc(s.dialogueRecommendationNotice)}</p>` : ''}`; }
function paint(scroll = false) { const s = C.state, log = $('#chatlog'); if (!log)
    return; log.innerHTML = messageHTML()+`<div id="dialogue-recommendations">${recommendations()}</div>`; const tools = $('#dialogue-tools'); if (tools)
    tools.innerHTML = toolbar(); const history=$('#dialogue-history-list');if(history)history.innerHTML=historyMarkup();const title=$('.dialogue-journey-title');if(title)title.textContent=s.dialogueJourneyTitle||'旅行助手'; const rec = $('#dialogue-recommendations'); if (rec)
    rec.innerHTML = recommendations(); const status = $('#dialogue-status'); if (status)
    status.textContent = s.dialogueBusy ? '正在整理你的问题…' : s.dialogueNotice || '未接入实时天气与开放信息；价格、档期需要核实。'; const error = $('#chat-form .form-error'); if (error)
    error.textContent = s.dialogueError || ''; const input = $('#chat-form [name=message]'); if (input && input.value !== s.dialogueDraft)
    input.value = s.dialogueDraft || ''; growInput(input); const button = $('#chat-form button[type=submit]'); if (button)
    button.disabled = !!s.dialogueBusy; const consent = $('#dialogue-consent'); if (consent)
    consent.innerHTML = dialogueConsent(); if (scroll)
    log.scrollTop = log.scrollHeight;
else if (s.dialogueScroll !== null)
    log.scrollTop = s.dialogueScroll; markVisible(); persist(); }
export function initDialogue(c) { C = c; let disk;try{disk=globalThis.localStorage;}catch{} unread=createDialogueUnread({api:c.api,getOwner:()=>c.state.me?.customer?.id,storage:disk,onChange:updateUnread});clearInterval(pollTimer);pollTimer=setInterval(()=>{if(globalThis.document?.visibilityState==='visible'&&globalThis.navigator?.onLine!==false)void pollDialogueUnread();},30000);pollTimer.unref?.(); if (globalThis.document?.addEventListener && !document.__dialogueListeners) {
    document.__dialogueListeners = true;
    let historyRequest=0;document.addEventListener('input', async e => {if(e.target.id==='roamind-history-search'){const seq=++historyRequest,ownerId=owner(),term=e.target.value.trim(),box=$('#roamind-history-hits');if(box)box.textContent='';if(!term||!box)return;try{const r=await C.api('/companion/history?q='+encodeURIComponent(term));if(seq!==historyRequest||ownerId!==owner()||!box.isConnected)return;box.innerHTML=r.items.map(x=>C.btn(x.content.slice(0,64),'dlg-open',x.conversation_id,'ghost')).join('')||'没有匹配的消息';}catch{if(seq===historyRequest)box.textContent='查询失败，请重试';}return;} if (e.target.matches('#chat-form [name=message]')) {
        owner();
        C.state.dialogueDraft = e.target.value;
        growInput(e.target);
        persist();
    } });
    document.addEventListener('change',async e=>{if(e.target.matches('[name=model_consent]')){owner();const s=C.state,id=s.dialogueOwner,epoch=s.dialogueEpoch,checked=e.target.checked;s.dialogueConsent=checked;try{if(s.conversationId)await C.api('/ai/conversations/'+s.conversationId+'/consent','PATCH',{model_consent:checked});if(fresh(id,epoch))persist();}catch(error){if(fresh(id,epoch)){s.dialogueConsent=!checked;s.dialogueError=error.message;paint();}}}});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){const panel=$('.dialogue-history');if(panel)panel.open=false;}});
    document.addEventListener('scroll', e => { if (e.target.id === 'chatlog') {
        C.state.dialogueScroll = e.target.scrollTop;
        persist();
    } }, true);
    globalThis.addEventListener?.('hashchange', e => {
        const before = new URL(e.oldURL).hash, after = e.newURL ? new URL(e.newURL).hash : location.hash;
        if(after.split('?')[0]!=='#assistant')C.state.dialogueEntryActive=false;
        if (after === '#assistant' && before !== '#assistant') {
        owner();const journeyOrigin=before.match(/^#journey\/([^?]+)/);if(journeyOrigin&&C.state.dialogueHistory.some(x=>x.journey_id===decodeURIComponent(journeyOrigin[1])))beginJourneyDialogue(decodeURIComponent(journeyOrigin[1]));
        // Only a service flow explicitly opened from this conversation keeps its caller.
        // The same service or tour URL can also be a fresh AI entry from the global header.
        if (!C.state.dialogueExcursion || !serviceRoute(before))
            C.state.dialogueReturn = returnRoute(before);
        C.state.dialogueExcursion = false;
        persist();
        } else if (C.state.dialogueExcursion && !serviceRoute(after)) {
            C.state.dialogueExcursion = false;
            persist();
        }
    });
} }
export function renderDialoguePage(){owner();const s=C.state,requested=new URLSearchParams((globalThis.location?.hash||'').split('?')[1]||'').get('journey');if(requested&&requested!==s.dialogueRouteJourney){beginJourneyDialogue(requested);s.dialogueRouteJourney=requested;}return `<main class="dialogue-page" data-dialogue-owner="${C.esc(s.dialogueOwner)}"><header class="dialogue-heading"><div class="dialogue-leading">${historyPanel()}<button class="dialogue-back" data-action="dlg-back" aria-label="返回原页面">←</button></div><div><h1>问问游心</h1><span class="dialogue-journey-title">${C.esc(s.dialogueJourneyTitle||'旅行助手')}</span></div><div id="dialogue-tools">${toolbar()}</div></header><div class="dialogue-reading" id="chatlog" role="log" aria-label="旅行对话" aria-live="polite" aria-relevant="additions text">${messageHTML()}<div id="dialogue-recommendations">${recommendations()}</div></div><form id="chat-form" class="dialogue-composer"><label for="dialogue-message" class="dialogue-input-label">说说你的旅行想法</label><div class="chat-input"><textarea id="dialogue-message" name="message" rows="1" maxlength="2000" required placeholder="想聊些什么？">${C.esc(s.dialogueDraft||'')}</textarea><button class="btn primary dialogue-send" type="submit" aria-label="发送消息" ${s.dialogueBusy?'disabled':''}><span aria-hidden="true">↑</span></button></div><div class="form-error" role="alert">${C.esc(s.dialogueError||'')}</div></form></main>`;}
export function mountDialogue() { owner();unread?.reset();void pollDialogueUnread();markVisible(); const log = $('#chatlog'); if (!log)
    return; if(!C.state.dialogueEntryActive){C.state.dialogueEntryActive=true;C.state.dialogueCheckJourney=true;C.state.dialogueLoaded=false;}log.scrollTop = C.state.dialogueScroll ?? log.scrollHeight; if (!C.state.dialogueLoaded && !C.state.dialogueLoading)
    dialogueTools().then(() => paint()).catch(e => { C.state.dialogueError = '历史对话暂未加载：' + e.message; paint(); }); }
export async function dialogueTools() { const id = owner(), s = C.state; if (!id)
    return ''; const epoch = s.dialogueEpoch, revision = s.dialogueRevision || 0; s.dialogueLoading = true; try {
    await ensureJourneyConversation(id,epoch);if(!fresh(id,epoch))return toolbar();
    const { items } = await C.api('/ai/conversations');
    if (!fresh(id, epoch) || (s.dialogueRevision || 0) !== revision)
        return toolbar();
    s.dialogueHistory = items;
    if(s.dialogueCheckJourney&&!s.dialogueBusy&&!s.dialoguePending){const latest=items.filter(x=>x.journey_id&&x.created_at).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0],selected=items.find(x=>x.id===s.conversationId);if(latest&&latest.id!==s.dialogueNewestJourney&&(!s.dialogueJourneyId||!!selected)&&!new URLSearchParams((globalThis.location?.hash||'').split('?')[1]||'').has('journey')&&(!selected||latest.created_at>selected.created_at)){s.conversationId=latest.id;s.dialogueDraft='';s.dialogueNew=false;s.dialogueScroll=null;}s.dialogueNewestJourney=latest?.id||null;s.dialogueCheckJourney=false;}
    s.dialogueLoaded = true;
    if (!s.dialogueNew && !s.conversationId)
        s.conversationId = items[0]?.id || null;
    const current = items.find(x => x.id === s.conversationId);
    if(s.conversationId&&!current&&!s.dialogueBusy&&!s.dialoguePending){s.conversationId=null;s.chat=[welcome(s)];s.dialogueSlots={};s.dialogueRecommendations=[];s.dialogueNotice='原会话已删除或过期。未发送的草稿仍在，可以开始新对话。'}
    if (current && !s.dialogueBusy && !s.dialoguePending) {
        const r = await C.api('/ai/conversations/' + current.id);
        if (!fresh(id, epoch) || (s.dialogueRevision || 0) !== revision)
            return toolbar();
        unread?.observe(r.item||current,r.messages);
        s.chat = [welcome(s), ...r.messages.map(x => ({ id:x.id,role: x.role, sources:x.sources||[], text: x.content + (x.sources?.some(v=>v.type!=='moment') ? '\n依据：' + x.sources.map(v => v.title || '业务记录').join('、') : '') }))];
        s.dialogueJourneyId=r.item?.journey_id||current.journey_id||null;s.dialogueJourneyTitle=current.journey_title||'';
        s.dialogueSlots = r.item?.slots || current.slots || {};
        s.dialogueConsent = current.model_consent || false;
    }
    persist();
    return toolbar();
}
finally {
    if (fresh(id, epoch))
        s.dialogueLoading = false;
} }
export function dialogueConsent(){const s=C.state;return '<label class="checkline"><input type="checkbox" name="model_consent" '+(s.dialogueConsent?'checked':'')+'><span>允许国内模型辅助整理</span></label><p class="dialogue-status">默认关闭。开启后仅允许已配置的千问或 DeepSeek 处理最少必要旅行字段，关闭也可使用本地助手。</p>';}
function serviceFields(item) { const s = C.state, v = s.dialogueSlots || {}, interest = (v.interests || []).join(' '); return { destination: v.destination || '', service_date: v.start_date || '', date_end: v.end_date || '', people: v.people || 1, budget_cents: v.budget_cents ?? null, description: s.chat.filter(x => x.role === 'user').map(x => x.text).slice(-3).join('\n'), service_type: /包车/.test(interest) ? 'charter' : /接送/.test(interest) ? 'transfer' : /住宿/.test(interest) ? 'stay' : /向导|徒步/.test(interest) ? 'guide' : /摄影|旅拍/.test(interest) ? 'photo' : 'experience', ...(item?.sku_id ? { preferred_sku_id: item.sku_id } : {}) }; }
export async function dialogueAction(el) { const { action, id } = el.dataset; if (!action?.startsWith('dlg-'))
    return false; owner(); const s = C.state; if(action==='dlg-prompt'){const prompt=starters[Number(id)]?.[3],field=$('#dialogue-message');if(prompt&&field){s.dialogueDraft=prompt;field.value=prompt;growInput(field);field.focus();persist();}return true;} if(action==='dlg-copy'){try{await navigator.clipboard.writeText(s.chat[Number(id)]?.text||'');C.toast('已复制');}catch{C.toast('当前浏览器未允许复制');}return true;} if(action==='dlg-close-history'){const panel=$('.dialogue-history');if(panel)panel.open=false;return true;} if (action === 'dlg-back') {
    s.dialogueExcursion = false;
    s.dialogueReturn = returnRoute(s.dialogueReturn);
    persist();
    location.hash = s.dialogueReturn;
    return true;
} if (action === 'dlg-service' || action === 'dlg-resource') {
    const item = action === 'dlg-resource' ? s.dialogueRecommendations[Number(id)] : null;
    s.dialogueExcursion = true;
    persist();
    storage()?.setItem('youxin-service-intent', JSON.stringify({ ...serviceFields(item), _owner: s.dialogueOwner }));
    if (item?.product_line === 'tour')
        location.hash = '#tour/' + encodeURIComponent(item.tour_product_id);
    else
        location.hash = '#service-request/single';
    return true;
} if (s.dialogueBusy) {
    C.toast('这条消息正在回复，你可以继续输入草稿');
    return true;
} if (action === 'dlg-recommend') {
    const v = s.dialogueSlots || {}, id = owner(), epoch = s.dialogueEpoch;
    s.dialogueRecommendationNotice = '正在查询已核验服务…';
    paint();
    try {
        const r = await C.api('/ai/recommendations', 'POST', { destination: v.destination, people: v.people || 1, date: v.start_date || undefined, end_date: v.end_date || undefined, interests: v.interests || [], product_line: v.start_date ? 'all' : 'diy', budget_cents: v.budget_cents == null ? undefined : Math.round(v.budget_cents / (v.people || 1)), model_consent: false });
        if (!fresh(id, epoch))
            return true;
        s.dialogueRecommendations = r.items.slice(0, 2);
        s.dialogueRecommendationNotice = r.message || '价格与档期需确认。不会自动预约或付款。';
    }
    catch (e) {
        s.dialogueRecommendationNotice = '暂时无法查询服务：' + e.message;
    }
    paint();
    return true;
} if (action === 'dlg-delete') {
    await C.api('/ai/conversations/' + id, 'DELETE', {});
    s.dialogueHistory = s.dialogueHistory.filter(x => x.id !== id);
    void pollDialogueUnread();
    C.toast('已删除对话记录');
} if (action === 'dlg-open') {
    s.conversationId = id;s.dialogueJourneyId=s.dialogueHistory.find(x=>x.id===id)?.journey_id||null;
    s.dialogueNew = false;
}
else if (['dlg-new', 'dlg-delete'].includes(action)) {
    s.conversationId = null;s.dialogueJourneyId=null;s.dialogueJourneyTitle='';
    s.dialogueNew = true;
}
else
    return true; const panel=$('.dialogue-history');if(panel)panel.open=false;s.dialogueEpoch++;
    s.dialogueConsent=false; s.chat = [welcome(s)]; s.dialogueDraft = ''; s.dialogueSlots = {}; s.dialogueScroll = null; s.dialogueError = ''; s.dialoguePending = null; s.dialogueRecommendations = []; s.dialogueRecommendationNotice = ''; persist(); if (action === 'dlg-open')
    await dialogueTools(); paint(); return true; }
export async function dialogueSubmit(form) { if (form.id !== 'chat-form')
    return false; const id = owner(), s = C.state; if (!id)
    throw Error('请先登录'); if (s.dialogueBusy)
    return true; const f = C.dataForm(form), message = String(f.message || '').trim(); if (!message)
    return true; const epoch = s.dialogueEpoch; s.dialogueBusy = true; s.dialogueRevision = (s.dialogueRevision || 0) + 1; s.dialogueError = ''; s.dialogueDraft = message; const retry = s.dialoguePending?.message === message ? s.dialoguePending : null; const pending = retry || { message, key: globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random() }; s.dialoguePending = pending; if (!retry)
    s.chat.push({ role: 'user', text: message, pending: true }); paint(true); persist(); try {
    await ensureJourneyConversation(id,epoch);if(!fresh(id,epoch))return true;
    if (!s.conversationId) {
        const r = await C.api('/ai/conversations', 'POST', { model_consent: !!f.model_consent || s.dialogueConsent === true }, pending.key + '-conversation');
        if (!fresh(id, epoch))
            return true;
        s.conversationId = r.item.id;
        s.dialogueNew = false;
    }
    const r = await C.api('/ai/dialogue', 'POST', { conversation_id: s.conversationId, message }, pending.key);
    if (!fresh(id, epoch))
        return true;
    s.chat.forEach(x => { if (x.pending)
        x.pending = false; });
    s.chat.push({ role: 'assistant', text: r.answer, sources:r.sources||[] });
    s.dialogueSlots = r.slots || {};
    s.dialogueNotice = r.model_used ? '本轮使用了你已授权的国内模型辅助整理。' : '本轮未调用外部模型，使用本地规则与已核验知识。';
    if (s.dialogueDraft === message)
        s.dialogueDraft = '';
    s.dialoguePending = null;
    s.dialogueRecommendations = [];
    s.dialogueRecommendationNotice = '';
    s.dialogueLoaded = true;
}
catch (e) {
    if (!fresh(id, epoch))
        return true;
    s.dialogueError = e.message + '。内容已保留，可重试。';
}
finally {
    if (fresh(id, epoch)) {
        s.dialogueBusy = false;
        void pollDialogueUnread();
        paint(true);
        persist();
    }
} return true; }


/* Visitors browse an isolated example space. A demo session is never a server token. */
window.RoamindAccount=(()=>{
 const key='roamind.demo-session.v1',introKey='roamind.visitor.intro.v1',partnerKey='roamind.partner.profile.v1';let loginDialog=null,intro=null,busy=false,pending=null,readyOnce=false,loginEpoch=0;
 function readPartner(){try{const v=JSON.parse(localStorage.getItem(partnerKey)||'{}');return {agency:String(v.agency||'').slice(0,28),advisor:String(v.advisor||'').slice(0,20),contact:String(v.contact||'').slice(0,32)}}catch{return {agency:'',advisor:'',contact:''}}}
 function savePartner(next){const cleanVal={agency:String(next?.agency||'').trim().slice(0,28),advisor:String(next?.advisor||'').trim().slice(0,20),contact:String(next?.contact||'').trim().slice(0,32)};try{localStorage.setItem(partnerKey,JSON.stringify(cleanVal));return cleanVal}catch{return null}}
 function partnerSignature(fallback=''){const p=readPartner(),parts=[p.agency,p.advisor,p.contact].filter(Boolean);return parts.length?parts.join(' · '):fallback}
 const handlers=new Map();
 const native=()=>typeof Client!=='undefined'&&!!window.AndroidClient;
 const profile=()=>native()?Client.profile():{demo:true,signed:false,demoSigned:window.RoamindVisitor?RoamindVisitor.signed:localStorage.getItem(key)==='active',name:'旅行体验官'};
 const authenticated=()=>{const p=profile();return !p.preview&&!!(p.signed||p.demo&&p.demoSigned)};
 const normalize=value=>window.RoamindVisitor?.normalizeIntent(value)||null;
 const icon=name=>window.RoamindUI?.icon(name)||'';
 const feedback=(node,text,tone='info')=>{node.textContent=text;node.dataset.tone=tone;};
 function decorateMenu(host){
  const icons={recorder:'microphone',storage:'layers',ai:'spark',account:'user',logout:'logout',profile:'user',settings:'settings',rail:'grid',diy:'route',partner:'ticket'};
  const accents={recorder:'pending',storage:'info',ai:'progress',account:'info',logout:'warning',profile:'info',settings:'neutral',rail:'neutral',diy:'success',partner:'pending'};
  for(const button of host.querySelectorAll('.ra-menu>button:not(.ra-profile):not(.ra-rail-control)')){
   const name=Object.keys(icons).find(key=>button.hasAttribute('data-ra-'+key)),copy=document.createElement('span');copy.className='ra-menu-copy';
   while(button.firstChild)copy.append(button.firstChild);
   const mark=document.createElement('span');mark.className='ra-menu-symbol';mark.setAttribute('aria-hidden','true');mark.style.setProperty('--menu-accent','var(--rc-'+(accents[name]||'info')+'-fg)');mark.innerHTML=window.RoamindUI?.icon(icons[name]||'arrow')||'';
   button.append(mark,copy);button.insertAdjacentHTML('beforeend',window.RoamindUI?.icon('arrow')||'<span></span>');
  }
 }
 function cancelLogin(){
  loginEpoch++;pending=null;busy=false;window.RoamindVisitor?.clearResume();
  if(native())Client.cancelLogin?.().catch(()=>{});
  if(loginDialog?.open)loginDialog.close();
 }
 window.addEventListener('roamind:auth-commit-error',event=>{
  document.documentElement.classList.remove('ra-switching');
  if(!loginDialog?.open)return;busy=false;const button=loginDialog.querySelector('[data-demo-login]');if(button){button.disabled=false;button.removeAttribute('aria-busy');button.textContent='重新登录演示账号';}
  feedback(loginDialog.querySelector('[role=status]'),event.detail?.message||'登录状态未能保存，请重试。','error');
 });
 function dismissIntro(){if(intro?.open)intro.close();try{sessionStorage.setItem(introKey,'seen')}catch{}}
 function back(){if(loginDialog?.open){cancelLogin();return true}if(intro?.open){dismissIntro();return true}return false;}
 function login(value){
  if(authenticated())return value?resume(value):open();
  if(value)pending=normalize(value)||{v:1,action:'account'};
  pending||={v:1,action:'account'};
  if(!loginDialog){loginDialog=document.createElement('dialog');loginDialog.id='roamindLogin';loginDialog.className='ra-login';loginDialog.setAttribute('aria-labelledby','raLoginTitle');document.body.append(loginDialog);loginDialog.addEventListener('cancel',e=>{e.preventDefault();cancelLogin()});}
  if(loginDialog.open)return;
  const p=profile(),epoch=++loginEpoch;
  const reason=pending.action==='ai-chat'?'登录后会保留你刚写的话，由你确认再发送。':'登录后会回到刚才的操作，不会自动预约、付款或发送内容。';
  loginDialog.innerHTML='<section class="ra-signin"><header><span class="ra-brand">游心 <small>ROAMIND</small></span><button type="button" data-login-cancel aria-label="取消登录，继续浏览">'+icon('close')+'</button></header><h1 id="raLoginTitle">把自己的旅程留下来</h1><p class="ra-signin-reason">'+reason+'</p><div class="ra-login-box">'+(p.demo?'<button type="button" class="ra-primary" data-demo-login>用演示账号继续 '+icon('arrow')+'</button><small class="ra-demo-note">演示账号 · 本机保存 · 无需填写手机号</small>':'<button type="button" class="ra-primary" data-account-connect>登录游心账号</button>')+'<details class="ra-login-methods"><summary>其他登录方式</summary><p>微信、手机号、账号密码登录将在正式服务中开放，最终均需验证并绑定手机号。当前演示账号不代表已完成手机号验证。</p><button type="button" data-account-connect>已有服务账号？连接服务</button></details><p role="status" data-tone="info" aria-live="polite"></p><small class="ra-privacy">定位和 AI 读取记忆会单独征求你的同意。<button type="button" data-ra-about>了解数据使用</button></small></div><button type="button" class="ra-browse" data-login-cancel>暂不登录，继续浏览</button></section>';
  loginDialog.showModal();
  loginDialog.querySelectorAll('[data-login-cancel]').forEach(b=>b.onclick=cancelLogin);
  loginDialog.querySelector('[data-demo-login]')?.addEventListener('click',async e=>{
   if(busy)return;busy=true;const b=e.currentTarget,s=loginDialog.querySelector('[role=status]');b.disabled=true;b.setAttribute('aria-busy','true');b.textContent='正在开启你的旅程…';feedback(s,'正在开启你的旅程…','progress');
   try{const next=normalize(pending)||{v:1,action:'account'};if(native()){await Client.demoLogin(next);if(epoch!==loginEpoch||!loginDialog.open)return;document.documentElement.classList.add('ra-switching');Client.reloadAccount();}else RoamindVisitor.login(next)}catch(err){if(epoch!==loginEpoch||!loginDialog.open)return;feedback(s,err.message,'error');b.disabled=false;b.removeAttribute('aria-busy');b.textContent='重新登录演示账号'}finally{if(epoch===loginEpoch)busy=false}
  });
  loginDialog.querySelectorAll('[data-account-connect]').forEach(b=>b.onclick=()=>{if(native()){const next=normalize(pending);loginEpoch++;loginDialog.close();Client.connectAccount(()=>cancelLogin(),{intent:next,onCancel:cancelLogin});}else feedback(loginDialog.querySelector('[role=status]'),'网页预览使用演示账号；连接正式服务请在 App 中操作。','warning')});
  loginDialog.querySelector('[data-ra-about]').onclick=()=>{feedback(loginDialog.querySelector('[role=status]'),'演示资料保存在这台设备。只有你主动分享的内容才会导出；授权游心读取的记忆可以随时在对话设置中关闭。演示账号不提供真实下单或跨设备同步。','info')};
 }
 function requireSignedIn(callback,value){if(authenticated())return callback?.()??true;login(normalize(value)||pending||{v:1,action:'account'});return false;}
 function introduction(){
  if(intro?.open)return;
  if(!intro){intro=document.createElement('dialog');intro.id='roamindIntro';intro.className='ra-intro';intro.setAttribute('aria-labelledby','raIntroTitle');document.body.append(intro);intro.addEventListener('cancel',e=>{e.preventDefault();dismissIntro()});}
  const cover=typeof mediaArt!=='undefined'?(mediaArt.sunset||mediaArt.shaxi):'';
  intro.innerHTML='<section class="ra-intro-page"><div class="ra-landscape" aria-hidden="true">'+(cover?'<img data-launch-image src="'+clean(cover)+'" alt="">':'')+'</div><header><span class="ra-brand">游心 <small>ROAMIND</small></span><button type="button" data-intro-login>已有账号 · 登录</button></header><div class="ra-intro-copy"><p class="ra-eyebrow">旅行，也可以慢慢收藏。</p><h1 id="raIntroTitle">留住路上的片刻，<br>也期待下一程。</h1><p class="ra-lead">照片、声音和心事，翻成一本手账。<br>想出发时，再和游心聊聊。</p></div><div class="ra-intro-actions"><div class="ra-intro-features"><span>'+icon('image')+'记录片刻</span><span>'+icon('book')+'翻成手账</span><span>'+icon('spark')+'规划下一程</span></div><button type="button" class="ra-primary" data-intro-browse>先看看示例 '+icon('arrow')+'</button><button type="button" class="ra-intro-record" data-intro-record>开始记录自己的旅程</button><p>公开示例可离线浏览 · 登录后自动保留你的私密记录</p></div></section>';
  intro.querySelectorAll('[data-intro-browse]').forEach(b=>b.onclick=dismissIntro);
  intro.querySelector('[data-intro-record]').onclick=()=>{dismissIntro();login({v:1,action:'record'})};
  intro.querySelector('[data-intro-login]').onclick=()=>login({v:1,action:'account'});intro.showModal();
 }
 async function signOut(){
  if(busy)return;if(typeof guardEditor==='function'&&guardEditor(signOut,'logout'))return;
  busy=true;try{pending=null;if(native()){await Client.signOut();document.documentElement.classList.add('ra-switching');Client.reloadAccount()}else RoamindVisitor.logout()}catch(e){toast(e.message,undefined,'error')}finally{busy=false}
 }
 function settings(back){return requireSignedIn(()=>{
  openSheet('设置','<section class="ra-menu"><p class="ra-section-note">让游心更像你的随身手账</p><button data-ra-recorder><b>录音机样式</b><span>三种风格 · 宽窄版型 · 分别设置</span></button><button data-ra-storage><b>本机资料与备份</b><span>存储空间、完整备份和还原</span></button><button data-ra-ai><b>游心与记忆授权</b><span>查看对话设置、模型连接与授权范围</span></button><button data-ra-account><b>账号与手机号</b><span>'+clean(profile().signed?'已连接服务账号':'演示账号 · 手机号未绑定')+'</span></button><button data-ra-logout><b>退出登录</b><span>保留这台设备上已有的片刻和手账</span></button></section>',h=>{
   decorateMenu(h);h.querySelector('[data-ra-recorder]').onclick=()=>window.RoamindRecorder?.openSettings({back:()=>settings(back)});
   h.querySelector('[data-ra-storage]').onclick=()=>window.JournalStorage?.settings();
   h.querySelector('[data-ra-ai]').onclick=()=>{if(typeof YouXin!=='undefined')YouXin.settings(()=>settings(back));else toast('在 App 中连接游心 AI',undefined,'info')};
   h.querySelector('[data-ra-account]').onclick=()=>accountInfo(()=>settings(back));
   h.querySelector('[data-ra-logout]').onclick=signOut;
  },{back});
 },{v:1,action:'settings'});}
 function accountInfo(back){const p=profile();openSheet('我的账号','<section class="ra-account-info"><span class="ra-avatar">游</span><h2>'+clean(p.name||'旅行体验官')+'</h2><p>'+clean(p.signed?'已登录服务账号':'本机演示账号')+'</p><dl><dt>手机号</dt><dd>未在此版本核验绑定</dd><dt>当前模式</dt><dd>'+clean(p.demo?'演示体验':'连接服务')+'</dd></dl><p>正式账号使用微信、手机验证码或密码登录后，都需要完成手机号绑定。本次演示不收集你的手机号，也不会伪造绑定状态。</p>'+(native()?'<button class="ra-primary" data-connect>连接已有服务账号</button>':'')+'</section>',h=>{h.querySelector('[data-connect]')?.addEventListener('click',()=>Client.connectAccount(back))},{back});}
 function partnerDesk(back){
  if(!authenticated())return requireSignedIn(()=>partnerDesk(back),{v:1,action:'partner-desk'});
  let tab='tours',partySize=4,draft=readPartner();
  const {cityLabel}=RoamindUI;
  function renderDesk(){
   const p=draft,sig=partnerSignature('未设置（默认使用产品原承接方署名）');
   const tours=window.CommerceTours?.baseProducts?.()||[];
   const services=(window.CommerceService?.catalog?.()||[]).filter(o=>o&&o.type!=='custom');
   const listHtml=tab==='tours'
    ?tours.map(t=>'<article class="ra-desk-item"><div class="ra-desk-meta"><small>'+clean(t.area||t.place||'滇西')+' · '+clean(t.length||'精选线')+'</small><b>'+clean(t.title)+'</b><span>¥'+clean(t.yuan)+' 起/'+(t.priceUnit||'人')+' · '+clean(t.supplier?.name||'')+'</span></div><div class="ra-desk-acts"><button type="button" class="is-wax" data-desk-card-tour="'+clean(t.id)+'">3D 火漆卡</button><button type="button" data-desk-png-tour="'+clean(t.id)+'">棉纸报价图</button></div></article>').join('')
    :services.map(o=>'<article class="ra-desk-item"><div class="ra-desk-meta"><small>'+clean(cityLabel(o.city))+' · '+clean(o.provider)+'</small><b>'+clean(o.title)+'</b><span>'+(o.price?'参考 ¥'+clean(o.price)+'/'+(o.unit||'次'):'按项目答复')+'</span></div><div class="ra-desk-acts"><button type="button" class="is-wax" data-desk-card-svc="'+clean(o.id)+'">3D 名片卡</button><button type="button" data-desk-png-svc="'+clean(o.id)+'">棉纸报价图</button></div></article>').join('');
   openSheet('合作顾问与旅行社发单台','<section class="ra-partner-desk">'+
    '<form class="ra-partner-form" data-partner-form><header><div><h3>专属顾问署名</h3><p>保存后，将同步到 3D 推广卡与棉纸报价图。</p></div></header>'+
    '<div class="ra-partner-fields"><label>机构 / 旅行社<input name="agency" maxlength="28" value="'+clean(p.agency)+'" placeholder="如：苍洱慢行旅行社"></label><label>顾问 / 行家名<input name="advisor" maxlength="20" value="'+clean(p.advisor)+'" placeholder="如：顾问小周"></label><label class="is-wide">微信 / 联系口令<input name="contact" maxlength="32" value="'+clean(p.contact)+'" placeholder="如：微信 canger_zhou · 核档期直联"></label></div>'+
    '<div class="ra-partner-foot"><small data-partner-sig>当前署名：'+clean(sig)+'</small><button type="submit" class="ra-partner-save">保存署名</button></div><p class="ra-signature-status" role="status" aria-live="polite"></p></form>'+
    '<div class="ra-desk-bar"><div class="ra-desk-tabs" role="tablist"><button type="button" data-desk-tab="tours" aria-selected="'+(tab==='tours')+'">精选路线（'+tours.length+'）</button><button type="button" data-desk-tab="services" aria-selected="'+(tab==='services')+'">在地行家（'+services.length+'）</button></div>'+
    '<div class="ra-desk-party" role="group" aria-label="报价图默认人数"><span>报价人数</span>'+[2,4,6].map(n=>'<button type="button" data-desk-party="'+n+'" aria-pressed="'+(partySize===n)+'">'+n+'人</button>').join('')+'</div></div>'+
    '<div class="ra-desk-list">'+listHtml+'</div>'+
    '<p class="ra-desk-status" role="status" data-tone="info" aria-live="polite"></p></section>',h=>{
     const f=h.querySelector('[data-partner-form]'),status=h.querySelector('.ra-desk-status');
     const signatureStatus=f.querySelector('.ra-signature-status');
     f.oninput=()=>{draft=Object.fromEntries(new FormData(f));signatureStatus.textContent=''};
     f.onsubmit=e=>{
      e.preventDefault();
      const saved=savePartner({agency:f.elements.agency.value,advisor:f.elements.advisor.value,contact:f.elements.contact.value});
      if(!saved){feedback(signatureStatus,'署名保存失败，请检查本机空间后重试。','error');return}
      draft=saved;
      const nextSig=partnerSignature('未设置（默认使用产品原承接方署名）');
      h.querySelector('[data-partner-sig]').textContent='当前署名：'+nextSig;
      window.RoamindTactile?.stamp?.();
      feedback(signatureStatus,saved.agency||saved.advisor||saved.contact?'专属署名已保存，导出 3D 火漆推广卡与棉纸报价图将自动带入。':'已清空自定义署名，恢复产品默认机构署名。','success');
     };
     h.onclick=async e=>{
      const tBtn=e.target.closest('[data-desk-tab]');
      if(tBtn){tab=tBtn.dataset.deskTab;window.RoamindTactile?.tick?.();renderDesk();return}
      const pBtn=e.target.closest('[data-desk-party]');
      if(pBtn){partySize=Number(pBtn.dataset.deskParty);window.RoamindTactile?.tick?.();renderDesk();return}
      const ct=e.target.closest('[data-desk-card-tour]');
      if(ct){const item=tours.find(x=>x.id===ct.dataset.deskCardTour);if(item)window.RoamindVault?.openForTour?.(item,{back:renderDesk});return}
      const cs=e.target.closest('[data-desk-card-svc]');
      if(cs){const item=services.find(x=>x.id===cs.dataset.deskCardSvc);if(item)window.RoamindVault?.openForService?.(item,{back:renderDesk});return}
      const pt=e.target.closest('[data-desk-png-tour]');
      if(pt){
       const item=tours.find(x=>x.id===pt.dataset.deskPngTour);if(!item||pt.disabled)return;pt.disabled=true;
       try{
        const total=(item.priceUnit==='车'?item.yuan:item.yuan*partySize);
        const per=Math.round(total*100/partySize)/100;
        window.RoamindTactile?.stamp?.();
        await window.RoamindShare?.exportQuotePNG?.({
         title:item.title,
         subtitle:partnerSignature(item.supplier?.name||'游心合作旅行社')+' · '+(item.length||'精选线'),
         seal:'顾问报价',
         people:partySize,
         total:RoamindUI.money(total),
         perPerson:RoamindUI.money(per)+' / 人',
         dateNote:(item.area||item.place||'滇西')+' · 按 '+partySize+' 人同行测算 · 核位前不扣款',
         items:[{title:item.title,meta:(item.length||'精选线')+' · '+partySize+' 人 · '+(item.supplier?.name||'合作社'),price:RoamindUI.money(total)}],
         note:'顾问直联：'+partnerSignature(item.supplier?.name||'游心旅行顾问')+'。纯玩无购物，费用口径透明。'
        });
        feedback(status,'已为「'+item.title+'」生成 '+partySize+' 人棉纸报价图。','success');
       }catch(err){if(err?.name!=='AbortError')feedback(status,err?.message||'生成报价图失败','error')}
       finally{if(pt.isConnected)pt.disabled=false}
       return;
      }
      const ps=e.target.closest('[data-desk-png-svc]');
      if(ps){
       const item=services.find(x=>x.id===ps.dataset.deskPngSvc);if(!item||ps.disabled)return;ps.disabled=true;
       try{
        const unitPrice=Number(item.price||0),total=item.unit==='人'?unitPrice*partySize:unitPrice;
        const per=total?Math.round(total*100/partySize)/100:0;
        window.RoamindTactile?.stamp?.();
        await window.RoamindShare?.exportQuotePNG?.({
         title:item.title,
         subtitle:partnerSignature(item.provider)+' · '+(cityLabel(item.city)),
         seal:'行家报价',
         people:partySize,
         total:total?(RoamindUI.money(total)):'按项目答复',
         perPerson:per?(RoamindUI.money(per)+' / 人'):'定制报价',
         dateNote:(item.duration||'在地服务')+' · '+(item.place||'滇西')+' · 核档期前不扣款',
         items:[{title:item.title,meta:(item.duration||'')+' · '+item.provider,price:total?(RoamindUI.money(total)):'待报价'}],
         note:'行家/顾问直联：'+partnerSignature(item.provider)+'。明码参考，无隐形消费。'
        });
        feedback(status,'已为「'+item.title+'」生成棉纸报价图。','success');
       }catch(err){if(err?.name!=='AbortError')feedback(status,err?.message||'生成报价图失败','error')}
       finally{if(ps.isConnected)ps.disabled=false}
      }
     };
    },{back,kind:'partner-desk'});
  }
  renderDesk();
 }
 function open(){
  const p=profile(),shown=document.getElementById('liteApp').dataset.railHidden!=='true';
  const icon=name=>window.RoamindUI?.icon(name,24)||'';
  const quick=(name,symbol,title,detail)=>'<button type="button" class="ra-shortcut ra-shortcut--'+name+'" data-ra-'+name+'><span class="ra-shortcut-icon">'+icon(symbol)+'</span><b>'+title+'</b><span>'+detail+'</span></button>';
  const signed=authenticated();
  openSheet(signed?'账号与设置':'登录与设置','<section class="ra-menu ra-home"><button type="button" class="ra-profile" data-ra-profile aria-label="'+(signed?'查看我的账号':'登录，保存自己的旅程')+'"><span class="ra-avatar" aria-hidden="true">游</span><span class="ra-profile-copy"><strong>'+clean(signed?p.name||'旅行体验官':'先看看，再出发')+'</strong><span>'+clean(signed?(p.signed?'已登录':'演示账号已登录')+' · 查看账号':'示例浏览 · 登录保存自己的旅程')+'</span></span>'+icon('arrow')+'</button><section class="ra-quick-section" aria-labelledby="raQuickTitle"><h3 id="raQuickTitle">常用</h3><div class="ra-shortcuts">'+quick('diy','route','行程 DIY','功能免费')+quick('ai','spark','游心设置','模型与记忆')+quick('storage','layers','资料备份','保存与恢复')+'</div></section><button type="button" class="ra-partner-entry" data-ra-partner><b>合作顾问与旅行社发单台</b><span>一键出 3D 火漆卡与棉纸报价图 · 自定义署名</span></button><button type="button" data-ra-settings><b>全部设置</b><span>录音机样式、账号与偏好</span></button><button type="button" class="ra-rail-control" data-ra-rail aria-label="'+clean(shown?'收起侧栏':'展开侧栏')+'"><span><b>'+clean(shown?'收起侧栏':'展开侧栏')+'</b><small>时间轴、分类与筛选</small></span><span class="ra-rail-state">'+clean(shown?'已展开':'已收起')+'</span></button></section>',h=>{
   decorateMenu(h);
   h.querySelector('[data-ra-profile]').onclick=()=>signed?accountInfo(open):login({v:1,action:'account'});
   h.querySelector('[data-ra-partner]').onclick=()=>partnerDesk(open);
   h.querySelector('[data-ra-settings]').onclick=()=>settings(open);
   h.querySelector('[data-ra-rail]').onclick=()=>{showRail(!shown);closeSheet()};
   h.querySelector('[data-ra-diy]').onclick=()=>requireSignedIn(()=>window.AIJourney?.openDIY({back:open}),{v:1,action:'ai-diy'});
   h.querySelector('[data-ra-ai]').onclick=()=>requireSignedIn(()=>{if(typeof YouXin!=='undefined')YouXin.settings(open);else toast('在 App 中连接游心 AI',undefined,'info')},{v:1,action:'model-settings'});
   h.querySelector('[data-ra-storage]').onclick=()=>requireSignedIn(()=>window.JournalStorage?.settings(),{v:1,action:'backup'});
  });
 }
 function registerIntent(action,handler){if(normalize({v:1,action})&&typeof handler==='function')handlers.set(action,handler);}
 async function resume(value){const next=normalize(value);if(!next||!authenticated())return false;pending=null;const handler=handlers.get(next.action);if(!handler){open();return false}await handler(next);return true;}
 function ready(){
  if(readyOnce)return;readyOnce=true;document.documentElement.classList.remove('ra-locked');document.getElementById('liteApp').inert=false;document.documentElement.dataset.visitor=String(!authenticated());
  registerIntent('account',open);registerIntent('partner-desk',()=>partnerDesk(open));registerIntent('settings',()=>settings(open));registerIntent('model-settings',()=>typeof YouXin!=='undefined'?YouXin.settings(open):settings(open));registerIntent('backup',()=>{open();JournalStorage.settings()});registerIntent('ai-diy',()=>AIJourney.openDIY({back:open}));registerIntent('ai-chat',value=>typeof YouXin!=='undefined'?YouXin.open({prefill:value.draft||''}):ask());registerIntent('ai-journal',()=>typeof YouXin!=='undefined'?YouXin.chooseJournal():open());registerIntent('ai-example',()=>AIJourney.preview(AIJourney.example()));
  if(!authenticated()){let seen=false;try{seen=sessionStorage.getItem(introKey)==='seen'}catch{}if(!seen&&!profile().hasIncoming)introduction();return}
  Promise.resolve(native()&&typeof profile().preview==='boolean'?Client.takeLoginIntent():window.RoamindVisitor?.takeResume()).then(value=>value&&resume(value)).catch(e=>toast('已登录，刚才的操作暂未恢复。'+e.message,undefined,'warning'));
 }
 return {ready,login,open,settings,partnerDesk,partnerProfile:readPartner,savePartnerProfile:savePartner,partnerSignature,requireSignedIn,registerIntent,resume,cancelLogin,dismissIntro,back,get pendingIntent(){return normalize(pending)},get authenticated(){return authenticated()}};
})();
window.requireSignedIn=(callback,intent)=>RoamindAccount.requireSignedIn(callback,intent);

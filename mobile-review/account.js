/* One account boundary for the demo workspace. A demo session is never a server token. */
window.RoamindAccount=(()=>{
 const key='roamind.demo-session.v1';let loginDialog=null,busy=false,waiting=[],readyOnce=false;
 const native=()=>typeof Client!=='undefined'&&!!window.AndroidClient;
 const profile=()=>native()?Client.profile():{demo:true,signed:false,demoSigned:localStorage.getItem(key)==='active',name:'旅行体验官'};
 const authenticated=()=>{const p=profile();return !!(p.signed||p.demo&&p.demoSigned)};
 const feedback=(node,text,tone='info')=>{node.textContent=text;node.dataset.tone=tone;};
 function decorateMenu(host){
  const icons={recorder:'microphone',storage:'layers',ai:'spark',account:'user',logout:'logout',profile:'user',settings:'settings',rail:'grid',diy:'route'};
  const accents={recorder:'pending',storage:'info',ai:'progress',account:'info',logout:'warning',profile:'info',settings:'neutral',rail:'neutral',diy:'success'};
  for(const button of host.querySelectorAll('.ra-menu>button:not(.ra-profile):not(.ra-rail-control)')){
   const name=Object.keys(icons).find(key=>button.hasAttribute('data-ra-'+key)),copy=document.createElement('span');copy.className='ra-menu-copy';
   while(button.firstChild)copy.append(button.firstChild);
   const mark=document.createElement('span');mark.className='ra-menu-symbol';mark.setAttribute('aria-hidden','true');mark.style.setProperty('--menu-accent','var(--rc-'+(accents[name]||'info')+'-fg)');mark.innerHTML=window.RoamindUI?.icon(icons[name]||'arrow')||'';
   button.append(mark,copy);button.insertAdjacentHTML('beforeend',window.RoamindUI?.icon('arrow')||'<span></span>');
  }
 }
 function lock(on){document.documentElement.classList.toggle('ra-locked',on);document.getElementById('liteApp').inert=on;}
 function settle(){lock(false);if(loginDialog?.open)loginDialog.close();const callbacks=waiting;waiting=[];dispatchEvent(new CustomEvent('roamind:signed-in'));for(const fn of callbacks)Promise.resolve().then(fn).catch(e=>toast(e.message,undefined,'error'));}
 function login(){
  if(authenticated()){settle();return}
  lock(true);
  if(!loginDialog){loginDialog=document.createElement('dialog');loginDialog.id='roamindLogin';loginDialog.className='ra-login';document.body.append(loginDialog);loginDialog.addEventListener('cancel',e=>e.preventDefault());}
  if(loginDialog.open)return;
  const p=profile(),cover=typeof mediaArt!=='undefined'?(mediaArt.sunset||mediaArt.shaxi):'';
  loginDialog.innerHTML='<section class="ra-welcome"><div class="ra-landscape" aria-hidden="true">'+(cover?'<img src="'+clean(cover)+'" alt="">':'')+'<i></i><i></i></div><div class="ra-welcome-content"><span class="ra-brand">游心 <small>ROAMIND</small></span><p class="ra-eyebrow">把日子过成想念的样子</p><h1>有人听你说，<br>也陪你去远方。</h1><p class="ra-lead">把一段风景、一句心事，<br>和下一程的期待，都放在这里。</p><div class="ra-login-box"><b>从这一次相遇开始</b><p>登录后，记录片刻、编辑手账，和游心一起安排行程。</p>'+(p.demo?'<button type="button" class="ra-primary" data-demo-login>以演示账号开启旅程 <span>→</span></button><small class="ra-demo-note" data-tone="warning">演示账号 · 本机保存 · 无需填写手机号</small>':'<button type="button" class="ra-primary" data-account-connect>登录游心账号</button>')+'<details class="ra-login-methods"><summary>其他登录方式</summary><p>微信、手机号、账号密码登录将在正式服务中开放，最终均需验证并绑定手机号。当前演示账号不代表已完成手机号验证。</p><button type="button" data-account-connect>已有服务账号？连接服务</button></details><p role="status" data-tone="info" aria-live="polite"></p><small class="ra-privacy">定位和 AI 读取记忆会单独征求你的同意。<button type="button" data-ra-about>了解数据使用</button></small></div></div></section>';
  loginDialog.showModal();
  loginDialog.querySelector('[data-demo-login]')?.addEventListener('click',async e=>{
   if(busy)return;busy=true;const b=e.currentTarget,s=loginDialog.querySelector('[role=status]');b.disabled=true;b.setAttribute('aria-busy','true');b.textContent='正在开启你的旅程…';feedback(s,'正在开启你的旅程…','progress');
   try{if(native())await Client.demoLogin();else localStorage.setItem(key,'active');settle()}catch(err){feedback(s,err.message,'error');b.disabled=false;b.removeAttribute('aria-busy');b.textContent='重新登录演示账号'}finally{busy=false}
  });
  loginDialog.querySelectorAll('[data-account-connect]').forEach(b=>b.onclick=()=>{if(native()){loginDialog.close();lock(false);Client.connectAccount(()=>login());}else feedback(loginDialog.querySelector('[role=status]'),'网页预览使用演示账号；连接正式服务请在 App 中操作。','warning')});
  loginDialog.querySelector('[data-ra-about]').onclick=()=>{feedback(loginDialog.querySelector('[role=status]'),'演示资料保存在这台设备。只有你主动分享的内容才会导出；授权游心读取的记忆可以随时在对话设置中关闭。演示账号不提供真实下单或跨设备同步。','info')};
 }
 function requireSignedIn(callback){if(authenticated())return callback?.()??true;if(typeof callback==='function')waiting.push(callback);login();return false;}
 function settings(back){return requireSignedIn(()=>{
  openSheet('设置','<section class="ra-menu"><p class="ra-section-note">让游心更像你的随身手账</p><button data-ra-recorder><b>录音机样式</b><span>三种风格 · 宽窄版型 · 分别设置</span></button><button data-ra-storage><b>本机资料与备份</b><span>存储空间、完整备份和还原</span></button><button data-ra-ai><b>游心与记忆授权</b><span>查看对话设置、模型连接与授权范围</span></button><button data-ra-account><b>账号与手机号</b><span>'+clean(profile().signed?'已连接服务账号':'演示账号 · 手机号未绑定')+'</span></button><button data-ra-logout><b>退出登录</b><span>保留这台设备上已有的片刻和手账</span></button></section>',h=>{
   decorateMenu(h);h.querySelector('[data-ra-recorder]').onclick=()=>window.RoamindRecorder?.openSettings({back:()=>settings(back)});
   h.querySelector('[data-ra-storage]').onclick=()=>window.JournalStorage?.settings();
   h.querySelector('[data-ra-ai]').onclick=()=>{if(typeof YouXin!=='undefined')YouXin.settings(()=>settings(back));else toast('在 App 中连接游心 AI',undefined,'info')};
   h.querySelector('[data-ra-account]').onclick=()=>accountInfo(()=>settings(back));
   h.querySelector('[data-ra-logout]').onclick=async()=>{if(busy)return;busy=true;try{if(native())await Client.signOut();else localStorage.removeItem(key);await closeSheet('logout');login()}catch(e){toast(e.message,undefined,'error')}finally{busy=false}};
  },{back});
 });}
 function accountInfo(back){const p=profile();openSheet('我的账号','<section class="ra-account-info"><span class="ra-avatar">游</span><h2>'+clean(p.name||'旅行体验官')+'</h2><p>'+clean(p.signed?'已登录服务账号':'本机演示账号')+'</p><dl><dt>手机号</dt><dd>未在此版本核验绑定</dd><dt>当前模式</dt><dd>'+clean(p.demo?'演示体验':'连接服务')+'</dd></dl><p>正式账号使用微信、手机验证码或密码登录后，都需要完成手机号绑定。本次演示不收集你的手机号，也不会伪造绑定状态。</p>'+(native()?'<button class="ra-primary" data-connect>连接已有服务账号</button>':'')+'</section>',h=>{h.querySelector('[data-connect]')?.addEventListener('click',()=>Client.connectAccount(back))},{back});}
 function open(){return requireSignedIn(()=>{
  const p=profile(),shown=document.getElementById('liteApp').dataset.railHidden!=='true';
  const icon=name=>window.RoamindUI?.icon(name,24)||'';
  const quick=(name,symbol,title,detail)=>'<button type="button" class="ra-shortcut ra-shortcut--'+name+'" data-ra-'+name+'><span class="ra-shortcut-icon">'+icon(symbol)+'</span><b>'+title+'</b><span>'+detail+'</span></button>';
  openSheet('我的游心','<section class="ra-menu ra-home"><button type="button" class="ra-profile" data-ra-profile aria-label="查看我的账号"><span class="ra-avatar" aria-hidden="true">游</span><span class="ra-profile-copy"><strong>'+clean(p.name||'旅行体验官')+'</strong><span>'+clean(p.signed?'已登录':'演示账号已登录')+' · 查看账号</span></span>'+icon('arrow')+'</button><section class="ra-quick-section" aria-labelledby="raQuickTitle"><h3 id="raQuickTitle">常用</h3><div class="ra-shortcuts">'+quick('diy','route','行程 DIY','免费安排')+quick('ai','spark','游心设置','模型与记忆')+quick('storage','layers','资料备份','保存与恢复')+'</div></section><button type="button" data-ra-settings><b>全部设置</b><span>录音机样式、账号与偏好</span></button><button type="button" class="ra-rail-control" data-ra-rail aria-label="'+clean(shown?'收起侧栏':'展开侧栏')+'"><span><b>'+clean(shown?'收起侧栏':'展开侧栏')+'</b><small>时间轴、分类与筛选</small></span><span class="ra-rail-state">'+clean(shown?'已展开':'已收起')+'</span></button></section>',h=>{
   decorateMenu(h);
   h.querySelector('[data-ra-profile]').onclick=()=>accountInfo(open);
   h.querySelector('[data-ra-settings]').onclick=()=>settings(open);
   h.querySelector('[data-ra-rail]').onclick=()=>{showRail(!shown);closeSheet()};
   h.querySelector('[data-ra-diy]').onclick=()=>window.AIJourney?.openDIY({back:open});
   h.querySelector('[data-ra-ai]').onclick=()=>{if(typeof YouXin!=='undefined')YouXin.settings(open);else toast('在 App 中连接游心 AI',undefined,'info')};
   h.querySelector('[data-ra-storage]').onclick=()=>window.JournalStorage?.settings();
  });
 });}
 function ready(){if(readyOnce)return;readyOnce=true;if(!authenticated())login();else lock(false);}
 return {ready,login,open,settings,requireSignedIn,get authenticated(){return authenticated()}};
})();
window.requireSignedIn=callback=>RoamindAccount.requireSignedIn(callback);

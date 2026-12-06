const YouXin = (() => {
  const modelNames = {qwen:'qwen-plus',deepseek:'deepseek-flash'};
  const api = (method,path,data) => Client.aiRequest(method,path,data??null);
  let conversation='',consent=false,messages=[],draft='',turn='',retry=null,localSearch=null;
  let applyTravel=null,travelRevision=0,diyMode=false,diyScope='',selectedBookId='';
  let greeting=YouXinData.welcome(),active=null,localMode=null,returnTo=null;
  let roomEpoch=0,disposeRoom=null,consentTask=Promise.resolve();
  const deviceChats=new Map(),roomStates=new Map(),consentStates=new Map();let refreshConsent=null;
  const direct=()=>Client.demo&&(localMode??!Client.signed);
  const visitor=()=>!!window.RoamindAccount&&!RoamindAccount.authenticated;
  const stateKey=()=>String(direct())+':'+(conversation||'new');
  function resetChat(){conversation='';consent=false;messages=[];draft='';retry=null;selectedBookId='';greeting=YouXinData.welcome();for(const key of ['true:new','false:new']){roomStates.delete(key);consentStates.delete(key);}}
  function persistDevice(){
    if(!direct()||!conversation)return;
    deviceChats.set(conversation,messages.map(m=>({...m})));
    if(deviceChats.size>20){const key=deviceChats.keys().next().value;deviceChats.delete(key);roomStates.delete('true:'+key);}
  }
  function selectMode(on,back){if(direct()!==on){stop();resetChat();window.AIJourney?.setMemoryConsent(false);}localMode=on;settings(back);}
  const fields = host => host.querySelector('form').elements;
  const feedback=(node,text,tone='info')=>{node.textContent=text;node.dataset.tone=tone;node.dataset.error=String(tone==='error');};
  const button = (label,action) => {const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;};
  function line(host,text,kind,tone){const p=document.createElement('p');p.className=kind||'';p.textContent=text;if(tone)p.dataset.tone=tone;host.append(p);return p;}
  // Model text is never HTML. Only a small set of readable text structures is
  // recognized, with every fragment assigned through textContent.
  function inlineText(host,text){
    const pattern=/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g;let at=0;
    for(const match of text.matchAll(pattern)){
      host.append(document.createTextNode(text.slice(at,match.index)));
      const strong=match[0].startsWith('**'),el=document.createElement(strong?'strong':'code');el.textContent=match[0].slice(strong?2:1,strong?-2:-1);host.append(el);at=match.index+match[0].length;
    }
    host.append(document.createTextNode(text.slice(at)));
  }
  function paintAnswer(host,value){
    const lines=String(value||'').split(/\r?\n/);host.replaceChildren();let paragraph=[],list=null,code=null;
    const flush=()=>{if(paragraph.length){const p=document.createElement('p');inlineText(p,paragraph.join('\n'));host.append(p);paragraph=[];}list=null;};
    for(const text of lines){
      if(/^\s*```/.test(text)){flush();if(code){host.append(code);code=null;}else{code=document.createElement('pre');code.className='yx-code';}continue;}
      if(code){code.textContent+=(code.textContent?'\n':'')+text;continue;}
      const heading=/^#{1,4}\s+(.+)/.exec(text),item=/^\s*(?:([-+*])\s+|(\d+)[.)、]\s*)(.+)/.exec(text);
      if(heading){flush();const h=document.createElement('h3');inlineText(h,heading[1]);host.append(h);}
      else if(item){if(paragraph.length)flush();const tag=item[1]?'UL':'OL';if(!list||list.tagName!==tag){list=document.createElement(tag.toLowerCase());host.append(list);}const li=document.createElement('li');inlineText(li,item[3]);list.append(li);}
      else if(!text.trim())flush();else{list=null;paragraph.push(text);}
    }
    flush();if(code)host.append(code);
  }
  function stop(silent=false){
    const running=active;active=null;turn='';
    if(running){try{Client.stopAI();}catch{}finally{running.cancel?.(silent);}}
  }
  function leaveRoom(){stop(true);roomEpoch++;disposeRoom?.();disposeRoom=null;refreshConsent=null;}
  window.youXinDelta=(id,chunk)=>{if(active?.id===id&&active.node?.isConnected)active.append(chunk);};
  function open(options={}){
    leaveRoom();
    if(Object.hasOwn(options,'apply')){applyTravel=options.apply;travelRevision++;}
    if(Object.hasOwn(options,'diy')){diyMode=options.diy===true;diyScope=diyMode&&['day','full'].includes(options.diyScope)?options.diyScope:'';}
    if(options.localSearch){applyTravel=null;localSearch=options.localSearch;returnTo=null;diyMode=false;diyScope='';selectedBookId='';}
    if(Object.hasOwn(options,'bookId'))selectedBookId=String(options.bookId||'');
    if('back' in options){returnTo=options.back;messages=messages.map(m=>({...m,forTravel:false}));}
    if(options.prefill&&options.submit!==true)draft=options.prefill;
    if(options.example&&window.AIJourney){const proposal=AIJourney.example();messages.push({role:'assistant',text:proposal.text,proposal,demo:true,status:'complete'});}
    const epoch=roomEpoch,remembered=roomStates.get(stateKey());
    openSheet(diyMode?'行程 DIY':'和游心聊聊','<section class="client-form yx-room yx-chat">'+
      '<header class="yx-tools"><div class="yx-presence"><img src="/art/ai.webp" width="40" height="40" alt=""><div><strong>游心AI</strong><small>'+(diyMode?'行程 DIY 功能免费'+(diyScope==='day'?' · 一天':diyScope==='full'?' · 多日':''):'旅途的事，慢慢说')+'</small></div></div><nav aria-label="对话管理"><button type="button" data-topics aria-controls="yxTopics" aria-expanded="false">话题</button><button type="button" data-history>历史</button><button type="button" data-settings aria-label="模型与记忆设置">设置</button></nav></header>'+
      '<div class="yx-conversation"><div class="yx-scroll" tabindex="0" aria-label="聊天记录"><div class="yx-thread" role="log" aria-label="与游心的对话" aria-live="polite" aria-relevant="additions"></div><section class="yx-topics" id="yxTopics" aria-label="聊点什么"><div class="yx-seeds yx-primary-topics"></div><details class="yx-more-topics"><summary>更多话题'+(Client.demo?' / 离线示例':'')+'</summary><div class="yx-seeds yx-extra-topics"></div><div class="yx-stories"></div></details></section></div><button type="button" class="yx-latest" hidden>回到最新</button></div>'+
      '<form class="yx-composer"><div class="yx-voice-feedback" hidden aria-live="polite"><div><strong data-voice-title></strong><span data-voice-time aria-hidden="true"></span><small data-voice-hint></small></div><button type="button" data-voice-cancel>取消</button></div><div class="yx-compose-line"><button type="button" class="yx-voice-toggle" aria-label="切换到语音输入" aria-pressed="false"><span class="yx-voice-toggle-icon" aria-hidden="true"></span></button><label class="yx-input-label"><span class="yx-sr">和游心说说</span><textarea rows="1" maxlength="1800" required placeholder="想说什么，慢慢来…" enterkeyhint="enter"></textarea></label><button type="button" class="yx-hold-to-talk" hidden aria-label="按住说话，松开转文字，上滑取消。键盘可按住空格或回车；读屏可点按开始，再点按结束。"><strong>按住说话</strong><small>松开转文字 · 上滑取消</small></button><button class="yx-send" type="submit" disabled>发送</button><button class="yx-stop" data-stop type="button" hidden>停止</button></div><small class="yx-voice-privacy" hidden>手机识别服务可能联网；文字仅回填草稿，确认后再发送。</small><div class="yx-compose-meta"><label class="yx-check"><input name="consent" type="checkbox">允许模型处理本次提问</label><small class="yx-status" role="status" data-tone="info" data-feedback-size="compact"></small></div></form></section>',h=>{
      const room=h.querySelector('.yx-chat'),scroll=h.querySelector('.yx-scroll'),thread=h.querySelector('.yx-thread'),topics=h.querySelector('.yx-topics'),seeds=h.querySelector('.yx-primary-topics'),more=h.querySelector('.yx-more-topics'),extras=h.querySelector('.yx-extra-topics'),stories=h.querySelector('.yx-stories');
      const f=h.querySelector('form'),input=f.querySelector('textarea'),send=f.querySelector('[type=submit]'),halt=f.querySelector('[data-stop]'),status=h.querySelector('.yx-status'),latest=h.querySelector('.yx-latest'),topicToggle=h.querySelector('[data-topics]');
      h.querySelector('.yx-tools nav').prepend(latest);latest.hidden=false;latest.textContent='最新';latest.setAttribute('aria-label','回到最新');
      let busy=false,consentBusy=consentStates.get(stateKey())?.pending===true,following=remembered?.following??true,frame=0,topicFrame=0,topicReturn=null,statusRevision=0,lastScrollTop=0,heldInputHeight=0,voice=null;
      const alive=()=>epoch===roomEpoch&&room.isConnected;
      const nearBottom=()=>scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<64;
      const notice=(text,tone='info')=>{feedback(status,text,tone);statusRevision++;};
      function remember(){roomStates.set(stateKey(),{draft,consent,inputMode:voice?.mode||'text',top:topicReturn?.top??scroll.scrollTop,following:topicReturn?.following??following});}
      function follow(force=false){
        if(topicReturn&&!force)return;
        if(force){following=true;latest.textContent='最新';latest.setAttribute('aria-label','回到最新');}
        latest.hidden=false;
        if(!following||frame)return;
        frame=requestAnimationFrame(()=>{frame=0;if(alive()&&following){scroll.scrollTop=scroll.scrollHeight;lastScrollTop=scroll.scrollTop;latest.hidden=false;remember();}});
      }
      scroll.addEventListener('scroll',()=>{const top=scroll.scrollTop;if(topicReturn){lastScrollTop=top;return;}if(nearBottom())following=true;else if(top<lastScrollTop-1){following=false;latest.textContent='最新';latest.setAttribute('aria-label','回到最新');}lastScrollTop=top;latest.hidden=false;remember();},{passive:true});
      // Browsing topics keeps a place in the conversation. Only an explicit
      // new send or example discards it; background reply chunks do not.
      function showTopics(show,{restore=true}={}){
        cancelAnimationFrame(frame);frame=0;cancelAnimationFrame(topicFrame);topicFrame=0;
        if(show){
          if(!topics.hidden)return;
          topicReturn={top:scroll.scrollTop,following};following=false;latest.hidden=false;
          topics.hidden=false;topicToggle.setAttribute('aria-expanded','true');
          topicFrame=requestAnimationFrame(()=>{topicFrame=0;if(!alive()||!topicReturn)return;scroll.scrollTop+=topics.getBoundingClientRect().top-scroll.getBoundingClientRect().top-12;lastScrollTop=scroll.scrollTop;});
        }else{
          const saved=topicReturn;topicReturn=null;topics.hidden=true;more.open=false;topicToggle.setAttribute('aria-expanded','false');
          if(restore&&saved){scroll.scrollTop=saved.top;lastScrollTop=scroll.scrollTop;following=saved.following&&nearBottom();}
          latest.hidden=false;remember();
        }
      }
      latest.onclick=()=>{showTopics(false,{restore:false});follow(true);};
      const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(following&&(messages.length||busy))follow();}):null;
      resize?.observe(scroll);
      disposeRoom=()=>{remember();voice?.dispose();resize?.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(topicFrame);};
      function fitInput(){input.style.height='auto';input.style.height=Math.max(heldInputHeight,input.value?Math.min(input.scrollHeight,120):48,48)+'px';}
      function syncInput(){
        send.disabled=busy||consentBusy||voice?.busy||!input.value.trim();send.hidden=busy||voice?.mode==='voice';halt.hidden=!busy;
        send.textContent=visitor()?'登录':retry?.message===input.value.trim()?'重试':'发送';send.setAttribute('aria-label',visitor()?'登录后保留输入，由你确认发送':send.textContent);
        input.placeholder=visitor()?'先写下来，登录后再确认发送…':busy?'可以先写下一句…':diyMode?'目的地、天数和想做的事…':'想说什么，慢慢来…';
        f.elements.consent.disabled=busy||consentBusy;
        f.elements.consent.closest('label').hidden=visitor();
        thread.setAttribute('aria-busy',String(busy));room.dataset.busy=String(busy);status.classList.toggle('ui-busy',busy||consentBusy);
        thread.querySelectorAll('[data-retry-turn]').forEach(b=>{b.disabled=busy||consentBusy;b.textContent=b.dataset.retryTurn===messages.at(-1)?.turnId?'重新回答':'再聊这句';});
        thread.querySelectorAll('[data-service-accept],[data-service-decline]').forEach(b=>{b.disabled=busy||consentBusy;});
      }
      function applyConsentState(show=false){
        const state=consentStates.get(stateKey());if(!state)return;
        consent=state.intent===false?false:state.confirmed===true;consentBusy=state.pending===true;
        f.elements.consent.checked=state.pending?state.intent:consent;syncInput();remember();
        if(state.pending)notice(state.intent?'正在开启本次模型授权…':'正在关闭本次模型授权…','progress');
        else if(state.error)notice(state.error,'error');
        else if(show)notice(consent?'本次提问可以交给已连接的模型。':'已关闭模型授权。',consent?'success':'neutral');
      }
      refreshConsent={key:stateKey(),apply:()=>{if(alive())applyConsentState(true);}};
      function messageRow(m,pending=false){
        m.id??=crypto.randomUUID();const row=document.createElement('article');row.className='yx-message yx-message--'+(m.role==='user'?'user':'assistant');row.dataset.messageId=m.id;
        row.setAttribute('aria-label',m.role==='user'?'你说':'游心AI的回复');
        if(m.role!=='user'){
          const avatar=document.createElement('img');avatar.className='yx-avatar';avatar.src='/art/ai.webp';avatar.alt='';avatar.width=28;avatar.height=28;row.append(avatar);
        }
        const body=document.createElement('div');body.className='yx-message-body';
        const name=document.createElement('span');name.className='yx-speaker';name.textContent=m.role==='user'?'你':'游心AI';body.append(name);
        const node=document.createElement(m.role==='user'?'p':'div');node.className=m.role==='user'?'yx-user':'yx-answer';node.textContent=pending?'正在思考…':m.role==='user'?m.text:window.AIJourney?AIJourney.visible(m.raw||m.text,m.partial===true):m.text;body.append(node);
        if(pending)node.classList.add('yx-thinking');row.append(body);thread.append(row);return {row,body,node};
      }
      function viewFor(m){const row=thread.querySelector('[data-message-id="'+m.id+'"]');return row?{row,body:row.querySelector('.yx-message-body'),node:row.querySelector('.yx-answer,.yx-user')}:messageRow(m);}
      function cleanActions(view){for(const n of view.body.querySelectorAll(':scope>.aj-proposal,:scope>.yx-links,:scope>.yx-message-note'))n.remove();}
      function revealProposal(view){
        const region=view.body.querySelector('.aj-proposal:not([hidden])');if(!following||!region?.childElementCount)return false;
        cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!alive())return;const box=region.getBoundingClientRect(),area=scroll.getBoundingClientRect();scroll.scrollTop+=box.top-area.top-12;lastScrollTop=scroll.scrollTop;following=nearBottom();latest.textContent='最新';latest.setAttribute('aria-label','回到最新');latest.hidden=false;remember();});return true;
      }
      function suggest(text){
        voice?.edit();heldInputHeight=0;input.value=input.value.trim()&&input.value.trim()!==text?input.value.trimEnd()+'\n'+text:text;draft=input.value;fitInput();syncInput();showTopics(false);remember();input.focus({preventScroll:true});notice('已放入输入框，可以补充后发送。');
      }
      function finishMessage(view,m){
        cleanActions(view);view.node.classList.remove('yx-thinking');view.node.hidden=false;
        if(m.role==='user'){view.node.textContent=m.text||'';return;}
        const visible=window.AIJourney?AIJourney.visible(m.raw||m.text,m.partial===true):m.text;
        paintAnswer(view.node,visible);view.node.hidden=!visible;
        if(!m.partial&&!visible&&!m.proposal&&!window.AIJourneyModel?.hasProtocol(m.raw||m.text))line(view.body,'这次没有收到可读的答复，可以重新问我。','yx-message-note','warning');
        if(!m.partial&&window.AIJourney)AIJourney.decorate(view.body,m,{alive,exit:leaveRoom,back:()=>open(),reply:suggest,request:requestService,changed:()=>{if(following)follow();}});
        if(m.partial)line(view.body,m.status==='stopped'?(visible?'已停止，已生成的内容保留在这里。':'已停止，可以修改问题后再试。'):visible?'连接中断，以上是已收到的部分。':'还没有收到回答，可以重试。','yx-message-note',m.status==='stopped'?'neutral':'error');
        const actions=document.createElement('div');actions.className='yx-links';
        if(applyTravel&&m.forTravel===travelRevision&&!m.partial&&visible)actions.append(button('采用到 DIY 草稿',()=>{const apply=applyTravel;applyTravel=null;returnTo=null;leaveRoom();apply(visible);}));
        if(m.partial&&m.prompt){const again=button('重新回答',()=>m.turnId===messages.at(-1)?.turnId?requestTurn(m.prompt,{again:m.turnId,keepDraft:true}):suggest(m.prompt));again.dataset.retryTurn=m.turnId;actions.append(again);}
        if(visible)actions.append(button('复制',async()=>{try{const text=window.AIJourney?.copyText?AIJourney.copyText(m):m.text;await navigator.clipboard.writeText(text);notice('这段回复已复制。','success');}catch{notice('长按回复文字即可复制。');}}));
        for(const source of m.sources||[])if(source.type==='moment')actions.append(button('打开原始片刻',async()=>{
          try{const r=await api('GET','/moments/'+encodeURIComponent(source.id));if(!alive())return;const rec=r.item||r;leaveRoom();openSheet('原始片刻','<article class="client-form"></article>',p=>{const a=p.querySelector('article');line(a,[rec.local_date,rec.place?.name].filter(Boolean).join(' · '));line(a,rec.text||'这是一条媒体片刻');},{back:()=>open()});}
          catch(e){if(alive())notice(e.message,'error');}
        }));
        view.body.append(actions);
      }
      const welcome=messageRow({role:'assistant',text:greeting});welcome.row.classList.add('yx-greeting');paintAnswer(welcome.node,greeting);
      messages.forEach(m=>finishMessage(messageRow(m),m));
      for(const [label,prompt]of [['聊聊近况','今天想和你聊聊近况，陪我慢慢说一会儿。'],['安排下一程','想找个地方慢慢走走，你能陪我一起安排下一程吗？'],['做成手账','帮我把这段行程做成手账。']])seeds.append(button(label,()=>suggest(prompt)));
      const journal=button('选择已有行程做手账',chooseJournal);journal.dataset.journalStart='';
      extras.append(button('回看走过的路',()=>suggest('参考我以前的行程，推荐下一次出发')),journal);
      if(window.AIJourney)extras.append(button('补充行程 DIY 偏好',()=>{leaveRoom();AIJourney.openDIY({back:()=>open()});}));
      if(localSearch)extras.append(button('查找本机片刻',()=>{leaveRoom();localSearch();}));
      if(Client.demo){
        line(stories,'预置旅行故事 · 离线可读','yx-origin','warning');
        for(const story of YouXinData.stories)stories.append(button(story.title,()=>showStory(story)));
        if(window.AIJourney)stories.append(button('看预置 DIY · 离线演示',()=>{showTopics(false,{restore:false});const proposal=AIJourney.example(),m={role:'assistant',text:proposal.text,proposal,demo:true,status:'complete'},view=messageRow(m);messages.push(m);following=true;finishMessage(view,m);notice('预置演示，没有调用模型。保存后仍是待出发草稿。','warning');if(!revealProposal(view))follow(true);}));
      }
      topics.hidden=messages.length>0||!!draft;topicToggle.setAttribute('aria-expanded',String(!topics.hidden));
      topicToggle.onclick=()=>showTopics(topics.hidden);
      input.value=draft;fitInput();f.elements.consent.checked=consent;
      input.oninput=()=>{heldInputHeight=0;draft=input.value;fitInput();syncInput();remember();};
      if(typeof YouXinVoice!=='undefined')voice=YouXinVoice.attach({root:f,request:(...args)=>Client.speech(...args),alive,getDraft:()=>input.value,setDraft:value=>{heldInputHeight=0;input.value=value;draft=value;fitInput();syncInput();remember();},notice,changed:()=>{fitInput();syncInput();remember();},initialMode:remembered?.inputMode});
      input.addEventListener('keydown',event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing){event.preventDefault();f.requestSubmit();}});
      f.elements.consent.onchange=async()=>{
        const now=f.elements.consent.checked,at=conversation,key=stateKey(),remote=at&&!direct(),previous=consentStates.get(key),version=(previous?.version||0)+1;
        consentStates.set(key,{version,intent:now,confirmed:previous?.confirmed??consent,pending:true,error:''});
        // Revocation takes effect locally immediately. Its privacy state belongs
        // to the conversation, not to the lifetime of the visible sheet.
        if(!now)consent=false;applyConsentState();
        try{
          consentTask=consentTask.catch(()=>{}).then(()=>remote?api('PATCH','/ai/conversations/'+at+'/consent',{model_consent:now}):undefined);await consentTask;
          const state=consentStates.get(key);if(state?.version!==version)return;Object.assign(state,{pending:false,confirmed:now,error:''});
          if(stateKey()===key)consent=now;if(refreshConsent?.key===key)refreshConsent.apply();
        }catch(e){
          const state=consentStates.get(key);if(state?.version!==version)return;Object.assign(state,{pending:false,intent:false,error:now?'未能开启模型授权，请重新勾选后重试：'+e.message:'模型授权已在本机关闭，服务器暂未确认：'+e.message});
          if(stateKey()===key)consent=false;if(refreshConsent?.key===key)refreshConsent.apply();
        }
      };
      h.querySelector('[data-settings]').onclick=()=>{if(direct()||Client.signed)settings();else{leaveRoom();Client.account();}};
      h.querySelector('[data-history]').onclick=()=>{selectedBookId='';if(direct())localHistory();else if(Client.signed)history();else{leaveRoom();Client.account();}};
      notice(!visitor()&&!direct()&&!Client.signed?'连接个人账号后，就能接着聊。':'',!Client.signed?'warning':'info');
      applyConsentState();
      if(direct()&&!visitor()){
        const initial=statusRevision;Client.deviceModel('settings').then(value=>{if(!alive())return;window.AIJourney?.setMemoryConsent(value.memory_consent);if(!value.has_key){h.querySelector('[data-settings]').textContent='连接';if(statusRevision===initial&&!busy)notice('先连接模型，或读一段离线旅行故事。','warning');}}).catch(()=>{});
      }
      syncInput();
      if(remembered&&!options.prefill&&!options.example&&!remembered.following){following=false;requestAnimationFrame(()=>{if(alive()){scroll.scrollTop=remembered.top;lastScrollTop=scroll.scrollTop;latest.hidden=false;}});}
      else if(messages.length)follow(true);
      async function requestTurn(message,{again=null,keepDraft=false}={}){
        if(busy||consentBusy||voice?.busy||voice?.mode==='voice'||!message.trim())return;message=message.trim();
        if(visitor()){draft=input.value;remember();window.requireSignedIn(()=>open({prefill:draft}),{v:1,action:'ai-chat',draft});return;}
        if(JournalDesign.asksForJournal(message)){draft=message;chooseJournal();return;}
        if(!direct()&&!Client.signed){leaveRoom();Client.account();return;}
        if(direct()&&!consent){notice('请先勾选允许模型处理本次提问。','pending');f.elements.consent.focus();return;}
        if(!again&&retry?.message===message&&retry.conversation===conversation)again=retry.turnId;
        const prior=again?messages.find(m=>m.role==='assistant'&&m.turnId===again):null;
        const turnId=prior?.turnId||crypto.randomUUID(),before=messages.filter(m=>m.turnId!==turnId).map(m=>({...m}));
        const user=prior?messages.find(m=>m.role==='user'&&m.turnId===turnId):{role:'user',text:message,turnId,...(diyScope?{diyScope}:{})};
        const requestMessage=user.diyScope?('本次选择'+(user.diyScope==='day'?'安排一天':'安排整段旅行')+'；如这条需求另有时长，以需求为准。\n'+message):message;
        const assistant=prior||{role:'assistant',text:'',turnId,prompt:message};
        const oldRaw=assistant.raw||assistant.text||'';
        if(!prior)messages.push(user,assistant);
        Object.assign(user,{status:'pending',partial:true});Object.assign(assistant,{status:'pending',partial:true,prompt:message});
        const up=viewFor(user),out=viewFor(assistant);cleanActions(out);out.node.hidden=false;
        if(oldRaw){const previous=window.AIJourney?AIJourney.visible(oldRaw,true):oldRaw;paintAnswer(out.node,previous||'正在思考…');out.node.classList.toggle('yx-thinking',!previous);line(out.body,'正在重新回答，先为你保留上一段。','yx-message-note','progress');}
        else{out.node.textContent='正在思考…';out.node.classList.add('yx-thinking');}
        showTopics(false,{restore:false});
        const preserveDraft=keepDraft&&input.value.trim()!==message;
        heldInputHeight=!preserveDraft?Math.max(48,Math.min(120,input.getBoundingClientRect().height||48)):0;
        if(!preserveDraft){input.value='';draft='';}busy=true;fitInput();syncInput();
        const requestId=turn=crypto.randomUUID(),device=direct(),current=()=>alive()&&turn===requestId;
        let received='';
        function interrupted(state,error,silent=false){
          const raw=received||oldRaw;Object.assign(assistant,{raw,text:window.AIJourney?AIJourney.visible(raw,true):raw,status:state,partial:true,error});Object.assign(user,{status:state,partial:true});
          retry={message,conversation,error,turnId};persistDevice();
          if(!alive())return;
          finishMessage(out,assistant);busy=false;heldInputHeight=0;
          if(!input.value.trim()&&!preserveDraft&&!voice?.busy){input.value=message;draft=message;}
          fitInput();syncInput();remember();
          if(!silent)notice(state==='stopped'?'已停止，已收到的内容留在对话里。':error+(assistant.text.trim()?'。部分回答已保留，可点重新回答。':'。可以改好文字再重试。'),state==='stopped'?'neutral':'error');
        }
        active={id:requestId,node:out.node,append:chunk=>{if(!current())return;received+=chunk;cleanActions(out);const visible=window.AIJourney?AIJourney.visible(received,true):received;out.node.classList.toggle('yx-thinking',!visible);paintAnswer(out.node,visible||'正在思考…');follow();},cancel:silent=>interrupted('stopped','已停止',silent)};
        notice(consent?'正在思考…':'正在查看已有资料…','progress');follow(true);
        try{
          await consentTask.catch(()=>{});if(!current())return;
          let selectedConversation=conversation;
          if(!selectedConversation&&device)selectedConversation='device-'+crypto.randomUUID();
          if(!selectedConversation){const r=await api('POST','/ai/conversations',{model_consent:consent});if(!current())return;selectedConversation=r.item.id;}
          else if(!device){const key=stateKey(),value=consent,version=consentStates.get(key)?.version;await api('PATCH','/ai/conversations/'+selectedConversation+'/consent',{model_consent:value});const state=consentStates.get(key);if(state?.version===version&&state?.intent===value){state.confirmed=value;state.error='';}if(!current())return;}
          if(!current())return;const oldKey=stateKey(),permission=consentStates.get(oldKey);conversation=selectedConversation;
          if(permission&&!consentStates.has(stateKey())){consentStates.set(stateKey(),{...permission});if(oldKey.endsWith(':new'))consentStates.delete(oldKey);}if(refreshConsent)refreshConsent.key=stateKey();
          const lookup=/帮我找|找回|我以前录|找上次|退款|订单状态/.test(message),stream=consent&&(!lookup||device);let resultMessage;
          if(stream){
            const prepared=window.AIJourney?await AIJourney.prepare(message,{device,force:diyMode,messages:before,session:stateKey(),turnId,bookId:selectedBookId}):null;if(!current())return;
            if(prepared)notice(prepared.dialogue?.active_plan_incomplete?prepared.notice:'正在思考…',prepared.dialogue?.active_plan_incomplete?'warning':'progress');
            const history=prepared?.history||before.filter(m=>!m.partial&&!m.contextual&&!m.demo).slice(-12).map(m=>({role:m.role,text:m.text}));
            const result=device?await Client.deviceModel('generate',{message:requestMessage,consent,history,...(prepared?.request||{})},requestId):await Client.aiStream({conversation_id:conversation,message:requestMessage,...(prepared?.request||{})},requestId);
            if(!current())return;
            if(result.finish_reason&&result.finish_reason!=='stop')throw Error('这次答复没有完整生成，可以缩小范围再试');
            resultMessage={raw:received,text:window.AIJourney?AIJourney.visible(received):received,contextual:result.used_journey_context,proposal:window.AIJourney?AIJourney.complete(received,prepared,result):null};
            const proposal=resultMessage.proposal,hasCard=proposal&&(proposal.journey||proposal.cards?.length||proposal.serviceSuggestion||proposal.question||proposal.followups?.length||proposal.invalid||proposal.omitted);
            if(!resultMessage.text.trim()&&!hasCard)throw Error('这次没有收到可读的答复');
            notice(proposal?.invalid?'这次卡片没整理完整，可以重新整理。':'游心AI 已回复'+(result.used_journey_context?' · 已参考授权行程':''),proposal?.invalid?'warning':'success');
          }else{notice('正在查找你授权的资料…','progress');const r=await api('POST','/ai/dialogue',{conversation_id:conversation,message});if(!current())return;resultMessage={text:r.answer,sources:r.sources};notice(r.model_used?'已结合在线模型整理。':'已根据资料与本地规则整理。','success');}
          Object.assign(user,{status:'complete',partial:false});Object.assign(assistant,resultMessage,{status:'complete',partial:false,error:''});if(applyTravel)assistant.forTravel=travelRevision;
          finishMessage(out,assistant);persistDevice();retry=null;heldInputHeight=0;fitInput();if(!revealProposal(out))follow();remember();
        }catch(e){if(current())interrupted('failed',e.message);}
        finally{if(current()){active=null;busy=false;heldInputHeight=0;fitInput();syncInput();remember();}}
      }
      async function requestService(message){
        if(!alive()||busy||consentBusy||voice?.busy)return;
        // Only the explicit “请游心安排 / 参考示例安排” action calls this path.
        // It authorizes this request through the same consent update as the checkbox.
        if(!consent){f.elements.consent.checked=true;await f.elements.consent.onchange();}
        if(alive()&&consent)requestTurn(message,{keepDraft:true});
      }
      f.onsubmit=event=>{event.preventDefault();requestTurn(input.value);};halt.onclick=()=>stop();
      if(options.submit===true&&options.prefill)queueMicrotask(()=>requestService(options.prefill));
    },{kind:'companion',onClose:leaveRoom,...(returnTo?{back:()=>{leaveRoom();const back=returnTo;returnTo=null;back();}}:{})});
  }
  function chooseJournal(){
    if(visitor())return window.requireSignedIn(chooseJournal,{v:1,action:'ai-journal'});
    leaveRoom();
    openSheet('为哪一程做手账？','<section class="client-form yx-room"><div class="yx-seeds"></div></section>',h=>{
      const host=h.querySelector('.yx-seeds'),books=JourneyBooks.list();
      for(const b of books){const entry=button(b.title,()=>JourneyBooks.designJournal(b.id,()=>enterBook(b.id)));entry.dataset.designBook=b.id;host.append(entry);}
      if(!books.length)line(host,'先在「回忆 → 行程」建一趟行程，就能用它做手账。');
    },{back:()=>open()});
  }
  function showStory(story){
    leaveRoom();
    openSheet(story.title,'<article class="client-form yx-room"></article>',h=>{const a=h.querySelector('article');line(a,'预置故事 · 离线可读','yx-origin','warning');line(a,story.route);line(a,story.story,'yx-answer');line(a,story.advice);a.append(button('带着这段行程提问',()=>open({prefill:story.question})));},{back:()=>open()});
  }
  function settings(back=()=>open()){
    if(visitor())return window.requireSignedIn(()=>settings(back),{v:1,action:'model-settings'});
    leaveRoom();const epoch=roomEpoch;let guard;
    openSheet('模型与记忆','<form class="client-form yx-config"><div class="yx-load-row"><small class="ui-status" role="status" data-tone="info" data-feedback-size="compact" aria-live="polite"></small><button type="button" data-reload hidden>重试读取</button></div><label>模型服务<select name="provider"><option value="deepseek">DeepSeek</option><option value="qwen">通义千问 · 北京</option></select></label><label>API Key<input name="secret" type="password" maxlength="512" autocomplete="new-password"></label><details class="yx-model-options"><summary>模型名称与连接方式</summary><label>模型名称<input name="model" maxlength="100"></label><div data-modes></div><p data-location data-tone="info"></p><div class="yx-remove-slot"><button type="button" data-remove hidden>移除密钥</button></div></details><label class="yx-check"><input type="checkbox" name="memory">允许参考自己的行程、记录偏好与游心参考城市</label><button type="button" data-reference-city aria-haspopup="dialog" aria-controls="placePicker">游心参考城市 · 未选择</button><details class="yx-privacy-details"><summary>参考资料的使用范围</summary><p>只发送记录摘要与参考城市名称，不含原始记录或坐标。参考城市帮助规划，不代表你实际所在位置；选择仅在本次打开期间保留。</p></details><div class="yx-config-actions"><button type="submit" data-save disabled>保存设置</button><button type="button" data-test disabled>测试连接</button></div></form>',h=>{
      const f=h.querySelector('form'),inputs=fields(h),notice=h.querySelector('[role=status]'),test=h.querySelector('[data-test]'),remove=h.querySelector('[data-remove]'),reload=h.querySelector('[data-reload]');
      const alive=()=>epoch===roomEpoch&&f.isConnected,device=direct(),location=h.querySelector('[data-location]');
      location.textContent=device?'本机直连 · 无需另外连接服务账号。密钥由 Android Keystore 加密，模型请求从手机直接发往所选供应商。':'账号网关 · 密钥加密保存在已连接的游心服务器。';
      const reference=h.querySelector('[data-reference-city]');
      const paintReference=()=>{if(alive())reference.textContent='游心参考城市 · '+(window.PlacePicker?.currentLocation?.()?.name||'未选择');};
      reference.onclick=()=>{if(alive())window.PlacePicker?.open({scope:'companion',mode:'context',onPick:paintReference});};paintReference();
      if(Client.demo)h.querySelector('[data-modes]').append(button(device?'使用服务账号连接':'改用本机直连',()=>guard.run(()=>{if(device&&!Client.signed){leaveRoom();Client.connectAccount(()=>settings(back));return;}selectMode(!device,back);},'mode')));
      const get=()=>device?Client.deviceModel('settings'):api('GET','/companion/settings');
      const save=v=>device?Client.deviceModel('save',v):api('PUT','/companion/settings',v);
      const submit=f.querySelector('[data-save]');let stored,changed=false,busy=false,loading=false;
      function sync(){const locked=busy||loading;for(const key of ['provider','secret','model','memory'])inputs[key].disabled=locked||!stored;submit.disabled=locked||!stored;test.disabled=locked||!stored||changed||(device&&!stored.has_key);reference.disabled=locked||!window.PlacePicker?.open;remove.disabled=locked;remove.hidden=!stored?.has_key;reload.disabled=locked;h.querySelectorAll('[data-modes] button').forEach(b=>b.disabled=locked||!stored);f.setAttribute('aria-busy',String(locked));notice.classList.toggle('ui-busy',locked);}
      const set=v=>{stored=v;window.AIJourney?.setMemoryConsent(v.memory_consent);inputs.provider.value=v.provider||'deepseek';inputs.model.value=v.model||modelNames[inputs.provider.value];inputs.memory.checked=v.memory_consent;inputs.secret.value='';inputs.secret.placeholder=v.has_key?'已保存 · 留空保留密钥':'粘贴供应商的 API Key';changed=false;};
      function protect(){guard?.dispose();guard=JournalEditor.protectForm(f,{draft:false,read:()=>({provider:inputs.provider.value,secret:inputs.secret.value,model:inputs.model.value,memory:inputs.memory.checked}),save:saveSettings,status:notice,title:'模型设置还没保存',message:'保存后才会使用新的模型与授权。密钥不会保存为未加密的草稿。'});}
      async function read(){if(loading||!alive())return;loading=true;reload.hidden=true;feedback(notice,'正在读取模型设置…','progress');sync();try{const value=await get();if(!alive())return;set(value);protect();feedback(notice,value.has_key?'设置已就绪。':'尚未连接模型，请填写供应商的 API Key。',value.has_key?'info':'warning');}catch(e){if(alive()){feedback(notice,e.message,'error');reload.hidden=false;}}finally{if(alive()){loading=false;sync();}}}
      f.oninput=()=>{changed=true;feedback(notice,'保存修改后可测试新设置','pending');sync();};f.onchange=f.oninput;
      inputs.provider.onchange=()=>{inputs.model.value=modelNames[inputs.provider.value];inputs.secret.value='';};
      async function saveSettings(){if(busy||loading||!stored||!alive())return false;busy=true;feedback(notice,'正在保存设置…','progress');sync();
        try{const secret=inputs.secret.value.trim();if(stored.has_key&&stored.provider!==inputs.provider.value&&!secret)throw Error('切换供应商时请填写新密钥。');const body={provider:inputs.provider.value,model:inputs.model.value.trim()||modelNames[inputs.provider.value],memory_consent:inputs.memory.checked};if(secret)body.api_key=secret;const value=await save(body);if(!alive())return false;set(value);feedback(notice,'设置已保存。','success');return true;}catch(e){if(alive())feedback(notice,e.message,'error');return e.message;}finally{if(alive()){busy=false;sync();}}}
      f.onsubmit=e=>{e.preventDefault();guard?.save();};
      test.onclick=async()=>{if(busy||loading||changed||!stored||!alive())return;busy=true;feedback(notice,'正在测试连接…','progress');sync();try{const value=device?await Client.deviceModel('test'):await api('POST','/companion/connection',{});if(alive())feedback(notice,'已连接 '+value.model,'success');}catch(e){if(alive())feedback(notice,e.message,'error');}finally{if(alive()){busy=false;sync();}}};
      remove.onclick=async()=>{if(busy||loading||!stored?.has_key||!alive()||!confirm('移除本账号保存的模型密钥？'))return;busy=true;feedback(notice,'正在移除密钥…','progress');sync();try{const value=await save({remove_key:true});if(!alive())return;set(value);guard?.saved();feedback(notice,'密钥已移除。','success');}catch(e){if(alive())feedback(notice,e.message,'error');}finally{if(alive()){busy=false;sync();}}};
      reload.onclick=read;read();
    },{back:()=>guard?guard.run(()=>{leaveRoom();back();},'back'):(leaveRoom(),back()),beforeClose:async reason=>{if(guard&&!await guard.requestLeave(reason))return false;leaveRoom();return true;},onClose:()=>guard?.dispose()});
  }
  function historyLabel(entry,title,detail){
    entry.className='yx-history-entry';entry.replaceChildren();const name=document.createElement('strong');name.textContent=title;entry.append(name);entry.title=title;
    if(detail){const meta=document.createElement('small');meta.textContent=detail;entry.append(meta);}
  }
  function historyOptions(epoch){
    const back=()=>{if(epoch===roomEpoch)open();};
    return {back,beforeClose:()=>{if(epoch!==roomEpoch)return true;back();return false;},kind:'companion-history'};
  }
  function localHistory(){
    leaveRoom();const epoch=roomEpoch;
    openSheet('本机对话','<section class="client-form yx-history yx-history--local"><div class="yx-history-search"><input type="search" aria-label="搜索本机对话" placeholder="搜索本机对话"></div><div class="yx-history-actions"><span data-history-count></span><button type="button" data-new-chat>新对话</button></div><div data-history data-rows></div></section>',h=>{
      const list=h.querySelector('[data-history]'),search=h.querySelector('input'),count=h.querySelector('[data-history-count]');
      h.querySelector('[data-new-chat]').onclick=()=>{resetChat();draft='';open();};
      const render=()=>{
        list.replaceChildren();let matches=0;const query=search.value.trim().toLocaleLowerCase();
        for(const [id,chat] of Array.from(deviceChats.entries()).reverse()){
          if(query&&!chat.some(m=>String(m.text||'').toLocaleLowerCase().includes(query)))continue;
          const row=document.createElement('div');row.dataset.historyItem='';row.setAttribute('aria-current',String(id===conversation));
          const title=chat.find(m=>m.role==='user')?.text||'旅行对话',entry=button('',()=>{conversation=id;messages=chat.map(m=>({...m}));const state=roomStates.get(stateKey());draft=state?.draft||'';consent=state?.consent===true;retry=null;open();});
          historyLabel(entry,title,(id===conversation?'当前对话 · ':'')+chat.length+' 条消息');
          const remove=button('删除',()=>{deviceChats.delete(id);roomStates.delete('true:'+id);if(conversation===id)resetChat();render();});remove.className='yx-history-remove';remove.setAttribute('aria-label','删除对话：'+title.slice(0,32));
          row.append(entry,remove);list.append(row);matches++;
        }
        count.textContent=query?matches+' 条结果':deviceChats.size+' 段对话';
        if(!matches)line(list,query?'没有找到，换个词试试。':'还没有对话，和游心聊聊吧。','yx-history-empty');
      };
      search.oninput=render;render();
    },historyOptions(epoch));
  }
  function history(){
    leaveRoom();const epoch=roomEpoch;
    openSheet('我的对话','<section class="client-form yx-history"><div class="yx-history-search"><input type="search" aria-label="搜索对话历史" placeholder="搜索对话历史"><button type="button" data-search>搜索</button></div><div class="yx-history-actions"><span>我的对话</span><button type="button" data-new-chat>新对话</button></div><small class="ui-status" role="status" data-tone="info" data-feedback-size="compact"></small><div data-rows></div></section>',h=>{
      const list=h.querySelector('[data-rows]'),status=h.querySelector('[role=status]'),search=h.querySelector('input'),searchButton=h.querySelector('[data-search]');
      // The sheet body is reused; only this history list identifies the live screen.
      const alive=()=>epoch===roomEpoch&&list.isConnected;
      let searchRevision=0,choiceRevision=0,loadingQuery=null,loadingChoice=null;
      const deleting=new Set();
      function sync(){const pending=loadingQuery!==null||loadingChoice!==null||deleting.size>0;status.classList.toggle('ui-busy',pending);list.setAttribute('aria-busy',String(pending));}
      h.querySelector('[data-new-chat]').onclick=()=>{resetChat();open();};
      async function choose(id,entry){if(loadingChoice===id||!alive())return;const revision=++choiceRevision;loadingChoice=id;entry.disabled=true;feedback(status,'正在打开这段对话…','progress');sync();try{const r=await api('GET','/ai/conversations/'+encodeURIComponent(id));if(!alive()||revision!==choiceRevision)return;conversation=id;consent=r.item.model_consent;messages=r.messages.map(m=>({role:m.role,raw:m.content,text:m.role==='assistant'&&window.AIJourney?AIJourney.visible(m.content):m.content,sources:m.sources,contextual:m.contextual===true||m.mode==='contextual_advice'}));draft=roomStates.get(stateKey())?.draft||'';retry=null;open();}catch(e){if(alive()&&revision===choiceRevision)feedback(status,e.message,'error');}finally{if(alive()){entry.disabled=false;if(revision===choiceRevision)loadingChoice=null;sync();}}}
      async function load(q,force=false){if((loadingQuery===q&&!force)||!alive())return;const revision=++searchRevision;choiceRevision++;loadingChoice=null;loadingQuery=q;feedback(status,q?'正在查找历史消息…':'正在读取对话历史…','progress');sync();
        try{const r=await api('GET',q?'/companion/history?q='+encodeURIComponent(q):'/ai/conversations');if(!alive()||revision!==searchRevision)return;
          const rows=document.createDocumentFragment();
          for(const item of r.items||[]){const id=q?item.conversation_id:item.id,row=document.createElement('div');row.dataset.historyItem='';row.setAttribute('aria-current',String(id===conversation));const snippet=q?(item.role==='user'?String(item.content||''):window.AIJourney?.visible(item.content)||'行程方案'):item.journey_title||item.slots?.destination||'旅行对话',entry=button('',()=>choose(id,entry));historyLabel(entry,snippet.slice(0,120),(id===conversation?'当前对话 · ':'')+(item.created_at?.slice(0,10)||'打开查看'));row.append(entry);
            const remove=button('删除',async()=>{if(deleting.has(id)||!alive()||!confirm('删除这次对话？'))return;deleting.add(id);remove.disabled=true;feedback(status,'正在删除对话…','progress');sync();try{await api('DELETE','/ai/conversations/'+encodeURIComponent(id),{});if(!alive())return;if(id===conversation){conversation='';messages=[];draft='';consent=false;retry=null;}await load(search.value.trim().slice(0,120),true);}catch(e){if(alive())feedback(status,e.message,'error');}finally{deleting.delete(id);if(alive()){remove.disabled=false;sync();}}});remove.className='yx-history-remove';remove.setAttribute('aria-label','删除对话：'+snippet.slice(0,32));row.append(remove);rows.append(row);
          }
          list.querySelectorAll('[data-history-item]').forEach(n=>n.remove());list.append(rows);feedback(status,r.items?.length?'已读取 '+r.items.length+' 条结果。':q?'没有找到这句话，可以换个词。':'这里还没有对话，可以从新对话开始。','neutral');
        }catch(e){if(alive()&&revision===searchRevision)feedback(status,e.message,'error');}finally{if(alive()&&revision===searchRevision){loadingQuery=null;sync();}}}
      const searchNow=()=>load(search.value.trim().slice(0,120));searchButton.onclick=searchNow;search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();searchNow();}};load('');
    },historyOptions(epoch));
  }
  async function journalLayout(brief){
    if(direct()){const v=await Client.deviceModel('journal-layout',{message:JournalDesign.prompt(brief),consent:true});return JournalDesign.parse(v.text);}
    const r=await api('POST','/companion/journal-layout',{...brief,consent:true});return JournalDesign.validate(r.design);
  }
  return {open,settings,chooseJournal,journalLayout};
})();


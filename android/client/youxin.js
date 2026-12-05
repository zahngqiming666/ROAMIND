const YouXin = (() => {
  const modelNames = {qwen:'qwen-plus',deepseek:'deepseek-flash'};
  const api = (method,path,data) => Client.aiRequest(method,path,data??null);
  let conversation='',consent=false,messages=[],draft='',turn='',retry=null,localSearch=null;
  let applyTravel=null,travelRevision=0,diyMode=false;
  let greeting=YouXinData.welcome(),active=null,localMode=null,returnTo=null;
  let roomEpoch=0,disposeRoom=null,consentTask=Promise.resolve();
  const deviceChats=new Map();
  const direct=()=>Client.demo&&(localMode??!Client.signed);
  function resetChat(){conversation='';consent=false;messages=[];retry=null;greeting=YouXinData.welcome();}
  function selectMode(on,back){if(direct()!==on){stop();resetChat();window.AIJourney?.setMemoryConsent(false);}localMode=on;settings(back);}
  const fields = host => host.querySelector('form').elements;
  const feedback=(node,text,tone='info')=>{node.textContent=text;node.dataset.tone=tone;};
  const button = (label,action) => {const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;};
  function line(host,text,kind,tone){const p=document.createElement('p');p.className=kind||'';p.textContent=text;if(tone)p.dataset.tone=tone;host.append(p);return p;}
  function stop(silent=false){
    const running=active;active=null;turn='';
    if(running){try{Client.stopAI();}catch{}finally{running.cancel?.(silent);}}
  }
  function leaveRoom(){stop(true);roomEpoch++;disposeRoom?.();disposeRoom=null;}
  window.youXinDelta=(id,chunk)=>{if(active?.id===id&&active.node?.isConnected)active.append(chunk);};
  function open(options={}){
    leaveRoom();
    if(Object.hasOwn(options,'apply')){applyTravel=options.apply;travelRevision++;}
    if(Object.hasOwn(options,'diy'))diyMode=options.diy===true;
    if(options.localSearch){applyTravel=null;localSearch=options.localSearch;returnTo=null;diyMode=false;}
    if('back' in options){returnTo=options.back;messages=messages.map(m=>({...m,forTravel:false}));}
    if(options.prefill)draft=options.prefill;
    if(options.example&&window.AIJourney){const proposal=AIJourney.example();messages.push({role:'assistant',text:proposal.text,proposal,demo:true});}
    const epoch=roomEpoch;
    openSheet(diyMode?'行程 DIY':'和游心聊聊','<section class="client-form yx-room yx-chat">'+
      '<header class="yx-tools"><div class="yx-presence"><img src="/art/ai.webp" width="40" height="40" alt=""><div><strong>游心</strong><small>'+(diyMode?'免费规划，陪你安排下一程':'旅途的事，慢慢说')+'</small></div></div><nav aria-label="对话管理"><button type="button" data-history>历史</button><button type="button" data-settings aria-label="模型与记忆设置">设置</button></nav></header>'+
      '<div class="yx-conversation"><div class="yx-scroll" tabindex="0" aria-label="聊天记录"><div class="yx-thread" role="log" aria-label="与游心的对话" aria-live="polite" aria-relevant="additions"></div><details class="yx-topics"><summary>聊点什么</summary><div class="yx-seeds"></div><div class="yx-stories"></div></details></div><button type="button" class="yx-latest" hidden>回到最新</button></div>'+
      '<form class="yx-composer"><div class="yx-compose-line"><label><span class="yx-sr">和游心说说</span><textarea rows="1" maxlength="1800" required placeholder="想去哪里，或想说说今天？" enterkeyhint="enter"></textarea></label><button class="yx-send" type="submit" disabled>发送</button><button class="yx-stop" data-stop type="button" hidden>停止</button></div><label class="yx-check"><input name="consent" type="checkbox">允许模型处理本次提问</label><small class="yx-status" role="status" data-tone="info" data-feedback-size="compact"></small></form></section>',h=>{
      const room=h.querySelector('.yx-chat'),scroll=h.querySelector('.yx-scroll'),thread=h.querySelector('.yx-thread'),topics=h.querySelector('.yx-topics'),seeds=h.querySelector('.yx-seeds'),stories=h.querySelector('.yx-stories');
      const f=h.querySelector('form'),input=f.querySelector('textarea'),send=f.querySelector('[type=submit]'),halt=f.querySelector('[data-stop]'),status=h.querySelector('[role=status]'),latest=h.querySelector('.yx-latest');
      let busy=false,consentBusy=false,following=true,frame=0,failedRow=null,statusRevision=0,lastScrollTop=0,heldInputHeight=0;
      const alive=()=>epoch===roomEpoch&&room.isConnected;
      const nearBottom=()=>scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<64;
      const notice=(text,tone='info')=>{feedback(status,text,tone);statusRevision++;};
      function follow(force=false){
        if(force)following=true;
        latest.hidden=following;
        if(!following||frame)return;
        frame=requestAnimationFrame(()=>{frame=0;if(alive()&&following){scroll.scrollTop=scroll.scrollHeight;lastScrollTop=scroll.scrollTop;latest.hidden=true;}});
      }
      scroll.addEventListener('scroll',()=>{const top=scroll.scrollTop;if(nearBottom())following=true;else if(top<lastScrollTop-1)following=false;lastScrollTop=top;latest.hidden=following;},{passive:true});
      latest.onclick=()=>follow(true);
      const resize=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(following&&(messages.length||busy||failedRow))follow();}):null;
      resize?.observe(scroll);
      disposeRoom=()=>{resize?.disconnect();cancelAnimationFrame(frame);};
      function fitInput(){if(heldInputHeight){input.style.height=heldInputHeight+'px';return;}input.style.height='auto';input.style.height=Math.min(input.scrollHeight,120)+'px';}
      function syncInput(){
        send.disabled=busy||consentBusy||!input.value.trim();send.hidden=busy;halt.hidden=!busy;
        send.textContent=retry?.message===input.value.trim()?'重试':'发送';
        input.readOnly=busy;f.elements.consent.disabled=busy||consentBusy;
        thread.setAttribute('aria-busy',String(busy));room.dataset.busy=String(busy);status.classList.toggle('ui-busy',busy||consentBusy);
      }
      function messageRow(m,pending=false){
        const row=document.createElement('article');row.className='yx-message yx-message--'+(m.role==='user'?'user':'assistant');
        row.setAttribute('aria-label',m.role==='user'?'你说':'游心的回复');
        if(m.role!=='user'){
          const avatar=document.createElement('img');avatar.className='yx-avatar';avatar.src='/art/ai.webp';avatar.alt='';avatar.width=28;avatar.height=28;row.append(avatar);
        }
        const body=document.createElement('div');body.className='yx-message-body';
        const name=document.createElement('span');name.className='yx-speaker';name.textContent=m.role==='user'?'你':'游心';body.append(name);
        const node=line(body,pending?'正在想一想…':m.text,m.role==='user'?'yx-user':'yx-answer');
        if(pending)node.classList.add('yx-thinking');
        row.append(body);thread.append(row);
        return {row,body,node};
      }
      function finishMessage(view,m){
        view.node.classList.remove('yx-thinking');view.node.textContent=window.AIJourney?AIJourney.visible(m.raw||m.text):m.text;
        if(m.role!=='assistant')return;
        if(window.AIJourney)AIJourney.decorate(view.body,m,{alive,exit:leaveRoom,back:()=>open(),changed:()=>follow()});
        const actions=document.createElement('div');actions.className='yx-links';
        if(applyTravel&&m.forTravel===travelRevision)actions.append(button('采用到 DIY 草稿',()=>{const apply=applyTravel;applyTravel=null;returnTo=null;leaveRoom();apply(m.text);}));
        actions.append(button('复制',async()=>{try{await navigator.clipboard.writeText(m.text);notice('这段话已复制。','success');}catch{notice('长按回复文字即可复制。');}}));
        for(const source of m.sources||[])if(source.type==='moment')actions.append(button('打开原始片刻',async()=>{
          try{
            const r=await api('GET','/moments/'+encodeURIComponent(source.id));if(!alive())return;const rec=r.item||r;leaveRoom();
            openSheet('原始片刻','<article class="client-form"></article>',p=>{const a=p.querySelector('article');line(a,[rec.local_date,rec.place?.name].filter(Boolean).join(' · '));line(a,rec.text||'这是一条媒体片刻');},{back:()=>open()});
          }catch(e){if(alive())notice(e.message,'error');}
        }));
        view.body.append(actions);
      }
      const welcome=messageRow({role:'assistant',text:greeting});welcome.row.classList.add('yx-greeting');
      messages.forEach(m=>finishMessage(messageRow(m),m));
      function fillTopic(text){heldInputHeight=0;input.value=text;draft=text;topics.open=false;fitInput();syncInput();input.focus();}
      const journal=button('把这一程做成手账',chooseJournal);journal.dataset.journalStart='';
      seeds.append(button('想安排下一程',()=>fillTopic('想找个地方慢慢走走，你能陪我一起想想吗？')),button('回看走过的路',()=>fillTopic('参考我以前的行程，推荐下一次出发')),journal);
      if(window.AIJourney)seeds.append(button('免费做行程 DIY',()=>{leaveRoom();AIJourney.openDIY({back:()=>open()});}));
      if(localSearch)seeds.append(button('查找本机片刻',()=>{leaveRoom();localSearch();}));
      if(Client.demo){
        line(stories,'预置旅行故事 · 离线可读','yx-origin','warning');
        for(const story of YouXinData.stories)stories.append(button(story.title,()=>showStory(story)));
        if(window.AIJourney)stories.append(button('看预置 DIY · 离线演示',()=>{const proposal=AIJourney.example(),m={role:'assistant',text:proposal.text,proposal,demo:true};messages.push(m);finishMessage(messageRow(m),m);topics.open=false;notice('预置演示，没有调用模型。保存后仍是待出发草稿。','warning');follow(true);}));
      }
      topics.open=!messages.length&&!draft;
      input.value=draft;fitInput();f.elements.consent.checked=consent;
      input.oninput=()=>{heldInputHeight=0;draft=input.value;fitInput();syncInput();};
      input.addEventListener('keydown',event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)&&!event.isComposing){event.preventDefault();f.requestSubmit();}});
      f.elements.consent.onchange=async()=>{
        const old=consent,now=f.elements.consent.checked,at=conversation,remote=at&&!direct();consentBusy=true;notice('正在更新本次授权…','progress');syncInput();
        try{
          consentTask=consentTask.catch(()=>{}).then(()=>remote?api('PATCH','/ai/conversations/'+at+'/consent',{model_consent:now}):undefined);
          await consentTask;
          if(alive()){consent=now;notice(now?'本次提问可以交给已连接的模型。':'已关闭模型授权。',now?'success':'neutral');}
        }catch(e){if(alive()){consent=old;f.elements.consent.checked=old;notice(e.message,'error');}}
        finally{if(alive()){consentBusy=false;syncInput();}}
      };
      h.querySelector('[data-settings]').onclick=()=>{if(direct()||Client.signed)settings();else{leaveRoom();Client.account();}};
      h.querySelector('[data-history]').onclick=()=>{if(direct())localHistory();else if(Client.signed)history();else{leaveRoom();Client.account();}};
      notice(direct()?'演示版 · 旅行故事可离线阅读。':!Client.signed?'连接个人账号后，就能接着聊。':'游心会按你的授权处理提问。',direct()||!Client.signed?'warning':'info');
      if(direct()){
        const initial=statusRevision;
        Client.deviceModel('settings').then(value=>{
          if(!alive())return;
          window.AIJourney?.setMemoryConsent(value.memory_consent);
          if(!value.has_key){h.querySelector('[data-settings]').textContent='连接';if(statusRevision===initial&&!busy)notice('先连接模型，或读一段离线旅行故事。','warning');}
        }).catch(()=>{});
      }
      if(retry?.message===draft&&retry.conversation===conversation){
        failedRow=messageRow({role:'user',text:draft}).row;
        line(failedRow.querySelector('.yx-message-body'),'尚未收到回复，文字已保留。','yx-message-note');
        notice(retry.error||'上次没有收到回复，可以再试一次。','error');
      }
      syncInput();
      if(messages.length||failedRow)follow(true);
      f.onsubmit=async event=>{
        event.preventDefault();if(busy||consentBusy)return;const message=input.value.trim();if(!message)return;
        if(JournalDesign.asksForJournal(message)){draft=message;chooseJournal();return;}
        if(!direct()&&!Client.signed){leaveRoom();Client.account();return;}
        if(direct()&&!consent){notice('请先勾选允许模型处理本次提问。','pending');f.elements.consent.focus();return;}
        failedRow?.remove();failedRow=null;topics.open=false;
        heldInputHeight=Math.max(48,Math.min(120,input.getBoundingClientRect().height||parseFloat(input.style.height)||48));
        busy=true;draft=message;input.value='';fitInput();syncInput();
        // Transport IDs are unique even for retries, so a late chunk from a cancelled turn cannot enter a new reply.
        const requestId=turn=crypto.randomUUID(),device=direct();
        const current=()=>alive()&&turn===requestId;
        const up=messageRow({role:'user',text:message}),out=messageRow({role:'assistant',text:''},true);
        let received='';
        active={id:requestId,node:out.node,append:chunk=>{
          if(!current())return;received+=chunk;out.node.classList.remove('yx-thinking');out.node.textContent=window.AIJourney?AIJourney.visible(received,true)||'正在整理行程卡片…':received;follow();
        },cancel:silent=>{
          up.row.remove();out.row.remove();
          if(alive()){busy=false;input.value=message;draft=message;retry=null;fitInput();syncInput();if(!silent)notice('已停止。你的话还在输入框里，可以改一改再发。','neutral');}
        }};
        notice(consent?'正在连接你选择的模型…':'正在查看已有资料…','progress');follow(true);
        try{
          await consentTask.catch(()=>{});if(!current())return;
          let selectedConversation=conversation;
          if(!selectedConversation&&device)selectedConversation='device-'+crypto.randomUUID();
          if(!selectedConversation){const r=await api('POST','/ai/conversations',{model_consent:consent});if(!current())return;selectedConversation=r.item.id;}
          else if(!device){await api('PATCH','/ai/conversations/'+selectedConversation+'/consent',{model_consent:consent});if(!current())return;}
          if(!current())return;conversation=selectedConversation;
          const lookup=/帮我找|找回|我以前录|找上次|退款|订单状态/.test(message),stream=consent&&(!lookup||device);
          let m;
          if(stream){
            const prepared=window.AIJourney?await AIJourney.prepare(message,{device,force:diyMode}):null;if(!current())return;
            if(prepared)notice(prepared.notice||'目录已核对，正在和游心安排下一程…',prepared.notice?'warning':'progress');
            const result=device?await Client.deviceModel('generate',{message,consent,history:messages.filter(m=>!m.contextual&&!m.demo).slice(-6).map(m=>({role:m.role,text:m.text})),...(prepared?.request||{})},requestId):await Client.aiStream({conversation_id:conversation,message,...(prepared?.request||{})},requestId);
            if(!current())return;
            if(!received.trim())throw Error('这次没有收到完整回复');
            const name=result.provider==='deepseek'?'DeepSeek':result.provider==='qwen'?'通义千问':'游心';
            notice(name+' 已回复'+(result.used_journey_context?' · 已参考授权行程':''),'success');
            m={raw:received,text:window.AIJourney?AIJourney.visible(received):received,role:'assistant',contextual:result.used_journey_context,proposal:window.AIJourney?AIJourney.complete(received,prepared,result):null};
          }else{
            notice('正在查找你授权的资料…','progress');
            const r=await api('POST','/ai/dialogue',{conversation_id:conversation,message});if(!current())return;
            m={role:'assistant',text:r.answer,sources:r.sources};notice(r.model_used?'已结合在线模型整理。':'已根据资料与本地规则整理。','success');
          }
          if(applyTravel)m.forTravel=travelRevision;
          finishMessage(out,m);messages.push({role:'user',text:message},m);
          if(device){deviceChats.set(conversation,messages.map(x=>x.contextual?{role:'assistant',text:'这次建议参考了当时授权的目的地，重新提问可获取当前建议。'}:{...x}));if(deviceChats.size>20)deviceChats.delete(deviceChats.keys().next().value);}
          draft='';input.value='';retry=null;fitInput();follow();
        }catch(e){
          if(!current())return;
          out.row.remove();failedRow=up.row;
          line(up.body,'尚未收到回复，文字已保留。','yx-message-note');
          draft=message;input.value=message;fitInput();retry={message,conversation,error:e.message};
          notice(e.message+'。可以修改文字，或点重试。','error');follow();
        }finally{
          if(current()){active=null;busy=false;syncInput();}
        }
      };
      halt.onclick=()=>stop();
    },{kind:'companion',onClose:leaveRoom,...(returnTo?{back:()=>{leaveRoom();const back=returnTo;returnTo=null;back();}}:{})});
  }
  function chooseJournal(){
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
    leaveRoom();const epoch=roomEpoch;
    openSheet('模型与记忆','<form class="client-form yx-config"><div class="yx-load-row"><small class="ui-status" role="status" data-tone="info" data-feedback-size="compact" aria-live="polite"></small><button type="button" data-reload hidden>重试读取</button></div><label>模型服务<select name="provider"><option value="deepseek">DeepSeek</option><option value="qwen">通义千问 · 北京</option></select></label><label>API Key<input name="secret" type="password" maxlength="512" autocomplete="new-password"></label><details class="yx-model-options"><summary>模型名称与连接方式</summary><label>模型名称<input name="model" maxlength="100"></label><div data-modes></div><p data-location data-tone="info"></p><div class="yx-remove-slot"><button type="button" data-remove hidden>移除密钥</button></div></details><label class="yx-check"><input type="checkbox" name="memory">允许参考自己的行程、记录偏好与游心参考城市</label><button type="button" data-reference-city aria-haspopup="dialog" aria-controls="placePicker">游心参考城市 · 未选择</button><details class="yx-privacy-details"><summary>参考资料的使用范围</summary><p>只发送记录摘要与参考城市名称，不含原始记录或坐标。参考城市帮助规划，不代表你实际所在位置；选择仅在本次打开期间保留。</p></details><div class="yx-config-actions"><button type="submit" data-save disabled>保存设置</button><button type="button" data-test disabled>测试连接</button></div></form>',h=>{
      const f=h.querySelector('form'),inputs=fields(h),notice=h.querySelector('[role=status]'),test=h.querySelector('[data-test]'),remove=h.querySelector('[data-remove]'),reload=h.querySelector('[data-reload]');
      const alive=()=>epoch===roomEpoch&&f.isConnected,device=direct(),location=h.querySelector('[data-location]');
      location.textContent=device?'本机直连 · 无需另外连接服务账号。密钥由 Android Keystore 加密，模型请求从手机直接发往所选供应商。':'账号网关 · 密钥加密保存在已连接的游心服务器。';
      const reference=h.querySelector('[data-reference-city]');
      const paintReference=()=>{if(alive())reference.textContent='游心参考城市 · '+(window.PlacePicker?.currentLocation?.()?.name||'未选择');};
      reference.onclick=()=>{if(alive())window.PlacePicker?.open({scope:'companion',mode:'context',onPick:paintReference});};paintReference();
      if(Client.demo)h.querySelector('[data-modes]').append(button(device?'使用服务账号连接':'改用本机直连',()=>{if(device&&!Client.signed){leaveRoom();Client.connectAccount(()=>settings(back));return;}selectMode(!device,back);}));
      const get=()=>device?Client.deviceModel('settings'):api('GET','/companion/settings');
      const save=v=>device?Client.deviceModel('save',v):api('PUT','/companion/settings',v);
      const submit=f.querySelector('[data-save]');let stored,changed=false,busy=false,loading=false;
      function sync(){const locked=busy||loading;for(const key of ['provider','secret','model','memory'])inputs[key].disabled=locked||!stored;submit.disabled=locked||!stored;test.disabled=locked||!stored||changed||(device&&!stored.has_key);reference.disabled=locked||!window.PlacePicker?.open;remove.disabled=locked;remove.hidden=!stored?.has_key;reload.disabled=locked;f.setAttribute('aria-busy',String(locked));notice.classList.toggle('ui-busy',locked);}
      const set=v=>{stored=v;window.AIJourney?.setMemoryConsent(v.memory_consent);inputs.provider.value=v.provider||'deepseek';inputs.model.value=v.model||modelNames[inputs.provider.value];inputs.memory.checked=v.memory_consent;inputs.secret.value='';inputs.secret.placeholder=v.has_key?'已保存 · 留空保留密钥':'粘贴供应商的 API Key';changed=false;};
      async function read(){if(loading||!alive())return;loading=true;reload.hidden=true;feedback(notice,'正在读取模型设置…','progress');sync();try{const value=await get();if(!alive())return;set(value);feedback(notice,value.has_key?'设置已就绪。':'尚未连接模型，请填写供应商的 API Key。',value.has_key?'info':'warning');}catch(e){if(alive()){feedback(notice,e.message,'error');reload.hidden=false;}}finally{if(alive()){loading=false;sync();}}}
      f.oninput=()=>{changed=true;feedback(notice,'保存修改后可测试新设置','pending');sync();};f.onchange=f.oninput;
      inputs.provider.onchange=()=>{inputs.model.value=modelNames[inputs.provider.value];inputs.secret.value='';};
      f.onsubmit=async e=>{e.preventDefault();if(busy||loading||!stored||!alive())return;busy=true;feedback(notice,'正在保存设置…','progress');sync();
        try{const secret=inputs.secret.value.trim();if(stored.has_key&&stored.provider!==inputs.provider.value&&!secret)throw Error('切换供应商时请填写新密钥。');const body={provider:inputs.provider.value,model:inputs.model.value.trim()||modelNames[inputs.provider.value],memory_consent:inputs.memory.checked};if(secret)body.api_key=secret;const value=await save(body);if(!alive())return;set(value);feedback(notice,'设置已保存。','success');}catch(e){if(alive())feedback(notice,e.message,'error');}finally{if(alive()){busy=false;sync();}}};
      test.onclick=async()=>{if(busy||loading||changed||!stored||!alive())return;busy=true;feedback(notice,'正在测试连接…','progress');sync();try{const value=device?await Client.deviceModel('test'):await api('POST','/companion/connection',{});if(alive())feedback(notice,'已连接 '+value.model,'success');}catch(e){if(alive())feedback(notice,e.message,'error');}finally{if(alive()){busy=false;sync();}}};
      remove.onclick=async()=>{if(busy||loading||!stored?.has_key||!alive()||!confirm('移除本账号保存的模型密钥？'))return;busy=true;feedback(notice,'正在移除密钥…','progress');sync();try{const value=await save({remove_key:true});if(!alive())return;set(value);feedback(notice,'密钥已移除。','success');}catch(e){if(alive())feedback(notice,e.message,'error');}finally{if(alive()){busy=false;sync();}}};
      reload.onclick=read;read();
    },{back:()=>{leaveRoom();back();},beforeClose:leaveRoom});
  }
  function localHistory(){
    leaveRoom();
    openSheet('本机对话','<section class="client-form"><input type="search" placeholder="查找本次打开期间的对话"><div data-history></div></section>',h=>{
      const list=h.querySelector('[data-history]'),search=h.querySelector('input');
      const render=()=>{list.replaceChildren();list.append(button('新对话',()=>{resetChat();draft='';open();}));
        for(const [id,chat] of Array.from(deviceChats.entries()).reverse()){
          if(!chat.some(m=>m.text.includes(search.value)))continue;
          list.append(button(chat.find(m=>m.role==='user')?.text.slice(0,32)||'旅行对话',()=>{conversation=id;messages=[...chat];retry=null;open();}),button('删除',()=>{deviceChats.delete(id);if(conversation===id)resetChat();render();}));
        }};
      search.oninput=render;render();
    },{back:()=>open()});
  }
  function history(){
    leaveRoom();const epoch=roomEpoch;
    openSheet('我的对话','<section class="client-form yx-history"><div class="yx-history-search"><input type="search" placeholder="在历史消息中搜索"><button type="button" data-search>搜索</button></div><small class="ui-status" role="status" data-tone="info" data-feedback-size="compact"></small><div data-rows></div></section>',h=>{
      const list=h.querySelector('[data-rows]'),status=h.querySelector('[role=status]'),search=h.querySelector('input'),searchButton=h.querySelector('[data-search]');
      // The sheet body is reused; only this history list identifies the live screen.
      const alive=()=>epoch===roomEpoch&&list.isConnected;
      let searchRevision=0,choiceRevision=0,loadingQuery=null,loadingChoice=null;
      const deleting=new Set();
      function sync(){const pending=loadingQuery!==null||loadingChoice!==null||deleting.size>0;status.classList.toggle('ui-busy',pending);list.setAttribute('aria-busy',String(pending));}
      list.append(button('新对话',()=>{conversation='';messages=[];draft='';retry=null;consent=false;greeting=YouXinData.welcome();open();}));
      async function choose(id,entry){if(loadingChoice===id||!alive())return;const revision=++choiceRevision;loadingChoice=id;entry.disabled=true;feedback(status,'正在打开这段对话…','progress');sync();try{const r=await api('GET','/ai/conversations/'+encodeURIComponent(id));if(!alive()||revision!==choiceRevision)return;conversation=id;consent=r.item.model_consent;messages=r.messages.map(m=>({role:m.role,raw:m.content,text:window.AIJourney?AIJourney.visible(m.content):m.content,sources:m.sources}));draft='';retry=null;open();}catch(e){if(alive()&&revision===choiceRevision)feedback(status,e.message,'error');}finally{if(alive()){entry.disabled=false;if(revision===choiceRevision)loadingChoice=null;sync();}}}
      async function load(q,force=false){if((loadingQuery===q&&!force)||!alive())return;const revision=++searchRevision;choiceRevision++;loadingChoice=null;loadingQuery=q;feedback(status,q?'正在查找历史消息…':'正在读取对话历史…','progress');sync();
        try{const r=await api('GET',q?'/companion/history?q='+encodeURIComponent(q):'/ai/conversations');if(!alive()||revision!==searchRevision)return;
          const rows=document.createDocumentFragment();
          for(const item of r.items||[]){const id=q?item.conversation_id:item.id,row=document.createElement('div');row.dataset.historyItem='';const entry=button(q?item.content.slice(0,70):item.journey_title||item.slots?.destination||item.created_at?.slice(0,10)+' · 旅行对话',()=>choose(id,entry));row.append(entry);
            const remove=button('删除',async()=>{if(deleting.has(id)||!alive()||!confirm('删除这次对话？'))return;deleting.add(id);remove.disabled=true;feedback(status,'正在删除对话…','progress');sync();try{await api('DELETE','/ai/conversations/'+encodeURIComponent(id),{});if(!alive())return;if(id===conversation){conversation='';messages=[];draft='';consent=false;retry=null;}await load(search.value.trim().slice(0,120),true);}catch(e){if(alive())feedback(status,e.message,'error');}finally{deleting.delete(id);if(alive()){remove.disabled=false;sync();}}});row.append(remove);rows.append(row);
          }
          list.querySelectorAll('[data-history-item]').forEach(n=>n.remove());list.append(rows);feedback(status,r.items?.length?'已读取 '+r.items.length+' 条结果。':q?'没有找到这句话，可以换个词。':'这里还没有对话，可以从新对话开始。','neutral');
        }catch(e){if(alive()&&revision===searchRevision)feedback(status,e.message,'error');}finally{if(alive()&&revision===searchRevision){loadingQuery=null;sync();}}}
      const searchNow=()=>load(search.value.trim().slice(0,120));searchButton.onclick=searchNow;search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();searchNow();}};load('');
    },{back:()=>open(),beforeClose:leaveRoom});
  }
  async function journalLayout(brief){
    if(direct()){const v=await Client.deviceModel('journal-layout',{message:JournalDesign.prompt(brief),consent:true});return JournalDesign.parse(v.text);}
    const r=await api('POST','/companion/journal-layout',{...brief,consent:true});return JournalDesign.validate(r.design);
  }
  return {open,settings,journalLayout};
})();


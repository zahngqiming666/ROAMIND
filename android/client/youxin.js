const YouXin = (() => {
  const api = (method,path,data) => Client.aiRequest(method,path,data??null);
  let conversation='',consent=false,messages=[],draft='',turn='',retry=null,localSearch=null;
  let applyTravel=null,travelRevision=0,diyMode=false,diyScope='',selectedBookId='',includeMoments=false,selectedImages=[];
  let active=null,returnTo=null;
  let roomEpoch=0,disposeRoom=null,consentTask=Promise.resolve();
  const deviceChats=new Map(),roomStates=new Map(),consentStates=new Map();let refreshConsent=null;
  let chatOwner='',historyLoadedOwner='',historyTask=null,historyNotice=null;
  const direct=()=>!Client.profile().preview;
  const visitor=()=>!!window.RoamindAccount&&!RoamindAccount.authenticated;
  const stateKey=()=>String(direct())+':'+(conversation||'new');
  function resetChat(){conversation='';consent=false;messages=[];draft='';retry=null;selectedBookId='';includeMoments=false;selectedImages=[];for(const key of ['true:new','false:new']){roomStates.delete(key);consentStates.delete(key);}}
  function bindOwner(){
    const owner=window.YouyouContext?.currentOwner()||'';
    if(owner!==chatOwner){resetChat();deviceChats.clear();roomStates.clear();consentStates.clear();historyLoadedOwner='';historyTask=null;chatOwner=owner;}
    return owner;
  }
  async function loadDeviceChats(owner=chatOwner){
    if(!owner||owner!==YouyouContext.currentOwner())return;
    if(historyLoadedOwner===owner)return;
    if(historyTask?.owner===owner)return historyTask.work;
    const work=YouyouContext.loadConversations({owner}).then(rows=>{
      if(owner!==chatOwner||owner!==YouyouContext.currentOwner())return;
      for(const row of rows)if(!deviceChats.has(row.id))deviceChats.set(row.id,row);
      historyLoadedOwner=owner;
    }).finally(()=>{if(historyTask?.work===work)historyTask=null;});
    historyTask={owner,work};return work;
  }
  async function persistDevice(){
    if(!direct()||!conversation||!chatOwner)return true;
    const owner=chatOwner,snapshot={id:conversation,messages:messages.map(m=>({...m})),bookId:selectedBookId,includeMoments,updatedAt:Date.now()};
    if(owner!==YouyouContext.currentOwner())return false;
    deviceChats.set(snapshot.id,snapshot);
    try{await loadDeviceChats(owner);const saved=await YouyouContext.saveConversation(snapshot,{owner});if(owner!==chatOwner)return false;deviceChats.set(saved.id,saved);return true;}
    catch(error){if(owner===chatOwner)historyNotice?.('本机对话暂未保存：'+error.message);return false;}
  }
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
  function leaveRoom(){stop(true);roomEpoch++;disposeRoom?.();disposeRoom=null;refreshConsent=null;historyNotice=null;window.YouyouDrafts?.setContext({});}
  window.youXinDelta=(id,chunk)=>{if(active?.id===id&&active.node?.isConnected)active.append(chunk);};
  function open(options={}){
    leaveRoom();
    const owner=bindOwner();if(owner&&conversation)YouyouDrafts.setContext({owner,session:conversation});
    // An external brief is a new request. Attachments and selected sources from
    // an unfinished question must never hitch a ride on an automatic submit.
    const newBrief=!!(options.prefill||options.example||options.localSearch||options.diy===true);
    if(newBrief||options.submit===true||Object.hasOwn(options,'bookId'))selectedImages=[];
    if(newBrief&&!Object.hasOwn(options,'bookId')){selectedBookId='';includeMoments=false;}
    if(Object.hasOwn(options,'apply')){applyTravel=options.apply;travelRevision++;}
    if(Object.hasOwn(options,'diy')){diyMode=options.diy===true;diyScope=diyMode&&['day','full'].includes(options.diyScope)?options.diyScope:'';}
    if(options.localSearch){applyTravel=null;localSearch=options.localSearch;returnTo=null;diyMode=false;diyScope='';selectedBookId='';}
    if(Object.hasOwn(options,'bookId')){selectedBookId=String(options.bookId||'');includeMoments=options.includeMoments===true;}
    if('back' in options){returnTo=options.back;messages=messages.map(m=>({...m,forTravel:false}));}
    if(options.prefill&&options.submit!==true)draft=options.prefill;
    if(options.example&&window.AIJourney){const proposal=AIJourney.example();messages.push({role:'assistant',text:proposal.text,proposal,demo:true,status:'complete'});}
    const epoch=roomEpoch,remembered=roomStates.get(stateKey());
    openSheet(diyMode?'行程 DIY':'和游游聊聊','<section class="client-form yx-room yx-chat">'+
      '<header class="yx-tools"><div class="yx-presence"><span class="yx-portrait" role="img" aria-label="游心 AI 水獭头像"><img src="/art/youxin-avatar.png" width="360" height="360" alt=""></span><div><strong>游游 <em>AI</em></strong><small data-avatar-status aria-live="polite">陪你记住这一程</small><small class="yx-presence-context">'+(diyMode?'行程 DIY 功能免费'+(diyScope==='day'?' · 一天':diyScope==='full'?' · 多日':''):'旅行助手')+'</small></div></div><nav aria-label="对话管理"><button type="button" data-topics aria-controls="yxTopics" aria-expanded="false">话题</button><button type="button" data-history>历史</button><button type="button" data-settings aria-label="模型与记忆设置">设置</button></nav></header>'+
      '<details class="yx-source-selection"><summary data-youyou-source-label>本次参考 · 未选择资料</summary><label>行程或手账<select data-youyou-book aria-label="本次参考的行程或手账"></select></label><label class="yx-source-check"><input type="checkbox" data-youyou-moments>参考这趟行程的片刻</label><small data-youyou-source-note>选中后，仅发送精简摘要和最近最多 8 条本人片刻。</small></details>'+
      '<div class="yx-conversation"><div class="yx-scroll" tabindex="0" aria-label="聊天记录"><div class="yx-thread" role="log" aria-label="与游心的对话" aria-live="polite" aria-relevant="additions"></div><section class="yx-topics" id="yxTopics" aria-label="聊点什么"><div class="yx-seeds yx-primary-topics"></div><details class="yx-more-topics"><summary>更多话题'+(Client.demo?' / 离线示例':'')+'</summary><div class="yx-seeds yx-extra-topics"></div><div class="yx-stories"></div></details></section></div><button type="button" class="yx-latest" hidden>回到最新</button></div>'+
      '<form class="yx-composer"><div class="yx-image-tray" data-youyou-image-tray hidden></div><div class="yx-voice-feedback" hidden aria-live="polite"><div><strong data-voice-title></strong><span data-voice-time aria-hidden="true"></span><small data-voice-hint></small></div><button type="button" data-voice-cancel>取消</button></div><div class="yx-compose-line"><button type="button" class="yx-voice-toggle" aria-label="切换到语音输入" aria-pressed="false"><span class="yx-voice-toggle-icon" aria-hidden="true"></span></button><label class="yx-input-label"><span class="yx-sr">消息</span><textarea rows="1" maxlength="2000" placeholder="输入消息" enterkeyhint="enter"></textarea></label><button type="button" class="yx-hold-to-talk" hidden aria-label="按住说话，松开转文字，上滑取消。键盘可按住空格或回车；读屏可点按开始，再点按结束。"><strong>按住说话</strong><small>松开转文字 · 上滑取消</small></button><button class="yx-send" type="submit" disabled>发送</button><button class="yx-stop" data-stop type="button" hidden>停止</button></div><small class="yx-voice-privacy" hidden>只用手机端侧识别；文字先回填草稿，确认后再发送。</small><div class="yx-compose-meta"><button type="button" class="yx-image-button" data-youyou-add-image aria-label="添加图片，最多四张">图片</button><input type="file" data-youyou-images accept="image/jpeg,image/png,image/webp" multiple hidden><label class="yx-check"><input name="consent" type="checkbox">允许模型处理本次提问</label><small class="yx-status" role="status" data-tone="info" data-feedback-size="compact"></small></div></form></section>',h=>{
      const room=h.querySelector('.yx-chat'),scroll=h.querySelector('.yx-scroll'),thread=h.querySelector('.yx-thread'),topics=h.querySelector('.yx-topics'),seeds=h.querySelector('.yx-primary-topics'),more=h.querySelector('.yx-more-topics'),extras=h.querySelector('.yx-extra-topics'),stories=h.querySelector('.yx-stories');
      const f=h.querySelector('form'),input=f.querySelector('textarea'),send=f.querySelector('[type=submit]'),halt=f.querySelector('[data-stop]'),status=h.querySelector('.yx-status'),latest=h.querySelector('.yx-latest'),topicToggle=h.querySelector('[data-topics]');
      h.querySelector('.yx-tools nav').prepend(latest);latest.hidden=false;latest.textContent='最新';latest.setAttribute('aria-label','回到最新');
      let busy=false,imageBusy=false,imageController=null,imageRevision=0,consentBusy=consentStates.get(stateKey())?.pending===true,following=remembered?.following??true,frame=0,topicFrame=0,topicReturn=null,statusRevision=0,lastScrollTop=0,heldInputHeight=0,voice=null;
      const alive=()=>epoch===roomEpoch&&room.isConnected&&owner===YouyouContext.currentOwner();
      const cardViews=new Map(),sourceSelect=h.querySelector('[data-youyou-book]'),momentToggle=h.querySelector('[data-youyou-moments]'),sourceLabel=h.querySelector('[data-youyou-source-label]'),sourceNote=h.querySelector('[data-youyou-source-note]'),imageInput=h.querySelector('[data-youyou-images]'),imageButton=h.querySelector('[data-youyou-add-image]'),imageTray=h.querySelector('[data-youyou-image-tray]');
      const portrait=typeof YouXinAvatar==='undefined'?null:YouXinAvatar.mount(h.querySelector('.yx-portrait'),{status:h.querySelector('[data-avatar-status]'),alive});
      const inputFocus=()=>{const focused=document.activeElement===input;portrait?.input(focused&&voice?.mode!=='voice');if(focused)h.querySelector('.yx-source-selection').open=false;};
      input.addEventListener('focus',inputFocus);input.addEventListener('blur',inputFocus);
      const nearBottom=()=>scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<64;
      const notice=(text,tone='info')=>{feedback(status,text,tone);statusRevision++;};
      historyNotice=text=>{if(alive())notice(text,'warning');};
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
      disposeRoom=()=>{remember();imageRevision++;imageController?.abort();for(const card of cardViews.values())card.dispose?.();cardViews.clear();portrait?.dispose();voice?.dispose();input.removeEventListener('focus',inputFocus);input.removeEventListener('blur',inputFocus);resize?.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(topicFrame);};
      function fitInput(){input.style.height='auto';input.style.height=Math.max(heldInputHeight,input.value?Math.min(input.scrollHeight,120):48,48)+'px';}
      function syncInput(){
        send.disabled=busy||imageBusy||consentBusy||voice?.busy||(!input.value.trim()&&!selectedImages.length);imageButton.disabled=busy||imageBusy||selectedImages.length>=4;imageInput.disabled=busy||imageBusy;sourceSelect.disabled=busy;momentToggle.disabled=busy||!selectedBookId;send.hidden=busy||voice?.mode==='voice';halt.hidden=!busy;
        send.textContent=visitor()?'登录':retry?.message===input.value.trim()?'重试':'发送';send.setAttribute('aria-label',visitor()?'登录后保留输入，由你确认发送':send.textContent);
        input.placeholder=visitor()?'先写下来，登录后再确认发送…':busy?'输入消息…':diyMode?'目的地、天数和想做的事…':'输入消息';
        f.elements.consent.disabled=busy||consentBusy;
        f.elements.consent.closest('label').hidden=visitor();
        thread.setAttribute('aria-busy',String(busy));room.dataset.busy=String(busy);status.classList.toggle('ui-busy',busy||consentBusy);
        thread.querySelectorAll('[data-retry-turn]').forEach(b=>{b.disabled=busy||consentBusy;b.textContent=b.dataset.retryTurn===messages.at(-1)?.turnId?'重新回答':'重新提问';});
        thread.querySelectorAll('[data-service-accept],[data-service-decline]').forEach(b=>{b.disabled=busy||consentBusy;});
      }
      function applyConsentState(show=false){
        const state=consentStates.get(stateKey());if(!state)return;
        consent=state.intent===false?false:state.confirmed===true;consentBusy=state.pending===true;
        f.elements.consent.checked=state.pending?state.intent:consent;syncInput();remember();
        if(state.pending)notice(state.intent?'正在保存授权…':'正在关闭本次模型授权…','progress');
        else if(state.error)notice(state.error,'error');
        else if(show)notice(consent?'已允许模型处理本次提问。':'已关闭模型授权。',consent?'success':'neutral');
      }
      refreshConsent={key:stateKey(),apply:()=>{if(alive())applyConsentState(true);}};
      function sourceSummary(){
        sourceSelect.value=selectedBookId;momentToggle.checked=includeMoments;
        const book=selectedBookId?JourneyBooks.get(selectedBookId):null;
        sourceLabel.textContent='本次参考 · '+(book?.title|| (selectedBookId?'请重新选择资料':'未选择资料'));
        try{
          const scope=YouyouContext.selection({owner,bookId:selectedBookId,includeMoments,explicitSelection:!!selectedBookId});
          sourceNote.textContent=selectedBookId?'发送精简摘要'+(includeMoments?'与 '+scope.momentIds.length+' 条本人片刻'+(scope.truncated?'（最近 8 条）':''):'')+'；修改和保存仍需你确认。':'可直接聊天或规划新行程；修改旧行程前请先选择。';
        }catch(error){sourceNote.textContent=error.message;}
        momentToggle.disabled=busy||!selectedBookId;
      }
      sourceSelect.add(new Option('不参考本机资料',''));
      for(const book of JourneyBooks.list().filter(b=>!b.fieldSample))sourceSelect.add(new Option((book.kind==='plan'?'行程 · ':'手账 · ')+book.title,book.id));
      if(selectedBookId&&![...sourceSelect.options].some(o=>o.value===selectedBookId)){const unavailable=new Option('所选资料不可用，请重新选择',selectedBookId);unavailable.disabled=true;sourceSelect.add(unavailable);}
      sourceSelect.onchange=()=>{selectedBookId=sourceSelect.value;includeMoments=false;sourceSummary();persistDevice();};
      momentToggle.onchange=()=>{includeMoments=momentToggle.checked;sourceSummary();persistDevice();};
      sourceSummary();
      function paintImages(){
        imageTray.replaceChildren();imageTray.hidden=!selectedImages.length;f.classList.toggle('yx-has-images',selectedImages.length>0);
        selectedImages.forEach((item,index)=>{
          const figure=document.createElement('figure'),img=document.createElement('img'),remove=button('移除',()=>{if(busy)return;selectedImages=selectedImages.filter(value=>value.id!==item.id);paintImages();syncInput();});
          img.src=item.dataUrl;img.alt=item.name||'本次选择的图片 '+(index+1);remove.setAttribute('aria-label','移除图片 '+(index+1));remove.disabled=busy;figure.append(img,remove);imageTray.append(figure);
        });
      }
      imageButton.onclick=()=>{if(!busy&&!imageBusy)imageInput.click();};
      imageInput.onchange=async()=>{
        const files=[...imageInput.files];imageInput.value='';if(!files.length||busy||imageBusy)return;
        if(files.length+selectedImages.length>4){notice('每次最多选择 4 张图片。','warning');return;}
        const revision=++imageRevision;imageController=new AbortController();imageBusy=true;syncInput();notice('正在整理选中的图片…','progress');
        try{
          const additions=await YouyouImages.prepare(files,{signal:imageController.signal});
          if(!alive()||revision!==imageRevision)return;
          if([...selectedImages,...additions].reduce((n,item)=>n+item.bytes,0)>6*1024*1024)throw Error('图片合计超过 6 MB，请减少图片后重试。');
          selectedImages.push(...additions);paintImages();notice('图片仅用于本次提问，发送前可以移除。','neutral');
        }catch(error){if(alive()&&revision===imageRevision&&error.name!=='AbortError')notice(error.message,'warning');}
        finally{if(revision===imageRevision){imageBusy=false;imageController=null;if(alive())syncInput();}}
      };
      paintImages();
      const structured=m=>m.protocol==='youyou-v1'||!!(m.payload||m.draftRecord||m.draftError);
      function requestEvidence(m){
        const at=messages.indexOf(m),prior=messages.slice(0,Math.max(0,at));
        const user=prior.findLast(row=>row.role==='user'&&row.turnId===m.turnId),index=user?prior.indexOf(user):prior.length;
        return YouyouRequest.evidence(prior.slice(0,index),user?.text||m.prompt||'');
      }
      function messageRow(m,pending=false){
        thread.querySelector('.yx-empty')?.remove();
        m.id??=crypto.randomUUID();const row=document.createElement('article');row.className='yx-message yx-message--'+(m.role==='user'?'user':'assistant');row.dataset.messageId=m.id;
        row.setAttribute('aria-label',m.role==='user'?'你说':'游游的回复');
        if(m.role!=='user'){
          const avatar=document.createElement('img');avatar.className='yx-avatar';avatar.src='/art/youxin-avatar.png';avatar.alt='';avatar.width=32;avatar.height=32;avatar.decoding='async';row.append(avatar);
        }
        const body=document.createElement('div');body.className='yx-message-body';
        const name=document.createElement('span');name.className='yx-speaker';name.textContent=m.role==='user'?'你':'游游';body.append(name);
        const node=document.createElement(m.role==='user'?'p':'div');node.className=m.role==='user'?'yx-user':'yx-answer';node.textContent=pending?'正在思考…':m.role==='user'||structured(m)?m.text:window.AIJourney?AIJourney.visible(m.raw||m.text,m.partial===true):m.text;body.append(node);
        if(pending)node.classList.add('yx-thinking');row.append(body);thread.append(row);return {row,body,node};
      }
      function viewFor(m){const row=thread.querySelector('[data-message-id="'+m.id+'"]');return row?{row,body:row.querySelector('.yx-message-body'),node:row.querySelector('.yx-answer,.yx-user')}:messageRow(m);}
      function cleanActions(view){const id=view.row.dataset.messageId;cardViews.get(id)?.dispose?.();cardViews.delete(id);for(const n of view.body.querySelectorAll(':scope>.aj-proposal,:scope>.yx-structured,:scope>.yx-links,:scope>.yx-message-note'))n.remove();}
      function revealProposal(view){
        const region=view.body.querySelector('.yx-structured,.aj-proposal:not([hidden])');if(!following||!region?.childElementCount)return false;
        cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{frame=0;if(!alive())return;const box=region.getBoundingClientRect(),area=scroll.getBoundingClientRect();scroll.scrollTop+=box.top-area.top-12;lastScrollTop=scroll.scrollTop;following=nearBottom();latest.textContent='最新';latest.setAttribute('aria-label','回到最新');latest.hidden=false;remember();});return true;
      }
      function suggest(text){
        voice?.edit();heldInputHeight=0;input.value=input.value.trim()&&input.value.trim()!==text?input.value.trimEnd()+'\n'+text:text;draft=input.value;fitInput();syncInput();showTopics(false);remember();input.focus({preventScroll:true});notice('已填入输入框，可编辑后发送。');
      }
      function finishMessage(view,m){
        cleanActions(view);view.node.classList.remove('yx-thinking');view.node.hidden=false;
        if(m.role==='user'){view.node.textContent=m.text||'';if(m.imageCount)line(view.body,'本次附 '+m.imageCount+' 张图片 · 图片不保存到对话历史','yx-message-note');return;}
        const modern=structured(m),visible=modern?m.text:window.AIJourney?AIJourney.visible(m.raw||m.text,m.partial===true):m.text;
        paintAnswer(view.node,visible);view.node.hidden=!visible;
        if(!m.partial&&!visible&&!m.proposal&&!m.draftRecord&&!m.payload?.card_slots?.length&&!m.draftError&&!window.AIJourneyModel?.hasProtocol(m.raw||m.text))line(view.body,'未收到回复，请重试。','yx-message-note','warning');
        if(!m.partial&&modern){
          const region=document.createElement('section');region.className='yx-structured';view.body.append(region);
          const card=YouyouCards.mount(region,m,{alive,owner,requestText:()=>requestEvidence(m),changed:()=>{if(following)follow();},notice,persist:async()=>{if(!await persistDevice())throw Error('对话状态暂未保存，请保持当前页面后重试。');},openTarget:async receipt=>{
            if(!alive()||!receipt?.targetId)return;const book=JourneyBooks.get(receipt.targetId);if(!book){notice('这本资料已不在本机。','warning');return;}leaveRoom();await closeSheet('navigate');if(book.kind==='plan')enterPlan(book.id);else enterBook(book.id);
          }});cardViews.set(m.id,card);
        }else if(!m.partial&&window.AIJourney)AIJourney.decorate(view.body,m,{alive,exit:leaveRoom,back:()=>open(),reply:suggest,request:requestService,changed:()=>{if(following)follow();}});
        if(m.demo&&!m.proposal)line(view.body,'离线示例，仅供参考。','yx-message-note','neutral');
        if(m.partial)line(view.body,m.status==='stopped'?(visible?'已停止，部分回复已保留。':'已停止，可以修改问题后再试。'):visible?'连接中断，以上是已收到的部分。':'未收到回复，请重试。','yx-message-note',m.status==='stopped'?'neutral':'error');
        const actions=document.createElement('div');actions.className='yx-links';
        if(!modern&&applyTravel&&m.forTravel===travelRevision&&!m.partial&&visible)actions.append(button('采用到 DIY 草稿',()=>{const apply=applyTravel;applyTravel=null;returnTo=null;leaveRoom();apply(visible);}));
        if(m.partial&&m.prompt){const again=button('重新回答',()=>m.turnId===messages.at(-1)?.turnId?requestTurn(m.prompt,{again:m.turnId,keepDraft:true}):suggest(m.prompt));again.dataset.retryTurn=m.turnId;actions.append(again);}
        if(visible)actions.append(button('复制',async()=>{try{const text=!modern&&window.AIJourney?.copyText?AIJourney.copyText(m):m.text;if(Client.copyText)await Client.copyText(text);else await navigator.clipboard.writeText(text);notice('已复制回复。','success');}catch{notice('长按回复文字即可复制。');}}));
        for(const source of m.sources||[])if(source.type==='moment')actions.append(button('打开原始片刻',async()=>{
          try{const r=await api('GET','/moments/'+encodeURIComponent(source.id));if(!alive())return;const rec=r.item||r;leaveRoom();openSheet('原始片刻','<article class="client-form"></article>',p=>{const a=p.querySelector('article');line(a,[rec.local_date,rec.place?.name].filter(Boolean).join(' · '));line(a,rec.text||'这是一条媒体片刻');},{back:()=>open()});}
          catch(e){if(alive())notice(e.message,'error');}
        }));
        view.body.append(actions);
      }
      if(!messages.length)line(thread,'输入目的地、日期或想找的片刻。','yx-empty');
      messages.forEach(m=>finishMessage(messageRow(m),m));
      for(const [label,prompt]of [['整理记录','帮我整理今天的旅行记录。'],['规划行程','帮我规划一段行程。'],['做成手账','帮我把这段行程做成手账。']])seeds.append(button(label,()=>suggest(prompt)));
      const journal=button('用行程做手账',chooseJournal);journal.dataset.journalStart='';
      extras.append(button('查看过往行程',()=>suggest('参考我以前的行程，推荐下一次出发')),journal);
      if(window.AIJourney)extras.append(button('设置行程偏好',()=>{leaveRoom();AIJourney.openDIY({back:()=>open()});}));
      if(localSearch)extras.append(button('查找本机片刻',()=>{leaveRoom();localSearch();}));
      if(Client.demo){
        line(stories,'离线旅行故事','yx-origin','warning');
        for(const story of YouXinData.stories)stories.append(button(story.title,()=>showStory(story)));
        if(window.AIJourney)stories.append(button('查看行程示例',()=>{showTopics(false,{restore:false});const proposal=AIJourney.example(),m={role:'assistant',text:proposal.text,proposal,demo:true,status:'complete'},view=messageRow(m);messages.push(m);following=true;finishMessage(view,m);notice('这是离线示例。保存后可在行程草稿中编辑。','warning');if(!revealProposal(view))follow(true);}));
      }
      topics.hidden=messages.length>0||!!draft;topicToggle.setAttribute('aria-expanded',String(!topics.hidden));
      topicToggle.onclick=()=>showTopics(topics.hidden);
      input.value=draft;fitInput();f.elements.consent.checked=consent;
      input.oninput=()=>{inputFocus();heldInputHeight=0;draft=input.value;fitInput();syncInput();remember();};
      if(typeof YouXinVoice!=='undefined')voice=YouXinVoice.attach({root:f,request:(...args)=>Client.speech(...args),alive,getDraft:()=>input.value,setDraft:value=>{heldInputHeight=0;input.value=value;draft=value;fitInput();syncInput();remember();},notice,changed:({phase,mode})=>{portrait?.voice(phase);portrait?.input(mode==='text'&&document.activeElement===input);fitInput();syncInput();remember();},initialMode:remembered?.inputMode});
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
      h.querySelector('[data-history]').onclick=()=>{if(!visitor())localHistory();else{leaveRoom();Client.account();}};
      notice(!visitor()&&!direct()&&!Client.signed?'登录后可继续对话。':'',!Client.signed?'warning':'info');
      applyConsentState();
      if(direct()&&!visitor()){
        const initial=statusRevision;Client.deviceModel('settings').then(value=>{if(!alive())return;window.AIJourney?.setMemoryConsent(value.memory_consent);if(!value.has_key){h.querySelector('[data-settings]').textContent='连接';if(statusRevision===initial&&!busy)notice('先连接模型，或读一段离线旅行故事。','warning');}}).catch(()=>{});
      }
      syncInput();
      if(remembered&&!options.prefill&&!options.example&&!remembered.following){following=false;requestAnimationFrame(()=>{if(alive()){scroll.scrollTop=remembered.top;lastScrollTop=scroll.scrollTop;latest.hidden=false;}});}
      else if(messages.length)follow(true);
      async function requestTurn(message,{again=null,keepDraft=false}={}){
        if(busy||imageBusy||consentBusy||voice?.busy||voice?.mode==='voice')return;
        message=String(message||'').trim();if(!message&&selectedImages.length)message='帮我看看这些图片，提取适合记进手账的旅行信息。';if(!message)return;
        if(visitor()){draft=input.value;remember();window.requireSignedIn(()=>open({prefill:draft}),{v:1,action:'ai-chat',draft});return;}
        if(!direct()){leaveRoom();Client.account();return;}
        if(!consent){notice('请先勾选允许模型处理本次提问。','pending');f.elements.consent.focus();return;}
        if(!again&&retry?.message===message&&retry.conversation===conversation)again=retry.turnId;
        const prior=again?messages.find(m=>m.role==='assistant'&&m.turnId===again):null;
        if(prior?.hadImages&&!selectedImages.length){notice('这轮原来带有图片，请重新选择图片后再试。','warning');imageButton.focus();return;}
        const turnId=prior?.turnId||crypto.randomUUID(),before=messages.filter(m=>m.turnId!==turnId).map(m=>({...m}));
        const attached=selectedImages.slice(),session=conversation||'device-'+crypto.randomUUID();
        const requestMessage=diyScope&&message.length<=1900?('本次选择'+(diyScope==='day'?'安排一天':'安排整段旅行')+'；如这条需求另有时长，以需求为准。\n'+message):message;
        const requestId=turn=crypto.randomUUID(),current=()=>alive()&&turn===requestId;
        const preserveDraft=keepDraft&&input.value.trim()!==message,oldText=prior?.text||'';
        let user=null,assistant=null,out=null,received='',stream=YouyouProtocol.createStream();
        busy=true;syncInput();portrait?.begin(requestId);notice('正在准备本次提问…','progress');
        function interrupted(state,error,silent=false){
          portrait?.cancel(requestId);
          if(assistant){
            const parsed=stream.finish({cancelled:true});
            Object.assign(assistant,{protocol:'youyou-v1',text:parsed.text||oldText,status:state,partial:true,error,draftRecord:null,payload:null,draftError:''});
            delete assistant.raw;Object.assign(user,{status:state,partial:true});retry={message,conversation,error,turnId};persistDevice();
          }
          if(!alive())return;
          if(out)finishMessage(out,assistant);busy=false;heldInputHeight=0;
          if(assistant&&!input.value.trim()&&!preserveDraft&&!voice?.busy){input.value=message;draft=message;}
          fitInput();syncInput();paintImages();remember();
          if(!silent)notice(state==='stopped'?'已停止，已收到的文字留在对话里。':error+(assistant?.text?.trim()?'。部分回答已保留，可以重新提问。':''),state==='stopped'?'neutral':'error');
        }
        active={id:requestId,node:null,append:chunk=>{
          if(!current()||!out)return;received+=chunk;const visible=stream.push(chunk);portrait?.chunk(requestId,!!visible.trim());out.node.classList.toggle('yx-thinking',!visible);paintAnswer(out.node,visible||'正在思考…');follow();
        },cancel:silent=>interrupted('stopped','已停止',silent)};
        try{
          await consentTask.catch(()=>{});if(!current())return;
          const prepared=await YouyouRequest.prepare({message:requestMessage,images:attached.map(v=>v.dataUrl),messages:before,session,turnId,bookId:selectedBookId,includeMoments,explicitSelection:!!selectedBookId,consent:true});
          if(!current())return;
          const oldKey=stateKey(),permission=consentStates.get(oldKey);conversation=session;
          if(permission&&!consentStates.has(stateKey())){consentStates.set(stateKey(),{...permission});if(oldKey.endsWith(':new'))consentStates.delete(oldKey);}if(refreshConsent)refreshConsent.key=stateKey();
          user=prior?messages.find(m=>m.role==='user'&&m.turnId===turnId):null;
          if(!user){user={role:'user',text:message,turnId};messages.push(user);}
          assistant=prior||{role:'assistant',text:'',turnId};if(!prior)messages.push(assistant);
          Object.assign(user,{status:'pending',partial:true,contextual:prepared.contextual,imageCount:attached.length});
          Object.assign(assistant,{protocol:'youyou-v1',status:'streaming',partial:true,prompt:message,hadImages:attached.length>0,draftRecord:null,payload:null,draftError:''});delete assistant.raw;delete assistant.proposal;
          finishMessage(viewFor(user),user);out=viewFor(assistant);cleanActions(out);out.node.hidden=false;active.node=out.node;
          paintAnswer(out.node,oldText||'正在思考…');out.node.classList.toggle('yx-thinking',!oldText);showTopics(false,{restore:false});
          heldInputHeight=!preserveDraft?Math.max(48,Math.min(120,input.getBoundingClientRect().height||48)):0;
          if(!preserveDraft){input.value='';draft='';}selectedImages=[];paintImages();fitInput();syncInput();remember();
          notice(prepared.body.conversation_context.active_plan_incomplete?'行程较长，本次只作参考，不会覆盖原行程。':'正在思考…',prepared.body.conversation_context.active_plan_incomplete?'warning':'progress');follow(true);
          const result=await aiRouter.generate(prepared.body,requestId);if(!current())return;
          if(!received&&typeof result.text==='string'){received=result.text;stream.push(received);}
          if(result.finish_reason&&result.finish_reason!=='stop')throw Error('这次答复没有完整生成，请缩小范围后再试');
          const parsed=stream.finish(),reply=await YouyouRequest.complete(parsed,prepared,result);if(!current())return;
          if(!reply.text.trim()&&!reply.draftRecord&&!reply.payload?.card_slots?.length&&!reply.draftError)throw Error('未收到回复');
          Object.assign(user,{status:'complete',partial:false});Object.assign(assistant,reply,{status:'complete',partial:false,error:''});
          finishMessage(out,assistant);const saved=await persistDevice();if(!current())return;
          retry=null;heldInputHeight=0;fitInput();if(!revealProposal(out))follow();remember();
          if(saved)notice(reply.draftError?'回复已保留，请核对下方提示。':reply.draftRecord?'草稿已准备好，确认后才会保存。':'游游已回复'+(reply.contextual?' · 已参考本次选择的资料':''),reply.draftError?'warning':'success');
          portrait?.complete(requestId,{insight:!!(reply.draftRecord||reply.payload?.card_slots?.length)});
        }catch(error){
          if(current()){
            if(assistant)interrupted('failed',error.message);else{portrait?.cancel(requestId);notice(error.message,'warning');if(error.openSettings||['NO_KEY','QWEN_REQUIRED'].includes(error.code)){h.querySelector('[data-settings]').textContent='配置 Key';h.querySelector('[data-settings]').focus();}}
          }
        }finally{if(current()){active=null;busy=false;heldInputHeight=0;fitInput();syncInput();paintImages();remember();}}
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
    openSheet('选择行程','<section class="client-form yx-room"><div class="yx-seeds"></div></section>',h=>{
      const host=h.querySelector('.yx-seeds'),books=JourneyBooks.list();
      for(const b of books.filter(book=>!book.fieldSample)){const entry=button(b.title,()=>open({bookId:b.id,includeMoments:true,prefill:'请根据这趟行程和我选中的片刻，整理成 2–4 页手账草稿。保留原始记录，先让我核对。'}));entry.dataset.designBook=b.id;host.append(entry);}
      if(!host.childElementCount)line(host,'先在「回忆 → 行程」建一趟行程，就能用它做手账。');
    },{back:()=>open()});
  }
  function showStory(story){
    leaveRoom();
    openSheet(story.title,'<article class="client-form yx-room"></article>',h=>{const a=h.querySelector('article');line(a,'离线故事','yx-origin','warning');line(a,story.route);line(a,story.story,'yx-answer');line(a,story.advice);a.append(button('带着这段行程提问',()=>open({prefill:story.question})));},{back:()=>open()});
  }
  function settings(back=()=>open()){
    if(visitor())return window.requireSignedIn(()=>settings(back),{v:1,action:'model-settings'});
    leaveRoom();YouyouSettings.open({back:()=>{leaveRoom();back();}});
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
    leaveRoom();const epoch=roomEpoch,owner=bindOwner();
    openSheet('本机对话','<section class="client-form yx-history yx-history--local"><div class="yx-history-search"><input type="search" aria-label="搜索本机对话" placeholder="搜索本机对话"></div><div class="yx-history-actions"><span data-history-count></span><button type="button" data-new-chat data-youyou-new>新对话</button></div><p data-youyou-history-status role="status"></p><div data-history data-rows></div></section>',h=>{
      const list=h.querySelector('[data-history]'),search=h.querySelector('input'),count=h.querySelector('[data-history-count]'),status=h.querySelector('[data-youyou-history-status]');
      const alive=()=>epoch===roomEpoch&&list.isConnected&&owner===YouyouContext.currentOwner();
      const removing=new Set();
      h.querySelector('[data-new-chat]').onclick=()=>{resetChat();draft='';open();};
      const render=()=>{
        if(!alive())return;list.replaceChildren();let matches=0;const query=search.value.trim().toLocaleLowerCase();
        const rows=Array.from(deviceChats.values()).sort((a,b)=>(b.updatedAt||0)-(a.updatedAt||0));
        for(const chat of rows){
          const id=chat.id,items=chat.messages||[];if(query&&!items.some(m=>String(m.text||'').toLocaleLowerCase().includes(query)))continue;
          const row=document.createElement('div');row.dataset.historyItem='';row.setAttribute('aria-current',String(id===conversation));
          const title=chat.title||items.find(m=>m.role==='user')?.text||'和游游聊聊',entry=button('',()=>{
            if(!alive())return;conversation=id;messages=items.map(m=>({...m}));selectedBookId=chat.bookId||'';includeMoments=chat.includeMoments===true;selectedImages=[];
            const state=roomStates.get(stateKey());draft=state?.draft||'';consent=state?.consent===true;retry=null;open();
          });entry.dataset.youyouConversation=id;
          historyLabel(entry,title,(id===conversation?'当前对话 · ':'')+items.length+' 条消息'+(chat.truncated?' · 保留近期记录':''));
          const remove=button('删除',async()=>{
            if(!alive()||removing.has(id))return;removing.add(id);remove.disabled=true;
            try{await YouyouContext.deleteConversation(id,{owner});if(!alive())return;deviceChats.delete(id);roomStates.delete('true:'+id);consentStates.delete('true:'+id);if(conversation===id)resetChat();feedback(status,'已删除这段本机对话。','neutral');render();}
            catch(error){if(alive())feedback(status,error.message,'error');}
            finally{removing.delete(id);if(alive())remove.disabled=false;}
          });remove.className='yx-history-remove';remove.setAttribute('aria-label','删除对话：'+title.slice(0,32));
          row.append(entry,remove);list.append(row);matches++;
        }
        count.textContent=query?matches+' 条结果':deviceChats.size+' 段对话';
        if(!matches)line(list,query?'没有找到，换个词试试。':'还没有对话，和游游聊聊吧。','yx-history-empty');
      };
      search.oninput=render;render();feedback(status,'正在读取本机对话…','progress');
      loadDeviceChats(owner).then(()=>{if(alive()){feedback(status,'对话仅保存在这台设备。','neutral');render();}}).catch(error=>{if(alive())feedback(status,error.message,'error');});
    },historyOptions(epoch));
  }
  async function journalLayout(brief){
    if(direct()){const v=await Client.deviceModel('journal-layout',{message:JournalDesign.prompt(brief),task:'journal_digest',background:false,consent:true});return JournalDesign.parse(v.text);}
    const r=await api('POST','/companion/journal-layout',{...brief,consent:true});return JournalDesign.validate(r.design);
  }
  return {open,settings,chooseJournal,journalLayout};
})();


const YouXin = (() => {
  const modelNames = {qwen:'qwen-plus',deepseek:'deepseek-flash'};
  const api = (method,path,data) => Client.aiRequest(method,path,data??null);
  let conversation='',consent=false,messages=[],draft='',turn='',retry=null,localSearch=null;
  let applyTravel=null,travelRevision=0;
  let greeting=YouXinData.welcome(),active=null,localMode=null,returnTo=null;
  const deviceChats=new Map();
  const direct=()=>Client.demo&&(localMode??!Client.signed);
  function resetChat(){conversation='';consent=false;messages=[];retry=null;greeting=YouXinData.welcome();}
  function selectMode(on,back){if(direct()!==on){stop();resetChat();}localMode=on;settings(back);}
  const fields = host => host.querySelector('form').elements;
  const button = (label,action) => {const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;return b;};
  function line(host,text,kind){const p=document.createElement('p');p.className=kind||'';p.textContent=text;host.append(p);return p;}
  function stop(){if(active){Client.stopAI();active=null;}}
  window.youXinDelta=(id,chunk)=>{if(active?.id===id&&active.node.isConnected)active.node.textContent+=chunk;};
  function open(options={}){
    stop();if(Object.hasOwn(options,"apply")){applyTravel=options.apply;travelRevision++;}if(options.localSearch){applyTravel=null;localSearch=options.localSearch;returnTo=null;}if('back' in options){returnTo=options.back;messages=messages.map(m=>({...m,forTravel:false}));}if(options.prefill)draft=options.prefill;
    openSheet('游心','<section class="client-form yx-room"><header class="yx-tools"><button data-history>历史</button><button data-settings>模型与记忆</button></header><div class="yx-thread" aria-live="polite"></div><div class="yx-seeds"></div><form><label>你的下一程<textarea maxlength="1800" required placeholder="想去哪里，或想找回哪一程？"></textarea></label><label class="yx-check"><input name="consent" type="checkbox">允许模型处理本次提问</label><button type="submit">发送</button><button data-stop type="button" hidden>停止生成</button></form><small role="status"></small></section>',h=>{
      const thread=h.querySelector('.yx-thread'),seeds=h.querySelector('.yx-seeds'),f=h.querySelector('form'),input=f.querySelector('textarea'),send=f.querySelector('[type=submit]'),halt=f.querySelector('[data-stop]'),status=h.querySelector('[role=status]');
      line(thread,greeting,'yx-welcome');
      function showMessage(m){
        const node=line(thread,m.text,m.role==='user'?'yx-user':'yx-answer');
        if(m.role==='assistant'){
          const actions=document.createElement('div');actions.className='yx-links';
          if(applyTravel&&m.forTravel===travelRevision)actions.append(button('采用到定制草稿',()=>{const apply=applyTravel;applyTravel=null;returnTo=null;apply(m.text);}));
          actions.append(button('复制',async()=>{try{await navigator.clipboard.writeText(m.text);status.textContent='已复制';}catch{status.textContent='长按回复文字即可复制';}}));
          for(const source of m.sources||[])if(source.type==='moment')actions.append(button('打开原始片刻',async()=>{try{const r=await api('GET','/moments/'+encodeURIComponent(source.id));const rec=r.item||r;openSheet('原始片刻','<article class="client-form"></article>',p=>{const a=p.querySelector('article');line(a,[rec.local_date,rec.place?.name].filter(Boolean).join(' · '));line(a,rec.text||'这是一条媒体片刻');},{back:()=>open()});}catch(e){status.textContent=e.message;}}));
          node.after(actions);
        }
      }
      messages.forEach(showMessage);
      const journal=button('按行程做手账',chooseJournal);journal.dataset.journalStart='';seeds.append(journal);
      if(!messages.length && Client.demo)for(const story of YouXinData.stories)seeds.append(button(story.title,()=>showStory(story)));
      if(!messages.length)seeds.append(button('参考我以前的行程，推荐下一次出发',()=>{input.value='参考我以前的行程，推荐下一次出发';input.focus();draft=input.value;}));
      if(localSearch)seeds.append(button('查找本机片刻',localSearch));
      input.value=draft;input.oninput=()=>{draft=input.value;};f.elements.consent.checked=consent;
      f.elements.consent.onchange=async()=>{const old=consent,now=f.elements.consent.checked;
        try{if(conversation&&!direct())await api('PATCH','/ai/conversations/'+conversation+'/consent',{model_consent:now});consent=now;}
        catch(e){consent=old;f.elements.consent.checked=old;status.textContent=e.message;}};
      h.querySelector('[data-settings]').onclick=()=>direct()||Client.signed?settings():Client.account();
      h.querySelector('[data-history]').onclick=()=>direct()?localHistory():Client.signed?history():Client.account();
      status.textContent=direct()?'本机直连 · 在「模型与记忆」粘贴个人密钥即可开始；预置故事始终可读。':!Client.signed?'请先连接个人账号。':'账号模式 · 游心旅行伙伴';
      f.onsubmit=async event=>{
        event.preventDefault();if(send.disabled)return;const message=input.value.trim();if(!message)return;if(JournalDesign.asksForJournal(message)){chooseJournal();return;}
        if(!direct()&&!Client.signed){Client.account();return;}
        if(direct()&&!consent){status.textContent='勾选允许模型处理本次提问后，再点发送。';return;}
        send.disabled=true;f.elements.consent.disabled=true;input.readOnly=true;draft=message;
        const op=retry?.message===message&&retry.conversation===conversation?retry.key:crypto.randomUUID();
        const requestId=turn=op;let out,up;halt.dataset.stopped='';
        try{
          if(!conversation&&direct())conversation='device-'+crypto.randomUUID();
          if(!conversation){const r=await api('POST','/ai/conversations',{model_consent:consent});conversation=r.item.id;}
          if(!input.isConnected||turn!==requestId)return;
          retry={key:op,message,conversation};up=line(thread,message,'yx-user');out=line(thread,'','yx-answer');
          const lookup=/帮我找|找回|我以前录|找上次|退款|订单状态/.test(message);
          const stream=consent&&(!lookup||direct());
          let m;
          if(stream){
            active={id:op,node:out};halt.hidden=false;status.textContent='正在连接已授权的模型…';
            const wantsAdvice=/推荐|怎么安排|如何安排|交通衔接|交通方式|下一程|规划|换乘/.test(message);
            const destinations=direct()&&wantsAdvice?[...new Set(JourneyBooks.list().filter(b=>!['dianxi','snow','shaxi'].includes(b.id)).flatMap(b=>b.destinations||[]))].sort((a,b)=>Number(message.includes(b))-Number(message.includes(a))).slice(0,3):[];
            const result=direct()?await Client.deviceModel('generate',{message,consent,history:messages.filter(m=>!m.contextual).slice(-6),destinations},op):await Client.aiStream({conversation_id:conversation,message},op);
            if(!active||!out.isConnected||turn!==requestId)return;
            const name=result.provider==='deepseek'?'DeepSeek':result.provider==='qwen'?'通义千问':'游心';
            status.textContent='在线 · '+name+(result.used_journey_context?' · 已参考授权行程':'');
            m={text:out.textContent,role:'assistant',contextual:result.used_journey_context};
          }else{
            const r=await api('POST','/ai/dialogue',{conversation_id:conversation,message});
            if(!out.isConnected||turn!==requestId)return;
            m={role:'assistant',text:r.answer,sources:r.sources};status.textContent=r.model_used?'在线模型辅助整理':'已核验资料与本地规则';
          }
          if(applyTravel)m.forTravel=travelRevision;out.remove();showMessage(m);messages.push({role:'user',text:message},m);if(direct()){deviceChats.set(conversation,messages.map(x=>x.contextual?{role:'assistant',text:'这次建议参考了当时授权的目的地，重新提问可获取当前建议。'}:x));if(deviceChats.size>20)deviceChats.delete(deviceChats.keys().next().value);}draft='';input.value='';retry=null;seeds.replaceChildren(journal);
        }catch(e){out?.remove();up?.remove();if(!halt.dataset.stopped&&input.isConnected&&turn===requestId)status.textContent=e.message+'　可重试。';}
        finally{if(turn===requestId){active=null;send.disabled=false;f.elements.consent.disabled=false;input.readOnly=false;halt.hidden=true;}}
      };
      halt.onclick=()=>{halt.dataset.stopped='yes';stop();status.textContent='已停止，可修改问题后重试。';};
    },{onClose:stop,...(returnTo?{back:()=>{stop();const back=returnTo;returnTo=null;back();}}:{})});
  }
  function chooseJournal(){
    openSheet('为哪一程做手账？','<section class="client-form yx-room"><div class="yx-seeds"></div></section>',h=>{
      const host=h.querySelector('.yx-seeds'),books=JourneyBooks.list();
      for(const b of books){const entry=button(b.title,()=>JourneyBooks.designJournal(b.id,()=>enterBook(b.id)));entry.dataset.designBook=b.id;host.append(entry);}
      if(!books.length)line(host,'先在「回忆 → 行程」建一趟行程，就能用它做手账。');
    },{back:()=>open()});
  }
  function showStory(story){
    openSheet(story.title,'<article class="client-form yx-room"></article>',h=>{const a=h.querySelector('article');line(a,'预置故事 · 离线可读','yx-origin');line(a,story.route);line(a,story.story,'yx-answer');line(a,story.advice);a.append(button('带着这段行程提问',()=>open({prefill:story.question})));},{back:()=>open()});
  }
  function settings(back=()=>open()){
    stop();
    openSheet('模型与记忆','<form class="client-form yx-config"><div data-modes></div><p data-location></p><label>模型服务<select name="provider"><option value="deepseek">DeepSeek</option><option value="qwen">通义千问 · 北京</option></select></label><label>API Key<input name="secret" type="password" maxlength="512" autocomplete="new-password"></label><details><summary>模型选项</summary><label>模型名称<input name="model" maxlength="100"></label></details><label class="yx-check"><input type="checkbox" name="memory">允许游心参考自己的行程与目的地</label><button type="submit" data-save disabled>保存设置</button><button type="button" data-test disabled>测试连接</button><button type="button" data-remove hidden>移除密钥</button><small role="status"></small></form>',async h=>{
      const f=h.querySelector('form'),inputs=fields(h),notice=h.querySelector('[role=status]'),test=h.querySelector('[data-test]'),remove=h.querySelector('[data-remove]');
      const device=direct();
      h.querySelector('[data-location]').textContent=device?'本机直连 · 无需登录。密钥由 Android Keystore 加密，模型请求从手机直接发往所选供应商。':'账号网关 · 密钥加密保存在已连接的游心服务器。';
      if(Client.demo)h.querySelector('[data-modes]').append(button(device?'切换到账号网关':'切换到本机直连',()=>{if(device&&!Client.signed){Client.account();return;}selectMode(!device,back);}));
      const get=()=>device?Client.deviceModel('settings'):api('GET','/companion/settings');
      const save=v=>device?Client.deviceModel('save',v):api('PUT','/companion/settings',v);
      const submit=f.querySelector('[data-save]');let stored,changed=false,busy=false;
      function sync(){submit.disabled=busy;test.disabled=busy||changed||(device&&!stored?.has_key);remove.disabled=busy;}
      const set=v=>{stored=v;inputs.provider.value=v.provider||'deepseek';inputs.model.value=v.model||modelNames[inputs.provider.value];inputs.memory.checked=v.memory_consent;inputs.secret.value='';inputs.secret.placeholder=v.has_key?'已保存 · 留空保留密钥':'粘贴供应商的 API Key';remove.hidden=!v.has_key;changed=false;sync();};
      try{set(await get());}catch(e){notice.textContent=e.message;return;}
      f.oninput=()=>{changed=true;notice.textContent='保存修改后可测试新设置';sync()};f.onchange=f.oninput;
      inputs.provider.onchange=()=>{inputs.model.value=modelNames[inputs.provider.value];inputs.secret.value='';};
      f.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;sync();
        try{const secret=inputs.secret.value.trim();if(stored.has_key&&stored.provider!==inputs.provider.value&&!secret)throw Error('切换供应商时请填写新密钥。');const body={provider:inputs.provider.value,model:inputs.model.value.trim()||modelNames[inputs.provider.value],memory_consent:inputs.memory.checked};if(secret)body.api_key=secret;set(await save(body));notice.textContent='设置已保存。';}catch(e){notice.textContent=e.message;}finally{busy=false;sync();}};
      test.onclick=async()=>{if(busy||changed)return;busy=true;sync();notice.textContent='正在测试…';try{const v=device?await Client.deviceModel('test'):await api('POST','/companion/connection',{});notice.textContent='已连接 '+v.model;}catch(e){notice.textContent=e.message;}finally{busy=false;sync();}};
      remove.onclick=async()=>{if(!confirm('移除本账号保存的模型密钥？'))return;try{set(await save({remove_key:true}));notice.textContent='密钥已移除。';}catch(e){notice.textContent=e.message;}};
    },{back});
  }
  function localHistory(){
    stop();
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
    stop();
    openSheet('我的对话','<section class="client-form"><input type="search" placeholder="在历史消息中搜索"><button data-search>搜索</button><div data-rows></div><small role="status"></small></section>',async h=>{
      const list=h.querySelector('[data-rows]'),status=h.querySelector('[role=status]');
      list.append(button('新对话',()=>{conversation='';messages=[];draft='';retry=null;consent=false;greeting=YouXinData.welcome();open();}));
      async function choose(id){try{const r=await api('GET','/ai/conversations/'+encodeURIComponent(id));conversation=id;consent=r.item.model_consent;messages=r.messages.map(m=>({role:m.role,text:m.content,sources:m.sources}));draft='';retry=null;open();}catch(e){status.textContent=e.message;}}
      async function load(q){list.querySelectorAll('[data-history-item]').forEach(n=>n.remove());
        try{const r=await api('GET',q?'/companion/history?q='+encodeURIComponent(q):'/ai/conversations');
        for(const item of r.items||[]){const id=q?item.conversation_id:item.id;const row=document.createElement('div');row.dataset.historyItem='';row.append(button(q?item.content.slice(0,70):item.journey_title||item.slots?.destination||item.created_at.slice(0,10)+' · 旅行对话',()=>choose(id)));
          row.append(button('删除',async()=>{if(!confirm('删除这次对话？'))return;try{await api('DELETE','/ai/conversations/'+encodeURIComponent(id),{});if(id===conversation){conversation='';messages=[];draft='';consent=false;retry=null;}await load(q);}catch(e){status.textContent=e.message;}}));list.append(row);
        }}catch(e){status.textContent=e.message;}}
      h.querySelector('[data-search]').onclick=()=>load(h.querySelector('input').value.trim().slice(0,120));await load('');
    },{back:()=>open()});
  }
  async function journalLayout(brief){
    if(direct()){const v=await Client.deviceModel('journal-layout',{message:JournalDesign.prompt(brief),consent:true});return JournalDesign.parse(v.text);}
    const r=await api('POST','/companion/journal-layout',{...brief,consent:true});return JournalDesign.validate(r.design);
  }
  return {open,settings,journalLayout};
})();

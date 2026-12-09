/* Local dual-provider settings. Secrets live only in the current password fields
   and the native bridge request; form protection deliberately has no draft. */
window.YouyouSettings=(()=>{
 const defaults={deepseek:{base_url:'https://api.deepseek.com',model:'deepseek-flash'},qwen:{base_url:'https://dashscope.aliyuncs.com/compatible-mode/v1',text_model:'qwen-plus',vl_model:'qwen3-vl-plus'}};
 const names={deepseek:'DeepSeek',qwen:'Qwen'},providers=Object.keys(defaults);
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let active=null,epoch=0;
 function normalized(value){
  if(!value?.providers||typeof value.providers!=='object')throw Error('未能读取双模型配置，请重试。');
  const result={providers:{},memory_consent:value.memory_consent===true};
  for(const provider of providers){const row=value.providers[provider]||{};result.providers[provider]={has_key:row.has_key===true};for(const [key,fallback] of Object.entries(defaults[provider]))result.providers[provider][key]=typeof row[key]==='string'&&row[key].trim()?row[key].trim():fallback;}
  result.has_key=providers.some(p=>result.providers[p].has_key);return result;
 }
 function providerPanel(provider){
  const modelFields=provider==='deepseek'?[['model','文本模型']]:[['text_model','文本模型'],['vl_model','视觉模型']];
  return '<fieldset class="yy-provider-panel" data-provider-panel="'+provider+'"'+(provider==='deepseek'?'':' hidden')+'><legend>'+names[provider]+'</legend>'+
   '<label>API Key<input name="'+provider+'_key" data-secret="'+provider+'" type="password" maxlength="512" autocomplete="off" spellcheck="false" placeholder="可留空"></label>'+
   '<p class="yy-provider-hint" data-provider-hint="'+provider+'">留空保留已保存的密钥。</p>'+
   '<details class="yx-model-options"><summary>模型与服务地址</summary><label>服务地址<input name="'+provider+'_base_url" type="url" inputmode="url" maxlength="2048" autocomplete="off" spellcheck="false" value="'+esc(defaults[provider].base_url)+'"></label>'+
   modelFields.map(([key,label])=>'<label>'+label+'<input name="'+provider+'_'+key+'" maxlength="128" autocomplete="off" spellcheck="false" value="'+defaults[provider][key]+'"></label>').join('')+'</details>'+
   '<div class="yy-provider-actions"><button type="button" data-test="'+provider+'" disabled>测试 '+names[provider]+' 连接</button><button type="button" data-remove="'+provider+'" hidden>移除 '+names[provider]+' 密钥</button></div></fieldset>';
 }
 function render({back}={}){
  active?.dispose();const mark=++epoch;let guard,dispose=()=>{},runBack=()=>typeof back==='function'?back():closeSheet();
  openSheet('游游 AI 调试配置','<form class="client-form yx-config yy-settings" autocomplete="off">'+
   '<div class="yx-load-row"><small class="ui-status" role="status" data-tone="info" data-feedback-size="compact" aria-live="polite" data-settings-status></small><button type="button" data-reload hidden>重试读取</button></div>'+
   '<p class="yy-local-note">本机配置 · 两个供应商的密钥分别保存。</p>'+
   '<div class="yy-provider-states" aria-label="已保存的供应商状态">'+providers.map(p=>'<span><b>'+names[p]+'</b><small data-configured="'+p+'" aria-live="polite">读取中</small></span>').join('')+'</div>'+
   '<label>编辑供应商<select name="active_provider"><option value="deepseek">DeepSeek</option><option value="qwen">Qwen · 通义千问</option></select></label>'+providers.map(providerPanel).join('')+
   '<label class="yx-check"><input type="checkbox" name="memory">允许参考自己的行程</label><button type="button" data-reference-city aria-haspopup="dialog" aria-controls="placePicker">行程参考城市 · 未选择</button>'+
   '<details class="yx-privacy-details"><summary>参考资料的使用范围</summary><p>开启后可参考自己的行程摘要与所选参考城市。参考城市帮助规划，不代表实际所在位置。</p></details>'+
   (typeof window.YouyouContext?.clearDismissed==='function'?'<button type="button" data-clear-dismissed>清空屏蔽记录</button>':'')+
   '<div class="yx-config-actions"><button type="submit" data-save disabled>保存设置</button></div></form>',h=>{
    const form=h.querySelector('form'),inputs=form.elements,status=form.querySelector('[data-settings-status]'),reload=form.querySelector('[data-reload]'),submit=form.querySelector('[data-save]'),reference=form.querySelector('[data-reference-city]'),clearDismissed=form.querySelector('[data-clear-dismissed]');
    let stored=null,loading=false,busy=false,disposed=false;const secretEdits={deepseek:0,qwen:0},dismissedOwner=window.YouyouContext?.currentOwner?.();
    const alive=()=>!disposed&&mark===epoch&&form.isConnected&&form.closest('dialog')?.open;
    const tell=(text,tone='info')=>{if(!alive())return;status.textContent=text;status.dataset.tone=tone;status.dataset.error=String(tone==='error')};
    function errorMessage(error){let message=String(error?.message||'未能完成，请重试。');for(const p of providers){const key=inputs[p+'_key'].value.trim();if(key)message=message.split(key).join('[已隐藏]')}return message;}
    function providerFields(p){return Object.fromEntries(Object.entries(defaults[p]).map(([key,fallback])=>[key,inputs[p+'_'+key].value.trim()||fallback]));}
    function snapshot(){return {providers:Object.fromEntries(providers.map(p=>[p,{...providerFields(p),secretEdit:inputs[p+'_key'].value?secretEdits[p]:null}])),memory_consent:inputs.memory.checked};}
    function providerDirty(p){return Boolean(inputs[p+'_key'].value.trim())||Object.entries(providerFields(p)).some(([key,value])=>value!==stored?.providers[p][key]);}
    function paintReference(){if(alive())reference.textContent='行程参考城市 · '+(window.PlacePicker?.currentLocation?.()?.name||'未选择');}
    function sync(){
     const locked=loading||busy||!stored;for(const input of form.querySelectorAll('input,select'))input.disabled=locked;
     submit.disabled=locked;reload.disabled=loading||busy;reference.disabled=loading||busy||!window.PlacePicker?.open;
     if(clearDismissed)clearDismissed.disabled=loading||busy||typeof window.YouyouContext?.clearDismissed!=='function';
     for(const p of providers){
      const row=stored?.providers[p],configured=Boolean(row?.has_key),state=form.querySelector('[data-configured="'+p+'"]');state.textContent=stored?(configured?'已配置':'未配置'):'读取中';state.dataset.ready=String(configured);
      const test=form.querySelector('[data-test="'+p+'"]'),remove=form.querySelector('[data-remove="'+p+'"]');test.disabled=locked||!configured||providerDirty(p);remove.hidden=!configured;remove.disabled=locked;
      inputs[p+'_key'].placeholder=configured?'已配置 · 留空保留密钥':'可留空，配置后可测试连接';
      form.querySelector('[data-provider-hint="'+p+'"]').textContent=stored&&providerDirty(p)?'此供应商有修改，保存后可测试新设置。':'留空保留已保存的密钥。';
     }
     form.setAttribute('aria-busy',String(loading||busy));status.classList.toggle('ui-busy',loading||busy);
    }
    function set(value,{fill=true}={}){
     stored=normalized(value);window.AIJourney?.setMemoryConsent(stored.memory_consent);
     if(fill){for(const p of providers){for(const key of Object.keys(defaults[p]))inputs[p+'_'+key].value=stored.providers[p][key];inputs[p+'_key'].value='';}inputs.memory.checked=stored.memory_consent;}
    }
    async function saveSettings(){
     if(loading||busy||!stored||!alive())return false;
     const body={providers:{},memory_consent:inputs.memory.checked};
     for(const p of providers){const config=providerFields(p);try{const url=new URL(config.base_url);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error();}catch{inputs.active_provider.value=p;inputs.active_provider.onchange();inputs[p+'_base_url'].closest('details').open=true;inputs[p+'_base_url'].focus();tell(names[p]+' 的服务地址无效，请填写不含账号或查询参数的完整 HTTPS 地址。','error');return status.textContent;}const key=inputs[p+'_key'].value.trim();if(key)config.api_key=key;body.providers[p]=config;}
     busy=true;tell('正在保存本机设置…','progress');sync();
     try{const value=await Client.deviceModel('save',body);if(!alive())return false;set(value);tell('两个供应商的设置已保存。','success');return true;}
     catch(error){const message=errorMessage(error);tell(message,'error');return message;}
     finally{if(alive()){busy=false;sync()}}
    }
    async function read(){
     if(loading||stored||!alive())return;loading=true;reload.hidden=true;tell('正在读取本机配置…','progress');sync();
     try{const value=await Client.deviceModel('settings');if(!alive())return;set(value);guard=JournalEditor.protectForm(form,{draft:false,read:snapshot,save:saveSettings,status,title:'游游 AI 配置还没保存',message:'保存新的模型配置后再离开，或放弃这次修改。密钥不会写入草稿。'});tell(stored.has_key?'本机配置已就绪。':'可分别配置 DeepSeek 与 Qwen。','info');}
     catch(error){tell(errorMessage(error),'error');if(alive())reload.hidden=false;}
     finally{if(alive()){loading=false;sync()}}
    }
    form.addEventListener('input',event=>{if(event.target===inputs.active_provider)return;const p=event.target.dataset.secret;if(p)secretEdits[p]++;tell('有修改尚未保存。','pending');sync()});
    form.addEventListener('change',event=>{if(event.target===inputs.active_provider)return;tell('有修改尚未保存。','pending');sync()});
    inputs.active_provider.onchange=()=>{for(const fieldset of form.querySelectorAll('[data-provider-panel]'))fieldset.hidden=fieldset.dataset.providerPanel!==inputs.active_provider.value;};
    form.onsubmit=event=>{event.preventDefault();guard?.save()};reload.onclick=read;
    reference.onclick=()=>{if(alive())window.PlacePicker?.open({scope:'companion',mode:'context',onPick:paintReference})};paintReference();
    for(const p of providers){
     form.querySelector('[data-test="'+p+'"]').onclick=async()=>{
      if(loading||busy||!stored?.providers[p].has_key||providerDirty(p)||!alive())return;busy=true;tell('正在测试 '+names[p]+' 连接…','progress');sync();
      try{const value=await Client.deviceModel('test',{provider:p});tell(names[p]+' 已连接'+(value?.model?' · '+String(value.model):''),'success');}
      catch(error){tell(errorMessage(error),'error');}finally{if(alive()){busy=false;sync()}}
     };
     form.querySelector('[data-remove="'+p+'"]').onclick=async()=>{
      if(loading||busy||!stored?.providers[p].has_key||!alive()||!confirm('仅移除本机保存的 '+names[p]+' API Key？'))return;busy=true;tell('正在移除 '+names[p]+' 密钥…','progress');sync();
      try{const value=await Client.deviceModel('save',{providers:{[p]:{remove_key:true}},memory_consent:stored.memory_consent});if(!alive())return;set(value,{fill:false});tell(names[p]+' 密钥已移除，表单中的其他输入已保留。','success');}
      catch(error){tell(errorMessage(error),'error');}finally{if(alive()){busy=false;sync()}}
     };
    }
    if(clearDismissed)clearDismissed.onclick=async()=>{if(busy||loading||!alive())return;busy=true;sync();try{await window.YouyouContext.clearDismissed({owner:dismissedOwner});tell('屏蔽记录已清空。','success')}catch(error){tell(errorMessage(error),'error')}finally{if(alive()){busy=false;sync()}}};
    const observer=new MutationObserver(()=>{if(!form.isConnected)dispose()});observer.observe(document.body,{childList:true,subtree:true});
    dispose=()=>{if(disposed)return;disposed=true;observer.disconnect();guard?.dispose();for(const input of form.querySelectorAll('[data-secret]'))input.value='';if(active?.form===form)active=null;};
    active={form,dispose,get guard(){return guard}};read();
   },{kind:'youyou-settings',back:typeof back==='function'?()=>guard?guard.run(runBack,'back'):runBack():undefined,beforeClose:reason=>guard?guard.requestLeave(reason):true,onClose:()=>dispose()});
 }
 function open(options={}){if(active?.guard?.active)return active.guard.run(()=>render(options),'reopen');return render(options)}
 return {open};
})();

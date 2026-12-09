/* Voice input only produces an editable draft. The native recognizer owns microphone
   permissions and audio; this controller never submits chat messages or stores audio. */
const YouXinVoice=(()=>{
 'use strict';
 let explained=false;
 const microphone='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="3" width="7" height="12" rx="3.5"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3m-3 0h6"/></svg>';
 const keyboard='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12.5h.01M10 12.5h.01M14 12.5h.01M18 12.5h.01M7 16h10"/></svg>';
 function attach({root,provider,request,alive,getDraft,setDraft,notice,changed,initialMode='text'}){
  const toggle=root.querySelector('.yx-voice-toggle'),icon=toggle.querySelector('.yx-voice-toggle-icon'),field=root.querySelector('.yx-input-label'),input=field.querySelector('textarea'),hold=root.querySelector('.yx-hold-to-talk'),panel=root.querySelector('.yx-voice-feedback'),title=panel.querySelector('[data-voice-title]'),hint=panel.querySelector('[data-voice-hint]'),clock=panel.querySelector('[data-voice-time]'),cancelButton=panel.querySelector('[data-voice-cancel]');
  const privacy=root.querySelector('.yx-voice-privacy');
  const source=provider||window.VoiceInputProvider?.create({request});
  const actions=document.createElement('div');actions.className='yx-voice-actions';actions.hidden=true;
  actions.innerHTML='<small>也可以不用按住</small><button type="button" class="yx-voice-tap" aria-pressed="false">点按开始</button>';
  root.querySelector('.yx-compose-line').after(actions);const tapButton=actions.querySelector('button');
  const partial=document.createElement('p');partial.dataset.voicePartial='';partial.hidden=true;partial.setAttribute('aria-label','识别中的文字');hint.after(partial);
  hold.setAttribute('aria-label','按住说话，松开转文字，上滑取消。键盘可按住空格或回车；也可使用点按开始按钮。');
  privacy.textContent='仅使用手机端侧语音识别；文字回填草稿，确认后再发送。';
  let mode=initialMode==='voice'?'voice':'text',showPrivacy=mode==='voice'&&!explained,session=null,gesture=null,disposed=false,draftRevision=0,timer=null,suppressClickUntil=0;
  if(showPrivacy)explained=true;
  const live=()=>!disposed&&alive(),same=s=>live()&&session===s;
  const native=(action,payload={})=>source?.[action]?source[action](payload):Promise.resolve({ok:false,code:'provider_unavailable',fallback:'text',message:'暂时无法使用端侧语音，可以继续打字，或使用系统输入法的语音键。'});
  function clearGesture(){const old=gesture;gesture=null;if(old?.kind==='pointer'&&hold.hasPointerCapture?.(old.id))try{hold.releasePointerCapture(old.id);}catch{}if(old)suppressClickUntil=Date.now()+500;}
  function clearClock(){clearInterval(timer);timer=null;clock.textContent='';}
  function updateClock(){if(!session?.listenedAt)return;const seconds=Math.max(0,Math.floor((Date.now()-session.listenedAt)/1000));clock.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
  function render(){
   if(disposed)return;const phase=session?.phase||'idle',recording=['starting','listening','holding'].includes(phase),tapping=session?.source==='tap';root.dataset.inputMode=mode;root.dataset.voiceState=phase;
   toggle.setAttribute('aria-label',mode==='voice'?'切换到键盘输入':'切换到语音输入');toggle.setAttribute('aria-pressed',String(mode==='voice'));icon.innerHTML=mode==='voice'?keyboard:microphone;
   field.hidden=mode==='voice';hold.hidden=mode!=='voice';privacy.hidden=mode!=='voice'||!showPrivacy;hold.disabled=phase==='transcribing'||tapping;hold.setAttribute('aria-pressed',String(recording&&!tapping));hold.dataset.cancel=String(!!session?.cancelArmed);
   hold.querySelector('strong').textContent=phase==='transcribing'?'正在转文字…':session?.cancelArmed?'松开取消':tapping?'正在语音输入':recording?'松开转文字':'按住说话';
   hold.querySelector('small').textContent=tapping?'点按结束后，可编辑文字':recording?'上滑取消':phase==='transcribing'?'可点取消，草稿不变':'松开转文字 · 上滑取消';
   actions.hidden=mode!=='voice';tapButton.disabled=!!session&&(!tapping||phase==='transcribing');tapButton.setAttribute('aria-pressed',String(tapping));tapButton.textContent=phase==='transcribing'?'正在转文字…':tapping?(['checking','preparing'].includes(phase)?'取消准备':'点按结束'):'点按开始';actions.querySelector('small').textContent=tapping?'结束后先确认文字':'也可以不用按住';
   panel.hidden=!session;panel.dataset.cancel=String(!!session?.cancelArmed);cancelButton.textContent=phase==='transcribing'?'取消转写':'取消';
   title.textContent=phase==='checking'?'正在准备语音…':phase==='preparing'?'请允许麦克风':phase==='starting'?'正在打开麦克风…':phase==='transcribing'?'正在转写…':session?.cancelArmed?'松开就会取消':phase==='holding'?(tapping?'点按结束转文字':'松开转文字'):'正在听';
   hint.textContent=phase==='preparing'?'允许后请重新开始，不会自动录音。':phase==='transcribing'?'转写结果会填入输入框，可编辑后发送。':session?.cancelArmed?'这段语音不会放入草稿。':tapping?'点按结束转文字，也可取消。':'松开转文字，上滑取消。';
   partial.textContent=session?.candidate||'';partial.hidden=!partial.textContent;
   changed?.({mode,busy:!!session,phase});
  }
  function focusEntry(){if(live())(mode==='voice'?hold:input).focus({preventScroll:true});}
  function cancel({silent=false,focus=false,message}={}){
   const old=session;session=null;clearGesture();clearClock();if(old)native('cancel',{sessionId:old.id}).catch(()=>{});
   if(!live())return;render();if(old&&!silent)notice(message||(old.phase==='preparing'?'允许麦克风后，请再按住说话。':'已取消语音，草稿保持不变。'),'neutral');if(focus)focusEntry();
  }
  function fail(s,detail){if(!same(s))return;const error=typeof detail==='string'?{message:detail}:detail||{},fallback=error.fallback==='text'||error.onDevice===false||error.available===false||/^(?:on_device_|permission_|language_|service_|bridge_|provider_|start_timeout|result_timeout)/.test(error.code||'');session=null;clearGesture();clearClock();native('cancel',{sessionId:s.id}).catch(()=>{});if(fallback)mode='text';render();notice(error.message||'没听清，可以再说一次。',fallback?'neutral':'error');focusEntry();}
  function checked(s,result){if(!same(s))return false;if(result?.status==='cancelled'){cancel({silent:true});return false;}if(!result||result.ok!==true){fail(s,result||{fallback:'text',message:'语音暂时不可用，可以继续打字。'});return false;}return true;}
  async function begin(source){
   if(!live()||session)return;showPrivacy=false;const s=session={id:crypto.randomUUID(),phase:'checking',original:getDraft(),revision:draftRevision,cancelArmed:false,source};render();
   try{
    const status=await native('status');if(!checked(s,status))return;if(!gesture){cancel({silent:true});return;}
    if(status.available!==true||status.onDevice!==true){fail(s,{fallback:'text',message:'这台设备暂不支持端侧语音，可以继续打字，或使用系统输入法的语音键。'});return;}
    if(status.permission!=='granted'){
     s.phase='preparing';render();const prepared=await native('prepare',{sessionId:s.id});if(!checked(s,prepared))return;
     // A permission grant is never an instruction to start recording.
     session=null;clearGesture();clearClock();render();notice('麦克风已允许，请重新按住说话，或点按开始。','info');focusEntry();return;
    }
    if(!gesture||!same(s)){cancel({silent:true});return;}s.phase='starting';render();const started=await native('start',{sessionId:s.id,language:'zh-CN'});checked(s,started);
   }catch(error){fail(s,{fallback:'text',message:error?.message||'语音暂时不可用，可以继续打字。'});}
  }
  async function release(){
   const s=session;if(!s)return;
   // A system permission dialog can release the press or steal window focus.
   // Keep its answer visible, but a grant still never starts this session.
   if(s.phase==='preparing'&&!s.cancelArmed&&s.source!=='tap'){clearGesture();render();return;}
   const shouldCancel=s.cancelArmed||s.phase==='checking'||s.phase==='preparing';clearGesture();
   if(shouldCancel){cancel();return;}if(s.phase==='transcribing')return;s.phase='transcribing';clearClock();render();
   try{const stopped=await native('stop',{sessionId:s.id});if(checked(s,stopped)&&s.finalCandidate)commit(s,s.candidate);}catch(error){fail(s,{fallback:'text',message:error?.message||'转写暂时不可用，可以继续打字。'});}
  }
  function commit(s,value){
   if(!same(s)||s.phase!=='transcribing')return;const text=typeof value==='string'?value.trim():'';
   if(!text){fail(s,'没听清，可以再说一次。');return;}
   if(s.revision!==draftRevision||getDraft()!==s.original){cancel({message:'输入已更新，这段语音没有改动草稿。'});return;}
   const next=s.original+(s.original&&!/\s$/.test(s.original)?'\n':'')+text;
   if(next.length>(input.maxLength>0?input.maxLength:1800)){fail(s,'文字超过输入上限，请缩短这段语音再试。原草稿已保留。');return;}
   session=null;clearGesture();clearClock();mode='text';setDraft(next);render();notice('语音已转成文字，确认后再发送。','success');focusEntry();
  }
  function result(event){
   const data=event.detail,s=session;if(!s||data?.sessionId!==s.id)return;if(!live()){cancel({silent:true});return;}
   if(data.onDevice===false){fail(s,{fallback:'text',message:'端侧语音暂时不可用，可以继续打字。'});return;}
   if(data.status==='cancelled'){cancel({silent:true});return;}
   if(data.status==='error'){fail(s,data);return;}
   if(data.status==='starting'||data.status==='listening'){
    if(s.phase==='transcribing'||s.phase==='holding')return;s.phase=data.status;if(data.status==='listening'&&!s.listenedAt){s.listenedAt=Date.now();updateClock();timer=setInterval(updateClock,1000);}render();return;
   }
   if(data.status==='partial'){s.candidate=typeof data.text==='string'?data.text:'';render();return;} // Candidates never edit the user's draft.
   if(data.status==='processing'){
    if((data.waitingForRelease===true||gesture&&!data.autoStop)&&s.phase!=='transcribing'){s.phase='holding';clearClock();render();return;}
    if(s.cancelArmed){cancel();return;}s.phase='transcribing';clearGesture();clearClock();render();return;
   }
   if(data.status!=='final')return;
   if(gesture&&s.phase!=='transcribing'&&!data.autoStop){s.candidate=data.text;s.finalCandidate=true;s.phase='holding';clearClock();render();return;}
   commit(s,data.text);
  }
  function pointerDown(event){if(event.button!==0||!event.isPrimary||session||mode!=='voice')return;event.preventDefault();gesture={kind:'pointer',id:event.pointerId,y:event.clientY};try{hold.setPointerCapture(event.pointerId);}catch{}hold.focus({preventScroll:true});begin('pointer');}
  function pointerMove(event){if(gesture?.kind!=='pointer'||gesture.id!==event.pointerId||!session)return;const armed=gesture.y-event.clientY>=56;if(session.cancelArmed!==armed){session.cancelArmed=armed;render();}}
  function pointerUp(event){if(gesture?.kind!=='pointer'||gesture.id!==event.pointerId)return;event.preventDefault();release();}
  function lostPointer(event){if(gesture?.kind==='pointer'&&gesture.id===event.pointerId){if(session?.phase==='preparing'){clearGesture();render();}else cancel();}}
  function keyDown(event){if(![' ','Enter'].includes(event.key)||event.repeat)return;event.preventDefault();if(session)return;gesture={kind:'keyboard',key:event.key};begin('keyboard');}
  function keyUp(event){if(gesture?.kind!=='keyboard'||gesture.key!==event.key)return;event.preventDefault();release();}
  function tap(){if(mode!=='voice')return;if(session){if(session.source==='tap'&&session.phase!=='transcribing')release();return;}gesture={kind:'tap'};begin('tap');}
  function accessibleClick(event){if(event.detail!==0||Date.now()<suppressClickUntil)return;tap();}
  function escape(event){if(event.key!=='Escape'||!session)return;event.preventDefault();event.stopImmediatePropagation();cancel({focus:true});}
  function inputChanged(){draftRevision++;if(session)cancel({message:'已改为文字输入，语音已取消。'});}
  function blur(){if(session&&session.phase!=='preparing')cancel({silent:true});}
  function hidden(){if(document.hidden&&session)cancel({silent:true});}
  function switchMode(){if(!live())return;cancel({silent:true});mode=mode==='voice'?'text':'voice';if(mode==='voice'&&!explained){showPrivacy=true;explained=true;}render();focusEntry();}
  const bindings=[[toggle,'click',switchMode],[tapButton,'click',tap],[hold,'pointerdown',pointerDown],[hold,'pointermove',pointerMove],[hold,'pointerup',pointerUp],[hold,'pointercancel',lostPointer],[hold,'lostpointercapture',lostPointer],[hold,'keydown',keyDown],[hold,'keyup',keyUp],[hold,'click',accessibleClick],[hold,'contextmenu',event=>event.preventDefault()],[cancelButton,'click',()=>cancel({focus:true})],[input,'input',inputChanged],[window,'roamind:speech',result],[window,'blur',blur],[document,'visibilitychange',hidden]];
  for(const [target,event,handler]of bindings)target.addEventListener(event,handler);document.addEventListener('keydown',escape,true);render();
  return {get mode(){return mode;},get busy(){return !!session;},cancel,edit(){cancel({silent:true});mode='text';render();},dispose(){if(disposed)return;cancel({silent:true});disposed=true;clearClock();for(const [target,event,handler]of bindings)target.removeEventListener(event,handler);document.removeEventListener('keydown',escape,true);actions.remove();partial.remove();}};
 }
 return {attach};
})();

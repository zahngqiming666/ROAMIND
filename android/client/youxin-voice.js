/* Voice input only produces an editable draft. The native recognizer owns microphone
   permissions and audio; this controller never submits chat messages or stores audio. */
const YouXinVoice=(()=>{
 'use strict';
 let explained=false;
 const microphone='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8.5" y="3" width="7" height="12" rx="3.5"/><path d="M5.5 10.5v1a6.5 6.5 0 0 0 13 0v-1M12 18v3m-3 0h6"/></svg>';
 const keyboard='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 12.5h.01M10 12.5h.01M14 12.5h.01M18 12.5h.01M7 16h10"/></svg>';
 function attach({root,request,alive,getDraft,setDraft,notice,changed,initialMode='text'}){
  const toggle=root.querySelector('.yx-voice-toggle'),icon=toggle.querySelector('.yx-voice-toggle-icon'),field=root.querySelector('.yx-input-label'),input=field.querySelector('textarea'),hold=root.querySelector('.yx-hold-to-talk'),panel=root.querySelector('.yx-voice-feedback'),title=panel.querySelector('[data-voice-title]'),hint=panel.querySelector('[data-voice-hint]'),clock=panel.querySelector('[data-voice-time]'),cancelButton=panel.querySelector('[data-voice-cancel]');
  const privacy=root.querySelector('.yx-voice-privacy');
  let mode=initialMode==='voice'?'voice':'text',showPrivacy=mode==='voice'&&!explained,session=null,gesture=null,disposed=false,draftRevision=0,timer=null,suppressClickUntil=0;
  if(showPrivacy)explained=true;
  const live=()=>!disposed&&alive(),same=s=>live()&&session===s;
  const native=(action,payload={})=>Promise.resolve().then(()=>request(action,payload));
  function clearGesture(){const old=gesture;gesture=null;if(old?.kind==='pointer'&&hold.hasPointerCapture?.(old.id))try{hold.releasePointerCapture(old.id);}catch{}if(old)suppressClickUntil=Date.now()+500;}
  function clearClock(){clearInterval(timer);timer=null;clock.textContent='';}
  function updateClock(){if(!session?.listenedAt)return;const seconds=Math.max(0,Math.floor((Date.now()-session.listenedAt)/1000));clock.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
  function render(){
   if(disposed)return;const phase=session?.phase||'idle',recording=['starting','listening','holding'].includes(phase);root.dataset.inputMode=mode;root.dataset.voiceState=phase;
   toggle.setAttribute('aria-label',mode==='voice'?'切换到键盘输入':'切换到语音输入');toggle.setAttribute('aria-pressed',String(mode==='voice'));icon.innerHTML=mode==='voice'?keyboard:microphone;
   field.hidden=mode==='voice';hold.hidden=mode!=='voice';privacy.hidden=mode!=='voice'||!showPrivacy;hold.disabled=phase==='transcribing';hold.setAttribute('aria-pressed',String(recording));hold.dataset.cancel=String(!!session?.cancelArmed);
   hold.querySelector('strong').textContent=phase==='transcribing'?'正在转文字…':session?.cancelArmed?'松开取消':recording?'松开转文字':'按住说话';
   hold.querySelector('small').textContent=recording?'上滑取消':phase==='transcribing'?'可点取消，草稿不变':'松开转文字 · 上滑取消';
   panel.hidden=!session;panel.dataset.cancel=String(!!session?.cancelArmed);cancelButton.textContent=phase==='transcribing'?'取消转写':'取消';
   title.textContent=phase==='checking'?'正在准备语音…':phase==='preparing'?'请允许麦克风':phase==='starting'?'正在打开麦克风…':phase==='transcribing'?'正在转成文字…':session?.cancelArmed?'松开就会取消':phase==='holding'?'松开转文字':'正在听';
   hint.textContent=phase==='preparing'?'允许后请重新按住，不会自动录音。':phase==='transcribing'?'文字会放回输入框，由你确认发送。':session?.cancelArmed?'这段语音不会放入草稿。':'松开转文字，上滑取消。';
   changed?.({mode,busy:!!session,phase});
  }
  function focusEntry(){if(live())(mode==='voice'?hold:input).focus({preventScroll:true});}
  function cancel({silent=false,focus=false,message}={}){
   const old=session;session=null;clearGesture();clearClock();if(old)native('cancel',{sessionId:old.id}).catch(()=>{});
   if(!live())return;render();if(old&&!silent)notice(message||(old.phase==='preparing'?'允许麦克风后，请再按住说话。':'已取消语音，草稿保持不变。'),'neutral');if(focus)focusEntry();
  }
  function fail(s,message){if(!same(s))return;session=null;clearGesture();clearClock();native('cancel',{sessionId:s.id}).catch(()=>{});render();notice(message||'没听清，可以再说一次。','error');focusEntry();}
  function checked(s,result){if(!same(s))return false;if(!result||result.ok!==true){fail(s,result?.message||'语音暂时不可用，可以继续打字。');return false;}return true;}
  async function begin(source){
   if(!live()||session)return;showPrivacy=false;const s=session={id:crypto.randomUUID(),phase:'checking',original:getDraft(),revision:draftRevision,cancelArmed:false,source};render();
   try{
    const status=await native('status');if(!checked(s,status))return;if(!gesture){cancel({silent:true});return;}
    if(!status.available){fail(s,'这台设备暂不支持语音输入，可以继续打字。');return;}
    if(status.permission!=='granted'){
     s.phase='preparing';render();const prepared=await native('prepare',{sessionId:s.id});if(!checked(s,prepared))return;
     // A permission grant is never an instruction to start recording.
     session=null;clearGesture();clearClock();render();notice('麦克风已允许，请重新按住说话。','info');focusEntry();return;
    }
    if(!gesture||!same(s)){cancel({silent:true});return;}s.phase='starting';render();const started=await native('start',{sessionId:s.id,language:'zh-CN'});checked(s,started);
   }catch(error){fail(s,error?.message||'语音暂时不可用，可以继续打字。');}
  }
  async function release(){
   const s=session;if(!s)return;const shouldCancel=s.cancelArmed||s.phase==='checking'||s.phase==='preparing';clearGesture();
   if(shouldCancel){cancel();return;}if(s.phase==='transcribing')return;s.phase='transcribing';clearClock();render();
   try{const stopped=await native('stop',{sessionId:s.id});if(checked(s,stopped)&&s.finalCandidate)commit(s,s.candidate);}catch(error){fail(s,error?.message||'这次没有转成文字，请再试一次。');}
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
   if(data.status==='cancelled'){cancel({silent:true});return;}
   if(data.status==='error'){fail(s,data.message);return;}
   if(data.status==='starting'||data.status==='listening'){
    if(s.phase==='transcribing'||s.phase==='holding')return;s.phase=data.status;if(data.status==='listening'&&!s.listenedAt){s.listenedAt=Date.now();updateClock();timer=setInterval(updateClock,1000);}render();return;
   }
   if(data.status==='partial'){s.candidate=typeof data.text==='string'?data.text:'';return;} // Candidates never edit the user's draft.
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
  function lostPointer(event){if(gesture?.kind==='pointer'&&gesture.id===event.pointerId)cancel();}
  function keyDown(event){if(![' ','Enter'].includes(event.key)||event.repeat)return;event.preventDefault();if(session)return;gesture={kind:'keyboard',key:event.key};begin('keyboard');}
  function keyUp(event){if(gesture?.kind!=='keyboard'||gesture.key!==event.key)return;event.preventDefault();release();}
  function accessibleClick(event){if(event.detail!==0||Date.now()<suppressClickUntil)return;if(session){if(session.phase!=='transcribing')release();return;}gesture={kind:'assistive'};begin('assistive');}
  function escape(event){if(event.key!=='Escape'||!session)return;event.preventDefault();event.stopImmediatePropagation();cancel({focus:true});}
  function inputChanged(){draftRevision++;if(session)cancel({message:'已改为文字输入，语音已取消。'});}
  function blur(){if(session)cancel({silent:true});}
  function hidden(){if(document.hidden)blur();}
  function switchMode(){if(!live())return;cancel({silent:true});mode=mode==='voice'?'text':'voice';if(mode==='voice'&&!explained){showPrivacy=true;explained=true;}render();focusEntry();}
  const bindings=[[toggle,'click',switchMode],[hold,'pointerdown',pointerDown],[hold,'pointermove',pointerMove],[hold,'pointerup',pointerUp],[hold,'pointercancel',lostPointer],[hold,'lostpointercapture',lostPointer],[hold,'keydown',keyDown],[hold,'keyup',keyUp],[hold,'click',accessibleClick],[hold,'contextmenu',event=>event.preventDefault()],[cancelButton,'click',()=>cancel({focus:true})],[input,'input',inputChanged],[window,'roamind:speech',result],[window,'blur',blur],[document,'visibilitychange',hidden]];
  for(const [target,event,handler]of bindings)target.addEventListener(event,handler);document.addEventListener('keydown',escape,true);render();
  return {get mode(){return mode;},get busy(){return !!session;},cancel,edit(){cancel({silent:true});mode='text';render();},dispose(){if(disposed)return;cancel({silent:true});disposed=true;clearClock();for(const [target,event,handler]of bindings)target.removeEventListener(event,handler);document.removeEventListener('keydown',escape,true);}};
 }
 return {attach};
})();

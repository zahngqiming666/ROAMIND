/* Approved short-fur otter artwork. These are local state clips, not audio-driven
   facial animation. Only the companion header animates; transcript icons stay still. */
const YouXinAvatar=(()=>{
 'use strict';
 const poster='/art/youxin-avatar.png';
 const clips=Object.fromEntries(['idle','listening','thinking','aha','responding'].map(key=>[key,'/art/youxin-avatar/'+key+'.mp4']));
 function createState({changed=()=>{},schedule=setTimeout,unschedule=clearTimeout}={}){
  let requestId=null,phase='',focused=false,voicePhase='idle',gesture='',timer=null,visible=true,motion=true,disposed=false,last='';
  const clear=()=>{if(timer!==null)unschedule(timer);timer=null;gesture='';};
  function snapshot(){
   const state=phase||gesture||(voicePhase==='listening'?'listening':voicePhase==='transcribing'?'thinking':focused?'listening':'idle');
   const label=phase==='thinking'?'正在想一想':phase==='responding'?'正在回复':gesture==='aha'?'有个想法':gesture==='responding'?'已回复':voicePhase==='listening'?'正在听你说':voicePhase==='transcribing'?'正在转成文字':focused?'慢慢写，我在':'陪你记住这一程';
   return {state,label,visible,motion,requestId,disposed};
  }
  function paint(force=false){if(disposed)return;const value=snapshot(),key=[value.state,value.label,visible,motion].join(':');if(force||key!==last){last=key;changed(value);}}
  const accepts=id=>!disposed&&requestId!==null&&id===requestId;
  return {
   snapshot,
   input(value){if(disposed)return;focused=!!value;if(focused)clear();paint();},
   voice(value){if(disposed)return;voicePhase=value||'idle';if(voicePhase!=='idle')clear();paint();},
   begin(id){if(disposed)return;clear();requestId=id;phase='thinking';paint(true);},
   chunk(id,hasVisibleText){if(!accepts(id)||!hasVisibleText)return;phase='responding';paint();},
   complete(id,{insight=false}={}){
    if(!accepts(id))return;clear();requestId=null;phase='';
    // One bounded acknowledgment follows an actual successful answer. Hidden
    // pages and reduced-motion users never accumulate delayed celebrations.
    if(visible&&motion){gesture=insight?'aha':'responding';timer=schedule(()=>{timer=null;gesture='';paint();},4000);}
    paint();
   },
   cancel(id){if(disposed||(id!==undefined&&!accepts(id)))return;clear();requestId=null;phase='';paint();},
   visibility(value){if(disposed)return;visible=!!value;if(!visible)clear();paint(true);},
   reduced(value){if(disposed)return;motion=!value;if(!motion)clear();paint(true);},
   dispose(){if(disposed)return;clear();requestId=null;phase='';disposed=true;}
  };
 }
 function mount(root,{status,alive=()=>root.isConnected}={}){
  if(!root)return null;
  const doc=root.ownerDocument,win=doc.defaultView,media=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const video=doc.createElement('video');video.className='yx-portrait-video';video.muted=true;video.defaultMuted=true;video.loop=true;video.playsInline=true;video.preload='none';video.hidden=true;video.setAttribute('aria-hidden','true');video.tabIndex=-1;root.append(video);
  let disposed=false,onscreen=true,pageHidden=false,version=0,source='',failed=new Set();
  const present=()=>!disposed&&alive()&&!doc.hidden&&!pageHidden&&onscreen;
  function unload(){version++;video.pause();video.hidden=true;if(source){source='';video.removeAttribute('src');video.load();}}
  function render(value){
   root.dataset.avatarState=value.state;root.dataset.avatarMotion=String(value.motion&&value.visible);root.setAttribute('aria-label','游心 AI 水獭头像 · '+value.label);
   if(status)status.textContent=value.label;
   if(!present()||!value.motion||failed.has(value.state)){unload();return;}
   const next=clips[value.state];if(source===next)return;
   unload();source=next;const current=++version;video.src=next;video.load();
   Promise.resolve(video.play()).then(()=>{if(current!==version)return;if(!present()||!state.snapshot().motion){video.pause();return;}video.hidden=false;}).catch(()=>{if(current===version){failed.add(value.state);unload();}});
  }
  const state=createState({changed:render});
  function visibility(){state.visibility(present());}
  const reduced=()=>state.reduced(!!media?.matches);
  const pagehide=()=>{pageHidden=true;visibility();},pageshow=()=>{pageHidden=false;visibility();};
  const error=()=>{if(source){failed.add(state.snapshot().state);unload();}};
  video.addEventListener('error',error);doc.addEventListener('visibilitychange',visibility);win.addEventListener('pagehide',pagehide);win.addEventListener('pageshow',pageshow);
  if(media?.addEventListener)media.addEventListener('change',reduced);else media?.addListener?.(reduced);
  const observer=typeof win.IntersectionObserver==='function'?new win.IntersectionObserver(entries=>{onscreen=entries[0]?.isIntersecting!==false;visibility();}):null;
  observer?.observe(root);reduced();visibility();
  return {...state,dispose(){
   if(disposed)return;disposed=true;state.dispose();unload();observer?.disconnect();video.removeEventListener('error',error);doc.removeEventListener('visibilitychange',visibility);win.removeEventListener('pagehide',pagehide);win.removeEventListener('pageshow',pageshow);
   if(media?.removeEventListener)media.removeEventListener('change',reduced);else media?.removeListener?.(reduced);video.remove();
  }};
 }
 return {poster,clips,createState,mount};
})();

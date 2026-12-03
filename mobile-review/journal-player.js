/* Only reading surfaces mount a media layer. The printed page stays on its canvas. */
window.JournalPlayer=(()=>{
  const sources=new WeakMap(),mounted=new WeakMap();
  const time=s=>Math.floor(s/60)+':'+String(Math.floor(s)%60).padStart(2,'0');
  let current=null;
  function remember(canvas,descriptor){if(descriptor)sources.set(canvas,descriptor);else sources.delete(canvas)}
  function mount(host,canvas){
    if(!host?.isConnected||!canvas?.isConnected||!host.contains(canvas))return;
    const source=sources.get(canvas),prior=mounted.get(host);
    if(prior?.source===source&&prior?.root?.isConnected)return;
    if(prior){prior.reset();prior.root.remove();mounted.delete(host)}
    if(!source)return;
    const {media,frame,makeOverlay}=source,live=media.type==='live',kind=live?'动态照片':'视频';
    const root=document.createElement('div');root.className='jr-motion';root.dataset.state='still';
    const viewport=document.createElement('div');viewport.className='jr-motion-frame';
    const geometry={left:100*frame.cx/384+'%',top:100*frame.cy/480+'%',width:100*frame.width/384+'%',height:100*frame.height/480+'%',transform:'translate(-50%,-50%) rotate('+frame.angle+'deg)'};
    Object.assign(viewport.style,geometry);root.append(viewport);
    const control=document.createElement('div');control.className='jr-motion-keys';Object.assign(control.style,geometry);
    const toggle=document.createElement('button');toggle.type='button';toggle.dataset.jrPlay=live?'live':'video';
    const badge=document.createElement('span');badge.className='jr-film-badge';badge.ariaHidden='true';toggle.append(badge);
    toggle.setAttribute('aria-pressed','false');control.append(toggle);root.append(control);host.append(root);
    const sound=document.createElement('button');sound.type='button';sound.className='jr-film-sound';
    const seek=document.createElement('input');seek.type='range';seek.className='jr-film-seek';seek.min=0;seek.max=1;seek.step=.01;seek.value=0;seek.setAttribute('aria-label','视频进度');
    let video=null,overlay=null,resizeGuard=null,watch=null,token=0,displayed='';
    if(!live)control.append(sound,seek);
    const instance={root,source,reset};mounted.set(host,instance);
    const label=media.title||kind;
    function paintState(state){
      root.dataset.state=state;
      const playing=state==='playing',loading=state==='loading';
      toggle.setAttribute('aria-pressed',String(playing));
      toggle.setAttribute('aria-label',(playing?(live?'停止':'暂停'):loading?'取消载入':'播放')+kind+'：'+label);
      const elapsed=video&&state!=='still'&&Number.isFinite(video.duration)?time(video.currentTime):'';
      const copy=(playing?'Ⅱ':loading?'…':'▶')+' '+(live?'LIVE':elapsed||media.duration||'视频');
      if(copy!==displayed){displayed=copy;badge.textContent=copy}
      if(!live&&video){
        sound.textContent=video.muted?'静音':'有声';sound.setAttribute('aria-label',video.muted?'打开视频声音':'静音视频');
        if(Number.isFinite(video.duration)){seek.max=video.duration;seek.value=video.currentTime;seek.setAttribute('aria-valuetext',time(video.currentTime)+' / '+time(video.duration))}
      }
    }
    function reset(){
      token++;if(current===instance)current=null;
      watch?.disconnect();watch=null;resizeGuard?.disconnect();resizeGuard=null;
      if(video){const v=video;video=null;v.onended=v.onplaying=v.onpause=v.ontimeupdate=v.onerror=null;v.pause();v.removeAttribute('src');v.load();v.remove()}
      overlay?.remove();overlay=null;paintState('still');
    }
    function blocked(){
      if(!root.isConnected||document.hidden)return true;
      const dialog=[...document.querySelectorAll('dialog[open]')];
      return dialog.length&&!dialog.at(-1).contains(root);
    }
    async function start(){
      if(current&&current!==instance)current.reset();current=instance;
      const id=++token;paintState('loading');
      try{
        const src=media.file?await fileURL(media.file):mediaArt[media.clip];
        if(id!==token||blocked()){if(id===token)reset();return}
        if(!src)throw Error('missing');
        const v=document.createElement('video');video=v;v.playsInline=true;v.setAttribute('webkit-playsinline','');v.disablePictureInPicture=true;v.muted=live;v.defaultMuted=live;v.preload='auto';v.tabIndex=-1;v.ariaHidden='true';
        v.className='jr-inline-video';v.style.objectFit=frame.fit;v.poster=media.poster||mediaArt[media.cover]||'';
        overlay=makeOverlay();overlay.className='jr-motion-overlay';overlay.ariaHidden='true';root.insertBefore(overlay,control);
        document.querySelectorAll('video,audio').forEach(other=>{if(!other.paused)other.pause()});
        viewport.append(v);
        v.onplaying=()=>{if(id===token)paintState('playing')};v.ontimeupdate=()=>{if(id===token&&!v.paused)paintState('playing')};
        v.onpause=()=>{if(id===token&&!v.ended&&root.dataset.state!=='loading')paintState('paused')};v.onended=reset;
        v.onerror=()=>{if(id===token){reset();toast('这段影像暂时无法播放，点按可重试')}};
        watch=new MutationObserver(()=>{if(blocked())reset()});
        watch.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden']});
        if(window.IntersectionObserver){
          resizeGuard=new IntersectionObserver(entries=>{if(id===token&&!entries[0].isIntersecting)reset()});
          resizeGuard.observe(viewport);
        }
        v.src=src;await v.play();if(id===token)paintState('playing');
      }catch{if(id===token){reset();toast('找不到可播放的影像，请检查本机原片后重试')}}
    }
    toggle.onclick=async e=>{
      e.stopPropagation();
      if(root.dataset.state==='loading'){reset();return}
      if(!video){await start();return}
      if(live){reset();return}
      if(!video.paused){video.pause();paintState('paused')}
      else{try{await video.play()}catch{reset()}}
    };
    sound.onclick=e=>{e.stopPropagation();if(video){video.muted=!video.muted;paintState(video.paused?'paused':'playing')}};
    seek.oninput=()=>{if(video&&Number.isFinite(video.duration)){video.currentTime=Math.min(video.duration,Number(seek.value));paintState(video.paused?'paused':'playing')}};
    for(const e of ['pointerdown','pointerup','pointermove','keydown','click'])control.addEventListener(e,ev=>ev.stopPropagation());
    paintState('still');
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)current?.reset()});
  window.addEventListener('pagehide',()=>current?.reset());
  document.addEventListener('play',e=>{if(current&&!current.root.contains(e.target))current.reset()},true);
  return {remember,mount,sourceFor:canvas=>sources.get(canvas),stop:()=>current?.reset()};
})();

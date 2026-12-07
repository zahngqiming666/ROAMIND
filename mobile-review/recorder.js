/* One playback control and one preference hierarchy for the timeline and books. */
var RoamindRecorder=(()=>{
 const key='roamind.recorder.v1';
 const styles={classic:{name:'黄铜随身听',note:'旧时金属与暖色屏幕'},cassette:{name:'奶油磁带机',note:'机械按键与双轮磁带'},reel:{name:'胡桃木盘带机',note:'木纹机身与指针电平'}};
 const widths={auto:'自动适应',wide:'宽版',narrow:'窄版'},records=new Map(),players=new Set(),operations=new WeakMap();let serial=0,scheduled=false;
 const defaults={style:'classic',width:'auto'};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const valid=p=>{const o={};if(p&&Object.hasOwn(styles,p.style))o.style=p.style;if(p&&Object.hasOwn(widths,p.width))o.width=p.width;return o};
 function load(){try{const p=JSON.parse(localStorage.getItem(key));if(p&&typeof p==='object')return {version:1,global:{...defaults,...valid(p.global)},books:p.books&&typeof p.books==='object'?p.books:{},moments:p.moments&&typeof p.moments==='object'?p.moments:{}}}catch{}return {version:1,global:{...defaults},books:{},moments:{}}}
 function preference({scope='global',bookId='',momentId=''}={}){const p=load();return scope==='book'?valid(p.books[bookId]):scope==='moment'?valid(p.moments[momentId]):p.global}
 function resolve({bookId='',momentId=''}={}){const p=load(),book=valid(p.books[bookId]),moment=valid(p.moments[momentId]);return {...p.global,...book,...moment,source:Object.keys(moment).length?'moment':Object.keys(book).length?'book':'global'}}
 function setPreference(options={},value={}){
  const p=load(),scope=options.scope||'global',v=valid(value);if(!['global','book','moment'].includes(scope))return false;
  if(scope==='global')p.global={...defaults,...v};else{const id=scope==='book'?options.bookId:options.momentId;if(typeof id!=='string'||!id||id.length>220||['__proto__','constructor','prototype'].includes(id))return false;const table=scope==='book'?p.books:p.moments;if(Object.keys(v).length)table[id]=v;else delete table[id]}
  try{localStorage.setItem(key,JSON.stringify(p))}catch{return false}refresh();window.dispatchEvent(new CustomEvent('roamind:recorderchange',{detail:{scope,bookId:options.bookId||'',momentId:options.momentId||''}}));return true;
 }
 function markup(moment,options={}){
  const id=String(moment?.id||''),bookId=String(options.bookId||moment?.bookId||''),setting={...resolve({momentId:id,bookId}),...(options.style&&Object.hasOwn(styles,options.style)?{style:options.style}:{}),...(options.width&&Object.hasOwn(widths,options.width)?{width:options.width}:{})};
  const token='rec-'+(++serial),title=moment?.title||'沿途的一段声音',art=options.art||((typeof mediaArt!=='undefined')?mediaArt:{}),duration=moment?.duration||'';
  records.set(token,{moment:{...moment},bookId,options});
  const waves=[25,51,35,72,47,90,62,100,58,78,44,68,36,57,24];
  return '<div class="rec-wrap"><div class="rec-device rm-recorder" data-no-page-turn="true" data-recorder-key="'+token+'" data-recorder-style="'+setting.style+'" data-recorder-width="'+setting.width+'" data-recorder-moment="'+esc(id)+'" data-recorder-book="'+esc(bookId)+'"'+(options.preview?' data-preview="true"':'')+' aria-label="录音：'+esc(title)+'">'+
   '<img class="rec-classic-face" src="'+esc(art.recorder||'')+'" alt="" draggable="false">'+
   '<div class="rec-body" aria-hidden="true"><i class="rec-screw rec-screw-a"></i><i class="rec-screw rec-screw-b"></i><i class="rec-screw rec-screw-c"></i><i class="rec-screw rec-screw-d"></i><span class="rec-brand">ROAMIND · SOUND</span><div class="rec-reels"><i></i><i></i></div><div class="rec-meter"><span>−20　−10　0　+3</span><i></i></div><div class="rec-grille"></div><div class="rec-keys"><i></i><i></i><i></i></div></div>'+
   '<div class="rec-display rm-lcd"><span class="rec-led" aria-hidden="true"></span><b>'+esc(title)+'</b><span class="rec-display-foot"><i class="rec-wave" aria-hidden="true">'+waves.map(h=>'<i style="height:'+h+'%"></i>').join('')+'</i><em>'+esc(duration||'00:00')+'</em></span><span class="rec-progress" aria-hidden="true"><i></i></span></div>'+
   '<'+(options.preview?'span aria-hidden="true"':'button type="button" data-recorder-play aria-pressed="false" aria-label="播放录音：'+esc(title)+'"')+' class="rec-play"><span class="rec-well" aria-hidden="true"></span><span class="rec-disk" aria-hidden="true"><img class="rec-disk-img" src="'+esc(art.recorder||'')+'" alt="" draggable="false"></span><i aria-hidden="true"></i><span class="rec-sr">播放录音</span></'+(options.preview?'span':'button')+'><span class="rec-status" role="status" aria-live="polite"></span></div>'+
   (options.showMemo!==false&&moment?.body?'<p class="rec-memo">'+esc(moment.body)+'</p>':'')+'</div>';
 }
 function mount(host,moment,options={}){if(!host)return;destroy(host);host.innerHTML=markup(moment,options);return host.querySelector('.rec-device')}
 const clock=value=>Number.isFinite(value)?String(Math.floor(value/60)).padStart(2,'0')+':'+String(Math.floor(value)%60).padStart(2,'0'):'00:00';
 const releaseTimers=new WeakMap();
 function clearReleaseTimer(device){const t=releaseTimers.get(device);if(t){clearTimeout(t);releaseTimers.delete(device)}}
 function releaseLatch(device,playSound=true){
  clearReleaseTimer(device);
  const wasLatched=device.dataset.latched==='true';
  device.dataset.latched='false';
  device.dataset.playing='false';
  device.setAttribute('aria-pressed','false');
  const b=device.querySelector('[data-recorder-play]'),title=device.querySelector('.rec-display b')?.textContent||'';
  if(b){b.setAttribute('aria-pressed','false');b.setAttribute('aria-label','播放录音：'+title);const sr=b.querySelector('.rec-sr');if(sr)sr.textContent='播放录音';}
  if(wasLatched&&playSound)window.RoamindTactile?.tapeRelease?.();
 }
 function sync(device,audio,eventName=''){
  if(!device.isConnected){audio.pause();players.delete(audio);return}
  const active=!audio.paused&&!audio.ended;
  if(eventName==='ended'){
   /* Keep button latched for a brief 140ms mechanical beat after audio ends, then pop up with spring snap. */
   device.style.setProperty('--rec-progress','100%');
   clearReleaseTimer(device);
   releaseTimers.set(device,setTimeout(()=>{
    releaseTimers.delete(device);
    if(!device.isConnected)return;
    device.style.setProperty('--rec-progress','0%');
    releaseLatch(device,true);
    if(Number.isFinite(audio.duration))device.querySelector('.rec-display em').textContent=clock(audio.duration);
   },140));
   return;
  }
  if(eventName==='pause'&&!audio.ended&&device.dataset.priming!=='true'){
   releaseLatch(device,true);
  }else if(active){
   clearReleaseTimer(device);
   device.dataset.latched='true';
   device.dataset.playing='true';
   device.setAttribute('aria-pressed','true');
   const b=device.querySelector('[data-recorder-play]'),title=device.querySelector('.rec-display b').textContent;
   if(b){b.setAttribute('aria-pressed','true');b.setAttribute('aria-label','暂停录音：'+title);const sr=b.querySelector('.rec-sr');if(sr)sr.textContent='暂停录音';}
  }
  const dur=Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:0;
  const pct=dur?(audio.ended?0:Math.min(100,Math.max(0,(audio.currentTime/dur)*100))):0;
  device.style.setProperty('--rec-progress',pct.toFixed(1)+'%');
  const value=active||audio.currentTime>0?audio.currentTime:audio.duration;
  if(Number.isFinite(value))device.querySelector('.rec-display em').textContent=clock(value);
 }
 async function toggle(device){
  if(!device||device.dataset.preview==='true')return;
  const record=records.get(device.dataset.recorderKey),button=device.querySelector('[data-recorder-play]'),status=device.querySelector('.rec-status');
  if(!record||!button||button.disabled)return;
  let audio=device.querySelector('audio');const pending=operations.get(device);
  if(pending){
   clearTimeout(pending.hintTimer);clearTimeout(pending.delayTimer);pending.cancelled=true;operations.delete(device);
   delete device.dataset.priming;audio?.pause();delete device.dataset.busy;button.removeAttribute('aria-busy');status.textContent='';
   releaseLatch(device,true);return;
  }
  if(device.dataset.latched==='true'||(audio&&!audio.paused)){
   clearReleaseTimer(device);
   if(audio&&!audio.paused)audio.pause();
   else releaseLatch(device,true);
   return;
  }
  /* Stage 1: Immediately latch button ALL the way down + play punchy mechanical press sound & haptic. */
  clearReleaseTimer(device);
  const pressedAt=performance.now();
  device.dataset.latched='true';
  window.RoamindTactile?.tapePress?.();
  const operation={cancelled:false,hintTimer:0,delayTimer:0};operations.set(device,operation);
  device.dataset.busy='true';button.setAttribute('aria-busy','true');status.textContent='';
  operation.hintTimer=setTimeout(()=>{if(operations.get(device)===operation&&device.isConnected)status.textContent='正在读取声音…';},520);
  try{
   if(!audio){
    const m=record.moment;const file=m.file||m.attachments?.find(a=>a.kind==='audio'&&a.file)?.file;const src=file?await fileURL(file):((typeof mediaArt!=='undefined')?mediaArt[m.clip||m.soundClip]:'');
    if(!device.isConnected||operations.get(device)!==operation)return;if(!src)throw Error('本机没有找到这段录音');audio=document.createElement('audio');audio.preload='auto';audio.src=src;audio.setAttribute('aria-label',m.title||'录音');device.append(audio);players.add(audio);
    for(const name of ['play','pause','ended','timeupdate','loadedmetadata'])audio.addEventListener(name,()=>sync(device,audio,name));
    audio.addEventListener('error',()=>{status.textContent='录音暂时无法读取，轻点播放键重试。';device.style.setProperty('--rec-progress','0%');releaseLatch(device,true);audio.remove();players.delete(audio)});
   }
   document.querySelectorAll('audio,video').forEach(other=>{if(other!==audio&&!other.paused)other.pause()});
   if(audio.ended)audio.currentTime=0;
   /* Unlock audio playback cleanly inside the user gesture, then wait the 260ms mechanical beat before sound begins. */
   device.dataset.priming='true';
   try{audio.volume=0;await audio.play();audio.pause();audio.currentTime=0;audio.volume=1;}catch{audio.volume=1;}
   delete device.dataset.priming;
   if(!device.isConnected||operations.get(device)!==operation)return;
   const remain=Math.max(0,260-(performance.now()-pressedAt));
   if(remain>0){
    await new Promise(resolve=>{operation.delayTimer=setTimeout(resolve,remain)});
   }
   if(!device.isConnected||operations.get(device)!==operation)return;
   await audio.play();
   if(!device.isConnected){audio.pause();return}
   if(operations.get(device)!==operation)return;
   clearTimeout(operation.hintTimer);status.textContent='';sync(device,audio,'play');
  }catch(e){
   clearTimeout(operation.hintTimer);delete device.dataset.priming;
   if(operations.get(device)===operation){
    status.textContent=e.message==='本机没有找到这段录音'?e.message:'未能播放，轻点播放键重试。';
    releaseLatch(device,true);
   }
   if(audio&&!audio.isConnected)players.delete(audio);
  }finally{
   clearTimeout(operation.hintTimer);clearTimeout(operation.delayTimer);
   if(operations.get(device)===operation){operations.delete(device);delete device.dataset.busy;button.removeAttribute('aria-busy')}
  }
 }
 function destroy(host){for(const a of host.querySelectorAll('.rec-device audio')){a.pause();a.removeAttribute('src');a.load();players.delete(a)}for(const d of host.querySelectorAll('[data-recorder-key]'))records.delete(d.dataset.recorderKey)}
 function refresh(){if(typeof document==='undefined')return;document.querySelectorAll('[data-recorder-key]').forEach(d=>{const r=records.get(d.dataset.recorderKey);if(!r||r.options.preview)return;const p=resolve({bookId:r.bookId,momentId:r.moment.id});d.dataset.recorderStyle=p.style;d.dataset.recorderWidth=p.width})}
 async function openSettings(options={}){
  if(window.RoamindEditorGuard?.active){if(!await RoamindEditorGuard.requestLeave('recorder-settings'))return;await closeSheet()}
  const scope=options.scope||'global',id=scope==='book'?options.bookId:options.momentId;
  if(scope!=='global'&&!id){if(typeof toast==='function')toast('请先选择一本手账或一个片刻');return}
  const own=preference(options),draft={style:own.style||(scope==='global'?'classic':'inherit'),width:own.width||(scope==='global'?'auto':'inherit')};
  const title=scope==='book'?'这本手账的录音机':scope==='moment'?'这个片刻的录音机':'录音机外观';
  const inherited=scope==='moment'?'跟随手账或全局':scope==='book'?'跟随全局':'';
  const sample={id:'recorder-preview',title:'把沿途的声音收好',duration:'00:26'};
  const html='<section class="rec-settings"><p class="rec-setting-note">'+(scope==='global'?'为新片刻选择喜欢的录音机；单本手账和单个片刻可另选外观。':inherited+'，或为这里单独留一台喜欢的录音机。')+'</p><div class="rec-style-choices" role="group" aria-label="录音机实体风格">'+(scope!=='global'?'<button type="button" data-rec-style="inherit" aria-pressed="'+(draft.style==='inherit')+'"><strong>'+inherited+'</strong><small>使用上一级的外观选择</small></button>':'')+Object.entries(styles).map(([name,s])=>'<button type="button" data-rec-style="'+name+'" aria-pressed="'+(draft.style===name)+'"><span class="rec-preview">'+markup(sample,{style:name,width:'wide',preview:true,showMemo:false})+'</span><strong>'+s.name+'</strong><small>'+s.note+'</small></button>').join('')+'</div><label class="rec-width-label">机身宽窄<select data-rec-width>'+((scope!=='global'?'<option value="inherit">'+inherited+'</option>':'')+Object.entries(widths).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join(''))+'</select></label><p class="rec-setting-note">自动适应会随可用宽度切换；宽版适合横向展示，窄版适合手机书页。</p><p class="ui-status" role="status"></p><button type="button" class="rec-save" data-rec-save>保存外观</button></section>';
  openSheet(title,html,h=>{
   const select=h.querySelector('[data-rec-width]'),status=h.querySelector('.rec-settings > [role=status]'),save=h.querySelector('[data-rec-save]');select.value=draft.width;
   h.querySelectorAll('[data-rec-style]').forEach(b=>b.onclick=()=>{draft.style=b.dataset.recStyle;h.querySelectorAll('[data-rec-style]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));save.disabled=false;status.textContent=''});
   select.onchange=()=>{draft.width=select.value;save.disabled=false;status.textContent=''};
   save.onclick=()=>{if(!setPreference(options,draft)){status.textContent='未能保存外观，原有选择仍保留。';return}status.textContent='外观已保存，录音内容保持不变。';save.disabled=true;options.onChange?.(resolve(options))};
  },{kind:'recorder-settings',back:options.back});
 }
 if(typeof document!=='undefined'){
  const sized=new Set(),sizes=new ResizeObserver(entries=>{for(const {target:d,contentRect:r} of entries)d.dataset.recorderDensity=r.width<=245?'narrow':'wide'});
  document.addEventListener('pointerdown',e=>{
   const button=e.target.closest?.('.rec-device:not([data-preview=true]) [data-recorder-play]');
   if(!button||!e.isPrimary)return;
   window.RoamindTactile?.haptic?.(7);
  },{passive:true});
  document.addEventListener('click',e=>{
   const button=e.target.closest?.('.rec-device:not([data-preview=true]) [data-recorder-play]');
   if(!button)return;
   e.preventDefault();e.stopPropagation();
   toggle(button.closest('.rec-device'));
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)players.forEach(a=>a.pause())});window.addEventListener('pagehide',()=>players.forEach(a=>a.pause()));window.addEventListener('storage',e=>{if(e.key===key)refresh()});
  new MutationObserver(()=>{if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;for(const a of players)if(!a.isConnected){a.pause();players.delete(a)}for(const d of sized)if(!d.isConnected){sizes.unobserve(d);sized.delete(d);records.delete(d.dataset.recorderKey)}document.querySelectorAll('.rec-device').forEach(d=>{if(!sized.has(d)){sized.add(d);sizes.observe(d)}})})}).observe(document.documentElement,{childList:true,subtree:true});
 }
 return {key,styles,widths,defaults,preference,resolve,setPreference,markup,mount,openSettings,refresh,destroy};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoamindRecorder;

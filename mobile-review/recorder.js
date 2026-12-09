/* One playback control and one preference hierarchy for the timeline and books. */
var RoamindRecorder=(()=>{
 const key='roamind.recorder.v1';
 const styles=RoamindRecorderFace.styles;
 const widths={auto:'自动适应',wide:'宽版',narrow:'窄版'},records=new Map(),players=new Set(),operations=new WeakMap();let serial=0,latest=0,scheduled=false;
 const defaults={style:'deck',width:'auto'};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const valid=p=>{const o={};if(p&&RoamindRecorderFace.style(p.style))o.style=RoamindRecorderFace.style(p.style);if(p&&Object.hasOwn(widths,p.width))o.width=p.width;return o};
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
  const token='rec-'+(++serial),title=moment?.title||'录音',duration=moment?.duration||'';
  if(!options.preview)records.set(token,{moment:{...moment},bookId,options});
  return '<div class="rec-wrap"><div class="rec-device" data-no-page-turn="true" data-recorder-key="'+token+'" data-recorder-style="'+setting.style+'" data-recorder-width="'+setting.width+'"'+(options.inline?' data-recorder-inline="true"':'')+(options.preview?' data-preview="true"':'')+'>'+
   RoamindRecorderFace.markup({title,duration,preview:options.preview})+'</div>'+
   (options.showMemo!==false&&moment?.body?'<p class="rec-memo">'+esc(moment.body)+'</p>':'')+'</div>';
 }
 function mount(host,moment,options={}){if(!host)return;destroy(host);host.innerHTML=markup(moment,options);return host.querySelector('.rec-device')}
 async function toggle(device){
  if(!device||device.dataset.preview==='true')return;
  const record=records.get(device.dataset.recorderKey),button=device.querySelector('[data-recorder-play]'),status=device.querySelector('.rec-status');
  if(!record||!button||button.disabled)return;
  let audio=device.querySelector('audio');const pending=operations.get(device);
  if(pending){operations.delete(device);audio?.pause();button.removeAttribute('aria-busy');return}
  if(audio&&!audio.paused){audio.pause();RoamindRecorderFace.reflect(device,audio);window.RoamindTactile?.tapeRelease?.();return}
  const operation={sequence:++latest};operations.set(device,operation);button.setAttribute('aria-busy','true');status.textContent='';
  window.RoamindTactile?.tapePress?.();
  try{
   if(!audio){
    const m=record.moment,file=m.file||m.attachments?.find(a=>a.kind==='audio'&&a.file)?.file;
    let src=file?await fileURL(file):mediaArt[m.clip||m.soundClip];
    if(!src)throw Error('本机没有找到这段录音');
    // Bundled clips also need random access on WebViews that serve assets without byte ranges.
    let ownedURL='';
    if(!file&&!/^(data:|blob:)/.test(src)){
     const response=await fetch(src);if(!response.ok)throw Error('本机没有找到这段录音');
     const recording=await response.blob();
     if(!device.isConnected||operations.get(device)!==operation||operation.sequence!==latest)return;
     src=ownedURL=URL.createObjectURL(recording);
    }
    if(!device.isConnected||operations.get(device)!==operation||operation.sequence!==latest)return;
    audio=document.createElement('audio');audio.preload='auto';audio.src=src;audio.dataset.ownedUrl=ownedURL;
    audio.setAttribute('aria-label',m.title||'录音');device.append(audio);players.add(audio);
    for(const name of ['play','pause','ended','timeupdate','loadedmetadata','durationchange','seeked']){
     audio.addEventListener(name,()=>{if(device.isConnected)RoamindRecorderFace.reflect(device,audio);else audio.pause()});
    }
    audio.addEventListener('error',()=>{if(!players.has(audio))return;status.textContent='录音暂时无法读取，轻点播放键重试。';audio.pause();RoamindRecorderFace.reflect(device,audio);release(audio);audio.remove()});
    device.querySelector('[data-rec-seek]').oninput=e=>{if(Number.isFinite(audio.duration))audio.currentTime=Number(e.target.value)*audio.duration/1000};
   }
   document.querySelectorAll('audio,video').forEach(other=>{if(other!==audio&&!other.paused)other.pause()});
   if(audio.ended)audio.currentTime=0;
   await audio.play();
   if(!device.isConnected||operation.sequence!==latest||operations.get(device)!==operation){if(!device.isConnected||operations.get(device)===operation||!operations.has(device))audio.pause();return}
   RoamindRecorderFace.reflect(device,audio);
  }catch(error){
   if(operations.get(device)===operation)status.textContent=error.message==='本机没有找到这段录音'?error.message:'未能播放，轻点播放键重试。';
  }finally{
   if(operations.get(device)===operation){operations.delete(device);button.removeAttribute('aria-busy')}
  }
 }
 function release(audio){
  players.delete(audio);audio.pause();audio.removeAttribute('src');audio.load();
  if(audio.dataset.ownedUrl){URL.revokeObjectURL(audio.dataset.ownedUrl);delete audio.dataset.ownedUrl}
 }
 function destroy(host){for(const a of host.querySelectorAll('.rec-device audio'))release(a);for(const d of host.querySelectorAll('[data-recorder-key]'))records.delete(d.dataset.recorderKey)}
 function refresh(){if(typeof document==='undefined')return;document.querySelectorAll('[data-recorder-key]').forEach(d=>{const r=records.get(d.dataset.recorderKey);if(!r||r.options.preview)return;const p=resolve({bookId:r.bookId,momentId:r.moment.id});d.dataset.recorderStyle=p.style;d.dataset.recorderWidth=p.width})}
 async function openSettings(options={}){
  if(window.RoamindEditorGuard?.active){if(!await RoamindEditorGuard.requestLeave('recorder-settings'))return;await closeSheet()}
  const scope=options.scope||'global',id=scope==='book'?options.bookId:options.momentId;
  if(scope!=='global'&&!id){if(typeof toast==='function')toast('请先选择一本手账或一个片刻');return}
  const own=preference(options),draft={style:own.style||(scope==='global'?defaults.style:'inherit'),width:own.width||(scope==='global'?'auto':'inherit')};
  const title=scope==='book'?'这本手账的录音机':scope==='moment'?'这个片刻的录音机':'录音机外观';
  const inherited=scope==='moment'?'跟随手账或全局':scope==='book'?'跟随全局':'';
  const sample={id:'recorder-preview',title:'录音预览',duration:'00:26'};
  const html='<section class="rec-settings">'+(scope==='global'?'<p class="rec-setting-note">手账和片刻可单独更改录音机外观。</p>':'')+'<div class="rec-style-choices" role="group" aria-label="录音机款式">'+(scope!=='global'?'<button type="button" data-rec-style="inherit" aria-pressed="'+(draft.style==='inherit')+'"><strong>'+inherited+'</strong></button>':'')+Object.entries(styles).map(([name,s])=>'<button type="button" data-rec-style="'+name+'" aria-pressed="'+(draft.style===name)+'"><span class="rec-preview">'+markup(sample,{style:name,width:'wide',preview:true,showMemo:false})+'</span><strong>'+s.name+'</strong></button>').join('')+'</div><label class="rec-width-label">机身宽度<select data-rec-width>'+((scope!=='global'?'<option value="inherit">'+inherited+'</option>':'')+Object.entries(widths).map(([v,label])=>'<option value="'+v+'">'+label+'</option>').join(''))+'</select></label><p class="rec-setting-note">选择「自动适应」会随屏幕宽度调整。</p><p class="ui-status" role="status"></p><button type="button" class="rec-save" data-rec-save>保存外观</button></section>';
  openSheet(title,html,h=>{
   const select=h.querySelector('[data-rec-width]'),status=h.querySelector('.rec-settings > [role=status]'),save=h.querySelector('[data-rec-save]');select.value=draft.width;
   h.querySelectorAll('[data-rec-style]').forEach(b=>b.onclick=()=>{draft.style=b.dataset.recStyle;h.querySelectorAll('[data-rec-style]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));save.disabled=false;status.textContent=''});
   select.onchange=()=>{draft.width=select.value;save.disabled=false;status.textContent=''};
   save.onclick=()=>{if(!setPreference(options,draft)){status.textContent='未能保存外观，原有选择仍保留。';return}status.textContent='录音机外观已保存。';save.disabled=true;options.onChange?.(resolve(options))};
  },{kind:'recorder-settings',back:options.back});
 }
 if(typeof document!=='undefined'){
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
  const stop=()=>{
   latest++;
   for(const d of document.querySelectorAll('[data-recorder-key]')){
    operations.delete(d);d.querySelector('[data-recorder-play]')?.removeAttribute('aria-busy');
   }
   players.forEach(a=>a.pause());
  };
  document.addEventListener('play',e=>{if(!e.target.closest?.('[data-recorder-key]')){latest++;players.forEach(a=>a.pause())}},true);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});window.addEventListener('pagehide',stop);
  window.addEventListener('storage',e=>{if(e.key===key)refresh()});
  new MutationObserver(()=>{
   if(scheduled)return;scheduled=true;queueMicrotask(()=>{
    scheduled=false;for(const a of players)if(!a.isConnected)release(a);
    const live=new Set([...document.querySelectorAll('[data-recorder-key]')].map(d=>d.dataset.recorderKey));
    for(const token of records.keys())if(!live.has(token))records.delete(token);
   });
  }).observe(document.documentElement,{childList:true,subtree:true});
 }
 return {key,styles,widths,defaults,preference,resolve,setPreference,markup,mount,openSettings,refresh,destroy};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoamindRecorder;

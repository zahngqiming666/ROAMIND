/* Shared physical controls for a moment, a book page and its offline edition. */
var RoamindRecorderFace=(()=>{
 const styles={classic:{name:'黄铜随身听',note:'黄铜圆键与暖色显示窗'},deck:{name:'原野磁带录音机',note:'机械播放键与透明双轮磁带仓'}};
 const style=value=>value==='cassette'||value==='reel'?'deck':Object.hasOwn(styles,value)?value:'';
 const clock=value=>{const n=Math.max(0,Math.floor(Number(value)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')};
 const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function markup({title,duration='',preview=false,offline=false}){
  const label=escape(title||'本页录音'),length=escape(duration);
  const key=preview?'<span class="rec-play" aria-hidden="true"></span>':'<button type="button" class="rec-play" '+(offline?'data-wxf-sound':'data-recorder-play')+' aria-pressed="false" aria-label="播放录音：'+label+'"><i aria-hidden="true"></i></button>';
  return '<div class="rec-chassis">'+key+'<div class="rec-display"><b>'+label+'</b><em>'+(length||'旅途录音')+'</em></div></div>'+
   (preview?'':'<div class="rec-transport"><time data-rec-elapsed>0:00</time><input type="range" data-rec-seek min="0" max="1000" step="1" value="0" disabled aria-label="录音播放进度"><time data-rec-total>'+(length||'—:—')+'</time></div><span class="rec-status" role="status" aria-live="polite"></span>');
 }
 function reflect(device,audio){
  const b=device.querySelector('.rec-play'),seek=device.querySelector('[data-rec-seek]');
  if(!b||!seek)return;
  const playing=!audio.paused&&!audio.ended,duration=Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:0;
  device.dataset.playing=String(playing);
  b.setAttribute('aria-pressed',String(playing));b.setAttribute('aria-label',(playing?'暂停录音：':'播放录音：')+device.querySelector('.rec-display b').textContent);
  seek.disabled=!duration;const elapsed=clock(audio.currentTime),total=duration?clock(duration):device.querySelector('[data-rec-total]').textContent;
  seek.value=duration?Math.round(Math.min(1,audio.currentTime/duration)*1000):0;seek.style.setProperty('--played',Number(seek.value)/10+'%');
  seek.setAttribute('aria-valuetext',elapsed+' / '+total);device.querySelector('[data-rec-elapsed]').textContent=elapsed;
  if(duration)device.querySelector('[data-rec-total]').textContent=total;
 }
 return {styles,style,markup,reflect};
})();

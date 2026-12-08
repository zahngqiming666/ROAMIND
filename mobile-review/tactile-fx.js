/* Authentic Web Audio mechanical micro-acoustics and tactile haptic feedback. */
window.RoamindTactile=(()=>{
 'use strict';
 const offline=document.body?.dataset.folioOffline==='true';
 const KEY=offline?'roamind.folio-sound.v1':'roamind.tactile-sound.v1';
 let ctx=null,noiseBuffer=null,localPreference=null,activePaper=null;
 const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 function isEnabled(){
  if(localPreference!==null)return localPreference;
  try{const v=localStorage.getItem(KEY);return v===null?!offline:v!=='0'}catch{return !offline}
 }
 function setEnabled(on){
  localPreference=Boolean(on);
  try{localStorage.setItem(KEY,on?'1':'0')}catch{}
  if(!on)stopPaper();
  return localPreference;
 }
 function toggle(){return setEnabled(!isEnabled())}
 function haptic(pattern=10){
  if(reduced())return;
  try{if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function')navigator.vibrate(pattern);}catch{}
 }
 function audioCtx(){
  if(!isEnabled())return null;
  const Ctor=window.AudioContext||window.webkitAudioContext;
  if(!Ctor)return null;
  if(!ctx)try{ctx=new Ctor();}catch{return null;}
  if(ctx.state==='suspended')try{ctx.resume().catch(()=>{})}catch{}
  return ctx;
 }
 function noise(ac){
  if(noiseBuffer&&noiseBuffer.sampleRate===ac.sampleRate)return noiseBuffer;
  const len=Math.floor(ac.sampleRate*0.32),buf=ac.createBuffer(1,len,ac.sampleRate),data=buf.getChannelData(0);
  let last=0;
  for(let i=0;i<len;i++){
   const white=Math.random()*2-1;
   last=(last+0.07*white)/1.07;
   data[i]=white*0.58+last*1.45;
  }
  noiseBuffer=buf;
  return buf;
 }
 /* Clear, punchy two-stage mechanical cassette PLAY press + brief reel motor engage. */
 function tapePress(){
  haptic([18,18,12]);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   /* Stage 1: Crisp metallic keycap initial click ("KA") */
   const snap=ac.createBufferSource();snap.buffer=noise(ac);
   const f1=ac.createBiquadFilter();f1.type='bandpass';f1.frequency.setValueAtTime(2450,now);f1.Q.value=2.1;
   const g1=ac.createGain();g1.gain.setValueAtTime(0.0001,now);g1.gain.linearRampToValueAtTime(0.42,now+0.003);g1.gain.exponentialRampToValueAtTime(0.0001,now+0.026);
   snap.connect(f1).connect(g1).connect(ac.destination);snap.start(now);snap.stop(now+0.032);

   const ping=ac.createOscillator(),gp=ac.createGain();
   ping.type='square';ping.frequency.setValueAtTime(1620,now);ping.frequency.exponentialRampToValueAtTime(410,now+0.018);
   gp.gain.setValueAtTime(0.0001,now);gp.gain.linearRampToValueAtTime(0.16,now+0.002);gp.gain.exponentialRampToValueAtTime(0.0001,now+0.022);
   ping.connect(gp).connect(ac.destination);ping.start(now);ping.stop(now+0.026);

   /* Stage 2: Solid latch-lock mechanical bottom-out ("DA") */
   const thud=ac.createOscillator(),gt=ac.createGain();
   thud.type='triangle';thud.frequency.setValueAtTime(295,now+0.02);thud.frequency.exponentialRampToValueAtTime(74,now+0.088);
   gt.gain.setValueAtTime(0.0001,now+0.018);gt.gain.linearRampToValueAtTime(0.38,now+0.025);gt.gain.exponentialRampToValueAtTime(0.0001,now+0.098);
   thud.connect(gt).connect(ac.destination);thud.start(now+0.018);thud.stop(now+0.105);

   const body=ac.createBufferSource();body.buffer=noise(ac);
   const f2=ac.createBiquadFilter();f2.type='bandpass';f2.frequency.setValueAtTime(680,now+0.022);f2.Q.value=1.5;
   const g2=ac.createGain();g2.gain.setValueAtTime(0.0001,now+0.02);g2.gain.linearRampToValueAtTime(0.28,now+0.026);g2.gain.exponentialRampToValueAtTime(0.0001,now+0.075);
   body.connect(f2).connect(g2).connect(ac.destination);body.start(now+0.02);body.stop(now+0.082);

   /* Stage 3: Subtle reel motor spin-up during the pre-roll beat */
   const motor=ac.createOscillator(),gm=ac.createGain();
   motor.type='sawtooth';motor.frequency.setValueAtTime(96,now+0.065);motor.frequency.exponentialRampToValueAtTime(168,now+0.25);
   const mf=ac.createBiquadFilter();mf.type='lowpass';mf.frequency.setValueAtTime(340,now+0.065);
   gm.gain.setValueAtTime(0.0001,now+0.065);gm.gain.linearRampToValueAtTime(0.036,now+0.12);gm.gain.exponentialRampToValueAtTime(0.0001,now+0.26);
   motor.connect(mf).connect(gm).connect(ac.destination);motor.start(now+0.065);motor.stop(now+0.27);
  }catch{}
 }
 /* Unmistakable spring-loaded cassette STOP/END button pop-up sound. */
 function tapeRelease(){
  haptic([12,30,14]);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   /* Stage 1: Crisp spring release snap ("PA") */
   const spring=ac.createOscillator(),gs=ac.createGain();
   spring.type='triangle';spring.frequency.setValueAtTime(1480,now);spring.frequency.exponentialRampToValueAtTime(560,now+0.028);
   gs.gain.setValueAtTime(0.0001,now);gs.gain.linearRampToValueAtTime(0.24,now+0.003);gs.gain.exponentialRampToValueAtTime(0.0001,now+0.034);
   spring.connect(gs).connect(ac.destination);spring.start(now);spring.stop(now+0.038);

   const crisp=ac.createBufferSource();crisp.buffer=noise(ac);
   const f1=ac.createBiquadFilter();f1.type='bandpass';f1.frequency.setValueAtTime(1920,now+0.008);f1.Q.value=1.9;
   const g1=ac.createGain();g1.gain.setValueAtTime(0.0001,now+0.006);g1.gain.linearRampToValueAtTime(0.36,now+0.011);g1.gain.exponentialRampToValueAtTime(0.0001,now+0.056);
   crisp.connect(f1).connect(g1).connect(ac.destination);crisp.start(now+0.006);crisp.stop(now+0.062);

   /* Stage 2: Keycap top-out hollow recoil ("KA") */
   const recoil=ac.createOscillator(),gr=ac.createGain();
   recoil.type='triangle';recoil.frequency.setValueAtTime(360,now+0.024);recoil.frequency.exponentialRampToValueAtTime(118,now+0.095);
   gr.gain.setValueAtTime(0.0001,now+0.022);gr.gain.linearRampToValueAtTime(0.32,now+0.029);gr.gain.exponentialRampToValueAtTime(0.0001,now+0.102);
   recoil.connect(gr).connect(ac.destination);recoil.start(now+0.022);recoil.stop(now+0.11);
  }catch{}
 }
 // Three short friction envelopes follow the lift, flex and landing of the visible leaf.
 const stocks={
  heavy:{lift:760,flex:1300,fall:370,grain:.27,tail:.085},
  classic:{lift:1260,flex:2040,fall:660,grain:.23,tail:.062},
  crisp:{lift:1880,flex:3120,fall:1050,grain:.18,tail:.044},
  cover:{lift:450,flex:820,fall:205,grain:.32,tail:.10}
 };
 function pageWeight(page={}){
  const theme=page?.colorTheme,layout=page?.layout;
  if(['kraft','oat','matcha','rose','warm'].includes(theme)||['polaroid','scrapbook','collage','diary'].includes(layout))return 'heavy';
  if(['blueprint','slate','ink','mist'].includes(theme)||['editorial','magazine','newspaper','gallery','poster'].includes(layout))return 'crisp';
  return 'classic';
 }
 function stopPaper(){
  if(!activePaper)return;
  const nodes=activePaper;activePaper=null;
  for(const src of nodes)try{src.stop()}catch{}
 }
 function paperTurn(direction=1,weight='classic',seconds=.35){
  haptic(weight==='cover'||weight==='heavy'?8:5);
  const ac=audioCtx();if(!ac||document.hidden)return;
  stopPaper();
  const paper=stocks[weight]||stocks.classic;
  const span=Math.max(.12,Math.min(.49,seconds)),time=ac.currentTime;
  const tilt=(direction<0?.92:1)*(1+Math.random()*.055);
  const voices=new Set();activePaper=voices;
  function rustle(offset,length,hz,end,peak,rate){
   const src=ac.createBufferSource(),band=ac.createBiquadFilter(),amp=ac.createGain();
   const at=time+offset,rise=Math.min(.033,length*.2);
   src.buffer=noise(ac);src.loop=true;src.playbackRate.value=rate;
   band.type='bandpass';band.Q.value=.72;
   band.frequency.setValueAtTime(hz*tilt,at);band.frequency.exponentialRampToValueAtTime(end*tilt,at+length);
   amp.gain.setValueAtTime(.0001,at);amp.gain.exponentialRampToValueAtTime(peak,at+rise);
   amp.gain.exponentialRampToValueAtTime(.0001,at+length);
   src.connect(band).connect(amp).connect(ac.destination);voices.add(src);
   src.onended=()=>{src.disconnect();band.disconnect();amp.disconnect();voices.delete(src);if(!voices.size&&activePaper===voices)activePaper=null};
   src.start(at,Math.random()*.09);src.stop(at+length+.003);
  }
  try{
   rustle(0,span*.40,paper.flex,paper.lift,paper.grain*.46,1.1);
   rustle(span*.19,span*.68,paper.lift*.78,paper.flex,paper.grain,.89);
   rustle(span*.83,paper.tail,paper.fall*1.7,paper.fall,paper.grain*.78,.72);
  }catch{stopPaper()}
 }
 window.addEventListener('pagehide',stopPaper);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPaper()});
 /* Soft woody hardcover bump when reaching first/last page boundary. */
 function edgeBump(){
  haptic(16);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const osc=ac.createOscillator(),g=ac.createGain();
   osc.type='sine';osc.frequency.setValueAtTime(185,now);osc.frequency.exponentialRampToValueAtTime(80,now+0.055);
   g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(0.14,now+0.005);g.gain.exponentialRampToValueAtTime(0.0001,now+0.064);
   osc.connect(g).connect(ac.destination);osc.start(now);osc.stop(now+0.07);
  }catch{}
 }
 /* Crisp Leica-style mechanical dial tick for date/book rail scrubbing. */
 function dialTick(){
  haptic(5);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const osc=ac.createOscillator(),g=ac.createGain();
   osc.type='triangle';osc.frequency.setValueAtTime(2400,now);osc.frequency.exponentialRampToValueAtTime(980,now+0.01);
   g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(0.08,now+0.002);g.gain.exponentialRampToValueAtTime(0.0001,now+0.013);
   osc.connect(g).connect(ac.destination);osc.start(now);osc.stop(now+0.016);
  }catch{}
 }
 /* Crisp rubber-stamp / card flip tap. */
 function stamp(){
  haptic(10);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const osc=ac.createOscillator(),g=ac.createGain();
   osc.type='triangle';osc.frequency.setValueAtTime(290,now);osc.frequency.exponentialRampToValueAtTime(115,now+0.042);
   g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(0.12,now+0.004);g.gain.exponentialRampToValueAtTime(0.0001,now+0.05);
   osc.connect(g).connect(ac.destination);osc.start(now);osc.stop(now+0.054);
  }catch{}
 }
 return {isEnabled,setEnabled,toggle,pageWeight,preparePaper:audioCtx,stopPaper,haptic,tapePress,tapeRelease,paperTurn,edgeBump,dialTick,tick:dialTick,stamp,sealStamp:stamp};
})();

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
  /* 0.9s smooth organic pink-noise buffer (no repeating loop seam, natural paper fiber spectrum). */
  const len=Math.floor(ac.sampleRate*0.9),buf=ac.createBuffer(1,len,ac.sampleRate),data=buf.getChannelData(0);
  let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
  for(let i=0;i<len;i++){
   const w=Math.random()*2-1;
   b0=0.99886*b0+w*0.0555179;
   b1=0.99332*b1+w*0.0750759;
   b2=0.96900*b2+w*0.1538520;
   b3=0.86650*b3+w*0.3104856;
   b4=0.55000*b4+w*0.5329522;
   b5=-0.7616*b5-w*0.0168980;
   data[i]=(b0+b1+b2+b3+b4+b5+b6+w*0.5362)*0.11;
   b6=w*0.115926;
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
 // Natural, realistic cotton-paper flip & cloth-cover open (warm pink noise + gentle air-brush + soft page settle, no synth sweeps).
 const stocks={
  heavy:{hp:320,lp:2200,peak:.22,settleLp:720,settleGain:.14,dur:.21},
  classic:{hp:420,lp:2800,peak:.19,settleLp:920,settleGain:.11,dur:.18},
  crisp:{hp:580,lp:3600,peak:.16,settleLp:1200,settleGain:.09,dur:.15},
  cover:{hp:180,lp:1350,peak:.24,settleLp:460,settleGain:.17,dur:.24}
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
 function paperTurn(direction=1,weight='classic',seconds=.26){
  haptic(weight==='cover'||weight==='heavy'?7:4);
  const ac=audioCtx();if(!ac||document.hidden)return;
  stopPaper();
  const paper=stocks[weight]||stocks.classic;
  const dur=Math.max(.12,Math.min(.28,Math.min(seconds*.75,paper.dur))),time=ac.currentTime;
  const varPitch=direction<0?0.95:1.0 + (Math.random()-0.5)*0.05;
  const voices=new Set();activePaper=voices;
  function brush(offset,length,hpHz,lpHz,peak){
   const src=ac.createBufferSource();
   const hp=ac.createBiquadFilter(),lp=ac.createBiquadFilter(),amp=ac.createGain();
   const at=time+offset,attack=Math.min(.028,length*.22);
   src.buffer=noise(ac);
   src.playbackRate.value=varPitch;
   hp.type='highpass';hp.frequency.setValueAtTime(hpHz,at);
   lp.type='lowpass';lp.frequency.setValueAtTime(lpHz,at);
   lp.frequency.exponentialRampToValueAtTime(Math.max(260,lpHz*0.58),at+length);
   amp.gain.setValueAtTime(0.0001,at);
   amp.gain.linearRampToValueAtTime(peak,at+attack);
   amp.gain.exponentialRampToValueAtTime(0.0001,at+length);
   src.connect(hp).connect(lp).connect(amp).connect(ac.destination);
   voices.add(src);
   src.onended=()=>{src.disconnect();hp.disconnect();lp.disconnect();amp.disconnect();voices.delete(src);if(!voices.size&&activePaper===voices)activePaper=null};
   src.start(at,Math.random()*0.35);src.stop(at+length+0.01);
  }
  try{
   if(weight==='cover'){
    /* Soft cloth spine flex + gentle initial paper breath when opening a journal. */
    brush(0,dur*0.65,120,paper.lp,paper.peak*0.85);
    brush(dur*0.32,dur*0.68,360,2100,paper.peak*0.6);
   }else{
    /* Phase 1: Brief, dry paper slide as page lifts & flips. */
    brush(0,dur*0.72,paper.hp,paper.lp,paper.peak);
    /* Phase 2: Soft low-mid settle as the corner rests on the opposite sheet. */
    brush(dur*0.58,0.068,140,paper.settleLp,paper.settleGain);
   }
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
 /* Subtle, dry tactile tap for UI controls. */
 function dialTick(){
  haptic(5);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const src=ac.createBufferSource(),bp=ac.createBiquadFilter(),g=ac.createGain();
   src.buffer=noise(ac);
   bp.type='bandpass';bp.frequency.setValueAtTime(1450,now);bp.Q.value=1.8;
   g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(0.075,now+0.002);g.gain.exponentialRampToValueAtTime(0.0001,now+0.016);
   src.connect(bp).connect(g).connect(ac.destination);src.start(now,Math.random()*0.4);src.stop(now+0.02);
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

/* Authentic Web Audio mechanical micro-acoustics and tactile haptic feedback. */
window.RoamindTactile=(()=>{
 'use strict';
 const KEY='roamind.tactile-sound.v1';
 let ctx=null,noiseBuffer=null;
 const reduced=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
 function isEnabled(){
  try{const v=localStorage.getItem(KEY);return v===null?true:v!=='0';}catch{return true;}
 }
 function setEnabled(on){
  try{localStorage.setItem(KEY,on?'1':'0');}catch{}
  return isEnabled();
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
  if(ctx.state==='suspended')try{ctx.resume();}catch{}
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
 /* Paper-stock-aware rustle on page turn: heavy (cotton/kraft), crisp (coated/magazine), classic (default). */
 function paperTurn(direction=1,weight='classic'){
  haptic(weight==='heavy'?9:weight==='crisp'?5:7);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  const profile=weight==='heavy'
   ?{s:direction>0?660:920,m:direction>0?1480:1240,e:520,q:0.85,dur:0.175,peak:0.095}
   :weight==='crisp'
    ?{s:direction>0?1280:1760,m:direction>0?2780:2360,e:1020,q:1.35,dur:0.122,peak:0.072}
    :{s:direction>0?960:1420,m:direction>0?2250:1920,e:780,q:1.05,dur:0.145,peak:0.082};
  try{
   const src=ac.createBufferSource();src.buffer=noise(ac);
   const bp=ac.createBiquadFilter();bp.type='bandpass';
   bp.frequency.setValueAtTime(profile.s,now);bp.frequency.exponentialRampToValueAtTime(profile.m,now+profile.dur*0.34);bp.frequency.exponentialRampToValueAtTime(profile.e,now+profile.dur*0.92);
   bp.Q.value=profile.q;
   const g=ac.createGain();g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(profile.peak,now+0.026);g.gain.exponentialRampToValueAtTime(0.0001,now+profile.dur);
   src.connect(bp).connect(g).connect(ac.destination);src.start(now);src.stop(now+profile.dur+0.012);
  }catch{}
 }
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
 return {isEnabled,setEnabled,toggle,haptic,tapePress,tapeRelease,paperTurn,edgeBump,dialTick,tick:dialTick,stamp,sealStamp:stamp};
})();

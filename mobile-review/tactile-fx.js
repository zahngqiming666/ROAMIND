/* Subtle Web Audio mechanical micro-sounds and light haptic feedback. */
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
  const len=Math.floor(ac.sampleRate*0.18),buf=ac.createBuffer(1,len,ac.sampleRate),data=buf.getChannelData(0);
  let last=0;
  for(let i=0;i<len;i++){
   const white=Math.random()*2-1;
   last=(last+0.08*white)/1.08;
   data[i]=white*0.55+last*1.4;
  }
  noiseBuffer=buf;
  return buf;
 }
 /* Crisp two-stage mechanical cassette PLAY button latch-down sound. */
 function tapePress(){
  haptic(12);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const click=ac.createBufferSource();click.buffer=noise(ac);
   const hp=ac.createBiquadFilter();hp.type='bandpass';hp.frequency.setValueAtTime(1950,now);hp.Q.value=2.4;
   const cg=ac.createGain();cg.gain.setValueAtTime(0.0001,now);cg.gain.linearRampToValueAtTime(0.11,now+0.003);cg.gain.exponentialRampToValueAtTime(0.0001,now+0.022);
   click.connect(hp).connect(cg).connect(ac.destination);click.start(now);click.stop(now+0.028);

   const osc=ac.createOscillator(),og=ac.createGain();
   osc.type='triangle';osc.frequency.setValueAtTime(240,now+0.012);osc.frequency.exponentialRampToValueAtTime(88,now+0.056);
   og.gain.setValueAtTime(0.0001,now+0.01);og.gain.linearRampToValueAtTime(0.12,now+0.016);og.gain.exponentialRampToValueAtTime(0.0001,now+0.062);
   osc.connect(og).connect(ac.destination);osc.start(now+0.01);osc.stop(now+0.068);
  }catch{}
 }
 /* Authentic cassette mechanical STOP/EJECT latch spring-back sound. */
 function tapeRelease(){
  haptic([8,22,6]);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const spring=ac.createOscillator(),sg=ac.createGain();
   spring.type='sine';spring.frequency.setValueAtTime(1280,now);spring.frequency.exponentialRampToValueAtTime(540,now+0.024);
   sg.gain.setValueAtTime(0.0001,now);sg.gain.linearRampToValueAtTime(0.065,now+0.003);sg.gain.exponentialRampToValueAtTime(0.0001,now+0.028);
   spring.connect(sg).connect(ac.destination);spring.start(now);spring.stop(now+0.032);

   const snap=ac.createBufferSource();snap.buffer=noise(ac);
   const bp=ac.createBiquadFilter();bp.type='bandpass';bp.frequency.setValueAtTime(1350,now+0.014);bp.Q.value=1.8;
   const ng=ac.createGain();ng.gain.setValueAtTime(0.0001,now+0.014);ng.gain.linearRampToValueAtTime(0.095,now+0.018);ng.gain.exponentialRampToValueAtTime(0.0001,now+0.052);
   snap.connect(bp).connect(ng).connect(ac.destination);snap.start(now+0.014);snap.stop(now+0.058);

   const body=ac.createOscillator(),bg=ac.createGain();
   body.type='triangle';body.frequency.setValueAtTime(310,now+0.016);body.frequency.exponentialRampToValueAtTime(115,now+0.058);
   bg.gain.setValueAtTime(0.0001,now+0.015);bg.gain.linearRampToValueAtTime(0.09,now+0.02);bg.gain.exponentialRampToValueAtTime(0.0001,now+0.064);
   body.connect(bg).connect(ac.destination);body.start(now+0.015);body.stop(now+0.07);
  }catch{}
 }
 /* Soft cotton-paper rustle on page turn. */
 function paperTurn(direction=1){
  haptic(6);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const src=ac.createBufferSource();src.buffer=noise(ac);
   const bp=ac.createBiquadFilter();bp.type='bandpass';
   const startF=direction>0?920:1350,midF=direction>0?2150:1850,endF=760;
   bp.frequency.setValueAtTime(startF,now);bp.frequency.exponentialRampToValueAtTime(midF,now+0.045);bp.frequency.exponentialRampToValueAtTime(endF,now+0.12);
   bp.Q.value=1.1;
   const g=ac.createGain();g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(0.048,now+0.026);g.gain.exponentialRampToValueAtTime(0.0001,now+0.13);
   src.connect(bp).connect(g).connect(ac.destination);src.start(now);src.stop(now+0.14);
  }catch{}
 }
 /* Soft woody hardcover bump when reaching first/last page boundary. */
 function edgeBump(){
  haptic(14);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const osc=ac.createOscillator(),g=ac.createGain();
   osc.type='sine';osc.frequency.setValueAtTime(175,now);osc.frequency.exponentialRampToValueAtTime(84,now+0.05);
   g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(0.075,now+0.005);g.gain.exponentialRampToValueAtTime(0.0001,now+0.058);
   osc.connect(g).connect(ac.destination);osc.start(now);osc.stop(now+0.064);
  }catch{}
 }
 /* Crisp rubber-stamp / card flip tap. */
 function stamp(){
  haptic(9);
  const ac=audioCtx();if(!ac)return;
  const now=ac.currentTime;
  try{
   const osc=ac.createOscillator(),g=ac.createGain();
   osc.type='triangle';osc.frequency.setValueAtTime(280,now);osc.frequency.exponentialRampToValueAtTime(118,now+0.038);
   g.gain.setValueAtTime(0.0001,now);g.gain.linearRampToValueAtTime(0.07,now+0.004);g.gain.exponentialRampToValueAtTime(0.0001,now+0.044);
   osc.connect(g).connect(ac.destination);osc.start(now);osc.stop(now+0.048);
  }catch{}
 }
 return {isEnabled,setEnabled,toggle,haptic,tapePress,tapeRelease,paperTurn,edgeBump,stamp};
})();

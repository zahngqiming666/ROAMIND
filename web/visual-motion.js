let installed=false;
export function installVisualMotion(){
 if(installed||typeof window==='undefined')return;installed=true;
 const reduce=window.matchMedia('(prefers-reduced-motion: reduce)'),running=new WeakMap();
 const target=event=>event.target.closest('button:not(:disabled),a[href],.resource[tabindex],[role=button]');
 function press(el){if(!el||reduce.matches)return;running.get(el)?.cancel();running.set(el,el.animate([{scale:'1'},{scale:'.95'}],{duration:90,fill:'forwards',easing:'ease-out'}))}
 function release(el){if(!el)return;running.get(el)?.cancel();if(reduce.matches)return;running.set(el,el.animate([{scale:'.95'},{scale:'1.035',offset:.48},{scale:'.99',offset:.76},{scale:'1'}],{duration:390,easing:'cubic-bezier(.22,.8,.24,1)'}))}
 let held;document.addEventListener('pointerdown',event=>{held=target(event);press(held)},{passive:true});document.addEventListener('pointerup',()=>{release(held);held=null},{passive:true});document.addEventListener('pointercancel',()=>{running.get(held)?.cancel();held=null},{passive:true});
 document.addEventListener('keydown',event=>{if(!event.repeat&&['Enter',' '].includes(event.key))press(target(event))});document.addEventListener('keyup',event=>{if(['Enter',' '].includes(event.key))release(target(event))});
 const observer=new IntersectionObserver(items=>{for(const item of items)if(item.isIntersecting){observer.unobserve(item.target);if(!reduce.matches)item.target.animate([{opacity:0,translate:'0 15px'},{opacity:1,translate:'0 0'}],{duration:460,easing:'cubic-bezier(.2,.8,.2,1)'})}},{threshold:.08});
 const watch=()=>{document.querySelectorAll('.notebook-cover,.visual-poster,.entry-card,.app-shortcuts>a,.tour-card,.resource,.account-section,dialog[open]').forEach(el=>{if(el.dataset.visualSeen)return;el.dataset.visualSeen='true';observer.observe(el)})};
 new MutationObserver(watch).observe(document.body,{childList:true,subtree:true});watch();
}

(()=>{
 let hidden=document.visibilityState==='hidden',revalidating=false;
 function refresh(){if(revalidating)return;revalidating=true;document.body.replaceChildren();location.reload();}
 window.addEventListener('pageshow',event=>{if(event.persisted)refresh();});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')hidden=true;else if(hidden)refresh();});
})();

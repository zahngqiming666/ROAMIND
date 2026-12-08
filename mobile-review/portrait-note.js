window.PortraitNote=(()=>{
 function markup(m,trip){
  const body=m.body&&m.title!==m.body?m.body:'';
  const tags=[m.date,trip].filter(Boolean).map(value=>'<span>'+clean(value)+'</span>').join('<i aria-hidden="true"></i>');
  return '<div class="pn-meta"><div class="pn-tags">'+tags+'</div><button type="button" class="pn-keep" data-pn-keep="'+clean(m.id)+'" aria-label="将'+clean(m.title||'这条片刻')+'加入手账"><i aria-hidden="true"></i>加入手账</button></div>'+
   '<button type="button" class="pn-title" data-detail="'+clean(m.id)+'">'+clean(m.title||'这一刻')+'</button>'+
   (body?'<p class="pn-writing">'+clean(body)+'</p>':'');
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-pn-keep]');if(b){const m=store.moments.find(v=>v.id===b.dataset.pnKeep);if(m)XYBook.addMoment(m)}
 });
 return {markup};
})();

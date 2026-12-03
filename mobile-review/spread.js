window.FieldSpread=(()=>{
 function open(book,from,onChoose){
  if(!book?.pages?.length)return;
  const pages=book.pages,total=pages.length;
  let offset=Math.floor(Math.max(0,Math.min(from||0,total-1))/2)*2,zoom=null;
  function show(){
   const single=zoom!==null,indices=single?[zoom]:[offset,offset+1].filter(i=>i<total);
   const label=single?'第 '+(zoom+1)+' 页':indices.length===1?'第 '+(offset+1)+' 页':'第 '+(offset+1)+'–'+(offset+2)+' 页';
   const leaves=indices.map(i=>'<div class="fs-leaf" data-fs-frame="'+i+'"><canvas role="img" aria-label="'+clean(pages[i].title||'手账页')+'"></canvas><button type="button" class="fs-openleaf" data-fs-page="'+i+'" aria-label="'+clean((single?'收回':'放大')+'第 '+(i+1)+' 页 '+(pages[i].title||''))+'"></button></div>').join('');
   const next=single?zoom+1<total:offset+2<total,prev=single?zoom>0:offset>0;
   openSheet(book.title,'<section class="fs-view '+(single?'fs-single':'')+'"><div class="fs-meta"><b>'+label+'</b><span>全册 '+total+' 页</span></div>'+
    '<div class="fs-desk"><div class="fs-spread">'+leaves+(indices.length===1&&!single?'<div class="fs-backleaf" aria-hidden="true"></div>':'')+'</div></div>'+
    '<nav class="fs-controls" aria-label="翻页"><button type="button" data-fs-step="-1" '+(!prev?'disabled':'')+'>‹ '+(single?'上一页':'上一组')+'</button>'+
    (single?'<button data-fs-full>摊开两页</button>':'<small>轻点书页放大</small>')+
    '<button type="button" data-fs-step="1" '+(!next?'disabled':'')+'>'+(single?'下一页':'下一组')+' ›</button></nav>'+
    (single?'<button type="button" class="fs-return" data-fs-read>回到这张书页</button>':'')+'</section>',host=>{
    for(const el of host.querySelectorAll('[data-fs-frame]')){
     const i=+el.dataset.fsFrame,canvas=el.querySelector('canvas');
     XYBook.drawLeaf(canvas,book,pages[i],i,single?1000:768).then(()=>XYBook.mountPlayer(el,canvas,book,i));
    }
    function move(step){
     if(step===1&&!next||step===-1&&!prev)return;
     if(single){zoom+=step;offset=Math.floor(zoom/2)*2}else offset+=2*step;
     show();
    }
    let start=null,swiped=false;
    const surface=host.querySelector('.fs-desk');
    surface.addEventListener('pointerdown',e=>{if(e.isPrimary)start=[e.clientX,e.clientY]},{passive:true});
    surface.addEventListener('pointercancel',()=>{start=null});
    surface.addEventListener('pointerup',e=>{if(!start)return;const dx=e.clientX-start[0],dy=e.clientY-start[1];start=null;if(Math.abs(dx)>45&&Math.abs(dx)>1.5*Math.abs(dy)){swiped=true;move(dx<0?1:-1);setTimeout(()=>{swiped=false},230)}});
    const controls=host.querySelector('.fs-view');
    controls.onclick=e=>{
     const b=e.target.closest('button');if(!b||swiped)return;
     if(b.hasAttribute('data-fs-read')){closeSheet();onChoose?.(zoom);return}
     if(b.hasAttribute('data-fs-step')){move(+b.dataset.fsStep);return}
     if(b.hasAttribute('data-fs-full')||b.hasAttribute('data-fs-page')){zoom=single?null:+b.dataset.fsPage;show()}
    };
    controls.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowRight'?1:-1)}};
   },{kind:'spread',back:single?()=>{zoom=null;show()}:closeSheet});
   markScreen(single?'J10':'J09',single?'放大一页':'双页摊读','panel');
  }
  show();
 }
 return {open};
})();

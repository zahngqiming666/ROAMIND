const allSlides=JSON.parse(lt('deckData').textContent);
const slides=marketReviewEntry?allSlides.filter(slide=>slide.marketReview):allSlides;
const deckDialog=lt('deckDialog');let slidePos=0,zoomed=false,deckTouch=null;
const picker=lt('deckPick');
for(const [id,label] of [['memory','回忆、记录与手账'],['service','在地行家'],['tour','旅行社线路']]){
 const group=document.createElement('optgroup');group.label=label;
 slides.forEach((slide,index)=>{if(slide.area!==id)return;const option=new Option(slide.title,String(index));group.append(option)});
 if(group.children.length)picker.append(group);
}
picker.onchange=()=>showSlide(Number(picker.value));
function toggleZoom(on){
 zoomed=on;lt('deckPaper').classList.toggle('zoomed',on);
 lt('deckZoom').setAttribute('aria-pressed',String(on));lt('deckZoom').setAttribute('aria-label',on?'缩小当前手机画稿':'放大当前手机画稿');
}
function showSlide(index,direction=0){
 slidePos=Math.min(slides.length-1,Math.max(0,index));const s=slides[slidePos];
 picker.value=String(slidePos);
 lt('deckStep').textContent=(marketReviewEntry?'在地与线路':'手机逐屏审稿')+'　'+(slidePos+1)+' / '+slides.length;
 lt('deckTitle').textContent=marketReviewEntry?s.title:s.id+' · '+s.title;const image=lt('deckShot');image.src=s.image;image.alt=tripNames[s.trip]+' · '+s.title;
 lt('deckPrev').disabled=slidePos===0;lt('deckNext').disabled=slidePos===slides.length-1;
 toggleZoom(false);lt('deckPaper').scrollTop=0;
 if(direction)animate(image,[{opacity:.62,transform:'translateX('+direction*12+'px)'},{opacity:1,transform:'none'}],180);
}
function browseDeck(id,subject){
 if(!slides.length)return;
 if(review.open)review.close();
 const exact=slides.findIndex(s=>(s.screen||s.id)===id&&s.subject===subject);
 showSlide(exact>=0?exact:id?Math.max(0,slides.findIndex(s=>(s.screen||s.id)===id)):slidePos);
 if(!deckDialog.open)deckDialog.showModal();
}
lt('rvBrowse').onclick=()=>{
 if(deckDialog.open){review.close();return}
 browseDeck(reviewing?.screen,reviewing?.subject);
};
if(marketReviewEntry)lt('deckClose').textContent='操作这页';
function operateMarketSlide(slide){
 switchTo(slide.area,'browse','all');
 // Review plates show the unfiltered catalogue, independently of the last browsing session.
 if(slide.area==='service')XYMarket.select('service','secondary','catalog');
 else for(const level of ['primary','secondary','rail'])XYMarket.select('tour',level,'all');
 content();main.scrollTop=0;
 if(slide.marketReview==='detail'){
  const product=XYMarket.search(slide.area,slide.subject).find(item=>item.title===slide.subject);
  if(product)product.open();else toast('该项目已不在当前目录中');
 }
 if(slide.liveForm==='custom-one'||slide.liveForm==='custom-two'){
  XYMarket.select('service','secondary','plan');content();main.querySelector('[data-svc-mode=full]')?.click();
  const step=slide.liveForm==='custom-two'?1:0;
  if(panel.querySelector('[data-mf-step="'+step+'"]')?.hidden)panel.querySelector(step?'[data-mf-next]':'[data-mf-prev]')?.click();
 }
 if(slide.liveForm==='stay'||slide.liveForm==='departure'){
  const product=XYMarket.search(slide.area,slide.subject).find(item=>item.title===slide.subject);
  if(!product){toast('该项目已不在当前目录中');return}
  product.open();panel.querySelector(slide.liveForm==='stay'?'[data-svc-action=inquire]':'[data-forward]')?.click();
 }
}
lt('deckClose').onclick=()=>{
 const slide=slides[slidePos];
 deckDialog.close();
 if(!marketReviewEntry)return;
 if(!panel.open){operateMarketSlide(slide);return;}
 const next=()=>operateMarketSlide(slide);
 panel.addEventListener('close',next,{once:true});
 closeSheet();
 if(panel.open&&!closing)panel.removeEventListener('close',next);
};
deckDialog.addEventListener('close',()=>{try{sessionStorage.setItem('roamind.v3.review.intro','seen')}catch{}});
lt('deckZoom').onclick=()=>toggleZoom(!zoomed);
function turnSlide(step){if(slidePos+step>=0&&slidePos+step<slides.length)showSlide(slidePos+step,step)}
lt('deckPrev').onclick=()=>turnSlide(-1);lt('deckNext').onclick=()=>turnSlide(1);
lt('deckNote').onclick=()=>{
 const s=slides[slidePos];showOpinion({key:JSON.stringify([s.id,s.trip,s.area,s.subject]),screen:s.id,title:s.title,area:routes[s.area][0],trip:tripNames[s.trip],filter:tripNames[s.trip],subject:s.subject});
};
deckDialog.addEventListener('keydown',e=>{if(review.open||e.target.closest('select'))return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();turnSlide(e.key==='ArrowRight'?1:-1)}});
const sheetImage=lt('deckPaper');
sheetImage.addEventListener('touchstart',e=>{if(!zoomed&&e.touches.length===1)deckTouch={x:e.touches[0].clientX,y:e.touches[0].clientY}},{passive:true});
sheetImage.addEventListener('touchend',e=>{if(!deckTouch)return;const dx=e.changedTouches[0].clientX-deckTouch.x,dy=e.changedTouches[0].clientY-deckTouch.y;deckTouch=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5){if(e.cancelable)e.preventDefault();turnSlide(dx<0?1:-1)}},{passive:false});
sheetImage.addEventListener('touchcancel',()=>{deckTouch=null});
if(location.hash==='#screens'||marketReviewEntry)browseDeck();
const approved=[
 ['最近片刻','approved-home'],['手账内页','approved-book'],['路线手记','approved-map']
];
function showSource(index){
 const choice=approved[index];lt('sourcePicture').src=mediaArt[choice[1]];lt('sourcePicture').alt='原定稿 · '+choice[0];
 lt('sourceTabs').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
}
lt('sourceTabs').innerHTML=approved.map(([label],i)=>'<button data-source="'+i+'">'+label+'</button>').join('');
lt('refCompare').onclick=()=>{const id=reviewing?.screen||baseScreen.id;showSource(id==='B05'?2:id==='B02'?1:0);lt('sourceDialog').showModal()};
lt('sourceTabs').onclick=e=>{const b=e.target.closest('[data-source]');if(b)showSource(+b.dataset.source)};
lt('sourceClose').onclick=()=>lt('sourceDialog').close();

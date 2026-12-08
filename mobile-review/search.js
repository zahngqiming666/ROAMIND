window.XYSearch=(()=>{
 const sections={
  memory:{screen:'Q01',title:'回忆',hint:'片刻、手账、地点或日期',suggestions:['洱海','录音','沙溪']},
  service:{screen:'Q02',title:'在地行家',hint:'服务、地点或我的预约',suggestions:['住宿','妆造','接送']},
  tour:{screen:'Q03',title:'精选路线',hint:'线路、供应商或我的团单',suggestions:['沙溪','雪山','摄影']}
 };
 const sessions=new Map();
 let bookReturn=null;
 function hits(section,query){
  if(section!=='memory')return XYMarket.search(section,query);
  const plans=JourneyBooks.list().filter(b=>[b.title,b.startDate,...b.destinations,'行程安排'].some(s=>s?.includes(query))).map(b=>({title:b.title,subtitle:['行程安排',b.place].filter(Boolean).join(' · '),open:()=>{closeSheet();enterPlan(b.id)}}));
  return [...plans,...RefMemory.search(store.moments,query).map(item=>({...item,open:back=>{
   if(item.kind==='moment'){openMoment(item.id,back);return}
   closeSheet();enterBook(item.id);
   bookReturn={id:item.id,back};
   const ctrl=lt('ltMain').querySelector('.rm-bookbar');
   if(ctrl){const b=document.createElement('button');b.textContent='‹ 搜索结果';b.onclick=()=>returnFromBook();ctrl.prepend(b)}
  }}))];
 }
 function open(section,restore=false){
  const spec=sections[section],state=sessions.get(section)||{term:'',offset:0};
  sessions.set(section,state);
  if(!restore)state.offset=0;
  const title='搜索'+spec.title;
  const form='<section class="xy-search"><form role="search"><label for="xy-query">'+spec.hint+'</label>'+
   '<div><input id="xy-query" type="search" maxlength="100" autocomplete="off" enterkeyhint="search" placeholder="'+clean(spec.hint)+'" value="'+clean(state.term)+'"><button type="submit">搜索</button></div></form>'+
   '<div class="xy-search-samples" aria-label="示例搜索">'+spec.suggestions.map(q=>'<button type="button" data-example="'+clean(q)+'">'+clean(q)+'</button>').join('')+
   '</div><p class="xy-search-count" aria-live="polite" tabindex="-1"></p><div class="xy-hits"></div></section>';
  openSheet(title,form,sheet=>{
   const input=sheet.querySelector('input'),count=sheet.querySelector('.xy-search-count'),list=sheet.querySelector('.xy-hits');
   let results=[];
   function update(){
    state.term=input.value;
    const q=state.term.trim();
    results=q?hits(section,q):[];
    count.textContent=q?(results.length?spec.title+' · '+results.length+' 个结果':'在'+spec.title+'里没找到「'+q+'」，可以换个地点或名称。'):'';
    list.innerHTML=results.map((item,i)=>'<button type="button" data-hit="'+i+'"><span><strong>'+clean(item.title)+'</strong><small>'+clean(item.subtitle)+'</small></span><i aria-hidden="true">›</i></button>').join('');
   }
   input.oninput=e=>{if(!e.isComposing)update()};input.oncompositionend=update;
   sheet.querySelector('form').onsubmit=e=>{e.preventDefault();update();if(input.value.trim())count.focus({preventScroll:true});else input.focus({preventScroll:true})};
   sheet.querySelector('.xy-search').onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.example){input.value=b.dataset.example;input.blur();update()}
    if(b.hasAttribute('data-hit')){state.offset=sheet.scrollTop;results[+b.dataset.hit]?.open(()=>open(section,true))}
   };
   update();
   if(restore)requestAnimationFrame(()=>sheet.scrollTo(0,state.offset));
  },{kind:'search'});
  markScreen(spec.screen,title,'panel');
 }
 function returnFromBook(){
  if(!bookReturn||area!=='memory'||tab!=='books'||bookView!=='detail'||openBook!==bookReturn.id)return false;
  const back=bookReturn.back;bookReturn=null;switchTo('memory','latest','all');back();return true;
 }
 function forgetBook(){bookReturn=null}
 return {open,returnFromBook,forgetBook};
})();

window.PlanIndex=(()=>{
 function mount(host,{enter,back,missing}){
  const books=JourneyBooks.list().slice().reverse().sort((a,b)=>Number(!!a.fieldSample)-Number(!!b.fieldSample));
  function create(){
   openSheet('新建行程','<form class="pi-create"><label>行程名称<input name="title" maxlength="60" required placeholder="给这趟旅行起个名字"></label><label>目的地 <small>选填，可填多个</small><input name="places" placeholder="例如 喜洲、沙溪"></label><label>出发日 <small>选填</small><input name="start" type="date"></label><p role="status"></p><button class="pi-primary">创建行程</button></form>',paper=>{
    const form=paper.querySelector('form');
    form.onsubmit=e=>{
     e.preventDefault();const values=form.elements;
     const book=JourneyBooks.create({kind:'plan',title:values.title.value.trim(),destinations:JourneyBooks.places(values.places.value),startDate:values.start.value});
     if(!book){form.querySelector('[role=status]').textContent='请填写有效的行程名称和日期。';return}
     closeSheet();enter(book.id);
    };
   },{kind:'itinerary'});
  }
  const cards=books.map(b=>{
   const plan=ItineraryModel.read(b),places=b.destinations.join(' → '),date=b.startDate?b.startDate.replaceAll('-','.'):'出发日待定';
   return '<button type="button" class="pi-card" data-pi-plan="'+clean(b.id)+'"><span class="pi-dateline">'+clean(date)+'</span><strong>'+clean(b.title)+'</strong><span>'+clean(places||'目的地待定')+'</span><small>'+plan.days.length+' 天 · '+plan.entries.length+' 项安排</small></button>';
  }).join('');
  host.innerHTML='<section class="pi-index"><div class="pi-top"><button type="button" data-pi-back>‹ 回忆</button><button type="button" data-pi-create>＋ 新建行程</button></div><h1>我的行程安排</h1>'+(window.ClientFolio?'<button class="pi-card" data-cf-open><strong>邀请同行 <span aria-hidden="true">↗</span></strong><small>邀请旅伴共建行程，或查看收到的邀请</small></button>':'')+
   (missing?'<p role="status">当前设备没有这趟行程。可以从朋友发来的分享重新复制。</p>':'')+
   (cards||'<p>还没有行程。可以新建一趟，也可以从朋友的分享里复制路线。</p>')+'</section>';
  host.querySelector('[data-pi-back]').onclick=back;
  host.querySelector('[data-pi-create]').onclick=create;const collab=host.querySelector('[data-cf-open]');if(collab)collab.onclick=()=>ClientFolio.open();
  for(const button of host.querySelectorAll('[data-pi-plan]'))button.onclick=()=>enter(button.dataset.piPlan);
 }
 return {mount};
})();

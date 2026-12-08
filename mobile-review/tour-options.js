/* A single poster renderer for the featured route, shelf, detail and full-size proof. */
window.TourPosters=(()=>{
 let includeVisited=false,filterKey='';
 const originals={
  'lake-story':['tour-poster-lake','蓝月谷'],'town-story':['tour-poster-town','沙溪'],'ridge-story':['tour-poster-snow','白水河'],
  'shaxi-main':['tour-poster-town','沙溪'],'shaxi-dusk':['tour-poster-town','玉津桥'],'dianxi-main':['tour-poster-xizhou','喜洲'],
  'dianxi-town':['tour-poster-xizhou','喜洲'],'snow-main':['tour-poster-snow','玉湖村'],'snow-lake':['tour-poster-lake','蓝月谷']
 };
 const seed=p=>originals[p.id]||originals[p.baseId]||[p.image,p.area||p.place];
 const measure=p=>p.priceUnit==='组'?'组':p.priceUnit==='车'?'车':'人';
 const short=date=>{const parts=date.split('-');return Number(parts[1])+'月'+Number(parts[2])+'日'};
 function source(c,p){const key=p.poster||seed(p)[0];return /^data:image\/(?:webp|jpeg|png);base64,/i.test(key)?key:c.art[key]||c.art[p.image]||''}
 function tag(p){return '<span class="to-price" data-poster-price aria-label="'+(p.rate==null?'暂无可订班期':clean(p.rate)+'元起每'+measure(p))+'">'+
  (p.rate==null?'<strong>暂无团期</strong>':'<strong>¥'+clean(p.rate)+'</strong><small>起 / '+measure(p)+'</small>')+'</span>'}
 function cover(c,p,size){
  const defaults=seed(p),key=p.poster||defaults[0],external=key!==defaults[0]||key.startsWith('data:'),widescreen=!external&&!key.startsWith('tour-poster-');
  const src=source(c,p);
  return '<span class="to-print to-'+size+(!src?' to-brand-cover':external?' to-supplied':widescreen?' to-typeset':'')+'">'+
   (src?'<img src="'+clean(src)+'" alt="" draggable="false" decoding="async">':'<span class="to-brand-mark">'+(window.RoamindUI?.icon('route',36)||'')+'<span>游心 · 精选路线</span><small>封面待补充</small></span>')+
   (external?'':'<span class="to-cover-meta">'+clean(p.kind)+'<i></i>'+clean(p.length)+'</span><span class="to-cover-name">'+clean(p.posterName||defaults[1])+'</span>')+
   tag(p)+'</span>';
 }
 function detailPoster(c,p,active){
  return '<button type="button" class="to-detail-cover" data-route-action="enlarge" '+(active?'data-to-enlarge ':'')+'aria-label="放大查看'+clean(p.title)+'的完整海报">'+cover(c,p,'detail')+
   '<span class="to-detail-caption"><small>'+clean(p.area||p.place)+'</small><strong>'+clean(p.title)+'</strong><span>'+clean(p.kind)+' · '+clean(p.length)+'</span><b>看完整海报 <i aria-hidden="true">⤢</i></b></span></button>';
 }
 const proof=(c,p)=>'<figure class="to-proof">'+cover(c,p,'full')+'<figcaption><strong>'+clean(p.title)+'</strong><span>'+clean(p.supplier.name)+' 承办</span></figcaption></figure>';
 const button=(p,type)=>'<button type="button" class="'+type+'" data-tour="'+clean(p.id)+'" aria-label="查看'+clean(p.title)+'的行程">';
 function render(c){
  const {host}=c,key=c.routes.map(p=>p.id).join('|');if(key!==filterKey){filterKey=key;includeVisited=false}const recommended=window.AIJourney?.filterRecommendedTours(c.routes)||{items:c.routes,hiddenCount:0,contextUsed:false},routes=includeVisited?c.routes:recommended.items,lead=routes[0],others=routes.slice(1);
  const preferenceNotice=recommended.hiddenCount?'<div class="to-preference-note"><span>'+clean(includeVisited?'正在查看全部路线':recommended.contextUsed?'已避开去过或相近的路线':'已合并重复展示的路线')+'</span><button type="button" data-to-include>'+clean(includeVisited?'恢复精选推荐':'查看全部（'+c.routes.length+'）')+'</button></div>':'';
  host.innerHTML='<section class="to-options ct-index" aria-label="精选路线">'+preferenceNotice+(c.summary?'<div class="ct-filter-summary">'+clean(c.summary)+' <button type="button" class="ct-link" data-tr-reset>清空</button></div>':'')+(lead?
   '<article class="to-feature">'+button(lead,'to-feature-open')+cover(c,lead,'lead')+'<span class="to-letter"><strong>'+clean(lead.title)+'</strong>'+
    '<span class="to-meta"><small>'+clean(lead.supplier.name)+' 承办</small><span class="to-start" aria-label="'+clean(lead.first?short(lead.first.date)+'出发，'+lead.length:'暂无可订班期')+'">'+clean(lead.first?short(lead.first.date)+' · '+lead.length:'暂无可订班期')+'</span></span>'+
    '<span class="to-trust-pills"><i>纯玩核验</i><i>探路样书</i><i>向导原声</i></span></span></button></article>'+
    (others.length?'<section class="to-shelf"><header class="to-section"><h2>线路书架</h2><button type="button" class="to-compare" data-ct-compare>比较线路</button></header>'+
     '<div class="to-rack">'+others.map(p=>'<article>'+button(p,'to-jacket')+cover(c,p,'print')+'<span class="to-imprint"><strong>'+clean(p.title)+'</strong><small>'+clean(p.supplier.name)+'</small><em class="to-imprint-tag">纯玩核验 · 探路样书</em></span></button></article>').join('')+(others.length%2?'<article class="catalog-coming to-coming"><span aria-hidden="true">＋</span><b>更多路线正在开发中</b><small>下一段风景<br>敬请期待</small></article>':'')+'</div></section>':''):
    '<p class="ct-empty">当前条件下暂无线路。<button type="button" class="ct-link" data-tr-reset>清空筛选</button></p>')+'</section>';
  host.firstChild.onclick=e=>{
   if(e.target.closest('[data-to-include]')){includeVisited=!includeVisited;render(c);return}
   if(e.target.closest('[data-tr-reset]'))return c.reset(); const card=e.target.closest('[data-tour]');if(card)return c.open(card.dataset.tour);
   if(e.target.closest('[data-ct-compare]'))c.compare();
  };
 }
 return {seed,measure,source,cover,render,detailPoster,proof};
})();

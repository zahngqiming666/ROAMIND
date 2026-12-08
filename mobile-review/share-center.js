/* Share preview never publishes private data automatically. Local files work without a server. */
window.RoamindShare=(()=>{
 const icon=name=>window.RoamindUI?.icon(name)||'';
 const feedback=(el,text,tone='info')=>{el.textContent=text;el.dataset.tone=tone;};
 const filename=value=>String(value||'游心分享').replace(/[\u0000-\u001f<>:"/\\|?*]/g,' ').trim().slice(0,70)||'游心分享';
 const safeImage=url=>typeof url==='string'&&(/^(?:data:image\/(?:png|jpeg|webp);base64,|blob:|\/art\/|\/remote-media\/)/.test(url))?url:'';
 const art=value=>safeImage(typeof mediaArt!=='undefined'?mediaArt[value]||value:value);
 const allTours=()=>window.TourCatalog?.apply(CommerceTours.baseProducts())||CommerceTours.baseProducts();
 function find(kind,id){if(kind==='journey'||kind==='book')return JourneyBooks.get(id);if(kind==='service')return window.CommerceService?.catalog().find(o=>o.id===id);if(kind==='tour')return allTours().find(o=>o.id===id);if(kind==='moment')return store.moments.find(m=>m.id===id);}
 function photo(value,kind){if(kind==='journey'||kind==='book')return window.PlanIndex?.cover(value)||'';return art(value.poster||value.image||value.cover);}
 async function exportFiles(files,{mode='share',title='',text=''}={}){
  if(window.AndroidClient)return Client.exportMoment(files,{mode,title,text});
  if(mode==='share'&&navigator.canShare?.({files:files.map(f=>new File([f.blob],f.filename,{type:f.blob.type}))}))return navigator.share({title,text,files:files.map(f=>new File([f.blob],f.filename,{type:f.blob.type}))});
  for(const f of files){const url=URL.createObjectURL(f.blob),a=document.createElement('a');a.href=url;a.download=f.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000)}
 }
 async function shareText(text){if(window.AndroidClient)return Client.shareText(text);if(navigator.share)return navigator.share({text});await navigator.clipboard.writeText(text);toast('分享内容已复制',undefined,'success');}
 function publicLink(kind,value){const origin=typeof Client!=='undefined'?Client.origin:'';return origin&&value.published&&['tour','service'].includes(kind)?origin+'/r/'+kind+'/'+encodeURIComponent(value.id):'';}
 function payload(kind,value){if(kind==='journey'||kind==='book'){const plan={...value,destinations:value.destinations||[],routes:value.routes||[],services:value.services||[],itinerary:ItineraryModel.read(value)};return TravelTransfer.snapshot('journey',plan)}return TravelTransfer.snapshot(kind,{...value,provider:typeof value.supplier==='object'?value.supplier.name:value.provider});}
 function appLink(kind,value){return 'roamind://share?data='+TravelTransfer.encode(payload(kind,value));}
 async function poster(value,kind,options){return RoamindShareCards.preview(value,kind,options)}
 async function brandData(){const source=typeof mediaArt!=='undefined'?mediaArt.brand:'';if(!source)throw Error('游心标识未能读取，请重新打开应用后分享。');const img=new Image();img.src=source;await img.decode();const c=document.createElement('canvas');c.width=480;c.height=Math.round(480*img.height/img.width);c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/png')}
 function htmlDocument(title,body,brand=''){
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src data:;media-src data:;style-src \'unsafe-inline\';base-uri \'none\';form-action \'none\'"><title>'+clean(title)+' · 游心珍藏笺</title><style>body{margin:0;padding:22px 14px 40px;background:#f5efe3;color:#1c352b;font:16px/1.8 "Noto Serif CJK SC","Songti SC",Georgia,serif}main{max-width:740px;margin:auto;background:#fffdf7;padding:30px 24px 28px;border:1px solid rgba(28,53,43,.22);box-shadow:0 0 0 4px #fffdf7,0 0 0 5px rgba(201,166,115,.55),0 18px 42px rgba(16,33,27,.1)}header{border-bottom:1px solid rgba(201,166,115,.45);padding-bottom:18px;margin-bottom:20px}h1{font-size:30px;line-height:1.35;margin:8px 0 4px;color:#183026}h2{font-size:20px;line-height:1.45;margin:0 0 4px;color:#1c352b}header small,footer{color:#4d6257;font-family:system-ui,-apple-system,sans-serif}.brand{width:136px;height:auto;border-radius:10px;margin:0 0 14px;background:#182e26;padding:10px 14px}img{max-width:100%;height:auto;border-radius:10px}figure{margin:24px 0;padding:0}figcaption{font-size:14px;color:#4d6257}video,audio{max-width:100%;display:block;width:100%}section{border-top:1px dashed rgba(201,166,115,.55);margin-top:24px;padding-top:20px}ol{list-style:none;padding:0;margin:14px 0 0;border-left:1.5px solid rgba(201,166,115,.6)}li{position:relative;padding:10px 0 12px 18px}li::before{content:"";position:absolute;left:-5px;top:18px;width:8px;height:8px;border-radius:50%;background:#c8644e;box-shadow:0 0 0 3px #fffdf7}small,time{display:block;font-family:system-ui,-apple-system,sans-serif;font-size:13px;color:#4d6257}time{color:#9e4430;font-weight:600}li p{margin:5px 0 0}footer{border-top:1px solid rgba(201,166,115,.45);padding-top:18px;margin-top:32px;font-size:12px;line-height:1.7}</style><main><header>'+(brand?'<img class="brand" alt="游心 ROAMIND" src="'+clean(brand)+'">':'')+'<small>游心 ROAMIND · 旅途手作分享笺</small><h1>'+clean(title)+'</h1></header>'+body+'<footer>这是分享者主动导出的旅行珍藏副本，内容以分享时为准。服务与线路信息需向提供方核实。文件保存后，分享者无法远程撤回这份副本。</footer></main></html>';
 }
 async function bookFile(book,progress=()=>{},{signal}={}){const report=text=>{if(signal?.aborted)throw new DOMException('已取消分享','AbortError');progress(text)};const edition=await JourneyShare.edition(book,report);return FolioStandalone.blob(edition,{signal,report,paperWeights:book.pages.map(page=>window.RoamindTactile?.pageWeight(page)||'classic')});}
 async function sharePageImage(book,index,signal){
  const page=book.pages?.[index];if(!page)throw Error('找不到当前书页，请重新翻开手账。');
  const canvas=document.createElement('canvas');
  await XYBook.drawLeaf(canvas,book,page,index,1200);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(image=>image?resolve(image):reject(Error('书页图片生成失败，请重试。')),'image/png'));
  if(signal?.aborted)return;
  const title=(book.title||'旅行手账')+' · 第 '+(index+1)+' 页';
  return exportFiles([{blob,filename:filename(title)+'.png'}],{title});
 }
 function planHtml(value,brand=''){const p=TravelTransfer.plan({...value,destinations:value.destinations||[],routes:value.routes||[],services:value.services||[],itinerary:ItineraryModel.read(value)});const group=(title,date,entries)=>'<section><h2>'+clean(title)+'</h2><small>'+clean(date)+'</small><ol>'+entries.map(e=>'<li><time>'+clean(e.time)+'</time><b>'+clean(e.title)+'</b><small>'+clean(e.place)+'</small><p>'+clean(e.note)+'</p></li>').join('')+'</ol></section>';const pending=p.itinerary.entries.filter(e=>!e.dayId);return htmlDocument(value.title,'<p>'+clean(p.destinations.join(' → '))+'</p>'+p.itinerary.days.map((d,i)=>group('第 '+(i+1)+' 天 · '+d.title,ItineraryModel.dateFor(p.startDate,i)||'出发日期待定',p.itinerary.entries.filter(e=>e.dayId===d.id))).join('')+(pending.length?group('待安排项目','尚未选择行程日',pending):''),brand);}
 function open({kind,id,back}={}){return requireSignedIn(()=>{
  if(kind==='moment'){MomentActions.open(id,{back});return}
  const value=find(kind,id);if(!value)return toast('找不到这份内容，请刷新后重试。',undefined,'warning');
  const isBook=kind==='book',isJourney=kind==='journey',src=isBook?'':photo(value,kind),url=publicLink(kind,value),label=({book:'分享手账',journey:'分享行程',service:'分享在地服务',tour:'分享路线'})[kind]||'分享';
  const pageCount=isBook?(value.pages?.length||0):0;
  const subject=(value.destinations||[]).join(' → ')||value.place||value.summary||'',kindIcon=isBook?'book':isJourney?'route':'compass';
  const kicker=isBook?'手作线装手账 · 封面 + '+pageCount+' 页手记':isJourney?'旅行行程安排':kind==='service'?'在地行家服务':'精选旅行路线';
  const thumb=isBook?'<span class="rs-book-thumb"><canvas data-rs-cover aria-label="'+clean(value.title)+'封面缩略图"></canvas></span>':(src?'<img src="'+clean(src)+'" alt="">':'<span class="rs-summary-art">'+icon(kindIcon)+'</span>');
  const action=(attr,name,text,detail,primary=false)=>'<button type="button" '+attr+(primary?' class="ra-primary"':'')+'>'+icon(name)+'<span>'+text+(detail?'<small>'+detail+'</small>':'')+'</span>'+icon('up')+'</button>';
  let dispose=()=>{};
  const actions=(isBook?action('data-share-file','book','分享完整手账文件','整册封面、书页与影音 · 朋友浏览器直接翻阅',true):isJourney?action('data-share-file','calendar','分享行程文件','日期、地点与每日时间轴 · 浏览器即可打开',true):'')+
   (isBook&&typeof Client!=='undefined'&&Client.signed?action('data-share-publish','up','分享在线阅读链接','支持翻页与长卷阅读 · 分享后可随时撤回'):'')+
   action('data-share-poster','image',isBook?'导出全套手账珍藏卡（共 '+(pageCount+1)+' 张）':isJourney?'分享整套行程珍藏卡':'分享珍藏卡图片',isBook?'含封面与全部书页 · 双细线装裱与朱砂印记':isJourney?'按天自动编排多张笺卡':'包含项目详情与游心印记',!isBook&&!isJourney)+
   (!isBook?action('data-share-link','message',url?'分享链接':'发送到游心',url?'朋友可在网页查看':'接收方需安装游心 App'):'');
  const holoBtn=isBook&&pageCount>0?'<button type="button" class="rs-single-save rs-holo-launch" data-open-book-holo>将当前书页制成 3D 珍藏纸卡（横/竖版 · 三种纸材）</button>':'';
  openSheet(label,'<section class="rs-share"><article class="rs-summary">'+thumb+'<div class="rs-summary-body"><span class="rs-summary-kicker">'+clean(kicker)+'</span><h2>'+clean(value.title)+'</h2>'+(subject?'<p>'+clean(subject)+'</p>':'')+'</div></article>'+(isBook?'<div class="rs-palette" data-rs-palette hidden></div>':'')+'<div class="rs-actions">'+actions+'</div><p class="rs-status" role="status" data-tone="info" aria-live="polite"></p><details class="rs-preview-details" open><summary><span>珍藏卡逐张预览</span><small data-preview-badge>'+(isBook?(pageCount?'共 '+(pageCount+1)+' 张':'封面'):'正在排版')+'</small></summary><div class="rs-preview-nav" data-preview-nav hidden><button type="button" data-preview-step="-1" aria-label="上一张珍藏卡">‹</button><div class="rs-preview-tabs" data-preview-tabs role="tablist" aria-label="选择预览页"></div><button type="button" data-preview-step="1" aria-label="下一张珍藏卡">›</button></div><div data-poster-wrap><figure class="rs-image-preview"><p data-preview-status>正在绘制珍藏卡预览…</p><img data-card-preview hidden alt="即将分享的珍藏卡图片"></figure>'+holoBtn+'<button type="button" class="rs-single-save" data-share-single hidden>'+icon('image')+'<span data-single-label>仅保存当前预览的这一张图片</span></button></div></details><details class="rs-help"><summary>'+icon('shield')+'分享内容与打开方式</summary><p class="rs-note">'+(isBook?'手账文件包含本册封面、已编排书页和页内影音。朋友保存后用任意浏览器打开，即可体验逼真的翻页手账或连续浏览。':isJourney?'包含这趟行程的名称、日期、每日安排和说明，私人片刻和对话不会加入。行程文件保存后可直接用浏览器阅读。':'包含所选项目的信息；档期和费用需向服务方确认。')+'</p><p class="rs-note">文件和图片是分享时的副本，发出后无法远程撤回。</p></details></section>',h=>{
   const section=h.querySelector('.rs-share'),status=section.querySelector('.rs-status'),controller=new AbortController(),urls=[];
   const alive=()=>!controller.signal.aborted&&section.isConnected&&section.closest('dialog')?.open&&!section.closest('dialog').dataset.closing;let busy=false;
   const observer=new MutationObserver(()=>{if(!section.isConnected)dispose()});observer.observe(document.body,{childList:true,subtree:true});
   dispose=()=>{controller.abort();observer.disconnect();for(const u of urls)URL.revokeObjectURL(u);urls.length=0};
   const coverCanvas=section.querySelector('[data-rs-cover]');
   if(coverCanvas&&window.XYBook)XYBook.drawCover(coverCanvas,value,180);
   if(isBook&&window.XYBook?.palette){
    XYBook.palette(value).then(colors=>{
     const pal=section.querySelector('[data-rs-palette]');
     if(!pal||!alive()||!colors?.length)return;
     pal.innerHTML='<span>旅程色票</span><div>'+colors.map(hex=>'<i style="background:'+clean(hex)+'" title="'+clean(hex)+'"></i>').join('')+'</div>';
     pal.hidden=false;
    }).catch(()=>{});
   }
   const act=(selector,work)=>{const b=section.querySelector(selector);if(!b)return;b.onclick=async()=>{if(busy||!alive())return;busy=true;section.querySelectorAll('.rs-actions button,.rs-single-save').forEach(x=>x.disabled=true);b.classList.add('ui-busy');b.setAttribute('aria-busy','true');feedback(status,'正在准备分享…','progress');try{await work();if(alive())feedback(status,'已打开系统分享或保存窗口。','pending');}catch(e){if(alive())feedback(status,e.name==='AbortError'?'已取消分享。':e.message,e.name==='AbortError'?'neutral':'error');}finally{busy=false;if(alive()){section.querySelectorAll('.rs-actions button,.rs-single-save').forEach(x=>x.disabled=false);b.classList.remove('ui-busy');b.removeAttribute('aria-busy');}}};};
   const report=text=>{if(alive())feedback(status,text,'progress')};
   act('[data-share-poster]',async()=>{const cards=await RoamindShareCards.render(value,kind,{signal:controller.signal,report});if(alive())await exportFiles(cards.map((blob,i)=>({blob,filename:filename(value.title)+'-'+(i+1)+'.png'})),{title:value.title,text:value.title+(url?'\n'+url:'')});});
   act('[data-share-link]',()=>shareText(value.title+'\n'+(url||appLink(kind,value))));
   act('[data-share-file]',async()=>{const blob=isBook?await bookFile(value,report,{signal:controller.signal}):new Blob([planHtml(value,await brandData())],{type:'text/html;charset=utf-8'});if(alive())await exportFiles([{blob,filename:filename(value.title)+'.html'}],{title:value.title,mode:'share'});});
   section.querySelector('[data-share-publish]')?.addEventListener('click',()=>{if(!busy&&alive())ClientPublication.prepare(value)});

   const hint=section.querySelector('[data-preview-status]'),image=section.querySelector('[data-card-preview]'),nav=section.querySelector('[data-preview-nav]'),tabs=section.querySelector('[data-preview-tabs]'),badge=section.querySelector('[data-preview-badge]'),singleBtn=section.querySelector('[data-share-single]'),singleLabel=section.querySelector('[data-single-label]');
   const cache=new Map(),blobCache=new Map();
   let cardItems=[],activeCard=isBook&&pageCount>0?1:0,renderEpoch=0;
   function syncNav(){
    if(!cardItems.length)return;
    const item=cardItems[activeCard]||cardItems[0];
    if(badge)badge.textContent=item.label+' · 共 '+cardItems.length+' 张';
    if(singleLabel)singleLabel.textContent='仅分享/保存此张（'+item.label+'）';
    if(singleBtn)singleBtn.hidden=cardItems.length<=1;
    nav.hidden=cardItems.length<=1;
    const prev=nav.querySelector('[data-preview-step="-1"]'),next=nav.querySelector('[data-preview-step="1"]');
    if(prev)prev.disabled=activeCard<=0;
    if(next)next.disabled=activeCard>=cardItems.length-1;
    tabs.querySelectorAll('[data-card-idx]').forEach(btn=>{
     const current=+btn.dataset.cardIdx===activeCard;
     btn.setAttribute('aria-selected',String(current));
     if(current)btn.scrollIntoView({block:'nearest',inline:'center',behavior:'smooth'});
    });
   }
   async function showCard(idx){
    if(!alive())return;
    activeCard=Math.max(0,Math.min(Math.max(0,cardItems.length-1),idx));
    syncNav();
    const epoch=++renderEpoch;
    if(cache.has(activeCard)){
     image.src=cache.get(activeCard);image.hidden=false;if(hint)hint.hidden=true;return;
    }
    if(hint){hint.hidden=false;hint.textContent='正在绘制'+(cardItems[activeCard]?.label||'珍藏卡')+'预览…';}
    try{
     const cardBlob=RoamindShareCards.renderAt?await RoamindShareCards.renderAt(value,kind,activeCard,{signal:controller.signal}):await poster(value,kind,{signal:controller.signal});
     if(!alive()||epoch!==renderEpoch)return;
     const objUrl=URL.createObjectURL(cardBlob);urls.push(objUrl);
     cache.set(activeCard,objUrl);blobCache.set(activeCard,cardBlob);
     image.src=objUrl;image.hidden=false;if(hint)hint.hidden=true;
    }catch(error){
     if(alive()&&epoch===renderEpoch&&hint){hint.hidden=false;hint.textContent='预览暂未生成，可重试分享：'+error.message;}
    }
   }
   section.querySelector('[data-open-book-holo]')?.addEventListener('click',()=>{
    const pageIdx=Math.max(0,cardItems[activeCard]?.pageIndex??(activeCard-1));
    window.RoamindVault?.openForBookPage(value,pageIdx,{back:()=>open({kind,id,back})});
   });
   nav.addEventListener('click',e=>{
    const stepBtn=e.target.closest('[data-preview-step]');
    if(stepBtn){showCard(activeCard+Number(stepBtn.dataset.previewStep));return;}
    const tabBtn=e.target.closest('[data-card-idx]');
    if(tabBtn)showCard(Number(tabBtn.dataset.cardIdx));
   });
   act('[data-share-single]',async()=>{
    const blobItem=blobCache.get(activeCard)||(await RoamindShareCards.renderAt(value,kind,activeCard,{signal:controller.signal,report}));
    const item=cardItems[activeCard]||{label:String(activeCard+1)};
    if(alive())await exportFiles([{blob:blobItem,filename:filename(value.title+'-'+item.label)+'.png'}],{title:value.title,text:value.title});
   });
   (async()=>{
    try{
     cardItems=RoamindShareCards.items?await RoamindShareCards.items(value,kind,{signal:controller.signal}):[{cardIndex:0,label:'预览'}];
     if(!alive())return;
     activeCard=Math.min(activeCard,Math.max(0,cardItems.length-1));
     tabs.innerHTML=cardItems.map(item=>'<button type="button" role="tab" data-card-idx="'+item.cardIndex+'" aria-selected="'+(item.cardIndex===activeCard)+'">'+clean(item.label)+'</button>').join('');
     await showCard(activeCard);
    }catch(error){
     if(alive()&&hint){hint.hidden=false;hint.textContent='预览暂未生成，可重试分享：'+error.message;}
    }
   })();
  },{back:back?()=>{dispose();back()}:undefined,onClose:()=>dispose(),beforeClose:()=>dispose(),kind:'journey'});
 },{v:1,action:'share-'+kind,id});}
 function presentIncoming(action){if(typeof guardEditor==='function'&&guardEditor(()=>presentIncoming(action),'incoming-share'))return;window.PlacePicker?.close();window.RoamindAccount?.dismissIntro();return action()}
 async function receive(url){
  try{const u=new URL(url);if(u.protocol!=='roamind:')throw Error('不是游心分享链接。');if(u.hostname==='open'){const id=u.searchParams.get('id'),kind=u.searchParams.get('kind');if(!/^[\w-]{1,120}$/.test(id||''))throw Error('项目编号无效。');if(!['service','tour'].includes(kind))throw Error('分享类型无效。');if(kind==='tour')await TourCatalog.refresh();presentIncoming(()=>{if(kind==='service'){if(!CommerceService.openItem(id))toast('该服务尚未在当前目录发布。',undefined,'warning')}else CommerceTours.openItem(id)});return}
   if(u.hostname!=='share')throw Error('分享链接无效。');const data=TravelTransfer.readSnapshot(u.searchParams.get('data')),p=data.kind==='journey'?data.plan:data.item;
   const digest=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))).map(n=>n.toString(16).padStart(2,'0')).join('');
   const importHash=data.kind==='journey'?await digest(JSON.stringify(data)):'',resumeId=data.kind==='journey'?'snapshot:'+await digest(url):'';
   presentIncoming(()=>openSheet('朋友分享给你','<section class="rs-share"><small class="rs-note">'+clean(data.kind==='journey'?'可复制到自己的待出发行程':'分享时的项目快照 · 当前供给需核实')+'</small><h2>'+clean(p.title)+'</h2><p>'+clean(data.kind==='journey'?p.destinations.join(' → '):p.summary||p.place)+'</p>'+(data.kind==='journey'?'<p>'+p.itinerary.days.length+' 天 · '+p.itinerary.entries.length+' 项安排</p>':'')+'<button class="ra-primary" data-receive>'+clean(data.kind==='journey'?'保存为我的待出发行程':'查看当前项目')+'</button><p role="status" data-tone="pending"></p></section>',h=>{
    let saved=null;h.querySelector('button').onclick=()=>{
     if(data.kind==='journey'&&window.RoamindAccount&&!RoamindAccount.authenticated){try{window.RoamindVisitor?.rememberIncoming(resumeId,url)}catch{}requireSignedIn(null,{v:1,action:'copy-shared-plan',id:resumeId});return;}
     try{if(data.kind==='journey'){saved||=JourneyBooks.create({...p,kind:'plan',sourcePlan:'shared:'+importHash});if(!saved)throw Error('本机保存失败，请检查剩余空间。');feedback(h.querySelector('[role=status]'),'已保存为待出发行程。','success');h.querySelector('button').textContent='查看我的行程';h.querySelector('button').onclick=()=>{closeSheet();enterPlan(saved.id)}}else if(data.kind==='service'){if(!CommerceService.openItem(p.id))throw Error('当前目录没有这项服务，快照仅供参考。')}else CommerceTours.openItem(p.id)}catch(e){feedback(h.querySelector('[role=status]'),e.message,'error')}
    };
   }));
  }catch(e){presentIncoming(()=>openSheet('朋友分享','<section class="client-form"><h3>暂时无法打开分享</h3><p>'+clean(e.message)+'</p><p>可以继续浏览示例，或请朋友重新发送。</p></section>'))}
  finally{window.dispatchEvent(new Event('roamind:incoming-ready'))}
 }
 function restoreIncoming(id){const url=window.RoamindVisitor?.takeIncoming(id);if(url)return receive(url);toast('原分享已过期，请重新打开朋友发来的内容。尚未保存任何行程。',undefined,'warning')}
 function fitQuoteText(ctx,value,width){
  const text=String(value??'');
  if(ctx.measureText(text).width<=width)return text;
  const chars=Array.from(text);
  let lo=0,hi=chars.length;
  while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(ctx.measureText(chars.slice(0,mid).join('')+'…').width<=width)lo=mid;else hi=mid-1}
  return chars.slice(0,lo).join('')+'…';
 }
 function wrapText(ctx,text,width,maxLines){
  const chars=Array.from(text),lines=[];let line='';
  for(let i=0;i<chars.length;i++){
   if(lines.length===maxLines-1){lines.push(fitQuoteText(ctx,line+chars.slice(i).join(''),width));return lines}
   if(line&&ctx.measureText(line+chars[i]).width>width){lines.push(line);line=''}
   line+=chars[i];
  }
  if(line)lines.push(line);return lines;
 }
 async function renderQuotePNG(spec={}){
  const items=spec.items||[];
  if(items.length>30)throw Error('一张报价单最多包含 30 项，请分单导出。');
  await document.fonts.ready;
  const mark=new Image();mark.src=mediaArt['brand-mark'];await mark.decode();
  const W=960,H=Math.max(1140,900+items.length*106);
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const ctx=cv.getContext('2d');
  // Deep forest outer mat
  const mat=ctx.createLinearGradient(0,0,W,H);
  mat.addColorStop(0,'#1b3228');mat.addColorStop(1,'#102019');
  ctx.fillStyle=mat;ctx.fillRect(0,0,W,H);

  // Cotton rag paper sheet
  const m=44,pw=W-m*2,ph=H-m*2;
  ctx.save();
  ctx.shadowColor='rgba(4,12,8,0.52)';ctx.shadowBlur=32;ctx.shadowOffsetY=14;
  const paper=ctx.createLinearGradient(m,m,W-m,H-m);
  paper.addColorStop(0,'#faf3e4');paper.addColorStop(.55,'#f3ead6');paper.addColorStop(1,'#e9dec5');
  ctx.fillStyle=paper;
  ctx.beginPath();ctx.roundRect(m,m,pw,ph,20);ctx.fill();
  ctx.restore();

  // Subtle laid horizontal cotton fibers
  ctx.save();ctx.beginPath();ctx.roundRect(m,m,pw,ph,20);ctx.clip();
  ctx.strokeStyle='rgba(130,108,78,0.065)';ctx.lineWidth=1;
  for(let y=m+10;y<m+ph;y+=7){ctx.beginPath();ctx.moveTo(m,y);ctx.lineTo(m+pw,y);ctx.stroke()}
  // Top deep-pine letterhead band
  const headH=156;
  const headGrad=ctx.createLinearGradient(m,m,m+pw,m+headH);
  headGrad.addColorStop(0,'#213a30');headGrad.addColorStop(1,'#162a22');
  ctx.fillStyle=headGrad;ctx.fillRect(m,m,pw,headH);
  ctx.fillStyle='#c9a673';ctx.fillRect(m,m+headH-3,pw,3);
  ctx.restore();

  // Inner editorial double frame
  ctx.strokeStyle='rgba(154,128,88,0.34)';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.roundRect(m+16,m+headH+16,pw-32,ph-headH-32,12);ctx.stroke();

  // Letterhead copy
  const lx=m+48;
  ctx.fillStyle='#e8cb99';ctx.font='600 18px Georgia,"Source Han Serif SC",serif';
  ctx.drawImage(mark,lx,m+28,50,50);
  ctx.fillText('ROAMIND · 游心档期与人均报价单',lx+64,m+60);
  ctx.fillStyle='#fdf3de';ctx.font='700 38px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText(fitQuoteText(ctx,String(spec.title||'游心行程报价单'),pw-96),lx,m+114);

  // Crimson sculpted stamp seal on top right of cotton body
  ctx.save();
  ctx.translate(W-m-164,m+headH+46);ctx.rotate(-0.07);
  ctx.strokeStyle='#9b3328';ctx.lineWidth=3;ctx.strokeRect(0,0,118,48);
  ctx.strokeStyle='rgba(155,51,40,0.45)';ctx.lineWidth=1;ctx.strokeRect(4,4,110,40);
  ctx.fillStyle='#9b3328';ctx.font='700 22px "Source Han Serif SC","Songti SC",serif';
  ctx.textAlign='center';ctx.fillText(fitQuoteText(ctx,spec.seal||'游心核验',103),59,32);
  ctx.restore();

  // Subtitle & metadata
  let y=m+headH+66;
  ctx.fillStyle='#7c6241';ctx.font='600 21px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText(fitQuoteText(ctx,String(spec.subtitle||'同游参考清单 · 核位前不扣款'),pw-245),lx,y);
  y+=46;

  // Per-person hero split box (the WeChat group decision driver!)
  const boxH=194,bx=lx,bw=pw-96;
  ctx.fillStyle='rgba(33,57,47,0.08)';
  ctx.beginPath();ctx.roundRect(bx,y,bw,boxH,14);ctx.fill();
  ctx.strokeStyle='rgba(146,120,82,0.46)';ctx.lineWidth=1.5;
  ctx.setLineDash([7,6]);ctx.beginPath();ctx.roundRect(bx,y,bw,boxH,14);ctx.stroke();ctx.setLineDash([]);

  ctx.fillStyle='#5c5543';ctx.font='600 20px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText('参考合计',bx+30,y+46);
  ctx.fillStyle='#8c4527';ctx.font='700 44px Georgia,"Source Han Serif SC",serif';
  ctx.fillText(String(spec.total||'¥0'),bx+30,y+106,bw-370);

  // Right side: Per-person pill highlight (kept cleanly above the full-width dateNote!)
  const pillW=296,pillH=104,px=bx+bw-pillW-24,py=y+22;
  ctx.fillStyle='#21392f';ctx.beginPath();ctx.roundRect(px,py,pillW,pillH,12);ctx.fill();
  ctx.fillStyle='#e5c998';ctx.font='600 18px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText('按 '+Math.max(1,Number(spec.people||2))+' 人折算人均',px+24,py+38);
  ctx.fillStyle='#fff4db';ctx.font='700 35px Georgia,"Source Han Serif SC",serif';
  ctx.fillText(String(spec.perPerson||'—'),px+24,py+84,pillW-48);

  // Full-width bottom date/status bar inside box — zero collision with right pill!
  ctx.strokeStyle='rgba(146,120,82,0.28)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(bx+26,y+144);ctx.lineTo(bx+bw-26,y+144);ctx.stroke();
  ctx.fillStyle='#4f5d50';ctx.font='500 18px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText(fitQuoteText(ctx,String(spec.dateNote||'档期以旅行社/行家最终核对为准'),bw-60),bx+30,y+175);

  y+=boxH+38;
  // Section divider
  ctx.fillStyle='#20352b';ctx.font='700 22px "Source Han Serif SC","Songti SC",serif';
  ctx.fillText('清单明细（共 '+items.length+' 项）',lx,y);
  y+=20;
  ctx.strokeStyle='rgba(146,120,82,0.4)';ctx.lineWidth=1.5;
  ctx.beginPath();ctx.moveTo(lx,y);ctx.lineTo(W-m-48,y);ctx.stroke();
  y+=16;

  for(const item of items){
   ctx.fillStyle='#1f342b';ctx.font='600 24px "Source Han Serif SC","Songti SC",serif';
   ctx.fillText(fitQuoteText(ctx,String(item.title||'旅行项目'),bw-248),lx,y+32);
   ctx.fillStyle='#685d49';ctx.font='500 19px "Source Han Serif SC","Songti SC",serif';
   ctx.fillText(fitQuoteText(ctx,String(item.meta||''),bw-32),lx,y+66);
   ctx.save();ctx.textAlign='right';ctx.fillStyle='#8c4527';ctx.font='700 25px Georgia,"Source Han Serif SC",serif';
   ctx.fillText(String(item.price||'待报价'),W-m-48,y+44,220);ctx.restore();
   y+=94;
   ctx.strokeStyle='rgba(146,120,82,0.22)';ctx.lineWidth=1;
   ctx.beginPath();ctx.moveTo(lx,y);ctx.lineTo(W-m-48,y);ctx.stroke();
   y+=10;
  }

  // Contract & assurance notes
  y=Math.max(y+22,H-m-170);
  ctx.fillStyle='#4a5343';ctx.font='500 19px "Source Han Serif SC","Songti SC",serif';
  const noteLines=wrapText(ctx,spec.note||'纯玩无购物 · 费用口径透明 · 本单为同行参考报价，确认档期前不扣款、不占真实名额。',bw,3);
  noteLines.forEach((line,i)=>ctx.fillText(line,lx,y+i*31));

  // Bottom brand footer
  ctx.strokeStyle='rgba(146,120,82,0.34)';ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(lx,H-m-68);ctx.lineTo(W-m-48,H-m-68);ctx.stroke();
  ctx.fillStyle='#78684e';ctx.font='600 17px Georgia,"Source Han Serif SC",serif';
  ctx.fillText('游心 ROAMIND · 旅途手账与精选在地行家',lx,H-m-34);
  ctx.save();ctx.textAlign='right';
  ctx.fillText(fitQuoteText(ctx,String(spec.code||new Date().toISOString().slice(0,10)),bw-350),W-m-48,H-m-34);
  ctx.restore();

  const blob=await new Promise((res,rej)=>cv.toBlob(b=>b?res(b):rej(Error('棉纸报价图生成失败')),'image/png'));
  return {blob,dataUrl:cv.toDataURL('image/png')};
 }
 async function exportQuotePNG(spec={}){
  const {blob,dataUrl}=await renderQuotePNG(spec);
  await exportFiles([{blob,filename:filename('游心棉纸报价单-'+(spec.title||'行程'))+'.png'}],{mode:'share',title:(spec.title||'游心')+' · 棉纸档期报价单'});
  return {blob,dataUrl};
 }
 window.addEventListener('roamind:incoming',e=>receive(e.detail.url));
 return {open,receive,presentIncoming,restoreIncoming,exportFiles,exportQuotePNG,renderQuotePNG,filename,poster,planHtml,bookFile,sharePageImage};
})();

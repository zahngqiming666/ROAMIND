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
 async function bookFile(book,progress=()=>{},{signal}={}){const report=text=>{if(signal?.aborted)throw new DOMException('已取消分享','AbortError');progress(text)};const edition=await JourneyShare.edition(book,report);return FolioStandalone.blob(edition,{signal,report});}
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
  const postcardSection=isBook?'<div class="rs-preview-modes" role="tablist" aria-label="预览卡片样式"><button type="button" role="tab" data-preview-mode="poster" aria-selected="true">珍藏竖卡</button><button type="button" role="tab" data-preview-mode="postcard" aria-selected="false">3D 明信片</button></div>':'';
  const postcardStage=isBook?'<div class="rs-postcard-wrap" data-postcard-wrap hidden><div class="rs-postcard-stage"><button type="button" class="rs-postcard-card" data-postcard-flip aria-pressed="false" aria-label="轻触翻转明信片正反面"><span class="rs-postcard-face rs-postcard-front"><img data-postcard-front alt="明信片正面"></span><span class="rs-postcard-face rs-postcard-back"><img data-postcard-back alt="明信片背面"></span></button></div><div class="rs-postcard-tools"><button type="button" class="rs-flip-btn" data-postcard-flip-btn>翻转看背面 ↻</button><label class="rs-postcard-note"><span>背面寄语</span><input type="text" maxlength="48" data-postcard-msg placeholder="写一句给远方的寄语…" value="'+clean(value.summary||'')+'"></label></div><button type="button" class="rs-single-save" data-share-postcard>'+icon('image')+'<span>导出正反双联明信片图片</span></button></div>':'';
  openSheet(label,'<section class="rs-share"><article class="rs-summary">'+thumb+'<div class="rs-summary-body"><span class="rs-summary-kicker">'+clean(kicker)+'</span><h2>'+clean(value.title)+'</h2>'+(subject?'<p>'+clean(subject)+'</p>':'')+'</div></article>'+(isBook?'<div class="rs-palette" data-rs-palette hidden></div>':'')+'<div class="rs-actions">'+actions+'</div><p class="rs-status" role="status" data-tone="info" aria-live="polite"></p><details class="rs-preview-details" open><summary><span>珍藏卡逐张预览</span><small data-preview-badge>'+(isBook?(pageCount?'共 '+(pageCount+1)+' 张':'封面'):'正在排版')+'</small></summary>'+postcardSection+'<div class="rs-preview-nav" data-preview-nav hidden><button type="button" data-preview-step="-1" aria-label="上一张珍藏卡">‹</button><div class="rs-preview-tabs" data-preview-tabs role="tablist" aria-label="选择预览页"></div><button type="button" data-preview-step="1" aria-label="下一张珍藏卡">›</button></div><div data-poster-wrap><figure class="rs-image-preview"><p data-preview-status>正在绘制珍藏卡预览…</p><img data-card-preview hidden alt="即将分享的珍藏卡图片"></figure><button type="button" class="rs-single-save" data-share-single hidden>'+icon('image')+'<span data-single-label>仅保存当前预览的这一张图片</span></button></div>'+postcardStage+'</details><details class="rs-help"><summary>'+icon('shield')+'分享内容与打开方式</summary><p class="rs-note">'+(isBook?'手账文件包含本册封面、已编排书页和页内影音。朋友保存后用任意浏览器打开，即可体验逼真的翻页手账或连续浏览。':isJourney?'包含这趟行程的名称、日期、每日安排和说明，私人片刻和对话不会加入。行程文件保存后可直接用浏览器阅读。':'包含所选项目的信息；档期和费用需向服务方确认。')+'</p><p class="rs-note">文件和图片是分享时的副本，发出后无法远程撤回。</p></details></section>',h=>{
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
   const posterWrap=section.querySelector('[data-poster-wrap]'),postcardWrap=section.querySelector('[data-postcard-wrap]'),postcardCard=section.querySelector('[data-postcard-flip]'),postcardFront=section.querySelector('[data-postcard-front]'),postcardBack=section.querySelector('[data-postcard-back]'),postcardFlipBtn=section.querySelector('[data-postcard-flip-btn]'),postcardMsg=section.querySelector('[data-postcard-msg]');
   const cache=new Map(),blobCache=new Map();
   let cardItems=[],activeCard=isBook&&pageCount>0?1:0,renderEpoch=0,previewMode='poster',flipped=false,postcardEpoch=0,msgTimer=0;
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
   async function renderPostcardPreview(){
    if(!isBook||!postcardWrap||!alive())return;
    const epoch=++postcardEpoch;
    const pageIdx=cardItems[activeCard]?.pageIndex??(activeCard-1);
    const msg=postcardMsg?.value||'';
    try{
     const [fBlob,bBlob]=await Promise.all([
      RoamindShareCards.postcardFace(value,pageIdx,'front',{message:msg,signal:controller.signal}),
      RoamindShareCards.postcardFace(value,pageIdx,'back',{message:msg,signal:controller.signal})
     ]);
     if(!alive()||epoch!==postcardEpoch)return;
     const fu=URL.createObjectURL(fBlob),bu=URL.createObjectURL(bBlob);urls.push(fu,bu);
     if(postcardFront)postcardFront.src=fu;
     if(postcardBack)postcardBack.src=bu;
    }catch{}
   }
   async function showCard(idx){
    if(!alive())return;
    activeCard=Math.max(0,Math.min(Math.max(0,cardItems.length-1),idx));
    syncNav();
    if(previewMode==='postcard'){renderPostcardPreview();return}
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
   if(isBook){
    section.querySelectorAll('[data-preview-mode]').forEach(btn=>btn.onclick=()=>{
     previewMode=btn.dataset.previewMode;
     section.querySelectorAll('[data-preview-mode]').forEach(x=>x.setAttribute('aria-selected',String(x===btn)));
     if(posterWrap)posterWrap.hidden=previewMode!=='poster';
     if(postcardWrap)postcardWrap.hidden=previewMode!=='postcard';
     if(previewMode==='postcard')renderPostcardPreview();else showCard(activeCard);
    });
    const doFlip=()=>{
     flipped=!flipped;
     window.RoamindTactile?.stamp?.();
     postcardCard?.classList.toggle('is-flipped',flipped);
     postcardCard?.setAttribute('aria-pressed',String(flipped));
     if(postcardFlipBtn)postcardFlipBtn.textContent=flipped?'翻回看正面 ↺':'翻转看背面 ↻';
    };
    if(postcardCard)postcardCard.onclick=doFlip;
    if(postcardFlipBtn)postcardFlipBtn.onclick=doFlip;
    if(postcardMsg)postcardMsg.oninput=()=>{clearTimeout(msgTimer);msgTimer=setTimeout(()=>renderPostcardPreview(),280);};
    act('[data-share-postcard]',async()=>{
     const pageIdx=cardItems[activeCard]?.pageIndex??(activeCard-1);
     const pairBlob=await RoamindShareCards.postcardPair(value,pageIdx,{message:postcardMsg?.value||'',signal:controller.signal});
     if(alive())await exportFiles([{blob:pairBlob,filename:filename(value.title+'-双面明信片')+'.png'}],{title:value.title+' · 明信片',text:value.title});
    });
   }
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
 window.addEventListener('roamind:incoming',e=>receive(e.detail.url));
 return {open,receive,presentIncoming,restoreIncoming,exportFiles,filename,poster,planHtml,bookFile};
})();

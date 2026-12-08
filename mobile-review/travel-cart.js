/* A shared travel list for local services and selected routes. Demo confirmation
 * is explicit: no gateway call, inventory reservation, or paid state is invented. */
window.TravelCart=(()=>{
 const M=TravelCartModel,key='roamind.travel-cart.v1';
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clip=(value,max)=>String(value??'').trim().slice(0,max);
 const money=cents=>RoamindUI.money(cents/100);
 const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
 const cents=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&Number.isSafeInteger(Math.round(value*100))?Math.round(value*100):null;
 const read=()=>M.parse(localStorage.getItem(key));
 const authenticated=()=>window.RoamindAccount?.authenticated===true;
 let removed=null;
 function comboCandidates(items){
  const catalog=window.CommerceService?.catalog?.().filter(o=>o&&o.type!=='custom')||[];
  if(!catalog.length)return [];
  const inCart=new Set(items.filter(i=>i.kind==='service').map(i=>i.productId));
  const cities=items.map(i=>RoamindUI.cityLabel(i.place,'')).join(' ');
  const matches=o=>RoamindUI.cityLabel(o.city,'').split(/\s*·\s*/).some(city=>city&&cities.includes(city));
  const prefOrder=['transfer','photo','guide','charter','experience','stay'];
  return catalog.filter(o=>!inCart.has(o.id)).sort((a,b)=>{
   const am=matches(a)?0:1;
   const bm=matches(b)?0:1;
   if(am!==bm)return am-bm;
   const ai=prefOrder.indexOf(a.type),bi=prefOrder.indexOf(b.type);
   return (ai<0?99:ai)-(bi<0?99:bi);
  }).slice(0,2);
 }
 function feedback(host,message,tone='error'){const node=host?.querySelector('[data-tc-status]');if(node){node.textContent=message;node.dataset.tone=tone}else toast(message,undefined,tone)}
 function write(next,host){
  try{const raw=JSON.stringify(next);M.parse(raw);localStorage.setItem(key,raw)}
  catch{feedback(host,'清单未能保存，原有项目仍然保留。请检查本机空间后重试。');return false}
  // A later backup marker or visual counter is not the durable cart transaction.
  try{if(typeof Client!=='undefined')Client.changed?.()}catch{try{toast('清单已保存，但自动备份暂未更新，可稍后在设置里重试。',undefined,'warning')}catch{}}
  try{updateEntries()}catch{}
  return true;
 }
 const count=()=>{if(!authenticated())return 0;try{return read().items.length}catch{return 0}};
 const bag='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7.5h14l1 13H4l1-13Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/></svg>';
 function updateEntries(){
  const n=count();
  for(const button of document.querySelectorAll('[data-travel-cart]')){
   const badge=button.querySelector('em');
   badge.textContent=n>99?'99+':n?String(n):'';badge.hidden=!n;
   button.setAttribute('aria-label','配装袋 · 行程清单'+(n?'，'+n+'项':''));
  }
 }
 function mountEntry(scope,area){
  if(!['service','tour'].includes(area)||scope.querySelector('[data-travel-cart]'))return;
  let row=scope.querySelector('.xy-tour-top');
  if(row)row.classList.add('tc-tour-tabs');else{const primary=scope.querySelector('[data-band=primary]');if(!primary)return;row=document.createElement('div');row.className='tc-tabs';primary.before(row);row.append(primary)}
  const button=document.createElement('button');button.type='button';button.dataset.travelCart='';button.className='tc-entry';
  button.setAttribute('aria-haspopup','dialog');button.innerHTML=bag+'<span>配装袋</span><em hidden aria-hidden="true"></em>';
  button.onclick=e=>{e.stopPropagation();open()};row.append(button);updateEntries();
 }
 function source(kind,id){
  if(kind==='service'){
   const p=window.CommerceService?.catalog().find(p=>p.id===id);if(!p||p.type==='custom')return null;
   return {kind,id:p.id,title:p.title,provider:p.provider,place:p.place||p.city,image:p.image,unit:p.unit||'次',unitCents:['site','project'].includes(p.type)?null:cents(p.price),type:p.type,published:!!p.published};
  }
  const p=window.CommerceTours?.cartProduct(id);if(!p)return null;
  const dates=(p.departures||[]).map((d,i)=>({...d,cartId:typeof d.id==='string'&&d.id?d.id:p.published?'':'sample:'+d.date+':'+i,cartLabel:clip(d.label||d.conditions||d.meetingPoint||((p.departures||[]).filter(s=>s.date===d.date).length>1?'班期 '+(i+1):''),180)})).filter(d=>d.cartId);
  return {kind,id:p.id,title:p.title,provider:p.supplier?.name||'旅行社待确认',place:p.area||p.place,image:p.image||p.poster,unit:p.priceUnit||'人',dates,time:p.times?.[0]?.[0]||'',published:!!p.published};
 }
 const expiry=slot=>typeof slot?.priceValidUntil==='number'?slot.priceValidUntil:Date.parse(slot?.priceValidUntil||'');
 function quoteIssue(p,slot){return p.published&&(!Number.isFinite(expiry(slot))||expiry(slot)<=Date.now())?'班期报价已到期或尚未核验，请刷新后重新选择':''}
 function itemFrom(p,values){
  const requested=values.departure||values.departureId,slot=p.kind==='tour'?p.dates.find(d=>d.cartId===requested):null;
  if(p.kind==='tour'&&!slot)throw Error('请选择这条路线可用的班期。');
  if(slot&&quoteIssue(p,slot))throw Error(quoteIssue(p,slot));
  const people=Number(values.people),quantity=p.unit==='人'?people:Number(values.quantity||1),nights=p.unit==='间夜'?Number(values.nights||1):1;
  const item={key:p.kind+':'+p.id,kind:p.kind,productId:p.id,title:clip(p.title,180),provider:clip(p.provider,180),place:clip(p.place,180),image:clip(p.image,500),unit:clip(p.unit,20),unitCents:p.kind==='tour'?cents(slot.unit):p.unitCents,quantity,people,nights,date:String(slot?slot.date:values.date||''),time:clip(p.kind==='tour'?p.time:values.time||'',5),notes:clip(values.notes,250),selected:values.selected!==false,departureId:slot?.cartId||'',departureLabel:slot?.cartLabel||'',priceValidUntil:slot&&Number.isFinite(expiry(slot))?expiry(slot):null};
  if(!M.validItem(item)||item.date<today())throw Error('请填写今天或以后的有效日期，以及 1–100 之间的人数、数量。');
  if(slot&&!slot.manual&&quantity>slot.remaining)throw Error('这个班期的余位不足，请减少数量或更换班期。');
  return item;
 }
 function issue(item){
  if(item.date<today())return '日期已过，请重新选择';
  const p=source(item.kind,item.productId);if(!p)return '项目已下架，请移除或换一项';
  if(p.unit!==item.unit)return '计价单位有更新，请重新核对';
  if(item.kind==='tour'){
   const slot=p.dates.find(d=>d.cartId===item.departureId&&d.date===item.date);if(!slot)return '该班期已更新，请重新选择';
   if(quoteIssue(p,slot)||item.priceValidUntil!==null&&item.priceValidUntil<=Date.now())return '班期报价已到期，请刷新并重新核对';
   if(slot.cartLabel!==item.departureLabel)return '班期说明有更新，请重新核对';
   if(!slot.manual&&item.quantity>slot.remaining)return '当前余位不足，请调整数量';
   if(cents(slot.unit)!==item.unitCents)return '参考价有更新，请重新核对';
  }else if(p.unitCents!==item.unitCents)return '参考价有更新，请重新核对';
  return '';
 }
 function image(item){const src=typeof mediaArt!=='undefined'?mediaArt[item.image]||(/^\/remote-media\//.test(item.image)?item.image:''):'';return src?'<img src="'+esc(src)+'" alt="" loading="lazy">':'<span class="tc-image-fallback" aria-hidden="true">'+(item.kind==='tour'?'旅':'行')+'</span>'}
 const kindName=item=>item.kind==='tour'?'精选路线':'在地服务';
 const quantityText=item=>item.quantity+' '+(item.unit==='间夜'?'间 × '+item.nights+' 晚':item.unit)+(item.unit==='人'?'':' · '+item.people+' 人同行');
 function price(item){return item.unitCents===null?'待报价':money(M.total([item]).cents)}
 function status(){return '<p class="tc-status" data-tc-status role="status" aria-live="polite"></p>'}
 function browse(area){closeSheet();switchTo(area,'browse','all')}
 function guard(callback,action='cart',id){return RoamindAccount.requireSignedIn(callback,{v:1,action,...(id?{id}:{})})}
 function open(options={}){return guard(()=>show(options))}
 function show({back}={}){
  let state;try{state=read()}catch(error){openSheet('行程清单','<section class="tc-empty"><h2>清单暂时没打开</h2><p>'+esc(error.message)+'</p><button type="button" class="tc-primary" data-tc-retry>重新读取</button></section>',h=>{h.querySelector('button').onclick=()=>show({back})},{kind:'travel-cart',back});return}
  const selected=state.items.filter(i=>i.selected),summary=M.total(selected),problems=new Map(state.items.map(i=>[i.key,issue(i)]));
  const activeSplit=state.defaults.splitPeople||Math.max(1,selected[0]?.people||state.defaults.people||2);
  const perPersonCents=Math.round(summary.cents/Math.max(1,activeSplit));
  const combos=state.items.length?comboCandidates(state.items):[];
  const {cityLabel}=RoamindUI;
  const comboShelf=combos.length?'<section class="tc-combo-shelf" aria-label="顺手拼一项在地服务"><header><strong>顺手拼一项在地服务</strong><small>组合核档期更省心</small></header><div class="tc-combo-list">'+combos.map(o=>'<div class="tc-combo-card"><div class="tc-combo-info"><small>'+esc(cityLabel(o.city))+' · '+esc(o.provider)+'</small><b>'+esc(o.title)+'</b><span>'+(o.price?'参考 ¥'+o.price+'/'+(o.unit||'次'):'按项目答复')+'</span></div><button type="button" class="tc-combo-add" data-tc-combo="'+esc(o.id)+'">＋ 拼入</button></div>').join('')+'</div></section>':'';
  const splitBar=state.items.length?'<div class="tc-split-bar" role="group" aria-label="按同行人数折算人均"><span>同行分摊</span><div>'+[1,2,3,4,6].map(n=>'<button type="button" data-tc-split="'+n+'" aria-pressed="'+(activeSplit===n)+'">'+n+'人</button>').join('')+'</div></div>':'';
  const line=item=>'<article class="tc-line" data-tc-line="'+esc(item.key)+'"><label class="tc-check"><input type="checkbox" data-tc-select="'+esc(item.key)+'" '+(item.selected?'checked':'')+' aria-label="选择'+esc(item.title)+'"></label>'+image(item)+'<div class="tc-line-copy"><small>'+kindName(item)+' · '+esc(item.provider)+'</small><h3>'+esc(item.title)+'</h3><p>'+esc(item.date+(item.time?' '+item.time:''))+'<br>'+esc(quantityText(item))+'</p><div class="tc-line-bottom"><strong>'+price(item)+'</strong><button type="button" data-tc-edit="'+esc(item.key)+'">修改 <span aria-hidden="true">⌄</span></button><button type="button" data-tc-remove="'+esc(item.key)+'" aria-label="移除'+esc(item.title)+'">移除</button></div>'+(problems.get(item.key)?'<p class="tc-issue">'+esc(problems.get(item.key))+'</p>':'')+'</div></article>';
  const body='<section class="tc-sheet"><header class="tc-heading"><div><p>把这趟需要的，一起收好</p><h2>'+state.items.length+' 项行程配装</h2></div><button type="button" data-tc-history>报价记录 <span>'+state.orders.length+'</span> ›</button></header>'+
   (state.items.length?'<details class="tc-common"><summary>统一设置日期与人数 <span>少填几次</span></summary><form data-tc-common><label>日期<input name="date" type="date" min="'+today()+'" value="'+esc(state.defaults.date>=today()?state.defaults.date:'')+'"></label><label>同行人数<input name="people" type="number" min="1" max="100" step="1" value="'+state.defaults.people+'" required></label><button type="submit">应用到已选项目</button><small>无对应班期或余位不足的路线会保留原安排，逐项提示。</small></form></details><div class="tc-selection"><label><input type="checkbox" data-tc-select-all '+(selected.length===state.items.length?'checked':'')+'> 全选</label><span>已选 '+selected.length+' / '+state.items.length+'</span></div><div class="tc-lines">'+state.items.map(line).join('')+'</div>'+comboShelf:'<div class="tc-empty">'+bag+'<h3>先把喜欢的安排放进来</h3><p>在地行家和精选路线共用这份配装袋。<br>拼好以后一起核档期、算人均。</p><div><button type="button" data-tc-browse="service">找在地行家</button><button type="button" data-tc-browse="tour">看精选路线</button></div></div>')+
   (removed?'<div class="tc-undo">已移除「'+esc(removed.title)+'」<button type="button" data-tc-undo>撤销</button></div>':'')+status()+
   (state.items.length?'<footer class="tc-checkout">'+splitBar+'<div><span>已选参考合计</span><strong>'+money(summary.cents)+'</strong><em class="tc-per-person">按 '+activeSplit+' 人折算 · 人均约 '+money(perPersonCents)+'</em>'+(summary.unquoted?'<small>另有 '+summary.unquoted+' 项待报价</small>':'')+'</div><button type="button" class="tc-primary" data-tc-checkout '+(!selected.length||selected.some(i=>problems.get(i.key))?'disabled':'')+'>一起核档期 <span>'+summary.count+' 项</span></button><p>统一核对档期后再签约；当前演示不扣款、不占用真实名额。</p></footer>':'')+'</section>';
  openSheet('行程配装袋',body,h=>{
   const restore=()=>show({back});
   h.onclick=e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-tc-history'))return history(restore);
    if(b.dataset.tcBrowse)return browse(b.dataset.tcBrowse);
    if(b.dataset.tcSplit){const fresh=read();fresh.defaults.splitPeople=Number(b.dataset.tcSplit);fresh.revision++;if(!write(fresh,h))return;window.RoamindTactile?.tick?.();const top=h.scrollTop;restore();document.getElementById('ltSheetBody').scrollTop=top;return}
    if(b.dataset.tcCombo){edit('service',b.dataset.tcCombo,{back:restore,preferredPeople:activeSplit});return}
    if(b.dataset.tcEdit){const item=read().items.find(i=>i.key===b.dataset.tcEdit);if(item)edit(item.kind,item.productId,{back:restore});return}
    if(b.dataset.tcRemove){const fresh=read(),at=fresh.items.findIndex(i=>i.key===b.dataset.tcRemove);if(at<0)return;const before=fresh.items.splice(at,1)[0];fresh.revision++;if(write(fresh,h)){removed=before;restore()}return}
    if(b.hasAttribute('data-tc-undo')&&removed){try{const fresh=read();if(fresh.items.some(i=>i.key===removed.key)){feedback(h,'这个项目已重新加入，现有安排保持不变。','info');return}const next=M.upsert(fresh,removed);if(write(next,h)){removed=null;restore()}}catch(error){feedback(h,error.message)}return}
    if(b.hasAttribute('data-tc-checkout'))return review(restore);
   };
   h.querySelectorAll('[data-tc-select],[data-tc-select-all]').forEach(input=>input.onchange=()=>{
    const fresh=read();for(const item of fresh.items)if(input.hasAttribute('data-tc-select-all')||item.key===input.dataset.tcSelect)item.selected=input.checked;
    fresh.revision++;if(write(fresh,h)){const top=h.scrollTop;restore();document.getElementById('ltSheetBody').scrollTop=top}else input.checked=!input.checked;
   });
   const f=h.querySelector('[data-tc-common]');if(f)f.onsubmit=e=>{
    e.preventDefault();const people=Number(f.elements.people.value),date=f.elements.date.value;
    if(!Number.isInteger(people)||people<1||people>100||date&&(!M.date(date)||date<today())){feedback(h,'请核对日期和 1–100 之间的同行人数。');return}
    const fresh=read(),skipped=[];let changed=0;
    for(let i=0;i<fresh.items.length;i++){const item=fresh.items[i];if(!item.selected)continue;const p=source(item.kind,item.productId);try{if(!p)throw Error('项目已下架');let departureId=item.departureId;if(p.kind==='tour'&&date&&date!==item.date){const matches=p.dates.filter(d=>d.date===date);if(matches.length!==1)throw Error(matches.length?'当天有多个班期，请单独选择':'当天没有可选班期');departureId=matches[0].cartId}fresh.items[i]=itemFrom(p,{...item,departureId,people,date:date||item.date});changed++}catch(error){skipped.push(item.title+'：'+error.message)}}
    if(!changed){feedback(h,skipped.length?skipped.join('；'):'请先选择要一起设置的项目。');return}
    fresh.defaults={...fresh.defaults,date:date||fresh.defaults.date,people,splitPeople:people};fresh.revision++;
    if(write(fresh,h)){restore();feedback(document.getElementById('ltSheetBody'),'已更新 '+changed+' 项。'+(skipped.length?'以下保留原安排：'+skipped.join('；'):''),skipped.length?'warning':'success')}
   };
  },{kind:'travel-cart',back});
 }
 function edit(kind,id,{back,draft=null,notice='',preferredPeople=0,preferredDate=''}={}){
  const p=source(kind,id);if(!p){toast('这个项目已更新或不再提供，请重新选择。',undefined,'warning');return open()}
  const state=read(),old=state.items.find(i=>i.key===kind+':'+id),defaults=state.defaults,input={...(draft||old||{}),...(preferredPeople?{people:preferredPeople}:{}),...(preferredDate?{date:preferredDate}:{})};
  const slots=(p.dates||[]).filter(d=>d.date>=today()&&(d.manual||d.remaining>0));
  if(kind==='tour'&&!slots.length){toast('这条路线暂时没有可选班期，可先看看其他路线。',undefined,'info');return}
  const initialSlot=kind==='tour'?(slots.find(d=>d.cartId===(input.departure||input.departureId))||slots.find(d=>d.date===(input.date||defaults.date))||slots[0]):null;
  const initialDate=initialSlot?.date||(input.date>=today()?input.date:defaults.date>=today()?defaults.date:today());
  const body='<section class="tc-config"><form class="mf-application" data-tc-config><div class="mf-fields"><header class="tc-product">'+image(p)+'<div><small>'+kindName(p)+'</small><h2>'+esc(p.title)+'</h2><p>'+esc(p.provider)+'</p></div></header><label>'+(kind==='tour'?'出发班期':'使用日期')+(kind==='tour'?'<select name="departure" required>'+slots.map(d=>'<option value="'+esc(d.cartId)+'" '+(d===initialSlot?'selected':'')+'>'+esc(d.date)+' · '+(cents(d.unit)===null?'待报价':money(cents(d.unit))+'/'+p.unit)+' · '+esc(d.cartLabel||(d.manual?'余位待核实':'余 '+d.remaining))+'</option>').join('')+'</select>':'<input name="date" type="date" min="'+today()+'" value="'+initialDate+'" required>')+'</label><div class="tc-field-pair"><label>同行人数<input name="people" type="number" min="1" max="100" step="1" value="'+(input.people||defaults.people)+'" required></label>'+(p.unit!=='人'?'<label>'+esc(p.unit==='间夜'?'客房间数':'数量（'+p.unit+'）')+'<input name="quantity" type="number" min="1" max="100" step="1" value="'+(input.quantity||1)+'" required></label>':'')+'</div>'+(p.unit==='间夜'?'<label>入住晚数<input name="nights" type="number" min="1" max="60" step="1" value="'+(input.nights||1)+'" required></label>':'')+(kind==='service'?'<label><span>希望开始的时间<small class="tc-optional">选填</small></span><input name="time" type="time" value="'+esc(input.time||'')+'"></label>':'')+'<label><span>补充说明<small class="tc-optional">选填</small></span><textarea name="notes" rows="2" maxlength="250" placeholder="例如同行长辈、接送地点或特别安排">'+esc(input.notes||'')+'</textarea></label><p class="tc-departure-detail" data-tc-departure></p><p class="tc-note">'+(kind==='tour'?'班期和余位还需旅行社核实。':'档期和最终费用还需服务方确认。')+'加入清单后，可与其他安排一起确认。</p></div><footer class="mf-submit"><div class="tc-config-total"><span>参考金额</span><strong data-tc-price></strong><button type="button" data-tc-refresh>刷新金额</button></div><button type="submit" class="tc-primary">'+(notice?'核对完成，加入清单':old?'更新清单中的安排':'加入行程清单')+' '+bag+'</button>'+status()+'</footer></form></section>';
  openSheet(old?'修改清单安排':'加入行程清单',body,h=>{
   const f=h.querySelector('form'),values=()=>Object.fromEntries(new FormData(f));let displayed='';
   const terms=item=>JSON.stringify([item.unit,item.unitCents,item.quantity,item.nights,item.people,item.date,item.time,item.departureId,item.departureLabel,item.title,item.provider,item.place]);
   const update=()=>{try{const item=itemFrom(p,values());h.querySelector('[data-tc-price]').textContent=price(item);h.querySelector('[data-tc-departure]').textContent=item.departureLabel;displayed=terms(item)}catch(error){h.querySelector('[data-tc-price]').textContent='请核对安排';h.querySelector('[data-tc-departure]').textContent=error.message;displayed=''}};
   f.oninput=update;f.onchange=update;update();if(notice)feedback(h,notice,'warning');
   h.querySelector('[data-tc-refresh]').onclick=async e=>{const b=e.currentTarget;b.disabled=true;const pending=values();try{if(kind==='tour')await window.TourCatalog?.refresh();if(f.isConnected)edit(kind,id,{back,draft:pending,notice:'已重新读取当前目录，请核对安排和参考金额。'})}finally{if(b.isConnected)b.disabled=false}};
   f.onsubmit=e=>{e.preventDefault();const button=f.querySelector('[type=submit]');if(button.disabled||!f.isConnected)return;button.disabled=true;
    try{const freshProduct=source(kind,id);if(!freshProduct)throw Error('这个项目已下架，请重新选择。');const pending=values(),item=itemFrom(freshProduct,{...pending,selected:old?.selected!==false});if(terms(item)!==displayed){edit(kind,id,{back,draft:pending,notice:'项目信息或参考价有更新，请核对后再次确认。'});return}const next=M.upsert(read(),item);if(!write(next,h)){button.disabled=false;return}removed=null;
     openSheet('已收进行程清单','<section class="tc-added"><span class="tc-success" aria-hidden="true">✓</span><h2>'+esc(old?'安排已更新':'已经放进清单')+'</h2><p>'+esc(item.title)+'</p><small>'+esc(item.date)+' · '+esc(quantityText(item))+'</small><strong>'+price(item)+'<small>参考金额</small></strong><button type="button" class="tc-primary" data-tc-view>查看清单 · '+next.items.length+' 项</button><button type="button" class="tc-secondary" data-tc-continue>继续挑选</button></section>',node=>{node.querySelector('[data-tc-view]').onclick=()=>open({back});node.querySelector('[data-tc-continue]').onclick=()=>back?back():browse(kind==='tour'?'tour':'service')},{kind:'travel-cart',back:back||(()=>open())});
    }catch(error){feedback(h,error.message);button.disabled=false}
   };
  },{kind:'travel-cart',back:back||(()=>open())});
 }
 function add(kind,id,options={}){return guard(()=>edit(kind,id,options),'cart-add-'+kind,id)}
 function review(back){
  const state=read(),items=state.items.filter(i=>i.selected);if(!items.length)return open();
  const errors=items.map(i=>[i,issue(i)]).filter(([,error])=>error);if(errors.length){show();feedback(document.getElementById('ltSheetBody'),'请先调整：'+errors.map(([i,error])=>i.title+'（'+error+'）').join('；'));return}
  const summary=M.total(items),expected=M.signature(state),dates=items.map(i=>i.date),overlap=dates.some((d,i)=>dates.indexOf(d)!==i);
  const rows=items.map(i=>'<li>'+image(i)+'<div><small>'+kindName(i)+'</small><b>'+esc(i.title)+'</b><span>'+esc(i.date+(i.time?' '+i.time:''))+' · '+esc(quantityText(i))+'</span>'+(i.departureLabel?'<span>'+esc(i.departureLabel)+'</span>':'')+'<em>'+price(i)+'</em></div></li>').join('');
  openSheet('一起核对这趟安排','<section class="tc-review"><header><span>'+bag+'</span><h2>一次确认，收好 '+items.length+' 项</h2><p>服务和路线放在同一份清单里，方便统一核对。</p></header><ol class="tc-review-lines">'+rows+'</ol>'+(overlap?'<p class="tc-issue">有多项安排在同一天，请核对开始时间和路线是否重叠。</p>':'')+'<dl class="tc-totals"><div><dt>已知项目参考合计</dt><dd>'+money(summary.cents)+'</dd></div>'+(summary.unquoted?'<div><dt>等待报价</dt><dd>'+summary.unquoted+' 项</dd></div>':'')+'<div><dt>本次实际收款</dt><dd>¥0</dd></div></dl><div class="tc-demo-note"><b>演示合并结账</b><p>本次只生成一份本机演示订单，不付款，也不预约真实名额。正式预订需先核对各服务方报价、班期和合同。</p></div><form data-tc-confirm>'+status()+'<button type="submit" class="tc-primary">确认演示订单 · '+items.length+' 项</button><button type="button" class="tc-secondary" data-tc-back>返回修改</button></form></section>',h=>{
   const f=h.querySelector('form'),button=f.querySelector('[type=submit]');let submitting=false;
   f.querySelector('[data-tc-back]').onclick=back;
   f.onsubmit=e=>{e.preventDefault();if(submitting||!f.isConnected)return;submitting=true;button.disabled=true;
    try{if(!authenticated())throw Error('登录状态已改变，请重新登录后核对。');const current=read();if(current.items.filter(i=>i.selected).some(issue))throw Error('价格、日期或余位已更新，请返回清单重新核对。');const id='DEMO-'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2));const result=M.checkout(current,{expected,id});if(!write(result.state,h)){submitting=false;button.disabled=false;return}removed=null;receipt(result.order,()=>show())}
    catch(error){feedback(h,error.message);submitting=false;button.disabled=false}
   };
  },{kind:'travel-cart',back});
 }
 function receipt(order,back){
  const people=order.splitPeople||Math.max(1,order.items[0]?.people||2);
  const perCents=Math.round((order.referenceCents||0)/Math.max(1,people));
  openSheet('棉纸档期报价回执','<section class="tc-receipt tc-cotton-receipt"><header class="tc-receipt-head"><div><small>ROAMIND · COTTON QUOTE RECEIPT</small><h2>游心档期与报价回执</h2></div><span class="tc-receipt-seal">'+RoamindUI.sign('quote',16)+'游心核验</span></header><p class="tc-receipt-sub">已将 '+order.items.length+' 项行程配装收在同一份报价回执中，待旅行社与行家协同核对档期。</p><dl class="tc-totals"><div><dt>已知项目参考合计</dt><dd>'+money(order.referenceCents)+'</dd></div><div><dt>按 '+people+' 人折算人均</dt><dd>约 '+money(perCents)+' / 人</dd></div>'+(order.unquoted?'<div><dt>待单独报价</dt><dd>'+order.unquoted+' 项</dd></div>':'')+'<div><dt>本次实际扣款</dt><dd>¥0 · 核位前不收款</dd></div></dl><ul class="tc-receipt-items">'+order.items.map(i=>'<li><span>'+esc(i.title)+'</span><small>'+esc(i.date)+' · '+esc(quantityText(i))+(i.departureLabel?' · '+esc(i.departureLabel):'')+'</small><b>'+price(i)+'</b></li>').join('')+'</ul><p class="tc-note">本回执为本机档期报价单，确认前不会扣款或锁定真实名额。</p><button type="button" class="tc-receipt-png" data-tc-png>保存棉纸报价图（发微信群给同行人）</button><button type="button" class="tc-primary" data-tc-done>回到行程配装袋</button><small class="tc-receipt-id">回执编号 · '+esc(order.id)+'</small></section>',h=>{
   h.querySelector('[data-tc-done]').onclick=()=>show();
   h.querySelector('[data-tc-png]').onclick=async e=>{
    const b=e.currentTarget;if(b.disabled)return;b.disabled=true;
    try{
     window.RoamindTactile?.stamp?.();
     const sig=window.RoamindAccount?.partnerSignature?.('');
     await window.RoamindShare?.exportQuotePNG?.({
      title:order.items.length===1?order.items[0].title:('同行 '+order.items.length+' 项行程配装报价'),
      subtitle:sig?(sig+' · 游心协同档期回执'):'游心多项目协同档期回执 · 发群一键核人均',
      seal:'游心核验',
      people,
      total:money(order.referenceCents),
      perPerson:money(perCents)+' / 人',
      dateNote:'共 '+order.items.length+' 项安排 · 核位前不收款',
      code:order.id,
      items:order.items.map(i=>({title:i.title,meta:i.date+' · '+quantityText(i),price:price(i)})),
      note:(sig?('专属顾问：'+sig+'。'):'')+'本单由游心协同合作旅行社与在地行家核对档期，确认前不扣款、不占真实名额。'
     });
     toast('棉纸报价图已生成',undefined,'success');
    }catch(err){if(err?.name!=='AbortError')toast(err?.message||'保存失败，请重试',undefined,'warning')}
    finally{if(b.isConnected)b.disabled=false}
   };
  },{kind:'travel-cart',back});
 }
 function history(back){
  const orders=read().orders;openSheet('清单记录','<section class="tc-history"><p class="tc-note">本机演示订单，未付款、未预约。正式订单仍在各栏目的订单入口查看。</p>'+(orders.length?orders.map((o,index)=>'<button type="button" data-tc-order="'+index+'"><span><b>'+o.items.length+' 项旅行安排</b><small>'+esc(new Date(o.createdAt).toLocaleString('zh-CN',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'}))+' · 演示确认</small></span><strong>'+money(o.referenceCents)+' ›</strong></button>').join(''):'<div class="tc-empty"><h3>这里收好一起确认的安排</h3><p>清单确认后，记录会保存在这里。</p></div>')+'</section>',h=>{h.onclick=e=>{const b=e.target.closest('[data-tc-order]');if(b)receipt(orders[Number(b.dataset.tcOrder)],()=>history(back))}},{kind:'travel-cart',back});
 }
 window.addEventListener('storage',event=>{if(event.key===key||event.key===null)updateEntries()});
 RoamindAccount.registerIntent('cart',()=>open());
 RoamindAccount.registerIntent('cart-add-service',value=>add('service',value.id));
 RoamindAccount.registerIntent('cart-add-tour',value=>add('tour',value.id));
 return {mountEntry,open,count,addService:(p,options)=>add('service',p.id,options),addTour:(p,options)=>add('tour',p.id,options)};
})();

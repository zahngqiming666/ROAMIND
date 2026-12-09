/* The editing surface owns its DOM for the entire session. Pointer moves only
   mutate model coordinates and repaint a cached canvas on the next frame. */
var JournalEditor=(()=>{
 let current=null;
 const formSessions=new Set(),memoryDrafts=new Map();
 const clone=value=>JSON.parse(JSON.stringify(value));
 const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const action=(key,label,cls='')=>'<button type="button" class="jr-button '+cls+'" data-jr="'+key+'">'+label+'</button>';
 const mainTools=[['words','文字'],['layout','风格'],['stamp','贴纸'],['material','素材']];
 const extraTools=[['move','调图层'],['draw','涂鸦'],['gen','自制贴纸']];
 const toolMarks={
  words:'<path d="M4 8V5h16v3M12 5v14m-4 0h8"/>',
  layout:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  stamp:'<path d="M4 7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6.5L13.5 20H7a3 3 0 0 1-3-3V7Zm9.5 13v-4a2.5 2.5 0 0 1 2.5-2.5h4"/>',
  material:'<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.5"/><path d="m4.5 17 5-4.5 3 2.5 3.5-4 4.5 5.5"/>',
  more:'<g fill="currentColor" stroke="none"><circle cx="4.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19.5" cy="12" r="1.7"/></g>',
  move:'<path d="M12 3v18m-3-15 3-3 3 3m-6 12 3 3 3-3M3 12h18M6 9l-3 3 3 3m12-6 3 3-3 3"/>',
  theme:'<ellipse cx="8.5" cy="13" rx="5" ry="6"/><ellipse cx="8.5" cy="13" rx="1.7" ry="2.4"/><path d="m8.5 7 7-2c2.8-.7 5.5 2.1 5.5 5.4 0 3.2-1.2 5.2-4.2 6.2l-7 2.2"/>',
  draw:'<path d="m15 5 4 4M4 20l4-1 12-12a2.6 2.6 0 0 0-3.7-3.7L4.8 15.8 4 20Z"/>',
  gen:'<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7Zm11 1v2m0 3v2"/>'
 };
 function toolMark(key){return '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+toolMarks[key]+'</svg>'}
 function toolButtons(items){
  return items.map(([key,label])=>'<button type="button" data-jr-tool="'+key+'">'+toolMark(key)+'<span>'+label+'</span></button>').join('');
 }
 function toolPicker(){
  return '<div class="jr-toolbox" role="group" aria-label="编辑工具"><div class="jr-tooltabs">'+toolButtons(mainTools)+
   '<button type="button" data-jr="moreTools" aria-label="更多编辑工具" aria-expanded="false" aria-controls="jr-extra-tools">'+toolMark('more')+'<span>更多</span></button></div>'+
   '<div class="jr-extra-tools" id="jr-extra-tools" hidden>'+toolButtons(extraTools)+'</div></div>';
 }
 const PEN_INKS=[['#365c45','松绿'],['#9f463b','朱砂'],['#36597c','蓝墨'],['#7b5234','焦糖棕']];
 const HI_INKS=[['#f7d97a','奶油黄'],['#f4b5b8','草莓粉'],['#a9d6b3','抹茶青'],['#a9cde6','晴空蓝']];
 const MOOD_PRESETS=[
  ['晴天','晴天'],
  ['散步','途中散步'],
  ['喝咖啡','喝了杯咖啡'],
  ['看花','路边的花'],
  ['遇见猫','遇见一只猫']
 ];
 function setFeedback(element,text,tone){if(!element)return;element.textContent=text;element.dataset.tone=tone;element.dataset.error=String(tone==='error')}
 function confirmLeave({title,message,save,draft,discard,isCurrent=()=>true}){
  const focus=document.activeElement,layer=document.createElement('dialog'),heading='jrLeave-'+uid();
  layer.className='jr-exit-confirm jr-leave-dialog';layer.setAttribute('aria-labelledby',heading);
  layer.innerHTML='<div><h3 id="'+heading+'" data-tone="pending">'+esc(title)+'</h3><p data-tone="info">'+esc(message)+'</p><button type="button" data-exit="save" data-tone="pending">保存并退出</button>'+(typeof draft==='function'?'<button type="button" data-exit="draft" data-tone="warning">保留草稿退出</button>':'')+'<button type="button" data-exit="discard" data-tone="error">放弃修改</button><button type="button" data-exit="cancel" data-tone="neutral">继续编辑</button><p class="ui-status" role="status" data-tone="neutral" aria-live="polite"></p></div>';
  document.body.append(layer);layer.showModal();
  return new Promise(resolve=>{
   let busy=false,done=false;
   const finish=allowed=>{if(done)return;done=true;layer.close();layer.remove();if(!allowed&&focus?.isConnected)focus.focus({preventScroll:true});resolve(allowed)};
   layer.addEventListener('cancel',event=>{event.preventDefault();if(!busy)finish(false)});
   layer.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(!busy)finish(false)}});
   layer.onclick=async event=>{
    const key=event.target.closest('[data-exit]')?.dataset.exit;if(!key||busy)return;
    if(key==='cancel'||!isCurrent()){finish(false);return}
    busy=true;const buttons=[...layer.querySelectorAll('button')],status=layer.querySelector('[role=status]');buttons.forEach(button=>button.disabled=true);setFeedback(status,'','neutral');
    try{const result=await ({save,draft,discard}[key])();if(result===false||typeof result==='string'){setFeedback(status,typeof result==='string'?result:'未能保存，修改仍在原处。请返回编辑后重试。','error');return}finish(true)}
    catch(error){setFeedback(status,error.message||'未能完成操作，修改仍在原处。','error')}
    finally{busy=false;buttons.forEach(button=>button.disabled=false)}
   };
   layer.querySelector('[data-exit=save]').focus({preventScroll:true});
  });
 }
 function handleLeaveBack(){
  const layer=[...document.querySelectorAll('.jr-exit-confirm')].filter(el=>!el.matches('dialog')||el.open).at(-1);
  if(!layer)return false;
  const cancel=layer.querySelector('[data-exit=cancel]');if(cancel&&!cancel.disabled)cancel.click();
  return true;
 }
 // One connected form owns each session. Secret-bearing forms can opt out of
 // drafts; memory drafts never reach localStorage or backup serialization.
 function protectForm(form,o){
  const draft=o.draft??(o.key?'persistent':false),status=o.status||form.querySelector('[role=status]');
  let baseline=clone(o.read()),pending=null,writing=null,granted=false,disposed=false;
  const connected=()=>!disposed&&form.isConnected&&(!form.closest('dialog')||form.closest('dialog').open);
  const dirty=()=>JSON.stringify(o.read())!==JSON.stringify(baseline);
  const tell=(message,tone)=>setFeedback(status,message,tone);
  function clearDraft(){
   if(!o.key||!draft)return true;
   try{if(draft==='memory')memoryDrafts.delete(o.key);else localStorage.removeItem(o.key);return true}catch{return false}
  }
  function writeDraft(){
   if(!draft||!o.key)return false;
   try{const value={value:clone(o.read()),updatedAt:Date.now()};if(draft==='memory')memoryDrafts.set(o.key,value);else localStorage.setItem(o.key,JSON.stringify(value));return true}catch{return false}
  }
  if(draft&&o.key){
   try{const saved=draft==='memory'?memoryDrafts.get(o.key):JSON.parse(localStorage.getItem(o.key));if(saved?.value&&typeof saved.value==='object'){o.write(clone(saved.value));tell(draft==='memory'?'已恢复本次会话中未保存的内容。':'已恢复上次未保存的草稿。','warning')}}catch{tell('未能读取草稿，已显示上次保存的版本。','warning')}
  }
  function saved(){baseline=clone(o.read());granted=false;clearDraft()}
  function save(){
   if(writing)return writing;
   if(!connected())return Promise.resolve(false);
   let result;try{result=o.save()}catch(error){tell(error.message||'未能保存，输入仍保留。','error');return Promise.resolve(false)}
   const work=Promise.resolve(result).then(value=>{
    if(value!==true){if(typeof value==='string')tell(value,'error');return false}
    saved();return true;
   }).catch(error=>{tell(error.message||'未能保存，输入仍保留。','error');return false}).finally(()=>{if(writing===work)writing=null});
   writing=work;return work;
  }
  function requestLeave(reason='close'){
   if(pending)return pending;
   if(granted||!connected()||!dirty())return Promise.resolve(true);
   if(writing)return Promise.resolve(false);
   pending=confirmLeave({title:o.title||'内容还没保存',message:o.message||'保存刚写下的内容，再离开。',isCurrent:()=>connected(),
    save:async()=>await save()||status?.textContent||'未能保存，输入仍保留。',
    draft:draft&&o.key?()=>writeDraft()||'草稿未能保存，输入仍在原处。请返回编辑后重试。':undefined,
    discard:()=>clearDraft()||'旧草稿未能清除，输入仍保留。请返回编辑后重试。'
   }).then(allowed=>{granted=allowed;return allowed}).finally(()=>{pending=null});return pending;
  }
  const input=()=>{granted=false;};form.addEventListener('input',input);form.addEventListener('change',input);
  const onHide=()=>{if(connected()&&!granted&&dirty()&&draft&&o.key)writeDraft()};window.addEventListener('pagehide',onHide);
  const watcher=new MutationObserver(()=>{if(!form.isConnected)dispose()});watcher.observe(document.body,{childList:true,subtree:true});
  function dispose(){if(disposed)return;disposed=true;watcher.disconnect();window.removeEventListener('pagehide',onHide);form.removeEventListener('input',input);form.removeEventListener('change',input);formSessions.delete(session)}
  const session={form,get active(){return connected()&&!granted&&dirty()},requestLeave,save,saved,dispose,
   async run(action,reason='navigate'){if(!await requestLeave(reason)||!connected())return false;try{const result=await action();if(!form.isConnected)dispose();else if(result===false)granted=false;return result!==false}catch(error){granted=false;tell(error.message||'暂时无法离开，输入仍保留。','error');return false}}
  };
  formSessions.add(session);return session;
 }
 function drawWidgetPreview(canvas,item,theme){
  if(!canvas||!item)return;
  const ctx=canvas.getContext('2d'),cw=canvas.width,ch=canvas.height;
  ctx.clearRect(0,0,cw,ch);
  const f=JournalStudio.decorationFrame({...item,x:.5,y:.5,scale:1,rotation:0},0);
  const k=Math.min((cw-16)/Math.max(40,f.w),(ch-16)/Math.max(40,f.h),1.25);
  ctx.save();ctx.translate(cw/2,ch/2);ctx.scale(k,k);ctx.translate(-JournalStudio.W/2,-JournalStudio.H/2);
  JournalStudio.decoration(ctx,{...item,x:.5,y:.5,scale:1,rotation:0},theme||JournalDesign.pageThemes.ivory,0);
  ctx.restore();
 }
 function open(o){
  const cover=!!o.coverThemes, surface=cover?'封面':'书页';
  let book=o.book,page=clone(o.page),fresh=!!o.isNew,index=o.index||0,baseline=JSON.stringify(page),history=[],redoStack=[],tool=o.tool==='note'?'words':(o.tool||'move'),selected='',armed='',noteText='',noteIndex=-1,ink='#365c45',brushMode='pen';
  let host,canvas,stage,settings,status,saveButton,canvasTools,frame=0,focusFrame=0,closed=false,busy=false,saved=false,zoom=1,pendingExit=null,exitGranted=false,full=null,gesture=null,activeGuides={x:null,y:null},lastSnapKey='';
  let draftKey=o.draftKey||'roamind.page-edit.v1.'+book.id+'/'+(fresh?'new/'+(page.momentId||'blank'):page.id);
  const places=book.destinations||[];
  let genKind='ticket',kit='paper-keepsakes',layerOptions='',styleTab='layouts',sceneGroup='all';
  const genState={
   ticket:{type:'ticket',from:places[0]||page.place||'大理',to:places[1]||'丽江',meta:page.date?.slice(0,10)||'G218 · 06车'},
   stamp:{type:'badge',label:page.place||places[0]||'苍山洱海',sub:page.date?.slice(5,10)||'ROAMIND',preset:'you'},
   memo:{type:'memo',title:'晴天',body:'晴天'}
  };
  const pointers=new Map();
  page.notes??=[];page.stickers??=[];page.strokes??=[];page.materials??=[];
  baseline=JSON.stringify(page);
  try{const d=JSON.parse(localStorage.getItem(draftKey));if(d?.page?.id===page.id||fresh&&d?.page?.momentId===page.momentId){page={...d.page,notes:d.page.notes||[],stickers:d.page.stickers||[],strokes:d.page.strokes||[],materials:d.page.materials||[]};tool=o.tool||(d.tool==='note'?'words':d.tool)||tool;noteText=d.noteText||'';noteIndex=d.noteIndex??-1}}catch{}
  const pendingNote=()=>!!noteText.trim()&&noteText.trim()!==page.notes[noteIndex]?.text;
  const changed=()=>JSON.stringify(page)!==baseline||pendingNote()||fresh&&!!(page.momentId||page.title||page.text||page.materials.length||page.scrap||page.stickers.length||page.notes.length||page.strokes.length);
  function message(text,tone){setFeedback(status,text,tone)}
  function sync(){if(!host)return;const dirty=changed();saveButton.disabled=busy||(!fresh&&!dirty);saveButton.dataset.tone=busy?'progress':!fresh&&!dirty?'success':'pending';saveButton.textContent=busy?'正在读取素材…':fresh?'加入手账':dirty?(o.coverAction||'保存本页'):'已保存';host.setAttribute('aria-busy',String(busy));host.querySelector('[data-jr=revert]').disabled=!history.length||busy;const redoBtn=host.querySelector('[data-jr=redo]');if(redoBtn)redoBtn.disabled=!redoStack.length||busy;host.querySelector('[data-jr-saved]')?.toggleAttribute('hidden',!saved)}
  function writeDraft(){if(!changed())return true;try{localStorage.setItem(draftKey,JSON.stringify({version:2,page,tool,noteText,noteIndex,updatedAt:Date.now()}));return true}catch{return false}}
  function stash(){
   const dirty=changed();let ok=true;
   if(dirty)ok=writeDraft();else try{localStorage.removeItem(draftKey)}catch{ok=false}
   if(!ok)message(dirty?'草稿未存，请保持本页打开并检查存储空间。':'未能清除旧草稿，请检查存储空间。','error');
   else message(dirty?'草稿已暂存':'','neutral');
   sync();return ok
  }
  function snapshot(){history.push(clone(page));if(history.length>40)history.shift();redoStack.length=0;sync()}
  function drawAlignmentGuides(){
   if(!canvas||(activeGuides.x===null&&activeGuides.y===null))return;
   const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
   if(!ctx||!W||!H)return;
   ctx.save();
   ctx.strokeStyle='rgba(201,166,115,0.92)';
   ctx.lineWidth=Math.max(1.5,W/360);
   ctx.setLineDash([W/52,W/76]);
   if(activeGuides.x!==null){
    const gx=Math.round(activeGuides.x*W)+0.5;
    ctx.beginPath();ctx.moveTo(gx,0);ctx.lineTo(gx,H);ctx.stroke();
   }
   if(activeGuides.y!==null){
    const gy=Math.round(activeGuides.y*H)+0.5;
    ctx.beginPath();ctx.moveTo(0,gy);ctx.lineTo(W,gy);ctx.stroke();
   }
   if(activeGuides.x!==null&&activeGuides.y!==null){
    ctx.setLineDash([]);
    ctx.fillStyle='#c9a673';
    const gx=activeGuides.x*W,gy=activeGuides.y*H,r=Math.max(4,W/120);
    ctx.beginPath();ctx.moveTo(gx,gy-r);ctx.lineTo(gx+r,gy);ctx.lineTo(gx,gy+r);ctx.lineTo(gx-r,gy);ctx.closePath();ctx.fill();
   }
   ctx.restore();
  }
  function repaint(){if(closed||!canvas?.isConnected)return;o.repaint(canvas,page,selected);drawAlignmentGuides();syncInspector()}
  function schedule(){if(frame||closed)return;frame=requestAnimationFrame(()=>{frame=0;repaint()})}
  async function draw(){if(!canvas)return;await o.draw(canvas,book,page,index,768);if(closed||!canvas.isConnected)return;repaint();sizePage()}
  function sizePage(anchor){
   if(!stage||!canvas)return;const base=Math.max(100,Math.min(stage.clientWidth-24,(stage.clientHeight-24)/1.25,342)),space=host.querySelector('.jr-canvas-space');
   const previous=canvas.getBoundingClientRect(),oldW=previous.width;const ax=anchor?.x??stage.clientWidth/2,ay=anchor?.y??stage.clientHeight/2;
   const cx=oldW?(stage.scrollLeft+ax-12)/oldW:.5,cy=oldW?(stage.scrollTop+ay-12)/(oldW*1.25):.5;
   canvas.style.width=base*zoom+'px';canvas.style.height=base*zoom*1.25+'px';space.style.width=Math.max(stage.clientWidth,base*zoom+24)+'px';space.style.height=Math.max(stage.clientHeight,base*zoom*1.25+24)+'px';
   if(anchor){stage.scrollLeft=cx*base*zoom+12-ax;stage.scrollTop=cy*base*zoom*1.25+12-ay}
   host.querySelector('[data-jr-zoom]').value=Math.round(zoom*100);host.querySelector('[data-jr-zoom-label]').textContent=Math.round(zoom*100)+'%';
  }
  function setZoom(value,anchor){zoom=JournalStudio.clamp(value,.5,2.5);sizePage(anchor||{x:stage.clientWidth/2,y:stage.clientHeight/2})}
  function objects(){return o.objects(canvas)||[]}
  function selectedFrame(){return objects().find(f=>f.key===selected)}
  function prepareMedia(frame){if(page.studioVersion>=2||!frame)return;const t=JournalStudio.target(page,'media',true);Object.assign(t,{x:frame.x/384,y:frame.y/480,rotation:frame.rotation||0,baseWidth:frame.w,baseHeight:frame.h,scale:1});page.studioVersion=2}
  function syncInspector(){
   if(!host)return;const area=host.querySelector('[data-jr-transform]'),f=selectedFrame(),t=selected&&JournalStudio.target(page,selected)||{};
   if(canvasTools){
    const lift=canvasTools.querySelector('[data-jr=liftPaper]'),copy=canvasTools.querySelector('[data-jr=copyPaper]'),hint=canvasTools.querySelector('span');
    lift.hidden=!!armed||!f||!selected.startsWith('sticker:');
    copy.hidden=lift.hidden;
    area.querySelector('[data-jr=removeSelected]').hidden=!lift.hidden;
    if(!lift.hidden)lift.setAttribute('aria-label','从'+surface+'取下'+f.label);
    hint.hidden=!armed;hint.textContent=armed?'轻点'+surface+'，放下'+(JournalStudio.keepsakes[armed]?.name||JournalDesign.widgets[armed]?.name||'贴纸'):'';
   }
   const layerPicker=host.querySelector('[data-jr-layer-target]'),layers=objects();
   const options=layers.map(layer=>layer.key+'|'+layer.label).join('\n');
   if(options!==layerOptions){
    layerOptions=options;
    layerPicker.replaceChildren(new Option('选择书页上的元素',''),...layers.map((layer,i)=>new Option((i+1)+' · '+layer.label,layer.key)).reverse());
   }
   layerPicker.value=selected;layerPicker.parentElement.hidden=layers.length<2||!selected&&!['move','stamp'].includes(tool);
   area.hidden=!f;if(!f)return;
   area.querySelector('[data-jr-selected]').textContent=f.label+' · 拖动移动';
   const layerRow=area.querySelector('[data-jr-layers]'),movable=layers;
   layerRow.hidden=movable.length<2;
   if(!layerRow.hidden){
    const index=movable.findIndex(layer=>layer.key===selected);
    for(const b of layerRow.querySelectorAll('button'))b.disabled=['up','top'].includes(b.dataset.jrLayer)?index===movable.length-1:index===0;
   }
   for(const [key,value] of [['scale',Math.round((t.scale??1)*100)],['rotation',Math.round(t.rotation??f.rotation??0)]]){const input=area.querySelector('[data-jr-'+key+']');if(document.activeElement!==input)input.value=value;area.querySelector('[data-jr-'+key+'-label]').textContent=value+(key==='scale'?'%':'°')}
  }
  function inkButtons(list){
   return '<div class="jr-inks">'+list.map(([color,label])=>'<button type="button" data-jr-ink="'+color+'" aria-pressed="'+(ink===color)+'" style="--jr-ink:'+color+'"><i style="background:'+color+'"></i>'+label+'</button>').join('')+'</div>';
  }
  function waxButtons(activeKey,attr){
   return '<div class="jr-wax-presets" role="group" aria-label="选择火漆图案">'+Object.entries(JournalDesign.waxPresets||{}).map(([k,w])=>'<button type="button" '+attr+'="'+k+'" aria-pressed="'+(activeKey===k)+'"><i style="background:'+w.color+';box-shadow:inset 0 1px 0 '+w.rim+'"></i><span>'+w.name+'</span></button>').join('')+'</div>';
  }
  function buildGenWidget(){
   if(genKind==='ticket'){
    const g=genState.ticket;
    return JournalDesign.widget(g.type,{from:g.from,to:g.to,meta:g.meta},places);
   }
   if(genKind==='stamp'){
    const g=genState.stamp;
    return g.type==='wax'?JournalDesign.widget('wax',{preset:g.preset||'you'},places):JournalDesign.widget(g.type,{label:g.label,sub:g.sub},places);
   }
   const g=genState.memo;
   return g.type==='smile'?JournalDesign.widget('smile',{label:g.title},places):JournalDesign.widget('memo',{title:g.title,body:g.body},places);
  }
  function paintGenPreview(){
   const prev=settings?.querySelector('[data-jr-gen-preview]');
   if(prev)drawWidgetPreview(prev,buildGenWidget(),JournalStudio.palette(page));
  }
  function renderGenerator(){
   const tabs='<div class="jr-gen-tabs" role="tablist" aria-label="自制贴纸">'+[['ticket','票根'],['stamp','印章'],['memo','便签']].map(([k,l])=>'<button type="button" role="tab" data-gen-tab="'+k+'" aria-selected="'+(genKind===k)+'">'+l+'</button>').join('')+'</div>';
   let body='';
   if(genKind==='ticket'){
    const g=genState.ticket;
    body='<div class="jr-gen-variants">'+[['ticket','车票'],['boarding','登机牌']].map(([k,l])=>'<button type="button" data-gen-variant="'+k+'" aria-pressed="'+(g.type===k)+'">'+l+'</button>').join('')+'</div>'+
     '<div class="jr-gen-fields"><label>出发地<input data-gen-field="from" maxlength="8" value="'+esc(g.from)+'" placeholder="大理"></label><label>目的地<input data-gen-field="to" maxlength="8" value="'+esc(g.to)+'" placeholder="丽江"></label><label class="jr-span-2">日期 / 班次 / 登机口<input data-gen-field="meta" maxlength="12" value="'+esc(g.meta)+'" placeholder="例如：G218 次"></label></div>';
   }else if(genKind==='stamp'){
    const g=genState.stamp;
    body='<div class="jr-gen-variants">'+[['badge','打卡圆贴'],['mark','车站邮戳'],['wax','火漆印章']].map(([k,l])=>'<button type="button" data-gen-variant="'+k+'" aria-pressed="'+(g.type===k)+'">'+l+'</button>').join('')+'</div>'+
     (g.type==='wax'?waxButtons(g.preset||'you','data-gen-wax'):'<div class="jr-gen-fields"><label>印章文字<input data-gen-field="label" maxlength="8" value="'+esc(g.label)+'" placeholder="苍山洱海"></label><label>小字或日期<input data-gen-field="sub" maxlength="12" value="'+esc(g.sub)+'" placeholder="选填"></label></div>');
   }else{
    const g=genState.memo;
    body='<div class="jr-gen-variants">'+[['memo','方格便利贴'],['smile','心情贴纸']].map(([k,l])=>'<button type="button" data-gen-variant="'+k+'" aria-pressed="'+(g.type===k)+'">'+l+'</button>').join('')+'</div>'+
     '<div class="jr-gen-presets">'+MOOD_PRESETS.map(([t],i)=>'<button type="button" data-gen-preset="'+i+'">'+esc(t)+'</button>').join('')+'</div>'+
     '<div class="jr-gen-fields"><label class="jr-span-2">'+(g.type==='smile'?'心情短语':'便签标题')+'<input data-gen-field="title" maxlength="12" value="'+esc(g.title)+'"></label>'+(g.type==='memo'?'<label class="jr-span-2">便签正文<input data-gen-field="body" maxlength="24" value="'+esc(g.body)+'"></label>':'')+'</div>';
   }
   return tabs+'<div class="jr-gen-card"><div class="jr-gen-preview-box"><canvas width="220" height="122" data-jr-gen-preview aria-label="贴纸预览"></canvas></div>'+body+'<button type="button" class="jr-gen-place" data-jr="placeGenerated">添加到书页</button></div>';
  }
  function setExtraTools(open){
   const toggle=host.querySelector('[data-jr=moreTools]');if(!toggle)return;
   toggle.setAttribute('aria-expanded',String(open));
   host.querySelector('.jr-extra-tools').hidden=!open;
   const current=extraTools.find(([key])=>key===tool);
   toggle.setAttribute('aria-label',current?'更多编辑工具，当前使用'+current[1]:'更多编辑工具');
   toggle.dataset.activeGroup=String(!!current);
  }
  function renderSettings(){
   if(!settings)return;host.querySelectorAll('[data-jr-tool]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.jrTool===tool)));
   if(cover)host.querySelector('[data-jr-cover-theme]').value=page.template;
   const extra=extraTools.some(([key])=>key===tool);
   setExtraTools(extra);
   const selectedSticker=selected.startsWith('sticker:')?page.stickers[+selected.split(':')[1]]:null;
   if(tool==='words'&&selected.startsWith('note:')&&!pendingNote()){noteIndex=+selected.split(':')[1];noteText=page.notes[noteIndex]?.text||'';ink=page.notes[noteIndex]?.color||ink}
   if(tool==='words'){
    settings.innerHTML='<label>标题<input name="jrTitle" maxlength="80" value="'+esc(page.title)+'" placeholder="填写标题"></label><label>书页文字<textarea name="jrText" rows="3" maxlength="12000" placeholder="填写正文">'+esc(page.text)+'</textarea></label><div class="jr-marginal-block"><label>页边旁注<input data-jr-marginal maxlength="120" value="'+esc(noteText)+'" placeholder="填写后，点书页放置"></label>'+inkButtons(PEN_INKS)+'</div>';
   }
   else if(tool==='material'){
    settings.innerHTML='<div class="jr-scrap"><label class="jr-scrap-pick">贴入照片或票根<input type="file" accept="image/*" multiple data-jr-scrap></label>'+action('sampleScrap','贴便笺')+action('sampleSprig','贴压叶')+'</div><p class="jr-hint" data-tone="info">添加后可移动、缩放或旋转图片。</p><div class="jr-material-list">'+page.materials.map(m=>'<button type="button" data-jr-material="'+esc(m.id)+'">'+esc(m.name||'贴入素材')+'</button>').join('')+'</div>';

    if(!cover){
     const choices=[['inherit','随本页片刻'],['none','不放录音'],...(o.recordings||[]).map(m=>[m.id,m.title])];
     settings.innerHTML+='<label class="jr-audio-choice">书页录音<select data-jr-audio-track>'+choices.map(([id,title])=>'<option value="'+esc(id)+'">'+esc(title)+'</option>').join('')+'</select></label>';
     if(!o.recordings?.length)settings.insertAdjacentHTML('beforeend','<p class="jr-hint">先在片刻中保存录音，再到这里选择。</p>');
     settings.querySelector('[data-jr-audio-track]').value=page.audioMomentId===null?'none':page.audioMomentId||'inherit';
    }   }
   else if(tool==='layout'){
    const subTabs='<div class="jr-style-subtabs" role="tablist" aria-label="风格分类">'+
     [['layouts','版式'],['scenes','纸景 · 30'],['color','纸色胶带'],['mount','装裱']].map(([k,l])=>'<button type="button" role="tab" data-jr-style-tab="'+k+'" aria-selected="'+(styleTab===k)+'">'+l+'</button>').join('')+
     '</div>';
    let body='';
    if(styleTab==='scenes'){
     const scene=FieldPaint.paperScene(book,page);
     const groups=FieldPaint.paperSceneGroups||[['all','全部']];
     const cats='<div class="jr-scene-cats" role="group" aria-label="纸景分类">'+groups.map(([gk,gl])=>'<button type="button" data-jr-scene-group="'+gk+'" aria-pressed="'+(sceneGroup===gk)+'">'+gl+'</button>').join('')+'</div>';
     const sceneOptions=Object.entries(FieldPaint.paperScenes).filter(([k,item])=>sceneGroup==='all'||k==='plain'||item.group===sceneGroup);
     body=cats+'<div class="jr-paper-scenes" role="group" aria-label="本页纸景">'+sceneOptions.map(([key,item])=>'<button type="button" data-jr-paper-scene="'+key+'" aria-pressed="'+(scene===key)+'"><span class="jr-scene-thumb"><img src="'+esc(mediaArt[item.art]||'')+'" alt="" loading="lazy" decoding="async"></span><span>'+item.label+'</span></button>').join('')+'</div>';
    }else if(styleTab==='color'){
     const activeTape=page.tape||JournalDesign.layouts[page.layout]?.tape||'cream';
     body='<p class="jr-group-label">纸面底色</p><div class="jr-theme-choices" role="group" aria-label="九种页面颜色">'+Object.entries(JournalDesign.pageThemes).map(([key,t])=>'<button type="button" data-jr-theme="'+key+'" aria-pressed="'+(page.colorTheme===key)+'"><i style="background:'+t.paper+';color:'+t.ink+';border-color:'+t.accent+'">字</i><span>'+t.name+'</span></button>').join('')+'</div>'+
      '<p class="jr-group-label">胶带花色</p><div class="jr-tape-row" role="group" aria-label="胶带花色">'+Object.entries(JournalDesign.tapes||{}).map(([key,tp])=>'<button type="button" data-jr-tape="'+key+'" aria-pressed="'+(activeTape===key)+'"><i style="background:'+tp.swatch+';border-color:'+tp.accent+'"></i><span>'+tp.name+'</span></button>').join('')+'</div>';
    }else if(styleTab==='mount'){
     const mount=FieldPaint.photoMountStyle(page);
     body='<p class="jr-group-label">相片装裱方式</p><div class="jr-photo-mounts" role="group" aria-label="本页相片装裱">'+Object.entries(FieldPaint.photoMounts).map(([key,name])=>'<button type="button" data-jr-photo-mount="'+key+'" aria-pressed="'+(key===mount)+'">'+name+'</button>').join('')+'</div><p class="jr-hint">切换装裱或纸景时，上方画布会立即同步预览。</p>';
    }else{
     const entries=Object.entries(JournalDesign.layouts);
     const cuteLayouts=entries.filter(([,s])=>s.group==='cute');
     const travelLayouts=entries.filter(([,s])=>s.group!=='cute');
     const tile=([key,s])=>'<button type="button" data-jr-layout="'+key+'" aria-pressed="'+(page.layout===key)+'"><canvas width="96" height="120" data-jr-choice-proof="'+key+'" aria-hidden="true"></canvas><span>'+s.name+'</span></button>';
     body='<p class="jr-group-label">照片拼贴</p><div class="jr-choices jr-layout-choices" role="group" aria-label="照片拼贴版式">'+cuteLayouts.map(tile).join('')+'</div><p class="jr-group-label">图文排版</p><div class="jr-choices jr-layout-choices" role="group" aria-label="图文版式">'+travelLayouts.map(tile).join('')+'</div>';
    }
    settings.innerHTML=subTabs+body;
   }
   else if(tool==='theme'){
    const activeTape=page.tape||JournalDesign.layouts[page.layout]?.tape||'cream';
    settings.innerHTML='<p class="jr-group-label">胶带花色</p><div class="jr-tape-row" role="group" aria-label="胶带花色">'+Object.entries(JournalDesign.tapes||{}).map(([key,tp])=>'<button type="button" data-jr-tape="'+key+'" aria-pressed="'+(activeTape===key)+'"><i style="background:'+tp.swatch+';border-color:'+tp.accent+'"></i><span>'+tp.name+'</span></button>').join('')+'</div><p class="jr-group-label">纸面底色</p><div class="jr-theme-choices" role="group" aria-label="九种页面颜色">'+Object.entries(JournalDesign.pageThemes).map(([key,t])=>'<button type="button" data-jr-theme="'+key+'" aria-pressed="'+(page.colorTheme===key)+'"><i style="background:'+t.paper+';color:'+t.ink+';border-color:'+t.accent+'">字</i><span>'+t.name+'</span></button>').join('')+'</div>';

   }
   else if(tool==='stamp'){
    const entries=Object.entries(JournalDesign.widgets);
    const cuteW=entries.filter(([,s])=>s.group==='cute');
    const travelW=entries.filter(([,s])=>s.group!=='cute');
    const btn=([key,s])=>'<button type="button" data-jr-sticker="'+key+'" aria-pressed="'+(armed===key)+'"><canvas data-jr-decor-proof="'+key+'" width="128" height="128" aria-hidden="true"></canvas><span>'+s.name+'</span></button>';
    const selectedEditor=selectedSticker&&JournalDesign.widgets[selectedSticker.type]?(selectedSticker.type==='wax'?'<div class="jr-stamp-fields"><p class="jr-group-label">火漆图案</p>'+waxButtons(selectedSticker.fields?.preset||'you','data-stamp-wax')+'</div>':'<div class="jr-stamp-fields">'+JournalDesign.widgets[selectedSticker.type].fields.map(([key,label,max])=>'<label>'+label+'<input data-stamp-field="'+key+'" maxlength="'+max+'" value="'+esc(JournalDesign.widget(selectedSticker.type,selectedSticker.fields,places).fields[key])+'"></label>').join('')+'</div>'):'';
    const kits=Object.entries(JournalStudio.kits).map(([id,k])=>'<button data-jr-kit="'+id+'" type="button" aria-pressed="'+(id===kit)+'">'+k.name+'</button>').join('');
    const tray=JournalStudio.kits[kit].pieces.map(([key])=>btn([key,JournalStudio.keepsakes[key]])).join('');
    settings.innerHTML='<p class="jr-group-label">立体纸贴</p><div class="jr-kit-picker" role="group" aria-label="纸贴分类">'+kits+'</div><p class="jr-kit-help">选贴纸后点'+surface+'放置，可拖动和缩放。</p><div class="jr-palette jr-keepsake-tray" role="group" aria-label="'+JournalStudio.kits[kit].name+'">'+tray+'</div>'+selectedEditor+'<details class="jr-other-stickers"'+(armed&&!Object.hasOwn(JournalStudio.keepsakes,armed)?' open':'')+'><summary>手绘贴纸与印章</summary><p class="jr-group-label">手绘贴纸</p><div class="jr-palette" role="group" aria-label="手绘贴纸">'+cuteW.map(btn).join('')+'</div><p class="jr-group-label">游记票根与印章</p><div class="jr-palette" role="group" aria-label="游记票根与印章">'+travelW.map(btn).join('')+'</div></details>';
   }
   else if(tool==='gen'){
    settings.innerHTML=renderGenerator();
    paintGenPreview();
   }
   else if(tool==='draw'){
    const list=brushMode==='highlighter'?HI_INKS:PEN_INKS;
    settings.innerHTML='<div class="jr-brush-modes" role="group" aria-label="画笔类型"><button type="button" data-jr-brush="pen" aria-pressed="'+(brushMode==='pen')+'">钢笔</button><button type="button" data-jr-brush="highlighter" aria-pressed="'+(brushMode==='highlighter')+'">荧光笔</button>'+(page.strokes.length?'<button type="button" data-jr="popStroke">撤销一笔</button>':'')+'</div>'+inkButtons(list);
   }
   else settings.innerHTML='<p class="jr-hint" data-tone="info">点选元素可调整大小和角度，拖动可换位置。</p>';
   for(const c of settings.querySelectorAll('[data-jr-choice-proof]'))o.draw(c,book,JournalDesign.applyLayout(page,c.dataset.jrChoiceProof,places),index,144);
   function proof(c){
    const type=c.dataset.jrDecorProof,preview=()=>drawWidgetPreview(c,JournalStudio.sticker(type,places),JournalDesign.pageThemes.ivory);
    if(Object.hasOwn(JournalStudio.keepsakes,type)){
     const button=c.closest('button');button.disabled=true;
     JournalStudio.loadKeepsakes(JournalStudio.keepsakes[type].kit).then(atlas=>{
      if(!c.isConnected)return;
      if(atlas){preview();button.disabled=false}else{button.setAttribute('aria-label',JournalStudio.keepsakes[type].name+'暂不可用')}
     });
    }else preview();
   }
   for(const c of settings.querySelectorAll('.jr-keepsake-tray canvas'))proof(c);
   const older=settings.querySelector('.jr-other-stickers');
   if(older){
    const paintOlder=()=>{if(older.open&&!older.dataset.drawn){older.dataset.drawn='true';older.querySelectorAll('canvas').forEach(proof)}};
    older.ontoggle=paintOlder;paintOlder();
   }
   syncInspector();
  }
  function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height}}
  function placeSticker(pt){
   snapshot();
   selected=JournalStudio.addSticker(page,{...JournalStudio.sticker(armed,places),x:JournalStudio.clamp(pt.x,0,1),y:JournalStudio.clamp(pt.y,0,1),scale:1,rotation:0});armed='';
   window.RoamindTactile?.stamp?.();repaint();renderSettings();stash();
  }
  let elBubble=null,pressTimer=0;
  function clearPress(){if(pressTimer){clearTimeout(pressTimer);pressTimer=0}}
  function hideBubble(){clearPress();if(elBubble)elBubble.hidden=true}
  function showBubble(frame){
   if(!elBubble||!frame||frame.key==='media')return;
   const leftPct=JournalStudio.clamp((frame.x/384)*100,18,82);
   const topPct=JournalStudio.clamp(((frame.y-frame.h/2)/480)*100,8,86);
   elBubble.style.left=leftPct+'%';
   elBubble.style.top=topPct+'%';
   elBubble.dataset.placement=topPct<20?'below':'above';
   const copyBtn=elBubble.querySelector('[data-jr-bubble="copy"]');
   const topBtn=elBubble.querySelector('[data-jr-bubble="top"]');
   if(copyBtn)copyBtn.hidden=!frame.key.startsWith('sticker:');
   if(topBtn)topBtn.hidden=objects().length<2;
   elBubble.hidden=false;
   window.RoamindTactile?.dialTick?.();
   try{navigator.vibrate?.(12)}catch{}
  }
  function duplicateSelectedSticker(){
   if(!selected.startsWith('sticker:'))return;
   const source=JournalStudio.target(page,selected),f=selectedFrame();if(!source||!f)return;
   snapshot();const copy=clone(source);
   copy.x=JournalStudio.clamp(f.x/384+(f.x/384>.85?-.05:.05),0,1);
   copy.y=JournalStudio.clamp(f.y/480+(f.y/480>.85?-.04:.04),0,1);
   copy.designed=false;selected=JournalStudio.addSticker(page,copy);repaint();renderSettings();stash();
  }
  function dragStart(e){
   if(busy||pendingExit||full||e.button!==0&&e.pointerType!=='touch')return;e.preventDefault();canvas.setPointerCapture?.(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   hideBubble();
   if(pointers.size>1){
    if(pointers.size===2){
     const [a,b]=pointers.values(),key=gesture?.kind==='object'&&gesture.key.startsWith('sticker:')?gesture.key:null;
     gesture={kind:'pinch',key,scale:key?(JournalStudio.target(page,key)?.scale??1):1,zoom,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),snapshotted:!!gesture?.snapshotted,moved:!!gesture?.moved};
    }
    return;
   }
   const pt=point(e);let added=false;
   if(tool==='stamp'&&armed){
    placeSticker(pt);added=true;
   }
   else if(tool==='words'&&pendingNote()){
    snapshot();
    const topZ=JournalStudio.collectLayers?.(page,true)?.at(-1)?.z??200;
    const n={text:noteText.trim(),x:JournalStudio.clamp(pt.x,0,.95),y:JournalStudio.clamp(pt.y,.03,.98),color:ink,scale:1,rotation:0,z:Math.max(200,topZ+10)};
    if(noteIndex>=0)page.notes[noteIndex]=n;else{page.notes.push(n);noteIndex=page.notes.length-1}
    selected='note:'+noteIndex;noteText='';noteIndex=-1;added=true;
    window.RoamindTactile?.stamp?.();repaint();renderSettings();stash();
   }
   if(tool==='draw'){
    snapshot();
    const stroke={color:ink,mode:brushMode,width:brushMode==='highlighter'?12:2.5,points:[[JournalStudio.clamp(pt.x,0,1),JournalStudio.clamp(pt.y,0,1)]]};
    page.strokes.push(stroke);gesture={kind:'draw',pointer:e.pointerId,stroke};schedule();return;
   }
   const hit=added?selectedFrame():JournalStudio.hit(objects(),pt.x,pt.y);selected=hit?.key||'';
   if(tool==='words'&&!selected.startsWith('note:')&&!pendingNote()){noteText='';noteIndex=-1}
   repaint();if(tool==='stamp'||tool==='words')renderSettings();
   gesture=hit?{kind:'object',pointer:e.pointerId,key:hit.key,frame:{...hit},start:{x:e.clientX,y:e.clientY},startTarget:clone(JournalStudio.target(page,hit.key)||{}),width:canvas.getBoundingClientRect().width,height:canvas.getBoundingClientRect().height,moved:added,snapshotted:added,longPressed:false}:{kind:'pan',pointer:e.pointerId,start:{x:e.clientX,y:e.clientY},left:stage.scrollLeft,top:stage.scrollTop};
   if(hit&&hit.key!=='media'&&!added){
    pressTimer=setTimeout(()=>{
     pressTimer=0;
     if(!gesture||gesture.kind!=='object'||gesture.moved||gesture.key!==hit.key)return;
     gesture.longPressed=true;
     selected=hit.key;
     repaint();
     showBubble(selectedFrame()||hit);
    },420);
   }
  }
  function dragMove(e){
   if(!pointers.has(e.pointerId)||!gesture)return;e.preventDefault();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(gesture.kind==='pinch'){
    hideBubble();
    if(pointers.size!==2)return;
    const [a,b]=pointers.values(),ratio=Math.hypot(a.x-b.x,a.y-b.y)/gesture.distance;
    if(gesture.key){
     if(!gesture.moved&&Math.abs(1-ratio)<.025)return;
     if(!gesture.snapshotted){snapshot();gesture.snapshotted=true}
     gesture.moved=true;JournalStudio.transform(page,gesture.key,{scale:gesture.scale*ratio});schedule();
    }else{
     const r=stage.getBoundingClientRect();setZoom(gesture.zoom*ratio,{x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top});
    }
    return;
   }
   if(gesture.pointer!==e.pointerId)return;
   if(gesture.longPressed)return;
   if(gesture.kind==='draw'){const pt=point(e),last=gesture.stroke.points.at(-1);if(gesture.stroke.points.length<2000&&Math.hypot(pt.x-last[0],pt.y-last[1])>.0025){gesture.stroke.points.push([JournalStudio.clamp(pt.x,0,1),JournalStudio.clamp(pt.y,0,1)]);schedule()}return}
   const dx=e.clientX-gesture.start.x,dy=e.clientY-gesture.start.y;
   if(Math.hypot(dx,dy)>=8)clearPress();
   if(gesture.kind==='pan'){stage.scrollLeft=gesture.left-dx;stage.scrollTop=gesture.top-dy;return}
   if(!gesture.moved&&Math.hypot(dx,dy)<3)return;if(!gesture.snapshotted){snapshot();gesture.snapshotted=true}gesture.moved=true;
   const t=JournalStudio.target(page,gesture.key,true);if(!t)return;
   if(gesture.key==='media')prepareMedia(gesture.frame);
   let nx,ny;
   if(gesture.key.startsWith('note:')){nx=JournalStudio.clamp((gesture.startTarget.x??.15)+dx/gesture.width,0,.95);ny=JournalStudio.clamp((gesture.startTarget.y??.5)+dy/gesture.height,.02,.98)}
   else{nx=JournalStudio.clamp(gesture.frame.x/384+dx/gesture.width,0,1);ny=JournalStudio.clamp(gesture.frame.y/480+dy/gesture.height,0,1)}
   // Magnetic alignment snap (8px tolerance) to page center & media anchor axes
   const xTargets=[0.5],yTargets=[0.5];
   if(gesture.key!=='media'){
    const mf=objects().find(f=>f.key==='media');
    if(mf){
     xTargets.push(mf.x/384,(mf.x-mf.w/2)/384,(mf.x+mf.w/2)/384);
     yTargets.push(mf.y/480,(mf.y-mf.h/2)/480,(mf.y+mf.h/2)/480);
    }
   }
   let gx=null,gy=null,bestX=8/gesture.width,bestY=8/gesture.height;
   for(const tx of xTargets){const d=Math.abs(nx-tx);if(d<bestX){bestX=d;gx=tx;}}
   for(const ty of yTargets){const d=Math.abs(ny-ty);if(d<bestY){bestY=d;gy=ty;}}
   if(gx!==null)nx=gx;if(gy!==null)ny=gy;
   activeGuides={x:gx,y:gy};
   const snapKey=(gx!==null?gx.toFixed(3):'')+'|'+(gy!==null?gy.toFixed(3):'');
   if(snapKey!=='|'&&snapKey!==lastSnapKey){window.RoamindTactile?.dialTick?.();}
   lastSnapKey=snapKey;
   t.x=nx;t.y=ny;t.designed=false;schedule();
  }
  function dragEnd(e){clearPress();if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);try{canvas.releasePointerCapture?.(e.pointerId)}catch{}const g=gesture;if(!pointers.size)gesture=null;activeGuides={x:null,y:null};lastSnapKey='';if(g?.kind==='draw'||g?.moved){repaint();if(g?.kind==='draw')renderSettings();stash()}if(g?.kind==='pinch'&&pointers.size<2)gesture=null}
  async function importFiles(files){
   if(cover||busy||!files.length)return;const images=[...files].filter(f=>String(f.type).startsWith('image/'));if(!images.length){message('请选择图片文件。','warning');return}if(page.materials.length+images.length>24){message('一页最多贴入 24 份素材，可以继续添一页。','warning');return}
   busy=true;sync();message('正在读取图片…','progress');status.classList.add('ui-busy');
   try{const baseZ=(JournalStudio.collectLayers?.(page,true)?.at(-1)?.z??300)+10;const imported=[];for(const f of images){const src=await o.importImage(f);imported.push({id:uid(),src,name:f.name||'照片',x:.5+(imported.length%3)*.06,y:.48+(imported.length%3)*.06,scale:1,rotation:0,z:baseZ+imported.length*10})}if(closed)return;snapshot();page.materials.push(...imported);selected='material:'+imported.at(-1).id;await draw();renderSettings();stash()}
   catch{message('这份图片未能读取，原有素材和文字仍在。请换张图片再试。','error')}finally{busy=false;status?.classList.remove('ui-busy');sync()}
  }
  function removeSelected(){hideBubble();if(!selected)return;snapshot();const [kind,id]=selected.split(':');if(selected==='media')page.hideMedia=true;else if(selected==='scrap'){delete page.scrap;delete page.scrapPlacement}else if(kind==='material')page.materials=page.materials.filter(m=>m.id!==id);else if(kind==='sticker')page.stickers.splice(+id,1);else if(kind==='note')page.notes.splice(+id,1);selected='';draw();renderSettings();stash()}
  function savePage(){
   if(busy)return false;
   if(pendingNote()){message('旁注还没有添加到书页上。请轻点书页放下，或清空旁注。','warning');return false}
   if(!cover&&!String(page.title||'').trim()){if(page.text?.trim()||page.momentId||page.materials.length||page.scrap||page.notes.length||page.stickers.length||page.strokes.length)page.title=page.text?.trim().split('\n')[0]?.slice(0,18)||page.notes[0]?.text?.slice(0,18)||'随手记';else{message('先写一句话或贴入一份素材。','warning');return false}}
   const result=o.commit(clone(page),fresh);if(!result||result.error){message(result?.error||'未能保存，文字与素材仍在当前页和草稿中。','error');writeDraft();return false}
   try{localStorage.removeItem(draftKey)}catch{}
   book=result.book;index=result.index;fresh=false;saved=true;baseline=JSON.stringify(page);draftKey=o.draftKey||'roamind.page-edit.v1.'+book.id+'/'+page.id;
   const titleInput=host.querySelector('[name=jrTitle]');if(titleInput)titleInput.value=page.title;
   message(cover?(o.coverAction==='用于新手账'?'已存入新手账草稿。':'封面已保存。'):'书页已保存','success');sync();o.onSaved?.(result);return true;
  }
  let previewSize=null;
  function closePreview(){if(!full)return;previewSize?.disconnect();previewSize=null;full.close();full.remove();full=null;host.querySelector('.jr-editor-main').inert=false;host.querySelector('[data-jr=preview]').focus({preventScroll:true})}
  function preview(){
   if(full)return;full=document.createElement('dialog');full.className='jr-full-preview';full.setAttribute('aria-label','全屏'+surface+'预览');
   full.innerHTML='<header><strong>'+(cover?'封面':'第 '+(index+1)+' 页')+' · 全屏预览</strong><button type="button" data-close>返回编辑</button></header><div class="jr-full-scroll"><canvas role="img" aria-label="'+esc(page.title||surface+'预览')+'"></canvas></div><nav><button type="button" data-zoom="-1">缩小</button><output>100%</output><button type="button" data-zoom="1">放大</button></nav>';
   host.querySelector('.jr-editor-main').inert=true;host.append(full);full.showModal();let z=1;const c=full.querySelector('canvas'),holder=full.querySelector('.jr-full-scroll');o.draw(c,book,page,index,1200);const fit=()=>{if(!full)return;c.style.width=Math.min(holder.clientWidth-28,(holder.clientHeight-24)/1.25)*z+'px';full.querySelector('output').textContent=Math.round(z*100)+'%'};fit();previewSize=new ResizeObserver(fit);previewSize.observe(holder);
   full.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();closePreview()});
   full.onclick=e=>{if(e.target.closest('[data-close]'))closePreview();const b=e.target.closest('[data-zoom]');if(b){z=JournalStudio.clamp(z+Number(b.dataset.zoom)*.25,.5,2.5);fit()}};full.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closePreview()}};full.querySelector('[data-close]').focus({preventScroll:true});
  }
  function leave(reason='close'){
   if(full){closePreview();return Promise.resolve(false)}
   if(exitGranted||closed)return Promise.resolve(true);
   if(busy){message('素材正在读取，完成后就可以保存或退出。','progress');return Promise.resolve(false)}
   if(!changed()){exitGranted=true;return Promise.resolve(true)}
   if(pendingExit)return pendingExit.promise;
   let resolve;const promise=new Promise(r=>resolve=r),focus=document.activeElement;pendingExit={promise,resolve};
   const layer=document.createElement('section');layer.className='jr-exit-confirm';layer.setAttribute('role','alertdialog');layer.setAttribute('aria-modal','true');layer.setAttribute('aria-labelledby','jrExitTitle');
   layer.innerHTML='<div><h3 id="jrExitTitle" data-tone="pending">'+surface+'还没保存</h3><button type="button" data-exit="save" data-tone="pending">保存并退出</button><button type="button" data-exit="draft" data-tone="warning">保留草稿退出</button><button type="button" data-exit="discard" data-tone="error">放弃修改</button><button type="button" data-exit="cancel" data-tone="neutral">继续编辑</button><p class="ui-status" role="status" data-tone="neutral"></p></div>';
   host.querySelector('.jr-editor-main').inert=true;host.append(layer);
   const finish=allowed=>{layer.remove();host.querySelector('.jr-editor-main').inert=false;pendingExit=null;exitGranted=allowed;if(!allowed&&focus?.isConnected)focus.focus({preventScroll:true});resolve(allowed)};
   layer.onclick=e=>{const b=e.target.closest('[data-exit]');if(!b)return;const key=b.dataset.exit,msg=layer.querySelector('[role=status]');if(key==='cancel'){finish(false);return}if(key==='save'&&!savePage()){setFeedback(msg,status.textContent,status.dataset.tone);return}if(key==='draft'&&!writeDraft()){setFeedback(msg,'草稿未能写入，请返回编辑后腾出本机空间。','error');return}if(key==='discard')try{localStorage.removeItem(draftKey)}catch{setFeedback(msg,'旧草稿未能清除，请返回编辑后重试。','error');return}finish(true)};
   layer.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(false)}if(e.key==='Tab'){const buttons=[...layer.querySelectorAll('button')],i=buttons.indexOf(document.activeElement);e.preventDefault();buttons[(i+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()}};
   layer.querySelector('[data-exit=cancel]').focus({preventScroll:true});return promise;
  }
  function revealFocusedField(){
   cancelAnimationFrame(focusFrame);focusFrame=requestAnimationFrame(()=>{
    focusFrame=0;const field=document.activeElement,view=window.visualViewport;
    if(closed||full||pendingExit||!host?.isConnected||!settings?.contains(field)||!field.matches('input:not([type=file]):not([type=range]),textarea')||view&&Math.abs(view.scale-1)>.02)return;
    const scroller=host.querySelector('.jr-inspector-scroll')||host.closest('#ltSheetBody');if(!scroller)return;
    const bounds=scroller.getBoundingClientRect(),footer=host.querySelector('.jr-workfoot').getBoundingClientRect(),rect=field.getBoundingClientRect();
    const top=Math.max(bounds.top+8,view?.offsetTop||0),bottom=Math.min(bounds.bottom-8,footer.top-8,(view?.offsetTop||0)+(view?.height||innerHeight));
    if(bottom<=top)return;
    if(rect.height>bottom-top||rect.top<top)scroller.scrollTop+=rect.top-top;
    else if(rect.bottom>bottom)scroller.scrollTop+=rect.bottom-bottom;
   });
  }
  function cleanup(){if(closed)return;closed=true;hideBubble();cancelAnimationFrame(frame);cancelAnimationFrame(focusFrame);resize.disconnect();previewSize?.disconnect();window.removeEventListener('resize',revealFocusedField);window.visualViewport?.removeEventListener('resize',revealFocusedField);window.removeEventListener('pagehide',onHide);if(current?.leave===leave)current=null;pendingExit?.resolve(false);pendingExit=null;o.onClose?.()}
  const onHide=()=>{if(!exitGranted)writeDraft()};
  const resize=new ResizeObserver(()=>sizePage());
  current={leave,get active(){return !closed&&!exitGranted&&!!host?.isConnected}};
  const meta=cover?'<label class="jr-binding-choice">封面款式<select data-jr-cover-theme>'+Object.entries(o.coverThemes).map(([key,t])=>'<option value="'+key+'">'+esc(t.name)+'</option>').join('')+'</select></label>':'';
  o.show(cover?'装饰封面':fresh?'新书页预览':'编辑第 '+(index+1)+' 页','<div class="jr-editor-main" data-drawer="open"><div class="jr-studio-top">'+(meta?'<div class="jr-workmeta">'+meta+'</div>':'')+'<div class="jr-workproof jr-studio-stage" tabindex="0" aria-label="手账编辑画布，可拖动素材，双指缩放"><div class="jr-canvas-space"><span class="jr-studio-binding"><canvas class="jr-leaf" role="img" aria-label="可编辑的'+surface+'预览"></canvas></span></div><div class="jr-stage-hud"><button type="button" class="jr-hud-pill" data-jr="toggleDrawer" aria-expanded="true">全屏画布</button><div class="jr-hud-zoom"><button type="button" data-jr="zoomOut" aria-label="缩小">−</button><output data-jr-zoom-label>100%</output><button type="button" data-jr="zoomIn" aria-label="放大">＋</button><button type="button" data-jr="preview" aria-label="全屏预览">预览</button></div><input type="range" min="50" max="250" step="10" value="100" data-jr-zoom hidden></div></div></div>'+(cover?'':toolPicker())+'<div class="jr-inspector-scroll"><label class="jr-layer-picker" hidden>选择图层<select data-jr-layer-target aria-label="选择叠放图层"></select></label><div class="jr-transform" data-jr-transform hidden><b data-jr-selected></b><label>大小<input type="range" min="20" max="300" step="5" value="100" data-jr-scale><output data-jr-scale-label>100%</output></label><label>旋转<input type="range" min="-180" max="180" step="1" value="0" data-jr-rotation><output data-jr-rotation-label>0°</output></label><div class="jr-layer-bar" data-jr-layers role="group" aria-label="元素层级"><button type="button" data-jr-layer="top">置顶</button><button type="button" data-jr-layer="up">前移</button><button type="button" data-jr-layer="down">后移</button><button type="button" data-jr-layer="bottom">置底</button></div>'+action('removeSelected','取下选中素材')+'</div><div class="jr-worksettings"></div></div><div class="jr-workfoot"><div class="jr-history-btns">'+action('revert','撤回')+action('redo','重做')+'</div><small class="ui-status" data-jr-draft role="status" data-tone="neutral"></small>'+action('savepage',fresh?'加入手账':'保存本页','jr-inkbutton')+'</div><div class="jr-saved-links" data-jr-saved hidden>'+action('viewSaved',cover?'返回手账资料':'查看书页')+(o.fromFeed?action('undoAdded','撤销入册'):'')+'</div></div>',h=>{
   host=h;host.classList.add('jr-studio-editor');canvas=h.querySelector('.jr-workproof canvas');stage=h.querySelector('.jr-studio-stage');settings=h.querySelector('.jr-worksettings');status=h.querySelector('[data-jr-draft]');saveButton=h.querySelector('[data-jr=savepage]');
   canvasTools=document.createElement('div');canvasTools.className='jr-canvas-tools';canvasTools.innerHTML='<span hidden role="status"></span><button type="button" data-jr="copyPaper" hidden>复制</button><button type="button" data-jr="liftPaper" hidden>取下纸贴</button>';stage.querySelector('.jr-canvas-space').append(canvasTools);
   elBubble=document.createElement('div');elBubble.className='jr-el-bubble';elBubble.hidden=true;elBubble.setAttribute('role','toolbar');elBubble.setAttribute('aria-label','元素快捷操作');
   elBubble.innerHTML='<button type="button" data-jr-bubble="copy" hidden>复制</button><button type="button" data-jr-bubble="top">置顶</button><button type="button" data-jr-bubble="delete" class="is-danger">删除</button>';
   stage.querySelector('.jr-studio-binding').append(elBubble);
   renderSettings();draw();sync();if(changed())stash();
   resize.observe(stage);window.addEventListener('pagehide',onHide);window.addEventListener('resize',revealFocusedField,{passive:true});window.visualViewport?.addEventListener('resize',revealFocusedField,{passive:true});
   canvas.addEventListener('pointerdown',dragStart);canvas.addEventListener('pointermove',dragMove);canvas.addEventListener('pointerup',dragEnd);canvas.addEventListener('pointercancel',dragEnd);canvas.addEventListener('lostpointercapture',dragEnd);
   canvas.addEventListener('contextmenu',e=>{e.preventDefault();const pt=point(e),hit=JournalStudio.hit(objects(),pt.x,pt.y);if(hit&&hit.key!=='media'){selected=hit.key;repaint();showBubble(selectedFrame()||hit)}});
   stage.onkeydown=e=>{
    if(e.target!==stage||busy)return;
    if(armed&&['Enter',' '].includes(e.key)){e.preventDefault();placeSticker({x:.5,y:.5})}
    else if(armed&&e.key==='Escape'){e.preventDefault();e.stopPropagation();armed='';renderSettings()}
    else if(selected.startsWith('sticker:')&&['Backspace','Delete'].includes(e.key)){e.preventDefault();removeSelected()}
   };
   stage.ondragover=e=>{if(!cover&&e.dataTransfer?.types.includes('Files')){e.preventDefault();stage.dataset.drop='true'}};stage.ondragleave=()=>delete stage.dataset.drop;stage.ondrop=e=>{e.preventDefault();delete stage.dataset.drop;importFiles(e.dataTransfer.files)};
   h.addEventListener('focusin',e=>{if(e.target.matches('[name=jrTitle],[name=jrText],[data-stamp-field],[data-jr-marginal]')){e.target.dataset.snapshot='pending';revealFocusedField()}});
   h.addEventListener('pointerdown',e=>{if(e.target.matches('[data-jr-scale],[data-jr-rotation]'))snapshot()});
   h.addEventListener('keydown',e=>{if(!e.repeat&&e.target.matches('[data-jr-scale],[data-jr-rotation]')&&['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.key))snapshot()});
   h.oninput=e=>{
    const el=e.target;if(el.hasAttribute('data-jr-zoom')){setZoom(+el.value/100);return}
    if(el.hasAttribute('data-gen-field')){genState[genKind][el.dataset.genField]=el.value;paintGenPreview();return}
    if(el.matches('[data-jr-scale],[data-jr-rotation]')){if(!selected)return;if(selected==='media')prepareMedia(selectedFrame());JournalStudio.transform(page,selected,el.hasAttribute('data-jr-scale')?{scale:+el.value/100}:{rotation:+el.value});schedule();stash();return}
    if(el.dataset.snapshot){snapshot();delete el.dataset.snapshot}
    if(el.name==='jrTitle')page.title=el.value;else if(el.name==='jrText')page.text=el.value;else if(el.hasAttribute('data-jr-marginal')){noteText=el.value;if(noteIndex>=0&&page.notes[noteIndex])page.notes[noteIndex].text=el.value.trim()}else if(el.hasAttribute('data-stamp-field')){const s=JournalStudio.target(page,selected);if(s&&s.type){s.fields={...s.fields,[el.dataset.stampField]:el.value};s.designed=false}}else return;schedule();stash();
   };
   h.onchange=e=>{
    if(!cover&&e.target.matches('[data-jr-audio-track]')){
     snapshot();const choice=e.target.value;
     if(choice==='inherit')delete page.audioMomentId;
     else page.audioMomentId=choice==='none'?null:choice;
     stash();return;
    }
    if(cover&&e.target.matches('[data-jr-cover-theme]')){if(page.template!==e.target.value){snapshot();page.template=e.target.value;draw();stash()}return}
    if(e.target.matches('[data-jr-scrap]')){importFiles(e.target.files);e.target.value=''}
    else if(e.target.matches('[data-jr-layer-target]')){selected=e.target.value;armed='';repaint();renderSettings()}
   };
   h.onclick=async e=>{
    const b=e.target.closest('button');if(!b||b.closest('.jr-exit-confirm,.jr-full-preview')||busy)return;const a=b.dataset.jr;
    if(b.dataset.jrBubble){
     const act=b.dataset.jrBubble;
     if(act==='delete'){removeSelected();window.RoamindTactile?.dialTick?.();message('已删除元素','info');return}
     if(act==='copy'){hideBubble();duplicateSelectedSticker();message('已复制一份','info');return}
     if(act==='top'&&selected){hideBubble();const hasMedia=objects().some(l=>l.key==='media');snapshot();if(JournalStudio.reorder(page,selected,'top',hasMedia)){window.RoamindTactile?.dialTick?.();repaint();stash();message('已置于顶层','info')}return}
     return;
    }
    hideBubble();
    if(a==='toggleDrawer'){
     const mainEl=host.querySelector('.jr-editor-main');
     const next=mainEl.dataset.drawer==='collapsed'?'open':'collapsed';
     mainEl.dataset.drawer=next;
     b.setAttribute('aria-expanded',String(next==='open'));
     b.textContent=next==='open'?'全屏画布':'展开工具';
     requestAnimationFrame(()=>sizePage());
     return;
    }
    if(a==='moreTools'){setExtraTools(b.getAttribute('aria-expanded')!=='true');return}
    if(b.dataset.jrTool){
     const mainEl=host.querySelector('.jr-editor-main'),toggleBtn=host.querySelector('[data-jr="toggleDrawer"]');
     if(mainEl&&mainEl.dataset.drawer==='collapsed'){mainEl.dataset.drawer='open';if(toggleBtn){toggleBtn.setAttribute('aria-expanded','true');toggleBtn.textContent='全屏画布'}requestAnimationFrame(()=>sizePage())}
     tool=b.dataset.jrTool;armed='';renderSettings();host.querySelector('.jr-inspector-scroll')?.scrollTo(0,0);return;
    }
    if(b.dataset.jrStyleTab){styleTab=b.dataset.jrStyleTab;window.RoamindTactile?.dialTick?.();renderSettings();host.querySelector('.jr-inspector-scroll')?.scrollTo(0,0);return}
    if(b.dataset.jrSceneGroup){sceneGroup=b.dataset.jrSceneGroup;window.RoamindTactile?.dialTick?.();renderSettings();return}
    if(b.dataset.jrKit){kit=b.dataset.jrKit;armed='';renderSettings();settings.querySelector('[data-jr-kit="'+kit+'"]').focus({preventScroll:true});return}
    if(b.dataset.jrLayout){snapshot();page=JournalDesign.applyLayout(page,b.dataset.jrLayout,places);selected='';window.RoamindTactile?.dialTick?.();renderSettings();await draw();stash();return}
    if(b.dataset.jrPaperScene){
     const next=b.dataset.jrPaperScene;if(FieldPaint.paperScene(book,page)===next)return;
     snapshot();page.paperScene=next;renderSettings();await draw();stash();return;
    }
    if(b.dataset.jrPhotoMount){
     const next=b.dataset.jrPhotoMount;if(FieldPaint.photoMountStyle(page)===next)return;
     snapshot();page.photoMount=next;renderSettings();repaint();stash();return;
    }
    if(b.dataset.jrTheme){snapshot();page.colorTheme=b.dataset.jrTheme;page.studioVersion=2;window.RoamindTactile?.dialTick?.();renderSettings();repaint();stash();return}
    if(b.dataset.jrTape){snapshot();page.tape=b.dataset.jrTape;page.studioVersion=2;window.RoamindTactile?.dialTick?.();renderSettings();await draw();stash();return}
    if(b.dataset.jrSticker){tool='stamp';armed=b.dataset.jrSticker;window.RoamindTactile?.dialTick?.();renderSettings();stage.scrollIntoView({block:'center',behavior:'instant'});stage.focus({preventScroll:true});return}
    if(b.dataset.jrBrush){brushMode=b.dataset.jrBrush;ink=(brushMode==='highlighter'?HI_INKS:PEN_INKS)[0][0];window.RoamindTactile?.dialTick?.();renderSettings();return}
    if(b.dataset.jrInk){ink=b.dataset.jrInk;if(tool==='words'&&noteIndex>=0&&page.notes[noteIndex]){snapshot();page.notes[noteIndex].color=ink;repaint();stash()}renderSettings();return}
    if(b.dataset.genTab){genKind=b.dataset.genTab;renderSettings();return}
    if(b.dataset.genVariant){genState[genKind].type=b.dataset.genVariant;renderSettings();return}
    if(b.dataset.genWax){genState.stamp.preset=b.dataset.genWax;window.RoamindTactile?.dialTick?.();renderSettings();return}
    if(b.dataset.stampWax){const s=JournalStudio.target(page,selected);if(s&&s.type==='wax'){snapshot();s.fields={preset:b.dataset.stampWax};s.designed=false;window.RoamindTactile?.dialTick?.();repaint();renderSettings();stash()}return}
    if(b.dataset.jrLayer&&selected){
     const hasMedia=objects().some(l=>l.key==='media');
     snapshot();
     if(JournalStudio.reorder(page,selected,b.dataset.jrLayer,hasMedia)){
      window.RoamindTactile?.dialTick?.();repaint();stash();
      message({top:'已置于顶层',up:'已上移一层',down:'已下移一层',bottom:'已置于底层'}[b.dataset.jrLayer]||'图层顺序已调整','info');
     }
     return;
    }
    if(b.dataset.genPreset!=null){const [t,bd]=MOOD_PRESETS[+b.dataset.genPreset]||[];if(t){genState.memo.title=t;genState.memo.body=bd||'';renderSettings();}return}
    if(a==='placeGenerated'){
     snapshot();
     const w=buildGenWidget();
     const rot=genKind==='memo'?-4:genKind==='stamp'?-7:-3;
     selected=JournalStudio.addSticker(page,{...w,x:.52+((page.stickers.length%3)-1)*.08,y:.56+((page.stickers.length%2)?-.06:.06),scale:.92,rotation:rot});
     window.RoamindTactile?.stamp?.();repaint();stash();message('已添加，可拖动调整位置。','success');return;
    }
    if(a==='popStroke'&&page.strokes.length){snapshot();page.strokes.pop();repaint();renderSettings();stash();return}
    if(b.dataset.jrMaterial){selected='material:'+b.dataset.jrMaterial;repaint();return}
    if(a==='sampleScrap'||a==='sampleSprig'){snapshot();const topZ=JournalStudio.collectLayers?.(page,true)?.at(-1)?.z??300;const m={id:uid(),name:a==='sampleSprig'?'压叶':'便笺',src:'asset:field-'+(a==='sampleSprig'?'sprig':'slip'),x:.54,y:.58,scale:1,rotation:0,z:topZ+10};page.materials.push(m);selected='material:'+m.id;await draw();renderSettings();stash();return}
    if(a==='removeSelected'||a==='liftPaper'){removeSelected();return}
    if(a==='copyPaper'&&selected.startsWith('sticker:')){duplicateSelectedSticker();return}
    if(a==='revert'&&history.length){redoStack.push(clone(page));page=history.pop();selected='';noteText='';noteIndex=-1;window.RoamindTactile?.dialTick?.();renderSettings();await draw();stash();return}
    if(a==='redo'&&redoStack.length){history.push(clone(page));page=redoStack.pop();selected='';noteText='';noteIndex=-1;window.RoamindTactile?.dialTick?.();renderSettings();await draw();stash();return}
    if(a==='fit'){zoom=1;sizePage();stage.scrollTo(0,0);return}if(a==='zoomIn'||a==='zoomOut'){setZoom(zoom+(a==='zoomIn'?0.1:-0.1));return}
    if(a==='preview'){preview();return}if(a==='savepage'){savePage();return}
    if(a==='viewSaved'){if(await leave('view-saved')){await o.close();o.viewSaved?.()}return}
    if(a==='undoAdded'){if(await leave('undo-added')){const ok=o.undoAdded?.();if(ok!==false)await o.close()}return}
   };
  },{beforeClose:leave,onClose:cleanup,back:o.back?async()=>{if(await leave('back')){cleanup();o.back()}}:undefined});
  return {requestLeave:leave,save:savePage,get page(){return clone(page)}};
 }
 const guard={get active(){return !!current?.active},requestLeave(reason){return current?.leave(reason)||Promise.resolve(true)}};
 const formGuard={get active(){return [...formSessions].some(session=>session.active)},requestLeave(reason){return [...formSessions].reverse().find(session=>session.active)?.requestLeave(reason)||Promise.resolve(true)}};
 if(typeof window!=='undefined'){window.RoamindEditorGuard=guard;window.RoamindFormGuard=formGuard}
 return {open,guard,confirmLeave,handleLeaveBack,protectForm};
})();

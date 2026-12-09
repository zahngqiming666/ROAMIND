window.PhoneCapture = (() => {
  let currentEditor=null;
  const trips = {dianxi:'滇西慢行',snow:'雪山周末',shaxi:'沙溪古镇'};
  const names = {photo:'照片',video:'视频',audio:'录音'};
  const day = date => (date.getMonth()+1)+'月'+date.getDate()+'日';
  const time = date => date.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false});
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const content = d => Boolean(d.body.trim() || d.attachments.length);
  const draftContent = d => Boolean(content(d)||d.location?.name||d.placeDetail?.trim()||d.bookPicked||d.journeyDraft?.title||d.journeyDraft?.destinations||d.journeyDraft?.template);
  const title = d => d.body.trim().split(/\r?\n/)[0] || d.attachments[0]?.name || d.journeyDraft?.title || d.bookTitle || '新的片刻';
  const blank = trip => ({id:uid(),created:Date.now(),modified:Date.now(),body:'',trip:trip&&trip!=='all'?trip:'',visibility:'private',attachments:[],cursor:0});
  const bookList=c=>c.journeys?.list?.()||[];
  function linkedJourney(bookId){
    if(!bookId)return '';
    try{const origin=typeof Client!=='undefined'&&Client.origin||'demo',links=JSON.parse(localStorage.getItem('roamind.folio-link.'+origin)||'{}');return Object.hasOwn(links,bookId)&&typeof links[bookId]==='string'?links[bookId]:''}catch{return ''}
  }
  function announceSaved(record){
    window.dispatchEvent(new CustomEvent('roamind:moment-saved',{detail:{id:record.id,record}}));
  }
  // Keep source metadata alongside each original file. lastModified is a file
  // timestamp, never presented as a camera timestamp. JPEG EXIF is read locally.
  async function mediaMetadata(file){
    const meta={};
    if(Number.isFinite(file.lastModified)&&file.lastModified>0)meta.sourceModifiedAt=file.lastModified;
    if(!/^image\/(jpeg|jpg)$/i.test(file.type||'')&&!/\.jpe?g$/i.test(file.name||''))return meta;
    try{
      const view=new DataView(await file.slice(0,1048576).arrayBuffer());
      if(view.byteLength<4||view.getUint16(0)!==0xffd8)return meta;
      let pos=2,start=-1,end=0;
      while(pos+4<=view.byteLength){
        const marker=view.getUint16(pos),length=view.getUint16(pos+2);
        if(marker===0xffda||marker===0xffd9||length<2||pos+2+length>view.byteLength)break;
        if(marker===0xffe1&&length>=10&&view.getUint32(pos+4)===0x45786966&&view.getUint16(pos+8)===0){start=pos+10;end=pos+2+length;break}
        pos+=length+2;
      }
      if(start<0||start+8>end)return meta;
      const order=view.getUint16(start),le=order===0x4949;
      if(![0x4949,0x4d4d].includes(order)||view.getUint16(start+2,le)!==42)return meta;
      const u16=at=>view.getUint16(at,le),u32=at=>view.getUint32(at,le),sizes={1:1,2:1,3:2,4:4,5:8};
      function directory(offset){
        const at=start+offset,fields=new Map();
        if(offset<8||at+2>end)return fields;
        const count=u16(at);if(count>256||at+2+count*12>end)return fields;
        for(let i=0;i<count;i++){
          const entry=at+2+i*12,type=u16(entry+2),n=u32(entry+4),bytes=(sizes[type]||0)*n;
          if(!bytes||bytes>65536)continue;
          const value=bytes<=4?entry+8:start+u32(entry+8);if(value<start||value+bytes>end)continue;
          fields.set(u16(entry),{type,n,value});
        }
        return fields;
      }
      const ascii=f=>f?.type===2?Array.from(new Uint8Array(view.buffer,f.value,f.n),v=>String.fromCharCode(v)).join('').replace(/\0.*$/,'').trim():'';
      const pointer=f=>f?.type===4&&f.n===1?u32(f.value):0;
      const first=directory(u32(start+4)),exif=directory(pointer(first.get(0x8769)));
      const original=ascii(exif.get(0x9003)),digitized=ascii(exif.get(0x9004)),date=original||digitized;
      if(/^\d{4}:\d{2}:\d{2} \d{2}:\d{2}:\d{2}$/.test(date)){
        const zone=ascii(exif.get(original?0x9011:0x9012)),offset=/^[+-]\d{2}:\d{2}$/.test(zone)?zone:'';
        const stamp=Date.parse(date.slice(0,10).replaceAll(':','-')+'T'+date.slice(11)+offset);
        if(Number.isFinite(stamp)){meta.capturedAt=stamp;meta.capturedAtSource=original?'exif-original':'exif-digitized';meta.exifDateTime=date;if(offset)meta.exifOffset=offset}
      }
      const gps=directory(pointer(first.get(0x8825)));
      function degrees(field){if(field?.type!==5||field.n!==3)return NaN;let total=0;for(let i=0;i<3;i++){const at=field.value+i*8,divisor=u32(at+4);if(!divisor)return NaN;total+=u32(at)/divisor/[1,60,3600][i]}return total}
      const ns=ascii(gps.get(1)),ew=ascii(gps.get(3)),latitude=degrees(gps.get(2))*(ns==='S'?-1:1),longitude=degrees(gps.get(4))*(ew==='W'?-1:1);
      if(['N','S'].includes(ns)&&['E','W'].includes(ew)&&Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180){
        meta.location={id:'gps:'+latitude.toFixed(6)+','+longitude.toFixed(6),name:'拍摄位置',source:'geo',provenance:'exif',latitude,longitude};
      }
    }catch{/* A malformed or unsupported metadata block must not prevent import. */}
    return meta;
  }
  const localDate=()=>{const now=new Date();return [now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')};
  function library(c) {
    if(c.store.captureLibrary) return c.store.captureLibrary;
    const lib = {items:{},active:''};
    const old = Object.values(c.store.phoneMomentDrafts || {});
    if(c.store.recordDraft) old.push(c.store.recordDraft);
    for(const entry of old) {
      const d = Object.assign(blank(entry.trip),{body:String(entry.body||''),created:entry.created||Date.now(),attachments:entry.attachment?[entry.attachment]:[]});
      if(content(d)) {lib.items[d.id]=d;lib.active=d.id}
    }
    c.store.captureLibrary=lib;
    delete c.store.phoneMomentDrafts;delete c.store.recordDraft;
    return lib;
  }
  function removeFile(c,key) {
    if(!key?.startsWith('pc-media-'))return;
    const hasFile=m=>m.file===key||m.attachments?.some(a=>a.file===key);
    if(c.store.moments.some(hasFile)||Object.values(library(c).items).some(hasFile))return;
    Promise.resolve(c.deleteFile?.(key)).catch(()=>{});
  }
  const chunkKey=(key,i)=>key+'-part-'+i;
  async function finishTake(c,a,chunks,persist) {
    const parts=a.parts;
    if(!parts)return;
    if(!chunks){
      chunks=[];
      for(let i=0;i<parts;i++){
        const source=await c.fileURL(chunkKey(a.file,i));
        const response=await fetch(source);
        if(!response.ok)throw Error('missing audio');
        chunks.push(await response.blob());
      }
    }
    await c.writeFile(a.file,new Blob(chunks,{type:a.mime}));
    delete a.parts;
    if(!persist()){a.parts=parts;throw Error('storage')}
    for(let i=0;i<parts;i++)removeFile(c,chunkKey(a.file,i));
  }
  function removeAttachment(c,a){
    removeFile(c,a.file);
    for(let i=0;i<(a.parts||0);i++)removeFile(c,chunkKey(a.file,i));
  }
  function icon(name) {return '<span class="cs-icon cs-'+name+'" aria-hidden="true"><i></i></span>'}
  function instrument(name,label){
    const shapes={
      photo:'<i class="cs-photo-back"></i><i class="cs-photo-front"><b></b></i>',
      video:'<i class="cs-film-back"></i><i class="cs-film-front"><b></b></i>',
      audio:'<i></i><i></i><i></i><i></i><i></i>'
    };
    return '<button type="button" class="cs-instrument" data-cs-tool="'+name+'" aria-controls="csMediaPicker" aria-expanded="false"><span class="cs-glyph cs-glyph-'+name+'" aria-hidden="true">'+shapes[name]+'</span><span class="cs-instrument-label">'+label+'</span></button>';
  }
  function localMinute(stamp) {
    const d=new Date(stamp);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
  }
  function allowedTime(stamp,now=Date.now()){return Number.isFinite(stamp)&&stamp<=now&&stamp>=now-7*86400000;}
  function dateFace(stamp) {
    const dt=new Date(stamp);
    return '<strong>'+String(dt.getDate()).padStart(2,'0')+'</strong><div><b>'+dt.getFullYear()+'.'+String(dt.getMonth()+1).padStart(2,'0')+'</b><span>'+time(dt)+' · 改时间</span></div>';
  }
  function datebar(stamp){return '<button type="button" class="cs-date cs-date-action" data-cs-time aria-controls="csClock" aria-expanded="false">'+dateFace(stamp)+'</button>'}
  function locationRecord(value){
    if(!value||typeof value.name!=='string'||!value.name.trim())return null;
    const clean=text=>String(text||'').replace(/[\u0000-\u001f\u007f]/g,'').trim();
    const item={id:clean(value.id).slice(0,160),name:clean(value.name).slice(0,40),region:clean(value.region).slice(0,80),source:'manual'};
    if(!item.id||!item.name)return null;
    if(value.source==='geo'&&[value.latitude,value.longitude].every(Number.isFinite)&&Math.abs(value.latitude)<=90&&Math.abs(value.longitude)<=180&&(value.accuracy==null||Number.isFinite(value.accuracy)&&value.accuracy>=0&&value.accuracy<=10000)){
      item.source='geo';item.latitude=value.latitude;item.longitude=value.longitude;if(Number.isFinite(value.accuracy))item.accuracy=value.accuracy;if(value.provenance==='exif')item.provenance='exif';
    }
    return item;
  }
  function momentLocation(d){
    const location=locationRecord(d.location),detail=String(d.placeDetail||'').trim().slice(0,100);
    const name=location?.name==='当前位置'&&detail?'':location?.name||'';
    return {place:[name,detail].filter(Boolean).join(' · '),...(location?{city:location.name==='当前位置'?'':location.name,location:{...location,...(detail?{address:detail}:{})}}:{})};
  }
  function open(c,id) {
    const lib=library(c);
    // A saved moment may survive the app closing between the moment and book writes.
    // Completing the same page link is safe when the book already contains it.
    for(const draft of Object.values(lib.items))if(draft.pendingBook){
      const saved=c.store.moments.find(m=>m.id==='m-'+draft.id);
      if(saved&&c.journeys?.addMoment(draft.pendingBook,saved)){delete lib.items[draft.id];if(lib.active===draft.id)lib.active='';c.save();}
    }
    const d=id==='new'?blank(c.trip):lib.items[id||lib.active]||blank(c.trip);
    if(d.bookId===undefined){
      const books=bookList(c),related=books.filter(b=>b.trip===d.trip);
      const match=books.find(b=>b.id===(lib.items[d.id]?d.trip:c.bookId))||books.find(b=>b.id===d.trip)||(related.length===1?related[0]:null);
      d.bookId=match?.id||'';d.bookTitle=match?.title||'';if(match)d.trip=match.trip||match.id;
    }
    lib.active=d.id;
    editor(c,lib,d);
  }
  function editor(c,lib,d) {
    let host, form, files, proof, notice, progress, picker, audioPane, tripToggle, tripPicker;
    let mode='',saving=false,importing=false,record=null,permission=0,micPending=false,allowClose=false,savedMoment=null;
    let timer=null,leaveTask=null,importReady=Promise.resolve(),completeImport=null,cancelLocation=null;
    d.location=locationRecord(d.location);d.placeDetail=String(d.placeDetail||'').slice(0,100);
    d.visibility=d.visibility==='members'&&linkedJourney(d.bookId)?'members':'private';
    const fail=(msg,tone='error')=>{if(notice?.isConnected){notice.textContent=msg;notice.dataset.tone=msg?tone:'neutral';notice.dataset.error=String(!!msg&&tone==='error')}};
    const hasDrafts=()=>Object.keys(lib.items).length;
    const status=text=>{if(progress?.isConnected)progress.textContent=text};
    function persist(touch=false) {
      if(savedMoment)return true;
      if(touch&&currentEditor?.form===form){currentEditor.granted=false;allowClose=false}
      if(touch)d.modified=Date.now();
      if(draftContent(d))lib.items[d.id]=d;else delete lib.items[d.id];
      lib.active=d.id;
      const saved=c.save()!==false;
      status(saved?(draftContent(d)?'已存到本机草稿':'仅自己可见'):'本机未能保存');
      const count=form?.querySelector('[data-cs-count]');if(count)count.textContent=hasDrafts()?' · '+hasDrafts():'';
      return saved;
    }
    function mark(){c.markScreen?.(d.attachments.length?'P02':'P01',d.attachments.length?'片刻与素材':'记录片刻')}
    function refreshActions(){
      if(!form?.isConnected)return;
      const finishing=Boolean(record?.ending);
      form.setAttribute('aria-busy',String(saving||importing||micPending||finishing));
      progress?.classList.toggle('ui-busy',importing||micPending||finishing);
      if(savedMoment)return;
      form.querySelector('[data-cs-publish]').disabled=saving||importing||Boolean(record)||micPending||!content(d)||d.attachments.some(a=>a.parts);
      form.querySelectorAll('[data-cs-tool], [data-cs-drafts], [data-cs-remove], [data-cs-cover-picker], [data-cs-camera], [data-cs-album], [data-cs-import], [data-cs-time], [data-cs-new-book], [data-cs-create-book], [data-cs-location], [data-cs-locate], [data-cs-clear-location], [name=placeDetail], [data-cs-trip-toggle], [data-cs-trip-option], [data-cs-private]').forEach(b=>b.disabled=saving||importing||Boolean(record)||micPending);
      form.querySelector('[data-cs-later]').disabled=saving||importing||micPending||(!draftContent(d)&&!record);
    }
    function leave(callback) {
      if(saving)return Promise.resolve(false);
      if(!leaveTask)leaveTask=(async()=>{
        if(importing){fail('正在保存素材，完成后会收好草稿并退出。','progress');await importReady}
        if(micPending){permission++;micPending=false}
        if(record && !(await finishRecording()))return false;
        if(!persist()){fail('本机空间不足，未能保存草稿。请先复制文字或移除大图后重试。');return false}
        cancelLocation?.();cancelLocation=null;allowClose=true;return true;
      })().finally(()=>{leaveTask=null});
      return leaveTask.then(allowed=>{if(allowed)callback?.();return allowed});
    }
    const beforeClose=()=>{cancelLocation?.();cancelLocation=null;return allowClose||leave()};
    function markup(){
      return '<form class="cs-compose" autocomplete="off"><div class="cs-scroll"><div class="cs-top">'+datebar(d.eventAt||d.created)+'<button type="button" class="cs-draft-btn" data-cs-drafts>'+icon('draft')+'草稿箱<span data-cs-count></span></button></div><section id="csClock" class="cs-clock" aria-label="修改片刻时间" hidden></section>'+
        '<div class="cs-proof"></div><div class="cs-media-tools" role="group" aria-label="添加照片、视频或录音">'+Object.entries(names).map(([k,n])=>instrument(k,n)).join('')+'</div>'+
        '<div class="cs-picker" id="csMediaPicker"></div><input hidden type="file" data-cs-file>'+
        '<label class="cs-writing"><span class="cs-reader">这一刻的文字</span><textarea name="body" id="pcBody" placeholder="写下此刻的画面、心情或标题…" aria-label="这一刻的文字" rows="5">'+esc(d.body)+'</textarea></label>'+
        '<div class="cs-quick-tags" role="group" aria-label="灵感词条">'+
          '<button type="button" data-cs-prompt="此时天气："># 此时天气</button>'+
          '<button type="button" data-cs-prompt="路边偶遇："># 路边偶遇</button>'+
          '<button type="button" data-cs-prompt="耳畔声音："># 一句声音笔记</button>'+
          '<button type="button" data-cs-prompt="此刻心情："># 此刻心情</button>'+
        '</div>'+
        '<div class="cs-meta-stack"><section class="cs-location" aria-label="这条片刻的地点"><div class="cs-location-row"><button type="button" data-cs-location aria-haspopup="dialog">'+icon('pin')+'<span></span><svg class="cs-chevron" aria-hidden="true" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg></button><button type="button" data-cs-locate aria-label="定位这条片刻的地点"><span aria-hidden="true">◎</span> 定位</button><button type="button" data-cs-clear-location aria-label="清除这条片刻的全部地点信息" hidden>清除</button></div><label class="cs-location-detail" hidden><span class="cs-reader">补充具体位置</span><input type="text" name="placeDetail" maxlength="100" placeholder="补充具体位置，如街道、店名（选填）" value="'+esc(d.placeDetail)+'"></label><small class="cs-location-note" hidden></small></section><section class="cs-journey" aria-label="归入行程"><div class="cs-journey-line"><button type="button" class="cs-trip-btn" data-cs-trip-toggle aria-haspopup="listbox" aria-expanded="false" aria-controls="csTripPicker">'+icon('draft')+'<span data-cs-trip-label>归入行程</span><svg class="cs-chevron" aria-hidden="true" viewBox="0 0 16 16"><path d="m4 6 4 4 4-4"/></svg></button><button type="button" data-cs-new-book aria-controls="csBookFields">＋ 新建行程</button></div><div id="csTripPicker" class="cs-trip-picker" role="listbox" aria-label="选择所属行程" hidden></div><div id="csBookFields" class="cs-journey-fields" hidden></div></section><section class="cs-privacy"><label><input type="checkbox" data-cs-private '+(d.visibility!=='members'?'checked':'')+'>仅自己可见</label><small data-cs-privacy-note>取消后，仅所选同行行程的成员可见。</small></section></div></div>'+
        '<footer class="cs-foot"><div aria-live="polite" class="cs-notice"></div><div class="cs-actions"><button type="button" data-cs-later>存草稿</button><button type="submit" data-cs-publish><svg class="cs-pub-check" viewBox="0 0 18 18" width="16" height="16" fill="none" aria-hidden="true"><path d="M3.6 9.4 7.3 13.1 14.6 5.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>保存片刻</span></button></div><small class="cs-status ui-status" role="status"></small></footer></form>';
    }
    function renderLocation(){
      if(!form?.isConnected)return;
      const selected=form.querySelector('[data-cs-location]');
      selected.querySelector('span:not(.cs-icon)').textContent=d.location?(d.location.source==='geo'&&d.location.name!=='当前位置'?d.location.name+'附近':d.location.name):'添加地点';
      selected.dataset.selected=String(Boolean(d.location));
      selected.setAttribute('aria-label',d.location?'片刻地点：'+d.location.name+'，点击更换':'选择这条片刻的地点');
      form.querySelector('[data-cs-clear-location]').hidden=!d.location&&!d.placeDetail;
      const detailField=form.querySelector('.cs-location-detail');
      if(detailField)detailField.hidden=!d.location&&!d.placeDetail;
      const note=form.querySelector('.cs-location-note');
      note.hidden=d.location?.source!=='geo';note.textContent=note.hidden?'':'已记录当前位置。';
    }
    function chooseLocation(value){
      if(!form?.isConnected||savedMoment)return;
      const previous=d.location,detail=d.placeDetail;
      d.location=locationRecord(value);if(!value)d.placeDetail='';
      if(!persist(true)){d.location=previous;d.placeDetail=detail;fail('地点未能保存，请检查本机空间后重试。')}
      else fail('');
      form.elements.placeDetail.value=d.placeDetail;renderLocation();refreshActions();
    }
    function openLocation(autoLocate=false){
      if(saving||importing||record||micPending||savedMoment)return;
      cancelLocation?.();
      cancelLocation=window.PlacePicker?.open({mode:'moment',value:d.location,autoLocate,available:c.store.moments.map(m=>m.city||m.place).filter(Boolean),onPick:chooseLocation});
    }
    let tripPickerOpen=false;
    function journeyOptions(){
      if(!tripToggle||!tripPicker)return;
      const books=bookList(c);
      const current=books.find(b=>b.id===d.bookId);
      const missing=Boolean(d.bookId&&!current);
      const label=current?current.title:missing?(d.bookTitle||'所选手账')+'（不可用）':'归入行程';
      const labelEl=tripToggle.querySelector('[data-cs-trip-label]');
      if(labelEl)labelEl.textContent=label;
      tripToggle.dataset.selected=String(Boolean(current||missing));
      tripToggle.setAttribute('aria-expanded',String(tripPickerOpen));
      tripToggle.setAttribute('aria-label',current?'所属行程：'+current.title+'，点击更换':'选择片刻所属行程');
      tripPicker.hidden=!tripPickerOpen;
      if(!tripPickerOpen){tripPicker.replaceChildren();return;}
      const rows=[
        {id:'',title:'暂不归入行程',meta:'只显示在片刻列表'},
        ...books.map(b=>({id:b.id,title:b.title||'未命名行程',meta:[b.startDate,b.place||(b.destinations||[]).join(' · ')].filter(Boolean).join(' · ')||'旅行行程'}))
      ];
      if(missing)rows.push({id:d.bookId,title:(d.bookTitle||'所选手账')+'（不可用）',meta:'原手账已移出，建议改选其他行程'});
      tripPicker.innerHTML=rows.map(item=>{
        const selected=(d.bookId||'')===item.id;
        return '<button type="button" class="cs-trip-option" role="option" data-cs-trip-option="'+esc(item.id)+'" aria-selected="'+String(selected)+'"><span><b>'+esc(item.title)+'</b><small>'+esc(item.meta)+'</small></span><i aria-hidden="true">'+(selected?'✓':'')+'</i></button>';
      }).join('');
      tripPicker.querySelectorAll('[data-cs-trip-option]').forEach(btn=>btn.onclick=()=>{
        const id=btn.dataset.csTripOption;
        tripPickerOpen=false;d.journeyFormOpen=false;
        window.RoamindTactile?.dialTick?.();
        chooseBook(books.find(b=>b.id===id)||null);
        journeyFields();
      });
    }
    function chooseBook(book){
      d.bookId=book?.id||'';d.bookTitle=book?.title||'';d.trip=book?.trip||book?.id||'';d.bookPicked=Boolean(book);delete d.pendingBook;
      if(d.visibility==='members'&&!linkedJourney(d.bookId)){d.visibility='private';form.querySelector('[data-cs-private]').checked=true;fail('这个行程尚未关联同行，已保留为仅自己可见。','info')}
      journeyOptions();persist(true);refreshActions();
    }
    function journeyFields(){
      const panel=form.querySelector('#csBookFields'),toggle=form.querySelector('[data-cs-new-book]');
      const values=d.journeyDraft,visible=Boolean(values)&&d.journeyFormOpen!==false;panel.hidden=!visible;toggle.setAttribute('aria-expanded',String(visible));
      toggle.textContent=visible?'收起':values?'继续新建':'＋ 新建行程';
      if(!visible){panel.replaceChildren();return;}
      panel.innerHTML='<p>行程用来收集素材，之后可整理成手账。</p><label>行程名称<input data-cs-book-title maxlength="36" placeholder="例如：滇西慢行" value="'+esc(values.title)+'"></label><label>开始日期<input data-cs-book-start type="date" value="'+esc(values.startDate)+'"></label><label>目的地<input data-cs-book-places maxlength="180" placeholder="大理、沙溪、丽江" value="'+esc(values.destinations)+'"></label><div class="cs-journey-confirm"><small>多个地点可用顿号隔开</small><button type="button" data-cs-create-book>创建并选用</button></div><p class="cs-book-error" role="status"></p>';
      const name=panel.querySelector('[data-cs-book-title]'),start=panel.querySelector('[data-cs-book-start]'),places=panel.querySelector('[data-cs-book-places]'),feedback=panel.querySelector('.cs-book-error');
      if(c.journeys?.chooseCover){
        const cover=document.createElement('button'),theme=values.template||'lake';
        cover.type='button';cover.dataset.csCoverPicker=theme;
        cover.innerHTML='<canvas width="96" height="120" aria-hidden="true"></canvas><span>选择手账封面<small>'+esc(c.journeys.coverName(theme))+'</small></span><i aria-hidden="true">›</i>';
        panel.insertBefore(cover,panel.querySelector('.cs-journey-confirm'));
        const jacket=()=>({title:values.title||'我的旅行',startDate:values.startDate,place:values.destinations,template:values.template||'lake',pages:[]});
        window.XYBook.drawCover(cover.querySelector('canvas'),jacket(),120);
        cover.onclick=()=>{
          if(saving||importing||record||micPending)return;
          const scroll=form.querySelector('.cs-scroll').scrollTop;
          onClose();
          c.journeys.chooseCover(jacket(),key=>{
            const old=values.template;values.template=key;
            if(persist(true))return true;
            if(old)values.template=old;else delete values.template;
            c.toast('草稿未能保存，请重试');return false;
          },{returnTo:()=>{
            editor(c,lib,d);
            const original=document.querySelector('.cs-compose [data-cs-cover-picker]');
            if(original){original.closest('.cs-scroll').scrollTop=scroll;original.focus({preventScroll:true})}
          }});
        };
      }
      panel.oninput=()=>{values.title=name.value;values.startDate=start.value;values.destinations=places.value;feedback.textContent='';persist(true);refreshActions()};
      const create=()=>{
        const destinations=c.journeys?.places?.(places.value)||places.value.split(/[，,、；;\n]+/).map(s=>s.trim()).filter(Boolean);
        if(!name.value.trim()||!start.value||!destinations.length){feedback.textContent='请填好行程名称、开始日期和至少一个目的地。';(!name.value.trim()?name:!start.value?start:places).focus();return;}
        const book=c.journeys?.create({kind:'plan',title:name.value.trim(),startDate:start.value,destinations,template:values.template});
        if(!book){feedback.textContent='手账未能保存，填写的内容仍在草稿中。';return;}
        delete d.journeyDraft;chooseBook(book);journeyFields();c.toast('已新建行程手账');
      };
      panel.querySelector('[data-cs-create-book]').onclick=create;
      panel.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'&&!e.isComposing){e.preventDefault();create()}};
    }
    function localMedia(a,block) {
      let el;
      if(a.kind==='photo'){
        el=document.createElement('img');el.alt=a.name||'片刻照片';el.src=a.poster;
      }else{
        el=document.createElement(a.kind==='audio'?'audio':'video');
        el.controls=true;el.playsInline=true;el.preload='metadata';
        if(a.kind==='video' && a.poster)el.poster=a.poster;
        el.setAttribute('aria-label',a.kind==='audio'?'试听录音':'播放视频');
        c.fileURL(a.file).then(src=>{if(el.isConnected)el.src=src}).catch(()=>fail('这份素材暂时无法读取，可以重新选择。'));
      }
      block.append(el);
    }
    function renderProof(){
      if(!proof?.isConnected)return;
      proof.replaceChildren();
      d.attachments.forEach((a,i)=>{
        if(record?.key===a.file)return;
        const block=document.createElement('figure');block.className='cs-attachment';block.dataset.kind=a.kind;
        if(a.parts){const hint=document.createElement('p');hint.textContent='上次录音 · 已保留片段';block.append(hint)}
        else localMedia(a,block);
        const row=document.createElement('figcaption');
        const text=document.createElement('span');text.textContent=a.name||names[a.kind];
        const remove=document.createElement('button');remove.type='button';remove.dataset.csRemove='';remove.textContent='移除';remove.setAttribute('aria-label','移除'+text.textContent);
        remove.onclick=()=>{
          if(record||importing||saving)return;
          d.attachments.splice(i,1);
          if(!persist(true)){d.attachments.splice(i,0,a);fail('未能移除，请检查本机空间。');return}
          removeAttachment(c,a);renderProof();refreshActions();
        };
        row.append(text,remove);block.append(row);
        if(a.kind==='audio'&&!a.parts&&!a.keepAudio){
          const vBox=document.createElement('div');vBox.className='cs-voice-convert';
          const draftText=String(a.transcript||'').trim();
          vBox.innerHTML='<div class="cs-vc-head"><b>选择保存方式</b><small>可保留录音，或转为文字片刻存储</small></div>'+
            (draftText?'<p class="cs-vc-preview">'+esc(draftText)+'</p>':'')+
            '<div class="cs-vc-actions"><button type="button" class="cs-vc-keep" data-vc-keep>保留为录音</button><button type="button" class="cs-vc-text" data-vc-text>语音转文字（存为文字）</button></div>'+
            '<div class="cs-vc-editor" hidden><textarea rows="2" placeholder="点击下方听写，或直接核对/补充转写文字…" data-vc-input>'+esc(draftText)+'</textarea><div class="cs-vc-editor-bar"><button type="button" data-vc-dictate>语音听写</button><button type="button" class="cs-vc-apply" data-vc-apply>确认存为文字片刻</button></div><small class="cs-vc-note" role="status"></small></div>';
          const applyAsText=converted=>{
            const cleanText=String(converted||'').trim();
            if(!cleanText){const note=vBox.querySelector('[role=status]');if(note)note.textContent='请先听写或输入要保存的文字内容。';return}
            d.body=d.body.trim()?(d.body.trim()+'\n'+cleanText):cleanText;
            const bodyEl=form.elements.body;
            if(bodyEl){bodyEl.value=d.body;d.cursor=d.body.length;}
            d.attachments.splice(i,1);
            removeAttachment(c,a);
            persist(true);renderProof();refreshActions();
            status('已转为文字片刻 · 保存后以文字类型存储');
            c.toast?.('已转为文字片刻，可继续编辑并保存');
            bodyEl?.focus();
          };
          vBox.querySelector('[data-vc-keep]').onclick=()=>{
            a.keepAudio=true;persist(true);renderProof();status('已选择保留为录音片刻');
          };
          vBox.querySelector('[data-vc-text]').onclick=()=>{
            if(draftText){applyAsText(draftText);return}
            const ed=vBox.querySelector('.cs-vc-editor');
            if(ed){ed.hidden=false;ed.querySelector('[data-vc-input]')?.focus();}
          };
          const dictBtn=vBox.querySelector('[data-vc-dictate]');
          let dictRec=null;
          dictBtn.onclick=async()=>{
            const inp=vBox.querySelector('[data-vc-input]'),note=vBox.querySelector('[role=status]');
            if(dictRec){try{dictRec.stop()}catch{}dictRec=null;dictBtn.textContent='语音听写';return}
            const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
            if(SR){
              try{
                const sr=new SR();sr.lang='zh-CN';sr.continuous=false;sr.interimResults=true;dictRec=sr;
                dictBtn.textContent='停止听写';note.textContent='正在聆听，请直接说话…';
                sr.onresult=ev=>{
                  const txt=Array.from(ev.results).map(res=>res[0]?.transcript||'').join('');
                  if(txt)inp.value=txt;
                };
                sr.onerror=()=>{note.textContent='未识别到语音，可重试或直接输入文字。';dictRec=null;dictBtn.textContent='语音听写'};
                sr.onend=()=>{dictRec=null;dictBtn.textContent='语音听写';if(inp.value.trim())note.textContent='识别完成，核对后点「确认存为文字片刻」。'};
                sr.start();return;
              }catch{}
            }
            if(typeof Client!=='undefined'&&Client.speech){
              try{
                dictBtn.disabled=true;note.textContent='正在调用系统语音识别…';
                const res=await Client.speech('start',{lang:'zh-CN'});
                if(res?.text)inp.value=(inp.value.trim()?inp.value.trim()+' ':'')+res.text;
                note.textContent=res?.text?'识别完成，可核对后保存为文字片刻。':'未收到语音结果，可直接编辑文字。';
              }catch{note.textContent='当前设备不支持离线转写，请直接输入或粘贴文字。'}
              finally{dictBtn.disabled=false}
              return;
            }
            note.textContent='当前浏览器未开放实时语音识别，可直接在此核对输入文字。';
            inp?.focus();
          };
          vBox.querySelector('[data-vc-apply]').onclick=()=>{
            if(dictRec){try{dictRec.stop()}catch{}dictRec=null}
            applyAsText(vBox.querySelector('[data-vc-input]')?.value);
          };
          block.append(vBox);
        }
        proof.append(block);
      });
      syncToolBadges();
      mark();
    }
    function syncToolBadges(){
      if(!form?.isConnected)return;
      for(const kind of Object.keys(names)){
        const btn=form.querySelector('[data-cs-tool="'+kind+'"]');
        if(!btn)continue;
        const count=d.attachments.filter(a=>a.kind===kind).length;
        btn.dataset.hasItems=String(count>0);
        if(kind==='audio'&&(record||micPending))continue;
        const lbl=btn.querySelector('.cs-instrument-label');
        if(lbl)lbl.textContent=count>0?names[kind]+' · '+count:names[kind];
      }
    }
    function pick(kind,capture=false) {
      files.value='';files.accept={photo:'image/*',video:'video/*',audio:'audio/*'}[kind];
      if(capture)files.setAttribute('capture',kind==='audio'?'user':'environment');else files.removeAttribute('capture');
      files.multiple=!capture;files.dataset.kind=kind;files.click();
    }
    function displayPicker(next) {
      mode=next;picker.replaceChildren();audioPane=null;
      if(!record&&!micPending){
        const micKey=form.querySelector('[data-cs-tool=audio]');
        micKey.dataset.transport='idle';micKey.querySelector('.cs-instrument-label').textContent=names.audio;
      }
      form.querySelectorAll('[data-cs-tool]').forEach(b=>b.setAttribute('aria-expanded',String(b.dataset.csTool===next)));
      syncToolBadges();
      if(!next)return;
      if(next==='audio'){
        picker.innerHTML='<div class="cs-audio-pane"></div>';audioPane=picker.firstChild;updateAudio();
      }else{
        picker.innerHTML='<div class="cs-choices"><button type="button" data-cs-camera>'+icon(next)+(next==='photo'?'拍一张':'拍一段')+'</button><button type="button" data-cs-album>'+icon('draft')+'从相册选取</button></div>';
        picker.querySelector('[data-cs-camera]').onclick=()=>pick(next,true);
        picker.querySelector('[data-cs-album]').onclick=()=>pick(next);
      }
    }
    async function importFiles(){
      if(importing||saving||record||micPending||savedMoment)return;
      const chosen=Array.from(files.files||[]),kind=files.dataset.kind;if(!chosen.length)return;
      importing=true;importReady=new Promise(resolve=>{completeImport=resolve});refreshActions();fail('');
      let good=0;
      try {
        for(const f of chosen){
          if(f.type && !f.type.startsWith({photo:'image/',video:'video/',audio:'audio/'}[kind]))throw Error('格式');
          status('正在保存素材 '+(good+1)+' / '+chosen.length);
          const poster=kind==='audio'?'':await c.mediaPoster(f,kind);
          if(kind!=='audio'&&!poster)throw Error('无法生成预览');
          const key='pc-media-'+uid();await c.writeFile(key,f);
          const metadata=await mediaMetadata(f),a={kind,name:f.name,file:key,poster,mime:f.type,...metadata};d.attachments.push(a);
          if(!d.location&&metadata.location){d.location=locationRecord(metadata.location);renderLocation()}
          if(!persist(true)){d.attachments.pop();removeFile(c,key);throw Error('存储空间不足')}
          good++;
        }
      }catch(e){fail('已添加 '+good+' 份。其余文件未成功保存，请检查格式和本机空间。')}
      importing=false;displayPicker('');renderProof();refreshActions();persist();completeImport?.();completeImport=null;
    }
    const elapsed=r=>r.offset+(r.since?Math.max(0,Date.now()-r.since):0);
    const seconds=ms=>Math.floor(ms/60000).toString().padStart(2,'0')+':'+Math.floor(ms/1000%60).toString().padStart(2,'0');
    function updateAudio(){
      if(!audioPane?.isConnected)return;
      const key=form.querySelector('[data-cs-tool=audio]');
      key.dataset.transport=micPending?'pending':record?.engine.state||'idle';
      key.querySelector('.cs-instrument-label').textContent=micPending?'等候授权':record?(record.engine.state==='paused'?'已暂停':'录音中'):'录音';
      if(!record){
        const nextTake=d.attachments.some(a=>a.kind==='audio')?'续录一段':'开始录音';
        audioPane.innerHTML='<div class="cs-choices"><button type="button" data-cs-mic>'+icon('record')+(micPending?'等待麦克风…':nextTake)+'</button><button type="button" data-cs-import>'+icon('draft')+'导入录音</button></div>';
        audioPane.querySelector('[data-cs-mic]').disabled=micPending;
        audioPane.querySelector('[data-cs-import]').disabled=micPending;
        audioPane.querySelector('[data-cs-mic]').onclick=startRecording;audioPane.querySelector('[data-cs-import]').onclick=()=>pick('audio');return;
      }
      const r=record,paused=r.engine.state==='paused';
      audioPane.innerHTML='<div class="cs-rec-line" data-transport="'+(paused?'paused':'recording')+'"><b><i></i><time>'+seconds(elapsed(r))+'</time></b><button type="button" data-cs-pause>'+(paused?'继续':'暂停')+'</button><button type="button" data-cs-stop>完成录音</button></div>';
      if(r.ending){audioPane.querySelector('[data-cs-pause]').disabled=true;const end=audioPane.querySelector('[data-cs-stop]');end.disabled=true;end.textContent='正在保存';end.classList.add('ui-busy')}
      audioPane.querySelector('[data-cs-pause]').onclick=()=>{
        if(r.ending)return;
        try{
          if(r.engine.state==='recording'){r.offset=elapsed(r);r.since=0;r.engine.requestData();r.engine.pause()}
          else if(r.engine.state==='paused'){r.engine.resume();r.since=Date.now()}
          updateAudio();
        }catch{fail('录音状态已改变，请稍后重试。')}
      };
      audioPane.querySelector('[data-cs-stop]').onclick=finishRecording;
    }
    function snapshot(r){
      // Write each timeslice once. A committed part count survives a killed tab, even
      // before MediaRecorder can finalize the combined container.
      r.writes=r.writes.then(async()=>{
        while(r.saved<r.chunks.length){
          const i=r.saved,partKey=chunkKey(r.key,i);
          await c.writeFile(partKey,r.chunks[i]);
          const exists=d.attachments.includes(r.asset);
          if(!exists)d.attachments.push(r.asset);
          r.asset.parts=i+1;
          if(!persist(true)){
            if(!exists)d.attachments=d.attachments.filter(a=>a!==r.asset);
            r.asset.parts=i;removeFile(c,partKey);throw Error('storage');
          }
          r.saved=i+1;r.error=false;
        }
      }).catch(()=>{r.error=true;fail('未能保存录音，请在此页面重试。')});
      return r.writes;
    }
    async function startRecording(){
      if(record||micPending)return;
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){fail('当前环境无法直接录音。可用手机录音后在此导入。');return}
      const token=++permission;micPending=true;fail('');updateAudio();refreshActions();let stream;
      try{
        stream=await navigator.mediaDevices.getUserMedia({audio:true});
        if(token!==permission||!form.isConnected){stream.getTracks().forEach(t=>t.stop());return}
        const engine=new MediaRecorder(stream);
        const number=d.attachments.filter(a=>a.kind==='audio').length+1;
        const key='pc-media-'+uid(),asset={kind:'audio',file:key,name:(number===1?'现场录音':'续录 '+number)+' · '+time(new Date()),poster:'',mime:engine.mimeType,parts:0,transcript:''};
        const r=record={engine,stream,key,asset,chunks:[],writes:Promise.resolve(),error:false,saved:0,since:Date.now(),offset:0,ending:null,transcript:'',sr:null};
        const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
        if(SR){
          try{
            const sr=new SR();sr.lang='zh-CN';sr.continuous=true;sr.interimResults=true;
            sr.onresult=ev=>{r.transcript=Array.from(ev.results).map(res=>res[0]?.transcript||'').join('').trim();r.asset.transcript=r.transcript};
            sr.onerror=()=>{};
            sr.start();r.sr=sr;
          }catch{}
        }
        r.stopped=new Promise(resolve=>{engine.onstop=resolve});
        engine.ondataavailable=e=>{if(e.data.size){r.asset.mime=engine.mimeType||e.data.type;r.chunks.push(e.data);snapshot(r)}};
        engine.onerror=()=>{fail('麦克风录音中断，正在保留已录下的片段。');if(record===r)finishRecording()};
        engine.addEventListener('stop',()=>{if(record===r&&!r.ending)queueMicrotask(finishRecording)});
        engine.start(1000);
        timer=setInterval(()=>{const clock=audioPane?.querySelector('time');if(clock)clock.textContent=seconds(elapsed(r))},250);
      }catch{stream?.getTracks().forEach(t=>t.stop());record=null;fail('未取得麦克风，可重试或导入已有录音。')}
      finally{if(token===permission){micPending=false;refreshActions();updateAudio()}}
    }
    async function finishRecording(){
      const r=record;if(!r)return true;
      if(r.ending)return r.ending;
      r.ending=(async()=>{
        if(r.sr){try{r.sr.stop()}catch{}r.sr=null}
        if(r.transcript)r.asset.transcript=r.transcript.trim();
        if(r.engine.state!=='inactive'){try{r.engine.stop()}catch{}}
        await r.stopped;r.stream.getTracks().forEach(t=>t.stop());clearInterval(timer);
        await snapshot(r);
        if(r.error&&r.chunks.length){r.ending=null;return false}
        try{await finishTake(c,r.asset,r.chunks,()=>persist(true))}
        catch{r.ending=null;fail('录音片段已保留，未能生成试听。请清理本机空间后重试。');return false}
        record=null;
        if(!r.saved)fail('录音太短，请重新录制。');
        displayPicker('');renderProof();refreshActions();return true;
      })();
      updateAudio();refreshActions();status('正在保存录音…');
      try{return await r.ending}finally{updateAudio();refreshActions();if(!record)status(r.saved?'录音已保存到草稿':'仅自己可见');else if(!r.ending)status('录音片段已保留，可重试保存')}
    }
    function revealFocused(){
      requestAnimationFrame(()=>{const focused=document.activeElement,scroll=form?.querySelector('.cs-scroll');if(form?.isConnected&&scroll?.contains(focused))focused.scrollIntoView({block:'nearest',inline:'nearest'})});
    }
    function onHide(){if(record?.engine.state==='recording'){try{record.engine.requestData()}catch{}}if(draftContent(d))persist()}
    function onVisibility(){if(document.hidden)onHide()}
    function onClose(){
      if(currentEditor?.form===form)currentEditor=null;
      permission++;micPending=false;
      cancelLocation?.();cancelLocation=null;
      window.removeEventListener('pagehide',onHide);document.removeEventListener('visibilitychange',onVisibility);
      window.removeEventListener('resize',revealFocused);window.visualViewport?.removeEventListener('resize',revealFocused);
      if(record)finishRecording();
      if(savedMoment){const moment=savedMoment;savedMoment=null;c.onSaved?.(moment);}
    }
    c.openSheet('记录片刻',markup(),h=>{
      host=h;form=host.querySelector('form');proof=form.querySelector('.cs-proof');notice=form.querySelector('.cs-notice');progress=form.querySelector('.cs-status');files=form.querySelector('[data-cs-file]');picker=form.querySelector('.cs-picker');tripToggle=form.querySelector('[data-cs-trip-toggle]');tripPicker=form.querySelector('#csTripPicker');
      currentEditor={form,leave:beforeClose,granted:false};
      const datetime=form.querySelector('[data-cs-time]');
      const clock=form.querySelector('#csClock');
      function closeClock(){clock.hidden=true;clock.replaceChildren();datetime.setAttribute('aria-expanded','false');datetime.focus({preventScroll:true})}
      datetime.onclick=()=>{
        if(!clock.hidden){closeClock();return}
        const now=new Date(),saved=d.eventAt||d.created,initial=allowedTime(saved)?new Date(saved):now;
        let chosen=localMinute(initial).slice(0,10);
        const oldest=localMinute(now.getTime()-7*86400000).slice(0,10);
        const days=[];
        for(let i=0;i<=8;i++){
          const date=new Date(now);date.setDate(now.getDate()-i);
          const value=localMinute(date).slice(0,10);if(value<oldest)break;
          days.push('<button type="button" data-cs-day="'+value+'" aria-pressed="'+(value===chosen)+'"><small>'+(i===0?'今天':i===1?'昨天':new Intl.DateTimeFormat('zh-CN',{weekday:'short'}).format(date))+'</small>'+Number(value.slice(5,7))+'/'+Number(value.slice(8))+'</button>');
        }
        clock.innerHTML='<div class="cs-clock-head"><b>片刻时间</b><small>最近七天</small></div><div class="cs-days">'+days.join('')+'</div><div class="cs-clock-row"><label>时<input inputmode="numeric" type="text" maxlength="2" value="'+localMinute(initial).slice(11,13)+'" data-hour></label><span>:</span><label>分<input inputmode="numeric" type="text" maxlength="2" value="'+localMinute(initial).slice(14,16)+'" data-minute></label><button type="button" data-clock-apply>确定</button></div><p role="status"></p>';
        clock.hidden=false;datetime.setAttribute('aria-expanded','true');
        clock.onclick=e=>{
          const dayButton=e.target.closest('[data-cs-day]');
          if(dayButton){chosen=dayButton.dataset.csDay;clock.querySelectorAll('[data-cs-day]').forEach(b=>b.setAttribute('aria-pressed',String(b===dayButton)));clock.querySelector('p').textContent='';return}
          if(!e.target.closest('[data-clock-apply]'))return;
          const hh=clock.querySelector('[data-hour]').value,mm=clock.querySelector('[data-minute]').value;
          const stamp=new Date(chosen+'T'+hh.padStart(2,'0')+':'+mm.padStart(2,'0')).getTime();
          if(!/^\d{1,2}$/.test(hh)||!/^\d{1,2}$/.test(mm)||+hh>23||+mm>59||!allowedTime(stamp)){clock.querySelector('p').textContent='请选择最近七天内、截至现在的有效时间。';return}
          d.eventAt=stamp;persist(true);datetime.innerHTML=dateFace(stamp);fail('');closeClock();
        };
        clock.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();clock.querySelector('[data-clock-apply]').click()}};
      };
      form.addEventListener('focusin',revealFocused);window.addEventListener('resize',revealFocused);window.visualViewport?.addEventListener('resize',revealFocused);
      const body=form.elements.body;body.setSelectionRange(Math.min(d.cursor||0,body.value.length),Math.min(d.cursor||0,body.value.length));
      body.oninput=()=>{d.body=body.value;d.cursor=body.selectionStart;fail('');persist(true);refreshActions()};
      body.onselect=()=>{if(d.cursor!==body.selectionStart){d.cursor=body.selectionStart;if(content(d))persist()}};
      form.querySelector('[data-cs-location]').onclick=()=>openLocation();
      form.querySelector('[data-cs-locate]').onclick=()=>openLocation(true);
      form.querySelector('[data-cs-clear-location]').onclick=()=>{cancelLocation?.();cancelLocation=null;chooseLocation(null)};
      form.elements.placeDetail.oninput=()=>{d.placeDetail=form.elements.placeDetail.value;fail('');if(!persist(true))fail('具体位置暂未保存，请检查本机空间后重试。');renderLocation();refreshActions()};
      form.elements.placeDetail.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();form.elements.placeDetail.blur()}};
      renderLocation();
      const privateControl=form.querySelector('[data-cs-private]');
      privateControl.onchange=()=>{
        if(!privateControl.checked&&!linkedJourney(d.bookId)){privateControl.checked=true;d.visibility='private';fail('请先选择已关联的同行行程，再设为同行可见。','warning');return}
        d.visibility=privateControl.checked?'private':'members';fail('');persist(true);
        form.querySelector('[data-cs-privacy-note]').textContent=privateControl.checked?'仅自己可见，不会进入同行共享素材池。':'仅所选同行行程的成员可见。';
      };
      journeyOptions();journeyFields();
      tripToggle.onclick=()=>{
        tripPickerOpen=!tripPickerOpen;
        if(tripPickerOpen){d.journeyFormOpen=false;journeyFields();}
        window.RoamindTactile?.dialTick?.();
        journeyOptions();
        if(tripPickerOpen)tripPicker.scrollIntoView({block:'nearest'});
      };
      form.querySelector('[data-cs-new-book]').onclick=()=>{
        const fields=form.querySelector('#csBookFields');d.journeyFormOpen=fields.hidden;
        if(d.journeyFormOpen){tripPickerOpen=false;journeyOptions();d.journeyDraft??={title:'',startDate:localDate(),destinations:''};}
        journeyFields();persist();refreshActions();if(d.journeyFormOpen)fields.scrollIntoView({block:'nearest'});
      };
      files.onchange=importFiles;
      form.querySelector('[data-cs-drafts]').onclick=()=>leave(()=>{onClose();drafts(c,lib,d)});
      form.querySelector('[data-cs-later]').onclick=()=>leave(()=>{c.closeSheet();c.toast(draftContent(d)?'已保留草稿':'已收起')});
      form.querySelectorAll('[data-cs-tool]').forEach(b=>b.onclick=()=>{window.RoamindTactile?.dialTick?.();displayPicker(mode===b.dataset.csTool?'':b.dataset.csTool)});
      form.querySelectorAll('[data-cs-prompt]').forEach(btn=>btn.onclick=()=>{
        const snippet=btn.dataset.csPrompt||'';
        if(!snippet||savedMoment)return;
        const cur=body.value;
        const sep=cur&&!cur.endsWith('\n')?'\n':'';
        body.value=cur+sep+snippet;
        d.body=body.value;d.cursor=body.value.length;
        fail('');persist(true);refreshActions();
        window.RoamindTactile?.dialTick?.();
        body.focus();
        body.setSelectionRange(body.value.length,body.value.length);
      });
      form.onsubmit=e=>{
        e.preventDefault();if(savedMoment||!content(d)||saving||importing||micPending||record||d.attachments.some(a=>a.parts))return;
        if(d.journeyDraft&&d.journeyFormOpen!==false){fail('请先创建行程，或收起新建面板再保存片刻。');return;}
        const book=bookList(c).find(item=>item.id===d.bookId);
        if(d.bookId&&!book){fail('所选手账已不可用，请选择另一本或清空行程。');return;}
        if(d.visibility==='members'&&!linkedJourney(d.bookId)){fail('同行关联已改变，请重新选择同行行程，或勾选仅自己可见。');return;}
        if(d.eventAt&&!allowedTime(d.eventAt)){fail('所选时间已超出七天，请在左上角重新选择。');return;}
        saving=true;refreshActions();const first=d.attachments[0],stamp=d.eventAt||first?.capturedAt||d.created,date=new Date(stamp);
        const m={id:'m-'+d.id,createdAt:stamp,visibility:d.visibility==='members'?'members':'private',authorName:'我',type:first?.kind||'text',title:title(d).slice(0,46),body:d.body.trim(),trip:d.trip,...momentLocation(d),date:day(date)+' '+time(date),attachments:d.attachments.map(a=>({...a}))};
        const appendBook=book&&!c.journeys?.isPlanOnly?.(book);if(book){m.bookId=book.id;m.bookTitle=book.title;if(appendBook)d.pendingBook=book.id;lib.items[d.id]=d;}
        if(first){m.file=first.file;m.poster=first.poster;if(first.capturedAt)m.capturedAt=first.capturedAt;if(first.sourceModifiedAt)m.sourceModifiedAt=first.sourceModifiedAt}
        const at=c.store.moments.findIndex(x=>x.id===m.id),previous=c.store.moments[at];
        if(at<0)c.store.moments.unshift(m);else c.store.moments[at]=m;
        if(!book){delete lib.items[d.id];lib.active='';}
        const saved=c.save()!==false;
        if(!saved||(appendBook&&!c.journeys.addMoment(book.id,m))){
          if(at<0)c.store.moments.shift();else c.store.moments[at]=previous;
          delete d.pendingBook;lib.items[d.id]=d;lib.active=d.id;if(saved)c.save();
          saving=false;refreshActions();fail(saved?'未能写入所选手账，片刻仍在草稿中。':'本机未能保存，草稿仍在这里。');return;
        }
        if(book){delete lib.items[d.id];lib.active='';c.save();}
        savedMoment=m;announceSaved(m);allowClose=true;saving=false;form.dataset.saved='true';form.setAttribute('aria-busy','false');
        for(const control of form.querySelectorAll('input,select,button'))control.disabled=true;
        form.querySelector('[data-cs-count]').textContent=hasDrafts()?' · '+hasDrafts():'';
        body.readOnly=true;fail('');status(m.visibility==='members'?'片刻已保存，同一行程的成员可见':'片刻已保存，仅自己可见');
        const filter=window.PlacePicker?.current('memory');
        if(filter&&!PlacePicker.matchesMoment(m))fail('已保存。当前回忆只看「'+filter.name+'」，这条片刻'+(m.place?'记录在「'+m.place+'」':'未填写地点')+'，可点下方直接查看。','info');
        const next=form.querySelector('[data-cs-later]'),view=form.querySelector('[data-cs-publish]');
        next.disabled=false;next.textContent='继续记录';next.onclick=()=>{onClose();open({...c,trip:d.trip,bookId:d.bookId},'new')};
        view.disabled=false;view.type='button';view.textContent='查看片刻';view.onclick=()=>{onClose();c.openMoment(m.id)};
      };
      renderProof();refreshActions();const count=form.querySelector('[data-cs-count]');count.textContent=hasDrafts()?' · '+hasDrafts():'';
      status(draftContent(d)?'已恢复草稿':'仅自己可见');
      const incomplete=d.attachments.filter(a=>a.parts);
      if(incomplete.length){
        importing=true;importReady=new Promise(resolve=>{completeImport=resolve});refreshActions();
        (async()=>{
          try{for(const a of incomplete)await finishTake(c,a,null,()=>persist());status('已从上次中断处恢复录音')}
          catch{fail('部分录音暂时无法恢复。可重新打开重试，或移除该份素材。')}
          finally{importing=false;renderProof();refreshActions();completeImport?.();completeImport=null}
        })();
      }
      window.addEventListener('pagehide',onHide);document.addEventListener('visibilitychange',onVisibility);
    },{kind:'capture',beforeClose,onClose});
    mark();
  }
  function drafts(c,lib,returnTo){
    c.openSheet('草稿箱','<section class="cs-library"><div class="cs-lib-top"><p>保存在此设备</p><button type="button" data-cs-new>＋ 新建片刻</button></div><div class="cs-list"></div><div class="cs-delete-note" role="status"></div></section>',h=>{
      const list=h.querySelector('.cs-list'),msg=h.querySelector('.cs-delete-note');
      const render=()=>{
        const items=Object.values(lib.items).sort((a,b)=>b.modified-a.modified);
        list.innerHTML=items.length?items.map(d=>'<article><button type="button" data-cs-resume="'+esc(d.id)+'">'+(d.attachments[0]?.poster?'<img alt="" src="'+esc(d.attachments[0].poster)+'">':'<span class="cs-draft-mark">'+icon(d.attachments[0]?.kind||'draft')+'</span>')+'<span><b>'+esc(title(d))+'</b><small>'+day(new Date(d.modified))+' '+time(new Date(d.modified))+(d.attachments.length?' · '+d.attachments.length+' 份素材':'')+'</small></span></button><button type="button" data-cs-remove-draft="'+esc(d.id)+'" aria-label="删除草稿 '+esc(title(d))+'">'+icon('trash')+'</button></article>').join(''):'<p class="cs-empty">暂时没有草稿</p>';
      };
      h.querySelector('[data-cs-new]').onclick=()=>open(c,'new');
      list.onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.dataset.csResume){open(c,b.dataset.csResume);return}
        const id=b.dataset.csRemoveDraft,d=lib.items[id];if(!d)return;
        msg.innerHTML='<span>删除「'+esc(title(d).slice(0,14))+'」的本机草稿？</span><button type="button" data-cs-cancel>保留</button><button type="button" data-cs-confirm>删除</button>';msg.scrollIntoView({block:'nearest'});
        msg.querySelector('[data-cs-cancel]').onclick=()=>msg.replaceChildren();
        msg.querySelector('[data-cs-confirm]').onclick=()=>{
          const previous=lib.active;delete lib.items[id];if(lib.active===id)lib.active='';
          if(c.save()===false){lib.items[id]=d;lib.active=previous;msg.textContent='本机未能保存，请稍后再试。';return}
          d.attachments.forEach(a=>removeAttachment(c,a));msg.replaceChildren();render();
        };
      };render();
    },{kind:'capture-library',back:()=>open(c,lib.items[returnTo.id]?returnTo.id:'new')});
    c.markScreen?.('P04','草稿箱');
  }
  function mountExtras(host,m,{fileURL}){
    if(!m.attachments?.length)return;
    const article=host.querySelector('article')||host;
    for(const a of m.attachments.slice(1)){
      const frame=document.createElement('figure');frame.className='cs-extra';
      const el=document.createElement(a.kind==='photo'?'img':a.kind);
      if(a.kind==='photo'){el.src=a.poster;el.alt=a.name||'片刻照片'}
      else {el.controls=true;el.preload='metadata';el.playsInline=true;if(a.poster)el.poster=a.poster;fileURL(a.file).then(url=>{if(el.isConnected)el.src=url}).catch(()=>{caption.textContent='本机素材暂时无法读取'})}
      const caption=document.createElement('figcaption');caption.textContent=a.name;
      frame.append(el,caption);article.append(frame);
    }
  }
  async function saveQuick(c,file,kind,metadata={}){
    if(!file?.size)throw Error('没有采集到内容，请重试。');
    const poster=kind==='audio'?'':await c.mediaPoster(file,kind);
    if(kind!=='audio'&&!poster)throw Error('照片暂时无法读取，请重试。');
    const key='pc-media-'+uid(),source=await mediaMetadata(file);
    const stamp=source.capturedAt||metadata.capturedAt||Date.now(),date=new Date(stamp);
    const attachment={kind,file:key,name:kind==='audio'?'此刻的声音':'此刻的照片',poster,mime:file.type,...metadata,...source};
    const book=bookList(c).find(item=>item.id===c.bookId);
    const record={id:'m-'+uid(),createdAt:stamp,capturedAt:stamp,visibility:'private',authorName:'我',type:kind,title:attachment.name,body:'',trip:book?.trip||book?.id||c.trip&&c.trip!=='all'&&c.trip||'',date:day(date)+' '+time(date),file:key,poster,attachments:[attachment],...momentLocation({location:attachment.location})};
    if(book){record.bookId=book.id;record.bookTitle=book.title}
    if(source.sourceModifiedAt)record.sourceModifiedAt=source.sourceModifiedAt;
    await c.writeFile(key,file);
    c.store.moments.unshift(record);
    const persisted=c.save()!==false,appendBook=book&&!c.journeys?.isPlanOnly?.(book);
    if(!persisted||appendBook&&!c.journeys.addMoment(book.id,record)){
      const index=c.store.moments.findIndex(item=>item.id===record.id);if(index>=0)c.store.moments.splice(index,1);
      if(persisted)c.save();removeFile(c,key);throw Error('片刻未能保存，请检查本机空间后重试。');
    }
    announceSaved(record);c.onSaved?.(record);
    c.toast((kind==='audio'?'声音':'照片')+'已保存'+(book?'，已归入「'+book.title+'」':'，稍后可归入行程')+' · 仅自己可见',undefined,'success');
    return record;
  }
  function bindQuickCapture(button,{context,openComposer}){
    if(!button||button.dataset.quickCapture)return;
    button.dataset.quickCapture='true';
    button.setAttribute('aria-description','单击记录片刻；双击拍照；长按录制最多十秒，松手保存。');
    button.title='单击记录 · 双击拍照 · 长按录音';
    let tapTimer=null,holdTimer=null,held=null,session=null,suppressClick=0,cameraInput=null,statusTimer=null;
    function feedback(text){
      let node=document.getElementById('quickCaptureStatus');
      if(!node){node=document.createElement('div');node.id='quickCaptureStatus';node.setAttribute('role','status');node.setAttribute('aria-live','polite');document.body.append(node)}
      clearTimeout(statusTimer);node.textContent=text;node.hidden=!text;
      if(text&&!session)statusTimer=setTimeout(()=>{node.hidden=true},1800);
    }
    function cancelTimers(){clearTimeout(tapTimer);tapTimer=null;clearTimeout(holdTimer);holdTimer=null}
    async function beginRecording(){
      if(!held||session)return;
      const c=context();if(!c){held.long=true;return}
      held.long=true;suppressClick=Date.now()+700;
      if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){feedback('此环境暂不支持录音，可打开片刻导入录音。');return}
      const r={c,cancelled:false,released:false,chunks:[],engine:null,stream:null,startedAt:0,limit:null,ticker:null,save:true};
      session=r;button.dataset.recording='true';feedback('等待麦克风授权 · 松开取消');
      try{
        const stream=await navigator.mediaDevices.getUserMedia({audio:true});
        if(r.cancelled||r.released||session!==r){stream.getTracks().forEach(track=>track.stop());return}
        r.stream=stream;r.engine=new MediaRecorder(stream);r.startedAt=Date.now();
        r.engine.ondataavailable=e=>{if(e.data?.size)r.chunks.push(e.data)};
        r.engine.onerror=()=>{r.save=false;finishRecordingQuick(false);feedback('录音中断，没有生成空片刻。')};
        r.engine.onstop=async()=>{
          clearTimeout(r.limit);clearInterval(r.ticker);stream.getTracks().forEach(track=>track.stop());
          if(session===r)session=null;delete button.dataset.recording;
          if(!r.save||r.cancelled){feedback('已取消录音');return}
          const duration=Math.min(10000,Math.max(0,(r.stoppedAt||Date.now())-r.startedAt));
          const blob=new Blob(r.chunks,{type:r.engine.mimeType||r.chunks[0]?.type||'audio/webm'});
          if(!blob.size||duration<150){feedback('录音太短，没有生成片刻');return}
          feedback('正在保存声音…');
          try{await saveQuick(c,blob,'audio',{capturedAt:r.startedAt,captureStartedAt:r.startedAt,capturedAtSource:'microphone',durationMs:duration});feedback('声音已收好')}
          catch(error){feedback(error.message||'声音未能保存，请重试。')}
        };
        r.engine.start(250);feedback('录音 0 / 10 秒 · 松手保存，上滑取消');
        r.ticker=setInterval(()=>{if(session===r)feedback('录音 '+Math.min(10,Math.floor((Date.now()-r.startedAt)/1000))+' / 10 秒 · 松手保存，上滑取消')},250);
        r.limit=setTimeout(()=>{finishRecordingQuick(true);suppressClick=Date.now()+700},10000);
      }catch(error){
        r.stream?.getTracks().forEach(track=>track.stop());
        if(session===r)session=null;delete button.dataset.recording;
        if(!r.cancelled&&!r.released)feedback(error.name==='NotAllowedError'?'麦克风未获授权，没有生成片刻。':'无法开始录音，没有生成片刻。');
      }
    }
    function finishRecordingQuick(save){
      const r=session;if(!r)return;
      r.released=true;r.save=save;r.cancelled=!save;r.stoppedAt=Date.now();
      clearTimeout(r.limit);clearInterval(r.ticker);
      if(r.engine&&r.engine.state!=='inactive')r.engine.stop();
      else if(!r.engine){session=null;delete button.dataset.recording;feedback('已取消录音');}
    }
    function openCamera(){
      const c=context();if(!c)return;
      if(cameraInput){cameraInput.remove();cameraInput=null}
      const input=document.createElement('input'),captureStartedAt=Date.now();
      input.type='file';input.accept='image/*';input.setAttribute('capture','environment');input.hidden=true;input.dataset.quickCamera='';
      cameraInput=input;document.body.append(input);
      const cleanup=()=>{input.remove();if(cameraInput===input)cameraInput=null};
      input.addEventListener('cancel',cleanup,{once:true});
      input.onchange=async()=>{
        const file=input.files?.[0];cleanup();if(!file?.size)return;
        if(file.type&&!file.type.startsWith('image/')){feedback('请选择照片，没有生成片刻。');return}
        feedback('正在保存照片…');
        try{await saveQuick(c,file,'photo',{captureStartedAt,capturedAt:file.lastModified||captureStartedAt,capturedAtSource:'camera'});feedback('照片已收好')}
        catch(error){feedback(error.message||'照片未能保存，请重试。')}
      };
      input.click();
    }
    button.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||session)return;
      held={id:e.pointerId,x:e.clientX,y:e.clientY,long:false};
      clearTimeout(holdTimer);holdTimer=setTimeout(()=>{clearTimeout(tapTimer);tapTimer=null;beginRecording()},450);
      try{button.setPointerCapture(e.pointerId)}catch{}
    });
    button.addEventListener('pointermove',e=>{
      if(!held||e.pointerId!==held.id)return;
      if(Math.abs(e.clientX-held.x)>32||Math.abs(e.clientY-held.y)>32){
        clearTimeout(holdTimer);held.long=true;suppressClick=Date.now()+700;finishRecordingQuick(false);
      }
    });
    button.addEventListener('pointerup',e=>{
      if(!held||e.pointerId!==held.id)return;
      clearTimeout(holdTimer);if(held.long){suppressClick=Date.now()+700;finishRecordingQuick(true);e.preventDefault()}
      held=null;
    });
    const cancel=()=>{cancelTimers();if(held||session)suppressClick=Date.now()+700;held=null;finishRecordingQuick(false)};
    button.addEventListener('pointercancel',cancel);
    button.addEventListener('lostpointercapture',()=>{if(held)cancel()});
    button.addEventListener('contextmenu',e=>e.preventDefault());
    button.addEventListener('click',e=>{
      e.preventDefault();e.stopPropagation();
      if(Date.now()<suppressClick||session)return;
      if(e.detail===0){cancelTimers();openComposer();return}
      if(tapTimer){cancelTimers();openCamera();return}
      tapTimer=setTimeout(()=>{tapTimer=null;openComposer()},280);
    });
    button.addEventListener('dblclick',e=>{e.preventDefault();e.stopPropagation()});
    window.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()});
    window.addEventListener('pagehide',cancel);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
  }
  const leaveGuard={get active(){return !!currentEditor?.form.isConnected&&!currentEditor.granted},requestLeave(reason){const session=currentEditor;if(!session)return Promise.resolve(true);return Promise.resolve(session.leave(reason)).then(allowed=>{if(allowed!==false&&currentEditor===session)session.granted=true;return allowed})}};
  return {open,mountExtras,leaveGuard,bindQuickCapture};
})();

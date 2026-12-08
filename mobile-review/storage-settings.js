/* A portable local archive: UTF-8 signature, manifest size and CRC, manifest, then original media bytes. */
window.JournalStorage = (() => {
  const prefix = 'roamind.journal-studio.v1.';
  const syncKey = 'roamind.journal.autosync.v1';
  const recorderKey = 'roamind.recorder.v1';
  const signature = new TextEncoder().encode('ROAMIND-JOURNAL/1\n');
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  const chunk = 2 * 1024 * 1024;
  const headLength = signature.length + 8;
  const invalid = () => {throw Error('备份的记录或校验信息不完整，请重新选择原文件。')};
  const safeKey = key => typeof key === 'string' && /^[A-Za-z0-9_.:-]{1,240}$/.test(key) && !['__proto__','constructor','prototype'].includes(key);
  const imageData = src => !src || (typeof src === 'string' && /^data:image\/(?:jpeg|webp|png|gif|avif);base64,/i.test(src));
  const unique = (values,key) => new Set(values.map(item=>item[key])).size===values.length;
  const crcTable = Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++) n=n&1 ? 0xedb88320^(n>>>1) : n>>>1;
    return n>>>0;
  });
  function fold(crc,bytes){for(const b of bytes)crc=crcTable[(crc^b)&255]^(crc>>>8);return crc}
  const checksum = bytes => (fold(-1,bytes)^-1)>>>0;
  async function scan(blob){
    let crc=-1;
    for(let i=0;i<blob.size;i+=chunk)crc=fold(crc,new Uint8Array(await blob.slice(i,i+chunk).arrayBuffer()));
    return (crc^-1)>>>0;
  }
  async function sameFile(a,b){
    if(!a || a.size!==b.size || a.type!==b.type)return false;
    for(let i=0;i<a.size;i+=chunk){
      const [l,r]=await Promise.all([a,b].map(v=>v.slice(i,i+chunk).arrayBuffer().then(x=>new Uint8Array(x))));
      if(l.some((x,j)=>x!==r[j]))return false;
    }
    return true;
  }
  function stable(value){
    if(Array.isArray(value))return value.map(stable);
    if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));
    return value;
  }
  const canon = value=>JSON.stringify(stable(value));
  const clone = value=>JSON.parse(JSON.stringify(value));
  const record = value=>!!value&&typeof value==='object'&&!Array.isArray(value);
  function recorderData(value,strict=false){
    if(!record(value)||value.version!==1){if(strict)invalid();return null}
    const preference=p=>{
      if(p==null)return {};
      if(!record(p)){if(strict)invalid();return {}}
      const out={};
      for(const [key,values] of [['style',['classic','deck','cassette','reel']],['width',['auto','wide','narrow']]])if(p[key]!=null){
        if(values.includes(p[key]))out[key]=key==='style'?RoamindRecorderFace.style(p[key]):p[key];else if(strict)invalid();
      }
      return out;
    };
    const out={version:1,global:preference(value.global),books:{},moments:{}};
    for(const kind of ['books','moments']){
      if(value[kind]!=null&&!record(value[kind])){if(strict)invalid();continue}
      for(const [id,p] of Object.entries(value[kind]||{})){
        if(!safeKey(id)){if(strict)invalid();continue}
        const own=preference(p);if(Object.keys(own).length)out[kind][id]=own;
      }
    }
    return out;
  }
  function storedRecorder(){try{return recorderData(JSON.parse(localStorage.getItem(recorderKey)))}catch{return null}}
  function recorderSnapshot(books,moments){
    const saved=storedRecorder();if(!saved)return null;
    const bookIds=new Set(books.map(b=>b.id)),momentIds=new Set(moments.map(m=>m.id));
    return {...saved,books:Object.fromEntries(Object.entries(saved.books).filter(([id])=>bookIds.has(id))),moments:Object.fromEntries(Object.entries(saved.moments).filter(([id])=>momentIds.has(id)))};
  }
  function placement(value){
    if(!record(value))return false;
    return ['x','y','scale','rotation','baseWidth','baseHeight'].every(key=>value[key]==null||Number.isFinite(value[key]));
  }
  const sizeText = n=>n<1024? n+' B' : n<1048576? (n/1024).toFixed(1)+' KB' : (n/1048576).toFixed(1)+' MB';
  const request = r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  async function readBlob(key){
    const database=await db();
    return request(database.transaction('clips').objectStore('clips').get(key));
  }
  async function assetBlob(alias){
    const src=Object.hasOwn(mediaArt,alias)&&mediaArt[alias];
    if(typeof src!=='string')return null;
    const inline=/^data:(image|video|audio)\/[\w.+-]+(?:;|,)/i.test(src);
    const bundled=/^\/art\/[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(src);
    if(!inline&&!bundled)return null;
    const response=await fetch(src,{redirect:'error'});
    if(!response.ok)return null;
    const blob=await response.blob();
    return blob.size&&/^(?:image|video|audio)\/[\w.+-]+(?:;[\w =.,+"-]+)*$/i.test(blob.type)?blob:null;
  }
  function collect(){
    const books=JourneyBooks.list().map(clone),wanted=new Set();
    for(const b of books){
      for(const p of b.pages){if(p.momentId)wanted.add(p.momentId);if(p.audioMomentId)wanted.add(p.audioMomentId)}
      if(b.shareMomentId)wanted.add(b.shareMomentId);
    }
    const moments=store.moments.filter(m=>wanted.has(m.id)).map(clone);
    return {books,moments};
  }
  function refs(books,moments){
    const files=new Set(),assets=new Set();
    for(const m of moments){
      for(const a of [m,...(m.attachments||[])]){
        if(a.file)files.add(a.file);
        for(const k of ['cover','clip'])if(a[k])assets.add(a[k]);
      }
    }
    for(const b of books)for(const p of b.pages)if(p.visualFile)files.add(p.visualFile);
    return {files,assets};
  }
  async function archive(progress){
    const {books,moments}=collect(),{files,assets}=refs(books,moments);
    const recorder=recorderSnapshot(books,moments),manifest={books,moments,...(recorder?{recorder}:{}),created:new Date().toISOString(),files:[]},parts=[];
    for(const [kind,keys] of [['local',files],['asset',assets]])for(const key of keys){
      progress('整理媒体 '+(parts.length+1)+' / '+(files.size+assets.size));
      const blob=kind==='local'?await readBlob(key):await assetBlob(key);
      if(!(blob instanceof Blob))throw Error('一份关联媒体在本机缺失，备份未生成。');
      manifest.files.push({kind,key,type:blob.type,size:blob.size,crc:await scan(blob)});
      parts.push(blob);
    }
    const json=encoder.encode(JSON.stringify(manifest)),head=new Uint8Array(headLength);
    head.set(signature);const view=new DataView(head.buffer);
    view.setUint32(signature.length,json.length);view.setUint32(signature.length+4,checksum(json));
    return new Blob([head,json,...parts],{type:'application/octet-stream'});
  }
  function validate(m){
    if(!Array.isArray(m?.books)||!Array.isArray(m.moments)||!Array.isArray(m.files)||!unique(m.books,'id')||!unique(m.moments,'id'))invalid();
    if(m.recorder!=null)recorderData(m.recorder,true);
    const abc=['photo','video','audio','live','text'];
    for(const b of m.books){
      if(!safeKey(b.id)||typeof b.title!=='string'||!JourneyBooks.hasTemplate(b.template)||!Array.isArray(b.pages)||!unique(b.pages,'id'))invalid();
      if(b.itinerary!=null){try{ItineraryModel.validate(b.itinerary,b)}catch{invalid()}}
      for(const p of b.pages){
        if(!safeKey(p.id)||p.momentId&&!safeKey(p.momentId)||p.visualFile&&!safeKey(p.visualFile)||!['asset:field-slip','asset:field-sprig'].includes(p.scrap)&&!imageData(p.scrap))invalid();
        if(p.notes&&(!Array.isArray(p.notes)||!p.notes.every(n=>record(n)&&typeof n.text==='string'&&Number.isFinite(n.x)&&Number.isFinite(n.y))))invalid();
        if(p.stickers&&(!Array.isArray(p.stickers)||!p.stickers.every(n=>record(n)&&safeKey(n.type)&&Number.isFinite(n.x)&&Number.isFinite(n.y))))invalid();
        if(p.strokes&&(!Array.isArray(p.strokes)||!p.strokes.every(n=>record(n)&&Array.isArray(n.points)&&n.points.every(v=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite)))))invalid();
        if(p.materials!=null&&(!Array.isArray(p.materials)||p.materials.length>24||!p.materials.every(a=>placement(a)&&safeKey(a.id)&&typeof a.src==='string'&&!!a.src&&(['asset:field-slip','asset:field-sprig'].includes(a.src)||imageData(a.src))&&(a.name==null||typeof a.name==='string'))||!unique(p.materials,'id')))invalid();
        for(const key of ['mediaPlacement','scrapPlacement'])if(Object.hasOwn(p,key)&&!placement(p[key]))invalid();
        if(p.layout!=null&&(typeof p.layout!=='string'||!Object.hasOwn(JournalDesign.layouts,p.layout))||p.colorTheme!=null&&(typeof p.colorTheme!=='string'||!Object.hasOwn(JournalDesign.pageThemes,p.colorTheme))||p.studioVersion!=null&&(!Number.isSafeInteger(p.studioVersion)||p.studioVersion<1)||p.hideMedia!=null&&typeof p.hideMedia!=='boolean')invalid();
        for(const k of ['text','title','place','date'])if(p[k]!=null&&typeof p[k]!=='string')invalid();
      }
    }
    for(const v of m.moments){
      if(!safeKey(v.id)||!abc.includes(v.type)||typeof v.title!=='string'||v.attachments&&!Array.isArray(v.attachments))invalid();
      for(const a of [v,...(v.attachments||[])]){
        if(a!==v&&!abc.includes(a.kind)||!imageData(a.poster))invalid();
        for(const k of ['file','cover','clip'])if(a[k]&&!safeKey(a[k]))invalid();
      }
    }
    const {files,assets}=refs(m.books,m.moments),paths=new Set();
    for(const f of m.files){
      if(!safeKey(f.key)||!Number.isSafeInteger(f.size)||f.size<0||!Number.isInteger(f.crc)||f.crc<0||f.crc>0xffffffff||typeof f.type!=='string'||(f.type&&!/^(?:audio|image|video)\/[\w.+-]+(?:;[\w =.,+"-]+)*$|^application\/octet-stream$/i.test(f.type)))invalid();
      if(!(f.kind==='asset'?assets:f.kind==='local'?files:new Set()).has(f.key)||paths.has(f.kind+':'+f.key))invalid();
      paths.add(f.kind+':'+f.key);
    }
    if(paths.size!==files.size+assets.size)invalid();
  }
  async function unpack(file,progress){
    const head=new Uint8Array(await file.slice(0,headLength).arrayBuffer());
    if(head.length!==headLength||signature.some((v,i)=>v!==head[i]))throw Error('请选择游心导出的 .roamind 手账备份。');
    const view=new DataView(head.buffer),end=headLength+view.getUint32(signature.length);
    if(end>file.size||end-headLength>96*1024*1024)invalid();
    const data=new Uint8Array(await file.slice(headLength,end).arrayBuffer());
    if(checksum(data)!==view.getUint32(signature.length+4))invalid();
    const m=JSON.parse(decoder.decode(data));validate(m);
    let offset=end;
    for(const [i,f] of m.files.entries()){
      progress('核对原件 '+(i+1)+' / '+m.files.length);
      if(f.size>file.size-offset)invalid();
      f.blob=file.slice(offset,offset+f.size,f.type);offset+=f.size;
      if(await scan(f.blob)!==f.crc)invalid();
    }
    if(offset!==file.size)invalid();
    return m;
  }
  function equivalent(a,b){
    const {id:_a,...left}=a,{id:_b,...right}=b;
    return canon(left)===canon(right);
  }
  function chooseRecord(row,existing,kind){
    if(!existing.has(row.id))return {id:row.id,add:true};
    if(equivalent(existing.get(row.id),row))return {id:row.id,add:false};
    const hash=checksum(encoder.encode(canon(row))).toString(16),base='restored-'+kind+'-'+hash;
    let id=base,seq=1;
    while(existing.has(id)){
      if(equivalent(existing.get(id),row))return {id,add:false};
      id=base+'-'+ ++seq;
    }
    return {id,add:true,copy:true};
  }
  async function asData(blob){
    return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(blob)});
  }
  function currentData(){
    const raw=localStorage.getItem(localKey);
    return raw?JSON.parse(raw):clone(store);
  }
  async function plan(m){
    const base=currentData(),bookList=new Map(JourneyBooks.list().map(b=>[b.id,b]));
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(key?.startsWith(prefix)){const b=JSON.parse(localStorage.getItem(key));bookList.set(b.id,b)}
    }
    const moments=new Map(base.moments.map(v=>[v.id,v])),pending=new Map(),renameFiles=new Map(),replacements=new Map();
    for(const f of m.files){
      if(f.kind==='asset'&&await sameFile(await assetBlob(f.key),f.blob))continue;
      const baseKey='restored-media-'+f.crc.toString(16)+'-'+f.size;
      let key=f.kind==='local'?f.key:baseKey,seq=0;
      for(;;){
        const found=pending.get(key)||await readBlob(key);
        if(!found){pending.set(key,f.blob);break}
        if(await sameFile(found,f.blob))break;
        key=seq++ ? baseKey+'-'+seq : baseKey;
      }
      if(f.kind==='local')renameFiles.set(f.key,key);
      else replacements.set(f.key,{key,blob:f.blob});
    }
    const newMoments=[],newBooks=[],renameMoments=new Map(),renameBooks=new Map();
    for(const original of m.moments){
      const value=clone(original);
      for(const a of [value,...(value.attachments||[])]){
        if(a.file)a.file=renameFiles.get(a.file);
        const cover=replacements.get(a.cover),clip=replacements.get(a.clip);
        if(cover&&!a.poster)a.poster=await asData(cover.blob);
        if(cover)delete a.cover;
        if(clip){if(!a.file)a.file=clip.key;delete a.clip}
      }
      const next=chooseRecord(value,moments,'m');renameMoments.set(value.id,next.id);
      if(next.add){value.id=next.id;moments.set(value.id,value);newMoments.push(value)}
    }
    let copies=0;
    for(const original of m.books){
      const value=clone(original);
      for(const p of value.pages){
        if(renameMoments.has(p.momentId))p.momentId=renameMoments.get(p.momentId);
        if(renameMoments.has(p.audioMomentId))p.audioMomentId=renameMoments.get(p.audioMomentId);
        if(p.visualFile)p.visualFile=renameFiles.get(p.visualFile);
      }
      if(renameMoments.has(value.shareMomentId))value.shareMomentId=renameMoments.get(value.shareMomentId);
      const next=chooseRecord(value,bookList,'b');
      renameBooks.set(original.id,next.id);
      if(next.add){value.id=next.id;bookList.set(value.id,value);newBooks.push(value);if(next.copy)copies++}
    }
    let recorder=null;
    if(m.recorder!=null){
      const incoming=recorderData(m.recorder,true),remap=(table,names)=>Object.fromEntries(Object.entries(table).filter(([id])=>names.has(id)).map(([id,value])=>[names.get(id),value]));
      recorder={...incoming,books:remap(incoming.books,renameBooks),moments:remap(incoming.moments,renameMoments)};
    }
    return {base,pending,newMoments,newBooks,recorder,copies,skipped:m.books.length-newBooks.length};
  }
  async function commit(m){
    const task=async()=>{
      const p=await plan(m);
      if(!p.newBooks.length&&!p.newMoments.length&&!p.pending.size&&!p.recorder)return p;
      const written=[];
      let merged,previousData,nextData,previousRecorder,nextRecorder;
      function publish(){
        previousData=localStorage.getItem(localKey);
        merged=previousData?JSON.parse(previousData):clone(store);
        for(const v of p.newMoments){
          if(merged.moments.some(m=>m.id===v.id))throw Error('本机片刻刚有更新，请再点一次恢复。');
        }
        merged.moments.push(...p.newMoments);
        for(const b of p.newBooks){
          if(localStorage.getItem(prefix+b.id)!==null)throw Error('书架刚有更新，请再点一次恢复。');
          const raw=JSON.stringify(b);localStorage.setItem(prefix+b.id,raw);written.push([prefix+b.id,raw]);
        }
        if(p.newMoments.length){
          const raw=JSON.stringify(merged);localStorage.setItem(localKey,raw);nextData=raw;
        }
        if(p.recorder){
          previousRecorder=localStorage.getItem(recorderKey);
          const current=storedRecorder(),incoming=p.recorder;
          const combined={version:1,global:{...incoming.global,...current?.global},books:{...incoming.books,...current?.books},moments:{...incoming.moments,...current?.moments}};
          if(canon(combined)!==canon(current)){const raw=JSON.stringify(combined);localStorage.setItem(recorderKey,raw);nextRecorder=raw;}
        }
      }
      try{
        if(p.pending.size){
          const database=await db();
          await new Promise((resolve,reject)=>{
            const tx=database.transaction('clips','readwrite'),clips=tx.objectStore('clips');
            let remaining=p.pending.size,writeError=null;
            for(const [key,blob] of p.pending){
              const entry=clips.add(blob,key);
              entry.onsuccess=()=>{
                if(--remaining!==0)return;
                try{publish()}catch(err){writeError=err;tx.abort()}
              };
            }
            tx.oncomplete=resolve;tx.onabort=()=>reject(writeError||tx.error||Error('媒体写入失败'));
          });
        }else publish();
      }catch(err){
        for(const [key,raw] of written)if(localStorage.getItem(key)===raw)localStorage.removeItem(key);
        if(nextData!==undefined&&localStorage.getItem(localKey)===nextData){
          if(previousData===null)localStorage.removeItem(localKey);else localStorage.setItem(localKey,previousData);
        }
        if(nextRecorder!==undefined&&localStorage.getItem(recorderKey)===nextRecorder){
          if(previousRecorder===null)localStorage.removeItem(recorderKey);else localStorage.setItem(recorderKey,previousRecorder);
        }
        throw err;
      }
      store.moments=merged.moments;
      for(const [key,newValue] of written)window.dispatchEvent(new StorageEvent('storage',{key,newValue}));
      if(nextRecorder!==undefined){window.dispatchEvent(new StorageEvent('storage',{key:recorderKey,newValue:nextRecorder}));window.dispatchEvent(new CustomEvent('roamind:recorderchange',{detail:{scope:'restore'}}));}
      return p;
    };
    return navigator.locks?.request?navigator.locks.request('roamind-journal-restore',task):task();
  }
  const dialogs={};
  let activeJob=null,preview=null;
  function close(){if(dialogs.root?.open)dialogs.root.close()}
  function status(text){dialogs.status.textContent=text}
  function startJob(){
    if(activeJob)return null;
    const job={};activeJob=job;
    for(const b of dialogs.root.querySelectorAll('[data-js-busy]'))b.disabled=true;
    return job;
  }
  function finishJob(job){
    if(activeJob!==job)return;
    activeJob=null;
    for(const b of dialogs.root.querySelectorAll('[data-js-busy]'))b.disabled=false;
  }
  function showError(error){
    const known=error?.message||'';
    status(error?.name==='QuotaExceededError'?'本机空间不足。现有手账已保留。':/[\u4e00-\u9fff]/.test(known)?known:'未能完成本次操作，请检查备份文件或本机存储空间。');
  }
  async function refreshSize(){
    const {books,moments}=collect();let n=0;
    for(let i=0;i<localStorage.length;i++)if(localStorage.key(i)?.startsWith(prefix))n++;
    dialogs.count.textContent=books.length+' 册';dialogs.count.title=n+' 册含本机保存的修改';
    const {files}=refs(books,moments);let bytes=encoder.encode(JSON.stringify({books,moments})).length,missing=0;
    try{
      for(const k of files){const b=await readBlob(k);if(b)bytes+=b.size;else missing++}
      dialogs.size.textContent=sizeText(bytes)+(missing?' · 原件缺失':'');
    }catch{dialogs.size.textContent='暂时无法读取'}
  }
  const artIcon = (kind) => {
    const paths={close:'<path d="m6 6 12 12M18 6 6 18"/>',export:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4"/>',import:'<path d="M12 3v13m-5-5 5 5 5-5M4 17v3h16v-3"/>',books:'<path d="M4 4h6v16H4zM10 6h5v14h-5zm6 0 3-1 3 14-3 1zM6 8h2"/>',cloud:'<path d="M7 17h10a4 4 0 0 0 .3-8 6 6 0 0 0-11.4 1A3.6 3.6 0 0 0 7 17Z"/>'};
    return '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">'+paths[kind]+'</svg>';
  };
  function init(){
    const d=document.createElement('dialog');d.id='journalSettings';d.className='js-storage';d.setAttribute('aria-labelledby','jsStorageTitle');
    d.innerHTML='<header><div><small>我的游心</small><h2 id="jsStorageTitle">手账与存储</h2></div><button data-js-close aria-label="关闭设置">'+artIcon('close')+'</button></header><div class="js-body"><section class="js-device"><div class="js-plate">'+artIcon('books')+'</div><div><h3>本机手账</h3><p><strong data-js-count></strong><i>·</i><span data-js-size>正在读取…</span></p></div></section><p class="js-caption">书页与关联原件存放在这台设备。容量含手账文字和私人媒体，内置素材随应用提供。</p><section class="js-backing"><h3>离线备份</h3><p>将书页、手绘和所用的照片、录音、视频一并保存到文件。</p><button data-js-busy data-js-export><span>'+artIcon('export')+'导出本机备份</span><b aria-hidden="true">›</b></button><button data-js-busy data-js-import><span>'+artIcon('import')+'从文件恢复</span><b aria-hidden="true">›</b></button><input type="file" accept=".roamind,application/octet-stream" data-js-file hidden><div class="js-restore" data-js-preview hidden><h4>恢复预览</h4><p data-js-details></p><ul data-js-titles></ul><div><button data-js-busy data-js-cancel>取消</button><button data-js-busy data-js-confirm>确认恢复</button></div></div><p role="status" aria-live="polite" data-js-status></p></section><section class="js-cloud"><div class="js-cloud-title">'+artIcon('cloud')+'<h3>云端空间</h3><small>尚未开通</small></div><div class="js-syncrow"><div><b id="jsSyncLabel">自动同步</b><p id="jsSyncDesc"></p></div><button type="button" role="switch" aria-labelledby="jsSyncLabel" aria-describedby="jsSyncDesc" data-js-sync><i></i></button></div><p class="js-quota">审稿方案 · 每个账号计划免费提供 1 GB。云端服务等待连接。</p></section><footer><button data-js-review>评当前画面</button><button data-js-settings-review>评设置页</button></footer></div>';
    document.body.append(d);
    Object.assign(dialogs,{root:d,count:d.querySelector('[data-js-count]'),size:d.querySelector('[data-js-size]'),status:d.querySelector('[data-js-status]'),preview:d.querySelector('[data-js-preview]')});
    d.querySelector('[data-js-close]').onclick=close;
    d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}});
    d.querySelector('[data-js-review]').onclick=()=>{close();requestAnimationFrame(()=>inspectScreen())};
    d.querySelector('[data-js-settings-review]').onclick=()=>{close();requestAnimationFrame(()=>showOpinion({key:'journal-storage-settings',screen:'K01',title:'手账与存储',area:'设置',trip:'全部',filter:'本机存储',subject:'手账与存储'}))};
    const pref=d.querySelector('[data-js-sync]');
    function sync(){
      let on=false;try{on=localStorage.getItem(syncKey)==='on'}catch{}
      pref.setAttribute('aria-checked',String(on));
      d.querySelector('#jsSyncDesc').textContent=on?'已记住偏好，等待服务接入。当前未上传。':'已关闭，手账保存在本机。';
    }
    pref.onclick=()=>{try{localStorage.setItem(syncKey,pref.getAttribute('aria-checked')==='true'?'off':'on');sync()}catch{status('浏览器未允许保存此偏好。')}};
    dialogs.sync=sync;
    d.querySelector('[data-js-export]').onclick=async()=>{
      const job=startJob();if(!job)return;
      try{
        const a=document.createElement('a'),result=await archive(status),url=URL.createObjectURL(result);
        a.href=url;a.download='游心手账-'+new Date().toISOString().slice(0,10)+'.roamind';d.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);status('备份已生成 · '+sizeText(result.size)+'。请保存到文件。');
      }catch(e){showError(e)}finally{finishJob(job)}
    };
    const input=d.querySelector('[data-js-file]');
    d.querySelector('[data-js-import]').onclick=()=>input.click();
    const clear=()=>{preview=null;dialogs.preview.hidden=true;input.value=''};
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      const job=startJob();if(!job)return;clear();
      try{
        const m=await unpack(file,status),p=await plan(m);preview=m;
        const summary=p.newBooks.length+' 册可恢复，'+p.skipped+' 册内容相同'+(p.copies?'。其中 '+p.copies+' 册在本机有其他版本，将保留两份':'')+'。';
        d.querySelector('[data-js-details]').textContent=summary;
        d.querySelector('[data-js-titles]').replaceChildren(...m.books.map(b=>{const item=document.createElement('li');item.textContent=b.title+' · '+b.pages.length+' 页';return item}));
        dialogs.preview.hidden=false;status('文件校验通过 · '+m.files.length+' 份原件');
      }catch(e){showError(e)}finally{finishJob(job);if(preview)d.querySelector('[data-js-confirm]').focus()}
    };
    d.querySelector('[data-js-cancel]').onclick=()=>{clear();status('已取消恢复')};
    d.querySelector('[data-js-confirm]').onclick=async()=>{
      if(!preview)return;const job=startJob();if(!job)return;
      try{
        status('正在保存至本机…');const p=await commit(preview);clear();await refreshSize();
        status('已恢复 '+p.newBooks.length+' 册，跳过 '+p.skipped+' 册相同内容。');if(typeof content==='function')content();
      }catch(e){showError(e)}finally{finishJob(job)}
    };
    d.addEventListener('close',()=>{if(!activeJob){clear();status('')}});
  }
  function settings(){
    if(!dialogs.root)init();if(dialogs.root.open)return;
    dialogs.sync();dialogs.root.showModal();
    refreshSize().catch(()=>{dialogs.size.textContent='暂时无法读取'});
    dialogs.root.querySelector('[data-js-close]').focus({preventScroll:true});
  }
  window.addEventListener('roamind:recorderchange',()=>{if(typeof Client!=='undefined')Client.changed?.();});
  return {settings,close,isOpen:()=>!!dialogs.root?.open};
})();

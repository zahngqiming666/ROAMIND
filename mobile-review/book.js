/* A book keeps its own page order, annotations and cover independently of its source moments. */
window.XYBook = (() => {
  const prefix = 'roamind.journal-studio.v1.';
  const actionReceiptPrefix='roamind.youyou.receipt.v1.',actionTransaction='roamind.youyou.book-transaction.v1';
  let actionRecoveryBlocked=false;
  const actionError=(code,message)=>Object.assign(new Error(message),{code});
  const actionId=value=>typeof value==='string'&&/^[\w-]{1,160}$/.test(value)&&!['__proto__','constructor','prototype','deleted'].includes(value);
  const actionStorageKey=key=>key===prefix+'deleted'||typeof key==='string'&&(key.startsWith(prefix)&&actionId(key.slice(prefix.length))||key.startsWith(actionReceiptPrefix)&&/^[a-f0-9]{64}$/.test(key.slice(actionReceiptPrefix.length)));
  // Recover before either deleted IDs or books are read. A journal entry and
  // its adoption receipt have the same commit point: removal of this journal.
  try{
    const raw=localStorage.getItem(actionTransaction);
    if(raw!==null){
      const pending=JSON.parse(raw);
      if(pending?.version!==1||!Array.isArray(pending.before)||!pending.before.length||pending.before.length>3||new Set(pending.before.map(v=>v?.key)).size!==pending.before.length||pending.before.some(v=>!v||!actionStorageKey(v.key)||v.value!==null&&typeof v.value!=='string'))throw Error('Invalid action transaction');
      for(const item of pending.before){if(item.value===null)localStorage.removeItem(item.key);else localStorage.setItem(item.key,item.value)}
      localStorage.removeItem(actionTransaction);
    }
  }catch{actionRecoveryBlocked=true}
  function atomicActionWrites(writes){
    if(actionRecoveryBlocked||momentRecoveryBlocked)throw actionError('RECOVERY_REQUIRED','上次保存尚未恢复，请重新打开应用后再确认。');
    let before=[],staged=false;
    try{
      if(localStorage.getItem(actionTransaction)!==null){actionRecoveryBlocked=true;throw Error('Action transaction already pending')}
      before=writes.map(item=>({key:item.key,value:localStorage.getItem(item.key)}));
      localStorage.setItem(actionTransaction,JSON.stringify({version:1,before}));staged=true;
      for(const item of writes){if(item.value===null)localStorage.removeItem(item.key);else localStorage.setItem(item.key,item.value)}
      localStorage.removeItem(actionTransaction);
    }catch{
      if(staged)try{for(const item of before){if(item.value===null)localStorage.removeItem(item.key);else localStorage.setItem(item.key,item.value)}localStorage.removeItem(actionTransaction)}catch{actionRecoveryBlocked=true}
      throw actionError('STORAGE_FAILED',actionRecoveryBlocked?'保存未完成，原资料需要恢复；请重新打开应用后再试。':'本机保存未完成，原资料未改动，请稍后重试。');
    }
  }
  const themes = {
    lake:{name:'湖上余晖',art:'edition-lake',fallback:'field-lake',paper:'#f3eacb',ink:'#174b44',accent:'#c75031',en:'LAKE LETTERS',place:'洱海'},
    snow:{name:'群青山脊',art:'edition-snow',fallback:'field-snow',paper:'#e5e9e2',ink:'#273d57',accent:'#bf4d45',en:'ALPINE NOTES',place:'雪山'},
    town:{name:'巷口日光',art:'edition-town',fallback:'field-town',paper:'#f1dfc1',ink:'#55382d',accent:'#9d4a36',en:'TOWN WALKS',place:'沙溪'},
    coast:{name:'靛海白浪',art:'edition-coast',paper:'#e5e8dc',ink:'#223c55',accent:'#347280',coverInk:'#fff2d3',ground:'#172e54',type:'sans'},
    dune:{name:'风写沙丘',art:'edition-dune',paper:'#f1dfc3',ink:'#56362d',accent:'#ae6635',coverInk:'#462631',ground:'#f1d7b8',type:'serif'},
    forest:{name:'深林回声',art:'edition-forest',paper:'#e1dfcb',ink:'#28493b',accent:'#697447',coverInk:'#fff0c8',ground:'#172e26',type:'serif'},
    rail:{name:'穿山列车',art:'edition-rail',paper:'#ece3c6',ink:'#363d37',accent:'#b05839',coverInk:'#263f39',ground:'#e9dfbb',type:'sans'},
    market:{name:'灯下夜游',art:'edition-market',paper:'#efded1',ink:'#5e343b',accent:'#b14b3b',coverInk:'#ffead3',ground:'#452b3c',type:'serif'},
    isle:{name:'风口灯塔',art:'edition-isle',paper:'#e4eae0',ink:'#284941',accent:'#be5341',coverInk:'#213a37',ground:'#dce7db',type:'sans'},
    botany:{name:'蕨叶蓝晒',art:'edition-botany',paper:'#e4e5dc',ink:'#293d58',accent:'#5d6895',coverInk:'#e8e7e3',ground:'#172b49',type:'serif'}
  };
  const stickers = Object.fromEntries(Object.entries(JournalDesign.widgets).map(([type,spec])=>[type,spec.name]));
  const sampleMoments = {dianxi:['lake-film','ref-pier-note','town-live','ref-erhai-boat','ref-erhai-shore'],snow:['snow-image','wind','ref-ridge-live'],shaxi:['shaxi-image','shaxi-note']};
  const farewells = {dianxi:'记住风停在湖面的那一刻。',snow:'回到平地，也记得山上的风。',shaxi:'慢下来，才听见了这座小镇。'};
  const esc = value => clean(value);
  const setFeedback=(element,text,tone)=>{if(element){element.textContent=text;element.dataset.tone=tone;element.dataset.error=String(tone==='error')}};
  const clone = value => JSON.parse(JSON.stringify(value));
  const uid = () => crypto.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  const bookStore = new Map();
  const earlyBooks = RoamindBooks.list();
  const imageCache = new Map();
  const paints = new WeakMap();
  const proofStates = new WeakMap();
  const pagePositions = new Map();
  let active = null;
  let selected = 'dianxi';
  let undoAppend = null;
  let selectedInk = '#b64b39';
  function userAction(intent,run){
    if(!window.RoamindAccount||RoamindAccount.authenticated||!window.requireSignedIn)return run();
    return window.requireSignedIn(run,{v:1,...intent});
  }
  function recorderSettings(id){return userAction({action:'book-recorder',id},()=>window.RoamindRecorder?.openSettings({scope:'book',bookId:id}))}
  function resumeIntent(intent){
    if(window.RoamindAccount&&!RoamindAccount.authenticated)return false;
    const actions=['create-book','edit-book','edit-page','add-book-page','design-book','book-summary','book-recorder'];
    if(!actions.includes(intent?.action))return false;
    const book=get(intent.id)||get(selected);if(!book||intent.action!=='create-book'&&!get(intent.id))return false;
    if(typeof window.switchTo==='function')window.switchTo('memory','books','all');
    if(!active?.holder?.isConnected)return false;
    if(intent.action==='create-book')active.goto('create',book.id);
    else if(intent.action==='edit-book')active.goto('edit',book.id);
    else{active.goto('detail',book.id);
      if(intent.action==='edit-page'){if(!Number.isInteger(intent.index)||!book.pages[intent.index])return false;editPage(book,intent.index)}
      if(intent.action==='add-book-page')pickSource(book);
      if(intent.action==='design-book')designJournal(book.id,()=>enterBook(book.id));
      if(intent.action==='book-summary')showSummary(book);
      if(intent.action==='book-recorder')recorderSettings(book.id);
    }
    return true;
  }


  function momentPage(m,layout='post'){
    return {id:uid(),momentId:m?.id||'',title:m?.title||'',text:(m?.body||'').slice(0,160),place:m?.place||'',date:m?.date||'',authorName:m?.authorName||'',createdAt:m?(m.createdAt||m.capturedAt||null):Date.now(),layout,stickers:[],strokes:[],notes:[],tape:'cream'};
  }
  function initial(base){
    const bundled=bundledSample(base);if(bundled)return bundled;
    const ids=sampleMoments[base.id]||[];
    const pages=ids.map((id,i)=>{
      const m=store.moments.find(x=>x.id===id);
      if(!m)return null;
      const p=momentPage(m,['scene','verse','post','post','scene'][i]);p.id=base.id+'-page-'+i;
      if(base.id==='dianxi'&&m.body===seed.find(item=>item.id===m.id)?.body){
        if(i===0)p.notes.push({x:.10,y:.91,text:'再多看一会儿',color:'#405878'});
        if(m.id==='ref-pier-note'){
          p.text+=m.credit==='demo-yunnan-birds'?'\n\nKevin Luce 在云南一处村庄附近按下录音键。给这些声音留九秒钟。':'\n\n写到这里时，最清楚的居然是衣领里那一下凉。照片看得见水光，风要用笔记下来。';
          if(m.soundClip)p.soundClip=m.soundClip;
          p.scrap='asset:field-sprig';
          p.scrapPlacement={size:'medium',x:.31,y:.85};
        }
        if(m.id==='town-live'){
          p.scrap='asset:field-slip';
          p.scrapPlacement={size:'medium',x:.812,y:.451};
        }
      }
      return p;
    }).filter(Boolean);
    const sampleDates={dianxi:'2026-11-26',snow:'2026-11-21',shaxi:'2026-11-24'};
    const samplePlan=base.id==='dianxi'&&window.TripDemo?TripDemo.plan():{};
    return journeyFields({...base,...samplePlan,startDate:sampleDates[base.id]||'',fieldSample:!!sampleMoments[base.id],summary:farewells[base.id]||'',pages});
  }
  function bundledSample(base){
    const defaults={dianxi:'滇西慢行',snow:'雪山周末',shaxi:'沙溪古镇'};
    if(base.title!==defaults[base.id])return null;
    // Source snapshots belong to the bundled examples, never to a user's
    // mutable moments. Persisted journals still replace these defaults below.
    const media={
      lake:{type:'video',cover:'demo-erhai-film-first',clip:'demo-erhai-film',place:'洱海 · 才村',credit:'demo-erhai',duration:'0:07'},
      boat:{type:'photo',cover:'demo-erhai-boat',place:'洱海',credit:'demo-erhai'},
      shore:{type:'photo',cover:'demo-erhai-shore',place:'洱海湖畔',credit:'demo-erhai'},
      bridge:{type:'live',cover:'demo-bridge-live-first',clip:'demo-bridge-live',place:'喜洲古镇',credit:'demo-xizhou',duration:'0:03'},
      valley:{type:'photo',cover:'bluevalley',place:'蓝月谷',credit:'demo-valley'},
      valleyFilm:{type:'video',cover:'xy-valley-poster',clip:'xy-valley-film',place:'蓝月谷',credit:'demo-valley',duration:'0:03'},
      town:{type:'photo',cover:'shaxi',place:'沙溪古镇',credit:'demo-shaxi'},
      townPortrait:{type:'photo',cover:'xy-shaxi-photo',place:'沙溪古镇',credit:'demo-shaxi'},
      birds:{type:'audio',title:'云南村边 · 鸟鸣实录',clip:'demo-yunnan-birds',place:'云南 · 村边',credit:'demo-yunnan-birds',duration:'0:09'}
    };
    const editions={
      dianxi:{title:'湖岸来信',destinations:['洱海','喜洲'],pages:[
        ['lake','scene','湖面留一页','山色渐淡，湖面还在动。\n这是一本排版样书。','七秒实拍，点按播放'],
        ['boat','gallery','一艘船的留白','远山和水之间，只有一点船影。\n留白，也能把远方留住。','摄影 Cuvii'],
        ['birds','verse','把声音也收好','闭上眼，听九秒云南村边的鸟鸣。\nKevin Luce 于 2008 年 9 月实录，原作者未注明具体村名。','录音随页珍藏'],
        ['bridge','film','桥下还有一座桥','柳枝垂向水面，桥在倒影里。\n喜洲摄影的三秒缓动版本。','摄影 Zhijian Wu'],
        ['shore','post','一张靠岸的票','照片、纸票、短句，贴在同一页。\n这是一张可以改字的装饰票根。','票根可以改字','ticket'],
        ['boat','atlas','喜欢可以有路线','喜洲、洱海。\n给喜欢的地方，留个名字。','喜洲与洱海 · 地点标签'],
        ['shore','blossom','把喜欢写在旁边','照片留下水色。\n旁注留给后来翻到这一页的自己。','这一页，慢一点'],
        ['lake','airmail','下次翻开见','一段影像，几句短话。\n它们在书里相遇，还能长成新的页。','这是一封可以再打开的信']
      ]},
      snow:{title:'山色有声',destinations:['蓝月谷','云南村边'],pages:[
        ['valley','magazine','山色从这里展开','真实摄影与演示文字，\n把水色、山林和留白收成一册。','摄影 Liuxingy'],
        ['valleyFilm','film','让照片缓缓移动','蓝月谷摄影裁切，加入三秒运镜。\n一张可以播放的照片。','轻点画面播放'],
        ['valley','botanic','一页青绿标本','浅绿纸页，衬一片青绿湖水。\n压叶贴纸，落在相框旁。','贴纸与照片可以各自调整'],
        ['birds','verse','另一个地方的声音','这段鸟鸣来自云南一处村庄附近。\nKevin Luce 实录；它并非在蓝月谷录制，放在这里演示声音书页。','来源清楚，回忆才清楚'],
        ['valley','diary','把小事写进格子','短短一行，也有自己的位置。\n不必把一页写满。','演示文字，不是个人日记'],
        ['valley','atlas','地名是一枚坐标','把蓝月谷写在纸页上。\n罗盘与网格，陪着一片青绿。','示例地图排版','mark'],
        ['valleyFilm','ledger','收进旅途手簿','影像、短句、书签。\n在分栏里，各自找到位置。','动态照片 · 三秒'],
        ['valley','gallery','留一整页给远山','一张照片，一行展签。\n下一页，留给新的故事。','示例素材可在署名页查看']
      ]},
      shaxi:{title:'街角慢慢读',destinations:['沙溪','喜洲'],pages:[
        ['town','magazine','从屋檐下开始','沙溪的屋脊、土墙与蓝空。\n真实素材与演示文字，组成这本样书。','摄影 Matthieu Lelievre'],
        ['townPortrait','post','把街巷贴进口袋','换个裁切，也能变成另一页。\n相纸、胶带与文字，各有位置。','竖幅裁切示例','ticket'],
        ['bridge','film','再翻到喜洲','从沙溪翻到喜洲。\n把桥影与地名，一起收好。','摄影 Zhijian Wu'],
        ['townPortrait','cafe','给空白留个座位','在照片外，留一个小角落。\n给杯印，也给一句旁注。','杯印与旁注，各留一点空'],
        ['birds','verse','街巷之外的鸟鸣','云南村边的九秒实地录音。\n原作者未注明村名；这一页只演示如何把声音留在手账里。','Kevin Luce · CC BY 4.0'],
        ['town','cute','把喜欢随手一贴','小纸签，胶带，一张风景照。\n一两枚贴纸，就有自己的语气。','演示便签，可自由修改','memo'],
        ['bridge','airmail','寄一张有倒影的信','在邮戳旁，记一个地名。\n想在后来某一天，再看一眼。','喜洲影像 · 缓动演示'],
        ['townPortrait','ledger','故事还可以往后写','不同排版，清楚来源。\n把喜欢的一页，做成明信片。','样书到这里，下一页留给你']
      ]}
    };
    const edition=editions[base.id];if(!edition)return null;
    const pages=edition.pages.map(([key,layout,title,text,note],i)=>{
      const source={...media[key],id:'bundled-v3-'+base.id+'-'+i,title:media[key].title||title,body:text,date:'排版样书',visibility:'private'};
      let page=momentPage(source,layout);page.id=base.id+'-sample-v3-'+i;page.title=title;page.sourceMoment=source;page.createdAt=null;page.date='排版样书 · '+String(i+1).padStart(2,'0');page.sampleSource=true;
      page=JournalDesign.applyLayout(page,layout,edition.destinations);
      page.stickers=page.stickers.map(s=>({...s,fields:s.type==='ticket'?{from:edition.destinations[0],to:edition.destinations.at(-1),meta:'装饰票根'}:s.type==='boarding'?{from:edition.destinations[0],to:edition.destinations.at(-1),meta:'版式示例'}:s.fields}));
      if((key==='valley'&&['botanic','gallery'].includes(layout))||key==='valleyFilm')page.mediaPlacement={x:.5,y:.4,baseWidth:168,baseHeight:250,scale:1,rotation:0};
      if(layout==='atlas')page.stickers=page.stickers.map(s=>({...s,x:.6,y:.12,scale:.6}));
      if(key==='valleyFilm'&&layout==='ledger')page.mediaPlacement={x:.62,y:.36,baseWidth:168,baseHeight:250,scale:1,rotation:0};
      if(key==='birds')page.stickers=page.stickers.map(s=>({...s,y:.64}));
      if(key==='birds')page.notes=[{x:.08,y:.74,text:note,color:'#526854',scale:.72}];
      else if(note&&['gallery','blossom','diary','cafe'].includes(layout))page.notes=[{x:.08,y:layout==='gallery'?.16:.92,text:note,color:'#526854',scale:.68}];
      if(key==='birds')page.audioMomentId=source.id;
      if(key==='birds')page.audioSource=source;
      return page;
    });
    const samplePlan=base.id==='dianxi'&&window.TripDemo?TripDemo.plan():{};
    return journeyFields({...base,...samplePlan,title:edition.title,startDate:'',destinations:edition.destinations,fieldSample:true,bundledEdition:3,summary:'排版样书 · 实景素材与演示文字，不是你的个人旅行记录。',pages});
  }
  const deletedKey = 'roamind.journal-studio.v1.deleted';
  const deletedIds = new Set((() => { try { const v = JSON.parse(localStorage.getItem(deletedKey) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })());
  function saveDeleted() { try { localStorage.setItem(deletedKey, JSON.stringify([...deletedIds])); } catch {} }
  for(const b of earlyBooks) if(!deletedIds.has(b.id)) bookStore.set(b.id,initial(b));
  function loadItem(key,raw){
    try{
      const value=JSON.parse(raw);
      if(value && typeof value.title==='string' && Object.hasOwn(themes,value.template) && Array.isArray(value.pages) && key===prefix+value.id && !deletedIds.has(value.id))bookStore.set(value.id,journeyFields(value));
    }catch{}
  }
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(prefix)&&key!==deletedKey)loadItem(key,localStorage.getItem(key));}}catch{}
  window.addEventListener('storage',e=>{if(e.key?.startsWith(prefix)&&e.key!==deletedKey&&e.newValue)loadItem(e.key,e.newValue)});
  function persist(book){
    if(momentRecoveryBlocked||actionRecoveryBlocked){toast('记录尚未恢复，请重新打开应用后保存。',undefined,'warning');return false}
    try{book=journeyFields(book);deletedIds.delete(book.id);saveDeleted();localStorage.setItem(prefix+book.id,JSON.stringify(book));bookStore.set(book.id,book);return true;}
    catch{toast('本机空间不足，暂时无法保存。可先导出纪念卡。',undefined,'error');return false;}
  }
  function removeJourney(id){
    if(momentRecoveryBlocked||actionRecoveryBlocked){toast('记录尚未恢复，请重新打开应用后删除。',undefined,'warning');return false}
    const target=bookStore.get(id);if(!target)return false;
    try{
      localStorage.removeItem(prefix+id);
      localStorage.removeItem('roamind.book-cover-draft.v1.'+id);
      localStorage.removeItem('roamind.reading.bookmark.'+id);
    }catch{}
    bookStore.delete(id);
    deletedIds.add(id);saveDeleted();
    pagePositions.delete(id);
    if(undoAppend?.bookId===id)undoAppend=null;
    if(selected===id)selected=journals()[0]?.id||list()[0]?.id||'';
    if(typeof Client!=='undefined')try{Client.changed()}catch{}
    return true;
  }
  function confirmRemove(id,{kind='book',onRemoved}={}){
    const target=get(id);if(!target)return;
    const isTrip=kind==='trip';
    const title=isTrip?'删除行程':'删除手账';
    const body=isTrip
      ?'确定删除行程「<strong>'+esc(target.title)+'</strong>」吗？该行程安排及关联手账本将被移除，你拍摄和写下的原始片刻仍会安全保留在「片刻」中。'
      :'确定删除手账「<strong>'+esc(target.title)+'</strong>」吗？本册封面与手账排版页将被移除，原始照片、视频和录音仍安全保留在「片刻」中。';
    openSheet(title,'<div class="jr-confirm-delete"><p>'+body+'</p><div class="jr-confirm-delete-actions"><button type="button" data-confirm-no>取消</button><button type="button" data-confirm-yes>确认删除</button></div></div>',host=>{
      host.querySelector('[data-confirm-no]').onclick=()=>closeSheet();
      host.querySelector('[data-confirm-yes]').onclick=async()=>{
        if(removeJourney(id)){
          await closeSheet();
          window.RoamindTactile?.stamp?.();
          toast((isTrip?'已删除行程「':'已删除手账「')+target.title+'」',undefined,'neutral');
          onRemoved?.(target);
        }
      };
    },{kind:'journal'});
  }
  const get = id => bookStore.get(id)||null;
  const list = () => [...bookStore.values()];
  const isPlanOnly = b => !!b && b.kind==='plan' && !b.folioReady && !b.pages.length;
  const journals = () => list().filter(b=>!isPlanOnly(b));
  function places(input){
    const entries=Array.isArray(input)?input:String(input||'').split(/[、，,;；·→\n]+/);
    return [...new Set(entries.filter(x=>typeof x==='string').map(x=>x.trim()).filter(Boolean))];
  }
  function journeyFields(book){
    const destinations=places(book.destinations??book.place);
    return {...book,kind:book.kind==='plan'||book.sourcePlan?'plan':'journal',startDate:book.startDate||'',destinations,place:destinations.join(' · '),routes:book.routes||[],services:book.services||[]};
  }
  function createJourney({title,startDate='',destinations=[],template='lake',coverDesign,routes=[],services=[],sourcePlan='',kind='journal',itinerary,widgetPrompt=true}){
    title=String(title||'').trim();if(!title||title.length>60||startDate&&!ItineraryModel.dateFor(startDate,0))return null;
    const shared=/^shared:([\w-]{6,128})$/.exec(sourcePlan);
    const ai=/^(ai|ai-demo):([a-f0-9]{64})$/.exec(sourcePlan);
    const id=shared?'local-shared-'+shared[1]:ai?'local-'+ai[1]+'-'+ai[2]:'local-'+uid();
    if(shared||ai){
      const existing=list().find(b=>b.sourcePlan===sourcePlan);
      if(existing)return existing;
      try{const key=prefix+id,raw=localStorage.getItem(key);if(raw){loadItem(key,raw);if(get(id)?.sourcePlan===sourcePlan)return get(id)}}catch{}
    }
    const book=journeyFields({id,trip:id,kind,title,startDate,destinations,template:Object.hasOwn(themes,template)?template:'lake',routes:clone(routes),services:clone(services),sourcePlan,summary:'',pages:[]});
    if(coverDesign)book.coverDesign=coverDecoration(coverDesign);
    if(itinerary!=null){try{book.itinerary=ItineraryModel.validate(itinerary,book)}catch{return null}}
    if(!persist(book))return null;
    const created=get(id);if(widgetPrompt&&kind==='plan'&&!shared)announceJourney(created);return created;
  }
  function announceJourney(book){try{if(book?.kind==='plan'&&!book.fieldSample)window.dispatchEvent(new CustomEvent('roamind:journey-created',{detail:{bookId:book.id}}));}catch{}}
  function saveItinerary(id,itinerary,startDate,title){
    const book=get(id);if(!book)return false;
    const name=String(title??book.title).trim(),date=startDate??book.startDate;
    if(!name||name.length>60||date&&!ItineraryModel.dateFor(date,0))return false;
    try{return persist({...book,title:name,startDate:date,itinerary:ItineraryModel.validate(itinerary,book)})}catch{return false}
  }
  function planVersion(id){
    const book=get(id);if(!book)return '';
    return JSON.stringify({title:book.title,startDate:book.startDate||'',destinations:book.destinations||[],routes:book.routes||[],services:book.services||[],itinerary:ItineraryModel.read(book)});
  }
  // A confirmed AI revision replaces the planning fields in one write. The
  // comparison deliberately excludes journal pages, artwork and annotations.
  function revisePlan(id,change,expected){
    const book=get(id);if(!book||book.fieldSample)throw Error('原行程已不可用，请重新打开后核对。');
    if(typeof expected!=='string'||!expected||planVersion(id)!==expected)throw Error('行程已更新，请重新打开后再编辑。');
    const title=String(change?.title||'').trim(),startDate=String(change?.startDate||'');
    if(!title||title.length>60||startDate&&!ItineraryModel.dateFor(startDate,0)||!Array.isArray(change?.destinations)||!Array.isArray(change?.routes)||!Array.isArray(change?.services))throw Error('新的行程内容不完整，原行程没有更改。');
    const next={...book,title,startDate,destinations:places(change.destinations),routes:clone(change.routes),services:clone(change.services)};
    next.itinerary=ItineraryModel.validate(change.itinerary,next);
    if(/^ai(?:-demo)?:[a-f0-9]{64}$/.test(change.aiSourcePlan||''))next.aiSourcePlans=[...new Set([...(book.aiSourcePlans||[]).filter(value=>/^ai(?:-demo)?:[a-f0-9]{64}$/.test(value)),change.aiSourcePlan])];
    if(!persist(next))throw Error('未能保存调整，原行程保持不变，请稍后重试。');
    return get(id);
  }
  function makeJournal(id){
    const book=get(id);if(!book)return false;
    if(!isPlanOnly(book))return true;
    const moments=store.moments.filter(m=>m.bookId===id||m.trip===id).sort((a,b)=>(a.createdAt||0)-(b.createdAt||0));
    const pages=moments.map(m=>momentPage(m,['text','audio'].includes(m.type)?'verse':'scene'));
    if(!pages.length){
      const schedule=ItineraryModel.read(book);
      for(const day of schedule.days){
        const page=momentPage(null,'verse');page.title=day.title||book.title;
        page.text=schedule.entries.filter(x=>x.dayId===day.id).map(x=>[x.time,x.title,x.place].filter(Boolean).join(' · ')).join('\n');
        pages.push(page);
      }
    }
    return persist({...book,folioReady:true,pages});
  }
  function designJournal(id,done){return userAction({action:'design-book',id},()=>openDesignJournal(id,done))}
  function openDesignJournal(id,done){
    const book=get(id);if(!book)return;
    const itinerary=ItineraryModel.read(book),places=book.destinations||[];
    const moments=store.moments.filter(m=>m.bookId===id||m.trip===id);
    const pages=book.pages.length?clone(book.pages):[
      ...JournalDesign.planPages({itinerary}).map(p=>({...momentPage(null),...p})),
      ...moments.map(m=>({...momentPage(m),text:m.body||''}))
    ];
    if(!pages.length)pages.push({...momentPage(null),title:book.title,text:places.join(' → ')});
    const brief=JournalDesign.brief(places,pages.map(p=>{const m=getMoment(p);return {photo:m?.type==='photo'||m?.type==='image',clip:['video','live'].includes(m?.type),audio:m?.type==='audio'}}));
    let spec=JournalDesign.local(brief),origin='本机排版',index=0,designHost=null;
    function draw(){
      const leaves=JournalDesign.decorate(pages,places,spec),styled={...book,template:spec.theme,pages:leaves};
      panelOf('游心手账工坊','<div class="jd-proof"><figure>'+previewCanvas('新封面')+'</figure><figure>'+previewCanvas('书页预览')+'</figure></div>'+
        '<div class="jd-pagekeys"><button data-prev aria-label="前一页">‹</button><span>'+esc(origin)+' · '+JournalDesign.themes[spec.theme]+' · '+(index+1)+' / '+leaves.length+'</span><button data-next aria-label="后一页">›</button></div>'+
        '<p class="jr-hint" data-tone="info">在线排版只发送目的地与素材类型。</p><button type="button" data-design-online>在线排版</button><small class="jd-status ui-status" role="status" data-tone="neutral"></small><button type="button" data-design-settings hidden>配置模型连接</button><button data-design-apply class="jr-inkbutton">采用排版</button>',h=>{
        designHost=h;
        const [cover,leaf]=h.querySelectorAll('canvas');paint(cover,styled,null,0,'cover',430);paint(leaf,styled,leaves[index],index,'page',430);
        const prev=h.querySelector('[data-prev]'),next=h.querySelector('[data-next]'),online=h.querySelector('[data-design-online]'),apply=h.querySelector('[data-design-apply]'),settings=h.querySelector('[data-design-settings]'),msg=h.querySelector('[role=status]');
        prev.disabled=!index;next.disabled=index===leaves.length-1;prev.onclick=()=>{index--;draw()};next.onclick=()=>{index++;draw()};
        online.onclick=async()=>{if(online.disabled)return;online.disabled=true;online.classList.add('ui-busy');h.setAttribute('aria-busy','true');apply.disabled=true;prev.disabled=true;next.disabled=true;setFeedback(msg,'正在排版…','progress');
          try{if(typeof YouXin==='undefined')throw Error('请在应用或小程序中使用在线排版');const suggestion=await YouXin.journalLayout(brief);
            if(!h.isConnected||!document.querySelector('#ltDialog')?.open)return;spec=suggestion;origin='在线模型排版';draw();
          }catch(e){if(h.isConnected){setFeedback(msg,e.message,'error');settings.hidden=typeof YouXin==='undefined';}}finally{online.disabled=false;online.classList.remove('ui-busy');h.setAttribute('aria-busy','false');apply.disabled=false;prev.disabled=!index;next.disabled=index===leaves.length-1;}
        };
        settings.onclick=()=>YouXin.settings(draw);
        apply.onclick=()=>{if(get(id)!==book){setFeedback(msg,'手账已更新，请重新打开预览。','warning');return}
          if(persist({...styled,folioReady:true})){closeSheet();done?.(id);toast('排版已保存',undefined,'success');}};
      },'J02',undefined,{update:Boolean(designHost?.isConnected)});
    }
    draw();
  }
  function addJourneyMoment(id,moment){
    const book=get(id);if(!book||!moment?.id)return false;
    if(book.pages.some(page=>page.momentId===moment.id))return true;
    return persist({...book,pages:[...book.pages,momentPage(moment,['text','audio'].includes(moment.type)?'verse':'scene') ]});
  }
  function changeMoment(id,change){
    const original=store.moments.find(m=>m.id===id);
    if(!original||momentRecoveryBlocked||actionRecoveryBlocked)return false;
    let replacement={...original},updates=[];
    if(change.kind==='edit'){
      const title=String(change.title||'').trim(),body=String(change.body||'').trim();
      if(!title||title.length>80||body.length>12000)return false;
      replacement={...original,title,body};
      for(const book of list()){
        let touched=false;
        const pages=book.pages.map(page=>{
          if(page.momentId!==id)return page;
          const next={...page};
          if(page.title===original.title){next.title=title;touched=true}
          if(page.text===original.body||page.text===(original.body||'').slice(0,160)){next.text=page.text===original.body?body:body.slice(0,160);touched=true}
          return next;
        });
        if(touched)updates.push({...book,pages});
      }
    }else if(change.kind==='move'){
      const target=change.trip==='all'?null:get(change.trip);
      if(change.trip!=='all'&&!target)return false;
      replacement={...original,trip:target?.trip||target?.id||'all',bookId:target?.id||'',bookTitle:target?.title||''};
    }else if(change.kind==='delete'){
      for(const book of list())if(book.pages.some(page=>page.momentId===id))updates.push({...book,pages:book.pages.filter(page=>page.momentId!==id)});
    }else return false;
    const moments=change.kind==='delete'?store.moments.filter(m=>m.id!==id):store.moments.map(m=>m.id===id?replacement:m);
    const writes=[{key:localKey,value:JSON.stringify({...store,moments})},...updates.map(book=>({key:prefix+book.id,value:JSON.stringify(book)}))];
    const transaction=localKey+'.moment-transaction';let before=[],staged=false;
    try{
      before=writes.map(item=>({key:item.key,value:localStorage.getItem(item.key)}));
      localStorage.setItem(transaction,JSON.stringify({version:1,before}));staged=true;
      for(const item of writes)localStorage.setItem(item.key,item.value);
      localStorage.removeItem(transaction);
    }catch{
      if(staged)try{
        for(const item of before){if(item.value===null)localStorage.removeItem(item.key);else localStorage.setItem(item.key,item.value)}
        localStorage.removeItem(transaction);
      }catch{momentRecoveryBlocked=true}
      return false;
    }
    store.moments=moments;updates.forEach(book=>bookStore.set(book.id,book));undoAppend=null;
    if(typeof Client!=='undefined')try{Client.changed()}catch{}
    return true;
  }
  function savePlanItem(id,kind,item,remove=false){
    const book=get(id);if(!book||!['routes','services'].includes(kind)||!item?.id)return false;
    const previous=book[kind],found=previous.findIndex(v=>v.id===item.id);
    const items=remove?previous.filter(v=>v.id!==item.id):[...previous];
    if(!remove)items[found<0?items.length:found]=clone(item);
    const next={...book,[kind]:items};
    if(book.itinerary!=null){
      const entryKind=kind==='routes'?'route':'service',schedule=ItineraryModel.read(book);
      const referenced=e=>e.kind===entryKind&&e.refId===item.id;
      if(remove)schedule.entries=schedule.entries.filter(e=>!referenced(e));
      else if(!schedule.entries.some(referenced))schedule.entries.push(...ItineraryModel.fromSource(entryKind,item));
      next.itinerary=schedule;
    }
    return persist(next);
  }
  function chooseCover(book,commit,options={}){
    CoverPicker.open({themes,selected:book.template||'lake',book:{...book,title:book.title||'我的旅行'},
      draw:(canvas,preview,size)=>paint(canvas,preview,null,0,'cover',size),commit,...options});
  }
  function createCompilation(input){
    if(!input||!Array.isArray(input.pages)||input.pages.length<2||input.pages.length>4)return null;
    const title=String(input.title||'旅行手记').trim().slice(0,80),id='journal-'+uid();
    const book=journeyFields({...clone(input),id,trip:id,kind:'journal',title,summary:'',routes:[],services:[],template:Object.hasOwn(themes,input.template)?input.template:'lake',folioReady:true});
    return persist(book)?clone(book):null;
  }
  function actionDeleted(){
    const value=JSON.parse(localStorage.getItem(deletedKey)||'[]');
    if(!Array.isArray(value)||value.some(id=>typeof id!=='string'))throw actionError('STORAGE_INVALID','本机书架状态不完整，请先恢复资料。');
    return new Set(value);
  }
  function actionSnapshot(id){
    if(!actionId(id))throw actionError('INVALID_TARGET','目标行程编号无效。');
    if(actionRecoveryBlocked||momentRecoveryBlocked)throw actionError('RECOVERY_REQUIRED','资料尚未恢复，暂不能确认写入。');
    if(actionDeleted().has(id))return null;
    const raw=localStorage.getItem(prefix+id);
    if(raw!==null){
      let book;try{book=JSON.parse(raw)}catch{throw actionError('STORAGE_INVALID','目标手账资料不完整，请先恢复资料。')}
      if(book?.id!==id||typeof book.title!=='string'||!Object.hasOwn(themes,book.template)||!Array.isArray(book.pages))throw actionError('STORAGE_INVALID','目标手账资料不完整，请先恢复资料。');
      return {book:clone(journeyFields(book)),version:raw};
    }
    const seeded=earlyBooks.some(b=>b.id===id)&&bookStore.get(id);
    return seeded?{book:clone(seeded),version:'seed:'+JSON.stringify(seeded)}:null;
  }
  function actionReceipt(id){
    if(!/^[a-f0-9]{64}$/.test(id||''))throw actionError('INVALID_RECEIPT','采纳回执编号无效。');
    if(actionRecoveryBlocked||momentRecoveryBlocked)throw actionError('RECOVERY_REQUIRED','资料尚未恢复，暂不能读取采纳状态。');
    const raw=localStorage.getItem(actionReceiptPrefix+id);if(raw===null)return null;
    let receipt;try{receipt=JSON.parse(raw)}catch{throw actionError('STORAGE_INVALID','采纳回执不完整，暂不能重复写入。')}
    if(receipt?.version!==1||receipt.id!==id||receipt.status!=='applied'||!actionId(receipt.targetId)||!/^[a-f0-9]{64}$/.test(receipt.payloadHash||'')||typeof receipt.owner!=='string'||!receipt.owner||!actionId(receipt.session)||!actionId(receipt.turnId)||!actionId(receipt.draftId)||!['itinerary_patch','journal_entry','pre_trip_summary','post_trip_summary'].includes(receipt.type)||!['create','update','delete','append','replace_page','save'].includes(receipt.operation)||!Number.isSafeInteger(receipt.appliedAt)||receipt.appliedAt<0)throw actionError('STORAGE_INVALID','采纳回执不完整，暂不能重复写入。');
    return clone(receipt);
  }
  // Only the local confirmed-draft adapter calls this boundary. Models never
  // supply storage keys. No memory map or success receipt changes before commit.
  function commitAction({targetId,expectedVersion,book,receipt}){
    if(!actionId(targetId)||receipt?.targetId!==targetId||receipt?.version!==1||receipt?.status!=='applied'||!/^[a-f0-9]{64}$/.test(receipt?.id||'')||!/^[a-f0-9]{64}$/.test(receipt?.payloadHash||''))throw actionError('INVALID_ACTION','确认内容不完整，未写入任何资料。');
    const previous=actionReceipt(receipt.id);
    if(previous){if(previous.payloadHash!==receipt.payloadHash||previous.owner!==receipt.owner||previous.session!==receipt.session||previous.targetId!==targetId)throw actionError('RECEIPT_CONFLICT','这个草稿编号已用于其他内容，请重新生成。');return {receipt:previous,alreadyApplied:true,book:actionSnapshot(targetId)?.book||null}}
    const current=actionSnapshot(targetId);
    if((current?.version??null)!==expectedVersion)throw actionError('STALE_TARGET','目标资料刚有变化，请重新核对草稿。');
    const removed=actionDeleted(),writes=[];let next=null;
    if(book===null){
      if(!current)throw actionError('MISSING_TARGET','要删除的行程已不存在。');
      removed.add(targetId);writes.push({key:prefix+targetId,value:null},{key:deletedKey,value:JSON.stringify([...removed])});
    }else{
      if(removed.has(targetId)&&!current)throw actionError('TARGET_DELETED','这份资料已删除，不能用旧草稿重新创建。');
      if(book?.id!==targetId||typeof book.title!=='string'||!book.title.trim()||book.title.length>80||!Object.hasOwn(themes,book.template)||!Array.isArray(book.pages))throw actionError('INVALID_ACTION','新的手账资料不完整，未写入。');
      next=journeyFields(clone(book));writes.push({key:prefix+targetId,value:JSON.stringify(next)});
    }
    writes.push({key:actionReceiptPrefix+receipt.id,value:JSON.stringify(receipt)});atomicActionWrites(writes);
    if(next)bookStore.set(targetId,next);else{bookStore.delete(targetId);deletedIds.add(targetId);pagePositions.delete(targetId);if(undoAppend?.bookId===targetId)undoAppend=null;if(selected===targetId)selected=journals()[0]?.id||list()[0]?.id||'';}
    if(typeof Client!=='undefined')try{Client.changed()}catch{}
    if(receipt.type==='itinerary_patch'&&receipt.operation==='create'&&next)announceJourney(next);
    return {receipt:clone(receipt),alreadyApplied:false,book:next?clone(next):null};
  }
  window.JourneyBooks={list,get,places,journals,isPlanOnly,create:createJourney,createCompilation,remove:removeJourney,confirmRemove,makeJournal,designJournal,addMoment:addJourneyMoment,changeMoment,savePlanItem,saveItinerary,planVersion,revisePlan,hasTemplate:key=>Object.hasOwn(themes,key),
    actionSnapshot,actionReceipt,commitAction,chooseCover,coverName:key=>(themes[key]||themes.lake).name};
  const themeFor = b => themes[b.template]||themes.lake;
  const asset = (theme) => mediaArt[theme.art]||mediaArt[theme.fallback];
  const getMoment = p => store.moments.find(m=>m.id===p?.momentId)||p?.sourceMoment||null;
  const handFamily='"Roamind Source Han", "Source Han Sans CN", sans-serif';
  const imageOf = async src => {
    if(!src)return null;
    if(!imageCache.has(src))imageCache.set(src,new Promise(resolve=>{
      const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src=src;
    }));
    return imageCache.get(src);
  };
  function font(c,size,{bold=false}={}){
    c.font=(bold?'700 ':'400 ')+size+'px '+handFamily;
  }
  function wrapped(c,text,width,limit=Infinity){
    const result=[];let row='';
    for(const glyph of Array.from((text||'').trim())){
      if(glyph==='\n'){result.push(row);row='';continue;}
      if(row&&c.measureText(row+glyph).width>width){result.push(row);row='';}
      row+=glyph;
    }
    if(row)result.push(row);
    if(result.length>limit){
      result.length=limit;
      let last=result[limit-1];while(last&&c.measureText(last+'…').width>width)last=last.slice(0,-1);
      result[limit-1]=last+'…';
    }
    return result;
  }
  function rows(c,lines,x,y,step){lines.forEach((s,i)=>c.fillText(s,x,y+i*step));}
  function rule(c,x1,y1,x2,y2,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
  function stamp(c,type,x,y,k,t,fields){
    if(fields&&Object.hasOwn(JournalDesign.widgets,type)){
      const w=JournalDesign.widget(type,fields),spec=JournalDesign.widgets[type],ticket=type==='ticket',width=ticket?158:106,height=ticket?54:42;
      c.save();c.translate(clamp(x,width/2+6,384-width/2-6),clamp(y,height/2+7,480-height/2-7));c.rotate(ticket?-.035:.035);
      if(type==='mark'){
        c.strokeStyle=spec.color;c.fillStyle=spec.color;c.lineWidth=1.8;c.setLineDash([2.5,2]);c.beginPath();c.ellipse(0,0,49,20,0,0,Math.PI*2);c.stroke();c.setLineDash([]);
        c.lineWidth=.8;c.beginPath();c.ellipse(0,0,45,16.5,0,0,Math.PI*2);c.stroke();c.textAlign='center';c.font='600 12px '+handFamily;c.fillText(w.fields.label,0,1,68);c.font='6px sans-serif';c.fillText('ROAMIND POST',0,11);c.restore();return;
      }
      c.translate(-width/2,-height/2);c.fillStyle=ticket?'#ecdfbd':'#f6ecd4';c.shadowColor='#32271f55';c.shadowBlur=3;c.shadowOffsetY=2;c.fillRect(0,0,width,height);c.shadowBlur=0;c.shadowOffsetY=0;
      c.fillStyle=spec.color;c.fillRect(0,0,4,height);c.strokeStyle=spec.color;c.lineWidth=.8;c.strokeRect(5,3,width-8,height-6);
      c.font='600 8px sans-serif';c.fillText(spec.line,11,14);c.textAlign='right';c.fillText(ticket?'':({star:'✦',sun:'☼',smile:'◡',heart:'♡'}[type]||'ROAMIND'),width-9,14);c.textAlign='left';c.setLineDash([2,2]);rule(c,9,19,width-8,19,spec.color,.7);c.setLineDash([]);
      c.fillStyle='#34372d';c.font='600 13px '+handFamily;
      if(ticket){for(let i=0;i<18;i++){c.fillStyle=i%3?'#685540':'#423a2f';c.fillRect(width-44+i*1.8,9,i%4===0?1.5:.55,5)}c.fillStyle='#34372d';c.fillText(w.fields.from,10,39,59);c.textAlign='center';c.fillText('→',79,39);c.textAlign='right';c.fillText(w.fields.to,width-9,39,60);}
      else{c.fillText(w.fields.label,11,34,width-20);}
      c.restore();return;
    }
    c.save();c.translate(x,y);c.scale(k,k);c.strokeStyle=t.accent;c.fillStyle=t.accent;c.lineWidth=1.8;c.lineCap='round';c.lineJoin='round';
    if(type==='mark'){
      c.rotate(-.18);c.setLineDash([2,2]);c.beginPath();c.arc(0,0,21,0,Math.PI*2);c.stroke();c.setLineDash([]);c.beginPath();c.arc(0,0,17,0,Math.PI*2);c.stroke();
      font(c,9,{bold:true});c.textAlign='center';c.fillText('集 印',0,1);font(c,5,{latin:true});c.fillText('ROAMIND',0,9);
    }else if(type==='ticket'){
      c.rotate(-.16);c.strokeRect(-20,-11,40,22);c.setLineDash([2,2]);rule(c,10,-10,10,10,t.accent);font(c,9,{bold:true});c.fillText('车 票',-17,3);
    }else if(type==='sun'||type==='smile'){
      c.beginPath();c.arc(0,0,11,0,Math.PI*2);c.stroke();
      if(type==='sun'){for(let i=0;i<8;i++){const a=i*Math.PI/4;rule(c,14*Math.cos(a),14*Math.sin(a),20*Math.cos(a),20*Math.sin(a),t.accent,2);}}
      else{c.beginPath();c.arc(0,0,7,.15,Math.PI-.15);c.stroke();c.beginPath();c.arc(-4,-3,1,0,7);c.arc(4,-3,1,0,7);c.fill();}
    }else if(type==='heart'){
      c.beginPath();c.moveTo(0,14);c.bezierCurveTo(-19,0,-18,-14,-8,-14);c.bezierCurveTo(-3,-14,0,-8,0,-6);c.bezierCurveTo(5,-21,24,-13,12,2);c.closePath();c.stroke();
    }else{
      c.beginPath();for(let i=0;i<8;i++){const a=-Math.PI/2+i*Math.PI/4,r=i%2?4:17;if(!i)c.moveTo(r*Math.cos(a),r*Math.sin(a));else c.lineTo(r*Math.cos(a),r*Math.sin(a));}c.closePath();c.stroke();
      c.beginPath();c.arc(14,-13,2,0,7);c.fill();
    }
    c.restore();
  }
  const scrapSizes={small:[87,115],medium:[136,171],large:[210,253]};
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  function scrapBox(p,img){
    if(!img?.naturalWidth||!img.naturalHeight)return null;
    const placement=p.scrapPlacement||{},[maxW,maxH]=scrapSizes[placement.size]||scrapSizes.medium;
    const scale=Math.min(maxW/img.naturalWidth,maxH/img.naturalHeight),w=img.naturalWidth*scale,h=img.naturalHeight*scale;
    const x=clamp(384*(placement.x??.72),12+w/2,372-w/2),y=clamp(480*(placement.y??.71),18+h/2,465-h/2);
    return {x:x-w/2,y:y-h/2,w,h};
  }
  function pasteScrap(c,p,img){
    const rect=scrapBox(p,img);if(!rect)return null;
    const {x,y,w,h}=rect; c.save();
    const sprig=p.scrap==='asset:field-sprig';
    if(sprig){
      c.shadowColor='#3d362d39';c.shadowOffsetX=.5;c.shadowOffsetY=1.1;c.shadowBlur=1.4;
    }else{
      c.shadowColor='#382d244d';c.shadowOffsetX=1.5;c.shadowOffsetY=2.6;c.shadowBlur=3.5;c.fillStyle='#f8f4e5';c.fillRect(x-2.5,y-2.5,w+5,h+5);c.shadowColor='transparent';
    }
    c.drawImage(img,x,y,w,h);c.shadowColor='transparent';
    c.translate(x+w*(sprig ? .21 : .52),sprig ? y+h*.73 : y-.5);c.rotate(sprig ? .53 : -.075);
    const tapeWidth=sprig?clamp(w*.21,16,28):clamp(w*.57,19,48);
    c.fillStyle=({cream:'#decfa4aa',mint:'#b2c8b5b8',rose:'#dcb3b0af'})[p.tape]||'#decfa4aa';
    c.beginPath();c.moveTo(-tapeWidth/2,-5);c.lineTo(tapeWidth/2-1,-5.3);c.lineTo(tapeWidth/2,3);c.lineTo(tapeWidth/2-2,6);c.lineTo(-tapeWidth/2,5.3);c.lineTo(-tapeWidth/2+1,1);c.closePath();c.fill();
    c.strokeStyle='#fff9dc50';c.lineWidth=.65;c.beginPath();c.moveTo(-tapeWidth/2+1,-4);c.lineTo(tapeWidth/2-2,-4.2);c.stroke();c.restore();
    return {x:x-4,y:y-8,w:w+8,h:h+13};
  }
  function avoidScrap(x,y,w,h,rect){
    if(!rect||x+w<=rect.x||x>=rect.x+rect.w||y+h<=rect.y||y>=rect.y+rect.h)return [x,y];
    const options=[[x,rect.y-h-5],[x,rect.y+rect.h+5],[rect.x-w-5,y],[rect.x+rect.w+5,y]]
      .filter(([l,t])=>l>=9&&l+w<=378&&t>=7&&t+h<=472);
    if(!options.length)return [x,y];
    return options.sort((a,b)=>Math.hypot(a[0]-x,a[1]-y)-Math.hypot(b[0]-x,b[1]-y))[0];
  }
  function annotations(c,p,t,scrapRect){
    for(const note of p.notes||[]){
      c.save();c.font='16px '+handFamily;const lines=wrapped(c,note.text,160,3);const w=Math.max(1,...lines.map(text=>c.measureText(text).width));
      const x=Math.max(13,Math.min(370-w,384*note.x)),y=Math.max(24,Math.min(463-(lines.length-1)*20,480*note.y));
      const [left,top]=avoidScrap(x,y-14,w,lines.length*20,scrapRect);
      c.translate(left,top+14);c.rotate(-.026);c.fillStyle=note.color;rows(c,lines,0,0,20);c.restore();
    }
    for(const s of p.stickers||[])stamp(c,s.type,384*s.x,480*s.y,1.04,t,s.fields);
    for(const line of p.strokes||[]){
      if(!line.points?.length)continue;c.lineWidth=2.6;c.strokeStyle=line.color;c.fillStyle=line.color;c.lineJoin='round';c.lineCap='round';
      c.beginPath();line.points.forEach(([x,y],i)=>i?c.lineTo(x*384,y*480):c.moveTo(x*384,y*480));c.stroke();
      if(line.points.length===1){c.beginPath();c.arc(line.points[0][0]*384,line.points[0][1]*480,1.3,0,7);c.fill();}
    }
  }
  const stockFor={scene:'field-grid',post:'field-plain',verse:'field-ruled'};
  const viewable=m=>['photo','video','live'].includes(m?.type);
  function visuals(m){
    if(!m)return [];
    const items=(m.attachments||[]).filter(a=>viewable({type:a.kind})&&a.file)
      .map(a=>({...a,type:a.kind,title:m.title,name:a.name||m.title}));
    if(viewable(m)&&(!m.file||!items.some(a=>a.file===m.file)))items.unshift(m);
    return items;
  }
  function leafMedia(leaf){
    const source=getMoment(leaf),items=visuals(source);
    return items.find(m=>leaf?.visualFile&&m.file===leaf.visualFile)||items[0];
  }
  function leafAudio(leaf){
    if(leaf?.audioMomentId===null)return null;
    const moment=leaf?.audioMomentId?(getMoment({momentId:leaf.audioMomentId})||leaf.audioSource):getMoment(leaf);
    if(moment?.type==='audio')return moment;
    const attached=moment?.attachments?.find(a=>a.kind==='audio'&&a.file);
    if(attached)return {...moment,...attached,type:'audio',id:moment.id,title:attached.name||moment.title};
    if(moment?.credit==='demo-sound'&&moment.soundClip==='demo-shore'&&(leaf.audioMomentId||leaf.soundClip===moment.soundClip))return {...moment,clip:moment.soundClip};
    if(moment?.credit==='demo-yunnan-birds'&&moment.soundClip==='demo-yunnan-birds'&&(leaf.audioMomentId||leaf.soundClip===moment.soundClip))return {...moment,clip:moment.soundClip};
    return null;
  }
  function leafCredit(leaf){
    const moment=getMoment(leaf),media=leafMedia(leaf);
    if(!moment||media?.file||moment.file)return '';
    if(media?.clip==='demo-erhai-film'||['demo-erhai-boat','demo-erhai-shore'].includes(media?.cover))return 'demo-erhai';
    if(media?.clip==='demo-bridge-live')return 'demo-xizhou';
    if(['bluevalley','xy-valley-poster'].includes(media?.cover)||media?.clip==='xy-valley-film')return 'demo-valley';
    if(['shaxi','xy-shaxi-photo'].includes(media?.cover))return 'demo-shaxi';
    const clip=leafAudio(leaf)?.clip;
    return clip==='demo-yunnan-birds'?'demo-yunnan-birds':clip==='demo-shore'?'demo-sound':'';
  }
  function mountPlayer(host,canvas,book,index,audioHost){
    JournalPlayer.mount(host,canvas);
    const leaf=book?.pages[index];if(!leaf||!host.matches('.rr-page,.fs-leaf,.jr-page-wrap'))return;
    const audio=leafAudio(leaf),credit=leafCredit(leaf);
    const inRoom=host.matches('.rr-page');
    const parent=inRoom?audioHost:host;
    if(!parent)return;
    parent.querySelector(':scope > .jr-folio-media')?.remove();
    if(inRoom&&!audio)return;
    if(!audio&&!credit)return;
    const bar=document.createElement('div');bar.className='jr-folio-media';
    bar.dataset.noPageTurn='true';
    if(audio){
      if(window.RoamindRecorder){
        RoamindRecorder.mount(bar,{...audio,id:audio.id||leaf.momentId||leaf.id,title:audio.title||leaf.title||'本页录音'},{bookId:book.id,showMemo:false,inline:inRoom});
      }else{
      const title=document.createElement('b');title.textContent=credit==='demo-yunnan-birds'?'云南村边 · 鸟鸣实录':credit==='demo-sound'?'湖岸风声 · 原创合成':'本页录音';bar.append(title);
      const el=document.createElement('audio');el.setAttribute('aria-label',title.textContent);el.controls=true;el.preload='none';
      el.onplay=()=>document.querySelectorAll('audio,video').forEach(other=>{if(other!==el&&!other.paused)other.pause()});
      el.onerror=()=>setFeedback(title,'录音暂时无法读取','error');
      if(audio.file)fileURL(audio.file).then(url=>{if(bar.isConnected)el.src=url}).catch(()=>setFeedback(title,'本机没有找到这段录音','error'));
      else el.src=mediaArt[audio.clip]||'';bar.append(el);
      }
    }
    if(credit&&!inRoom){
      const link=document.createElement('a');link.href='旅行影像来源.html#'+credit;link.target='_blank';link.rel='noopener';link.textContent='素材署名';bar.append(link);
    }
    parent.append(bar);
  }
  async function paint(canvas,book,p=null,index=0,purpose='page',resolution=768){
    if(!canvas)return;
    const token={};paints.set(canvas,token);
    if(purpose==='cover')delete canvas.dataset.ready;
    const theme=themeFor(book);let leaf=purpose==='cover'?null:p;
    let coverLayer=purpose==='cover'?(p||book.coverDesign):null;
    const subject=leaf?leafMedia(leaf):null;
    const chosenCover=!leaf&&window.PlanIndex?.selectedCover?.(book);
    const frontPage=chosenCover&&(book.pages||[]).find(page=>page.momentId===chosenCover.momentId);
    const materialSource=value=>value?.startsWith('asset:')?mediaArt[value.slice(6)]||'':value||'';
    const scene=FieldPaint.paperScene(book,leaf);
    const [cover,paper,photo,accentPhoto,materialImages,sceneImage,cotton,coverSnapshot]=await Promise.all([
      imageOf(leaf?'':asset(theme)),imageOf(leaf?mediaArt[stockFor[leaf.layout]||'field-plain']:''),
      shareImage(subject).then(imageOf),imageOf(materialSource(leaf?.scrap)),Promise.all((leaf?.materials||[]).map(m=>imageOf(materialSource(m.src)))),
      imageOf(leaf&&scene!=='plain'?mediaArt[FieldPaint.paperScenes[scene].art]:''),imageOf(mediaArt['paper-cotton']),imageOf(chosenCover?.src),
      (coverLayer||leaf)&&JournalStudio.loadPageKeepsakes(coverLayer||leaf),
      document.fonts.load('22px '+handFamily,[book.title,book.place,p?.title,p?.text,p?.place,p?.date,book.summary,...(p?.notes||[]).map(n=>n.text)].filter(Boolean).join('')).catch(()=>{})
    ]);
    if(paints.get(canvas)!==token)return;
    canvas.width=resolution;canvas.height=Math.round(resolution*1.25);
    const ctx=canvas.getContext('2d');ctx.textBaseline='alphabetic';
    const original=leaf&&getMoment(leaf);
    const paperAge=leaf&&(!leaf.momentId||original?.type==='text')?MemoryStock.stock(original||leaf):null;
    const autoHeading=original?.type==='text'&&leaf.title===original.title&&original.title===original.body?.trim().split(/\r?\n/)[0]?.slice(0,46)&&leaf.text===original.body?.slice(0,160);
    const pageArt={book,page:autoHeading?{...leaf,title:''}:leaf,index,theme,cover,paper,photo,sceneImage,cotton,coverSnapshot,frontPage,accentPhoto:null,photoInset:null,paperAge,
      handFont:handFamily,width:384,height:480,sample:!!leaf&&leaf.id===book.id+'-page-'+index&&!!sampleMoments[book.id]};
    let geometry=null,objects=[];
    function draw(c,frame){
      const current={...pageArt,page:leaf&&autoHeading?{...leaf,title:''}:leaf,ctx:c,frame,deferMedia:!!(leaf&&window.JournalStudio&&!coverLayer)};let base=[];
      if(leaf&&window.JournalStudio&&(leaf.studioVersion>=2||leaf.colorTheme||!['scene','post','verse'].includes(leaf.layout)))base=JournalStudio.paint(current);
      else FieldPaint.paint(current);
      if(coverLayer)return JournalStudio.annotate(c,coverLayer,JournalStudio.palette(coverLayer));
      if(leaf&&window.JournalStudio){
        const annotated=JournalStudio.annotate(c,leaf,JournalStudio.palette(leaf),{scrap:accentPhoto,materials:materialImages,media:current.deferredMedia||null});
        if(!current.deferredMedia&&!base.length&&geometry&&!leaf.hideMedia)base=[{x:geometry.cx,y:geometry.cy,w:geometry.width,h:geometry.height,rotation:geometry.angle||0,scale:1,key:'media',label:'本页影像'}];
        return [...base,...annotated];
      }
      if(leaf){const rect=pasteScrap(c,leaf,accentPhoto);annotations(c,leaf,theme,rect)}return base;
    }
    function redraw(next=coverLayer||leaf,selection=''){
      if(purpose==='cover')coverLayer=next;else leaf=next;
      ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);ctx.setTransform(resolution/384,0,0,resolution/384,0,0);ctx.textBaseline='alphabetic';
      geometry=null;objects=draw(ctx,(_,shape)=>{geometry=shape});if(selection&&window.JournalStudio)JournalStudio.selection(ctx,objects.find(f=>f.key===selection));ctx.restore();return objects;
    }
    redraw();proofStates.set(canvas,{redraw,get objects(){return objects}});
    // Rebuild only the ink, pasted corners and papers above the moving photograph.
    // A paused, exported or printed page always retains its own unmodified still.
    const playable=leaf&&geometry&&['video','live'].includes(subject?.type);
    JournalPlayer.remember(canvas,playable?{frame:geometry,media:subject,makeOverlay(){
      const top=document.createElement('canvas');top.width=canvas.width;top.height=canvas.height;
      const c=top.getContext('2d');c.scale(top.width/384,top.width/384);
      draw(c,c=>{c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,top.width,top.height);c.restore()});
      return top;
    }}:null);
    if(!leaf)canvas.dataset.coverTemplate=book.template;
    canvas.dataset.ready='true';return canvas;
  }
  function previewCanvas(label,extra=''){return '<canvas class="jr-leaf '+extra+'" role="img" aria-label="'+esc(label)+'"></canvas>';}
  function icon(name){
    const icons={shelf:'▥',prev:'‹',next:'›',plus:'＋',eye:'↗',edit:'✎',mark:'◎',star:'✧',ticket:'▧',sun:'☼',smile:'☺',heart:'♡'};
    return '<span class="jr-icon" aria-hidden="true">'+(icons[name]||'')+'</span>';
  }
  function action(id,label,kind=''){return '<button type="button" class="jr-button '+kind+'" data-jr="'+id+'">'+label+'</button>';}
  function choice(id,label,value){return '<button type="button" data-jr-layout="'+id+'" aria-pressed="'+(id===value)+'"><canvas data-jr-choice-proof="'+id+'" width="68" height="85" aria-hidden="true"></canvas><span>'+label+'</span></button>';}
  const printedDate=book=>book.startDate?book.startDate.replaceAll('-','.'):'日期待填';
  function shelfRail(){
    const rail=document.getElementById('ltRail');if(!rail)return;
    rail.setAttribute('aria-label','手账书架，选择手账册');rail.classList.add('jr-rail');
    const overview=active?.view==='shelf'&&!active.focused;
    rail.innerHTML='<button type="button" class="jr-overview-key" data-jr-overview aria-current="'+overview+'" aria-label="查看全部手账"><i aria-hidden="true"></i><span>总览</span></button>'+journals().map(b=>'<button type="button" class="jr-spine" aria-current="'+(!overview&&selected===b.id)+'" aria-label="'+esc(b.title+'，出发日期 '+printedDate(b))+'" data-jr-book="'+esc(b.id)+'">'+previewCanvas(b.title+'的缩略封面')+'<b>'+esc(b.title)+'</b><time datetime="'+esc(b.startDate||'')+'">'+esc(printedDate(b))+'</time></button>').join('');
    rail.querySelector('[data-jr-overview]').onclick=()=>active?.goto('shelf',selected);
    function pick(b){if(!b||!active)return;selected=b.dataset.jrBook;active.goto(active.view==='detail'?'detail':'shelf',selected,true);}
    rail.querySelectorAll('[data-jr-book]').forEach(b=>{b.onclick=()=>pick(b);const cv=b.querySelector('canvas');if(cv)paint(cv,get(b.dataset.jrBook),null,0,'cover',96)});
    if(rail.dataset.jrScrub)return;rail.dataset.jrScrub='1';let drag=null;
    rail.onpointerdown=e=>{if(!e.target.closest('[data-jr-book]'))return;drag={y:e.clientY,id:e.pointerId,changed:false};};
    rail.onpointermove=e=>{if(!drag||drag.id!==e.pointerId||Math.abs(e.clientY-drag.y)<12)return;const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-jr-book]');if(b&&b.dataset.jrBook!==selected){drag.changed=true;window.RoamindTactile?.dialTick?.();pick(b);}};
    rail.onpointerup=rail.onpointercancel=()=>{drag=null;};
  }
  function flip(el,dir,oldLeaf){
    if(!el?.animate||matchMedia('(prefers-reduced-motion: reduce)').matches||!oldLeaf?.width)return;
    const sheet=el.parentElement;
    if(!sheet)return;
    sheet.querySelector('.jr-turning')?.remove();
    const previous=document.createElement('canvas');previous.width=oldLeaf.width;previous.height=oldLeaf.height;
    previous.getContext('2d').drawImage(oldLeaf,0,0);previous.className='jr-turning';previous.ariaHidden='true';
    sheet.append(previous);
    const direction=dir>0?1:-1,side=direction>0?'0%':'100%';
    previous.style.transformOrigin=side+' 52%';
    const motion=previous.animate([{transform:'perspective(900px) rotateY(0)',filter:'brightness(1)',opacity:1},
      {transform:'perspective(900px) rotateY('+direction*-30+'deg)',filter:'brightness(.82)',opacity:1,offset:.44},
      {transform:'perspective(900px) rotateY('+direction*-85+'deg)',filter:'brightness(.88)',opacity:.12}],
      {duration:405,easing:'cubic-bezier(.32,.06,.24,.98)',fill:'both'});
    motion.onfinish=motion.oncancel=()=>previous.remove();
  }
  function swipe(el,fn){
    let pt=null;
    el.addEventListener('pointerdown',e=>{pt={id:e.pointerId,x:e.clientX,y:e.clientY}});
    el.addEventListener('pointerup',e=>{if(pt&&pt.id===e.pointerId){const dx=e.clientX-pt.x,dy=e.clientY-pt.y;if(Math.abs(dx)>36&&Math.abs(dx)>1.45*Math.abs(dy)){el.dataset.swiped=String(performance.now());fn(dx<0?1:-1);}}pt=null;});
    el.addEventListener('pointercancel',()=>{pt=null});
    el.addEventListener('click',e=>{if(performance.now()-(+el.dataset.swiped||-1000)<260){e.preventDefault();e.stopImmediatePropagation();}},true);
    el.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();fn(e.key==='ArrowRight'?1:-1)}};
  }
  const coverDraftKey='roamind.new-book-cover.v1';
  const coverEditDraftPrefix='roamind.book-cover-draft.v1.';
  function coverDecoration(design){return {stickers:clone(Array.isArray(design?.stickers)?design.stickers:[])}}
  function coverFields(book){return {template:book.template,...(book.coverDesign?{coverDesign:coverDecoration(book.coverDesign)}:{}),title:String(book.title||''),startDate:String(book.startDate||''),destinations:places(book.destinations||[]),pendingDestination:String(book.pendingDestination||'')}}
  function coverDraftAt(key){
    try{const value=JSON.parse(localStorage.getItem(key)||'null');if(value&&Object.hasOwn(themes,value.template)&&typeof value.title==='string')return coverFields(value)}catch{}
    return null;
  }
  function existingCoverDraft(id){const source=get(id);if(!source)return null;const draft=coverDraftAt(coverEditDraftPrefix+id);return {...clone(source),...draft,...(draft?{place:draft.destinations.join(' · ')}:{})}}
  function blankBook(id){
    const base=get(id)||get('dianxi'),now=new Date();
    const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const draft={id:'local-'+uid(),trip:'',place:'',destinations:[],startDate:today,template:base?.template||'lake',pages:[],summary:'',title:''};
    const saved=coverDraftAt(coverDraftKey);if(saved){Object.assign(draft,saved);draft.place=draft.destinations.join(' · ')}
    return draft;
  }
  function mount(holder,o){
    holder.className='bk-host jr-host';
    const s={holder,o,view:o.view||'shelf',id:o.id||selected,draft:null,route:null};
    s.goto=(view,id,focused=false)=>{
      const go=()=>{s.coverSession?.cleanup();s.coverSession=null;
        s.view=view;s.focused=view==='shelf'&&focused;s.id=get(id)?id:selected;s.draft=null;if(view==='create')s.draft=blankBook(id);if(view==='edit')s.draft=existingCoverDraft(s.id);
        if(view==='shelf'||view==='detail')selected=s.id;
        o.onChange?.({view,id:s.id});
      };
      const navigate=()=>{if(s.coverSession?.active)return s.coverSession.leave('book-navigation').then(allowed=>{if(allowed&&active===s)go()});go()};
      return view==='create'||view==='edit'?userAction({action:view==='create'?'create-book':'edit-book',id:get(id)?id:s.id},navigate):navigate();
    };
    if(s.view==='create')s.draft=blankBook(s.id);if(s.view==='edit')s.draft=existingCoverDraft(s.id);
    active=s;return {show:s.goto,setTrip:()=>s.goto('shelf',s.id),setMoments:()=>render(s),close:()=>{s.coverSession?.cleanup();holder.replaceChildren();}};
  }
  function decorate(holder,o){
    const s=active;if(!s||s.holder!==holder)return;if(o.route)return;
    const route=holder.querySelector('[data-ref-route]');if(route?.onclick)s.route=route.onclick;
    render(s);
  }
  function shelfHead(s,b,books){
    if(s.focused)return '<header class="jr-shelf-head"><div class="jr-shelf-title"><button type="button" class="jr-return-library" data-jr="shelf">‹ 全部手账</button><h2>'+esc(b.title)+'</h2></div><div class="jr-shelf-actions">'+(window.ClientFolio?action('collab','同行','jr-ghost'):'')+action('new','新建手账','jr-solid')+'</div></header>';
    const count=books.length,pages=books.reduce((total,book)=>total+(book.pages?.length||0),0);
    const art=typeof mediaArt==='object'&&mediaArt['atelier-journal'];
    const primary=action(s.managing?'manage':'new',RoamindUI.icon(s.managing?'check':'plus',17)+(s.managing?'完成管理':'新建手账'),'jr-solid');
    const illustration=art?'<img class="jr-shelf-art" alt="" width="160" height="140" decoding="async" src="'+esc(art)+'">':'';
    const tools=!s.managing?(window.ClientFolio?action('collab',RoamindUI.icon('people',16)+'同行','jr-ghost'):'')+(count?action('manage',RoamindUI.icon('settings',16)+'管理','jr-ghost'):''):'';
    let resumeBar='';
    if(!s.managing&&books.length){
      let targetBook=null,targetPage=0;
      for(const bk of books){
        try{
          const bm=localStorage.getItem('roamind.reading.bookmark.'+bk.id);
          if(bm){
            const idx=(bk.pages||[]).findIndex(p=>p.id===bm);
            if(idx>=0){targetBook=bk;targetPage=idx;break}
          }
        }catch{}
      }
      if(!targetBook){targetBook=books[0];targetPage=0}
      if(targetBook&&targetBook.pages?.length){
        const pg=targetBook.pages[targetPage];
        resumeBar='<button type="button" class="jr-resume-pill" data-jr="open" data-jr-open-book="'+esc(targetBook.id)+'" data-jr-open-page="'+targetPage+'">'+
          '<span class="jr-resume-dot" aria-hidden="true"></span>'+
          '<span class="jr-resume-copy"><b>继续翻阅 · '+esc(targetBook.title)+'</b><small>第 '+(targetPage+1)+' 页'+(pg?.title?' · '+esc(pg.title):'')+'</small></span>'+
          '<span class="jr-resume-go" aria-hidden="true">翻开 ›</span></button>';
      }
    }
    return '<header class="jr-shelf-head jr-library-head"><div class="jr-shelf-scene"><div class="jr-shelf-title"><h2>手账书架</h2><p>'+count+' 册 · '+pages+' 页</p>'+primary+'</div>'+illustration+'</div>'+resumeBar+
      (count||tools?'<div class="jr-library-bar"><h3>'+(s.managing?'管理手账':'全部手账')+'</h3><div class="jr-shelf-actions">'+tools+'</div></div>':'')+'</header>';
  }
  function emptyShelf(s){
    const h=s.holder;s.managing=false;s.focused=false;shelfRail();
    h.classList.add('jr-host');h.dataset.view='shelf';h.dataset.focused='false';h.dataset.managing='false';
    h.innerHTML=shelfHead(s,null,[])+'<section class="jr-shelf-empty"><strong>还没有手账</strong><p>新建手账后，可从片刻中添加照片、录音和文字。</p></section>';
    h.onclick=e=>{const id=e.target.closest('button')?.dataset.jr;if(id==='new')s.goto('create',s.id);if(id==='collab')window.ClientFolio?.open()};
  }
  function overviewTile(book,managing=false){
    const places=(book.destinations||[]).join(' · ')||book.place||'';
    const count=(book.pages||[]).length;
    const meta=[places,printedDate(book)].filter(Boolean).join(' · ');
    const card='<button class="jr-cover-tile jr-volume" type="button" data-jr="'+(managing?'cover-item':'open')+'" data-jr-open-book="'+esc(book.id)+'" aria-label="'+(managing?'编辑':'翻开')+esc(book.title)+'"><span class="jr-volume-image">'+previewCanvas(book.title+'的封面')+'<i class="jr-volume-ribbon" aria-hidden="true"></i></span><span class="jr-volume-caption"><span class="jr-volume-head"><strong>'+esc(book.title)+'</strong><em class="jr-volume-pages">'+count+' 页</em></span>'+(meta?'<small>'+esc(meta)+'</small>':'')+'</span></button>';
    if(!managing)return card;
    return '<div class="jr-volume-card">'+card+'<div class="jr-volume-manage"><button type="button" data-jr-edit-book="'+esc(book.id)+'">编辑资料</button><button type="button" data-jr-delete-book="'+esc(book.id)+'">删除</button></div></div>';
  }
  function render(s=active){
    if(!s?.holder.isConnected)return;
    const {holder:h,view}=s;const b=get(s.id)||get(selected)||list()[0];
    if(!b&&view==='shelf'){emptyShelf(s);return}if(!b)return;
    shelfRail();h.classList.add('jr-host');h.dataset.view=view;h.dataset.focused=String(!!s.focused);h.dataset.managing=String(!!s.managing);
    if(view==='create'||view==='edit'){s.managing=false;renderCover(s);return;}
    if(view==='shelf'&&!s.focused){
      const shelfBooks=journals();
      if(!shelfBooks.length){
        emptyShelf(s);return;
      }else{
        h.innerHTML=shelfHead(s,b,shelfBooks)+'<div class="jr-library-grid">'+shelfBooks.map(item=>overviewTile(item,!!s.managing)).join('')+'</div>';
        h.querySelectorAll('[data-jr-open-book]').forEach(tile=>paint(tile.querySelector('canvas'),get(tile.dataset.jrOpenBook),null,0,'cover',440));
      }
    }else if(view==='shelf'){
      h.innerHTML=shelfHead(s,b)+
        '<button class="jr-cover-tile" type="button" data-jr="open" aria-label="翻开'+esc(b.title)+'">'+previewCanvas(b.title+'的封面')+'</button>'+
        '<div class="jr-shelf-foot"><div><small>'+(b.fieldSample?'示例手账 · ':'')+esc(b.place)+'</small><strong>'+esc(b.title)+'</strong></div>'+action('open','翻开手账 '+icon('next'),'jr-solid')+'</div>'+
        '<div class="jr-chapters">'+b.pages.slice(0,3).map((p,i)=>'<button data-jr-page="'+i+'"><em>'+String(i+1).padStart(2,'0')+'</em><span>'+esc(p.title)+'</span> ›</button>').join('')+'</div>';
      paint(h.querySelector('canvas'),b,null,0,'cover');
      swipe(h.querySelector('.jr-cover-tile'),delta=>{const books=journals(),i=books.findIndex(x=>x.id===b.id),to=books[i+delta];if(to){s.goto('shelf',to.id,true);}});
    }else{
      const n=b.pages.length;const i=Math.min(Math.max(0,pagePositions.get(b.id)||0),Math.max(0,n-1));const pg=b.pages[i];
      if(!pg||!window.ReadingRoom){
        h.innerHTML='<nav class="jr-toolbar rm-bookbar">'+action('shelf','‹ 书架')+action('cover','编辑封面')+(s.route?'<button data-jr="route" data-ref-route>路线手记</button>':'')+action('share-book','分享手账','jr-sharebook')+'</nav>'+
          (pg?'<div class="jr-page-wrap" tabindex="0" aria-label="手账内页，可左右翻页">'+previewCanvas([pg.title,pg.text,pg.place].filter(Boolean).join('。'))+'</div><div class="jr-pager"><button data-jr="prev" aria-label="上一页" '+(!i?'disabled':'')+'>‹</button><span><b>'+String(i+1).padStart(2,'0')+'</b> / '+String(n).padStart(2,'0')+'</span><button data-jr="next" aria-label="下一页" '+(i>=n-1?'disabled':'')+'>›</button>'+action('spread','摊开两页')+'</div>':'<div class="jr-empty"><h2>还没有书页</h2><p>从片刻添加内容，或新建空白页。</p></div>')+
          '<div class="jr-actions">'+(pg?action('editpage',icon('edit')+' 编辑本页','jr-solid'):'')+action('add',icon('plus')+' 添加书页',pg?'':'jr-solid')+'</div>'+
          '<div class="jr-tail">'+action('journey-plan','行程安排')+action('summary','导出与打印 '+icon('eye'))+action('recorder','录音机外观')+(pg?.momentId?action('source','查看原片刻'):'')+'</div>'+
          (undoAppend?.bookId===b.id?'<div class="jr-toastrow">已将片刻另起一页。'+action('undo','撤销入册')+'</div>':'');
        if(pg){
          const host=h.querySelector('.jr-page-wrap'),canvas=host.querySelector('canvas');
          paint(canvas,b,pg,i).then(()=>JournalPlayer.mount(host,canvas));swipe(host,d=>turn(s,d));
        }
      }
    }
    h.onclick=e=>{
      const btn=e.target.closest('button');if(!btn)return;const a=btn.dataset.jr;
      if(btn.dataset.jrEditBook){s.managing=false;s.goto('edit',btn.dataset.jrEditBook);return;}
      if(btn.dataset.jrDeleteBook){confirmRemove(btn.dataset.jrDeleteBook,{kind:'book',onRemoved:()=>{if(!journals().length)s.managing=false;render(s)}});return;}
      if(btn.dataset.jrPage!==undefined){pagePositions.set(b.id,+btn.dataset.jrPage);s.goto('detail',b.id);return;}
      if(a==='manage'){s.managing=!s.managing;render(s);return;}
      if(a==='cover-item'){s.managing=false;s.goto('edit',btn.dataset.jrOpenBook||b.id);return;}
      if(a==='open'){const old=btn.querySelector('canvas')||h.querySelector('.jr-cover-tile canvas');const targetId=btn.dataset.jrOpenBook||b.id;if(btn.dataset.jrOpenPage!==undefined)pagePositions.set(targetId,+btn.dataset.jrOpenPage);s.goto('detail',targetId);if(!window.ReadingRoom)flip(h.querySelector('.jr-page-wrap canvas'),1,old);}
      if(a==='collab')window.ClientFolio?.open();if(a==='shelf'){s.managing=false;s.goto('shelf',b.id);}if(a==='new'){s.managing=false;s.goto('create',b.id);}if(a==='cover')s.goto('edit',b.id);
      if(a==='delete-book'){confirmRemove(b.id,{kind:'book',onRemoved:()=>{s.managing=false;s.goto('shelf',journals()[0]?.id||'')}});return;}
      if(a==='prev'||a==='next')turn(s,a==='prev'?-1:1);
      if(a==='route')s.route?.();if(a==='source'){const p=b.pages[pagePositions.get(b.id)||0];if(getMoment(p))openMoment(p.momentId);else toast('原片刻已移除，手账文字仍在本页',undefined,'warning');}
      if(a==='spread')window.FieldSpread?.open(b,pagePositions.get(b.id)||0,to=>{pagePositions.set(b.id,to);render(s)});
      if(a==='editpage')editPage(b,pagePositions.get(b.id)||0);
      if(a==='add')pickSource(b);
      if(a==='summary')showSummary(b);
      if(a==='share-book')RoamindShare.open({kind:'book',id:b.id,back:()=>closeSheet()});
      if(a==='journey-plan')enterPlan(b.id);
      if(a==='recorder')recorderSettings(b.id);
      if(a==='undo')undo(b);
    };
    if(view==='detail'&&b.pages.length){
      window.ReadingRoom?.mount({holder:h,book:b,index:Math.min(Math.max(0,pagePositions.get(b.id)||0),b.pages.length-1),setIndex:at=>pagePositions.set(b.id,at),hasRoute:Boolean(s.route),hasUndo:undoAppend?.bookId===b.id});
      h.querySelector('.rr-menu-manage .rr-menu-group')?.insertAdjacentHTML('beforeend',action('recorder','录音机外观'));
    }
  }
  function turn(s,delta){
    const b=get(s.id);if(!b)return;const current=pagePositions.get(b.id)||0;const next=Math.min(b.pages.length-1,Math.max(0,current+delta));
    if(next===current||next<0)return;const old=s.holder.querySelector('.jr-page-wrap canvas');pagePositions.set(b.id,next);render(s);flip(s.holder.querySelector('.jr-page-wrap canvas'),delta,old);
  }
  function renderCover(s){
    s.coverSession?.cleanup();
    const h=s.holder,b=s.draft||(s.view==='create'?blankBook(s.id):existingCoverDraft(s.id));s.draft=b;
    b.destinations=[...(b.destinations||[])];
    const sourceAtOpen=get(s.id),initial=coverFields(s.view==='create'?{...b,coverDesign:null,title:'',destinations:[],pendingDestination:'',template:sourceAtOpen?.template||'lake'}:sourceAtOpen||b);
    let sourceStamp=JSON.stringify(coverFields(sourceAtOpen||{})),baseline=JSON.stringify(initial),saving=false,exitGranted=false,pendingExit=null,focusFrame=0,disposed=false,detachObserver=null;
    const ui=name=>window.RoamindUI?.icon(name,18)||'';
    h.innerHTML='<nav class="jr-toolbar">'+action('cancel',ui('arrow')+' 返回')+'</nav><form class="jr-coverform">'+
      '<label>手账名称<input name="name" maxlength="60" required value="'+esc(b.title)+'" placeholder="填写手账名称"></label>'+
      '<p class="jr-cover-name">当前封面 · <span data-current-cover-name></span></p><button type="button" class="jr-cover-picker-open" data-cover-picker aria-haspopup="dialog"><span class="jr-coverproof">'+previewCanvas('自定义封面预览')+'</span><span class="jr-choose-cover">更换封面</span>'+ui('arrow')+'</button>'+
      '<button type="button" class="jr-button jr-cover-design" data-cover-design aria-haspopup="dialog">'+ui('layers')+' 装饰封面</button>'+
      '<label><span>旅行开始日期 <small>选填</small></span><input name="startDate" type="date" value="'+esc(b.startDate||'')+'"></label>'+
      '<div class="jr-places"><label for="jr-destinations">旅途地点</label><div class="jr-place-chips" aria-live="polite"></div><div class="jr-place-add"><input id="jr-destinations" name="destinations" maxlength="180" placeholder="城市、村镇或沿途地点"><button type="button" data-jr-add-place>添加</button></div></div>'+
      '<footer class="jr-cover-actions"><small class="ui-status" data-jr-save-status role="status" data-tone="neutral" aria-live="polite"></small><div><button class="jr-button jr-solid" type="submit">'+(s.view==='create'?'创建手账':'保存资料')+'</button><button type="button" class="jr-button" data-open-book'+(s.view==='create'?' disabled hidden':'')+'>翻开手账</button></div>'+(s.view==='edit'?'<button type="button" class="jr-cover-danger" data-jr-delete-current>删除这本手账</button>':'')+'</footer></form>';
    const f=h.querySelector('form'),chosen=f.querySelector('.jr-place-chips'),submit=f.querySelector('[type=submit]'),feedback=f.querySelector('[role=status]'),view=f.querySelector('[data-open-book]');
    const draftKey=()=>s.view==='create'?coverDraftKey:coverEditDraftPrefix+s.id;
    const snapshot=()=>coverFields({...b,title:f.elements.name.value,startDate:f.elements.startDate.value,pendingDestination:f.elements.destinations.value});
    const hasChanges=()=>JSON.stringify(snapshot())!==baseline;
    function sync(){const unchanged=!hasChanges();submit.disabled=saving||s.view!=='create'&&unchanged;submit.dataset.tone=s.view!=='create'&&unchanged?'success':'pending';submit.innerHTML=ui('check')+(s.view!=='create'&&unchanged?'已保存':s.view==='create'?'创建手账':'保存资料');view.innerHTML=ui('book')+' 翻开手账';view.hidden=s.view==='create';f.setAttribute('aria-busy',String(saving));}
    function changed(){exitGranted=false;s.draft=b;b.pendingDestination=f.elements.destinations.value;setFeedback(feedback,'','neutral');sync()}
    function writeDraft(){try{localStorage.setItem(draftKey(),JSON.stringify(snapshot()));return true}catch{return false}}
    function onHide(){if(!disposed&&!exitGranted&&f.isConnected&&hasChanges())writeDraft()}
    function revealFocusedField(){
      cancelAnimationFrame(focusFrame);focusFrame=requestAnimationFrame(()=>{
        focusFrame=0;const field=document.activeElement,viewport=window.visualViewport;
        if(disposed||!f.isConnected||active!==s||pendingExit||document.querySelector('#ltDialog')?.open||!f.contains(field)||!field.matches('input')||viewport&&Math.abs(viewport.scale-1)>.02)return;
        const scroller=h.closest('#ltMain');if(!scroller)return;
        const bounds=scroller.getBoundingClientRect(),footer=f.querySelector('.jr-cover-actions').getBoundingClientRect(),rect=field.getBoundingClientRect();
        const top=Math.max(bounds.top+8,viewport?.offsetTop||0),bottom=Math.min(bounds.bottom-8,footer.top-8,(viewport?.offsetTop||0)+(viewport?.height||innerHeight));
        if(bottom<=top)return;
        if(rect.top<top)scroller.scrollTop+=rect.top-top;
        else if(rect.bottom>bottom)scroller.scrollTop+=rect.bottom-bottom;
      });
    }
    function cleanup(){if(disposed)return;disposed=true;detachObserver?.disconnect();cancelAnimationFrame(focusFrame);focusFrame=0;window.removeEventListener('pagehide',onHide);window.removeEventListener('resize',revealFocusedField);window.visualViewport?.removeEventListener('resize',revealFocusedField)}
    function leave(){
      if(disposed||exitGranted||!f.isConnected||active!==s||!hasChanges())return Promise.resolve(true);
      if(pendingExit)return pendingExit;
      pendingExit=JournalEditor.confirmLeave({title:'手账资料还没保存',message:'名称、日期、地点和封面会一起保存。',isCurrent:()=>f.isConnected&&active===s,
        save:()=>saveCover()||feedback.textContent,
        draft:()=>writeDraft()||'草稿未能写入，修改仍在表单里。请返回编辑后检查本机空间。',
        discard:()=>{try{localStorage.removeItem(draftKey());return true}catch{return '草稿未能清除，请返回编辑后重试。'}}
      }).then(allowed=>{
        if(allowed){
          const committed=s.view==='create'?JSON.parse(baseline):coverFields(get(s.id)||JSON.parse(baseline));
          Object.assign(b,committed,{pendingDestination:''});b.place=b.destinations.join(' · ');
          f.elements.name.value=b.title;f.elements.startDate.value=b.startDate;f.elements.destinations.value='';
          baseline=JSON.stringify(snapshot());exitGranted=true;s.draft=null;setFeedback(feedback,'','neutral');showPlaces();proof();sync();
        }
        return allowed;
      }).finally(()=>{pendingExit=null});
      return pendingExit;
    }
    s.coverSession={leave,cleanup,hasChanges,get active(){return !disposed&&!exitGranted&&active===s&&f.isConnected&&hasChanges()}};
    detachObserver=new MutationObserver(()=>{if(!f.isConnected)cleanup()});detachObserver.observe(h.parentElement||document.body,{childList:true,subtree:true});
    window.addEventListener('pagehide',onHide);
    window.addEventListener('resize',revealFocusedField,{passive:true});window.visualViewport?.addEventListener('resize',revealFocusedField,{passive:true});
    f.addEventListener('focusin',revealFocusedField);
    f.oninput=changed;
    view.onclick=()=>s.goto('detail',s.id);
    f.elements.destinations.value=b.pendingDestination||'';
    function proof(){
      const preview={...b,title:b.title||'我的旅行'};
      paint(h.querySelector('.jr-coverproof canvas'),preview,null,0,'cover');
      const trigger=h.querySelector('[data-cover-picker]');trigger.dataset.selectedTheme=b.template;
      trigger.querySelector('.jr-choose-cover').textContent=s.view==='create'?'选择封面':'更换封面';
      f.querySelector('[data-current-cover-name]').textContent=themeFor(b).name;
    }
    function showPlaces(){
      chosen.innerHTML=b.destinations.map((p,i)=>'<button type="button" data-jr-drop-place="'+i+'" aria-label="移除'+esc(p)+'">'+esc(p)+' <span aria-hidden="true">×</span></button>').join('');
    }
    function addPlaces(){
      const box=f.elements.destinations,value=box.value.trim();if(!value)return;
      b.destinations=JourneyBooks.places([...b.destinations,...JourneyBooks.places(value)]);
      b.place=b.destinations.join(' · ');box.value='';showPlaces();proof();changed();
    }
    showPlaces();proof();sync();
    if(hasChanges())setFeedback(feedback,'已恢复上次未保存的草稿。','warning');
    f.elements.name.oninput=e=>{b.title=e.target.value;proof()};
    f.elements.startDate.oninput=e=>{b.startDate=e.target.value;proof()};
    f.elements.destinations.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();addPlaces()}};
    h.onclick=e=>{
      const el=e.target.closest('button');if(!el)return;
      if(el.dataset.jr==='cancel'){s.goto(s.view==='create'?'shelf':'detail',s.id);return}
      if(el.hasAttribute('data-jr-delete-current')){confirmRemove(s.id,{kind:'book',onRemoved:()=>{exitGranted=true;s.goto('shelf',journals()[0]?.id||'')}});return}
      if(el.hasAttribute('data-jr-add-place')){addPlaces();return}
      if(el.hasAttribute('data-jr-drop-place')){b.destinations.splice(Number(el.dataset.jrDropPlace),1);b.place=b.destinations.join(' · ');showPlaces();proof();changed();return}
      if(el.hasAttribute('data-cover-design')){editCoverDesign();return}
      if(el.hasAttribute('data-cover-picker')){
        chooseCover(b,key=>{
            b.template=key;proof();changed();setFeedback(feedback,'封面已选，保存手账资料后一起生效。','pending');return true;
          },{trigger:el});
      }
    };
    function editCoverDesign(){
      const creating=s.view==='create';
      const appearance=source=>JSON.stringify([source?.template,coverDecoration(source?.coverDesign)]);
      let expected=appearance(get(s.id));
      JournalEditor.open({
        book:b,page:{id:'cover',template:b.template,...coverDecoration(b.coverDesign)},coverThemes:themes,
        tool:'stamp',draftKey:'roamind.cover-art.v1.'+(creating?'new':s.id),coverAction:creating?'用于新手账':'保存封面',
        show:(title,html,ready,options)=>panelOf(title,html,ready,'J04',options.back,options),
        draw:(canvas,book,design,index,size)=>paint(canvas,{...book,template:design.template,title:book.title||'我的旅行'},design,0,'cover',size),
        repaint:(canvas,design,selected)=>proofStates.get(canvas)?.redraw(design,selected),objects:canvas=>proofStates.get(canvas)?.objects||[],
        commit(design){
          const next={template:design.template,coverDesign:coverDecoration(design)};
          if(creating){
            try{localStorage.setItem(draftKey(),JSON.stringify({...snapshot(),...next}))}catch{return {error:'封面未能存入新手账草稿，请检查本机空间后再试。'}}
          }else{
            const current=get(s.id);
            if(!current||expected!==appearance(current))return {error:'封面刚有其他修改。当前设计已暂存，请重新打开后核对。'};
            if(!persist({...current,...next}))return {error:'封面未能保存，请检查本机空间后再试。'};
            expected=appearance(get(s.id));
            sourceStamp=JSON.stringify(coverFields({...JSON.parse(sourceStamp),...next}));
            baseline=JSON.stringify(coverFields({...JSON.parse(baseline),...next}));
          }
          Object.assign(b,next);proof();changed();if(!creating){if(hasChanges())writeDraft();else try{localStorage.removeItem(draftKey())}catch{}}
          return {book:b,index:0};
        },
        close:()=>closeSheet(),onClose:()=>f.querySelector('[data-cover-design]')?.focus({preventScroll:true})
      });
    }
    function saveCover(){
      if(saving)return false;
      if(!f.reportValidity()){setFeedback(feedback,'请先填写手账名称，并检查日期。','warning');return false}
      addPlaces();b.title=f.elements.name.value.trim();b.startDate=f.elements.startDate.value;
      if(!b.title){setFeedback(feedback,'请填写手账名称。','warning');f.elements.name.focus();return false}
      const input={title:b.title,template:b.template,...(b.coverDesign?{coverDesign:coverDecoration(b.coverDesign)}:{}),startDate:b.startDate,destinations:b.destinations};
      const source=get(s.id);
      if(s.view!=='create'&&JSON.stringify(coverFields(source||{}))!==sourceStamp&&JSON.stringify(coverFields(source||{}))!==baseline){setFeedback(feedback,'手账资料刚有新修改，当前输入仍保留。请存为草稿后重新打开。','warning');return false}
      const unchanged=source&&source.title===input.title&&source.template===input.template&&source.startDate===input.startDate&&JSON.stringify(source.destinations)===JSON.stringify(input.destinations)&&JSON.stringify(source.coverDesign)===JSON.stringify(input.coverDesign);
      const previousDraftKey=draftKey();let saved=null;saving=true;sync();
      try{
        if(s.view==='create')saved=JourneyBooks.create(input);
        else if(source&&(unchanged||persist({...source,...input,place:b.destinations.join(' · ')})))saved=get(s.id);
        if(!saved){setFeedback(feedback,'未能保存，填写的内容仍在这里。请检查本机空间后重试。','error');return false}
        try{localStorage.removeItem(previousDraftKey)}catch{}
        if(s.view==='create'){
          s.view='edit';s.id=saved.id;selected=saved.id;b.id=saved.id;b.trip=saved.trip;h.dataset.view='edit';
          s.o.onChange?.({view:'edit',id:saved.id,update:true});proof();
        }
        f.elements.name.value=saved.title;b.title=saved.title;b.pendingDestination='';baseline=JSON.stringify(snapshot());sourceStamp=JSON.stringify(coverFields(saved));exitGranted=false;
        view.disabled=false;setFeedback(feedback,'手账资料已保存。','success');toast('手账资料已保存',undefined,'success');return true;
      }finally{saving=false;sync()}
    }
    f.onsubmit=e=>{e.preventDefault();saveCover()};
  }
  function panelOf(title,html,init,id,back,options={}){
    openSheet(title,'<div class="jr-panel">'+html+'</div>',host=>init(host.querySelector('.jr-panel')),{kind:'journal',back,...options});
    markScreen(id,title,'panel');
  }
  function pickSource(b,state={type:'all',scroll:0}){if(b)return userAction({action:'add-book-page',id:b.id},()=>sourcePicker(b,state))}
  function sourcePicker(b,state){
    const kinds={photo:['照片','image'],video:['视频','video-camera'],audio:['录音','microphone'],text:['文字','book']};
    const normalized=type=>type==='live'?'video':Object.hasOwn(kinds,type)?type:'text';
    const entries=store.moments.map(m=>({moment:m,kinds:[...new Set([normalized(m.type),...(m.attachments||[]).filter(a=>a.file&&(Object.hasOwn(kinds,a.kind)||a.kind==='live')).map(a=>normalized(a.kind))])]}));
    const used=new Set((get(b.id)||b).pages.map(p=>p.momentId));
    const ui=(name,size=20)=>window.RoamindUI?.icon(name,size)||'';
    let dispose=()=>{};
    panelOf('添加书页','<p class="jr-source-intro">选择片刻后可预览书页。</p>'+action('blank',ui('plus')+'新建空白页'+ui('arrow',16),'jr-paper-button')+
      '<div class="jr-source-filters" role="group" aria-label="按素材类型选择">'+[['all','全部'],...Object.entries(kinds).map(([key,[label]])=>[key,label])].map(([key,label])=>'<button type="button" data-jr-source-kind="'+key+'" aria-pressed="'+(state.type===key)+'">'+label+'</button>').join('')+'</div>'+
      '<p class="jr-source-count" aria-live="polite"></p><div class="jr-sourcelist">'+entries.map(({moment:m,kinds:types})=>'<button type="button" data-jr-src="'+esc(m.id)+'" aria-label="预览书页：'+esc(m.title||'未命名片刻')+'"><span class="jr-source-thumb" aria-hidden="true">'+ui(kinds[normalized(m.type)][1],28)+'<img alt="" loading="lazy" decoding="async" hidden></span><span class="jr-source-copy"><strong>'+esc(m.title||'未命名片刻')+'</strong><small>'+esc(types.map(t=>kinds[t][0]).join(' · ')+(m.place?' · '+m.place:''))+'</small><small>'+esc(m.date||'')+(used.has(m.id)?'<em>已在本册</em>':'')+'</small></span><span class="jr-source-next" aria-hidden="true">'+ui('arrow',16)+'</span></button>').join('')+'</div><p class="jr-source-empty" hidden>还没有这类片刻。可以先新建空白页。</p>',h=>{
      h.classList.add('jr-source-picker');let choosing=false,stopped=false;
      const scroller=h.closest('#ltSheetBody'),buttons=[...h.querySelectorAll('[data-jr-src]')];
      const started=new WeakSet(),sources=new Map(buttons.map((button,i)=>[button,visuals(entries[i].moment)[0]]));
      async function loadThumbnail(button){
        if(stopped||button.hidden||!button.isConnected||started.has(button))return;
        started.add(button);observer.unobserve(button);const visual=sources.get(button);if(!visual)return;
        let source=visual.poster||mediaArt[visual.cover]||'';
        if(!source&&visual.type==='photo'&&visual.file)try{source=await fileURL(visual.file)}catch{}
        if(!source||stopped||!button.isConnected)return;
        const img=button.querySelector('img');img.loading='eager';img.onload=()=>{if(!stopped&&img.isConnected){img.hidden=false;img.parentElement.dataset.loaded='true'}};img.onerror=()=>{img.hidden=true;delete img.parentElement.dataset.loaded};img.src=source;
      }
      const observer=new IntersectionObserver(changes=>{if(!h.isConnected){dispose();return}for(const change of changes)if(change.isIntersecting)loadThumbnail(change.target)},{root:scroller,rootMargin:'80px 0px'});
      const detached=new MutationObserver(()=>{if(!h.isConnected)dispose()});detached.observe(scroller,{childList:true});
      dispose=()=>{stopped=true;observer.disconnect();detached.disconnect()};
      function filter(){
        let count=0;buttons.forEach((button,i)=>{button.hidden=state.type!=='all'&&!entries[i].kinds.includes(state.type);if(button.hidden)observer.unobserve(button);else{count++;if(!started.has(button))observer.observe(button)}});
        h.querySelectorAll('[data-jr-source-kind]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.jrSourceKind===state.type)));
        h.querySelector('.jr-source-count').textContent=(state.type==='all'?'选择片刻':kinds[state.type][0])+' · '+count+' 条';
        h.querySelector('.jr-source-empty').hidden=count>0;
      }
      filter();if(scroller)scroller.scrollTop=state.scroll;
      h.onclick=e=>{
        const btn=e.target.closest('button');if(!btn||choosing)return;
        if(btn.dataset.jrSourceKind){state.type=btn.dataset.jrSourceKind;filter();return}
        const m=store.moments.find(x=>x.id===btn.dataset.jrSrc);if(btn.dataset.jr!=='blank'&&!m)return;
        choosing=true;state.scroll=scroller?.scrollTop||0;dispose();
        pageWorkshop(b,momentPage(m||null,!m||m.type==='text'||m.type==='audio'?'verse':'post'),{back:()=>pickSource(b,state),isNew:true});
      };
    },'J01',undefined,{onClose:()=>dispose()});
  }
  function addMoment(momentOrId){
    const m=typeof momentOrId==='string'?store.moments.find(x=>x.id===momentOrId):momentOrId;
    if(!m||!m.id){toast('找不到这个片刻',undefined,'error');return;}
    panelOf('选择一本手账','<p class="jr-quote">'+esc(m.title)+'</p><p class="jr-hint" data-tone="info">选择手账后可预览书页。</p><div class="jr-pickbooks">'+list().map(b=>'<button data-jr-to="'+esc(b.id)+'"><canvas width="68" height="85" aria-hidden="true"></canvas><span><b>'+esc(b.title)+'</b><small>'+esc(b.place)+' · '+b.pages.length+' 页</small></span>›</button>').join('')+'</div>',h=>{
      for(const btn of h.querySelectorAll('[data-jr-to]'))paint(btn.querySelector('canvas'),get(btn.dataset.jrTo),null,0,'cover',100);
      h.onclick=e=>{const id=e.target.closest('[data-jr-to]')?.dataset.jrTo;if(!id)return;const b=get(id);
        pageWorkshop(b,momentPage(m,['text','audio'].includes(m.type)?'verse':'post'),{isNew:true,fromFeed:true,back:()=>addMoment(m)});};
    },'J02');
  }
  function editPage(b,index,onSaved,tool){
    const p=b?.pages[index];if(p)return userAction({action:'edit-page',id:b.id,index},()=>{JournalPlayer.stop();return pageWorkshop(b,clone(p),{isNew:false,onSaved,tool})})
  }
  async function importScrap(file){
    if(!file)return '';
    const url=URL.createObjectURL(file);
    try{
      const image=new Image();image.src=url;await image.decode();
      const scale=Math.min(1,900/Math.max(image.naturalWidth,image.naturalHeight));
      const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(image.naturalWidth*scale));cv.height=Math.max(1,Math.round(image.naturalHeight*scale));
      cv.getContext('2d').drawImage(image,0,0,cv.width,cv.height);
      return cv.toDataURL('image/webp',.84);
    }finally{URL.revokeObjectURL(url)}
  }
  function pageWorkshop(b,p,opts){
    let hasSaved=false;
    let expected=JSON.stringify(get(b.id)?.pages.find(x=>x.id===p.id)||null);
    function flushSaved(){
      if(!hasSaved)return;hasSaved=false;
      const main=document.getElementById('ltMain'),offset=main?.scrollTop||0,reader=main?.querySelector('.rr-viewport'),reading=reader?{top:reader.scrollTop,left:reader.scrollLeft}:null;
      opts.onSaved?.(pagePositions.get(b.id));render();if(main)main.scrollTop=offset;
      const restored=main?.querySelector('.rr-viewport');if(restored&&reading){restored.scrollTop=reading.top;restored.scrollLeft=reading.left}
    }
    const recordings=store.moments.filter(m=>leafAudio({momentId:m.id,soundClip:m.soundClip})).map(m=>({id:m.id,title:m.title||'未命名录音'}));
    return JournalEditor.open({book:b,page:p,recordings,isNew:opts.isNew,index:opts.isNew?b.pages.length:b.pages.findIndex(x=>x.id===p.id),fromFeed:opts.fromFeed,tool:opts.tool,
      show:(title,html,ready,options)=>panelOf(title,html,ready,opts.isNew?'J03':'J04',options.back,options),
      draw:(canvas,book,page,index,resolution)=>paint(canvas,book,page,index,'page',resolution),
      repaint:(canvas,page,selection)=>proofStates.get(canvas)?.redraw(page,selection),objects:canvas=>proofStates.get(canvas)?.objects||[],importImage:importScrap,
      commit(page,isNew){
        const source=get(b.id);if(!source)return {error:'这本手账已不可用，修改仍在当前页和草稿中。'};
        const found=source.pages.findIndex(x=>x.id===page.id),existing=found<0?null:source.pages[found];
        if(JSON.stringify(existing)!==expected)return {error:'这张书页刚有了其他修改。你的内容已保留为草稿，请重新打开后核对。'};
        const next=clone(source);if(found<0)next.pages.push(page);else next.pages[found]=page;
        if(!persist(next))return {error:'未能保存，文字与素材仍在当前页和草稿中。'};
        if(isNew)undoAppend={bookId:b.id,pageId:page.id};expected=JSON.stringify(page);b=next;p=page;
        const index=next.pages.findIndex(x=>x.id===page.id);pagePositions.set(b.id,index);return {book:next,index};
      },
      onSaved(){hasSaved=true;const title=document.getElementById('ltSheetTitle');if(title)title.textContent='编辑本页';toast('书页已保存',undefined,'success')},onClose:flushSaved,back:opts.back,close:()=>closeSheet(),
      viewSaved:()=>{flushSaved();if(opts.fromFeed)enterBook(b.id)},
      undoAdded:()=>{if(undoAppend?.bookId!==b.id||undoAppend.pageId!==p.id)return false;const current=clone(get(b.id));current.pages=current.pages.filter(x=>x.id!==p.id);if(!persist(current))return false;undoAppend=null;hasSaved=true;pagePositions.set(b.id,Math.max(0,current.pages.length-1));return true}
    });
  }
  function undo(b){
    if(!undoAppend||undoAppend.bookId!==b.id)return;
    const current=clone(get(b.id));current.pages=current.pages.filter(p=>p.id!==undoAppend.pageId);
    if(!persist(current))return;undoAppend=null;pagePositions.set(b.id,Math.max(0,current.pages.length-1));render();toast('已撤销，原片刻仍在回忆里',undefined,'neutral');
  }
  function shareSources(b){
    const seen=new Set();
    return b.pages.map(getMoment).filter(m=>{
      if(!m||seen.has(m.id)||!['photo','video','live'].includes(m.type))return false;
      seen.add(m.id);return !!(m.poster||mediaArt[m.cover]||(m.file&&m.type==='photo'));
    });
  }
  async function shareImage(m){
    if(!m||!['photo','video','live'].includes(m.type))return '';
    if(m.poster||mediaArt[m.cover])return m.poster||mediaArt[m.cover];
    if(m.type==='photo'&&m.file){try{return await fileURL(m.file)}catch{return '';}}
    if(m.file&&(m.type==='video'||m.type==='live')){
      try{
        const url=await fileURL(m.file),res=await fetch(url);
        return await mediaPoster(await res.blob(),'video');
      }catch{return ''}
    }
    return '';
  }
  function selectedLeaf(b){
    const pageKey=b.shareMomentId;
    if(pageKey==='')return null;
    return b.pages.find(p=>p.momentId===pageKey||'page:'+p.id===pageKey)||b.pages[pagePositions.get(b.id)||0]||null;
  }
  async function drawSummary(canvas,b,resolution=960){
    const token={};paints.set(canvas,token);
    const t=themeFor(b),page=selectedLeaf(b),sheet=document.createElement('canvas');
    const [stock,brand]=await Promise.all([imageOf(mediaArt['field-plain']),imageOf(mediaArt['brand-mark']||mediaArt.brandMark||mediaArt.brand),document.fonts.load('22px '+handFamily,b.title+(b.summary||'')+(b.place||'')).catch(()=>{})]);
    await paint(sheet,b,page,Math.max(0,b.pages.findIndex(p=>p.id===page?.id)),page?'page':'cover',resolution);
    if(paints.get(canvas)!==token)return;
    canvas.width=resolution;canvas.height=Math.round(resolution*1.5);
    const c=canvas.getContext('2d');c.scale(resolution/384,resolution/384);c.fillStyle='#fcfbf8';c.fillRect(0,0,384,576);
    if(stock){c.globalAlpha=.08;c.drawImage(stock,0,0,384,576);c.globalAlpha=1;}
    c.strokeStyle='#1c352b36';c.lineWidth=1;c.strokeRect(10,10,364,556);
    c.strokeStyle='#c9a6736e';c.lineWidth=.75;c.strokeRect(13.5,13.5,357,549);
    c.fillStyle='#243b30';c.font='600 12.5px '+handFamily;c.fillText(b.title,22,29,brand?230:262);
    if(brand){const scale=Math.min(20/brand.naturalWidth,20/brand.naturalHeight),w=brand.naturalWidth*scale,h=brand.naturalHeight*scale;c.drawImage(brand,270+(20-w)/2,13+(20-h)/2,w,h);}
    font(c,8,{latin:true});c.fillStyle='#5c6858';c.textAlign='right';c.fillText('ROAMIND',361,28);c.textAlign='start';
    rule(c,22,38,362,38,'#c9a67358',.8);
    c.save();c.translate(192,248);c.rotate(-.011);
    c.shadowColor='#221a103b';c.shadowBlur=9;c.shadowOffsetX=2;c.shadowOffsetY=5;
    c.fillStyle='#fffdf8';c.fillRect(-169,-211,338,422);
    c.shadowColor='transparent';c.drawImage(sheet,-163,-205,326,408);
    c.fillStyle='#dfd0a5c8';
    c.save();c.translate(-156,-206);c.rotate(-.56);c.fillRect(-20,-5.5,40,11);c.restore();
    c.save();c.translate(156,204);c.rotate(-.56);c.fillRect(-20,-5.5,40,11);c.restore();
    c.restore();
    const note=b.summary?.trim();c.fillStyle=t.ink;c.font='21px '+handFamily;
    if(note)rows(c,wrapped(c,note,332,2),24,492,26);
    rule(c,22,535,362,535,'#c9a67355',.75);
    c.fillStyle='#526356';font(c,10);c.fillText([b.place,b.pages.length+' 页'].filter(Boolean).join('  ·  '),23,553);
    c.save();c.strokeStyle='#b8533f';c.lineWidth=1;c.strokeRect(298,541,63,16);
    c.textAlign='center';c.fillStyle='#b8533f';c.font='600 10px '+handFamily;c.fillText('游心',329.5,552.5);c.restore();
    return canvas;
  }
  function filename(title){return (title||'旅行手账').replace(/[\\/:*?"<>|]/g,'_').slice(0,40);}
  async function downloadPng(canvas,name){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob){toast('图片未能生成，请重试',undefined,'error');return;}
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename(name)+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),8000);
  }
  function showSummary(original){if(original)return userAction({action:'book-summary',id:original.id},()=>summaryPanel(original))}
  function summaryPanel(original){
    let b=clone(get(original.id));const choices=shareSources(b);
    const picks=[{id:'',label:'手账封面'}];
    b.pages.forEach(pg=>{
      const m=getMoment(pg),visual=choices.some(s=>s.id===m?.id),id=visual&&!picks.some(x=>x.id===m.id)?m.id:'page:'+pg.id;
      picks.push({id,label:pg.title||'书页',source:visual?(m.poster||mediaArt[m.cover]||''):mediaArt[stockFor[pg.layout]]});
    });
    const current=selectedLeaf(b);
    const key=b.shareMomentId===undefined?(picks.find(x=>x.id===current?.momentId||x.id==='page:'+current?.id)?.id||''):b.shareMomentId;
    const picker='<p class="jr-label">分享哪一页</p><div class="jr-shareimages" role="group" aria-label="选择手账书页或封面">'+picks.map(o=>'<button type="button" data-jr-shareimage="'+esc(o.id)+'" aria-pressed="'+(key===o.id)+'">'+(o.id?'<img '+(o.source?'src="'+esc(o.source)+'"':'')+' alt="">':'<canvas width="68" height="85" aria-hidden="true"></canvas>')+'<span>'+esc(o.label)+'</span></button>').join('')+'</div>';
    panelOf('导出与打印','<div class="jr-shareproof">'+previewCanvas(b.title+'的旅行纪念卡')+'</div>'+picker+'<label>留言<textarea name="jrSummary" rows="2" maxlength="40" placeholder="添加留言（选填）">'+esc(b.summary)+'</textarea></label><div class="jr-workfoot">'+action('print','全册打印预览')+action('export','保存纪念卡图片','jr-inkbutton')+'</div>',h=>{
      const cv=h.querySelector('canvas');let work=drawSummary(cv,b);
      for(const btn of h.querySelectorAll('[data-jr-shareimage]')){
        if(!btn.dataset.jrShareimage){paint(btn.querySelector('canvas'),b,null,0,'cover',100);continue}
        const m=choices.find(x=>x.id===btn.dataset.jrShareimage);
        if(m&&!btn.querySelector('img').hasAttribute('src'))shareImage(m).then(src=>{if(src&&btn.isConnected)btn.querySelector('img').src=src});
      }
      h.querySelector('textarea').oninput=e=>{b.summary=e.target.value;persist({...get(b.id),summary:b.summary});work=drawSummary(cv,b);};
      h.onclick=async e=>{
        const btn=e.target.closest('button');if(!btn)return;
        if(btn.hasAttribute('data-jr-shareimage')){
          const choice=btn.dataset.jrShareimage;b.shareMomentId=choice;persist({...get(b.id),summary:b.summary,shareMomentId:choice});
          for(const option of h.querySelectorAll('[data-jr-shareimage]'))option.setAttribute('aria-pressed',String(option===btn));work=drawSummary(cv,b);return;
        }
        if(!['print','export'].includes(btn.dataset.jr))return;btn.disabled=true;
        try{
          const updated={...get(b.id),summary:b.summary};if(!persist(updated))return;b=clone(updated);
          if(btn.dataset.jr==='print'){printProof(b);return;}
          await work;const output=document.createElement('canvas');await drawSummary(output,b,1536);await downloadPng(output,b.title+'-旅行纪念卡');
        }catch{toast('暂时无法导出，请重试。',undefined,'error');}finally{btn.disabled=false;}
      };
    },'J06');
  }
  function printProof(b){
    const sheets=[null,...b.pages];
    panelOf('全册打印预览','<div class="jr-print-head"><h3>'+esc(b.title)+'</h3><p>160 × 200 毫米 · 封面与内页共 '+sheets.length+' 张</p></div><div class="jr-printgrid">'+sheets.map((p,i)=>'<figure>'+previewCanvas(p?.title||b.title)+'<figcaption>'+esc(i?'第 '+i+' 页 · '+p.title:'封面')+'</figcaption></figure>').join('')+'</div><p class="jr-hint" data-tone="info">在系统打印窗口选择打印机或“另存为 PDF”，按原尺寸输出。</p>'+action('print','打印 / 存为 PDF','jr-inkbutton jr-wide'),h=>{
      h.querySelectorAll('canvas').forEach((cv,i)=>paint(cv,b,sheets[i],Math.max(0,i-1),i?'page':'cover',384));
      const btn=h.querySelector('[data-jr=print]');
      btn.onclick=async()=>{
        btn.disabled=true;btn.dataset.tone='progress';btn.textContent='正在准备打印…';let frame;
        try{
          document.querySelectorAll('iframe.jr-printdoc').forEach(el=>el.remove());
          frame=document.createElement('iframe');frame.className='jr-printdoc';frame.title='旅行手账打印文档';document.body.append(frame);
          const doc=frame.contentDocument;doc.open();doc.write('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>'+esc(b.title)+'</title><style>@page{size:160mm 200mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}section{width:160mm;height:200mm;break-after:page;page-break-after:always}section:last-child{break-after:auto;page-break-after:auto}img{display:block;width:100%;height:100%}</style></head><body></body></html>');doc.close();
          for(const [i,p] of sheets.entries()){
            const cv=document.createElement('canvas');await paint(cv,b,p,Math.max(0,i-1),i?'page':'cover',1600);
            const section=doc.createElement('section'),image=doc.createElement('img');image.alt=p?.title||b.title;image.src=cv.toDataURL('image/jpeg',.96);section.append(image);doc.body.append(section);await image.decode();
          }
          frame.contentWindow.focus();frame.contentWindow.print();
        }catch{frame?.remove();toast('当前浏览器未能打开打印窗口，请重试。',undefined,'error');}
        finally{btn.disabled=false;btn.dataset.tone='neutral';btn.textContent='打印 / 存为 PDF';}
      };
    },'J07',()=>showSummary(get(b.id)));
  }
  async function palette(book){
    const t=themeFor(book||{});
    const fallback=[t.ground||'#182E26',t.ink||'#28493B',t.accent||'#C8644E','#C9A673',t.paper||'#F6EFE2'];
    if(!book)return fallback;
    const urls=[];
    const coverUrl=asset(t);if(coverUrl)urls.push(coverUrl);
    for(const m of shareSources(book).slice(0,4)){const u=await shareImage(m);if(u)urls.push(u);}
    const buckets=new Map();
    const cv=document.createElement('canvas');cv.width=24;cv.height=24;
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    for(const u of urls){
      const img=await imageOf(u);if(!img)continue;
      try{
        ctx.clearRect(0,0,24,24);ctx.drawImage(img,0,0,24,24);
        const data=ctx.getImageData(0,0,24,24).data;
        for(let i=0;i<data.length;i+=4){
          const r=data[i],g=data[i+1],b=data[i+2],a=data[i+3];
          if(a<200)continue;
          const lum=0.299*r+0.587*g+0.114*b;
          if(lum<22||lum>244)continue;
          const qr=Math.round(r/24)*24,qg=Math.round(g/24)*24,qb=Math.round(b/24)*24;
          const key=(qr<<16)|(qg<<8)|qb;
          const entry=buckets.get(key)||{r:0,g:0,b:0,n:0};
          entry.r+=r;entry.g+=g;entry.b+=b;entry.n++;
          buckets.set(key,entry);
        }
      }catch{}
    }
    const ranked=[...buckets.values()].sort((a,b)=>b.n-a.n).map(e=>[Math.round(e.r/e.n),Math.round(e.g/e.n),Math.round(e.b/e.n)]);
    const picked=[];
    const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
    for(const rgb of ranked){
      if(picked.every(p=>dist(p,rgb)>44)){picked.push(rgb);if(picked.length>=5)break;}
    }
    const hex=([r,g,b])=>'#'+[r,g,b].map(v=>Math.max(0,Math.min(255,v)).toString(16).padStart(2,'0')).join('').toUpperCase();
    const result=picked.map(hex);
    for(const f of fallback)if(result.length<5&&!result.includes(f.toUpperCase()))result.push(f.toUpperCase());
    return result.slice(0,5);
  }
  Object.assign(RoamindBooks,{mount,get,list:journals});
  const coverGuard={get active(){return !!active?.coverSession?.active},requestLeave:reason=>active?.coverSession?.leave(reason)||Promise.resolve(true)};
  return {decorate,addMoment,resumeIntent,coverGuard,coverDraft:()=>active?.coverSession?.active&&active.draft?clone(active.draft):null,restoreCoverDraft:draft=>{if(active&&draft){active.draft=clone(draft);render(active)}},drawCover:(canvas,book,resolution)=>paint(canvas,book,null,0,'cover',resolution),drawLeaf:(canvas,book,page,index,resolution)=>paint(canvas,book,page,index,'page',resolution),mountPlayer,leafAudio,leafCredit,palette,
    editAt:(bookId,index,onSaved,tool)=>editPage(get(bookId),index,onSaved,tool),back:()=>false,hasMoment:(bookId,momentId)=>get(bookId)?.pages.some(p=>p.momentId===momentId)||false};
})();



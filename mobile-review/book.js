/* A book keeps its own page order, annotations and cover independently of its source moments. */
window.XYBook = (() => {
  const prefix = 'roamind.journal-studio.v1.';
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
  const layouts = {scene:'照片日记',post:'纸片口袋',verse:'随身笔记'};
  const stickers = Object.fromEntries(Object.entries(JournalDesign.widgets).map(([type,spec])=>[type,spec.name]));
  const sampleMoments = {dianxi:['lake-film','ref-pier-note','town-live','ref-erhai-boat','ref-erhai-shore'],snow:['snow-image','wind','ref-ridge-live'],shaxi:['shaxi-image','shaxi-note']};
  const farewells = {dianxi:'记住风停在湖面的那一刻。',snow:'回到平地，也记得山上的风。',shaxi:'慢下来，才听见了这座小镇。'};
  const esc = value => clean(value);
  const clone = value => JSON.parse(JSON.stringify(value));
  const uid = () => crypto.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2);
  const bookStore = new Map();
  const earlyBooks = RoamindBooks.list();
  const imageCache = new Map();
  const paints = new WeakMap();
  const pagePositions = new Map();
  let active = null;
  let selected = 'dianxi';
  let undoAppend = null;
  let selectedInk = '#b64b39';

  function momentPage(m,layout='post'){
    return {id:uid(),momentId:m?.id||'',title:m?.title||'',text:(m?.body||'').slice(0,160),place:m?.place||'',date:m?.date||'',authorName:m?.authorName||'',createdAt:m?(m.createdAt||m.capturedAt||null):Date.now(),layout,stickers:[],strokes:[],notes:[],tape:'cream'};
  }
  function initial(base){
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
  for(const b of earlyBooks) bookStore.set(b.id,initial(b));
  function loadItem(key,raw){
    try{
      const value=JSON.parse(raw);
      if(value && typeof value.title==='string' && Object.hasOwn(themes,value.template) && Array.isArray(value.pages) && key===prefix+value.id)bookStore.set(value.id,journeyFields(value));
    }catch{}
  }
  try{for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(key?.startsWith(prefix))loadItem(key,localStorage.getItem(key));}}catch{}
  window.addEventListener('storage',e=>{if(e.key?.startsWith(prefix)&&e.newValue)loadItem(e.key,e.newValue)});
  function persist(book){
    if(momentRecoveryBlocked){toast('有一项记录正在恢复，请重新打开应用后再保存。');return false}
    try{book=journeyFields(book);localStorage.setItem(prefix+book.id,JSON.stringify(book));bookStore.set(book.id,book);return true;}
    catch{toast('本机空间不足，暂时无法保存。可先导出纪念卡。');return false;}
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
  function createJourney({title,startDate='',destinations=[],template='lake',routes=[],services=[],sourcePlan='',kind='journal',itinerary}){
    title=String(title||'').trim();if(!title||title.length>60||startDate&&!ItineraryModel.dateFor(startDate,0))return null;
    const shared=/^shared:([\w-]{6,128})$/.exec(sourcePlan);
    const id=shared?'local-shared-'+shared[1]:'local-'+uid();
    if(shared){
      const existing=list().find(b=>b.sourcePlan===sourcePlan);
      if(existing)return existing;
      try{const key=prefix+id,raw=localStorage.getItem(key);if(raw){loadItem(key,raw);if(get(id)?.sourcePlan===sourcePlan)return get(id)}}catch{}
    }
    const book=journeyFields({id,trip:id,kind,title,startDate,destinations,template:Object.hasOwn(themes,template)?template:'lake',routes:clone(routes),services:clone(services),sourcePlan,summary:'',pages:[]});
    if(itinerary!=null){try{book.itinerary=ItineraryModel.validate(itinerary,book)}catch{return null}}
    return persist(book)?get(id):null;
  }
  function saveItinerary(id,itinerary,startDate,title){
    const book=get(id);if(!book)return false;
    const name=String(title??book.title).trim(),date=startDate??book.startDate;
    if(!name||name.length>60||date&&!ItineraryModel.dateFor(date,0))return false;
    try{return persist({...book,title:name,startDate:date,itinerary:ItineraryModel.validate(itinerary,book)})}catch{return false}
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
  function designJournal(id,done){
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
        '<p class="jr-hint">在线排版只发送目的地与素材类型。你可以先翻看，再采用。</p><button type="button" data-design-online>请游心在线排版</button><small class="jd-status ui-status" role="status"></small><button type="button" data-design-settings hidden>配置模型连接</button><button data-design-apply class="jr-inkbutton">采用排版并打开手账</button>',h=>{
        designHost=h;
        const [cover,leaf]=h.querySelectorAll('canvas');paint(cover,styled,null,0,'cover',430);paint(leaf,styled,leaves[index],index,'page',430);
        const prev=h.querySelector('[data-prev]'),next=h.querySelector('[data-next]'),online=h.querySelector('[data-design-online]'),apply=h.querySelector('[data-design-apply]'),settings=h.querySelector('[data-design-settings]'),msg=h.querySelector('[role=status]');
        prev.disabled=!index;next.disabled=index===leaves.length-1;prev.onclick=()=>{index--;draw()};next.onclick=()=>{index++;draw()};
        online.onclick=async()=>{if(online.disabled)return;online.disabled=true;online.classList.add('ui-busy');h.setAttribute('aria-busy','true');apply.disabled=true;prev.disabled=true;next.disabled=true;msg.textContent='游心正在为这本手账选纸、选组件…';
          try{if(typeof YouXin==='undefined')throw Error('请在应用或小程序中使用在线排版');const suggestion=await YouXin.journalLayout(brief);
            if(!h.isConnected||!document.querySelector('#ltDialog')?.open)return;spec=suggestion;origin='在线模型排版';draw();
          }catch(e){if(h.isConnected){msg.textContent=e.message;settings.hidden=typeof YouXin==='undefined';}}finally{online.disabled=false;online.classList.remove('ui-busy');h.setAttribute('aria-busy','false');apply.disabled=false;prev.disabled=!index;next.disabled=index===leaves.length-1;}
        };
        settings.onclick=()=>YouXin.settings(draw);
        apply.onclick=()=>{if(get(id)!==book){msg.textContent='这本手账刚刚有了新修改，请重新打开预览。';return}
          if(persist({...styled,folioReady:true})){closeSheet();done?.(id);toast('排版已保存');}};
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
    if(!original||momentRecoveryBlocked)return false;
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
  window.JourneyBooks={list,get,places,journals,isPlanOnly,create:createJourney,makeJournal,designJournal,addMoment:addJourneyMoment,changeMoment,savePlanItem,saveItinerary,hasTemplate:key=>Object.hasOwn(themes,key),
    chooseCover,coverName:key=>(themes[key]||themes.lake).name};
  const themeFor = b => themes[b.template]||themes.lake;
  const asset = (theme) => mediaArt[theme.art]||mediaArt[theme.fallback];
  const getMoment = p => store.moments.find(m=>m.id===p?.momentId);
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
    const moment=getMoment(leaf);
    if(moment?.type==='audio')return moment;
    if(moment?.credit==='demo-sound'&&leaf?.soundClip==='demo-shore'&&moment.soundClip===leaf.soundClip)return {clip:leaf.soundClip};
    if(moment?.credit==='demo-yunnan-birds'&&leaf?.soundClip==='demo-yunnan-birds'&&moment.soundClip===leaf.soundClip)return {clip:leaf.soundClip};
    return null;
  }
  function leafCredit(leaf){
    const moment=getMoment(leaf),media=leafMedia(leaf);
    if(!moment||media?.file||moment.file)return '';
    if(media?.clip==='demo-erhai-film'||['demo-erhai-boat','demo-erhai-shore'].includes(media?.cover))return 'demo-erhai';
    if(media?.clip==='demo-bridge-live')return 'demo-xizhou';
    const clip=leafAudio(leaf)?.clip;
    return clip==='demo-yunnan-birds'?'demo-yunnan-birds':clip==='demo-shore'?'demo-sound':'';
  }
  function mountPlayer(host,canvas,book,index){
    JournalPlayer.mount(host,canvas);
    const leaf=book?.pages[index];if(!leaf||!host.matches('.rr-page'))return;
    const audio=leafAudio(leaf),credit=leafCredit(leaf);
    const parent=host.parentElement;parent.querySelector('.jr-folio-media')?.remove();
    if(!audio&&!credit)return;
    const bar=document.createElement('div');bar.className='jr-folio-media';
    if(audio){
      const title=document.createElement('b');title.textContent=credit==='demo-yunnan-birds'?'云南村边 · 鸟鸣实录':credit==='demo-sound'?'湖岸风声 · 原创合成':'本页录音';bar.append(title);
      const el=document.createElement('audio');el.setAttribute('aria-label',title.textContent);el.controls=true;el.preload='none';
      el.onplay=()=>document.querySelectorAll('audio,video').forEach(other=>{if(other!==el&&!other.paused)other.pause()});
      el.onerror=()=>{title.textContent='录音暂时无法读取'};
      if(audio.file)fileURL(audio.file).then(url=>{if(bar.isConnected)el.src=url}).catch(()=>{title.textContent='本机没有找到这段录音'});
      else el.src=mediaArt[audio.clip]||'';bar.append(el);
    }
    if(credit){
      const link=document.createElement('a');link.href='旅行影像来源.html#'+credit;link.target='_blank';link.rel='noopener';link.textContent='素材署名';bar.append(link);
    }
    parent.append(bar);
  }
  async function paint(canvas,book,p=null,index=0,purpose='page',resolution=768){
    if(!canvas)return;
    const token={};paints.set(canvas,token);
    if(purpose==='cover')delete canvas.dataset.ready;
    const theme=themeFor(book),leaf=purpose==='cover'?null:p;
    const subject=leaf?leafMedia(leaf):null;
    const [cover,paper,photo,accentPhoto]=await Promise.all([
      imageOf(leaf?'':asset(theme)),imageOf(leaf?mediaArt[stockFor[leaf.layout]||'field-plain']:''),
      shareImage(subject).then(imageOf),imageOf(/^asset:field-(?:slip|sprig)$/.test(leaf?.scrap)?mediaArt[leaf.scrap.slice(6)]:leaf?.scrap||''),
      document.fonts.load('22px '+handFamily,[book.title,book.place,p?.title,p?.text,p?.place,p?.date,book.summary,...(p?.notes||[]).map(n=>n.text)].filter(Boolean).join('')).catch(()=>{})
    ]);
    if(paints.get(canvas)!==token)return;
    canvas.width=resolution;canvas.height=Math.round(resolution*1.25);
    const ctx=canvas.getContext('2d');ctx.scale(resolution/384,resolution/384);ctx.textBaseline='alphabetic';
    const original=leaf&&getMoment(leaf);
    const paperAge=leaf&&(!leaf.momentId||original?.type==='text')?MemoryStock.stock(original||leaf):null;
    const autoHeading=original?.type==='text'&&leaf.title===original.title&&original.title===original.body?.trim().split(/\r?\n/)[0]?.slice(0,46)&&leaf.text===original.body?.slice(0,160);
    const pageArt={book,page:autoHeading?{...leaf,title:''}:leaf,index,theme,cover,paper,photo,accentPhoto:null,photoInset:null,paperAge,
      handFont:handFamily,width:384,height:480,sample:!!leaf&&leaf.id===book.id+'-page-'+index&&!!sampleMoments[book.id]};
    function draw(c,frame){
      FieldPaint.paint({...pageArt,ctx:c,frame});
      if(leaf){const rect=pasteScrap(c,leaf,accentPhoto);annotations(c,leaf,theme,rect)}
    }
    let geometry=null;draw(ctx,(_,shape)=>{geometry=shape});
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
    rail.onpointermove=e=>{if(!drag||drag.id!==e.pointerId||Math.abs(e.clientY-drag.y)<12)return;const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-jr-book]');if(b&&b.dataset.jrBook!==selected){drag.changed=true;pick(b);}};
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
  function blankBook(id){
    const base=get(id)||get('dianxi'),now=new Date();
    const today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
    const draft={id:'local-'+uid(),trip:'',place:'',destinations:[],startDate:today,template:base?.template||'lake',pages:[],summary:'',title:''};
    try{
      const saved=JSON.parse(localStorage.getItem(coverDraftKey)||'null');
      if(saved&&Object.hasOwn(themes,saved.template)){
        draft.template=saved.template;draft.title=String(saved.title||'');draft.startDate=String(saved.startDate||today);
        draft.destinations=places(saved.destinations||[]);draft.place=draft.destinations.join(' · ');draft.pendingDestination=String(saved.pendingDestination||'');
      }
    }catch{}
    return draft;
  }
  function mount(holder,o){
    holder.className='bk-host jr-host';
    const s={holder,o,view:o.view||'shelf',id:o.id||selected,draft:null,route:null};
    s.goto=(view,id,focused=false)=>{
      s.view=view;s.focused=view==='shelf'&&focused;s.id=get(id)?id:selected;s.draft=null;if(view==='create')s.draft=blankBook(id);if(view==='edit')s.draft=clone(get(s.id));
      if(view==='shelf'||view==='detail')selected=s.id;
      o.onChange?.({view,id:s.id});
    };
    if(s.view==='create')s.draft=blankBook(s.id);if(s.view==='edit')s.draft=clone(get(s.id));
    active=s;return {show:s.goto,setTrip:()=>s.goto('shelf',s.id),setMoments:()=>render(s),close:()=>{holder.replaceChildren();}};
  }
  function decorate(holder,o){
    const s=active;if(!s||s.holder!==holder)return;if(o.route)return;
    const route=holder.querySelector('[data-ref-route]');if(route?.onclick)s.route=route.onclick;
    render(s);
  }
  function shelfHead(s,b){
    const heading=s.focused?'<button type="button" class="jr-return-library" data-jr="shelf">‹ 全部手账</button><h2>'+esc(b.title)+'</h2>':'<h2>旅行书架</h2><small>'+journals().length+' 册手账</small>';
    return '<header class="jr-shelf-head"><div>'+heading+'</div>'+(window.ClientFolio?action('collab','同行手账'):'')+action('new',icon('plus')+' 新建')+'</header>';
  }
  function overviewTile(book){
    const places=(book.destinations||[]).join(' · ')||book.place||'';
    const route=places;
    return '<button class="jr-cover-tile jr-volume" type="button" data-jr="open" data-jr-open-book="'+esc(book.id)+'" aria-label="翻开'+esc(book.title)+'"><span class="jr-volume-image">'+previewCanvas(book.title+'的封面')+'</span><span class="jr-volume-caption"><strong>'+esc(book.title)+'</strong><small>'+esc(route||printedDate(book))+'</small></span></button>';
  }
  function render(s=active){
    if(!s?.holder.isConnected)return;
    const {holder:h,view}=s;const b=get(s.id)||get(selected)||list()[0];if(!b)return;
    shelfRail();h.classList.add('jr-host');h.dataset.view=view;
    if(view==='create'||view==='edit'){renderCover(s);return;}
    if(view==='shelf'&&!s.focused){
      h.innerHTML=shelfHead(s,b)+'<div class="jr-library-grid">'+journals().map(overviewTile).join('')+'</div>';
      h.querySelectorAll('[data-jr-open-book]').forEach(tile=>paint(tile.querySelector('canvas'),get(tile.dataset.jrOpenBook),null,0,'cover',440));
    }else if(view==='shelf'){
      h.innerHTML=shelfHead(s,b)+
        '<button class="jr-cover-tile" type="button" data-jr="open" aria-label="翻开'+esc(b.title)+'">'+previewCanvas(b.title+'的手作封面')+'</button>'+
        '<div class="jr-shelf-foot"><div><small>'+(b.fieldSample?'示例手账 · ':'')+esc(b.place)+'</small><strong>'+esc(b.title)+'</strong></div>'+action('open','翻开手账 '+icon('next'),'jr-solid')+'</div>'+
        '<div class="jr-chapters">'+b.pages.slice(0,3).map((p,i)=>'<button data-jr-page="'+i+'"><em>'+String(i+1).padStart(2,'0')+'</em><span>'+esc(p.title)+'</span> ›</button>').join('')+'</div>';
      paint(h.querySelector('canvas'),b,null,0,'cover');
      swipe(h.querySelector('.jr-cover-tile'),delta=>{const books=journals(),i=books.findIndex(x=>x.id===b.id),to=books[i+delta];if(to){s.goto('shelf',to.id,true);}});
    }else{
      const n=b.pages.length;const i=Math.min(Math.max(0,pagePositions.get(b.id)||0),Math.max(0,n-1));const pg=b.pages[i];
      h.innerHTML='<nav class="jr-toolbar rm-bookbar">'+action('shelf','‹ 书架')+action('cover','编辑封面')+(s.route?'<button data-jr="route" data-ref-route>路线手记</button>':'')+'</nav>'+
        (pg?'<div class="jr-page-wrap" tabindex="0" aria-label="手账内页，可左右翻页">'+previewCanvas([pg.title,pg.text,pg.place].filter(Boolean).join('。'))+'</div><div class="jr-pager"><button data-jr="prev" aria-label="上一页" '+(!i?'disabled':'')+'>‹</button><span><b>'+String(i+1).padStart(2,'0')+'</b> / '+String(n).padStart(2,'0')+'</span><button data-jr="next" aria-label="下一页" '+(i>=n-1?'disabled':'')+'>›</button>'+action('spread','摊开两页')+'</div>':'<div class="jr-empty"><h2>第一张书页</h2><p>选一个回忆片刻，或写一页新的旅行短笺。</p></div>')+
        '<div class="jr-actions">'+(pg?action('editpage',icon('edit')+' 编辑本页','jr-solid'):'')+action('add',icon('plus')+' 添加书页',pg?'':'jr-solid')+'</div>'+
        '<div class="jr-tail">'+action('journey-plan','行程与分享')+action('summary','纪念卡与成书 '+icon('eye'))+(pg?.momentId?action('source','查看原片刻'):'')+'</div>'+
        (undoAppend?.bookId===b.id?'<div class="jr-toastrow">已将片刻另起一页。'+action('undo','撤销入册')+'</div>':'');
      if(pg&&!window.ReadingRoom){
        const host=h.querySelector('.jr-page-wrap'),canvas=host.querySelector('canvas');
        paint(canvas,b,pg,i).then(()=>JournalPlayer.mount(host,canvas));swipe(host,d=>turn(s,d));
      }
    }
    h.onclick=e=>{
      const btn=e.target.closest('button');if(!btn)return;const a=btn.dataset.jr;
      if(btn.dataset.jrPage!==undefined){pagePositions.set(b.id,+btn.dataset.jrPage);s.goto('detail',b.id);return;}
      if(a==='open'){const old=btn.querySelector('canvas')||h.querySelector('.jr-cover-tile canvas');s.goto('detail',btn.dataset.jrOpenBook||b.id);flip(h.querySelector('.jr-page-wrap canvas'),1,old);}
      if(a==='collab')window.ClientFolio?.open();if(a==='shelf')s.goto('shelf',b.id);if(a==='new')s.goto('create',b.id);if(a==='cover')s.goto('edit',b.id);
      if(a==='prev'||a==='next')turn(s,a==='prev'?-1:1);
      if(a==='route')s.route?.();if(a==='source'){const p=b.pages[pagePositions.get(b.id)||0];if(getMoment(p))openMoment(p.momentId);else toast('原片刻已移除，手账文字仍在本页');}
      if(a==='spread')window.FieldSpread?.open(b,pagePositions.get(b.id)||0,to=>{pagePositions.set(b.id,to);render(s)});
      if(a==='editpage')editPage(b,pagePositions.get(b.id)||0);
      if(a==='add')pickSource(b);
      if(a==='summary')showSummary(b);
      if(a==='journey-plan')JourneyShare.show(b.id);
      if(a==='undo')undo(b);
    };
    if(view==='detail'&&b.pages.length)window.ReadingRoom?.mount({holder:h,book:b,index:Math.min(Math.max(0,pagePositions.get(b.id)||0),b.pages.length-1),setIndex:at=>pagePositions.set(b.id,at)});
  }
  function turn(s,delta){
    const b=get(s.id);if(!b)return;const current=pagePositions.get(b.id)||0;const next=Math.min(b.pages.length-1,Math.max(0,current+delta));
    if(next===current||next<0)return;const old=s.holder.querySelector('.jr-page-wrap canvas');pagePositions.set(b.id,next);render(s);flip(s.holder.querySelector('.jr-page-wrap canvas'),delta,old);
  }
  function renderCover(s){
    const h=s.holder,b=s.draft||(s.view==='create'?blankBook(s.id):clone(get(s.id)));s.draft=b;
    b.destinations=[...(b.destinations||[])];
    h.innerHTML='<nav class="jr-toolbar">'+action('cancel','‹ 返回')+'</nav><button type="button" class="jr-cover-picker-open" data-cover-picker><span class="jr-coverproof">'+previewCanvas('自定义封面预览')+'</span><span class="jr-choose-cover"></span></button><form class="jr-coverform">'+
      '<label>手账名称<input name="name" maxlength="26" required value="'+esc(b.title)+'" placeholder="为这次旅行起个名字"></label>'+
      '<label>旅行开始日期<input name="startDate" type="date" required value="'+esc(b.startDate||'')+'"></label>'+
      '<div class="jr-places"><label for="jr-destinations">旅途地点</label><div class="jr-place-chips" aria-live="polite"></div><div class="jr-place-add"><input id="jr-destinations" name="destinations" maxlength="180" placeholder="城市、村镇或沿途地点"><button type="button" data-jr-add-place>添加</button></div></div>'+
      '<small class="ui-status" data-jr-save-status role="status" aria-live="polite"></small><button class="jr-button jr-solid" type="submit">'+(s.view==='create'?'创建手账':'保存手账资料')+'</button><button type="button" class="jr-button" data-open-book'+(s.view==='create'?' disabled':'')+'>翻开手账</button></form>';
    const f=h.querySelector('form'),chosen=f.querySelector('.jr-place-chips'),submit=f.querySelector('[type=submit]'),feedback=f.querySelector('[role=status]'),view=f.querySelector('[data-open-book]');
    let saving=false,cleanSaved=false;
    function sync(){submit.disabled=saving||cleanSaved;submit.textContent=cleanSaved?'已保存':s.view==='create'?'创建手账':'保存手账资料';f.setAttribute('aria-busy',String(saving));}
    function changed(){cleanSaved=false;feedback.textContent='';sync()}
    f.oninput=changed;
    view.onclick=()=>s.goto('detail',s.id);
    f.elements.destinations.value=b.pendingDestination||'';
    function proof(){
      const preview={...b,title:b.title||'我的旅行'};
      paint(h.querySelector('.jr-coverproof canvas'),preview,null,0,'cover');
      const trigger=h.querySelector('[data-cover-picker]');trigger.dataset.selectedTheme=b.template;
      trigger.querySelector('.jr-choose-cover').textContent=(s.view==='create'?'选封面':'换封面')+' · '+themeFor(b).name;
    }
    function showPlaces(){
      chosen.innerHTML=b.destinations.map((p,i)=>'<button type="button" data-jr-drop-place="'+i+'" aria-label="移除'+esc(p)+'">'+esc(p)+' <span aria-hidden="true">×</span></button>').join('');
    }
    function addPlaces(){
      const box=f.elements.destinations,value=box.value.trim();if(!value)return;
      b.destinations=JourneyBooks.places([...b.destinations,...JourneyBooks.places(value)]);
      b.place=b.destinations.join(' · ');box.value='';showPlaces();proof();changed();
    }
    showPlaces();proof();
    f.elements.name.oninput=e=>{b.title=e.target.value;proof()};
    f.elements.startDate.oninput=e=>{b.startDate=e.target.value;proof()};
    f.elements.destinations.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();addPlaces()}};
    h.onclick=e=>{
      const el=e.target.closest('button');if(!el)return;
      if(el.dataset.jr==='cancel'){s.goto(s.view==='create'?'shelf':'detail',s.id);return}
      if(el.hasAttribute('data-jr-add-place')){addPlaces();return}
      if(el.hasAttribute('data-jr-drop-place')){b.destinations.splice(Number(el.dataset.jrDropPlace),1);b.place=b.destinations.join(' · ');showPlaces();proof();changed();return}
      if(el.hasAttribute('data-cover-picker')){
        chooseCover(b,key=>{
            if(s.view==='create'){
              const pendingDestination=f.elements.destinations.value;
              const snapshot=JSON.stringify({template:key,title:b.title,startDate:b.startDate,destinations:b.destinations,pendingDestination});
              try{if(localStorage.getItem(coverDraftKey)!==snapshot)localStorage.setItem(coverDraftKey,snapshot)}
              catch{toast('本机未能保存草稿，请释放空间后重试。');return false}
              b.pendingDestination=pendingDestination;
            }else{
              const source=get(s.id);if(!source||source.template!==key&&!persist({...source,template:key}))return false;
            }
            b.template=key;proof();changed();toast(s.view==='create'?'封面已存入草稿':'手账封面已更换');return true;
          },{trigger:el});
      }
    };
    f.onsubmit=e=>{
      e.preventDefault();if(saving||cleanSaved)return;addPlaces();b.title=f.elements.name.value.trim();b.startDate=f.elements.startDate.value;
      if(!b.title){f.elements.name.focus();return}
      const input={title:b.title,template:b.template,startDate:b.startDate,destinations:b.destinations};
      const source=get(s.id);
      const unchanged=source&&source.title===input.title&&source.template===input.template&&source.startDate===input.startDate&&JSON.stringify(source.destinations)===JSON.stringify(input.destinations);
      let saved=null;saving=true;sync();
      try{
        if(s.view==='create')saved=JourneyBooks.create(input);
        else if(source&&(unchanged||persist({...source,...input,place:b.destinations.join(' · ')})))saved=get(s.id);
        if(!saved){feedback.textContent='未能保存，填写的内容仍在这里。请检查本机空间后重试。';return}
        if(s.view==='create'){
          try{localStorage.removeItem(coverDraftKey)}catch{}
          s.view='edit';s.id=saved.id;selected=saved.id;b.id=saved.id;b.trip=saved.trip;h.dataset.view='edit';
          s.o.onChange?.({view:'edit',id:saved.id,update:true});proof();
        }
        cleanSaved=true;view.disabled=false;feedback.textContent='手账资料已保存，可继续编辑或翻开手账。';toast('手账资料已保存');
      }finally{saving=false;sync()}
    };
  }
  function panelOf(title,html,init,id,back,options={}){
    openSheet(title,'<div class="jr-panel">'+html+'</div>',host=>init(host.querySelector('.jr-panel')),{kind:'journal',back,...options});
    markScreen(id,title,'panel');
  }
  function pickSource(b){
    panelOf('添加书页',action('blank','＋ 写一张空白短笺','jr-paper-button')+'<p class="jr-label">从回忆中选择</p><div class="jr-sourcelist">'+store.moments.map(m=>'<button data-jr-src="'+esc(m.id)+'"><span>'+esc(m.title||'未命名')+'</span><small>'+esc([m.place,m.date].filter(Boolean).join(' · '))+'</small></button>').join('')+'</div>',h=>{
      h.onclick=e=>{const btn=e.target.closest('button');if(!btn)return;const m=store.moments.find(x=>x.id===btn.dataset.jrSrc);
        if(btn.dataset.jr==='blank')pageWorkshop(b,momentPage(null,'verse'),{back:()=>pickSource(b),isNew:true});
        if(m)pageWorkshop(b,momentPage(m,m.type==='text'||m.type==='audio'?'verse':'post'),{back:()=>pickSource(b),isNew:true});};
    },'J01');
  }
  function addMoment(momentOrId){
    const m=typeof momentOrId==='string'?store.moments.find(x=>x.id===momentOrId):momentOrId;
    if(!m||!m.id){toast('找不到这个片刻');return;}
    panelOf('选择一本手账','<p class="jr-quote">'+esc(m.title)+'</p><p class="jr-hint">将另起一页，下一步可以先看排版。</p><div class="jr-pickbooks">'+list().map(b=>'<button data-jr-to="'+esc(b.id)+'"><canvas width="68" height="85" aria-hidden="true"></canvas><span><b>'+esc(b.title)+'</b><small>'+esc(b.place)+' · '+b.pages.length+' 页</small></span>›</button>').join('')+'</div>',h=>{
      for(const btn of h.querySelectorAll('[data-jr-to]'))paint(btn.querySelector('canvas'),get(btn.dataset.jrTo),null,0,'cover',100);
      h.onclick=e=>{const id=e.target.closest('[data-jr-to]')?.dataset.jrTo;if(!id)return;const b=get(id);
        pageWorkshop(b,momentPage(m,['text','audio'].includes(m.type)?'verse':'post'),{isNew:true,fromFeed:true,back:()=>addMoment(m)});};
    },'J02');
  }
  function editPage(b,index,onSaved,tool){
    const p=b?.pages[index];if(p){JournalPlayer.stop();pageWorkshop(b,clone(p),{isNew:false,onSaved,tool:tool==='layout'?undefined:tool})}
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
    let draftKey='roamind.page-edit.v1.'+b.id+'/'+(opts.isNew?'new/'+(p.momentId||'blank'):p.id);
    const extraTools=[['note','旁注'],['stamp','旅行纸件'],['draw','涂鸦']];
    let selectedStamp=-1,tool=opts.tool||(p.title||p.text||p.momentId?'preview':'words'),armed=null,drawing=null,history=[],freshNew=opts.isNew,noteText='',noteIndex=-1,dirty=false;
    let workshopHost=null,hasSaved=false,savingPage=false,importingScrap=false,lastSaveMessage='';
    function flushSaved(){
      if(!hasSaved)return;hasSaved=false;
      const main=document.getElementById('ltMain'),offset=main?.scrollTop||0,reader=main?.querySelector('.rr-viewport'),reading=reader?{top:reader.scrollTop,left:reader.scrollLeft}:null;
      opts.onSaved?.(pagePositions.get(b.id));render();
      if(main)main.scrollTop=offset;
      const restored=main?.querySelector('.rr-viewport');if(restored&&reading){restored.scrollTop=reading.top;restored.scrollLeft=reading.left}
    }
    function syncSave(){
      const save=workshopHost?.querySelector('[data-jr=savepage]');if(!save)return;
      save.disabled=savingPage||importingScrap||(!freshNew&&!dirty);save.textContent=freshNew?'加入手账':dirty?'保存本页':'已保存';
      workshopHost.setAttribute('aria-busy',String(savingPage||importingScrap));
    }
    try{
      const draft=JSON.parse(localStorage.getItem(draftKey));
      if(draft?.page?.id){p=draft.page;tool=opts.tool||draft.tool||tool;noteText=draft.noteText||'';noteIndex=draft.noteIndex??-1;dirty=true;}
    }catch{}
    let more=extraTools.some(([key])=>key===tool);
    function keepDraft(){
      if(!dirty)return lastSaveMessage;
      try{localStorage.setItem(draftKey,JSON.stringify({page:p,tool,noteText,noteIndex}));return '改动已暂存';}
      catch{return '草稿未能暂存';}
    }
    p.notes??=[];p.stickers??=[];p.strokes??=[];
    const visualItems=visuals(getMoment(p));
    const tones=[['#b64b39','朱砂'],['#204d46','松绿'],['#405878','蓝墨']];
    const inks=()=>'<div class="jr-inks">'+tones.map(([c,label])=>'<button data-jr-ink="'+c+'" aria-label="'+label+'" aria-pressed="'+(c===selectedInk)+'" style="--jr-ink:'+c+'"><i></i>'+label+'</button>').join('')+'</div>'; 
    let i=freshNew?b.pages.length:b.pages.findIndex(x=>x.id===p.id);
    const canUndo=()=>history.length>0;
    const snapshot=()=>{history.push(clone(p));if(history.length>50)history.shift();dirty=true;lastSaveMessage='';syncSave();};
    const toolButton=([key,name])=>'<button type="button" data-jr-tool="'+key+'" aria-pressed="'+(tool===key)+'">'+name+'</button>';
    function stampEditor(){
      if(!p.stickers.length)return '';
      const current=p.stickers[selectedStamp],spec=current&&JournalDesign.widgets[current.type];
      return '<label>页上的组件<select data-jr-pick-stamp><option value="-1">选择要编辑的组件</option>'+p.stickers.map((s,i)=>'<option value="'+i+'" '+(i===selectedStamp?'selected':'')+'>'+esc(stickers[s.type]||s.type)+' · '+(i+1)+'</option>').join('')+'</select></label>'+
       (spec?spec.fields.map(([key,label,max])=>'<label>'+label+' · 最多 '+max+' 字<input data-stamp-field="'+key+'" value="'+esc(JournalDesign.widget(current.type,current.fields,b.destinations).fields[key])+'"></label>').join('')+action('removeStamp','取下组件'):'');
    }
    function display(){
      const draftStatus=keepDraft();
      panelOf(freshNew?'新书页预览':'编辑本页',
        '<div class="jr-workmeta"><b>'+esc(b.title)+'</b><span>第 '+(i+1)+' 页</span></div>'+
        '<div class="jr-workproof '+(tool==='draw'||tool==='note'||(tool==='material'&&p.scrap)||armed?'jr-marking':'')+'">'+previewCanvas('可编辑的书页排版预览')+'</div>'+
        '<div class="jr-tooltabs" role="group" aria-label="编辑工具">'+[['words','文字'],['material','素材'],['layout','排版']].map(toolButton).join('')+'<button type="button" data-jr-moretools aria-expanded="'+more+'" aria-controls="jrExtras">装饰</button></div>'+
        '<div class="jr-extratools" id="jrExtras"'+(more?'':' hidden')+'>'+extraTools.map(toolButton).join('')+'</div>'+ 
        '<div class="jr-worksettings">'+
        (tool==='layout'?'<div class="jr-choices jr-layout-choices" role="group" aria-label="用当前内容预览排版">'+Object.entries(layouts).map(([key,name])=>choice(key,name,p.layout)).join('')+'</div>'+
          (visualItems.length>1?'<label>这页的影像<select data-jr-visual>'+visualItems.map(m=>'<option value="'+esc(m.file||'')+'" '+(m.file===(p.visualFile||visualItems[0].file)?'selected':'')+'>'+esc(({photo:'照片',video:'视频',live:'动态照片'})[m.type]+' · '+(m.name||m.title))+'</option>').join('')+'</select></label>':''):
        tool==='words'?'<label>标题<input name="jrTitle" maxlength="36" value="'+esc(p.title)+'" placeholder="写下页标题"></label><label>短笺<textarea name="jrText" rows="3" maxlength="160" placeholder="留给以后再读的一句话">'+esc(p.text)+'</textarea></label>':
        tool==='material'?'<div class="jr-scrap"><label class="jr-scrap-pick">贴入票根或照片<input type="file" accept="image/*" data-jr-scrap></label>'+(p.scrap?action('removeScrap',p.scrap==='asset:field-sprig'?'取下压叶':'取下纸片'):action('sampleScrap','贴便笺')+action('sampleSprig','贴压叶'))+'</div>'+(p.scrap?'<div class="jr-choices" aria-label="纸片大小">'+[['small','小'],['medium','中'],['large','大']].map(([id,name])=>'<button type="button" data-jr-scrapsize="'+id+'" aria-pressed="'+((p.scrapPlacement?.size||'medium')===id)+'">'+name+'</button>').join('')+'</div>':'')+'<div class="jr-tapes" aria-label="胶带颜色">'+[['cream','玻璃纸'],['mint','薄荷绿'],['rose','玫瑰色']].map(([v,name])=>'<button data-jr-tape="'+v+'" aria-pressed="'+((p.tape||'cream')===v)+'">'+name+'</button>').join('')+'</div><p class="jr-hint" role="status">'+(p.scrap?'轻点书页移动纸片，大小按原比例变化。':'选一张相册里的票根、照片或纸条。')+'</p>':
        tool==='note'?(p.notes.length?'<div class="jr-note-list"><select data-jr-selectnote aria-label="选择要改的旁注"><option value="-1">写一条新的</option>'+p.notes.map((n,j)=>'<option value="'+j+'" '+(j===noteIndex?'selected':'')+'>'+esc(n.text)+'</option>').join('')+'</select>'+(noteIndex>=0?action('removeNote','取下旁注'):'')+'</div>':'')+'<label>页边旁注<input data-jr-marginal maxlength="32" placeholder="写一句，再点书页放下" value="'+esc(noteText)+'"></label>'+inks()+'<p class="jr-hint">写好后轻点书页，旁注会落在手指所在的位置。</p>':
        tool==='stamp'?'<div class="jr-palette">'+Object.entries(stickers).map(([key,v])=>'<button type="button" data-jr-sticker="'+key+'" aria-pressed="'+(armed===key)+'">'+icon(key)+'<span>'+v+'</span></button>').join('')+'</div><p class="jr-hint">'+(armed?'轻点书页，放下「'+stickers[armed]+'」。':'选纸件后轻点书页放下；轻点已有纸件可改字。')+'</p>'+stampEditor():
        tool==='draw'?inks()+'<p class="jr-hint">用手指在书页上画，松手完成一笔。</p>':'')+'</div>'+
        '<div class="jr-workfoot">'+action('revert','撤回一步')+'<small class="ui-status" data-jr-draft role="status">'+draftStatus+'</small>'+action('savepage',freshNew?'加入手账':'保存本页','jr-inkbutton')+'</div><div class="jr-saved-links"'+(hasSaved?'':' hidden')+'>'+((opts.fromFeed&&undoAppend?.pageId===p.id)?action('undoAdded','撤销入册'):'')+action('viewSaved',opts.fromFeed?'翻开手账':'查看书页')+'</div>',h=>{
        workshopHost=h;syncSave();
        const canvas=h.querySelector('.jr-workproof canvas');const proof=()=>paint(canvas,b,p,i);proof();
        const stash=()=>{h.querySelector('[data-jr-draft]').textContent=keepDraft();syncSave()};
        for(const preview of h.querySelectorAll('[data-jr-choice-proof]')){
          paint(preview,b,{...p,layout:preview.dataset.jrChoiceProof},i,'page',144);
        }
        const visual=h.querySelector('[data-jr-visual]');if(visual)visual.onchange=()=>{snapshot();p.visualFile=visual.value;display()};
        const undoButton=h.querySelector('[data-jr=revert]');undoButton.disabled=!canUndo();
        const rectPoint=e=>{const r=canvas.getBoundingClientRect();return [Math.max(.025,Math.min(.975,(e.clientX-r.left)/r.width)),Math.max(.025,Math.min(.975,(e.clientY-r.top)/r.height))];};
        canvas.onpointerdown=e=>{
          if(e.button!==0)return;
          if(tool==='material'&&p.scrap){e.preventDefault();snapshot();const [x,y]=rectPoint(e);p.scrapPlacement={...p.scrapPlacement,x,y};undoButton.disabled=false;proof();stash();return;}
          if(tool==='note'){
            const text=noteText.trim();if(!text){h.querySelector('[data-jr-marginal]')?.focus();return;}
            e.preventDefault();snapshot();const [x,y]=rectPoint(e);const note={x,y,text,color:selectedInk};
            if(noteIndex>=0&&p.notes[noteIndex])p.notes[noteIndex]=note;else p.notes.push(note);
            noteText='';noteIndex=-1;display();return;
          }
          if(tool==='stamp'&&armed){snapshot();const [x,y]=rectPoint(e);p.stickers.push({...JournalDesign.widget(armed,{},b.destinations),x,y});selectedStamp=p.stickers.length-1;armed=null;display();return;}
          if(tool==='stamp'&&!armed){
            const [px,py]=rectPoint(e);for(let i=p.stickers.length-1;i>=0;i--){const s=p.stickers[i],wide=s.type==='ticket'?79:53,cx=clamp(s.x*384,wide+6,384-wide-6),cy=clamp(s.y*480,34,446);
              if(Math.abs(px*384-cx)<=wide&&Math.abs(py*480-cy)<=28){selectedStamp=i;display();return;}}
          }
          if(tool==='draw'){e.preventDefault();snapshot();drawing={color:selectedInk,points:[rectPoint(e)],pointer:e.pointerId};p.strokes.push(drawing);canvas.setPointerCapture(e.pointerId);undoButton.disabled=false;proof();}
        };
        canvas.onpointermove=e=>{if(!drawing||drawing.pointer!==e.pointerId||drawing.points.length>=950)return;const [x,y]=rectPoint(e);const [px,py]=drawing.points.at(-1);if(Math.hypot(x-px,y-py)<.003)return;drawing.points.push([x,y]);proof();};
        canvas.onpointerup=canvas.onpointercancel=e=>{if(drawing?.pointer===e.pointerId){delete drawing.pointer;drawing=null;proof();stash();}};
        const stampSelect=h.querySelector('[data-jr-pick-stamp]');if(stampSelect)stampSelect.onchange=()=>{selectedStamp=Number(stampSelect.value);armed=null;display()};
        function editField(el){const s=p.stickers[selectedStamp];if(!s)return;const key=el.dataset.stampField,w=JournalDesign.widget(s.type,s.fields,b.destinations);const max=JournalDesign.widgets[s.type].fields.find(f=>f[0]===key)[2];el.value=JournalDesign.limit(el.value,max);s.fields={...w.fields,[key]:el.value};s.designed=false;dirty=true;proof();stash();}
        h.oncompositionend=e=>{if(e.target.hasAttribute('data-stamp-field'))editField(e.target)};
        const notePicker=h.querySelector('[data-jr-selectnote]');
        if(notePicker)notePicker.onchange=()=>{noteIndex=Number(notePicker.value);const note=p.notes[noteIndex];noteText=note?.text||'';if(note)selectedInk=note.color;display();h.querySelector('[data-jr-marginal]')?.focus();};
        const scrapInput=h.querySelector('[data-jr-scrap]');
        if(scrapInput)scrapInput.onchange=async()=>{
          if(importingScrap||!scrapInput.files[0])return;
          importingScrap=true;syncSave();scrapInput.disabled=true;
          const message=h.querySelector('[data-jr-draft]');message.textContent='正在读取图片…';message.classList.add('ui-busy');
          try{
            const src=await importScrap(scrapInput.files[0]);if(!h.isConnected)return;
            snapshot();p.scrap=src;importingScrap=false;display();
          }catch{if(h.isConnected){h.querySelector('[role=status]').textContent='未能读取图片，可选择 JPG 或 PNG 后重试。';}}
          finally{importingScrap=false;syncSave();message.classList.remove('ui-busy');scrapInput.disabled=false;scrapInput.value='';}
        };
        h.addEventListener('focusin',e=>{if(e.target.matches('[name=jrTitle],[name=jrText],[data-stamp-field]')){snapshot();undoButton.disabled=false;}});
        h.oninput=e=>{if(e.target.hasAttribute('data-stamp-field')){if(!e.isComposing)editField(e.target);return;}if(e.target.matches('[data-jr-marginal]')){noteText=e.target.value;dirty=true;stash();return;}if(e.target.name==='jrTitle'){p.title=e.target.value;dirty=true}if(e.target.name==='jrText'){p.text=e.target.value;dirty=true}proof();stash();};
        h.onclick=e=>{
          const v=e.target.closest('button');if(!v||importingScrap||savingPage)return;
          if(v.dataset.jr==='viewSaved'){flushSaved();closeSheet();if(opts.fromFeed)enterBook(b.id);return}
          if(v.dataset.jr==='undoAdded'){hasSaved=false;undo(get(b.id));closeSheet();return}
          if(v.hasAttribute('data-jr-moretools')){more=!more;tool='preview';armed=null;display();return;}
          if(v.dataset.jrTool){tool=v.dataset.jrTool;more=extraTools.some(([key])=>key===tool);armed=null;display();return;}
          if(v.dataset.jrScrapsize){snapshot();p.scrapPlacement={...p.scrapPlacement,size:v.dataset.jrScrapsize};display();return;}
          if(v.dataset.jr==='removeStamp'&&selectedStamp>=0){snapshot();p.stickers.splice(selectedStamp,1);selectedStamp=-1;display();return;}
          if(v.dataset.jr==='removeNote'&&noteIndex>=0&&p.notes[noteIndex]){snapshot();p.notes.splice(noteIndex,1);noteIndex=-1;noteText='';display();return;}
          if(v.dataset.jrTape){snapshot();p.tape=v.dataset.jrTape;display();return;}
          if((v.dataset.jr==='sampleScrap'||v.dataset.jr==='sampleSprig')&&!p.scrap){
            snapshot();const leaf=v.dataset.jr==='sampleSprig';p.scrap=leaf?'asset:field-sprig':'asset:field-slip';
            p.scrapPlacement=leaf?{size:'medium',x:.31,y:.85}:{size:'medium'};display();return;
          }
          if(v.dataset.jr==='removeScrap'){snapshot();delete p.scrap;delete p.scrapPlacement;display();return;}
          if(v.dataset.jrLayout){snapshot();p.layout=v.dataset.jrLayout;display();return;}
          if(v.dataset.jrSticker){armed=v.dataset.jrSticker;display();return;}
          if(v.dataset.jrInk){selectedInk=v.dataset.jrInk;display();return;}
          if(v.dataset.jr==='revert'&&history.length){p=history.pop();noteIndex=-1;noteText='';dirty=true;lastSaveMessage='';display();return;}
          if(v.dataset.jr!=='savepage')return;
          if(!freshNew&&!dirty)return;
          if(noteText.trim()&&noteText!==p.notes[noteIndex]?.text){tool='note';more=true;display();toast('轻点书页放下旁注，或清空旁注后保存');return;}
          if(!p.title.trim()){
            if(p.text.trim()||p.notes.length||p.scrap||p.strokes.length||p.stickers.length)p.title=p.text.trim().split(/\n/)[0]?.slice(0,18)||p.notes[0]?.text?.slice(0,18)||'随手记';
            else {tool='words';display();document.querySelector('[name=jrText]')?.focus();toast('先留下一句话或一张纸片');return;}
          }
          const source=get(b.id);if(!source){h.querySelector('[data-jr-draft]').textContent='这本手账已不可用，修改仍在草稿中。';return}
          const current=clone(source);const found=current.pages.findIndex(page=>page.id===p.id);
          if(found<0)current.pages.push(clone(p));else current.pages[found]=clone(p);
          savingPage=true;syncSave();
          if(!persist(current)){savingPage=false;syncSave();h.querySelector('[data-jr-draft]').textContent='未能保存，修改仍在当前页和草稿中。';return;}
          try{localStorage.removeItem(draftKey)}catch{}
          if(freshNew)undoAppend={bookId:b.id,pageId:p.id};pagePositions.set(b.id,current.pages.findIndex(pg=>pg.id===p.id));
          lastSaveMessage=freshNew?'已加入手账，可继续编辑。':'书页已保存，可继续编辑。';
          b=current;i=pagePositions.get(b.id);freshNew=false;dirty=false;hasSaved=true;savingPage=false;draftKey='roamind.page-edit.v1.'+b.id+'/'+p.id;
          h.querySelector('[data-jr-draft]').textContent=lastSaveMessage;syncSave();toast('书页已保存');
          const links=h.querySelector('.jr-saved-links');links.hidden=false;
          if(opts.fromFeed&&undoAppend?.pageId===p.id&&!links.querySelector('[data-jr=undoAdded]'))links.insertAdjacentHTML('afterbegin',action('undoAdded','撤销入册'));
        };
      },freshNew?'J03':'J04',opts.back?()=>{flushSaved();opts.back()}:undefined,{update:Boolean(workshopHost?.isConnected),onClose:flushSaved});
    }
    display();
  }
  function undo(b){
    if(!undoAppend||undoAppend.bookId!==b.id)return;
    const current=clone(get(b.id));current.pages=current.pages.filter(p=>p.id!==undoAppend.pageId);
    if(!persist(current))return;undoAppend=null;pagePositions.set(b.id,Math.max(0,current.pages.length-1));render();toast('已撤销，原片刻仍在回忆里');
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
    const [stock]=await Promise.all([imageOf(mediaArt['field-plain']),document.fonts.load('22px '+handFamily,b.title+(b.summary||'')+(b.place||'')).catch(()=>{})]);
    await paint(sheet,b,page,Math.max(0,b.pages.findIndex(p=>p.id===page?.id)),page?'page':'cover',resolution);
    if(paints.get(canvas)!==token)return;
    canvas.width=resolution;canvas.height=Math.round(resolution*1.5);
    const c=canvas.getContext('2d');c.scale(resolution/384,resolution/384);c.fillStyle='#f4efdf';c.fillRect(0,0,384,576);
    if(stock){c.globalAlpha=.84;c.drawImage(stock,0,0,384,576);c.globalAlpha=1;}
    c.fillStyle='#4d574b';c.font='12px '+handFamily;c.fillText(b.title,17,20);font(c,8,{latin:true});c.textAlign='right';c.fillText('R O A M I N D',366,18);c.textAlign='start';
    c.save();c.translate(192,238);c.rotate(-.012);c.shadowColor='#46331e48';c.shadowBlur=6;c.shadowOffsetX=2;c.shadowOffsetY=4;c.drawImage(sheet,-167,-209,334,418);c.restore();
    const note=b.summary?.trim();c.fillStyle=t.ink;c.font='23px '+handFamily;
    if(note)rows(c,wrapped(c,note,337,3),20,484,25);
    c.fillStyle='#586553';font(c,10);c.fillText([b.place,b.pages.length+' 页手记'].filter(Boolean).join('  ·  '),21,557);
    c.textAlign='right';c.fillStyle=t.accent;c.font='14px '+handFamily;c.fillText('游心旅行手账',365,557);c.textAlign='start';
    return canvas;
  }
  function filename(title){return (title||'旅行手账').replace(/[\\/:*?"<>|]/g,'_').slice(0,40);}
  async function downloadPng(canvas,name){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob){toast('图片未能生成，请重试');return;}
    const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename(name)+'.png';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),8000);
  }
  function showSummary(original){
    let b=clone(get(original.id));const choices=shareSources(b);
    const picks=[{id:'',label:'手账封面'}];
    b.pages.forEach(pg=>{
      const m=getMoment(pg),visual=choices.some(s=>s.id===m?.id),id=visual&&!picks.some(x=>x.id===m.id)?m.id:'page:'+pg.id;
      picks.push({id,label:pg.title||'手记',source:visual?(m.poster||mediaArt[m.cover]||''):mediaArt[stockFor[pg.layout]]});
    });
    const current=selectedLeaf(b);
    const key=b.shareMomentId===undefined?(picks.find(x=>x.id===current?.momentId||x.id==='page:'+current?.id)?.id||''):b.shareMomentId;
    const picker='<p class="jr-label">分享哪一页</p><div class="jr-shareimages" role="group" aria-label="选择手账书页或封面">'+picks.map(o=>'<button type="button" data-jr-shareimage="'+esc(o.id)+'" aria-pressed="'+(key===o.id)+'">'+(o.id?'<img '+(o.source?'src="'+esc(o.source)+'"':'')+' alt="">':'<canvas width="68" height="85" aria-hidden="true"></canvas>')+'<span>'+esc(o.label)+'</span></button>').join('')+'</div>';
    panelOf('纪念卡与成书','<div class="jr-shareproof">'+previewCanvas(b.title+'的旅行纪念卡')+'</div>'+picker+'<label>旅行结语<textarea name="jrSummary" rows="2" maxlength="40" placeholder="写给这趟旅行的一句话">'+esc(b.summary)+'</textarea></label><p class="jr-hint">导出的纪念卡将保留这一页的纸片、手绘和旁注。</p><div class="jr-workfoot">'+action('print','整本印制预览')+action('export','保存纪念卡图片','jr-inkbutton')+'</div>',h=>{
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
        }catch{toast('暂时无法导出，请重试。');}finally{btn.disabled=false;}
      };
    },'J06');
  }
  function printProof(b){
    const sheets=[null,...b.pages];
    panelOf('整本印制预览','<div class="jr-print-head"><h3>'+esc(b.title)+'</h3><p>160 × 200 毫米 · 封面与内页共 '+sheets.length+' 张</p></div><div class="jr-printgrid">'+sheets.map((p,i)=>'<figure>'+previewCanvas(p?.title||b.title)+'<figcaption>'+esc(i?'第 '+i+' 页 · '+p.title:'封面')+'</figcaption></figure>').join('')+'</div><p class="jr-hint">在系统打印窗口选择打印机或“另存为 PDF”，按原尺寸输出。</p>'+action('print','打印 / 存为 PDF','jr-inkbutton jr-wide'),h=>{
      h.querySelectorAll('canvas').forEach((cv,i)=>paint(cv,b,sheets[i],Math.max(0,i-1),i?'page':'cover',384));
      const btn=h.querySelector('[data-jr=print]');
      btn.onclick=async()=>{
        btn.disabled=true;btn.textContent='准备印刷页…';let frame;
        try{
          document.querySelectorAll('iframe.jr-printdoc').forEach(el=>el.remove());
          frame=document.createElement('iframe');frame.className='jr-printdoc';frame.title='旅行手账打印文档';document.body.append(frame);
          const doc=frame.contentDocument;doc.open();doc.write('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>'+esc(b.title)+'</title><style>@page{size:160mm 200mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}section{width:160mm;height:200mm;break-after:page;page-break-after:always}section:last-child{break-after:auto;page-break-after:auto}img{display:block;width:100%;height:100%}</style></head><body></body></html>');doc.close();
          for(const [i,p] of sheets.entries()){
            const cv=document.createElement('canvas');await paint(cv,b,p,Math.max(0,i-1),i?'page':'cover',1600);
            const section=doc.createElement('section'),image=doc.createElement('img');image.alt=p?.title||b.title;image.src=cv.toDataURL('image/jpeg',.96);section.append(image);doc.body.append(section);await image.decode();
          }
          frame.contentWindow.focus();frame.contentWindow.print();
        }catch{frame?.remove();toast('当前浏览器未能打开打印窗口，请重试。');}
        finally{btn.disabled=false;btn.textContent='打印 / 存为 PDF';}
      };
    },'J07',()=>showSummary(get(b.id)));
  }
  Object.assign(RoamindBooks,{mount,get,list:journals});
  return {decorate,addMoment,coverDraft:()=>active?.draft?clone(active.draft):null,restoreCoverDraft:draft=>{if(active&&draft){active.draft=clone(draft);render(active)}},drawCover:(canvas,book,resolution)=>paint(canvas,book,null,0,'cover',resolution),drawLeaf:(canvas,book,page,index,resolution)=>paint(canvas,book,page,index,'page',resolution),mountPlayer,leafAudio,leafCredit,
    editAt:(bookId,index,onSaved,tool)=>editPage(get(bookId),index,onSaved,tool),back:()=>false,hasMoment:(bookId,momentId)=>get(bookId)?.pages.some(p=>p.momentId===momentId)||false};
})();



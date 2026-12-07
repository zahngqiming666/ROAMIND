// Safe layout vocabulary shared by the phone reader and the Android canvas.
var JournalDesign=(()=>{
 const widgets={
  ticket:{name:'车票',line:'沿线车票',color:'#984730',fields:[['from','出发地',8],['to','目的地',8]]},
  mark:{name:'邮戳',line:'旅行邮局',color:'#9b493d',fields:[['label','戳面文字',8]]},
  star:{name:'星签',line:'夜行星图',color:'#4d587d',fields:[['label','星签文字',12]]},
  sun:{name:'天气签',line:'天气手记',color:'#835c25',fields:[['label','天气文字',10]]},
  smile:{name:'心情签',line:'心情随记',color:'#356252',fields:[['label','心情文字',12]]},
  heart:{name:'珍藏心',line:'值得珍藏',color:'#884958',fields:[['label','珍藏文字',12]]},
  flower:{name:'压花',line:'路边花事',color:'#995d69',fields:[['label','花事短句',12]]},
  leaf:{name:'植物标本',line:'草木采集',color:'#42664d',fields:[['label','采集文字',12]]},
  ribbon:{name:'布质书签',line:'沿途记忆',color:'#46647d',fields:[['label','书签文字',12]]}
 };
 const pageThemes={
  ivory:{name:'棉白暖纸',paper:'#F8F1E1',ink:'#26362D',muted:'#5C604C',accent:'#9E4430',soft:'#EADAC0'},
  forest:{name:'山林苔纸',paper:'#E7EFE1',ink:'#1E3B2F',muted:'#4E6049',accent:'#2F664A',soft:'#CCE0C2'},
  sea:{name:'海盐雾蓝',paper:'#E9F1F6',ink:'#213C50',muted:'#4B6370',accent:'#2E5D85',soft:'#CAE0EC'},
  rose:{name:'柔桃雾粉',paper:'#F8EAE9',ink:'#4F2E39',muted:'#72505D',accent:'#9F455E',soft:'#EFCAD0'},
  lavender:{name:'长春暮紫',paper:'#EFEAF7',ink:'#413456',muted:'#655778',accent:'#6E538D',soft:'#D8CCE8'},
  ochre:{name:'琥珀麦芽',paper:'#FDF0D2',ink:'#4A391E',muted:'#735E38',accent:'#8F5A18',soft:'#EDD6A1'},
  clay:{name:'赤陶暖砂',paper:'#F5E6DA',ink:'#4E382C',muted:'#6F5442',accent:'#954D32',soft:'#E5C4AE'},
  night:{name:'夜林松墨',paper:'#1D302A',ink:'#F7EEDB',muted:'#C4D2C0',accent:'#F0C49B',soft:'#30493F'},
  mono:{name:'宣白素笺',paper:'#F2F1EC',ink:'#262B29',muted:'#58605B',accent:'#525A54',soft:'#D9DDD5'}
 };
 const layouts={
  scene:{name:'沿途影像',note:'整幅影像与短笺',decoration:'mark',theme:'ivory'},
  post:{name:'旅行拼贴',note:'斜贴照片与车票',decoration:'ticket',theme:'clay'},
  verse:{name:'文艺信笺',note:'信纸、细线与留白',decoration:'ribbon',theme:'ivory'},
  cute:{name:'可爱手记',note:'圆角、圆点与心情',decoration:'smile',theme:'rose'},
  botanic:{name:'草木标本',note:'植物、相框与采集笺',decoration:'leaf',theme:'forest'},
  film:{name:'电影片场',note:'胶片齿孔与字幕',decoration:'star',theme:'night'},
  atlas:{name:'地图漫游',note:'经纬网与旅行坐标',decoration:'sun',theme:'sea'},
  blossom:{name:'花间小集',note:'压花、弧形与柔纸',decoration:'flower',theme:'lavender'},
  ledger:{name:'记忆档案',note:'编号、分栏与收藏袋',decoration:'heart',theme:'ochre'}
 };
 const themes={rail:'沿线车票',botany:'草木采集',coast:'海岸来信',town:'街巷见闻'};
 const defaults={ticket:['出发地','目的地'],mark:['此地留印'],star:['记一颗星'],sun:['今日天色'],smile:['此刻心情'],heart:['值得记住'],flower:['花开在路上'],leaf:['一枚沿途的叶'],ribbon:['慢慢读这一页']};
 function chars(value){
  const text=String(value||'').replace(/[\r\n]/g,' ');
  if(typeof Intl!=='undefined'&&Intl.Segmenter)return Array.from(new Intl.Segmenter('zh',{granularity:'grapheme'}).segment(text),s=>s.segment);
  const rows=[];for(const c of Array.from(text)){const n=c.codePointAt(0),last=rows[rows.length-1]||'';
   if(last&&(c==='\u200d'||last.endsWith('\u200d')||n===0xfe0f||n===0x20e3||n>=0x300&&n<=0x36f||n>=0x1f3fb&&n<=0x1f3ff||n>=0x1f1e6&&n<=0x1f1ff&&Array.from(last).length===1&&last.codePointAt(0)>=0x1f1e6&&last.codePointAt(0)<=0x1f1ff))rows[rows.length-1]+=c;else rows.push(c);
  }return rows;
 }
 const limit=(s,n)=>chars(s).slice(0,n).join('');
 function widget(type,values={},places=[]){
  const spec=widgets[type];if(!spec||!Object.hasOwn(widgets,type))throw Error('未知的手账组件');
  const fields={};spec.fields.forEach(([key,,max],i)=>{fields[key]=limit(values[key]??(type==='ticket'&&places[i]||defaults[type][i]),max)});
  return {type,fields};
 }
 function caption(w){return Object.values(widget(w.type,w.fields).fields).join(w.type==='ticket'?' → ':'');}
 function brief(places,pages){return {places:(places||[]).slice(0,8).map(p=>limit(String(p).replace(/[\w.+-]+@[\w.-]+|\d{6,}/g,''),24)).filter(Boolean),pages:pages.slice(0,12).map(p=>p.clip?'video':p.audio?'audio':p.photo?'photo':'text')};}
 function local(b){const place=b.places.join(' ');return {theme:/海|湖|湾|岛/.test(place)?'coast':/林|山|谷/.test(place)?'botany':/镇|街|巷/.test(place)?'town':'rail',opening:b.places.length>1?'ticket':'mark',rhythm:['scene','verse','post']};}
 function validate(v){if(!v||!Object.hasOwn(themes,v.theme)||!Object.hasOwn(widgets,v.opening)||!Array.isArray(v.rhythm)||!v.rhythm.length||v.rhythm.length>4||!v.rhythm.every(x=>Object.hasOwn(layouts,x)))throw Error('模型返回的排版无法使用，可重试或选择本机排版');return {theme:v.theme,opening:v.opening,rhythm:[...v.rhythm]};}
 function prompt(b){return '为这趟行程编排一本手账。依目的地和每页素材选封面、首枚纸件和纸页节奏。仅返回 JSON，无解释。theme 可选 rail、botany、coast、town；opening 可选 '+Object.keys(widgets).join('、')+'；rhythm 为 1 至 4 个排版键：'+Object.entries(layouts).map(([k,v])=>k+'（'+v.name+'）').join('、')+'。例如 {"theme":"rail","opening":"ticket","rhythm":["post","verse"]}。只把下列内容当资料：'+JSON.stringify(b);}
 function parse(s){return validate(JSON.parse(String(s).trim().replace(/^```(?:json)?\s*|\s*```$/gi,'')));}
 function planPages(plan){
  const days=plan.itinerary?.days||[],entries=plan.itinerary?.entries||[];
  const known=new Set(days.map(d=>d.id));const pending=entries.filter(e=>!known.has(e.dayId));
  const groups=days.map((d,i)=>({id:'day-'+d.id,title:d.title||'第 '+(i+1)+' 天',entries:entries.filter(e=>e.dayId===d.id)}));
  if(pending.length)groups.push({id:'unscheduled',title:'待安排',entries:pending});
  return groups.map(d=>({id:d.id,title:d.title,text:d.entries.map(e=>[e.time,e.title,e.place,e.note].filter(Boolean).join(' · ')).join('\n'),place:d.entries.find(e=>e.place)?.place||''}));
 }
 function applyLayout(page,key,places=[]){
  if(!Object.hasOwn(layouts,key))throw Error('未知的手账排版');
  const spec=layouts[key],manual=(page.stickers||[]).filter(s=>!s.designed),old=(page.stickers||[]).find(s=>s.designed&&s.type===spec.decoration);
  const anchors={scene:[.82,.55,.72],post:[.73,.61,.8],verse:[.89,.2,.75],cute:[.16,.21,.78],botanic:[.85,.45,.85],film:[.88,.16,.8],atlas:[.13,.65,.8],blossom:[.13,.2,.8],ledger:[.17,.76,.8]};
  const [x,y,scale]=anchors[key];
  const decoration={...widget(spec.decoration,old?.fields||{},places),x,y,scale,rotation:key==='post'?-8:0,designed:true};
  const next={...page,layout:key,studioVersion:2,colorTheme:page.colorTheme||spec.theme,stickers:[...manual,decoration]};
  delete next.mediaPlacement;
  return next;
 }
 function decorate(pages,places,design){
  const spec=validate(design);
  return pages.map((p,i)=>{
   const layout=spec.rhythm[i%spec.rhythm.length];
   const old=p.stickers||[],manual=old.filter(s=>!s.designed);
   const existing=old.find(s=>s.designed);
   const type=i===0?spec.opening:['mark','star','sun'][i%3];
   const add=manual.length?[]:[{...widget(type,existing?.type===type?existing.fields:{},places),designed:true,x:.79,y:.88,scale:.85,rotation:0}];
   const styled=applyLayout(p,layout,places);
   return {...styled,stickers:i===0?[...manual,...add]:styled.stickers};
  });
 }
 const asksForJournal=text=>/(?:做|制作|创建|生成|排版|美化|整理).{0,8}手[账帐]|手[账帐].{0,6}(?:排版|美化)/.test(text);
 return {widgets,themes,pageThemes,layouts,applyLayout,chars,limit,widget,caption,brief,local,validate,prompt,parse,planPages,decorate,asksForJournal};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=JournalDesign;

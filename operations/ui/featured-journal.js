const defaultFrame=()=>({cx:192,cy:200,width:320,height:180,angle:0,fit:'cover'});
const BASE='/desk/featured-journal';
const uid=()=>crypto.randomUUID();
const empty=()=>({version:1,cover:'',pages:[],plan:{title:'',template:'',startDate:'',destinations:[],itinerary:{days:[],entries:[]},routes:[],services:[]}});
const el=(tag,cls,content)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(content!=null)node.textContent=content;
  return node;
};
function action(label,fn,cls=''){
  const button=el('button',cls,label);button.type='button';button.onclick=fn;return button;
}
const safeSrc=value=>{
  if(!value)return '';
  try{const url=new URL(value,location.origin);
    return (url.protocol==='https:'||url.origin===location.origin)&&!url.username&&!url.password?url.href:'';
  }catch{return ''}
};

export function showFeaturedJournal(root,response,{api,message}){
 const book=structuredClone(response.draft||empty()),plan=book.plan;
 let version=response.version,published=response.publishedRevision,changed=false,busy=false,tab='书页',pageIndex=0;
 const tabs=['书页','分日行程','路线','在地服务'];
 const shell=el('section','feature-editor'),bar=el('div','feature-actions'),status=el('p','feature-state'),summary=el('section','feature-intro');
 const tabbar=el('div','feature-tabs'),editor=el('section','feature-fields'),preview=el('section','feature-preview');
 const body=el('div','feature-layout'),left=el('div','feature-pane');left.append(summary,tabbar,editor);body.append(left,preview);shell.append(bar,status,body);root.replaceChildren(shell);
 const save=action('保存草稿',()=>persist('save'),'primary'),publish=action('发布到手机端',()=>persist('publish')),withdraw=action('撤下公开手账',()=>persist('withdraw'));
 bar.append(save,publish,withdraw);
 const note=el('p','feature-preview-label','手机预览');preview.append(note);
 const reader=el('div','feature-reader');preview.append(reader);
 const dirty=()=>{changed=true;state()};
 function state(){
  status.textContent=(published===null?'尚未公开':published===0?'手机端正在展示演示手账':'手机端正在展示版本 '+published)+' · '+(changed?'草稿有改动':'草稿已同步');
  save.disabled=busy||!changed;publish.disabled=busy||changed||!version;withdraw.disabled=busy||published===null;
 }
 async function persist(actionName){
  if(busy)return;
  if(actionName==='withdraw'&&!window.confirm('撤下后，所有已发出的这本精选手账链接也会停止展示。确认撤下？'))return;
  busy=true;state();
  // Prevent the operator from editing a document while its save request is in flight.
  left.inert=true;
  try{
   if(actionName==='save'){
    const saved=await api(BASE,'PUT',{version,item:book});version=saved.version;changed=false;message('已保存手账草稿。');
   }else{
    const result=await api(BASE+'/publication','POST',{version,action:actionName});version=result.version;published=result.publishedRevision;
    message(actionName==='publish'?'已发布，小程序与安卓可读取此版本。':'已撤下公开手账。');
   }
  }catch(e){message(e.message)}finally{busy=false;left.inert=false;state()}
 }
 function field(parent,label,obj,k,opts={}){
  const holder=el('label','',label),input=el(opts.choices?'select':opts.multiline?'textarea':'input');
  if(opts.choices){
   for(const [value,caption] of opts.choices){const op=el('option','',caption);op.value=value;input.append(op)}
  }else if(!opts.multiline)input.type=opts.type||'text';
  input.value=opts.value??obj[k]??'';
  if(opts.placeholder)input.placeholder=opts.placeholder;
  if(opts.max)input.maxLength=opts.max;
  input.addEventListener(opts.choices?'change':'input',()=>{
   if(opts.write)opts.write(input.value);else obj[k]=input.value;
   dirty();
   if(opts.redraw)drawTab();
   drawPreview();
  });
  holder.append(input);parent.append(holder);return input;
 }
 const imageField=(parent,name,obj,k='image')=>field(parent,name,obj,k,{placeholder:'https://… 或站内媒体路径'});
 function intro(){
   summary.replaceChildren(el('h2','','手账封面'));
   const group=el('div','feature-grid');summary.append(group);
   field(group,'手账名称',plan,'title');field(group,'出发日期',plan,'startDate',{type:'date'});
   field(group,'目的地（多个用顿号分隔）',plan,'destinations',{value:plan.destinations.join('、'),write:s=>{plan.destinations=s.split(/[、，,]/).map(x=>x.trim()).filter(Boolean)}});
   imageField(group,'封面图片',book,'cover');
 }
 function rows(parent,items,name,create,render,{onRemove,onOpen}={}){
   for(const [i,item] of items.entries()){
     const details=el('details','feature-row'), head=el('summary','',item.title||item.where||name+' '+(i+1));
     details.append(head);const fields=el('div','feature-grid');details.append(fields);render(fields,item,i);
     details.addEventListener('toggle',()=>{if(details.open&&onOpen)onOpen(i)});
     const buttons=el('div','feature-row-actions');
     for(const [label,step] of [['上移',-1],['下移',1]]){
       const b=action(label,()=>{[items[i],items[i+step]]=[items[i+step],items[i]];dirty();drawTab();drawPreview()});b.disabled=i+step<0||i+step>=items.length;buttons.append(b);
     }
     buttons.append(action('移除'+name,()=>{
       if(!window.confirm('移除“'+(item.title||item.where||name)+'”？'))return;
       if(onRemove)onRemove(item);items.splice(i,1);dirty();drawTab();drawPreview();
     }));
     details.append(buttons);parent.append(details);
   }
   parent.append(action('添加'+name,()=>{const next=create();items.push(next);dirty();drawTab();drawPreview();
     // Open the appended row, including when it belongs to a nested route.
     const target=editor.querySelector('[data-new-id="'+lastAdded+'"]');
     if(target){for(let n=target;n&&n!==editor;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true;target.focus()}
   },'feature-add'));
 }
 let lastAdded='';
 function nameField(group,obj,key='title',label='名称'){
  const input=field(group,label,obj,key);
  if(obj===newItem)input.dataset.newId=lastAdded;
  input.addEventListener('input',()=>{const head=input.closest('details')?.querySelector(':scope > summary');if(head)head.textContent=input.value||label});
  return input;
 }
 let newItem;
 function created(obj){lastAdded=uid();newItem=obj;return obj}
 function drawBook(){
   rows(editor,book.pages,'书页',()=>created({title:'新书页',image:'',caption:'',credit:''}),(g,p)=>{
     nameField(g,p,'title','书页标题');imageField(g,'排版完成的页图',p);field(g,'页内说明',p,'caption',{multiline:true});field(g,'影像来源或署名',p,'credit');
     field(g,'动态影像类型',p,'kind',{value:p.motion?.kind||'',choices:[['','静态书页'],['video','视频'],['live','动态照片']],write:v=>{if(v)p.motion={frame:defaultFrame(),...p.motion,kind:v};else delete p.motion},redraw:true});
     if(p.motion){field(g,'动态影像地址',p.motion,'src');imageField(g,'透明叠层图（选填）',p.motion,'overlay');
       const geometry=el('details','feature-nested');geometry.append(el('summary','','影像在书页上的位置'));const frameFields=el('div','feature-grid'),frame=p.motion.frame??=defaultFrame();geometry.append(frameFields);g.append(geometry);
       for(const [k,label] of [['cx','横向中心'],['cy','纵向中心'],['width','宽度'],['height','高度'],['angle','倾斜角度']])field(frameFields,label,frame,k,{type:'number',write:v=>{frame[k]=Number(v)}});
     }
     field(g,'录音地址（选填）',p,'audio');
   },{onOpen:i=>{pageIndex=i;drawPreview()}});
 }
 function drawItinerary(){
   const {days,entries}=plan.itinerary;
   editor.append(el('h3','','行程日期'));
   rows(editor,days,'行程日',()=>created({id:uid(),title:'新的行程日'}),(g,d)=>nameField(g,d,'title','行程日名称'),{onRemove:d=>{entries.forEach(e=>{if(e.dayId===d.id)e.dayId=''})}});
   editor.append(el('h3','','当日安排'));
   rows(editor,entries,'安排',()=>created({id:uid(),dayId:days[0]?.id||'',kind:'activity',refId:'',title:'新安排',time:'',place:'',note:''}),(g,e)=>{
     nameField(g,e,'title','安排名称');
     field(g,'所属日期',e,'dayId',{choices:[['','待安排'],...days.map(d=>[d.id,d.title])]});
     field(g,'时间',e,'time',{type:'time'});field(g,'地点',e,'place');field(g,'行程备注',e,'note',{multiline:true});
     const opts=[['','独立活动'],...plan.routes.map(r=>['route/'+r.id,'路线 · '+r.title]),...plan.services.map(s=>['service/'+s.id,'服务 · '+s.title])];
     field(g,'关联路线或服务',e,'kind',{value:e.refId?e.kind+'/'+e.refId:'',choices:opts,write:v=>{const [kind,ref]=v.split('/');e.kind=kind||'activity';e.refId=ref||''}});
   });
 }
 function drawCatalog(route){
   const items=route?plan.routes:plan.services,kind=route?'路线':'服务';
   rows(editor,items,kind,()=>created({id:uid(),title:'新'+kind,provider:'',place:'',blocks:[],segments:[]}), (g,p)=>{
     nameField(g,p,'title',kind+'名称');field(g,route?'旅行社':'服务商',p,'provider');field(g,'地点',p,'place');
     imageField(g,'主图',p);field(g,'参考价说明',p,'priceHint');
     if(!route){field(g,'时长或规格',p,'duration');field(g,'服务包含',p,'includes',{multiline:true})}
     if(route){const section=el('section','feature-nested');g.append(section);section.append(el('h3','','路线站点'));
       rows(section,p.segments??=[],'站点',()=>created({when:'',where:'新站点',note:''}),(sg,s)=>{nameField(sg,s,'where','站名');field(sg,'时间',s,'when',{type:'time'});field(sg,'站点说明',s,'note',{multiline:true})});
     }
     const sections=el('section','feature-nested');g.append(sections);sections.append(el('h3','','详情图文'));
     rows(sections,p.blocks??=[],'图文段落',()=>created({title:'新段落',body:'',image:''}),(sg,b)=>{nameField(sg,b,'title','小标题');field(sg,'正文',b,'body',{multiline:true});imageField(sg,'段落配图',b)});
   },{onRemove:item=>{plan.itinerary.entries.forEach(entry=>{if(entry.kind===(route?'route':'service')&&entry.refId===item.id){entry.kind='activity';entry.refId=''}})}});
 }
 function drawTab(){
   tabbar.replaceChildren();
   for(const label of tabs){const b=action(label,()=>{tab=label;drawTab();drawPreview()});b.setAttribute('aria-pressed',String(tab===label));tabbar.append(b)}
   editor.replaceChildren();
   if(tab==='书页')drawBook();else if(tab==='分日行程')drawItinerary();else drawCatalog(tab==='路线');
 }
 function img(parent,url,alt){
  const src=safeSrc(url);if(!src)return;
  const image=el('img');image.src=src;image.alt=alt||'';parent.append(image);return image;
 }
 function drawPreview(){
   reader.replaceChildren();const badge=el('div','feature-reader-head',plan.destinations.join(' · ')||'旅行手账');reader.append(badge,el('h3','',plan.title||'未命名手账'));
   if(tab==='书页'){
    if(!book.pages.length){img(reader,book.cover,plan.title);reader.append(el('p','','添加书页后可在这里翻阅。'));return}
    pageIndex=Math.max(0,Math.min(pageIndex,book.pages.length-1));const p=book.pages[pageIndex];const sheet=el('figure','feature-sheet');reader.append(sheet);img(sheet,p.image,p.title);
    reader.append(el('h4','',p.title));if(p.caption)reader.append(el('p','',p.caption));
    if(p.motion?.src&&safeSrc(p.motion.src)){
      const m=p.motion,f=m.frame||defaultFrame(),slot=el('div','feature-clip');
      Object.assign(slot.style,{left:(100*f.cx/384)+'%',top:(100*f.cy/480)+'%',width:(100*f.width/384)+'%',height:(100*f.height/480)+'%',transform:'translate(-50%, -50%) rotate('+f.angle+'deg)'});
      const video=el('video');video.src=safeSrc(m.src);video.playsInline=true;video.preload='none';video.muted=m.kind==='live';video.style.objectFit=f.fit;
      const overlay=m.overlay&&img(sheet,m.overlay,'');if(overlay){overlay.className='feature-overlay';overlay.hidden=true}
      const toggle=action(m.kind==='live'?'▶ LIVE':'▶ 播放',async()=>{try{if(video.paused)await video.play();else video.pause()}catch{message('此媒体暂时无法播放，请核对素材地址。')}},'feature-play');
      video.addEventListener('playing',()=>{video.style.opacity='1';if(overlay)overlay.hidden=false;toggle.textContent='暂停'});
      const stop=()=>{toggle.textContent=m.kind==='live'?'▶ LIVE':'▶ 播放';if(video.ended){video.style.opacity='0';if(overlay)overlay.hidden=true}};
      video.addEventListener('pause',stop);video.addEventListener('ended',stop);
      slot.append(video,toggle);sheet.append(slot);
    }
    if(p.audio&&safeSrc(p.audio)){const audio=el('audio');audio.src=safeSrc(p.audio);audio.controls=true;audio.preload='none';reader.append(audio)}
    if(p.credit){const by=el('small');if(response.demo&&['demo-erhai','demo-yunnan-birds','demo-xizhou','demo-sound'].includes(p.credit)){const link=el('a','','影像来源与授权');link.href='/example/featured/credits.html#'+p.credit;link.target='_blank';link.rel='noopener';by.append(link)}else by.textContent=p.credit;reader.append(by)}
    const pager=el('div','feature-pager');const back=action('上一页',()=>{pageIndex--;drawPreview()}),next=action('下一页',()=>{pageIndex++;drawPreview()});back.disabled=!pageIndex;next.disabled=pageIndex===book.pages.length-1;
    pager.append(back,el('span','',(pageIndex+1)+' / '+book.pages.length),next);reader.append(pager);
   }else if(tab==='分日行程'){
    const {days,entries}=plan.itinerary;for(const d of [...days,{id:'',title:'待安排'}]){const matched=entries.filter(e=>e.dayId===d.id);if(!d.id&&!matched.length)continue;reader.append(el('h4','',d.title));for(const e of matched)reader.append(el('p','feature-stop',[e.time,e.title,e.place!==e.title?e.place:''].filter(Boolean).join(' · ')))}
   }else{
    const items=tab==='路线'?plan.routes:plan.services;
    for(const item of items){const card=el('article','feature-catalog-card');img(card,item.image,item.title);card.append(el('h4','',item.title),el('p','',[item.provider,item.priceHint].filter(Boolean).join(' · ')));for(const s of item.segments||[])card.append(el('p','feature-stop',[s.when,s.where].join(' ')));for(const b of item.blocks||[]){if(b.title)card.append(el('h5','',b.title));img(card,b.image,b.title);if(b.body)card.append(el('p','',b.body))}reader.append(card)}
   }
 }
 intro();drawTab();drawPreview();state();
}

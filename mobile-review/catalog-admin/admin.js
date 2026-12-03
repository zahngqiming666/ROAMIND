(()=>{
 'use strict';
 const el=id=>document.getElementById(id), frame=el('phone'), api='/api/review/catalog/';
 const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
 const copy=v=>JSON.parse(JSON.stringify(v));
 const latestUpload=new WeakMap();
 const image=key=>frame.contentWindow?.TourCatalog?.image(key)||'';
 let seed=[],items=[],currentId='',previewHiddenId='',tab='basics',csrf='',initial=false,dirty=false,busy=false,pendingUploads=0,editGeneration=0,previewTimer=null;
 let draft={revision:0,items:[]},published={revision:0,items:[]};
 const selected=()=>items.find(p=>p.id===currentId),original=id=>{const row=items.find(p=>p.id===id);return seed.find(p=>p.id===(row?.baseId||id))};
 function message(s){el('notice').hidden=!s;el('notice').textContent=s||'';}
 function state(){
  el('save').disabled=!initial||!dirty||busy||pendingUploads>0;
  el('publish').disabled=!initial||busy||pendingUploads>0||(!dirty&&JSON.stringify(draft.items)===JSON.stringify(published.items));
  el('status').textContent=pendingUploads?'正在处理图片…':busy?'正在保存…':!initial?'正在读取线路…':dirty?'有未保存修改':'草稿 '+draft.revision+' · 已发布 '+published.revision;
  const pos=items.findIndex(p=>p.id===currentId);
  el('up').disabled=pos<=0||busy;el('down').disabled=pos<0||pos===items.length-1||busy;
  el('preview-detail').disabled=!selected();el('add-route').disabled=!initial||busy||items.length>=100;
 }
 function stage(){
  try{const preview=previewHiddenId?items.map(p=>p.id===previewHiddenId?{...p,enabled:true}:p):items;frame.contentWindow?.TourCatalog?.preview(preview)}catch{message('手机预览暂未就绪。')}
 }
 function changed(redraw=false){
  dirty=true;editGeneration++;message('');if(redraw)render();else{list();heading();state();}
  clearTimeout(previewTimer);previewTimer=setTimeout(stage,220);
 }
 function normalized(doc){
  const entries=new Map(doc.items.map(item=>[item.id,item]));
  const main=doc.items.find(item=>item.enabled!==false&&item.featured);
  const source=[...seed,...doc.items.filter(v=>v.baseId&&!seed.some(p=>p.id===v.id)).map(v=>{const template=seed.find(p=>p.id===v.baseId);return template?{...template,id:v.id,baseId:v.baseId,featured:false}:null;}).filter(Boolean)];
  const merged=source.map((p,index)=>{
   const edited=entries.get(p.id)||{};
   const item={id:p.id,order:index,enabled:true,featured:Boolean(p.featured),title:p.title,summary:p.summary||'',yuan:p.yuan,priceUnit:p.priceUnit||'人',supplierName:p.supplier.name,poster:p.poster||p.image,times:copy(p.times),trip:p.trip,area:p.area||'',place:p.place||'',kind:p.kind||'',length:p.length||'',posterName:p.posterName||p.area||'',minimum:p.minimum||1,...(p.days?{days:copy(p.days)}:{}),...(p.blocks?{blocks:copy(p.blocks)}:{}),...copy(edited)};
   item.terms={};
   for(const key of ['includes','extra','strength','audience','prep','contract','payee','refund','policyHours','lateRate'])if(p.supplier[key]!==undefined)item.terms[key]=p.supplier[key];
   Object.assign(item.terms,edited.terms||{});
   if(main)item.featured=main.id===item.id;
   if(item.baseId&&!Array.isArray(item.departures))item.departures=[];
   if(item.blocks)item.blocks=item.blocks.map(b=>({title:'',text:'',caption:'',...b}));
   return item;
  }).sort((a,b)=>a.order-b.order);
  merged.forEach((p,i)=>p.order=i);
  if(!merged.some(p=>p.enabled&&p.featured)){const first=merged.find(p=>p.enabled);if(first)first.featured=true;}
  return merged;
 }
 async function read(key){const r=await fetch(api+key,{credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error('读取'+(key==='draft'?'草稿':'已发布线路')+'失败（'+r.status+'）');if(key==='draft')csrf=r.headers.get('X-Review-CSRF')||csrf;return r.json();}
 async function load(){
  if(busy)return;
  try{
   const [d,pub]=await Promise.all([read('draft'),read('published')]);
   if(!Array.isArray(d.items)||!Array.isArray(pub.items)||!csrf)throw Error('尚未取得本机管理会话。');
   draft=d;published=pub;items=normalized(draft);if(!items.some(x=>x.id===currentId))currentId=items[0]?.id||'';
   dirty=false;initial=true;message('');render();stage();
  }catch(e){message(e.message);state();}
 }
 async function write(key,method,body){
  const r=await fetch(api+key,{method,credentials:'same-origin',headers:{'Content-Type':'application/json','X-Review-CSRF':csrf},body:JSON.stringify(body)});
  const result=await r.json().catch(()=>({}));
  if(!r.ok){if(r.status===409)throw Error('另一窗口已更新目录。当前输入仍在此页，可读取最新草稿后重新应用。');throw Error(result.message||result.error||('操作失败（'+r.status+'）'));}
  return result;
 }
 const validDay=s=>{const date=new Date(s+'T12:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===s;};
 function validate(){
  for(const p of items){
   const fail=(t,text)=>{currentId=p.id;tab=t;render();throw Error((p.title||p.id)+' · '+text)};
   if(!p.title.trim()||!p.supplierName.trim())fail('basics','请填写线路名称与承办旅行社。');
   if(!Number.isInteger(p.minimum)||p.minimum<1||p.minimum>200||!Number.isInteger(p.terms.policyHours)||p.terms.policyHours<0||p.terms.policyHours>8760||!Number.isFinite(p.terms.lateRate)||p.terms.lateRate<0||p.terms.lateRate>1)fail('basics','请检查成团人数与退改比例。');
   if(!Number.isFinite(p.yuan)||p.yuan<=0||p.yuan>1000000)fail('basics','参考售价须大于零。');
   if(p.departures){
    const dates=new Set();for(const d of p.departures){
     if(!validDay(d.date)||dates.has(d.date))fail('slots','请填写有效且不重复的班期日期。');dates.add(d.date);
     if(!Number.isFinite(d.unit)||d.unit<=0||![d.capacity,d.joined].every(n=>Number.isInteger(n)&&n>=0&&n<=200)||d.joined>d.capacity)fail('slots','核对单价、可供名额与已报名数量。');
    }
   }
   if(!p.times?.length||p.times.some(([time,place])=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!place.trim()))fail('journey','至少保留一项有效时间与集合/停靠地点。');
   if(p.days?.some(row=>row.some(v=>!v.trim())))fail('journey','请填写每一天的主题、地点和活动说明。');
   if(p.blocks?.some(b=>!(b.title.trim()||b.text.trim()||b.image)||!Number.isInteger(b.day)||b.day<1||b.day>(p.days?.length||1)))fail('journey','请核对图文所属日期，并填写内容或选择一张图片。');
  }
 }
 async function persist(publish){
  if(!initial||busy||pendingUploads)return;
  try{
   validate();busy=true;state();const generation=editGeneration;
   if(dirty){const next=await write('draft','PUT',{revision:draft.revision,items:copy(items)});draft=next;dirty=generation!==editGeneration;}
   if(publish){published=await write('published','POST',{revision:draft.revision,publishedRevision:published.revision});
    try{localStorage.setItem('roamind:catalog-publication',String(Date.now()));if('BroadcastChannel' in window){const channel=new BroadcastChannel('roamind:catalog-publication');channel.postMessage(published.revision);channel.close()}}catch{}
    message('已发布到手机，发布版本 '+published.revision+'。');
   }else message('草稿已保存，版本 '+draft.revision+'。');
  }catch(e){message(e.message)}finally{busy=false;state();}
 }
 function heading(){const p=selected();if(!p)return;el('title').textContent=p.title||'未命名线路';el('identity').textContent=p.area||p.place||'线路编辑';}
 function list(){
  const query=el('query').value.trim().toLowerCase();el('count').textContent=items.filter(p=>p.enabled).length+' 条在售';
  el('routes').innerHTML=items.filter(p=>(p.title+' '+p.supplierName).toLowerCase().includes(query)).map(p=>'<button type="button" class="route" data-route="'+esc(p.id)+'" aria-current="'+(p.id===currentId)+'"><img alt="" src="'+esc(image(p.poster))+'"><span><b>'+esc(p.title||'未命名')+'</b><small>'+esc((p.enabled?p.featured?'主推':'已上架':'已下架')+' · '+p.supplierName)+'</small></span></button>').join('')||'<p class="help">没有符合条件的线路。</p>';
 }
 const field=(label,key,value,type='text',attributes='')=>'<label>'+label+'<input type="'+type+'" data-field="'+key+'" value="'+esc(value)+'" '+attributes+'></label>';
 const termsFields={includes:'费用包含',extra:'费用自理',strength:'活动强度',audience:'适合人群',prep:'出发准备',contract:'签约主体',payee:'收款主体',refund:'退款主体'};
 function commercial(p){
  const info=['area','place','kind','length','posterName'],labels=['目的地展示名称','集合地点','主题类型','行程时长','海报短标题'],max=[120,120,60,40,60];
  return '<details class="commercial-fields"><summary>目的地、时长与海报文案</summary><label>目录目的地<select data-field="trip">'+[['shaxi','沙溪'],['dianxi','喜洲'],['snow','丽江']].map(([key,label])=>'<option value="'+key+'" '+(p.trip===key?'selected':'')+'>'+label+'</option>').join('')+'</select></label>'+info.map((key,i)=>field(labels[i],key,p[key],'text','maxlength="'+max[i]+'"')).join('')+'</details>'+
   '<details class="commercial-fields"><summary>行前、费用与承办条款</summary>'+Object.entries(termsFields).map(([key,name])=>'<label>'+name+'<textarea data-term="'+key+'" maxlength="500">'+esc(p.terms[key]||'')+'</textarea></label>').join('')+field('按人计价的成团人数','minimum',p.minimum,'number','min="1" max="200"')+'<div class="grid"><label>全退提前小时数<input type="number" min="0" max="8760" step="1" data-term="policyHours" value="'+esc(p.terms.policyHours)+'"></label><label>不足时限的退款比例（%）<input type="number" min="0" max="100" step="0.01" data-term="lateRate" value="'+esc(Math.round(p.terms.lateRate*10000)/100)+'"></label></div></details>';
 }
 function basics(p){return field('线路名称','title',p.title,'text','maxlength="60"')+'<label>线路简介<textarea data-field="summary" maxlength="500">'+esc(p.summary)+'</textarea></label>'+field('承办旅行社','supplierName',p.supplierName,'text','maxlength="80"')+'<div class="grid">'+field('参考售价（元）','yuan',p.yuan,'number','min="0.01" step="0.01"')+'<label>计价单位<select data-field="priceUnit">'+['人','组','车'].map(unit=>'<option '+(p.priceUnit===unit?'selected':'')+'>'+unit+'</option>').join('')+'</select></label></div><p class="help">自定义班期可设置不同单价。手机将展示可订班期的最低价。</p>'+commercial(p);}
 function poster(p){
  const keys=[...new Set([original(p.id).poster||original(p.id).image,'tour-poster-lake','tour-poster-town','tour-poster-snow','tour-poster-xizhou'])];
  return '<div class="box"><h3>展示位置</h3><label class="checkbox"><input type="checkbox" data-enabled '+(p.enabled?'checked':'')+'>上架到线路目录</label><label class="checkbox"><input type="checkbox" data-featured '+(p.featured?'checked':'')+' '+(!p.enabled?'disabled':'')+'>设为首屏主推</label></div><div class="box"><h3>线路海报</h3><div class="artwork"><img id="poster-img" alt="当前海报" src="'+esc(image(p.poster))+'"><div><label>替换图片<input type="file" data-upload accept="image/png,image/jpeg,image/webp"></label><small>JPG、PNG 或 WebP；保持原比例。</small></div></div><div class="swatches">'+keys.map((key,i)=>'<button type="button" data-art="'+esc(key)+'" aria-label="选用'+(i?'内置海报 '+i:'原海报')+'" aria-pressed="'+(key===p.poster)+'"><img alt="" src="'+esc(image(key))+'"></button>').join('')+'</div></div>';
 }
 const rowField=(label,kind,index,col,value,type='text',attributes='')=>'<label>'+label+'<input type="'+type+'" data-kind="'+kind+'" data-row="'+index+'" data-col="'+col+'" value="'+esc(value)+'" '+attributes+'></label>';
 function slots(p){
  const custom=Array.isArray(p.departures);let body=p.baseId?'<p class="help">这条线路有独立班期和库存，可添加或移除出发日期。</p>':'<label class="checkbox"><input type="checkbox" data-custom '+(custom?'checked':'')+'>使用自定义班期</label>';
  if(!custom)return body+'<p class="help">当前按原线路生成班期。启用后可修改出发日期、单价和可供名额。</p>';
  for(const [i,d] of p.departures.entries())body+='<div class="box"><div class="inline"><h3>班期 '+(i+1)+'</h3><button type="button" data-remove="departures" data-index="'+i+'">移除</button></div><div class="grid">'+rowField('出发日期','departures',i,'date',d.date,'date')+rowField('单价（元 / '+esc(p.priceUnit)+'）','departures',i,'unit',d.unit,'number','min="0.01" step="0.01"')+rowField('可供名额','departures',i,'capacity',d.capacity,'number','min="0" max="200"')+rowField('已报名','departures',i,'joined',d.joined,'number','min="0" max="200"')+'</div></div>';
  return body+(!p.departures.length?'<p class="help">没有自定义班期，手机会显示暂无可订班期。</p>':'')+'<div><button data-add="departures">＋ 添加班期</button></div>';
 }
 function journey(p){
  let body='';if(p.days?.length){for(const [i,day] of p.days.entries())body+='<div class="box"><div class="inline"><h3>第 '+(i+1)+' 天</h3><button type="button" data-remove="days" data-index="'+i+'" >移除</button></div>'+rowField('当天主题','days',i,0,day[0])+rowField('主要地点','days',i,1,day[1])+rowField('活动说明','days',i,2,day[2])+'</div>';}body+='<div><button data-add="days">＋ 添加一天</button></div>';
  body+='<h3>集合与沿途停靠</h3>';for(const [i,t] of p.times.entries())body+='<div class="box"><div class="inline"><span>第 '+(i+1)+' 站</span><button type="button" data-remove="times" data-index="'+i+'" '+(p.times.length===1?'disabled':'')+'>移除</button></div><div class="grid">'+rowField('时间','times',i,0,t[0],'time')+rowField('地点或活动','times',i,1,t[1])+'</div></div>';
  body+='<div><button data-add="times">＋ 添加停靠</button></div><h3>分日图文</h3>';
  for(const [i,block] of (p.blocks||[]).entries()){
   body+='<div class="box story-block"><div class="inline"><label>所属日期<select data-block-day="'+i+'">'+Array.from({length:p.days?.length||1},(_,j)=>'<option value="'+(j+1)+'" '+(block.day===j+1?'selected':'')+'>第 '+(j+1)+' 天</option>').join('')+'</select></label><div class="row-actions"><button type="button" data-block-order="'+i+'" data-step="-1" '+(i===0?'disabled':'')+'>上移</button><button type="button" data-block-order="'+i+'" data-step="1" '+(i===p.blocks.length-1?'disabled':'')+'>下移</button><button type="button" data-remove="blocks" data-index="'+i+'">移除</button></div></div>'+
    rowField('小标题','blocks',i,'title',block.title,'text','maxlength="80"')+'<label>正文<textarea data-kind="blocks" data-row="'+i+'" data-col="text" maxlength="1000">'+esc(block.text)+'</textarea></label>'+
    (block.image?'<img class="block-image" alt="当前图文配图" src="'+esc(image(block.image))+'">':'')+'<label>配图<input type="file" data-block-upload="'+i+'" accept="image/jpeg,image/png,image/webp"></label>'+rowField('图说','blocks',i,'caption',block.caption||'','text','maxlength="160"')+(block.image?'<div><button type="button" data-clear-image="'+i+'">取下配图</button></div>':'')+'</div>';
  }
  return body+'<div><button data-add="blocks" '+((p.blocks||[]).length>=24?'disabled':'')+'>＋ 添加一段图文</button></div>';
 }
 function render(){const p=selected();list();heading();for(const b of el('tabs').children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));el('form').innerHTML=p?({basics,poster,slots,journey})[tab](p):'';state();}
 function featuredFallback(){if(!items.some(p=>p.enabled&&p.featured)){const first=items.find(p=>p.enabled);if(first)first.featured=true;}}
 function move(step){const at=items.findIndex(p=>p.id===currentId),to=at+step;if(at<0||to<0||to>=items.length)return;[items[to],items[at]]=[items[at],items[to]];items.forEach((p,i)=>p.order=i);changed(true);}
 async function upload(file,id,block){
  if(!file)return;const p=items.find(item=>item.id===id);if(!p)return;
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){message('请选择 JPG、PNG 或 WebP 图片。');return;}
  const target=block||p,ticket={};latestUpload.set(target,ticket);
  const url=URL.createObjectURL(file);pendingUploads++;state();try{
   const img=new Image();img.src=url;await img.decode();let side=1200,data='';
   while(side>=240){const ratio=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);data=canvas.toDataURL('image/webp',.84);if(data.length<=1000000)break;side=Math.floor(side*.76);}
   if(data.length>1000000)throw Error('图片过大，请换一张尺寸较小的图片。');
   if(!items.includes(p)||latestUpload.get(target)!==ticket)return;
   if(block){if(!(p.blocks||[]).includes(block))return;block.image=data;}else p.poster=data;
   changed(true);
  }catch(e){message(e.message||'图片读取失败。')}finally{URL.revokeObjectURL(url);pendingUploads--;state();}
 }
 el('add-route').onclick=()=>{
  const select=el('route-template');select.innerHTML=items.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.title)+'</option>').join('');select.value=currentId;
  el('route-name').value='';el('route-name').setCustomValidity('');el('create-route').showModal();el('route-name').focus();
 };
 el('cancel-create').onclick=()=>el('create-route').close();
 el('route-name').oninput=()=>el('route-name').setCustomValidity('');
 el('create-route-form').onsubmit=e=>{
  e.preventDefault();const template=items.find(p=>p.id===el('route-template').value),name=el('route-name').value.trim();
  if(!template||items.length>=100)return;
  if(!name){el('route-name').setCustomValidity('请输入线路名称。');el('route-name').reportValidity();return}
  const base=original(template.id),row={...copy(template),id:'custom-'+crypto.randomUUID(),baseId:base.id,title:name,enabled:false,featured:false,order:items.length};
  const slots=template.departures||frame.contentWindow.CommerceTours.baseDepartures(base.id).map(d=>({...d,unit:template.yuan+d.unit-base.yuan}));
  row.departures=slots.map(d=>({...d,joined:0}));items.push(row);el('query').value='';currentId=row.id;tab='basics';previewHiddenId='';el('create-route').close();changed(true);
  el('form').querySelector('[data-field="title"]').focus();message('已创建下架草稿。保存后可继续编辑，在「海报与上架」中上架并发布。');
 };
 el('query').oninput=list;el('routes').onclick=e=>{const b=e.target.closest('[data-route]');if(b){currentId=b.dataset.route;previewHiddenId='';render();stage();}};
 el('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;render();}};
 el('up').onclick=()=>move(-1);el('down').onclick=()=>move(1);el('save').onclick=()=>persist(false);el('publish').onclick=()=>persist(true);
 el('reload').onclick=()=>{if(!dirty||confirm('放弃本页尚未保存的输入，重新读取草稿？'))load();};
 el('form').oninput=e=>{const target=e.target,p=selected();if(!p)return;
  if(target.dataset.field){p[target.dataset.field]=target.type==='number'?target.value===''?null:Number(target.value):target.value;changed();}
  else if(target.dataset.term){const key=target.dataset.term;p.terms[key]=target.type==='number'?(target.value===''?null:Number(target.value)/(key==='lateRate'?100:1)):target.value;changed();}
  else if(target.dataset.kind){const {kind,row,col}=target.dataset;p[kind][row][col]=target.type==='number'?target.value===''?null:Number(target.value):target.value;changed();}
 };
 el('form').onchange=e=>{const t=e.target,p=selected();if(!p)return;
  if(t.hasAttribute('data-upload')){upload(t.files[0],p.id);return;}
  if(t.hasAttribute('data-block-upload')){upload(t.files[0],p.id,p.blocks[Number(t.dataset.blockUpload)]);return;}
  if(t.hasAttribute('data-block-day')){p.blocks[Number(t.dataset.blockDay)].day=Number(t.value);changed();return;}
  if(t.hasAttribute('data-enabled')){p.enabled=t.checked;if(!p.enabled)p.featured=false;featuredFallback();changed(true);}
  if(t.hasAttribute('data-featured')){items.forEach(item=>item.featured=item===p&&t.checked);featuredFallback();changed(true);}
  if(t.hasAttribute('data-custom')){if(t.checked)p.departures=copy(frame.contentWindow.CommerceTours.baseDepartures?.(p.baseId||p.id)||[]).map(d=>({date:d.date,unit:p.yuan+(d.unit-original(p.id).yuan),capacity:d.capacity,joined:p.baseId?0:d.joined||0}));else delete p.departures;changed(true);}
 };
 el('form').onclick=e=>{const b=e.target.closest('button'),p=selected();if(!b||!p)return;
  if(b.dataset.art){latestUpload.delete(p);p.poster=b.dataset.art;changed(true);return;}
  if(b.hasAttribute('data-clear-image')){const block=p.blocks[Number(b.dataset.clearImage)];latestUpload.delete(block);delete block.image;changed(true);return;}
  if(b.hasAttribute('data-block-order')){const i=Number(b.dataset.blockOrder),j=i+Number(b.dataset.step);if(j<0||j>=p.blocks.length)return;[p.blocks[i],p.blocks[j]]=[p.blocks[j],p.blocks[i]];changed(true);return;}
  if(b.dataset.remove){const group=b.dataset.remove,at=Number(b.dataset.index);p[group].splice(at,1);if(group==='days')for(const block of p.blocks||[]){if(block.day>at+1)block.day--;else if(block.day===at+1)block.day=Math.max(1,Math.min(block.day,p.days.length));}changed(true);return;}
  if(b.dataset.add){const k=b.dataset.add;if(k==='blocks'){(p.blocks??=[]).push({day:1,title:'',text:''});}else (p[k]??=[]).push(k==='days'?['','','']:k==='times'?['09:00','']:{date:'',unit:p.yuan,capacity:8,joined:0});changed(true);}
 };
 el('preview-list').onclick=()=>{previewHiddenId='';frame.src='/?catalog=draft#tour';};
 el('preview-detail').onclick=()=>{previewHiddenId=selected()?.enabled?'':currentId;stage();if(!frame.contentWindow.CommerceTours?.openItem(currentId))message('请先上架这条线路后再预览详情。');};
 frame.addEventListener('load',()=>{try{const tours=frame.contentWindow.CommerceTours;if(!tours?.baseProducts){message('手机线路目录未就绪，请重新载入此页。');return;}seed=tours.baseProducts();if(!initial)load();else stage();}catch{message('当前手机预览与后台没有使用同一地址。');}});
 if(frame.contentDocument?.readyState==='complete'&&frame.contentWindow.CommerceTours?.baseProducts){seed=frame.contentWindow.CommerceTours.baseProducts();load();}
 window.addEventListener('beforeunload',e=>{if(dirty||pendingUploads){e.preventDefault();e.returnValue=''}});
})();

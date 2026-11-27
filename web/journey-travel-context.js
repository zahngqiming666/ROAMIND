import {hasAdministrativePlace,normalizeAdministrativePlace,localityFromProvider,compareLocations} from './journey-location-model.js';
import {captureLocation} from './journey-media.js';
let C;
const captures=new WeakMap();
const key=owner=>'youxin:city-lookup-consent:v1:'+owner;
const consent=owner=>{try{return localStorage.getItem(key(owner));}catch{return null;}};
const rememberConsent=(owner,value)=>{try{localStorage.setItem(key(owner),value);}catch{/* this capture still works without durable consent */}};
const get=(form,name)=>form.elements.namedItem(name)?.value??'';
const esc=value=>C.esc(String(value??''));
const adminFields=['country','country_code','province','province_code','city','city_code'];
const button=(action,label)=>'<button type="button" data-action="'+action+'">'+label+'</button>';
function setField(form,name,value){let field=form.elements.namedItem(name);if(!field){field=document.createElement('input');field.type='hidden';field.name=name;form.append(field);}field.value=value??'';}
function placeOf(form){const p={name:get(form,'place_name'),source:get(form,'place_source')||'manual'};for(const name of adminFields)if(get(form,name))p[name]=get(form,name);const lat=get(form,'latitude'),lng=get(form,'longitude');if(String(lat).trim()!==''&&String(lng).trim()!==''){p.latitude=Number(lat);p.longitude=Number(lng);}return normalizeAdministrativePlace(p);}
async function bounded(promise,ms=5500){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('网络暂不可用')),ms);})]);}finally{clearTimeout(timer);}}
function valid(s){return captures.get(s.form)===s&&!s.closed&&s.owner===C.who()&&s.form.isConnected!==false;}
function refresh(s){
 if(!valid(s))return;
 const place=placeOf(s.form),signature=JSON.stringify([place?.country,place?.province,place?.city]);
 if(s.signature!==signature){s.signature=signature;s.decision=null;}
 s.place=place;s.change=compareLocations(s.context?.last_location?.place,place);
 const status=s.node.querySelector('[data-tc-status]');if(status)status.textContent=s.message||'';
 const consentUI=s.consent==='allow'?'<small>城市识别：BigDataCloud</small>':s.consent==='deny'?'<span>城市识别已关闭</span>'+button('tc-city-enable','开启')+button('tc-manual','手动填写'):'<p>自动识别城市会将本次设备坐标和 IP 发送给 BigDataCloud。也可以只手动填写地点。</p>'+button('tc-city-enable','同意并识别城市')+button('tc-city-manual','手动填写');
 let choice='';
 if(s.change.changed&&!s.form.dataset.bookId){
  const newSelected=s.decision?.type==='new',existing=s.decision?.type==='existing';
  choice='<div class="tc-crossing"><h2>来到'+esc(s.change.current_label)+'了</h2><p>上一处是'+esc(s.change.previous_label)+'，这一刻放在哪里？</p><div class="tc-choices">'+button('tc-new-journey',(newSelected?'✓ ':'')+'开始新的旅程')+button('tc-existing-journey',(existing?'✓ ':'')+'加入已有旅程')+'</div>';
  if(newSelected)choice+='<label>旅程名字<input name="travel_title" maxlength="160" value="'+esc(s.newTitle||((place?.city||place?.province||'新')+'的旅行'))+'"></label>';
  if(existing)choice+='<label>选择旅程<select name="travel_existing"><option value="">请选择</option>'+s.journeys.map(j=>'<option value="'+esc(j.id)+'" '+(s.decision.id===j.id?'selected':'')+'>'+esc(j.title||j.destination||'未命名旅程')+'</option>').join('')+'</select></label>'+(s.next?button('tc-more-journeys','加载更多旅程'):'')+(!s.journeys.length?'<p>暂时没有可写入的旅程，可以开始新的一程。</p>':'');
  choice+='</div>';
 }
 s.node.innerHTML='<div class="tc-city-state" role="status" data-tc-status>'+esc(s.message||'')+'</div><div class="tc-location-consent">'+consentUI+'</div>'+choice;
 if(!s.change.changed&&s.context?.last_location?.journey_id&&!get(s.form,'journey_id')&&s.journeys.some(j=>j.id===s.context.last_location.journey_id))selectJourney(s.form,s.context.last_location.journey_id,s.journeys);
}
function selectJourney(form,id,items){const field=form.elements.namedItem('journey_id');if(!field)return;if(![...field.options].some(o=>o.value===id)){const item=items.find(j=>j.id===id),option=document.createElement('option');option.value=id;option.textContent=item?.title||item?.destination||'这段旅程';field.append(option);}field.value=id;}
export function initTravelContext(context){C=context;}
export function mountTravelCapture(form,value={}){
 if(!form||form.dataset.id||captures.has(form))return;
 const owner=C.who(),node=document.createElement('section');node.className='tc-capture-context';node.setAttribute('aria-label','地点与旅程');
 (form.querySelector('.sx-capture-context')||form.querySelector('.jx-media-composer'))?.after(node);
 for(const field of adminFields)setField(form,field,value[field]??value.place?.[field]??'');
 const s={owner,form,node,consent:consent(owner),context:null,contextKnown:false,journeys:[],next:null,decision:null,signature:null,lookup:0,message:'',closed:false};
 s.autoLabel=['当前位置',value.city,value.province].filter(Boolean).includes(get(form,'place_name'));
 if(['device','bigdatacloud'].includes(get(form,'place_source'))&&get(form,'latitude')&&get(form,'longitude'))s.coords={latitude:Number(get(form,'latitude')),longitude:Number(get(form,'longitude'))};
 captures.set(form,s);
 const dialog=form.closest('dialog');dialog?.addEventListener('close',()=>{s.closed=true;s.controller?.abort();},{once:true});
 form.addEventListener('youxin:location',event=>{if(valid(s)&&event.detail?.status==='located'){s.coords=event.detail.coords;if(s.consent==='allow')void lookupCity(s,s.coords);else{s.message='已记录坐标，城市可手动补充';refresh(s);}}else if(valid(s)){s.message='地点待补，下次回到瞬间时会提醒';refresh(s);}});
 form.addEventListener('input',event=>{if(!valid(s))return;const name=event.target.name;if(name==='travel_title'){s.newTitle=event.target.value;return;}if(['country','province','city','place_name','latitude','longitude'].includes(name)){s.lookup++;s.controller?.abort();if(name==='place_name')s.autoLabel=false;if(adminFields.includes(name)){setField(form,name+'_code','');if(s.coords&&Number(get(form,'latitude'))===s.coords.latitude&&Number(get(form,'longitude'))===s.coords.longitude){setField(form,'latitude','');setField(form,'longitude','');s.coords=null;}if(s.autoLabel||get(form,'place_name')==='当前位置'){setField(form,'place_name',get(form,'city')||get(form,'province'));s.autoLabel=true;}setField(form,'place_source','manual');s.message='已采用手动地点';refresh(s);}}});
 form.addEventListener('change',event=>{if(event.target.name==='travel_existing'&&s.decision?.type==='existing')s.decision.id=event.target.value;});
 s.ready=Promise.allSettled([bounded(C.request('/journey-capture-context')),bounded(C.request('/journeys?limit=100'))]).then(results=>{
  if(!valid(s))return;const [context,list]=results;
  if(context.status==='fulfilled'){s.context=context.value;s.contextKnown=!context.value._unavailable;}else s.message='暂时无法核对上一程，记录与时间仍会保留';
  if(list.status==='fulfilled'){s.journeys=(list.value.items||[]).filter(j=>j.customer_id===owner||j.role==='owner'||j.role==='editor');s.next=list.value.next_cursor;}
  refresh(s);
 });
 refresh(s);
}
async function lookupCity(s,coords){
 if(!valid(s)||s.consent!=='allow')return;
 const generation=++s.lookup;s.controller?.abort();s.controller=new AbortController();const controller=s.controller;
 s.message='正在识别所在城市…';s.locating=true;refresh(s);
 const timeout=setTimeout(()=>controller.abort(),6500);
 try{
  // Only the current capture's browser Geolocation event supplies coordinates.
  const url=new URL('https://api.bigdatacloud.net/data/reverse-geocode-client');url.search=new URLSearchParams({latitude:String(coords.latitude),longitude:String(coords.longitude),localityLanguage:'zh'});
  const response=await fetch(url,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});if(!response.ok)throw Error('城市识别暂不可用');
  const place=localityFromProvider(await response.json(),coords);if(!place||!hasAdministrativePlace(place))throw Error('未得到明确城市');
  if(!valid(s)||generation!==s.lookup)return;
  for(const field of adminFields)setField(s.form,field,place[field]||'');
  if(!get(s.form,'place_name')||get(s.form,'place_name')==='当前位置'){setField(s.form,'place_name',place.name||place.city||place.province);s.autoLabel=true;}
  setField(s.form,'place_source','bigdatacloud');s.message=[place.province,place.city].filter(Boolean).join(' · ');s.locating=false;refresh(s);C.saveDraft(s.form);
  const label=s.form.querySelector('.sx-capture-location');if(label)label.textContent=s.message;
 }catch{if(valid(s)&&generation===s.lookup){s.locating=false;s.message='城市尚未确认，可手动填写；内容和时间照常保留';refresh(s);}}
 finally{clearTimeout(timeout);}
}
export async function prepareTravelCapture(form,body){
 const s=captures.get(form);if(!s)return get(form,'journey_id');
 if(s.ready)await s.ready;if(!valid(s))throw Error('记录界面或账号已变化，请重新打开');
 body.place=placeOf(form);refresh(s);s.place=body.place;s.change=compareLocations(s.context?.last_location?.place,body.place);
 body.location_pending=!hasAdministrativePlace(body.place);
 // Validate before any new container is created, including media-only audio.

 if(form.dataset.bookId)return get(form,'journey_id')||form.dataset.bookId;
 if(s.change.changed&&!s.decision){refresh(s);s.node.scrollIntoView({block:'nearest'});throw Error('这次跨了城市或省份，请选择开始新旅程，或加入已有旅程。');}
 if(s.change.changed&&s.decision?.type==='existing'){
  const id=get(form,'travel_existing')||s.decision.id;if(!s.journeys.some(j=>j.id===id))throw Error('请选择一个可以写入的旅程');selectJourney(form,id,s.journeys);return id;
 }
 if(s.change.changed&&s.decision?.type==='new'){
  if(s.createdJourney)return s.createdJourney;
  const title=get(form,'travel_title').trim()||s.newTitle||((body.place?.city||body.place?.province||'新')+'的旅行');
  const result=await C.request('/journeys','POST',{title,destination:[body.place?.province,body.place?.city].filter(Boolean).join(' · '),timezone:body.timezone,start_date:body.local_date?.length===10?body.local_date:null,client_id:('travel:'+form.dataset.clientId).slice(0,150)});
  if(!valid(s))throw Error('账号或记录已变化，请重新核对旅程');s.createdJourney=result.item.id;selectJourney(form,result.item.id,[result.item]);return result.item.id;
 }
 return get(form,'journey_id');
}
export async function pendingLocationBanner(){
 try{const data=await C.request('/journey-capture-context');if(!data.pending_count)return '';return '<aside class="tc-pending-banner" role="status"><div><strong>还有'+Number(data.pending_count)+'条片刻，地点待补</strong><span>内容和记录时间都已保留</span></div><a href="#location-pending">补一下 →</a></aside>';}catch{return '';}
}
export async function pendingLocationPage(){
 const data=await C.request('/moments?location_pending=1&limit=100');
 return '<main class="jx-main tc-pending-page" data-journey-screen="location-pending"><a href="#moments">← 瞬间</a><h1>把地点补上</h1><p>填写当时所在的省份、城市。原来的时间和内容会保留。</p>'+((data.items||[]).length?(data.items||[]).map(item=>'<article><time>'+esc(item.local_date||item.recorded_at?.slice(0,10)||'时间待补')+'</time><p>'+esc((item.text||'这一刻的影像或声音').slice(0,140))+'</p><button type="button" data-action="tc-fill-location" data-id="'+esc(item.id)+'">补充地点</button></article>').join(''):'<div class="jx-empty"><h2>地点都补好了</h2><a href="#moments">回到瞬间</a></div>')+(data.next_cursor?'<p>还有更多记录，补完这一页后会继续显示。</p>':'')+'</main>';
}
function manualFields(place={}){return '<label>省 / 州<input name="province" maxlength="120" value="'+esc(place.province||'')+'" placeholder="例如：云南省" required></label><label>城市<input name="city" maxlength="120" value="'+esc(place.city||'')+'" placeholder="例如：大理市" required></label><label>具体地点（可选）<input name="place_name" maxlength="300" value="'+esc(place.name||'')+'" placeholder="你当时在哪里"></label>';}
export async function travelContextAction(el){
 const action=el?.dataset?.action;if(!action?.startsWith('tc-'))return false;
 const owner=C.who();if(!owner)throw Error('请先登录');
 if(action==='tc-city-revoke'){rememberConsent(owner,'deny');C.toast?.('已关闭自动城市识别，可以手动填写地点');return true;}
 if(action==='tc-fill-location'){
  const {item}=await C.request('/moments/'+encodeURIComponent(el.dataset.id));if(owner!==C.who())throw Error('账号已变化');
  C.dialog('补充当时的地点','<form id="tc-location-form" data-owner="'+esc(owner)+'" data-id="'+esc(item.id)+'" data-version="'+item.version+'"><p>只补地点，原记录时间保持不变。</p>'+manualFields(item.place)+'<div class="jx-form-error" role="alert"></div><button type="submit">保存地点</button></form>');
  const form=document.querySelector('#tc-location-form');form._originalPlace=item.place;return true;
 }
 const form=el.closest('form'),s=captures.get(form);if(!s||!valid(s))return true;
 if(action==='tc-city-enable'){s.consent='allow';rememberConsent(owner,'allow');refresh(s);await captureLocation(form,{automatic:false});return true;}
 if(action==='tc-city-manual'){s.consent='deny';rememberConsent(owner,'deny');refresh(s);}
 if(action==='tc-city-manual'||action==='tc-manual'){form.querySelector('.sx-capture-optional').open=true;form.querySelector('[data-compose-field=place]').open=true;form.elements.namedItem('province')?.focus();return true;}
 if(action==='tc-new-journey'){s.decision={type:'new'};refresh(s);return true;}
 if(action==='tc-existing-journey'){s.decision={type:'existing',id:s.journeys.some(j=>j.id===get(form,'journey_id'))?get(form,'journey_id'):''};refresh(s);return true;}
 if(action==='tc-more-journeys'&&s.next){const data=await C.request('/journeys?limit=100&cursor='+encodeURIComponent(s.next));if(valid(s)){s.journeys.push(...data.items.filter(j=>j.customer_id===owner||['owner','editor'].includes(j.role)));s.next=data.next_cursor;refresh(s);}return true;}
 return true;
}
export async function travelContextSubmit(form){
 if(form?.id!=='tc-location-form')return false;if(form.dataset.busy)return true;form.dataset.busy='true';const submit=form.querySelector('button[type=submit]');submit.disabled=true;
 try{
  if(form.dataset.owner!==C.who())throw Error('账号已变化，请重新打开');
  const province=get(form,'province').trim(),city=get(form,'city').trim();if(!province||!city)throw Error('请填写当时所在省份和城市');
  const place=normalizeAdministrativePlace({...form._originalPlace,province,city,name:get(form,'place_name').trim()||city,province_code:'',city_code:'',source:'manual'});
  await C.request('/moments/'+encodeURIComponent(form.dataset.id),'PATCH',{version:Number(form.dataset.version),place,location_pending:false});
  form.closest('dialog')?.close();C.invalidate();C.toast?.('地点已补好，原记录时间已保留');await C.redraw();
 }catch(error){form.querySelector('.jx-form-error').textContent=error.message;}finally{delete form.dataset.busy;submit.disabled=false;}return true;
}


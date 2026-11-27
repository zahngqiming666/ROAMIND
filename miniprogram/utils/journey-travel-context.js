// Only fresh device WGS84 coordinates may be sent to the client geocoder.
const {hasAdministrativePlace,localityFromProvider,compareLocations}=require('./journey-location-model');
const {administrativeEdit}=require('./location-edit');
const consentKey=owner=>'youxin:city-consent:v1:'+owner;
const placeFields=['placeName','latitude','longitude','province','city','province_code','city_code','country_code'];
const fingerprint=form=>JSON.stringify(placeFields.map(key=>form[key]??''));
const writable=(item,owner)=>item.customer_id===owner||['owner','editor'].includes(item.role||item._role);
function bounded(action){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('定位超时')),8000);action(value=>{clearTimeout(timer);resolve(value)},error=>{clearTimeout(timer);reject(error)})})}
module.exports=api=>({
 data:{cityConsentOpen:false,crossCityOpen:false,crossCity:null,crossCityTargets:[],crossCityLabels:[],crossCityIndex:0,pendingLocationCount:0,pendingLocations:[],pendingLocationOpen:false,pendingLocationItem:null,pendingLocationForm:{},pendingLocationError:'',pendingLocationBusy:false,captureLocationReview:'',pendingLocationReview:''},
 cancelCaptureLocation(){this.captureLocationRequest=(this.captureLocationRequest||0)+1;this.captureCityTask?.abort?.();this.captureCityTask=null;this.setData({cityConsentOpen:false,crossCityOpen:false,captureLocationState:'idle'})},
 async captureLocation(){
  if(this.isHidden||this.data.view!=='moment-form'||!this.draft||this.draft.kind!=='moment'||this.draft.editing||this.draft.importMode||this.data.busy)return;
  const draft=this.draft,owner=this.data.accountId,request=this.captureLocationRequest=(this.captureLocationRequest||0)+1,before=fingerprint(this.data.form);
  const current=()=>this.draft===draft&&owner===this.data.accountId&&request===this.captureLocationRequest&&!this.isHidden&&(!getApp().globalData.customer?.id||getApp().globalData.customer.id===owner);
  this.setData({captureLocationState:'pending',cityConsentOpen:false});this.refreshCaptureContext();
  try{
   if(typeof wx.getLocation!=='function')throw Error('定位暂不可用');
   const coords=await bounded((resolve,reject)=>wx.getLocation({type:'wgs84',success:resolve,fail:reject}));
   if(!current())return;if(fingerprint(this.data.form)!==before){this.setData({captureLocationState:'idle'});return}
   if(!Number.isFinite(coords.latitude)||!Number.isFinite(coords.longitude)||Math.abs(coords.latitude)>90||Math.abs(coords.longitude)>180)throw Error('无法读取有效位置');
   this.setData({'form.latitude':coords.latitude,'form.longitude':coords.longitude,'form.placeSource':'device',captureLocationState:'ready',captureLocationReview:''});draft.operationId=api.key();this.persistDraft();this.refreshCaptureContext();
   const consent=wx.getStorageSync(consentKey(owner));
   if(consent!==true){if(consent!==false)this.setData({cityConsentOpen:true});return}
   if(this.data.offline)return;
   const acquired=fingerprint(this.data.form);this.setData({captureLocationState:'pending'});
   const result=await bounded((resolve,reject)=>{this.captureCityTask=wx.request({url:'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude='+encodeURIComponent(coords.latitude)+'&longitude='+encodeURIComponent(coords.longitude)+'&localityLanguage=zh',method:'GET',timeout:8000,success:r=>r.statusCode===200?resolve(r.data):reject(Error('城市识别失败')),fail:reject})});
   if(!current())return;if(fingerprint(this.data.form)!==acquired){this.setData({captureLocationState:'idle'});return}
   const place=localityFromProvider(result,coords);if(!hasAdministrativePlace(place))throw Error('城市尚未识别');
   const patch={captureLocationState:'ready','form.placeSource':'bigdatacloud'};for(const key of ['province','city','province_code','city_code','country_code'])patch['form.'+key]=place[key]||'';
   this.setData(patch);draft.operationId=api.key();this.persistDraft();
  }catch{if(current())this.setData({captureLocationState:'failed'})}
  finally{if(current())this.refreshCaptureContext()}
 },
 async allowCityLookup(){if(!this.draft||this.data.busy)return;wx.setStorageSync(consentKey(this.data.accountId),true);this.setData({cityConsentOpen:false});return this.captureLocation()},
 chooseManualCity(){if(!this.draft)return;wx.setStorageSync(consentKey(this.data.accountId),false);this.cancelCaptureLocation();this.setData({composerDetails:true,moreFields:true,composerFocus:false});wx.hideKeyboard?.();this.refreshCaptureContext()},
 async loadTravelContext(){
  if(!this.data.accountId)return;const owner=this.data.accountId;
  if(!this.data.offline)try{const result=await this.request('/journey-capture-context');if(owner!==this.data.accountId||this.isHidden)return;this.offline().remember('moment',result.pending||[]);this.offline().rememberCaptureContext(result)}catch{}
  if(owner===this.data.accountId)this.refreshPendingLocation();
 },
 refreshPendingLocation(){const context=this.offline().captureContext();this.setData({pendingLocationCount:context.pending_count,pendingLocations:context.pending.map(item=>({...item,pending_label:item.text||item.place?.name||'照片、声音或片刻',pending_date:item.local_date||item.recorded_at?.slice(0,10)||'日期不详'}))})},
 ensureTravelJourney(place){
  const draft=this.draft;if(!draft||draft.editing||draft.importMode||draft.journeyId)return true;
  const context=this.offline().captureContext(),comparison=compareLocations(context.last_location?.place,place);
  const key=JSON.stringify([context.last_location?.moment_id,place]);if(!comparison.changed)return true;
  if(draft.travelChoice?.key===key)return true;
  const targets=this.data.journeys.filter(item=>writable(item,this.data.accountId));this.crossCityKey=key;
  this.setData({crossCityOpen:true,crossCity:comparison,crossCityTargets:targets,crossCityLabels:targets.map(x=>x.display_title||x.title||x.destination||'未命名旅程'),crossCityIndex:0,composerFocus:false});wx.hideKeyboard?.();return false;
 },
 cancelTravelChoice(){this.setData({crossCityOpen:false})},
 async treasureJourney(){if(this.data.busy||!this.data.journey)return;const journey=this.data.journey;if(this.data.offline||journey.sync_status&&journey.sync_status!=='synced'){this.setData({error:'请先联网同步旅程，再加入特别珍藏'});return}this.setData({busy:true,error:''});const owner=this.data.accountId;try{await this.request('/journey-treasures','POST',{journey_id:journey.id},true,false,api.key());if(owner===this.data.accountId)this.setData({notice:'已加入特别珍藏，仅自己可见'})}catch(e){if(owner===this.data.accountId)this.setData({error:e.message})}finally{if(owner===this.data.accountId)this.setData({busy:false})}},
 pickTravelJourney(event){this.setData({crossCityIndex:Number(event.detail.value)})},
 async moreTravelJourneys(){await this.moreJourneys();const targets=this.data.journeys.filter(item=>writable(item,this.data.accountId));this.setData({crossCityTargets:targets,crossCityLabels:targets.map(x=>x.display_title||x.title||x.destination||'未命名旅程')})},
 async chooseNewTravelJourney(){if(!this.draft||this.data.busy)return;this.draft.travelChoice={key:this.crossCityKey,kind:'new'};this.setData({crossCityOpen:false});this.persistDraft();return this.saveMoment()},
 async chooseExistingTravelJourney(){const target=this.data.crossCityTargets[this.data.crossCityIndex];if(!this.draft||this.data.busy||!target||!writable(target,this.data.accountId))return;this.draft.travelChoice={key:this.crossCityKey,kind:'existing'};this.draft.journeyId=target.id;this.setData({crossCityOpen:false,journeyPicker:this.data.journeys.findIndex(x=>x.id===target.id)+1});this.persistDraft();return this.saveMoment()},
 openPendingLocation(){this.refreshPendingLocation();this.setData({pendingLocationOpen:true,pendingLocationItem:null,pendingLocationError:''})},
 closePendingLocation(){if(!this.data.pendingLocationBusy)this.setData({pendingLocationOpen:false,pendingLocationItem:null,pendingLocationError:''})},
 editPendingLocation(event){const item=this.data.pendingLocations.find(x=>x.id===event.currentTarget.dataset.id);if(!item||item.author_id!==this.data.accountId)return;this.setData({pendingLocationItem:item,pendingLocationForm:{province:item.place?.province||'',city:item.place?.city||'',name:item.place?.name||'',placeSource:item.place?.source||'',latitude:item.place?.latitude??'',longitude:item.place?.longitude??''},pendingLocationError:'',pendingLocationReview:''})},
 pendingLocationInput(event){const key=event.currentTarget.dataset.field;if(!['province','city','name'].includes(key))return;const form=this.data.pendingLocationForm,{patch,note}=administrativeEdit({...form,placeName:form.name},key,event.detail.value),data={['pendingLocationForm.'+key]:event.detail.value,pendingLocationReview:note};for(const [field,value]of Object.entries(patch))data['pendingLocationForm.'+(field==='placeName'?'name':field)]=value;if(key==='name')data['pendingLocationForm.placeNameManual']=true;this.setData(data)},
 async savePendingLocation(){
  const item=this.data.pendingLocationItem,owner=this.data.accountId;if(!item||item.author_id!==owner||this.data.pendingLocationBusy)return;
  this.setData({pendingLocationBusy:true,pendingLocationError:''});
  try{
   const f=this.data.pendingLocationForm,place={...item.place,province:(f.province||'').trim(),city:(f.city||'').trim(),name:(f.name||'').trim()};if(!place.province||!place.city)throw Error('请填写当时所在的省份和城市');delete place.province_code;delete place.city_code;if(f.latitude===''&&f.longitude===''){delete place.latitude;delete place.longitude}if(f.placeSource)place.source=f.placeSource;
   await this.prepareLocalWrite();if(owner!==this.data.accountId||this.isHidden)return;
   this.offline().enqueue('moment',{place,location_pending:false,version:item.version},{localId:item.local_id||item.id,serverId:item.server_id||(!item.sync_status?item.id:null),journeyRef:item.journey_id,mediaLocalIds:item.local_media_ids||[],opId:api.key()});
   this.setData({pendingLocationItem:null,notice:'地点已补充，原时间、原文和媒体保留'});await this.syncQueue();await this.loadTravelContext();
  }catch(e){if(owner===this.data.accountId)this.setData({pendingLocationError:e.message})}finally{if(owner===this.data.accountId)this.setData({pendingLocationBusy:false})}
 }
});
module.exports.consentKey=consentKey;

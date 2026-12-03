const m=require('./market-model');
const library=require('./edition-library');
const api=require('./api');
const dataset=e=>e.currentTarget.dataset;
const notify=title=>wx.showToast({title,icon:'none'});
const find=(xs,id)=>xs.find(x=>x.id===id);
const features=['stay','charter','photo','experience'];
const shownCities=[{id:'dianxi',label:'喜洲',lat:25.855,lon:100.123},{id:'shaxi',label:'沙溪',lat:26.317,lon:99.849},{id:'snow',label:'丽江',lat:26.872,lon:100.23}];
const customModes=[{id:'day',title:'只安排一天',sub:'接送、向导和体验按一日衔接',photo:m.art('svc-guide')},{id:'full',title:'设计整段旅行',sub:'按天看路线，按项看预算',photo:m.art('svc-path')}];
module.exports=function market(area){
 const isTour=area==='tour';
 return {
 data:{isMainTab:true,area,isTour,scene:'',activePrimary:isTour?'all':'browse',activeSecond:isTour?'all':'catalog',activeRail:'all',cities:shownCities,customModes,peopleOptions:[1,2,3,4,5,6,7,8],projects:m.catalogue.projects.map(p=>({...p,photo:m.art(p.image)})),hero:0,day:0,series:0,assets:false,safeRight:92,safeTop:22},
 load(){return this.onShow()},
 onLoad(){this.stack=[];this.rows=[];this.userKey='';this.setData({safeTop:wx.getWindowInfo?.().statusBarHeight||wx.getSystemInfoSync?.().statusBarHeight||22});const rect=wx.getMenuButtonBoundingClientRect?.();const width=wx.getWindowInfo?.().windowWidth;if(rect&&width)this.setData({safeRight:Math.max(84,width-rect.left+8)});
  if(wx.loadSubpackage)wx.loadSubpackage({name:'market',success:()=>this.setData({assets:true}),fail:()=>this.setData({assets:true})});else this.setData({assets:true});
 },
 onShow(){this.getTabBar?.()?.setData({selected:isTour?2:1,hidden:!!this.data.scene});let key='';try{key=m.scope(area)}catch{}const local=m.edition();if(key!==this.userKey||local!==this.data.local||!this.initialized){this.initialized=true;this.userKey=key;this.rows=[];this.stack=[];this.setData({scene:'',local});this.liveRecords=[];this.rebuild();this.refresh()}else if(!this.data.loading)this.consumeLink()},
 async refresh(){const ticket=this.ticket=(this.ticket||0)+1;this.setData({loading:true,error:''});try{const data=this.data.local?m.demo(area):await m.live(area);if(ticket!==this.ticket)return;this.rows=data;this.rebuild();await this.consumeLink()}catch(e){if(ticket===this.ticket){this.setData({error:e.message});const msg=this.directMarketLink||wx.getStorageSync('roamind:market:open');if(msg?.scope===area){if(msg.action==='request'&&!msg.sku)await this.consumeLink();else this.show('unavailable','暂时无法读取目录',{unavailable:e.message,canRetry:true})}}}finally{if(ticket===this.ticket)this.setData({loading:false})}},
 async consumeLink(){
  const direct=this.directMarketLink,msg=direct||wx.getStorageSync('roamind:market:open');if(msg?.scope!==area)return;
  if(direct)this.directMarketLink=null;else wx.removeStorageSync('roamind:market:open');
  this.dismiss();
  if(msg.owner&&msg.owner!==library.scope())return this.show('unavailable','账号已变化',{unavailable:'请使用原账号重新打开。'});
  const action=msg.action||(msg.id?'detail':'search');
  if(action==='unavailable')return this.show('unavailable','无法打开',{unavailable:msg.message});
  if(action==='detail'){
   if(!find(this.rows,msg.id))return this.show('unavailable','当前无法查看',{unavailable:'这项内容已下架或不在当前可用目录。'});
   return this.openItem(msg.id);
  }
  if(action==='records'){
   this.setData({activePrimary:'mine',activeSecond:'all',activeRail:'all'});this.rebuild();await this.loadMine();
   if(msg.id){if(this.data.results.some(r=>r.id===msg.id))return this.openRecord({currentTarget:{dataset:{id:msg.id}}});return this.show('unavailable','无法打开这份记录',{unavailable:'当前账号没有可查看的对应记录。'})}
   return;
  }
  if(action==='request'){
   const fields=msg.fields||{},o=msg.sku&&find(this.rows,msg.sku);
   this.pendingInquiry={...fields};
   if(msg.sku&&!o)return this.show('unavailable','项目暂不可用',{unavailable:'原项目已下架或不在当前目录。可以保留需求，重新选择项目。',canReselect:true});
   return this.openInquiry(o,fields.service_type||msg.type,fields);
  }
  if(action==='place')return this.place({currentTarget:{dataset:{}}});
  if(action==='day'||action==='custom')return this.custom({currentTarget:{dataset:{id:action==='day'?'day':'full'}}});
  if(action==='home')return this.resetMarketState();this.openSearch();
 },
 openInquiry(offer,type,fields){
  const project=find(this.data.projects,type)||find(this.data.projects,'experience');
  const item=offer||{id:'request-'+project.id,generic:true,type:project.id,title:project.title,photo:project.photo,area:fields.destination||'',priceText:'按需咨询',provider:'游心在地行家'};
  const prefill={};for(const [k,v] of Object.entries({origin:fields.destination||offer?.area,date:fields.service_date,end:fields.date_end,people:fields.people,budget:fields.budget_cents!=null?Number(fields.budget_cents)/100:undefined,description:fields.description,requirements:fields.requirements}))if(v!=null&&v!=='')prefill[k]=v;
  this.beginForm(item,null,prefill);
 },
 retryMarket(){this.dismiss();return this.refresh()},
 reselectInquiry(){
  const f=this.data.scene==='form'?this.data.form:null;
  if(f)this.pendingInquiry={destination:f.origin,service_date:f.date,date_end:f.end,people:f.people,budget_cents:f.budget!==''&&f.budget!=null?Math.round(Number(f.budget)*100):null,description:f.description,requirements:f.requirements};
  this.show('reselect','重新选择项目',{inquiryChoices:this.rows,inquiryTypes:this.data.projects.filter(p=>['stay','photo','makeup','guide','experience','charter','transfer'].includes(p.id))});
 },
 chooseInquiry(e){
  const {id,type}=dataset(e),fields=this.pendingInquiry||{};
  this.dismiss();this.openInquiry(id?find(this.rows,id):null,type,fields);
 },
 state(){return m.saved(area)},
 rebuild(){
  const d=this.data,mine=d.activePrimary==='mine',saved=this.userKey?this.state():{records:[],favorites:[]},rows=this.rows||[],cities=this.data.local?shownCities:[...new Set(rows.map(x=>isTour?x.trip:x.city).filter(Boolean))].map(v=>({id:v,label:v}));
  const known=m.catalogue.groups,all=m.pair('all','总览');
  const primary=isTour?[m.pair('all','全部目的地'),...cities.map(c=>m.pair(c.id,c.label)),m.pair('mine','我的订单')]:m.pairs({browse:'找行家',mine:'我的服务'});
  let secondary,rail,results=[],featured=[],other=[],sectionTitle='';
  if(mine){
   secondary=isTour?[m.pair('all','全部地点'),...cities.map(c=>m.pair(c.id,c.label))]:m.pairs({all:'全部状态',fav:'收藏',requests:'已提交'});
   rail=isTour?m.pairs({all:'全部',pending:'待办理',closed:'已结束'}):[m.pair('all','全部'),...known.map(x=>m.pair(x.id,x.label))];
   const records=d.local?saved.records:(this.liveRecords||[]);const relevant=records.filter(r=>(d.activeRail==='all'||(isTour?(d.activeRail==='closed')===['cancelled','withdrawn','completed','customer_cancelled'].includes(r.stage):r.group===d.activeRail))&&(!isTour||d.activeSecond==='all'||r.trip===d.activeSecond));
   const favs=!isTour&&d.activeSecond!=='requests'?rows.filter(o=>saved.favorites.includes(o.id)&&(d.activeRail==='all'||o.group===d.activeRail)).map(o=>({...o,favorite:true,stageText:'已收藏'})):[];
   results=[...(d.activeSecond==='fav'?[]:relevant),...favs];sectionTitle=isTour?'我的订单':'我的服务';
  }else if(isTour){
   let allowed=rows.filter(o=>d.activePrimary==='all'||o.trip===d.activePrimary);
   secondary=m.pairs({all:'全部时长',multi:'多日',day:'一日',half:'半日',short:'2 小时'}).filter(c=>c.id==='all'||allowed.some(o=>o.lengthKey===c.id));
   allowed=allowed.filter(o=>d.activeSecond==='all'||o.lengthKey===d.activeSecond);
   rail=m.pairs({all:'全天',early:'清晨',morning:'上午',afternoon:'午后'}).filter(c=>c.id==='all'||allowed.some(o=>o.hourKey===c.id));results=allowed.filter(o=>d.activeRail==='all'||o.hourKey===d.activeRail);
  }else{
   secondary=m.pairs({catalog:'选项目',nearby:'附近推荐',plan:'行程定制'});rail=[all,...known.map(x=>m.pair(x.id,x.label))];
   const visible=d.projects.filter(p=>d.activeRail==='all'||p.group===d.activeRail),allGroups=d.activeRail==='all';
   featured=allGroups?features.map(key=>find(visible,key)).filter(Boolean):visible;other=allGroups?visible.filter(p=>!features.includes(p.id)):[];
   results=rows.filter(o=>(d.activeRail==='all'||o.group===d.activeRail)&&(!d.placeId||o.city===d.placeId||o.area===d.placeLabel));
   sectionTitle=d.activeSecond==='nearby'?'附近推荐':d.activeSecond==='plan'?'行程定制':(find(known,d.activeRail)?.title||'在地行家');
  }
  this.setData({primary,secondary,rail,featured,other,results,lead:results[0]||null,shelf:results.slice(1),sectionTitle,mine,cities,hero:0,railLabel:mine?'状态':isTour?'出发':'分类'});
 },
 axis(e){const {level,id}=dataset(e);if(level==='primary'){this.setData({activePrimary:id,activeRail:'all',activeSecond:isTour||id==='mine'?'all':'catalog'});if(id==='mine')this.loadMine()}else if(level==='secondary')this.setData({activeSecond:id,activeRail:'all'});else this.setData({activeRail:id,...(!isTour&&!this.data.mine?{activeSecond:'catalog'}:{})});this.setData({scrollTop:this.data.scrollTop===0?0.01:0});this.rebuild()},
 async loadMine(){if(this.data.local)return;const token=this.userKey;try{const list=await m.records(area);if(this.userKey!==token)return;this.liveRecords=list;this.rebuild()}catch(e){this.setData({error:e.message})}},
 resetMarketState(){this.stack=[];this.dismiss();this.setData({activePrimary:isTour?'all':'browse',activeSecond:isTour?'all':'catalog',activeRail:'all',scrollTop:this.data.scrollTop===0?0.01:0});this.rebuild()},
 pickServiceCategory(){this.resetMarketState()},pickTourCategory(){this.resetMarketState()},
 show(scene,heading,data={}){this.stack.push({scene:this.data.scene,heading:this.data.heading,active:this.data.active,project:this.data.project,placeChoices:this.data.placeChoices,offers:this.data.offers,record:this.data.record,day:this.data.day,series:this.data.series,form:this.data.form});this.setData({scene,heading,sheetError:'',sheetBusy:false,canReselect:false,canRetry:false,...data});this.getTabBar?.()?.setData({hidden:true})},
 dismiss(){this.stack=[];this.setData({scene:'',active:null,sheetError:'',playing:false});this.getTabBar?.()?.setData({hidden:false})},
 back(){if(this.data.sheetBusy)return;if(this.stack.length<=1)return this.data.marketAlias?this.exitAlias():this.dismiss();const prev=this.stack.pop();this.setData({...prev,playing:false,sheetError:''})},
 exitAlias(){const stack=typeof getCurrentPages==='function'?getCurrentPages():[];if(stack.length>1)return wx.navigateBack({delta:1});wx.switchTab({url:isTour?'/pages/tours-home/tours-home':'/pages/services-home/services-home'})},
 close(){if(!this.data.sheetBusy){if(this.data.marketAlias)this.exitAlias();else this.dismiss()}},
 openSearch(){this.show('search',isTour?'搜索线路':'搜索在地项目',{query:'',matches:this.rows})},
 query(e){const query=e.detail.value;const matches=this.rows.filter(o=>[o.title,o.provider,o.area,o.summary,o.categoryLabel].join(' ').toLowerCase().includes(query.trim().toLowerCase()));this.setData({query,matches})},
 about(){this.show('about','为什么选在地行家')},settings(){wx.navigateTo({url:'/studio-tools/settings'})},assistant(){wx.navigateTo({url:'/pages/assistant/assistant'})},
 place(e){const id=dataset(e).id,project=find(this.data.projects,id);const known=this.data.cities;const choices=known.filter(c=>!project||this.rows.some(o=>o.type===id&&o.city===c.id));this.show('place',project?'为'+project.title+'选地点':'选择位置',{project:project||null,placeQuery:'',placeChoices:choices,allChoices:choices});if(dataset(e).gps)this.locate()},
 placeInput(e){const v=e.detail.value.trim();this.setData({placeQuery:v,placeChoices:this.data.allChoices.filter(c=>c.label.includes(v)||v.includes(c.label))})},
 locate(){if(this.locating)return;this.locating=true;wx.getLocation({type:'gcj02',success:p=>{const options=this.data.placeChoices.filter(o=>Number.isFinite(o.lat));const distance=o=>Math.hypot((o.lat-p.latitude)*111,(o.lon-p.longitude)*98);options.sort((a,b)=>distance(a)-distance(b));if(options[0]&&distance(options[0])<65)this.choosePlaceId(options[0].id);else this.setData({sheetError:'当前位置附近暂无已收录项目。请选择目的地。'})},fail:()=>this.setData({sheetError:'未取得位置，可输入城市或选择下方地点。'}),complete:()=>{this.locating=false}})},
 choosePlace(e){this.choosePlaceId(dataset(e).id)},
 choosePlaceId(id){const city=find(this.data.allChoices||[],id),label=city?.label||'',p=this.data.project;
  if(!p){this.dismiss();this.setData({placeId:id,placeLabel:label});return this.rebuild()}
  const offers=this.rows.filter(o=>o.type===p.id&&(!id||o.city===id));this.show('offers',p.title,{offers,offerPlace:label||'全部地点'});
 },
 tapItem(e){this.openItem(dataset(e).id)},
 async openItem(id){let o=find(this.rows,id);if(!o){notify('该项目已下架');return}this.show('detail',isTour?'线路详情':o.title,{active:o,day:0,series:0,playing:false,favorite:this.state().favorites.includes(id),totalRoutes:this.rows.length,index:this.rows.indexOf(o)+1});
  if(!o.sample){const key=this.userKey;try{const r=await api.request((isTour?'/tours/':'/experiences/')+encodeURIComponent(id),'GET',null,false);
   if(this.data.active?.id!==id||key!==this.userKey)return;
   if(isTour)this.setData({active:m.liveTour(r.item)});else{const details=r.item.details||{},image=library.mediaUrl(details.image_url,getApp().globalData.apiBase)||o.photo;this.setData({active:{...o,photo:image,gallery:[{photo:image,kind:'photo',title:o.title}],summary:r.item.description||o.summary,duration:r.item.duration_minutes?r.item.duration_minutes+' 分钟':'',includes:details.booking_requirements||'',excludes:details.cancellation_policy||''}})}
  }catch(e){if(this.data.active?.id===id)this.setData({sheetError:e.message})}}
 },
 routeNext(e){const i=(this.rows.findIndex(x=>x.id===this.data.active.id)+Number(dataset(e).step)+this.rows.length)%this.rows.length;this.back();this.openItem(this.rows[i].id)},
 compare(){const offers=this.data.results;if(offers.length<2)return;this.show('compare','比较线路',{offers,compareOptions:offers.map(o=>o.title),comparison:[offers[0],offers[1]]})},
 pickCompare(e){const old=this.data.comparison.slice(),side=Number(dataset(e).side),o=this.data.offers[Number(e.detail.value)];if(o.id===old[1-side].id)old[1-side]=old[side];old[side]=o;this.setData({comparison:old})},
 touchRoute(e){if(isTour&&this.data.scene==='detail')this.drag=e.touches[0]},
 releaseRoute(e){const start=this.drag;this.drag=null;if(!start||this.data.scene!=='detail')return;const x=e.changedTouches[0].clientX-start.clientX,y=e.changedTouches[0].clientY-start.clientY;if(Math.abs(x)>66&&Math.abs(x)>Math.abs(y)*1.8)this.routeNext({currentTarget:{dataset:{step:x>0?-1:1}}})},poster(){const url=this.data.active?.photo;if(url)wx.previewImage({current:url,urls:[url]})},
 changeDay(e){this.setData({day:Number(dataset(e).n)})},gallery(e){this.setData({series:e.detail.current})},
 async playClip(){const id=this.data.active.id;try{const fs=wx.getFileSystemManager(),path=wx.env.USER_DATA_PATH+'/roamind-atelier-v1.mp4';try{if(fs.statSync(path).size!==462861)throw Error()}catch{const code=await require.async('../market/video.js');fs.writeFileSync(path,code,'base64')}if(this.data.scene==='detail'&&this.data.active?.id===id)this.setData({playing:true,clipPath:path})}catch{this.clipError()}},clipError(){this.setData({playing:false,sheetError:'此设备暂时不能播放这段影像，请重试。'})},
 favorite(){const o=this.data.active,s=this.state(),old=s.favorites.includes(o.id);s.favorites=old?s.favorites.filter(id=>id!==o.id):[...s.favorites,o.id];try{m.store(area,s);this.setData({favorite:!old});this.rebuild()}catch(e){notify(e.message)}},
 plan(){try{this.show('plan','加入行程安排',{plans:library.list()})}catch(e){notify(e.message)}},
 selectPlan(e){try{const p=m.projectPlan(library.scope(),area,this.data.active,dataset(e).id);this.back();notify('已加入「'+p.title+'」')}catch(e){this.setData({sheetError:e.message})}},
 custom(e){const id=dataset(e).id==='day'?'custom-day':'custom-trip';const item=find(this.rows,id)||{id,type:'custom',title:id==='custom-day'?'只安排一天':'设计一段旅行',group:'custom',area:this.data.placeLabel||'',provider:'游心行程顾问',image:'svc-path',photo:m.art('svc-path'),priceText:'按方案报价'};this.beginForm(item)},
 formStart(){this.beginForm(this.data.active)},
 beginForm(o,prior=null,prefill=null){
  if(isTour&&!o.departures?.length){notify('当前暂无可订班期');return}
  const draft=prior?.values||this.state().drafts[o.id]||{},today=m.iso(new Date());
  this.submissionKey=prior?.id||draft.key||api.key();this.editingRecord=prior;
  this.show('form',isTour?'班期与预订':o.type==='custom'?'定制全程':'提交询价',{active:o,step:0,today,inquiryPrefilled:!!prefill,peopleOptions:Array.from({length:Math.max(8,Math.min(100,Number(prefill?.people||draft.people)||1))},(_,i)=>i+1),form:{people:1,rooms:1,dep:0,date:'',end:'',description:'',requirements:'',retained:'',origin:o.area||'',budget:'',extras:[],...draft,...(prefill||{})},extraOptions:this.data.projects.filter(p=>['stay','transfer','guide','photo','experience'].includes(p.id)).map(p=>({...p,checked:(draft.extras||[]).includes(p.id)})),total:o.departures?.[draft.dep||0]?.amount*(draft.people||1)||0});
 },
 saveDraft(){try{const value=this.state();if(!this.editingRecord)value.drafts[this.data.active.id]={...this.data.form,key:this.submissionKey};m.store(area,value)}catch(e){this.setData({sheetError:e.message})}},
 field(e){const name=dataset(e).field;if(!['people','rooms','dep','date','end','description','requirements','retained','origin','budget'].includes(name))return;let value=e.detail?.value??dataset(e).value;if(name==='people'||name==='rooms')value=Number(value)+1;if(name==='dep')value=Number(value);this.setData({['form.'+name]:value,sheetError:''});const f=this.data.form;this.setData({total:(this.data.active.departures?.[f.dep]?.amount||0)*f.people});this.saveDraft()},
 extras(e){this.setData({'form.extras':e.detail.value,extraOptions:this.data.extraOptions.map(p=>({...p,checked:e.detail.value.includes(p.id)}))});this.saveDraft()},
 nextForm(){if(!this.data.form.origin.trim()){this.setData({sheetError:'请输入出发地点'});return}this.setData({step:1,sheetError:''})},prevForm(){this.setData({step:0,sheetError:''})},
 async submit(){if(this.data.sheetBusy)return;const f=this.data.form,o=this.data.active,user=this.userKey;if((f.date&&f.date<this.data.today)||(f.end&&f.end<(f.date||this.data.today))){this.setData({sheetError:'请核对开始和结束日期'});return}
 if(!isTour&&o.type==='stay'&&(!f.date||!f.end||f.end<=f.date)){this.setData({sheetError:'请选择入住与退房日期，至少入住一晚'});return}
 if(o.type==='custom'&&!f.requirements.trim()&&!f.description.trim()){this.setData({sheetError:'请填写想去的地方或行程需求'});return}
 if(isTour&&(!o.departures[f.dep]||o.departures[f.dep].remaining!=null&&f.people>o.departures[f.dep].remaining)){this.setData({sheetError:'本班期剩余名额不足，请更改人数或班期'});return}
 this.setData({sheetBusy:true,sheetError:''});
 try{
 let rec={id:this.submissionKey,itemId:o.id,title:o.title,provider:o.provider,trip:o.trip||o.city,group:o.group||'',area:o.area,stage:'new',stageText:m.status.new,kind:isTour?'booking':'demand',sample:this.data.local,values:{...f},total:this.data.total||0,created:m.iso(new Date())};
 if(!this.data.local){
  const body=isTour?{departure_id:o.departures[f.dep].id,people:f.people,notes:f.description}:{service_type:['photo','makeup','charter','transfer','guide','stay','experience'].includes(o.type)?o.type:'experience',description:[o.title,f.requirements,f.description,f.retained,...(f.extras||[])].filter(Boolean).join(' · '),destination:f.origin||o.area,place:o.place||f.origin,people:f.people,service_date:f.date||null,date_end:f.end||null,details:{rooms:f.rooms},...(!o.generic&&o.type!=='custom'?{preferred_sku_id:o.id}:{}),...(f.budget?{budget_cents:Math.round(Number(f.budget)*100)}:{})};
  if(o.type==='custom'){const result=await api.request('/trip-requests','POST',{destination:f.requirements||f.origin,start_date:f.date||null,end_date:f.end||null,details:{adults:f.people,children:0,wishes:f.requirements,notes:f.description,transport:f.retained,interests:f.extras||[],budget_range:f.budget||'待确定'}},true,false,this.submissionKey);rec={...rec,id:result.item?.id||result.id,stage:'submitted',stageText:'待顾问确认',kind:'custom'}}
  else{const result=await api.request(isTour?'/tour-bookings':'/service-demands','POST',body,true,false,this.submissionKey);rec={...rec,id:result.item?.id||result.id,stage:'submitted',stageText:m.status.submitted}}
 }
 if(user!==m.scope(area))throw Error('账号已切换，请回原账号查看');
 const s=this.state();if(this.data.local){const old=s.records.findIndex(r=>r.id===rec.id);if(old<0)s.records.unshift(rec);else s.records[old]=rec}delete s.drafts[o.id];m.store(area,s);this.dismiss();this.show('record',this.data.local?'已保存演示申请':'已提交申请',{record:rec});this.rebuild();if(!this.data.local)this.loadMine();
 }catch(e){this.setData({sheetError:e.message})}finally{this.setData({sheetBusy:false})}},
 mine(){this.dismiss();this.setData({activePrimary:'mine',activeSecond:'all',activeRail:'all'});this.rebuild();this.loadMine()},
 async openRecord(e){const id=dataset(e).id,record=this.data.results.find(x=>x.id===id);if(!record)return;if(record.favorite)return this.openItem(id);this.show('record',isTour?'预订详情':'需求详情',{record});
  if(!record.sample&&record.kind!=='custom'){try{const path=record.kind==='order'?'/tour-orders/':record.kind==='booking'?'/tour-bookings/':record.kind==='serviceBooking'?'/service-bookings/':'/service-demands/';const r=await api.request(path+encodeURIComponent(id));if(this.data.record?.id===id&&this.data.scene==='record')this.setData({record:{...record,...r.item,contract:r.item?.contract_text||'',events:r.events||[],stageText:m.status[r.item?.status]||record.stageText}})}catch(err){this.setData({sheetError:err.message})}}
 },
 editRequest(){const r=this.data.record,o=find(this.rows,r.itemId);if(!r.sample||!o)return;this.beginForm(o,r)},
 async changeRecord(e){if(this.data.sheetBusy)return;const a=dataset(e).id,r=this.data.record;
 if(a==='withdraw'){const confirm=await new Promise(resolve=>wx.showModal({title:'撤回这份申请？',confirmText:'确认撤回',success:v=>resolve(v.confirm),fail:()=>resolve(false)}));if(!confirm)return}
 this.setData({sheetBusy:true,sheetError:''});try{
 if(r.sample){const s=this.state();const row=find(s.records,r.id);if(!row)throw Error('本机未找到这份记录');row.stage=a==='reply'?'quoted':'withdrawn';row.stageText=m.status[row.stage];if(a==='reply'&&!isTour){const o=find(this.rows,row.itemId);if(o)row.quote=m.previewQuote(row,o)}m.store(area,s);this.setData({record:{...row}})}
 else if(a==='accept'&&r.kind==='order'){await api.request('/tour-orders/'+encodeURIComponent(r.id)+'/accept-contract','POST',{accept_terms:true});this.mine()}
 else if(a==='withdraw'&&(r.kind==='demand'||r.kind==='order')){await api.request((r.kind==='order'?'/tour-orders/':'/service-demands/')+encodeURIComponent(r.id)+'/cancel','POST',{reason:'客户申请撤回'});this.mine()}
 this.rebuild();
 }catch(err){this.setData({sheetError:err.message})}finally{this.setData({sheetBusy:false})}}
 };
};


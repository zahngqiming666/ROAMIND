const library=require('../../utils/edition-library');
const books=require('../../utils/field-books');
const side=require('../../utils/sidebar');
const locations=require('../../utils/location-scope');
const art='/field/';
const sample=[
 {id:'sunset',kind:'video',date:'2026-11-27',time:'17:42',place:'洱海 · 才村',title:'落日停在洱海',text:'岸边的人站了一会儿。山的颜色一层层淡下去，湖面还在动。',poster:'/components/edition-home/erhai.jpg',duration:'0:07',media:'video',leaf:0},
 {id:'boat',kind:'photo',date:'2026-11-27',time:'16:28',place:'洱海西岸',title:'一艘船的留白',text:'沿岸慢慢地走，让小船留在这一页。',poster:art+'demo-erhai-boat.jpg',portrait:true,leaf:3},
 {id:'birds',kind:'audio',date:'2026-11-26',time:'08:15',place:'云南 · 林间',title:'把云南的鸟鸣也留下',text:'按下播放，重新听见清晨。',duration:'0:09',media:'birds',leaf:1},
 {id:'bridge',kind:'live',date:'2026-11-25',time:'10:32',place:'喜洲 · 古镇',title:'喜洲，桥下有另一座桥',text:'水面轻轻一晃，倒影也跟着走了。',poster:art+'demo-bridge-live-first.jpg',duration:'LIVE',media:'live',leaf:2},
 {id:'shore',kind:'text',date:'2026-11-24',time:'16:05',place:'洱海',title:'岸边的石头还暖着',text:'坐到最后一束光离开水面。原来缓慢的一天，也能记很久。',leaf:4}
];
const gallery=[sample[0],sample[1],sample[3],{...sample[4],kind:'photo',poster:art+'demo-erhai-shore.jpg'}];
function privateMoment(row){
 const media=row.media_preview||{},date=row.local_date||String(row.occurred_at||row.created_at||'').slice(0,10);
 const age=Math.max(0,(Date.now()-Date.parse(date+'T00:00:00'))/86400000);
 return {id:row.id,owned:true,patina:age>365?'old':age>90?'worn':age>30?'soft':'fresh',kind:media.isLive?'live':(media.kind||'text'),mediaId:media.id||media.localId||'',motionBytes:media.isLive?media.metadata?.motion_bytes:0,date:row.local_date||String(row.occurred_at||row.created_at||'').slice(0,10),time:(row.occurred_at||'').slice(11,16),place:row.place_name||row.city||'',title:row.title||row.display_title||'',text:row.text||row.display_text||'',poster:media.posterPath||(media.kind==='image'?media.path:'')||'',path:media.path||'',journey:row.journey_title||'',leaf:0};
}
Component({
 properties:{moments:{type:Array,value:[]},journeys:{type:Array,value:[]}},
 observers:{'moments,journeys':function(){if(this.readyHome)this.rebuild();}},
 data:{tab:'all',filter:0,slide:0,filters:['全部时间','近7天','近30天','2026年11月'],feed:[],rail:[],plans:[],shelf:[],shelfIndex:-1,city:'',safeTop:24,menuRight:100,art:false,loading:false,navigating:false,loadingId:'',selectedDay:'',location:false,cityInput:'',audioId:'',playing:'',src:'',error:'',months:[]},
 lifetimes:{attached(){
  this.readyHome=true;side.sync.call(this);if(wx.getStorageSync('roamind:memory:section')==='shelf'){wx.removeStorageSync('roamind:memory:section');this.setData({tab:'books'});}const info=wx.getWindowInfo?.()||{},menu=wx.getMenuButtonBoundingClientRect?.()||{};
  this.setData({safeTop:info.statusBarHeight||24,menuRight:Math.max(88,(info.windowWidth||375)-(menu.left||280)+6),city:locations.read('memory')});
  this.temp={id:Date.now().toString(36),files:new Set()};wx.loadSubpackage({name:'field',success:()=>this.setData({art:true})});
  this.refresh();
 },detached(){this.readyHome=false;this.sequence++;this.stop();this.media?.release(this.temp);}},
 pageLifetimes:{show(){side.sync.call(this);this.setData({city:locations.read('memory')});if(wx.getStorageSync('roamind:memory:section')==='shelf'){wx.removeStorageSync('roamind:memory:section');this.setData({tab:'books',shelfIndex:-1});}if(this.readyHome)this.refresh();},hide(){this.stop();}},
 methods:{
  toggleRail(){if(this.data.tab!=='plans')side.toggleRail.call(this);},railStart:side.railStart,railFinish:side.railFinish,
  refresh(){
   if(this.refreshTask)return this.refreshTask;
   const ticket=this.sequence=(this.sequence||0)+1;this.setData({loading:true,error:''});this.rebuild();
   const task=Promise.resolve().then(()=>library.fetchFeatured()).then(result=>{if(ticket!==this.sequence||!this.readyHome)return;this.feature=result;this.rebuild();},e=>{if(ticket===this.sequence&&this.readyHome){this.setData({error:e.message});this.rebuild();}}).finally(()=>{if(this.refreshTask===task)this.refreshTask=null;if(ticket===this.sequence&&this.readyHome)this.setData({loading:false});});
   this.refreshTask=task;return task;
  },
  rebuild(done){
   const card=this.feature?.card,owned=(this.data.moments||[]).map(privateMoment),demo=card?.local;
   const rows=owned.concat(demo?sample:[]).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
   const latest=rows[0]?.date||books.date(),dateKeys=[...new Set(rows.map(x=>x.date).filter(Boolean))];
   const months=[...new Set(dateKeys.map(x=>x.slice(0,7)))];
   const filters=['全部时间','近7天','近30天',...months.map(x=>x.slice(0,4)+'年'+Number(x.slice(5))+'月')],f=this.data.filter;
   const cutoff=Date.parse(latest+'T00:00:00')-(f===1?6:29)*86400000;
   const accepted=rows.filter(r=>f===0||(f<3?Date.parse(r.date+'T00:00:00')>=cutoff:r.date.startsWith(months[f-3]||'!')));
   let selector=this.data.selectedDay;if(selector&&!accepted.some(x=>x.date===selector))selector='';
   const feed=selector?accepted.filter(x=>x.date===selector):accepted;
   let shelf=[],plans=[];
   try{shelf=books.list();plans=library.list().map(x=>({...x,count:x.itinerary.entries.length}));}catch{}
   shelf=shelf.map(x=>({...x,cover:'/field/edition-'+x.theme+'.jpg',places:(x.places||[]).join(' · ')}));
   if(card)shelf.push({id:'featured',title:card.title,date:demo?'2026-11-26':'',places:card.place,cover:demo?art+'edition-lake.jpg':card.photo});
   if(demo)shelf.push({id:'demo-snow',title:'山野来信',date:'2026-10-17',places:'玉龙雪山 · 蓝月谷',cover:art+'edition-snow.jpg'},{id:'demo-town',title:'古镇的慢信',date:'2026-09-06',places:'沙溪 · 剑川',cover:art+'edition-town.jpg'});
   const savedSources=new Set(plans.map(x=>x.source));const rawPlans=(this.data.journeys||[]).filter(j=>!savedSources.has('journey:'+(j.local_id||j.id))).map(j=>({id:j.local_id||j.id,journey:true,title:j.display_title||j.title,startDate:j.start_date||'',destination:j.destination||'',itinerary:{days:[]},count:0}));plans=plans.concat(rawPlans);
   const rail=[...new Set(accepted.map(x=>x.date).filter(Boolean))].map(x=>({date:x,month:Number(x.slice(5,7))+'月',day:x.slice(8,10)}));
   this.setData({feed,rail,filters,months,selectedDay:selector,shelf,plans,card:card?{local:!!card.local,title:card.title,photo:card.photo?.length>800000?'':card.photo}:null,stage:gallery[this.data.slide],railDay:selector||rail[0]?.date||'',ready:true},typeof done==='function'?done:undefined);
  },
  reset(){this.stop();this.setData({tab:'all',filter:0,selectedDay:'',slide:0,shelfIndex:-1});this.refresh();},
  rememberScroll(top){this.scrollPositions=this.scrollPositions||{};this.scrollPositions[this.data.tab]=Math.max(0,Number(top)||0);},
  choose(e){const tab=e.currentTarget.dataset.key;if(tab===this.data.tab)return;this.stop();this.setData({tab,shelfIndex:-1,selectedDay:''},()=>this.rebuild(()=>wx.pageScrollTo({scrollTop:this.scrollPositions?.[tab]||0,duration:0})));},
  filter(e){this.setData({filter:Number(e.currentTarget.dataset.index),selectedDay:''});this.rebuild();},
  day(e){const day=e.currentTarget.dataset.date;this.stop();this.setData({selectedDay:this.data.selectedDay===day?'':day});this.rebuild();wx.pageScrollTo({scrollTop:0,duration:150});},
  railTouch(e){side.railStart.call(this,e);this.dayStart=e.touches?.[0]?.clientY;},railEnd(e){if(side.railFinish.call(this,e))return;const end=e.changedTouches?.[0]?.clientY;if(this.dayStart==null||Math.abs(end-this.dayStart)<20)return;const i=this.data.rail.findIndex(x=>x.date===this.data.railDay),next=Math.max(0,Math.min(this.data.rail.length-1,i+Math.round((end-this.dayStart)/38)));if(this.data.rail[next])this.day({currentTarget:{dataset:{date:this.data.rail[next].date}}});},
  pageSwipe(e){this.swipe=e.changedTouches[0];},endSwipe(e){if(!this.swipe)return;const x=e.changedTouches[0].clientX-this.swipe.clientX,y=e.changedTouches[0].clientY-this.swipe.clientY;if(Math.abs(x)>45&&Math.abs(x)>Math.abs(y)*1.2)this.move(x<0?1:-1);},
  shift(e){this.move(Number(e.currentTarget.dataset.by));},move(n){this.stop();const i=(this.data.slide+n+gallery.length)%gallery.length;this.setData({slide:i,stage:gallery[i]});},
  selectShelf(e){const i=Number(e.currentTarget.dataset.index);this.setData({shelfIndex:i});},
  navigate(url){if(this.data.navigating)return;this.setData({navigating:true});wx.navigateTo({url,fail:()=>wx.showToast({title:'暂时无法打开，请再试一次',icon:'none'}),complete:()=>{if(this.readyHome)this.setData({navigating:false});}});},
  openBook(e){const id=e.currentTarget.dataset.id||'featured';if(id==='featured'&&this.feature?.card)this.navigate(library.bookPath(this.feature.card));else if(this.data.shelf.find(x=>x.id===id)?.privateJourney)this.navigate('/field/book?journey='+encodeURIComponent(id));else this.navigate('/field/book?id='+encodeURIComponent(id));},
  createBook(){this.navigate('/field/book?create=1');},openPlan(e){if(this.data.navigating)return;const d=e.currentTarget.dataset;try{const j=this.data.plans.find(x=>x.id===d.id);if(!j)return;
   const record=j.journey?library.copy({key:'journey:'+j.id,book:{plan:{title:j.title,destinations:j.destination?[j.destination]:[],itinerary:{days:[{id:'d1',title:j.destination||'出发'}],entries:[]}}}}):j;
   if(j.journey&&j.startDate&&!record.startDate)library.save(library.scope(),{...record,startDate:j.startDate});this.navigate('/folio/plan?id='+encodeURIComponent(record.id));
  }catch(err){wx.showToast({title:err.message,icon:'none'});}},createTrip(){this.navigate('/field/book?create=1&kind=journey');},
  moment(e){if(Date.now()<(this.ignoreMomentTapUntil||0))return;const d=e.currentTarget.dataset;if(d.owned){this.triggerEvent('openmoment',{id:d.id});return;}this.navigate('/folio/read?edition=dianxi&page='+Number(d.leaf||0));},
  manageMoment(e){const id=e.currentTarget.dataset.id;if(!this.data.feed.some(row=>row.id===id&&row.owned))return;this.ignoreMomentTapUntil=Date.now()+500;this.stop();this.triggerEvent('managemoment',{id});},
  remarks(e){const d=e.currentTarget.dataset;this.navigate('/field/remarks?id='+encodeURIComponent(d.id)+'&title='+encodeURIComponent(d.title||'旅行片刻')+'&source='+(d.owned?'own':'example'));},
  stop(){this.playerTick=(this.playerTick||0)+1;if(this.audio){this.audio.destroy();this.audio=null;}if(this.readyHome)this.setData({playing:'',src:'',audioId:'',loadingId:''});},
  async playOwned(e){
   if(Date.now()<(this.ignoreMomentTapUntil||0))return;
   const row=this.data.feed.find(x=>x.owned&&x.id===e.currentTarget.dataset.id),host=getCurrentPages().slice(-1)[0];
   if(!row||!host?.media)return;
   if(this.data.playing===row.id||this.data.audioId===row.id||this.data.loadingId===row.id){this.stop();return;}
   this.stop();const token=this.playerTick,owner=host.data.accountId;this.setData({loadingId:row.id});
   try{const manager=host.media();const src=row.motionBytes?await manager.embeddedMotion(row.mediaId,row.motionBytes):(row.path||await manager.download(row.mediaId));if(token!==this.playerTick||owner!==host.data.accountId||!this.readyHome)return;this.setData({loadingId:''});
    if(row.kind==='audio'){const a=wx.createInnerAudioContext();this.audio=a;a.onEnded(()=>this.stop());a.onError(()=>this.failure());a.src=src;a.play();this.setData({audioId:row.id});}else this.setData({playing:row.id,src});
   }catch{if(token===this.playerTick)this.failure();}
  },
  async play(e){if(Date.now()<(this.ignoreMomentTapUntil||0))return;const {media,id}=e.currentTarget.dataset;if(this.data.playing===id||this.data.audioId===id||this.data.loadingId===id){this.stop();return;}this.stop();const token=this.playerTick;this.setData({loadingId:id});
   try{const m=this.media||(this.media=await require.async('../../folio/media.js'));const src=await m.asset('bundle:'+media,{local:true},id,this.temp);if(token!==this.playerTick||!this.readyHome)return;this.setData({loadingId:''});
    if(media==='birds'){const a=wx.createInnerAudioContext();this.audio=a;a.obeyMuteSwitch=false;a.onEnded(()=>this.stop());a.onError(()=>this.failure());a.src=src;this.setData({audioId:id});a.play();}else this.setData({src,playing:id});
   }catch(e){if(token===this.playerTick){this.stop();wx.showToast({title:e.message||'媒体暂时无法播放',icon:'none'});}}},
  failure(){this.stop();wx.showToast({title:'播放失败，请再试一次',icon:'none'});},
  openCity(){this.setData({location:true,cityInput:this.data.city||''});},closeCity(){this.locationRequest=(this.locationRequest||0)+1;this.setData({location:false});},typeCity(e){this.setData({cityInput:e.detail.value});},saveCity(e){const city=String(e.currentTarget.dataset.city||this.data.cityInput).trim();if(!city)return;this.locationRequest=(this.locationRequest||0)+1;locations.write('memory',city);this.setData({city,location:false});},
  clearCity(){this.locationRequest=(this.locationRequest||0)+1;locations.write('memory','');this.setData({city:'',cityInput:'',location:false});},
  locate(){const ticket=this.locationRequest=(this.locationRequest||0)+1;const current=()=>ticket===this.locationRequest&&this.data.location;wx.chooseLocation({success:r=>{if(current())this.saveCity({currentTarget:{dataset:{city:r.name||r.address}}})},fail:()=>{if(current())wx.showToast({title:'可直接输入所在城市',icon:'none'})}});},
  settings(){this.navigate('/studio-tools/settings');},search(){this.navigate('/studio-tools/search?scope=memory');},ai(){this.navigate('/pages/assistant/assistant');}
 }
});


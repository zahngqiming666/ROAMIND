const library = require('../utils/edition-library');
const labels={route:'线路',service:'在地服务',activity:'活动'};
function sections(plan){
  const {days,entries}=plan.itinerary;
  return days.concat({id:'',title:'待安排'}).map((day,index)=>({
    ...day,label:day.id?'DAY '+String(index+1).padStart(2,'0'):'',
    entries:entries.filter(e=>e.dayId===day.id).sort((a,b)=>(a.time||'99').localeCompare(b.time||'99')).map(e=>{
      const ref=(e.kind==='route'?plan.routes:e.kind==='service'?plan.services:[]).find(x=>x.id===e.refId);
      return {...e,label:labels[e.kind]||'安排',provider:ref?.provider||'',detail:e.kind==='service'?[ref?.duration,ref?.includes].filter(Boolean).join(' · '):ref?.title||''};
    })
  }));
}
require('../utils/appearance').registerPage({
 data:{title:'',groups:[],days:[],editing:null,error:'',notice:''},
 onLoad(q){this.id=q.id;this.load();},
 navigationSnapshot(){return this.item?{id:this.id,owner:this.owner,changed:this.item.changed,editing:this.data.editing,dayIndex:this.data.dayIndex}:{};},
 restoreNavigationSnapshot(state){
  if(state?.id===this.id && state.owner===this.owner && state.changed===this.item?.changed && state.editing){
   this.setData({editing:state.editing,dayIndex:state.dayIndex});
  }
 },
 onShow(){wx.setNavigationBarColor?.({frontColor:'#ffffff',backgroundColor:'#101f1b'});if(this.owner){try{if(this.owner!==library.scope())this.load();}catch{this.load();}}},
 load(){
  try{this.owner=library.scope();this.item=library.list(this.owner).find(x=>x.id===this.id);if(!this.item)throw Error('这份行程未保存在当前账号');this.render();}
  catch(e){this.item=null;this.setData({error:e.message,title:'',groups:[],editing:null});}
 },
 render(){const p=this.item;this.setData({title:p.title,startDate:p.startDate||'',groups:sections(p),days:[...p.itinerary.days.map(d=>d.title),'待安排'],count:p.itinerary.entries.length,dayCount:p.itinerary.days.length,editing:null,error:''});},
 designJournal(){if(this.item&&this.owner===library.scope())wx.navigateTo({url:'/field/book?designPlan='+encodeURIComponent(this.id)});},
 toJournal(){
   const plan=this.item;if(!plan||this.owner!==library.scope())return;
   const books=require('../utils/field-books'),id='from-'+plan.id;
   try{if(!books.list().some(b=>b.id===id)){
     const places=plan.destinations||[],theme=/山|雪/.test(places.join(''))?'snow':/海|岛/.test(places.join(''))?'coast':'lake';
     const pages=plan.itinerary.days.map((day,i)=>({id:'day-'+day.id,title:day.title||'第 '+(i+1)+' 天',text:plan.itinerary.entries.filter(x=>x.dayId===day.id).map(x=>[x.time,x.title,x.place,x.note].filter(Boolean).join(' · ')).join('\n'),layout:i%2?'grid':'ruled'}));
     books.save({id,sourcePlanId:plan.id,sourceJourneyId:plan.source?.startsWith('journey:')?plan.source.slice(8):'',title:plan.title,date:plan.startDate||'',places,theme,pages});
    }wx.navigateTo({url:'/field/book?id='+encodeURIComponent(id)});
   }catch(e){this.setData({error:e.message})}
 },
 addDay(){if(!this.item)return;const at=this.item.itinerary.days.length+1;const day={id:require('../utils/api').key(),title:'第 '+at+' 天'};try{this.item=library.save(this.owner,{...this.item,itinerary:{...this.item.itinerary,days:[...this.item.itinerary.days,day]}});this.render();}catch(e){this.setData({error:e.message});}},
 addEntry(){if(!this.item)return;const day=this.item.itinerary.days[0];this.setData({editing:{id:require('../utils/api').key(),dayId:day?.id||'',kind:'activity',refId:'',title:'',time:'',place:'',note:''},dayIndex:0});},
 setDeparture(e){
  if(!this.item)return;
  const value=e?.detail?.value||'';
  if(value&&!/^\d{4}-\d{2}-\d{2}$/.test(value))return;
  try{this.item=library.save(this.owner,{...this.item,startDate:value});this.render();this.setData({notice:value?'出发日期已保存':'已清除出发日期'});}
  catch(err){this.setData({error:err.message});}
 },
 clearDeparture(){this.setDeparture({detail:{value:''}});},
 edit(e){
  if(!this.item)return;
  const entry=this.item.itinerary.entries.find(x=>x.id===e.currentTarget.dataset.id);if(!entry)return;
  const dayIndex=this.item.itinerary.days.findIndex(d=>d.id===entry.dayId);
  this.setData({editing:{...entry},dayIndex:dayIndex<0?this.item.itinerary.days.length:dayIndex,notice:'',error:''});
 },
 change(e){const key=e.currentTarget.dataset.key;if(['title','place','note','time'].includes(key))this.setData({['editing.'+key]:e.detail.value});},
 day(e){this.setData({dayIndex:Number(e.detail.value)});},cancel(){this.setData({editing:null,error:''});},
 save(){
  const edit=this.data.editing;
  if(!edit.title.trim()){this.setData({error:'请填写安排名称'});return;}
  const updated={...edit,title:edit.title.trim(),dayId:this.item.itinerary.days[this.data.dayIndex]?.id||''};
  try{
    this.item=library.save(this.owner,{...this.item,itinerary:{...this.item.itinerary,entries:this.item.itinerary.entries.some(e=>e.id===edit.id)?this.item.itinerary.entries.map(e=>e.id===edit.id?updated:e):[...this.item.itinerary.entries,updated]}});
    this.render();this.setData({notice:'已保存到我的行程'});
  }catch(e){this.setData({error:e.message});}
 }
});

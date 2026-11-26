// Read-only visual projection. Dates, stored records, upload paths and geometry are never changed.
const {paperAge}=require('./journey-paper');
function paperView(item,now,source=item){
 if(!item)return item;
 const tone=Array.from(String(item.id||'')).reduce((sum,char)=>sum+char.charCodeAt(0),0)%6;
 return {...item,paper:{...paperAge(source,now),tone}};
}
function projectPaperData(patch,current={},now=new Date()){
 const keys=['moments','journeys','journey','selectedMoment','canvasItems','view'];
 if(!keys.some(key=>Object.prototype.hasOwnProperty.call(patch,key)))return patch;
 const value={...patch},sameOwner=!Object.prototype.hasOwnProperty.call(patch,'accountId')||patch.accountId===current.accountId;
 if(value.view&&typeof value.view==='object'&&Array.isArray(value.view.items))value.view={...value.view,items:value.view.items.map(item=>paperView(item,now,{local_date:item.time?.local_date}))};
 const sources=new Map((patch.moments||(sameOwner?current.moments:[])||[]).map(item=>[item.id,item]));
 for(const key of ['moments','journeys'])if(Array.isArray(value[key]))value[key]=value[key].map(item=>paperView(item,now));
 for(const key of ['journey','selectedMoment'])if(value[key])value[key]=paperView(value[key],now);
 if(Array.isArray(value.canvasItems))value.canvasItems=value.canvasItems.map(item=>paperView(item,now,sources.get(item.id)||item));
 return value;
}
function withPaperPresentation(base){
 return {...base,data:projectPaperData(base.data||{}),onLoad(...args){
  if(!this.paperProjectionInstalled){
   const setData=this.setData;
   this.setData=function(patch,...rest){return setData.call(this,projectPaperData(patch,this.data),...rest);};
   this.paperProjectionInstalled=true;
  }
  return base.onLoad?.apply(this,args);
 }};
}
module.exports={paperView,projectPaperData,withPaperPresentation};

const credits=require('./example-book-data').moments;
const categories=[{id:'all',title:'全部',icon:'compass'},{id:'shaxi',title:'古镇',icon:'house'},{id:'lake',title:'湖泊',icon:'lake'},{id:'mountain',title:'雪山',icon:'mountain'}];
const guideTitles={shaxi:'沙溪古镇',lake:'蓝月谷',mountain:'玉龙雪山'};
const destinations=['lake','shaxi','mountain'].map(id=>{
 const record=credits.find(m=>m.id===id), photo=record.photo;
 return {id,title:guideTitles[id],city:id==='shaxi'?'大理':'丽江',image:photo.mini,author:photo.author,license:photo.license,source:photo.source};
});
const stories=credits.map(m=>({id:m.id,place:m.place,title:m.title,image:m.photo.mini,author:m.photo.author,license:m.photo.license}));
module.exports=(base)=>({...base,
 data:{...base.data,tourCategories:categories,tourCategory:'all',tourStories:stories,destinations,guideCredits:false},
 togglePhotoCredits(){this.setData({guideCredits:!this.data.guideCredits});},
 copyPhotoSource(e){const entry=destinations.find(d=>d.id===e.currentTarget.dataset.id);if(entry)wx.setClipboardData({data:entry.source});},
 toggleFilters(){this.setData({filtersOpen:!this.data.filtersOpen});},
 jumpTour(event){const section=event.currentTarget.dataset.section;if(['itinerary','fees','booking'].includes(section))wx.pageScrollTo({selector:'#tour-'+section,duration:220});},
 toBooking(){wx.pageScrollTo({selector:"#tour-booking",duration:250});},
 pickTourCategory(e){
   const id=e.currentTarget.dataset.id,category=categories.find(c=>c.id===id);if(!category)return;
   const chosen=id==='all'?stories:stories.filter(m=>m.id===id);
   this.setData({tourCategory:id,tourStories:chosen,destination:id==='all'?'':id==='shaxi'?'大理':'丽江'});
   this.load();
 },
});

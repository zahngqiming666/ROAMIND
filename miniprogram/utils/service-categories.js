const categories=[{id:'all',title:'全部',icon:'compass'},{id:'stay',title:'住宿',icon:'house'},{id:'transport',title:'交通',icon:'van'},{id:'experience',title:'体验',icon:'lantern'},{id:'custom',title:'定制',icon:'map'}];
const serviceRows=[
 {id:'stay',group:'stay',title:'住一晚',note:'填写入住日期与房型',image:'sunlit-room',kind:'stay'},
 {id:'transfer',group:'transport',title:'接送用车',note:'安排抵达或离开的车',image:'rain-train',kind:'transfer'},
 {id:'experience',group:'experience',title:'在地体验',note:'向当地人了解的一天',image:'blue-evening',kind:'experience'},
 {id:'full',group:'custom',title:'行程 DIY',note:'按时间和喜好编排行程',image:'windy-path',route:'/pages/diy/diy'},
 {id:'photo',group:'experience',title:'旅途摄影',note:'商量拍摄风格和时长',image:'coffee-morning',kind:'photo'},
 {id:'charter',group:'transport',title:'包车出发',note:'按停靠点与时长咨询',image:'windy-path',kind:'charter'}
];
module.exports=(base)=>({...base,
 data:{...base.data,serviceCategories:categories,serviceCategory:'all',categoryRows:serviceRows},
 onLoad(options){const result=base.onLoad?.call(this,options);if(typeof wx.loadSubpackage==='function')wx.loadSubpackage({name:'travel-library',success:()=>this.setData({servicePhotosReady:true}),fail:()=>this.setData({servicePhotosReady:false})});else this.setData({servicePhotosReady:true});return result;},
 pickServiceCategory(e){const id=e.currentTarget.dataset.id;if(!categories.some(c=>c.id===id))return;
   this.catalogSerial=(this.catalogSerial||0)+1;
   this.setData({serviceCategory:id,categoryRows:id==='all'?serviceRows:serviceRows.filter(x=>x.group===id),catalogSearched:false,catalogBusy:false,catalogError:'',catalogItems:[],catalogCursor:null});},
 openCategoryRow(e){const row=serviceRows.find(x=>x.id===e.currentTarget.dataset.id);if(row)wx.navigateTo({url:row.route||'/pages/services/services?mode=request&type='+row.kind});},
});

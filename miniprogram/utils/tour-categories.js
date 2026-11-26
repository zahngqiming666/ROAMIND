const credits=require('./example-book').book.moments;
const categories=[{id:'all',title:'全部',icon:'compass'},{id:'shaxi',title:'古镇',icon:'house'},{id:'lake',title:'湖泊',icon:'lake'},{id:'mountain',title:'雪山',icon:'mountain'}];
const stories=credits.map(m=>({id:m.id,place:m.place,title:m.title,image:m.photo.mini,author:m.photo.author,license:m.photo.license}));
module.exports=(base)=>({...base,
 data:{...base.data,tourCategories:categories,tourCategory:'all',tourStories:stories},
 pickTourCategory(e){
   const id=e.currentTarget.dataset.id,category=categories.find(c=>c.id===id);if(!category)return;
   const chosen=id==='all'?stories:stories.filter(m=>m.id===id);
   this.setData({tourCategory:id,tourStories:chosen,destination:id==='all'?'':id==='shaxi'?'大理':'丽江'});
   this.load();
 },
});

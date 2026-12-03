const library = require('../../utils/edition-library');
Component({
 data:{loading:true,card:null,plans:[],tab:'all',error:''},
 lifetimes:{attached(){this.refresh();}, detached(){this.sequence++;}},
 pageLifetimes:{show(){this.refresh();}},
 methods:{
  async refresh(){
    const token=this.sequence=(this.sequence||0)+1;
    let plans=[];try{plans=library.list().map(({id,title,itinerary})=>({id,title,count:itinerary.entries.length,days:itinerary.days.length}));}catch{}
    this.setData({plans});
    try{
      const {card}=await library.fetchFeatured();if(this.sequence!==token)return;
      // Only the thumbnail is sent across the native data bridge.
      const display=card && {...card, photo:card.photo?.length>700000?'':card.photo};
      this.setData({card:display,loading:false,error:''});
    }catch(e){if(this.sequence===token)this.setData({card:null,loading:false,error:e.message});}
  },
  reset(){this.setData({tab:'all'});this.refresh();},
  choose(e){this.setData({tab:e.currentTarget.dataset.key});},
  openBook(){if(this.data.card)wx.navigateTo({url:library.bookPath(this.data.card)});},
  openPlan(e){wx.navigateTo({url:'/folio/plan?id='+encodeURIComponent(e.currentTarget.dataset.id)});},
  archive(){this.triggerEvent('archive');}
 }
});

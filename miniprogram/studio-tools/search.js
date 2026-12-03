const library = require('../utils/edition-library');
const api = require('../utils/api');
const createOffline = require('../utils/journey-offline');
const sections = {
  memory:{title:'回忆',hint:'片刻、手账、地点或日期',suggestions:['洱海','录音','沙溪']},
  service:{title:'在地行家',hint:'项目、行家或地点',suggestions:['住宿','妆造','接送']},
  tour:{title:'旅行社线路',hint:'线路、供应商或目的地',suggestions:['沙溪','雪山','摄影']}
};
const result = (key,title,subtitle,url,terms=[]) => ({key,title,subtitle,url,terms});
const match = (row,q) => [row.title,row.subtitle,...row.terms].join(' ').toLowerCase().includes(q);
const encode = encodeURIComponent;
const demoPages = [
  ['落日停在洱海','视频 · 洱海西岸'],['把云南的鸟鸣也留下','录音 · 喜洲'],['喜洲，桥下有另一座桥','LIVE 动态照片 · 喜洲'],
  ['一艘船的留白','照片 · 洱海'],['岸边的石头还暖着','手写短笺 · 洱海']
];
function privateRows(owner) {
  const data = createOffline({api,getOwner:library.scope});
  try {
    const rows = data.items('moment').filter(m=>m.author_id===owner).map(m=>result('moment:'+m.id,m.text||m.emotion||'旅行片刻',
      [m.local_date||m.occurred_at,m.place?.name||m.place?.city].filter(Boolean).join(' · '),'/pages/journey-record/journey-record?moment_id='+encode(m.id)));
    for (const j of data.items('journey').filter(x=>x.customer_id===owner)) rows.push(result('journey:'+j.id,j.title||'我的手账',j.destination||'旅行手账',
      '/pages/journeys/journeys?journey_id='+encode(j.id),[j.start_date]));
    for (const j of library.list(owner)) rows.push(result('plan:'+j.id,j.title,'行程安排','/folio/plan?id='+encode(j.id),j.destinations||[]));
    for (const j of require('../utils/field-books').list()) rows.push(result('field:'+j.id,j.title,'旅行手账','/field/book?id='+encode(j.id),[j.date,...(j.places||[])]));
    return rows;
  } finally { data.dispose(); }
}
function marketRow(scope,item) {
  const subtitle=[item.categoryLabel||item.category,item.area||item.destination,item.provider||item.supplier_name].filter(x=>typeof x==='string').join(' · ');
  return {...result(scope+':'+item.id,item.title||item.name,subtitle,'',[item.summary,item.description]),marketId:item.id};
}
require('../utils/appearance').registerPage({
  data:{rows:[],suggestions:[],section:'',term:'',hint:'',notice:'',loading:false},
  onLoad(options={}) {
    this.scope=Object.prototype.hasOwnProperty.call(sections,options.scope)?options.scope:'memory';
    const spec=sections[this.scope];this.serial=0;
    this.setData({section:spec.title,hint:spec.hint,suggestions:spec.suggestions});
  },
  onShow() { this.visible=true; if(this.data.term)this.find(); },
  onHide() { this.visible=false; ++this.serial; clearTimeout(this.timer); this.setData({rows:[]}); },
  onUnload(){this.visible=false;++this.serial;clearTimeout(this.timer);},
  type(e){this.setData({term:e.detail.value,rows:[],notice:''});++this.serial;clearTimeout(this.timer);this.timer=setTimeout(()=>this.find(),180);},
  suggest(e){this.setData({term:e.currentTarget.dataset.term});this.submit();},
  submit(){clearTimeout(this.timer);this.find();},
  async find() {
    const seq=++this.serial, q=this.data.term.trim().toLowerCase();
    if(!q){this.setData({rows:[],notice:'',loading:false});return;}
    const active=()=>seq===this.serial&&this.visible;
    this.setData({loading:true,notice:''});
    try {
      const owner=library.scope();
      let rows=[];
      if(this.scope==='memory') {
        rows=privateRows(owner).filter(row=>match(row,q));
        if(active())this.setData({rows,owner});
        const {card}=await library.fetchFeatured();
        if(card) {
          const url=library.bookPath(card);
          const featured=result('featured',card.title,card.place||'旅行手账',url,['手账','行程安排']);
          if(match(featured,q))rows.push(featured);
          if(card.local)demoPages.forEach(([title,sub],index)=>{const row=result('demo:'+index,title,sub,url+'&page='+index,['滇西慢行']);if(match(row,q))rows.push(row);});
        }
      } else {
        const base=getApp().globalData.apiBase||'';
        const local=require('../utils/edition-preview') && wx.getAccountInfoSync?.().miniProgram?.envVersion==='develop' && !/^https:\/\//i.test(base) && !wx.getStorageSync('roamind:gateway');
        if(local) {
          const catalog=require('../utils/market-catalog');
          rows=(this.scope==='service'?catalog.services:catalog.tours).map(x=>marketRow(this.scope,x)).filter(row=>match(row,q));
        } else {
          const endpoint=this.scope==='tour'?'/tours':'/catalog/search';
          const res=await api.request(endpoint+'?q='+encode(q),'GET',undefined,false);
          rows=(res.items||[]).map(x=>marketRow(this.scope,x));
        }
      }
      if(active()&&library.scope()===owner)this.setData({rows,owner});
    } catch(e){if(active())this.setData({notice:e.message});}
    finally{if(active())this.setData({loading:false});}
  },
  open(e) {
    const row=this.data.rows[Number(e.currentTarget.dataset.index)];
    if(!row)return;
    try {
      if(library.scope()!==this.data.owner)throw Error('账号已切换，请重新搜索');
      if(row.url){wx.navigateTo({url:row.url});return;}
      wx.setStorageSync('roamind:market:open',{scope:this.scope,id:row.marketId});
      const section=this.scope==='service'?'services-home':'tours-home';
      wx.switchTab({url:'/pages/'+section+'/'+section});
    } catch(e){this.setData({notice:e.message});}
  }
});

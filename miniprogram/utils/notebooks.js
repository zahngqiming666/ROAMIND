const navigation=require('./navigation');
const {buildNotebooks,notebookDayPage}=require('./notebook-model');
const statusText=s=>({sent:'待确认',accepted:'已确认',expired:'已过期',draft:'草案',published:'已发布',confirmed:'已确认',completed:'已完成',awaiting_payment:'待付款',fulfilling:'履约中',cancelling:'取消处理中',cancelled:'已取消',refunding:'退款处理中'})[s]||'待核对';
module.exports=(mode,injected)=>{const api=injected||require('./api');return {
 data:{flipToken:0,loading:true,error:'',books:[],book:null,pageOptions:[],pageLabels:[],pickerIndex:0,pageCount:0,pageIndex:0,active:null,ordersCount:0,pendingCount:0},
 onLoad(options={}){this.options=options;this.load()},onShow(){if(this.loaded)this.load()},
 async load(){
  this.reader=null;this.setData({loading:true,error:'',books:[],book:null,active:null,pageOptions:[],pageLabels:[],pageCount:0});
  try{
   const paths=['/me/trip-requests','/me/trip-contexts','/me/trips','/me/quotes','/me/orders','/me/service-demands','/me/service-bookings'];
   const r=await Promise.all(paths.map(p=>api.request(p)));
   const books=buildNotebooks({requests:r[0].items,contexts:r[1].items,plans:r[2].items,quotes:r[3].items,orders:r[4].items,demands:r[5].items,bookings:r[6].items}).map(b=>({...b,photo:/丽江|玉龙/.test(b.destination)?'/assets/yulong.jpg':/香格里拉|迪庆/.test(b.destination)?'/assets/songzanlin.jpg':'/assets/v13-shaxi.jpg',stage:b.orders.length||b.bookings.length?'已有订单与预约':b.plans.length?'已有行程方案':'等待完善行程'}));
   this.setData({books,ordersCount:books.reduce((n,b)=>n+b.orders.length+b.bookings.length,0),pendingCount:books.reduce((n,b)=>n+b.quotes.filter(x=>x.status==='sent').length,0)});
   if(mode==='reader'){
    const b=books.find(b=>b.line===this.options.line&&b.id===this.options.id);
    if(!b)throw Error('手账不存在或不属于当前账号');
    let plans=[],orders=[];
    if(b.plans[0])plans=(await api.request('/trips/'+b.plans[0].id)).items;
    for(const o of b.orders)orders.push(...(await api.request('/trips/'+o.id+'/timeline')).items);
    const {total}=notebookDayPage(b,plans,orders,{offset:Number.MAX_SAFE_INTEGER,limit:1});
    this.reader={book:b,plans,orders,total};
    this.setData({book:{...b,quotes:b.quotes.map(x=>({...x,statusText:statusText(x.status)})),orders:b.orders.map(x=>({...x,statusText:statusText(x.status)})),bookings:b.bookings.map(x=>({...x,statusText:statusText(x.status)}))}});
    this.showPage(this.loaded?this.data.pageIndex:Number(this.options.page)||0);
   }
   this.loaded=true;
  }catch(e){this.setData({error:e.message})}finally{this.setData({loading:false})}
 },
 showPage(requested){
  if(!this.reader)return;
  const {book,plans,orders,total}=this.reader,pageCount=total+2;
  const numeric=Number(requested),index=Math.max(0,Math.min(pageCount-1,Number.isFinite(numeric)?Math.floor(numeric):0));
  let active;
  if(index===0)active={kind:'overview',title:'这一程的期待'};
  else if(index===pageCount-1)active={kind:'records',title:'预约与费用'};
  else{
   const day=notebookDayPage(book,plans,orders,{offset:index-1,limit:1}).items[0];
   active={...day,kind:'day',title:'第'+day.number+'天',items:day.items.map(x=>({...x,statusText:statusText(x.status),sourceText:x.source==='plan'?'行程方案 · 尚需确认':x.source==='order'?'订单服务':'已建立的服务预约',time:x.starts_at?new Date(Date.parse(x.starts_at)+28800000).toISOString().slice(11,16):'时间待确认'}))};
  }
  const indices=[...new Set([0,1,index-1,index,index+1,total,total+1])].filter(n=>n>=0&&n<pageCount).sort((a,b)=>a-b);
  const pageOptions=indices.map(pageIndex=>({pageIndex,label:pageIndex===0?'这一程的期待':pageIndex===pageCount-1?'预约与费用':'第'+pageIndex+'天'+(pageIndex===index&&active.date?' · '+active.date:'')}));
  this.setData({pageCount,pageIndex:index,active,pageOptions,pageLabels:pageOptions.map(x=>x.label),pickerIndex:pageOptions.findIndex(x=>x.pageIndex===index)});
 },
 openBook(e){const b=this.data.books.find(x=>x.key===e.currentTarget.dataset.key);if(b)wx.navigateTo({url:'/pages/notebook/notebook?line='+b.line+'&id='+encodeURIComponent(b.id)})},
 turn(e){this.showPage(this.data.pageIndex+Number(e.currentTarget.dataset.step));this.setData({flipToken:this.data.flipToken===1?2:1})},
 choosePage(e){const choice=this.data.pageOptions[Number(e.detail.value)];if(choice)this.showPage(choice.pageIndex)},
 back(){navigation.go('/pages/trips/trips')},records(){wx.navigateTo({url:'/pages/travel-records/travel-records'})},services(){wx.navigateTo({url:'/pages/services/services?mode=orders'})},start(){wx.navigateTo({url:'/pages/services/services?mode=request'})},
 detail(e){const {kind,id}=e.currentTarget.dataset;if(kind==='booking')wx.navigateTo({url:'/pages/services/services?mode=booking&id='+encodeURIComponent(id)});else wx.navigateTo({url:'/pages/detail/detail?kind='+kind+'&id='+encodeURIComponent(id)})}
}};

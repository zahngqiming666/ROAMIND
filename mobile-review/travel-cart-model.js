/* One durable write covers a demo receipt and removal of its selected lines. */
(function(root){
 'use strict';
 const clone=value=>JSON.parse(JSON.stringify(value));
 const fail=message=>{throw new Error(message)};
 const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
 const plain=(value,max)=>typeof value==='string'&&value.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
 function date(value){if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const d=new Date(value+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value}
 function validItem(item){
  return item&&['service','tour'].includes(item.kind)&&plain(item.productId,120)&&/^[a-zA-Z0-9._:-]+$/.test(item.productId)&&item.key===item.kind+':'+item.productId&&plain(item.title,180)&&item.title.trim()&&plain(item.provider,180)&&plain(item.place,180)&&plain(item.image,500)&&plain(item.unit,20)&&(item.unitCents===null||integer(item.unitCents,0,1000000000))&&integer(item.quantity,1,100)&&integer(item.people,1,100)&&integer(item.nights,1,60)&&date(item.date)&&plain(item.time,5)&&(!item.time||/^([01]\d|2[0-3]):[0-5]\d$/.test(item.time))&&plain(item.notes,250)&&typeof item.selected==='boolean'&&plain(item.departureId,160)&&(item.kind!=='tour'||item.departureId.length>0)&&plain(item.departureLabel,180)&&(item.priceValidUntil===null||Number.isFinite(item.priceValidUntil)&&item.priceValidUntil>0);
 }
 const fresh=()=>({v:1,revision:0,items:[],orders:[],defaults:{date:'',people:1}});
 function parse(raw){
  if(raw===null||raw===undefined||raw==='')return fresh();
  let value;try{value=JSON.parse(raw)}catch{fail('行程清单暂时无法读取，已有资料未被覆盖。')}
  if(value?.v!==1||!integer(value.revision,0,Number.MAX_SAFE_INTEGER)||!Array.isArray(value.items)||value.items.length>30||!value.items.every(validItem)||new Set(value.items.map(i=>i.key)).size!==value.items.length||!Array.isArray(value.orders)||!value.orders.every(o=>o&&plain(o.id,100)&&o.id&&Number.isFinite(o.createdAt)&&(o.splitPeople===undefined||integer(o.splitPeople,1,100))&&o.status==='demo_confirmed'&&o.paidCents===0&&o.chargePerformed===false&&Array.isArray(o.items)&&o.items.length>0&&o.items.every(validItem)&&matchesTotal(o))||!value.defaults||!(value.defaults.date===''||date(value.defaults.date))||!integer(value.defaults.people,1,100)||(value.defaults.splitPeople!==undefined&&!integer(value.defaults.splitPeople,1,100)))fail('行程清单格式暂不兼容，已有资料未被覆盖。');
  return value;
 }
 function total(items){
  let cents=0,unquoted=0;
  for(const item of items){if(!validItem(item))fail('有项目需要重新选择日期或数量。');if(item.unitCents===null)unquoted++;else{cents+=item.unitCents*item.quantity*(item.unit==='间夜'?item.nights:1);if(!Number.isSafeInteger(cents))fail('金额过大，请调整清单。')}}
  return {cents,unquoted,count:items.length};
 }
 function matchesTotal(order){const sum=total(order.items);return order.referenceCents===sum.cents&&order.unquoted===sum.unquoted}
 function upsert(state,item){
  if(!validItem(item))fail('请核对日期、人数和数量。');
  const next=clone(state),at=next.items.findIndex(i=>i.key===item.key);
  if(at<0&&next.items.length>=30)fail('清单最多保留 30 项，请先整理或确认已选项目。');
  if(at<0)next.items.push(clone(item));else next.items[at]=clone(item);
  next.defaults={...next.defaults,date:item.date,people:item.people};next.revision++;return next;
 }
 const signature=state=>JSON.stringify({revision:state.revision,items:state.items.filter(i=>i.selected)});
 function checkout(state,{expected,id,now=Date.now()}={}){
  if(signature(state)!==expected)fail('清单刚有更新，请返回重新核对。');
  const items=state.items.filter(i=>i.selected);if(!items.length)fail('请先勾选要一起确认的项目。');
  if(items.some(i=>i.priceValidUntil!==null&&i.priceValidUntil<=now))fail('班期报价已到期，请重新核对。');
  if(typeof id!=='string'||!id||state.orders.some(o=>o.id===id))fail('这次确认已处理，请查看清单记录。');
  const summary=total(items),next=clone(state);
  const order={id,splitPeople:state.defaults.splitPeople||items[0].people,createdAt:now,status:'demo_confirmed',paidCents:0,chargePerformed:false,items:clone(items),referenceCents:summary.cents,unquoted:summary.unquoted};
  next.orders.unshift(order);next.items=next.items.filter(i=>!i.selected);next.revision++;return {state:next,order};
 }
 const api={parse,fresh,date,validItem,total,upsert,signature,checkout};
 root.TravelCartModel=Object.freeze(api);if(typeof module==='object'&&module.exports)module.exports=api;
})(typeof window==='object'?window:globalThis);

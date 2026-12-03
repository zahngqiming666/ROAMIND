/* The same product overlay feeds the local phone review and its embedded editorial preview. */
window.TourCatalog=(()=>{
 const isDraft=new URLSearchParams(location.search).get('catalog')==='draft';
 const online=['http:','https:'].includes(location.protocol);
 const endpoint='/api/review/catalog/'+(isDraft?'draft':'published');
 const signal='roamind:catalog-publication';
 let documentValue={revision:0,items:[]},pending=0,hasPreview=false;
 function notify(){window.dispatchEvent(new CustomEvent('roamind:tour-catalog',{detail:{draft:isDraft,revision:documentValue.revision}}))}
 async function refresh(){
  if(!online||hasPreview)return;
  const ticket=++pending;
  try{
   const r=await fetch(endpoint,{credentials:'same-origin',cache:'no-store'});
   if(!r.ok)return;
   const value=await r.json();
   if(ticket!==pending||hasPreview||!Array.isArray(value.items)||!Number.isInteger(value.revision))return;
   if(value.revision===documentValue.revision&&!value.items.length&&!documentValue.items.length)return;
   if(value.revision===documentValue.revision&&documentValue.items.length)return;
   documentValue=value;notify();
  }catch{/* A standalone review retains its embedded catalogue. */}
 }
 function apply(base){
  const declared=new Map(documentValue.items.map(item=>[item.id,item]));
  const main=documentValue.items.find(item=>item.enabled!==false&&item.featured);
  const templates=new Map(base.map(product=>[product.id,product]));
  const catalog=[...base];
  for(const entry of documentValue.items){
   if(!entry.baseId||templates.has(entry.id))continue;
   const template=templates.get(entry.baseId);
   if(template)catalog.push({...template,id:entry.id,baseId:entry.baseId,featured:false,departures:[]});
  }
  const active=catalog.map((product,index)=>{
   const p=declared.get(product.id)||{};
   const result={...product,order:p.order??index,enabled:p.enabled!==false,featured:main?main.id===product.id:p.featured??Boolean(product.featured)};
   for(const field of ['title','summary','trip','area','place','kind','length','posterName','minimum','yuan','priceUnit','poster','days','times','departures','blocks'])if(p[field]!==undefined)result[field]=p[field];
   if(p.supplierName||p.terms)result.supplier={...product.supplier,...p.terms,name:p.supplierName||product.supplier.name};
   return result;
  }).filter(p=>p.enabled).sort((a,b)=>a.order-b.order);
  if(active.length&&!active.some(p=>p.featured))active[0].featured=true;
  return active;
 }
 function preview(items){
  if(!isDraft||!online||parent===window||!Array.isArray(items))return false;
  try{if(parent.location.origin!==location.origin||!parent.location.pathname.startsWith('/admin/'))return false}catch{return false}
  ++pending;hasPreview=true;documentValue={revision:documentValue.revision,items:JSON.parse(JSON.stringify(items))};notify();return true;
 }
 function image(key){if(typeof key!=='string')return '';return key.startsWith('data:image/')?key:typeof mediaArt!=='undefined'?mediaArt[key]||'':''}
 if(online){
  window.addEventListener('focus',refresh);
  window.addEventListener('storage',e=>{if(e.key===signal)refresh()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  if('BroadcastChannel' in window){const channel=new BroadcastChannel(signal);channel.onmessage=refresh;}
  refresh();
 }
 return {apply,preview,image,refresh};
})();

import {readFileSync} from 'node:fs';
import {handleApi} from '../server/api.js';

const note='游心产品演示，供给、团期和报价均为沙盘数据。';
const dayOffset=n=>new Date(Date.now()+n*86400000).toISOString();
const destinationStories=[
 {
  title:'湖水里的倒影',destination:'丽江 · 蓝月谷',picture:'/images/v13/blue-moon-valley.jpg',price:69000,
  description:'沿着湖岸慢走。先把水面当作镜子，再把镜头移向林间，留一组色调相近的照片。',
  highlights:['湖畔慢走','倒影摄影'],dayTitles:['湖岸的颜色','林间的光'],stops:['蓝月谷湖岸','蓝月谷步道'],
  guide:'观察水面倒影与人物的距离，用三张照片讲一段散步的故事。'
 },{
  title:'沙溪巷口的晚光',destination:'大理 · 剑川沙溪',picture:'/images/v13/shaxi-old-town.jpg',price:78000,
  description:'从街巷的木窗开始拍起。给小院里的光、屋脊的线条和路过的人各留一页。',
  highlights:['古镇街巷','建筑细节'],dayTitles:['走进街巷','慢看屋檐'],stops:['沙溪古镇','沙溪老街'],
  guide:'留意木构建筑的阴影和小巷的转折，试着用同一焦段组成一页手账。'
 },{
  title:'白水河畔看雪山',destination:'丽江 · 玉龙雪山',picture:'/images/v12/yulong-snow-mountain.jpg',price:88000,
  description:'从河边看山，把远处的雪线与近处的碎石放进同一张照片。示范行程仅安排观景和轻步行。',
  highlights:['山野观景','雪线摄影'],dayTitles:['白水河边','山脚的清晨'],stops:['白水河观景区域','玉龙雪山山麓'],
  guide:'对比不同高度的视角，把前景和远山拍成一组。'
 }
];
function photoCredits(){
 const read=file=>JSON.parse(readFileSync(new URL('../public/images/'+file+'/photo-credits.json',import.meta.url),'utf8')).photos;
 const records=[...read('v12'),...read('v13')];
 return new Map(records.map(item=>[item.public_path||item.variants.find(v=>v.role==='web').path,item]));
}

export async function seedDemoCatalog(db){
 const env={DB:db,AUTH_MODE:'standalone',LOCAL_DEV:'true',ROAMIND_DEMO_CONTENT:'true'};
 async function call(route,method='GET',body,persona='admin'){
  const response=await handleApi(new Request('http://127.0.0.1/api/v1'+route,{method,headers:{'content-type':'application/json','x-local-persona':persona,'idempotency-key':crypto.randomUUID()},...(body?{body:JSON.stringify(body)}:{})}),env);
  const result=await response.json();if(!response.ok)throw Error('初始化演示数据失败 '+method+' '+route+' '+JSON.stringify(result.error));
  return result;
 }
 const post=(route,body)=>call(route,'POST',body),reason='独立演示库的运营沙盘',expires=dayOffset(365),credits=photoCredits();
 await call('/me');
 const supplier=(await post('/admin/suppliers',{name:'游心影像旅行社（演示）',legal_name:'演示沙盘主体',destination:'云南',contact:'演示接待台，无对外联系方式'})).item;
 await post('/admin/suppliers/'+supplier.id+'/qualifications',{type:'演示资质',evidence:note,expires_at:dayOffset(390),reason});
 await post('/admin/suppliers/'+supplier.id+'/verify',{expires_at:expires,authorization_confirmed:true,legal_operation_confirmed:true,reason});
 const agency=(await post('/admin/travel-agencies',{supplier_id:supplier.id,license_number:'演示专用 · 无有效执照号码',license_evidence:note,contract_entity:'沙盘合同主体（演示）',payment_entity:'沙盘收款主体（演示）',refund_entity:'沙盘退款主体（演示）',responsibility:note,reason})).item;
 await post('/admin/travel-agencies/'+agency.id+'/verify',{verified_until:dayOffset(320),reason});
 const agreement=(await post('/admin/distribution-agreements',{agency_id:agency.id,mode:'agency_collects',evidence:note,valid_from:dayOffset(-1),valid_until:dayOffset(300),channels:['web','wechat','poster'],reason})).item;
 for(const [i,story] of destinationStories.entries()){
  const credit=credits.get(story.picture);
  if(!credit)throw Error('缺少摄影授权记录 '+story.picture);
  const asset=(await post('/admin/media-assets',{url:story.picture,kind:'image',author:credit.author,license:credit.license,evidence:credit.source_url,valid_until:dayOffset(320),reason:'摄影取自仓内署名清单，演示页面展示裁切'})).item;
  const product=(await post('/admin/tours',{agency_id:agency.id,agreement_id:agreement.id,cover_asset_id:asset.id,title:story.title+'（演示）',destination:story.destination,days:2,nights:1,description:story.description+' '+note,highlights:story.highlights,suitable_for:'喜欢轻步行与旅行摄影的成人。',includes:'示例包含两日摄影主题安排与现场导览。',excludes:'演示价格不含到达交通、住宿及门票。',cancellation_policy:'演示班期仅供体验报名流程，未开通实际出团与收付款。',contract_template:'游心线路演示模板，仅限产品体验。',reason})).item;
  const route='/admin/tours/'+product.id;
  await call(route+'/itinerary','PUT',{days:story.dayTitles.map((title,index)=>({title,transport:'示范安排：集合后步行观景。',accommodation:index===0?'自行安排住宿':'当日结束',meals:'自行安排',source:'游心演示编辑稿',stops:[{name:story.stops[index],description:story.guide,source:'游心演示编辑稿'}]})),reason});
  for(const offset of [14+i*3,34+i*3]){
   const dep=(await post(route+'/departures',{start_date:dayOffset(offset).slice(0,10),end_date:dayOffset(offset+1).slice(0,10),price_cents:story.price,price_valid_until:dayOffset(offset-1),min_people:4,conditions:'演示班期，页面显示的价格和可用名额均为沙盘示例。',meeting_point:'演示集合说明 · '+story.stops[0],reason})).item;
   await post('/admin/tour-departures/'+dep.id+'/verify',{status:'open',evidence:note,reason});
   await call('/desk/'+supplier.id+'/departures/'+dep.id,'PUT',{version:0,capacity:8,evidence:'演示沙盘八席，无实际库存'});
  }
  await post(route+'/status',{status:'reviewing',reason});await post(route+'/status',{status:'published',reason});
 }
 const story=destinationStories[1],credit=credits.get(story.picture),creditLine=credit.author+' · Wikimedia Commons · '+credit.license;
 await post('/admin/suppliers/'+supplier.id+'/service-profile',{mode:'company',service_types:['photo','guide'],areas:['大理','剑川','丽江'],min_notice_minutes:0,reason});
 for(const [title,kind,description] of [['巷口人像散步','photo','用一段慢步行体验街巷肖像拍摄。'],['屋檐与木窗导览','guide','在古镇街巷观察屋脊、门廊和空间细节。']]){
  const sku=(await post('/admin/skus',{supplier_id:supplier.id,title:title+'（演示）',destination:'大理 · 沙溪',category:kind==='photo'?'摄影':'文化体验',description:description+' '+note,duration_minutes:90,capacity:6,min_price_cents:18000,details:{service_type:kind,image_url:story.picture,image_source:creditLine+' '+credit.source_url,cancellation_policy:'演示咨询，无实际交易。',safety_notes:'示范步行路线，天气和身体状况需另行评估。',audience:'喜爱街巷观察与慢旅行的人。',booking_requirements:'仅作演示，未开通真实预约。'}})).item;
  await post('/admin/skus/'+sku.id+'/publish',{status:'consultation',expires_at:dayOffset(300),reason});
 }
 const operator=(await call('/me','GET',null,'parttime')).customer;
 const membership=(await post('/admin/supplier-members',{supplier_id:supplier.id,customer_id:operator.id,expires_at:dayOffset(300),reason})).item;
 await post('/admin/supplier-members/'+membership.id+'/service-role',{role:'manager',reason});
 const project='/desk/'+supplier.id;
 const profile=await call(project+'/profile','PUT',{version:0,name:'沙溪巷口影像室（演示）',destination:'大理 · 剑川沙溪',address:'沙溪古镇 · 演示到访点',hours:'示例时段 09:00–17:00，未开放真实预约',overview:'从小巷的明暗交界处出发，找一张属于自己的古镇照片。'+note+' 图片署名：'+creditLine+'。',experiences:'街巷人像、古镇建筑观察与手账选片。',transport:'演示步行集合点；具体位置以实际接待确认为准。',image:story.picture});
 const reviewed=await post(project+'/review',{version:profile.version,action:'submit'});await post(project+'/review',{version:reviewed.version,action:'publish',note:reason});
}


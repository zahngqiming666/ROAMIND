export async function fixture(call){
 const future=n=>new Date(Date.now()+n*86400000).toISOString();await call('/me');
 const supplier=(await call('/admin/suppliers','POST',{name:'V1.2 隔离测试旅行社（非真实商家）',legal_name:'仅自动验收主体',destination:'大理',contact:'TEST-NOT-REAL'})).item;
 await call('/admin/suppliers/'+supplier.id+'/qualifications','POST',{type:'测试旅行社资质',evidence:'TEST',expires_at:future(120),reason:'隔离验收'});
 await call('/admin/suppliers/'+supplier.id+'/verify','POST',{expires_at:future(100),authorization_confirmed:true,legal_operation_confirmed:true,reason:'隔离验收'});
 const agency=(await call('/admin/travel-agencies','POST',{supplier_id:supplier.id,license_number:'TEST-NOT-A-LICENSE',license_evidence:'TEST',contract_entity:'测试合同主体',payment_entity:'测试收款主体',refund_entity:'测试退款主体',responsibility:'仅测试，不代表实际旅游服务',reason:'隔离验收'})).item;
 await call('/admin/travel-agencies/'+agency.id+'/verify','POST',{verified_until:future(90),reason:'隔离验收'});
 const agreement=(await call('/admin/distribution-agreements','POST',{agency_id:agency.id,mode:'agency_collects',evidence:'TEST-NOT-REAL-AGREEMENT',valid_from:future(-1),valid_until:future(90),channels:['web','poster','wechat','xiaohongshu'],reason:'隔离验收'})).item;
 const asset=(await call('/admin/media-assets','POST',{url:'/images/v12/yulong-snow-mountain.jpg',kind:'image',author:'钉钉',license:'CC BY-SA 4.0',evidence:'https://commons.wikimedia.org/wiki/File:Jade_Dragon_Snow_Mountain,_Yunnan.jpg',valid_until:future(90),reason:'仅隔离验收素材记录'})).item;
 const product=(await call('/admin/tours','POST',{agency_id:agency.id,agreement_id:agreement.id,cover_asset_id:asset.id,title:'自动验收测试线路 · 非真实供给',destination:'大理',days:2,nights:1,description:'只在隔离数据库验收，不构成旅游销售。',highlights:['真实状态机验收','非真实旅行产品'],includes:'测试交通住宿',excludes:'测试不含项目',cancellation_policy:'测试条款：实际取消和退款需人工核实',contract_template:'测试正式合同模板，非真实旅游合同',reason:'隔离验收'})).item;
 const itinerary=[{title:'测试第一日 · 大理',transport:'测试旅行社资料交通安排',accommodation:'测试住宿说明',meals:'测试餐食说明',source:'TEST-ITINERARY-DOCUMENT',stops:[{name:'测试停靠点 A',latitude:25.6,longitude:100.2,source:'TEST-COORDINATES',description:'测试节点，并非实际行程承诺'}]},{title:'测试第二日 · 返程',transport:'测试返回交通',accommodation:'无住宿',meals:'测试早餐',source:'TEST-ITINERARY-DOCUMENT',stops:[{name:'测试停靠点 B',latitude:25.9,longitude:100.4,source:'TEST-COORDINATES',description:'仅测试路线节点'}]}];
 await call('/admin/tours/'+product.id+'/itinerary','PUT',{days:itinerary,reason:'隔离验收'});
 const start=future(20).slice(0,10),end=future(21).slice(0,10);
 const departure=(await call('/admin/tours/'+product.id+'/departures','POST',{start_date:start,end_date:end,price_cents:128000,price_valid_until:future(10),min_people:4,conditions:'测试：成团仍需旅行社确认，非真实余位',meeting_point:'测试集合说明',reason:'隔离验收'})).item;
 await call('/admin/tour-departures/'+departure.id+'/verify','POST',{status:'open',evidence:'TEST-PRICE-DEPARTURE-CONFIRMATION',reason:'隔离验收'});
 await call('/admin/tours/'+product.id+'/status','POST',{status:'reviewing',reason:'隔离审核'});await call('/admin/tours/'+product.id+'/status','POST',{status:'published',reason:'隔离核验完成'});
 const member=(await call('/me','GET',null,'parttime')).customer;
 const membership=(await call('/admin/supplier-members','POST',{supplier_id:supplier.id,customer_id:member.id,expires_at:future(60),reason:'隔离测试供应商认证绑定'})).item;
 return {future,supplier,agency,agreement,asset,product,departure:(await call('/tours/'+product.id)).item.departures[0],membership,itinerary,start,end};
}

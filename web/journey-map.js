export function normalizeManualPlace(input,prior=null){
 const place=prior?{...prior}:{};
 for(const key of ['country','country_code','province','province_code','city','city_code'])if(Object.hasOwn(input,key)){
  if(typeof input[key]!=='string'||input[key].length>300)throw Error('省市说明最多 300 字');
  const value=input[key].trim();
  if(['country','province','city'].includes(key)&&value!==(prior?.[key]||'')){
   delete place[key+'_code'];
   if(key==='country'){delete place.province;delete place.province_code;delete place.city;delete place.city_code;}
   if(key==='province'){delete place.city;delete place.city_code;}
  }
  if(value)place[key]=value;else delete place[key];
 }
 if(Object.hasOwn(input,'name')){if(typeof input.name!=='string'||input.name.length>300)throw Error('地点名称最多 300 字');if(input.name)place.name=input.name;else{delete place.name;delete place.label;delete place.address}}
 if(Object.hasOwn(input,'latitude')||Object.hasOwn(input,'longitude')){
  const blank=value=>value==null||typeof value==='string'&&!value.trim();
  if(blank(input.latitude)&&blank(input.longitude)){delete place.latitude;delete place.longitude}
  else{const latitude=Number(input.latitude),longitude=Number(input.longitude);if(blank(input.latitude)||blank(input.longitude)||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude< -90||latitude>90||longitude< -180||longitude>180)throw Error('经纬度需要成对填写：纬度 -90 至 90，经度 -180 至 180');place.latitude=latitude;place.longitude=longitude}
 }
 return Object.keys(place).length?place:null;
}
export function buildPlaceSketch(moments){
 const points=[],unlocated=[];
 for(const moment of [...moments].sort((a,b)=>(a.local_date||'9999').localeCompare(b.local_date||'9999'))){const place=moment.place;if(!place)continue;const label=place.name||place.label||place.address||'手动标注的地点',base={id:moment.id,label,local_date:moment.local_date||null};if(typeof place.latitude==='number'&&typeof place.longitude==='number'&&Number.isFinite(place.latitude)&&Number.isFinite(place.longitude)&&Math.abs(place.latitude)<=90&&Math.abs(place.longitude)<=180)points.push({...base,latitude:place.latitude,longitude:place.longitude});else unlocated.push(base)}
 const xs=points.map(x=>x.longitude),ys=points.map(x=>x.latitude),left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
 return {points:points.map((p,i)=>({...p,index:i+1,x:right===left?50:8+84*(p.longitude-left)/(right-left),y:top===bottom?50:92-84*(p.latitude-bottom)/(top-bottom)})),unlocated,caption:'地点示意 · 非导航路线，不计算里程'};
}

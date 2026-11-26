// Read-only labels for a Moment, never inferred from upload or creation timestamps.
const clean=value=>typeof value==='string'?value.trim():'';
function dateLabel(value,precision){
 const date=clean(value),year=date.match(/^(\d{4})(?:-|$)/)?.[1];
 if(!year)return '';
 if(precision==='year')return year+'年';
 const month=date.match(/^\d{4}-(\d{2})(?:-|$)/)?.[1];
 if(!month||Number(month)<1||Number(month)>12)return '';
 if(precision==='month')return year+'年'+Number(month)+'月';
 const day=date.match(/^\d{4}-\d{2}-(\d{2})$/)?.[1];
 return day&&Number(day)>0&&Number(day)<=31?year+'.'+month+'.'+day:'';
}
export function momentMediaMetadata(item={}){
 const place=item.place||{},named=[place.name,place.label,place.address].map(clean).find(Boolean);
 const region=[...new Set([place.province,place.city].map(clean).filter(Boolean))].join(' · ')||clean(place.country);
 const coordinates=typeof place.latitude==='number'&&Number.isFinite(place.latitude)&&Math.abs(place.latitude)<=90&&typeof place.longitude==='number'&&Number.isFinite(place.longitude)&&Math.abs(place.longitude)<=180;
 const location=named||region||(coordinates?'已记录坐标':'地点待补充');
 const precision=item.time_precision||'unknown';
 let time=precision==='unknown'?'时间待补充':dateLabel(item.local_date,precision)||'时间待补充';
 if(precision==='exact'&&item.occurred_at&&item.timezone){
  try{
   const parts=new Intl.DateTimeFormat('en-GB',{timeZone:item.timezone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(item.occurred_at));
   const values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
   time=values.year+'.'+values.month+'.'+values.day+' '+values.hour+':'+values.minute;
  }catch{/* Keep only the stored local date if the clock cannot be formatted. */}
 }
 const people=Array.isArray(item.companions)?item.companions.map(clean).filter(Boolean):[];
 return {place:location,time,precision,placePending:!named&&!region&&!coordinates,people:people.join('、')||'人物待补充'};
}
export function recordedAudioContextIssue(value={}){
 if(momentMediaMetadata(value).placePending)return '请为这段录音补充地点，可以获取位置或手动填写。';
 if(!Array.isArray(value.companions)||!value.companions.some(name=>clean(name)))return '请填写录音中的人物，或选择同行人；独自记录可以选择“自己”。';
 return '';
}

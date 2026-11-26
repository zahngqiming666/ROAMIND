// Presentation only: approximate dates remain approximate; no source record is changed.
function calendarDate(value){
 if(typeof value!=='string'||!/^\d{4}(?:-\d{2})?(?:-\d{2})?$/.test(value))return null;
 const parts=value.split('-').map(Number),year=parts[0],month=parts[1]||12;if(year<1||month<1||month>12)return null;
 const leap=year%4===0&&(year%100!==0||year%400===0),days=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31],day=parts[2]||days[month-1];if(day<1||day>days[month-1])return null;
 return {time:Date.parse(`${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}T00:00:00Z`),approximate:parts.length<3};
}
export function paperAge(item={},now=new Date()){
 const occurred=calendarDate(item.local_date),recorded=Date.parse(item.recorded_at||item.created_at||''),source=occurred?'occurred':Number.isFinite(recorded)?'recorded':'unknown',time=occurred?.time??recorded,today=new Date(now).getTime();
 const days=source==='unknown'||!Number.isFinite(today)?null:Math.max(0,Math.floor((today-time)/86400000)),years=days==null?null:days/365.2425,wear=years==null?0:Math.min(1,years/16),level=years==null||years<1?0:years<3?1:years<7?2:years<12?3:4;
 return {source,approximate:occurred?.approximate||false,age_days:days,age_years:years,wear:Number(wear.toFixed(3)),level,label:source==='unknown'?'年代不详 · 纸面不推算时间':source==='recorded'?'纸面随记录时间慢慢旧去':occurred.approximate?'纸面按大致发生年代旧化':'纸面随发生时间慢慢旧去'};
}

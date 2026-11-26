import {fail} from './core.js';

export function suitableFor(value) {
  if(value==null || value==='')return null;
  if(typeof value!=='string'||value.trim().length>500)fail(422,'TOUR_AUDIENCE','适合人群说明限 500 字');
  return value.trim()||null;
}

export function dayActivity(input, prior={}) {
  const intensity=input.activity_intensity===undefined?prior.activity_intensity:input.activity_intensity;
  if(intensity!=null && intensity!=='' && !['轻松','适中','较高'].includes(intensity)){
    fail(422,'TOUR_INTENSITY','活动强度请选择轻松、适中、较高或留空');
  }
  // Old editors omit these keys when replacing the complete itinerary. Carry
  // forward the confirmed day-level fields unless the client explicitly clears them.
  const source=input.free_time_windows===undefined?prior.free_time_windows:input.free_time_windows;
  if(source==null)return {activity_intensity:intensity||null,free_time_windows:null};
  if(!Array.isArray(source))fail(422,'TOUR_FREE_TIME','请填写当天有效自由活动时段');
  const clock=/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
  const slots=source.map(slot=>{
    if(!slot||typeof slot!=='object'||typeof slot.start!=='string'||typeof slot.end!=='string'||
       !clock.test(slot.start)||!(clock.test(slot.end)||slot.end==='24:00')||slot.end<=slot.start){
      fail(422,'TOUR_FREE_TIME','请输入同一当地日内的有效起止时间；跨夜请拆为两天');
    }
    return {start:slot.start,end:slot.end};
  }).sort((a,b)=>a.start.localeCompare(b.start));
  if(slots.some((s,i)=>i>0&&s.start<slots[i-1].end))fail(422,'TOUR_FREE_TIME','同日自由活动时段不能重叠');
  return {activity_intensity:intensity||null,free_time_windows:JSON.stringify(slots)};
}

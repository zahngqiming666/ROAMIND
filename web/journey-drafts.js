import {normalizeMomentContent, normalizeMomentTime, hasMomentContent} from './journey-model.js';
import {normalizeManualPlace} from './journey-map.js';

export function draftKey(owner, kind, id = 'new') {
  if (!owner || typeof owner !== 'string') throw new Error('请先登录当前账号');
  return ['youxin-private-v1', owner, kind, id].map(encodeURIComponent).join(':');
}

export function createDraftStore(storage) {
  const memory = new Map();
  return {
    read(owner, kind, id = 'new') {
      if (!owner) return null;
      const key = draftKey(owner, kind, id);
      try {
        const raw = memory.has(key) ? memory.get(key) : storage?.getItem(key);
        const value = JSON.parse(raw || 'null');
        return value?.owner === owner && value.data && typeof value.data === 'object' ? value.data : null;
      } catch { return null; }
    },
    write(owner, kind, id = 'new', data) {
      const key = draftKey(owner, kind, id), raw = JSON.stringify({owner, data, saved_at:new Date().toISOString()});
      memory.set(key, raw);
      try { storage?.setItem(key, raw); return !!storage; } catch { return false; }
    },
    remove(owner, kind, id = 'new') {
      if (!owner) return;
      const key = draftKey(owner, kind, id);
      memory.set(key, null);
      try { storage?.removeItem(key); } catch { /* tombstone keeps stale disk content out of this session */ }
    }
  };
}

const timeFormatter = timezone => new Intl.DateTimeFormat('en-US-u-ca-gregory', {
  timeZone:timezone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'
});
function wallParts(milliseconds, formatter) {
  const p = Object.fromEntries(formatter.formatToParts(new Date(milliseconds)).map(part=>[part.type,part.value]));
  return `${p.year.padStart(4,'0')}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
function offsetMinutes(value) {
  if (!/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(value)) throw new Error('时差格式例如 +08:00 或 -04:00');
  return (value[0] === '-' ? -1 : 1) * (Number(value.slice(1,3))*60 + Number(value.slice(4)));
}

export function wallTimeToInstant(date, time, timezone, explicitOffset = '') {
  normalizeMomentTime({local_date:date,time_precision:'day',timezone});
  if (!timezone) throw new Error('请选择发生地点的时区');
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/.test(time || '')) throw new Error('请填写发生时间');
  const complete = time.length === 5 ? time + ':00' : time;
  const naive = Date.parse(date + 'T' + complete + 'Z'), desired = new Date(naive).toISOString().slice(0,19);
  const formatter = timeFormatter(timezone);
  if (explicitOffset) {
    const candidate = naive - offsetMinutes(explicitOffset)*60000;
    if (wallParts(candidate, formatter) !== desired) throw new Error('所填时差与这个地点、日期和时间不一致');
    return new Date(candidate).toISOString();
  }
  // Sample both sides of nearby transitions, then verify every candidate. Never
  // silently choose one occurrence of a repeated clock time or move a missing one.
  const offsets = new Set([-48,-24,0,24,48].map(hours => {
    const sample = Math.floor((naive + hours*3600000)/1000)*1000;
    return Date.parse(wallParts(sample, formatter)+'Z') - sample;
  }));
  const matches = [...offsets].map(offset=>naive-offset).filter(value=>wallParts(value,formatter)===desired);
  if (!matches.length) throw new Error('这个当地时间不存在，可能恰逢夏令时调整，请核对时间');
  if (matches.length > 1) throw new Error('这个当地时间重复出现，请在“时差”中选择当时的 UTC 时差');
  return new Date(matches[0]).toISOString();
}

export function localTimeFields(instant, timezone) {
  if (!instant || !timezone) return {local_date:'',local_time:'',utc_offset:''};
  const ms = Date.parse(instant), wall = wallParts(ms,timeFormatter(timezone));
  const offset = (Date.parse(wall+'Z')-Math.floor(ms/1000)*1000)/60000;
  const abs = Math.abs(offset), fractional = new Date(ms).getUTCMilliseconds();
  return {local_date:wall.slice(0,10),local_time:wall.slice(11)+(fractional?'.'+String(fractional).padStart(3,'0'):''),utc_offset:(offset<0?'-':'+')+String(Math.floor(abs/60)).padStart(2,'0')+':'+String(abs%60).padStart(2,'0')};
}

export function momentPayload(values,{allowPendingMedia=false}={}) {
  const companions = Array.isArray(values.companions) ? values.companions : String(values.companions||'').split(/[,，、\n]/).map(value=>value.trim()).filter(Boolean);
  const placeInput={name:String(values.place_name||'').trim()};if(values.latitude!==undefined||values.longitude!==undefined){placeInput.latitude=values.latitude;placeInput.longitude=values.longitude;}
  for(const key of ['country','country_code','province','province_code','city','city_code'])if(values[key]!==undefined)placeInput[key]=String(values[key]||'').trim();
  if(values.place_source)placeInput.source=values.place_source;
  const place=normalizeManualPlace(placeInput,values.original_place||null);
  const content = normalizeMomentContent({text:values.text??'',emotion:String(values.emotion||'').trim(),place,companions,intentional_blank:values.intentional_blank===true});
  const media_ids=values.media_ids||[];
  if(!Array.isArray(media_ids)||media_ids.length>50||media_ids.some(id=>typeof id!=='string'||!id||id.length>100)||new Set(media_ids).size!==media_ids.length)throw new Error('附件列表无效，请重新选择');
  if (!hasMomentContent(content)&&!media_ids.length&&!allowPendingMedia) throw new Error('写下一句话、地点或心情，添加附件，也可以选择“保留这一刻的空白”');
  const precision = values.time_precision || 'unknown';
  const time = precision === 'exact'
    ? normalizeMomentTime({occurred_at:wallTimeToInstant(values.local_date,values.local_time,values.timezone,values.utc_offset||''),timezone:values.timezone,time_precision:'exact'})
    : normalizeMomentTime({local_date:precision==='unknown'?null:values.local_date,time_precision:precision,timezone:values.timezone||null});
  const visibility=values.visibility||'private';if(!['private','members'].includes(visibility))throw new Error('请选择有效的可见范围');
  return {...content,...time,media_ids,visibility,...(values.location_pending!==undefined?{location_pending:values.location_pending===true||values.location_pending==='true'}:{})};
}

export async function ensureQuickJourney(api, owner, store, isCurrent = () => true) {
  const check = () => { if (!isCurrent()) throw new Error('账号已变化，请在当前账号重新打开记录'); };
  check();
  let saved = store.read(owner,'quick','container') || {generation:0};
  if (saved.id) {
    try { const result = await api('/journeys/'+encodeURIComponent(saved.id)); check(); return result.item; }
    catch (error) { check(); if (error.status !== 404) throw error; saved = {generation:(saved.generation||0)+1}; }
  }
  if (!saved.payload) saved.payload = {title:'随手记',color:'paper',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',client_id:`quick:${owner}:${saved.generation||0}`.slice(0,150)};
  store.write(owner,'quick','container',saved);
  try {
    const result = await api('/journeys','POST',saved.payload); check();
    store.write(owner,'quick','container',{...saved,id:result.item.id});
    return result.item;
  } catch (error) {
    check();
    if (error.status !== 409) throw error;
    // Another device may have established the same stable container in a
    // different timezone. Resolve its identity rather than creating a duplicate.
    let cursor = '';
    do {
      const result = await api('/journeys?limit=100'+(cursor?'&cursor='+encodeURIComponent(cursor):'')); check();
      const match = result.items.find(item=>item.client_id===saved.payload.client_id && item.customer_id===owner);
      if (match) { store.write(owner,'quick','container',{...saved,id:match.id}); return match; }
      cursor = result.next_cursor || '';
    } while (cursor);
    throw new Error('随手记容器已变更，请选择一个已有旅程，或先创建新的旅程');
  }
}

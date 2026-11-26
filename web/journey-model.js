// Shared pure Journey semantics. This file is also generated as a native module.
const DAY_MS = 86400000;
const present = value => value !== undefined && value !== null && value !== '';

function calendarDate(value) {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('日期须为有效的 YYYY-MM-DD');
  const milliseconds = Date.parse(value + 'T00:00:00.000Z');
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 10) !== value) throw new RangeError('日期不存在');
  return milliseconds;
}

function timezoneName(value, required = false) {
  if (!present(value)) {
    if (required) throw new RangeError('精确时间需要明确时区');
    return null;
  }
  if (typeof value !== 'string' || /^[+-]/.test(value)) throw new RangeError('请选择有效的 IANA 时区');
  try { new Intl.DateTimeFormat('en', {timeZone:value}).format(0); }
  catch { throw new RangeError('请选择有效的 IANA 时区'); }
  return value;
}

function instantDate(value) {
  if (typeof value !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)) throw new RangeError('发生时刻须包含 Z 或明确的 UTC 偏移');
  calendarDate(value.slice(0, 10));
  const instant = new Date(value);
  if (!Number.isFinite(instant.getTime()) || !/^(?!0000)\d{4}-/.test(instant.toISOString())) throw new RangeError('发生时刻无效');
  return instant;
}

export function localDate(instant, timezone) {
  const zone = timezoneName(timezone, true);
  // Gregorian calendar parts include the era across ICU versions; ISO calendar
  // formatters can omit it, making a BCE boundary look like a valid AD date.
  const parts = new Intl.DateTimeFormat('en-US-u-ca-gregory', {timeZone:zone,era:'short',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(instantDate(instant));
  const values = Object.fromEntries(parts.map(part => [part.type,part.value]));
  // ICU versions use either AD/BC or CE/BCE for the ISO calendar.
  if (!['AD','CE'].includes(values.era)) throw new RangeError('当地日期超出支持的年份');
  const value = values.year.padStart(4,'0') + '-' + values.month + '-' + values.day;
  calendarDate(value);
  return value;
}

export function normalizeMomentTime(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('记录时间须为对象');
  const timezone = timezoneName(input.timezone);
  const givenDate = present(input.local_date) ? input.local_date : null;
  const hasInstant = present(input.occurred_at);
  const precision = input.time_precision ?? (hasInstant ? 'exact' : typeof givenDate === 'string' ? ({10:'day',7:'month',4:'year'}[givenDate.length] || 'unknown') : 'unknown');
  if (!['exact','day','month','year','unknown'].includes(precision)) throw new RangeError('时间精度无效');
  if (precision === 'exact') {
    const occurred_at = instantDate(input.occurred_at).toISOString();
    const local_date = localDate(occurred_at, timezone);
    if (givenDate !== null && givenDate !== local_date) throw new RangeError('当地日期与发生时刻和时区不一致');
    return {occurred_at,timezone,local_date,time_precision:precision};
  }
  if (hasInstant) throw new RangeError('日期不详的记录不能同时保存精确发生时刻');
  if (precision === 'day') calendarDate(givenDate);
  else if (precision === 'month') {
    if (typeof givenDate !== 'string' || !/^(?!0000)\d{4}-(?:0[1-9]|1[0-2])$/.test(givenDate)) throw new RangeError('月份须为有效的 YYYY-MM');
  } else if (precision === 'year') {
    if (typeof givenDate !== 'string' || !/^(?!0000)\d{4}$/.test(givenDate)) throw new RangeError('年份须为有效的 YYYY');
  } else if (givenDate !== null) throw new RangeError('未知日期不应包含推测的日期');
  return {occurred_at:null,timezone,local_date:givenDate,time_precision:precision};
}

export function dateSpanPage(start, end, options = {}) {
  const first = calendarDate(start), last = calendarDate(end);
  if (last < first) throw new RangeError('结束日期不能早于开始日期');
  const {offset = 0, limit = 31} = options;
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 366) throw new RangeError('分页须使用非负 offset 和 1 至 366 的 limit');
  const total = Math.floor((last - first) / DAY_MS) + 1;
  const count = Math.min(limit, Math.max(0, total - offset));
  const items = Array.from({length:count}, (_, index) => ({date:new Date(first + (offset + index) * DAY_MS).toISOString().slice(0,10),number:offset + index + 1}));
  const next = offset + count;
  const has_more = next < total;
  return {items,offset,limit,total,next_offset:has_more ? next : null,has_more};
}

export function normalizeMomentContent(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('记录内容须为对象');
  const {text = '', emotion = '', place = null, companions = [], intentional_blank = false} = input;
  if (typeof text !== 'string' || typeof emotion !== 'string') throw new TypeError('文字与情绪须为文本');
  if (text.length > 20000 || emotion.length > 80) throw new RangeError('文字最多 20000 字，情绪最多 80 字');
  if (place !== null && (typeof place !== 'object' || Array.isArray(place))) throw new TypeError('地点须为对象');
  if (!Array.isArray(companions) || companions.length > 30) throw new TypeError('同行者须为最多 30 位的列表');
  if (typeof intentional_blank !== 'boolean') throw new TypeError('主动留白须明确选择');
  const people = companions.map(person => {
    if (typeof person !== 'string' || !person.trim() || person.trim().length > 100) throw new TypeError('同行者须为不超过 100 字的非空姓名');
    return person.trim();
  });
  let location = null;
  if (place !== null) {
    location = {};
    const names = ['name','label','address','country','country_code','region','province','province_code','city','city_code','source'];
    for (const key of Object.keys(place)) {
      if (['latitude','longitude'].includes(key)) continue;
      if (!names.includes(key) || typeof place[key] !== 'string' || place[key].trim().length > 300) throw new TypeError('地点说明包含无效字段');
      location[key] = place[key].trim();
    }
    if (place.latitude != null || place.longitude != null) {
      if (typeof place.latitude !== 'number' || !Number.isFinite(place.latitude) || Math.abs(place.latitude) > 90 || typeof place.longitude !== 'number' || !Number.isFinite(place.longitude) || Math.abs(place.longitude) > 180) throw new RangeError('经纬度须成对填写且在有效范围内');
      location.latitude = place.latitude; location.longitude = place.longitude;
    }
    if (!Object.values(location).some(value => value !== '')) location = null;
  }
  // Never trim, rewrite, or infer prose. Annotation copies cannot mutate originals.
  return {text,emotion,place:location,companions:people,intentional_blank};
}

export function hasMomentContent(input = {}) {
  const value = normalizeMomentContent(input);
  const place = value.place;
  const namedPlace = place && ['name','label','address','province','city'].some(key => typeof place[key] === 'string' && place[key].trim());
  const positionedPlace = place && typeof place.latitude === 'number' && Number.isFinite(place.latitude) && Math.abs(place.latitude) <= 90 && typeof place.longitude === 'number' && Number.isFinite(place.longitude) && Math.abs(place.longitude) <= 180;
  const companions = value.companions.length > 0;
  return !!(value.intentional_blank || value.text.trim() || value.emotion.trim() || namedPlace || positionedPlace || companions);
}

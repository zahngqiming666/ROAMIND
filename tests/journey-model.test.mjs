import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const model = await import('../web/journey-model.js').catch(error => {
  if (error.code === 'ERR_MODULE_NOT_FOUND') return {};
  throw error;
});
const use = name => { assert.equal(typeof model[name], 'function', `${name} must be implemented`); return model[name]; };

test('one instant belongs to the actual local day across the date line and year boundary', () => {
  const localDate = use('localDate');
  assert.equal(localDate('2027-01-01T02:30:00Z', 'America/Los_Angeles'), '2026-12-31');
  assert.equal(localDate('2027-01-01T02:30:00Z', 'Pacific/Kiritimati'), '2027-01-01');
  assert.equal(localDate('2026-12-31T23:30:00-08:00', 'Asia/Shanghai'), '2027-01-01');
});

test('local day conversion respects DST and rejects guessed timezone or invalid calendar instants', () => {
  const localDate = use('localDate');
  assert.equal(localDate('2026-03-08T06:30:00Z', 'America/New_York'), '2026-03-08');
  assert.equal(localDate('2026-03-08T07:30:00Z', 'America/New_York'), '2026-03-08');
  for (const [instant, zone] of [['2026-02-30T12:00:00Z','UTC'],['2026-11-05T12:00:00','UTC'],['2026-11-05','UTC'],['2026-11-05T12:00:00Z','Mars/Olympus'],['2026-11-05T12:00:00Z',undefined]]) {
    assert.throws(() => localDate(instant, zone));
  }
});

test('local date never turns an out-of-range era into a plausible recorded year', () => {
  const localDate = use('localDate');
  assert.throws(() => localDate('0001-01-01T00:00:00Z','America/Los_Angeles'));
});

test('exact Moment time preserves the instant and rejects a conflicting user local day', () => {
  const normalize = use('normalizeMomentTime');
  assert.deepEqual(normalize({occurred_at:'2026-12-31T23:30:00-08:00',timezone:'America/Los_Angeles',time_precision:'exact'}), {
    occurred_at:'2027-01-01T07:30:00.000Z',timezone:'America/Los_Angeles',local_date:'2026-12-31',time_precision:'exact'
  });
  assert.throws(() => normalize({occurred_at:'2027-01-01T02:00:00Z',timezone:'America/Los_Angeles',local_date:'2027-01-01',time_precision:'exact'}));
  assert.throws(() => normalize({occurred_at:'2027-01-01T02:00:00Z',time_precision:'exact'}));
});

test('day month year and unknown precision never invent an instant or missing calendar components', () => {
  const normalize = use('normalizeMomentTime');
  for (const [precision, date] of [['day','2024-02-29'],['month','2026-11'],['year','2026'],['unknown',null]]) {
    assert.deepEqual(normalize({local_date:date,time_precision:precision}), {occurred_at:null,timezone:null,local_date:date,time_precision:precision});
  }
  assert.deepEqual(normalize({}), {occurred_at:null,timezone:null,local_date:null,time_precision:'unknown'});
  assert.equal(normalize({local_date:'2026-11'}).time_precision, 'month');
  assert.equal(normalize({local_date:'2026-11-05',timezone:'Asia/Tokyo'}).timezone, 'Asia/Tokyo');
});

test('unknown or approximate time cannot retain concealed precise timestamps and impossible dates are rejected', () => {
  const normalize = use('normalizeMomentTime');
  for (const value of [
    {local_date:'2023-02-29',time_precision:'day'},
    {local_date:'2026-13',time_precision:'month'},
    {local_date:'0000',time_precision:'year'},
    {local_date:'2026-11-05',time_precision:'month'},
    {local_date:'2026',time_precision:'unknown'},
    {occurred_at:'2026-01-01T00:00:00Z',local_date:'2026-01-01',time_precision:'day'},
    {time_precision:'approximate'},
    {local_date:'2026-01-01',timezone:'Not/A_Zone'}
  ]) assert.throws(() => normalize(value));
});

test('date paging reaches every day after day 60 without changing global day numbers', () => {
  const page = use('dateSpanPage');
  const middle = page('2026-01-01','2026-12-31',{offset:60,limit:3});
  assert.deepEqual(middle, {items:[{date:'2026-03-02',number:61},{date:'2026-03-03',number:62},{date:'2026-03-04',number:63}],offset:60,limit:3,total:365,next_offset:63,has_more:true});
  assert.deepEqual(page('2026-01-01','2026-12-31',{offset:363,limit:31}), {items:[{date:'2026-12-30',number:364},{date:'2026-12-31',number:365}],offset:363,limit:31,total:365,next_offset:null,has_more:false});
  assert.deepEqual(page('2026-01-01','2026-12-31',{offset:365,limit:1}).items, []);
});

test('calendar pages include leap days and years below 100 without timezone arithmetic', () => {
  const page = use('dateSpanPage');
  assert.deepEqual(page('2024-02-28','2024-03-01',{limit:3}).items.map(x=>x.date), ['2024-02-28','2024-02-29','2024-03-01']);
  assert.deepEqual(page('0099-12-31','0100-01-01',{limit:3}).items.map(x=>x.date), ['0099-12-31','0100-01-01']);
  const long = page('0001-01-01','9999-12-31',{offset:3652057,limit:2});
  assert.deepEqual(long.items, [{date:'9999-12-30',number:3652058},{date:'9999-12-31',number:3652059}]);
});

test('date paging rejects invalid calendar and unsafe page inputs instead of normalizing them silently', () => {
  const page = use('dateSpanPage');
  for (const args of [
    ['2026-02-30','2026-03-03'],['2026-03-03','2026-03-02'],['2026-01','2026-02-01'],
    ['2026-01-01','2026-01-02',{offset:-1}],['2026-01-01','2026-01-02',{offset:1.5}],
    ['2026-01-01','2026-01-02',{limit:0}],['2026-01-01','2026-01-02',{limit:10000000}]
  ]) assert.throws(() => page(...args));
});

test('Moment content preserves user expression and clones annotations rather than modifying original input', () => {
  const normalize = use('normalizeMomentContent');
  const input = {text:'  风有点冷\n但今天很好。  ',emotion:'舍不得',place:{name:'河边',latitude:0,longitude:0},companions:['妈妈'],intentional_blank:false};
  const result = normalize(input);
  assert.deepEqual(result,input);
  result.place.name='改名'; result.companions[0]='另一个人';
  assert.equal(input.place.name,'河边'); assert.equal(input.companions[0],'妈妈');
  assert.throws(() => normalize({text:{value:'不能转换成对象字符串'}}));
  assert.throws(() => normalize({companions:'某个人'}));
  assert.throws(() => normalize({intentional_blank:'false'}));
});

test('accidental empty content differs from explicit blank and each light annotation is meaningful', () => {
  const normalize = use('normalizeMomentContent'), has = use('hasMomentContent');
  assert.deepEqual(normalize({}), {text:'',emotion:'',place:null,companions:[],intentional_blank:false});
  assert.equal(has({text:' \n ',emotion:'',place:{},companions:[]}),false);
  for (const input of [{text:'一句话'},{emotion:'松弛'},{place:{name:'家门口'}},{companions:['朋友']},{intentional_blank:true},{place:{latitude:0,longitude:0}}]) assert.equal(has(input),true);
  assert.throws(()=>has({place:{latitude:999,longitude:999}}));
});

test('shared content schema rejects annotations the server cannot safely persist', () => {
  const normalize = use('normalizeMomentContent');
  for(const value of [
    {companions:[{name:'人物不应偷换成账号授权'}]}, {companions:[' ']}, {companions:Array(31).fill('同伴')},
    {companions:['人'.repeat(101)]}, {place:{latitude:35}}, {place:{longitude:120}},
    {place:{latitude:NaN,longitude:0}}, {place:{name:'地点',secret:'不支持字段'}},
    {place:{name:'地'.repeat(301)}}, {text:'字'.repeat(20001)}, {emotion:'好'.repeat(81)}
  ]) assert.throws(()=>normalize(value));
  assert.deepEqual(normalize({place:{label:'河边',address:'手动填写',latitude:0,longitude:0},companions:['  朋友  ']}).companions,['朋友']);
});

test('native generation has the same time boundaries and original-text semantics', async () => {
  const normalize = use('normalizeMomentTime');
  const box = {exports:{}};
  let nativeSource;
  try { nativeSource=readFileSync(new URL('../miniprogram/utils/journey-model.js',import.meta.url),'utf8'); } catch {}
  assert.equal(typeof nativeSource,'string','generated native Journey model must exist');
  vm.runInNewContext(nativeSource,{module:box,Intl,Date});
  const value={occurred_at:'2027-01-01T02:30:00Z',timezone:'America/Los_Angeles'};
  assert.equal(JSON.stringify(box.exports.normalizeMomentTime(value)),JSON.stringify(normalize(value)));
  assert.equal(box.exports.dateSpanPage('2026-01-01','2026-12-31',{offset:364,limit:1}).items[0].date,'2026-12-31');
  assert.equal(box.exports.normalizeMomentContent({text:' 原文\n'}).text,' 原文\n');
});

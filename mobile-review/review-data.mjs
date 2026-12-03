import { randomBytes } from 'node:crypto';
import itineraryModel from './itinerary-model.js';
export const knownCredit=id=>['demo-erhai','demo-xizhou','demo-sound','demo-yunnan-birds'].includes(id);
export function fail(status,message){throw Object.assign(new Error(message),{status})}
const check=(value,message='提交的数据不完整')=>{if(!value)fail(422,message)};
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const str=(v,max=500)=>{check(typeof v==='string'&&v.length<=max);return v};
const num=(v,a,b)=>{check(Number.isFinite(v)&&v>=a&&v<=b);return v};
const integer=(v,a,b)=>{check(Number.isInteger(v));return num(v,a,b)};
const list=(v,max)=>{check(Array.isArray(v)&&v.length<=max);return v};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v};
const allowedIds=new Set('lake-story town-story ridge-story shaxi-main shaxi-dusk dianxi-main dianxi-town snow-main snow-lake'.split(' '));
function media(value,kind,limit){
 const match=typeof value==='string'&&/^data:([\w/+.-]+)(?:;codecs=[\w.,-]+)?;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
 const allowed={image:['image/jpeg','image/png','image/webp'],video:['video/mp4','video/webm','video/quicktime'],audio:['audio/wav','audio/x-wav','audio/mpeg','audio/ogg','audio/mp4','audio/webm','audio/aac','audio/wave']};
 check(match&&allowed[kind].includes(match[1]),'影音格式无法读取');const data=Buffer.from(match[2],'base64');
 check(data.length>0&&data.length<=limit,'单个素材超出大小限制');return {mime:match[1],data};
}
export function catalog(input){
 const ids=new Set();let featured=0;
 return list(input,100).map(x=>{
  check(object(x)&&typeof x.id==='string'&&!ids.has(x.id));const custom=/^custom-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(x.id);
  check(allowedIds.has(x.id)||custom&&allowedIds.has(x.baseId),'请选择有效的线路模板');ids.add(x.id);
  const row={id:x.id,order:integer(x.order,0,999),enabled:x.enabled,featured:x.featured};check(typeof row.enabled==='boolean'&&typeof row.featured==='boolean');if(row.featured){check(row.enabled&&++featured===1,'只能主推一条在售线路')}
  if(custom)row.baseId=x.baseId;
  for(const k of ['title','summary','supplierName'])if(x[k]!==undefined)row[k]=str(x[k],500);
  if(x.trip!==undefined){check(['shaxi','dianxi','snow'].includes(x.trip));row.trip=x.trip}
  for(const [k,max] of [['area',120],['place',120],['kind',60],['length',40],['posterName',60]])if(x[k]!==undefined)row[k]=str(x[k],max);
  if(x.minimum!==undefined)row.minimum=integer(x.minimum,1,200);
  if(x.terms!==undefined){check(object(x.terms));row.terms={};for(const k of ['includes','extra','strength','audience','prep','contract','payee','refund'])if(x.terms[k]!==undefined)row.terms[k]=str(x.terms[k],500);if(x.terms.policyHours!==undefined)row.terms.policyHours=integer(x.terms.policyHours,0,8760);if(x.terms.lateRate!==undefined)row.terms.lateRate=num(x.terms.lateRate,0,1)}
  if(x.yuan!==undefined)row.yuan=num(x.yuan,0,1000000);
  if(x.priceUnit!==undefined){check(['人','组','车'].includes(x.priceUnit));row.priceUnit=x.priceUnit}
  if(x.poster!==undefined){if(!/^[\w-]{1,100}$/.test(x.poster))media(x.poster,'image',1048576);row.poster=x.poster}
  for(const [k,n] of [['days',3],['times',2]])if(x[k]!==undefined){row[k]=list(x[k],120).map(r=>{check(Array.isArray(r)&&r.length===n);if(k==='times')check(/^([01]\d|2[0-3]):[0-5]\d$/.test(r[0]),'出发时间应采用 24 小时制');return r.map(s=>str(s,1200))});if(k==='times')check(row[k].length)}
  if(x.blocks!==undefined)row.blocks=list(x.blocks,24).map(b=>{check(object(b));const result={day:integer(b.day,1,row.days?.length||1),title:str(b.title??'',80),text:str(b.text??'',1000),caption:str(b.caption??'',160)};if(b.image){if(!/^[\w-]{1,100}$/.test(b.image))media(b.image,'image',1048576);result.image=b.image}check(result.title||result.text||result.image);return result});
  if(x.departures!==undefined){const dates=new Set();row.departures=list(x.departures,365).map(d=>{check(object(d)&&date(d.date)&&!dates.has(d.date));dates.add(d.date);return {date:d.date,unit:num(d.unit,0.01,1000000),capacity:integer(d.capacity,0,200),joined:integer(d.joined,0,d.capacity)}})}
  return row;
 });
}
export function init(db){
 db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS catalog(kind TEXT PRIMARY KEY,revision INTEGER NOT NULL,items TEXT NOT NULL); INSERT OR IGNORE INTO catalog VALUES ('draft',0,'[]'),('published',0,'[]'); CREATE TABLE IF NOT EXISTS shares(id TEXT PRIMARY KEY,doc TEXT NOT NULL); CREATE TABLE IF NOT EXISTS media(share TEXT REFERENCES shares(id),slot INTEGER,mime TEXT,bytes BLOB,PRIMARY KEY(share,slot)); CREATE TABLE IF NOT EXISTS samples(name TEXT PRIMARY KEY,id TEXT REFERENCES shares(id));");
}
export function transaction(db,fn){db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}
export function storeShare(db,input,sample){
 check(object(input)&&input.version===1&&object(input.plan),'手账版本不支持');const p=input.plan;
 function itinerary(v,route){
  check(object(v)&&/^[\w-]{1,120}$/.test(v.id)&&v.title);const item={id:v.id};
  for(const k of route?['title','provider','place']:['title','provider','place','duration','includes','priceHint'])item[k]=str(v[k]??'',1000);
  if(route){item.stops=list(v.stops??[],120).map(s=>str(s));item.segments=list(v.segments??[],180).map(s=>({when:str(s.when??''),where:str(s.where??''),note:str(s.note??'',2000)}))}
  return item;
 }
 check(p.title&&(!p.startDate||date(p.startDate)));const plan={title:str(p.title,200),startDate:str(p.startDate??''),template:str(p.template??'lake',100),destinations:list(p.destinations,100).map(s=>str(s)),routes:list(p.routes,120).map(v=>itinerary(v,true)),services:list(p.services,120).map(v=>itinerary(v,false))};
 if(p.itinerary!==undefined){try{plan.itinerary=itineraryModel.validate(p.itinerary,plan)}catch(e){fail(422,e.message)}}
 const id=randomBytes(20).toString('base64url'),files=[];
 function asset(data,kind){const i=files.length;files.push(media(data,kind,96*1024*1024));return '/api/shares/'+id+'/media/'+i}
 const cover=asset(input.cover,'image'),pages=list(input.pages,200).map(page=>{
  check(object(page));const leaf={title:str(page.title??'',240),image:asset(page.image,'image')};
  if(knownCredit(page.credit))leaf.credit=page.credit;
  if(page.audio)leaf.audio=asset(page.audio,'audio');
  if(page.motion){const m=page.motion,f=m.frame;check(object(f)&&['video','live'].includes(m.kind));const frame={};
   for(const k of ['cx','cy','width','height','angle'])frame[k]=num(f[k],-10000,10000);
   check(frame.width>0&&frame.height>0&&['cover','contain'].includes(f.fit));frame.fit=f.fit;
   leaf.motion={kind:m.kind,src:asset(m.src,'video'),overlay:asset(m.overlay,'image'),frame};
  }
  return leaf;
 });
 const doc={id,version:1,plan,cover,pages};
 transaction(db,()=>{db.prepare('INSERT INTO shares VALUES (?,?)').run(id,JSON.stringify(doc));const insert=db.prepare('INSERT INTO media VALUES (?,?,?,?)');files.forEach((f,i)=>insert.run(id,i,f.mime,f.data));if(sample)db.prepare('INSERT OR REPLACE INTO samples VALUES (?,?)').run(sample,id)});
 return id;
}

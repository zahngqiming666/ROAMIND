import test from 'node:test';
import assert from 'node:assert/strict';
import {createJourneyBootstrap,journeyOwnerHeaders,consumeJourneyCopyReturn} from '../web/journey-bootstrap.js';

function storage(){const map=new Map();return {getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key),map};}
test('copy login return is consumed once and cannot redirect to another origin or unrelated private route',()=>{
 const disk=storage(),route='#journey-copy/'+'A'.repeat(32);disk.setItem('youxin-journey-copy-return',route);assert.equal(consumeJourneyCopyReturn(disk),route);assert.equal(consumeJourneyCopyReturn(disk),null);
 for(const value of ['https://outside.invalid','#admin','#journey/private-id',route+'?token=secret',route+'\n','#journey-copy/../../profile']){disk.setItem('youxin-journey-copy-return',value);assert.equal(consumeJourneyCopyReturn(disk),null);assert.equal(disk.getItem('youxin-journey-copy-return'),null);}
 assert.equal(consumeJourneyCopyReturn({getItem(){throw new Error('storage blocked');}}),null);
});
test('private Journey requests bind their expected owner without inventing authentication',()=>{
 for(const route of ['/journeys','/journeys/sync','/moments?limit=24','/journey-media/uploads','/journey-invitations?direction=received','/journey-companions/link/accept','/journey-shares?limit=20','/journey-share-grants','/journey-share-reports','/journey-share-appeals','/journey-services/catalog','/journey-service-links/one','/journey-service-favorites','/journey-copies/preview','/journey-copies/confirm','/trip-requests','/service-demands','/journey-memory/settings','/journey-memories','/journey-exports/one/download'])assert.deepEqual(journeyOwnerHeaders(route,'a'),{'X-Journey-Owner':'a'});
 for(const route of ['/me','/config','/journeys-public','/published-journeys/token'])assert.deepEqual(journeyOwnerHeaders(route,'a'),{});
 assert.deepEqual(journeyOwnerHeaders('/journeys',null),{});
 assert.deepEqual(journeyOwnerHeaders('/published-journeys/token/reports','a'),{'X-Journey-Owner':'a'});
 for(const route of ['/orders/one/reviews','/service-bookings/one/review','/tour-orders/one/reviews'])assert.deepEqual(journeyOwnerHeaders(route,'a'),{'X-Journey-Owner':'a'});
});
const fullMe={customer:{id:'owner-a',name:'旅人',phone:'private',preferences:{secret:true}},staff:{role:'admin'},permissions:['*'],token:'not-to-cache'};
const error=(status)=>Object.assign(new Error('unavailable'),status?{status}:{});

test('verified identity reopens locally with minimum profile and no staff powers or credentials',async()=>{
 const disk=storage();let online=true;
 const api=async path=>{if(!online)throw error();return path==='/me'?fullMe:{home:{destinations:[]},local_dev:true};};
 const first=createJourneyBootstrap({api,storage:disk});assert.equal((await first.load()).sessionVerified,true);
 online=false;
 const resumed=await createJourneyBootstrap({api,storage:disk}).load();
 assert.deepEqual(resumed.me,{customer:{id:'owner-a',name:'旅人'},staff:null,permissions:[]});
 assert.equal(resumed.offlineIdentity,true);assert.equal(resumed.sessionVerified,false);
 const raw=JSON.stringify([...disk.map]);for(const secret of ['private','secret','not-to-cache','permissions','admin'])assert.ok(!raw.includes(secret));
});

test('401/403 do not recover an old identity and logout invalidates a late successful load',async()=>{
 const disk=storage();let rejectStatus=0,resolveIdentity;
 const api=async path=>{if(path==='/config')return {home:{destinations:[]}};if(rejectStatus)throw error(rejectStatus);return fullMe;};
 const bootstrap=createJourneyBootstrap({api,storage:disk});await bootstrap.load();rejectStatus=401;
 assert.equal((await bootstrap.load()).me,null);rejectStatus=0;await bootstrap.load();rejectStatus=403;
 assert.equal((await bootstrap.load()).me,null);
 const late=createJourneyBootstrap({storage:disk,api:path=>path==='/me'?new Promise(resolve=>{resolveIdentity=resolve;}):Promise.resolve({})});
 const pending=late.load();late.forget();resolveIdentity(fullMe);
 assert.equal((await pending).stale,true);
 assert.equal((await createJourneyBootstrap({storage:disk,api:async()=>{throw error();}}).load()).me,null);
});

test('identity verification rejects account changes and never silently authorizes uploads as a new owner',async()=>{
 const disk=storage();let id='owner-a';
 const bootstrap=createJourneyBootstrap({storage:disk,api:async path=>path==='/me'?{customer:{id,name:'旅人'}}:{}});
 await bootstrap.load();id='owner-b';
 await assert.rejects(bootstrap.ensureIdentity('owner-a'),error=>error.code==='ACCOUNT_CHANGED');
 assert.equal((await bootstrap.load()).me.customer.id,'owner-b');
});

test('storage failure does not turn an unverified first visit into an offline signed-in session',async()=>{
 const broken={getItem(){throw Error('blocked');},setItem(){throw Error('full');},removeItem(){throw Error('blocked');}};
 const bootstrap=createJourneyBootstrap({storage:broken,api:async()=>{throw error();}});
 const result=await bootstrap.load();assert.equal(result.me,null);assert.equal(result.sessionVerified,false);
 assert.equal(result.offlineIdentity,false);
});

test('late verification of an offline restored account cannot replace a newly verified account on disk',async()=>{
 const disk=storage();await createJourneyBootstrap({storage:disk,api:async path=>path==='/me'?fullMe:{}}).load();
 let mode='offline',complete;
 const api=async path=>{if(mode==='offline')throw error();if(path==='/config')return {};if(mode==='slow')return new Promise(resolve=>{complete=resolve;});return {customer:{id:'owner-b',name:'另一位'}};};
 const bootstrap=createJourneyBootstrap({storage:disk,api});await bootstrap.load();mode='slow';const old=bootstrap.ensureIdentity('owner-a');mode='new';
 assert.equal((await bootstrap.load()).me.customer.id,'owner-b');complete(fullMe);
 await assert.rejects(old,error=>error.code==='ACCOUNT_CHANGED');
 const restored=await createJourneyBootstrap({storage:disk,api:async()=>{throw error();}}).load();assert.equal(restored.me.customer.id,'owner-b');
});

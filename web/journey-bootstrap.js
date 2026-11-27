// The active local identity is only a device-side partition selector. It is
// never a credential, a staff grant, or proof that a cloud session is still valid.
export const JOURNEY_SESSION_KEY='youxin:offline-session:v1';
const BEARER_SESSION_KEY='youxin:offline-bearer-session:v1';
const CONFIG_KEY='youxin:public-config:v1';
const emptyConfig=()=>({home:{destinations:[],modules:[],reward_rules:{}},local_dev:false});
// A device journal is an IndexedDB partition, never an identity sent to the server.
export function deviceJournalContext(context) {
 const guestProfile={customer:{id:'device:roamind:journal',name:'本机访客'},permissions:[],staff:null};
 const deviceGuest=()=>!context.state.me?.customer && !context.state.me?.staff;
 const view=Object.create(context.state);
 Object.defineProperty(view,'me',{get:()=>deviceGuest()?guestProfile:context.state.me});
 return {...context,state:view,deviceGuest,api:(...args)=>{
   if(deviceGuest())return Promise.reject(new Error('此服务需要登录。你的本机手账仍可记录和阅读。'));
   return context.api(...args);
 }};
}
const minimal=me=>me?.customer?.id&&typeof me.customer.id==='string'
  ? {owner:me.customer.id,name:typeof me.customer.name==='string'?me.customer.name:'旅人'} : null;
const localMe=value=>value?.owner&&typeof value.owner==='string'
  ? {customer:{id:value.owner,name:value.name||'旅人'},staff:null,permissions:[]} : null;

export function consumeJourneyCopyReturn(storage){
 let value;try{value=storage?.getItem('youxin-journey-copy-return');storage?.removeItem('youxin-journey-copy-return');}catch{return null;}
 return typeof value==='string'&&/^#journey-copy\/[A-Za-z0-9_-]{24,256}$/.test(value)&&!/[\r\n]/.test(value)?value:null;
}

export function journeyOwnerHeaders(path,owner){
 const privateRecord=/^\/(?:journeys|moments|journey-media|journey-invitations|journey-companions|journey-shares|journey-share-grants|journey-share-reports|journey-share-appeals|journey-services|journey-service-links|journey-service-favorites|journey-profile|journey-treasures|journey-orders|journey-capture-context|journey-copies|journey-memory|journey-memories|journey-exports)(?:\/|\?|$)/.test(path);
 const reportSubmission=/^\/published-journeys\/[^/?]+\/reports(?:\?|$)/.test(path);
 const planConsultation=/^\/(?:trip-requests|service-demands)(?:\?|$)/.test(path);
 const serviceReview=/^\/(?:orders\/[^/?]+\/reviews|service-bookings\/[^/?]+\/review|tour-orders\/[^/?]+\/reviews)(?:\?|$)/.test(path);
 const profile=/^\/(?:me\/(?:profile|avatar|deletion)|files)(?:\/|\?|$)/.test(path);
 return typeof owner==='string'&&owner&&(privateRecord||reportSubmission||serviceReview||planConsultation||profile)?{'X-Journey-Owner':owner}:{};
}

export function createJourneyBootstrap({api,storage,sessionStorage,getToken=()=>''}){
 let generation=0,epoch=0,lastOwner=null,forgotten=false,activeToken;
 const read=(key,disk=storage)=>{try{return JSON.parse(disk?.getItem(key)||'null');}catch{return null;}};
 const write=(key,value,disk=storage)=>{try{disk?.setItem(key,JSON.stringify(value));return !!disk;}catch{return false;}};
 const token=()=>{try{const value=getToken();return value==null?'':typeof value==='string'?value:null;}catch{return null;}};
 function scope(){
  const credential=token();if(activeToken!==credential){activeToken=credential;epoch++;lastOwner=null;forgotten=false;}
  return {token:credential,disk:credential===null?null:credential?(sessionStorage||null):(storage||null),key:credential?BEARER_SESSION_KEY:JOURNEY_SESSION_KEY};
 }
 const unchanged=current=>current.token===token();
 async function fingerprint(current){
  if(!current.token)return null;
  try{return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(current.token)))].map(value=>value.toString(16).padStart(2,'0')).join('');}catch{return null;}
 }
 function persist(current,value,hash){
  if(current.token&&!hash)return false;
  // Bearer credentials already live in this tab's sessionStorage. Only a
  // fingerprint binds the minimal offline profile to that credential; neither
  // the profile nor its token is copied into shared localStorage.
  return write(current.key,current.token?{...value,credential_hash:hash}:value,current.disk);
 }
 function invalidate(){generation++;epoch++;lastOwner=null;forgotten=true;}
 function forget(){const current=scope();invalidate();try{current.disk?.removeItem(current.key);}catch{/* Pending work stays locked even if removal fails. */}}
 function handleStorage(event){
  if((event.key!==JOURNEY_SESSION_KEY&&event.key!==null)||(event.storageArea&&event.storageArea!==storage)||token())return false;
  // Do not erase the new profile written by another Cookie tab. Invalidate our
  // pending async work and let the caller explicitly verify its new identity.
  invalidate();return true;
 }
 async function load(){
  const current=scope(),ticket=++generation;
  const [configuration,identity]=await Promise.allSettled([api('/config'),api('/me')]);
  if(ticket!==generation||!unchanged(current))return {stale:true};
  const hash=current.token?await fingerprint(current):null;
  if(ticket!==generation||!unchanged(current))return {stale:true};
  const config=configuration.status==='fulfilled'?configuration.value:read(CONFIG_KEY)||emptyConfig();
  if(configuration.status==='fulfilled')write(CONFIG_KEY,config);
  if(identity.status==='fulfilled'){
   const value=minimal(identity.value);
   if(!value){forget();return {config,me:null,offlineIdentity:false,sessionVerified:false};}
   if(lastOwner!==value.owner)epoch++;
   lastOwner=value.owner;forgotten=false;persist(current,value,hash);
   return {config,me:identity.value,offlineIdentity:false,sessionVerified:true};
  }
  if(identity.reason?.status&&identity.reason.status<500){
   const saved=read(current.key,current.disk),verifiedSaved=!current.token||saved?.credential_hash===hash;
   const revokedOwner=['ACCOUNT_DELETION_DUE','ACCOUNT_DELETED'].includes(identity.reason.code)&&verifiedSaved?saved?.owner:null;
   forget();return {config,me:null,offlineIdentity:false,sessionVerified:false,authExpired:true,...(revokedOwner?{revokedOwner}:{})};
  }
  const saved=read(current.key,current.disk);
  const me=forgotten||(current.token&&(!hash||saved?.credential_hash!==hash))?null:localMe(saved);
  const restoredOwner=me?.customer?.id||null;if(lastOwner!==restoredOwner)epoch++;lastOwner=restoredOwner;
  return {config,me,offlineIdentity:!!me,sessionVerified:false,unavailable:true};
 }
 async function ensureIdentity(expected){
  const current=scope(),ticket=epoch;
  const me=await api('/me');
  const hash=current.token?await fingerprint(current):null;
  if(ticket!==epoch||!unchanged(current)||!expected||minimal(me)?.owner!==expected){
   throw Object.assign(new Error('账号已变化，请重新打开当前账号的记录'),{code:'ACCOUNT_CHANGED',status:401});
  }
  if(lastOwner!==expected)epoch++;lastOwner=expected;forgotten=false;persist(current,minimal(me),hash);return me;
 }
 return {load,forget,ensureIdentity,handleStorage};
}

export async function installJourneyShell(navigatorObject=globalThis.navigator){
 if(globalThis.document?.documentElement?.dataset?.youxinPreview==='true')return {available:false,preview:true};
 if(!navigatorObject?.serviceWorker||!globalThis.isSecureContext)return {available:false};
 try{
  await navigatorObject.serviceWorker.register('/journey-sw.js',{scope:'/',updateViaCache:'none'});
  return {available:true};
 }catch(error){return {available:false,message:error.message};}
}

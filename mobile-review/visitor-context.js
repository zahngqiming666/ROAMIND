/* Run before every module that reads local data. Android uses separate origins;
 * the standalone review uses a separate storage namespace on its shared origin. */
window.RoamindVisitor=(()=>{
 const authKey='roamind.demo-session.v1',resumeKey='roamind.auth-resume.v1',prefix='roamind.visitor.v1:';
 const local=window.localStorage,session=window.sessionStorage,native=!!window.AndroidClient;
 let profile={};try{if(native)profile=JSON.parse(AndroidClient.profile())||{}}catch{}
 const signed=native?!!(profile.signed||profile.demo&&profile.demoSigned):local.getItem(authKey)==='active';
 const preview=native&&typeof profile.preview==='boolean'?profile.preview:!signed;
 const isolated=native&&profile.preview===true;
 const actions=new Set(['account','settings','partner-desk','record','create-book','create-journey','ai-chat','ai-diy','ai-journal','ai-example','model-settings','backup','edit-book','edit-page','add-book-page','design-book','book-summary','book-recorder','edit-journey','manage-moment','share-book','share-journey','share-moment','service-inquire','tour-book','service-plan','tour-plan','service-favorite','share-service','share-tour','reminders','copy-shared-plan','cart','cart-add-service','cart-add-tour']);
 function intent(value){
  if(!value||value.v!==1||!actions.has(value.action))return null;
  const result={v:1,action:value.action};
  if(value.id!==undefined){if(typeof value.id!=='string'||!/^[a-zA-Z0-9._:-]{1,120}$/.test(value.id))return null;result.id=value.id;}
  if(value.index!==undefined){if(value.action!=='edit-page'||!Number.isInteger(value.index)||value.index<0||value.index>999)return null;result.index=value.index;}
  if(value.draft!==undefined){if(value.action!=='ai-chat'||typeof value.draft!=='string'||value.draft.length>1800)return null;result.draft=value.draft;}
  if(value.control!==undefined){if(value.action!=='edit-journey'||!['meta','add-day','edit-day','add-entry','edit-entry','cover'].includes(value.control))return null;result.control=value.control;}
  if(value.itemId!==undefined){if(value.action!=='edit-journey'||typeof value.itemId!=='string'||!/^[a-zA-Z0-9._:-]{1,120}$/.test(value.itemId))return null;result.itemId=value.itemId;}
  if(value.leg!==undefined){if(value.action!=='edit-journey'||(result.control!=='add-entry'&&result.control!=='edit-entry')||(value.leg!=='departure'&&value.leg!=='return'))return null;result.leg=value.leg;}
  return result;
 }
 function scopedStorage(raw){
  const keys=()=>Array.from({length:raw.length},(_,i)=>raw.key(i)).filter(k=>k?.startsWith(prefix)).map(k=>k.slice(prefix.length));
  const methods={getItem:key=>raw.getItem(prefix+String(key)),setItem:(key,value)=>raw.setItem(prefix+String(key),String(value)),removeItem:key=>raw.removeItem(prefix+String(key)),clear:()=>keys().forEach(key=>raw.removeItem(prefix+key)),key:index=>keys()[Number(index)]??null};
  return new Proxy(Object.create(Storage.prototype),{
   get(_,name){if(name==='length')return keys().length;if(name===Symbol.iterator)return function*(){yield* keys()};if(name===Symbol.toStringTag)return 'Storage';if(Object.hasOwn(methods,name))return methods[name];if(typeof name==='string')return methods.getItem(name)??undefined;},
   set(_,name,value){if(typeof name!=='string')return false;methods.setItem(name,value);return true},
   deleteProperty(_,name){methods.removeItem(name);return true},
   ownKeys:keys,
   has:(_,name)=>Object.hasOwn(methods,name)||name==='length'||typeof name==='string'&&methods.getItem(name)!==null,
   getOwnPropertyDescriptor(_,name){if(typeof name==='string'&&methods.getItem(name)!==null)return {configurable:true,enumerable:true,writable:true,value:methods.getItem(name)};},
   defineProperty(_,name,descriptor){if(typeof name!=='string'||!Object.hasOwn(descriptor,'value'))return false;methods.setItem(name,descriptor.value);return true}
  });
 }
 const facades=new Map();
 if(preview&&!isolated){
  for(const [name,raw]of [['localStorage',local],['sessionStorage',session]]){const scoped=scopedStorage(raw);facades.set(raw,scoped);Object.defineProperty(window,name,{configurable:true,get:()=>scoped});}
  const original=window.indexedDB;
  if(original){
   const indexed=new Proxy(original,{get(target,name){
    if(name==='open')return (database,version)=>version===undefined?target.open(prefix+String(database)):target.open(prefix+String(database),version);
    if(name==='deleteDatabase')return database=>target.deleteDatabase(prefix+String(database));
    if(name==='databases'&&typeof target.databases==='function')return async()=>{const rows=await target.databases();return rows.filter(row=>row.name?.startsWith(prefix)).map(row=>({...row,name:row.name.slice(prefix.length)}));};
    const value=Reflect.get(target,name,target);return typeof value==='function'?value.bind(target):value;
   }});Object.defineProperty(window,'indexedDB',{configurable:true,get:()=>indexed});
  }
 }
 function reload(){document.documentElement.classList.add('ra-switching');const url=new URL(location.href);url.search='';url.hash='';location.replace(url.href);}
 const forwarded=new WeakSet();
 if(!native)window.addEventListener('storage',event=>{
  if(forwarded.has(event))return;
  if(event.storageArea===local&&(event.key===authKey||event.key===null&&signed!==Boolean(local.getItem(authKey)==='active'))){event.stopImmediatePropagation();reload();return;}
  const namespaced=event.key?.startsWith(prefix);
  if(preview){
   event.stopImmediatePropagation();if(!namespaced)return;
   const next=new Event('storage');forwarded.add(next);
   for(const [key,value]of Object.entries({key:event.key.slice(prefix.length),oldValue:event.oldValue,newValue:event.newValue,url:event.url,storageArea:facades.get(event.storageArea)||event.storageArea}))Object.defineProperty(next,key,{value});
   window.dispatchEvent(next);
  }else if(namespaced)event.stopImmediatePropagation();
 },true);
 function login(value){
  const next=intent(value)||{v:1,action:'account'};
  session.setItem(resumeKey,JSON.stringify({intent:next,at:Date.now()}));
  try{local.setItem(authKey,'active')}catch(error){session.removeItem(resumeKey);throw error}
  reload();
 }
 function logout(){session.removeItem(resumeKey);local.removeItem(authKey);reload();}
 function takeResume(){
  if(preview||!signed)return null;
  const raw=session.getItem(resumeKey);session.removeItem(resumeKey);if(!raw)return null;
  try{const saved=JSON.parse(raw);return Number.isFinite(saved.at)&&Date.now()-saved.at>=0&&Date.now()-saved.at<120000?intent(saved.intent):null}catch{return null}
 }
 function rememberIncoming(id,url){if(native||!/^snapshot:[a-f0-9]{64}$/.test(id)||typeof url!=='string'||url.length>64000||!url.startsWith('roamind://share?'))return;session.setItem('roamind.public-resume.v1',JSON.stringify({id,url,at:Date.now()}));}
 function takeIncoming(id){const raw=session.getItem('roamind.public-resume.v1');session.removeItem('roamind.public-resume.v1');try{const value=JSON.parse(raw);return !preview&&signed&&value?.id===id&&Date.now()-value.at>=0&&Date.now()-value.at<120000?value.url:null}catch{return null}}
 return Object.freeze({preview,native,isolated,signed,normalizeIntent:intent,login,logout,takeResume,rememberIncoming,takeIncoming,clearResume:()=>{session.removeItem(resumeKey);session.removeItem('roamind.public-resume.v1')}});
})();

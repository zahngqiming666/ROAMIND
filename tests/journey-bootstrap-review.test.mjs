import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createJourneyBootstrap,installJourneyShell,JOURNEY_SESSION_KEY,journeyOwnerHeaders} from '../web/journey-bootstrap.js';

const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const identity=id=>({customer:{id,name:id},staff:null,permissions:[]});
function storage(){const map=new Map();return {getItem:key=>map.get(key)||null,setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key),map};}

test('only confirmed deletion can target a cached owner for erasure; generic suspension only locks it',async()=>{
 const disk=storage(),session=storage();let reason=null;
 const bootstrap=createJourneyBootstrap({storage:disk,sessionStorage:session,api:async path=>{if(path==='/config')return {home:{}};if(reason)throw Object.assign(Error('locked'),{status:403,code:reason});return identity('account-a');}});
 await bootstrap.load();reason='ACCOUNT_INACTIVE';const suspended=await bootstrap.load();assert.equal(suspended.me,null);assert.equal(suspended.revokedOwner,undefined);assert.equal(disk.getItem(JOURNEY_SESSION_KEY),null);
 reason=null;await bootstrap.load();reason='ACCOUNT_DELETED';const deleted=await bootstrap.load();assert.equal(deleted.revokedOwner,'account-a');assert.equal(deleted.me,null);assert.equal(disk.getItem(JOURNEY_SESSION_KEY),null);
});
function client(){
 const disk=storage(),session=storage(),listeners=new Map(),hooks={},navigator={onLine:true},avatarLifecycle={resets:0};
 const noop=()=>{},notHandled=async()=>false;const window={__youxinMounted:true,addEventListener:(event,handler)=>listeners.set(event,handler),scrollTo:noop};
 const document={querySelector:()=>null,querySelectorAll:()=>[],addEventListener:noop,visibilityState:'visible'};
 const globals={clearLocalAccountData:async()=>({complete:true}),profileTravelAction:notHandled,profileTravelSubmit:notHandled,isProfileTravelPage:()=>false,renderProfileTravelPage:noop,createJourneyBootstrap,installJourneyShell,JOURNEY_SESSION_KEY,journeyOwnerHeaders,appHeader:()=>'',appMobileNav:()=>'',travelPage:noop,profilePage:noop,installAppMotion:noop,initJourneys:noop,isJourneyPage:()=>false,journeyPage:noop,journeyAction:notHandled,journeySubmit:notHandled,journeyInput:noop,journeyChange:notHandled,mountJourneys:noop,initNotebooks:noop,notebookBoard:noop,notebookPage:noop,initCompletion:noop,isCompletionPage:()=>false,completionPage:noop,completionAction:notHandled,completionSubmit:notHandled,completionChange:notHandled,uploadVideo:noop,initOperations:noop,operationsPage:noop,operationsAction:notHandled,operationsSubmit:notHandled,operationsAttributionBanner:()=>'',operationsTrackInquiry:noop,initServices:noop,isServicePage:()=>false,servicePage:noop,serviceAction:notHandled,serviceSubmit:notHandled,icon:()=>'',initDialogue:noop,dialogueTools:noop,dialogueConsent:noop,dialogueAction:notHandled,dialogueSubmit:notHandled,initV12:noop,v12Page:noop,v12Action:notHandled,v12Submit:notHandled,routeView:noop,routeFromItems:noop};
 const context={...globals,installAppearance:noop,installReadingMotion:noop,beginAppRender:noop,commitAppRender:noop,window,document,navigator,localStorage:disk,sessionStorage:session,location:{hash:'#moments'},crypto,Date,Intl,URL,URLSearchParams,console,setTimeout,clearTimeout,FormData:class{constructor(form){this.entries=Object.entries(form.values||{});}[Symbol.iterator](){return this.entries[Symbol.iterator]();}},fetch:async(url,options)=>{const path=url.replace('/api/v1','');if(path==='/config')return Response.json({home:{destinations:[],modules:[]}});if(path==='/me')return hooks.me?hooks.me(options):Response.json(identity('account-a'));if(path==='/auth/logout')return hooks.logout?hooks.logout(options):Response.json({logged_out:true});throw Error('Unexpected test request '+path);}};
 // Execute the actual client lifecycle with inert UI modules. Only the test
 // context exposes its private callbacks; no production source is changed.
 context.mountProfileAvatars=noop;context.resetProfileAvatars=()=>{avatarLifecycle.resets++;};
 const source=readFileSync(new URL('../web/client.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'')+'\nglobalThis.reviewClient={state,refresh,ensureIdentity,forgetIdentity,onAction,submit};';
 vm.runInNewContext(source,context);return {disk,session,listeners,hooks,navigator,avatarLifecycle,...context.reviewClient};
}

test('review: cross-tab logout while offline invalidates a previously started identity refresh',async()=>{
 const c=client();await c.refresh();assert.equal(c.state.me.customer.id,'account-a');const late=deferred();c.hooks.me=()=>late.promise;const refreshing=c.refresh();
 c.disk.removeItem(JOURNEY_SESSION_KEY);c.navigator.onLine=false;c.listeners.get('storage')({key:JOURNEY_SESSION_KEY,newValue:null});assert.equal(c.state.me,null);
 late.resolve(Response.json(identity('account-a')));await refreshing;
 assert.equal(c.state.me,null,'the late pre-logout /me response must not unlock the old local account');assert.equal(c.disk.getItem(JOURNEY_SESSION_KEY),null);
});

test('review: a delayed login response cannot restore private identity after the user already logged out',async()=>{
 const c=client(),login=deferred(),followup=deferred(),followupStarted=deferred();let reads=0;
 c.hooks.me=()=>{reads++;if(reads===1)return login.promise;followupStarted.resolve();return followup.promise;};
 const loggingIn=c.submit({id:'login-form',values:{token:'test-token'}});await Promise.resolve();await c.onAction({dataset:{action:'logout'}});assert.equal(c.state.me,null);assert.equal(c.session.getItem('yx-token'),null);
 assert.equal(c.avatarLifecycle.resets,2,'both the new sign-in and explicit logout must clear the previous avatar');
 login.resolve(Response.json(identity('account-a')));await Promise.race([followupStarted.promise,loggingIn]);
 try{assert.equal(c.state.me,null,'the cancelled login must not set state.me while another refresh is pending');}finally{followup.resolve(Response.json({error:{code:'UNAUTHENTICATED',message:'logged out'}},{status:401}));await loggingIn;}
});

test('review: explicit logout rejects a delayed identity verification without restoring local persistence',async()=>{
 const c=client();await c.refresh();const late=deferred();c.hooks.me=()=>late.promise;const verifying=c.ensureIdentity('account-a');c.forgetIdentity();late.resolve(Response.json(identity('account-a')));
 assert.equal(c.avatarLifecycle.resets,1,'forgetting an identity immediately clears its private avatar');
 await assert.rejects(verifying,error=>error.code==='ACCOUNT_CHANGED');assert.equal(c.state.me,null);assert.equal(c.disk.getItem(JOURNEY_SESSION_KEY),null);
});

test('review: different Bearer tabs keep separate verified profiles and never overwrite the shared Cookie identity',async()=>{
 const shared=storage(),sessionA=storage(),sessionB=storage();shared.setItem(JOURNEY_SESSION_KEY,JSON.stringify({owner:'cookie-owner',name:'Cookie'}));let offline=false;
 const api=id=>async path=>{if(offline)throw Error('offline');return path==='/me'?identity(id):{};};
 const a=createJourneyBootstrap({storage:shared,sessionStorage:sessionA,getToken:()=> 'private-token-a',api:api('bearer-a')}),b=createJourneyBootstrap({storage:shared,sessionStorage:sessionB,getToken:()=> 'private-token-b',api:api('bearer-b')});
 await Promise.all([a.load(),b.load()]);assert.equal(JSON.parse(shared.getItem(JOURNEY_SESSION_KEY)).owner,'cookie-owner');assert.ok(!JSON.stringify([...shared.map]).includes('private-token'));
 offline=true;assert.equal((await a.load()).me.customer.id,'bearer-a');assert.equal((await b.load()).me.customer.id,'bearer-b');
 assert.equal(a.handleStorage({key:JOURNEY_SESSION_KEY,newValue:null}),false);a.forget();assert.equal((await b.load()).me.customer.id,'bearer-b');assert.equal(JSON.parse(shared.getItem(JOURNEY_SESSION_KEY)).owner,'cookie-owner');
});

test('review: a Bearer profile is bound to its token and cannot fall back to another token or Cookie account offline',async()=>{
 const shared=storage(),session=storage();shared.setItem(JOURNEY_SESSION_KEY,JSON.stringify({owner:'cookie-owner'}));let token='private-token-a',offline=false;const api=async path=>{if(offline)throw Error('offline');return path==='/me'?identity('bearer-a'):{};};
 await createJourneyBootstrap({storage:shared,sessionStorage:session,getToken:()=>token,api}).load();offline=true;
 assert.equal((await createJourneyBootstrap({storage:shared,sessionStorage:session,getToken:()=>token,api}).load()).me.customer.id,'bearer-a');token='private-token-b';
 assert.equal((await createJourneyBootstrap({storage:shared,sessionStorage:session,getToken:()=>token,api}).load()).me,null);assert.equal((await createJourneyBootstrap({storage:shared,sessionStorage:storage(),getToken:()=>token,api}).load()).me,null);
 assert.ok(!JSON.stringify([...session.map]).includes('private-token-a'),'profile storage contains a fingerprint, never another plaintext credential');
});

test('review: a Cookie storage event invalidates late verification without deleting the newly active profile',async()=>{
 const shared=storage(),late=deferred();let slow=false;const bootstrap=createJourneyBootstrap({storage:shared,api:async path=>path==='/config'?{}:slow?late.promise:identity('cookie-a')});await bootstrap.load();slow=true;const verifying=bootstrap.ensureIdentity('cookie-a');
 const next=JSON.stringify({owner:'cookie-b',name:'B'});shared.setItem(JOURNEY_SESSION_KEY,next);assert.equal(bootstrap.handleStorage({key:JOURNEY_SESSION_KEY,newValue:next}),true);late.resolve(identity('cookie-a'));
 await assert.rejects(verifying,error=>error.code==='ACCOUNT_CHANGED'&&error.status===401);assert.equal(shared.getItem(JOURNEY_SESSION_KEY),next);
});

test('review: changing a Bearer token while identity is in flight cannot persist the previous response',async()=>{
 const shared=storage(),session=storage(),late=deferred();let token='token-before';const bootstrap=createJourneyBootstrap({storage:shared,sessionStorage:session,getToken:()=>token,api:async path=>path==='/config'?{}:late.promise});
 const loading=bootstrap.load();token='token-after';late.resolve(identity('old-owner'));assert.equal((await loading).stale,true);assert.equal(shared.getItem(JOURNEY_SESSION_KEY),null);assert.equal(session.map.size,0);
});

test('review: unavailable tab storage cannot silently place a Bearer profile in shared localStorage',async()=>{
 const shared=storage();shared.setItem(JOURNEY_SESSION_KEY,JSON.stringify({owner:'cookie-owner'}));let offline=false;
 const bootstrap=createJourneyBootstrap({storage:shared,getToken:()=> 'private-bearer',api:async path=>{if(offline)throw Error('offline');return path==='/me'?identity('bearer-owner'):{};}});
 assert.equal((await bootstrap.load()).me.customer.id,'bearer-owner');assert.ok(!JSON.stringify([...shared.map]).includes('bearer-owner'));offline=true;assert.equal((await bootstrap.load()).me,null);assert.equal(JSON.parse(shared.getItem(JOURNEY_SESSION_KEY)).owner,'cookie-owner');
});

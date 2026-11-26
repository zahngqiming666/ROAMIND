import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const script=readFileSync(new URL('../public/journey-sw.js',import.meta.url),'utf8');
function worker({online=false}={}){
 const handlers=new Map(),cached=new Map([['/offline.html',new Response('<main>local shell</main>')],['/offline/client.js',new Response('public module')],['/profile-travel.css?v=abc123',new Response('cached profile styles')]]),deleted=[],installed=[];
 const origin='https://youxin.test';let network=false;
 const cache={match:async key=>cached.get(key)?.clone(),addAll:async requests=>installed.push(...requests)};
 const self={location:{origin},__youxinOfflineAssets:{version:'unit-fixture',urls:[...cached.keys()],fallback:'/offline.html'},addEventListener:(event,callback)=>handlers.set(event,callback),skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 vm.runInNewContext(script,{self,importScripts(){},URL,Request:class extends Request{constructor(input,options){super(new URL(input,origin),options);}},Response,Set,caches:{open:async()=>cache,keys:async()=>['unrelated-private-cache','youxin-public-shell-previous','youxin-public-shell-unit-fixture'],delete:async name=>deleted.push(name)},fetch:async()=>{network=true;if(online)return new Response('current profile styles');throw new TypeError('Offline');}});
 function request(path,{method='GET',mode='cors',auth=false}={}){
  let result=null;handlers.get('fetch')({request:{url:new URL(path,origin).href,method,mode,headers:new Headers(auth?{authorization:'Bearer protected'}:{})},respondWith:value=>{result=value;}});return result;
 }
 async function lifecycle(name){let pending;handlers.get(name)({waitUntil:value=>{pending=value;}});await pending;}
 return {request,lifecycle,deleted,installed,network:()=>network};
}

test('offline shell never intercepts API, originals, shares, auth, mutations or external resources',()=>{
 const sw=worker();
 for(const path of ['/api/v1/me','/api/v1/moments','/api/v1/journey-media/private/content','/files/private.jpg','/shares/secret','/offline/client.js?access_token=secret','https://other.test/offline.html'])assert.equal(sw.request(path),null,path);
 assert.equal(sw.request('/offline/client.js',{auth:true}),null);
 assert.equal(sw.request('/offline.html',{method:'POST'}),null);
 assert.equal(sw.network(),false);
});

test('offline navigation receives only the public authored shell, while static resources are exact allowlist matches',async()=>{
 const sw=worker();
 assert.equal(await (await sw.request('/',{mode:'navigate'})).text(),'<main>local shell</main>');
 assert.equal(await (await sw.request('/offline/client.js')).text(),'public module');
 assert.equal(sw.request('/not-an-app-page',{mode:'navigate'}),null);
});

test('installation omits credentials and cache upgrade removes only superseded public shells',async()=>{
 const sw=worker();await sw.lifecycle('install');await sw.lifecycle('activate');
 assert.equal(sw.installed.length,3);
 assert.ok(sw.installed.every(request=>request.credentials==='omit'&&request.cache==='reload'));
 assert.deepEqual(sw.deleted,['youxin-public-shell-previous']);
});

test('versioned styles use current network CSS online and the matching public revision offline',async()=>{
 const connected=worker({online:true});
 assert.equal(await (await connected.request('/profile-travel.css?v=abc123')).text(),'current profile styles');
 const offline=worker();
 assert.equal(await (await offline.request('/profile-travel.css?v=abc123')).text(),'cached profile styles');
 assert.equal(offline.request('/profile-travel.css?v=other'),null);
 assert.equal(offline.request('/profile-travel.css?v=abc123&access_token=private'),null);
});

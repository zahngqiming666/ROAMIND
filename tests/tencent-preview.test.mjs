import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreviewFetch,canonicalRoute} from '../scripts/tencent-preview-api.mjs';
import {installJourneyShell} from '../web/journey-bootstrap.js';

test('the hosted read-only preview cannot install the full-app offline worker',async()=>{
 const saved=globalThis.document;globalThis.document={documentElement:{dataset:{youxinPreview:'true'}}};
 try{assert.deepEqual(await installJourneyShell({serviceWorker:{register(){throw Error('Preview must not install an unrelated root shell');}}}),{available:false,preview:true});}finally{if(saved===undefined)delete globalThis.document;else globalThis.document=saved;}
});

const fixtures={'/me':{status:200,body:{customer:{id:'demo',name:'示例旅行者'}}},'/moments':{status:200,body:{items:[{id:'a'},{id:'b'}],next_cursor:null}}};
test('Tencent preview never forwards API mutations or missing snapshots to a real backend',async()=>{
 let calls=0;const run=createPreviewFetch({origin:'https://example.test',fixtures,fetch:async()=>{calls++;return new Response('asset');}});
 for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal((await run(new Request('https://example.test/api/v1/moments',{method,body:'{}'}))).status,409);
 assert.equal((await run('/dev/session',{method:'POST'})).status,409);
 assert.equal((await run('/api/v1/admin/customers')).status,403);
 assert.equal((await run('/api/v1/unknown')).status,501);
 assert.equal(calls,0);
 assert.deepEqual((await (await run('/api/v1/me')).json()).customer,fixtures['/me'].body.customer);
 assert.equal(await (await run('/images/example.jpg')).text(),'asset');assert.equal(calls,1);
});
test('query normalization preserves meaningful filters and pagination, rather than silently returning unrelated data',async()=>{
 const run=createPreviewFetch({origin:'https://example.test',fixtures,fetch:()=>{throw Error('Unexpected backend request');}});
 assert.equal(canonicalRoute('/moments?limit=24&day=2026-11-07'),'/moments?day=2026-11-07');
 const first=await (await run('/api/v1/moments?limit=1')).json();assert.deepEqual(first.items,[{id:'a'}]);assert.ok(first.next_cursor);
 const last=await (await run('/api/v1/moments?limit=1&cursor='+first.next_cursor)).json();assert.deepEqual(last.items,[{id:'b'}]);assert.equal(last.next_cursor,null);
 assert.equal((await run('/api/v1/moments?day=2025-01-01')).status,501);
 assert.equal((await run('/api/v1/moments?cursor=invalid')).status,400);
});
test('sample media is served only from explicit bundled files, without forwarding owner credentials',async()=>{
 let seen;const run=createPreviewFetch({origin:'https://example.test',fixtures,media:{'/journey-media/demo/content':'/releases/test/media/demo.jpg'},fetch:async(input,options)=>{seen={input,options};return new Response('image');}});
 assert.equal(await (await run('/api/v1/journey-media/demo/content',{headers:{Authorization:'Bearer local-secret'}})).text(),'image');
 assert.equal(seen.input,'/releases/test/media/demo.jpg');assert.equal(seen.options.credentials,'omit');assert.equal(seen.options.headers,undefined);
});

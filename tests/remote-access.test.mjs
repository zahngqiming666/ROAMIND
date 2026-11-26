import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createRemoteGateway} from '../scripts/remote-access-gateway.mjs';

test('remote access requires the private link and cannot promote a visitor to a local administrator',async()=>{
 const received=[];
 const upstream=http.createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;received.push({url:req.url,headers:req.headers,body});res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true}));});
 await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
 const gateway=createRemoteGateway({upstream:`http://127.0.0.1:${upstream.address().port}`,accessKey:'test-link',sessionKey:'test-session',publicOrigin:()=> 'https://preview.example'});
 await new Promise(resolve=>gateway.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${gateway.address().port}`;
 try{
  assert.equal((await fetch(base+'/api/v1/me')).status,401);
  const session=key=>fetch(base+'/_remote/session',{method:'POST',headers:{Origin:'https://preview.example','Content-Type':'application/json'},body:JSON.stringify({key})});
  assert.equal((await session('incorrect')).status,403);
  const valid=await session('test-link');assert.equal(valid.status,204);
  assert.match(valid.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax/);
  const headers={Cookie:'__Host-yx_remote=test-session; yx_local=admin',Origin:'https://preview.example','x-local-persona':'admin','x-journey-owner':'owner'};
  assert.equal((await fetch(base+'/api/v1/moments',{method:'POST',headers,body:'{"text":"test"}'})).status,200);
  assert.equal(received[0].headers.cookie,'yx_local=traveler');
  assert.equal(received[0].headers['x-local-persona'],undefined);
  assert.equal(received[0].headers['x-journey-owner'],'owner');
  assert.equal(received[0].body,'{"text":"test"}');
  assert.equal((await fetch(base+'/dev/session',{method:'POST',headers})).status,403);
  assert.equal((await fetch(base+'/api/v1/moments',{method:'POST',headers:{...headers,Origin:'https://unrelated.example'}})).status,403);
  assert.equal((await fetch(base+'/_remote/stop',{method:'POST',headers})).status,404);
  assert.equal(received.length,1);
 }finally{gateway.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(resolve=>gateway.close(resolve)),new Promise(resolve=>upstream.close(resolve))]);}
});

test('the remote demonstration rejects recording, uploads and purchases before reaching its backend',async()=>{
 let reached=0;const upstream=http.createServer((_req,res)=>{reached++;res.end('demo');});
 await new Promise(resolve=>upstream.listen(0,'127.0.0.1',resolve));
 const gateway=createRemoteGateway({upstream:`http://127.0.0.1:${upstream.address().port}`,accessKey:'demo',sessionKey:'session',publicOrigin:()=> 'https://preview.example',readOnly:true});
 await new Promise(resolve=>gateway.listen(0,'127.0.0.1',resolve));
 const base=`http://127.0.0.1:${gateway.address().port}`,headers={Cookie:'__Host-yx_remote=session',Origin:'https://preview.example'};
 try{
  for(const route of ['/api/v1/journeys/sync','/api/v1/journey-media/uploads','/api/v1/tour-orders','/api/v1/me/profile']){
   const response=await fetch(base+route,{method:'POST',headers,body:'{}'});assert.equal(response.status,403);assert.equal((await response.json()).error.code,'REMOTE_DEMO_READ_ONLY');
  }
  assert.equal(reached,0);assert.equal((await fetch(base+'/api/v1/moments',{headers})).status,200);assert.equal(reached,1);
 }finally{gateway.closeAllConnections();upstream.closeAllConnections();await Promise.all([new Promise(resolve=>gateway.close(resolve)),new Promise(resolve=>upstream.close(resolve))]);}
});

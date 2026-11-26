import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AppError} from '../server/core.js';
import {handleJourneySharePage} from '../server/journey-share-http.js';

const token='0123456789abcdef0123456789abcdef';
const deps={readShare:async()=>({title:'明确发布的标题'}),renderPage:view=>'<html>'+view.title+'</html>',renderUnavailable:({message})=>'<html>'+message+'</html>'};
test('standalone share documents are uncached, isolated, and use only the authorized published view',async()=>{
 let seen;const request=new Request('https://example.test/s/'+token,{headers:{Authorization:'Bearer scoped-session'}});
 const response=await handleJourneySharePage(request,{marker:true},{...deps,readShare:async(req,env,t)=>{seen=[req,env,t];return {title:'仅授权快照'};}});
 assert.equal(response.status,200);assert.equal(await response.text(),'<html>仅授权快照</html>');assert.equal(seen[0],request);assert.equal(seen[1].marker,true);assert.equal(seen[2],token);
 assert.match(response.headers.get('cache-control'),/no-store/);assert.equal(response.headers.get('referrer-policy'),'no-referrer');assert.match(response.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.match(response.headers.get('vary'),/Authorization/);assert.equal(response.headers.get('x-content-type-options'),'nosniff');
});
test('unavailable sharing does not leak internal errors and HEAD still rechecks access',async()=>{
 let reads=0;const hidden={...deps,readShare:async()=>{reads++;throw new AppError(404,'NOT_FOUND','PRIVATE_CANARY');}};
 const response=await handleJourneySharePage(new Request('https://example.test/s/'+token),{},hidden);assert.equal(response.status,404);assert.doesNotMatch(await response.text(),/PRIVATE_CANARY/);
 const head=await handleJourneySharePage(new Request('https://example.test/s/'+token,{method:'HEAD'}),{},hidden);assert.equal(head.status,404);assert.equal(await head.text(),'');assert.equal(reads,2);
 const failure=await handleJourneySharePage(new Request('https://example.test/s/'+token),{},{...deps,readShare:async()=>{throw new Error('PRIVATE_DATABASE_PATH');}});assert.equal(failure.status,503);assert.doesNotMatch(await failure.text(),/PRIVATE_DATABASE_PATH/);
});
test('invalid paths and writes cannot invoke share reads or render injected login destinations',async()=>{
 let reads=0;const safe={...deps,readShare:async()=>{reads++;return {};}};
 for(const path of ['/s/%3Cscript%3E','/s/short','/s/'+token+'/more']){const response=await handleJourneySharePage(new Request('https://example.test'+path),{},safe);assert.equal(response.status,404);assert.doesNotMatch(await response.text(),/<script>/);}
 const post=await handleJourneySharePage(new Request('https://example.test/s/'+token,{method:'POST'}),{},safe);assert.equal(post.status,405);assert.equal(post.headers.get('allow'),'GET, HEAD');assert.equal(reads,0);
});
test('Node and Worker send share requests to the same isolated handler before app rendering',()=>{
 for(const file of ['server/local.mjs','worker/index.ts']){const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');assert.match(source,/handleJourneySharePage/);assert.match(source,/\/s\//);}
 const sw=readFileSync(new URL('../public/journey-sw.js',import.meta.url),'utf8');assert.match(sw,/url\.pathname==='\/'/);assert.doesNotMatch(sw,/pathname\.startsWith\('\/s\//);
});

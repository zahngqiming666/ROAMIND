import test from 'node:test';
import assert from 'node:assert/strict';
import {handleCatalogShare,miniProgramLink} from '../server/catalog-share.js';
test('catalog landing renders only the published reader, escapes content, and offers the exact app item',async()=>{
 let seen;const deps={load:async(...args)=>{seen=args;return {item:{id:'sku_1',title:'<script>bad</script>',description:'与朋友看风',destination:'大理',min_price_cents:5000,details:{image_url:'/images/a.jpg'}},miniProgramUrl:'https://wxaurl.cn/example-real-config'}}};
 const r=await handleCatalogShare(new Request('https://example.test/r/service/sku_1'),{},deps),html=await r.text();
 assert.equal(r.status,200);assert.equal(seen[0],'service');assert.equal(seen[1],'sku_1');assert.doesNotMatch(html,/<script>bad/);assert.match(html,/&lt;script&gt;/);assert.match(html,/roamind:\/\/open\?kind=service&amp;id=sku_1/);assert.match(html,/https:\/\/wxaurl.cn\/example-real-config/);assert.match(r.headers.get('cache-control'),/no-store/);
});
test('unconfigured and withdrawn catalog links cannot fake a mini program or leak private details',async()=>{
 const deps={load:async()=>({item:{title:'公开路线',departures:[],cover_url:'javascript:alert(1)'}})};
 const r=await handleCatalogShare(new Request('https://example.test/r/tour/tour_1'),{},deps),html=await r.text();assert.match(html,/小程序入口尚未启用/);assert.doesNotMatch(html,/javascript:|Infinity|src="https:\/\/example.test\/undefined/);
 const gone=await handleCatalogShare(new Request('https://example.test/r/tour/tour_1'),{},{load:async()=>null});assert.equal(gone.status,404);
 const error=await handleCatalogShare(new Request('https://example.test/r/tour/tour_1'),{},{load:async()=>{throw Error('PRIVATE_DB_SECRET')}});assert.equal(error.status,503);assert.doesNotMatch(await error.text(),/PRIVATE_DB_SECRET/);
});
test('catalog links reject writes, invalid paths, fake WeChat domains and user-info URLs',async()=>{
 assert.equal(miniProgramLink('https://wxaurl.cn@evil.test/abc'),'');assert.equal(miniProgramLink('https://wxaurl.cn.evil.test/abc'),'');assert.equal(miniProgramLink('http://wxaurl.cn/abc'),'');assert.equal(miniProgramLink('https://mp.weixin.qq.com/abc'),'https://mp.weixin.qq.com/abc');
 let reads=0;const load=async()=>{reads++;return null};for(const path of ['/r/service/../secret','/r/other/sku','/r/tour/a/extra'])assert.equal((await handleCatalogShare(new Request('https://example.test'+path),{},{load})).status,404);
 assert.equal((await handleCatalogShare(new Request('https://example.test/r/service/a',{method:'POST'}),{},{load})).status,405);assert.equal(reads,0);
});

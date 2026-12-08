import test from 'node:test';
import assert from 'node:assert/strict';
import {handleJourneySharePage} from '../server/journey-share-http.js';
import {renderJourneySharePage,renderJourneyShareHtml,renderJourneyShareUnavailable} from '../server/journey-share-page.js';

const origin='https://journey.example';
const token='m9nbXZ3_-Qk51h0weRN25iPp';
const url=origin+'/s/'+token;
const photo='/api/v1/published-journeys/'+token+'/media/selected_a1';
function view(scope='link',media=[]) {
 return {title:'丽江来信',scope,items:[{public_caption:'雪山下的早晨',media}]};
}
async function page(agent, snapshot) {
 const request=new Request(url,{headers:{'User-Agent':agent}});
 const response=await handleJourneySharePage(request,{},{
  readShare:async()=>snapshot,renderPage:renderJourneySharePage,renderUnavailable:renderJourneyShareUnavailable
 });
 assert.equal(response.status,200);
 return response.text();
}
test('WeChat link has script-independent browser directions and a selected same-share image', async()=>{
 const html=await page('Mobile MicroMessenger/8',view('link',[{kind:'image',content_url:photo}]));
 assert.ok(html.includes('<meta property="og:image" content="'+origin+photo+'">'));
 assert.match(html,/<details[^>]*><summary>微信里打不开？<\/summary>/);
 assert.match(html,/在浏览器打开/);
 const ordinary=await page('Chrome',view('public'));
 assert.doesNotMatch(ordinary,/微信里打不开/);
 assert.ok(ordinary.includes('content="'+origin+'/travel-icons/book.png"'));
});
test('restricted shares and unavailable pages do not expose cover URLs to preview crawlers',async()=>{
 for(const scope of ['private','members']) assert.doesNotMatch(await page('MicroMessenger',view(scope,[{kind:'image',content_url:photo}])),/og:image/);
 assert.doesNotMatch(renderJourneyShareUnavailable({status:404}),/og:image/);
 for(const content_url of ['https://external.example/private.png','/api/v1/published-journeys/other/media/image']) {
  const html=await page('Chrome',view('link',[{kind:'image',content_url}]));
  assert.ok(html.includes('content="'+origin+'/travel-icons/book.png"'));
  assert.ok(!html.includes(content_url));
 }
});
test('HTML export includes local-file instructions with scripts disabled',()=>{
 assert.match(renderJourneyShareHtml(view()),/<summary>在微信里查看手账文件<\/summary>/);
});

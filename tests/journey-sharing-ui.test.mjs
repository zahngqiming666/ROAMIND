import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const sharing=await import('../web/journey-sharing.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
const page=await import('../server/journey-share-page.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});

test('published HTML and social metadata serialize only the publish view allowlist',()=>{
 assert.equal(typeof page.renderJourneySharePage,'function');const html=page.renderJourneySharePage({title:'海边的一页',scope:'link',items:[],customer_id:'CANARY_OWNER',journey_id:'CANARY_JOURNEY',source:{original_text:'CANARY_ORIGINAL'},private_media_url:'/api/v1/journey-media/CANARY_PRIVATE/content'},{token:'opaque-share'});
 assert.match(html,/海边的一页/);assert.match(html,/property="og:title"/);assert.doesNotMatch(html,/CANARY_|client\.js|app-shell|__NEXT_DATA__|journey-media\//);
});

test('publication title and approved text are escaped in both visible HTML and social metadata',()=>{
 assert.equal(typeof page.renderJourneySharePage,'function');const html=page.renderJourneySharePage({title:'<script>title</script>',scope:'public',items:[{public_caption:'" onload="bad',text:'<img src=x onerror=bad>'}]},{token:'opaque'});
 assert.doesNotMatch(html,/<script>title|<img src=x|content="" onload=/);assert.match(html,/&lt;script&gt;title/);assert.match(html,/&lt;img src=x/);
});

test('unavailable and login-only share pages cannot inherit a hidden publication title or unsafe login URL',()=>{
 assert.equal(typeof page.renderJourneyShareUnavailable,'function');const html=page.renderJourneyShareUnavailable({status:401,message:'请登录受邀账号',loginUrl:'javascript:alert(1)',title:'PRIVATE_CANARY'});assert.doesNotMatch(html,/PRIVATE_CANARY|javascript:|alert\(1\)/);assert.match(html,/请登录受邀账号/);
});

test('a nondisclosing 404 may offer its safe authenticated app viewer without identifying the scope',()=>{
 const html=page.renderJourneyShareUnavailable({status:404,loginUrl:'/#journey-share-view/opaque'});assert.match(html,/href="\/#journey-share-view\/opaque"/);assert.match(html,/登录后查看/);assert.doesNotMatch(html,/members|private|同行者专属/);
});

test('changing the selection or privacy controls invalidates an already displayed server preview',()=>{
 assert.equal(typeof sharing.createSharePreviewGate,'function');const gate=sharing.createSharePreviewGate(),draft={moment_ids:['m'],scope:'private',public_text:'只公开这段话'};assert.throws(()=>gate.read(draft),/预览/);gate.accept(draft,{preview_id:'server-preview',view:{title:'已裁剪'}});assert.equal(gate.read({...draft}).preview_id,'server-preview');assert.throws(()=>gate.read({...draft,scope:'public'}),/预览/);assert.throws(()=>gate.read({...draft,moment_ids:['m','other']}),/预览/);gate.clear();assert.throws(()=>gate.read(draft),/预览/);
});

test('strict redaction excludes original prose and media until every hidden channel is explicitly released',()=>{
 assert.equal(typeof sharing.normalizeShareDraft,'function');const selected=[{moment_id:'m',version:1,public_caption:'独立公开文案'}];assert.throws(()=>sharing.normalizeShareDraft({selection:selected}),/核对/);const safe=sharing.normalizeShareDraft({selection:selected,settings:{confirm_public_caption:true}});assert.equal(safe.scope,'private');assert.equal(safe.settings.include_media,false);assert.equal(safe.settings.location,'hidden');assert.throws(()=>sharing.normalizeShareDraft({selection:selected,settings:{include_media:true,confirm_public_caption:true}}),/原文|原片/);assert.equal(sharing.normalizeShareDraft({selection:selected,settings:{location:'full',hide_people:false,hide_time:false,hide_prices:false,hide_hotels:false,include_media:true,confirm_original_unredacted:true,confirm_public_caption:true}}).settings.include_media,true);
});

test('publishing sends the exact version and hash returned by the server preview and never publishes a changed draft',async()=>{
 assert.equal(typeof sharing.createSharePublisher,'function');const calls=[],publisher=sharing.createSharePublisher({getOwner:()=> 'me',api:async(path,method,body)=>{calls.push({path,method,body});if(path.endsWith('/preview'))return {item:{id:'share',version:2,status:'draft'},preview_hash:'hash-from-server',view:{title:'已裁剪',items:[]}};if(path.endsWith('/publish'))return {item:{id:'share',version:3,status:'published'},url:'/s/opaque',token:'opaque'};return {item:{id:'share',version:1,status:'draft'}};}}),source={kind:'moment',id:'mine'},draft={title:'公开标题',selection:[{moment_id:'mine',version:1}],settings:{}};await publisher.preview(source,draft);await assert.rejects(()=>publisher.publish({...draft,title:'改了标题'}),/预览/);assert.equal(calls.filter(call=>call.path.endsWith('/publish')).length,0);await publisher.publish(draft);assert.equal(calls[0].path,'/moments/mine/shares');assert.deepEqual(calls.at(-1).body,{version:2,preview_hash:'hash-from-server'});
});

test('the real removed management status exposes the authors appeal and moderation reason',async()=>{
 sharing.initJourneySharing({state:{me:{customer:{id:'owner'}}},api:async path=>path.startsWith('/journey-shares?')?{items:[{id:'s',status:'removed',title:'被撤下的分享',scope:'public',version:3,moderation_reason:'需要复核'}]}:{items:[]}});const html=await sharing.sharingPage('journey-shares',['journey-shares']);assert.match(html,/已撤下/);assert.match(html,/需要复核/);assert.match(html,/jx-share-appeal/);assert.match(html,/data-version="3"/);
});

test('editing an existing draft without changing its deadline omits expiry instead of making it unlimited',()=>{
 const payload=sharing.normalizeShareDraft({title:'保留期限',selection:[{moment_id:'m',version:1}],settings:{}});assert.equal(Object.hasOwn(payload,'expires_in_hours'),false);assert.equal(sharing.normalizeShareDraft({...payload,expires_in_hours:null}).expires_in_hours,null);
});

test('private Moment sharing grants require a separate explicit visibility decision',async()=>{
 let modal;sharing.initJourneySharing({state:{me:{customer:{id:'owner'}}},api:async()=>({item:{id:'m',author_id:'owner',visibility:'private',version:1}}),dialog:(title,body)=>modal={title,body},toast(){}});await sharing.sharingAction({dataset:{action:'jx-share-grant',id:'m'}});assert.doesNotMatch(modal.body,/jx-share-grant-form/);assert.match(modal.body,/jx-edit-moment/);assert.match(modal.body,/两个独立决定/);
});

test('moderation re-entry reloads controlled publish views and a failed refresh never reuses old content',async()=>{
 let round=0;sharing.initJourneySharing({state:{me:{customer:{id:'admin'},staff:{id:'staff',roles:['admin']}}},api:async path=>{if(path.startsWith('/journey-share-reports')){round++;if(round===3)throw new Error('重新读取失败');return {items:[{id:'report',reason:'请核对',status:'open',share:{id:'share',version:1,status:'published',token:'opaque'},view:round===1?{title:'CANARY_REVOKED_TITLE',scope:'public',items:[{text:'CANARY_REVOKED_BODY'}]}:null}]};}return {items:[]};}});
 assert.match(await sharing.sharingPage('journey-share-moderation'),/CANARY_REVOKED_BODY/);assert.doesNotMatch(await sharing.sharingPage('journey-share-moderation'),/CANARY_REVOKED/);const failed=await sharing.sharingPage('journey-share-moderation');assert.doesNotMatch(failed,/CANARY_REVOKED/);assert.match(failed,/重新读取失败/);assert.equal(round,3);
});

test('starting a public caption from original prose is an author-only explicit copy, not a redaction claim',()=>{
 assert.equal(typeof sharing.publicCaptionDraft,'function');const item={author_id:'me',text:'  原文保留\n '};assert.equal(sharing.publicCaptionDraft(item,'me'),'  原文保留\n ');assert.equal(item.text,'  原文保留\n ');assert.throws(()=>sharing.publicCaptionDraft(item,'other'),/本人|作者/);
});

test('a fully hidden selection with no public caption has no readable preview content',()=>{
 assert.equal(typeof sharing.hasPublicationContent,'function');assert.equal(sharing.hasPublicationContent({items:[{public_caption:'',media:[],intentional_blank:false}]}),false);assert.equal(sharing.hasPublicationContent({items:[{public_caption:'核对过的文案',media:[]}]}),true);assert.equal(sharing.hasPublicationContent({items:[{intentional_blank:true}]}),true);
});

test('only media belonging to this publication can appear as image or playback sources',()=>{
 const view={title:'图像与声音',scope:'public',items:[{media:[{kind:'image',content_url:'/api/v1/published-journeys/token-a/media/image-one',name:'CANARY_FILENAME'},{kind:'audio',content_url:'/api/v1/published-journeys/token-a/media/audio-one'},{kind:'image',content_url:'/api/v1/journey-media/CANARY_PRIVATE/content'},{kind:'video',content_url:'/api/v1/published-journeys/other/media/CANARY_CROSS'},{kind:'image',content_url:'https://outside.test/CANARY_EXTERNAL'}]}]};assert.equal(typeof page.renderJourneySharePage,'function');const html=page.renderJourneySharePage(view,{token:'token-a'});assert.match(html,/token-a\/media\/image-one/);assert.match(html,/<audio[^>]*controls/);assert.doesNotMatch(html,/CANARY_|autoplay|style="/);
});

test('the standalone page discards retained DOM and revalidates when restored from history or returning to the foreground',()=>{
 let source='';try{source=readFileSync(new URL('../public/journey-share.js',import.meta.url),'utf8');}catch{}assert.ok(source,'standalone lifecycle script must exist');const handlers={},docHandlers={};let reloads=0,clears=0;const document={visibilityState:'visible',body:{dataset:{},replaceChildren(){clears++;}},querySelectorAll:()=>[],addEventListener(name,fn){docHandlers[name]=fn;}};vm.runInNewContext(source,{document,window:{addEventListener(name,fn){handlers[name]=fn;}},location:{reload(){reloads++;}}});assert.equal(reloads,0);handlers.pageshow({persisted:false});assert.equal(reloads,0);document.visibilityState='hidden';docHandlers.visibilitychange();document.visibilityState='visible';docHandlers.visibilitychange();assert.equal(reloads,1);assert.equal(clears,1);
});

test('returning to a report form preserves unsent input while readonly moderation still revalidates',async()=>{
 const savedDocument=Object.getOwnPropertyDescriptor(globalThis,'document'),savedListener=Object.getOwnPropertyDescriptor(globalThis,'addEventListener'),events={};let renders=0;const main={dataset:{journeyScreen:'journey-share-report'},querySelectorAll:()=>[]};Object.defineProperty(globalThis,'document',{configurable:true,value:{visibilityState:'visible',querySelector:()=>main,addEventListener(){}}});Object.defineProperty(globalThis,'addEventListener',{configurable:true,value:(name,fn)=>events[name]=fn});try{sharing.initJourneySharing({state:{me:{customer:{id:'me'}}},api:async()=>({items:[]}),render:async()=>{renders++;}});await events.focus();assert.equal(renders,0,'the report editor must not be replaced on focus');main.dataset.journeyScreen='journey-share-moderation';await events.focus();assert.equal(renders,1);}finally{if(savedDocument)Object.defineProperty(globalThis,'document',savedDocument);else delete globalThis.document;if(savedListener)Object.defineProperty(globalThis,'addEventListener',savedListener);else delete globalThis.addEventListener;}
});

test('report drafts survive page reconstruction per token with stable request identity and clear on account changes',async()=>{
 const state={me:{customer:{id:'reporter-a'}}};sharing.initJourneySharing({state,api:async()=>({})});
 const first=await sharing.sharingPage('journey-share-report',['journey-share-report','first-token']),clientId=/data-client-id="([^"]+)"/.exec(first)[1];
 const form={id:'jx-share-report-form',dataset:{owner:'reporter-a',token:'first-token',clientId}};
 assert.equal(sharing.sharingInput({name:'reason',value:'未提交的本人说明 <保留>',closest:()=>form}),true);
 const rebuilt=await sharing.sharingPage('journey-share-report',['journey-share-report','first-token']);assert.match(rebuilt,/未提交的本人说明 &lt;保留&gt;/);assert.ok(rebuilt.includes('data-client-id="'+clientId+'"'));
 const otherToken=await sharing.sharingPage('journey-share-report',['journey-share-report','second-token']);assert.doesNotMatch(otherToken,/未提交的本人说明/);assert.ok(!otherToken.includes(clientId));
 state.me={customer:{id:'reporter-b'}};assert.doesNotMatch(await sharing.sharingPage('journey-share-report',['journey-share-report','first-token']),/未提交的本人说明/);
 state.me={customer:{id:'reporter-a'}};const returned=await sharing.sharingPage('journey-share-report',['journey-share-report','first-token']);assert.doesNotMatch(returned,/未提交的本人说明/);assert.ok(!returned.includes(clientId));
});

test('successful reports remain acknowledged after automatic reconstruction without a second submit',async()=>{
 const sent=[];sharing.initJourneySharing({state:{me:{customer:{id:'reporter'}}},api:async(path,method,body)=>{sent.push({path,method,body});return {submitted:true,id:'report'};}});
 const initial=await sharing.sharingPage('journey-share-report',['journey-share-report','token']),clientId=/data-client-id="([^"]+)"/.exec(initial)[1];
 const form={id:'jx-share-report-form',dataset:{owner:'reporter',token:'token',clientId},elements:{namedItem:()=>({value:'请核对具体内容'})},querySelector:()=>null};
 await sharing.sharingSubmit(form);const rebuilt=await sharing.sharingPage('journey-share-report',['journey-share-report','token']);assert.match(rebuilt,/举报已提交/);assert.doesNotMatch(rebuilt,/textarea|type="submit"/);await sharing.sharingSubmit(form);assert.equal(sent.length,1);assert.equal(sent[0].body.client_id,clientId);
});

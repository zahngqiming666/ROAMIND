import test from 'node:test';
import assert from 'node:assert/strict';
const copy=await import('../web/journey-copy.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
const example=()=>({title:'下一程',destination:'大理',start_date:'2026-10-01',end_date:'2026-10-03',timezone:'Asia/Shanghai',duration_days:3,budget_cents:100000,party:{adults:2,children:0,seniors:1},interests:['步行'],pace:'slow',stops:[{key:'first',day:1,title:'古镇',note:'留些时间慢慢走',place:{name:'古镇',region:'云南'},service_refs:[{kind:'sku',id:'verified-sku'}]}]});

test('copy defaults retain the permitted plan but clear new dates and never carry memory or transaction fields',()=>{
 assert.equal(typeof copy.copyPlanDefaults,'function');const source=example();source.original_text='PRIVATE_ORIGINAL';source.media_ids=['PRIVATE_MEDIA'];source.party.names=['PRIVATE_PERSON'];source.stops[0].place.latitude=25;source.stops[0].order_id='PRIVATE_ORDER';const result=copy.copyPlanDefaults(source);
 assert.equal(result.start_date,null);assert.equal(result.end_date,null);assert.equal(result.duration_days,3);assert.equal(result.stops[0].service_refs[0].id,'verified-sku');assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|latitude|original_text|media_ids|order_id/);assert.equal(source.start_date,'2026-10-01');
});

test('plan normalization rejects order references and supports long sparse schedules without generating days',()=>{
 assert.equal(typeof copy.normalizePlanDraft,'function');const long={...example(),start_date:null,end_date:null,duration_days:1000};long.stops[0].day=1000;assert.equal(copy.normalizePlanDraft(long).stops.length,1);long.stops[0].service_refs=[{kind:'order',id:'private-order'}];assert.throws(()=>copy.normalizePlanDraft(long),/服务|引用/);
});

test('plan date pairs and chronological span are explicit rather than silently invented',()=>{
 assert.equal(typeof copy.normalizePlanDraft,'function');assert.throws(()=>copy.normalizePlanDraft({...example(),end_date:null}),/日期/);assert.throws(()=>copy.normalizePlanDraft({...example(),duration_days:2}),/天数|日期/);assert.equal(copy.normalizePlanDraft(example()).duration_days,3);
});

test('only an authors published Journey link or public share can offer separate plan reuse authorization',()=>{
 assert.equal(typeof copy.canOfferPlanReuse,'function');assert.equal(copy.canOfferPlanReuse({status:'published',scope:'link',source_mode:'journey'}),true);for(const change of [{status:'draft'},{status:'removed'},{scope:'private'},{scope:'members'},{source_mode:'moment'}])assert.equal(copy.canOfferPlanReuse({status:'published',scope:'public',source_mode:'journey',...change}),false);
});

test('copy confirmation uses the exact server preview and a stable client ID across a lost response',async()=>{
 assert.equal(typeof copy.createCopyFlow,'function');const calls=[];let confirmations=0;const plan=copy.copyPlanDefaults(example()),flow=copy.createCopyFlow({owner:'me',getOwner:()=> 'me',clientId:'stable-copy',api:async(path,method,body,key)=>{calls.push({path,method,body,key});if(path.endsWith('/preview'))return {preview_id:'preview',preview_hash:'server-hash',view:{plan}};if(++confirmations===1)throw new Error('lost-response');return {item:{id:'new-journey'},copied:true};}});
 await flow.preview('public-token',4,plan);await assert.rejects(()=>flow.confirm({...plan,title:'different'}),/预览/);assert.equal(confirmations,0);await assert.rejects(()=>flow.confirm(plan),/lost-response/);await flow.confirm(plan);const commits=calls.filter(call=>call.path.endsWith('/confirm'));assert.equal(commits.length,2);assert.deepEqual(commits[0].body,{preview_id:'preview',preview_hash:'server-hash',client_id:'stable-copy'});assert.equal(commits[0].key,commits[1].key);assert.doesNotMatch(JSON.stringify(commits),/moments|journey_days|media_ids/);
});

test('unavailable provenance never renders an old title or link even if the caller hands it stale fields',()=>{
 assert.equal(typeof copy.planSourceMarkup,'function');const markup=copy.planSourceMarkup({available:false,title:'OLD_PRIVATE_TITLE',url:'/s/OLD_TOKEN',lineage:{root_journey_id:'PRIVATE_ROOT'}});assert.match(markup,/来源已不可用/);assert.doesNotMatch(markup,/OLD_|PRIVATE_|href=/);
});

test('public Copy entry comes only from the live authorized summary, never raw source IDs or arbitrary URLs',async()=>{
 const {publicationMarkup}=await import('../web/journey-published-view.js');const view={title:'旅行片页',scope:'link',items:[],copy:{available:true,template_version:3,copy_count:2,journey_id:'PRIVATE_SOURCE',url:'javascript:bad'}};
 const html=publicationMarkup(view,{token:'public-token'});assert.match(html,/data-copy-entry/);assert.match(html,/\/#journey-copy\/public-token/);assert.doesNotMatch(html,/PRIVATE_SOURCE|javascript:/);assert.doesNotMatch(publicationMarkup({...view,copy:{available:false}},{token:'public-token'}),/data-copy-entry/);assert.doesNotMatch(publicationMarkup({...view,scope:'members'},{token:'public-token'}),/data-copy-entry/);
});

test('plan form reads ordinary controls, preserves sparse service references and derives paired-date duration',()=>{
 assert.equal(typeof copy.readPlanForm,'function');const plan=copy.copyPlanDefaults(example()),values={title:'我的新计划',destination:'云南',start_date:'2027-02-01',end_date:'2027-02-18',duration_days:'3',timezone:'Asia/Shanghai',budget:'0',adults:'2',children:'0',seniors:'0',interests:'步行、建筑',pace:'slow',stop_title_first:'河边',stop_day_first:'18',stop_note_first:'晚些出发',place_name_first:'河边',place_region_first:'云南',place_country_first:'中国'};
 const result=copy.readPlanForm({elements:{namedItem:name=>({value:values[name]??''})}},plan);assert.equal(result.duration_days,18);assert.equal(result.budget_cents,0);assert.equal(result.stops[0].day,18);assert.deepEqual(result.stops[0].service_refs,plan.stops[0].service_refs);assert.deepEqual(result.interests,['步行','建筑']);
});

test('plan paper separates future arrangements from experience and never fabricates empty days',()=>{
 assert.equal(typeof copy.planPaperMarkup,'function');const plan=copy.copyPlanDefaults(example());plan.duration_days=1000;plan.stops[0].day=1000;plan.budget_cents=null;const html=copy.planPaperMarkup(plan,{services:[]});assert.match(html,/1000/);assert.match(html,/计划草稿/);assert.match(html,/预算待定/);assert.match(html,/日期待定/);assert.equal((html.match(/data-plan-stop=/g)||[]).length,1);assert.doesNotMatch(html,/PRIVATE_|已履约|已走过/);
});

test('pure plan publication first previews the public title and authorizes only the separately previewed selection',async()=>{
 assert.equal(typeof copy.createPlanClient,'function');const calls=[];let owner='me';const client=copy.createPlanClient({getOwner:()=>owner,api:async(path,method,body,key)=>{calls.push({path,method,body,key});return {item:{id:'share',version:2},preview_hash:'hash'};}});await client.createShare('journey',{title:'公开标题',scope:'link'});await client.previewShare('share',2);await client.publishShare({item:{id:'share',version:2},preview_hash:'hash'});await client.previewTemplate('share',4,{include:['destination'],stop_keys:['first']});await client.allowTemplate('share',{item:{id:'template',version:3},preview_hash:'plan-hash'});
 assert.deepEqual(calls.map(value=>value.path),['/journeys/journey/plan/shares','/journey-shares/share/preview','/journey-shares/share/publish','/journey-shares/share/copy-template/preview','/journey-shares/share/copy-template/allow']);assert.deepEqual(calls[4].body,{template_id:'template',version:3,preview_hash:'plan-hash',confirm_public_plan:true});assert.doesNotMatch(JSON.stringify(calls),/moment|media|order/);
 const pending=client.read('/journeys/journey/plan');owner='other';await assert.rejects(()=>pending,/账号/);
});

test('client plan validation keeps unknown budget distinct and enforces real server capacity limits',()=>{
 const plan=copy.copyPlanDefaults(example());for(const change of [{budget_cents:1000000001},{party:{adults:0,children:0,seniors:0}},{party:{adults:100,children:1,seniors:0}},{interests:Array(21).fill('步行')},{timezone:'made/up'}])assert.throws(()=>copy.normalizePlanDraft({...plan,...change}));const bad=structuredClone(plan);bad.stops[0].service_refs.push({...bad.stops[0].service_refs[0]});assert.throws(()=>copy.normalizePlanDraft(bad),/重复/);
});

test('an anonymous Copy route is readable without customer identity and a withdrawn template never reuses its old title',async()=>{
 const context={state:{me:null},api:async()=>({view:{plan:copy.copyPlanDefaults(example()),services:[],template_version:1}})};copy.initJourneyCopy(context);const html=await copy.journeyCopyPage('journey-copy',['journey-copy','valid-public-token']);assert.match(html,/下一程/);assert.match(html,/jx-copy-login/);assert.doesNotMatch(html,/jx-copy-confirm/);context.api=async()=>{throw Object.assign(new Error('secret old title'),{status:404});};const absent=await copy.journeyCopyPage('journey-copy',['journey-copy','valid-public-token']);assert.match(absent,/暂时不可用/);assert.doesNotMatch(absent,/secret old title|下一程|valid-public-token/);
});

test('a pure authorized plan publication does not call its useful plan an empty or missing story',async()=>{
 const {publicationMarkup}=await import('../web/journey-published-view.js');const html=publicationMarkup({title:'公开计划',scope:'link',items:[],copy:{available:true}},{token:'token'});assert.match(html,/data-copy-entry/);assert.doesNotMatch(html,/没有可继续展示的内容/);
});

test('an unfinished pure-plan share resumes title preview rather than entering the Moment selection editor',async()=>{
 const sharing=await import('../web/journey-sharing.js');sharing.initJourneySharing({state:{me:{customer:{id:'me'}}},api:async path=>path.startsWith('/journey-shares?')?{items:[{id:'draft',source_mode:'journey',status:'draft',selection:[],scope:'link',title:'计划草稿'}]}:{items:[]}});const html=await sharing.sharingPage('journey-shares');assert.match(html,/jx-plan-share-resume/);assert.doesNotMatch(html,/data-action="jx-share-edit"/);
});

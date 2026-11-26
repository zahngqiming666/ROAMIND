import test from 'node:test';
import assert from 'node:assert/strict';
import {initServices,servicePage} from '../web/services-ui.js';
const esc=s=>String(s??'').replaceAll('"','&quot;');
function setup(intent){global.sessionStorage={getItem:()=>JSON.stringify(intent)};initServices({state:{me:{customer:{id:'owner-a'}},config:{home:{destinations:['大理','丽江']}}},esc,icon:()=>'',btn:()=>'',api:async(path)=>path==='/me/trip-contexts'?{items:[]}:{item:{title:'真实住宿服务',destination:'丽江',service_type:'stay',reference:{id:'sku1'}}}})}
test('service handoff rejects other-account draft before filling form',async()=>{setup({_owner:'owner-b',description:'OTHER PRIVATE',destination:'大理',people:7});const html=await servicePage('service-request',['service-request','single']);assert.ok(!html.includes('OTHER PRIVATE'));assert.ok(!html.includes('value="7"'))});
test('service handoff validates selected actual SKU and preserves known user context',async()=>{setup({_owner:'owner-a',description:'来自对话',destination:'大理',people:2,service_date:'2026-12-01',preferred_sku_id:'sku1',service_type:'experience'});const html=await servicePage('service-request',['service-request','single']);assert.match(html,/name="service_type" value="stay"/);assert.match(html,/name="people"[^>]*value="2"/);assert.match(html,/href="#assistant"/);assert.ok(html.includes('来自对话'))});
test('service handoff rejects legacy draft with no known account owner',async()=>{setup({description:'UNOWNED PRIVATE'});const html=await servicePage('service-request',['service-request','single']);assert.ok(!html.includes('UNOWNED PRIVATE'))});

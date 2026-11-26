import test from 'node:test';
import assert from 'node:assert/strict';
const {planConsultationDraft}=await import('../web/journey-plan-consultation.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
test('plan consultation explicitly maps editable basics while discarding private or unrelated plan data',()=>{
 const plan={destination:'里斯本',start_date:null,end_date:null,budget_cents:0,party:{adults:2,children:1,seniors:1},interests:['建筑','食物'],pace:'slow',title:'PRIVATE_TITLE',stops:[{note:'PRIVATE_NOTE',place:{name:'PRIVATE_PLACE'},service_refs:[{kind:'sku',id:'PRIVATE_ID'}]}],emotion:'PRIVATE_EMOTION'},before=structuredClone(plan),result=planConsultationDraft(plan);
 assert.equal(result.draft.destination,'里斯本');assert.equal(result.draft.adults,3);assert.equal(result.draft.children,1);assert.equal(result.exactBudgetCents,0);assert.equal(result.draft.start_date,'');assert.match(result.draft.notes,/老人1/);assert.ok(!JSON.stringify(result).includes('PRIVATE_'));assert.deepEqual(plan,before);
});
test('plan consultation keeps unknown budget distinct from zero and preserves explicitly chosen dates',()=>{
 const result=planConsultationDraft({destination:'大理',start_date:'2027-01-01',end_date:'2027-01-18',budget_cents:null,party:{adults:1,children:0,seniors:0},interests:[],pace:'balanced'});assert.equal(result.exactBudgetCents,null);assert.equal(result.draft.budget_range,'未确定');assert.equal(result.draft.end_date,'2027-01-18');assert.equal(result.draft.notes,'计划节奏：均衡安排。');
});

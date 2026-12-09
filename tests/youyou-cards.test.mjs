import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const runtime={module:{exports:{}}};vm.runInNewContext(readFileSync(new URL('../android/client/youyou-cards.js',import.meta.url),'utf8'),runtime);
const {review}=runtime.module.exports,plain=v=>JSON.parse(JSON.stringify(v));
const base=(type,payload)=>({draft_type:type,payload,summary_title:'本机计算的变更标题',diff_preview:['本机计算的变更范围。']});

test('plan review preserves every day, unscheduled entry, date, note and link meaning',()=>{
 const record=base('itinerary_patch',{operation:'update',plan:{title:'慢游',startDate:'2026-12-31',destinations:['昆明'],itinerary:{days:[{id:'d1',title:'第一天'},{id:'d2',title:'第二天'}],entries:[{id:'e2',dayId:'d2',kind:'route',leg:'return',title:'返程',time:'18:00',place:'车站',note:'返程完整说明'},{id:'e1',dayId:'d1',kind:'service',leg:'',title:'讲解',time:'10:00',place:'博物馆',note:'服务完整说明'},{id:'e3',dayId:'',kind:'activity',title:'散步',time:'',place:'湖边',note:''}]}}});
 const result=plain(review(record));assert.equal(result.title,record.summary_title);assert.deepEqual(result.diff,record.diff_preview);assert.equal(result.acceptText,'确认更新行程');assert.equal(result.sections[1].title,'第 1 天 · 第一天');assert.equal(result.sections[2].meta[0],'2027-01-01');assert.equal(result.sections[1].items[0].paragraphs[0],'服务完整说明');assert.ok(result.sections[1].items[0].meta.includes('关联服务'));assert.ok(result.sections[2].items[0].meta.includes('返程'));assert.equal(result.sections[3].title,'待安排日期');assert.equal(result.sections[3].items[0].title,'散步');
});
test('journal review keeps normalized entries in full and makes page replacement explicit',()=>{
 const body='手账完整正文。'.repeat(1000),record=base('journal_entry',{operation:'replace_page',entries:[{title:'原页的新内容',text:body,place:'大理',date:'2026-12-09',moment_ids:['m1']}]});
 const result=review(record);assert.equal(result.acceptText,'确认替换这一页');assert.equal(result.sections[0].paragraphs[0],body);assert.ok(result.sections[0].meta.includes('引用 1 条授权片刻'));assert.throws(()=>review(base('journal_entry',{operation:'append',entry:record.payload.entries[0]})),/预览不完整/);
});
test('pre and post summaries expose all items plus complete tips or quote',()=>{
 const pre=review(base('pre_trip_summary',{summary:{title:'出发准备',items:['第一项','第二项'],tips:['完整准备提示一','完整准备提示二','完整准备提示三']}})),post=review(base('post_trip_summary',{summary:{title:'这趟旅行',items:['完整回顾'],quote:'愿那些温柔的片刻一直在。'}}));
 assert.deepEqual(plain(pre.sections[0].bullets),['第一项','第二项']);assert.deepEqual(plain(pre.sections[1].bullets),['完整准备提示一','完整准备提示二','完整准备提示三']);assert.equal(post.sections[1].paragraphs[0],'愿那些温柔的片刻一直在。');
});
test('deletion uses an explicit destructive label and the adapter-computed scope',()=>{
 const record=base('itinerary_patch',{operation:'delete',target_id:'book-a'});record.diff_preview=['将删除整本《我的行程》。','同时移除 3 天行程安排和 5 页关联手账。','原始片刻保留。'];const result=review(record);
 assert.equal(result.destructive,true);assert.equal(result.acceptText,'确认删除整本行程');assert.deepEqual(plain(result.sections[0].paragraphs),record.diff_preview);
});
test('invalid preview shape fails closed and hostile text remains inert plain text',()=>{
 const record=base('itinerary_patch',{operation:'create',plan:{title:'计划',startDate:'',destinations:[],itinerary:{days:[{id:'d1',title:''}],entries:[{id:'bad',dayId:'missing',kind:'activity',title:'遗漏',note:''}]}}});assert.throws(()=>review(record),/预览不完整/);
 const attack='<img src=x onerror=alert(1)>',result=review(base('journal_entry',{operation:'create',entries:[{title:attack,text:attack,place:'',date:'',moment_ids:[]}]}));assert.equal(result.sections[0].paragraphs[0],attack);assert.throws(()=>review(base('unknown',{operation:'write'})),/预览不完整/);
});

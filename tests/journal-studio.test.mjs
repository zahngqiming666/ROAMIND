import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const designSource=await readFile(new URL('../miniprogram/utils/journal-design.js',import.meta.url),'utf8');
const studioSource=await readFile(new URL('../mobile-review/journal-studio.js',import.meta.url),'utf8');
const recorderSource=await readFile(new URL('../mobile-review/recorder.js',import.meta.url),'utf8');
const context=vm.createContext({console,Intl});vm.runInContext(designSource,context);vm.runInContext(studioSource,context);
const design=context.JournalDesign,studio=context.JournalStudio;
const json=value=>JSON.parse(JSON.stringify(value));
function luminance(hex){const rgb=hex.match(/[a-f\d]{2}/gi).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]}
const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);

test('nine paper themes keep both body and secondary text readable',()=>{
 assert.equal(Object.keys(design.pageThemes).length,9);
 assert.equal(new Set(Object.values(design.pageThemes).map(t=>t.paper)).size,9);
 for(const [name,t] of Object.entries(design.pageThemes)){
  assert.ok(contrast(t.paper,t.ink)>=4.5,name+' body contrast');
  assert.ok(contrast(t.paper,t.muted)>=4.5,name+' secondary contrast');
  for(const color of ['#365c45','#9f463b','#425e80'])assert.ok(contrast(t.paper,studio.inkColor(color,t))>=4.5,name+' annotation contrast');
 }
});
test('nine templates use nine distinct decorations and retain all user materials and writing',()=>{
 assert.equal(Object.keys(design.layouts).length,9);assert.equal(Object.keys(design.widgets).length,9);
 assert.equal(new Set(Object.values(design.layouts).map(s=>s.decoration)).size,9);
 const page={title:'原文',text:'不能丢失的长段文字',notes:[{text:'批注',x:.2,y:.3}],materials:[{id:'own',src:'data:image/png;base64,AAA',x:.34,y:.45,rotation:17}],stickers:[{type:'heart',fields:{label:'自己写的字'},x:.1,y:.2},{type:'mark',designed:true,fields:{label:'旧模板'},x:.8,y:.8}],mediaPlacement:{x:.7,y:.4}};
 const before=JSON.stringify(page);
 for(const key of Object.keys(design.layouts)){const out=design.applyLayout(page,key,['大理']);assert.equal(out.text,page.text);assert.deepEqual(json(out.materials),page.materials);assert.deepEqual(json(out.notes),page.notes);assert.equal(out.stickers.length,2);assert.equal(out.stickers[0].fields.label,'自己写的字');assert.equal(out.stickers[1].type,design.layouts[key].decoration);assert.equal(out.studioVersion,2);assert.equal(JSON.stringify(page),before)}
});
test('rotated hit testing and transforms use page coordinates without drifting or changing source media',()=>{
 const page={layout:'post',momentId:'source',materials:[{id:'one',src:'source-bytes',x:.3,y:.4,scale:1,rotation:90}],stickers:[],notes:[]};
 const untouched=JSON.stringify(page);assert.equal(studio.target(page,'media'),null);assert.equal(JSON.stringify(page),untouched);
 const f=studio.materialFrame(page.materials[0],{naturalWidth:100,naturalHeight:50},0);f.key='material:one';
 assert.equal(studio.hit([f],f.x/384,f.y/480).key,'material:one');
 assert.equal(studio.hit([f],.99,.99),null);studio.move(page,'material:one',f,.12,.08);assert.ok(Math.abs(page.materials[0].x-.42)<1e-9);assert.ok(Math.abs(page.materials[0].y-.48)<1e-9);
 studio.transform(page,'material:one',{scale:1.7,rotation:-32});assert.equal(page.materials[0].scale,1.7);assert.equal(page.materials[0].rotation,-32);assert.equal(page.materials[0].src,'source-bytes');assert.equal(page.momentId,'source');
});
test('layout validation accepts the new vocabulary and rejects unknown generated shapes',()=>{
 const spec={theme:'town',opening:'flower',rhythm:['cute','atlas','film']};assert.deepEqual(json(design.validate(spec)),spec);
 assert.throws(()=>design.validate({...spec,rhythm:['untrusted-widget']}));assert.throws(()=>design.widget('__proto__'));
});
function recorder(){const values=new Map();let fail=false;const storage={getItem:k=>values.get(k)||null,setItem(k,v){if(fail)throw Error('quota');values.set(k,v)}};const c=vm.createContext({localStorage:storage,window:{dispatchEvent(){}},CustomEvent:class{constructor(name,options){this.type=name;this.detail=options.detail}},console});vm.runInContext(recorderSource,c);return {r:c.RoamindRecorder,values,fail:()=>{fail=true}}}
test('recorder preferences inherit each dimension across global, book and moment',()=>{
 const {r}=recorder();assert.equal(r.setPreference({scope:'global'},{style:'cassette',width:'wide'}),true);assert.equal(r.setPreference({scope:'book',bookId:'book'},{style:'reel',width:'narrow'}),true);assert.equal(r.setPreference({scope:'moment',momentId:'moment'},{style:'classic'}),true);
 assert.deepEqual(json(r.resolve({bookId:'book',momentId:'moment'})),{style:'classic',width:'narrow',source:'moment'});
 r.setPreference({scope:'moment',momentId:'moment'},{});assert.equal(r.resolve({bookId:'book',momentId:'moment'}).style,'reel');r.setPreference({scope:'book',bookId:'book'},{});assert.equal(r.resolve({bookId:'book',momentId:'moment'}).style,'cassette');assert.equal(r.resolve({bookId:'other',momentId:'other'}).width,'wide');
});
test('failed preference writes leave saved preferences intact and prototype keys are rejected',()=>{
 const {r,fail}=recorder();r.setPreference({scope:'global'},{style:'reel',width:'wide'});fail();assert.equal(r.setPreference({scope:'global'},{style:'cassette',width:'narrow'}),false);assert.equal(r.resolve().style,'reel');assert.equal(r.resolve().width,'wide');assert.equal(r.setPreference({scope:'book',bookId:'__proto__'},{style:'reel'}),false);
});

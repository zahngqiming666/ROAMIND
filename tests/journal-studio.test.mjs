import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const designSource=await readFile(new URL('../miniprogram/utils/journal-design.js',import.meta.url),'utf8');
const studioSource=await readFile(new URL('../mobile-review/journal-studio.js',import.meta.url),'utf8');
const recorderFaceSource=await readFile(new URL('../mobile-review/recorder-face.js',import.meta.url),'utf8');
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
test('every advertised layout has a unique name, valid materials and retains original writing and media',()=>{
 const entries=Object.entries(design.layouts),required=['cute','diary','polco','blossom','post','cafe','scene','magazine','verse','film','botanic','atlas','ledger','airmail','gallery'];
 for(const key of required)assert.ok(Object.hasOwn(design.layouts,key),'supported layout '+key);
 assert.equal(new Set(entries.map(([,s])=>s.name)).size,entries.length,'layout labels stay distinguishable');
 for(const [key,spec] of entries){
  assert.ok(spec.name.trim()&&spec.note.trim(),key+' has a usable label and description');
  assert.ok(Object.hasOwn(design.widgets,spec.decoration),key+' uses an existing decoration');
  assert.ok(Object.hasOwn(design.pageThemes,spec.theme),key+' uses an existing paper theme');
  assert.ok(Object.hasOwn(design.tapes,spec.tape),key+' uses an existing tape');
  assert.equal(design.widget(spec.decoration).type,spec.decoration);
  const f=studio.mediaFrame({layout:key});assert.ok([f.x,f.y,f.w,f.h,f.rotation].every(Number.isFinite)&&f.w>0&&f.h>0,key+' has a usable media frame');
 }
 const page={title:'原文',text:'不能丢失的长段文字',momentId:'original-photo',sourceMoment:{id:'original-photo',file:'original-bytes'},audioMomentId:'voice',audioSource:{id:'voice',file:'original-audio'},notes:[{text:'批注',x:.2,y:.3}],materials:[{id:'own',src:'data:image/png;base64,AAA',x:.34,y:.45,rotation:17}],stickers:[{type:'heart',fields:{label:'自己写的字'},x:.1,y:.2},{type:'mark',designed:true,fields:{label:'旧模板'},x:.8,y:.8}],mediaPlacement:{x:.7,y:.4}};
 const before=JSON.stringify(page);
 for(const key of Object.keys(design.layouts)){const out=design.applyLayout(page,key,['大理']);assert.equal(out.layout,key);assert.equal(out.title,page.title);assert.equal(out.text,page.text);assert.equal(out.momentId,page.momentId);assert.equal(out.audioMomentId,page.audioMomentId);assert.deepEqual(json(out.sourceMoment),page.sourceMoment);assert.deepEqual(json(out.audioSource),page.audioSource);assert.deepEqual(json(out.materials),page.materials);assert.deepEqual(json(out.notes),page.notes);assert.equal(out.stickers.length,2);assert.equal(out.stickers[0].fields.label,'自己写的字');assert.equal(out.stickers[1].type,design.layouts[key].decoration);assert.equal(out.studioVersion,2);assert.equal(JSON.stringify(page),before)}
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
function recorder(){const values=new Map(),events=[];let fail=false;const storage={getItem:k=>values.get(k)||null,setItem(k,v){if(fail)throw Error('quota');values.set(k,v)}};const c=vm.createContext({localStorage:storage,window:{dispatchEvent(e){events.push(e)}},CustomEvent:class{constructor(name,options){this.type=name;this.detail=options.detail}},console});vm.runInContext(recorderFaceSource,c);vm.runInContext(recorderSource,c);return {r:c.RoamindRecorder,face:c.RoamindRecorderFace,values,events,fail:()=>{fail=true}}}
test('recorder preferences inherit each dimension across global, book and moment',()=>{
 const {r}=recorder();assert.equal(r.setPreference({scope:'global'},{style:'classic',width:'wide'}),true);assert.equal(r.setPreference({scope:'book',bookId:'book'},{style:'deck',width:'narrow'}),true);assert.equal(r.setPreference({scope:'moment',momentId:'moment'},{style:'classic'}),true);
 assert.deepEqual(json(r.resolve({bookId:'book',momentId:'moment'})),{style:'classic',width:'narrow',source:'moment'});
 r.setPreference({scope:'moment',momentId:'moment'},{});assert.deepEqual(json(r.resolve({bookId:'book',momentId:'moment'})),{style:'deck',width:'narrow',source:'book'});r.setPreference({scope:'book',bookId:'book'},{});assert.deepEqual(json(r.resolve({bookId:'book',momentId:'moment'})),{style:'classic',width:'wide',source:'global'});assert.equal(r.resolve({bookId:'other',momentId:'other'}).width,'wide');
});
test('failed preference writes leave saved preferences intact and prototype keys are rejected',()=>{
 const {r,fail,events}=recorder();assert.equal(r.setPreference({scope:'global'},{style:'classic',width:'wide'}),true);assert.equal(events.length,1);fail();assert.equal(r.setPreference({scope:'global'},{style:'deck',width:'narrow'}),false);assert.equal(r.resolve().style,'classic');assert.equal(r.resolve().width,'wide');assert.equal(events.length,1,'a failed save does not announce a preference change');
 const clean=recorder();for(const id of ['__proto__','constructor','prototype']){assert.equal(clean.r.setPreference({scope:'book',bookId:id},{style:'deck'}),false);assert.equal(clean.r.setPreference({scope:'moment',momentId:id},{style:'deck'}),false)}assert.equal(clean.values.size,0);
});
test('recorder legacy styles migrate to a supported face and inline controls retain accessible progress',()=>{
 const {r,face,values}=recorder();
 for(const style of Object.keys(face.styles)){assert.equal(r.setPreference({scope:'global'},{style}),true);assert.equal(r.resolve().style,style)}
 values.set(r.key,JSON.stringify({version:1,global:{style:'cassette',width:'wide'},books:{book:{style:'reel'}},moments:{}}));assert.deepEqual(json(r.resolve({bookId:'book'})),{style:'deck',width:'wide',source:'book'});
 const html=r.markup({id:'voice',title:'原声 <湖边>',body:'完整原话',duration:'0:09'},{inline:true,showMemo:false});
 assert.match(html,/data-recorder-inline="true"/);assert.match(html,/data-recorder-play/);assert.match(html,/data-rec-seek/);assert.match(html,/aria-label="播放录音：原声 &lt;湖边&gt;"/);assert.doesNotMatch(html,/<p class="rec-memo">/);
});

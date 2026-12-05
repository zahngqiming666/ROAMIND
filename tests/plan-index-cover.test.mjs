import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code=fs.readFileSync(new URL('../mobile-review/plan-index.js',import.meta.url),'utf8');
function fixture(moments,preferences={}){
 const window={},context={window,store:{moments},mediaArt:{scene:'/art/scene.webp',other:'/art/other.webp'},localStorage:{getItem:()=>JSON.stringify(preferences)}};
 vm.runInNewContext(code,context);return window.PlanIndex;
}
const book={id:'journey',trip:'journey',pages:[]};
test('audio-first and text moments contribute attached photos and video posters',()=>{
 for(const kind of ['photo','image','video','live'])for(const type of ['audio','text']){
  const api=fixture([{id:'m',bookId:book.id,type,attachments:[{kind:'audio',file:'sound'}, {kind,file:'visual',poster:'data:image/png;base64,POSTER'}]}]);
  assert.equal(api.cover(book),'data:image/png;base64,POSTER');
 }
});
test('cover preferences keep legacy moment IDs and select individual attachments',()=>{
 const moments=[{id:'primary',bookId:book.id,type:'photo',cover:'scene'},{id:'with-attachments',bookId:book.id,type:'audio',attachments:[{kind:'photo',file:'one',cover:'scene'},{kind:'photo',file:'two',cover:'other'}]}];
 assert.equal(fixture(moments,{journey:'primary'}).cover(book),'/art/scene.webp');
 assert.equal(fixture(moments,{journey:'with-attachments::two'}).cover(book),'/art/other.webp');
});
test('unrelated journey attachments are excluded and removed choices fall back',()=>{
 const moments=[{id:'foreign',bookId:'elsewhere',type:'audio',attachments:[{kind:'photo',cover:'other'}]},{id:'mine',bookId:book.id,type:'photo',cover:'scene'}];
 assert.equal(fixture(moments,{journey:'foreign::attachment-0'}).cover(book),'/art/scene.webp');
 assert.equal(fixture([{id:'foreign',bookId:'elsewhere',type:'photo',cover:'other'}]).cover(book),'');
});
test('an included handbook page may supply its source attachment without moving it',()=>{
 const source={id:'on-page',trip:'elsewhere',type:'audio',attachments:[{kind:'photo',cover:'other'}]},original=JSON.stringify(source);
 assert.equal(fixture([source]).cover({...book,pages:[{momentId:'on-page'}]}),'/art/other.webp');assert.equal(JSON.stringify(source),original);
});

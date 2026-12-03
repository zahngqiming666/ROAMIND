import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {paperAge} from '../web/journey-paper.js';
import {loadNativePage} from './native-loader.mjs';

function nativePaper(){
 const compiled={exports:{}};
 runInNewContext(readFileSync(new URL('../miniprogram/utils/journey-paper.js',import.meta.url),'utf8'),{module:compiled});
 const presentation={exports:{}};
 runInNewContext(readFileSync(new URL('../miniprogram/utils/journey-paper-view.js',import.meta.url),'utf8'),{module:presentation,require:()=>compiled.exports});
 return {...compiled.exports,...presentation.exports};
}
const now='2026-11-05T00:00:00Z';
test('published paper wear uses only the date already authorized in the public view',()=>{
 const n=nativePaper(),source={view:{items:[{key:'known',time:{local_date:'2000-01-01'},text:'允许分享的文字'},{key:'hidden',text:'隐藏日期的文字'}]}};
 const view=n.projectPaperData(source,{},now);assert.equal(view.view.items[0].paper.level,4);assert.equal(view.view.items[1].paper.source,'unknown');assert.equal('paper' in source.view.items[0],false);
});
test('native paper dates stay identical to the shared presentation source',()=>{
 const n=nativePaper();
 for(const item of [{local_date:'2000-04-13'},{local_date:'2020'},{recorded_at:'2012-03-02T11:00:00Z'},{start_date:'1998-01-01',created_at:'2026-11-01T00:00:00Z'},{}]){
  assert.deepEqual(JSON.parse(JSON.stringify(n.paperAge(item,now))),paperAge(item,now));
 }
});
test('native wall, detail and canvas receive the same wear without mutating records or media geometry',()=>{
 const n=nativePaper(),record={id:'old',local_date:'2000-02-03',text:'完整原文',media_preview:{kind:'image',path:'private',width:300,height:900}},fresh={id:'new',local_date:'2026-11-04'},snapshot=JSON.stringify(record);
 const patch={moments:[record,fresh],selectedMoment:record,canvasItems:[{id:'old',x:4,y:8,width:168,height:504,media_preview:record.media_preview}]};
 const view=n.projectPaperData(patch,{},now);
 assert.equal(view.moments[0].paper.level,4);assert.equal(view.moments[1].paper.level,0);
 assert.equal(view.selectedMoment.paper.level,view.moments[0].paper.level);
 assert.equal(view.canvasItems[0].paper.level,view.moments[0].paper.level);
 assert.equal(view.canvasItems[0].height,504);assert.equal(view.canvasItems[0].media_preview.path,'private');
 assert.equal(JSON.stringify(record),snapshot);assert.equal('paper'in record,false);
 const late=n.projectPaperData({canvasItems:[{id:'old',height:504}]},{moments:view.moments},now);
 assert.equal(late.canvasItems[0].paper.level,4);
 assert.equal(n.projectPaperData({accountId:'new-owner',canvasItems:[{id:'old'}]},{accountId:'old-owner',moments:view.moments},now).canvasItems[0].paper.source,'unknown');
 assert.equal(n.projectPaperData({moments:[],selectedMoment:null,canvasItems:[]},view,now).selectedMoment,null);
});
test('paper page adapter keeps setData callbacks and lifecycle ownership intact',()=>{
 const n=nativePaper();let loads=0,callbacks=0;
 const base={data:{moments:[]},onLoad(options){loads++;this.setData({moments:[{id:'a',local_date:'2000-01-01'}]},()=>callbacks++);return options.result;}};
 const page=n.withPaperPresentation(base);page.data={...page.data};page.setData=function(patch,callback){Object.assign(this.data,patch);callback?.();};
 assert.equal(page.onLoad({result:'loaded'}),'loaded');assert.equal(loads,1);assert.equal(callbacks,1);assert.equal(page.data.moments[0].paper.level,4);
 const first=page.setData;page.onLoad({});assert.equal(page.setData,first);assert.equal(loads,2);assert.equal(callbacks,2);
 const unrelated={busy:true,'form.local_date':'2000-01-01'};assert.equal(n.projectPaperData(unrelated,{},now),unrelated);
});
test('main archive pages retain gallery geometry and calculate actual paper age',()=>{
 for(const name of ['journey','journeys','journey-record']){
  const page=loadNativePage(`pages/${name}/${name}`);page.data=JSON.parse(JSON.stringify(page.data));
  page.setData=function(patch){Object.assign(this.data,patch);};
  page.load=function(){this.setData({moments:[{id:'a',local_date:'2000-01-01'}],selectedMoment:{id:'a',local_date:'2000-01-01'}});};
  page.onLoad(name==='journeys'?{journey_id:'j1'}:{});
  assert.equal(page.data.moments[0].gallery_ratio,115,name);assert.equal(page.data.selectedMoment.paper.level,4,name);
 }
});

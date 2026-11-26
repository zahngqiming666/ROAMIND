import test from 'node:test';
import assert from 'node:assert/strict';
import {createAppearanceController} from '../web/app-appearance.js';

function fixture(saved=null,dark=false,blocked=false){
 const root={dataset:{}},events={},media={matches:dark,addEventListener(name,fn){events.media=fn;},removeEventListener(){delete events.media;}},meta={setAttribute(name,value){this[name]=value;}};
 const storage={getItem(){if(blocked)throw Error('blocked');return saved;},setItem(key,value){if(blocked)throw Error('blocked');saved=value;}};
 const target={addEventListener(name,fn){events[name]=fn;},removeEventListener(name){delete events[name];}};
 const controller=createAppearanceController({root,storage,media,eventTarget:target,document:{querySelectorAll:()=>[],querySelector:()=>meta}});
 return {root,controller,events,media,meta,saved:()=>saved};
}
test('appearance defaults to live system mode, never the removed roamind override',()=>{
 const f=fixture('roamind',true);f.controller.start();
 assert.equal(f.controller.preference,'system');assert.equal(f.root.dataset.appearance,'dark');
 f.media.matches=false;f.events.media();assert.equal(f.root.dataset.appearance,'light');
});
test('manual appearance survives system changes; system selection resumes them',()=>{
 const f=fixture(null,true);f.controller.start();f.controller.setPreference('light');
 assert.equal(f.saved(),'light');f.events.media();assert.equal(f.root.dataset.appearance,'light');
 f.controller.setPreference('system');assert.equal(f.root.dataset.appearance,'dark');assert.equal(f.meta.content,'#080808');
 assert.throws(()=>f.controller.setPreference('unknown'),/appearance/i);
});
test('blocked storage does not prevent switching or applying the system choice',()=>{
 const f=fixture(null,false,true);f.controller.start();
 assert.equal(f.controller.setPreference('dark'),false);assert.equal(f.root.dataset.appearance,'dark');
 assert.equal(f.controller.preference,'dark');
});
test('cross-tab preference changes and removals update the active page; dispose releases listeners',()=>{
 const f=fixture('light',true);f.controller.start();
 f.events.storage({key:'yx-appearance',newValue:'dark'});assert.equal(f.root.dataset.appearance,'dark');
 f.events.storage({key:'yx-appearance',newValue:null});assert.equal(f.controller.preference,'system');
 f.media.matches=false;f.events.media();assert.equal(f.root.dataset.appearance,'light');
 f.controller.dispose();assert.deepEqual(f.events,{});
});

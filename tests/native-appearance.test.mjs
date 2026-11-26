import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function fixture({stored,theme='light',noTheme=false,blocked=false}={}){
 const listeners=new Set(),writes=[],chrome=[];let persisted=stored,system=theme;
 const wx={getStorageSync(){if(blocked)throw Error('storage');return persisted},setStorageSync(k,v){if(blocked)throw Error('storage');persisted=v;writes.push([k,v])},getAppBaseInfo:()=>noTheme?{}:{theme:system},onThemeChange:fn=>listeners.add(fn),offThemeChange:fn=>listeners.delete(fn),setNavigationBarColor:o=>chrome.push(o),setBackgroundColor:o=>chrome.push(o)};
 const nativeModule={exports:{}};vm.runInNewContext(fs.readFileSync(new URL('../miniprogram/utils/appearance.js',import.meta.url),'utf8'),{module:nativeModule,wx,Page:()=>{}});
 const controller=nativeModule.exports.createAppearanceController(wx);
 return {api:nativeModule.exports,controller,wx,writes,chrome,listeners,persisted:()=>persisted,system(value){system=value;for(const listener of listeners)listener({theme:value})}};
}
test('native defaults to system, follows live changes and rejects invalid saved modes',()=>{
 const f=fixture({stored:'roamind',theme:'dark'});f.controller.start();assert.equal(f.controller.snapshot().appearancePreference,'system');assert.equal(f.controller.snapshot().appearance,'dark');
 f.system('light');assert.equal(f.controller.snapshot().appearance,'light');assert.equal(f.listeners.size,1);f.controller.start();assert.equal(f.listeners.size,1);
});
test('native manual choice persists, ignores system appearance and resumes latest OS on system',()=>{
 const f=fixture();f.controller.start();f.controller.setPreference('dark');assert.equal(f.persisted(),'dark');f.system('light');assert.equal(f.controller.snapshot().appearance,'dark');
 f.controller.setPreference('light');f.system('dark');assert.equal(f.controller.snapshot().appearance,'light');f.controller.setPreference('system');assert.equal(f.controller.snapshot().appearance,'dark');
 assert.throws(()=>f.controller.setPreference('invalid'),/appearance/i);
});
test('native no-theme and unavailable storage remain usable with readable fallback',()=>{
 const f=fixture({noTheme:true,blocked:true});f.controller.start();assert.equal(f.controller.snapshot().appearance,'light');assert.equal(f.controller.setPreference('dark'),false);assert.equal(f.controller.snapshot().appearance,'dark');assert.match(f.controller.snapshot().appearanceStyle,/--ui-bg:#161917/);
});
test('native cold launch restores a manual device choice regardless of OS mode',()=>{
 const f=fixture({stored:'light',theme:'dark'});f.controller.start();assert.equal(f.controller.snapshot().appearancePreference,'light');assert.equal(f.controller.snapshot().appearance,'light');f.system('dark');assert.equal(f.controller.snapshot().appearance,'light');
});
test('native older base library without app info or theme events degrades safely',()=>{
 const f=fixture(),controller=f.api.createAppearanceController({getSystemInfoSync:()=>({theme:'dark'})});controller.start();assert.equal(controller.snapshot().appearance,'dark');assert.equal(controller.setPreference('light'),false);assert.equal(controller.snapshot().appearance,'light');controller.refresh();controller.dispose();
});
test('native lifecycle keeps existing methods, updates visible pages and releases subscriptions',()=>{
 const f=fixture(),calls=[],base={data:{form:{text:'private'}},onLoad(o){calls.push(o.id);return 7},onShow(){calls.push('show')},onHide(){calls.push('hide')},onUnload(){calls.push('unload')}};
 const page=f.api.withAppearance(base,f.controller);page.setData=function(p){Object.assign(this.data,p)};page.getTabBar=()=>({setData(){}});
 assert.equal(page.onLoad({id:'keep'}),7);page.onShow();f.system('dark');assert.equal(page.data.appearance,'dark');assert.equal(page.data.form.text,'private');
 page.onHide();f.system('light');assert.equal(page.data.appearance,'dark');page.onShow();assert.equal(page.data.appearance,'light');page.onUnload();f.controller.setPreference('dark');assert.equal(page.data.appearance,'light');assert.deepEqual(calls,['keep','show','hide','show','unload']);
 assert.equal(base.onLoad.toString().includes('appearance'),false);f.controller.dispose();assert.equal(f.listeners.size,0);
});
test('native chrome remains explicit in manual mode after OS theme events',()=>{
 const f=fixture();f.controller.start();f.controller.setPreference('dark');f.system('light');assert(f.chrome.some(x=>x.frontColor==='#ffffff'&&x.backgroundColor==='#161917'));assert.equal(f.chrome.at(-1).backgroundColor,'#161917');
});
test('all native routes register appearance and have inherited page tokens including includes',()=>{
 const root=new URL('../miniprogram/',import.meta.url),app=JSON.parse(fs.readFileSync(new URL('app.json',root)));assert.equal(app.darkmode,true);assert.equal(app.themeLocation,'theme.json');
 for(const route of [...app.pages,...(app.subPackages||[]).flatMap(group=>group.pages.map(page=>group.root+'/'+page))]){assert.match(fs.readFileSync(new URL(route+'.js',root),'utf8'),/require\(['"].*?appearance['"]\).*?registerPage|\{[^}]*registerPage[^}]*\}\s*=\s*require\(['"].*?appearance['"]\)/);let wxml=fs.readFileSync(new URL(route+'.wxml',root),'utf8');const include=wxml.match(/^\s*<include src="([^"]+)"\s*\/>\s*$/);if(include)wxml=fs.readFileSync(new URL(include[1],new URL(route+'.wxml',root)),'utf8');assert.match(wxml,/page-meta page-style="\{\{appearanceStyle\}\}"/,route)}
 const profile=fs.readFileSync(new URL('pages/profile/profile.wxml',root),'utf8');assert.match(profile,/data-appearance="system"/);assert.match(profile,/data-appearance="light"/);assert.match(profile,/data-appearance="dark"/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import {staticFile} from '../server/static-path.js';

test('framework build and standalone preview load the same authored styles in order',()=>{
 const html=readFileSync(new URL('../web/index.html',import.meta.url),'utf8'),css=readFileSync(new URL('../app/globals.css',import.meta.url),'utf8');
 assert.deepEqual([...html.matchAll(/href="\/([^"/]+\.css)"/g)].map(x=>x[1]),[...css.matchAll(/@import\s*['"]\.\.\/public\/([^'"]+\.css)['"]/g)].map(x=>x[1]));
});

test('every relative import required by the browser shell is served from authored web files',()=>{
 const root=path.resolve('.'),seen=new Set();
 function walk(file){if(seen.has(file))return;seen.add(file);const text=readFileSync(path.join(root,'web',file),'utf8');for(const match of text.matchAll(/(?:from\s*|import\s*)['"](\.\.?\/[^'"]+\.js)['"]/g)){const target=path.posix.normalize(path.posix.join(path.posix.dirname(file),match[1]));assert.equal(staticFile(root,'/'+target),path.join(root,'web',target),target);walk(target);}}
 walk('client.js');assert.ok(seen.has('capture-layout.js'));
});

test('slow cold-start refresh cannot pull a visitor back into capture after they change destination',async()=>{
 const source=readFileSync(new URL('../web/client.js',import.meta.url),'utf8'),fn=source.slice(source.indexOf('async function start(){'),source.indexOf('\ninitCompletion('));
 let release;const gate=new Promise(resolve=>{release=resolve}),actions=[];
 const location={hash:''},context={location,history:{replaceState(_a,_b,hash){location.hash=hash;}},state:{me:{customer:{id:'a'}}},installJourneyShell:async()=>({available:true}),refresh:()=>gate,journeyAction:async el=>actions.push(el.dataset.action)};
 vm.createContext(context);vm.runInContext(fn,context);const pending=context.start();location.hash='#services';release();await pending;assert.deepEqual(actions,[]);
 assert.equal(location.hash,'#services');location.hash='';await context.start();assert.equal(location.hash,'#moments');assert.deepEqual(actions,[]);
});

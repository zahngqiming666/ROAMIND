import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../miniprogram/',import.meta.url));
// Evaluate actual CommonJS page composition without invoking page lifecycle or wx networking.
export function loadNativePage(relative){const cache=new Map();let page;function load(filename){if(cache.has(filename))return cache.get(filename).exports;const record={exports:{}};cache.set(filename,record);const source=readFileSync(filename,'utf8'),script=new Script(source,{filename});script.runInNewContext({module:record,exports:record.exports,Page:value=>{page=value},require:specifier=>{const resolved=path.resolve(path.dirname(filename),specifier+'.js');if(resolved===path.join(root,'utils','api.js'))return {key:()=> 'STATIC-TEST-KEY',request:async()=>{throw Error('Static page composition must not issue requests')}};return load(resolved)},wx:{},getApp:()=>({globalData:{apiBase:'https://test.invalid'}})});return record.exports}load(path.join(root,relative+'.js'));if(!page)throw Error('No Page registration: '+relative);return page}


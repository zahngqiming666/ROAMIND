import {readFile,writeFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createPreviewFetch} from './tencent-preview-api.mjs';

const root=fileURLToPath(new URL('../',import.meta.url)),build=JSON.parse(await readFile(path.join(root,'work/tencent-upgrade/latest-build.json'),'utf8'));
const manifest=JSON.parse(await readFile(path.join(build.site,'release.json'),'utf8'));
let imports=0,assets=0;
for(const file of manifest.files){
 const bytes=await readFile(path.join(build.site,file.path));assert.equal(createHash('sha256').update(bytes).digest('hex'),file.sha256,file.path);
 assert.ok(!/(?:^|\/)(?:\.env|.*\.sqlite|work|server|__auth|cloud-admin)(?:\/|$)/.test(file.path),'private or system file in bundle');
 if(/\.(?:m?js|css|html)$/.test(file.path)){
  const text=bytes.toString('utf8');
  for(const match of text.matchAll(/(?:from\s*|import\s*\(|import\s*)['"](\.\.?\/[^'"]+)['"]/g)){imports++;assert.ok(existsSync(path.resolve(build.site,path.dirname(file.path),match[1])),'Missing module '+file.path+' -> '+match[1]);}
  for(const match of text.matchAll(/(?:href|src)="(\/releases\/[^"?#]+)(?:[?#][^"]*)?"/g)){assets++;assert.ok(existsSync(path.join(build.site,match[1].slice(build.prefix.length))),'Missing asset '+match[1]);}
 }
}
const data=JSON.parse(await readFile(path.join(build.site,'preview-data.json'),'utf8'));
const fetchPreview=createPreviewFetch({origin:'https://preview.test',...data,fetch:async()=>new Response('media')});
const api=async(route)=>{const response=await fetchPreview('/api/v1'+route);const body=await response.json();if(!response.ok)throw Error(route+': '+JSON.stringify(body));return body;};
const me=await api('/me'),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const C={api,esc,state:{me},icon:()=>'<svg></svg>',money:v=>'¥'+v/100,needLogin:()=>'<p>登录</p>',nav:()=>'',btn:()=>''};
const {serviceGateway,tourBrowse}=await import(pathToFileURL(path.join(build.site,'editorial-pages.js')));
const {renderProfileTravel}=await import(pathToFileURL(path.join(build.site,'profile-travel.js')));
const {initJourneyMedia}=await import(pathToFileURL(path.join(build.site,'journey-media.js')));initJourneyMedia({...C,who:()=>me.customer.id});
globalThis.location={hash:'#services'};assert.match(await serviceGateway(C),/游心服务/);
globalThis.location.hash='#tours';assert.match(await tourBrowse(C),/跟团/);
globalThis.location.hash='#profile';const profile=await renderProfileTravel(C);assert.match(profile,/我的旅行/);assert.match(profile,/avatar-frog.svg/);assert.match(profile,/pt-avatar-image/);
assert.equal((await api('/moments?limit=24')).items.length,5);
for(const route of Object.keys(data.media))assert.equal((await fetchPreview('/api/v1'+route)).status,200);
for(const route of ['/journey-capture-context','/journey-media/quota','/journeys?limit=100','/journey-memory/today?limit=30','/journey-memory/search?limit=30'])await api(route);
const html=await readFile(path.join(build.site,'index.html'),'utf8');assert.match(html,/data-youxin-preview="true"/);assert.ok(html.includes(build.prefix+'profile-travel.css'));assert.ok(html.includes(build.prefix+'preview-entry.js'));
const report={release:build.release,checks:{sha256_files:manifest.files.length,module_references:imports,entry_assets:assets,rendered_pages:['services','tours','profile'],moment_samples:5,media_samples:Object.keys(data.media).length,capture_and_memory_api:true},browser_visual_check:'not performed; CUA unavailable',mode:manifest.mode};
await writeFile(path.join(build.output,'verification.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));

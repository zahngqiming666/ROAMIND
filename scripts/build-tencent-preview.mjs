import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {prepareRemoteDemo} from './remote-access-demo.mjs';
import {canonicalRoute} from './tencent-preview-api.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const release='youxin-'+new Date().toISOString().replace(/[-:.]/g,'').slice(0,15)+'Z';
const prefix='/releases/'+release+'/',output=path.join(root,'work/tencent-upgrade',release),site=path.join(output,'site');
await mkdir(site,{recursive:true});
const fixtures={},media={},failures=[];
const demo=await prepareRemoteDemo(root,process.execPath);
async function snapshot(route,{required=false}={}){
 const response=await fetch(demo.base+'/api/v1'+route,{headers:{'X-Journey-Owner':demo.owner}}),body=await response.json();
 if(required&&!response.ok)throw Error('Required snapshot failed: '+route+' '+JSON.stringify(body));
 if(response.ok&&Array.isArray(body.items)&&body.next_cursor)throw Error('Snapshot must include the complete small demo collection: '+route);
 fixtures[canonicalRoute(route)]={status:response.status,body};if(!response.ok)failures.push({route,status:response.status});
 return body;
}
async function walk(directory,relative=''){
 const result=[];for(const entry of await readdir(path.join(directory,relative),{withFileTypes:true})){const name=path.posix.join(relative,entry.name);if(entry.isDirectory())result.push(...await walk(directory,name));else if(entry.isFile())result.push(name);}return result;
}
try{
 const routes=['/config','/me','/visual-config','/home-layout','/experiences','/catalog/search','/catalog/search?sort=recommended','/tours','/discoveries',...['trip-contexts','trip-requests','orders','trips','quotes','service-demands','service-bookings','notification-preferences','service-bundles','tour-bookings','tour-orders','notifications','tickets','rewards','reviews','discoveries','deletion'].map(p=>'/me/'+p),'/ai/conversations','/journey-profile','/journeys?limit=100','/moments?limit=100','/moments?location_pending=1&limit=100','/journey-treasures?limit=100','/journey-media?limit=100','/journey-media/quota','/journey-capture-context','/journey-memory/years','/journey-memory/settings','/journey-memories?limit=100','/journey-exports?limit=100','/journey-services/catalog?limit=100','/journey-service-favorites?limit=100','/journey-shares?limit=100','/journey-share-reports?limit=100','/journey-share-appeals?limit=100'];
 for(const kind of ['all','services','tours'])routes.push('/journey-orders?kind='+kind+'&limit=100');
 for(const kind of ['journey-invitations','journey-companions','journey-share-grants'])for(const direction of ['created','received'])routes.push('/'+kind+'?direction='+direction+'&limit=100');
 for(const route of routes)await snapshot(route,{required:['/config','/me','/journey-profile','/journeys?limit=100','/moments?limit=100','/journey-capture-context'].includes(route)});
 for(const line of ['all','diy','service','tour'])await snapshot('/journey-services/catalog?line='+line+'&limit=50',{required:true});
 await snapshot('/journey-services/catalog?limit=50',{required:true});
 await snapshot('/journey-services/mine?limit=50');
 await snapshot('/journey-invitations?direction=sent&limit=50');
 await snapshot('/journey-memory/today?limit=30',{required:true});
 await snapshot('/journey-memory/search?limit=30',{required:true});
 fixtures['/config'].body.local_dev=false;
 const journeys=fixtures['/journeys'].body.items,moments=fixtures['/moments'].body.items;
 for(const item of journeys)for(const tail of ['','/moments?limit=100','/services?limit=100','/plan','/companions?limit=100'])await snapshot('/journeys/'+item.id+tail);
 for(const item of moments){await snapshot('/moments/'+item.id);await snapshot('/moments/'+item.id+'/services?limit=100');if(item.local_date)await snapshot('/moments?day='+item.local_date+'&limit=100');}
 for(const year of new Set(moments.map(m=>(m.local_date||'').slice(0,4)).filter(Boolean)))await snapshot('/journey-memory/years/'+year);
 for(const item of fixtures['/experiences']?.body.items||[])await snapshot('/experiences/'+item.id);
 for(const item of fixtures['/tours']?.body.items||[])await snapshot('/tours/'+item.id);
 for(const item of fixtures['/journey-media']?.body.items||[]){
  await snapshot('/journey-media/'+item.id,{required:true});
  const route='/journey-media/'+item.id+'/content',response=await fetch(demo.base+'/api/v1'+route,{headers:{'X-Journey-Owner':demo.owner}});if(!response.ok)throw Error('Demo media export failed');
  const filename='sample-media/'+item.id+'.jpg';await mkdir(path.join(site,'sample-media'),{recursive:true});await writeFile(path.join(site,filename),new Uint8Array(await response.arrayBuffer()));media[route]=prefix+filename;
 }
 const publicFiles=(await walk(path.join(root,'public'))).filter(name=>!name.startsWith('offline/')&&!['journey-sw.js','journey-shell-manifest.js'].includes(name));
 const webFiles=(await walk(path.join(root,'web'))).filter(name=>name.endsWith('.js'));
 const publicNames=new Set(publicFiles),publicDirectories=new Set(publicFiles.filter(n=>n.includes('/')).map(n=>n.split('/')[0]));
 const rebase=text=>text.replace(/(["'`(=])\/(?!\/)([a-zA-Z0-9_.\/-]+)/g,(match,before,name)=>publicNames.has(name)||publicDirectories.has(name.split('/')[0])?before+prefix+name:match);
 for(const [directory,names] of [['public',publicFiles],['web',webFiles]])for(const name of names){let bytes=await readFile(path.join(root,directory,name));if(/\.(?:js|css|svg|html|json|webmanifest)$/.test(name))bytes=Buffer.from(rebase(bytes.toString('utf8')));await mkdir(path.dirname(path.join(site,name)),{recursive:true});await writeFile(path.join(site,name),bytes);}
 await writeFile(path.join(site,'preview-api.mjs'),await readFile(path.join(root,'scripts/tencent-preview-api.mjs')));
 await writeFile(path.join(site,'preview-data.json'),rebase(JSON.stringify({fixtures,media})));
 await writeFile(path.join(site,'preview-entry.js'),`import {createPreviewFetch} from './preview-api.mjs';
const originalFetch=window.fetch.bind(window);
const response=await originalFetch(new URL('./preview-data.json',import.meta.url));if(!response.ok)throw Error('演示数据载入失败');
const {fixtures,media}=await response.json();window.fetch=createPreviewFetch({origin:location.origin,fixtures,media,fetch:originalFetch});
// Service workers from a different release must never supply a stale shell here.
if(navigator.serviceWorker){const registrations=await navigator.serviceWorker.getRegistrations();for(const registration of registrations){const script=registration.active?.scriptURL||registration.waiting?.scriptURL||registration.installing?.scriptURL;if(script&&new URL(script).origin===location.origin&&new URL(script).pathname==='/journey-sw.js')await registration.unregister();}}
const notice=document.createElement('div');notice.className='tencent-preview-notice';notice.setAttribute('role','status');notice.innerHTML='<span>新版界面演示 · 示例数据 · 暂不保存记录或订单</span><button type="button" aria-label="关闭演示提示">×</button>';document.body.append(notice);notice.querySelector('button').addEventListener('click',()=>notice.remove());
await import('./client.js');
`);
 await writeFile(path.join(site,'preview-notice.css'),'.tencent-preview-notice{position:fixed;z-index:10000;top:env(safe-area-inset-top,0px);left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 16px);display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:0 0 14px 14px;background:#26392f;color:#fff;font:11px/1.4 system-ui;box-shadow:0 2px 12px #0002}.tencent-preview-notice button{border:0;background:transparent;color:inherit;font:20px/1 system-ui;padding:0 4px;cursor:pointer}');
 let html=rebase(await readFile(path.join(root,'web/index.html'),'utf8')).replace('<html lang="zh-CN">','<html lang="zh-CN" data-youxin-preview="true">').replace('src="/client.js"','src="'+prefix+'preview-entry.js"').replace('</head>','<meta name="youxin-release" content="'+release+'"><link rel="stylesheet" href="'+prefix+'preview-notice.css"></head>');
 await writeFile(path.join(site,'index.html'),html);
 await mkdir(path.join(output,'entry'),{recursive:true});await writeFile(path.join(output,'entry/index.html'),html);
 const files=[];for(const name of await walk(site)){const bytes=await readFile(path.join(site,name));files.push({path:name,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
 const manifest={release,prefix,mode:'read-only-demo',built_at:new Date().toISOString(),source:'current workspace; public assets and freshly seeded synthetic data only',snapshots:Object.keys(fixtures).length,sample_moments:moments.length,files};
 await writeFile(path.join(site,'release.json'),JSON.stringify(manifest,null,2));
 await writeFile(path.join(output,'build-report.json'),JSON.stringify({release,output,files:files.length,bytes:files.reduce((n,f)=>n+f.size,0),snapshots:manifest.snapshots,unsupported:failures},null,2));
 await writeFile(path.join(root,'work/tencent-upgrade/latest-build.json'),JSON.stringify({release,output,site,prefix},null,2));
 console.log(JSON.stringify({release,output,files:files.length,snapshots:manifest.snapshots,unsupported:failures}));
}finally{demo.child.kill();}

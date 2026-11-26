import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../',import.meta.url));
function imageFiles(){
 const docker=fs.readFileSync(path.join(root,'Dockerfile'),'utf8'),files=new Map();
 function add(source,destination){const abs=path.join(root,source);if(fs.statSync(abs).isDirectory()){for(const name of fs.readdirSync(abs))add(path.posix.join(source,name),path.posix.join(destination,name));}else files.set(path.posix.normalize(destination).replace(/^\.\//,''),abs);}
 for(const line of docker.split(/\r?\n/)){if(!/^COPY\s/.test(line))continue;const words=line.trim().split(/\s+/).slice(1).filter(word=>!word.startsWith('--')),destination=words.pop();for(const source of words){assert.ok(!['work','tests','.env','node_modules','.sites-runtime','.wrangler'].includes(source),'runtime image must not include '+source);const isDir=fs.statSync(path.join(root,source)).isDirectory();add(source,isDir?destination:path.posix.join(destination,path.posix.basename(source)));}}
 return {docker,files};
}
test('the Docker entrypoint ships every literal local runtime import without copying private/test directories',()=>{
 const {docker,files}=imageFiles(),command=JSON.parse(docker.match(/^CMD\s+(\[.*\])$/m)[1]),entry=command.find(arg=>arg.endsWith('.mjs')),visited=new Set(),pending=[entry];assert.ok(files.has('package.json'));
 while(pending.length){const filename=pending.pop();if(visited.has(filename))continue;visited.add(filename);assert.ok(files.has(filename),'missing Docker runtime dependency: '+filename);const source=fs.readFileSync(files.get(filename),'utf8');for(const match of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(['"])(\.{1,2}\/[^'"]+)\1/g)){const dependency=path.posix.normalize(path.posix.join(path.posix.dirname(filename),match[2]));assert.ok(files.has(dependency),filename+' requires missing image file '+dependency);if(/\.(?:mjs|js)$/.test(dependency))pending.push(dependency);}}
 assert.ok(visited.has('server/local.mjs'));assert.ok(visited.has('server/journey-export.js'));assert.ok(visited.has('scripts/sync-offline-assets.mjs'));
});
test('the container Node version is pinned to the verified minimum and the complete private store stays on its data volume',()=>{
 const docker=fs.readFileSync(path.join(root,'Dockerfile'),'utf8'),pkg=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')),required=pkg.engines.node.match(/>=([\d.]+)/)[1];assert.match(docker,new RegExp('^FROM node:'+required.replaceAll('.','\\.')+'-bookworm-slim$','m'));assert.match(docker,/^VOLUME \["\/app\/work"\]$/m);assert.match(docker,/^USER node$/m);assert.match(docker,/"--production"/);
});

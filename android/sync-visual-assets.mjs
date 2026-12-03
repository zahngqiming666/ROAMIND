import {stageClient} from './stage-client.mjs';
import {cp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import path from 'node:path';
import {stageJournal} from './stage-journal.mjs';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const arg=process.argv.indexOf('--output');
const dir=path.resolve(arg<0?path.join(root,'android/app/build/generated/roamindAssets'):process.argv[arg+1]);
await mkdir(dir,{recursive:true});
for(const group of ['images','textures','travel-icons'])await cp(path.join(root,'public',group),path.join(dir,group),{recursive:true});
const exampleArg=process.argv.indexOf('--include-example');
const includeExample=exampleArg<0?'true':process.argv[exampleArg+1];
if(!['true','false'].includes(includeExample))throw new Error('--include-example must be true or false');
const sample=path.join(dir,'example/book.json');
if(includeExample==='true'){
    await mkdir(path.dirname(sample),{recursive:true});
    await cp(path.join(root,'public/example/book.json'),sample);
    await stageJournal(dir);
}else{
    await rm(sample,{force:true});
    await rm(path.join(dir,'journal'),{recursive:true,force:true});
}
for(const sub of ['fonts','brand','credits'])await mkdir(path.join(dir,sub),{recursive:true});
await cp(path.join(root,'android/native-fonts/LongCang-Regular.ttf'),path.join(dir,'fonts/LongCang-Regular.ttf'));
await cp(path.join(root,'public/fonts/OFL-LongCang.txt'),path.join(dir,'fonts/OFL-LongCang.txt'));
for(const name of ['avatar-frog.png','roamind-mark.png','roamind-wordmark.png'])await cp(path.join(root,'miniprogram/assets',name),path.join(dir,'brand',name));
const credits=await Promise.all(['docs/IMAGE-LICENSES.md','public/textures/SCANNED-PAPER.md','public/fonts/OFL-LongCang.txt','public/images/v13/photo-credits.json','public/images/v12/photo-credits.json','public/images/mood/credits.json','public/images/roamind/credits.json'].map(async file=>await readFile(path.join(root,file),'utf8')));
await writeFile(path.join(dir,'credits/materials.txt'),credits.join('\n\n'),'utf8');
for(const name of ['nav-journal','nav-bell','nav-case','nav-plus','tour-poster-xizhou','tour-poster-lake','svc-room','svc-car'])await cp(path.join(root,'mobile-review/art',name+'.webp'),path.join(dir,'brand',name+'.webp'));
await cp(path.join(root,'mobile-review/fonts/SourceHanSansCN-Regular.ttf'),path.join(dir,'fonts/SourceHanSansCN-Regular.ttf'));
await cp(path.join(root,'mobile-review/fonts/OFL.txt'),path.join(dir,'fonts/OFL-SourceHan.txt'));
console.log('Native visual assets prepared in '+dir);

await stageClient(dir);

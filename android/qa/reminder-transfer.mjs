import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../../',import.meta.url)),jar=process.env.ROAMIND_JSON_JAR;
if(!jar)throw Error('Set ROAMIND_JSON_JAR to the pinned json-20240303.jar test dependency.');
const sha=data=>createHash('sha256').update(data).digest('hex'),dependencySHA=sha(await readFile(jar));
if(dependencySHA!=='3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed')throw Error('Unexpected org.json dependency.');
const ctx=vm.createContext({TextEncoder,TextDecoder,btoa,atob,Date});
const senders=['mobile-review/itinerary-model.js','mobile-review/travel-transfer.js'];for(const name of senders)vm.runInContext(await readFile(path.join(root,name),'utf8'),ctx);
const tasks=[['出发去沙溪','08:30','2030-05-10'],['沿河散步','16:10','2030-05-10'],['出发去沙溪','09:00','2030-05-11']].map(([title,time,date])=>ctx.TravelTransfer.reminder({entry:{title,place:'沙溪玉津桥',note:'带水；到后联系。\n放慢脚步 🌿'},date,time,journeyTitle:'大理到沙溪',lead:30,duration:60}));
const fixture={tasks,single:ctx.TravelTransfer.taskText(tasks[0]),batch:ctx.TravelTransfer.taskBatchText(tasks)};
const sources=['android/app/src/main/java/cn/roamind/journal/ReminderTransfer.java','android/qa/ReminderTransferTest.java'],dir=await mkdtemp(path.join(tmpdir(),'roamind-transfer-'));
const binary=name=>process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name):name;
try{
 const input=path.join(dir,'sender.json');await writeFile(input,JSON.stringify(fixture));
 const compiled=spawnSync(binary('javac'),['--release','17','-encoding','UTF-8','-cp',jar,'-d',dir,...sources.map(p=>path.join(root,p))],{encoding:'utf8',timeout:30000});if(compiled.status!==0)throw Error(compiled.stderr||compiled.error?.message);
 const result=spawnSync(binary('java'),['-ea','-cp',dir+path.delimiter+jar,'cn.roamind.journal.ReminderTransferTest',input],{encoding:'utf8',timeout:30000});if(result.status!==0)throw Error(result.stderr||result.error?.message);
 const report=JSON.parse(result.stdout.trim());report.sources=Object.fromEntries(await Promise.all([...senders,...sources].map(async name=>[name,sha(await readFile(path.join(root,name)))])));report.jsonDependencySHA256=dependencySHA;
 const flag=process.argv.indexOf('--report');if(flag>=0)await writeFile(process.argv[flag+1],JSON.stringify(report,null,2)+'\n');
 const fixtures=process.argv.indexOf('--fixtures');if(fixtures>=0)await writeFile(process.argv[fixtures+1],JSON.stringify(fixture,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}finally{await rm(dir,{recursive:true,force:true})}

import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

// Deliberately separate from npm test: this check needs a JDK and the host JSON library.
// No network access, Android device, credentials, or production provider is used.
const root=fileURLToPath(new URL('../../',import.meta.url));
const jar=process.env.ROAMIND_JSON_JAR;
if(!jar)throw Error('Set ROAMIND_JSON_JAR to org.json json-20240303.jar (test-only dependency).');
const digest=data=>createHash('sha256').update(data).digest('hex');
const jsonSHA=digest(await readFile(jar));
if(jsonSHA!=='3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed')throw Error('Unexpected org.json test dependency.');
const binary=name=>process.env[name.toUpperCase()]||(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name):name);
const sources=['Json','ModelJobs','DeviceModelSettings','ModelRouter'].map(name=>'android/app/src/main/java/cn/roamind/journal/'+name+'.java').concat('android/qa/ModelRouterTest.java');
const output=await mkdtemp(path.join(tmpdir(),'roamind-model-router-test-'));
try{
 const compile=spawnSync(binary('javac'),['--release','17','-encoding','UTF-8','-cp',jar,'-d',output,...sources.map(name=>path.join(root,name))],{encoding:'utf8',timeout:30000});
 if(compile.error||compile.status!==0)throw Error(compile.error?.message||compile.stderr||'Native QA compilation failed');
 const result=spawnSync(binary('java'),['-ea','-cp',output+path.delimiter+jar,'cn.roamind.journal.ModelRouterTest'],{encoding:'utf8',timeout:30000});
 if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||result.stdout||'Native QA failed');
 const report=JSON.parse(result.stdout.trim());report.scope='Production credential schema, migration, router and task isolation; synthetic keys and images, no real credentials or provider calls. Android Keystore remains an Android runtime boundary.';
 report.sources=Object.fromEntries(await Promise.all(sources.map(async name=>[name,digest(await readFile(path.join(root,name)))])));report.jsonDependencySHA256=jsonSHA;
 const i=process.argv.indexOf('--report');if(i>=0){if(!process.argv[i+1])throw Error('--report needs a path');await writeFile(path.resolve(process.argv[i+1]),JSON.stringify(report,null,2)+'\n');}
 console.log(JSON.stringify(report,null,2));
}finally{await rm(output,{recursive:true,force:true});}

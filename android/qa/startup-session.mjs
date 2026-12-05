import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const root=fileURLToPath(new URL('../../',import.meta.url)),jar=process.env.ROAMIND_JSON_JAR;
if(!jar)throw Error('Set ROAMIND_JSON_JAR to the existing test-only json-20240303.jar.');
const digest=data=>createHash('sha256').update(data).digest('hex');
const jsonDependencySHA256=digest(await readFile(jar));
if(jsonDependencySHA256!=='3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed')throw Error('Unexpected org.json test dependency.');
const binary=name=>process.env[name.toUpperCase()]||(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name):name);
const sources=['Json','ClientAuthState','StartupState'].map(name=>'android/app/src/main/java/cn/roamind/journal/'+name+'.java').concat('android/qa/StartupSessionTest.java');
const frontPath='mobile-review/visitor-context.js',front=await readFile(path.join(root,frontPath),'utf8');
const values=front.match(/const actions=new Set\(\[([^\]]+)\]\)/)?.[1];if(!values)throw Error('Visitor action allowlist not found');
const actions=[...values.matchAll(/'([^']+)'/g)].map(match=>match[1]);
const output=await mkdtemp(path.join(tmpdir(),'roamind-startup-test-'));
try{
 const compile=spawnSync(binary('javac'),['--release','17','-encoding','UTF-8','-cp',jar,'-d',output,...sources.map(name=>path.join(root,name))],{encoding:'utf8',timeout:30000});
 if(compile.error||compile.status!==0)throw Error(compile.error?.message||compile.stderr||'Native startup QA compilation failed');
 const run=spawnSync(binary('java'),['-ea','-cp',output+path.delimiter+jar,'cn.roamind.journal.StartupSessionTest',JSON.stringify(actions)],{encoding:'utf8',timeout:30000});
 if(run.error||run.status!==0)throw Error(run.error?.message||run.stderr||run.stdout||'Native startup QA failed');
 const report=JSON.parse(run.stdout.trim());report.scope='Production pure Java session and startup gates; synthetic lifecycle, credentials and URLs. No Android rendering, WebView runtime or real account service is claimed.';
 report.sources=Object.fromEntries(await Promise.all([...sources,frontPath].map(async name=>[name,digest(await readFile(path.join(root,name)))])));report.jsonDependencySHA256=jsonDependencySHA256;
 const flag=process.argv.indexOf('--report');if(flag>=0){if(!process.argv[flag+1])throw Error('--report needs a path');await writeFile(path.resolve(process.argv[flag+1]),JSON.stringify(report,null,2)+'\n');}
 console.log(JSON.stringify(report,null,2));
}finally{await rm(output,{recursive:true,force:true});}

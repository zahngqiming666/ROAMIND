import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const root=fileURLToPath(new URL('../../',import.meta.url)),widgetRoot=process.env.ROAMIND_WIDGET_SOURCE_ROOT||root;
const jar=process.env.ROAMIND_JSON_JAR,android=process.env.ROAMIND_ANDROID_JAR;
if(!jar||!android)throw Error('Set ROAMIND_JSON_JAR and ROAMIND_ANDROID_JAR to the existing local test/runtime dependencies.');
const digest=data=>createHash('sha256').update(data).digest('hex');
if(digest(await readFile(jar))!=='3cf6cd6892e32e2b4c1c39e0f52f5248a2f5b37646fdfbb79a66b46b618414ed')throw Error('Unexpected org.json test dependency.');
const binary=name=>process.env[name.toUpperCase()]||(process.env.JAVA_HOME?path.join(process.env.JAVA_HOME,'bin',name):name);
const production=['Json','QuickCaptureDraft','QuickCaptureMedia','PrivateFileProvider'].map(name=>path.join(root,'android/app/src/main/java/cn/roamind/journal/'+name+'.java'));
production.push(path.join(widgetRoot,'android/app/src/main/java/cn/roamind/journal/WidgetQueuePayload.java'));
const test=path.join(root,'android/qa/QuickCaptureTest.java'),output=await mkdtemp(path.join(tmpdir(),'roamind-quick-capture-test-')),classpath=[jar,android].join(path.delimiter);
try{
 const api=spawnSync(binary('javac'),['--release','8','-encoding','UTF-8','-cp',classpath,'-d',output,...production],{encoding:'utf8',timeout:30000});
 if(api.error||api.status!==0)throw Error(api.error?.message||api.stderr||'Quick capture Java 8 API compatibility compile failed');
 const compile=spawnSync(binary('javac'),['--release','17','-encoding','UTF-8','-cp',classpath,'-d',output,...production,test],{encoding:'utf8',timeout:30000});
 if(compile.error||compile.status!==0)throw Error(compile.error?.message||compile.stderr||'Quick capture QA compilation failed');
 const run=spawnSync(binary('java'),['-ea','-cp',output+path.delimiter+classpath,'cn.roamind.journal.QuickCaptureTest'],{encoding:'utf8',timeout:30000});
 if(run.error||run.status!==0)throw Error(run.error?.message||run.stderr||run.stdout||'Quick capture QA failed');
 const report=JSON.parse(run.stdout.trim());report.java8ApiCompatibilityCompile=true;
 report.scope='Production draft restore/frozen retry payload, real queue schema compatibility and production bounded atomic file copy with interrupted/cancelled/oversize streams. Android Activity layout, rotation callbacks, camera, picker, microphone and OEM launcher still require device validation.';
 report.sources=Object.fromEntries(await Promise.all([...production,test].map(async file=>[path.relative(file.startsWith(widgetRoot)?widgetRoot:root,file),digest(await readFile(file))])));
 const flag=process.argv.indexOf('--report');if(flag>=0)await writeFile(path.resolve(process.argv[flag+1]),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report,null,2));
}finally{await rm(output,{recursive:true,force:true});}

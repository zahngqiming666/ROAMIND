import {readdirSync, mkdirSync, writeFileSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root=fileURLToPath(new URL('../',import.meta.url));
const native=path.join(root,'miniprogram');
const compiler=process.env.WECHAT_COMPILER_DIR||'C:/Program Files (x86)/Tencent/微信web开发者工具/resources/app.asar.unpacked/node_modules/wcc-exec';
const output=path.join(root,'work/native-compile');
mkdirSync(output,{recursive:true});
function files(dir=''){
 return readdirSync(path.join(native,dir),{withFileTypes:true}).flatMap(entry=>{
  const name=path.posix.join(dir,entry.name);
  return entry.isDirectory()?files(name):[name];
 });
}
const all=files(),results=[];
for(const [extension,executable] of [['wxml','wcc.exe'],['wxss','wcsc.exe']]){
 const inputs=all.filter(file=>file.endsWith('.'+extension)).map(file=>'./'+file);
 const target=path.join(output,extension+'.js');
 const result=spawnSync(path.join(compiler,executable),['-o',target,...(extension==='wxss'?['-pc',String(inputs.length)]:[]),...inputs],{cwd:native,encoding:'utf8',windowsHide:true});
 const success=result.status===0;
 const evidence={extension,files:inputs.length,status:result.status,error:result.error?.message||null,stdout:result.stdout,stderr:result.stderr,bytes:success?statSync(target).size:0};
 results.push(evidence);
 console.log(`${extension}: ${inputs.length} files; ${success?'PASS':'FAIL'}${success?`; ${evidence.bytes} bytes`:''}`);
 if(!success)console.error(evidence.error||result.stderr||result.stdout);
}
writeFileSync(path.join(output,'result.json'),JSON.stringify({at:new Date().toISOString(),compiler,scope:'Native WXML/WXSS compilation; not WeChat device, login or payment verification',results},null,2));
if(results.some(result=>result.status!==0))process.exitCode=1;

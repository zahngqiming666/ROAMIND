import {spawn} from 'node:child_process';
import {createWriteStream} from 'node:fs';
import {mkdir,readFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import path from 'node:path';
import net from 'node:net';

export async function prepareRemoteDemo(root,nodePath){
 const runId=randomUUID(),directory=path.join(root,'work/remote-access/demo',runId);await mkdir(directory,{recursive:true});
 const probe=net.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const database=path.join(directory,'demo.sqlite'),storage=path.join(directory,'objects');
 const logs=createWriteStream(path.join(directory,'server.log'));
 const child=spawn(nodePath,['server/local.mjs'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe'],env:{PORT:String(port),DATABASE_PATH:database,PRIVATE_STORAGE_PATH:storage,SystemRoot:process.env.SystemRoot||process.env.SYSTEMROOT||'C:\\Windows'}});
 child.stdout.pipe(logs);child.stderr.pipe(logs);let spawnError;child.on('error',error=>{spawnError=error;});
 const base=`http://127.0.0.1:${port}`;
 try{
  let ready=false;for(let i=0;i<60;i++){if(spawnError)throw spawnError;if(child.exitCode!==null)throw Error('隔离演示服务启动失败');try{if((await fetch(base+'/api/v1/health',{signal:AbortSignal.timeout(500)})).ok){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,150));}if(!ready)throw Error('隔离演示服务未就绪');
  let owner='';
  async function api(route,method='GET',body){const response=await fetch(base+'/api/v1'+route,{method,headers:{'Content-Type':'application/json','Idempotency-Key':randomUUID(),...(owner?{'X-Journey-Owner':owner}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const result=await response.json();if(!response.ok)throw Error(`演示初始化失败 ${route}: ${JSON.stringify(result)}`);return result;}
  owner=(await api('/me')).customer.id;
  if((await api('/journeys')).items.length)throw Error('演示库必须为空，禁止读取已有旅行记录');
  await api('/me/profile','PATCH',{name:'演示旅行者'});
  const journey=(await api('/journeys','POST',{title:'慢慢走的几天 · 示例',destination:'大理（示例地点）',timezone:'Asia/Shanghai'})).item;
  const names=['rain-train.jpg','blue-evening.jpg','coffee-morning.jpg','night-walk.jpg'];
  for(let i=0;i<names.length;i++){
   const bytes=await readFile(path.join(root,'public/images/mood',names[i]));
   const upload=await api('/journey-media/uploads','POST',{name:'示例影像-'+names[i],mime:'image/jpeg',size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),client_id:randomUUID(),journey_id:journey.id});
   for(let at=0,index=0;at<bytes.length;at+=upload.chunk_size,index++)await api(`/journey-media/uploads/${upload.item.id}/chunks/${index}`,'PUT',{base64:bytes.subarray(at,at+upload.chunk_size).toString('base64')});
   const media=(await api('/journey-media/uploads/'+upload.item.id+'/complete','POST',{})).item;
   await api('/journeys/'+journey.id+'/moments','POST',{media_ids:[media.id],place:{name:'大理 · 示例地点'},time_precision:'day',local_date:`2026-11-0${i+1}`,timezone:'Asia/Shanghai'});
  }
  await api('/journeys/'+journey.id+'/moments','POST',{text:'示例手记：那天，没顾上好看。风吹乱了头发，也吹乱了计划。',place:{name:'洱海边 · 示例地点'},time_precision:'day',local_date:'2023-11-05',timezone:'Asia/Shanghai'});
  return {base,child,database,storage,runId,owner,sampleMoments:5};
 }catch(error){child.kill();throw error;}
}

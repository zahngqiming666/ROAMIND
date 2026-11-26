import {createHash,createHmac} from 'node:crypto';
const sha256=data=>createHash('sha256').update(data).digest('hex');
const hmac=(key,data)=>createHmac('sha256',key).update(data).digest();
const encode=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
export function s3Storage(env,fetcher=fetch,clock=()=>new Date()){
 const endpoint=new URL(env.S3_ENDPOINT),bucket=env.S3_BUCKET,region=env.S3_REGION||'us-east-1';
 if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!(endpoint.protocol==='https:'||endpoint.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname)))throw Error('Invalid S3 endpoint');
 if(!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket||'')||!env.S3_ACCESS_KEY_ID||!env.S3_SECRET_ACCESS_KEY)throw Error('Missing S3 configuration');
 async function request(method,key,data){
  if(typeof key!=='string'||key.includes('\\')||key.split('/').some(s=>!s||s==='.'||s==='..'))throw Error('Invalid storage key');
  const url=new URL(endpoint.href);url.pathname=endpoint.pathname.replace(/\/$/,'')+'/'+encode(bucket)+'/'+key.split('/').map(encode).join('/');
  const time=clock().toISOString().replace(/[:-]|\.\d{3}/g,''),day=time.slice(0,8),scope=day+'/'+region+'/s3/aws4_request',digest=sha256(data||'');
  const headers={host:url.host,'x-amz-content-sha256':digest,'x-amz-date':time};if(env.S3_SESSION_TOKEN)headers['x-amz-security-token']=env.S3_SESSION_TOKEN;
  const names=Object.keys(headers).sort(),signed=names.join(';');
  const canonical=[method,url.pathname,'',names.map(n=>n+':'+headers[n]+'\n').join(''),signed,digest].join('\n');
  const signing=hmac(hmac(hmac(hmac('AWS4'+env.S3_SECRET_ACCESS_KEY,day),region),'s3'),'aws4_request');
  const signature=hmac(signing,['AWS4-HMAC-SHA256',time,scope,sha256(canonical)].join('\n')).toString('hex');
  headers.authorization='AWS4-HMAC-SHA256 Credential='+env.S3_ACCESS_KEY_ID+'/'+scope+', SignedHeaders='+signed+', Signature='+signature;
  const response=await fetcher(url,{method,headers,signal:AbortSignal.timeout(30000),redirect:'error',...(data?{body:data}:{})});
  if(method==='GET'&&response.status===404){await response.body?.cancel();return null;}
  if(!response.ok){await response.body?.cancel();throw Error('Private storage request failed (HTTP '+response.status+')');}
  if(method==='GET')return {body:new Uint8Array(await response.arrayBuffer())};
  await response.body?.cancel();
 }
 return {put:(k,b)=>request('PUT',k,b),get:k=>request('GET',k),delete:k=>request('DELETE',k)};
}


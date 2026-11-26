// Run from a server scheduler. Secrets come only from the process environment.
const endpoint=process.env.MAINTENANCE_BASE_URL,token=process.env.MAINTENANCE_TOKEN;
if(!endpoint||!token)throw Error('Configure MAINTENANCE_BASE_URL and MAINTENANCE_TOKEN in the server environment');
const url=new URL('/api/v1/internal/maintenance',endpoint);
if(url.protocol!=='https:'&&!['127.0.0.1','localhost'].includes(url.hostname))throw Error('Use HTTPS for remote maintenance');
const headers={'Content-Type':'application/json',Authorization:'Bearer '+token};
if(process.env.MAINTENANCE_GATEWAY_TOKEN)headers['OAI-Sites-Authorization']='Bearer '+process.env.MAINTENANCE_GATEWAY_TOKEN;
const response=await fetch(url,{method:'POST',redirect:'error',headers,body:'{}',signal:AbortSignal.timeout(55000)});
if(!response.ok)throw Error('Maintenance HTTP '+response.status);
console.log('Maintenance accepted at '+new Date().toISOString());

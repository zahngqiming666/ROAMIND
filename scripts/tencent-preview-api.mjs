// Browser-only, read-only snapshot transport for the existing public Tencent demo.
// Never forward a missing or mutable API operation to an unrelated cloud backend.
export function canonicalRoute(route){
 const url=new URL(route,'https://preview.invalid');
 for(const key of [...url.searchParams.keys()])if(!url.searchParams.get(key)||['limit','cursor'].includes(key))url.searchParams.delete(key);
 url.searchParams.sort();return url.pathname+(url.searchParams.size?'?'+url.searchParams:'');
}
export function createPreviewFetch({origin,fixtures,media={},fetch:originalFetch}){
 const error=(status,code,message)=>Response.json({error:{code,message}},{status});
 return async(input,options={})=>{
  const url=new URL(typeof input==='string'?input:input.url||String(input),origin),method=(options.method||input.method||'GET').toUpperCase();
  if(url.origin!==origin)return originalFetch(input,options);
  if(url.pathname==='/dev/session')return error(409,'TENCENT_PREVIEW_READ_ONLY','当前是新版界面演示，不能切换为真实账号或管理员。');
  if(!url.pathname.startsWith('/api/v1/'))return originalFetch(input,options);
  if(!['GET','HEAD'].includes(method))return error(409,'TENCENT_PREVIEW_READ_ONLY','腾讯云当前为只读演示，记录、修改、预约与付款尚未接入云端后端。');
  const route=url.pathname.slice('/api/v1'.length)+url.search;
  if(/^\/(?:admin|supplier)(?:\/|$)/.test(route))return error(403,'TENCENT_PREVIEW_FORBIDDEN','演示入口不提供管理权限。');
  if(media[route])return originalFetch(media[route],{method,credentials:'omit',signal:options.signal});
  const fixture=fixtures[canonicalRoute(route)];
  if(!fixture)return error(501,'TENCENT_PREVIEW_UNAVAILABLE','当前演示未提供这项筛选或操作；完整功能仍需连接云端后端。');
  const body=structuredClone(fixture.body);
  if(Array.isArray(body?.items)&&fixture.status===200){
   const cursor=url.searchParams.get('cursor')||'',rawLimit=url.searchParams.get('limit'),limit=rawLimit===null?100:Number(rawLimit);
   if((cursor&&!/^demo-\d+$/.test(cursor))||!Number.isInteger(limit)||limit<1||limit>100)return error(400,'INVALID_PREVIEW_PAGE','分页参数无效。');
   const offset=cursor?Number(cursor.slice(5)):0;
   if(!Number.isSafeInteger(offset))return error(400,'INVALID_PREVIEW_PAGE','分页参数无效。');
   const rows=body.items;body.items=rows.slice(offset,offset+limit);body.next_cursor=offset+limit<rows.length?'demo-'+(offset+limit):null;
  }
  return new Response(method==='HEAD'?null:JSON.stringify(body),{status:fixture.status,headers:{'Content-Type':'application/json; charset=utf-8','X-Youxin-Mode':'read-only-demo'}});
 };
}

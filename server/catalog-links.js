const hosts=new Set(['wxaurl.cn','wxmpurl.cn','mp.weixin.qq.com']);

// Accept only an already generated, project-specific WeChat URL Link.
// Reading it never calls a provider API or implies that an AppID is configured.
export function catalogMiniProgramUrl(value){
 if(typeof value!=='string')return '';
 const raw=value.trim();
 if(!raw||raw.length>2000||/[\u0000-\u0020\u007f]/.test(raw))return '';
 try{
  const authority=raw.match(/^https:\/\/([^/?#]+)/i)?.[1];
  const url=new URL(raw);
  if(!authority||authority.includes(':')||url.protocol!=='https:'||url.username||url.password||url.port||!hosts.has(url.hostname.toLowerCase()))return '';
  if(url.pathname==='/'||!url.pathname)return '';
  if(url.hostname!=='mp.weixin.qq.com'&&!/^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname))return '';
  return url.href;
 }catch{return ''}
}

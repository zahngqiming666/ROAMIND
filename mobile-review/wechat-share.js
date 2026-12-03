window.RoamindWeChat=(()=>{
 let ready,details,revision=0;
 async function configure(){
  const signed=new URL('/api/wechat/signature',location.origin);signed.searchParams.set('url',location.href.split('#')[0]);
  const res=await fetch(signed);if(!res.ok)return false;const config=await res.json();if(!config.configured)return false;
  if(!window.wx)await new Promise((resolve,reject)=>{const tag=document.createElement('script');tag.src='https://res.wx.qq.com/open/js/jweixin-1.6.0.js';tag.onload=resolve;tag.onerror=reject;document.head.append(tag)});
  return new Promise(resolve=>{const stop=setTimeout(()=>resolve(false),8000);const done=ok=>{clearTimeout(stop);resolve(ok)};wx.ready(()=>done(true));wx.error(()=>done(false));wx.config({debug:false,appId:config.appId,timestamp:config.timestamp,nonceStr:config.nonceStr,signature:config.signature,jsApiList:['updateAppMessageShareData','updateTimelineShareData']})});
 }
 async function prepare(value){
  if(!/MicroMessenger/i.test(navigator.userAgent)||!/^https?:$/.test(location.protocol))return false;
  const current=++revision;details=value;
  try{ready??=configure();if(!await ready){ready=null;return false}if(current!==revision)return false;wx.updateAppMessageShareData(details);wx.updateTimelineShareData(details);return true}catch{ready=null;return false}
 }
 return {prepare};
})();

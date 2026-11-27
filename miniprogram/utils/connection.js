const BASE_KEY = 'roamind:gateway';
const DEVICE_OWNER = 'device-private-v2';

function normalizeBase(value) {
 const address = String(value || '').trim().replace(/\/+$/, '');
 const match = /^(https?):\/\/([a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(address);
 if (!match || Number(match[3]) > 65535 || Number(match[3]) === 0 && match[3]) throw Error('请输入完整的服务地址，例如 http://192.168.1.20:4317');
 const host = match[2].toLowerCase();
 const parts = host.split('.').map(Number);
 const privateV4 = parts.length===4 && parts.every(n=>Number.isInteger(n)&&n>=0&&n<=255) &&
  (parts[0]===10 || parts[0]===127 || parts[0]===192&&parts[1]===168 || parts[0]===172&&parts[1]>=16&&parts[1]<=31);
 if(match[1].toLowerCase()==='http' && host!=='localhost' && !privateV4)throw Error('公网连接需使用 HTTPS，HTTP 仅限局域网测试。');
 return address;
}
function currentBase() {
 const {productionApiBase}=require('./deployment');
 let configured='';
 if(productionApiBase){
  try { configured=normalizeBase(productionApiBase); } catch { configured=''; }
  if(!configured.startsWith('https://'))configured='';
 }
 const stage=wx.getAccountInfoSync?.()?.miniProgram?.envVersion;
 if(configured&&(stage==='trial'||stage==='release'))return configured;
 const value=wx.getStorageSync(BASE_KEY);
 if(value){try{return normalizeBase(value);}catch{return configured;}}
 return configured||(wx.getDeviceInfo?.().platform==='devtools'?'http://127.0.0.1:4317':'');
}
function guestOwner(){
 const session=getApp().globalData;
 return !session.token && !session.customer && !wx.getStorageSync('youxin-session') ? DEVICE_OWNER : '';
}
module.exports={BASE_KEY,DEVICE_OWNER,normalizeBase,currentBase,guestOwner};

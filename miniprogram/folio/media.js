const {mediaUrl} = require('../utils/edition-library');
const writes = new Map();

function saveData(value, path) {
  if (writes.has(path)) return writes.get(path);
  const fs=wx.getFileSystemManager();
  const encoded=value.slice(value.indexOf(',')+1);
  const size=Math.floor(encoded.length * 3 / 4) - (encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
  const job=new Promise((resolve,reject)=>{
    try {if(fs.statSync(path).size===size){resolve(path);return;}}catch{}
    fs.writeFile({filePath:path,data:encoded,encoding:'base64',success:()=>resolve(path),fail:()=>reject(Error('媒体无法保存在本机，请检查微信可用空间后重试'))});
  }).finally(()=>writes.delete(path));
  writes.set(path,job);
  return job;
}
function extension(mime) {
  return {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','audio/wav':'wav','audio/mpeg':'mp3','audio/mp4':'m4a','audio/ogg':'ogg','video/mp4':'mp4','video/webm':'webm'}[mime];
}
async function asset(value, book, id, temp) {
  if (!value) return '';
  if (book.local && value.startsWith('/folio/art/')) return value;
  let url=value;
  if (book.local && url.startsWith('bundle:')){
    const key=url.slice(7);
    const code=key==='birds'?require('./sound'):key==='video'?await require.async('../folio-tapes/video.js'):await require.async('../folio-tapes/live.js');
    const type=key==='birds'?'audio/wav':'video/mp4';
    return saveData('data:'+type+';base64,'+code,wx.env.USER_DATA_PATH+'/edition-dianxi-1-'+key+'.'+extension(type));
  }
  url=mediaUrl(url,book.base);
  if (!url) throw Error('素材地址不可用');
  if (!url.startsWith('data:')) return url;
  const mime=url.slice(5,url.indexOf(';'));
  const ext=extension(mime);
  if(!ext||!url.startsWith('data:'+mime+';base64,'))throw Error('该素材格式尚不支持');
  const path=wx.env.USER_DATA_PATH+'/edition-'+temp.id+'-'+id+'.'+ext;
  temp.files.add(path);
  const written=await saveData(url,path);
  if(temp.closed){try{wx.getFileSystemManager().unlinkSync(written);}catch{}throw Error('阅读已结束');}
  return written;
}
function release(temp){temp.closed=true;for(const path of temp.files){try{wx.getFileSystemManager().unlinkSync(path);}catch{}}}
function frameStyle(frame = {}) {
  const {cx=192,cy=192,width=330,height=164,angle=0}=frame;
  return 'left:'+((cx-width/2)/384*100)+'%;top:'+((cy-height/2)/480*100)+'%;width:'+(width/384*100)+'%;height:'+(height/480*100)+'%;transform:rotate('+angle+'deg)';
}
module.exports={asset,release,frameStyle};

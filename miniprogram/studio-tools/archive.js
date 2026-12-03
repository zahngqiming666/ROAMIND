// A local layout archive includes only the current owner's books and their placed media.
const library=require('../utils/edition-library');
const books=require('../utils/field-books');
const digest=require('../utils/sha256');
const api=require('../utils/api');
const fields=['photo','clip','audio','ink'];
const bytesLimit=16*1024*1024;
const archiveType='roamind.wechat.books/1';
const text=(value,limit)=>typeof value==='string'?value.slice(0,limit):'';
const packaged=/^\/field\/[\w-]+\.(?:webp|png|jpg|mp4|m4a|wav)$/;
const guard=owner=>{if(library.scope()!==owner)throw Error('账号已切换，操作已停止');};
const manager=()=>wx.getFileSystemManager();
const run=(operation,options)=>new Promise((resolve,reject)=>manager()[operation]({...options,success:resolve,fail:()=>reject(Error('文件读写失败，请检查可用空间或重新选择文件'))}));
function pageData(p){return {id:text(p.id,120)||api.key(),title:text(p.title,300),text:text(p.text,30000),layout:text(p.layout,40),sticker:text(p.sticker,80)};}
function bookData(b){
 if(!b||!Array.isArray(b.pages)||b.pages.length>1000||!Array.isArray(b.places))throw Error('手账结构无效');
 return {id:text(b.id,120),title:text(b.title,240),date:text(b.date,10),places:b.places.slice(0,100).map(x=>text(x,120)),
  theme:books.themes.includes(b.theme)?b.theme:'lake',pages:[]};
}
async function write(owner){
 guard(owner);const source=books.list();if(!source.length)throw Error('书架上还没有自己创建的手账');
 const data={type:archiveType,books:[],files:[]},seen=new Map();let total=0;
 for(const book of source){
  const row=bookData(book);data.books.push(row);
  for(const p of book.pages){
   const page=pageData(p);row.pages.push(page);
   for(const field of fields){
    const path=p[field];if(!path)continue;
    if(packaged.test(path)){page[field]=path;continue;}
    guard(owner);
    if(!seen.has(path)){
     const stat=await run('stat',{path});total+=stat.stats.size;
     if(total>bytesLimit)throw Error('本次排版附件超过 16 MB，无法生成单个本地备份');
     const {data:buffer}=await run('readFile',{filePath:path});const hash=digest(new Uint8Array(buffer));
     const ext=(/\.(webp|png|jpe?g|mp4|mov|m4a|aac|mp3|wav)$/i.exec(path)||[])[1]?.toLowerCase()||({photo:'jpg',ink:'png',clip:'mp4',audio:'m4a'})[field];
     seen.set(path,data.files.length);data.files.push({hash,ext,bytes:wx.arrayBufferToBase64(buffer)});
    }
    page[field]=seen.get(path);
   }
  }
 }
 guard(owner);const target=wx.env.USER_DATA_PATH+'/book-'+api.key()+'.roamind-wx';
 await run('writeFile',{filePath:target,data:JSON.stringify(data),encoding:'utf8'});return target;
}
async function read(file){
 const st=await run('stat',{path:file});if(st.stats.size>bytesLimit*1.5)throw Error('备份文件过大');
 const data=JSON.parse((await run('readFile',{filePath:file,encoding:'utf8'})).data);
 if(data?.type!==archiveType||!Array.isArray(data.files)||!Array.isArray(data.books)||data.books.length>500||data.files.length>4000)throw Error('请选择游心小程序的手账排版备份');
 let total=0;
 const files=data.files.map(f=>{
  if(!f||!/^([a-z0-9]{64})$/.test(f.hash)||!/^(webp|png|jpe?g|mp4|mov|m4a|aac|mp3|wav)$/.test(f.ext)||typeof f.bytes!=='string')throw Error('附件索引无效');
  const buffer=wx.base64ToArrayBuffer(f.bytes);total+=buffer.byteLength;
  if(total>bytesLimit||digest(new Uint8Array(buffer))!==f.hash)throw Error('备份校验失败');
  return {hash:f.hash,ext:f.ext,buffer};
 });
 const rows=data.books.map(b=>{
  const row=bookData(b);if(!row.title||!row.id)throw Error('手账缺少名称或编号');
  row.pages=b.pages.map(p=>{const page=pageData(p);for(const key of fields){
    const v=p[key];if(v==null||v==='')continue;
    if(typeof v==='string'&&packaged.test(v))page[key]=v;
    else if(Number.isInteger(v)&&v>=0&&v<files.length)page[key]=v;
    else throw Error('手账引用了无效附件');
  }return page;});return row;
 });
 return {rows,files};
}
async function restore(owner,doc){
 guard(owner);const locations=[],written=[];let imported=0;
 try{
  for(const file of doc.files){guard(owner);const path=wx.env.USER_DATA_PATH+'/field-'+api.key()+'.'+file.ext;await run('writeFile',{filePath:path,data:file.buffer});written.push(path);locations.push(path);}
  guard(owner);const present=books.list();
  for(const row of doc.rows){const restored={...row,id:api.key(),pages:row.pages.map(p=>{const out={...p};for(const f of fields)if(typeof out[f]==='number')out[f]=locations[out[f]];return out;})};present.push(restored);++imported;}
  guard(owner);wx.setStorageSync('roamind:field-books:1:'+owner,present);return imported;
 }catch(e){await Promise.all(written.map(path=>run('unlink',{filePath:path}).catch(()=>{})));throw e;}
}
module.exports={write,read,restore};

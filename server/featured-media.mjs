import {open} from 'node:fs/promises';
import {pipeline} from 'node:stream/promises';

// WebViews and native mini-program players may begin with a byte-range probe.
export async function serveFeaturedMedia(req,res,filename,contentType){
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return}
  let file;
  try{file=await open(filename)}catch{res.writeHead(404);res.end();return}
  try{
    const {size}=await file.stat(),headers={'Accept-Ranges':'bytes','Content-Type':contentType,'X-Content-Type-Options':'nosniff','Cache-Control':'no-cache'};
    let start=0,end=size-1;
    const range=req.headers.range;
    if(range){
      const match=/^bytes=(\d*)-(\d*)$/i.exec(range);
      if(match&&(match[1]||match[2])){
        if(match[1]){start=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]))}
        else start=Math.max(0,size-Number(match[2]));
      }else start=size;
      if(!Number.isSafeInteger(start)||start>=size||end<start){res.writeHead(416,{...headers,'Content-Range':'bytes */'+size});res.end();return}
      headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
    }
    headers['Content-Length']=end-start+1;
    res.writeHead(range?206:200,headers);
    if(req.method==='HEAD'||size===0){res.end();return}
    await pipeline(file.createReadStream({start,end,autoClose:false}),res);
  }finally{await file.close()}
}

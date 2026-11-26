import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import http from 'node:http';
const server=http.createServer((req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!doctype html><body>Media fixtures</body>')});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const directory=new URL('../tests/fixtures/journey-media/',import.meta.url);mkdirSync(directory,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--autoplay-policy=no-user-gesture-required','--disable-background-timer-throttling']});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 const recordings=await page.evaluate(async()=>{
  const results=[];
  for(const mime of ['audio/webm;codecs=opus','audio/mp4']){
   if(!MediaRecorder.isTypeSupported(mime)){results.push({mime,unsupported:true});continue;}
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=120;document.body.append(canvas);const ctx=canvas.getContext('2d');
   const audio=new AudioContext(),dest=audio.createMediaStreamDestination(),oscillator=audio.createOscillator(),gain=audio.createGain();gain.gain.value=.005;oscillator.connect(gain);gain.connect(dest);oscillator.start();await audio.resume();
   const stream=dest.stream,chunks=[];
   const recorder=new MediaRecorder(stream,{mimeType:mime});const finished=new Promise(resolve=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=resolve;});recorder.start(100);
   for(let i=0;i<30;i++){ctx.fillStyle=i%2?'#256675':'#d6c4a9';ctx.fillRect(0,0,160,120);ctx.fillStyle='#fff';ctx.font='14px sans-serif';ctx.fillText('TEST '+i,25,60);stream.getVideoTracks()[0]?.requestFrame?.();await new Promise(requestAnimationFrame);await new Promise(resolve=>setTimeout(resolve,100));}
   recorder.stop();await finished;oscillator.stop();stream.getTracks().forEach(track=>track.stop());await audio.close();
   const bytes=new Uint8Array(await new Blob(chunks).arrayBuffer());results.push({mime,base64:btoa(String.fromCharCode(...bytes))});
  }return results;
 });
 const manifest=[];for(const item of recordings){if(item.unsupported){manifest.push(item);continue;}const filename=item.mime.split(';')[0].replace('/','.')+'.bin';const bytes=Buffer.from(item.base64,'base64');writeFileSync(new URL(filename,directory),bytes);manifest.push({name:filename,mime:item.mime,bytes:bytes.length});}
 writeFileSync(new URL('generated-audio-manifest.json',directory),JSON.stringify({generated_by:'Chrome MediaRecorder; generated test graphics and quiet oscillator; no real person or user media',files:manifest},null,2));console.log(manifest);
}finally{await browser.close();server.close();}






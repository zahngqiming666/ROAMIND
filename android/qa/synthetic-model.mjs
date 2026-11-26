// Preload ONLY in the isolated UI test server. No upstream network calls are made.
const nativeFetch=globalThis.fetch;
globalThis.fetch=async function(request,init) {
 const url=new URL(typeof request==='string'?request:request.url);
 if(!['dashscope.aliyuncs.com','api.deepseek.com'].includes(url.hostname))return nativeFetch(request,init);
 if(!init?.body)throw Error('Unexpected model request');
 const data=JSON.parse(init.body);
 if(!data.stream)return Response.json({choices:[{message:{content:'QA model connection'}}]});
 let timer;
 const stream=new ReadableStream({start(controller){
   const event=text=>new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta:{content:text}}]})+'\n\n');
   controller.enqueue(event('QA streaming first'));
   timer=setTimeout(()=>{controller.enqueue(event(' and last'));controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));controller.close();},12000);
 },cancel(){clearTimeout(timer);}});
 return new Response(stream,{headers:{'content-type':'text/event-stream'}});
};

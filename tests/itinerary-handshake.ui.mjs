import {createServer} from 'node:http';
import {mkdtempSync} from 'node:fs';
import {readFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('..',import.meta.url));
const chrome=process.env.ROAMIND_QA_BROWSER||'/usr/bin/google-chrome-stable';
const page=`<!doctype html><meta charset="utf-8"><dialog id="ltDialog"><div id="ltSheetBody"></div></dialog><pre id="report"></pre>
<script src="/mobile-review/itinerary-model.js"></script>
<script src="/mobile-review/travel-transfer.js"></script>
<script src="/mobile-review/visitor-context.js"></script>
<script src="/mobile-review/reminders.js"></script>
<script>
const clean=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
function openSheet(title,html,ready){const dialog=document.getElementById('ltDialog');document.getElementById('ltSheetBody').innerHTML=html;dialog.showModal();ready(document.getElementById('ltSheetBody'));}
function closeSheet(){document.getElementById('ltDialog').close();return Promise.resolve(true);}
function toast(){}
const sent=[],resumed=[];
window.__sent=sent;window.__resumed=resumed;
window.RoamindAccount={authenticated:true,async resume(value){resumed.push(value);return true;}};
window.AndroidClient={};
window.Client={async reminderApps(){return [{package:'com.banleme.app',name:'办了么',batchVersion:2}];},async sendReminder(text,pkg){sent.push({text,pkg});return {opened:true};},async copyText(text){sent.push({text,copied:true});return true;}};
const days=[{id:'d1',title:'抵达'},{id:'d2',title:'离开'}];
const entry=patch=>({id:'walk',kind:'activity',refId:'',dayId:'d1',title:'古桥散步',time:'16:10',place:'玉津桥',note:'',leg:'plan',...patch});
function book(entries){return {id:'trip-1',title:'大理到沙溪',startDate:'2030-05-10',destinations:['大理','沙溪'],routes:[],services:[{id:'photo'}],itinerary:{days,entries}};}
let current=book([
  entry({id:'go',title:'出发去沙溪',time:'08:30',place:'大理站',leg:'departure'}),
  entry({id:'walk',title:'古桥散步',time:'16:10'}),
  entry({id:'photo-stop',kind:'service',refId:'photo',title:'沙溪旅拍',time:'14:00',note:'680元'})
]);
window.JourneyBooks={get:()=>current};
const enabled=()=>new Promise((resolve,reject)=>{let tries=0;const tick=()=>{const button=document.querySelector('[data-send-batch]:not([disabled])');if(button)resolve(button);else if(++tries>50)reject(Error('发送按钮没有就绪：'+(document.querySelector('.rt-status')?.textContent||document.body.textContent.slice(0,240))));else setTimeout(tick,20);};tick();});
(async()=>{
  const checks=[];
  const normalized=RoamindVisitor.normalizeIntent({v:1,action:'edit-journey',id:'trip-1',control:'add-entry',leg:'return',price:'680'});
  checks.push(['intent keeps the itinerary page and drops a price',normalized.leg==='return'&&normalized.control==='add-entry'&&normalized.price==null]);
  RoamindReminders.open({journeyId:'trip-1'});
  await enabled();
  const ask=document.querySelector('[data-leg-ask]');
  checks.push(['missing return is asked',ask&&!ask.hidden&&ask.textContent.includes('返程')&&ask.textContent.includes('免费')]);
  checks.push(['departure page stays hidden when departure exists',document.querySelector('[data-open-leg=departure]').hidden===true]);
  checks.push(['paid service is listed apart from the itinerary',document.querySelector('[data-service-entry]')?.textContent.includes('沙溪旅拍')]);
  document.querySelector('[data-send-batch]').click();
  await new Promise(resolve=>setTimeout(resolve,30));
  checks.push(['incomplete remote itinerary is not sent',sent.length===0&&document.querySelector('.rt-status').dataset.tone==='error']);
  document.querySelector('[data-open-leg=return]').click();
  await new Promise(resolve=>setTimeout(resolve,30));
  checks.push(['return button opens the itinerary page',resumed[0]?.action==='edit-journey'&&resumed[0]?.control==='add-entry'&&resumed[0]?.leg==='return'&&resumed[0]?.id==='trip-1']);
  current=book([
    entry({id:'go',title:'出发去沙溪',time:'08:30',place:'大理站',leg:'departure'}),
    entry({id:'walk',title:'古桥散步',time:'16:10'}),
    entry({id:'again',dayId:'d2',title:'古桥散步',time:'09:00',leg:'plan'}),
    entry({id:'back',dayId:'d2',title:'返程回大理',time:'18:00',leg:'return'}),
    entry({id:'photo-stop',kind:'service',refId:'photo',title:'沙溪旅拍',time:'14:00',note:'680元'})
  ]);
  RoamindReminders.open({journeyId:'trip-1'});
  await enabled();
  checks.push(['complete itinerary does not ask',document.querySelector('[data-leg-ask]').hidden===true]);
  document.querySelector('[data-send-batch]').click();
  await new Promise(resolve=>setTimeout(resolve,40));
  const payload=sent[0]?TravelTransfer.decode(sent[0].text.slice(12)):null;
  const end=payload?Math.max(...payload.items.map(item=>item.due+item.durationMinutes*60000)):0;
  checks.push(['one v2 handshake jumps with body items and envelope legs',sent.length===1&&sent[0].text.startsWith('bangtask:v2:')&&sent[0].pkg==='com.banleme.app'&&payload?.v===2&&payload.kind==='ITINERARY'&&payload.charge==='FREE'&&payload.items.map(item=>item.title).join(',')==='古桥散步,古桥散步'&&payload.items.every(item=>item.leg==null)&&payload.departure?.title==='出发去沙溪'&&payload.departure.due<payload.items[0].due&&payload.return?.due>end&&!JSON.stringify(payload).includes('沙溪旅拍')&&!JSON.stringify(payload).includes('680')&&!JSON.stringify(payload).includes('PLAN')]);
  document.querySelector('[data-reminder-entry] [data-send]').click();
  await new Promise(resolve=>setTimeout(resolve,40));
  const one=sent[1]?TravelTransfer.decode(sent[1].text.slice(12)):null;
  checks.push(['one remote row still uses v2 and does not drop the legs',sent[1]?.text.startsWith('bangtask:v2:')&&one?.items.length===1&&one.items[0].tripKind==='OUT_OF_TOWN'&&one.items[0].leg==null&&one.departure?.title==='出发去沙溪'&&one.return?.title==='返程回大理'&&!sent[1].text.includes('旅拍')]);
  const failed=checks.filter(([,ok])=>!ok).map(([name])=>name);
  document.getElementById('report').textContent=JSON.stringify({failed,passed:checks.length-failed.length,total:checks.length});
})().catch(error=>{document.getElementById('report').textContent=JSON.stringify({failed:[String(error&&error.stack||error)],passed:0,total:1});});
</script>`;
const server=createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});res.end(page);return;}
  const file=path.normalize(path.join(root,decodeURIComponent(url.pathname)));
  if(!file.startsWith(root)||!file.endsWith('.js')){res.writeHead(404).end();return;}
  try{res.writeHead(200,{'Content-Type':'text/javascript;charset=utf-8'});res.end(readFileSync(file));}
  catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url='http://127.0.0.1:'+server.address().port+'/';
const profile=mkdtempSync(path.join(tmpdir(),'roamind-handshake-'));
const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-gpu','--user-data-dir='+profile,'--virtual-time-budget=8000','--dump-dom',url],{stdio:['ignore','pipe','pipe']});
let stdout='',stderr='';
child.stdout.on('data',chunk=>{stdout+=chunk;});
child.stderr.on('data',chunk=>{stderr+=chunk;});
const code=await new Promise(resolve=>{const timer=setTimeout(()=>{child.kill('SIGKILL');resolve(124);},20000);child.on('close',value=>{clearTimeout(timer);resolve(value);});});
server.close();
const match=stdout.match(/<pre id="report">([\s\S]*?)<\/pre>/);
if(!match){console.error(stderr||stdout);process.exit(1);}
const report=JSON.parse(match[1]);
console.log(JSON.stringify({...report,chromeExit:code},null,2));
if(report.failed.length||code!==0)process.exit(1);

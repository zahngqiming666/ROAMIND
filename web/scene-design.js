import {qrcodegen} from './vendor/qrcodegen.js';

const places=[
 ['/images/v13/blue-moon-valley.jpg','丽江 · 蓝月谷','BLUE MOON VALLEY'],
 ['/images/v13/shaxi-old-town.jpg','大理 · 沙溪','SHAXI, SLOWLY'],
 ['/images/v12/songzanlin-monastery.jpg','香格里拉 · 松赞林寺','SHANGRI-LA'],
 ['/images/v12/yulong-snow-mountain.jpg','丽江 · 玉龙雪山','INTO THE MOUNTAINS'],
 ['/images/erhai.jpg','大理 · 洱海','BY THE LAKE']
];
const routePlace={tours:0,diy:1,assistant:4,privacy:2,trips:3,'service-request':1,discover:2,catalog:0,admin:3,operations:4,'media-library':2};
let installed=false;
export function enhanceVisualPage(){
 const root=document.querySelector('#youxin-root');if(!root)return;
 const route=root.dataset.page||'home';root.classList.add('scene-system');
 const place=places[routePlace[route]??([...route].reduce((a,c)=>a+c.charCodeAt(0),0)%places.length)];
 let heading=root.querySelector('main>.page-heading,main>.catalog-heading,.admin-content>.admin-toolbar');
 if(!['home','profile','diy','tours'].includes(route)){
  if(heading&&!heading.classList.contains('scene-heading')){
   const copy=document.createElement('div');copy.className='scene-heading-copy';while(heading.firstChild)copy.append(heading.firstChild);heading.append(copy);heading.classList.add('scene-heading');
   const figure=document.createElement('figure');figure.className='scene-heading-photo';figure.innerHTML=`<img src="${place[0]}" alt="${place[1]}实拍风景"><figcaption><span>${place[1]}</span><span>${place[2]}</span></figcaption>`;heading.append(figure);
  }else if(!heading&&!root.querySelector('main img')){
   const main=root.querySelector('main:not(.loading)');if(main){const figure=document.createElement('figure');figure.className='scene-inline-landscape';figure.innerHTML=`<img src="${place[0]}" alt="${place[1]}实拍风景"><figcaption>${place[1]} / ROAMIND</figcaption>`;main.prepend(figure)}
  }
 }
 root.querySelectorAll('main .panel,main .listcard').forEach((p,i)=>{p.classList.add('scene-panel');p.dataset.section=String(i+1).padStart(2,'0')});
 const header=root.querySelector('.topright');if(header&&!header.querySelector('[data-scene-share]')){const button=document.createElement('button');button.type='button';button.className='iconbtn scene-share-launch';button.dataset.sceneShare='';button.setAttribute('aria-label','打开云端二维码分享窗口');button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 12v8h14v-8"/></svg>';header.prepend(button)}
 if(!installed){installed=true;document.addEventListener('click',event=>{if(event.target.closest('[data-scene-share]'))openShare();if(event.target.closest('[data-share-close]'))document.querySelector('#scene-share-dialog')?.close();if(event.target.closest('[data-share-download]'))downloadQr();if(event.target.closest('[data-share-copy]'))copyShare()})}
 if(route==='share')openShare();
}
const cloud='https://panicky-wallaby-d6f786j7496ab30a-1258823183.tcloudbaseapp.com/';
function shareUrl(){return cloud+'#home'}
function openShare(){
 let dialog=document.querySelector('#scene-share-dialog');if(dialog)dialog.remove();dialog=document.createElement('dialog');dialog.id='scene-share-dialog';dialog.className='scene-share-dialog';
 dialog.innerHTML=`<button class="scene-share-close" data-share-close aria-label="关闭分享窗口">×</button><div class="share-photo"><img src="/images/v13/blue-moon-valley.jpg" alt="丽江蓝月谷实拍"><img class="share-brand" src="/brand/roamind-mark.svg" alt="游心"></div><div class="share-copy"><span class="eyebrow">ROAMIND / SEE YOU IN YUNNAN</span><h2>把下一程，<br>分享给喜欢的人。</h2><div class="share-code"><canvas width="320" height="320" aria-label="扫码打开游心云端网站"></canvas><div><strong>云南，慢慢见。</strong><p>扫码打开界面测试预览<br>可切换旅行者与运营视角</p><a class="share-cloud-url" target="_blank" rel="noopener">打开云端网页 ↗</a></div></div><div class="share-actions"><button class="btn primary" data-share-download>保存二维码</button><button class="btn outline" data-share-copy>复制链接</button></div><p class="share-feedback" role="status">持有链接的人均可打开测试预览，内容为独立示例。</p></div>`;
 document.body.append(dialog);dialog.querySelector('.share-cloud-url').href=shareUrl();const qr=qrcodegen.QrCode.encodeText(shareUrl(),qrcodegen.QrCode.Ecc.MEDIUM),canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),border=4,scale=8,size=(qr.size+border*2)*scale;canvas.width=size;canvas.height=size;ctx.fillStyle='#FFFFFF';ctx.fillRect(0,0,size,size);ctx.fillStyle='#172020';for(let y=0;y<qr.size;y++)for(let x=0;x<qr.size;x++)if(qr.getModule(x,y))ctx.fillRect((x+border)*scale,(y+border)*scale,scale,scale);dialog.showModal();dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});dialog.addEventListener('close',()=>dialog.remove(),{once:true});
}
function downloadQr(){const canvas=document.querySelector('#scene-share-dialog canvas');if(!canvas)return;const a=document.createElement('a');a.download='游心-云端分享二维码.png';a.href=canvas.toDataURL('image/png');a.click()}
async function copyShare(){const feedback=document.querySelector('.share-feedback');try{await navigator.clipboard.writeText(shareUrl());feedback.textContent='云端链接已复制。'}catch{feedback.textContent=shareUrl()}}

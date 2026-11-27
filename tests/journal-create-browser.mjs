import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {browserFixture} from './journey-browser-fixture.mjs';
const f=await browserFixture('journal-create-2.0.3',14873,{viewport:{width:390,height:844}});
const {page}=f,shots=new URL('../deliverables/screenshots/web-2.0.3/',import.meta.url);
fs.mkdirSync(shots,{recursive:true});
const shot=async(name)=>{if(!await page.locator('dialog[open]').count())await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));await page.locator('#toast.show').waitFor({state:'hidden'});fs.writeFileSync(new URL(name+'.png',shots),await page.screenshot({animations:'disabled'}));};
const ensureWidth=async(width)=>{await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal page overflow at '+width);};
async function makeBook(title,photo){
 await page.getByRole('button',{name:'新建手账',exact:true}).click();
 const form=page.locator('#jx-journey-form'),name=form.locator('[name=title]'),save=form.getByRole('button',{name:'创建手账',exact:true});
 await name.waitFor();assert.ok(await save.isDisabled());assert.ok(await name.evaluate(el=>el===document.activeElement));
 await name.fill(title);assert.equal(await form.locator('.rm-jacket-print strong').textContent(),title);if(photo)await shot('book-new');
 await save.click();await page.locator('[data-journey-screen=journey] .rm-book-intro h1').filter({hasText:title}).waitFor();
 return new URL(page.url()).hash;
}
async function writeNote(text){
 await page.getByRole('button',{name:'写入片刻'}).click();let form=page.locator('#jx-moment-form');
 await form.locator('textarea[name=text]').fill(text);
 assert.ok(await form.locator('[name=journey_id]').inputValue());
 await form.locator('.sx-capture-save').click();
 await page.locator('[data-moment-id]').filter({hasText:text}).first().waitFor();
}
const cloudWrites=[];
page.on('request',r=>{if(r.method()!=='GET'&&/\/api\/v1\/(journeys|moments)/.test(r.url()))cloudWrites.push(r.url());});

try{
 await f.step('未登录从首页建本，写入并刷新，第二本隔离',async()=>{
  assert.equal((await f.context.request.post(f.base+'/dev/session',{data:{persona:'visitor'}})).status(),200);
  await page.goto(f.base+'/');const first=page.getByRole('button',{name:'新建手账'});await first.waitFor();assert.equal(await page.locator('dialog[open]').count(),0);
  await page.evaluate(()=>document.fonts.ready);await shot('book-home');
  const firstHash=await makeBook('海风经过大理',true);
  assert.ok(firstHash.startsWith('#journey/'));await shot('book-first-page');
  await writeNote('经过水边的时候，听见渔船靠岸。');assert.equal(new URL(page.url()).hash,firstHash);
  await page.reload();await page.getByText('经过水边的时候，听见渔船靠岸。',{exact:true}).first().waitFor();
  await shot('book-written');
  await page.getByRole('link',{name:'返回书架'}).click();
  let book=page.locator('.rm-shelf-book').filter({hasText:'海风经过大理'});await book.waitFor();assert.match(await book.innerText(),/1 个片刻/);
  const secondHash=await makeBook('另一段海岸',false);assert.notEqual(secondHash,firstHash);assert.equal(await page.locator('[data-moment-id]').count(),0);
  await page.getByRole('link',{name:'返回书架'}).click();await page.locator('.rm-shelf-book').nth(1).waitFor();
  for(const width of [320,390,430]){await ensureWidth(width);const card=await page.locator('.rm-shelf-cover').first().boundingBox(),cta=await page.getByRole('button',{name:'新建手账'}).boundingBox();assert.ok(card.width>100&&cta.height>=44);await shot('book-shelf-'+width);}
  await book.click();assert.equal(new URL(page.url()).hash,firstHash);await page.locator('[data-moment-id]').first().waitFor();
  await page.getByRole('button',{name:'写入片刻'}).click();
  await page.locator('#jx-media-files').setInputFiles(fileURLToPath(new URL('../public/images/v13/blue-moon-valley.jpg',import.meta.url)));
  await page.locator('#jx-moment-form textarea[name=text]').fill('湖面上的倒影');
  await page.locator('#jx-moment-form .sx-capture-save').click();
  await page.locator('[data-collection-preview].has-photos img').first().waitFor();await shot('book-photo-cover');
  await page.getByRole('link',{name:'返回书架'}).click();
  await page.locator('.rm-shelf-book').filter({hasText:'海风经过大理'}).locator('.rm-shelf-cover img').first().waitFor();
  await shot('book-photo-shelf');
  await page.getByRole('link',{name:'所有片刻',exact:true}).click();
  await page.locator('#rm-guest-query').fill('倒影');await page.locator('#jx-device-search button').click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-moment-id]').length===1);
  assert.match(await page.locator('[data-moment-id]').innerText(),/湖面上的倒影/);
  assert.deepEqual(cloudWrites,[],'device journal must never issue cloud writes');
 });
 await f.step('设备手账中的实际视频首帧在选择、保存和刷新后三次可解码',async()=>{
  await page.getByRole('link',{name:'返回书架'}).click();
  await page.locator('.rm-shelf-book').filter({hasText:'另一段海岸'}).click();
  await page.getByRole('button',{name:'写入片刻'}).click();
  await page.locator('#jx-media-files').setInputFiles(fileURLToPath(new URL('./fixtures/first-frame-red-then-blue.mp4',import.meta.url)));
  async function checkPoster(selector){const player=page.locator(selector).first();await player.waitFor();assert.ok(await player.evaluate(async el=>{const img=new Image();img.src=el.poster;await img.decode();const c=document.createElement('canvas');c.width=1;c.height=1;const ctx=c.getContext('2d');ctx.drawImage(img,0,0,1,1);const rgb=ctx.getImageData(0,0,1,1).data;return img.naturalWidth>0&&rgb[0]>215&&rgb[1]<35&&rgb[2]<35;}));}
  await checkPoster('dialog video[poster]');await page.locator('#jx-moment-form textarea').fill('这段短片');await page.locator('#jx-moment-form .sx-capture-save').click();
  await checkPoster('.jx-note video[poster]');await page.reload();await checkPoster('.jx-note video[poster]');await shot('book-video-first-frame');
  assert.deepEqual(cloudWrites,[]);
 });
 await f.step('登录账号从空书架建本，服务器验证写入归属，访客数据不串入',async()=>{
  await page.goto(f.base+'/companion.html');await page.locator('#account [name=username]').fill('书架验收'+Date.now());await page.locator('#account [name=password]').fill(crypto.randomUUID());await page.locator('#account [name=register]').click();await page.waitForFunction(()=>document.getElementById('identity')?.textContent.includes('书架验收'));
  await page.goto(f.base+'/#journeys');await page.getByRole('button',{name:'新建手账'}).waitFor();assert.equal(await page.locator('.rm-shelf-book').count(),0);
  await makeBook('高原日记',false);await writeNote('湖边的晚霞');
  const books=await f.api('/journeys?limit=24');const remote=(await books.json()).items.find(b=>b.title==='高原日记');assert.ok(remote);
  await page.waitForFunction(async id=>{const response=await fetch('/api/v1/journeys/'+id+'/moments?limit=24');return response.ok&&(await response.json()).items.some(m=>m.text==='湖边的晚霞'&&m.journey_id===id);},remote.id);
  await page.reload();await page.getByText('湖边的晚霞',{exact:true}).first().waitFor();
 });
 await f.finish();
}catch(error){console.error("UI:",(await page.locator("body").innerText()).slice(-2200));throw error;}finally{await f.close();fs.mkdirSync(new URL('../deliverables/reports/',import.meta.url),{recursive:true});fs.writeFileSync(new URL('../deliverables/reports/journal-web-2.0.3.json',import.meta.url),JSON.stringify(f.report,null,2));}


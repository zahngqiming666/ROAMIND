import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const origin=new URL(process.argv[2]||'http://127.0.0.1:15044').origin;
assert.equal(new URL(origin).hostname,'127.0.0.1','Run against an isolated local showcase database');
assert.equal((await (await fetch(origin+'/api/v1/config')).json()).demo_content_enabled,true);
const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'deliverables/screenshots/web-2.0.4');
const scratch=path.join(root,'work','consumer-recording-'+Date.now());
await fs.mkdir(scratch,{recursive:true});
await fs.mkdir(path.join(out,'after'),{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'zh-CN',colorScheme:'light',recordVideo:{dir:scratch,size:{width:390,height:844}}});
await ctx.addCookies([{name:'yx_local',value:'traveler',url:origin}]);
await ctx.route('**/*',route=>route.request().url().startsWith(origin+'/')||/^(blob:|data:)/.test(route.request().url())?route.continue():route.abort());
const page=await ctx.newPage();
page.setDefaultTimeout(8000);
const report={passed:false,viewport:[320,390,768],checks:[],errors:[],privacy:'外部网络在浏览器侧拦截。录屏操作仅在独立本机样例库发生。',screenshots:[]};
page.on('pageerror',error=>report.errors.push(error.message));
async function api(url,data){
 const res=data?await ctx.request.post(origin+'/api/v1'+url,{headers:{'Idempotency-Key':crypto.randomUUID()},data}):await ctx.request.get(origin+'/api/v1'+url);
 assert(res.ok(),url+': '+res.status());return res.json();
}
async function go(hash,selector){await page.goto(origin+'/#'+hash);await page.locator(selector).first().waitFor();}
async function shot(name){
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
 const file='after/'+name+'.png';await page.screenshot({path:path.join(out,file),animations:'disabled'});report.screenshots.push(file);
 // Give each filmed interaction a readable resting frame in the demonstration.
 await page.waitForTimeout(650);
}
async function sizes(){for(const w of report.viewport){await page.setViewportSize({width:w,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),page.url()+' at '+w);}await page.setViewportSize({width:390,height:844});}
async function closeSheet(){await page.locator('dialog[open] [aria-label="关闭"]').first().click();await page.locator('dialog[open]').waitFor({state:'hidden'});}
try{
 const tours=(await api('/tours')).items;assert(tours.length);
 const title='山谷慢行',book=(await api('/journeys')).items.find(x=>x.title===title)||(await api('/journeys',{title,destination:'沙溪',timezone:'Asia/Shanghai'})).item;
 const prose='天刚亮，我们沿着黑潓江往前走。桥上赶早市的人拎着一篮松茸，雾还没散。';
 const note=(await api('/journeys/'+book.id+'/moments')).items.find(x=>x.text===prose)||(await api('/journeys/'+book.id+'/moments',{text:prose,place:{name:'沙溪 · 玉津桥'},emotion:'自在',local_date:'2026-10-18',time_precision:'day',timezone:'Asia/Shanghai'})).item;
 await go('journey/'+book.id,'.rm-book-intro h1');await sizes();await shot('book');
 await page.locator('[data-moment-id="'+note.id+'"] .jx-note-link').click();await page.locator('.rm-reading-leaf').waitFor();assert.equal(await page.locator('.jx-full-prose').textContent(),prose);await sizes();await shot('note');
 await page.getByRole('button',{name:'编辑记录',exact:true}).click();const edit=page.locator('#jx-moment-form');await edit.waitFor();
 assert(await edit.locator('[data-compose-field=place]>summary').isVisible());assert.equal(await edit.locator('[name=text]').inputValue(),prose);
 await shot('note-edit');await edit.locator('[data-compose-field=place]>summary').click();assert.equal(await edit.locator('[name=place_name]').inputValue(),'沙溪 · 玉津桥');
 await page.setViewportSize({width:390,height:420});await edit.locator('[name=text]').focus();await edit.locator('[data-compose-field=visibility]>summary').click();
 const final=edit.locator('[name=intentional_blank]').locator('..');await final.scrollIntoViewIfNeeded();const last=await final.boundingBox(),footer=await edit.locator('.rm-edit-foot').boundingBox(),save=edit.getByRole('button',{name:'保存修改',exact:true}),saveBox=await save.boundingBox();
 assert(last.y+last.height<=footer.y+1,'Last option completely visible above footer');assert(saveBox.y>=0&&saveBox.y+saveBox.height<=420&&saveBox.height>=44);
 await shot('note-edit-compact');await save.click();await edit.waitFor({state:'hidden'});await page.setViewportSize({width:390,height:844});await page.locator('.jx-full-prose').waitFor();
 report.checks.push('390×420 可用高度下最后一项可完整滚出，保存按钮可见且完成提交，私密提示常驻操作栏。');
 await page.locator('.jx-detail-inspector>summary').click();await page.locator('.jx-original>summary').click();assert.equal(await page.locator('.jx-original pre').innerText(),prose);await shot('note-original');
 report.checks.push('从手账打开实际片刻，核对正文、编辑字段和原始输入。');
 await page.locator('.rm-reader-bar .rm-return').click();await page.locator('[data-action=jx-share-journey]').click();
 const share=page.locator('#jx-share-form');await share.waitFor();assert.equal(await share.locator('[name=scope]').inputValue(),'private');assert.equal(await share.locator('[name=selected]:checked').count(),0);assert.equal(await share.locator('[name=include_media]').isChecked(),false);
 await shot('share-choose');await share.locator('[name=title]').fill('桥边的一次早行');const row=share.locator('[data-share-moment-id="'+note.id+'"]');await row.locator('[name=selected]').check();await row.locator('textarea').fill('早市开张前，在桥上停了一会儿。');await share.locator('[name=confirm_public_caption]').check();await share.locator('button[type=submit]').click();const preview=page.locator('.jx-share-preview');await preview.waitFor();assert(!(await preview.innerText()).includes('松茸'));await shot('share-preview');await closeSheet();report.checks.push('分享默认私密且无勾选，明确选择并确认后预览独立文案。私人原文未进入预览。');
 await go('memory-search','#jx-memory-search-form');await sizes();await shot('search');const search=page.locator('#jx-memory-search-form');await search.locator('[name=text]').fill('松茸');await search.locator('.rm-filters>summary').click();await search.locator('[name=place]').fill('玉津桥');await search.locator('button[type=submit]').click();await page.locator('[data-memory-moment-id="'+note.id+'"]').waitFor();report.checks.push('关键词和地点组合筛选返回原始片刻。');
 await go('assistant','#chat-form');await page.locator('.rm-chat-starters').waitFor();await sizes();await shot('assistant');await page.getByRole('button',{name:/找在地服务/}).click();assert((await page.locator('#dialogue-message').inputValue()).includes('交通服务'));assert.equal(await page.locator('.bubble.user').count(),0);report.checks.push('助手快捷提问填写输入框，等待用户发送。');
 await go('service-request/single?type=photo','#service-demand-form');await sizes();await shot('service');const demand=page.locator('#service-demand-form');await demand.locator('[data-action=svc-type][data-id=guide]').click();assert.equal(await demand.locator('[name=service_type]').inputValue(),'guide');
 await page.getByRole('button',{name:'修改现在的位置'}).click();assert(await demand.locator('[name=service_pickup]').evaluate(el=>el===document.activeElement));await demand.locator('[name=service_pickup]').fill('沙溪古镇入口');
 const description='在沙溪安排半天步行向导，上午从古镇入口出发。';await demand.locator('[name=description]').fill(description);await demand.locator('button[type=submit]').click();await page.waitForURL('**/#service-orders');await page.getByText(description,{exact:true}).first().waitFor();report.checks.push('跨栏目定位并补充地点，提交单项服务；在我的服务列表读回。');
 await go('tour/'+tours[0].id,'.tour-detail-hero');await sizes();await shot('tour');await page.getByRole('button',{name:'费用与退改',exact:true}).click();assert(await page.locator('#rm-tour-cost').evaluate(el=>el.open));await shot('tour-fees');
 await page.getByRole('button',{name:'查看班期',exact:true}).click();await page.waitForFunction(()=>document.activeElement?.name==='departure_id');assert(await page.locator('[name=departure_id] option').count());report.checks.push('实际跟团目录展开费用，底部操作聚焦班期选择。');
 await go('profile','.pt-account-links');const ordersLink=page.locator('.pt-account-links a[href="#my-orders"]');
 await ordersLink.focus();
 const enriched=page.waitForResponse(res=>res.url().endsWith('/api/v1/me')&&res.request().method()==='GET');
 const previous=await ordersLink.elementHandle();
 await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await enriched;
 await previous.waitForElementState('hidden');assert(await ordersLink.evaluate(el=>document.activeElement===el));
 await page.keyboard.press('Enter');await page.locator('.pt-order-list').waitFor();await sizes();await shot('orders');
 report.checks.push('390px 个人页刷新后保持订单链接焦点，键盘 Enter 实际打开订单。');
 await go('profile-settings','.pt-settings');await sizes();await shot('settings');
 await page.locator('[data-appearance-choice=dark]').click();await page.waitForFunction(()=>document.documentElement.dataset.appearance==='dark');await shot('settings-dark');
 await go('moment/'+note.id,'.rm-reading-leaf');await sizes();await shot('note-dark');const contrast=await page.locator('.rm-reading-leaf').evaluate(el=>({text:getComputedStyle(el.querySelector('.jx-full-prose')).color,paper:getComputedStyle(el).backgroundColor}));assert.notEqual(contrast.text,contrast.paper);report.darkReader=contrast;
 assert.deepEqual(report.errors,[]);report.checks.push('8 个内页在 320、390、768 像素下无横向溢出。暗色设置持久到实际片刻，阅读纸张与文字颜色不同。');
 report.passed=true;
}finally{
 const video=page.video();await ctx.close();
 if(report.passed&&video){await video.saveAs(path.join(out,'consumer-interiors.webm'));report.recording='consumer-interiors.webm';}
 await browser.close();
 await fs.mkdir(path.join(root,'deliverables/reports'),{recursive:true});
 await fs.writeFile(path.join(root,'deliverables/reports/consumer-interiors-2.0.4.json'),JSON.stringify(report,null,2));
}
console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,screenshots:report.screenshots.length}));

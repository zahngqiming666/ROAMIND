import {waitForApplication,reveal,clickControl} from './application-browser-controls.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {browserFixture} from './journey-browser-fixture.mjs';

const f=await browserFixture('batch5',4346),a={page:f.page,api:f.api,context:f.context},b=await f.identityContext('other'),outsider=await f.identityContext('admin');
const people={a:(await (await a.api('/me')).json()).customer,b:(await (await b.api('/me')).json()).customer};
const title='共同旅程验收 · 不是真实旅行';let journey,invitation,member,companion,bPrivate,bShared,aPrivate,aShared;
const json=async(client,route,options)=> (await client.api(route,options)).json();
async function poll(read,valid,message){for(let i=0;i<100;i++){const value=await read();if(valid(value))return value;await new Promise(resolve=>setTimeout(resolve,100));}assert.fail(message);}
async function goto(client,route,screen){const page=client.page;if(await page.locator('dialog[open]').count())await page.locator('dialog[open] [aria-label="关闭"]').click();await page.goto(f.base+'/#'+route);await waitForApplication(page,route);if(screen)await page.locator(`[data-journey-screen="${screen}"]`).waitFor();}
async function members(){await goto(a,'journey/'+journey.id,'journey');await clickControl(a.page.locator('[data-action="jx-members"]'));await a.page.locator('.jx-members-panel').waitFor();}
async function invite(role='editor'){
 await members();const form=a.page.locator('#jx-invite-form');await form.locator('[name="target_customer_id"]').fill(people.b.id);await form.locator('[name="role"]').selectOption(role);
 const pending=a.page.waitForResponse(response=>response.url().endsWith('/journeys/'+journey.id+'/invitations')&&response.request().method()==='POST');await form.locator('button[type="submit"]').click();
 const response=await pending;assert.equal(response.status(),200,await response.text());const result=await response.json();assert.equal(result.item.target_customer_id,people.b.id);assert.equal(result.item.role,role);return result.item;
}
async function accept(invite){await goto(b,'journey-invite/'+invite.id);await b.page.locator('[data-invitation-id="'+invite.id+'"]').waitFor();const response=b.page.waitForResponse(value=>value.url().endsWith('/journey-invitations/'+invite.id+'/accept')&&value.request().method()==='POST');await b.page.locator('[data-action="jx-invite-accept"]').click();assert.equal((await response).status(),200);await poll(()=>json(b,'/journeys/'+journey.id),data=>!!data.item,'Invitation becomes a real membership');}
async function record(client,text,{shared=false,photo=false}={}){
 await goto(client,'journey/'+journey.id,'journey');await client.page.locator('.yx-record[data-action="jx-record"]').click();const form=client.page.locator('#jx-moment-form');await form.waitFor();
 await form.locator('[name="text"]').fill(text);assert.equal(await form.locator('[name="visibility"][value="private"]').isChecked(),true);
 if(shared){await reveal(form.locator('[name="visibility"][value="members"]'));await form.locator('[name="visibility"][value="members"]').check();}
 if(photo)await form.locator('#jx-media-files').setInputFiles({name:'shared-test-photo.jpg',mimeType:'image/jpeg',buffer:readFileSync(path.join(f.root,'public/images/v13/shaxi-old-town.jpg'))});
 await form.locator('button[type="submit"]').click();await form.waitFor({state:'hidden'});
 const data=await poll(()=>json(client,'/moments'),data=>data.items.some(item=>item.text===text&&(!photo||item.media_ids.length===1)),'The new authored record reaches the cloud');return data.items.find(item=>item.text===text);
}
async function shot(client,name){await client.page.locator('#toast.show').waitFor({state:'hidden'});const filename=path.join(f.directory,name+'.png');await client.page.screenshot({path:filename,fullPage:true});f.report.screenshots.push(path.relative(f.root,filename).replaceAll('\\','/'));}

try{
 await f.step('a directed invitation is a scoped request, never a public pass to private records',async()=>{
  journey=(await json(a,'/journeys',{method:'POST',body:{title,color:'ocean'}})).item;
  aPrivate=(await json(a,'/journeys/'+journey.id+'/moments',{method:'POST',body:{text:'甲的私人原话，同行也不能看'}})).item;
  aShared=(await json(a,'/journeys/'+journey.id+'/moments',{method:'POST',body:{text:'甲明确分享给本程同行的话',visibility:'members'}})).item;
  invitation=await invite();await outsider.api('/journey-invitations/'+invitation.id,{status:404});await outsider.api('/journeys/'+journey.id,{status:404});
  await goto(outsider,'journey-invite/'+invitation.id);await outsider.page.locator('main:not(.loading)').waitFor();assert.doesNotMatch(await outsider.page.locator('main').innerText(),new RegExp(title));
  await b.api('/journeys/'+journey.id,{status:404});await accept(invitation);
  const listed=await json(b,'/journeys/'+journey.id+'/moments');assert.ok(listed.items.some(item=>item.id===aShared.id));assert.ok(!listed.items.some(item=>item.id===aPrivate.id));await b.api('/moments/'+aPrivate.id,{status:404});
 });
 await f.step('each author chooses private or members visibility and owns their text and media',async()=>{
  bPrivate=await record(b,'乙的原文默认只给自己');bShared=await record(b,'乙明确给同行看的照片与文字',{shared:true,photo:true});
  assert.equal(bPrivate.visibility,'private');assert.equal(bShared.visibility,'members');await a.api('/moments/'+bPrivate.id,{status:404});
  assert.equal((await json(a,'/moments/'+bShared.id)).item.text,bShared.text);await a.api('/journey-media/'+bShared.media_ids[0]+'/content');
  await goto(a,'moment/'+bShared.id,'moment');assert.equal(await a.page.locator('[data-action="jx-edit-moment"]').count(),0);
  await a.api('/moments/'+bShared.id,{method:'PATCH',body:{version:bShared.version,text:'创建者不能代改'},status:404});await a.api('/moments/'+bShared.id,{method:'DELETE',body:{version:bShared.version},status:404});
  assert.equal((await json(b,'/moments/'+bShared.id)).item.original_text,bShared.text);
 });
 await f.step('a companion name links to an account only after that person explicitly agrees',async()=>{
  await members();await a.page.getByText('同行名字与账号关联',{exact:true}).click();const form=a.page.locator('#jx-companion-form');await form.locator('[name="name"]').fill('熟悉的朋友');await form.locator('[name="target_customer_id"]').selectOption(people.b.id);
  const created=a.page.waitForResponse(response=>response.url().endsWith('/journeys/'+journey.id+'/companions')&&response.request().method()==='POST');await form.locator('button[type="submit"]').click();const response=await created;assert.equal(response.status(),200);companion=(await response.json()).item;
  assert.equal(companion.customer_id,null);assert.equal(companion.status,'pending');await outsider.api('/journey-companions/'+companion.id,{status:404});
  await goto(b,'journey-invites');await b.page.locator('.jx-companion-row[data-companion-id="'+companion.id+'"]').waitFor();
  const accepted=b.page.waitForResponse(response=>response.url().endsWith('/journey-companions/'+companion.id+'/accept')&&response.request().method()==='POST');await b.page.locator('[data-action="jx-companion-accept"][data-id="'+companion.id+'"]').click();assert.equal((await accepted).status(),200);
  const linked=(await json(a,'/journey-companions/'+companion.id)).item;assert.equal(linked.customer_id,people.b.id);assert.equal(linked.status,'accepted');await a.api('/moments/'+bPrivate.id,{status:404});
 });
 await f.step('viewer roles block writes in both the interface and the service',async()=>{
  member=(await json(a,'/journeys/'+journey.id+'/members')).items.find(item=>item.customer_id===people.b.id);await members();
  for(const width of [1440,768,390]){await a.page.setViewportSize({width,height:1000});assert.ok(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await shot(a,'members-'+width);}
  await a.page.setViewportSize({width:1440,height:1000});
  await a.page.locator('[data-action="jx-member-role"][data-id="'+member.id+'"]').click();const form=a.page.locator('#jx-member-role-form[data-member-id="'+member.id+'"]');await form.locator('[name="role"]').selectOption('viewer');await form.locator('button[type="submit"]').click();
  await poll(()=>json(b,'/journeys/'+journey.id),result=>result.role==='viewer','Role change takes effect');await goto(b,'journey/'+journey.id,'journey');
  assert.equal(await b.page.locator('main [data-action="jx-record"]').count(),0);
  await b.api('/journeys/'+journey.id+'/moments',{method:'POST',body:{text:'查看者不应写入'},status:404});
  await goto(b,'moment/'+bPrivate.id,'moment');await b.page.locator('[data-action="jx-edit-moment"]').click();const ownForm=b.page.locator('#jx-moment-form');await ownForm.locator('[name="text"]').fill('成为查看者后，仍能管理自己的原文');await ownForm.locator('button[type="submit"]').click();await ownForm.waitFor({state:'hidden'});
  const own=await poll(()=>json(b,'/moments/'+bPrivate.id),result=>result.item.text==='成为查看者后，仍能管理自己的原文','The author keeps personal editing rights');assert.equal(own.item.original_text,bPrivate.text);
  member=(await json(a,'/journeys/'+journey.id+'/members')).items.find(item=>item.id===member.id);
  await a.api('/journeys/'+journey.id+'/members/'+member.id,{method:'PATCH',body:{version:member.version,role:'editor'}});
 });
 await f.step('removal withdraws shared text, media and companion access while preserving personal originals',async()=>{
  await members();await a.page.locator('[data-action="jx-member-remove"][data-id="'+member.id+'"]').click();await a.page.locator('[data-action="jx-member-remove-confirm"]').click();
  await poll(()=>json(a,'/journeys/'+journey.id+'/members'),result=>!result.items.some(item=>item.customer_id===people.b.id&&item.status==='active'),'The member is removed');
  await b.api('/journeys/'+journey.id,{status:404});await b.api('/moments/'+aShared.id,{status:404});await a.api('/moments/'+bShared.id,{status:404});await a.api('/journey-media/'+bShared.media_ids[0]+'/content',{status:404});
  const own=(await json(b,'/moments/'+bShared.id)).item;assert.equal(own.original_text,bShared.text);assert.equal(own.visibility,'private');await b.api('/journey-media/'+bShared.media_ids[0]+'/content');
  const revokedLink=(await json(a,'/journey-companions/'+companion.id)).item;assert.equal(revokedLink.status,'revoked');assert.equal(revokedLink.customer_id,null);
  await goto(b,'moments','moments');assert.match(await b.page.locator('main').innerText(),/乙的原文默认只给自己|乙明确给同行看的照片与文字/);assert.doesNotMatch(await b.page.locator('main').innerText(),/甲明确分享给本程同行的话/);
 });
 await f.step('rejoining cannot silently re-publish the authors previous shared records',async()=>{
  invitation=await invite();await accept(invitation);await a.api('/moments/'+bShared.id,{status:404});assert.equal((await json(b,'/moments/'+bShared.id)).item.visibility,'private');
  await goto(b,'journey/'+journey.id,'journey');await clickControl(b.page.locator('[data-action="jx-members"]'));await b.page.locator('.jx-members-panel').waitFor();
  await b.page.locator('[data-action="jx-journey-leave"]').click();await b.page.locator('[data-action="jx-journey-leave-confirm"]').click();
  await poll(()=>json(b,'/journeys'),result=>!result.items.some(item=>item.id===journey.id),'Leaving withdraws the container');assert.equal((await json(b,'/moments/'+bPrivate.id)).item.original_text,bPrivate.text);
 });
 await f.step('member management and received invitations remain usable at three viewport widths',async()=>{
  invitation=await invite('viewer');await goto(b,'journey-invite/'+invitation.id);await b.page.locator('[data-invitation-id]').waitFor();
  for(const width of [1440,768,390]){await b.page.setViewportSize({width,height:1000});assert.ok(await b.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await shot(b,'directed-invitation-'+width);}
  await b.page.locator('[data-action="jx-invite-decline"]').click();await poll(()=>json(b,'/journey-invitations/'+invitation.id),result=>result.item.status==='declined','Declining never creates membership');
  const revoked=await invite();await goto(a,'journey-invite/'+revoked.id);await a.page.locator('[data-action="jx-invite-revoke"]').click();await poll(()=>json(a,'/journey-invitations/'+revoked.id),result=>result.item.status==='revoked','Issuer revocation is persisted');
  await b.api('/journey-invitations/'+revoked.id+'/accept',{method:'POST',body:{version:revoked.version},status:409});
 });
 await f.finish();
}catch(error){f.report.error=error.stack;try{await shot(a,'failure-owner');await shot(b,'failure-invitee');}catch{}throw error;}finally{await f.close();}

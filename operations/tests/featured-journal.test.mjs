import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {serviceFixture} from '../../tests/service-fixture.mjs';

const admin='/desk/featured-journal',publicPath='/travel/featured-journal';
test('只有平台运营管理员能保存、发布和撤回，客户端固定读取分享时的行程与媒体',async()=>{
  const f=await serviceFixture({providers:0});
  try{
    const get=async(q='')=>{const {item,revision}=await f.call(publicPath+q,'GET',{},'traveler');return {item,revision}};
    assert.deepEqual(await get(),{item:null,revision:null});
    await f.call(admin,'GET',{},'customer',403);
    f.env.ROAMIND_DEMO_CONTENT='true';
    const {draft,version}=await f.call(admin),{item:seed}=await get();
    assert.deepEqual(draft,seed);assert.equal(version,0);assert.equal(seed.pages.length,5);
    assert.equal(seed.pages[0].motion.kind,'video');assert.equal(seed.pages[2].motion.kind,'live');assert.ok(seed.pages[1].audio);
    const assets=[draft.cover,...draft.pages.flatMap(p=>[p.image,p.audio,p.motion?.src,p.motion?.overlay]),...draft.plan.routes.map(r=>r.image)].filter(Boolean);
    for(const asset of assets){const bytes=await readFile(new URL('../../public'+asset,import.meta.url));assert.ok(bytes.length>100)}
    draft.plan.title='向湖岸出发';draft.pages[1].title='云南鸟鸣';draft.plan.itinerary.entries[0].place='会合广场';
    await f.call(admin,'PUT',{version,item:draft},'customer',403);
    let response=await f.call(admin,'PUT',{version,item:draft});
    assert.equal((await get()).item.plan.title,seed.plan.title);
    await f.call(admin,'PUT',{version:0,item:draft},'test-admin',409);
    const publish=(v)=>f.call(admin+'/publication','POST',{version:v,action:'publish'});
    response=await publish(response.version);
    const first=response.publishedRevision;const live=await get();
    assert.equal(live.revision,first);assert.equal(live.item.pages[1].title,'云南鸟鸣');assert.equal(live.item.plan.itinerary.entries[0].place,'会合广场');
    const bad=structuredClone(draft);bad.pages[0].image='javascript:alert(1)';await f.call(admin,'PUT',{version:response.version,item:bad},'test-admin',422);
    bad.pages[0]=draft.pages[0];bad.plan.itinerary.entries[0].dayId='missing';await f.call(admin,'PUT',{version:response.version,item:bad},'test-admin',422);
    draft.plan.title='第二版';response=await f.call(admin,'PUT',{version:response.version,item:draft});response=await publish(response.version);
    assert.equal((await get('?revision='+first)).item.plan.title,'向湖岸出发');
    assert.equal((await get()).item.plan.title,'第二版');
    const last=response.publishedRevision;
    await f.call(admin+'/publication','POST',{version:response.version,action:'withdraw'});
    for(const query of ['', '?revision=0','?revision='+first,'?revision='+last])assert.deepEqual(await get(query),{item:null,revision:null});
    assert.equal((await f.call(admin)).draft.plan.title,'第二版');
    f.env.ROAMIND_DEMO_CONTENT='false';
    await f.call(admin,'PUT',{version:(await f.call(admin)).version,item:draft},'test-admin',422);
  }finally{f.close()}
});

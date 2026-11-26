import test from 'node:test';
import assert from 'node:assert/strict';
import {serviceFixture} from '../../tests/service-fixture.mjs';
import {handleApi} from '../../server/api.js';

const pixels = 'UklGRjwAAABXRUJQVlA4IDAAAADwAQCdASoMAAgAAcAsJaACdLoB+AAETAAA/vFNr/ylXgsbo8//OIvziL84i/83AAA=';
const cover = {base64:pixels, credit:'测试摄影', rights_confirmed:true};

test('项目经理送审封面，仅发布版本能读，企业失效或撤下立即关闭图片路径', async () => {
  const f = await serviceFixture({mode:'company'});
  try {
    const [owner, other] = f.suppliers;
    const desk = '/desk/' + owner.id;
    const fields = {version:0,name:'湖畔',destination:'大理',overview:'项目资料',address:'村口',hours:'09:00',experiences:'摄影'};
    const save = (body, status = 200, user = owner.persona) => f.call(desk+'/profile','PUT',{...fields,...body},user,status);
    const getImage = path => handleApi(new Request('http://test.local'+path),f.env);
    await save({cover:{...cover,rights_confirmed:false}},422);
    await save({cover:{...cover,base64:'bm90LXBob3Rv'}},422);
    await save({cover},403,other.persona);
    const bare=Buffer.from(pixels,'base64');
    const metadata=Buffer.from('ICCP\x04\0\0\0test','latin1');
    const extended=Buffer.concat([bare.subarray(0,12),metadata,bare.subarray(12)]);
    extended.writeUInt32LE(extended.length-8,4);
    await save({cover:{...cover,base64:extended.toString('base64')}});
    const profile = (await f.call(desk+'/profile','GET',{},owner.persona)).item;
    const url='/api/v1/travel/projects/'+profile.id+'/cover/'+profile.draft.cover.digest;
    assert.equal((await getImage(url)).status,404);
    await f.call(desk+'/review','POST',{version:1,action:'submit'},owner.persona);
    await f.call(desk+'/review','POST',{version:2,action:'publish',note:'核对授权'});
    const published=(await f.call('/travel/projects')).items[0];
    assert.equal(published.image,url);
    assert.equal(published.image_credit,cover.credit);
    assert.ok(!JSON.stringify(published).includes(pixels));
    const response=await getImage(url);
    assert.equal(response.headers.get('content-type'),'image/webp');
    assert.equal(response.headers.get('cache-control'),'private, no-store');
    assert.equal(Buffer.from(await response.arrayBuffer()).toString('base64'),pixels);
    await save({version:3});
    assert.equal((await f.call(desk+'/profile','GET',{},owner.persona)).item.draft.cover.digest,profile.draft.cover.digest);
    await save({version:4,cover:null});
    assert.equal((await getImage(url)).status,200);
    f.db.raw.prepare("UPDATE suppliers SET status='suspended' WHERE id=?").run(owner.id);
    assert.equal((await getImage(url)).status,404);
    f.db.raw.prepare("UPDATE suppliers SET status='active' WHERE id=?").run(owner.id);
    await f.call(desk+'/review','POST',{version:5,action:'withdraw',note:'撤下公开封面'});
    assert.equal((await getImage(url)).status,404);
  } finally { f.close(); }
});


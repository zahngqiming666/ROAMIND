import test from 'node:test';
import assert from 'node:assert/strict';
import {SQLiteD1} from '../../server/sqlite.js';
import {handleApi} from '../../server/api.js';
import {fixture} from '../../tests/v12-fixture.mjs';

test('route illustrations use verified assets and survive legacy itinerary edits', async () => {
  const db = new SQLiteD1();
  try {
    db.migrate(new URL('../../drizzle/', import.meta.url));
    const env = {DB:db, AUTH_MODE:'standalone', LOCAL_DEV:'true'};
    async function call(path, method='GET', body=null, persona='admin', expected=200) {
      const response = await handleApi(new Request('https://test.local/api/v1'+path, {
        method, headers:{'Content-Type':'application/json', 'x-local-persona':persona, 'Idempotency-Key':crypto.randomUUID()},
        ...(body ? {body:JSON.stringify(body)} : {})
      }),env);
      const result = await response.json();
      assert.equal(response.status, expected, JSON.stringify(result));
      return result;
    }

    const {product, asset, itinerary} = await fixture(call);
    const url='/admin/tours/'+product.id;
    const illustrated=structuredClone(itinerary);
    illustrated[0].stops[0].media_asset_id=asset.id;
    const update=(days,version)=>call(url+'/itinerary','PUT',{days,version,reason:'隔离测试的行程编辑'});
    await update(illustrated);
    await update(itinerary);
    assert.equal((await call(url)).itinerary[0].stops[0].media_asset_id,asset.id);
    for(const status of ['reviewing','published'])await call(url+'/status','POST',{status,reason:'隔离测试发布'});
    const read=(await call('/tours/'+product.id,'GET',null,'traveler')).item;
    assert.equal(read.itinerary[0].stops[0].image_url,asset.url);
    assert.match(read.itinerary[0].stops[0].image_credit,/CC BY-SA/);

    await call(url+'/itinerary','PUT',{days:itinerary,version:1,reason:'拒绝过期编辑'},'admin',409);
    const unknown=structuredClone(illustrated);
    unknown[0].stops[0].media_asset_id='missing-asset';
    await call(url+'/itinerary','PUT',{days:unknown,reason:'拒绝未授权素材'},'admin',409);
    assert.equal((await call(url)).itinerary[0].stops[0].media_asset_id,asset.id);
    illustrated[0].stops[0].media_asset_id='';
    await update(illustrated);
    assert.equal((await call(url)).itinerary[0].stops[0].media_asset_id,undefined);
  } finally {
    db.close();
  }
});

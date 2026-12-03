import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source = name => readFileSync(new URL('../miniprogram/'+name,import.meta.url),'utf8');

test('switching sections resumes the reader; selecting the active section returns to its root',()=>{
  const navModule={exports:{}};
  vm.runInNewContext(source('utils/navigation.js'),{module:navModule});
  const {destinations} = navModule.exports;
  const app={globalData:{customer:{id:'owner'},apiBase:'https://example.test'}};
  const module={exports:{}};
  vm.runInNewContext(source('utils/section-history.js'),{module,require:()=>({destinations}),getApp:()=>app});
  const history=module.exports;
  let definition,active,resumed,reset=0;
  const roots=destinations.map(d=>({route:d.path.slice(1),resetNavigationHome(){reset++;}}));
  const read={route:'folio/read',options:{edition:'dianxi',unused:'private'},data:{},navigationSnapshot:()=>({index:2})};
  active=read;
  const wx={
    nextTick:fn=>fn(),pageScrollTo(){},
    switchTab({url,success}) { active=roots.find(root=>'/'+root.route===url); success(); },
    navigateTo({url,success}) {
      assert.equal(url,'/folio/read?edition=dianxi');
      active={...read,restoreNavigationSnapshot:s=>{resumed=s.index;}};
      success();
    }
  };
  vm.runInNewContext(source('custom-tab-bar/index.js'),{
    require:path=>path.endsWith('/navigation')?{destinations}:history,
    Component:c=>{definition=c;},wx,getCurrentPages:()=>[active]
  });
  const choose=index=>definition.methods.choose.call({data:{selected:history.sectionOf(active)},setData(){}},{currentTarget:{dataset:{index}}});
  choose(1); assert.equal(active.route,roots[1].route);
  choose(0); assert.equal(active.route,'folio/read'); assert.equal(resumed,2);
  choose(0); assert.equal(active.route,roots[0].route); assert.equal(reset,1);
  choose(1); choose(0); assert.equal(active,roots[0]);
  active=read; choose(2);
  app.globalData.customer={id:'other'};
  choose(0); assert.equal(active,roots[0]);
});

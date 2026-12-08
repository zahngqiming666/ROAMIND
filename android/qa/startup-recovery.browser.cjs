/* Browser regression for the production watchdogs. Run on the staged client with the
   craft-overhaul browser fixture using ROAMIND_QA_CASES=startup-recovery. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

module.exports=async function startupRecovery(page,{dir}){
  const base=new URL('/',page.url()).href;
  const report=[];
  async function simulate(mode){
    const tab=await page.context().newPage();
    await tab.addInitScript(()=>{
      window.__bootSignals={ready:0,hardFailure:0};
      Object.assign(window.AndroidClient,{
        ready(){__bootSignals.ready++},startupFailed(){__bootSignals.hardFailure++},launchScenePainted(){}
      });
    });
    let release;
    const gate=new Promise(resolve=>{release=resolve});
    let requests=0;
    await tab.route('**/client.js',async route=>{
      if(++requests===1){
        if(mode==='hard-failure'){await route.fulfill({status:404,contentType:'text/plain',body:'missing client'});return}
        await gate;
      }
      await route.continue().catch(()=>{});
    });
    const boot=()=>tab.evaluate(()=>({state:RoamindStartup.state,signals:__bootSignals,ms:Math.round(performance.now())}));
    try{
      await tab.goto(base,{waitUntil:'commit'});
      if(mode==='hard-failure'){
        await tab.waitForFunction(()=>window.RoamindStartup?.state==='error');
        const result=await tab.evaluate(async()=>await RoamindStartup.ready(()=>AndroidClient.ready()));
        assert.equal(result,false);const after=await boot();assert.equal(after.signals.ready,0);assert.equal(after.signals.hardFailure,1);
        await tab.screenshot({path:path.join(dir,'startup-hard-failure.png')});report.push({mode,after});return;
      }
      await tab.getByText('正在打开，可继续等待。',{exact:true}).waitFor({timeout:25000});
      await tab.waitForFunction(()=>performance.now()>16200,null,{timeout:12000});
      const warning=await boot();assert.equal(warning.state,'loading');assert.equal(warning.signals.hardFailure,0);
      await tab.screenshot({path:path.join(dir,'startup-'+mode+'-waiting.png')});
      if(mode==='retry'){
        await tab.locator('[data-launch-retry]').click({noWaitAfter:true});
        await tab.waitForFunction(()=>window.RoamindStartup?.state==='ready',null,{timeout:35000});
        release();assert.ok(requests>=2,'Retry did not request a replacement document');
      }else release();
      await tab.waitForFunction(()=>window.RoamindStartup?.state==='ready',null,{timeout:35000});
      await tab.locator('#roamindLaunch').waitFor({state:'hidden'});
      await tab.locator('#liteDock [data-area=service]').click();
      await tab.waitForFunction(()=>document.querySelector('#liteApp').dataset.view.startsWith('service'));
      const after=await boot();assert.equal(after.signals.ready,1);assert.equal(after.signals.hardFailure,0);
      await tab.screenshot({path:path.join(dir,'startup-'+mode+'-recovered.png')});report.push({mode,warning,after,requests});
    }finally{release();await tab.close()}
  }
  await Promise.all(['late-ready','retry','hard-failure'].map(simulate));
  fs.writeFileSync(path.join(dir,'startup-recovery.json'),JSON.stringify(report,null,2));
};

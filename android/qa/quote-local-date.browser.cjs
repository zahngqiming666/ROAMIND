/* Inspect the actual Canvas footer. A local calendar day can differ from the UTC date. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
module.exports=async function checkQuoteDate(page,{dir}){
 const session=await page.context().newCDPSession(page);
 try{
  await session.send('Emulation.setTimezoneOverride',{timezoneId:'Asia/Shanghai'});
  await page.clock.setFixedTime(new Date('2026-12-31T16:30:00.000Z'));
  const report=await page.evaluate(async()=>{
   const now=new Date(),results=[];
   for(const code of [null,'DALI-2026-0418',0]){
    const proto=CanvasRenderingContext2D.prototype,original=proto.fillText,footer=[];
    proto.fillText=function(value,x,y){
     if(this.canvas.width===960&&this.textAlign==='right'&&y===this.canvas.height-78)footer.push(value);
     return original.apply(this,arguments);
    };
    try{
     const exported=await RoamindShare.renderQuotePNG({title:'报价日期核对',total:180,perPerson:45,people:4,code});
     results.push({code,footer,type:exported.blob.type});
    }finally{proto.fillText=original}
   }
   return {utc:now.toISOString(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,localHour:now.getHours(),localMinute:now.getMinutes(),results};
  });
  assert.equal(report.utc,'2026-12-31T16:30:00.000Z');assert.equal(report.timeZone,'Asia/Shanghai');assert.equal(report.localHour,0);assert.equal(report.localMinute,30);
  assert.deepEqual(report.results.map(c=>c.footer),[['2027-01-01'],['DALI-2026-0418'],['0']]);assert.ok(report.results.every(r=>r.type==='image/png'));
  fs.writeFileSync(path.join(dir,'quote-local-date.json'),JSON.stringify(report,null,2));
 }finally{
  await session.send('Emulation.setTimezoneOverride',{timezoneId:''});await session.detach();
 }
};

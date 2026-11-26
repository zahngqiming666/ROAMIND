// Drive progressive disclosure through the same summary controls as a person.
// Route readiness is explicit because the application retains its previous screen
// while the next authenticated read resolves.
export async function waitForApplication(page,route){
 await page.waitForFunction(route=>{const root=document.querySelector('#youxin-root');return root?.dataset.route==='#'+route&&root.getAttribute('aria-busy')!=='true';},route);
}
export async function reveal(control){
 await control.first().waitFor({state:'attached'});
 const summary=await control.first().evaluate(node=>node.tagName==='SUMMARY');
 const ancestors=control.first().locator(summary?'xpath=parent::details/ancestor::details':'xpath=ancestor::details');
 for(let index=0;index<await ancestors.count();index++){
  const details=ancestors.nth(index);
  if(!await details.evaluate(node=>node.open))await details.locator(':scope > summary').click();
 }
 return control;
}
export async function clickControl(control){await reveal(control);await control.click();}

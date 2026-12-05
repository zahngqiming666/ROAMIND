import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import vm from 'node:vm';
import {auditColors,contrastRatio,luminance,meetsContrast,checkPair} from '../design/color-checks.js';
import {startReviewServer} from '../design/review/serve.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const tokens=()=>JSON.parse(readFileSync(path.join(root,'design/ui-tokens.json'),'utf8'));
const scope={module:{exports:{}}};vm.runInNewContext(readFileSync(path.join(root,'miniprogram/utils/journal-design.js'),'utf8'),scope);const pages=scope.module.exports.pageThemes;
test('WCAG sRGB reference values and threshold decisions never round into a pass',()=>{
 assert.equal(luminance('#000000'),0);assert.equal(luminance('#ffffff'),1);assert.equal(contrastRatio('#000','#fff'),21);assert.equal(contrastRatio('#fff','#000'),21);
 assert.equal(meetsContrast(4.499,4.5),false);assert.equal(meetsContrast(4.5,4.5),true);assert.equal(meetsContrast(NaN,4.5),false);
 const failure=checkPair({id:'near-boundary',foreground:'#777777',background:'#ffffff',required:4.5});assert.equal(failure.pass,false);assert.ok(failure.ratio>4.47&&failure.ratio<4.5);
 assert.throws(()=>contrastRatio('#fff8','#000'));assert.throws(()=>contrastRatio('transparent','#000'));
});
test('current two themes, seven states and nine journal palettes meet every declared pair',()=>{
 const report=auditColors(tokens(),pages);assert.equal(report.pass,true,JSON.stringify(report.failures));assert.equal(report.checks.filter(c=>c.group==='tone').length,28);assert.equal(report.checks.filter(c=>c.group==='journal').length,27);assert.equal(report.checks.filter(c=>c.group==='base').length,26);assert.equal(report.summary.failed,0);
});
test('negative fixtures fail for text, boundaries, missing states and weakened rules',()=>{
 const bad=tokens();bad.tones.error.light.fg=bad.tones.error.light.bg;bad.tones.pending.dark.border=bad.tones.pending.dark.bg;delete bad.tones.warning.light;bad.rules.normalText=1;
 const report=auditColors(bad,pages);assert.equal(report.pass,false);for(const id of ['tone.light.error.text','tone.dark.pending.border','tone.light.warning.text','rules.normalText'])assert.ok(report.failures.some(c=>c.id===id),id);
 const missing=auditColors(tokens(),{});assert.equal(missing.pass,false);assert.ok(missing.failures.some(c=>c.id==='journal.palettes'));
});
test('CLI emits readable and machine-readable reports and exits nonzero for low contrast',()=>{
 const work=mkdtempSync(path.join(tmpdir(),'roamind-ui-audit-'));
 try{
  const goodPath=path.join(work,'good.json'),good=spawnSync(process.execPath,['scripts/audit-ui.mjs','--json',goodPath],{cwd:root,encoding:'utf8',timeout:20000});assert.equal(good.status,0,good.stdout+good.stderr);assert.match(good.stdout,/100\/100/);assert.equal(JSON.parse(readFileSync(goodPath)).generatedAssets.pass,true);
  const bad=tokens();bad.themes.light.ink=bad.themes.light.bg;const input=path.join(work,'tokens.json'),output=path.join(work,'bad.json');writeFileSync(input,JSON.stringify(bad));
  const result=spawnSync(process.execPath,['scripts/audit-ui.mjs','--tokens',input,'--json',output],{cwd:root,encoding:'utf8',timeout:20000});assert.equal(result.status,1);assert.match(result.stdout,/失败 base.light.ink.bg/);const report=JSON.parse(readFileSync(output));assert.equal(report.pass,false);assert.equal(report.colorAudit.failures.find(c=>c.id==='base.light.ink.bg').ratio,1);
 }finally{rmSync(work,{recursive:true,force:true})}
});
test('local review server only exposes the tool allowlist and rejects writes',async()=>{
 const app=await startReviewServer({port:0});
 try{
  const page=await fetch(app.url);assert.equal(page.status,200);assert.match(await page.text(),/内部界面审查/);assert.match(page.headers.get('content-security-policy'),/connect-src 'self'/);
  const tokensResponse=await fetch(app.url+'/design/ui-tokens.json');assert.equal(tokensResponse.status,200);assert.equal((await tokensResponse.json()).version,tokens().version);
  for(const resource of ['/package.json','/server/local.mjs','/design/review/serve.mjs','/../../package.json'])assert.equal((await fetch(app.url+resource)).status,404,resource);
  assert.equal((await fetch(app.url+'/',{method:'POST',body:'do not store'})).status,405);
 }finally{await app.close()}
});

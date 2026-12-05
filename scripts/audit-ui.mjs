import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import {spawnSync} from 'node:child_process';
import {auditColors} from '../design/color-checks.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const options={tokens:path.join(root,'design/ui-tokens.json'),journal:path.join(root,'miniprogram/utils/journal-design.js'),json:path.join(root,'work/ui-audit.json')};
const args=process.argv.slice(2);
if(args.includes('--help')){
 console.log('用法：node scripts/audit-ui.mjs [--json 报告路径] [--tokens token文件] [--journal 手账配色模块]\n检查两套主题、七种状态、九份手账配色及生成资源漂移；失败退出 1，参数/读取错误退出 2。默认报告 work/ui-audit.json。');
 process.exit(0);
}
try{
 for(let i=0;i<args.length;i++){
  const key=args[i].replace(/^--/,'');if(!['json','tokens','journal'].includes(key)||!args[i].startsWith('--')||!args[i+1]||args[i+1].startsWith('--'))throw Error('未知或不完整参数：'+args[i]);
  options[key]=path.resolve(args[++i]);
 }
 const tokens=JSON.parse(await readFile(options.tokens,'utf8')),scope={module:{exports:{}}};
 vm.runInNewContext(await readFile(options.journal,'utf8'),scope,{filename:options.journal,timeout:1000});
 const audit=auditColors(tokens,scope.module.exports.pageThemes);
 const generated=spawnSync(process.execPath,[path.join(root,'scripts/generate-ui-colors.mjs'),'--check'],{cwd:root,encoding:'utf8',timeout:10000});
 const drift={sourceTokens:'design/ui-tokens.json',pass:generated.status===0,exitCode:generated.status,output:[generated.stdout,generated.stderr,generated.error?.message].filter(Boolean).join('\n').trim()};
 const report={schema:'roamind-ui-audit/v1',generatedAt:new Date().toISOString(),inputs:{tokens:path.relative(root,options.tokens),journal:path.relative(root,options.journal)},pass:audit.pass&&drift.pass,colorAudit:audit,generatedAssets:drift,limits:['静态色值通过不代表所有真实页面均符合要求；照片、透明叠层、实际字号、焦点顺序和触控尺寸仍需浏览器与人工复核。','44 CSS px 是本项目控件目标尺寸，不等同于本工具已证明所有页面达到该尺寸。']};
 await mkdir(path.dirname(options.json),{recursive:true});await writeFile(options.json,JSON.stringify(report,null,2)+'\n');
 console.log(`游心 UI 颜色审查：${audit.summary.passed}/${audit.summary.total} 项通过`);
 console.log(`范围：2 套主题 · 7 种状态 · ${audit.scope.journalPalettes} 份手账配色；按未四舍五入值判定。`);
 for(const item of audit.failures)console.log(`失败 ${item.id}：${item.error||((item.ratio!==undefined?String(item.ratio)+' : 1':'实际 '+String(item.actual))+'；要求 ≥ '+String(item.required))}`);
 console.log(`生成资源一致性：${drift.pass?'通过':'失败'}`);if(!drift.pass&&drift.output)console.log(drift.output);
 console.log('JSON 报告：'+options.json);process.exitCode=report.pass?0:1;
}catch(error){console.error('UI 审查未完成：'+error.message);process.exitCode=2}

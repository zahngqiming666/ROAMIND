import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));process.chdir(root);
if(existsSync('.env'))process.loadEnvFile('.env');
const data=resolve(process.env.ROAMIND_DATA||(process.argv.includes('--production')?'work/production':'work/local'));
mkdirSync(data,{recursive:true});
const keyPath=join(data,'model-vault.key');
if(!process.env.ROAMIND_MASTER_KEY){
 try{writeFileSync(keyPath,randomBytes(32).toString('base64'),{flag:'wx',mode:0o600});}catch(e){if(e.code!=='EEXIST')throw e;}
 process.env.ROAMIND_MASTER_KEY=readFileSync(keyPath,'utf8').trim();
}
process.env.DATABASE_PATH||=join(data,'roamind.sqlite');
process.env.PRIVATE_STORAGE_PATH||=join(data,'media');
if(!process.argv.includes('--production'))process.env.LOCAL_ACCOUNT_ENABLED||='true';
if(process.argv.includes('--lan')){process.argv.push('--production');process.env.LISTEN_HOST||='0.0.0.0';}
await import('../server/local.mjs');

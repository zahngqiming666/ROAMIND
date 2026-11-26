import {readFileSync,writeFileSync,copyFileSync,mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
const backup='work/redesign-before-20261107';mkdirSync(backup,{recursive:true});
for(const {file,start,end,text} of JSON.parse(readFileSync('scripts/redesign-root-edits.json','utf8'))){const old=readFileSync(file,'utf8'),a=old.indexOf(start),b=old.indexOf(end,a+start.length);if(a<0||b<0)throw Error('Missing boundary '+start);const saved=path.join(backup,file.replaceAll('/','__'));if(!existsSync(saved))copyFileSync(file,saved);writeFileSync(file,old.slice(0,a)+text+'\n'+old.slice(b));}

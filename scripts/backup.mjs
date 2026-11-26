import {DatabaseSync,backup} from 'node:sqlite';
import {mkdirSync,existsSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export async function backupDatabase(source,destination){
 if(!source||!destination)throw new Error('用法：node scripts/backup.mjs <源数据库> <新备份路径>');
 if(!existsSync(source))throw new Error('源数据库不存在');if(existsSync(destination))throw new Error('备份目标已经存在，拒绝覆盖');
 mkdirSync(path.dirname(path.resolve(destination)),{recursive:true});const sourceDb=new DatabaseSync(source,{readOnly:true});try{await backup(sourceDb,destination);}finally{sourceDb.close();}
 const check=new DatabaseSync(destination,{readOnly:true});let integrity,foreignKeys;try{integrity=check.prepare('PRAGMA integrity_check').get();foreignKeys=check.prepare('PRAGMA foreign_key_check').all();}finally{check.close();}
 if(Object.values(integrity)[0]!=='ok'||foreignKeys.length)throw new Error('备份完整性校验失败');return {backup:path.resolve(destination),integrity:'ok',foreign_key_errors:0};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)console.log(JSON.stringify(await backupDatabase(...process.argv.slice(2))));

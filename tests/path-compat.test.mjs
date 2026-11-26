import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {SQLiteD1} from '../server/sqlite.js';
test('数据库迁移支持含中文、空格和百分号目录的file URL，并保持重复迁移幂等',()=>{
 const directory=mkdtempSync(path.join(tmpdir(),'游心 路径%测试-')),file=path.join(directory,'0000_test.sql'),db=new SQLiteD1();
 try{writeFileSync(file,'CREATE TABLE path_test(id TEXT PRIMARY KEY, value TEXT); INSERT INTO path_test VALUES(\'existing\',\'preserve\');');
 assert.doesNotThrow(()=>db.migrate(pathToFileURL(directory+path.sep)));
 assert.equal(db.raw.prepare('SELECT value FROM path_test').get().value,'preserve');db.migrate(pathToFileURL(directory+path.sep));assert.equal(db.raw.prepare('SELECT count(*) AS n FROM path_test').get().n,1);
 }finally{db.close();unlinkSync(file);rmdirSync(directory)}
});

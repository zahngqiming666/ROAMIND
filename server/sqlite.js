import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
export class SQLiteD1 {
 constructor(filename=':memory:'){if(filename!==':memory:')mkdirSync(path.dirname(path.resolve(filename)),{recursive:true});this.raw=new DatabaseSync(filename);this.raw.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');}
 prepare(sql){const db=this.raw;return {sql,args:[],bind(...args){return {...this,args}},async all(){return {results:db.prepare(sql).all(...this.args)}},async first(){return db.prepare(sql).get(...this.args)||null},async run(){const result=db.prepare(sql).run(...this.args);return {success:true,meta:{changes:Number(result.changes)}}}}}
 async batch(statements){this.raw.exec('BEGIN IMMEDIATE');try{const result=statements.map(s=>{const prepared=this.raw.prepare(s.sql);if(/^\s*(SELECT|WITH)/i.test(s.sql))return {results:prepared.all(...s.args)};const r=prepared.run(...s.args);return {success:true,meta:{changes:Number(r.changes)}}});this.raw.exec('COMMIT');return result}catch(e){this.raw.exec('ROLLBACK');throw e}}
 migrate(directory){if(directory instanceof URL)directory=fileURLToPath(directory);this.raw.exec('CREATE TABLE IF NOT EXISTS _youxin_migrations(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');for(const file of readdirSync(directory).filter(x=>x.endsWith('.sql')).sort()){if(this.raw.prepare('SELECT name FROM _youxin_migrations WHERE name=?').get(file))continue;this.raw.exec('BEGIN IMMEDIATE');try{this.raw.exec(readFileSync(path.join(directory,file),'utf8'));this.raw.prepare('INSERT INTO _youxin_migrations VALUES(?,?)').run(file,new Date().toISOString());this.raw.exec('COMMIT')}catch(e){this.raw.exec('ROLLBACK');throw e}}}
 close(){this.raw.close()}
}

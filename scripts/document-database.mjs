import {writeFileSync} from 'node:fs';
import {SQLiteD1} from '../server/sqlite.js';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);
const db = new SQLiteD1();
try {
  db.migrate(new URL('drizzle/', root));
  const tables = db.raw.prepare("SELECT name, type FROM pragma_table_list WHERE schema='main' AND type IN ('table','virtual') AND name NOT LIKE 'sqlite_%' ORDER BY name").all();
  const migrations = db.raw.prepare('SELECT name FROM _youxin_migrations ORDER BY name').all();
  const lines = ['# 数据库字典', '', '本表由全新内存 SQLite 应用仓库所有迁移后生成。列来自实际数据库，包含迁移登记和虚表。FTS 影子表由 SQLite 管理，未列入业务清单。', '',
    '共 '+migrations.length+' 次迁移，列出 '+tables.length+' 张表及虚表。可用 Node 24.22+ 运行 `node scripts/document-database.mjs` 重新生成。', '',
    '旅行发生时间、当地日期与录入时间分别保存。金额以人民币整数分登记。授权、归属与版本检查由相应业务接口执行。数据表结构不等于接口开放范围。', '',
    '## 表与字段', '', '|表|列（名称、存储类型）|外键|', '|---|---|---|'];
  for (const {name} of tables) {
    const columns = db.raw.prepare('SELECT name,type,pk FROM pragma_table_info(?)').all(name);
    const refs = db.raw.prepare('SELECT "from","table","to" FROM pragma_foreign_key_list(?)').all(name);
    const describe = column => column.name + (column.type ? ' ' + column.type : '') + (column.pk ? ' PK' : '');
    lines.push('| `'+name+'` | '+columns.map(describe).join(' · ')+' | '+refs.map(ref=>ref.from+' → '+ref.table+'.'+ref.to).join(' · ')+' |');
  }
  lines.push('', '## 迁移顺序', '', ...migrations.map(({name})=>'- `drizzle/'+name+'`'), '');
  writeFileSync(fileURLToPath(new URL('docs/DATABASE.md',root)),lines.join('\n'));
  console.log(tables.length+' tables and virtual tables, '+migrations.length+' migrations');
} finally { db.close(); }

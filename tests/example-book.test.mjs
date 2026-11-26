import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
function load(name) {
 const record={exports:{}};
 const file=new URL('../miniprogram/utils/'+name+'.js',import.meta.url);
 runInNewContext(readFileSync(file,'utf8'),{module:record,require:specifier=>load(specifier.replace('./',''))},{filename:file.pathname});
 return record.exports;
}
const model=load('example-book');
test('公开演示手账的跨端相片与文字一致，导出仅含勾选条目',()=>{
 const json=JSON.parse(readFileSync(new URL('../public/example/book.json',import.meta.url)));
 assert.deepEqual(JSON.parse(JSON.stringify(model.book)),json);
 assert.deepEqual(Array.from(model.search('蓝色的湖'),m=>m.id),['lake']);
 assert.equal(model.search('北京冬天的饺子').length,0);
 const html=model.html(model.projection(['lake'],false),{});
 assert.match(html,/把湖水的蓝留下来/);
 for(const row of json.moments){assert.ok(!html.includes(row.privateNote));assert.ok(!html.includes(row.place));}
 assert.doesNotMatch(html,/屋檐底下的早晨|雪线以上|data:image|https:/);
});

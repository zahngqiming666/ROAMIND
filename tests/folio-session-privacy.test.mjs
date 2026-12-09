import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const code=readFileSync(new URL('../miniprogram/field/folio-session.js',import.meta.url),'utf8');
function fixture(){
 const scope={module:{exports:{}}};vm.runInNewContext(code,scope);
 const calls=[],rows=[
  {id:'own-private',author_id:'me',text:'personal secret',visibility:'private',media_ids:['secret-media']},
  {id:'friend-private',author_id:'friend',text:'not shared',visibility:'private'},
  {id:'unmarked',author_id:'me',text:'legacy private'},
  {id:'own-shared',author_id:'me',text:'public to members',visibility:'members',media_ids:['photo']},
  {id:'friend-shared',author_id:'friend',text:'our sunset',visibility:'members',media_ids:['missing']},
  {id:'deleted',author_id:'me',text:'gone',visibility:'members',deleted_at:'2031-01-01'}
 ];
 let duringMedia=()=>{};
 const session=scope.module.exports({request:async(path,method='GET',body)=>{
  calls.push({path,method,body});
  if(path==='/me')return {customer:{id:'me'}};
  if(path.startsWith('/journeys?'))return {items:[{id:'j1',title:'同行',role:'owner'}]};
  if(path.startsWith('/journey-invitations?'))return {items:[]};
  if(path.startsWith('/journeys/j1/moments?'))return {items:structuredClone(rows)};
  if(path==='/journeys/j1/moments'&&method==='POST'){const item={id:'posted-'+rows.length,author_id:'me',...body};rows.push(item);return {item};}
  if(path==='/journeys/j1/folios/me')return {leaves:[]};
  if(path.startsWith('/journeys/j1/members?'))return {items:[],self_role:'owner'};
  if(path==='/journeys/j1/folio-grants')return {items:[]};
  if(path.endsWith('/accept'))return {saved:true};
  if(path.startsWith('/journey-media/')){duringMedia(path);if(path.endsWith('/missing'))throw Error('revoked');return {item:{id:'photo',mime:'image/jpeg',kind:'image',status:'ready',content_url:'/api/v1/journey-media/photo/content'}};}
  throw Error('Unexpected API '+path);
 }});
 return {session,rows,calls,duringMedia:fn=>duringMedia=fn};
}
test('shared pool excludes private, missing-visibility and deleted moments, including the current author',async()=>{
 const f=fixture();await f.session.list();const view=await f.session.open('j1');
 assert.deepEqual(Array.from(view.pool,m=>m.id),['own-shared','friend-shared']);
 assert.deepEqual(Array.from(view.pending,m=>m.id),['own-shared','friend-shared']);
 await assert.rejects(f.session.accept(['own-private']),/共享池/);
 assert.equal(f.calls.filter(c=>c.method==='POST').length,0);
 await f.session.accept(['friend-shared']);assert.deepEqual(Array.from(f.calls.at(-1).body.moment_ids),['friend-shared']);
});
test('new moments stay private unless the user explicitly chooses members',async()=>{
 const f=fixture();await f.session.list();await f.session.open('j1');
 await f.session.post('private by default');assert.equal(f.calls.at(-1).body.visibility,'private');
 assert.equal((await f.session.open('j1')).pool.some(m=>m.text==='private by default'),false);
 await f.session.post('share deliberately',{visibility:'members'});
 assert.equal((await f.session.open('j1')).pool.some(m=>m.text==='share deliberately'),true);
 await assert.rejects(f.session.post('bad choice',{visibility:'public'}),/可见范围/);
});
test('AI input only fetches member media and labels unavailable attachments instead of inventing originals',async()=>{
 const f=fixture();await f.session.list();await f.session.open('j1');const rows=await f.session.sharedMoments({includeMedia:true});
 assert.equal(f.calls.some(c=>c.path.includes('secret-media')),false);
 assert.equal(rows[0].media[0].mime,'image/jpeg');assert.equal(rows[0].media[0].content_url,'/api/v1/journey-media/photo/content');
 assert.deepEqual(Array.from(rows[1].mediaUnavailable),['missing']);assert.equal(rows[1].media.length,0);
});
test('visibility changed during media loading is rechecked before collaborative AI receives text',async()=>{
 const f=fixture();await f.session.list();await f.session.open('j1');f.duringMedia(()=>{f.rows.find(m=>m.id==='own-shared').visibility='private'});
 const rows=await f.session.sharedMoments({includeMedia:true});assert.deepEqual(Array.from(rows,m=>m.id),['friend-shared']);
});
test('local book mapping is origin-scoped, emits a change and refuses an implicit relink',()=>{
 const storage=new Map(),events=[],window={dispatchEvent:e=>events.push(e)},Client={origin:'https://one.example'};
 const scope={window,Client,clean:v=>String(v),localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail}}};
 vm.runInNewContext(readFileSync(new URL('../android/client/folio-room.js',import.meta.url),'utf8'),scope);
 window.ClientFolio.link('local-book','journey-1');assert.equal(window.ClientFolio.linkedJourney('local-book'),'journey-1');
 assert.equal(events[0].type,'roamind:folio-link-changed');assert.equal(events[0].detail.previousJourneyId,'');
 assert.throws(()=>window.ClientFolio.link('local-book','another'),/解除关联/);
 Client.origin='https://two.example';assert.equal(window.ClientFolio.linkedJourney('local-book'),'');
 Client.origin='https://one.example';window.ClientFolio.unlink('local-book');assert.equal(window.ClientFolio.linkedJourney('local-book'),'');assert.equal(events.at(-1).detail.previousJourneyId,'journey-1');
});

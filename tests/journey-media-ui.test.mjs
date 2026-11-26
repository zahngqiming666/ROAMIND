import test from 'node:test';
import assert from 'node:assert/strict';
import {audioDurationLabel} from '../web/journey-media.js';
test('audio card duration comes from decoded metadata and unknown duration is not fabricated',()=>{assert.equal(audioDurationLabel(10.8),'0:10');assert.equal(audioDurationLabel(125),'2:05');assert.equal(audioDurationLabel(Infinity),'时长待读取');assert.equal(audioDurationLabel(NaN),'时长待读取');});
import {momentPayload} from '../web/journey-drafts.js';
const media=await import('../web/journey-media.js').catch(error=>{if(error.code==='ERR_MODULE_NOT_FOUND')return {};throw error;});
const use=name=>{assert.equal(typeof media[name],'function',name+' must exist');return media[name];};
function store(){const rows=new Map();return {put:async row=>{rows.set(row.owner+':'+row.id,structuredClone(row));},get:async(owner,id)=>structuredClone(rows.get(owner+':'+id)||null),list:async(owner,draft)=>[...rows.values()].filter(row=>row.owner===owner&&row.draft_id===draft).map(row=>structuredClone(row)),remove:async(owner,id)=>rows.delete(owner+':'+id)};}
function transport(){let fail=true,initialized=0;const received=new Set(),calls=[];return {calls,received,get initialized(){return initialized;},initialize:async payload=>{initialized++;calls.push(payload);return {item:{id:'asset',status:'uploading'},upload:{id:'asset',received_indices:[...received]},chunk_size:3};},inspect:async()=>({item:{id:'asset',status:'uploading'},upload:{id:'asset',received_indices:[...received]},chunk_size:3}),chunk:async(id,index)=>{calls.push(index);if(index===1&&fail){fail=false;throw new Error('网络中断');}received.add(index);},complete:async()=>({item:{id:'asset',status:'ready'}}),cancel:async id=>calls.push('cancel:'+id)};}

test('media draft retains its Blob and stable identity, scopes every read to the account, and blocks unfinished media-only saves',async()=>{
 const db=store(),queue=use('createUploadQueue')({owner:'a',store:db,transport:transport()}),blob=new Blob(['picture'],{type:'image/png'});
 const row=await queue.add('draft',blob,'自己的照片.png');assert.equal((await db.get('a',row.id)).blob.size,7);
 assert.equal((await db.get('a',row.id)).client_id,row.client_id);assert.deepEqual(await db.list('b','draft'),[]);
 await assert.rejects(()=>queue.readyIds('draft'),/上传/);
});

test('interrupted upload resumes persisted received chunks after rebuilding its controller and binds only verified ready assets',async()=>{
 const db=store(),api=transport(),factory=use('createUploadQueue');let queue=factory({owner:'a',store:db,transport:api});
 const row=await queue.add('draft',new Blob(['abcdefg'],{type:'audio/wav'}),'十秒声音.wav');
 await assert.rejects(()=>queue.upload(row.id),/中断/);assert.equal((await db.get('a',row.id)).status,'failed');
 queue=factory({owner:'a',store:db,transport:api});await queue.upload(row.id);
 assert.equal(api.initialized,1);assert.equal(api.calls.filter(x=>x===0).length,1);assert.deepEqual(await queue.readyIds('draft'),['asset']);
 await queue.forgetDraft('draft');assert.deepEqual(await db.list('a','draft'),[]);
});

test('account change after a late initialization does not upload another chunk or mark media ready',async()=>{
 let active=true,chunks=0;const db=store(),api=transport();api.initialize=async()=>{active=false;return {item:{id:'private',status:'uploading'},upload:{id:'private',received_indices:[]},chunk_size:3};};api.chunk=async()=>chunks++;
 const queue=use('createUploadQueue')({owner:'a',store:db,transport:api,isCurrent:()=>active});const row=await queue.add('draft',new Blob(['abcdef'],{type:'image/png'}),'照片.png');
 await assert.rejects(()=>queue.upload(row.id),/账号/);assert.equal(chunks,0);assert.notEqual((await db.get('a',row.id)).status,'ready');assert.equal((await db.get('a',row.id)).upload_id,'private');assert.deepEqual(await db.list('b','draft'),[]);
});

test('cancellation removes local Blob and releases the unfinished server session without binding it',async()=>{
 const db=store(),api=transport(),queue=use('createUploadQueue')({owner:'a',store:db,transport:api});const row=await queue.add('draft',new Blob(['abcdef'],{type:'video/webm'}),'短片.webm');
 await assert.rejects(()=>queue.upload(row.id));await queue.cancel(row.id);assert.equal(await db.get('a',row.id),null);assert.ok(api.calls.includes('cancel:asset'));assert.deepEqual(await queue.readyIds('draft'),[]);
});

test('cancelling an in-flight initialization waits for its session id and releases the server reservation',async()=>{
 const db=store(),api=transport();let initialized,finish;const started=new Promise(resolve=>initialized=resolve),response=new Promise(resolve=>finish=resolve);
 api.initialize=async()=>{initialized();return response;};
 const queue=use('createUploadQueue')({owner:'a',store:db,transport:api}),row=await queue.add('draft',new Blob(['abc'],{type:'image/png'}),'照片.png');
 const uploading=queue.upload(row.id);await started;const cancelling=queue.cancel(row.id);
 finish({item:{id:'late-session',status:'uploading'},upload:{id:'late-session',received_indices:[]},chunk_size:3});
 await assert.rejects(()=>uploading,/取消/);await cancelling;
 assert.ok(api.calls.includes('cancel:late-session'));assert.equal(await db.get('a',row.id),null);
});

test('removing a ready deduplicated attachment leaves its shared server asset intact',async()=>{
 const db=store(),api=transport();api.initialize=async()=>({item:{id:'already-used',status:'ready'},deduplicated:true});
 const queue=use('createUploadQueue')({owner:'a',store:db,transport:api}),row=await queue.add('draft',new Blob(['abc'],{type:'image/png'}),'照片.png');await queue.upload(row.id);await queue.cancel(row.id);
 assert.equal(await db.get('a',row.id),null);assert.deepEqual(api.calls,[]);
});

test('lost initialization whose server session later expired retries with a new stable client generation',async()=>{
 const db=store(),api=transport(),ids=[];api.initialize=async body=>{ids.push(body.client_id);if(ids.length===1)throw Object.assign(new Error('会话已结束'),{status:409,code:'MEDIA_UPLOAD_TERMINAL'});return {item:{id:'renewed',status:'ready'}};};
 const queue=use('createUploadQueue')({owner:'a',store:db,transport:api}),row=await queue.add('draft',new Blob(['abc'],{type:'image/png'}),'照片.png');await queue.upload(row.id);
 assert.equal(ids.length,2);assert.notEqual(ids[0],ids[1]);assert.deepEqual(await queue.readyIds('draft'),['renewed']);
});

test('private Blob URLs are revoked on scope change and unmount, never reused by another account',()=>{
 const revoked=[],pool=use('createMediaUrlPool')({createObjectURL:()=> 'blob:'+Math.random(),revokeObjectURL:url=>revoked.push(url)});
 pool.scope('a');const one=pool.create('preview',new Blob(['a']));pool.scope('b');assert.deepEqual(revoked,[one]);assert.equal(pool.get('preview'),null);
 const two=pool.create('image',new Blob(['b']));pool.clear();assert.deepEqual(revoked,[one,two]);
});

test('transport uses the private contract and keeps resume and cancellation requests method-correct',async()=>{
 const calls=[],api=use('createMediaTransport')(async(...args)=>{calls.push(args);return {};});
 await api.initialize({client_id:'stable'});await api.inspect('x');await api.chunk('x',2,'YQ==');await api.complete('x');await api.cancel('x');
 assert.deepEqual(calls.map(row=>row.slice(0,2)),[['/journey-media/uploads','POST'],['/journey-media/uploads/x','GET'],['/journey-media/uploads/x/chunks/2','PUT'],['/journey-media/uploads/x/complete','POST'],['/journey-media/uploads/x','DELETE']]);
});

test('verified media alone can form a Moment while empty or invalid media identifiers cannot',()=>{
 assert.deepEqual(momentPayload({text:'',time_precision:'unknown',media_ids:['verified-photo']}).media_ids,['verified-photo']);
 assert.throws(()=>momentPayload({text:'',time_precision:'unknown',media_ids:[]}));
 assert.throws(()=>momentPayload({text:'',time_precision:'unknown',media_ids:[{}]}));
});
test('capture picker separates camera and existing file sources without requesting hardware access',()=>{const html=media.mediaComposerMarkup({compact:true,capture:true}),inputs=[...html.matchAll(/<input\b[^>]*>/g)].map(m=>m[0]),byId=id=>inputs.find(input=>input.includes('id="'+id+'"'));for(const label of ['拍照','上传影像','拍摄视频','录音'])assert.ok(html.includes(label),label);assert.match(byId('jx-camera-photo'),/accept="image\//);assert.match(byId('jx-camera-photo'),/capture="environment"/);assert.match(byId('jx-media-files'),/multiple/);assert.doesNotMatch(byId('jx-media-files'),/capture=|audio\//);assert.match(byId('jx-media-files'),/video\/mp4/);assert.match(byId('jx-media-files'),/image\/jpeg/);assert.match(byId('jx-camera-video'),/accept="video\//);assert.match(byId('jx-camera-video'),/capture="environment"/);assert.equal(byId('jx-video-files'),undefined);assert.match(html,/data-action="jx-media-record"/);assert.equal((html.match(/class="gx-capture-choice(?: |")/g)||[]).length,4);assert.match(media.mediaComposerMarkup(),/audio\/\*/);});
test('audio context requires a real remark or meaningful place and does not accept mood, source label or malformed coordinates',()=>{const check=use('hasAudioContext');assert.equal(check('海边的风',null),true);assert.equal(check('',{name:'洱海'}),true);assert.equal(check('',{latitude:0,longitude:0}),true);for(const place of [null,{}, {name:'   '},{source:'device'},{latitude:100,longitude:20},{latitude:0},{latitude:NaN,longitude:20}])assert.equal(check('  ',place),false);});
test('coordinates manually entered while location permission is pending are preserved',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator');let finish,changed=0;
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{geolocation:{getCurrentPosition(ok){finish=ok;}}}});
 try{
  const nodes={'.jx-media-status':{},'.sx-capture-location':{},'.jx-audio-context':{}},fields={text:{value:''},place_name:{value:''},latitude:{value:''},longitude:{value:''},place_source:{value:''}},form={dataset:{clientId:'manual-coordinate-race'},elements:{namedItem:name=>fields[name]},querySelector:selector=>selector==='.gx-capture-choices'?{}:nodes[selector]||null};
  media.initJourneyMedia({state:{me:{customer:{id:'manual-coordinate-owner'}}},esc:String,toast(){},api:async()=>({limits:{},quota:{available_bytes:1024}})});await media.openMediaComposer(form,[],()=>changed++);
  fields.latitude.value='0';fields.longitude.value='0';const pending=media.captureLocation(form,{automatic:true});finish({coords:{latitude:25.1,longitude:100.2}});const result=await pending;
  assert.equal(result.status,'preserved');assert.equal(fields.latitude.value,'0');assert.equal(fields.longitude.value,'0');assert.equal(changed,0);
 }finally{if(previous)Object.defineProperty(globalThis,'navigator',previous);else delete globalThis.navigator;}
});
test('capture requests location while the media quota response is still pending',async()=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator');let releaseQuota,quotaStarted,opening,locationCalls=0,changed=0,opened=false;const events=[];
 const waitingQuota=new Promise(resolve=>releaseQuota=resolve),quotaEntered=new Promise(resolve=>quotaStarted=resolve);
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{geolocation:{getCurrentPosition(ok){events.push('location');locationCalls++;ok({coords:{latitude:25.1,longitude:100.2}});}}}});
 try{
  const nodes={'.jx-media-status':{},'.sx-capture-location':{},'.jx-audio-context':{}},fields={text:{value:''},place_name:{value:''},latitude:{value:''},longitude:{value:''},place_source:{value:''}},dialog={addEventListener(){events.push('close-guard');}},form={dataset:{clientId:'delayed-quota'},elements:{namedItem:name=>fields[name]},closest:()=>dialog,querySelector:selector=>selector==='.gx-capture-choices'?{}:nodes[selector]||null};
  media.initJourneyMedia({state:{me:{customer:{id:'delayed-quota-owner'}}},esc:String,toast(){},api:async()=>{events.push('quota');quotaStarted();return waitingQuota;}});
  opening=media.openMediaComposer(form,[],()=>changed++).then(()=>{opened=true;});await quotaEntered;
  assert.equal(opened,false,'quota must remain pending during the assertion');assert.equal(locationCalls,1,'quota must not delay the location request');assert.deepEqual(events,['close-guard','location','quota']);assert.equal(fields.latitude.value,'25.1');assert.equal(fields.longitude.value,'100.2');assert.equal(changed,1);
 }finally{releaseQuota({limits:{},quota:{available_bytes:1024}});await opening;if(previous)Object.defineProperty(globalThis,'navigator',previous);else delete globalThis.navigator;}
});
test('recorder constructor and start failures release the acquired microphone stream',async()=>{
 const previousNavigator=Object.getOwnPropertyDescriptor(globalThis,'navigator'),previousRecorder=Object.getOwnPropertyDescriptor(globalThis,'MediaRecorder');
 try{for(const failure of ['permission','constructor','start']){
  let stopped=0;const stream={getTracks:()=>[{stop(){stopped++;}}]};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:{getUserMedia:async()=>{if(failure==='permission')throw Error('permission failed');return stream;}}}});
  Object.defineProperty(globalThis,'MediaRecorder',{configurable:true,value:class {static isTypeSupported(){return true;}constructor(){if(failure==='constructor')throw Error('constructor failed');this.state='inactive';}start(){throw Error('start failed');}stop(){this.state='inactive';}}});
  const nodes={'.jx-media-status':{},'.jx-audio-context':{},'.jx-recording-area':{}},form={dataset:{clientId:failure},querySelector:selector=>nodes[selector]||null};
  media.initJourneyMedia({state:{me:{customer:{id:'recorder-failure-'+failure}}},esc:String,toast(){},api:async()=>({limits:{},quota:{available_bytes:1024}})});await media.openMediaComposer(form);await media.mediaAction({dataset:{action:'jx-media-record'}});
  if(failure==='permission')assert.equal(stopped,0);else assert.ok(stopped>0,failure+' must release the microphone');assert.match(nodes['.jx-media-status'].textContent,/failed/);
 }}finally{if(previousNavigator)Object.defineProperty(globalThis,'navigator',previousNavigator);else delete globalThis.navigator;if(previousRecorder)Object.defineProperty(globalThis,'MediaRecorder',previousRecorder);else delete globalThis.MediaRecorder;}
});
test('audio validation accepts the final preserved country and rejects an explicitly cleared named place',async()=>{
 const fields={text:{value:''},place_name:{value:''},latitude:{value:''},longitude:{value:''},place_source:{value:''}},nodes={'.jx-media-status':{},'.jx-audio-context':{}},form={dataset:{clientId:'normalized-context'},elements:{namedItem:name=>fields[name]},querySelector:selector=>nodes[selector]||null};
 media.initJourneyMedia({state:{me:{customer:{id:'normalized-context-owner'}}},esc:String,toast(){},api:async path=>path.endsWith('/quota')?{limits:{},quota:{available_bytes:1024}}:{item:{mime:'audio/wav'}}});await media.openMediaComposer(form,['existing-audio']);
 const values={text:'',emotion:'平静',time_precision:'unknown',media_ids:['existing-audio'],place_name:'',latitude:'',longitude:''};
 await assert.rejects(()=>media.validateMediaAudioContext(form,values),/位置或备注/);
 const preserved=momentPayload({...values,original_place:{country:'中国'}});assert.deepEqual(preserved.place,{country:'中国'});assert.equal(await media.validateMediaAudioContext(form,preserved),true);
 const cleared=momentPayload({...values,original_place:{name:'旧地点',latitude:25,longitude:100}});assert.equal(cleared.place,null);await assert.rejects(()=>media.validateMediaAudioContext(form,cleared),/位置或备注/);
});
test('capture location is automatic only in capture mode, preserves manual places, and denial keeps the form usable',async()=>{const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator');let calls=0,mode='success';Object.defineProperty(globalThis,'navigator',{configurable:true,value:{geolocation:{getCurrentPosition(ok,fail){calls++;if(mode==='denied')fail({code:1});else ok({coords:{latitude:25.1,longitude:100.2}})}}}});try{let changed=0;const nodes={'.jx-media-status':{textContent:''},'.sx-capture-location':{textContent:''},'.jx-audio-context':{hidden:true,innerHTML:''}},fields={text:{value:''},place_name:{value:''},latitude:{value:''},longitude:{value:''},place_source:{value:''}},form={dataset:{clientId:'location-case'},elements:{namedItem:name=>fields[name]},querySelector:selector=>selector==='.gx-capture-choices'?{}:nodes[selector]||null};media.initJourneyMedia({state:{me:{customer:{id:'location-owner'}}},esc:String,toast(){},api:async()=>({limits:{},quota:{available_bytes:1024}})});await media.openMediaComposer(form,[],()=>changed++);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(calls,1);assert.equal(fields.latitude.value,'25.1');assert.equal(fields.longitude.value,'100.2');assert.equal(changed,1);assert.match(nodes['.sx-capture-location'].textContent,/已定位/);fields.place_name.value='我手动写下的海边';await media.captureLocation(form,{automatic:true});assert.equal(calls,1);assert.equal(fields.place_name.value,'我手动写下的海边');fields.place_name.value='';fields.latitude.value='';fields.longitude.value='';mode='denied';const result=await media.captureLocation(form,{automatic:true});assert.equal(result.status,'unavailable');assert.match(nodes['.sx-capture-location'].textContent,/未授权/);assert.equal(fields.latitude.value,'');form.querySelector=selector=>nodes[selector]||null;await media.openMediaComposer(form,[],()=>changed++);assert.equal(calls,2,'legacy/edit composer must not request location on open');}finally{if(previous)Object.defineProperty(globalThis,'navigator',previous);else delete globalThis.navigator;}});

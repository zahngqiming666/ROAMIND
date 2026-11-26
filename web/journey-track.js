// Device persistence requires opt-in and uses the existing private account cleanup prefix.
const MAX_POINTS=5000, MAX_SEGMENTS=250, MAX_BYTES=1536*1024, MAX_JOURNEYS=12;
const tracks=new Map();
let account=null,draft=null;
const deviceKey=(owner,journey)=>'youxin-private-v1:'+encodeURIComponent(owner)+':gpx-track:'+encodeURIComponent(journey);
const ns='http://www.w3.org/2000/svg';
function elements(parent,key){return Array.from(parent.children).filter(n=>n.localName===key&&n.namespaceURI===parent.namespaceURI)}
function degrees(a){return a*Math.PI/180}
function meterDistance(a,b){
 const lat=degrees(b.lat-a.lat),lon=degrees(b.lon-a.lon);
 const h=Math.sin(lat/2)**2+Math.cos(degrees(a.lat))*Math.cos(degrees(b.lat))*Math.sin(lon/2)**2;
 return 12742017.6*Math.asin(Math.sqrt(Math.min(1,h)));
}
function utcMillis(value){
 if(!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))$/.test(value))throw Error('每个轨迹点都需要含时区的完整时间。');
 const day=value.slice(0,10),dayMs=Date.parse(day+'T00:00:00Z'),ms=Date.parse(value);
 if(!Number.isFinite(ms)||!Number.isFinite(dayMs)||new Date(dayMs).toISOString().slice(0,10)!==day)throw Error('文件里有无效日期。');
 return ms;
}
function coordinate(value,max){
 if(!value||!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()))throw Error('每个轨迹点都需要完整经纬度。');
 const x=Number(value);if(!Number.isFinite(x)||Math.abs(x)>max)throw Error('经纬度超出范围。');return x;
}
export function parseTrack(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('请选择普通 GPX 轨迹文件。');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement;
 if(doc.getElementsByTagName('parsererror').length||root.localName!=='gpx'||(root.namespaceURI&&!/^http:\/\/www\.topografix\.com\/GPX\/1\/[01]$/.test(root.namespaceURI)))throw Error('无法读取 GPX 文件。');
 const result={segments:[],count:0,pairs:0,meters:0,start:Infinity,end:-Infinity};
 for(const track of elements(root,'trk'))for(const src of elements(track,'trkseg')){
  let segment=[],previous=null;
  for(const point of elements(src,'trkpt')){
   if(++result.count>MAX_POINTS)throw Error('单次最多导入 5,000 个测点，请在记录软件中裁剪后重试。');
   const times=elements(point,'time');if(times.length!==1)throw Error('每个轨迹点都需要一条带时区的记录时间。');
   const value={lat:coordinate(point.getAttribute('lat'),90),lon:coordinate(point.getAttribute('lon'),180),at:utcMillis(times[0].textContent.trim())};
   if(previous&&value.at<=previous.at)throw Error('同一轨迹段的时间必须递增，请检查重复或乱序的测点。');
   // Break long recording pauses. Never join separate tracks or gaps over thirty minutes.
   if(previous&&value.at-previous.at>30*60000){segment=[];previous=null}
   if(!segment.length){
    if(result.segments.length>=MAX_SEGMENTS)throw Error('轨迹段超过 250 段，请缩小导入范围。');
    result.segments.push(segment);
   }
   if(previous){result.meters+=meterDistance(previous,value);result.pairs++}
   segment.push(value);previous=value;result.start=Math.min(value.at,result.start);result.end=Math.max(value.at,result.end);
  }
 }
 if(!result.count)throw Error('没有带时间和经纬度的 trkpt 实测点。途经地标和计划线路不能转换为记录轨迹。');
 return result;
}
function projection(points){
 // Cut at the largest gap between longitudes, including across the date line.
 const lons=points.map(p=>(p.lon+360)%360).sort((a,b)=>a-b);let gap=-1,cut=lons[0];
 for(let i=0;i<lons.length;i++){
  const next=i+1<lons.length?lons[i+1]:lons[0]+360;
  if(next-lons[i]>gap){gap=next-lons[i];cut=next%360}
 }
 const lat=points.map(p=>p.lat),low=Math.min(...lat),high=Math.max(...lat);
 const cos=Math.max(.00001,Math.cos(degrees((low+high)/2)));
 const lon=p=>(((p.lon-cut)%360+360)%360)*cos;
 const width=Math.max(...points.map(lon)),height=high-low;
 const scale=Math.min(552/Math.max(1e-9,width),224/Math.max(1e-9,height));
 return p=>[300+(lon(p)-width/2)*scale,130+((high+low)/2-p.lat)*scale].map(n=>n.toFixed(2));
}
function svgNode(name,attrs){const n=document.createElementNS(ns,name);for(const [k,v]of Object.entries(attrs))n.setAttribute(k,v);return n}
function paint(target,data,markers){
 target.replaceChildren();const points=data.segments.flat(),xy=projection([...points,...markers]);
 const svg=svgNode('svg',{viewBox:'0 0 600 260',role:'img','aria-label':'GPS 轨迹图。带时间的同段测点以实线连接；手动地点以圆环标出。',width:'100%',style:'display:block;max-height:280px;background:#e9efea;border-radius:10px'});
 for(const segment of data.segments){
  const line=segment.map(p=>xy(p).join(',')).join(' ');
  if(segment.length>1)svg.append(svgNode('polyline',{points:line,stroke:'#175249','stroke-width':3,fill:'none','stroke-linejoin':'round','stroke-linecap':'round'}));
  const [cx,cy]=xy(segment[0]);svg.append(svgNode('circle',{cx,cy,r:3.5,fill:'#175249'}));
 }
 for(const p of markers){const [cx,cy]=xy(p);svg.append(svgNode('circle',{cx,cy,r:5,fill:'none',stroke:'#983729','stroke-width':2}))}
 target.append(svg);
}
function encodeTrack(track){return JSON.stringify({version:1,segments:track.segments.map(group=>group.map(p=>[p.lat,p.lon,p.at]))})}
function decodeTrack(raw){
 if(raw.length>800000)throw Error('轨迹数据超过上限');
 const stored=JSON.parse(raw),groups=stored.segments;
 if(stored.version!==1||!Array.isArray(groups)||!groups.length||groups.length>MAX_SEGMENTS)throw Error('分段无效');
 const data={segments:[],count:0,pairs:0,meters:0,start:Infinity,end:-Infinity,stored:true};
 for(const group of groups){
  if(!Array.isArray(group)||!group.length)throw Error('空分段');
  const points=[];data.segments.push(points);
  for(const row of group){
   if(!Array.isArray(row)||row.length!==3||++data.count>MAX_POINTS)throw Error('轨迹无效');
   const [lat,lon,at]=row;
   if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180||!Number.isSafeInteger(at)||!Number.isFinite(new Date(at).getTime()))throw Error('测点无效');
   const prev=points.at(-1),p={lat,lon,at};
   if(prev){if(at<=prev.at||at-prev.at>1800000)throw Error('测点时间无效');data.meters+=meterDistance(prev,p);data.pairs++}
   data.start=Math.min(data.start,at);data.end=Math.max(data.end,at);points.push(p);
  }
 }
 return data;
}
globalThis.addEventListener?.('storage',event=>globalThis.document?.querySelector?.('[data-gpx-editor]')?.dispatchEvent(new CustomEvent('gpx-sync',{detail:event.key})));
const date=ms=>new Date(ms).toLocaleString('zh-CN',{timeZoneName:'short'});
function facts(track){
 const length=track.meters<1000?Math.round(track.meters)+' 米':(track.meters/1000).toFixed(2)+' 公里';
 return track.count+' 个测点 · '+track.segments.length+' 段 · '+(track.pairs?'同段测点间直线距离合计约 '+length:'缺少连续测点，无法估算距离')+'。'+date(track.start)+' 至 '+date(track.end)+'。';
}
export function clearTrackSession(){
 account=null;draft=null;tracks.clear();
 for(const el of globalThis.document?.querySelectorAll?.('[data-gpx-editor]')||[])el.dispatchEvent(new Event('gpx-clear'));
}
globalThis.addEventListener?.('pagehide',clearTrackSession);
export function trackMarkup(markers){
 const coords=markers.map(p=>({lat:p.latitude,lon:p.longitude}));
 return '<section class="jx-place-sketch" data-gpx-editor data-gpx-markers="'+encodeURIComponent(JSON.stringify(coords))+'"><h2>我的 GPS 轨迹</h2><p>导入自己记录的 GPX。默认仅在本页显示。可以在预览时选择保存在此设备的当前账号内，轨迹不会上传或随旅程分享。</p><label>选择 GPX 文件 <input type="file" accept=".gpx,application/gpx+xml,application/xml" data-gpx-file></label><p data-gpx-status role="status"></p><section data-gpx-preview hidden><h3>核对轨迹</h3><p data-gpx-summary></p><label><input type="checkbox" data-gpx-save> 保存在此设备</label><p>仅此浏览器配置文件可恢复。共用设备可保留默认方式。</p><button type="button" class="jx-button" data-gpx-accept>确认在本页显示</button> <button type="button" class="jx-button" data-gpx-cancel>取消导入</button></section><section data-gpx-active hidden><h3>已导入的实测点</h3><p data-gpx-facts></p><p>深色实线连接同段的相邻测点。分段或间隔超过 30 分钟会断开。距离未计入海拔和道路弯折。</p><label data-gpx-options><input type="checkbox" data-gpx-overlay> 叠加当前已加载的手动地点（圆环）</label><div data-gpx-plot></div></section><button type="button" class="jx-button" data-gpx-remove hidden>清除此旅程的轨迹</button></section>';
}
export function mountTrack(owner,journey,getOwner){
 if(account!==owner){clearTrackSession();account=owner}
 const host=globalThis.document?.querySelector?.('[data-gpx-editor]');
 if(!owner||!journey||!host||host.dataset.bound)return;
 host.dataset.bound='1';
 const find=k=>host.querySelector('[data-gpx-'+k+']'),picker=find('file'),status=find('status'),markers=JSON.parse(decodeURIComponent(host.dataset.gpxMarkers));
 let hasStored=false;
 const key=deviceKey(owner,journey);
 function restore(){
  try{const raw=localStorage.getItem(key);hasStored=raw!==null;
   if(hasStored)tracks.set(journey,decodeTrack(raw));else if(tracks.get(journey)?.stored)tracks.delete(journey);
  }catch{status.textContent='无法读取此浏览器的本机轨迹，可重新导入并只在本页查看。'}
 }
 const valid=()=>owner===account&&owner===getOwner()&&host.isConnected;
 function refreshPreview(){
  const match=draft?.key===key?draft:null,pending=match?.track;
  find('save').checked=!!match?.persist;find('summary').textContent=pending?facts(pending):'';find('preview').hidden=!pending;
  if(match?.error)status.textContent=match.error;
 }
 function reset(){if(draft?.key===key)draft=null;picker.value='';refreshPreview()}
 function draw(){
  const t=tracks.get(journey);find('active').hidden=!t;find('remove').hidden=!t&&!hasStored;find('remove').style.display=t||hasStored?'':'none';find('facts').textContent=t?facts(t)+(t.stored?' 已保存在此设备。':' 仅本页可见。'):'';find('options').hidden=!markers.length;find('plot').replaceChildren();
  if(t)paint(find('plot'),t,find('overlay').checked?markers:[]);
 }
 host.addEventListener('gpx-clear',()=>{hasStored=false;reset();find('overlay').checked=false;draw();status.textContent=''});
 host.addEventListener('gpx-preview',refreshPreview);
 find('save').onchange=()=>{if(draft?.key===key)draft.persist=find('save').checked};
 host.addEventListener('gpx-sync',e=>{if(valid()&&(e.detail===key||e.detail===null)){restore();draw()}});
 picker.onchange=async()=>{
  if(account===null&&owner===getOwner())account=owner;
  const file=picker.files[0];reset();status.textContent='';if(!file)return;const edit={key,persist:false};draft=edit;
  try{
   if(file.size>MAX_BYTES)throw Error('文件超过 1.5 MiB，请先裁剪轨迹。');
   const candidate=parseTrack(await file.text());if(draft!==edit||owner!==getOwner()||owner!==account)return;
   edit.track=candidate;
  }catch(e){if(draft!==edit||owner!==getOwner()||owner!==account)return;edit.error=e.message}
  globalThis.document.querySelector('[data-gpx-editor]')?.dispatchEvent(new Event('gpx-preview'));
 };
 find('accept').onclick=()=>{
  const pending=draft?.key===key?draft.track:null;if(!pending||!valid())return;
  if(!tracks.has(journey)&&tracks.size>=MAX_JOURNEYS){status.textContent='本页已保留 12 段旅程的轨迹，请先清除不需要的轨迹。';return}
  if(find('save').checked){
   try{const raw=encodeTrack(pending);localStorage.setItem(key,raw);if(localStorage.getItem(key)!==raw)throw Error();hasStored=true;pending.stored=true}
   catch{status.textContent='本机保存失败，可能是隐私设置或空间不足。可以取消勾选后仅在本页显示。';return}
  }else if(hasStored){
   try{localStorage.removeItem(key);if(localStorage.getItem(key)!==null)throw Error();hasStored=false}
   catch{status.textContent='此前的本机轨迹未能清除，请检查浏览器存储后重试。';return}
  }
  tracks.set(journey,pending);reset();draw();status.textContent=hasStored?'已保存到此设备的当前账号。':'已在本页显示，未上传。';
 };
 find('cancel').onclick=()=>{reset();status.textContent='已取消导入。'};
 find('remove').onclick=()=>{if(!valid())return;
  if(hasStored){try{localStorage.removeItem(key);if(localStorage.getItem(key)!==null)throw Error();hasStored=false}catch{status.textContent='无法确认本机轨迹已清除，请检查浏览器存储后重试。';return}}
  tracks.delete(journey);reset();draw();status.textContent='已清除此旅程的轨迹。'};
 find('overlay').onchange=draw;restore();draw();refreshPreview();
}


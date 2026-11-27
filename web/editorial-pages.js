import {commercialSections,photoDestinations} from './travel-sections.js';
function commerceSearch(C,q,kind,sections){
 const tours=kind==="tours",id=tours?"pt-tour-search":"pt-service-search",label=tours?"搜索目的地与线路":"搜索游心服务";
 return `<div class="rm-discovery-top"><form id="${id}" class="pt-commerce-search" role="search" aria-label="${label}"><label class="sr-only" for="${id}-q">${label}</label><button type="submit" aria-label="${label}">${C.icon("search",19)}</button><input id="${id}-q" type="search" name="q" value="${C.esc(q.get("q")||"")}" placeholder="${label}" maxlength="120" enterkeyhint="search"></form>${sections}</div>`;
}
function serviceRail(C,entries,title){
 return `<section class="rm-shelf"><h2>${title}</h2><div class="gx-service-list rm-service-rail">${entries.map(([mode,title,desc,photo])=>`<a class="gx-service-entry" href="#${mode==="full"?"diy-full":"service-request/"+mode}"><img src="${photo}" alt="" loading="lazy"><div><h3>${C.esc(title)}</h3><small>${C.esc(desc)}</small></div></a>`).join("")}</div></section>`;
}
async function serviceResults(C,q){
 if(!q.get('q')&&!q.get('destination'))return '';
 const params=new URLSearchParams();for(const key of ['q','destination'])if(q.get(key))params.set(key,q.get(key));
 const e=C.esc;
 try{
  const r=await C.api('/catalog/search?'+params),items=r.items||[];
  return `<section class="pt-service-results" aria-labelledby="pt-service-results-title"><div class="pt-section-heading"><div><h2 id="pt-service-results-title">找到的在地体验</h2><p>${Number.isSafeInteger(r.total)?r.total:items.length} 项符合条件${r.total>items.length?' · 当前展示 '+items.length+' 项，可缩小条件继续查找':''}</p></div><a class="pt-small-button" href="#services">清除筛选</a></div>${items.length?'<div class="pt-service-result-grid">'+items.map(item=>`<article class="pt-service-result">${item.details?.image_url?`<img src="${e(item.details.image_url)}" alt="${e(item.title)}" loading="lazy">`:''}<div><h3>${e(item.title)}</h3><p>${e(item.destination)}${item.duration_minutes?' · '+e(item.duration_minutes)+' 分钟':''}</p><p>${item.min_price_cents==null?'参考价待核实':'参考 ¥'+(item.min_price_cents/100).toLocaleString('zh-CN')}</p><a class="pt-small-button" href="#catalog" data-action="experience" data-id="${e(item.id)}">查看体验</a></div></article>`).join('')+'</div>':'<p class="pt-empty-copy">暂时没有符合条件的已核验体验。可以换个关键词，或直接提出服务需求。</p>'}</section>`;
 }catch(error){return `<section class="pt-error" role="alert"><p>${e(error.message||'暂时无法读取服务，请重试')}</p><button class="pt-small-button" type="submit" form="pt-service-search">重新搜索</button></section>`;}
}
async function publishedProjects(C, q) {
 const e=C.esc;
 try {
  const result=await C.api('/travel/projects');
  const term=(q.get('q')||q.get('destination')||'').trim();
  const projects=result.items.filter(item=>!term||[item.name,item.destination,item.experiences].some(v=>v.includes(term)));
  if(!projects.length)return '';
  return '<section><h2 class="gx-section-title">在地项目</h2>'+projects.map(item=>'<details class="gx-tour-filter"><summary>'+e(item.name)+' · '+e(item.destination)+'</summary><div><p>'+e(item.overview)+'</p>'+(item.image?'<img style="max-width:100%" src="'+e(item.image)+'" alt="'+e(item.name)+'" loading="lazy">':'')+(item.image_credit?'<small>摄影或来源 · '+e(item.image_credit)+'</small>':'')+'<p>'+e(item.experiences)+'</p><p>营业时间 '+e(item.hours)+'</p><p>到访地址 '+e(item.address)+'</p><p>'+e(item.transport)+'</p></div></details>').join('')+'</section>';
 } catch {return '<p class="gx-discreet-note">项目目录暂时无法读取。</p>';}
}
export async function serviceGateway(C){
 const q=new URLSearchParams(globalThis.location?.hash?.split('?')[1]||''),[results,projects]=await Promise.all([serviceResults(C,q),publishedProjects(C,q)]);
 const {selected,html:sections}=commercialSections('services',q);
 const original=[['single','一项在地服务','包车接送、向导、旅拍与妆造','/images/mood/coffee-morning.jpg'],['place','从所在的地方出发','围绕酒店、民宿或景区寻找帮助','/images/mood/sunlit-room.jpg'],['day','安排其中的一天','保留自己的节奏，补上一段体验','/images/mood/blue-evening.jpg'],['full','规划一整段旅行','目的地、日期与想做的事，一起理清','/images/mood/windy-path.jpg']];
 const categories={stay:[['single?type=stay','住宿咨询','入住日期、人数与房型偏好','/images/mood/sunlit-room.jpg']],transfer:[['single?type=transfer','接送与交通','出发地点、目的地和接送时间','/images/mood/rain-train.jpg'],['single?type=charter','包车出行','按实际人数与行程咨询用车','/images/mood/windy-path.jpg']],experience:[['single?type=experience','在地体验','按日期和兴趣询问在地项目','/images/v13/blue-moon-valley.jpg'],['single?type=guide','当地向导','按地点、时长与语言询问向导','/images/v13/shaxi-old-town.jpg']],custom:[original[2],original[3]]};
 const entries=categories[selected.key]||[categories.stay[0],categories.transfer[0],categories.experience[0],categories.experience[1]];
 return `<main class="page gx-services rm-discovery">${commerceSearch(C,q,"services",sections)}${results}${serviceRail(C,entries,selected.key==="all"?"旅途中的服务":selected.label+"服务")}${selected.key==="all"?serviceRail(C,original,"按行程安排"):""}${projects}<nav class="rm-utilities" aria-label="更多服务"><a href="#catalog">已核验的在地体验 ${C.icon("arrow",16)}</a><a href="#service-orders">我的需求与预约 ${C.icon("arrow",16)}</a><a href="#assistant">问问游心 ${C.icon("arrow",16)}</a><a href="#profile">我的账号 ${C.icon("arrow",16)}</a></nav><p class="gx-discreet-note">服务配图为情境示意。日期、提供方与费用在预约前确认。</p></main>`;
}
export async function tourBrowse(C){
 const q=new URLSearchParams(location.hash.split('?')[1]||''),e=C.esc,m=C.money;
 const {selected,html:sections}=commercialSections('tours',q),filters=new URLSearchParams(q);filters.delete('category');
 let r,unavailable=false;
 try{r=await C.api('/tours?'+filters);}catch{r={items:[]};unavailable=true;}
 const matching=r.items.filter(row=>!selected.words || selected.words.some(word=>[row.title,row.destination,...(row.highlights||[])].join(' ').includes(word)));
 const cards=matching.map(p=>{const d=p.departures[0];return '<a class="tour-card gx-tour-card" href="#tour/'+e(p.id)+'"><div class="tour-image"><img src="'+e(p.cover_url)+'" alt="'+e(p.title)+'" loading="lazy"><span class="tour-duration">'+p.days+'天 · '+p.nights+'晚</span></div><div class="tour-card-copy"><span class="gx-tour-place">'+e(p.destination)+' · '+e(p.agency.name)+'</span><h2>'+e(p.title)+'</h2><p>'+e((p.highlights||[]).slice(0,2).join(' · '))+'</p><div class="tour-card-bottom"><strong>'+(d?m(d.price_cents)+'<small> / 人</small>':'价格待核验')+'</strong><span>'+(d?e(d.start_date)+' 出发'+(d.available_seats!=null?' · 可用 '+e(String(d.available_seats))+' 位':''):'班期待确认')+'</span></div></div></a>';}).join('');
 const sample=C.state?.config?.demo_content_enabled===true;
 return '<main class="page gx-tours rm-discovery">'+commerceSearch(C,q,'tours',sections)+photoDestinations(selected,q,sample)+'<div class="rm-section-title"><h2>跟团线路</h2><a href="#my-orders?kind=tours" aria-label="我的跟团游订单">'+C.icon('ticket',20)+'</a></div><details class="gx-tour-filter"'+(['destination','date','budget_cents'].some(key=>q.get(key))?' open':'')+'><summary>'+C.icon('search',18)+'<span>'+(q.get('destination')?e(q.get('destination')):'目的地、日期与预算')+'</span><span>筛选</span></summary><form id="v12-tour-search"><label class="field"><span>目的地</span><input name="destination" value="'+e(q.get('destination')||'')+'" placeholder="想去哪里"></label><input type="hidden" name="q" value="'+e(q.get('q')||'')+'"><label class="field"><span>出发日期</span><input type="date" name="date" value="'+e(q.get('date')||'')+'"></label><label class="field"><span>预算上限（元）</span><input name="budget" type="number" min="0" value="'+e(q.get('budget_cents')?Number(q.get('budget_cents'))/100:'')+'" placeholder="不限"></label><button class="btn primary" type="submit">查找线路</button></form></details>'+(matching.length?'<section class="tour-grid gx-tour-grid">'+cards+'</section>':'<section class="gx-commerce-empty"><h2>'+(unavailable?'线路目录暂时无法连接':'暂无符合条件的线路')+'</h2><p>'+(unavailable?'恢复网络后可重新查询班期。':'可以调整目的地、日期或预算，再试一次。')+'</p><a class="jx-button jx-primary" href="#assistant">问问游心</a></section>')+'<p class="gx-discreet-note">班期、价格与成团由旅行社核实。</p><nav class="rm-utilities" aria-label="更多选项"><a href="#assistant">问问游心　›</a><a href="#profile">我的账号　›</a></nav></main>';
}


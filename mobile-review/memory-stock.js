/* The tone of the paper follows calendar days in the reader's local timezone. */
window.MemoryStock=(()=>{
  const dayMs=86400000;
  if(mediaArt['field-plain'])document.documentElement.style.setProperty('--slip-fibres','url("'+mediaArt['field-plain']+'")');
  function civil(y,m,d){
    const date=new Date(Date.UTC(y,m-1,d));
    return y>=1000&&y<=9999&&date.getUTCMonth()===m-1&&date.getUTCDate()===d?date.getTime():null;
  }
  function localDay(date){return Number.isFinite(date.getTime())?civil(date.getFullYear(),date.getMonth()+1,date.getDate()):null}
  function parseDay(raw,sampleYear){
    if(raw==null||raw==='')return null;
    if(raw instanceof Date)return localDay(raw);
    if(typeof raw==='number'||/^\d{10}$|^\d{13}$/.test(raw)){
      const n=Number(raw);return localDay(new Date(Math.abs(n)<1e11?n*1000:n));
    }
    const value=String(raw).trim();
    const full=/^(\d{4})[年.\/-](\d{1,2})[月.\/-](\d{1,2})(?:日|$|\s|T)/.exec(value);
    if(full){
      const day=civil(+full[1],+full[2],+full[3]);
      if(day==null)return null;
      if(/T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(value))return localDay(new Date(value));
      return day;
    }
    const short=/^(\d{1,2})月(\d{1,2})日/.exec(value);
    return sampleYear&&short?civil(sampleYear,+short[1],+short[2]):null;
  }
  function blend(a,b,t){return 'rgb('+a.map((n,i)=>Math.round(n+(b[i]-n)*t)).join(',')+')'}
  function stock(record={},now=new Date()){
    let stamp=null;
    for(const value of [record.capturedAt,record.takenAt,record.recordedAt,record.createdAt,record.date]){
      stamp=parseDay(value);if(stamp!==null)break;
    }
    // Only the dated fixtures in this edition have a known year for their abbreviated labels.
    if(stamp===null&&Array.isArray(typeof seed==='undefined'?null:seed)&&seed.some(m=>m.id===record.id&&m.date===record.date))stamp=parseDay(record.date,2026);
    const today=parseDay(now),days=today!==null&&stamp!==null?Math.max(0,Math.round((today-stamp)/dayMs)):null;
    const factor=days===null?.04:1-Math.exp(-Math.sqrt(days/760));
    return {days,factor,paper:blend([250,248,235],[217,185,126],factor),ink:blend([35,62,65],[75,62,43],factor),
      edge:(.04+.30*factor).toFixed(3),fiber:(.25+.52*factor).toFixed(3),line:blend([158,179,172],[163,134,98],factor)};
  }
  function slip(m,pinned,readOnly=false){
    const t=stock(m),title=String(m.title||''),body=String(m.body||m.title||'');
    const style='--slip-paper:'+t.paper+';--slip-ink:'+t.ink+';--slip-edge:'+t.edge+';--slip-fiber:'+t.fiber+';--slip-rule:'+t.line;
    const tag=readOnly?'div':'button',attrs=readOnly?'':'type="button" data-detail="'+clean(m.id)+'"';
    return '<'+tag+' '+attrs+' class="rm-note rm-slip'+(pinned?' pinned':'')+'" data-paper-days="'+(t.days??'unknown')+'" style="'+style+'">'+
      '<i class="rm-slip-tape" aria-hidden="true"></i><span class="rm-slip-writing">'+(title&&title!==body?'<strong>'+clean(title)+'</strong>':'')+
      '<span class="rm-slip-lines">'+clean(body)+'</span></span></'+tag+'>';
  }
  return {stock,slip};
})();

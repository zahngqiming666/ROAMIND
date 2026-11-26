const book = require('./example-book-data');
function search(text) {
  const q = String(text || '').trim().toLowerCase();
  if (!q) return book.moments;
  return book.moments.map(moment => {
    const searchable = [moment.title,moment.text,moment.place,moment.day,...moment.tags].join(' ').toLowerCase();
    const score = searchable.includes(q) ? 100 : moment.tags.reduce((n,k) => n + (q.includes(k) ? k.length : 0),0);
    return {moment,score};
  }).filter(row => row.score).sort((a,b) => b.score-a.score).map(row => row.moment);
}
function projection(ids, showPlace) {
  return book.moments.filter(row => ids.includes(row.id)).map(row => ({
    id:row.id,title:row.title,text:row.text, place:showPlace?row.place:'',
    image:row.photo.mini,author:row.photo.author,license:row.photo.license,source:row.photo.source,licenseUrl:row.photo.license_url
  }));
}
function escape(s) {return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function html(rows, images) {
  const articles=rows.map(r=>'<article><h2>'+escape(r.title)+'</h2>'+(r.place?'<small>'+escape(r.place)+'</small>':'')+'<p>'+escape(r.text)+'</p>'+(images[r.id]?'<img alt="'+escape(r.title)+'" src="data:image/jpeg;base64,'+images[r.id]+'"><footer><a href="'+escape(r.source)+'">'+escape(r.author)+'</a> · <a href="'+escape(r.licenseUrl)+'">'+escape(r.license)+'</a> · 展示裁切</footer>':'')+'</article>').join('');
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>山与水之间 · 游心</title><style>body{margin:auto;max-width:650px;padding:8vw 6vw;color:#202721;background:#fcfaf6;font:16px/1.7 sans-serif}h1,h2{font-family:serif;font-weight:500}img{width:100%;border-radius:8px}article{margin:36px 0}small,footer{font-size:12px;color:#505e51}a{color:inherit}</style><small>游心 · 示例手账</small><h1>山与水之间</h1>'+articles+'</html>';
}
module.exports={book,search,projection,html};


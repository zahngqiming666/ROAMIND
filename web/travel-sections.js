const themes = [
    {key:'all', label:'全部', icon:'compass'},
    {key:'mountain', label:'山野', icon:'mountain', words:['山','徒步','雪线']},
    {key:'village', label:'古镇', icon:'house', words:['古镇','村落','沙溪','古城']},
    {key:'lake', label:'湖畔', icon:'lake', words:['湖','水乡','洱海']}
];
const services = [
    {key:'all',label:'全部',icon:'compass'},
    {key:'stay',label:'住宿',icon:'house'},
    {key:'transfer',label:'交通',icon:'van'},
    {key:'experience',label:'体验',icon:'lantern'},
    {key:'custom',label:'定制',icon:'map'}
];
export function sectionBar(items, current, href, label) {
    return '<nav class="rm-section-bar" aria-label="'+label+'">'+items.map(row=>
        '<a href="'+href(row)+'" '+(current===row.key?'aria-current="page"':'')+'><img src="/travel-icons/'+row.icon+'.png" width="40" height="40" alt=""><span>'+row.label+'</span></a>'
    ).join('')+'</nav>';
}
export function commercialSections(kind, q) {
    const items=kind==='tours'?themes:services;
    const selected=items.find(row=>row.key===q.get('category'))||items[0];
    const html=sectionBar(items,selected.key,row=>{
        const params=new URLSearchParams(q);
        if(row.key==='all')params.delete('category');else params.set('category',row.key);
        return '#'+kind+(params.size?'?'+params.toString().replaceAll('&','&amp;'):'');
    },kind==='tours'?'跟团栏目':'服务栏目');
    return {selected,html};
}
export const memoriesBar=current=>sectionBar([
    {key:'moments',label:'瞬间',icon:'moments'}, {key:'journeys',label:'手账',icon:'book'},
    {key:'memories',label:'回望',icon:'calendar'}
],current,row=>'#'+row.key,'回忆栏目');

const places=[
    {key:'lake',id:'lake',name:'蓝月谷',caption:'云南 · 丽江',image:'/images/v13/blue-moon-valley.jpg'},
    {key:'village',id:'shaxi',name:'沙溪古镇',caption:'云南 · 剑川',image:'/images/v13/shaxi-old-town.jpg'},
    {key:'mountain',id:'mountain',name:'玉龙雪山',caption:'云南 · 丽江',image:'/images/v12/yulong-snow-mountain.jpg'}
];
const credits={lake:['Liuxingy','4.0','https://commons.wikimedia.org/wiki/File:丽江玉龙蓝月谷_04.jpg'],shaxi:['Matthieu Lelievre','2.0','https://commons.wikimedia.org/wiki/File:Shaxi,_Yunnan,_China.jpg'],mountain:['钉钉','4.0','https://commons.wikimedia.org/wiki/File:Jade_Dragon_Snow_Mountain,_Yunnan.jpg']};
export function photoDestinations(selected,q,sample=true) {
    const term=(q.get('q')||q.get('destination')||'').trim();
    const rows=places.filter(p=>(selected.key==='all'||p.key===selected.key)&&(!term||(p.name+p.caption).includes(term)));
    if(!rows.length)return '';
    const cardHref=row=>sample?'/example/index.html#'+row.id:'#tours?category='+row.key+'&amp;destination='+encodeURIComponent(row.id==='shaxi'?'剑川':'丽江');
    const heading=sample?'目的地手记':'按目的地找线路';
    const sources=rows.map(row=>{const [author,version,url]=credits[row.id];return '<a href="'+url+'" target="_blank" rel="noopener">'+row.name+' · '+author+' · CC BY-SA '+version+'</a>';}).join('');
    return '<section class="rm-destinations"><div class="rm-section-title"><h2>'+heading+'</h2>'+(sample?'<a href="/example/index.html" aria-label="翻开全部目的地手记">›</a>':'')+'</div><div class="rm-photo-strip">'+rows.map(row=>
        '<a href="'+cardHref(row)+'"><img src="'+row.image+'" alt="'+row.name+'"><strong>'+row.name+'</strong><small>'+row.caption+'</small></a>'
    ).join('')+'</div>'+(!sample?'<details class="rm-photo-rights"><summary>摄影来源</summary>'+sources+'</details>':'')+'</section>';
}

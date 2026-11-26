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
export function photoDestinations(selected,q) {
    const term=(q.get('q')||q.get('destination')||'').trim();
    const rows=places.filter(p=>(selected.key==='all'||p.key===selected.key)&&(!term||(p.name+p.caption).includes(term)));
    if(!rows.length)return '';
    return '<section class="rm-destinations"><h2>目的地手记</h2><div class="rm-photo-strip">'+rows.map(row=>
        '<a href="/example/index.html#'+row.id+'"><img src="'+row.image+'" alt="'+row.name+'"><strong>'+row.name+'</strong><small>'+row.caption+'</small></a>'
    ).join('')+'</div></section>';
}


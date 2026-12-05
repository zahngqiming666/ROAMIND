// Only editorial examples are bundled. The travel request stays in this process.
const stories = [
  {id:'erhai', title:'洱海 · 给最后一班船留一点时间', route:'两日 · 喜洲 → 洱海西岸', story:'傍晚，渡口的船把最后一点橘色拖进水里。沿岸走了一段，录音里留下的先是脚步，然后才是浪。', question:'想从昆明出发，在喜洲和洱海慢慢走两天，怎么安排？', advice:'第一天到喜洲后，把行李放下再逛街巷。第二天下午留给洱海西岸，日落前找一段方便返回的岸线。先确认返程衔接，再决定在湖边待多久。'},
  {id:'shaxi', title:'沙溪 · 雨把集市留给了屋檐', route:'三日 · 大理 → 沙溪 → 剑川', story:'早市收摊得比雨稍晚。卖布的人把布卷挪进门里，石桥另一头，茶壶还在冒汽。那天手账上只贴了一张略微洇开的车票。', question:'从大理到沙溪、剑川，遇到雨怎么留一个有余地的三日行程？', advice:'第一天把大理至沙溪的衔接安排在白天。第二天以沙溪街巷、茶馆和室内手作为主；雨停再走石桥。第三天去剑川前核实路况，往返时间都以实际班次为准。'},
  {id:'snow', title:'丽江 · 山还没亮，先听见风', route:'两日 · 丽江 → 白沙 → 山下村落', story:'白沙的第一家早餐铺开门时，山顶还在云里。墙角有一辆落了露水的自行车。等光的那一小时，后来成了这页手账的正文。', question:'在丽江只有一个周末，想留时间看山，又不想一直赶路。', advice:'第一天在丽江安顿后走到白沙，把下午留给村落。第二天选一个山下观景点，先查天气和交通。云厚就改走附近的步道，没有必要用整个周末追一次日出。'}
];
const clean=(v,n)=>String(v||'').replace(/[\r\n]+/g,' ').trim().slice(0,n);
function travelPrompt(v={}){
 const stops=(Array.isArray(v.destinations)?v.destinations:[v.destinations]).map(x=>clean(x,48)).filter(Boolean).slice(0,10);
 return [clean(v.question,240)||'请帮我看看这段旅行怎么衔接。',v.origin&&'出发地 '+clean(v.origin,48),v.arrival&&'抵达地 '+clean(v.arrival,48),stops.length&&'途经 '+stops.join('、'),v.startDate&&'出发日期 '+clean(v.startDate,10),v.endDate&&'结束日期 '+clean(v.endDate,10),v.people&&'同行 '+clean(v.people,3)+' 人','请给交通方式和换乘余量建议，班次和余票由我核实。'].filter(Boolean).join('。');
}
let draft,travelTarget;
function openTravel(context,target){travelTarget=target;draft=travelPrompt(context);wx.navigateTo({url:'/pages/assistant/assistant?from=custom-plan',fail:()=>{travelTarget=null;draft=undefined;wx.showToast({title:'暂时打不开游心',icon:'none'});}});}
function adoptTravel(text){
 const pages=getCurrentPages(),target=travelTarget,at=target?pages.indexOf(target.page):-1;
 if(at<0||at===pages.length-1||!target.apply(String(text||'').trim())){wx.showToast({title:'原定制草稿已变化',icon:'none'});return}
 travelTarget=null;wx.navigateBack({delta:pages.length-1-at});
}
function closeTravel(){travelTarget=null;draft=undefined;}
function takeDraft(){const value=draft;draft=undefined;return value;}
function welcome(date=new Date()){
 const hour=date.getHours();
 return hour<6?'夜里也可以慢慢想。要接着整理哪一程？':hour<12?'早。今天是准备出发，还是想找回走过的一段？':hour<18?'下午好。告诉我出发地和想停留的地方，我们一起理一理。':'晚上好。今天有什么想记下的，或者明天想往哪里走？';
}
module.exports={stories,travelPrompt,openTravel,adoptTravel,closeTravel,takeDraft,welcome};

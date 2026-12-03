/* Authored example. Relative days belong to this itinerary, never to an undated catalog item. */
window.TripDemo = (() => {
  function route(id,title,segments){
    return {id,title,provider:'苍洱慢行旅行社',place:'喜洲 · 四方街街口',
      segments:segments.map(([when,where])=>({when,where,note:''})),stops:segments.map(([,where])=>where)};
  }
  function plan(){
    const routes=[
      route('dianxi-town','喜洲街巷晨行',[['08:30','四方街会合'],['09:30','白族民居街巷'],['11:00','稻田旁散团']]),
      route('dianxi-main','喜洲稻田到洱海',[['10:00','喜洲四方街会合'],['13:30','稻田慢行'],['17:00','洱海西岸散团']])
    ];
    const services=[
      {id:'xizhou-inn',title:'喜洲院落客房',provider:'喜洲院落民宿',place:'喜洲古镇',duration:'双人房',includes:'一间双人客房住宿',priceHint:''},
      {id:'xizhou-photo',title:'喜洲院落光影写真',provider:'喜洲院落摄影室',place:'喜洲古镇 · 院巷',duration:'约 60 分钟',includes:'一小时拍摄与 3 张精修照片',priceHint:''}
    ];
    const days=[{id:'xizhou',title:'走进喜洲'},{id:'erhai',title:'沿湖慢行'}];
    const entries=routes.flatMap((r,i)=>ItineraryModel.fromSource('route',r).map(e=>({...e,dayId:days[i].id})));
    const [stay,photo]=services.map(s=>ItineraryModel.fromSource('service',s)[0]);
    entries.push({...stay,dayId:'xizhou',time:'17:30',note:'候选住宿，出发前自行确认。'},
      {id:'lake-sunset',dayId:'erhai',kind:'activity',refId:'',title:'码头看落日',place:'洱海西岸',time:'18:10',note:'沿岸步行到码头。'},photo);
    return {destinations:['喜洲','洱海'],routes,services,itinerary:{days,entries}};
  }
  const moments={
    'lake-film':{title:'落日停在洱海',body:'岸边的人站了一会儿。山的颜色一层层淡下去，湖面还在动。',place:'洱海 · 才村',cover:'demo-erhai-film-first',clip:'demo-erhai-film',credit:'demo-erhai',date:'11月27日 17:42'},
    'ref-pier-note':{title:'把云南的鸟鸣也留下',body:'风景可以装进相册，声音就留在这一页。翻到这里，听一段云南村边的田野录音。',place:'云南 · 村边',date:'11月27日 17:18',soundClip:'demo-yunnan-birds',credit:'demo-yunnan-birds'},
    'town-live':{title:'喜洲，桥下有另一座桥',body:'柳枝从眼前落下来，桥的倒影把水面分成两半。',place:'喜洲古镇',cover:'demo-bridge-live-first',clip:'demo-bridge-live',credit:'demo-xizhou',date:'11月26日 10:02'},
    'ref-shore-audio':{title:'湖岸风声 · 环境声习作',body:'用水声、鸟鸣和风声层次合成的九秒听觉笔记。',clip:'demo-shore',credit:'demo-sound',date:'11月27日 17:19'}
  };
  const interim={
    'lake-film':[{...moments['lake-film'],title:'沿着洱海，等一艘小船',body:'山影在水里铺开的时候，远处的小船才慢慢看清。',place:'洱海',date:'11月15日 17:42'},{...moments['lake-film'],title:'才村，暮色落在湖面',date:'11月15日 17:42'}],
    'ref-pier-note':['11月15日 17:18','11月27日 17:18'].map(date=>({title:'把湖岸的风也留下',body:'山的蓝很远，湖的蓝很近。我在石头上坐了一会儿，翻页的时候，还想听到水的声音。',place:'洱海',date,soundClip:'demo-shore',credit:'demo-sound'})),
    'town-live':[{...moments['town-live'],date:'11月14日 10:02'}],
    'ref-shore-audio':[{...moments['ref-shore-audio'],date:'11月15日 17:19'}]
  };
  return {plan,moments,interim};
})();

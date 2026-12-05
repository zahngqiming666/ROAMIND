// Product taxonomy and approved local preview catalog.
module.exports = {
 "groups": [
  {
   "id": "stay",
   "label": "住宿",
   "title": "酒店民宿"
  },
  {
   "id": "transport",
   "label": "交通",
   "title": "接送与包车"
  },
  {
   "id": "photo",
   "label": "影像",
   "title": "旅拍与妆造"
  },
  {
   "id": "experience",
   "label": "体验",
   "title": "景区与体验"
  },
  {
   "id": "guide",
   "label": "向导",
   "title": "当地向导"
  },
  {
   "id": "custom",
   "label": "定制",
   "title": "免费行程 DIY"
  },
  {
   "id": "project",
   "label": "项目",
   "title": "在地项目"
  }
 ],
 "projects": [
  {
   "id": "photo",
   "title": "旅拍写真",
   "sub": "自然光人像",
   "image": "svc-portrait",
   "group": "photo"
  },
  {
   "id": "makeup",
   "title": "妆发造型",
   "sub": "妆面与发饰",
   "image": "svc-hair",
   "group": "photo"
  },
  {
   "id": "film",
   "title": "短片跟拍",
   "sub": "旅行影像",
   "image": "svc-camera",
   "group": "photo"
  },
  {
   "id": "stay",
   "title": "酒店民宿",
   "sub": "院落与客房",
   "image": "svc-room",
   "group": "stay"
  },
  {
   "id": "transfer",
   "title": "接机接站",
   "sub": "单程接送",
   "image": "svc-train",
   "group": "transport"
  },
  {
   "id": "charter",
   "title": "包车用车",
   "sub": "半日 · 含司机",
   "image": "svc-car",
   "group": "transport"
  },
  {
   "id": "guide",
   "title": "当地向导",
   "sub": "街巷与村落",
   "image": "svc-guide",
   "group": "guide"
  },
  {
   "id": "experience",
   "title": "手作体验",
   "sub": "在地工艺",
   "image": "svc-indigo",
   "group": "experience"
  },
  {
   "id": "site",
   "title": "景区游览",
   "sub": "开放与入园",
   "image": "bluevalley",
   "group": "experience"
  },
  {
   "id": "project",
   "title": "场地到访",
   "sub": "工作室与接待",
   "image": "street",
   "group": "project"
  },
  {
   "id": "custom",
   "title": "行程 DIY",
   "sub": "按天规划",
   "image": "svc-path",
   "group": "custom"
  }
 ],
 "services": [
  {
   "id": "shaxi-photo",
   "group": "photo",
   "type": "photo",
   "city": "shaxi",
   "title": "巷口人像散步",
   "provider": "沙溪巷口影像室",
   "image": "svc-portrait",
   "place": "寺登街与古戏台",
   "duration": "90 分钟",
   "summary": "一起沿街巷取景，拍摄自然光人像。",
   "includes": "一组拍摄与 3 张精修电子照片",
   "excludes": "服装、妆造及额外精修",
   "price": 180,
   "unit": "组",
   "capacity": 4,
   "area": "沙溪"
  },
  {
   "id": "xizhou-inn",
   "group": "stay",
   "type": "stay",
   "city": "dianxi",
   "title": "喜洲院落客房",
   "provider": "喜洲院落民宿",
   "image": "svc-room",
   "place": "喜洲古镇",
   "duration": "双人房",
   "summary": "住进白族院落，从晨间街市步行到稻田。",
   "includes": "一间双人客房住宿",
   "excludes": "餐食、接送与加床",
   "price": 368,
   "unit": "间夜",
   "capacity": 4,
   "area": "喜洲"
  },
  {
   "id": "shaxi-inn",
   "group": "stay",
   "type": "stay",
   "city": "shaxi",
   "title": "古镇东门小院",
   "provider": "东门小院接待处",
   "image": "svc-room",
   "place": "古镇东门",
   "duration": "庭院双床",
   "summary": "在古镇东门留宿，步行可到玉津桥。",
   "includes": "庭院双床房一间",
   "excludes": "餐食、接送与延迟退房",
   "price": 298,
   "unit": "间夜",
   "capacity": 3,
   "area": "沙溪"
  },
  {
   "id": "xizhou-transfer",
   "group": "transport",
   "type": "transfer",
   "city": "dianxi",
   "title": "喜洲接站与送机",
   "provider": "滇西用车服务站",
   "image": "svc-train",
   "place": "喜洲与大理交通枢纽",
   "duration": "单程",
   "summary": "按班次和行李安排专车，可选择接站、接机或返程。",
   "includes": "单程车辆、司机与基本行李位",
   "excludes": "超时等待、临时绕行",
   "price": 160,
   "unit": "车",
   "capacity": 4,
   "area": "喜洲"
  },
  {
   "id": "snow-charter",
   "group": "transport",
   "type": "charter",
   "city": "snow",
   "title": "玉湖村半日包车",
   "provider": "玉湖用车服务站",
   "image": "svc-car",
   "place": "丽江城区 · 玉湖村",
   "duration": "4 小时",
   "summary": "从城区接人，按约定顺序停靠村口与草甸。",
   "includes": "带司机用车 4 小时",
   "excludes": "门票、餐饮与超时用车",
   "price": 420,
   "unit": "车",
   "capacity": 6,
   "area": "丽江"
  },
  {
   "id": "shaxi-makeup",
   "group": "photo",
   "type": "makeup",
   "city": "shaxi",
   "title": "古镇妆发与造型",
   "provider": "沙溪妆造工作室",
   "image": "svc-hair",
   "place": "沙溪古镇工作室",
   "duration": "约 60 分钟",
   "summary": "先约妆面和发型，也可单独咨询上门服务。",
   "includes": "基础妆面与一次发型",
   "excludes": "服装租赁、饰品押金与上门交通",
   "price": 128,
   "unit": "人",
   "capacity": 4,
   "area": "沙溪"
  },
  {
   "id": "shaxi-film",
   "group": "photo",
   "type": "film",
   "city": "shaxi",
   "title": "古镇午后的旅行短片",
   "provider": "沙溪巷口影像室",
   "image": "svc-camera",
   "place": "沙溪古镇 · 寺登街",
   "duration": "约 2 小时",
   "summary": "和摄像师沿古镇街巷慢走，先看分镜和光线，再确定拍摄方案。",
   "includes": "两小时跟拍、一支约 45 秒竖屏短片与一次调整",
   "excludes": "额外时长、多场地交通与加急剪辑",
   "price": 460,
   "unit": "组",
   "capacity": 4,
   "area": "沙溪"
  },
  {
   "id": "xizhou-photo",
   "group": "photo",
   "type": "photo",
   "city": "dianxi",
   "title": "喜洲院落光影写真",
   "provider": "喜洲院落摄影室",
   "image": "svc-photo",
   "place": "喜洲古镇 · 院巷",
   "duration": "约 60 分钟",
   "summary": "在院落和木门之间，用自然侧光记录旅行人像。",
   "includes": "一小时拍摄与 3 张精修照片",
   "excludes": "服装、妆发及额外精修",
   "price": 220,
   "unit": "组",
   "capacity": 4,
   "area": "喜洲"
  },
  {
   "id": "xizhou-print",
   "group": "experience",
   "type": "experience",
   "city": "dianxi",
   "title": "白族甲马拓印",
   "provider": "喜洲手作院",
   "image": "svc-indigo",
   "place": "喜洲手作院",
   "duration": "约 90 分钟",
   "summary": "了解甲马纹样和纸张，手工完成一幅拓印。",
   "includes": "导师、工具和一份材料",
   "excludes": "加购材料与邮寄",
   "price": 98,
   "unit": "人",
   "capacity": 8,
   "area": "喜洲"
  },
  {
   "id": "snow-scenic",
   "group": "experience",
   "type": "site",
   "city": "snow",
   "title": "蓝月谷游览咨询",
   "provider": "蓝月谷在地咨询台",
   "image": "bluevalley",
   "place": "蓝月谷景区",
   "duration": "开放信息核对",
   "summary": "按游览日期核对交通、入园要求和可预约体验。",
   "includes": "游览动线、入园方式与开放信息答复",
   "excludes": "门票、景交车票和任何代收费用",
   "price": 0,
   "unit": "次",
   "capacity": 6,
   "area": "丽江"
  },
  {
   "id": "shaxi-guide",
   "group": "guide",
   "type": "guide",
   "city": "shaxi",
   "title": "屋檐与木窗导览",
   "provider": "沙溪巷口影像室",
   "image": "svc-guide",
   "place": "沙溪古镇",
   "duration": "90 分钟",
   "summary": "跟当地向导辨认古镇街巷里的屋脊、门廊和木窗。",
   "includes": "一次古镇步行讲解",
   "excludes": "餐食及另行收费的场馆",
   "price": 180,
   "unit": "组",
   "capacity": 6,
   "area": "沙溪"
  },
  {
   "id": "snow-guide",
   "group": "guide",
   "type": "guide",
   "city": "snow",
   "title": "玉湖村山脚散步",
   "provider": "玉湖村在地向导",
   "image": "svc-guide",
   "place": "玉湖村口",
   "duration": "半日",
   "summary": "按同行人的步行能力，协商一段村落慢走路线。",
   "includes": "村内半日步行讲解",
   "excludes": "交通、装备和高山登攀",
   "price": 240,
   "unit": "组",
   "capacity": 6,
   "area": "丽江"
  },
  {
   "id": "custom-day",
   "group": "custom",
   "type": "custom",
   "city": "dianxi",
   "title": "为旅程补上一天",
   "provider": "游心行程顾问",
   "image": "svc-path",
   "place": "滇西",
   "duration": "单日安排",
   "summary": "保留已经订好的安排，补上当天需要的交通、体验或休息时间。",
   "includes": "一份单日动线与衔接方案",
   "excludes": "方案中每项住宿、用车、体验的实际消费",
   "price": 0,
   "unit": "份",
   "capacity": 12,
   "area": "喜洲"
  },
  {
   "id": "custom-trip",
   "group": "custom",
   "type": "custom",
   "city": "snow",
   "title": "设计整段旅行",
   "provider": "游心行程顾问",
   "image": "svc-path",
   "place": "丽江及滇西沿线",
   "duration": "全程 DIY",
   "summary": "按目的地、日期和预算一起编排多日路线，再逐项核对供给。",
   "includes": "一份免费路线与分日预算建议",
   "excludes": "各项在地服务的实际预订及消费",
   "price": 0,
   "unit": "份",
   "capacity": 12,
   "area": "丽江"
  },
  {
   "id": "shaxi-project",
   "group": "project",
   "type": "project",
   "city": "shaxi",
   "title": "沙溪巷口影像室",
   "provider": "沙溪巷口影像室",
   "image": "street",
   "place": "沙溪古镇 · 寺登街",
   "duration": "到访咨询",
   "summary": "在这里安排巷口旅拍、建筑观察，或为小组咨询到访时段。",
   "includes": "开放时段、到达方式与接待条件答复",
   "excludes": "场地、拍摄、团体接待费用另议",
   "price": 0,
   "unit": "次",
   "capacity": 16,
   "area": "沙溪"
  }
 ],
 "tours": [
  {
   "id": "lake-story",
   "trip": "snow",
   "title": "湖水里的倒影",
   "image": "tour-poster-lake",
   "yuan": 690,
   "area": "丽江 · 蓝月谷",
   "kind": "湖畔摄影",
   "place": "蓝月谷湖岸",
   "summary": "在蓝月谷的水边取景，再走进树林，用两天收集同一片湖的不同颜色。",
   "days": [
    [
     "湖岸的颜色",
     "蓝月谷湖岸",
     "沿湖步行，练习把人物与雪山倒影放进同一幅画面。"
    ],
    [
     "林间的光",
     "蓝月谷步道",
     "从林荫走向湖岸，在光线转折处选片。"
    ]
   ],
   "length": "2天1夜",
   "supplier": {
    "includes": "两日摄影主题安排、现场导览。",
    "extra": "到达交通、住宿、门票及餐费自行承担。",
    "strength": "轻步行，沿湖岸、山麓或古镇街巷分段停留。",
    "audience": "喜欢轻步行与旅行摄影的成人。",
    "prep": "穿便于步行的鞋，携带饮水、相机或手机；出发前安排一晚住宿。",
    "name": "丽江清溪旅行社",
    "policyHours": 48,
    "lateRate": 0.8
   },
   "minimum": 4,
   "times": [
    [
     "09:00",
     "蓝月谷湖岸集合"
    ]
   ],
   "poster": "tour-poster-lake",
   "posterName": "蓝月谷",
   "featured": true,
   "priceUnit": "人",
   "blocks": [
    {
     "day": 1,
     "title": "把岸线留在画面里",
     "image": "tour-poster-lake",
     "caption": "湖岸与雪山倒影 · 竖幅取景示意",
     "text": "走到水面较平静的一段，回头看看刚走过的岸线。让岸线从画面一角伸向远处，给倒影留出下半幅。"
    },
    {
     "day": 1,
     "title": "当天的手账",
     "text": "选一张有风、一张无风的湖面。写下你更想记住哪一刻。"
    },
    {
     "day": 2,
     "title": "从林边望向远山",
     "image": "snowpeak",
     "caption": "山脚的云影 · 横幅取景示意",
     "text": "在林边停一站。先用近处的枝叶框住远山，再往前走几步，用横幅拍下山谷两侧的轮廓。"
    },
    {
     "day": 2,
     "title": "把两天排成一页",
     "text": "把第一天的竖幅和今天的横幅放在一起。给每张照片写上拍摄时间，看看湖水的颜色变了多少。"
    }
   ],
   "provider": "丽江清溪旅行社",
   "price": 690,
   "unit": "人"
  },
  {
   "id": "town-story",
   "trip": "shaxi",
   "title": "沙溪巷口的晚光",
   "image": "tour-poster-town",
   "yuan": 780,
   "area": "大理 · 剑川沙溪",
   "kind": "古镇摄影",
   "place": "沙溪古镇东门",
   "summary": "从第一天的巷口晚光走到第二天的木窗与屋檐，在同一座古镇里慢看两次。",
   "days": [
    [
     "走进街巷",
     "沙溪古镇",
     "沿石板街拍摄院门前的逆光。"
    ],
    [
     "慢看屋檐",
     "沙溪老街",
     "观察木构屋檐的阴影，整理一页老街手账。"
    ]
   ],
   "length": "2天1夜",
   "supplier": {
    "includes": "两日摄影主题安排、现场导览。",
    "extra": "到达交通、住宿、门票及餐费自行承担。",
    "strength": "轻步行，沿湖岸、山麓或古镇街巷分段停留。",
    "audience": "喜欢轻步行与旅行摄影的成人。",
    "prep": "穿便于步行的鞋，携带饮水、相机或手机；出发前安排一晚住宿。",
    "name": "剑川茶马旅行社",
    "policyHours": 72,
    "lateRate": 0.9
   },
   "minimum": 4,
   "times": [
    [
     "09:00",
     "沙溪古镇东门集合"
    ]
   ],
   "poster": "tour-poster-town",
   "posterName": "沙溪",
   "featured": false,
   "priceUnit": "人",
   "blocks": [
    {
     "day": 1,
     "image": "shaxi",
     "caption": "沙溪古镇的木构屋檐。"
    },
    {
     "day": 2,
     "image": "tour-poster-town",
     "caption": "街巷取景示意。"
    }
   ],
   "provider": "剑川茶马旅行社",
   "price": 780,
   "unit": "人"
  },
  {
   "id": "ridge-story",
   "trip": "snow",
   "title": "白水河畔看雪山",
   "image": "tour-poster-snow",
   "yuan": 880,
   "area": "丽江 · 玉龙雪山",
   "kind": "山野摄影",
   "place": "白水河观景区域",
   "summary": "先沿白水河找远山的前景，再从山麓看清晨的雪线。",
   "days": [
    [
     "白水河边",
     "白水河观景区域",
     "在河边练习用碎石与河岸作前景。"
    ],
    [
     "山脚的清晨",
     "玉龙雪山山麓",
     "从不同高度观察山体和雪线的关系。"
    ]
   ],
   "length": "2天1夜",
   "supplier": {
    "includes": "两日摄影主题安排、现场导览。",
    "extra": "到达交通、住宿、门票及餐费自行承担。",
    "strength": "轻步行，沿湖岸、山麓或古镇街巷分段停留。",
    "audience": "喜欢轻步行与旅行摄影的成人。",
    "prep": "穿便于步行的鞋，携带饮水、相机或手机；出发前安排一晚住宿。",
    "name": "玉龙山麓旅行社",
    "policyHours": 72,
    "lateRate": 0.85
   },
   "minimum": 4,
   "times": [
    [
     "09:00",
     "白水河观景区域集合"
    ]
   ],
   "poster": "tour-poster-snow",
   "posterName": "白水河",
   "featured": false,
   "priceUnit": "人",
   "blocks": [
    {
     "day": 1,
     "image": "snowpeak",
     "caption": "从山脚远望玉龙雪山。"
    }
   ],
   "provider": "玉龙山麓旅行社",
   "price": 880,
   "unit": "人"
  },
  {
   "trip": "shaxi",
   "title": "沙溪古镇与茶马古道",
   "image": "tour-poster-town",
   "place": "沙溪 · 寺登街戏台前",
   "kind": "古镇步行",
   "length": "半日",
   "yuan": 180,
   "summary": "从老戏台走到玉津桥，在马帮穿过的街巷里停一停。",
   "times": [
    [
     "09:00",
     "寺登街会合"
    ],
    [
     "10:00",
     "古巷与茶马驿道"
    ],
    [
     "11:30",
     "玉津桥散团"
    ]
   ],
   "id": "shaxi-main",
   "index": 0,
   "supplier": {
    "name": "茶马山径旅行社",
    "short": "茶马山径",
    "includes": "古道讲解、带队与沿途茶歇",
    "extra": "往返古镇的交通、正餐与个人消费",
    "strength": "古镇石板路，缓步约 3 公里",
    "audience": "喜欢历史街巷、能连续步行约一小时的旅客",
    "prep": "穿防滑步行鞋，带水及薄外套。",
    "policyHours": 48,
    "lateRate": 0.9
   },
   "poster": "tour-poster-town",
   "posterName": "沙溪",
   "featured": false,
   "priceUnit": "人",
   "area": "沙溪",
   "blocks": [],
   "provider": "茶马山径旅行社",
   "price": 180,
   "unit": "人"
  },
  {
   "trip": "dianxi",
   "title": "喜洲稻田到洱海",
   "image": "tour-poster-xizhou",
   "place": "喜洲 · 四方街街口",
   "kind": "湖岸漫游",
   "length": "一日",
   "yuan": 260,
   "summary": "穿过喜洲的街巷和稻田，到洱海边等傍晚的光。",
   "times": [
    [
     "10:00",
     "喜洲四方街会合"
    ],
    [
     "13:30",
     "稻田慢行"
    ],
    [
     "17:00",
     "洱海西岸散团"
    ]
   ],
   "id": "dianxi-main",
   "index": 1,
   "supplier": {
    "name": "苍洱慢行旅行社",
    "short": "苍洱慢行",
    "includes": "湖岸带队、村落讲解与路线资料",
    "extra": "前往喜洲的交通、餐费与自行租车",
    "strength": "村道与湖岸步行，以平路为主",
    "audience": "偏爱村落摄影与轻量徒步的旅客",
    "prep": "携带遮阳帽、饮水，湖边风大可备轻便外套。",
    "policyHours": 24,
    "lateRate": 0.8
   },
   "poster": "tour-poster-xizhou",
   "posterName": "喜洲",
   "featured": false,
   "priceUnit": "人",
   "area": "喜洲",
   "blocks": [],
   "provider": "苍洱慢行旅行社",
   "price": 0,
   "unit": "人"
  },
  {
   "trip": "snow",
   "title": "雪山下的村落",
   "image": "tour-poster-snow",
   "place": "丽江 · 玉湖村游客中心",
   "kind": "村落探访",
   "length": "半日",
   "yuan": 220,
   "summary": "沿着玉湖村的石巷慢慢走，到村外草甸看山。",
   "times": [
    [
     "09:30",
     "玉湖村会合"
    ],
    [
     "10:20",
     "沿石巷入村"
    ],
    [
     "12:00",
     "草甸观景后返回"
    ]
   ],
   "id": "snow-main",
   "index": 2,
   "supplier": {
    "name": "玉龙山麓旅行社",
    "short": "玉龙山麓",
    "includes": "当地领队、沿途讲解与徒步指引",
    "extra": "景区入园票、景交车、餐费与个人消费",
    "strength": "高海拔山麓步道，有少量坡段",
    "audience": "已适应当地海拔、能独立完成山麓步行的旅客",
    "prep": "准备保暖衣物，提前核对入园票及交通安排。",
    "policyHours": 72,
    "lateRate": 0.85
   },
   "poster": "tour-poster-snow",
   "posterName": "玉湖村",
   "featured": false,
   "priceUnit": "人",
   "area": "丽江",
   "blocks": [],
   "provider": "玉龙山麓旅行社",
   "price": 220,
   "unit": "人"
  },
  {
   "trip": "shaxi",
   "variant": "dusk",
   "title": "玉津桥的黄昏",
   "image": "tour-poster-town",
   "place": "沙溪 · 玉津桥西岸",
   "kind": "黄昏散步",
   "length": "2 小时",
   "yuan": 120,
   "summary": "顺着黑潓江步行，等一束夕光落在桥面上。",
   "times": [
    [
     "16:00",
     "玉津桥西岸会合"
    ],
    [
     "17:00",
     "河岸取景"
    ],
    [
     "18:00",
     "回到古桥"
    ]
   ],
   "id": "shaxi-dusk",
   "index": 3,
   "supplier": {
    "name": "茶马山径旅行社",
    "short": "茶马山径",
    "includes": "古道讲解、带队与沿途茶歇",
    "extra": "往返古镇的交通、正餐与个人消费",
    "strength": "古镇石板路，缓步约 3 公里",
    "audience": "喜欢历史街巷、能连续步行约一小时的旅客",
    "prep": "穿防滑步行鞋，带水及薄外套。",
    "policyHours": 48,
    "lateRate": 0.9
   },
   "poster": "tour-poster-town",
   "posterName": "玉津桥",
   "featured": false,
   "priceUnit": "人",
   "area": "沙溪",
   "blocks": [],
   "provider": "茶马山径旅行社",
   "price": 120,
   "unit": "人"
  },
  {
   "trip": "dianxi",
   "variant": "town",
   "title": "喜洲街巷晨行",
   "image": "tour-poster-xizhou",
   "place": "喜洲 · 四方街街口",
   "kind": "古镇步行",
   "length": "半日",
   "yuan": 160,
   "summary": "穿过晨间的街市，沿白族民居的院墙去稻田边散步。",
   "times": [
    [
     "08:30",
     "四方街会合"
    ],
    [
     "09:30",
     "白族民居街巷"
    ],
    [
     "11:00",
     "稻田旁散团"
    ]
   ],
   "id": "dianxi-town",
   "index": 4,
   "supplier": {
    "name": "苍洱慢行旅行社",
    "short": "苍洱慢行",
    "includes": "湖岸带队、村落讲解与路线资料",
    "extra": "前往喜洲的交通、餐费与自行租车",
    "strength": "村道与湖岸步行，以平路为主",
    "audience": "偏爱村落摄影与轻量徒步的旅客",
    "prep": "携带遮阳帽、饮水，湖边风大可备轻便外套。",
    "policyHours": 24,
    "lateRate": 0.8
   },
   "poster": "tour-poster-xizhou",
   "posterName": "喜洲",
   "featured": false,
   "priceUnit": "人",
   "area": "喜洲",
   "blocks": [],
   "provider": "苍洱慢行旅行社",
   "price": 160,
   "unit": "人"
  },
  {
   "trip": "snow",
   "variant": "lake",
   "title": "蓝月谷湖畔慢走",
   "image": "tour-poster-lake",
   "place": "丽江 · 蓝月谷观景区入口",
   "kind": "湖畔步行",
   "length": "半日",
   "yuan": 180,
   "summary": "从湖畔步道望向玉龙雪山，经过浅滩和林边的休息点。",
   "times": [
    [
     "10:00",
     "观景区入口会合"
    ],
    [
     "10:40",
     "湖畔步道"
    ],
    [
     "12:30",
     "原处返回"
    ]
   ],
   "id": "snow-lake",
   "index": 5,
   "supplier": {
    "name": "玉龙山麓旅行社",
    "short": "玉龙山麓",
    "includes": "当地领队、沿途讲解与徒步指引",
    "extra": "景区入园票、景交车、餐费与个人消费",
    "strength": "高海拔山麓步道，有少量坡段",
    "audience": "已适应当地海拔、能独立完成山麓步行的旅客",
    "prep": "准备保暖衣物，提前核对入园票及交通安排。",
    "policyHours": 72,
    "lateRate": 0.85
   },
   "poster": "tour-poster-lake",
   "posterName": "蓝月谷",
   "featured": false,
   "priceUnit": "人",
   "area": "丽江",
   "blocks": [],
   "provider": "玉龙山麓旅行社",
   "price": 180,
   "unit": "人"
  }
 ],
 "cities": {
  "dianxi": "喜洲",
  "shaxi": "沙溪",
  "snow": "丽江"
 }
};

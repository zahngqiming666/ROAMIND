module.exports = {
  "version": 1,
  "plan": {
    "title": "滇西慢行",
    "startDate": "2026-11-26",
    "destinations": [
      "喜洲",
      "洱海"
    ],
    "template": "lake",
    "itinerary": {
      "days": [
        {
          "id": "xizhou",
          "title": "走进喜洲"
        },
        {
          "id": "erhai",
          "title": "沿湖慢行"
        }
      ],
      "entries": [
        {
          "id": "route-dianxi-town-0",
          "dayId": "xizhou",
          "kind": "route",
          "refId": "dianxi-town",
          "title": "四方街会合",
          "time": "08:30",
          "place": "四方街会合",
          "note": ""
        },
        {
          "id": "route-dianxi-town-1",
          "dayId": "xizhou",
          "kind": "route",
          "refId": "dianxi-town",
          "title": "白族民居街巷",
          "time": "09:30",
          "place": "白族民居街巷",
          "note": ""
        },
        {
          "id": "route-dianxi-town-2",
          "dayId": "xizhou",
          "kind": "route",
          "refId": "dianxi-town",
          "title": "稻田旁散团",
          "time": "11:00",
          "place": "稻田旁散团",
          "note": ""
        },
        {
          "id": "route-dianxi-main-0",
          "dayId": "erhai",
          "kind": "route",
          "refId": "dianxi-main",
          "title": "喜洲四方街会合",
          "time": "10:00",
          "place": "喜洲四方街会合",
          "note": ""
        },
        {
          "id": "route-dianxi-main-1",
          "dayId": "erhai",
          "kind": "route",
          "refId": "dianxi-main",
          "title": "稻田慢行",
          "time": "13:30",
          "place": "稻田慢行",
          "note": ""
        },
        {
          "id": "route-dianxi-main-2",
          "dayId": "erhai",
          "kind": "route",
          "refId": "dianxi-main",
          "title": "洱海西岸散团",
          "time": "17:00",
          "place": "洱海西岸散团",
          "note": ""
        },
        {
          "id": "service-xizhou-inn",
          "dayId": "xizhou",
          "kind": "service",
          "refId": "xizhou-inn",
          "title": "喜洲院落客房",
          "time": "17:30",
          "place": "喜洲古镇",
          "note": "候选住宿，出发前自行确认。"
        },
        {
          "id": "lake-sunset",
          "dayId": "erhai",
          "kind": "activity",
          "refId": "",
          "title": "码头看落日",
          "time": "18:10",
          "place": "洱海西岸",
          "note": "沿岸步行到码头。"
        },
        {
          "id": "service-xizhou-photo",
          "dayId": "",
          "kind": "service",
          "refId": "xizhou-photo",
          "title": "喜洲院落光影写真",
          "time": "",
          "place": "喜洲古镇 · 院巷",
          "note": ""
        }
      ]
    },
    "routes": [
      {
        "id": "dianxi-town",
        "title": "喜洲街巷晨行",
        "provider": "苍洱慢行旅行社",
        "place": "喜洲 · 四方街街口",
        "stops": [
          "四方街会合",
          "白族民居街巷",
          "稻田旁散团"
        ],
        "segments": [
          {
            "when": "08:30",
            "where": "四方街会合",
            "note": ""
          },
          {
            "when": "09:30",
            "where": "白族民居街巷",
            "note": ""
          },
          {
            "when": "11:00",
            "where": "稻田旁散团",
            "note": ""
          }
        ]
      },
      {
        "id": "dianxi-main",
        "title": "喜洲稻田到洱海",
        "provider": "苍洱慢行旅行社",
        "place": "喜洲 · 四方街街口",
        "stops": [
          "喜洲四方街会合",
          "稻田慢行",
          "洱海西岸散团"
        ],
        "segments": [
          {
            "when": "10:00",
            "where": "喜洲四方街会合",
            "note": ""
          },
          {
            "when": "13:30",
            "where": "稻田慢行",
            "note": ""
          },
          {
            "when": "17:00",
            "where": "洱海西岸散团",
            "note": ""
          }
        ]
      }
    ],
    "services": [
      {
        "id": "xizhou-inn",
        "title": "喜洲院落客房",
        "provider": "喜洲院落民宿",
        "place": "喜洲古镇",
        "duration": "双人房",
        "includes": "一间双人客房住宿",
        "priceHint": "保存时参考 ¥368 起 / 间夜"
      },
      {
        "id": "xizhou-photo",
        "title": "喜洲院落光影写真",
        "provider": "喜洲院落摄影室",
        "place": "喜洲古镇 · 院巷",
        "duration": "约 60 分钟",
        "includes": "一小时拍摄与 3 张精修照片",
        "priceHint": "保存时参考 ¥220 起 / 组"
      }
    ]
  },
  "cover": "/folio/art/cover.jpg",
  "pages": [
    {
      "title": "落日停在洱海",
      "image": "/folio/art/leaf-1.jpg",
      "credit": "demo-erhai",
      "motion": {
        "kind": "video",
        "frame": {
          "cx": 191.95026723241722,
          "cy": 162.00082467608738,
          "width": 330,
          "height": 164,
          "angle": -1.9,
          "fit": "cover"
        },
        "src": "bundle:video"
      }
    },
    {
      "title": "把云南的鸟鸣也留下",
      "image": "/folio/art/leaf-2.jpg",
      "credit": "demo-yunnan-birds",
      "audio": "bundle:birds"
    },
    {
      "title": "喜洲，桥下有另一座桥",
      "image": "/folio/art/leaf-3.jpg",
      "credit": "demo-xizhou",
      "motion": {
        "kind": "live",
        "frame": {
          "cx": 171.23757445610786,
          "cy": 286.5098520326621,
          "width": 269,
          "height": 129,
          "angle": -4.3,
          "fit": "cover"
        },
        "src": "bundle:live"
      }
    },
    {
      "title": "一艘船的留白",
      "image": "/folio/art/leaf-4.jpg",
      "credit": "demo-erhai"
    },
    {
      "title": "岸边的石头还暖着",
      "image": "/folio/art/leaf-5.jpg",
      "credit": "demo-erhai"
    }
  ]
};

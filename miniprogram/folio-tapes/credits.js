require('../utils/appearance').registerPage({onShow(){wx.setNavigationBarColor?.({frontColor:'#ffffff',backgroundColor:'#101f1b'});},data:{credits:[
 {title:'落日停在洱海',by:'Liuxingy · 大理才村的洱海。节选 00:01–00:08，静音转码，封面取自首帧。原片、剪辑及首帧按 CC BY-SA 4.0 提供。',url:'https://commons.wikimedia.org/wiki/File:大理才村的洱海.webm',license:'https://creativecommons.org/licenses/by-sa/4.0/'},
 {title:'云南村边 · 鸟鸣实录',by:'Kevin Luce（kevp888），云南村边实录。节选 00:03–00:12，调整响度与淡入淡出，转为单声道 WAV。CC BY 4.0。',url:'https://freesound.org/people/kevp888/sounds/440443/',license:'https://creativecommons.org/licenses/by/4.0/'},
 {title:'喜洲，桥下有另一座桥',by:'摄影 Zhijian Wu。原作制成三秒缓动照片。',url:'https://unsplash.com/photos/a-bridge-over-a-body-of-water-surrounded-by-trees-uptl263TVc0'},
 {title:'一艘船的留白',by:'摄影 Cuvii。',url:'https://unsplash.com/photos/a-lone-boat-travels-across-a-calm-vast-lake-VkcnZ_CJgZ4'},
 {title:'岸边的石头还暖着',by:'摄影 Hoang Nguyen。',url:'https://unsplash.com/photos/a-scenic-view-of-a-lake-and-mountains-Nirser_tCTE'}
 ]},copy(e){wx.setClipboardData({data:e.currentTarget.dataset.url});}});

import type { Obstacle, IslandGround } from '../pathfinding';
import type { NpcDef } from '../three3d/actors/npcs3d';

export interface Station {
  id:string;
  title:string;
  x:number;
  y:number;
}
export interface Region {
  id:string;
  stamp:string;
  color:string;
  spawn:number[];
  back:number[];
  next:number[];
  nextId:string;
  stops:Station[];
  obstacles:Obstacle[];
  water:{cx:number;cy:number;rx:number;ry:number}[];
  ground?:IslandGround;
  locals:NpcDef[];
}

export const regions:Record<string,Region> = {
  map4: {
    id: "map4",
    stamp: "潮汐",
    color: "#146780",
    spawn: [1200,1350],
    back: [720,1370],
    next: [2200,800],
    nextId: "map5",
    obstacles: [
      {"kind":"rect","x":0,"y":0,"w":2400,"h":500},
      {"kind":"rect","x":405,"y":550,"w":210,"h":145},
      {"kind":"rect","x":1685,"y":830,"w":210,"h":145},
      {"kind":"circle","cx":1190,"cy":795,"r":72},
      {"kind":"circle","cx":340,"cy":835,"r":90}
    ],
    water: [{"cx":1200,"cy":355,"rx":1040,"ry":145}],
    stops: [
      {"id":"basket","title":"拾贝篮","x":1120,"y":1170},
      {"id":"shell0","title":"桃心贝","x":580,"y":835},
      {"id":"surf","title":"追浪浅滩","x":1180,"y":555},
      {"id":"craft","title":"贝壳工坊","x":1790,"y":1000},
      {"id":"tower","title":"救生塔","x":510,"y":720},
      {"id":"castle","title":"沙堡","x":1190,"y":890},
      {"id":"shelter","title":"避雨伞棚","x":1490,"y":1120},
      {"id":"shell1","title":"珊瑚贝","x":860,"y":630},
      {"id":"shell2","title":"白贝","x":1100,"y":695},
      {"id":"shell3","title":"条纹贝","x":1480,"y":650},
      {"id":"shell4","title":"紫贝","x":1700,"y":715},
      {"id":"shell5","title":"泡泡贝","x":780,"y":970},
      {"id":"shell6","title":"落霞贝","x":1510,"y":855},
      {"id":"shell7","title":"星沙贝","x":1980,"y":720}
    ],
    locals: [
      {"id":"guide_4_0","name":"蓝蓝","title":"海滩救生员","x":1045,"y":1172,"avatarId":"avatar_06_sailor","greeting":"拿个篮子去礁石边吧，领队鸭见到贝壳就会啄沙。","topics":[{"label":"旅行提示","reply":"雷暴时去海风伞棚翻一翻漂流篮。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]},
      {"id":"guide_4_1","name":"螺螺","title":"贝壳匠人","x":1685,"y":1020,"avatarId":"avatar_04_strawberry","greeting":"收好五种花纹，再点贝壳工坊，我来把它们串成一串。","topics":[{"label":"旅行提示","reply":"堆好沙堡以后，在浅滩边看看鸭队追浪。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]}
    ]
  },
  map5: {
    id: "map5",
    stamp: "蜂蜜",
    color: "#99415A",
    spawn: [1200,1350],
    back: [720,1370],
    next: [2200,800],
    nextId: "map6",
    obstacles: [
      {"kind":"rect","x":715,"y":420,"w":210,"h":145},
      {"kind":"rect","x":1475,"y":420,"w":210,"h":145},
      {"kind":"circle","cx":1200,"cy":800,"r":95}
    ],
    water: [],
    stops: [
      {"id":"order","title":"订单板","x":1180,"y":1020},
      {"id":"honey","title":"蜂蜜铺","x":1580,"y":640},
      {"id":"oven","title":"街边烤箱","x":820,"y":640},
      {"id":"deliver","title":"喷泉交付","x":1380,"y":880},
      {"id":"bounce0","title":"西蹦床","x":650,"y":1100},
      {"id":"bounce1","title":"东蹦床","x":1750,"y":1100},
      {"id":"bakery","title":"蛋糕坊门口","x":820,"y":590},
      {"id":"shop","title":"蜂蜜铺门口","x":1580,"y":590},
      {"id":"pack","title":"打包台","x":970,"y":825}
    ],
    locals: [
      {"id":"guide_5_0","name":"绵绵","title":"甜点师","x":1090,"y":1035,"avatarId":"avatar_04_strawberry","greeting":"接了订单先去右手边的蜂蜜铺，再去左边烤蛋糕。","topics":[{"label":"旅行提示","reply":"蛋糕烤好会响铃，烤箱一直替你保温。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]},
      {"id":"guide_5_1","name":"小蜜","title":"蜜蜂邮差","x":1670,"y":646,"avatarId":"avatar_01_overalls","greeting":"我今天送来了三种蜜，选错口味也能重配。","topics":[{"label":"旅行提示","reply":"街边有两张蹦床，等烤箱时不妨去跳跳。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]}
    ]
  },
  map6: {
    id: "map6",
    stamp: "暖汤",
    color: "#286858",
    spawn: [1200,1350],
    back: [720,1370],
    next: [2200,800],
    nextId: "map7",
    obstacles: [
      {"kind":"ellipse","cx":780,"cy":945,"rx":180,"ry":110},
      {"kind":"ellipse","cx":1620,"cy":945,"rx":180,"ry":110},
      {"kind":"ellipse","cx":1200,"cy":660,"rx":180,"ry":110},
      {"kind":"rect","x":1095,"y":260,"w":210,"h":145},
      {"kind":"rect","x":295,"y":790,"w":210,"h":145}
    ],
    water: [{"cx":780,"cy":945,"rx":180,"ry":110},{"cx":1620,"cy":945,"rx":180,"ry":110},{"cx":1200,"cy":660,"rx":180,"ry":110}],
    stops: [
      {"id":"snow","title":"雪人坪","x":1030,"y":1230},
      {"id":"bath0","title":"西池木阶","x":780,"y":1100},
      {"id":"bath1","title":"后池泡汤","x":1200,"y":815},
      {"id":"inn","title":"温泉汤屋","x":1200,"y":430},
      {"id":"bath2","title":"东池木阶","x":1620,"y":1100},
      {"id":"cabin","title":"雪松小屋","x":400,"y":960},
      {"id":"manager","title":"管理人","x":1390,"y":1190},
      {"id":"sculpt","title":"雪雕师","x":760,"y":1230},
      {"id":"fire","title":"暖炉","x":525,"y":980}
    ],
    locals: [
      {"id":"guide_6_0","name":"小柚","title":"温泉管理人","x":1430,"y":1160,"avatarId":"avatar_01_overalls","greeting":"找个喜欢的池子，站在木阶旁陪鸭鸭泡十秒。","topics":[{"label":"旅行提示","reply":"雷暴时去小屋的暖炉边取暖也行。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]},
      {"id":"guide_6_1","name":"白团","title":"雪雕师","x":720,"y":1200,"avatarId":"avatar_05_beret","greeting":"雪球、胡萝卜、围巾，去雪人坪试试这三步！","topics":[{"label":"旅行提示","reply":"小心别让鸭鸭啄走我的胡萝卜呀。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]}
    ]
  },
  map7: {
    id: "map7",
    stamp: "流萤",
    color: "#25527E",
    spawn: [1200,1460],
    back: [590,1430],
    next: [2200,800],
    nextId: "map8",
    obstacles: [
      {"kind":"ellipse","cx":1200,"cy":1100,"rx":940,"ry":300,"deck":{"x":1130,"y":755,"w":140,"h":680}},
      {"kind":"rect","x":1095,"y":320,"w":210,"h":145},
      {"kind":"rect","x":395,"y":585,"w":210,"h":145}
    ],
    water: [{"cx":1200,"cy":1100,"rx":940,"ry":300}],
    stops: [
      {"id":"lamp0","title":"桥头灯","x":1200,"y":1340},
      {"id":"fish1","title":"中央钓台","x":1200,"y":1070},
      {"id":"keeper","title":"辨鱼台","x":1440,"y":670},
      {"id":"watch","title":"观萤塔","x":1200,"y":490},
      {"id":"fish0","title":"左钓台","x":890,"y":755},
      {"id":"fish2","title":"右钓台","x":1510,"y":755},
      {"id":"gear","title":"渔具屋","x":500,"y":755},
      {"id":"fisher","title":"渔夫","x":1245,"y":930},
      {"id":"flute","title":"苇笛","x":1890,"y":695},
      {"id":"lamp1","title":"灯二","x":1200,"y":1220},
      {"id":"lamp2","title":"灯三","x":1200,"y":1100},
      {"id":"lamp3","title":"灯四","x":1200,"y":980},
      {"id":"lamp4","title":"灯五","x":1200,"y":860},
      {"id":"lamp5","title":"灯六","x":1200,"y":740}
    ],
    locals: [
      {"id":"guide_7_0","name":"萤婆婆","title":"守萤人","x":1505,"y":645,"avatarId":"avatar_05_beret","greeting":"点亮两盏桥灯，再去钓台。水面出现第二道圆环时收竿。","topics":[{"label":"旅行提示","reply":"钓到鱼先找我辨认，再去塔下盖章。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]},
      {"id":"guide_7_1","name":"老芦","title":"渔夫","x":1242,"y":896,"avatarId":"avatar_06_sailor","greeting":"东中西三个钓台鱼种不同。听见鸭叫，留意鱼漂。","topics":[{"label":"旅行提示","reply":"雷暴时我收竿回屋，你可以去渔具屋辨认鱼影。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]}
    ]
  },
  map8: {
    id: "map8",
    stamp: "枫叶",
    color: "#994A26",
    spawn: [1200,1350],
    back: [720,1370],
    next: [2200,800],
    nextId: "map9",
    obstacles: [
      {"kind":"rect","x":440,"y":940,"w":210,"h":145},
      {"kind":"circle","cx":1200,"cy":790,"r":150},
      {"kind":"circle","cx":860,"cy":510,"r":68},
      {"kind":"circle","cx":1780,"cy":625,"r":82}
    ],
    water: [],
    stops: [
      {"id":"trail","title":"松鼠路标","x":1390,"y":1190},
      {"id":"tap0","title":"东桶","x":1440,"y":865},
      {"id":"boil","title":"糖坊熬制","x":545,"y":1110},
      {"id":"tree","title":"枫树屋","x":1200,"y":1010},
      {"id":"mushroom","title":"蘑菇圈","x":845,"y":1050},
      {"id":"leaf","title":"落叶堆","x":1760,"y":1100},
      {"id":"tap1","title":"北桶","x":1200,"y":545},
      {"id":"tap2","title":"西桶","x":945,"y":810},
      {"id":"tap3","title":"南桶","x":1020,"y":955},
      {"id":"swing","title":"藤秋千","x":1630,"y":710},
      {"id":"witch","title":"糖果女巫","x":665,"y":1010}
    ],
    locals: [
      {"id":"guide_8_0","name":"栗子","title":"松鼠快递员","x":1470,"y":1185,"avatarId":"avatar_06_sailor","greeting":"先读路标。大枫树周围有四只桶，接两只不同桶的糖汁。","topics":[{"label":"旅行提示","reply":"糖坊在西侧。闻到甜味就到树屋去分糖！","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]},
      {"id":"guide_8_1","name":"糖果女巫","title":"糖坊主人","x":680,"y":990,"avatarId":"avatar_04_strawberry","greeting":"熬糖要等半分钟。找找东边谁藏在落叶堆里？","topics":[{"label":"旅行提示","reply":"同一只桶只能装一份，认准不同颜色的提手。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]}
    ]
  },
  map9: {
    id: "map9",
    stamp: "云朵",
    color: "#675090",
    spawn: [1200,1040],
    back: [1000,990],
    next: [1400,990],
    nextId: "map10",
    obstacles: [
      {"kind":"circle","cx":500,"cy":450,"r":82},
      {"kind":"circle","cx":1900,"cy":450,"r":82}
    ],
    water: [],
    ground: {"islands":[[1200,800,350],[500,500,210],[1900,500,210],[500,1200,210],[1900,1200,210]],"bridges":[[1200,800,500,500,140],[1200,800,1900,500,140],[1200,800,500,1200,140],[1200,800,1900,1200,140]]},
    stops: [
      {"id":"host","title":"主持台","x":1200,"y":800},
      {"id":"horse","title":"旋转木马","x":500,"y":600},
      {"id":"wheel","title":"摩天轮","x":1900,"y":600},
      {"id":"tickets","title":"奖券亭","x":1900,"y":1200},
      {"id":"balloon","title":"气球摊","x":500,"y":1200},
      {"id":"bounce2","title":"蹦云床","x":1210,"y":590},
      {"id":"overlook","title":"南岛观景","x":560,"y":1140},
      {"id":"artist","title":"气球匠","x":425,"y":1150}
    ],
    locals: [
      {"id":"guide_9_0","name":"朵朵","title":"嘉年华主持","x":1260,"y":760,"avatarId":"avatar_04_strawberry","greeting":"拿票根，坐木马和摩天轮，两次体验各盖一个印。","topics":[{"label":"旅行提示","reply":"雷暴时先下车，天晴再来。云桥照常通行。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]},
      {"id":"guide_9_1","name":"阿彩","title":"气球匠","x":406,"y":1120,"avatarId":"avatar_01_overalls","greeting":"我把天空的颜色都装进气球啦。点点摊子换颜色。","topics":[{"label":"旅行提示","reply":"东南边的小岛有奖券亭，记得去盖章。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]}
    ]
  },
  map10: {
    id: "map10",
    stamp: "极光",
    color: "#51498F",
    spawn: [1200,1350],
    back: [720,1370],
    next: [2200,800],
    nextId: "map2",
    obstacles: [
      {"kind":"ellipse","cx":1200,"cy":800,"rx":500,"ry":300,"deck":{"x":1140,"y":450,"w":120,"h":700}},
      {"kind":"rect","x":1095,"y":240,"w":210,"h":145},
      {"kind":"rect","x":235,"y":730,"w":210,"h":145}
    ],
    water: [{"cx":1200,"cy":800,"rx":500,"ry":300}],
    stops: [
      {"id":"stars","title":"星屑坪","x":1200,"y":1210},
      {"id":"tone0","title":"西岸水晶","x":565,"y":800},
      {"id":"dome","title":"观测站","x":1200,"y":410},
      {"id":"lantern","title":"湖心放灯","x":1200,"y":800},
      {"id":"tone1","title":"西南晶","x":790,"y":1110},
      {"id":"tone2","title":"南岸西晶","x":1000,"y":1170},
      {"id":"tone3","title":"西北晶","x":765,"y":480},
      {"id":"tone4","title":"东北晶","x":1635,"y":480},
      {"id":"tone5","title":"东岸晶","x":1835,"y":800},
      {"id":"tone6","title":"东南晶","x":1610,"y":1110},
      {"id":"tone7","title":"南岸东晶","x":1400,"y":1170},
      {"id":"cave","title":"水晶洞","x":340,"y":900},
      {"id":"scholar","title":"极光学者","x":1400,"y":400},
      {"id":"guard","title":"水晶守护者","x":450,"y":960}
    ],
    locals: [
      {"id":"guide_10_0","name":"北辰","title":"极光学者","x":1410,"y":382,"avatarId":"avatar_01_overalls","greeting":"先在星屑坪听第一声，再到湖边敲响八枚水晶。","topics":[{"label":"旅行提示","reply":"穹顶记得你敲过的顺序。雷暴也可以在站内合奏。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]},
      {"id":"guide_10_1","name":"晶晶","title":"水晶守护者","x":429,"y":941,"avatarId":"avatar_05_beret","greeting":"每枚水晶都有图形。只看图案也能合奏。","topics":[{"label":"旅行提示","reply":"放灯时，你的鸭队会把桥心留出来。","emote":"wave"},{"label":"鸭鸭邮戳","reply":"旅程结束后打开地图，看看你的新邮戳吧！带一只鸭也能完成。","emote":"hearts"}]}
    ]
  },
};

export function station(map:string,id:string) {
  return regions[map]?.stops.find(s=>s.id===id);
}

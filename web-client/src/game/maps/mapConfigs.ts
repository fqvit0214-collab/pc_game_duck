import { regions } from './regions';
import type { Obstacle } from '../pathfinding';
import type { NpcDef } from '../three3d/actors/npcs3d';

export interface MapBuildingDef {
  id: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  body: string;
  roof: string;
  shopTab: 'bakery' | 'toyshop';
}

export interface MapPropDef {
  id: string;
  kind: 'tree' | 'bench' | 'lamp' | 'swing' | 'mat' | 'plot' | 'flower' | 'windmill' | 'scarecrow' | 'sign';
  x: number;
  y: number;
  scale?: number;
  label?: string;
}

export interface MapPortalDef { x: number; y: number; to: string; label: string }

export interface MapWaterZone { cx: number; cy: number; rx: number; ry: number }

export const FARM_DECK = { x: 1120, y: 770, w: 160, h: 100 };
export const DOOR_OFFSET = 100;
export const FARM_CANAL = { cx: 1200, cy: 850, rx: 40, ry: 330 };

export interface MapDef {
  id: string;
  name: string;
  emoji: string;
  unlockLevel: number;
  implemented: boolean;
  spawn: { x: number; y: number };
  sky: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  sun: string;
  sunIntensity: number;
  ground: string;
  leafColor: string;
  ambience: 'petals' | 'leaves' | 'none';
  water: MapWaterZone[];
  obstacles: Obstacle[];
  buildings: MapBuildingDef[];
  npcs: NpcDef[];
  props: MapPropDef[];
  portals: MapPortalDef[];
}

export const MAP_DEFS: MapDef[] = [
  {
    id: 'town', name: '鸭鸭小镇·阳光主镇', emoji: '⛲', unlockLevel: 1, implemented: true,
    spawn: { x: 1200, y: 960 }, sky: '#cfefff', fog: '#d8f3ff', fogNear: 54, fogFar: 138,
    hemiSky: '#dff4ff', hemiGround: '#7cb369', sun: '#fff2d6', sunIntensity: 1.22,
    ground: '#a8d878', leafColor: '#74B453', ambience: 'none', water: [], obstacles: [],
    buildings: [], npcs: [], props: [],
    portals: [
      { x: 974, y: 744, to: 'map2', label: '樱花春坡' },
      { x: 1426, y: 710, to: 'map3', label: '向日葵农场' },
      { x: 1060, y: 1150, to: 'map4', label: '星光海岸' },
      { x: 1340, y: 1150, to: 'map5', label: '蜂蜜蛋糕镇' },
    ],
  },
  {
    id: 'map2', name: '樱花春坡·赏花公园', emoji: '🌸', unlockLevel: 2, implemented: true,
    spawn: { x: 1200, y: 1350 }, sky: '#ffe9f4', fog: '#ffdff0', fogNear: 50, fogFar: 132,
    hemiSky: '#ffeaf4', hemiGround: '#8fbf6f', sun: '#fff0e0', sunIntensity: 1.15,
    ground: '#a8d878', leafColor: '#F8C3D2', ambience: 'petals', water: [],
    obstacles: [
      { kind: 'rect', x: 1095, y: 360, w: 210, h: 145 },
      { kind: 'rect', x: 595, y: 1110, w: 210, h: 145 },
    ],
    buildings: [
      { id: 'm2_tea', name: '花见茶亭', subtitle: '赏樱歇脚喝花茶', x: 1200, y: 430, body: '#F8C3D2', roof: '#E77EA0', shopTab: 'bakery' },
      { id: 'm2_swinghouse', name: '花瓣秋千屋', subtitle: '秋千与花瓣雨', x: 700, y: 1180, body: '#FFF7E4', roof: '#F4C143', shopTab: 'toyshop' },
    ],
    npcs: [
      { id: 'npc_m2_granny', name: '花见奶奶', title: '赏花公园向导', avatarId: 'avatar_04_strawberry', x: 1150, y: 860, greeting: '呵呵呵，樱花开得正好，来垫子上坐坐吗？', topics: [
        { label: '赏花', reply: '这排樱花树是小镇居民一起种的，每年春天都开成粉色云。', emote: 'hearts' },
        { label: '便当', reply: '带上鸭鸭点一张格纹垫子，我们在树下拍张合影吧！', emote: 'wave' },
        { label: '春风', reply: '春风一吹花瓣就飘起来，鸭鸭们最喜欢追着花瓣跑。', emote: 'wave' },
      ] },
      { id: 'npc_m2_kite', name: '风筝少年', title: '风筝坪高手', avatarId: 'avatar_06_sailor', x: 1720, y: 1060, greeting: '嘿！看我的燕子风筝飞得多高！', topics: [
        { label: '风筝', reply: '风筝线要慢慢放，风大的时候别跑太快哦。', emote: 'wave' },
        { label: '比赛', reply: '下次我们来比谁的风筝高！输的人请吃樱饼。', emote: 'hearts' },
        { label: '春风', reply: '春风最温柔了，刚好托住风筝的翅膀。', emote: 'wave' },
      ] },
    ],
    props: [
      ...[
        [1082, 1260, 1.14], [1350, 1160, 1.34],
        [828, 974, 1.23], [932, 930, 1.34], [1060, 985, 1.06],
        [1000, 345, 1.3], [1180, 295, 1.32], [1390, 350, 1.22],
      ].map(([x, y, scale], i) => ({ id: 'm2_tree' + i, kind: 'tree' as const, x, y, scale })),
      { id: 'm2_mat1', kind: 'mat', x: 860, y: 1040 }, { id: 'm2_mat2', kind: 'mat', x: 980, y: 1040 },
      { id: 'm2_mat3', kind: 'mat', x: 860, y: 1160 }, { id: 'm2_mat4', kind: 'mat', x: 980, y: 1160 },
      { id: 'm2_swing1', kind: 'swing', x: 1650, y: 1120 }, { id: 'm2_swing2', kind: 'swing', x: 1750, y: 1120 },
      { id: 'm2_petal', kind: 'flower', x: 1200, y: 760, scale: 1.6, label: '花瓣堆' },
      { id: 'm2_wish', kind: 'tree', x: 400, y: 500, scale: 1.4, label: '许愿树' },
      { id: 'm2_bench1', kind: 'bench', x: 1000, y: 900 }, { id: 'm2_bench2', kind: 'bench', x: 1400, y: 900 },
      { id: 'm2_lamp1', kind: 'lamp', x: 900, y: 1250 }, { id: 'm2_lamp2', kind: 'lamp', x: 1500, y: 1250 },
    ],
    portals: [
      { x: 720, y: 1370, to: 'town', label: '回主镇' },
      { x: 2200, y: 800, to: 'map3', label: '向日葵农场' },
    ],
  },
  {
    id: 'map3', name: '向日葵农场·丰收农田', emoji: '🌻', unlockLevel: 3, implemented: true,
    spawn: { x: 1200, y: 1350 }, sky: '#fff4d6', fog: '#ffe9b8', fogNear: 52, fogFar: 136,
    hemiSky: '#fff6da', hemiGround: '#9aa860', sun: '#ffe9b0', sunIntensity: 1.25,
    ground: '#b5cc88', leafColor: '#F2B89B', ambience: 'leaves', water: [FARM_CANAL],
    obstacles: [
      { kind: 'rect', x: 295, y: 330, w: 210, h: 145 },
      { kind: 'rect', x: 1895, y: 400, w: 210, h: 145 },
      { kind: 'ellipse', ...FARM_CANAL, deck: FARM_DECK },
    ],
    buildings: [
      { id: 'm3_barn', name: '红色谷仓', subtitle: '存放收获与干草', x: 400, y: 400, body: '#D94B43', roof: '#8a3a2e', shopTab: 'bakery' },
      { id: 'm3_mill', name: '磨坊屋', subtitle: '磨坊小铺', x: 2000, y: 470, body: '#FFF7E4', roof: '#F2B89B', shopTab: 'toyshop' },
    ],
    npcs: [
      { id: 'npc_m3_farmer', name: '农夫伯伯', title: '向日葵农场主', avatarId: 'avatar_01_overalls', x: 900, y: 650, greeting: '来啦！田里的向日葵正等着人照顾呢。', topics: [
        { label: '播种', reply: '点空田垄播种，再点一次浇水，成熟后点击就能收获！', emote: 'wave' },
        { label: '收获', reply: '收下的向日葵会自动换成金币，鸭鸭也会来帮忙捡种子。', emote: 'hearts' },
        { label: '天气', reply: '下雨天田垄会自己浇水，省一道功夫喽。', emote: 'wave' },
      ] },
      { id: 'npc_m3_scare', name: '稻草人先生', title: '麦田守望者', avatarId: 'avatar_05_beret', x: 1500, y: 900, greeting: '嘘——我在假装自己是一棵很凶的树。', topics: [
        { label: '驱鸟', reply: '小鸟其实不怕我，但它们怕你，所以你常来就好。', emote: 'wave' },
        { label: '向日葵', reply: '向日葵会跟着太阳转头，我站久了也会跟着转。', emote: 'hearts' },
        { label: '笑话', reply: '我把麦田守得太好，连风都要先跟我打声招呼。', emote: 'wave' },
      ] },
    ],
    props: [
      { id: 'm3_plot1', kind: 'plot', x: 600, y: 700 }, { id: 'm3_plot2', kind: 'plot', x: 1030, y: 700 }, { id: 'm3_plot3', kind: 'plot', x: 1800, y: 700 },
      { id: 'm3_plot4', kind: 'plot', x: 600, y: 1000 }, { id: 'm3_plot5', kind: 'plot', x: 1370, y: 1000 }, { id: 'm3_plot6', kind: 'plot', x: 1800, y: 1000 },
      { id: 'm3_windmill', kind: 'windmill', x: 1740, y: 480 },
      { id: 'm3_scare', kind: 'scarecrow', x: 1600, y: 800 },
      { id: 'm3_maze', kind: 'flower', x: 1700, y: 1200, scale: 2, label: '葵花田' },
      { id: 'm3_tree1', kind: 'tree', x: 300, y: 1200 }, { id: 'm3_tree2', kind: 'tree', x: 2100, y: 1200 },
      { id: 'm3_bench1', kind: 'bench', x: 900, y: 1250 }, { id: 'm3_lamp1', kind: 'lamp', x: 1500, y: 1250 },
      { id: 'm3_sign', kind: 'sign', x: 1010, y: 1340, label: '向日葵农场' },
    ],
    portals: [
      { x: 720, y: 1370, to: 'town', label: '回主镇' },
      { x: 2200, y: 800, to: 'map2', label: '樱花春坡' },
      { x: 1910, y: 1310, to: 'map4', label: '星光海岸' },
    ],
  },
  ...[
  { id: 'map4', name: '星光海岸·海边沙滩', emoji: '🏖️', unlockLevel: 4, sky: '#ffd9a0', fog: '#ffe2b8', fogNear: 50, fogFar: 130, hemiSky: '#ffe6c0', hemiGround: '#c2a06a', sun: '#ffd9a0', sunIntensity: 1.2, ground: '#e8d9b0', leafColor: '#74B453', ambience: 'none' },
  { id: 'map5', name: '蜂蜜蛋糕镇·甜点街', emoji: '🧁', unlockLevel: 5, sky: '#fff0f9', fog: '#ffe4f0', fogNear: 50, fogFar: 130, hemiSky: '#fff0f6', hemiGround: '#b09a8a', sun: '#fff0d0', sunIntensity: 1.15, ground: '#f6e7d8', leafColor: '#FF9EBB', ambience: 'none' },
  { id: 'map6', name: '雪松温泉谷·雪山温泉', emoji: '♨️', unlockLevel: 6, sky: '#e8f4ff', fog: '#dcecff', fogNear: 46, fogFar: 120, hemiSky: '#eaf4ff', hemiGround: '#8a9aa8', sun: '#f0f6ff', sunIntensity: 1.05, ground: '#f4f8fc', leafColor: '#2C5E4A', ambience: 'none' },
  { id: 'map7', name: '萤火苇泽·夜湿地', emoji: '🌙', unlockLevel: 7, sky: '#1b2a4a', fog: '#1b2a4a', fogNear: 40, fogFar: 110, hemiSky: '#2a3a5a', hemiGround: '#1a2a3a', sun: '#bcd4ff', sunIntensity: 0.7, ground: '#3a5a4a', leafColor: '#6aa66c', ambience: 'none' },
  { id: 'map8', name: '枫糖森林·秋日林地', emoji: '🍁', unlockLevel: 8, sky: '#ffe9c8', fog: '#ffdfb0', fogNear: 48, fogFar: 126, hemiSky: '#ffedcc', hemiGround: '#8a6a4a', sun: '#ffd9a0', sunIntensity: 1.2, ground: '#c9a06a', leafColor: '#D94B43', ambience: 'leaves' },
  { id: 'map9', name: '云顶嘉年华·天空乐园', emoji: '🎡', unlockLevel: 9, sky: '#eaf6ff', fog: '#f4fbff', fogNear: 44, fogFar: 120, hemiSky: '#f0faff', hemiGround: '#9ab8d8', sun: '#ffffff', sunIntensity: 1.25, ground: '#f8fcff', leafColor: '#74B453', ambience: 'none' },
  { id: 'map10', name: '彩虹极光湖·极光秘境', emoji: '🌌', unlockLevel: 10, sky: '#241b3a', fog: '#241b3a', fogNear: 40, fogFar: 110, hemiSky: '#3a2a5a', hemiGround: '#1a2a3a', sun: '#9fe8c8', sunIntensity: 0.8, ground: '#3a4a5a', leafColor: '#9fe8c8', ambience: 'none' },
  ].map((theme):MapDef => {
    const region = regions[theme.id];
    const [x,y]=region.spawn;
    const [bx,by]=region.back;
    const [nx,ny]=region.next;
    return {
      ...theme, ambience:theme.id==='map8'?'leaves':'none', implemented:true,
      spawn:{x,y}, water:region.water,obstacles:region.obstacles,buildings:[],props:[],
      npcs:region.locals,
      portals:[
        {x:bx,y:by,to:'town',label:'回主镇'},
        {x:nx,y:ny,to:region.nextId,label:region.nextId==='map2'?'樱花春坡':regions[region.nextId].stamp+'之旅'},
      ],
    };
  }),
];

for (const def of MAP_DEFS) {
  for(const portal of def.portals) {
    if (portal.to !== 'town') portal.label=MAP_DEFS.find(m=>m.id===portal.to)?.name.split('·')[0] || portal.label;
  }
}
export function getMapDef(id: string): MapDef {
  return MAP_DEFS.find((m) => m.id === id) ?? MAP_DEFS[0];
}

export function roomIdForMap(id: string): string {
  return id === 'town' ? 'room_sunshine_1' : 'room_map_' + id;
}

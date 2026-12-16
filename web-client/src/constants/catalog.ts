import type { AvatarCatalogItem, DuckCatalogItem, EmoteItem, ShopCategory, ShopItem } from '../types/game';

export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1600;
export const DEFAULT_ROOM_ID = 'room_sunshine_1';
export const DEFAULT_SPAWN = { x: 1200, y: 915 };

export const DUCK_CATALOG: DuckCatalogItem[] = [
  { id: 'duck_01_snow', label: '经典纯白', desc: '圆滚滚的雪白小鸭，系着暖暖的小黄围巾', asset: 'assets/ducks/duck_01_snow.png', tag: '默认领养' },
  { id: 'duck_02_butter', label: '奶油黄', desc: '像刚烤好的奶油小泡芙，元气满满', asset: 'assets/ducks/duck_02_butter.png', tag: '暖萌' },
  { id: 'duck_03_caramel', label: '焦糖奶茶', desc: '温柔的奶茶色绒毛，戴着小红领结', asset: 'assets/ducks/duck_03_caramel.png', tag: '甜系' },
  { id: 'duck_04_sakura', label: '樱花粉', desc: '头顶一朵小樱花，走起路来香香的', asset: 'assets/ducks/duck_04_sakura.png', tag: '春日' },
  { id: 'duck_05_sailor', label: '晴空水手', desc: '戴着蓝白水手帽，最喜欢去鸭鸭池塘玩水', asset: 'assets/ducks/duck_05_sailor.png', tag: '航海' },
  { id: 'duck_06_matcha', label: '抹茶薄荷', desc: '头顶嫩绿小叶子，清爽又治愈', asset: 'assets/ducks/duck_06_matcha.png', tag: '森系' },
  { id: 'duck_07_panda', label: '熊猫黑白', desc: '自带可爱黑眼圈与小圆耳，国宝级萌宠', asset: 'assets/ducks/duck_07_panda.png', tag: '国宝' },
  { id: 'duck_08_bee', label: '蜜蜂条纹', desc: '身穿黑黄小条纹，还有一对俏皮小触角', asset: 'assets/ducks/duck_08_bee.png', tag: '活力' },
  { id: 'duck_09_starry', label: '星空紫', desc: '羽毛上闪着细碎星光，梦幻又温柔', asset: 'assets/ducks/duck_09_starry.png', tag: '梦幻' },
  { id: 'duck_10_crown', label: '金冠鸭', desc: '头戴金色小皇冠的小镇人气小明星', asset: 'assets/ducks/duck_10_crown.png', tag: '人气王' },
];

export const AVATAR_CATALOG: AvatarCatalogItem[] = [
  { id: 'avatar_01_overalls', shortId: 'avatar_01', label: '背带裤元气少年', asset: 'assets/avatars/avatar_01_overalls.png' },
  { id: 'avatar_02_strawhat', shortId: 'avatar_02', label: '草帽双马尾少女', asset: 'assets/avatars/avatar_02_strawhat.png' },
  { id: 'avatar_03_sunny', shortId: 'avatar_03', label: '向日葵夹克少年', asset: 'assets/avatars/avatar_03_sunny.png' },
  { id: 'avatar_04_strawberry', shortId: 'avatar_04', label: '草莓裙发箍少女', asset: 'assets/avatars/avatar_04_strawberry.png' },
  { id: 'avatar_05_beret', shortId: 'avatar_05', label: '红贝雷帽毛衣少年', asset: 'assets/avatars/avatar_05_beret.png' },
  { id: 'avatar_06_sailor', shortId: 'avatar_06', label: '晴空水手服少年', asset: 'assets/avatars/avatar_06_sailor.png' },
];

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'honey_bread',
    name: '蜂蜜小面包',
    category: 'bakery',
    shopLabel: '烘焙屋',
    price: 30,
    hungerDelta: 20,
    moodDelta: 10,
    desc: '刚出炉的香甜蜂蜜面包，酥软可口',
    asset: 'assets/items/item_honey_bread.png',
  },
  {
    id: 'strawberry_parfait',
    name: '甜心草莓冻',
    category: 'bakery',
    shopLabel: '烘焙屋',
    price: 45,
    hungerDelta: 15,
    moodDelta: 25,
    desc: '酸甜冰爽的草莓布丁杯，颜值超高',
    asset: 'assets/items/item_strawberry_parfait.png',
  },
  {
    id: 'cream_puff',
    name: '奶油小泡芙',
    category: 'bakery',
    shopLabel: '烘焙屋',
    price: 50,
    hungerDelta: 25,
    moodDelta: 15,
    desc: '满满鲜奶油内馅，咬一口超满足',
    asset: 'assets/items/item_honey_bread.png',
  },
  {
    id: 'matcha_cookie',
    name: '抹茶鸭鸭曲奇',
    category: 'bakery',
    shopLabel: '烘焙屋',
    price: 40,
    hungerDelta: 18,
    moodDelta: 18,
    desc: '清香宇治抹茶烤制的鸭鸭造型饼干',
    asset: 'assets/items/item_strawberry_parfait.png',
  },
  {
    id: 'bubble_camera',
    name: '彩虹泡泡机',
    category: 'toyshop',
    shopLabel: '玩具屋',
    price: 60,
    hungerDelta: 0,
    moodDelta: 35,
    desc: '和柯尔鸭一起吹出七彩梦幻泡泡',
    asset: 'assets/items/item_bubble_camera.png',
  },
  {
    id: 'star_pinwheel',
    name: '星光小风车',
    category: 'toyshop',
    shopLabel: '玩具屋',
    price: 55,
    hungerDelta: 0,
    moodDelta: 32,
    desc: '迎风转动闪闪发光，散步必备玩具',
    asset: 'assets/items/item_gold_coin.png',
  },
  {
    id: 'lucky_bell',
    name: '幸运小铃铛',
    category: 'duckshop',
    shopLabel: '鸭鸭工坊',
    price: 80,
    hungerDelta: 5,
    moodDelta: 30,
    desc: '清脆悦耳的鸭鸭挂饰铃铛，好运相伴',
    asset: 'assets/items/item_gold_coin.png',
  },
  {
    id: 'sunflower_scarf',
    name: '太阳花围巾',
    category: 'duckshop',
    shopLabel: '鸭鸭工坊',
    price: 100,
    hungerDelta: 10,
    moodDelta: 40,
    desc: '暖洋洋的手织向日葵小围巾，精致百搭',
    asset: 'assets/items/item_bubble_camera.png',
  },
];

export const ALLOWED_EMOTES: EmoteItem[] = [
  { id: 'wave', emoji: '👋', label: '打招呼', text: '👋 你好呀！' },
  { id: 'quack', emoji: '🦆', label: '鸭鸭叫', text: '🦆 嘎嘎嘎~' },
  { id: 'love', emoji: '❤️', label: '比心', text: '❤️ 好喜欢你！' },
  { id: 'game', emoji: '🎮', label: '邀请游戏', text: '🎮 一起玩游戏吗？' },
  { id: 'shop', emoji: '🧁', label: '邀请逛街', text: '🧁 去逛商业街吧！' },
  { id: 'happy', emoji: '😊', label: '开心', text: '😊 一起带鸭鸭逛街吧！' },
];

export const TELEPORT_ZONES = [
  { id: 'plaza', label: '广场', emoji: '⛲', zoneName: '中心喷泉广场', x: 1200, y: 980 },
  { id: 'street', label: '商业街', emoji: '🛍️', zoneName: '童趣商业街', x: 1200, y: 540 },
  { id: 'pond', label: '鸭池', emoji: '🪷', zoneName: '荷花鸭鸭池塘', x: 785, y: 1125 },
  { id: 'arcade', label: '游乐场', emoji: '🎮', zoneName: '欢乐游乐场', x: 1620, y: 1125 },
  { id: 'pool', label: '戏水池', emoji: '🛟', zoneName: '鸭鸭戏水池', x: 1490, y: 872 },
] as const;

export interface BuildingConfig {
  id: string;
  textureKey: string;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  modal: 'shop' | 'duck' | 'minigame';
  shopTab?: ShopCategory;
}

export const BUILDINGS_CONFIG: BuildingConfig[] = [
  {
    id: 'bakery',
    textureKey: 'building_bakery',
    name: '烘焙屋',
    subtitle: '点击买零食喂鸭鸭',
    x: 720,
    y: 350,
    modal: 'shop',
    shopTab: 'bakery',
  },
  {
    id: 'toyshop',
    textureKey: 'building_toyshop',
    name: '玩具屋',
    subtitle: '点击买玩具互动',
    x: 1200,
    y: 350,
    modal: 'shop',
    shopTab: 'toyshop',
  },
  {
    id: 'duckshop',
    textureKey: 'building_duckshop',
    name: '鸭鸭工坊',
    subtitle: '点击切换10款柯尔鸭',
    x: 1680,
    y: 350,
    modal: 'duck',
  },
  {
    id: 'arcade',
    textureKey: 'building_arcade',
    name: '欢乐游乐场',
    subtitle: '点击玩小游戏赚金币',
    x: 1840,
    y: 1080,
    modal: 'minigame',
  },
];

export function getDuckMeta(duckId: string): DuckCatalogItem {
  return DUCK_CATALOG.find((item) => item.id === duckId) ?? DUCK_CATALOG[0];
}

export function getAvatarMeta(avatarId: string): AvatarCatalogItem {
  return (
    AVATAR_CATALOG.find((item) => item.id === avatarId || item.shortId === avatarId) ??
    AVATAR_CATALOG[0]
  );
}

export function getZoneName(x: number, y: number): string {
  if (y >= 200 && y <= 620 && x >= 460 && x <= 1940) {
    return '童趣商业街';
  }
  if (x >= 160 && x <= 920 && y >= 860 && y <= 1420) {
    return '荷花鸭鸭池塘';
  }
  if (x >= 1500 && x <= 2160 && y >= 860 && y <= 1420) {
    return '欢乐游乐场';
  }
  return '中心喷泉广场';
}

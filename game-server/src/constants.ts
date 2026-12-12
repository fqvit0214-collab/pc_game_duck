export interface DuckMeta {
  id: string;
  label: string;
  desc: string;
  asset: string;
}

export interface AvatarMeta {
  id: string;
  shortId: string;
  label: string;
  asset: string;
}

export interface ShopItemMeta {
  id: string;
  name: string;
  category: 'bakery' | 'toyshop' | 'duckshop';
  shopLabel: string;
  price: number;
  hungerDelta: number;
  moodDelta: number;
  desc: string;
  asset: string;
}

export interface EmoteMeta {
  id: string;
  text: string;
  emoji: string;
  label: string;
}

export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1600;
export const MAX_ROOM_PLAYERS = 30;
export const DEFAULT_ROOM_ID = 'room_sunshine_1';

export const DUCK_CATALOG: DuckMeta[] = [
  { id: 'duck_01_snow', label: '经典纯白', desc: '圆滚滚的雪白小鸭，系着暖暖的小黄围巾', asset: 'assets/ducks/duck_01_snow.png' },
  { id: 'duck_02_butter', label: '奶油黄', desc: '像刚烤好的奶油小泡芙，元气满满', asset: 'assets/ducks/duck_02_butter.png' },
  { id: 'duck_03_caramel', label: '焦糖奶茶', desc: '温柔的奶茶色绒毛，戴着小红领结', asset: 'assets/ducks/duck_03_caramel.png' },
  { id: 'duck_04_sakura', label: '樱花粉', desc: '头顶一朵小樱花，走起路来香香的', asset: 'assets/ducks/duck_04_sakura.png' },
  { id: 'duck_05_sailor', label: '晴空水手', desc: '戴着蓝白水手帽，最喜欢去鸭鸭池塘玩水', asset: 'assets/ducks/duck_05_sailor.png' },
  { id: 'duck_06_matcha', label: '抹茶薄荷', desc: '头顶嫩绿小叶子，清爽又治愈', asset: 'assets/ducks/duck_06_matcha.png' },
  { id: 'duck_07_panda', label: '熊猫黑白', desc: '自带可爱黑眼圈与小圆耳，国宝级萌宠', asset: 'assets/ducks/duck_07_panda.png' },
  { id: 'duck_08_bee', label: '蜜蜂条纹', desc: '身穿黑黄小条纹，还有一对俏皮小触角', asset: 'assets/ducks/duck_08_bee.png' },
  { id: 'duck_09_starry', label: '星空紫', desc: '羽毛上闪着细碎星光，梦幻又温柔', asset: 'assets/ducks/duck_09_starry.png' },
  { id: 'duck_10_crown', label: '金冠鸭', desc: '头戴金色小皇冠的小镇人气小明星', asset: 'assets/ducks/duck_10_crown.png' },
];

export const DUCK_ID_SET = new Set(DUCK_CATALOG.map((item) => item.id));

export const AVATAR_CATALOG: AvatarMeta[] = [
  { id: 'avatar_01_overalls', shortId: 'avatar_01', label: '背带裤元气少年', asset: 'assets/avatars/avatar_01_overalls.png' },
  { id: 'avatar_02_strawhat', shortId: 'avatar_02', label: '草帽双马尾少女', asset: 'assets/avatars/avatar_02_strawhat.png' },
  { id: 'avatar_03_sunny', shortId: 'avatar_03', label: '向日葵夹克少年', asset: 'assets/avatars/avatar_03_sunny.png' },
  { id: 'avatar_04_strawberry', shortId: 'avatar_04', label: '草莓裙发箍少女', asset: 'assets/avatars/avatar_04_strawberry.png' },
  { id: 'avatar_05_beret', shortId: 'avatar_05', label: '红贝雷帽毛衣少年', asset: 'assets/avatars/avatar_05_beret.png' },
  { id: 'avatar_06_sailor', shortId: 'avatar_06', label: '晴空水手服少年', asset: 'assets/avatars/avatar_06_sailor.png' },
];

const AVATAR_ALIAS_MAP = new Map<string, string>();
for (const avatar of AVATAR_CATALOG) {
  AVATAR_ALIAS_MAP.set(avatar.id, avatar.id);
  AVATAR_ALIAS_MAP.set(avatar.shortId, avatar.id);
}

const V2_AVATAR_ID_RE = /^avatar_(?:00[1-9]|0[1-9]\d|100)$/;
const V2_DUCK_ID_RE = /^duck_(?:00[1-9]|0[1-9]\d|100)$/;

export function normalizeAvatarId(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  const classic = AVATAR_ALIAS_MAP.get(trimmed);
  if (classic) return classic;
  if (V2_AVATAR_ID_RE.test(trimmed)) return trimmed;
  return null;
}

export function isValidDuckId(input?: string | null): input is string {
  if (typeof input !== 'string') return false;
  const trimmed = input.trim();
  return DUCK_ID_SET.has(trimmed) || V2_DUCK_ID_RE.test(trimmed);
}

export type V2ActionKind = 'combos' | 'humanExpr' | 'humanAct' | 'duckExpr' | 'duckAct';

const V2_WHITELIST: Record<V2ActionKind, Set<string>> = {
  combos: new Set(['combo_dance', 'combo_pet', 'combo_nap', 'combo_cheer']),
  humanExpr: new Set(['happy', 'wink', 'love', 'starry', 'shy', 'sleepy', 'surprised', 'cool']),
  humanAct: new Set(['idle', 'wave', 'jump', 'dance', 'pet', 'sit', 'sleep']),
  duckExpr: new Set(['happy', 'love', 'starry', 'quack', 'shy', 'sleepy', 'surprised', 'cool']),
  duckAct: new Set(['idle', 'flap', 'hop', 'spin', 'nuzzle', 'dance', 'nap']),
};

export function isValidV2Action(kind?: string, id?: string): kind is V2ActionKind {
  if (typeof kind !== 'string' || typeof id !== 'string') return false;
  const set = (V2_WHITELIST as Record<string, Set<string>>)[kind];
  return Boolean(set && set.has(id.trim()));
}

export const SHOP_ITEMS: ShopItemMeta[] = [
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

export const SHOP_ITEM_MAP = new Map(SHOP_ITEMS.map((item) => [item.id, item]));

export const ALLOWED_EMOTES: EmoteMeta[] = [
  { id: 'wave', emoji: '👋', label: '打招呼', text: '👋 你好呀！' },
  { id: 'quack', emoji: '🦆', label: '鸭鸭叫', text: '🦆 嘎嘎嘎~' },
  { id: 'love', emoji: '❤️', label: '比心', text: '❤️ 好喜欢你！' },
  { id: 'game', emoji: '🎮', label: '邀请游戏', text: '🎮 一起玩游戏吗？' },
  { id: 'shop', emoji: '🧁', label: '邀请逛街', text: '🧁 去逛商业街吧！' },
  { id: 'happy', emoji: '😊', label: '开心', text: '😊 一起带鸭鸭逛街吧！' },
];

const EMOTE_BY_ID = new Map(ALLOWED_EMOTES.map((emote) => [emote.id, emote]));
const loveEmote = EMOTE_BY_ID.get('love');
if (loveEmote) {
  EMOTE_BY_ID.set('heart', loveEmote);
}
const EMOTE_BY_TEXT = new Map(ALLOWED_EMOTES.map((emote) => [emote.text, emote]));

export function resolveSafeEmote(emoteId?: string, text?: string): EmoteMeta | null {
  if (typeof emoteId === 'string' && emoteId.trim()) {
    const found = EMOTE_BY_ID.get(emoteId.trim());
    if (!found) return null;
    if (typeof text === 'string' && text.trim() && text.trim() !== found.text) {
      return null;
    }
    return found;
  }
  if (typeof text === 'string' && text.trim()) {
    return EMOTE_BY_TEXT.get(text.trim()) ?? null;
  }
  return null;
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

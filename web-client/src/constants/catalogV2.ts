import rawCatalog from '../data/skins_and_home_catalog_v2.json';
import { getAvatarMeta, getDuckMeta } from './catalog';
import type {
  HomePlacement,
  HomeState,
  SkinRarity,
  V2ActionKind,
  V2AvatarSkin,
  V2DuckSkin,
  V2EmoteOption,
  V2FurnitureItem,
  V2SavePayload,
} from '../types/game';

interface RawCatalogV2 {
  version: string;
  duck_skins_count: number;
  avatar_skins_count: number;
  furniture_count: number;
  gacha_config: {
    single_cost: number;
    ten_cost: number;
    pity_ssr_pulls: number;
    rates: Record<SkinRarity, number>;
    duplicate_refund: Record<SkinRarity, number>;
  };
  expressions: {
    human: V2EmoteOption[];
    duck: V2EmoteOption[];
  };
  actions: {
    human: V2EmoteOption[];
    duck: V2EmoteOption[];
    combos: V2EmoteOption[];
  };
  duck_skins: V2DuckSkin[];
  avatar_skins: V2AvatarSkin[];
  furniture_catalog: V2FurnitureItem[];
}

export const CATALOG_V2 = rawCatalog as unknown as RawCatalogV2;

export const DUCK_SKINS_V2: V2DuckSkin[] = CATALOG_V2.duck_skins;
export const AVATAR_SKINS_V2: V2AvatarSkin[] = CATALOG_V2.avatar_skins;
export const FURNITURE_CATALOG_V2: V2FurnitureItem[] = CATALOG_V2.furniture_catalog;
export const GACHA_CONFIG_V2 = CATALOG_V2.gacha_config;
export const EXPRESSIONS_V2 = CATALOG_V2.expressions;
export const ACTIONS_V2 = CATALOG_V2.actions;

export const DUCK_SKIN_V2_MAP: Record<string, V2DuckSkin> = Object.fromEntries(
  DUCK_SKINS_V2.map((s) => [s.id, s])
);
export const AVATAR_SKIN_V2_MAP: Record<string, V2AvatarSkin> = Object.fromEntries(
  AVATAR_SKINS_V2.map((s) => [s.id, s])
);
export const FURNITURE_V2_MAP: Record<string, V2FurnitureItem> = Object.fromEntries(
  FURNITURE_CATALOG_V2.map((f) => [f.id, f])
);

export const HOME_WIDTH = 1100;
export const HOME_HEIGHT = 720;
export const V2_SAVE_KEY = 'duck_town_v2_save_v1';

export const V2_ACTION_TABS: Array<{ id: V2ActionKind; label: string; icon: string }> = [
  { id: 'combos', label: '双人联动', icon: '✨' },
  { id: 'humanExpr', label: '人物表情', icon: '😊' },
  { id: 'humanAct', label: '人物动作', icon: '💃' },
  { id: 'duckExpr', label: '鸭鸭表情', icon: '🦆' },
  { id: 'duckAct', label: '鸭鸭动作', icon: '🪽' },
];

export const RARITY_STYLE: Record<
  SkinRarity,
  { label: string; badgeClass: string; borderClass: string; bgClass: string; glowColor: string }
> = {
  N: {
    label: 'N 经典',
    badgeClass: 'bg-slate-200 text-slate-700',
    borderClass: 'border-slate-300',
    bgClass: 'from-white to-slate-50',
    glowColor: '#94a3b8',
  },
  R: {
    label: 'R 精致',
    badgeClass: 'bg-sky-200 text-sky-900',
    borderClass: 'border-sky-300',
    bgClass: 'from-white to-sky-50',
    glowColor: '#38bdf8',
  },
  SR: {
    label: 'SR 珍稀',
    badgeClass: 'bg-purple-200 text-purple-900',
    borderClass: 'border-purple-400',
    bgClass: 'from-white to-purple-50',
    glowColor: '#a855f7',
  },
  SSR: {
    label: 'SSR 璀璨',
    badgeClass: 'bg-amber-200 text-amber-950',
    borderClass: 'border-amber-400',
    bgClass: 'from-amber-50 to-yellow-50',
    glowColor: '#f59e0b',
  },
  UR: {
    label: 'UR 传说',
    badgeClass: 'bg-gradient-to-r from-rose-500 to-amber-500 text-white',
    borderClass: 'border-rose-400',
    bgClass: 'from-rose-50 via-amber-50 to-purple-50',
    glowColor: '#f43f5e',
  },
};

export const FURNITURE_CATEGORIES = ['全部', '客厅', '卧室', '鸭鸭专属', '书房娱乐', '绿植装饰'] as const;

export const COZY_HOME_BUILDING = {
  id: 'cozy_home',
  name: '我的温馨小屋',
  subtitle: '点击携宠回家自由装修',
  x: 480,
  y: 700,
} as const;

export function getDefaultHomePlacements(): HomePlacement[] {
  return [
    { uid: 'f1', id: 'knit_rug', x: 520, y: 505, flip: false, scale: 1.05 },
    { uid: 'f2', id: 'fairy_lights', x: 550, y: 120, flip: false, scale: 1.0 },
    { uid: 'f3', id: 'fireplace', x: 205, y: 345, flip: false, scale: 1.0 },
    { uid: 'f4', id: 'sofa_cloud', x: 470, y: 395, flip: false, scale: 1.0 },
    { uid: 'f5', id: 'coffee_table', x: 470, y: 495, flip: false, scale: 1.0 },
    { uid: 'f6', id: 'floor_lamp', x: 350, y: 355, flip: false, scale: 1.0 },
    { uid: 'f7', id: 'princess_bed', x: 890, y: 405, flip: false, scale: 1.0 },
    { uid: 'f8', id: 'nightstand', x: 765, y: 385, flip: false, scale: 1.0 },
    { uid: 'f9', id: 'duck_nest', x: 675, y: 530, flip: false, scale: 1.05 },
    { uid: 'f10', id: 'duck_bowl', x: 780, y: 575, flip: false, scale: 1.0 },
    { uid: 'f11', id: 'study_desk', x: 185, y: 535, flip: false, scale: 1.0 },
    { uid: 'f12', id: 'fiddle_plant', x: 95, y: 375, flip: false, scale: 1.0 },
  ];
}

export function createDefaultHomeState(): HomeState {
  return {
    lighting: 'day',
    wall: 'cream',
    floor: 'honey',
    fireOn: true,
    lampOn: true,
    starsOn: false,
    placements: getDefaultHomePlacements(),
  };
}

export function createInitialV2Save(
  equippedAvatarId = 'avatar_01_overalls',
  equippedDuckId = 'duck_01_snow'
): V2SavePayload {
  return {
    bond: 12,
    pity: 0,
    scene: 'town',
    equippedDuckId,
    equippedAvatarId,
    ownedDucks: ['duck_001'],
    ownedAvatars: ['avatar_001'],
    ownedWaist: [],
    equippedWaist: null,
    ownedFurniture: FURNITURE_CATALOG_V2.filter((f) => f.price === 0).map((f) => f.id),
    home: createDefaultHomeState(),
  };
}

export function isV2DuckId(id?: string | null): boolean {
  return Boolean(id && DUCK_SKIN_V2_MAP[id]);
}

export function isV2AvatarId(id?: string | null): boolean {
  return Boolean(id && AVATAR_SKIN_V2_MAP[id]);
}

const CLASSIC_DUCK_VISUAL_FALLBACK: Record<string, V2DuckSkin> = {
  duck_01_snow: DUCK_SKIN_V2_MAP['duck_001'] || DUCK_SKINS_V2[0],
  duck_02_butter: {
    id: 'duck_02_butter',
    index: 0,
    name: '奶油黄',
    theme: '经典十款',
    rarity: 'N',
    body: '#FEF08A',
    accent: '#FDE047',
    beak: '#F97316',
    hat: 'none',
    pattern: 'solid',
    aura: 'none',
  },
  duck_03_caramel: {
    id: 'duck_03_caramel',
    index: 0,
    name: '焦糖奶茶',
    theme: '经典十款',
    rarity: 'R',
    body: '#F5D0A9',
    accent: '#C68B59',
    beak: '#EA580C',
    hat: 'ribbon',
    pattern: 'boba',
    aura: 'none',
  },
  duck_04_sakura: {
    id: 'duck_04_sakura',
    index: 0,
    name: '樱花粉',
    theme: '经典十款',
    rarity: 'SR',
    body: '#FFE4EC',
    accent: '#F472B6',
    beak: '#FB923C',
    hat: 'flower',
    pattern: 'floral',
    aura: 'petal_aura',
  },
  duck_05_sailor: {
    id: 'duck_05_sailor',
    index: 0,
    name: '晴空水手',
    theme: '经典十款',
    rarity: 'R',
    body: '#F0F9FF',
    accent: '#38BDF8',
    beak: '#FB923C',
    hat: 'cap',
    pattern: 'stripes',
    aura: 'none',
  },
  duck_06_matcha: {
    id: 'duck_06_matcha',
    index: 0,
    name: '抹茶薄荷',
    theme: '经典十款',
    rarity: 'R',
    body: '#DCFCE7',
    accent: '#4ADE80',
    beak: '#F97316',
    hat: 'leaf',
    pattern: 'spots',
    aura: 'none',
  },
  duck_07_panda: {
    id: 'duck_07_panda',
    index: 0,
    name: '熊猫黑白',
    theme: '经典十款',
    rarity: 'SR',
    body: '#FFFFFF',
    accent: '#1E293B',
    beak: '#F59E0B',
    hat: 'panda_ears',
    pattern: 'panda',
    aura: 'none',
  },
  duck_08_bee: {
    id: 'duck_08_bee',
    index: 0,
    name: '蜜蜂条纹',
    theme: '经典十款',
    rarity: 'SR',
    body: '#FDE047',
    accent: '#1E293B',
    beak: '#F97316',
    hat: 'none',
    pattern: 'stripes',
    aura: 'wings',
  },
  duck_09_starry: {
    id: 'duck_09_starry',
    index: 0,
    name: '星空紫',
    theme: '经典十款',
    rarity: 'SSR',
    body: '#E9D5FF',
    accent: '#7C3AED',
    beak: '#FBBF24',
    hat: 'halo',
    pattern: 'galaxy',
    aura: 'halo_ring',
  },
  duck_10_crown: {
    id: 'duck_10_crown',
    index: 0,
    name: '金冠鸭',
    theme: '经典十款',
    rarity: 'UR',
    body: '#FFFBEB',
    accent: '#F59E0B',
    beak: '#EA580C',
    hat: 'crown',
    pattern: 'gold_trim',
    aura: 'aura',
  },
};

const CLASSIC_AVATAR_VISUAL_FALLBACK: Record<string, V2AvatarSkin> = {
  avatar_01_overalls: {
    id: 'avatar_01_overalls',
    index: 0,
    name: '背带裤元气少年',
    theme: '经典六款',
    rarity: 'N',
    skin: '#FFE4C8',
    hair: '#5C3A21',
    top: '#FDE68A',
    bottom: '#3B82F6',
    hairStyle: 'short',
    hat: 'none',
    aura: 'none',
  },
  avatar_02_strawhat: {
    id: 'avatar_02_strawhat',
    index: 0,
    name: '草帽双马尾少女',
    theme: '经典六款',
    rarity: 'R',
    skin: '#FFE4C8',
    hair: '#6B4226',
    top: '#FDA4AF',
    bottom: '#FDE68A',
    hairStyle: 'twin_tails',
    hat: 'straw_hat',
    aura: 'none',
  },
  avatar_03_sunny: {
    id: 'avatar_03_sunny',
    index: 0,
    name: '向日葵夹克少年',
    theme: '经典六款',
    rarity: 'R',
    skin: '#FFE4C8',
    hair: '#4A3222',
    top: '#FACC15',
    bottom: '#475569',
    hairStyle: 'short',
    hat: 'sunflower',
    aura: 'none',
  },
  avatar_04_strawberry: {
    id: 'avatar_04_strawberry',
    index: 0,
    name: '草莓裙发箍少女',
    theme: '经典六款',
    rarity: 'SR',
    skin: '#FFE4C8',
    hair: '#5C3A21',
    top: '#FB7185',
    bottom: '#FFE4E6',
    hairStyle: 'long',
    hat: 'ribbon',
    aura: 'petal_aura',
  },
  avatar_05_beret: {
    id: 'avatar_05_beret',
    index: 0,
    name: '红贝雷帽毛衣少年',
    theme: '经典六款',
    rarity: 'SR',
    skin: '#FFE4C8',
    hair: '#3E2723',
    top: '#FEF3C7',
    bottom: '#78350F',
    hairStyle: 'short',
    hat: 'beret',
    aura: 'none',
  },
  avatar_06_sailor: {
    id: 'avatar_06_sailor',
    index: 0,
    name: '晴空水手服少年',
    theme: '经典六款',
    rarity: 'SR',
    skin: '#FFE4C8',
    hair: '#334155',
    top: '#E0F2FE',
    bottom: '#1D4ED8',
    hairStyle: 'short',
    hat: 'cap',
    aura: 'none',
  },
};

export function resolveDuckVisualSkin(duckId: string): V2DuckSkin {
  return (
    DUCK_SKIN_V2_MAP[duckId] ??
    CLASSIC_DUCK_VISUAL_FALLBACK[duckId] ??
    DUCK_SKINS_V2[0]
  );
}

export function resolveAvatarVisualSkin(avatarId: string): V2AvatarSkin {
  return (
    AVATAR_SKIN_V2_MAP[avatarId] ??
    CLASSIC_AVATAR_VISUAL_FALLBACK[avatarId] ??
    AVATAR_SKINS_V2[0]
  );
}

export function getAnyDuckDisplay(duckId: string): {
  id: string;
  label: string;
  desc: string;
  isV2: boolean;
  asset?: string;
  v2Skin?: V2DuckSkin;
} {
  const v2 = DUCK_SKIN_V2_MAP[duckId];
  if (v2) {
    return {
      id: v2.id,
      label: v2.name,
      desc: `${v2.theme} · ${v2.rarity} 柯尔鸭皮肤`,
      isV2: true,
      v2Skin: v2,
    };
  }
  const classic = getDuckMeta(duckId);
  return {
    id: classic.id,
    label: classic.label,
    desc: classic.desc,
    isV2: false,
    asset: classic.asset,
  };
}

export function getAnyAvatarDisplay(avatarId: string): {
  id: string;
  label: string;
  isV2: boolean;
  asset?: string;
  v2Skin?: V2AvatarSkin;
} {
  const v2 = AVATAR_SKIN_V2_MAP[avatarId];
  if (v2) {
    return {
      id: v2.id,
      label: v2.name,
      isV2: true,
      v2Skin: v2,
    };
  }
  const classic = getAvatarMeta(avatarId);
  return {
    id: classic.id,
    label: classic.label,
    isV2: false,
    asset: classic.asset,
  };
}

export function getV2ActionOptions(kind: V2ActionKind): V2EmoteOption[] {
  switch (kind) {
    case 'combos':
      return ACTIONS_V2.combos;
    case 'humanExpr':
      return EXPRESSIONS_V2.human;
    case 'humanAct':
      return ACTIONS_V2.human;
    case 'duckExpr':
      return EXPRESSIONS_V2.duck;
    case 'duckAct':
      return ACTIONS_V2.duck;
  }
}

export function findV2ActionMeta(kind: V2ActionKind, id: string): V2EmoteOption | undefined {
  return getV2ActionOptions(kind).find((o) => o.id === id);
}

// Catalogue order is part of the save format. Each series owns a block of 30 IDs.
const series = [
  ['春樱', '#ff819e', '#c92c61', '#fff1b8', '#923552'],
  ['海盐', '#60ceff', '#1877c0', '#e3fff5', '#17447c'],
  ['蜜柚', '#ffca4c', '#e96919', '#fffaca', '#944117'],
  ['竹露', '#55ddac', '#008d82', '#dbffab', '#126059'],
  ['藤萝', '#c8a7ff', '#8544c4', '#ffe5fb', '#56318c'],
  ['莓果', '#ff645c', '#b11841', '#ffdd96', '#831a3a'],
  ['月白', '#fffdf3', '#8aabc5', '#ccf4ff', '#446e93'],
  ['星夜', '#4e67b7', '#162653', '#fff193', '#252456'],
  ['枫糖', '#de9265', '#984023', '#ffda92', '#623426'],
  ['极光', '#60eee3', '#7645e5', '#ffe6ff', '#373393'],
] as const;

const motifs = [
  '小水滴','爱心','星芒','银杏叶','小铃铛','鱼尾','软云','山茶花','甜橙','蝴蝶结',
  '月牙','雪团兔','锦鲤','小猫','海螺贝','野蘑菇','纸飞机','幸运草',
  '小风车','南瓜灯','小鲸鱼','香囊','水晶','小熊',
  '羽翼','宝冠','花间蝶','小灯笼',
  '柯尔鸭','流星',
] as const;

export type WaistRarity = 'N' | 'R' | 'SR' | 'SSR' | 'UR';
function rank(slot:number):WaistRarity {
  if (slot < 10) return 'N';
  if (slot < 18) return 'R';
  if (slot < 24) return 'SR';
  if (slot < 28) return 'SSR';
  return 'UR';
}

export const WAIST_ITEMS = series.flatMap(([theme, light, dark, accent, edge], block) =>
  motifs.map((motif, slot) => {
    const index = block * 30 + slot + 1;
    return {
      id: 'waist_' + String(index).padStart(3, '0'),
      index, theme, motif, name: theme + '·' + motif, rarity: rank(slot),
      light, dark, accent, edge,
    };
  })
);
export type WaistItem = typeof WAIST_ITEMS[number];
export const WAIST_BY_ID = new Map<string, WaistItem>(WAIST_ITEMS.map(item => [item.id, item]));
export function isWaist(value:unknown):value is `waist_${string}` {
  return typeof value === 'string' && WAIST_BY_ID.has(value);
}

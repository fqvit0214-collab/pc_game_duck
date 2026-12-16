import { regions } from './regions';
import { TELEPORT_ZONES, getZoneName } from '../../constants/catalog';
import { getMapDef } from './mapConfigs';

const PLACES: Record<string, ReadonlyArray<{id: string; label: string; zoneName: string; emoji: string; x: number; y: number}>> = {
  town: TELEPORT_ZONES,
  map2: [
    { id: 'picnic', label: '野餐', zoneName: '树下野餐地', emoji: '🧺', x: 926, y: 1196 },
    { id: 'tea', label: '茶亭', zoneName: '花见茶亭', emoji: '🍵', x: 1200, y: 596 },
    { id: 'swing', label: '秋千', zoneName: '风筝坪', emoji: '🪁', x: 1680, y: 1195 },
    { id: 'wish', label: '许愿树', zoneName: '许愿树', emoji: '🌸', x: 400, y: 562 },
  ],
  map3: [
    { id: 'bridge', label: '木桥', zoneName: '葵花木桥', emoji: '🌉', x: 1040, y: 820 },
    { id: 'fields', label: '田地', zoneName: '东岸田垄', emoji: '🌱', x: 1370, y: 1066 },
    { id: 'barn', label: '谷仓', zoneName: '红色谷仓', emoji: '🌾', x: 440, y: 565 },
    { id: 'mill', label: '风车', zoneName: '风车磨坊', emoji: '🌻', x: 1740, y: 598 },
  ],
};

for (const r of Object.values(regions)) {
  PLACES[r.id]=r.stops.slice(0,4).map(p=>({...p,label:p.title,zoneName:p.title,emoji:'·'}));
}

export function placesForMap(mapId: string) {
  return PLACES[mapId] ?? [];
}

export function zoneAt(mapId: string, x: number, y: number) {
  if (mapId === 'town') {
    if (Math.hypot((x - 1490) / 146, (y - 872) / 110) < 1) return '鸭鸭戏水池';
    return getZoneName(x, y);
  }
  const name = getMapDef(mapId).name.split('·')[0];
  const place = placesForMap(mapId).find(p => Math.hypot(x - p.x, y - p.y) < 185);
  return place ? name + ' · ' + place.label : name;
}

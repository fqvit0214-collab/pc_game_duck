const WORLD_WIDTH = 2400;
const WORLD_HEIGHT = 1600;
const DEFAULT_ROOM_ID = 'room_sunshine_1';
const DEFAULT_SPAWN = { x: 1200, y: 915 };

const DUCK_CATALOG = [
  { id: 'duck_01_snow', label: '经典纯白', desc: '圆滚滚的雪白小鸭，系着暖暖的小黄围巾', asset: '/assets/ducks/duck_01_snow.png', tag: '默认领养' },
  { id: 'duck_02_butter', label: '奶油黄', desc: '像刚烤好的奶油小泡芙，元气满满', asset: '/assets/ducks/duck_02_butter.png', tag: '暖萌' },
  { id: 'duck_03_caramel', label: '焦糖奶茶', desc: '温柔的奶茶色绒毛，戴着小红领结', asset: '/assets/ducks/duck_03_caramel.png', tag: '甜系' },
  { id: 'duck_04_sakura', label: '樱花粉', desc: '头顶一朵小樱花，走起路来香香的', asset: '/assets/ducks/duck_04_sakura.png', tag: '春日' },
  { id: 'duck_05_sailor', label: '晴空水手', desc: '戴着蓝白水手帽，最喜欢去鸭鸭池塘玩水', asset: '/assets/ducks/duck_05_sailor.png', tag: '航海' },
  { id: 'duck_06_matcha', label: '抹茶薄荷', desc: '头顶嫩绿小叶子，清爽又治愈', asset: '/assets/ducks/duck_06_matcha.png', tag: '森系' },
  { id: 'duck_07_panda', label: '熊猫黑白', desc: '自带可爱黑眼圈与小圆耳，国宝级萌宠', asset: '/assets/ducks/duck_07_panda.png', tag: '国宝' },
  { id: 'duck_08_bee', label: '蜜蜂条纹', desc: '身穿黑黄小条纹，还有一对俏皮小触角', asset: '/assets/ducks/duck_08_bee.png', tag: '活力' },
  { id: 'duck_09_starry', label: '星空紫', desc: '羽毛上闪着细碎星光，梦幻又温柔', asset: '/assets/ducks/duck_09_starry.png', tag: '梦幻' },
  { id: 'duck_10_crown', label: '金冠鸭', desc: '头戴金色小皇冠的小镇人气小明星', asset: '/assets/ducks/duck_10_crown.png', tag: '人气王' },
];

const AVATAR_CATALOG = [
  { id: 'avatar_01_overalls', shortId: 'avatar_01', label: '背带裤元气少年', asset: '/assets/avatars/avatar_01_overalls.png' },
  { id: 'avatar_02_strawhat', shortId: 'avatar_02', label: '草帽双马尾少女', asset: '/assets/avatars/avatar_02_strawhat.png' },
  { id: 'avatar_03_sunny', shortId: 'avatar_03', label: '向日葵夹克少年', asset: '/assets/avatars/avatar_03_sunny.png' },
  { id: 'avatar_04_strawberry', shortId: 'avatar_04', label: '草莓裙发箍少女', asset: '/assets/avatars/avatar_04_strawberry.png' },
  { id: 'avatar_05_beret', shortId: 'avatar_05', label: '红贝雷帽毛衣少年', asset: '/assets/avatars/avatar_05_beret.png' },
  { id: 'avatar_06_sailor', shortId: 'avatar_06', label: '晴空水手服少年', asset: '/assets/avatars/avatar_06_sailor.png' },
];

const SHOP_ITEMS = [
  { id: 'honey_bread', name: '蜂蜜小面包', category: 'bakery', shopLabel: '烘焙屋', price: 30, hungerDelta: 20, moodDelta: 10, desc: '刚出炉的香甜蜂蜜面包，酥软可口', asset: '/assets/items/item_honey_bread.png' },
  { id: 'strawberry_parfait', name: '甜心草莓冻', category: 'bakery', shopLabel: '烘焙屋', price: 45, hungerDelta: 15, moodDelta: 25, desc: '酸甜冰爽的草莓布丁杯，颜值超高', asset: '/assets/items/item_strawberry_parfait.png' },
  { id: 'cream_puff', name: '奶油小泡芙', category: 'bakery', shopLabel: '烘焙屋', price: 50, hungerDelta: 25, moodDelta: 15, desc: '满满鲜奶油内馅，咬一口超满足', asset: '/assets/items/item_honey_bread.png' },
  { id: 'matcha_cookie', name: '抹茶鸭鸭曲奇', category: 'bakery', shopLabel: '烘焙屋', price: 40, hungerDelta: 18, moodDelta: 18, desc: '清香宇治抹茶烤制的鸭鸭造型饼干', asset: '/assets/items/item_strawberry_parfait.png' },
  { id: 'bubble_camera', name: '彩虹泡泡机', category: 'toyshop', shopLabel: '玩具屋', price: 60, hungerDelta: 0, moodDelta: 35, desc: '和柯尔鸭一起吹出七彩梦幻泡泡', asset: '/assets/items/item_bubble_camera.png' },
  { id: 'star_pinwheel', name: '星光小风车', category: 'toyshop', shopLabel: '玩具屋', price: 55, hungerDelta: 0, moodDelta: 32, desc: '迎风转动闪闪发光，散步必备玩具', asset: '/assets/items/item_gold_coin.png' },
  { id: 'lucky_bell', name: '幸运小铃铛', category: 'duckshop', shopLabel: '鸭鸭工坊', price: 80, hungerDelta: 5, moodDelta: 30, desc: '清脆悦耳的鸭鸭挂饰铃铛，好运相伴', asset: '/assets/items/item_gold_coin.png' },
  { id: 'sunflower_scarf', name: '太阳花围巾', category: 'duckshop', shopLabel: '鸭鸭工坊', price: 100, hungerDelta: 10, moodDelta: 40, desc: '暖洋洋的手织向日葵小围巾，精致百搭', asset: '/assets/items/item_bubble_camera.png' },
];

const ALLOWED_EMOTES = [
  { id: 'wave', emoji: '👋', label: '打招呼', text: '👋 你好呀！' },
  { id: 'quack', emoji: '🦆', label: '鸭鸭叫', text: '🦆 嘎嘎嘎~' },
  { id: 'love', emoji: '❤️', label: '比心', text: '❤️ 好喜欢你！' },
  { id: 'game', emoji: '🎮', label: '邀请游戏', text: '🎮 一起玩游戏吗？' },
  { id: 'shop', emoji: '🧁', label: '邀请逛街', text: '🧁 去逛商业街吧！' },
  { id: 'happy', emoji: '😊', label: '开心', text: '😊 一起带鸭鸭逛街吧！' },
];

const BUILDINGS_CONFIG = [
  { id: 'bakery', name: '烘焙屋', subtitle: '买零食喂鸭鸭', x: 720, y: 350, asset: '/assets/buildings/building_bakery.png', modal: 'shop', shopTab: 'bakery' },
  { id: 'toyshop', name: '玩具屋', subtitle: '买玩具互动', x: 1200, y: 350, asset: '/assets/buildings/building_toyshop.png', modal: 'shop', shopTab: 'toyshop' },
  { id: 'duckshop', name: '鸭鸭工坊', subtitle: '切换10款柯尔鸭', x: 1680, y: 350, asset: '/assets/buildings/building_duckshop.png', modal: 'duck' },
  { id: 'arcade', name: '欢乐游乐场', subtitle: '玩小游戏赚金币', x: 1840, y: 1080, asset: '/assets/buildings/building_arcade.png', modal: 'minigame' },
];

const TELEPORT_ZONES = [
  { id: 'plaza', label: '广场', emoji: '⛲', zoneName: '中心喷泉广场', x: 1200, y: 980 },
  { id: 'street', label: '商业街', emoji: '🛍️', zoneName: '童趣商业街', x: 1200, y: 540 },
  { id: 'pond', label: '鸭池', emoji: '🪷', zoneName: '荷花鸭鸭池塘', x: 785, y: 1125 },
  { id: 'arcade', label: '游乐场', emoji: '🎮', zoneName: '欢乐游乐场', x: 1620, y: 1125 },
];

const WORLD_OBSTACLES = [
  { kind: 'circle', cx: 1200, cy: 812, r: 86 },
  { kind: 'ellipse', cx: 470, cy: 1135, rx: 205, ry: 114 },
  { kind: 'rect', x: 615, y: 210, w: 210, h: 145 },
  { kind: 'rect', x: 1095, y: 210, w: 210, h: 145 },
  { kind: 'rect', x: 1575, y: 210, w: 210, h: 145 },
  { kind: 'rect', x: 1735, y: 940, w: 210, h: 145 },
];

const CELL_SIZE = 40;
const GRID_COLS = Math.floor(WORLD_WIDTH / CELL_SIZE);
const GRID_ROWS = Math.floor(WORLD_HEIGHT / CELL_SIZE);

function isWorldPointBlocked(wx, wy) {
  if (wx < 65 || wx > WORLD_WIDTH - 65 || wy < 105 || wy > WORLD_HEIGHT - 55) return true;
  for (let i = 0; i < WORLD_OBSTACLES.length; i += 1) {
    const obs = WORLD_OBSTACLES[i];
    if (obs.kind === 'circle') {
      const dx = wx - obs.cx;
      const dy = wy - obs.cy;
      if (dx * dx + dy * dy <= obs.r * obs.r) return true;
    } else if (obs.kind === 'ellipse') {
      const nx = (wx - obs.cx) / obs.rx;
      const ny = (wy - obs.cy) / obs.ry;
      if (nx * nx + ny * ny <= 1) return true;
    } else if (wx >= obs.x && wx <= obs.x + obs.w && wy >= obs.y && wy <= obs.y + obs.h) {
      return true;
    }
  }
  return false;
}

function isCellCenterBlockedWithClearance(cx, cy) {
  const pad = 12;
  return (
    isWorldPointBlocked(cx, cy) ||
    isWorldPointBlocked(cx - pad, cy) ||
    isWorldPointBlocked(cx + pad, cy) ||
    isWorldPointBlocked(cx, cy - pad) ||
    isWorldPointBlocked(cx, cy + pad)
  );
}

const blockedGrid = new Uint8Array(GRID_COLS * GRID_ROWS);
for (let r = 0; r < GRID_ROWS; r += 1) {
  for (let c = 0; c < GRID_COLS; c += 1) {
    blockedGrid[r * GRID_COLS + c] = isCellCenterBlockedWithClearance(c * CELL_SIZE + 20, r * CELL_SIZE + 20) ? 1 : 0;
  }
}

function cellToWorld(col, row) {
  return { x: col * CELL_SIZE + 20, y: row * CELL_SIZE + 20 };
}

function isCellBlocked(c, r) {
  if (c < 0 || c >= GRID_COLS || r < 0 || r >= GRID_ROWS) return true;
  return blockedGrid[r * GRID_COLS + c] === 1;
}

function findNearestWalkableCell(col, row) {
  const sc = Math.max(1, Math.min(GRID_COLS - 2, col));
  const sr = Math.max(2, Math.min(GRID_ROWS - 2, row));
  if (!isCellBlocked(sc, sr)) return { col: sc, row: sr };
  for (let rad = 1; rad <= 16; rad += 1) {
    let best = null;
    for (let dr = -rad; dr <= rad; dr += 1) {
      for (let dc = -rad; dc <= rad; dc += 1) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const nc = sc + dc;
        const nr = sr + dr;
        if (!isCellBlocked(nc, nr)) {
          const d2 = dc * dc + dr * dr;
          if (!best || d2 < best.d2) best = { col: nc, row: nr, d2 };
        }
      }
    }
    if (best) return { col: best.col, row: best.row };
  }
  return { col: 30, row: 24 };
}

function isWalkableWorld(x, y) {
  return !isWorldPointBlocked(x, y);
}

function hasLineOfSight(a, b) {
  if (isWorldPointBlocked(a.x, a.y) || isWorldPointBlocked(b.x, b.y)) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.ceil(dist / 8));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (isWorldPointBlocked(a.x + dx * t, a.y + dy * t)) return false;
  }
  return true;
}

function findNearestVisibleWalkableCell(wx, wy) {
  const sc = Math.max(1, Math.min(GRID_COLS - 2, Math.floor(wx / CELL_SIZE)));
  const sr = Math.max(2, Math.min(GRID_ROWS - 2, Math.floor(wy / CELL_SIZE)));
  const pt = { x: wx, y: wy };
  if (!isCellBlocked(sc, sr) && hasLineOfSight(pt, cellToWorld(sc, sr))) {
    return { col: sc, row: sr };
  }
  for (let rad = 1; rad <= 16; rad += 1) {
    let best = null;
    for (let dr = -rad; dr <= rad; dr += 1) {
      for (let dc = -rad; dc <= rad; dc += 1) {
        if (Math.abs(dr) !== rad && Math.abs(dc) !== rad) continue;
        const nc = sc + dc;
        const nr = sr + dr;
        if (isCellBlocked(nc, nr)) continue;
        const center = cellToWorld(nc, nr);
        if (!hasLineOfSight(pt, center)) continue;
        const d2 = (center.x - wx) * (center.x - wx) + (center.y - wy) * (center.y - wy);
        if (!best || d2 < best.d2) best = { col: nc, row: nr, d2 };
      }
    }
    if (best) return { col: best.col, row: best.row };
  }
  return findNearestWalkableCell(sc, sr);
}

function snapToWalkableWorld(x, y) {
  const cx = Math.max(70, Math.min(WORLD_WIDTH - 70, x));
  const cy = Math.max(110, Math.min(WORLD_HEIGHT - 60, y));
  if (isWalkableWorld(cx, cy)) return { x: Math.round(cx), y: Math.round(cy) };
  const cell = findNearestWalkableCell(Math.floor(cx / CELL_SIZE), Math.floor(cy / CELL_SIZE));
  return cellToWorld(cell.col, cell.row);
}

const DIRS = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
];

function findSmoothPath(startX, startY, goalX, goalY) {
  const safeGoal = snapToWalkableWorld(goalX, goalY);
  const startPt = isWalkableWorld(startX, startY)
    ? { x: startX, y: startY }
    : snapToWalkableWorld(startX, startY);
  if (Math.hypot(safeGoal.x - startPt.x, safeGoal.y - startPt.y) < 10) return [safeGoal];
  if (hasLineOfSight(startPt, safeGoal)) return [safeGoal];

  const startCell = findNearestVisibleWalkableCell(startPt.x, startPt.y);
  const goalCell = findNearestVisibleWalkableCell(safeGoal.x, safeGoal.y);
  const total = GRID_COLS * GRID_ROWS;
  const gScore = new Float32Array(total);
  gScore.fill(1e9);
  const fScore = new Float32Array(total);
  fScore.fill(1e9);
  const cameFrom = new Int32Array(total);
  cameFrom.fill(-1);
  const closed = new Uint8Array(total);
  const inOpen = new Uint8Array(total);

  const startIdx = startCell.row * GRID_COLS + startCell.col;
  const goalIdx = goalCell.row * GRID_COLS + goalCell.col;
  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(goalCell.col - startCell.col, goalCell.row - startCell.row);
  const open = [startIdx];
  inOpen[startIdx] = 1;

  let reached = false;
  let iters = 0;
  while (open.length > 0 && iters < 4000) {
    iters += 1;
    let bestPos = 0;
    let current = open[0];
    let bestF = fScore[current];
    for (let i = 1; i < open.length; i += 1) {
      if (fScore[open[i]] < bestF) {
        bestF = fScore[open[i]];
        bestPos = i;
        current = open[i];
      }
    }
    if (current === goalIdx) {
      reached = true;
      break;
    }
    open.splice(bestPos, 1);
    inOpen[current] = 0;
    closed[current] = 1;
    const cc = current % GRID_COLS;
    const cr = Math.floor(current / GRID_COLS);
    const curWorld = cellToWorld(cc, cr);
    for (let d = 0; d < DIRS.length; d += 1) {
      const [dc, dr, cost] = DIRS[d];
      const nc = cc + dc;
      const nr = cr + dr;
      if (isCellBlocked(nc, nr)) continue;
      if (dc !== 0 && dr !== 0 && (isCellBlocked(cc + dc, cr) || isCellBlocked(cc, cr + dr))) continue;
      const nIdx = nr * GRID_COLS + nc;
      if (closed[nIdx]) continue;
      if (!hasLineOfSight(curWorld, cellToWorld(nc, nr))) continue;
      const tentG = gScore[current] + cost;
      if (tentG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentG;
        fScore[nIdx] = tentG + Math.hypot(goalCell.col - nc, goalCell.row - nr);
        if (!inOpen[nIdx]) {
          open.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }
  if (!reached) return [safeGoal];

  const raw = [];
  let trace = goalIdx;
  while (trace !== -1) {
    raw.push(cellToWorld(trace % GRID_COLS, Math.floor(trace / GRID_COLS)));
    if (trace === startIdx) break;
    trace = cameFrom[trace];
  }
  raw.reverse();
  raw.push(safeGoal);

  const smoothed = [];
  let anchor = startPt;
  let i = 0;
  while (i < raw.length) {
    let furthest = i;
    for (let j = raw.length - 1; j >= i; j -= 1) {
      if (hasLineOfSight(anchor, raw[j])) {
        furthest = j;
        break;
      }
    }
    const chosen = raw[furthest];
    if (Math.hypot(chosen.x - anchor.x, chosen.y - anchor.y) >= 2 || furthest === raw.length - 1) {
      smoothed.push(chosen);
      anchor = chosen;
    }
    i = furthest + 1;
  }
  return smoothed.length > 0 ? smoothed : [safeGoal];
}

function getZoneName(x, y) {
  if (y >= 200 && y <= 620 && x >= 460 && x <= 1940) return '童趣商业街';
  if (x >= 160 && x <= 920 && y >= 860 && y <= 1420) return '荷花鸭鸭池塘';
  if (x >= 1500 && x <= 2160 && y >= 860 && y <= 1420) return '欢乐游乐场';
  return '中心喷泉广场';
}

function getDuckMeta(id) {
  return DUCK_CATALOG.find((d) => d.id === id) || DUCK_CATALOG[0];
}

function getAvatarMeta(id) {
  return AVATAR_CATALOG.find((a) => a.id === id || a.shortId === id) || AVATAR_CATALOG[0];
}

const DIR_TO_FRAME = {
  down: 0,
  up: 1,
  left: 2,
  right: 3,
};

function normalizeDir4(raw, fallback = 'down') {
  if (raw === 'down' || raw === 'up' || raw === 'left' || raw === 'right') return raw;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw < 0 ? 'left' : 'right';
  return fallback;
}

function calcDir4(dx, dy, prevDir = 'down', deadzone = 3) {
  if (Math.hypot(dx, dy) < deadzone) return prevDir;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

function getDuckFollowTarget(px, py, playerDir) {
  switch (playerDir) {
    case 'down':
      return { x: px, y: py - 44 };
    case 'up':
      return { x: px, y: py + 44 };
    case 'left':
      return { x: px + 48, y: py + 8 };
    case 'right':
    default:
      return { x: px - 48, y: py + 8 };
  }
}

module.exports = {
  WORLD_WIDTH,
  WORLD_HEIGHT,
  DEFAULT_ROOM_ID,
  DEFAULT_SPAWN,
  DUCK_CATALOG,
  AVATAR_CATALOG,
  SHOP_ITEMS,
  ALLOWED_EMOTES,
  BUILDINGS_CONFIG,
  TELEPORT_ZONES,
  WORLD_OBSTACLES,
  isWalkableWorld,
  snapToWalkableWorld,
  findSmoothPath,
  getZoneName,
  getDuckMeta,
  getAvatarMeta,
  DIR_TO_FRAME,
  normalizeDir4,
  calcDir4,
  getDuckFollowTarget,
};

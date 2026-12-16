import { WORLD_HEIGHT, WORLD_WIDTH } from '../constants/catalog';

export interface GridPoint {
  x: number;
  y: number;
}

export const CELL_SIZE = 40;
export const GRID_COLS = Math.floor(WORLD_WIDTH / CELL_SIZE);
export const GRID_ROWS = Math.floor(WORLD_HEIGHT / CELL_SIZE);

interface CircleObstacle {
  kind: 'circle';
  cx: number;
  cy: number;
  r: number;
}

interface EllipseObstacle {
  /** A deck only opens the water obstacle that owns it. */
  deck?: { x: number; y: number; w: number; h: number };
  kind: 'ellipse';
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

interface RectObstacle {
  kind: 'rect';
  x: number;
  y: number;
  w: number;
  h: number;
}

export type Obstacle = CircleObstacle | EllipseObstacle | RectObstacle;

export const WORLD_OBSTACLES: Obstacle[] = [
  // Central Duck Fountain
  { kind: 'circle', cx: 1200, cy: 812, r: 86 },
  // Lotus Duck Pond water body
  { kind: 'ellipse', cx: 470, cy: 1135, rx: 205, ry: 114 },
  // Paddling pool deep center only; shallow ring stays walkable for wading
  { kind: 'ellipse', cx: 1490, cy: 872, rx: 64, ry: 44 },
  // 4 Buildings (main body footprint; front door area at y + 55 remains walkable)
  { kind: 'rect', x: 615, y: 210, w: 210, h: 145 }, // bakery
  { kind: 'rect', x: 1095, y: 210, w: 210, h: 145 }, // toyshop
  { kind: 'rect', x: 1575, y: 210, w: 210, h: 145 }, // duckshop
  { kind: 'rect', x: 1735, y: 940, w: 210, h: 145 }, // arcade
];

export const TOWN_OBSTACLES: Obstacle[] = [...WORLD_OBSTACLES];

export interface IslandGround { islands:number[][]; bridges:number[][] }
let activeGround:IslandGround | undefined;
function onIslandOrBridge(map:IslandGround,x:number,y:number) {
  if (map.islands.some(([a,b,r])=>Math.hypot(a-x,b-y)<=r)) return true;
  return map.bridges.some(([a,b,c,d,width])=>{
    const dx=c-a, dy=d-b;
    const k=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(a+k*dx-x,b+k*dy-y)<=width/2;
  });
}
// The full segment must be covered by the union of the islands and bridge strips.
// Both bridge endpoints are island centers, so their rounded ends are already covered.
function fullySupported(map:IslandGround,a:GridPoint,b:GridPoint) {
  const ranges:number[][]=[];
  const dx=b.x-a.x,dy=b.y-a.y;
  const d2=dx*dx+dy*dy;
  if(d2===0)return onIslandOrBridge(map,a.x,a.y);
  for(const [x,y,r] of map.islands) {
    const u=a.x-x,v=a.y-y;
    const k=u*dx+v*dy;
    const disc=k*k-d2*(u*u+v*v-r*r);
    if(disc>=0)ranges.push([(-k-Math.sqrt(disc))/d2,(-k+Math.sqrt(disc))/d2]);
  }
  for(const [x,y,x1,y1,width] of map.bridges) {
    const length=Math.hypot(x1-x,y1-y);
    const ux=(x1-x)/length,uy=(y1-y)/length;
    let t0=0,t1=1;
    for(const [vx,vy,min,max] of [[ux,uy,0,length],[-uy,ux,-width/2,width/2]]) {
      const pos=(a.x-x)*vx+(a.y-y)*vy;
      const slope=dx*vx+dy*vy;
      if(Math.abs(slope)<1e-9) {
        if(pos<min || pos>max)t0=2;
        continue;
      }
      const tA=(min-pos)/slope,tB=(max-pos)/slope;
      t0=Math.max(t0,Math.min(tA,tB));
      t1=Math.min(t1,Math.max(tA,tB));
    }
    if(t0<=t1)ranges.push([t0,t1]);
  }
  let covered=0;
  for(const [lo,hi] of ranges.sort((p,q)=>p[0]-q[0])){
    if(lo>covered+1e-8)break;
    covered=Math.max(covered,hi);
    if(covered>=1-1e-8)return true;
  }
  return false;
}

function isWorldPointBlocked(wx: number, wy: number): boolean {
  if(activeGround && !onIslandOrBridge(activeGround,wx,wy))return true;
  if (wx < 65 || wx > WORLD_WIDTH - 65 || wy < 105 || wy > WORLD_HEIGHT - 55) {
    return true;
  }
  for (const obs of WORLD_OBSTACLES) {
    if (obs.kind === 'circle') {
      const dx = wx - obs.cx;
      const dy = wy - obs.cy;
      if (dx * dx + dy * dy <= obs.r * obs.r) return true;
    } else if (obs.kind === 'ellipse') {
      const deck = obs.deck;
      if (deck && wx >= deck.x && wx <= deck.x + deck.w && wy >= deck.y && wy <= deck.y + deck.h) continue;
      const nx = (wx - obs.cx) / obs.rx;
      const ny = (wy - obs.cy) / obs.ry;
      if (nx * nx + ny * ny <= 1) return true;
    } else {
      if (wx >= obs.x && wx <= obs.x + obs.w && wy >= obs.y && wy <= obs.y + obs.h) {
        return true;
      }
    }
  }
  return false;
}

function isCellCenterBlockedWithClearance(cx: number, cy: number): boolean {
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
for (let row = 0; row < GRID_ROWS; row += 1) {
  for (let col = 0; col < GRID_COLS; col += 1) {
    const cx = col * CELL_SIZE + CELL_SIZE / 2;
    const cy = row * CELL_SIZE + CELL_SIZE / 2;
    blockedGrid[row * GRID_COLS + col] = isCellCenterBlockedWithClearance(cx, cy) ? 1 : 0;
  }
}

export function rebuildWorldObstacles(list: Obstacle[], ground?:IslandGround): void {
  activeGround=ground;
  WORLD_OBSTACLES.splice(0, WORLD_OBSTACLES.length, ...list);
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const cx = col * CELL_SIZE + CELL_SIZE / 2;
      const cy = row * CELL_SIZE + CELL_SIZE / 2;
      blockedGrid[row * GRID_COLS + col] = isCellCenterBlockedWithClearance(cx, cy) ? 1 : 0;
    }
  }
}

export function isWalkableWorld(x: number, y: number): boolean {
  return !isWorldPointBlocked(x, y);
}

function cellToWorld(col: number, row: number): GridPoint {
  return {
    x: col * CELL_SIZE + CELL_SIZE / 2,
    y: row * CELL_SIZE + CELL_SIZE / 2,
  };
}

function clampCell(col: number, row: number): { col: number; row: number } {
  return {
    col: Math.max(1, Math.min(GRID_COLS - 2, col)),
    row: Math.max(2, Math.min(GRID_ROWS - 2, row)),
  };
}

function isCellBlocked(col: number, row: number): boolean {
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return true;
  return blockedGrid[row * GRID_COLS + col] === 1;
}

function findNearestWalkableCell(col: number, row: number): { col: number; row: number } {
  const start = clampCell(col, row);
  if (!isCellBlocked(start.col, start.row)) return start;

  for (let radius = 1; radius <= 16; radius += 1) {
    let best: { col: number; row: number; distSq: number } | null = null;
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
        const nc = start.col + dc;
        const nr = start.row + dr;
        if (!isCellBlocked(nc, nr)) {
          const distSq = dc * dc + dr * dr;
          if (!best || distSq < best.distSq) {
            best = { col: nc, row: nr, distSq };
          }
        }
      }
    }
    if (best) return { col: best.col, row: best.row };
  }
  return { col: Math.floor(1200 / CELL_SIZE), row: Math.floor(960 / CELL_SIZE) };
}

export function hasLineOfSight(a: GridPoint, b: GridPoint): boolean {
  if(activeGround && !fullySupported(activeGround,a,b))return false;
  if (isWorldPointBlocked(a.x, a.y) || isWorldPointBlocked(b.x, b.y)) {
    return false;
  }
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(2, Math.ceil(dist / 8));
  for (let i = 1; i < steps; i += 1) {
    const t = i / steps;
    if (isWorldPointBlocked(a.x + dx * t, a.y + dy * t)) {
      return false;
    }
  }
  return true;
}

function findNearestVisibleWalkableCell(wx: number, wy: number): { col: number; row: number } {
  const start = clampCell(Math.floor(wx / CELL_SIZE), Math.floor(wy / CELL_SIZE));
  const pt = { x: wx, y: wy };
  if (!isCellBlocked(start.col, start.row) && hasLineOfSight(pt, cellToWorld(start.col, start.row))) {
    return start;
  }

  for (let radius = 1; radius <= 16; radius += 1) {
    let best: { col: number; row: number; distSq: number } | null = null;
    for (let dr = -radius; dr <= radius; dr += 1) {
      for (let dc = -radius; dc <= radius; dc += 1) {
        if (Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;
        const nc = start.col + dc;
        const nr = start.row + dr;
        if (isCellBlocked(nc, nr)) continue;
        const center = cellToWorld(nc, nr);
        if (!hasLineOfSight(pt, center)) continue;
        const distSq = (center.x - wx) ** 2 + (center.y - wy) ** 2;
        if (!best || distSq < best.distSq) {
          best = { col: nc, row: nr, distSq };
        }
      }
    }
    if (best) return { col: best.col, row: best.row };
  }
  return findNearestWalkableCell(start.col, start.row);
}

export function snapToWalkableWorld(x: number, y: number): GridPoint {
  const cx = Math.max(70, Math.min(WORLD_WIDTH - 70, x));
  const cy = Math.max(110, Math.min(WORLD_HEIGHT - 60, y));
  if (isWalkableWorld(cx, cy)) {
    return { x: Math.round(cx), y: Math.round(cy) };
  }
  const cell = findNearestWalkableCell(Math.floor(cx / CELL_SIZE), Math.floor(cy / CELL_SIZE));
  return cellToWorld(cell.col, cell.row);
}

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

export function findSmoothPath(
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): GridPoint[] {
  const safeGoal = snapToWalkableWorld(goalX, goalY);
  const startPt = isWalkableWorld(startX, startY)
    ? { x: startX, y: startY }
    : snapToWalkableWorld(startX, startY);



  // Fast path: clear straight line of sight
  if (hasLineOfSight(startPt, safeGoal)) {
    return [safeGoal];
  }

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

  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;

  let reached = false;
  let iterations = 0;
  const MAX_ITERS = 4000;

  while (openList.length > 0 && iterations < MAX_ITERS) {
    iterations += 1;
    let bestPos = 0;
    let current = openList[0];
    let bestF = fScore[current];
    for (let i = 1; i < openList.length; i += 1) {
      const idx = openList[i];
      if (fScore[idx] < bestF) {
        bestF = fScore[idx];
        bestPos = i;
        current = idx;
      }
    }

    if (current === goalIdx) {
      reached = true;
      break;
    }

    openList.splice(bestPos, 1);
    inOpen[current] = 0;
    closed[current] = 1;

    const cc = current % GRID_COLS;
    const cr = Math.floor(current / GRID_COLS);
    const curWorld = cellToWorld(cc, cr);

    for (const [dc, dr, cost] of DIRS) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (isCellBlocked(nc, nr)) continue;
      // Prevent cutting diagonally across an obstacle corner
      if (dc !== 0 && dr !== 0 && (isCellBlocked(cc + dc, cr) || isCellBlocked(cc, cr + dr))) {
        continue;
      }
      const nIdx = nr * GRID_COLS + nc;
      if (closed[nIdx]) continue;
      if (!hasLineOfSight(curWorld, cellToWorld(nc, nr))) continue;

      const tentativeG = gScore[current] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(goalCell.col - nc, goalCell.row - nr);
        if (!inOpen[nIdx]) {
          openList.push(nIdx);
          inOpen[nIdx] = 1;
        }
      }
    }
  }

  if (!reached) return [];

  const rawPoints: GridPoint[] = [];
  let trace = goalIdx;
  while (trace !== -1) {
    const tc = trace % GRID_COLS;
    const tr = Math.floor(trace / GRID_COLS);
    rawPoints.push(cellToWorld(tc, tr));
    if (trace === startIdx) break;
    trace = cameFrom[trace];
  }
  rawPoints.reverse();
  rawPoints.push(safeGoal);

  // Smooth path with greedy line-of-sight pruning
  const smoothed: GridPoint[] = [];
  let anchor: GridPoint = startPt;
  let i = 0;
  while (i < rawPoints.length) {
    let furthest = i;
    for (let j = rawPoints.length - 1; j >= i; j -= 1) {
      if (hasLineOfSight(anchor, rawPoints[j])) {
        furthest = j;
        break;
      }
    }
    const chosen = rawPoints[furthest];
    if (Math.hypot(chosen.x - anchor.x, chosen.y - anchor.y) >= 2 || furthest === rawPoints.length - 1) {
      smoothed.push(chosen);
      anchor = chosen;
    }
    i = furthest + 1;
  }

  if (smoothed.some((p,i)=>!hasLineOfSight(i?smoothed[i-1]:startPt,p))) return [];
  return smoothed;
}

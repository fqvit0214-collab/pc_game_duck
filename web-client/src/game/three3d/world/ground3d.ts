import { regions } from '../../maps/regions';
import { FARM_DECK } from '../../maps/mapConfigs';
import { world2DTo3D } from '../coords3d';

/**
 * Height of the walkable surface at a 3D position. Mirrors the geometry laid out in
 * terrain3d.ts so actors stand on the plaza, roads and stepping stones instead of
 * sinking into them, and so their contact shadows stay visible.
 */

/** Road rectangles in 2D world pixels: [x, y, width, height]. */
const ROADS_2D: Array<[number, number, number, number]> = [
  [490, 345, 1420, 225], // Commercial Street
  [1110, 460, 180, 890], // North-South Avenue
  [700, 990, 1200, 140], // Pond-Arcade Avenue
  [450, 740, 680, 125], // Cozy Home Lane
  [1565, 940, 510, 380], // Arcade Courtyard
];
const ROAD_TOP = 0.04;

const PLAZA_RADIUS = 11.45;
const PLAZA_TOP = 0.055;

/** Meadow patches in 3D metres: [centerX, centerZ, radiusX, radiusZ]. */
const MEADOW_PATCHES: Array<[number, number, number, number]> = [
  [-44, -28, 8, 8 * 0.68],
  [-41, 28, 9, 9 * 0.68],
  [43, -28, 8.5, 8.5 * 0.68],
  [43, 27, 9.5, 9.5 * 0.68],
  [-22, 34, 7, 7 * 0.68],
  [18, 34, 8, 8 * 0.68],
];
const MEADOW_TOP = 0.02;

/** Stepping-stone paths in 3D metres: [fromX, fromZ, toX, toZ, stoneCount]. */
const STEPPING_PATHS: Array<[number, number, number, number, number]> = [
  [-5.5, -9.7, -23.4, -24.1, 6],
  [0, -10.0, 0, -24.0, 5],
  [5.5, -9.7, 23.4, -24.1, 6],
  [-9.8, -2.0, -32.5, -5.6, 6],
  [-8.5, 6.5, -25.6, 15.9, 6],
  [8.5, 6.5, 27.3, 9.6, 6],
  [-25.3, 16.0, -24.8, 16.15, 2],
];
const STEPPING_STONE_RADIUS = 0.48;
const STEPPING_STONE_TOP = 0.065;

const deckCorner = world2DTo3D(FARM_DECK.x, FARM_DECK.y);
let currentGround = 'town';

export function useGroundForMap(map: string): void {
  currentGround = map;
}

export function bridgeHeight(x: number, z: number): number {
  const across = x - deckCorner.x;
  if (across < 0 || across > FARM_DECK.w / 20 || z < deckCorner.z || z > deckCorner.z + FARM_DECK.h / 20) return 0;
  return 0.055 + 0.30 * Math.min(1, across / 1.6, (FARM_DECK.w / 20 - across) / 1.6);
}

export function groundHeightAt3D(x: number, z: number): number {
  if (currentGround === 'map3') return Math.max(0.035, bridgeHeight(x, z));
  if (currentGround !== 'town') {
    const wx=x*20+1200,wy=z*20+812;
    for (const o of regions[currentGround]?.obstacles ?? []) {
      if (o.kind!=='ellipse' || !o.deck) continue;
      const d=o.deck;
      if (wx>=d.x && wx<=d.x+d.w && wy>=d.y && wy<=d.y+d.h) return .205;
    }
    return .035;
  }
  if (Math.hypot(x, z) <= PLAZA_RADIUS) return PLAZA_TOP;

  for (const [x2d, y2d, width2d, height2d] of ROADS_2D) {
    const min = world2DTo3D(x2d, y2d);
    const max = world2DTo3D(x2d + width2d, y2d + height2d);
    if (x >= min.x && x <= max.x && z >= min.z && z <= max.z) return ROAD_TOP;
  }

  for (const [fromX, fromZ, toX, toZ, count] of STEPPING_PATHS) {
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      const stoneX = fromX + (toX - fromX) * t;
      const stoneZ = fromZ + (toZ - fromZ) * t;
      if (Math.hypot(x - stoneX, z - stoneZ) <= STEPPING_STONE_RADIUS) return STEPPING_STONE_TOP;
    }
  }

  for (const [centerX, centerZ, radiusX, radiusZ] of MEADOW_PATCHES) {
    const nx = (x - centerX) / radiusX;
    const nz = (z - centerZ) / radiusZ;
    if (nx * nx + nz * nz <= 1) return MEADOW_TOP;
  }

  return 0;
}

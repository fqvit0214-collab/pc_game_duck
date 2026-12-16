import type { Dir4, WireDir } from '../../types/game';
import { normalizeDir4 } from '../direction4';

export const SCALE_PX_PER_M = 20;
export const ORIGIN_X_2D = 1200;
export const ORIGIN_Y_2D = 812;

export const WORLD_SIZE_METERS = 120;
export const WORLD_HALF_METERS = WORLD_SIZE_METERS / 2;

export interface Point3D {
  x: number;
  z: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export function world2DTo3D(x2d: number, y2d: number): Point3D {
  return {
    x: (x2d - ORIGIN_X_2D) / SCALE_PX_PER_M,
    z: (y2d - ORIGIN_Y_2D) / SCALE_PX_PER_M,
  };
}

export function world3DTo2D(x3d: number, z3d: number): Point2D {
  return {
    x: ORIGIN_X_2D + x3d * SCALE_PX_PER_M,
    y: ORIGIN_Y_2D + z3d * SCALE_PX_PER_M,
  };
}

export function normalizeAngle(angle: number): number {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function lerpAngle(current: number, target: number, alpha: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * Math.min(1, Math.max(0, alpha)));
}

export function yawToDir4(yaw: number): Dir4 {
  const a = normalizeAngle(yaw);
  if (Math.abs(a) <= Math.PI * 0.25) return 'down';
  if (Math.abs(a) >= Math.PI * 0.75) return 'up';
  return a > 0 ? 'right' : 'left';
}

export function dirToYaw(dir: WireDir | Dir4): number {
  switch (normalizeDir4(dir)) {
    case 'up':
      return Math.PI;
    case 'left':
      return -Math.PI / 2;
    case 'right':
      return Math.PI / 2;
    case 'down':
    default:
      return 0;
  }
}

export interface WaterZone3D { cx: number; cz: number; rx: number; rz: number; deck?:{x:number;y:number;w:number;h:number} }

const TOWN_WATER_ZONES: WaterZone3D[] = [
  { cx: -36.5, cz: 16.15, rx: 11.8, rz: 7.3 },
  { cx: 14.5, cz: 3.0, rx: 6.6, rz: 4.8 },
];
let activeWaterZones: WaterZone3D[] = TOWN_WATER_ZONES;

export function setActiveWaterZones(zones: WaterZone3D[]): void {
  activeWaterZones = zones;
}

export function resetWaterZonesToTown(): void {
  activeWaterZones = TOWN_WATER_ZONES;
}

export function isInPond3D(x3d: number, z3d: number): boolean {
  for (const w of activeWaterZones) {
    const deck=w.deck;
    if(deck && x3d*20+1200>=deck.x && x3d*20+1200<=deck.x+deck.w &&
      z3d*20+812>=deck.y && z3d*20+812<=deck.y+deck.h) continue;
    const nx = (x3d - w.cx) / w.rx;
    const nz = (z3d - w.cz) / w.rz;
    if (nx * nx + nz * nz <= 1.0) return true;
  }
  return false;
}

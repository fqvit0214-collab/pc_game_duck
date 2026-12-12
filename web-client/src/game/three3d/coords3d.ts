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

export function isInPond3D(x3d: number, z3d: number): boolean {
  // Lotus Pond in 2D: center (470, 1135), rx=205, ry=114 -> 3D: (-36.5, +16.15), rx=10.25, rz=5.7
  // Include a gentle shallow water shoreline buffer (+1.6m) so the duck visibly wades/swims when visiting the pond!
  const cx = -36.5;
  const cz = 16.15;
  const rx = 11.8;
  const rz = 7.3;
  const nx = (x3d - cx) / rx;
  const nz = (z3d - cz) / rz;
  return nx * nx + nz * nz <= 1.0;
}

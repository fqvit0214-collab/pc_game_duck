export type Dir4 = 'down' | 'up' | 'left' | 'right';
export type WireDir = Dir4 | number;

export const DIR_TO_FRAME: Record<Dir4, number> = {
  down: 0,
  up: 1,
  left: 2,
  right: 3,
};

const VALID_DIR4 = new Set<string>(['down', 'up', 'left', 'right']);

export function normalizeDir4(raw: unknown, fallback: Dir4 = 'down'): Dir4 {
  if (typeof raw === 'string' && VALID_DIR4.has(raw)) {
    return raw as Dir4;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return raw < 0 ? 'left' : 'right';
  }
  return fallback;
}

export function calcDir4(dx: number, dy: number, prevDir: Dir4, deadzone = 3): Dir4 {
  if (Math.hypot(dx, dy) < deadzone) return prevDir;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}

export function getDuckFollowTarget(px: number, py: number, playerDir: Dir4): { x: number; y: number } {
  switch (playerDir) {
    case 'down':
      return { x: px, y: py - 44 };
    case 'up':
      return { x: px, y: py + 44 };
    case 'left':
      return { x: px + 48, y: py + 8 };
    case 'right':
      return { x: px - 48, y: py + 8 };
  }
}

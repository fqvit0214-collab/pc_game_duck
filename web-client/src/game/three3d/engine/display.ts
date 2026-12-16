import { create } from 'zustand';
import type { DirectionalLight, WebGLRenderer } from 'three';

type Quality = 'standard' | 'light';
const storageKey = 'duckTown.display.quality.v1';

function readQuality(): Quality {
  try {
    return localStorage.getItem(storageKey) === 'light' ? 'light' : 'standard';
  } catch {
    return 'standard';
  }
}

interface DisplaySettings {
  quality: Quality;
  showStats: boolean;
  choose: (quality: Quality) => void;
  toggleStats: () => void;
}

export const useDisplay = create<DisplaySettings>((set) => ({
  quality: readQuality(),
  showStats: false,
  choose(quality) {
    set({ quality });
    try {
      localStorage.setItem(storageKey, quality);
    } catch {
      // Remain usable for this session when device storage is unavailable.
    }
  },
  toggleStats: () => set(s => ({ showStats: !s.showStats })),
}));

export function bindQuality(renderer: WebGLRenderer, sun: DirectionalLight, baseSize: number) {
  const apply = (quality: Quality) => {
    const light = quality === 'light';
    const ratio = Math.min(window.devicePixelRatio || 1, light ? 1 : 2);
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio);
    const size = light ? baseSize / 2 : baseSize;
    const shadow = sun.shadow;
    if (shadow.mapSize.x === size) return;
    shadow.map?.dispose();
    shadow.map = null;
    shadow.mapSize.set(size, size);
    shadow.needsUpdate = true;
  };
  apply(useDisplay.getState().quality);
  return useDisplay.subscribe((next, prev) => {
    if (next.quality !== prev.quality) apply(next.quality);
  });
}

// Collect raw presentation intervals before the physics time-step clamp.
export class FrameMeter {
  private durations: number[] = [];
  private elapsed = 0;
  private p95 = 0;
  private fps = 0;

  add(milliseconds: number) {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0) return;
    this.durations.push(milliseconds);
    this.elapsed += milliseconds;
    if (this.elapsed < 1000) return;
    this.durations.sort((a, b) => a - b);
    const count = this.durations.length;
    this.p95 = this.durations[Math.ceil(count * 0.95) - 1];
    this.fps = 1000 * count / this.elapsed;
    this.durations.length = 0;
    this.elapsed = 0;
  }

  read(renderer: WebGLRenderer, sun: DirectionalLight) {
    const canvas = renderer.domElement;
    return {
      quality: useDisplay.getState().quality,
      pixels: [canvas.width, canvas.height],
      shadowSize: sun.shadow.mapSize.x,
      exposure: renderer.toneMappingExposure,
      p95Ms: Number(this.p95.toFixed(2)),
      measuredFps: Number(this.fps.toFixed(1)),
      draws: renderer.info.render.calls,
      textures: renderer.info.memory.textures,
      geometries: renderer.info.memory.geometries,
    };
  }
}

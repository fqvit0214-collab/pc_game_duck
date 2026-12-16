import { useEffect, useState } from 'react';
import { useDisplay, type FrameMeter } from '../game/three3d/engine/display';

export function DisplaySettings() {
  const { quality, choose, showStats, toggleStats } = useDisplay();
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-amber-200 px-5 py-2 text-xs font-bold text-amber-950">
      <span>场景画质</span>
      <div role="group" aria-label="场景画质" className="flex rounded-full bg-amber-100 p-1">
        {(['standard','light'] as const).map(mode => (
          <button key={mode} type="button" data-testid={'quality-' + mode}
            className={'rounded-full px-3 py-1 ' + (quality === mode ? 'bg-emerald-700 text-white shadow-sm' : 'hover:bg-amber-50')}
            aria-pressed={mode === quality} onClick={() => choose(mode)}>
            {mode === 'standard' ? '标准' : '轻量'}
          </button>
        ))}
      </div>
      <label className="ml-auto flex cursor-pointer items-center gap-1.5">
        <input type="checkbox" data-testid="toggle-stats" checked={showStats}
          onChange={toggleStats} className="accent-emerald-700" />
        性能信息 · F3
      </label>
    </div>
  );
}

type Metrics = ReturnType<FrameMeter['read']>;
export function FrameOverlay() {
  const visible = useDisplay(s => s.showStats);
  const [stats, setStats] = useState<Metrics>();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== 'F3' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      e.preventDefault();
      useDisplay.getState().toggleStats();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    if (!visible) return;
    const refresh = () => {
      const scene = (window as Window & { __DUCK_TOWN_SCENE__?: { metrics: () => Metrics } }).__DUCK_TOWN_SCENE__;
      setStats(scene?.metrics());
    };
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, [visible]);
  if (!visible || !stats) return null;
  return (
    <output data-testid="frame-meter" className="pointer-events-none absolute top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-xl bg-slate-950/85 px-3 py-1.5 text-center font-mono text-[11px] leading-4 text-white">
      {stats.quality === 'light' ? '轻量' : '标准'} · {stats.pixels.join(' × ')} · {stats.measuredFps} FPS · P95 {stats.p95Ms} ms
      <br />绘制 {stats.draws} · 纹理 {stats.textures} · 几何体 {stats.geometries}
    </output>
  );
}

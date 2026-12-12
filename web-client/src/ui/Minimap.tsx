import { useEffect, useRef } from 'react';
import { BUILDINGS_CONFIG, WORLD_HEIGHT, WORLD_WIDTH } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';

const MAP_W = 148;
const MAP_H = 98;

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localPos = useGameStore((s) => s.localPos);
  const walkTarget = useGameStore((s) => s.walkTarget);
  const remotePlayers = useGameStore((s) => s.remotePlayers);
  const walkToPoint = useGameStore((s) => s.walkToPoint);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = MAP_W / WORLD_WIDTH;
    const sy = MAP_H / WORLD_HEIGHT;

    ctx.clearRect(0, 0, MAP_W, MAP_H);

    // Grass base
    ctx.fillStyle = '#a4db84';
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    // Roads
    ctx.fillStyle = '#f0e3c7';
    ctx.fillRect(500 * sx, 345 * sy, 1400 * sx, 225 * sy);
    ctx.fillRect(1110 * sx, 460 * sy, 180 * sx, 890 * sy);
    ctx.fillRect(740 * sx, 990 * sy, 1160 * sx, 140 * sy);

    // Central Fountain Plaza
    ctx.fillStyle = '#faf1de';
    ctx.beginPath();
    ctx.arc(1200 * sx, 820 * sy, 224 * sx, 0, Math.PI * 2);
    ctx.fill();

    // Lotus Pond
    ctx.fillStyle = '#7dd3fc';
    ctx.beginPath();
    ctx.ellipse(470 * sx, 1135 * sy, 220 * sx, 150 * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#92c975';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Arcade Courtyard
    ctx.fillStyle = '#e9d5ff';
    ctx.fillRect(1565 * sx, 940 * sy, 510 * sx, 380 * sy);

    // Buildings
    ctx.fillStyle = '#e07b42';
    for (const b of BUILDINGS_CONFIG) {
      ctx.beginPath();
      ctx.roundRect(b.x * sx - 5, b.y * sy - 4, 10, 8, 2);
      ctx.fill();
    }

    // Active walk target dashed line + amber ring
    if (walkTarget) {
      ctx.save();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(localPos.x * sx, localPos.y * sy);
      ctx.lineTo(walkTarget.x * sx, walkTarget.y * sy);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(walkTarget.x * sx, walkTarget.y * sy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Remote players (blue dots)
    for (const p of Object.values(remotePlayers)) {
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(p.x * sx, p.y * sy, 3.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Local player (coral-red dot with glow)
    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.beginPath();
    ctx.arc(localPos.x * sx, localPos.y * sy, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(localPos.x * sx, localPos.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [localPos, walkTarget, remotePlayers]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const ry = (e.clientY - rect.top) / rect.height;
    const tx = Math.max(80, Math.min(WORLD_WIDTH - 80, Math.round(rx * WORLD_WIDTH)));
    const ty = Math.max(120, Math.min(WORLD_HEIGHT - 80, Math.round(ry * WORLD_HEIGHT)));
    walkToPoint(tx, ty);
  };

  return (
    <canvas
      ref={canvasRef}
      width={MAP_W}
      height={MAP_H}
      onClick={handleClick}
      data-testid="minimap-canvas"
      title="点击小地图步行前往"
      className="rounded-xl border-2 border-amber-200 cursor-pointer block shadow-inner"
    />
  );
}

import { useEffect, useRef } from 'react';
import { BUILDINGS_CONFIG, WORLD_HEIGHT, WORLD_WIDTH } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';

const MAP_W = 156;
const MAP_H = 104;

export function Minimap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localPos = useGameStore((s) => s.localPos);
  const walkTarget = useGameStore((s) => s.walkTarget);
  const remotePlayers = useGameStore((s) => s.remotePlayers);
  const walkToPoint = useGameStore((s) => s.walkToPoint);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const sx = MAP_W / WORLD_WIDTH;
    const sy = MAP_H / WORLD_HEIGHT;
    const point = (x: number, y: number) => ({ x: x * sx, y: y * sy });
    ctx.clearRect(0, 0, MAP_W, MAP_H);
    const background = ctx.createLinearGradient(0, 0, MAP_W, MAP_H);
    background.addColorStop(0, '#bfe89f');
    background.addColorStop(1, '#8dce91');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, MAP_W, MAP_H);

    ctx.fillStyle = 'rgba(255, 247, 224, 0.9)';
    ctx.fillRect(500 * sx, 345 * sy, 1400 * sx, 225 * sy);
    ctx.fillRect(1110 * sx, 460 * sy, 180 * sx, 890 * sy);
    ctx.fillRect(740 * sx, 990 * sy, 1160 * sx, 140 * sy);
    ctx.fillStyle = '#f8ecd2';
    ctx.beginPath();
    ctx.arc(1200 * sx, 820 * sy, 224 * sx, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6ec8dd';
    ctx.beginPath();
    ctx.ellipse(470 * sx, 1135 * sy, 220 * sx, 150 * sy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#e9d5ff';
    ctx.fillRect(1565 * sx, 940 * sy, 510 * sx, 380 * sy);

    for (const building of BUILDINGS_CONFIG) {
      const p = point(building.x, building.y);
      ctx.fillStyle = building.id === 'arcade' ? '#a78bfa' : '#e58a5a';
      ctx.beginPath();
      ctx.roundRect(p.x - 5, p.y - 4, 10, 8, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();
    }

    if (walkTarget) {
      const local = point(localPos.x, localPos.y);
      const target = point(walkTarget.x, walkTarget.y);
      ctx.save();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(local.x, local.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(target.x, target.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }

    for (const player of Object.values(remotePlayers)) {
      const p = point(player.x, player.y);
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }

    const local = point(localPos.x, localPos.y);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.beginPath();
    ctx.arc(local.x, local.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(local.x, local.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }, [localPos, remotePlayers, walkTarget]);

  const handleClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = Math.max(80, Math.min(WORLD_WIDTH - 80, Math.round(((event.clientX - rect.left) / rect.width) * WORLD_WIDTH)));
    const y = Math.max(120, Math.min(WORLD_HEIGHT - 80, Math.round(((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT)));
    walkToPoint(x, y);
  };

  return (
    <div className="minimap-frame">
      <canvas ref={canvasRef} width={MAP_W} height={MAP_H} onClick={handleClick} data-testid="minimap-canvas" title="点击小地图步行前往" className="rounded-xl cursor-pointer block" />
    </div>
  );
}

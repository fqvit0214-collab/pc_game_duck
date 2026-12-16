import { useEffect, useRef } from 'react';
import { regions } from '../game/maps/regions';
import { FARM_DECK, getMapDef } from '../game/maps/mapConfigs';
import { BUILDINGS_CONFIG, WORLD_HEIGHT, WORLD_WIDTH } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';

const MAP_W = 156;
const MAP_H = 104;

export function Minimap() {
  const mapLayer = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapId = useGameStore(s => s.currentMap);
  const localPos = useGameStore((s) => s.localPos);
  const walkTarget = useGameStore((s) => s.walkTarget);
  const remotePlayers = useGameStore((s) => s.remotePlayers);
  const walkToPoint = useGameStore((s) => s.walkToPoint);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = MAP_W;
    canvas.height = MAP_H;
    mapLayer.current = canvas;
    const ctx = canvas.getContext('2d');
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

    const map=getMapDef(mapId);
    if(mapId==='town'){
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
      ctx.fillStyle='#55bed6';
      ctx.beginPath();
      ctx.ellipse(1490*sx,872*sy,120*sx,84*sy,0,0,Math.PI*2);
      ctx.fill();
    } else {
      const region=regions[mapId];
      if(region){
        ctx.fillStyle=region.ground?'#90c8e0':map.ground;
        ctx.fillRect(0,0,MAP_W,MAP_H);
        const disk=(a:number,b:number,r:number,color:string)=>{
          ctx.fillStyle=color;ctx.beginPath();ctx.arc(a*sx,b*sy,r,0,Math.PI*2);ctx.fill();
        };
        if(region.ground){
          for(const [x,y,r] of region.ground.islands)disk(x,y,r*sx,'#fff4cd');
          for(const [x,y,u,v,w] of region.ground.bridges){
            ctx.strokeStyle='#ffffed';ctx.lineWidth=w*sx;
            ctx.beginPath();ctx.moveTo(x*sx,y*sy);ctx.lineTo(u*sx,v*sy);ctx.stroke();
          }
        }
        for(const o of region.obstacles){
          if(o.kind==='rect'){
            ctx.fillStyle=o.w>1000?'#58bad6':'#ad724a';
            ctx.fillRect(o.x*sx,o.y*sy,o.w*sx,o.h*sy);
          }else if(o.kind==='circle')disk(o.cx,o.cy,o.r*sx,'#a16756');
          else{
            ctx.fillStyle='#519cc6';ctx.beginPath();ctx.ellipse(o.cx*sx,o.cy*sy,o.rx*sx,o.ry*sy,0,0,Math.PI*2);ctx.fill();
            const d=o.deck;
            if(d){ctx.fillStyle='#eec78d';ctx.fillRect(d.x*sx,d.y*sy,d.w*sx,d.h*sy);}
          }
        }
        region.stops.forEach((s,i)=>disk(s.x,s.y,i<4?2.65:1.35,i<4?'#ed7b26':'#fbdf88'));
      }else{
      ctx.fillStyle=map.ground;
      ctx.fillRect(0,0,MAP_W,MAP_H);
      ctx.strokeStyle='#f8e4bb';
      ctx.lineWidth=3;
      ctx.beginPath();
      ctx.moveTo(1200*sx,1350*sy);
      ctx.lineTo(1100*sx,1120*sy);
      ctx.lineTo(1100*sx,800*sy);
      ctx.lineTo(1200*sx,530*sy);
      ctx.moveTo(620*sx,1080*sy);
      ctx.lineTo(1780*sx,1080*sy);
      ctx.stroke();
      for(const water of map.water) {
        ctx.fillStyle='#4bbace';
        ctx.beginPath();
        ctx.ellipse(water.cx*sx,water.cy*sy,water.rx*sx,water.ry*sy,0,0,Math.PI*2);
        ctx.fill();
      }
      if(mapId==='map3'){
        ctx.fillStyle='#99582b';
        ctx.fillRect(FARM_DECK.x*sx,FARM_DECK.y*sy,FARM_DECK.w*sx,FARM_DECK.h*sy);
      }
      for (const p of map.props) {
        const px=p.x*sx, py=p.y*sy;
        if(p.kind==='tree'||p.kind==='windmill'||p.kind==='swing'){
          ctx.beginPath();
          ctx.fillStyle=p.kind==='tree'?map.leafColor:'#b67235';
          ctx.arc(px,py,p.kind==='tree'?3.8:2.8,0,Math.PI*2);
          ctx.fill();
        } else if(p.kind==='mat'||p.kind==='plot'){
          ctx.fillStyle=p.kind==='plot'?'#b17a36':'#e5627c';
          ctx.fillRect(px-3,py-2,6,4);
        }
      }
      }
      ctx.fillStyle='#56395a';
      for(const n of map.npcs) ctx.fillRect(n.x*sx-1.5,n.y*sy-1.5,3,3);
    }
    for (const gate of map.portals) {
      if(!getMapDef(gate.to).implemented) continue;
      ctx.strokeStyle='#177c69';
      ctx.lineWidth=1.7;
      ctx.beginPath();
      ctx.arc(gate.x*sx,gate.y*sy,3,0,Math.PI*2);
      ctx.stroke();
    }
    for (const building of mapId==='town' ? BUILDINGS_CONFIG : map.buildings) {
      const p = point(building.x, building.y);
      ctx.fillStyle = building.id === 'arcade' ? '#a78bfa' : '#e58a5a';
      ctx.beginPath();
      ctx.roundRect(p.x - 5, p.y - 4, 10, 8, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.stroke();
    }

  }, [mapId]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !mapLayer.current) return;
    ctx.drawImage(mapLayer.current, 0, 0);
    const point = (x: number, y: number) => ({ x: x * MAP_W / WORLD_WIDTH, y: y * MAP_H / WORLD_HEIGHT });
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
  }, [mapId, localPos, remotePlayers, walkTarget]);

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

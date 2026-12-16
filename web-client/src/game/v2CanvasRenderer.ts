import { WAIST_BY_ID } from '../../../game-server/src/waist';
import { drawWaist } from './waistArt';
import { FURNITURE_V2_MAP, HOME_HEIGHT, HOME_WIDTH } from '../constants/catalogV2';
import type { HomePlacement, HomeState, SkinPoolType, V2AvatarSkin, V2DuckSkin, V2FurnitureItem } from '../types/game';

export interface DuckDrawOptions {
  scale?: number;
  waddle?: number;
  dir?: number;
  expr?: string;
  act?: string;
  bubble?: string;
  timeSec?: number;
}

export interface HumanDrawOptions {
  waistId?:string|null;
  scale?: number;
  walkPhase?: number;
  expr?: string;
  act?: string;
  name?: string;
  bubble?: string;
  timeSec?: number;
}

export interface HomeVisualFlags {
  fireOn: boolean;
  lampOn: boolean;
  starsOn: boolean;
}

export interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  icon: string;
}

export function drawAura(
  ctx: CanvasRenderingContext2D,
  aura: string | undefined,
  x: number,
  y: number,
  r: number,
  t: number
): void {
  if (!aura || aura === 'none') return;
  ctx.save();
  if (aura === 'aura' || aura === 'dragon_aura') {
    const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 1.55);
    g.addColorStop(0, aura === 'dragon_aura' ? 'rgba(250,204,21,0.42)' : 'rgba(251,191,36,0.34)');
    g.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.55, 0, Math.PI * 2);
    ctx.fill();
  } else if (aura === 'halo_ring') {
    ctx.strokeStyle = 'rgba(192,132,252,0.75)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.65, r * 1.1, r * 0.35, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (aura === 'rainbow_trail') {
    ['#f472b6', '#facc15', '#34d399', '#38bdf8', '#a855f7'].forEach((c, idx) => {
      ctx.strokeStyle = c;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y + 6, r * (1.05 + idx * 0.1), Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();
    });
  } else if (aura === 'wings' || aura === 'cyber_wings') {
    const flap = Math.sin(t * 6) * 0.25;
    ctx.fillStyle = aura === 'cyber_wings' ? 'rgba(34,211,238,0.65)' : 'rgba(255,255,255,0.88)';
    ctx.strokeStyle = aura === 'cyber_wings' ? '#06b6d4' : '#cbd5e1';
    ctx.lineWidth = 1.5;
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(x + side * r * 0.55, y);
      ctx.rotate(side * (-0.3 + flap));
      ctx.beginPath();
      ctx.ellipse(side * r * 0.55, 0, r * 0.62, r * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  } else {
    for (let i = 0; i < 4; i += 1) {
      const ang = t * 1.8 + (i * Math.PI * 2) / 4;
      ctx.fillStyle =
        aura === 'petal_aura'
          ? '#f472b6'
          : aura === 'music_aura'
          ? '#6366f1'
          : aura === 'lantern'
          ? '#ef4444'
          : '#facc15';
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * r * 1.15, y + Math.sin(ang) * r * 0.75 - 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawHat(
  ctx: CanvasRenderingContext2D,
  hat: string | undefined,
  x: number,
  y: number,
  r: number,
  accent: string | undefined
): void {
  if (!hat || hat === 'none') return;
  ctx.save();
  ctx.translate(x, y);
  if (hat.includes('crown')) {
    ctx.fillStyle = hat === 'ice_crown' ? '#7dd3fc' : hat === 'laurel_crown' ? '#22c55e' : '#facc15';
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, 0);
    ctx.lineTo(-r * 0.65, -r * 0.55);
    ctx.lineTo(-r * 0.22, -r * 0.22);
    ctx.lineTo(0, -r * 0.72);
    ctx.lineTo(r * 0.22, -r * 0.22);
    ctx.lineTo(r * 0.65, -r * 0.55);
    ctx.lineTo(r * 0.55, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (['beret', 'cap', 'beanie', 'pilot_cap', 'detective_hat', 'pirate_hat', 'bonnet'].includes(hat)) {
    ctx.fillStyle = accent || '#f43f5e';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.12, r * 0.78, r * 0.36, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -r * 0.48, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'witch_hat') {
    ctx.fillStyle = '#4c1d95';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.95, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, 0);
    ctx.lineTo(r * 0.12, -r * 1.15);
    ctx.lineTo(r * 0.55, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-r * 0.42, -r * 0.16, r * 0.84, r * 0.14);
  } else if (['chef_hat', 'cloud_puff', 'cream', 'nurse_cap'].includes(hat)) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.35, r * 0.32, 0, Math.PI * 2);
    ctx.arc(0, -r * 0.5, r * 0.38, 0, Math.PI * 2);
    ctx.arc(r * 0.32, -r * 0.35, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-r * 0.5, -r * 0.22, r, r * 0.26);
  } else if (hat === 'bunny_ears') {
    ctx.fillStyle = '#fff5f7';
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 1.4;
    [-0.3, 0.3].forEach((ox, idx) => {
      ctx.save();
      ctx.translate(ox * r, -r * 0.1);
      ctx.rotate(idx === 0 ? -0.2 : 0.2);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.55, r * 0.18, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  } else if (hat.includes('ears')) {
    ctx.fillStyle = hat === 'panda_ears' ? '#1e293b' : accent || '#fb923c';
    [-0.45, 0.45].forEach((ox) => {
      ctx.beginPath();
      if (hat.includes('bear') || hat.includes('panda') || hat.includes('koala')) {
        ctx.arc(ox * r, -r * 0.15, r * 0.28, 0, Math.PI * 2);
      } else {
        ctx.moveTo(ox * r - r * 0.22, 0);
        ctx.lineTo(ox * r, -r * 0.62);
        ctx.lineTo(ox * r + r * 0.22, 0);
        ctx.closePath();
      }
      ctx.fill();
    });
  } else if (hat === 'halo') {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.55, r * 0.65, r * 0.18, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (['flower', 'sunflower', 'strawberry'].includes(hat)) {
    const cols = hat === 'sunflower' ? ['#facc15', '#eab308'] : ['#fb7185', '#f472b6', '#fde047'];
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5;
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.26, -r * 0.25 + Math.sin(a) * r * 0.2, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, -r * 0.25, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'ribbon' || hat === 'hanfu_hairpin') {
    ctx.fillStyle = accent || '#ec4899';
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.15, r * 0.28, r * 0.16, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.28, -r * 0.15, r * 0.28, r * 0.16, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, -r * 0.15, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'unicorn_horn' || hat === 'horns') {
    ctx.fillStyle = hat === 'horns' ? '#dc2626' : '#f472b6';
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, 0);
    ctx.lineTo(0, -r * 0.85);
    ctx.lineTo(r * 0.18, 0);
    ctx.closePath();
    ctx.fill();
  } else if (hat === 'bamboo_hat' || hat === 'straw_hat') {
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#854d0e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 1.05, 2);
    ctx.lineTo(0, -r * 0.52);
    ctx.lineTo(r * 1.05, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'astronaut_helmet' || hat === 'helmet') {
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2.4;
    ctx.fillStyle = 'rgba(224,242,254,0.28)';
    ctx.beginPath();
    ctx.arc(0, r * 0.45, r * 1.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (hat === 'top_hat' || hat === 'grad_cap') {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-r * 0.72, -r * 0.12, r * 1.44, r * 0.14);
    ctx.fillRect(-r * 0.46, -r * 0.72, r * 0.92, r * 0.62);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-r * 0.46, -r * 0.24, r * 0.92, r * 0.12);
  } else if (['santa_hat', 'red_hood', 'lion_hat'].includes(hat)) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-r * 0.6, 0);
    ctx.lineTo(r * 0.1, -r * 0.9);
    ctx.lineTo(r * 0.6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-r * 0.68, -r * 0.1, r * 1.36, r * 0.18);
    ctx.beginPath();
    ctx.arc(r * 0.18, -r * 0.88, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'headphones') {
    ctx.strokeStyle = accent || '#06b6d4';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, r * 0.35, r * 0.95, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = accent || '#06b6d4';
    ctx.fillRect(-r * 1.05, r * 0.15, r * 0.22, r * 0.45);
    ctx.fillRect(r * 0.83, r * 0.15, r * 0.22, r * 0.45);
  } else if (['visor', 'goggles', 'shades', 'glasses'].includes(hat)) {
    ctx.fillStyle = hat === 'visor' ? 'rgba(34,211,238,0.85)' : 'rgba(15,23,42,0.85)';
    ctx.beginPath();
    ctx.roundRect(-r * 0.65, r * 0.25, r * 1.3, r * 0.32, 6);
    ctx.fill();
  } else {
    ctx.fillStyle = hat === 'egg_yolk' ? '#facc15' : hat === 'chili' ? '#ef4444' : '#22c55e';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.24, r * 0.26, r * 0.16, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg: string,
  fg: string
): void {
  ctx.save();
  ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
  const w = Math.min(220, ctx.measureText(text).width + 20);
  ctx.fillStyle = bg;
  ctx.strokeStyle = 'rgba(251,191,36,0.75)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 24, w, 26, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y - 7, w - 12);
  ctx.restore();
}

export function drawCallDuck(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  skin: V2DuckSkin,
  opts: DuckDrawOptions = {}
): void {
  const scale = opts.scale ?? 1;
  const waddle = opts.waddle ?? 0;
  const dir = opts.dir ?? 1;
  const expr = opts.expr ?? 'happy';
  const act = opts.act ?? 'idle';
  const bubble = opts.bubble ?? '';
  const t = opts.timeSec ?? performance.now() / 1000;

  ctx.save();
  ctx.translate(x, y);

  let bounceY = Math.sin(waddle) * 2.5;
  let rot = Math.sin(waddle) * 0.08;
  let scaleX = scale * dir;
  let scaleY = scale;
  let wingLift = 0;

  if (act === 'hop') {
    bounceY = -Math.abs(Math.sin(t * 9)) * 22;
  } else if (act === 'flap') {
    bounceY = -Math.abs(Math.sin(t * 14)) * 7;
    wingLift = Math.sin(t * 24) * 0.85;
  } else if (act === 'spin') {
    scaleX = scale * Math.cos(t * 10);
    bounceY = -6 - Math.sin(t * 10) * 4;
  } else if (act === 'dance') {
    rot = Math.sin(t * 10) * 0.22;
    bounceY = -Math.abs(Math.sin(t * 10)) * 9;
    wingLift = Math.sin(t * 14) * 0.55;
  } else if (act === 'nuzzle') {
    rot = 0.18 * Math.sin(t * 9);
    bounceY = -2;
  } else if (act === 'nap') {
    scaleY = scale * 0.78;
    bounceY = 6;
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 14 * scale, 18 * scale, 6 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  drawAura(ctx, skin.aura, 0, bounceY - 4, 22 * scale, t);

  ctx.translate(0, bounceY);
  ctx.rotate(rot);
  ctx.scale(scaleX, scaleY);

  if (act !== 'nap') {
    ctx.fillStyle = skin.beak || '#ff9f43';
    const step = Math.sin(waddle) * 3;
    ctx.beginPath();
    ctx.ellipse(-6 + step, 13, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(6 - step, 13, 6, 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = skin.body || '#FFFDF7';
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-2, 2, 18, 13, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (['spots', 'boba', 'floral'].includes(skin.pattern)) {
    ctx.fillStyle = skin.accent;
    [
      [-8, 2],
      [-1, 6],
      [6, 1],
      [-5, -3],
    ].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (skin.pattern === 'stripes') {
    ctx.strokeStyle = skin.accent;
    ctx.lineWidth = 2.5;
    [-8, -2, 4].forEach((sx) => {
      ctx.beginPath();
      ctx.moveTo(sx, -8);
      ctx.lineTo(sx - 2, 11);
      ctx.stroke();
    });
  } else if (skin.pattern === 'galaxy' || skin.pattern === 'sparkle') {
    ctx.fillStyle = '#fde047';
    [
      [-9, 0],
      [-2, 6],
      [5, -1],
    ].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.arc(px, py, 1.6, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (skin.pattern === 'gold_trim') {
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-2, 2, 16, 11, -0.05, 0, Math.PI * 2);
    ctx.stroke();
  } else if (skin.pattern === 'cyber_grid') {
    ctx.strokeStyle = skin.accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14, 2);
    ctx.lineTo(10, 2);
    ctx.moveTo(-4, -8);
    ctx.lineTo(-4, 12);
    ctx.stroke();
  } else if (skin.pattern === 'panda') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(-6, 4, 8, 9, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(-4, 1);
  ctx.rotate(-0.2 - wingLift);
  ctx.fillStyle = skin.accent || '#ffe6b3';
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.ellipse(-2, 2, 10, 6, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = skin.body || '#FFFDF7';
  ctx.beginPath();
  ctx.moveTo(-18, 0);
  ctx.lineTo(-24, -6);
  ctx.lineTo(-15, -5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(9, -11, 13.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = expr === 'shy' ? 'rgba(244,63,94,0.55)' : 'rgba(251,113,133,0.36)';
  ctx.beginPath();
  ctx.ellipse(13, -7, 4.2, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = skin.beak || '#ff9f43';
  if (expr === 'quack') {
    ctx.beginPath();
    ctx.ellipse(23, -11, 6.2, 3.2, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(23, -6, 6.0, 2.8, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(21, -8.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(22.5, -9, 6.2, 3.6, 0.05, 0, Math.PI * 2);
    ctx.fill();
  }

  const ex = 14;
  const ey = -13;
  if (expr === 'happy') {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ex, ey + 1, 3.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else if (expr === 'love') {
    ctx.fillStyle = '#f43f5e';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('❤', ex - 4, ey + 4);
  } else if (expr === 'starry') {
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('★', ex - 4, ey + 4);
  } else if (expr === 'sleepy') {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ex - 3.5, ey);
    ctx.lineTo(ex + 3.5, ey);
    ctx.stroke();
  } else if (expr === 'surprised') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex + 1, ey - 1, 1.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'cool') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(ex - 6, ey - 3.5, 11, 6, 2);
    ctx.fill();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(ex - 4, ey - 2, 3, 1.5);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(ex, ey, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex + 0.8, ey - 0.9, 1, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHat(ctx, skin.hat, 8, -22, 13, skin.accent);
  ctx.restore();

  if (expr === 'sleepy' || act === 'nap') {
    ctx.save();
    ctx.fillStyle = '#6366f1';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('Zzz', x + 16 * scale, y - 24 * scale - Math.sin(t * 3) * 4);
    ctx.restore();
  } else if (expr === 'quack') {
    ctx.save();
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + dir * 28 * scale, y - 10 * scale, 6 + ((t * 20) % 8), -0.5, 0.5);
    ctx.stroke();
    ctx.restore();
  } else if (expr === 'surprised') {
    ctx.save();
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('!', x + 14 * scale, y - 28 * scale);
    ctx.restore();
  }

  if (bubble) {
    drawSpeechBubble(ctx, x, y - 38 * scale, bubble, '#fffbeb', '#b45309');
  }
}

export function drawHumanAvatar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  skin: V2AvatarSkin,
  opts: HumanDrawOptions = {}
): void {
  const scale = opts.scale ?? 1;
  const walkPhase = opts.walkPhase ?? 0;
  const expr = opts.expr ?? 'happy';
  const act = opts.act ?? 'idle';
  const name = opts.name ?? '';
  const bubble = opts.bubble ?? '';
  const t = opts.timeSec ?? performance.now() / 1000;

  ctx.save();
  ctx.translate(x, y);

  let bounceY = Math.abs(Math.sin(walkPhase)) * -3.5;
  let bodyRot = 0;
  let leftArmAng = Math.sin(walkPhase) * 0.45;
  let rightArmAng = -Math.sin(walkPhase) * 0.45;
  let legSwing = Math.sin(walkPhase) * 4;
  let sitOffset = 0;

  if (act === 'jump') {
    bounceY = -Math.abs(Math.sin(t * 8.5)) * 28;
    leftArmAng = -2.4;
    rightArmAng = 2.4;
  } else if (act === 'wave') {
    rightArmAng = -2.3 + Math.sin(t * 14) * 0.55;
  } else if (act === 'dance') {
    bodyRot = Math.sin(t * 9) * 0.14;
    bounceY = -Math.abs(Math.sin(t * 9)) * 8;
    leftArmAng = -1.6 + Math.sin(t * 9) * 0.8;
    rightArmAng = 1.6 + Math.sin(t * 9) * 0.8;
  } else if (act === 'pet') {
    bodyRot = 0.18;
    rightArmAng = -0.8 + Math.sin(t * 12) * 0.35;
  } else if (act === 'sit') {
    sitOffset = 7;
    legSwing = 0;
  } else if (act === 'sleep') {
    bodyRot = 0.25;
    sitOffset = 9;
  }

  ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 24 * scale, 18 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  drawAura(ctx, skin.aura, 0, bounceY - 6, 28 * scale, t);

  ctx.translate(0, bounceY + sitOffset);
  ctx.rotate(bodyRot);
  ctx.scale(scale, scale);

  ctx.fillStyle = skin.hair || '#4A3222';
  if (skin.hairStyle === 'long' || skin.hairStyle === 'wavy') {
    ctx.beginPath();
    ctx.roundRect(-18, -28, 36, 36, 12);
    ctx.fill();
  } else if (skin.hairStyle === 'twin_tails') {
    ctx.beginPath();
    ctx.ellipse(-20, -10, 6, 15, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(20, -10, 6, 15, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.hairStyle === 'bun') {
    ctx.beginPath();
    ctx.arc(0, -34, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (skin.hairStyle === 'twin_bun') {
    ctx.beginPath();
    ctx.arc(-14, -30, 7, 0, Math.PI * 2);
    ctx.arc(14, -30, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = skin.bottom || '#475569';
  if (act === 'sit' || act === 'sleep') {
    ctx.beginPath();
    ctx.roundRect(-12, 10, 10, 9, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(2, 10, 10, 9, 4);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(-9, 10 + legSwing * 0.4, 7, 13, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(2, 10 - legSwing * 0.4, 7, 13, 3);
    ctx.fill();
  }

  ctx.fillStyle = skin.top || '#FDE68A';
  ctx.strokeStyle = 'rgba(30,41,59,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-13, -7, 26, 20, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = skin.bottom || '#334155';
  ctx.beginPath();
  ctx.moveTo(-6, -7);
  ctx.lineTo(0, -1);
  ctx.lineTo(6, -7);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(-13, -3);
  ctx.rotate(leftArmAng);
  ctx.fillStyle = skin.top || '#FDE68A';
  ctx.beginPath();
  ctx.roundRect(-4, 0, 6, 13, 3);
  ctx.fill();
  ctx.fillStyle = skin.skin || '#FFE4C8';
  ctx.beginPath();
  ctx.arc(-1, 13, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(13, -3);
  ctx.rotate(rightArmAng);
  ctx.fillStyle = skin.top || '#FDE68A';
  ctx.beginPath();
  ctx.roundRect(-2, 0, 6, 13, 3);
  ctx.fill();
  ctx.fillStyle = skin.skin || '#FFE4C8';
  ctx.beginPath();
  ctx.arc(1, 13, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = skin.skin || '#FFE4C8';
  ctx.beginPath();
  ctx.arc(0, -19, 15.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = skin.hair || '#4A3222';
  ctx.beginPath();
  ctx.arc(0, -21, 16, Math.PI * 0.96, Math.PI * 2.04);
  ctx.lineTo(15, -18);
  ctx.quadraticCurveTo(6, -24, 0, -18);
  ctx.quadraticCurveTo(-6, -24, -15, -18);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = expr === 'shy' ? 'rgba(244,63,94,0.52)' : 'rgba(251,113,133,0.34)';
  ctx.beginPath();
  ctx.ellipse(-8.5, -14.5, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(8.5, -14.5, 3.5, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  const ey = -18;
  ctx.strokeStyle = '#1e293b';
  ctx.fillStyle = '#1e293b';
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  if (expr === 'happy') {
    [-5.5, 5.5].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, ey + 1, 2.8, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(0, -13.5, 3.2, 0.15, Math.PI - 0.15);
    ctx.stroke();
  } else if (expr === 'wink') {
    ctx.beginPath();
    ctx.arc(-5.5, ey, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(5.5, ey + 1, 2.8, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -13.5, 3.4, 0.1, Math.PI - 0.1);
    ctx.stroke();
  } else if (expr === 'love') {
    ctx.fillStyle = '#f43f5e';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('❤', -9.5, ey + 3);
    ctx.fillText('❤', 1.5, ey + 3);
    ctx.strokeStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(0, -13.5, 3.2, 0.1, Math.PI - 0.1);
    ctx.stroke();
  } else if (expr === 'starry') {
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('★', -10, ey + 3.5);
    ctx.fillText('★', 1, ey + 3.5);
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(0, -12.8, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'shy') {
    [-5.5, 5.5].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, ey, 2.1, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.beginPath();
    ctx.moveTo(-3, -12.5);
    ctx.quadraticCurveTo(0, -14, 3, -12.5);
    ctx.stroke();
  } else if (expr === 'sleepy') {
    [-5.5, 5.5].forEach((ex) => {
      ctx.beginPath();
      ctx.moveTo(ex - 3, ey);
      ctx.lineTo(ex + 3, ey);
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.ellipse(0, -12.5, 2.2, 2.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (expr === 'surprised') {
    [-5.5, 5.5].forEach((ex) => {
      ctx.beginPath();
      ctx.arc(ex, ey, 3.1, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.arc(0, -12.5, 2.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (expr === 'cool') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-11, ey - 3.5, 9.5, 6, 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(1.5, ey - 3.5, 9.5, 6, 2);
    ctx.fill();
    ctx.fillRect(-2, ey - 1.5, 4, 1.5);
    ctx.strokeStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-3, -12.5);
    ctx.quadraticCurveTo(1, -11.5, 4, -13.5);
    ctx.stroke();
  }

  drawHat(ctx, skin.hat, 0, -32, 15, skin.top);
  const waist = opts.waistId && WAIST_BY_ID.get(opts.waistId);
  if(waist)drawWaist(ctx,waist,11,7,13,-0.22+0.14*Math.sin(walkPhase));
  ctx.restore();

  if (expr === 'sleepy' || act === 'sleep') {
    ctx.save();
    ctx.fillStyle = '#6366f1';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('Zzz', x + 16 * scale, y - 34 * scale - Math.sin(t * 3) * 4);
    ctx.restore();
  }
  if (name) {
    ctx.save();
    ctx.font = 'bold 12px "PingFang SC", "Microsoft YaHei", sans-serif';
    const nw = ctx.measureText(name).width + 14;
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.roundRect(x - nw / 2, y + 26 * scale, nw, 19, 9);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'center';
    ctx.fillText(name, x, y + 39.5 * scale);
    ctx.restore();
  }
  if (bubble) {
    drawSpeechBubble(ctx, x, y - 54 * scale, bubble, '#ffffff', '#334155');
  }
}

export function drawFurnitureItem(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  flip = false,
  scale = 1,
  t = 0,
  flags: HomeVisualFlags = { fireOn: true, lampOn: true, starsOn: false }
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((flip ? -1 : 1) * scale, scale);
  const hw = w / 2;
  const hh = h / 2;
  const meta = FURNITURE_V2_MAP[id];

  if (meta?.layer !== 'wall' && meta?.layer !== 'floor') {
    ctx.fillStyle = 'rgba(78, 52, 46, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, hh - 4, hw * 0.88, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (id === 'sofa_cloud') {
    ctx.fillStyle = '#FFF8EE';
    ctx.strokeStyle = '#D9B89C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh + 8, w, h - 18, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FDE8D0';
    ctx.beginPath();
    ctx.roundRect(-hw + 14, -4, w - 28, hh - 4, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FDA4AF';
    ctx.beginPath();
    ctx.roundRect(-hw + 22, -16, 30, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.roundRect(hw - 52, -16, 30, 22, 8);
    ctx.fill();
  } else if (id === 'fireplace') {
    ctx.fillStyle = '#E7D3BE';
    ctx.strokeStyle = '#B08968';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9C6644';
    ctx.fillRect(-hw - 6, -hh - 4, w + 12, 16);
    ctx.fillStyle = '#2B211E';
    ctx.beginPath();
    ctx.roundRect(-hw + 22, -6, w - 44, hh + 2, [22, 22, 4, 4]);
    ctx.fill();
    if (flags.fireOn) {
      const flick = Math.sin(t * 14) * 4;
      const g = ctx.createRadialGradient(0, 22, 4, 0, 22, 65);
      g.addColorStop(0, 'rgba(251,146,60,0.45)');
      g.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 22, 65, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(-18, 42);
      ctx.quadraticCurveTo(0, -6 + flick, 18, 42);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.moveTo(-10, 42);
      ctx.quadraticCurveTo(0, 12 - flick, 10, 42);
      ctx.fill();
    }
  } else if (id === 'coffee_table') {
    ctx.fillStyle = '#D4A373';
    ctx.strokeStyle = '#9C6644';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh + 6, w, h - 20, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9C6644';
    ctx.fillRect(-hw + 14, hh - 14, 8, 12);
    ctx.fillRect(hw - 22, hh - 14, 8, 12);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-16, -6, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FB7185';
    ctx.beginPath();
    ctx.roundRect(10, -12, 20, 12, 4);
    ctx.fill();
  } else if (id === 'knit_rug') {
    ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, hw, hh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 0, hw * 0.72, hh * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (id === 'floor_lamp') {
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-3, -18, 6, hh + 14);
    ctx.beginPath();
    ctx.ellipse(0, hh - 4, 18, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    if (flags.lampOn) {
      const g = ctx.createRadialGradient(0, -24, 5, 0, -10, 80);
      g.addColorStop(0, 'rgba(254,240,138,0.52)');
      g.addColorStop(1, 'rgba(254,240,138,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -10, 80, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = flags.lampOn ? '#FEF08A' : '#E2E8F0';
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-16, -hh + 8);
    ctx.lineTo(16, -hh + 8);
    ctx.lineTo(24, -14);
    ctx.lineTo(-24, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (id === 'princess_bed') {
    ctx.fillStyle = '#D4A373';
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 14);
    ctx.fill();
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.roundRect(-hw + 8, -hh + 14, w - 16, h - 22, 10);
    ctx.fill();
    ctx.fillStyle = '#FECDD3';
    ctx.beginPath();
    ctx.roundRect(-hw + 8, -2, w - 16, hh - 6, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FDA4AF';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-hw + 18, -hh + 20, 56, 28, 10);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(10, -hh + 20, 56, 28, 10);
    ctx.fill();
    ctx.stroke();
  } else if (id === 'nightstand') {
    ctx.fillStyle = '#D4A373';
    ctx.strokeStyle = '#9C6644';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh + 14, w, h - 18, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = flags.lampOn ? '#FEF08A' : '#CBD5E1';
    ctx.beginPath();
    ctx.arc(0, -hh + 8, 12, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'duck_nest') {
    ctx.fillStyle = '#FDBA74';
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 4, hw, hh * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF7ED';
    ctx.beginPath();
    ctx.ellipse(0, 4, hw * 0.74, hh * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'duck_pool') {
    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 4, hw, hh * 0.74, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.ellipse(0, 4, hw * 0.82, hh * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 4, 18 + Math.sin(t * 3) * 6, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === 'duck_bowl') {
    ctx.fillStyle = '#FB7185';
    ctx.strokeStyle = '#BE123C';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-hw, -4, w, 24, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.ellipse(0, -4, hw * 0.72, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'duck_toy') {
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = '#CA8A04';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hw + 10, hh - 8);
    ctx.lineTo(-hw + 24, -hh + 12);
    ctx.lineTo(hw - 10, hh - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-hw + 12, -hh + 12, 22, 16);
  } else if (id === 'study_desk') {
    ctx.fillStyle = '#C89B6E';
    ctx.strokeStyle = '#8C5E3C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh + 16, w, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-hw + 8, -hh + 34, 12, hh + 6);
    ctx.fillRect(hw - 20, -hh + 34, 12, hh + 6);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-16, -hh - 4, 34, 20);
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(-13, -hh - 1, 28, 14);
  } else if (id === 'bookshelf') {
    ctx.fillStyle = '#B08968';
    ctx.strokeStyle = '#7F5539';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 8);
    ctx.fill();
    ctx.stroke();
    const bcols = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7'];
    for (let row = 0; row < 3; row += 1) {
      const ry = -hh + 16 + row * 42;
      ctx.fillStyle = '#6B4226';
      ctx.fillRect(-hw + 8, ry + 24, w - 16, 6);
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = bcols[(row * 3 + i) % bcols.length];
        ctx.fillRect(-hw + 12 + i * 14, ry + 2, 11, 22);
      }
    }
  } else if (id === 'piano') {
    ctx.fillStyle = '#FFFBEB';
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h - 10, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-hw + 10, 0, w - 20, 18);
    ctx.fillStyle = '#1E293B';
    for (let i = 0; i < 8; i += 1) {
      ctx.fillRect(-hw + 16 + i * 13, 0, 6, 10);
    }
  } else if (id === 'mini_arcade') {
    ctx.fillStyle = '#6366F1';
    ctx.strokeStyle = '#312E81';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-hw + 10, -hh + 18, w - 20, 38);
    ctx.fillStyle = '#4ADE80';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('DUCK!', -16, -hh + 40);
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(-10, 14, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(10, 14, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'vinyl_player') {
    ctx.fillStyle = '#9C6644';
    ctx.strokeStyle = '#6B4226';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh + 18, w, h - 22, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(0, -10, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(0, -10, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'mirror' || id === 'wardrobe') {
    ctx.fillStyle = '#E6CCB2';
    ctx.strokeStyle = '#9C6644';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-hw, -hh, w, h, id === 'mirror' ? 28 : 8);
    ctx.fill();
    ctx.stroke();
    if (id === 'mirror') {
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.roundRect(-hw + 8, -hh + 8, w - 16, h - 16, 22);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -hh + 6);
      ctx.lineTo(0, hh - 6);
      ctx.stroke();
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(-6, 0, 3, 0, Math.PI * 2);
      ctx.arc(6, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (id === 'star_projector') {
    ctx.fillStyle = '#4F46E5';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = flags.starsOn ? '#FDE047' : '#CBD5E1';
    ctx.beginPath();
    ctx.arc(0, -4, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === 'fiddle_plant' || id === 'monstera') {
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.roundRect(-16, hh - 34, 32, 30, 6);
    ctx.fill();
    ctx.fillStyle = id === 'monstera' ? '#15803D' : '#22C55E';
    [
      [-14, -18],
      [14, -22],
      [0, -36],
      [-18, 2],
      [18, 0],
    ].forEach(([lx, ly]) => {
      ctx.beginPath();
      ctx.ellipse(lx, ly, 15, 10, lx * 0.04, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (id === 'photo_wall') {
    (
      [
        [-36, -6, '#FEF3C7'],
        [0, 4, '#FFE4E6'],
        [36, -6, '#E0F2FE'],
      ] as Array<[number, number, string]>
    ).forEach(([px, py, col]) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#B08968';
      ctx.lineWidth = 2;
      ctx.fillRect(px - 16, py - 18, 32, 36);
      ctx.strokeRect(px - 16, py - 18, 32, 36);
      ctx.fillStyle = col;
      ctx.fillRect(px - 12, py - 14, 24, 24);
    });
  } else if (id === 'cat_clock') {
    ctx.fillStyle = '#FFFBEB';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -13);
    ctx.moveTo(0, 0);
    ctx.lineTo(10, 4);
    ctx.stroke();
  } else if (id === 'fairy_lights') {
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-hw, -10);
    ctx.quadraticCurveTo(0, 18, hw, -10);
    ctx.stroke();
    for (let i = 0; i <= 8; i += 1) {
      const u = i / 8;
      ctx.fillStyle = flags.lampOn ? (i % 2 === 0 ? '#FEF08A' : '#FDA4AF') : '#CBD5E1';
      ctx.beginPath();
      ctx.arc(-hw + u * w, -10 + Math.sin(u * Math.PI) * 14, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawSelectionBox(
  ctx: CanvasRenderingContext2D,
  p: HomePlacement,
  meta: V2FurnitureItem
): void {
  ctx.save();
  ctx.strokeStyle = '#4F46E5';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 4]);
  const bw = meta.w * p.scale + 12;
  const bh = meta.h * p.scale + 12;
  ctx.strokeRect(p.x - bw / 2, p.y - bh / 2, bw, bh);
  ctx.setLineDash([]);
  ctx.restore();
}

export interface HomeSceneRenderParams {
  focus?: {x:number;y:number};
  ctx: CanvasRenderingContext2D;
  viewW: number;
  viewH: number;
  t: number;
  home: HomeState;
  decorateMode: boolean;
  selectedFurnUid: string | null;
  player: {
    x: number;
    y: number;
    walkPhase: number;
    expr: string;
    act: string;
    bubble: string;
    name: string;
    skin: V2AvatarSkin;
    waistId?:string|null;
  };
  duck: {
    x: number;
    y: number;
    waddle: number;
    dir: number;
    expr: string;
    act: string;
    bubble: string;
    skin: V2DuckSkin;
  };
  particles: FloatingParticle[];
}

export interface HomeTransform {
  scale: number;
  offX: number;
  offY: number;
}

export function computeHomeTransform(
  viewW: number,
  viewH: number,
  decorateMode: boolean
): HomeTransform {
  const drawerReserve = decorateMode && viewW >= 720 ? 324 : 20;
  const availW = Math.max(320, viewW - drawerReserve);
  const availH = Math.max(240, viewH - 116);
  const scale = Math.min(availW / HOME_WIDTH, availH / HOME_HEIGHT, 1.15);
  const offX = (availW - HOME_WIDTH * scale) / 2 + 10;
  const offY = Math.max(12, (viewH - HOME_HEIGHT * scale) / 2 - 14);
  return { scale, offX, offY };
}

export function drawHomeSceneCanvas(params: HomeSceneRenderParams): HomeTransform {
  const { ctx, viewW, viewH, t, home, decorateMode, selectedFurnUid, player, duck, particles } =
    params;
  const tf = computeHomeTransform(viewW, viewH, decorateMode);
  if(params.focus){
    const factor=Math.min(viewH/168,viewW/216,4.2);
    tf.scale=factor;
    tf.offX=viewW*.5-params.focus.x*factor;
    tf.offY=viewH*.51-params.focus.y*factor;
  }
  const flags: HomeVisualFlags = {
    fireOn: home.fireOn,
    lampOn: home.lampOn,
    starsOn: home.starsOn,
  };

  ctx.fillStyle =
    home.lighting === 'night' ? '#0f172a' : home.lighting === 'sunset' ? '#432818' : '#3b2f2f';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.save();
  ctx.translate(tf.offX, tf.offY);
  ctx.scale(tf.scale, tf.scale);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0, 0, HOME_WIDTH, HOME_HEIGHT, 26);
  ctx.clip();

  const wallColors: Record<string, string> = {
    cream: '#FFF7E8',
    mint: '#E6F7F0',
    sakura: '#FFEBF1',
    wood: '#F0DEC8',
  };
  ctx.fillStyle = wallColors[home.wall] || '#FFF7E8';
  ctx.fillRect(0, 0, HOME_WIDTH, 330);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  for (let wx = 0; wx < HOME_WIDTH; wx += 48) {
    ctx.fillRect(wx, 0, 22, 330);
  }
  ctx.fillStyle = 'rgba(214,180,140,0.22)';
  ctx.fillRect(0, 240, HOME_WIDTH, 90);
  ctx.fillStyle = '#D4A373';
  ctx.fillRect(0, 322, HOME_WIDTH, 12);

  const wx = 410;
  const wy = 58;
  const ww = 280;
  const wh = 175;
  const skyGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
  if (home.lighting === 'day') {
    skyGrad.addColorStop(0, '#7DD3FC');
    skyGrad.addColorStop(1, '#E0F2FE');
  } else if (home.lighting === 'sunset') {
    skyGrad.addColorStop(0, '#FB7185');
    skyGrad.addColorStop(0.55, '#FDBA74');
    skyGrad.addColorStop(1, '#FEF08A');
  } else {
    skyGrad.addColorStop(0, '#0F172A');
    skyGrad.addColorStop(1, '#312E81');
  }
  ctx.fillStyle = skyGrad;
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, [28, 28, 8, 8]);
  ctx.fill();

  if (home.lighting === 'night') {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(wx + 220, wy + 46, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    for (let i = 0; i < 14; i += 1) {
      ctx.globalAlpha = 0.5 + Math.sin(t * 3 + i) * 0.4;
      ctx.beginPath();
      ctx.arc(wx + 24 + ((i * 57) % 230), wy + 22 + ((i * 31) % 110), 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    const cx = wx + ((t * 14) % (ww + 60)) - 30;
    ctx.beginPath();
    ctx.arc(cx, wy + 58, 18, 0, Math.PI * 2);
    ctx.arc(cx + 18, wy + 52, 22, 0, Math.PI * 2);
    ctx.arc(cx + 38, wy + 58, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(wx, wy, ww, wh, [28, 28, 8, 8]);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(wx + ww / 2, wy);
  ctx.lineTo(wx + ww / 2, wy + wh);
  ctx.moveTo(wx, wy + wh / 2);
  ctx.lineTo(wx + ww, wy + wh / 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,241,242,0.85)';
  ctx.beginPath();
  ctx.roundRect(wx - 22, wy - 6, 36, wh + 18, 10);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(wx + ww - 14, wy - 6, 36, wh + 18, 10);
  ctx.fill();

  const fl = home.floor;
  if (fl === 'honey') {
    ctx.fillStyle = '#E5B887';
    ctx.fillRect(0, 334, HOME_WIDTH, HOME_HEIGHT - 334);
    ctx.strokeStyle = 'rgba(146,94,46,0.18)';
    ctx.lineWidth = 2;
    for (let fy = 365; fy < HOME_HEIGHT; fy += 34) {
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.lineTo(HOME_WIDTH, fy);
      ctx.stroke();
    }
  } else if (fl === 'checker') {
    for (let fy = 334; fy < HOME_HEIGHT; fy += 48) {
      for (let fx = 0; fx < HOME_WIDTH; fx += 48) {
        ctx.fillStyle = (Math.floor(fx / 48) + Math.floor(fy / 48)) % 2 === 0 ? '#FFFDF9' : '#E2E8F0';
        ctx.fillRect(fx, fy, 48, 48);
      }
    }
  } else if (fl === 'carpet') {
    ctx.fillStyle = '#FDE8E8';
    ctx.fillRect(0, 334, HOME_WIDTH, HOME_HEIGHT - 334);
  } else {
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(0, 334, HOME_WIDTH, HOME_HEIGHT - 334);
    ctx.strokeStyle = 'rgba(56,189,248,0.25)';
    ctx.lineWidth = 1.5;
    for (let fy = 334; fy < HOME_HEIGHT; fy += 44) {
      ctx.beginPath();
      ctx.moveTo(0, fy);
      ctx.lineTo(HOME_WIDTH, fy);
      ctx.stroke();
    }
    for (let fx = 0; fx < HOME_WIDTH; fx += 44) {
      ctx.beginPath();
      ctx.moveTo(fx, 334);
      ctx.lineTo(fx, HOME_HEIGHT);
      ctx.stroke();
    }
  }

  if (decorateMode) {
    ctx.strokeStyle = 'rgba(99,102,241,0.16)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < HOME_WIDTH; gx += 40) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, HOME_HEIGHT);
      ctx.stroke();
    }
    for (let gy = 0; gy < HOME_HEIGHT; gy += 40) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(HOME_WIDTH, gy);
      ctx.stroke();
    }
  }

  for (const p of home.placements) {
    const meta = FURNITURE_V2_MAP[p.id];
    if (!meta || (meta.layer !== 'wall' && meta.layer !== 'floor')) continue;
    drawFurnitureItem(ctx, p.id, p.x, p.y, meta.w, meta.h, p.flip, p.scale, t, flags);
    if (decorateMode && selectedFurnUid === p.uid) {
      drawSelectionBox(ctx, p, meta);
    }
  }

  const renderables: Array<{ y: number; fn: () => void }> = [];
  for (const p of home.placements) {
    const meta = FURNITURE_V2_MAP[p.id];
    if (!meta || meta.layer === 'wall' || meta.layer === 'floor') continue;
    renderables.push({
      y: p.y + (meta.h * p.scale) / 2,
      fn: () => {
        drawFurnitureItem(ctx, p.id, p.x, p.y, meta.w, meta.h, p.flip, p.scale, t, flags);
        if (decorateMode && selectedFurnUid === p.uid) {
          drawSelectionBox(ctx, p, meta);
        }
      },
    });
  }

  renderables.push({
    y: player.y + 22,
    fn: () =>
      drawHumanAvatar(ctx, player.x, player.y, player.skin, {
        scale: 1.15,
        waistId: player.waistId,
        walkPhase: player.walkPhase,
        expr: player.expr,
        act: player.act,
        name: player.name,
        bubble: player.bubble,
        timeSec: t,
      }),
  });
  renderables.push({
    y: duck.y + 14,
    fn: () =>
      drawCallDuck(ctx, duck.x, duck.y, duck.skin, {
        scale: 1.12,
        waddle: duck.waddle,
        dir: duck.dir,
        expr: duck.expr,
        act: duck.act,
        bubble: duck.bubble,
        timeSec: t,
      }),
  });
  renderables.sort((a, b) => a.y - b.y);
  for (const r of renderables) {
    r.fn();
  }

  if (home.lighting === 'day') {
    ctx.fillStyle = 'rgba(255,251,220,0.14)';
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    ctx.lineTo(wx + ww, wy + wh);
    ctx.lineTo(wx + ww + 90, 560);
    ctx.lineTo(wx - 70, 560);
    ctx.closePath();
    ctx.fill();
  } else if (home.lighting === 'sunset') {
    ctx.fillStyle = 'rgba(251,146,60,0.14)';
    ctx.fillRect(0, 0, HOME_WIDTH, HOME_HEIGHT);
  } else {
    ctx.fillStyle = 'rgba(15,23,42,0.34)';
    ctx.fillRect(0, 0, HOME_WIDTH, HOME_HEIGHT);
  }

  if (home.starsOn) {
    for (let i = 0; i < 28; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(253,224,71,0.85)' : 'rgba(192,132,252,0.85)';
      ctx.beginPath();
      ctx.arc((i * 97 + t * 12) % HOME_WIDTH, (i * 53) % 340, 2.5 + Math.sin(t * 4 + i) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const pt of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.font = '18px sans-serif';
    ctx.fillText(pt.icon, pt.x, pt.y);
    ctx.restore();
  }

  ctx.restore();
  ctx.strokeStyle = '#FDE68A';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(0, 0, HOME_WIDTH, HOME_HEIGHT, 26);
  ctx.stroke();
  ctx.restore();

  return tf;
}

export function renderSkinPreviewToCanvas(
  canvas: HTMLCanvasElement,
  pool: SkinPoolType,
  skin: V2DuckSkin | V2AvatarSkin,
  opts?: { expr?: string; act?: string; scale?: number }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (pool === 'duck') {
    drawCallDuck(ctx, w / 2 - 4, h * 0.62, skin as V2DuckSkin, {
      scale: opts?.scale ?? Math.min(w, h) / 72,
      expr: opts?.expr ?? 'happy',
      act: opts?.act ?? 'idle',
      timeSec: 1.2,
    });
  } else {
    drawHumanAvatar(ctx, w / 2, h * 0.62, skin as V2AvatarSkin, {
      scale: opts?.scale ?? Math.min(w, h) / 86,
      expr: opts?.expr ?? 'happy',
      act: opts?.act ?? 'idle',
      timeSec: 1.2,
    });
  }
}

export function renderFurnitureThumbToCanvas(
  canvas: HTMLCanvasElement,
  item: V2FurnitureItem,
  flags: HomeVisualFlags = { fireOn: true, lampOn: true, starsOn: true }
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const s = Math.min((w - 8) / Math.max(1, item.w), (h - 8) / Math.max(1, item.h), 0.44);
  drawFurnitureItem(ctx, item.id, w / 2, h / 2, item.w, item.h, false, s, 0.8, flags);
}

export function createV2SpriteCanvas(
  pool: SkinPoolType,
  skin: V2DuckSkin | V2AvatarSkin,
  expr = 'happy',
  act = 'idle'
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  if (pool === 'duck') {
    drawCallDuck(ctx, 88, 128, skin as V2DuckSkin, {
      scale: 2.35,
      expr,
      act,
      timeSec: 0.9,
    });
  } else {
    drawHumanAvatar(ctx, 96, 122, skin as V2AvatarSkin, {
      scale: 2.25,
      expr,
      act,
      timeSec: 0.9,
    });
  }
  return canvas;
}

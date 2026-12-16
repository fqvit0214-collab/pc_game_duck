import * as THREE from 'three';
import { batchRig } from './batchRig';
import { resolveDuckVisualSkin } from '../../../constants/catalogV2';
import type { V2DuckSkin } from '../../../types/game';

export interface ProceduralDuckRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  tailPivot: THREE.Group;
  footLeftPivot: THREE.Group;
  footRightPivot: THREE.Group;
  auraRing: THREE.Mesh | null;
  haloRing: THREE.Mesh;
  duckId: string;
  baseGlbId: string;
  isStandee: false;
  facingSign: number;
  animController: null;
  blinkTargets: THREE.Object3D[];
}

const CLASSIC_DUCK_STYLES: Record<string, Partial<Pick<V2DuckSkin, 'body' | 'accent' | 'beak' | 'hat' | 'pattern' | 'aura'>>> = {
  duck_01_snow: { body: '#FFFDF9', accent: '#F7C948', beak: '#F5A442', hat: 'scarf', pattern: 'solid', aura: 'none' },
  duck_02_butter: { body: '#FBE28A', accent: '#F2B89B', beak: '#F5A442', hat: 'crest', pattern: 'solid', aura: 'none' },
  duck_03_caramel: { body: '#B98258', accent: '#D94B43', beak: '#F09A3E', hat: 'bowtie', pattern: 'caramel', aura: 'none' },
  duck_04_sakura: { body: '#F8C3D2', accent: '#FF9EBB', beak: '#F59B78', hat: 'sakura', pattern: 'solid', aura: 'none' },
  duck_05_sailor: { body: '#F4FAFF', accent: '#4F92D6', beak: '#F5A442', hat: 'sailor', pattern: 'solid', aura: 'none' },
  duck_06_matcha: { body: '#B7DE9E', accent: '#74B453', beak: '#F49D43', hat: 'sprout', pattern: 'solid', aura: 'none' },
  duck_07_panda: { body: '#FFFFFF', accent: '#2C2C32', beak: '#38383E', hat: 'panda', pattern: 'panda', aura: 'none' },
  duck_08_bee: { body: '#F9D54C', accent: '#4A3525', beak: '#F49D43', hat: 'bee', pattern: 'stripes', aura: 'none' },
  duck_09_starry: { body: '#B39CE8', accent: '#FFF2A6', beak: '#F4A048', hat: 'none', pattern: 'sparkle', aura: 'none' },
  duck_10_crown: { body: '#FFF7E4', accent: '#F4C143', beak: '#F5A442', hat: 'crown', pattern: 'solid', aura: 'none' },
};

const SHADOW_TEXTURE_CACHE: { texture: THREE.CanvasTexture | null } = { texture: null };
const PATTERN_TEXTURE_CACHE = new Map<string, THREE.CanvasTexture>();

function getGroundShadowTexture(): THREE.CanvasTexture {
  if (SHADOW_TEXTURE_CACHE.texture) return SHADOW_TEXTURE_CACHE.texture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 58);
    gradient.addColorStop(0, 'rgba(44, 35, 25, 0.30)');
    gradient.addColorStop(0.58, 'rgba(44, 35, 25, 0.13)');
    gradient.addColorStop(1, 'rgba(44, 35, 25, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData = { sharedCache: true };
  texture.needsUpdate = true;
  SHADOW_TEXTURE_CACHE.texture = texture;
  return texture;
}

function mixHex(hexA: string, hexB: string, ratio: number): string {
  const color = new THREE.Color(hexA).lerp(new THREE.Color(hexB), ratio);
  return `#${color.getHexString()}`;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, alpha = 0.92): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.3;
    const angle = (i * Math.PI) / 4;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFivePointStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, alpha = 0.92): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.44;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(angle) * rad;
    const py = cy + Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTinyFlower(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, petalColor: string, centerColor: string): void {
  ctx.save();
  ctx.fillStyle = petalColor;
  for (let i = 0; i < 5; i += 1) {
    const angle = (i * Math.PI * 2) / 5 - Math.PI / 2;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * r * 0.56, cy + Math.sin(angle) * r * 0.56, r * 0.44, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = centerColor;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function getCachedCanvasTexture(key: string, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const cached = PATTERN_TEXTURE_CACHE.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.userData = { sharedCache: true };
  texture.needsUpdate = true;
  PATTERN_TEXTURE_CACHE.set(key, texture);
  return texture;
}

function getBodyPatternTexture(pattern: string, bodyColor: string, accentColor: string, isCaramelClassic: boolean): THREE.CanvasTexture {
  const pat = isCaramelClassic ? 'caramel' : pattern.toLowerCase();
  const key = `body:${pat}:${bodyColor}:${accentColor}`;
  return getCachedCanvasTexture(key, (ctx, w, h) => {
    ctx.fillStyle = bodyColor;
    ctx.fillRect(0, 0, w, h);

    if (pat === 'caramel') {
      // Soft cream-latte chest & belly bib centered at u=0.25 (+Z front)
      const cx = w * 0.25;
      ctx.fillStyle = '#F6E2C8';
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.56, w * 0.145, h * 0.29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, h * 0.36, w * 0.115, h * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle lighter cream underside
      const bellyGrad = ctx.createLinearGradient(0, h * 0.65, 0, h);
      bellyGrad.addColorStop(0, 'rgba(246, 226, 200, 0)');
      bellyGrad.addColorStop(1, 'rgba(246, 226, 200, 0.72)');
      ctx.fillStyle = bellyGrad;
      ctx.fillRect(0, h * 0.65, w, h * 0.35);
      return;
    }

    if (pat === 'panda') {
      // Clean black shoulder & upper-back saddle wrapping around upper torso, crisp white belly in front
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, 0, w, h * 0.36);
      // Dip slightly across the back (u=0.75) and sides, sweep higher over front chest (u=0.25)
      ctx.beginPath();
      ctx.moveTo(0, h * 0.42);
      ctx.quadraticCurveTo(w * 0.12, h * 0.36, w * 0.25, h * 0.32);
      ctx.quadraticCurveTo(w * 0.38, h * 0.36, w * 0.5, h * 0.42);
      ctx.quadraticCurveTo(w * 0.65, h * 0.49, w * 0.75, h * 0.48);
      ctx.quadraticCurveTo(w * 0.85, h * 0.49, w, h * 0.42);
      ctx.lineTo(w, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      return;
    }

    if (pat === 'stripes') {
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, h * 0.37, w, h * 0.125);
      ctx.fillRect(0, h * 0.58, w, h * 0.13);
      return;
    }

    if (pat === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, bodyColor);
      grad.addColorStop(0.55, mixHex(bodyColor, accentColor, 0.28));
      grad.addColorStop(1, mixHex(bodyColor, accentColor, 0.62));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    if (pat === 'boba') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, bodyColor);
      grad.addColorStop(0.62, mixHex(bodyColor, accentColor, 0.22));
      grad.addColorStop(1, mixHex(bodyColor, accentColor, 0.48));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const pearls: Array<[number, number, number]> = [
        [0.18, 0.68, 9],
        [0.25, 0.74, 10],
        [0.32, 0.69, 9],
        [0.22, 0.81, 8.5],
        [0.29, 0.80, 9],
        [0.12, 0.76, 8],
        [0.38, 0.76, 8.5],
        [0.48, 0.73, 8],
        [0.64, 0.75, 8],
        [0.75, 0.72, 9],
        [0.86, 0.75, 8],
      ];
      for (const [ux, vy, rad] of pearls) {
        ctx.fillStyle = '#3B241C';
        ctx.beginPath();
        ctx.arc(ux * w, vy * h, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath();
        ctx.arc(ux * w - rad * 0.3, vy * h - rad * 0.3, rad * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (pat === 'checker') {
      const cols = 16;
      const rows = 8;
      const cw = w / cols;
      const ch = h / rows;
      const alt = mixHex(bodyColor, accentColor, 0.55);
      for (let r = 2; r < rows - 1; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          if ((r + c) % 2 === 0) {
            ctx.fillStyle = alt;
            ctx.fillRect(c * cw, r * ch, cw + 0.5, ch + 0.5);
          }
        }
      }
      return;
    }

    if (pat === 'cyber_grid') {
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.72;
      for (let i = 1; i < 8; i += 1) {
        const y = (i / 8) * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let i = 0; i < 12; i += 1) {
        const x = (i / 12) * w;
        ctx.beginPath();
        ctx.moveTo(x, h * 0.12);
        ctx.lineTo(x, h * 0.88);
        ctx.stroke();
      }
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = accentColor;
      for (let r = 2; r < 7; r += 2) {
        for (let c = 0; c < 12; c += 2) {
          ctx.beginPath();
          ctx.arc((c / 12) * w, (r / 8) * h, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      return;
    }

    if (pat === 'floral') {
      const blooms: Array<[number, number, number]> = [
        [0.14, 0.44, 11],
        [0.36, 0.46, 11],
        [0.25, 0.64, 10],
        [0.54, 0.42, 12],
        [0.72, 0.36, 12],
        [0.86, 0.50, 11],
        [0.64, 0.58, 10],
        [0.03, 0.56, 10],
        [0.98, 0.56, 10],
      ];
      for (const [ux, vy, r] of blooms) {
        drawTinyFlower(ctx, ux * w, vy * h, r, accentColor, '#FFF3B0');
      }
      return;
    }

    if (pat === 'galaxy') {
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 16, w * 0.5, h * 0.45, w * 0.58);
      grad.addColorStop(0, mixHex(bodyColor, accentColor, 0.45));
      grad.addColorStop(0.55, bodyColor);
      grad.addColorStop(1, mixHex(bodyColor, '#1E1B4B', 0.35));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      const stars: Array<[number, number, number]> = [
        [0.16, 0.35, 8],
        [0.33, 0.42, 7],
        [0.24, 0.60, 9],
        [0.52, 0.38, 8],
        [0.72, 0.34, 10],
        [0.84, 0.52, 8],
        [0.62, 0.60, 7],
      ];
      for (const [ux, vy, r] of stars) drawFourPointStar(ctx, ux * w, vy * h, r, '#FFF7C2', 0.92);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 28; i += 1) {
        const px = ((i * 53 + 17) % 100) * 0.01 * w;
        const py = (0.18 + ((i * 37) % 64) * 0.01) * h;
        ctx.beginPath();
        ctx.arc(px, py, (i % 3) + 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (pat === 'sparkle') {
      const chestGlow = ctx.createRadialGradient(w * 0.25, h * 0.52, 8, w * 0.25, h * 0.52, w * 0.24);
      chestGlow.addColorStop(0, 'rgba(255,255,255,0.28)');
      chestGlow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = chestGlow;
      ctx.fillRect(0, 0, w, h);

      const fourStars: Array<[number, number, number]> = [
        [0.18, 0.42, 10],
        [0.31, 0.56, 9],
        [0.50, 0.42, 10],
        [0.74, 0.36, 9],
        [0.88, 0.48, 8.5],
        [0.06, 0.46, 8.5],
      ];
      for (const [ux, vy, r] of fourStars) drawFourPointStar(ctx, ux * w, vy * h, r, accentColor, 0.98);
      const fiveStars: Array<[number, number, number]> = [
        [0.14, 0.56, 9],
        [0.35, 0.36, 8.5],
        [0.64, 0.52, 9.5],
        [0.80, 0.62, 8.5],
      ];
      for (const [ux, vy, r] of fiveStars) drawFivePointStar(ctx, ux * w, vy * h, r, '#FFF5A8', 0.96);
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      for (let i = 0; i < 22; i += 1) {
        const px = ((i * 47 + 13) % 100) * 0.01 * w;
        const py = (0.20 + ((i * 31) % 60) * 0.01) * h;
        ctx.beginPath();
        ctx.arc(px, py, (i % 2) + 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (pat === 'spots') {
      const spots: Array<[number, number, number]> = [
        [0.14, 0.42, 12],
        [0.36, 0.48, 11],
        [0.25, 0.66, 10],
        [0.52, 0.44, 13],
        [0.72, 0.36, 14],
        [0.86, 0.52, 12],
        [0.62, 0.62, 11],
        [0.02, 0.55, 11],
        [0.98, 0.55, 11],
      ];
      ctx.fillStyle = mixHex(bodyColor, accentColor, 0.72);
      for (const [ux, vy, r] of spots) {
        ctx.beginPath();
        ctx.arc(ux * w, vy * h, r, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (pat === 'gold_trim') {
      // Dainty golden collar trim & hem ribbon painted flush onto body
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, h * 0.16, w, h * 0.045);
      ctx.fillRect(0, h * 0.68, w, h * 0.032);
      ctx.fillStyle = '#FFF6C8';
      for (let i = 0; i < 16; i += 1) {
        ctx.beginPath();
        ctx.arc(((i + 0.5) / 16) * w, h * 0.182, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    // solid: soft warm chest highlight so plump body reads softly
    const chestSoft = ctx.createRadialGradient(w * 0.25, h * 0.54, 10, w * 0.25, h * 0.54, w * 0.24);
    chestSoft.addColorStop(0, 'rgba(255,255,255,0.16)');
    chestSoft.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = chestSoft;
    ctx.fillRect(0, 0, w, h);
  });
}

function getHeadPatternTexture(
  pattern: string,
  bodyColor: string,
  accentColor: string,
  hasPandaHead: boolean,
  isCaramelClassic: boolean,
  blushAlpha: number
): THREE.CanvasTexture {
  const pat = isCaramelClassic ? 'caramel' : hasPandaHead ? 'panda' : pattern.toLowerCase();
  const key = `head:${pat}:${bodyColor}:${accentColor}:${blushAlpha.toFixed(2)}`;
  return getCachedCanvasTexture(key, (ctx, w, h) => {
    ctx.fillStyle = bodyColor;
    ctx.fillRect(0, 0, w, h);

    if (pat === 'caramel') {
      // Cream-latte face mask & cheeks matching duck_03_caramel.png
      ctx.fillStyle = '#F6E2C8';
      // Lower face & chin
      ctx.beginPath();
      ctx.ellipse(w * 0.25, h * 0.66, w * 0.16, h * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cream eyebrow/cheek arches around left & right eyes (u=0.25 +- 0.072)
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(w * (0.25 + sign * 0.076), h * 0.50, w * 0.064, h * 0.13, sign * 0.24, 0, Math.PI * 2);
        ctx.fill();
      }
      // Caramel cheek stripe behind each eye
      ctx.fillStyle = bodyColor;
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.translate(w * (0.25 + sign * 0.115), h * 0.51);
        ctx.rotate(sign * 0.16);
        ctx.beginPath();
        ctx.ellipse(0, 0, w * 0.044, h * 0.024, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (pat === 'sparkle' || pat === 'galaxy') {
      if (pat === 'galaxy') {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, mixHex(bodyColor, '#1E1B4B', 0.28));
        g.addColorStop(1, bodyColor);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      drawFourPointStar(ctx, w * 0.17, h * 0.25, 9.5, '#FFF5A8', 0.98);
      drawFivePointStar(ctx, w * 0.34, h * 0.23, 8.5, '#FFF5A8', 0.96);
      drawFourPointStar(ctx, w * 0.55, h * 0.34, 8.5, '#FFFFFF', 0.94);
      drawFourPointStar(ctx, w * 0.78, h * 0.32, 9, '#FFF5A8', 0.94);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [ux, vy, r] of [
        [0.26, 0.22, 2.2],
        [0.42, 0.36, 1.8],
        [0.10, 0.36, 2.0],
        [0.66, 0.42, 2.0],
      ]) {
        ctx.beginPath();
        ctx.arc(ux * w, vy * h, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pat === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, bodyColor);
      grad.addColorStop(1, mixHex(bodyColor, accentColor, 0.24));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    if (pat === 'panda') {
      // Angled oval black panda eye patches behind the glossy eyes
      ctx.fillStyle = accentColor;
      for (const sign of [-1, 1]) {
        ctx.save();
        ctx.translate(w * (0.25 + sign * 0.072), h * 0.478);
        ctx.rotate(sign * 0.30);
        ctx.beginPath();
        ctx.ellipse(0, 0, w * 0.044, h * 0.088, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Soft cheek blushes just below & outside the eyes
    if (blushAlpha > 0.01) {
      for (const sign of [-1, 1]) {
        const bx = w * (0.25 + sign * 0.115);
        const by = h * 0.568;
        const grad = ctx.createRadialGradient(bx, by, 1, bx, by, w * 0.046);
        grad.addColorStop(0, `rgba(243, 146, 154, ${blushAlpha})`);
        grad.addColorStop(0.65, `rgba(243, 146, 154, ${blushAlpha * 0.45})`);
        grad.addColorStop(1, 'rgba(243, 146, 154, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(bx, by, w * 0.046, h * 0.056, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}

function getWingPatternTexture(bodyColor: string, accentColor: string, isBee: boolean, isCaramelClassic: boolean): THREE.CanvasTexture | null {
  if (!isBee && !isCaramelClassic) return null;
  const key = `wing:${isBee ? 'bee' : 'caramel'}:${bodyColor}:${accentColor}`;
  return getCachedCanvasTexture(key, (ctx, w, h) => {
    ctx.fillStyle = bodyColor;
    ctx.fillRect(0, 0, w, h);
    if (isBee) {
      ctx.fillStyle = accentColor;
      ctx.fillRect(0, h * 0.40, w, h * 0.18);
      ctx.fillRect(0, h * 0.68, w, h * 0.14);
    } else if (isCaramelClassic) {
      ctx.fillStyle = '#F6E2C8';
      ctx.fillRect(0, h * 0.72, w, h * 0.18);
    }
  });
}

function createMaterial(color: THREE.ColorRepresentation, roughness = 0.72, metalness = 0, map?: THREE.Texture | null): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: map ? '#FFFFFF' : color,
    roughness,
    metalness,
  });
  if (map) mat.map = map;
  return mat;
}

function addActorMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position?: THREE.Vector3 | [number, number, number],
  scale?: THREE.Vector3 | [number, number, number],
  rotation?: THREE.Euler | [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (position) {
    if (position instanceof THREE.Vector3) mesh.position.copy(position);
    else mesh.position.set(position[0], position[1], position[2]);
  }
  if (scale) {
    if (scale instanceof THREE.Vector3) mesh.scale.copy(scale);
    else mesh.scale.set(scale[0], scale[1], scale[2]);
  }
  if (rotation) {
    if (rotation instanceof THREE.Euler) mesh.rotation.copy(rotation);
    else mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  }
  parent.add(mesh);
  return mesh;
}

function addSphere(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  scale: [number, number, number],
  segments = 8,
  roughness = 0.72,
  rotation?: [number, number, number],
  metalness = 0
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.SphereGeometry(1, segments, Math.max(4, Math.floor(segments * 0.7))),
    createMaterial(color, roughness, metalness),
    position,
    scale,
    rotation
  );
}

function addBox(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  size: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  roughness = 0.72,
  metalness = 0
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.BoxGeometry(size[0], size[1], size[2]),
    createMaterial(color, roughness, metalness),
    position,
    undefined,
    rotation
  );
}

function addCylinder(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 8,
  roughness = 0.72,
  rotation?: [number, number, number],
  metalness = 0
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    createMaterial(color, roughness, metalness),
    position,
    undefined,
    rotation
  );
}

function addTorus(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  majorRadius: number,
  tubeRadius: number,
  rotation: [number, number, number] = [0, 0, 0],
  roughness = 0.72,
  scale?: [number, number, number],
  metalness = 0
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.TorusGeometry(majorRadius, tubeRadius, 4, 12),
    createMaterial(color, roughness, metalness),
    position,
    scale,
    rotation
  );
}

function addStar(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  scale: number,
  rotation?: [number, number, number]
): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? scale : scale * 0.42;
    const angle = Math.PI / 2 + (index * Math.PI) / 5;
    const pointX = Math.cos(angle) * radius;
    const pointY = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(pointX, pointY);
    else shape.lineTo(pointX, pointY);
  }
  shape.closePath();
  return addActorMesh(
    parent,
    new THREE.ExtrudeGeometry(shape, { depth: scale * 0.22, bevelEnabled: false }),
    createMaterial(color, 0.48, 0.04),
    position,
    undefined,
    rotation
  );
}

function createTeardropBodyGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 12, 9);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    let x = nx * 0.192;
    let y = ny * 0.156;
    let z = nz * 0.242;

    if (nz > 0) {
      // Plump chest forward
      const chest = nz * (1 - ny * ny * 0.6);
      z += 0.012 * chest;
      y -= 0.010 * nz * Math.max(0, 1 - Math.abs(ny));
    } else {
      // Taper gently toward tail & curve rump slightly up
      const rear = -nz;
      x *= 1 - 0.18 * rear;
      y += 0.032 * Math.pow(rear, 1.55);
    }
    if (ny < -0.45) {
      y *= 0.90;
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createChubbyHeadGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 12, 9);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    const cheekBoost = 1 + 0.095 * Math.exp(-Math.pow((ny + 0.22) / 0.38, 2));
    const crownTaper = ny > 0.35 ? 1 - 0.055 * (ny - 0.35) : 1;

    const x = nx * 0.162 * cheekBoost * crownTaper;
    const y = ny * 0.148;
    let z = nz * 0.156;
    if (nz > 0 && ny < 0.08) {
      z += 0.008 * nz * (1 - Math.abs(ny + 0.15));
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createDuckWingGeometry(side: 1 | -1): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 8, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    // Teardrop extending backward (-Z) from shoulder pivot
    const backT = Math.max(0, -nz);
    const widthScale = 1 - 0.38 * backT;
    const x = nx * 0.034 + side * (0.012 - 0.022 * Math.pow(backT, 1.3));
    const y = ny * 0.068 * widthScale + 0.026 * Math.pow(backT, 1.35) - 0.015;
    const z = nz * 0.105 - 0.058;

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createWebbedFootGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.016, -0.028);
  shape.lineTo(-0.048, 0.044);
  shape.quadraticCurveTo(-0.022, 0.052, 0, 0.058);
  shape.quadraticCurveTo(0.022, 0.052, 0.048, 0.044);
  shape.lineTo(0.016, -0.028);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: false, curveSegments: 2 });
  geo.rotateX(Math.PI / 2);
  return geo;
}

function createUpperBillGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 10, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const nx = pos.getX(i);
    const ny = pos.getY(i);
    const nz = pos.getZ(i);

    const tipFlare = nz > 0 ? 1 + 0.08 * nz : 1;
    const x = nx * 0.048 * tipFlare;
    let y = ny * 0.014;
    const z = nz * 0.042;
    if (nz > 0.35) {
      y += 0.004 * (nz - 0.35);
    }
    if (ny > 0 && nz < 0.1) {
      y += 0.005 * (1 - Math.abs(nx));
    }

    pos.setXYZ(i, x, y, z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function addGroundShadow(root: THREE.Group): void {
  const geometry = new THREE.PlaneGeometry(0.56, 0.42);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: getGroundShadowTexture(), transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.position.y = 0.003;
  shadow.renderOrder = 1;
  root.add(shadow);
  const contactGeo = new THREE.PlaneGeometry(0.3, 0.22);
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({ map: getGroundShadowTexture(), transparent: true, opacity: 0.4, depthWrite: false });
  const contact = new THREE.Mesh(contactGeo, contactMat);
  contact.position.y = 0.006;
  contact.renderOrder = 2;
  root.add(contact);
}

function createAuraRing(color: string, radius: number): THREE.Mesh {
  const geometry = new THREE.RingGeometry(radius * 0.72, radius, 20);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geometry, material);
  ring.position.y = 0.005;
  ring.castShadow = false;
  ring.receiveShadow = false;
  return ring;
}

function resolveSkin(duckId: string): V2DuckSkin {
  const visualSkin = resolveDuckVisualSkin(duckId);
  const classicStyle = CLASSIC_DUCK_STYLES[duckId];
  return { ...visualSkin, ...classicStyle, id: duckId };
}

function addFeatherTuft(headPivot: THREE.Group, color: string): void {
  addSphere(headPivot, color, [-0.008, 0.222, -0.006], [0.016, 0.032, 0.014], 6, 0.76, [-0.25, 0, 0.25]);
  addSphere(headPivot, color, [0.010, 0.218, -0.012], [0.013, 0.024, 0.012], 6, 0.76, [-0.35, 0, -0.2]);
}

function addKnittedScarf(bodyGroup: THREE.Group, color: string): void {
  // Snug neck ring hugging neck bridge & upper chest
  addTorus(bodyGroup, color, [0, 0.294, 0.062], 0.122, 0.028, [Math.PI / 2 + 0.12, 0, 0], 0.84, [1.0, 1.08, 0.80]);
  const stripeColor = mixHex(color, '#C48B22', 0.42);
  addTorus(bodyGroup, stripeColor, [0, 0.294, 0.064], 0.123, 0.009, [Math.PI / 2 + 0.12, 0, 0], 0.84, [1.0, 1.08, 0.80]);
  // Hanging scarf tail sitting proudly outside the front chest contour (z ~ 0.22..0.25)
  addBox(bodyGroup, color, [0.032, 0.232, 0.238], [0.058, 0.112, 0.022], [-0.26, 0.10, -0.08], 0.84);
  addBox(bodyGroup, stripeColor, [0.035, 0.192, 0.249], [0.059, 0.020, 0.023], [-0.26, 0.10, -0.08], 0.84);
}

function addSailorCollar(bodyGroup: THREE.Group, accentColor: string): void {
  // Sky-blue sailor collar wrapping snugly around shoulders & upper back
  addTorus(bodyGroup, accentColor, [0, 0.286, 0.052], 0.132, 0.026, [Math.PI / 2 + 0.18, 0, 0], 0.74, [1.06, 1.16, 0.62]);
  addTorus(bodyGroup, '#FFFFFF', [0, 0.289, 0.050], 0.136, 0.008, [Math.PI / 2 + 0.18, 0, 0], 0.78, [1.06, 1.16, 0.62]);
  // Back sailor flap
  addBox(bodyGroup, accentColor, [0, 0.286, -0.088], [0.168, 0.016, 0.105], [0.32, 0, 0], 0.74);
  addBox(bodyGroup, '#FFFFFF', [0, 0.276, -0.130], [0.170, 0.012, 0.014], [0.32, 0, 0], 0.78);
  // Front V-knot & twin ribbon ends resting cleanly outside chest (z ~ 0.22..0.25)
  addSphere(bodyGroup, accentColor, [0, 0.260, 0.222], [0.026, 0.022, 0.018], 6, 0.7);
  addBox(bodyGroup, accentColor, [-0.018, 0.214, 0.244], [0.022, 0.062, 0.014], [-0.22, 0, 0.24], 0.74);
  addBox(bodyGroup, accentColor, [0.018, 0.214, 0.244], [0.022, 0.062, 0.014], [-0.22, 0, -0.24], 0.74);
}

function addNeckBowTie(bodyGroup: THREE.Group, color: string): void {
  const bowZ = 0.216;
  const bowY = 0.268;
  addActorMesh(bodyGroup, new THREE.ConeGeometry(0.030, 0.058, 6), createMaterial(color, 0.58), [-0.034, bowY, bowZ], [0.85, 1, 0.58], [-0.22, 0, -Math.PI / 2]);
  addActorMesh(bodyGroup, new THREE.ConeGeometry(0.030, 0.058, 6), createMaterial(color, 0.58), [0.034, bowY, bowZ], [0.85, 1, 0.58], [-0.22, 0, Math.PI / 2]);
  addSphere(bodyGroup, mixHex(color, '#7F1D1D', 0.22), [0, bowY, bowZ + 0.010], [0.020, 0.018, 0.016], 6, 0.55);
}

function addSakuraBlossom(headPivot: THREE.Group, petalColor: string, onLeftForehead: boolean): void {
  const flower = new THREE.Group();
  const xPos = onLeftForehead ? 0.092 : -0.092;
  flower.position.set(xPos, 0.178, 0.092);
  flower.rotation.set(-0.36, onLeftForehead ? 0.34 : -0.34, onLeftForehead ? -0.44 : 0.44);
  for (let index = 0; index < 5; index += 1) {
    const angle = (index / 5) * Math.PI * 2 - Math.PI / 2;
    const petal = addSphere(
      flower,
      index % 2 === 0 ? petalColor : '#FFEAF1',
      [Math.cos(angle) * 0.032, Math.sin(angle) * 0.032, 0],
      [0.026, 0.030, 0.010],
      5,
      0.64
    );
    petal.rotation.z = angle + Math.PI / 2;
  }
  addSphere(flower, '#F59E0B', [0, 0, 0.010], [0.015, 0.015, 0.010], 6, 0.46);
  headPivot.add(flower);
}

function addCrown(headPivot: THREE.Group, color: string, points = 5, tallCenter = true): void {
  const crown = new THREE.Group();
  crown.position.set(0, 0.204, 0.006);
  addCylinder(crown, color, [0, 0, 0], 0.066, 0.058, 0.032, 10, 0.36, undefined, 0.22);
  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2 + Math.PI / 2;
    const isFront = i === 0;
    const px = Math.cos(angle) * 0.056;
    const pz = Math.sin(angle) * 0.056;
    const h = tallCenter && isFront ? 0.052 : 0.038;
    addActorMesh(crown, new THREE.ConeGeometry(0.015, h, 4), createMaterial(color, 0.36, 0.22), [px, 0.015 + h * 0.5, pz]);
    addSphere(crown, '#FFF4C8', [px, 0.017 + h, pz], [0.008, 0.008, 0.008], 5, 0.3, undefined, 0.15);
  }
  addSphere(crown, '#E88B28', [0, 0.004, 0.062], [0.010, 0.013, 0.007], 5, 0.25, undefined, 0.1);
  headPivot.add(crown);
}

function addSailorCap(headPivot: THREE.Group, accentColor: string): void {
  const cap = new THREE.Group();
  cap.position.set(-0.012, 0.194, -0.002);
  cap.rotation.set(-0.10, 0.08, 0.16);
  // White puffy crown + rolled white cuff + crisp blue ribbon band OUTSIDE cuff + trailing ribbons
  addSphere(cap, '#FFFFFF', [0, 0.036, 0], [0.100, 0.046, 0.100], 8, 0.8);
  addTorus(cap, '#FFFFFF', [0, 0.012, 0], 0.088, 0.018, [Math.PI / 2, 0, 0], 0.82);
  addCylinder(cap, accentColor, [0, 0.014, 0], 0.108, 0.110, 0.028, 10, 0.66);
  addCylinder(cap, '#FFFFFF', [0, 0.014, 0], 0.110, 0.111, 0.007, 10, 0.72);
  addBox(cap, accentColor, [-0.114, -0.016, -0.028], [0.020, 0.072, 0.012], [0.18, 0, -0.45], 0.68);
  addBox(cap, accentColor, [-0.100, -0.026, -0.048], [0.018, 0.062, 0.012], [0.25, 0, -0.30], 0.68);
  headPivot.add(cap);
}

function addSprout(headPivot: THREE.Group, color: string): void {
  const stemColor = mixHex(color, '#3E7B27', 0.25);
  addCylinder(headPivot, stemColor, [0, 0.236, 0.005], 0.009, 0.012, 0.075, 6, 0.68, [0.08, 0, -0.08]);
  addSphere(headPivot, color, [-0.038, 0.282, 0.008], [0.044, 0.011, 0.024], 7, 0.64, [0.1, 0.15, 0.48]);
  addSphere(headPivot, mixHex(color, '#BDF08A', 0.22), [0.036, 0.280, 0.006], [0.042, 0.011, 0.022], 7, 0.64, [0.1, -0.15, -0.46]);
}

function addEarPair(
  headPivot: THREE.Group,
  outerColor: string,
  innerColor: string | null,
  pos: [number, number, number],
  scale: [number, number, number],
  rot: [number, number, number],
  isCone = false
): void {
  for (const sign of [-1, 1] as const) {
    if (isCone) {
      addActorMesh(
        headPivot,
        new THREE.ConeGeometry(scale[0], scale[1], 6),
        createMaterial(outerColor, 0.74),
        [sign * pos[0], pos[1], pos[2]],
        undefined,
        [rot[0], sign * rot[1], sign * rot[2]]
      );
      if (innerColor) {
        addActorMesh(
          headPivot,
          new THREE.ConeGeometry(scale[0] * 0.56, scale[1] * 0.68, 5),
          createMaterial(innerColor, 0.78),
          [sign * pos[0], pos[1] - 0.004, pos[2] + scale[0] * 0.36],
          undefined,
          [rot[0], sign * rot[1], sign * rot[2]]
        );
      }
    } else {
      addSphere(
        headPivot,
        outerColor,
        [sign * pos[0], pos[1], pos[2]],
        scale,
        7,
        0.74,
        [rot[0], sign * rot[1], sign * rot[2]]
      );
      if (innerColor) {
        addSphere(
          headPivot,
          innerColor,
          [sign * pos[0], pos[1] - 0.004, pos[2] + scale[2] * 0.62],
          [scale[0] * 0.58, scale[1] * 0.58, scale[2] * 0.42],
          6,
          0.78,
          [rot[0], sign * rot[1], sign * rot[2]]
        );
      }
    }
  }
}

function addHeadBow(headPivot: THREE.Group, color: string): void {
  const bow = new THREE.Group();
  bow.position.set(0.068, 0.195, 0.065);
  bow.rotation.set(-0.25, 0.3, -0.35);
  addActorMesh(bow, new THREE.ConeGeometry(0.022, 0.044, 6), createMaterial(color, 0.64), [-0.026, 0, 0], [0.8, 1, 0.5], [0, 0, -Math.PI / 2]);
  addActorMesh(bow, new THREE.ConeGeometry(0.022, 0.044, 6), createMaterial(color, 0.64), [0.026, 0, 0], [0.8, 1, 0.5], [0, 0, Math.PI / 2]);
  addSphere(bow, mixHex(color, '#FFFFFF', 0.25), [0, 0, 0.004], [0.014, 0.014, 0.012], 6, 0.6);
  headPivot.add(bow);
}

function addBeeAccessories(bodyGroup: THREE.Group, headPivot: THREE.Group, accentColor: string, bodyColor: string): void {
  for (const sign of [-1, 1] as const) {
    addCylinder(headPivot, accentColor, [sign * 0.054, 0.236, 0.036], 0.006, 0.008, 0.072, 6, 0.62, [0.12, 0, -sign * 0.26]);
    addSphere(headPivot, bodyColor, [sign * 0.068, 0.272, 0.044], [0.019, 0.019, 0.019], 6, 0.52);
  }
  const wingMaterial = new THREE.MeshStandardMaterial({
    color: '#EBF9FF',
    transparent: true,
    opacity: 0.66,
    roughness: 0.28,
    metalness: 0.04,
  });
  for (const sign of [-1, 1] as const) {
    addActorMesh(
      bodyGroup,
      new THREE.SphereGeometry(1, 7, 5),
      sign === -1 ? wingMaterial : wingMaterial.clone(),
      [sign * 0.076, 0.335, -0.088],
      [0.068, 0.048, 0.012],
      [0.42, -sign * 0.38, -sign * 0.45]
    );
  }
}

function addDuckHat(
  bodyGroup: THREE.Group,
  headPivot: THREE.Group,
  hat: string,
  accentColor: string,
  bodyColor: string
): void {
  const hatName = hat.toLowerCase();
  if (!hatName || hatName === 'none') return;

  if (hatName === 'scarf') {
    addKnittedScarf(bodyGroup, accentColor);
  } else if (hatName === 'crest') {
    addFeatherTuft(headPivot, bodyColor);
  } else if (hatName === 'bowtie') {
    addNeckBowTie(bodyGroup, accentColor);
    addFeatherTuft(headPivot, bodyColor);
  } else if (hatName === 'sakura') {
    addSakuraBlossom(headPivot, accentColor, true);
  } else if (hatName === 'sailor') {
    addSailorCap(headPivot, accentColor);
    addSailorCollar(bodyGroup, accentColor);
  } else if (hatName === 'sprout' || hatName === 'leaf') {
    addSprout(headPivot, accentColor);
  } else if (hatName === 'panda' || hatName === 'panda_ears') {
    addEarPair(headPivot, accentColor, null, [0.122, 0.190, 0.005], [0.052, 0.052, 0.036], [0, 0, 0]);
  } else if (hatName === 'bear_ears') {
    addEarPair(headPivot, accentColor, mixHex(bodyColor, '#FFF4E6', 0.45), [0.118, 0.188, 0.006], [0.048, 0.048, 0.032], [0, 0, 0]);
  } else if (hatName === 'cat_ears') {
    addEarPair(headPivot, accentColor, '#F7A8B8', [0.104, 0.214, 0.012], [0.042, 0.078, 0.042], [0.08, 0, -0.30], true);
  } else if (hatName === 'fox_ears') {
    addEarPair(headPivot, bodyColor, accentColor, [0.105, 0.225, 0.010], [0.045, 0.098, 0.045], [0.06, 0, -0.26], true);
  } else if (hatName === 'bunny_ears') {
    addEarPair(headPivot, bodyColor, '#FFB6C9', [0.064, 0.268, -0.005], [0.032, 0.098, 0.022], [-0.08, 0, -0.14]);
  } else if (hatName === 'dog_ears') {
    addEarPair(headPivot, accentColor, null, [0.158, 0.098, 0.005], [0.026, 0.076, 0.046], [0.06, 0, 0.24]);
  } else if (hatName === 'koala_ears') {
    addEarPair(headPivot, accentColor, '#EEF2F6', [0.154, 0.132, -0.010], [0.058, 0.064, 0.030], [0, 0.15, 0]);
  } else if (hatName === 'bee') {
    addBeeAccessories(bodyGroup, headPivot, accentColor, bodyColor);
  } else if (hatName === 'antenna') {
    addCylinder(headPivot, accentColor, [0, 0.244, 0.01], 0.006, 0.010, 0.085, 6, 0.42);
    addSphere(headPivot, '#38BDF8', [0, 0.292, 0.01], [0.022, 0.022, 0.022], 6, 0.28);
  } else if (hatName === 'crown') {
    addCrown(headPivot, accentColor, 5, true);
  } else if (hatName === 'imperial_crown') {
    addCylinder(headPivot, '#D4AF37', [0, 0.208, 0], 0.068, 0.062, 0.034, 8, 0.36, undefined, 0.3);
    addBox(headPivot, '#1E1B18', [0, 0.232, 0], [0.175, 0.014, 0.175], [0, 0, 0], 0.5);
    for (const x of [-0.055, 0, 0.055]) {
      addSphere(headPivot, accentColor, [x, 0.206, 0.085], [0.008, 0.018, 0.008], 5, 0.38);
    }
  } else if (hatName === 'opera_crown') {
    addCylinder(headPivot, '#D4AF37', [0, 0.204, 0.01], 0.074, 0.068, 0.026, 8, 0.36, undefined, 0.24);
    for (const x of [-0.085, 0, 0.085]) addSphere(headPivot, accentColor, [x, 0.232, 0.02], [0.024, 0.024, 0.024], 6, 0.65);
    for (const sign of [-1, 1] as const) {
      addCylinder(headPivot, '#FFFDF7', [sign * 0.105, 0.285, -0.02], 0.007, 0.012, 0.13, 5, 0.65, [-0.25, 0, -sign * 0.45]);
    }
  } else if (hatName === 'ice_crown') {
    addCrown(headPivot, '#93E5FF', 5, true);
  } else if (hatName === 'moon_crown') {
    addTorus(headPivot, accentColor, [0, 0.248, 0.03], 0.044, 0.011, [0, 0, Math.PI * 0.25], 0.35, undefined, 0.25);
    addSphere(headPivot, '#FEF08A', [0, 0.255, 0.04], [0.014, 0.014, 0.014], 5, 0.3);
  } else if (hatName === 'sun_crown') {
    addTorus(headPivot, '#FACC15', [0, 0.238, -0.02], 0.082, 0.010, [0.1, 0, 0], 0.36, undefined, 0.25);
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 6) * Math.PI;
      addActorMesh(
        headPivot,
        new THREE.ConeGeometry(0.010, 0.042, 4),
        createMaterial('#F97316', 0.4, 0.2),
        [Math.cos(a) * 0.098, 0.238 + Math.sin(a) * 0.098, -0.02],
        undefined,
        [0, 0, a - Math.PI / 2]
      );
    }
  } else if (hatName === 'shell_crown') {
    for (let i = -2; i <= 2; i += 1) {
      addSphere(headPivot, accentColor, [i * 0.024, 0.214 + (2 - Math.abs(i)) * 0.008, 0.03], [0.018, 0.028, 0.010], 6, 0.56, [0, 0, -i * 0.18]);
    }
    addSphere(headPivot, '#FFFDF9', [0, 0.216, 0.045], [0.014, 0.014, 0.012], 6, 0.28);
  } else if (hatName === 'laurel_crown') {
    addTorus(headPivot, accentColor, [0, 0.194, 0.01], 0.092, 0.014, [Math.PI / 2 - 0.15, 0, 0], 0.54);
  } else if (hatName === 'flower_crown') {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      addSphere(headPivot, i % 2 === 0 ? accentColor : '#FFF3B0', [Math.cos(a) * 0.094, 0.198, Math.sin(a) * 0.086], [0.024, 0.016, 0.024], 6, 0.68);
    }
  } else if (hatName === 'flower') {
    addSakuraBlossom(headPivot, accentColor, true);
  } else if (hatName === 'halo') {
    addTorus(headPivot, '#FFE574', [0, 0.274, 0], 0.108, 0.010, [Math.PI / 2, 0, 0], 0.34, undefined, 0.2);
  } else if (hatName === 'beret') {
    addSphere(headPivot, accentColor, [-0.014, 0.208, -0.005], [0.118, 0.042, 0.114], 8, 0.78, [-0.1, 0, 0.18]);
    addCylinder(headPivot, accentColor, [-0.024, 0.252, -0.008], 0.007, 0.009, 0.020, 5, 0.78, [0, 0, 0.18]);
  } else if (hatName === 'cap') {
    addSphere(headPivot, accentColor, [0, 0.186, -0.008], [0.106, 0.060, 0.108], 8, 0.72);
    addCylinder(headPivot, accentColor, [0, 0.168, 0.094], 0.095, 0.095, 0.012, 8, 0.72, [0.16, 0, 0]);
  } else if (hatName === 'beanie') {
    addSphere(headPivot, accentColor, [0, 0.186, -0.004], [0.110, 0.068, 0.110], 8, 0.84);
    addTorus(headPivot, mixHex(accentColor, '#FFFFFF', 0.3), [0, 0.168, -0.004], 0.106, 0.018, [Math.PI / 2, 0, 0], 0.86);
    addSphere(headPivot, '#FFFDF9', [0, 0.264, -0.004], [0.028, 0.028, 0.028], 6, 0.88);
  } else if (hatName === 'chef_hat') {
    addCylinder(headPivot, '#FFFFFF', [0, 0.214, 0], 0.082, 0.088, 0.044, 8, 0.78);
    addSphere(headPivot, '#FFFFFF', [0, 0.262, 0], [0.108, 0.056, 0.106], 8, 0.8);
  } else if (hatName === 'nurse_cap') {
    addBox(headPivot, '#FFFFFF', [0, 0.216, 0.006], [0.132, 0.044, 0.060], [-0.14, 0, 0], 0.74);
    addBox(headPivot, accentColor, [0, 0.218, 0.038], [0.028, 0.010, 0.006], [-0.14, 0, 0], 0.6);
    addBox(headPivot, accentColor, [0, 0.218, 0.038], [0.010, 0.028, 0.006], [-0.14, 0, 0], 0.6);
  } else if (hatName === 'top_hat') {
    addCylinder(headPivot, accentColor, [0, 0.200, 0], 0.125, 0.125, 0.014, 10, 0.68);
    addCylinder(headPivot, accentColor, [0, 0.252, 0], 0.078, 0.084, 0.095, 9, 0.68);
    addCylinder(headPivot, '#D94B43', [0, 0.218, 0], 0.085, 0.085, 0.018, 9, 0.62);
  } else if (hatName === 'grad_cap') {
    addCylinder(headPivot, accentColor, [0, 0.204, 0], 0.082, 0.088, 0.032, 8, 0.7);
    addBox(headPivot, accentColor, [0, 0.224, 0], [0.185, 0.012, 0.185], [0, 0.4, 0], 0.7);
    addCylinder(headPivot, '#F4C143', [0.085, 0.194, 0.06], 0.008, 0.012, 0.055, 5, 0.55);
  } else if (hatName === 'detective_hat') {
    addSphere(headPivot, accentColor, [0, 0.194, 0], [0.106, 0.056, 0.112], 8, 0.78);
    addCylinder(headPivot, mixHex(accentColor, '#3E2723', 0.35), [0, 0.172, 0.092], 0.082, 0.082, 0.010, 8, 0.78, [0.18, 0, 0]);
    addCylinder(headPivot, mixHex(accentColor, '#3E2723', 0.35), [0, 0.172, -0.092], 0.076, 0.076, 0.010, 8, 0.78, [-0.18, 0, 0]);
  } else if (hatName === 'pilot_cap') {
    addSphere(headPivot, accentColor, [0, 0.184, -0.008], [0.118, 0.074, 0.118], 8, 0.72);
    for (const sign of [-1, 1] as const) {
      addSphere(headPivot, '#E2E8F0', [sign * 0.044, 0.168, 0.106], [0.034, 0.024, 0.016], 6, 0.32);
    }
  } else if (hatName === 'helmet') {
    addSphere(headPivot, accentColor, [0, 0.178, -0.005], [0.132, 0.086, 0.134], 8, 0.42, undefined, 0.12);
    addCylinder(headPivot, accentColor, [0, 0.156, 0.085], 0.115, 0.115, 0.014, 8, 0.42, [0.14, 0, 0], 0.12);
  } else if (hatName === 'astronaut_helmet') {
    const visor = new THREE.MeshStandardMaterial({
      color: '#BAE6FD',
      transparent: true,
      opacity: 0.36,
      roughness: 0.18,
      metalness: 0.1,
    });
    addActorMesh(headPivot, new THREE.SphereGeometry(1, 10, 8), visor, [0, 0.074, 0.006], [0.194, 0.182, 0.188]);
    addTorus(headPivot, accentColor, [0, -0.048, 0.004], 0.138, 0.016, [Math.PI / 2, 0, 0], 0.42, undefined, 0.2);
  } else if (hatName === 'witch_hat') {
    addCylinder(headPivot, accentColor, [0, 0.194, 0], 0.165, 0.170, 0.014, 10, 0.72);
    addActorMesh(headPivot, new THREE.ConeGeometry(0.095, 0.19, 8), createMaterial(accentColor, 0.72), [0, 0.285, -0.01], undefined, [-0.14, 0, 0.08]);
    addCylinder(headPivot, '#F59E0B', [0, 0.208, 0], 0.094, 0.098, 0.020, 8, 0.56);
  } else if (hatName === 'bamboo_hat') {
    addActorMesh(headPivot, new THREE.ConeGeometry(0.215, 0.092, 12), createMaterial('#D9A75A', 0.84), [0, 0.228, 0]);
  } else if (hatName === 'red_hood') {
    addSphere(headPivot, accentColor, [0, 0.120, -0.028], [0.178, 0.158, 0.154], 9, 0.82);
  } else if (hatName === 'lion_hat') {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      addSphere(headPivot, accentColor, [Math.cos(a) * 0.142, 0.088 + Math.sin(a) * 0.132, -0.008], [0.052, 0.052, 0.042], 5, 0.82);
    }
    addEarPair(headPivot, bodyColor, accentColor, [0.112, 0.204, 0.006], [0.036, 0.036, 0.024], [0, 0, 0]);
  } else if (hatName === 'mech_crest') {
    addBox(headPivot, accentColor, [-0.048, 0.232, 0.068], [0.096, 0.018, 0.014], [0, 0, -0.45], 0.34, 0.35);
    addBox(headPivot, accentColor, [0.048, 0.232, 0.068], [0.096, 0.018, 0.014], [0, 0, 0.45], 0.34, 0.35);
    addSphere(headPivot, '#38BDF8', [0, 0.216, 0.074], [0.016, 0.022, 0.012], 5, 0.25);
  } else if (hatName === 'hanfu_hairpin') {
    addSphere(headPivot, '#1E293B', [-0.086, 0.200, -0.01], [0.040, 0.040, 0.038], 6, 0.72);
    addSphere(headPivot, '#1E293B', [0.086, 0.200, -0.01], [0.040, 0.040, 0.038], 6, 0.72);
    addCylinder(headPivot, accentColor, [0, 0.216, 0.01], 0.006, 0.006, 0.23, 6, 0.36, [0, 0, Math.PI / 2], 0.2);
  } else if (hatName === 'headphones') {
    addTorus(headPivot, accentColor, [0, 0.105, 0], 0.168, 0.014, [0, 0, 0], 0.52);
    addSphere(headPivot, accentColor, [-0.164, 0.086, 0], [0.028, 0.048, 0.042], 6, 0.52);
    addSphere(headPivot, accentColor, [0.164, 0.086, 0], [0.028, 0.048, 0.042], 6, 0.52);
  } else if (hatName === 'goggles') {
    addTorus(headPivot, '#6B4226', [0, 0.158, 0.005], 0.138, 0.010, [Math.PI / 2, 0, 0], 0.72);
    for (const sign of [-1, 1] as const) {
      addTorus(headPivot, accentColor, [sign * 0.048, 0.158, 0.125], 0.030, 0.008, [0, 0, 0], 0.35, undefined, 0.3);
      addSphere(headPivot, '#93E5FF', [sign * 0.048, 0.158, 0.122], [0.024, 0.024, 0.008], 6, 0.22);
    }
  } else if (hatName === 'visor') {
    const visorMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.78,
      roughness: 0.22,
    });
    addActorMesh(headPivot, new THREE.BoxGeometry(0.21, 0.046, 0.055), visorMat, [0, 0.084, 0.145]);
  } else if (hatName === 'shades') {
    addBox(headPivot, '#1E1B24', [-0.062, 0.084, 0.152], [0.072, 0.042, 0.014], [0, 0.22, 0], 0.24);
    addBox(headPivot, '#1E1B24', [0.062, 0.084, 0.152], [0.072, 0.042, 0.014], [0, -0.22, 0], 0.24);
    addBox(headPivot, accentColor, [0, 0.092, 0.158], [0.055, 0.010, 0.010], [0, 0, 0], 0.34);
  } else if (hatName === 'ribbon') {
    addHeadBow(headPivot, accentColor);
  } else if (hatName === 'cloud_puff') {
    for (const [x, y, z, r] of [
      [0, 0.218, 0, 0.056],
      [-0.046, 0.204, 0.01, 0.042],
      [0.046, 0.204, 0.01, 0.042],
      [0, 0.212, -0.038, 0.040],
    ]) {
      addSphere(headPivot, '#FFFFFF', [x, y, z], [r, r * 0.82, r], 6, 0.88);
    }
  } else if (hatName === 'cream') {
    addSphere(headPivot, '#FFFDF9', [0, 0.212, 0.01], [0.068, 0.036, 0.068], 7, 0.76);
    addSphere(headPivot, '#FFFDF9', [0, 0.240, 0.01], [0.044, 0.032, 0.044], 6, 0.76);
    addSphere(headPivot, accentColor, [0.012, 0.268, 0.018], [0.018, 0.018, 0.018], 6, 0.48);
  } else if (hatName === 'strawberry') {
    addActorMesh(headPivot, new THREE.ConeGeometry(0.042, 0.072, 7), createMaterial('#EF4444', 0.56), [0, 0.232, 0.012], undefined, [Math.PI, 0, 0]);
    addSphere(headPivot, '#4ADE80', [0, 0.200, 0.012], [0.042, 0.012, 0.042], 6, 0.68);
  } else if (hatName === 'sunflower') {
    const sun = new THREE.Group();
    sun.position.set(0.088, 0.178, 0.086);
    sun.rotation.set(-0.34, 0.34, -0.44);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      addSphere(sun, '#FACC15', [Math.cos(a) * 0.032, Math.sin(a) * 0.032, 0], [0.016, 0.022, 0.008], 5, 0.64, [0, 0, a]);
    }
    addSphere(sun, '#78350F', [0, 0, 0.006], [0.020, 0.020, 0.010], 6, 0.76);
    headPivot.add(sun);
  } else if (hatName === 'egg_yolk') {
    addSphere(headPivot, '#FFFFFF', [0, 0.210, 0.01], [0.084, 0.016, 0.078], 8, 0.62);
    addSphere(headPivot, '#FACC15', [0, 0.224, 0.012], [0.038, 0.026, 0.038], 7, 0.32);
  } else if (hatName === 'chili') {
    addSphere(headPivot, '#DC2626', [0.015, 0.226, 0.01], [0.056, 0.024, 0.024], 7, 0.42, [0, 0, 0.35]);
    addCylinder(headPivot, '#22C55E', [-0.038, 0.248, 0.01], 0.006, 0.008, 0.028, 5, 0.65, [0, 0, 0.7]);
  } else if (hatName === 'nori_band') {
    addTorus(headPivot, '#1F2937', [0, 0.146, 0.002], 0.144, 0.016, [Math.PI / 2, 0, 0], 0.82, [1.0, 1.0, 1.35]);
  } else if (hatName === 'straw') {
    addCylinder(headPivot, '#FFFFFF', [0.044, 0.246, 0.016], 0.011, 0.011, 0.118, 6, 0.56, [0.1, 0, -0.35]);
    addCylinder(headPivot, accentColor, [0.054, 0.272, 0.018], 0.012, 0.012, 0.032, 6, 0.56, [0.1, 0, -0.35]);
  } else if (hatName === 'unicorn_horn') {
    addActorMesh(headPivot, new THREE.ConeGeometry(0.022, 0.115, 6), createMaterial(accentColor, 0.38, 0.18), [0, 0.246, 0.058], undefined, [0.35, 0, 0]);
    addEarPair(headPivot, bodyColor, '#F9A8D4', [0.088, 0.194, 0.02], [0.024, 0.046, 0.018], [0, 0, -0.25]);
  }
}

function addAuraExtras(root: THREE.Group, skin: V2DuckSkin, auraColor: string): THREE.Mesh | null {
  if (skin.id in CLASSIC_DUCK_STYLES) return null;
  const auraName = (skin.aura || 'none').toLowerCase();
  const shouldShowAura = auraName !== 'none' || skin.rarity === 'SSR' || skin.rarity === 'UR';
  if (!shouldShowAura) return null;

  const auraRing = createAuraRing(auraColor, 0.33);
  root.add(auraRing);

  if (auraName === 'floating_stars' || auraName === 'sparkles') {
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      addStar(root, i % 2 === 0 ? '#FFF4A8' : auraColor, [Math.cos(a) * 0.32, 0.34 + (i % 2) * 0.07, Math.sin(a) * 0.32], 0.024);
    }
  } else if (auraName === 'petal_aura') {
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.3;
      addSphere(root, '#FFB5CE', [Math.cos(a) * 0.30, 0.18 + (i % 2) * 0.12, Math.sin(a) * 0.30], [0.020, 0.006, 0.014], 5, 0.65, [0.4, a, 0.3]);
    }
  } else if (auraName === 'rainbow_trail') {
    const colors = ['#F472B6', '#FBBF24', '#60A5FA'];
    for (let i = 0; i < colors.length; i += 1) {
      addTorus(root, colors[i], [0, 0.012 + i * 0.005, 0], 0.25 + i * 0.025, 0.008, [Math.PI / 2, 0, 0], 0.5);
    }
  } else if (auraName === 'music_aura') {
    for (const sign of [-1, 1] as const) {
      addSphere(root, auraColor, [sign * 0.28, 0.36, -0.06], [0.018, 0.014, 0.010], 5, 0.5);
      addCylinder(root, auraColor, [sign * 0.292, 0.39, -0.06], 0.004, 0.004, 0.055, 5, 0.5);
    }
  } else if (auraName === 'wings' || auraName === 'cyber_wings') {
    const wingMat = new THREE.MeshStandardMaterial({
      color: auraName === 'cyber_wings' ? '#22D3EE' : '#FFFDF9',
      emissive: auraName === 'cyber_wings' ? '#0891B2' : '#000000',
      emissiveIntensity: auraName === 'cyber_wings' ? 0.35 : 0,
      transparent: true,
      opacity: 0.72,
      roughness: 0.36,
    });
    for (const sign of [-1, 1] as const) {
      addActorMesh(root, new THREE.SphereGeometry(1, 7, 5), sign === -1 ? wingMat : wingMat.clone(), [sign * 0.15, 0.31, -0.15], [0.085, 0.058, 0.012], [0.35, -sign * 0.4, -sign * 0.35]);
    }
  } else if (auraName === 'dragon_aura') {
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      addActorMesh(root, new THREE.ConeGeometry(0.024, 0.075, 5), createMaterial(i % 2 === 0 ? '#F97316' : '#FACC15', 0.45), [Math.cos(a) * 0.28, 0.16, Math.sin(a) * 0.28]);
    }
  } else if (auraName === 'ribbon_aura') {
    addTorus(root, skin.accent || auraColor, [0, 0.26, -0.02], 0.28, 0.010, [Math.PI / 2 - 0.38, 0.25, 0], 0.55);
  } else if (auraName === 'lantern') {
    for (const sign of [-1, 1] as const) {
      addSphere(root, '#EF4444', [sign * 0.28, 0.36, 0.02], [0.024, 0.032, 0.024], 6, 0.45);
      addCylinder(root, '#FBBF24', [sign * 0.28, 0.396, 0.02], 0.012, 0.012, 0.008, 6, 0.4);
    }
  }

  return auraRing;
}

export function buildDuckProceduralRig(duckId: string, baseGlbId: string): ProceduralDuckRig3D {
  const skin = resolveSkin(duckId);
  const isCaramelClassic = duckId === 'duck_03_caramel';
  const isBee = duckId === 'duck_08_bee' || skin.hat.toLowerCase() === 'bee';
  const patternName = (skin.pattern || 'solid').toLowerCase();
  const hatName = (skin.hat || 'none').toLowerCase();
  const hasPandaHead = patternName === 'panda' || hatName.includes('panda');
  const isPandaPattern = patternName === 'panda';

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headPivot = new THREE.Group();
  const leftWingPivot = new THREE.Group();
  const rightWingPivot = new THREE.Group();
  const tailPivot = new THREE.Group();
  const footLeftPivot = new THREE.Group();
  const footRightPivot = new THREE.Group();

  root.add(bodyGroup);
  bodyGroup.add(headPivot, leftWingPivot, rightWingPivot, tailPivot, footLeftPivot, footRightPivot);

  headPivot.position.set(0, 0.312, 0.062);
  leftWingPivot.position.set(0.162, 0.214, 0.012);
  rightWingPivot.position.set(-0.162, 0.214, 0.012);
  tailPivot.position.set(0, 0.244, -0.214);
  footLeftPivot.position.set(0.064, 0.075, 0.020);
  footRightPivot.position.set(-0.064, 0.075, 0.020);

  const bodyColor = skin.body || '#FFFDF9';
  const beakColor = skin.beak || '#F5A442';
  const accentColor = skin.accent || '#F7C948';
  const footColor = duckId === 'duck_07_panda' ? '#38383E' : beakColor;

  // 1. Plump horizontal Call Duck body + seamless short neck bridge
  const bodyTexture = getBodyPatternTexture(patternName, bodyColor, accentColor, isCaramelClassic);
  addActorMesh(bodyGroup, createTeardropBodyGeometry(), createMaterial(bodyColor, 0.78, 0, bodyTexture), [0, 0.195, -0.01]);
  addSphere(bodyGroup, isCaramelClassic ? '#F6E2C8' : isPandaPattern ? accentColor : bodyColor, [0, 0.304, 0.052], [0.114, 0.068, 0.112], 8, 0.78);

  // 2. Smoothly tucked teardrop wings (black directly for panda — no duplicate wings!)
  const wingColor = isPandaPattern ? accentColor : bodyColor;
  const wingTex = isPandaPattern ? null : getWingPatternTexture(bodyColor, accentColor, isBee, isCaramelClassic);
  addActorMesh(leftWingPivot, createDuckWingGeometry(1), createMaterial(wingColor, 0.80, 0, wingTex));
  addActorMesh(rightWingPivot, createDuckWingGeometry(-1), createMaterial(wingColor, 0.80, 0, wingTex));

  // 3. Cheeky upturned tail tuft
  const tailColor = isPandaPattern ? accentColor : isBee ? '#FFF6DB' : bodyColor;
  addSphere(tailPivot, tailColor, [0, 0.032, -0.022], [0.044, 0.076, 0.042], 7, 0.78, [-0.72, 0, 0]);
  addSphere(tailPivot, tailColor, [-0.032, 0.022, -0.016], [0.030, 0.054, 0.030], 5, 0.78, [-0.82, 0, 0.28]);
  addSphere(tailPivot, tailColor, [0.032, 0.022, -0.016], [0.030, 0.054, 0.030], 5, 0.78, [-0.82, 0, -0.28]);

  // 4. Short orange/charcoal legs + flat webbed feet grounded cleanly at Y=0
  const webbedGeo = createWebbedFootGeometry();
  const footMat = createMaterial(footColor, 0.62);
  addCylinder(footLeftPivot, footColor, [0, -0.033, -0.012], 0.015, 0.013, 0.062, 7, 0.65);
  addActorMesh(footLeftPivot, webbedGeo, footMat, [0, -0.059, 0.018]);
  addCylinder(footRightPivot, footColor, [0, -0.033, -0.012], 0.015, 0.013, 0.062, 7, 0.65);
  addActorMesh(footRightPivot, webbedGeo, footMat.clone(), [0, -0.059, 0.018]);

  // 5. Chubby-cheeked Call Duck head + painted blush/panda/caramel/sparkle markings
  const blushAlpha = duckId === 'duck_02_butter' ? 0.56 : hasPandaHead ? 0.16 : 0.42;
  const headTex = getHeadPatternTexture(patternName, bodyColor, accentColor, hasPandaHead, isCaramelClassic, blushAlpha);
  addActorMesh(headPivot, createChubbyHeadGeometry(), createMaterial(bodyColor, 0.76, 0, headTex), [0, 0.072, 0]);

  // 6. Glossy dark eyes with crisp catchlights (catchlights parented so blink scales cleanly)
  const eyeColor = duckId === 'duck_09_starry' ? '#362752' : duckId === 'duck_07_panda' ? '#1E1D22' : '#2D1E18';
  const eyeMaterial = createMaterial(eyeColor, 0.16, 0.04);
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
  const eyeGeo = new THREE.SphereGeometry(1, 8, 6);
  const mainGlintGeo = new THREE.SphereGeometry(1, 5, 4);
  const subGlintGeo = new THREE.SphereGeometry(1, 4, 3);

  const leftEye = addActorMesh(headPivot, eyeGeo, eyeMaterial, [0.070, 0.082, 0.138], [0.027, 0.034, 0.021], [0, 0.42, 0]);
  const rightEye = addActorMesh(headPivot, eyeGeo, eyeMaterial.clone(), [-0.070, 0.082, 0.138], [0.027, 0.034, 0.021], [0, -0.42, 0]);

  const glintL1 = addActorMesh(leftEye, mainGlintGeo, catchlightMat, [-0.28, 0.34, 0.85], [0.34, 0.28, 0.22]);
  const glintL2 = addActorMesh(leftEye, subGlintGeo, catchlightMat, [0.28, -0.30, 0.88], [0.16, 0.14, 0.15]);
  const glintR1 = addActorMesh(rightEye, mainGlintGeo, catchlightMat, [-0.28, 0.34, 0.85], [0.34, 0.28, 0.22]);
  const glintR2 = addActorMesh(rightEye, subGlintGeo, catchlightMat, [0.28, -0.30, 0.88], [0.16, 0.14, 0.15]);
  for (const glint of [glintL1, glintL2, glintR1, glintR2]) glint.userData.blinkHide = true;

  // 7. Wide rounded glossy duck bill + tiny nostrils + gentle lower bill
  const upperBillMat = createMaterial(beakColor, 0.34, 0.02);
  addActorMesh(headPivot, createUpperBillGeometry(), upperBillMat, [0, 0.034, 0.156]);
  addSphere(headPivot, mixHex(beakColor, '#D46A1A', 0.22), [0, 0.015, 0.150], [0.038, 0.010, 0.034], 7, 0.38).name='lowerBill';
  const nostrilColor = mixHex(beakColor, '#3B1E08', 0.55);
  addSphere(headPivot, nostrilColor, [-0.014, 0.044, 0.168], [0.0036, 0.0026, 0.0036], 4, 0.45);
  addSphere(headPivot, nostrilColor, [0.014, 0.044, 0.168], [0.0036, 0.0026, 0.0036], 4, 0.45);

  // 8. Hats, scarves, bows, sprouts, ears, and subtle crown tuft on hatless classic ducks
  const skinHat=new THREE.Group();
  skinHat.name='skinHat';
  headPivot.add(skinHat);
  addDuckHat(bodyGroup, skinHat, skin.hat || 'none', accentColor, bodyColor);
  if (duckId === 'duck_01_snow' || duckId === 'duck_04_sakura' || duckId === 'duck_07_panda' || duckId === 'duck_09_starry') {
    addFeatherTuft(skinHat, bodyColor);
  }

  // 9. Emote halo ring (hidden until 'game' emote)
  const haloGeometry = new THREE.TorusGeometry(0.155, 0.012, 4, 14);
  haloGeometry.rotateX(Math.PI / 2);
  const haloMaterial = new THREE.MeshStandardMaterial({
    color: '#FFE574',
    emissive: '#F7B731',
    emissiveIntensity: 0.8,
    roughness: 0.38,
    metalness: 0.04,
  });
  const haloRing = new THREE.Mesh(haloGeometry, haloMaterial);
  haloRing.position.set(0, 0.565, 0.062);
  haloRing.visible = false;
  haloRing.castShadow = true;
  haloRing.receiveShadow = true;
  bodyGroup.add(haloRing);

  // 10. Ground aura & optional aura extras + ground shadow
  const auraColor = skin.rarity === 'UR' ? '#F43F5E' : skin.rarity === 'SSR' ? '#F59E0B' : '#38BDF8';
  const auraRing = addAuraExtras(root, skin, auraColor);
  addGroundShadow(root);
  batchRig(root,[leftEye,rightEye,haloRing]);

  return {
    root,
    bodyGroup,
    headPivot,
    leftWingPivot,
    rightWingPivot,
    tailPivot,
    footLeftPivot,
    footRightPivot,
    auraRing,
    haloRing,
    duckId,
    baseGlbId,
    isStandee: false,
    facingSign: 1,
    animController: null,
    blinkTargets: [leftEye, rightEye],
  };
}

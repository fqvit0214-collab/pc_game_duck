import * as THREE from 'three';

export type ParticleKind3D =
  | 'stars'
  | 'notes'
  | 'hearts'
  | 'confetti'
  | 'candy'
  | 'splash'
  | 'sparkles';

interface ActiveParticle {
  object: THREE.Object3D;
  material: THREE.Material;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  life: number;
  baseScale: number;
  spin: number;
  flutter: number;
  ring: boolean;
}

const PARTICLE_PALETTES: Record<ParticleKind3D, string[]> = {
  stars: ['#FFF3A6', '#FFD166', '#FFFFFF'],
  notes: ['#70C7FF', '#FF9BC8', '#FFE27A'],
  hearts: ['#FF6F91', '#FF9FB5', '#FF4F81'],
  confetti: ['#FF6B9E', '#5CC8FF', '#FFD166', '#8DDE8A'],
  candy: ['#FFB7D5', '#A9E8FF', '#FFE08A', '#C6B5FF'],
  splash: ['#9BE7FF', '#5CC8FF', '#E7FBFF'],
  sparkles: ['#FFF7A8', '#FFFFFF', '#C7F9FF'],
};

function getPixelRatio(): number {
  return Math.min(2, Math.max(1, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1));
}

function createHiDpiCanvas(width: number, height: number): { canvas: HTMLCanvasElement; context: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas');
  const pixelRatio = getPixelRatio();
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.scale(pixelRatio, pixelRatio);
  return { canvas, context };
}

function drawStar(context: CanvasRenderingContext2D, centerX: number, centerY: number, outerRadius: number, innerRadius: number): void {
  context.beginPath();
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const x = centerX + Math.cos(angle) * radius;
    const y = centerY + Math.sin(angle) * radius;
    if (index === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  context.fill();
}

function drawHeart(context: CanvasRenderingContext2D, centerX: number, centerY: number, size: number): void {
  context.beginPath();
  context.moveTo(centerX, centerY + size * 0.8);
  context.bezierCurveTo(centerX - size * 1.15, centerY + size * 0.05, centerX - size * 0.72, centerY - size * 0.9, centerX, centerY - size * 0.25);
  context.bezierCurveTo(centerX + size * 0.72, centerY - size * 0.9, centerX + size * 1.15, centerY + size * 0.05, centerX, centerY + size * 0.8);
  context.closePath();
  context.fill();
}

function drawNote(context: CanvasRenderingContext2D, centerX: number, centerY: number, color: string, variant: number): void {
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 7;
  context.lineCap = 'round';
  context.beginPath();
  context.moveTo(centerX + (variant % 2 === 0 ? 8 : -4), centerY - 27);
  context.lineTo(centerX + (variant % 2 === 0 ? 8 : -4), centerY + 12);
  context.lineTo(centerX + (variant % 2 === 0 ? 22 : 10), centerY + 2);
  context.stroke();
  context.beginPath();
  context.ellipse(centerX + (variant % 2 === 0 ? 0 : -12), centerY + 17, 12, 8, -0.25, 0, Math.PI * 2);
  context.fill();
}

function drawParticleVector(context: CanvasRenderingContext2D, kind: ParticleKind3D, variant: number, color: string): void {
  const centerX = 64;
  const centerY = 64;
  context.clearRect(0, 0, 128, 128);
  context.save();
  context.shadowColor = `${color}66`;
  context.shadowBlur = 7;
  context.fillStyle = color;
  context.strokeStyle = color;

  if (kind === 'stars') {
    drawStar(context, centerX, centerY, 43, 18);
  } else if (kind === 'notes') {
    drawNote(context, centerX, centerY, color, variant);
  } else if (kind === 'hearts') {
    drawHeart(context, centerX, centerY, 34);
  } else if (kind === 'confetti') {
    context.lineWidth = 8;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(28, 96);
    context.bezierCurveTo(18, 75, 45, 65, 35, 35);
    context.stroke();
    context.beginPath();
    context.moveTo(65, 104);
    context.bezierCurveTo(52, 78, 85, 68, 72, 26);
    context.stroke();
    context.beginPath();
    context.moveTo(98, 94);
    context.bezierCurveTo(87, 70, 112, 57, 101, 32);
    context.stroke();
  } else if (kind === 'candy') {
    context.save();
    context.translate(centerX, centerY);
    context.rotate((variant % 4) * 0.35);
    context.beginPath();
    context.moveTo(0, -40);
    context.lineTo(34, 0);
    context.lineTo(0, 40);
    context.lineTo(-34, 0);
    context.closePath();
    context.fill();
    context.fillStyle = '#FFFFFF88';
    context.fillRect(-5, -29, 10, 58);
    context.restore();
  } else if (kind === 'splash') {
    context.beginPath();
    context.moveTo(centerX, 31);
    context.bezierCurveTo(centerX - 17, 56, centerX - 22, 64, centerX - 22, 78);
    context.arc(centerX, 78, 22, Math.PI, 0, true);
    context.bezierCurveTo(centerX + 22, 64, centerX + 17, 56, centerX, 31);
    context.closePath();
    context.fill();
    context.fillStyle = '#FFFFFF99';
    context.beginPath();
    context.arc(83, 35, 7, 0, Math.PI * 2);
    context.fill();
  } else {
    context.lineWidth = 9;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(centerX, 25);
    context.lineTo(centerX, 103);
    context.moveTo(25, centerY);
    context.lineTo(103, centerY);
    context.stroke();
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(42, 42);
    context.lineTo(86, 86);
    context.moveTo(86, 42);
    context.lineTo(42, 86);
    context.stroke();
  }
  context.restore();
}

function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim() || '…';
  const lines: string[] = [];
  let current = '';
  for (const character of normalized) {
    const candidate = `${current}${character}`;
    if (current && context.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = character;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  if (lines.length <= maxLines) return lines;
  const clipped = lines.slice(0, maxLines);
  let lastLine = clipped[maxLines - 1];
  while (lastLine.length > 1 && context.measureText(`${lastLine}…`).width > maxWidth) lastLine = lastLine.slice(0, -1);
  clipped[maxLines - 1] = `${lastLine}…`;
  return clipped;
}

export class ParticleSystem3D {
  private readonly group = new THREE.Group();
  private readonly textureCache = new Map<string, THREE.CanvasTexture>();
  private readonly active: ActiveParticle[] = [];
  private readonly maxParticles = 180;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.group);
  }

  private getVectorTexture(kind: ParticleKind3D, variant: number): THREE.CanvasTexture {
    const palette = PARTICLE_PALETTES[kind];
    const color = palette[variant % palette.length];
    const cacheKey = `${kind}:${variant % palette.length}`;
    const cachedTexture = this.textureCache.get(cacheKey);
    if (cachedTexture) return cachedTexture;
    const canvasData = createHiDpiCanvas(128, 128);
    const canvas = canvasData?.canvas ?? document.createElement('canvas');
    const context = canvasData?.context ?? canvas.getContext('2d');
    if (context) drawParticleVector(context, kind, variant, color);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.userData = { sharedCache: true };
    texture.needsUpdate = true;
    this.textureCache.set(cacheKey, texture);
    return texture;
  }

  private removeParticle(particle: ActiveParticle): void {
    this.group.remove(particle.object);
    if (particle.object instanceof THREE.Mesh) particle.object.geometry.dispose();
    particle.material.dispose();
  }

  private addSplashRing(x: number, z: number): void {
    if (this.active.length >= this.maxParticles) {
      const oldest = this.active.shift();
      if (oldest) this.removeParticle(oldest);
    }
    const geometry = new THREE.RingGeometry(0.08, 0.105, 24);
    geometry.rotateX(-Math.PI / 2);
    const material = new THREE.MeshBasicMaterial({ color: '#8DDEFF', transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(geometry, material);
    ring.position.set(x, 0.028, z);
    ring.scale.set(0.2, 0.2, 0.2);
    this.group.add(ring);
    this.active.push({
      object: ring,
      material,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      age: 0,
      life: 0.72,
      baseScale: 0.2,
      spin: 0,
      flutter: 0,
      ring: true,
    });
  }

  burst(x: number, y: number, z: number, kind: ParticleKind3D, count = 8): void {
    if (kind === 'splash') this.addSplashRing(x, z);
    const safeCount = Math.max(1, count);
    for (let index = 0; index < safeCount; index += 1) {
      if (this.active.length >= this.maxParticles) {
        const oldest = this.active.shift();
        if (oldest) this.removeParticle(oldest);
      }
      const material = new THREE.SpriteMaterial({
        map: this.getVectorTexture(kind, index),
        transparent: true,
        opacity: 1,
        depthWrite: false,
        depthTest: true,
      });
      const sprite = new THREE.Sprite(material);
      const angle = (index / safeCount) * Math.PI * 2 + Math.random() * 0.45;
      const speed = kind === 'splash' ? 0.4 + Math.random() * 0.4 : 0.75 + Math.random() * 1.15;
      const baseScale = kind === 'splash' ? 0.13 : 0.19 + Math.random() * 0.1;
      sprite.position.set(x + (Math.random() - 0.5) * 0.22, y + Math.random() * 0.12, z + (Math.random() - 0.5) * 0.22);
      sprite.scale.set(baseScale, baseScale, 1);
      this.group.add(sprite);
      this.active.push({
        object: sprite,
        material,
        vx: Math.cos(angle) * speed,
        vy: kind === 'splash' ? 0.65 + Math.random() * 0.42 : 1.05 + Math.random() * 1.15,
        vz: Math.sin(angle) * speed,
        gravity: kind === 'hearts' || kind === 'notes' ? 0.24 : kind === 'splash' ? 1.65 : 1.4,
        age: 0,
        life: kind === 'splash' ? 0.58 + Math.random() * 0.16 : 0.9 + Math.random() * 0.55,
        baseScale,
        spin: (Math.random() - 0.5) * 4.5,
        flutter: kind === 'confetti' ? 8 + Math.random() * 5 : 1.5 + Math.random() * 2.5,
        ring: false,
      });
    }
  }

  update(dt: number): void {
    for (let index = this.active.length - 1; index >= 0; index -= 1) {
      const particle = this.active[index];
      particle.age += dt;
      if (particle.age >= particle.life) {
        this.removeParticle(particle);
        this.active.splice(index, 1);
        continue;
      }

      const progress = particle.age / particle.life;
      if (!particle.ring) {
        particle.vy -= particle.gravity * dt;
        particle.object.position.x += particle.vx * dt;
        particle.object.position.y = Math.max(0.06, particle.object.position.y + particle.vy * dt);
        particle.object.position.z += particle.vz * dt;
        particle.object.rotation.z += particle.spin * dt;
        particle.object.rotation.y += Math.sin(particle.age * particle.flutter) * dt * 0.8;
        const material = particle.material as THREE.SpriteMaterial;
        material.opacity = progress < 0.68 ? 1 : (1 - progress) / 0.32;
        const scale = particle.baseScale * (0.78 + Math.sin(progress * Math.PI) * 0.38);
        particle.object.scale.set(scale, scale, 1);
      } else {
        const ringMaterial = particle.material as THREE.MeshBasicMaterial;
        ringMaterial.opacity = 0.8 * (1 - progress);
        const ringScale = particle.baseScale + progress * 1.35;
        particle.object.scale.set(ringScale, ringScale, ringScale);
      }
    }
  }

  dispose(): void {
    for (const particle of this.active) this.removeParticle(particle);
    this.active.length = 0;
    for (const texture of this.textureCache.values()) texture.dispose();
    this.textureCache.clear();
    this.scene.remove(this.group);
  }
}

export function createNameplateSprite(nickname: string, isLocal: boolean): THREE.Sprite {
  const font = '800 22px "Microsoft YaHei", "PingFang SC", sans-serif';
  const canvasData = createHiDpiCanvas(280, 54);
  const canvas = canvasData?.canvas ?? document.createElement('canvas');
  const context = canvasData?.context ?? canvas.getContext('2d');
  const cleanName = nickname.trim() || '小鸭冒险家';
  if (context) {
    context.font = font;
    const displayName = cleanName.length > 18 ? `${cleanName.slice(0, 17)}…` : cleanName;
    const textWidth = Math.min(240, Math.max(70, context.measureText(displayName).width));
    const width = Math.max(170, Math.min(280, textWidth + 56));
    canvas.width = Math.round(width * getPixelRatio());
    canvas.height = Math.round(54 * getPixelRatio());
    context.setTransform(getPixelRatio(), 0, 0, getPixelRatio(), 0, 0);
    context.clearRect(0, 0, width, 54);
    context.shadowColor = 'rgba(77, 48, 24, 0.22)';
    context.shadowBlur = 6;
    context.shadowOffsetY = 3;
    context.fillStyle = isLocal ? '#FFF8DE' : '#EFFAFF';
    context.beginPath();
    context.roundRect(10, 8, width - 20, 38, 19);
    context.fill();
    context.shadowColor = 'transparent';
    context.lineWidth = 3;
    context.strokeStyle = isLocal ? '#F4A62A' : '#44B8E8';
    context.stroke();
    context.fillStyle = '#4D321F';
    context.font = font;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(displayName, width / 2, 28);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false });
    const sprite = new THREE.Sprite(material);
    const worldHeight = 0.36;
    sprite.scale.set((width / 54) * worldHeight, worldHeight, 1);
    sprite.position.set(0, 1.72, 0);
    sprite.renderOrder = 10;
    return sprite;
  }

  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false }));
  sprite.scale.set(1.9, 0.36, 1);
  sprite.position.set(0, 1.72, 0);
  sprite.renderOrder = 10;
  return sprite;
}

export function createSpeechBubbleSprite(text: string): THREE.Sprite {
  const width = 390;
  const lineHeight = 30;
  const canvasData = createHiDpiCanvas(width, 126);
  const canvas = canvasData?.canvas ?? document.createElement('canvas');
  const context = canvasData?.context ?? canvas.getContext('2d');
  if (context) {
    context.font = '800 22px "Microsoft YaHei", "PingFang SC", sans-serif';
    const lines = wrapText(context, text, width - 54, 2);
    const height = 38 + lines.length * lineHeight;
    canvas.width = Math.round(width * getPixelRatio());
    canvas.height = Math.round((height + 18) * getPixelRatio());
    context.setTransform(getPixelRatio(), 0, 0, getPixelRatio(), 0, 0);
    context.clearRect(0, 0, width, height + 18);
    context.shadowColor = 'rgba(77, 48, 24, 0.25)';
    context.shadowBlur = 7;
    context.shadowOffsetY = 4;
    context.fillStyle = '#FFFDF7';
    context.beginPath();
    context.roundRect(10, 8, width - 20, height - 8, 20);
    context.fill();
    context.shadowColor = 'transparent';
    context.lineWidth = 3;
    context.strokeStyle = '#F2A93B';
    context.stroke();
    context.fillStyle = '#FFFDF7';
    context.beginPath();
    context.moveTo(width / 2 - 16, height - 5);
    context.lineTo(width / 2 + 16, height - 5);
    context.lineTo(width / 2, height + 16);
    context.closePath();
    context.fill();
    context.strokeStyle = '#F2A93B';
    context.lineWidth = 2;
    context.stroke();
    context.fillStyle = '#5A351B';
    context.font = '800 22px "Microsoft YaHei", "PingFang SC", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    lines.forEach((line, index) => context.fillText(line, width / 2, 30 + index * lineHeight));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false });
    const sprite = new THREE.Sprite(material);
    const worldHeight = 0.62;
    sprite.scale.set((width / (height + 18)) * worldHeight, worldHeight, 1);
    sprite.position.set(0, 2.06, 0);
    sprite.renderOrder = 12;
    return sprite;
  }

  const texture = new THREE.CanvasTexture(canvas);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false }));
  sprite.scale.set(2.7, 0.62, 1);
  sprite.position.set(0, 2.06, 0);
  sprite.renderOrder = 12;
  return sprite;
}

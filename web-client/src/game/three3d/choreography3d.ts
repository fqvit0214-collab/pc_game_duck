import * as THREE from 'three';
import { findV2ActionMeta } from '../../constants/catalogV2';
import type { V2ActionKind } from '../../types/game';
import { playEmoteAudio, playSound } from '../../utils/audio';
import { isInPond3D, lerpAngle, normalizeAngle } from './coords3d';
import type { AvatarRig3D, DuckRig3D } from './modelLoader3d';

export type ParticleKind3D =
  | 'stars'
  | 'notes'
  | 'hearts'
  | 'confetti'
  | 'candy'
  | 'splash'
  | 'sparkles';

interface ActiveParticle {
  sprite: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  life: number;
  baseScale: number;
}

const PARTICLE_SYMBOLS: Record<ParticleKind3D, string[]> = {
  stars: ['⭐', '✨', '🌟'],
  notes: ['🎵', '🎶', '💛'],
  hearts: ['💖', '❤️', '💕'],
  confetti: ['🎉', '🎊', '✨', '⭐'],
  candy: ['🧁', '🍬', '✨'],
  splash: ['💧', '🫧'],
  sparkles: ['✨', '🌟', '💫'],
};

export class ParticleSystem3D {
  private readonly group = new THREE.Group();
  private readonly textureCache = new Map<string, THREE.CanvasTexture>();
  private readonly active: ActiveParticle[] = [];
  private readonly maxParticles = 140;

  constructor(private readonly scene: THREE.Scene) {
    this.scene.add(this.group);
  }

  private getSymbolTexture(symbol: string): THREE.CanvasTexture {
    const cached = this.textureCache.get(symbol);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 64, 64);
      ctx.font = '46px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(symbol, 32, 35);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.textureCache.set(symbol, tex);
    return tex;
  }

  burst(x: number, y: number, z: number, kind: ParticleKind3D, count = 8): void {
    const symbols = PARTICLE_SYMBOLS[kind] ?? PARTICLE_SYMBOLS.sparkles;
    for (let i = 0; i < count; i += 1) {
      if (this.active.length >= this.maxParticles) {
        const oldest = this.active.shift();
        if (oldest) {
          this.group.remove(oldest.sprite);
          oldest.sprite.material.dispose();
        }
      }
      const sym = symbols[i % symbols.length];
      const mat = new THREE.SpriteMaterial({
        map: this.getSymbolTexture(sym),
        transparent: true,
        opacity: 1,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + Math.random() * 0.5;
      const spd = kind === 'splash' ? 0.6 + Math.random() * 0.5 : 0.9 + Math.random() * 1.4;
      const scale = kind === 'splash' ? 0.28 : 0.36 + Math.random() * 0.16;
      sprite.position.set(x + (Math.random() - 0.5) * 0.35, y + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.35);
      sprite.scale.set(scale, scale, 1);
      this.group.add(sprite);
      this.active.push({
        sprite,
        vx: Math.cos(ang) * spd,
        vy: kind === 'splash' ? 1.0 + Math.random() * 0.5 : 1.7 + Math.random() * 1.4,
        vz: Math.sin(ang) * spd,
        gravity: kind === 'hearts' || kind === 'notes' ? 0.45 : 2.2,
        age: 0,
        life: kind === 'splash' ? 0.55 : 0.95 + Math.random() * 0.45,
        baseScale: scale,
      });
    }
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i -= 1) {
      const p = this.active[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.group.remove(p.sprite);
        p.sprite.material.dispose();
        this.active.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.sprite.position.x += p.vx * dt;
      p.sprite.position.y = Math.max(0.08, p.sprite.position.y + p.vy * dt);
      p.sprite.position.z += p.vz * dt;
      const u = p.age / p.life;
      p.sprite.material.opacity = u < 0.7 ? 1 : (1 - u) / 0.3;
      const s = p.baseScale * (0.85 + Math.sin(u * Math.PI) * 0.35);
      p.sprite.scale.set(s, s, 1);
    }
  }

  dispose(): void {
    for (const p of this.active) {
      this.group.remove(p.sprite);
      p.sprite.material.dispose();
    }
    this.active.length = 0;
    for (const tex of this.textureCache.values()) {
      tex.dispose();
    }
    this.textureCache.clear();
    this.scene.remove(this.group);
  }
}

export function createNameplateSprite(nickname: string, isLocal: boolean): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 56);
    ctx.fillStyle = isLocal ? 'rgba(255, 251, 235, 0.94)' : 'rgba(240, 249, 255, 0.92)';
    ctx.beginPath();
    ctx.roundRect(16, 8, 224, 40, 20);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isLocal ? '#f59e0b' : '#38bdf8';
    ctx.stroke();

    ctx.fillStyle = '#451a03';
    ctx.font = '800 22px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = nickname.length > 9 ? `${nickname.slice(0, 8)}…` : nickname;
    ctx.fillText(label, 128, 29);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.9, 0.42, 1);
  sprite.position.set(0, 1.84, 0);
  sprite.renderOrder = 10;
  return sprite;
}

export function createSpeechBubbleSprite(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 84;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 360, 84);
    ctx.fillStyle = 'rgba(255, 254, 248, 0.97)';
    ctx.beginPath();
    ctx.roundRect(12, 8, 336, 58, 24);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#f59e0b';
    ctx.stroke();

    // Pointer triangle
    ctx.fillStyle = 'rgba(255, 254, 248, 0.97)';
    ctx.beginPath();
    ctx.moveTo(168, 64);
    ctx.lineTo(192, 64);
    ctx.lineTo(180, 78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#5c2d0c';
    ctx.font = '800 24px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const clean = text.length > 14 ? `${text.slice(0, 13)}…` : text;
    ctx.fillText(clean, 180, 38);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.85, 0.66, 1);
  sprite.position.set(0, 2.25, 0);
  sprite.renderOrder = 12;
  return sprite;
}

export interface EmoteRuntimeState {
  id: string;
  v2Kind?: V2ActionKind;
  v2ActionId?: string;
  startedAt: number;
  durationMs: number;
  quackCount: number;
  particleTick: number;
}

export interface Actor3D {
  userId: string;
  nickname: string;
  isLocal: boolean;
  avatarId: string;
  duckId: string;
  avatarRig: AvatarRig3D;
  duckRig: DuckRig3D;
  nameplate: THREE.Sprite;
  bubble: THREE.Sprite | null;
  hitbox: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  walkPhase: number;
  duckX: number;
  duckZ: number;
  duckVx: number;
  duckVz: number;
  duckYaw: number;
  duckPhase: number;
  duckSwimming: boolean;
  splashCooldown: number;
  emote: EmoteRuntimeState | null;
  lastV2Action: { kind: V2ActionKind; id: string } | null;
}

function buildMiniProp(kind: 'gamepad' | 'cupcake'): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'gamepad') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.1),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4 })
    );
    const btnA = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#ff6b9e', roughness: 0.3 })
    );
    btnA.position.set(0.09, 0.02, 0.055);
    const btnB = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#ffe066', roughness: 0.3 })
    );
    btnB.position.set(-0.09, 0.02, 0.055);
    g.add(body, btnA, btnB);
  } else {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.08, 0.14, 10),
      new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.7 })
    );
    const cream = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 10, 8),
      new THREE.MeshStandardMaterial({ color: '#ffc2d4', roughness: 0.55 })
    );
    cream.position.y = 0.1;
    const berry = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 })
    );
    berry.position.y = 0.21;
    g.add(cup, cream, berry);
  }
  return g;
}

function clearPropGroup(propGroup: THREE.Group): void {
  while (propGroup.children.length > 0) {
    const ch = propGroup.children[0];
    propGroup.remove(ch);
  }
  propGroup.visible = false;
}

export function clearBubble3D(actor: Actor3D): void {
  if (actor.bubble) {
    actor.avatarRig.root.remove(actor.bubble);
    const mat = actor.bubble.material as THREE.SpriteMaterial;
    if (mat.map) mat.map.dispose();
    mat.dispose();
    actor.bubble = null;
  }
}

export function setBubble3D(actor: Actor3D, text: string): void {
  clearBubble3D(actor);
  const sprite = createSpeechBubbleSprite(text);
  actor.avatarRig.root.add(sprite);
  actor.bubble = sprite;
}

export function cancelEmote3D(actor: Actor3D): void {
  if (!actor.emote && !actor.bubble) return;
  actor.emote = null;
  clearBubble3D(actor);
  clearPropGroup(actor.avatarRig.propGroup);
  if (actor.duckRig.haloRing) {
    actor.duckRig.haloRing.visible = false;
  }
  // Reset pose cleanly
  actor.avatarRig.bodyGroup.position.set(0, 0, 0);
  actor.avatarRig.bodyGroup.rotation.set(0, 0, 0);
  actor.avatarRig.leftArmPivot.rotation.set(0, 0, 0);
  actor.avatarRig.rightArmPivot.rotation.set(0, 0, 0);
  actor.avatarRig.headPivot.rotation.set(0, 0, 0);
  actor.duckRig.bodyGroup.position.set(0, 0, 0);
  actor.duckRig.bodyGroup.rotation.set(0, 0, 0);
  actor.duckRig.headPivot.rotation.set(0, 0, 0);
  actor.duckRig.leftWingPivot.rotation.set(0, 0, 0);
  actor.duckRig.rightWingPivot.rotation.set(0, 0, 0);
}

export function startDualEmote3D(
  actor: Actor3D,
  rawEmoteId: string,
  text: string,
  particles: ParticleSystem3D,
  playAudio: boolean
): void {
  cancelEmote3D(actor);
  const emoteId = rawEmoteId === 'heart' ? 'love' : rawEmoteId;
  const durations: Record<string, number> = {
    wave: 2400,
    quack: 2400,
    love: 2400,
    game: 2600,
    shop: 2400,
    happy: 1900,
  };
  const durationMs = durations[emoteId] ?? 2200;

  actor.emote = {
    id: emoteId,
    startedAt: performance.now(),
    durationMs,
    quackCount: 0,
    particleTick: 0,
  };

  setBubble3D(actor, text);

  if (emoteId === 'game') {
    actor.avatarRig.propGroup.add(buildMiniProp('gamepad'));
    actor.avatarRig.propGroup.visible = true;
    if (actor.duckRig.haloRing) actor.duckRig.haloRing.visible = true;
    particles.burst(actor.x, 1.35, actor.z, 'confetti', 12);
  } else if (emoteId === 'shop') {
    actor.avatarRig.propGroup.add(buildMiniProp('cupcake'));
    actor.avatarRig.propGroup.visible = true;
    particles.burst(actor.x, 1.2, actor.z, 'candy', 10);
  } else if (emoteId === 'love') {
    particles.burst(actor.x, 1.25, actor.z, 'hearts', 12);
  } else if (emoteId === 'quack') {
    particles.burst(actor.duckX, 0.75, actor.duckZ, 'notes', 8);
  } else if (emoteId === 'wave') {
    particles.burst(actor.x, 1.3, actor.z, 'stars', 10);
  } else {
    particles.burst(actor.x, 1.2, actor.z, 'sparkles', 8);
  }

  if (playAudio) {
    playEmoteAudio(emoteId);
  }
}

export function startV2Action3D(
  actor: Actor3D,
  kind: V2ActionKind,
  id: string,
  particles: ParticleSystem3D
): void {
  const meta = findV2ActionMeta(kind, id);
  if (!meta) return;
  cancelEmote3D(actor);

  actor.lastV2Action = { kind, id };
  actor.emote = {
    id: `${kind}:${id}`,
    v2Kind: kind,
    v2ActionId: id,
    startedAt: performance.now(),
    durationMs: 2200,
    quackCount: 0,
    particleTick: 0,
  };

  setBubble3D(actor, `${meta.icon} ${meta.label}`);

  const pKind: ParticleKind3D =
    kind === 'combos'
      ? id.includes('hug') || id.includes('pet')
        ? 'hearts'
        : 'confetti'
      : kind === 'duckExpr' || kind === 'duckAct'
      ? 'notes'
      : 'stars';
  particles.burst(actor.x, 1.2, actor.z, pKind, 10);
}

export function updateActorAnimation3D(
  actor: Actor3D,
  elapsedSec: number,
  dt: number,
  particles: ParticleSystem3D,
  remoteDuckTarget?: { x: number; z: number; yaw?: number },
  cameraOrbitYaw = 0
): void {
  const now = performance.now();
  const av = actor.avatarRig;
  const dk = actor.duckRig;

  // Aura ring subtle rotation
  if (av.auraRing) av.auraRing.rotation.z = elapsedSec * 1.1;
  if (dk.auraRing) dk.auraRing.rotation.z = -elapsedSec * 1.5;

  // Check if active emote expired
  if (actor.emote && now - actor.emote.startedAt >= actor.emote.durationMs) {
    cancelEmote3D(actor);
  }

  // 1. Update Call Duck follow position (spring-damper unless overridden by choreography or remote sync)
  let choreoDuckOverride = false;
  if (actor.emote) {
    const u = Math.min(1, (now - actor.emote.startedAt) / actor.emote.durationMs);
    const emId = actor.emote.id;
    const sinYaw = Math.sin(actor.yaw);
    const cosYaw = Math.cos(actor.yaw);

    if (emId === 'wave') {
      // Kid turns slightly toward camera (+Z) and waves right hand happily
      av.bodyGroup.rotation.z = Math.sin(u * Math.PI * 6) * 0.08;
      av.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 4)) * 0.06;
      av.rightArmPivot.rotation.z = -2.35 + Math.sin(u * Math.PI * 10) * 0.45;
      av.rightArmPivot.rotation.x = -0.35;
      av.leftArmPivot.rotation.z = 0.25;
      av.headPivot.rotation.z = Math.sin(u * Math.PI * 6) * 0.1;

      // Duck sprints to front-right of owner, spins 360° while flapping wings
      choreoDuckOverride = true;
      const targetX = actor.x + sinYaw * 0.85 + cosYaw * 0.55;
      const targetZ = actor.z + cosYaw * 0.85 - sinYaw * 0.55;
      actor.duckX += (targetX - actor.duckX) * Math.min(1, dt * 8);
      actor.duckZ += (targetZ - actor.duckZ) * Math.min(1, dt * 8);
      actor.duckYaw = normalizeAngle(actor.yaw + u * Math.PI * 4);
      dk.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 6)) * 0.14;
      dk.leftWingPivot.rotation.z = 0.55 + Math.sin(u * Math.PI * 18) * 0.45;
      dk.rightWingPivot.rotation.z = -0.55 - Math.sin(u * Math.PI * 18) * 0.45;
      if (u > 0.45 && actor.emote.particleTick === 0) {
        actor.emote.particleTick = 1;
        particles.burst(actor.duckX, 0.7, actor.duckZ, 'stars', 6);
      }
    } else if (emId === 'quack') {
      // Kid crouches slightly and claps hands rhythmically
      const clap = Math.abs(Math.sin(u * Math.PI * 6));
      av.bodyGroup.position.y = -0.07 + clap * 0.05;
      av.bodyGroup.rotation.x = 0.18;
      av.leftArmPivot.rotation.x = -0.95;
      av.rightArmPivot.rotation.x = -0.95;
      av.leftArmPivot.rotation.y = -0.35 - clap * 0.32;
      av.rightArmPivot.rotation.y = 0.35 + clap * 0.32;
      av.headPivot.rotation.x = Math.sin(u * Math.PI * 6) * 0.1;

      // Duck tilts head up & hops 3 times with synchronized quacks
      const hopPhase = u * 3;
      const hopIdx = Math.floor(hopPhase);
      const hopFrac = hopPhase - hopIdx;
      dk.bodyGroup.position.y = Math.sin(hopFrac * Math.PI) * 0.28;
      dk.headPivot.rotation.x = -0.35 * Math.sin(hopFrac * Math.PI);
      dk.leftWingPivot.rotation.z = 0.65 * Math.sin(hopFrac * Math.PI);
      dk.rightWingPivot.rotation.z = -0.65 * Math.sin(hopFrac * Math.PI);
      if (hopIdx >= actor.emote.quackCount && actor.emote.quackCount < 3) {
        actor.emote.quackCount = hopIdx + 1;
        particles.burst(actor.duckX, 0.72, actor.duckZ, 'notes', 5);
        if (actor.isLocal && actor.emote.quackCount > 1) {
          playSound('quack');
        }
      }
    } else if (emId === 'love') {
      // Kid leans forward opening both arms wide in hug pose
      av.bodyGroup.position.y = -0.04;
      av.bodyGroup.rotation.x = 0.22;
      av.leftArmPivot.rotation.x = -0.85;
      av.rightArmPivot.rotation.x = -0.85;
      av.leftArmPivot.rotation.z = 0.55 + Math.sin(u * Math.PI * 6) * 0.15;
      av.rightArmPivot.rotation.z = -0.55 - Math.sin(u * Math.PI * 6) * 0.15;
      av.headPivot.rotation.z = Math.sin(u * Math.PI * 4) * 0.12;

      // Duck rushes close to owner's feet and nuzzles left-right
      choreoDuckOverride = true;
      const nuzzle = Math.sin(u * Math.PI * 8) * 0.22;
      const targetX = actor.x + sinYaw * 0.48 + cosYaw * nuzzle;
      const targetZ = actor.z + cosYaw * 0.48 - sinYaw * nuzzle;
      actor.duckX += (targetX - actor.duckX) * Math.min(1, dt * 10);
      actor.duckZ += (targetZ - actor.duckZ) * Math.min(1, dt * 10);
      actor.duckYaw = normalizeAngle(actor.yaw + Math.PI + Math.sin(u * Math.PI * 8) * 0.35);
      dk.bodyGroup.rotation.z = Math.sin(u * Math.PI * 8) * 0.22;
      dk.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 6)) * 0.08;
      if (u > 0.4 && actor.emote.particleTick === 0) {
        actor.emote.particleTick = 1;
        particles.burst(actor.x, 1.1, actor.z, 'hearts', 10);
      }
    } else if (emId === 'game') {
      // Kid jumps excitedly holding mini gamepad & jogging feet
      av.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 6)) * 0.22;
      av.leftArmPivot.rotation.x = -1.65;
      av.rightArmPivot.rotation.x = -1.65;
      av.leftLegPivot.rotation.x = Math.sin(u * Math.PI * 12) * 0.45;
      av.rightLegPivot.rotation.x = -Math.sin(u * Math.PI * 12) * 0.45;
      av.propGroup.position.set(0, 1.15 + Math.sin(u * Math.PI * 6) * 0.12, 0.24);
      av.propGroup.rotation.y = elapsedSec * 2.5;

      // Duck with glowing golden halo orbits swiftly around owner
      choreoDuckOverride = true;
      const orbitAng = actor.yaw + u * Math.PI * 2;
      const orbitR = 1.25;
      const targetX = actor.x + Math.sin(orbitAng) * orbitR;
      const targetZ = actor.z + Math.cos(orbitAng) * orbitR;
      actor.duckX += (targetX - actor.duckX) * Math.min(1, dt * 14);
      actor.duckZ += (targetZ - actor.duckZ) * Math.min(1, dt * 14);
      actor.duckYaw = normalizeAngle(orbitAng + Math.PI / 2);
      dk.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 12)) * 0.12;
      dk.leftWingPivot.rotation.z = 0.5 + Math.sin(u * Math.PI * 20) * 0.35;
      dk.rightWingPivot.rotation.z = -0.5 - Math.sin(u * Math.PI * 20) * 0.35;
      if (Math.floor(u * 4) > actor.emote.particleTick) {
        actor.emote.particleTick = Math.floor(u * 4);
        particles.burst(actor.duckX, 0.55, actor.duckZ, 'confetti', 5);
      }
    } else if (emId === 'shop') {
      // Kid holds up mini cupcake/basket showing it off
      av.bodyGroup.rotation.y = Math.sin(u * Math.PI * 2) * 0.35;
      av.leftArmPivot.rotation.x = -1.25;
      av.rightArmPivot.rotation.x = -1.25;
      av.propGroup.position.set(0, 0.96 + Math.sin(u * Math.PI * 4) * 0.06, 0.38);
      av.propGroup.rotation.y = elapsedSec * 1.8;

      // Duck pitter-patters in an excited spin
      actor.duckYaw = normalizeAngle(actor.duckYaw + dt * 9.5);
      dk.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 10)) * 0.1;
      dk.footLeftPivot.rotation.x = Math.sin(u * Math.PI * 20) * 0.5;
      dk.footRightPivot.rotation.x = -Math.sin(u * Math.PI * 20) * 0.5;
      dk.headPivot.rotation.z = Math.sin(u * Math.PI * 8) * 0.15;
      if (u > 0.5 && actor.emote.particleTick === 0) {
        actor.emote.particleTick = 1;
        particles.burst(actor.x, 1.15, actor.z, 'candy', 8);
      }
    } else {
      // v2.0 5-tab expressions/actions & 'happy'
      const v2Kind = actor.emote.v2Kind;
      const v2Act = actor.emote.v2ActionId || '';
      if (v2Kind === 'duckAct' || v2Kind === 'duckExpr') {
        dk.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 6)) * 0.22;
        if (v2Act === 'spin' || v2Act === 'dance') {
          actor.duckYaw = normalizeAngle(actor.duckYaw + dt * 10);
        }
        dk.leftWingPivot.rotation.z = 0.55 + Math.sin(u * Math.PI * 14) * 0.4;
        dk.rightWingPivot.rotation.z = -0.55 - Math.sin(u * Math.PI * 14) * 0.4;
        av.headPivot.rotation.z = Math.sin(u * Math.PI * 4) * 0.1;
      } else {
        av.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 5)) * 0.18;
        av.bodyGroup.rotation.y = v2Act === 'spin' || v2Act === 'combo_dance' ? u * Math.PI * 2 : 0;
        av.leftArmPivot.rotation.z = 1.6 + Math.sin(u * Math.PI * 8) * 0.35;
        av.rightArmPivot.rotation.z = -1.6 - Math.sin(u * Math.PI * 8) * 0.35;
        dk.bodyGroup.position.y = Math.abs(Math.sin(u * Math.PI * 6)) * 0.16;
        dk.leftWingPivot.rotation.z = 0.45 + Math.sin(u * Math.PI * 14) * 0.35;
        dk.rightWingPivot.rotation.z = -0.45 - Math.sin(u * Math.PI * 14) * 0.35;
      }
    }
  } else {
    // 2. Normal Walk & Idle Gait for Avatar (zero sliding/jitter on stop)
    const isWalking = actor.speed > 0.12;
    if (isWalking) {
      actor.walkPhase += dt * Math.max(0.8, actor.speed * 0.18);
      const t = actor.walkPhase * 10;
      av.bodyGroup.position.y = Math.abs(Math.sin(t)) * 0.08;
      av.bodyGroup.rotation.z = Math.sin(t) * 0.06;
      av.bodyGroup.rotation.x = 0.05;
      av.bodyGroup.rotation.y = 0;
      av.leftLegPivot.rotation.x = Math.sin(t) * 0.58;
      av.rightLegPivot.rotation.x = -Math.sin(t) * 0.58;
      av.leftArmPivot.rotation.x = -Math.sin(t) * 0.48;
      av.rightArmPivot.rotation.x = Math.sin(t) * 0.48;
      av.leftArmPivot.rotation.z = 0;
      av.rightArmPivot.rotation.z = 0;
      av.leftArmPivot.rotation.y = 0;
      av.rightArmPivot.rotation.y = 0;
      av.headPivot.rotation.set(0, 0, Math.sin(t) * 0.04);
    } else {
      const relax = Math.min(1, dt * 10);
      const idleBreath = Math.sin(elapsedSec * 2.4 + (actor.isLocal ? 0 : 1.7)) * 0.015;
      av.bodyGroup.position.y += (idleBreath - av.bodyGroup.position.y) * relax;
      av.bodyGroup.rotation.x *= 1 - relax;
      av.bodyGroup.rotation.y *= 1 - relax;
      av.bodyGroup.rotation.z *= 1 - relax;
      av.leftLegPivot.rotation.x *= 1 - relax;
      av.rightLegPivot.rotation.x *= 1 - relax;
      av.leftArmPivot.rotation.x *= 1 - relax;
      av.rightArmPivot.rotation.x *= 1 - relax;
      av.leftArmPivot.rotation.y *= 1 - relax;
      av.rightArmPivot.rotation.y *= 1 - relax;
      av.leftArmPivot.rotation.z *= 1 - relax;
      av.rightArmPivot.rotation.z *= 1 - relax;
      av.headPivot.rotation.x *= 1 - relax;
      av.headPivot.rotation.z += (Math.sin(elapsedSec * 1.6) * 0.035 - av.headPivot.rotation.z) * relax;
    }
  }

  // 3. Call Duck Spring-Damper Follow (when not overridden by dual-emote choreography)
  if (!choreoDuckOverride) {
    let targetDuckX: number;
    let targetDuckZ: number;
    if (remoteDuckTarget) {
      targetDuckX = remoteDuckTarget.x;
      targetDuckZ = remoteDuckTarget.z;
    } else {
      // Owner left-rear offset (-0.95m left, +0.85m rear) in owner facing frame (+Z forward)
      const sinY = Math.sin(actor.yaw);
      const cosY = Math.cos(actor.yaw);
      targetDuckX = actor.x + cosY * 0.95 - sinY * 0.85;
      targetDuckZ = actor.z - sinY * 0.95 - cosY * 0.85;
    }

    const dx = targetDuckX - actor.duckX;
    const dz = targetDuckZ - actor.duckZ;
    const dist = Math.hypot(dx, dz);

    if (dist > 12.0) {
      // Teleport snap
      actor.duckX = targetDuckX;
      actor.duckZ = targetDuckZ;
      actor.duckVx = 0;
      actor.duckVz = 0;
      actor.duckYaw = actor.yaw;
    } else {
      // Spring-damper integration
      const stiffness = 30.0;
      const damping = 9.2;
      actor.duckVx += (dx * stiffness - actor.duckVx * damping) * dt;
      actor.duckVz += (dz * stiffness - actor.duckVz * damping) * dt;
      const dSpd = Math.hypot(actor.duckVx, actor.duckVz);
      if (dSpd > 12.5) {
        actor.duckVx = (actor.duckVx / dSpd) * 12.5;
        actor.duckVz = (actor.duckVz / dSpd) * 12.5;
      }
      if (dist < 0.04 && dSpd < 0.08) {
        actor.duckVx = 0;
        actor.duckVz = 0;
      } else {
        actor.duckX += actor.duckVx * dt;
        actor.duckZ += actor.duckVz * dt;
      }
    }

    const duckSpeed = Math.hypot(actor.duckVx, actor.duckVz);
    const duckRunning = dist > 0.35 || duckSpeed > 0.45;
    if (duckRunning && duckSpeed > 0.15) {
      const moveYaw = Math.atan2(actor.duckVx, actor.duckVz);
      actor.duckYaw = lerpAngle(actor.duckYaw, moveYaw, 1 - Math.exp(-12 * dt));
    } else {
      // Settle facing owner's heading (or explicit remote duckYaw)
      const settleYaw = remoteDuckTarget?.yaw ?? actor.yaw;
      actor.duckYaw = lerpAngle(actor.duckYaw, settleYaw, 1 - Math.exp(-10 * dt));
    }

    // Duck Swimming / Wading in Lotus Pond OR Normal Waddle / Idle
    actor.duckSwimming = isInPond3D(actor.duckX, actor.duckZ);
    if (!actor.emote) {
      if (actor.duckSwimming) {
        dk.bodyGroup.position.y = 0.09 + Math.sin(elapsedSec * 4.5) * 0.035;
        dk.bodyGroup.rotation.z = Math.sin(elapsedSec * 3.5) * 0.06;
        dk.leftWingPivot.rotation.z = 0.25 + Math.sin(elapsedSec * 7) * 0.15;
        dk.rightWingPivot.rotation.z = -0.25 - Math.sin(elapsedSec * 7) * 0.15;
        dk.footLeftPivot.rotation.x = Math.sin(elapsedSec * 12) * 0.45;
        dk.footRightPivot.rotation.x = -Math.sin(elapsedSec * 12) * 0.45;
        actor.splashCooldown -= dt;
        if (actor.splashCooldown <= 0) {
          actor.splashCooldown = 0.55;
          particles.burst(actor.duckX, 0.22, actor.duckZ, 'splash', 2);
        }
      } else if (duckRunning) {
        actor.duckPhase += dt * Math.max(1.2, duckSpeed * 0.32);
        const dtWave = actor.duckPhase * 16;
        dk.bodyGroup.position.y = Math.abs(Math.sin(dtWave)) * 0.06;
        dk.bodyGroup.rotation.z = Math.sin(dtWave) * 0.09;
        dk.footLeftPivot.rotation.x = Math.sin(dtWave) * 0.55;
        dk.footRightPivot.rotation.x = -Math.sin(dtWave) * 0.55;
        dk.leftWingPivot.rotation.z = 0.18 + Math.abs(Math.sin(dtWave)) * 0.25;
        dk.rightWingPivot.rotation.z = -0.18 - Math.abs(Math.sin(dtWave)) * 0.25;
        dk.headPivot.rotation.x = 0;
        dk.tailPivot.rotation.y = Math.sin(dtWave) * 0.2;
      } else {
        // Cute idle breathing: gentle head nod & occasional tail wag
        const relax = Math.min(1, dt * 10);
        dk.bodyGroup.position.y += (Math.sin(elapsedSec * 3.0) * 0.012 - dk.bodyGroup.position.y) * relax;
        dk.bodyGroup.rotation.z *= 1 - relax;
        dk.footLeftPivot.rotation.x *= 1 - relax;
        dk.footRightPivot.rotation.x *= 1 - relax;
        dk.leftWingPivot.rotation.z *= 1 - relax;
        dk.rightWingPivot.rotation.z *= 1 - relax;
        dk.headPivot.rotation.x = Math.sin(elapsedSec * 2.2) * 0.065;
        const wagPulse = Math.max(0, Math.sin(elapsedSec * 0.9) - 0.65) * 3.0;
        dk.tailPivot.rotation.y = Math.sin(elapsedSec * 16) * 0.35 * wagPulse;
      }
    }
  }

  // 4. Sync world transforms (camera-facing Paper-Mario standee vs full 3D rigged GLB)
  av.root.position.set(actor.x, 0, actor.z);
  if (av.isStandee) {
    av.root.rotation.y = cameraOrbitYaw;
    const relX = Math.sin(actor.yaw - cameraOrbitYaw);
    if (actor.speed > 0.12 && Math.abs(relX) > 0.22) {
      av.facingSign = relX < 0 ? -1 : 1;
    }
    if (av.standeeMesh && av.standeeBaseWidth) {
      const targetScaleX = av.standeeBaseWidth * av.facingSign;
      av.standeeMesh.scale.x += (targetScaleX - av.standeeMesh.scale.x) * Math.min(1, dt * 16);
    }
    const bounce = actor.speed > 0.12 ? Math.abs(Math.sin(actor.walkPhase * 10)) * 0.045 : Math.sin(elapsedSec * 2.4) * 0.015;
    av.bodyGroup.scale.set(1 - bounce * 0.5, 1 + bounce, 1);
  } else {
    av.root.rotation.y = actor.yaw;
    if (av.animController) {
      let targetState: 'idle' | 'walk' | 'run' | 'jump' | 'wave' = 'idle';
      let timeScale = 1.0;
      if (actor.emote) {
        const em = actor.emote.id;
        targetState = em === 'game' || em === 'quack' ? 'jump' : 'wave';
      } else if (actor.speed > 0.12) {
        targetState = 'walk';
        timeScale = Math.max(0.85, Math.min(1.5, actor.speed / 6.5));
      }
      av.bodyGroup.position.set(0, 0, 0);
      av.bodyGroup.rotation.set(0, 0, 0);
      av.animController.setState(targetState, 0.18, timeScale);
      av.animController.update(dt);
    }
  }

  dk.root.position.set(actor.duckX, 0, actor.duckZ);
  if (dk.isStandee) {
    dk.root.rotation.y = cameraOrbitYaw;
    const relDuckX = Math.sin(actor.duckYaw - cameraOrbitYaw);
    if (Math.abs(relDuckX) > 0.2) {
      dk.facingSign = relDuckX < 0 ? -1 : 1;
    }
    if (dk.standeeMesh && dk.standeeBaseWidth) {
      const targetScaleX = dk.standeeBaseWidth * dk.facingSign;
      dk.standeeMesh.scale.x += (targetScaleX - dk.standeeMesh.scale.x) * Math.min(1, dt * 16);
    }
    const duckBounce = Math.abs(Math.sin(elapsedSec * 3.0)) * 0.025;
    dk.bodyGroup.scale.set(1 - duckBounce * 0.5, 1 + duckBounce, 1);
  } else {
    dk.root.rotation.y = actor.duckYaw;
    if (dk.animController) {
      const duckSpd = Math.hypot(actor.duckVx, actor.duckVz);
      let duckState: 'idle' | 'walk' | 'run' | 'jump' | 'wave' = 'idle';
      let timeScale = 1.0;
      if (actor.emote) {
        duckState = actor.emote.id === 'quack' || actor.emote.id === 'game' ? 'jump' : 'wave';
      } else if (duckSpd > 0.35) {
        duckState = 'walk';
        timeScale = Math.max(0.9, Math.min(1.6, duckSpd / 5.0));
      }
      dk.bodyGroup.position.set(0, actor.duckSwimming ? 0.08 : 0, 0);
      dk.bodyGroup.rotation.set(0, 0, 0);
      dk.animController.setState(duckState, 0.16, timeScale);
      dk.animController.update(dt);
    }
  }
}

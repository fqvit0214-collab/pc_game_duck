import * as THREE from 'three';
import { DUCK_SKINS_V2 } from '../../../constants/catalogV2';
import { findSmoothPath, isWalkableWorld } from '../../pathfinding';
import { isInPond3D, world2DTo3D, world3DTo2D, lerpAngle } from '../coords3d';
import { groundHeightAt3D } from '../world/ground3d';
import { buildDuckProceduralRig, type ProceduralDuckRig3D } from './duckProcedural3d';
import { createNameplateSprite, createSpeechBubbleSprite, type ParticleSystem3D } from './particles3d';
import { NPC_DEFS } from './npcs3d';
import { disposeObjectTree } from '../sceneWorld3d';

export interface WildDuckInfo {
  id: string;
  name: string;
  skinId: string;
  skinLabel: string;
  x2D: number;
  y2D: number;
}

interface WildRuntime {
  info: WildDuckInfo;
  rig: ProceduralDuckRig3D;
  hitbox: THREE.Mesh;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  bornAt: number;
  phase: number;
  bubble: THREE.Sprite | null;
  bubbleUntil: number;
  nextBubbleAt: number;
  nextWanderAt: number;
  removing: boolean;
  removeStart: number;
}

export interface WildDucklings3DResult {
  hitboxes: THREE.Mesh[];
  update: (elapsedSec: number, dt: number, playerX: number, playerZ: number) => void;
  dispose: () => void;
}

const NAMES = ['豆豆', '绒绒', '雪球', '布丁', '糯米', '团子', '奶糖', '芒果', '泡泡', '芝麻'];
const SPAWN_FIRST_SEC = 15;
const SPAWN_EVERY_SEC = 70;
const MAX_ALIVE = 3;
const LIFE_SEC = 160;
const BABY_SCALE = 0.55;

const registry = new Map<string, WildRuntime>();
let particlesRef: ParticleSystem3D | null = null;
let seq = 0;

export function getWildDuckInfo(id: string): WildDuckInfo | null {
  return registry.get(id)?.info ?? null;
}

export function listWildDucks(): WildDuckInfo[] {
  return Array.from(registry.values()).filter((r) => !r.removing).map((r) => r.info);
}

export function showWildBubble(id: string, text: string): void {
  const rt = registry.get(id);
  if (!rt) return;
  if (rt.bubble) {
    rt.rig.root.remove(rt.bubble);
    rt.bubble.material.map?.dispose();
    rt.bubble.material.dispose();
  }
  const bubble = createSpeechBubbleSprite(text);
  bubble.position.set(0, 2.7, 0);
  rt.rig.root.add(bubble);
  rt.bubble = bubble;
  rt.bubbleUntil = performance.now() / 1000 + 3.2;
}

export function adoptWildDuckVisual(id: string): void {
  const rt = registry.get(id);
  if (!rt || rt.removing) return;
  particlesRef?.burst(rt.rig.root.position.x, 0.9, rt.rig.root.position.z, 'hearts', 14);
  rt.removing = true;
  rt.removeStart = performance.now() / 1000;
}

export function buildWildDucklings3D(
  scene: THREE.Scene,
  particles: ParticleSystem3D,
  onSpawn?: (name: string) => void,
  residents = NPC_DEFS
): WildDucklings3DResult {
  particlesRef = particles;
  const group = new THREE.Group();
  group.name = 'WildDucklings';
  scene.add(group);
  const hitboxes: THREE.Mesh[] = [];
  const runtimes: WildRuntime[] = [];
  let disposed = false;
  let nextSpawnAt = SPAWN_FIRST_SEC;

  const removeRuntime = (rt: WildRuntime): void => {
    group.remove(rt.rig.root);
    disposeObjectTree(rt.rig.root);
    const idx = hitboxes.indexOf(rt.hitbox);
    if (idx >= 0) hitboxes.splice(idx, 1);
    const ridx = runtimes.indexOf(rt);
    if (ridx >= 0) runtimes.splice(ridx, 1);
    registry.delete(rt.info.id);
  };

  const trySpawn = (elapsedSec: number, playerX: number, playerZ: number): void => {
    if (runtimes.filter((r) => !r.removing).length >= MAX_ALIVE) return;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const x2 = 160 + Math.random() * 2080;
      const y2 = 200 + Math.random() * 1280;
      if (!isWalkableWorld(x2, y2) || !findSmoothPath(playerX*20+1200,playerZ*20+812,x2,y2).length) continue;
      const p3 = world2DTo3D(x2, y2);
      if (isInPond3D(p3.x, p3.z)) continue;
      if (Math.hypot(p3.x, p3.z) < 6) continue;
      if (Math.hypot(p3.x - playerX, p3.z - playerZ) < 8) continue;
      if (residents.some((n) => { const n3 = world2DTo3D(n.x, n.y); return Math.hypot(n3.x - p3.x, n3.z - p3.z) < 3; })) continue;
      const skin = DUCK_SKINS_V2[Math.floor(Math.random() * DUCK_SKINS_V2.length)];
      const name = NAMES[Math.floor(Math.random() * NAMES.length)];
      seq += 1;
      const id = 'wild_' + seq;
      const rig = buildDuckProceduralRig(skin.id, '');
      rig.root.scale.setScalar(0.01);
      rig.root.position.set(p3.x, groundHeightAt3D(p3.x, p3.z), p3.z);
      rig.root.rotation.y = Math.random() * Math.PI * 2;
      const nameplate = createNameplateSprite(name + '·鸭鸭宝宝', false);
      nameplate.position.set(0, 2.3, 0);
      rig.root.add(nameplate);
      const hitbox = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, 1.1, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitbox.position.y = 0.55;
      hitbox.userData = { wildDuckId: id, wildX2D: x2, wildY2D: y2 };
      rig.root.add(hitbox);
      group.add(rig.root);
      hitboxes.push(hitbox);
      const info: WildDuckInfo = { id, name, skinId: skin.id, skinLabel: skin.name, x2D: Math.round(x2), y2D: Math.round(y2) };
      const rt: WildRuntime = {
        info, rig, hitbox, homeX: p3.x, homeZ: p3.z, targetX: p3.x, targetZ: p3.z,
        bornAt: elapsedSec, phase: Math.random() * 6, bubble: null, bubbleUntil: 0,
        nextBubbleAt: elapsedSec + 3, nextWanderAt: elapsedSec + 2, removing: false, removeStart: 0,
      };
      runtimes.push(rt);
      registry.set(id, rt);
      onSpawn?.(name);
      return;
    }
  };

  const update = (elapsedSec: number, dt: number, playerX: number, playerZ: number): void => {
    if (disposed) return;
    if (elapsedSec >= nextSpawnAt) {
      nextSpawnAt = elapsedSec + SPAWN_EVERY_SEC;
      trySpawn(elapsedSec, playerX, playerZ);
    }
    const now = performance.now() / 1000;
    for (const rt of [...runtimes]) {
      const rig = rt.rig;
      if (rt.removing) {
        const k = 1 - Math.min(1, (now - rt.removeStart) / 0.6);
        rig.root.scale.setScalar(Math.max(0.001, BABY_SCALE * k));
        if (k <= 0) removeRuntime(rt);
        continue;
      }
      const age = elapsedSec - rt.bornAt;
      if (age > LIFE_SEC) {
        rt.removing = true;
        rt.removeStart = now;
        continue;
      }
      rig.root.scale.setScalar(BABY_SCALE * Math.min(1, age / 0.6));
      if (elapsedSec > rt.nextWanderAt) {
        rt.nextWanderAt = elapsedSec + 4 + Math.random() * 4;
        const a = Math.random() * Math.PI * 2;
        const d = 0.5 + Math.random() * 0.7;
        const tx = rt.homeX + Math.cos(a) * d;
        const tz = rt.homeZ + Math.sin(a) * d;
        const t2 = world3DTo2D(tx, tz);
        if (isWalkableWorld(t2.x, t2.y) && !isInPond3D(tx, tz)) {
          rt.targetX = tx;
          rt.targetZ = tz;
        }
      }
      const dx = rt.targetX - rig.root.position.x;
      const dz = rt.targetZ - rig.root.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05) {
        const step = Math.min(dist, 0.55 * dt);
        rig.root.position.x += (dx / dist) * step;
        rig.root.position.z += (dz / dist) * step;
        rig.root.rotation.y = lerpAngle(rig.root.rotation.y, Math.atan2(dx, dz), 1 - Math.exp(-6 * dt));
      }
      const pdx = playerX - rig.root.position.x;
      const pdz = playerZ - rig.root.position.z;
      const pdist = Math.hypot(pdx, pdz);
      if (pdist < 3.5 && dist <= 0.05) {
        rig.root.rotation.y = lerpAngle(rig.root.rotation.y, Math.atan2(pdx, pdz), 1 - Math.exp(-4 * dt));
      }
      rig.root.position.y = groundHeightAt3D(rig.root.position.x, rig.root.position.z);
      rig.bodyGroup.position.y = 0.02 + Math.sin(elapsedSec * 3 + rt.phase) * 0.02;
      const peck = Math.max(0, Math.sin(elapsedSec * 1.3 + rt.phase));
      rig.headPivot.rotation.x = peck * peck * peck * 0.5;
      rig.leftWingPivot.rotation.z = 0.1 + Math.sin(elapsedSec * 2.4 + rt.phase) * 0.06;
      rig.rightWingPivot.rotation.z = -0.1 - Math.sin(elapsedSec * 2.4 + rt.phase) * 0.06;
      rig.tailPivot.rotation.y = Math.sin(elapsedSec * 1.7 + rt.phase) * 0.1;
      if (pdist < 3.5 && elapsedSec > rt.nextBubbleAt) {
        rt.nextBubbleAt = elapsedSec + 7 + Math.random() * 4;
        showWildBubble(rt.info.id, '嘎～带我回家好不好?');
      }
      if (rt.bubble && now > rt.bubbleUntil) {
        rig.root.remove(rt.bubble);
        rt.bubble.material.map?.dispose();
        rt.bubble.material.dispose();
        rt.bubble = null;
      }
      const cur2 = world3DTo2D(rig.root.position.x, rig.root.position.z);
      rt.hitbox.userData.wildX2D = Math.round(cur2.x);
      rt.hitbox.userData.wildY2D = Math.round(cur2.y);
      rt.info.x2D = Math.round(cur2.x);
      rt.info.y2D = Math.round(cur2.y);
    }
  };

  const dispose = (): void => {
    disposed = true;
    for (const rt of [...runtimes]) removeRuntime(rt);
    scene.remove(group);
    particlesRef = null;
  };

  return { hitboxes, update, dispose };
}

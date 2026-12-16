import * as THREE from 'three';
import type { DuckPose } from '../maps/canalTrail';
import { findV2ActionMeta } from '../../constants/catalogV2';
import type { V2ActionKind } from '../../types/game';
import { playEmoteAudio, playSound } from '../../utils/audio';
import { isInPond3D, lerpAngle, normalizeAngle } from './coords3d';
import { plantFeet } from './contact';
import { groundHeightAt3D } from './world/ground3d';
import type { AvatarRig3D, DuckRig3D } from './modelLoader3d';
import { ParticleSystem3D, createNameplateSprite, createSpeechBubbleSprite } from './actors/particles3d';
import type { ParticleKind3D } from './actors/particles3d';

export { ParticleSystem3D, createNameplateSprite, createSpeechBubbleSprite } from './actors/particles3d';
export type { ParticleKind3D } from './actors/particles3d';

export interface EmoteRuntimeState {
  id: string;
  v2Kind?: V2ActionKind;
  v2ActionId?: string;
  startedAt: number;
  durationMs: number;
  quackCount: number;
  particleTick: number;
}

export interface EscortDuck3D {
  duckId: string;
  rig: DuckRig3D;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  phase: number;
  swimming: boolean;
  splashCooldown: number;
  slot: number;
}

/** Single-file parade: every duck trails the one ahead at a fixed spacing. */
export const DUCK_LINE_SPACING = 0.85;

/** Initial/teleport slot: straight behind the player, after the lead duck. */
export function escortFormationTarget(actor: Pick<Actor3D, 'x' | 'z' | 'yaw'>, slot: number): { x: number; z: number } {
  const back = DUCK_LINE_SPACING * (slot + 2);
  const sinYaw = Math.sin(actor.yaw);
  const cosYaw = Math.cos(actor.yaw);
  return {
    x: actor.x - sinYaw * back,
    z: actor.z - cosYaw * back,
  };
}

/** Live chain target: one spacing behind the previous duck (lead for slot 0). */
export function escortChainTarget(actor: Actor3D, slot: number): { x: number; z: number } {
  const prev = slot === 0
    ? { x: actor.duckX, z: actor.duckZ, yaw: actor.duckYaw }
    : actor.escortDucks[slot - 1] ?? { x: actor.duckX, z: actor.duckZ, yaw: actor.duckYaw };
  return {
    x: prev.x - Math.sin(prev.yaw) * DUCK_LINE_SPACING,
    z: prev.z - Math.cos(prev.yaw) * DUCK_LINE_SPACING,
  };
}

function updateEscortDucks(
  actor: Actor3D,
  elapsedSec: number,
  dt: number,
  particles: ParticleSystem3D,
  remoteTargets?: Array<{ x: number; z: number; yaw?: number }>
): void {
  for (const escort of actor.escortDucks) {
    const rig = escort.rig;
    const pose=actor.outingPoses?.[escort.slot+1];
    const remote = remoteTargets?.[escort.slot];
    const formation = escortChainTarget(actor, escort.slot);
    const targetX = remote?.x ?? formation.x;
    const targetZ = remote?.z ?? formation.z;
    const deltaX = targetX - escort.x;
    const deltaZ = targetZ - escort.z;
    const distance = Math.hypot(deltaX, deltaZ);
    if (pose) {
      escort.vx=(pose.x-escort.x)/Math.max(.001,dt);
      escort.vz=(pose.z-escort.z)/Math.max(.001,dt);
      escort.x=pose.x;
      escort.z=pose.z;
    } else if (distance > 12) {
      escort.x = targetX;
      escort.z = targetZ;
      escort.vx = 0;
      escort.vz = 0;
      escort.yaw = remote?.yaw ?? actor.yaw;
    } else {
      escort.vx += (deltaX * 24 - escort.vx * 9) * dt;
      escort.vz += (deltaZ * 24 - escort.vz * 9) * dt;
      escort.x += escort.vx * dt;
      escort.z += escort.vz * dt;
    }
    const speed = Math.hypot(escort.vx, escort.vz);
    const targetYaw = speed > 0.14 ? Math.atan2(escort.vx, escort.vz) : remote?.yaw ?? actor.yaw;
    escort.yaw = lerpAngle(escort.yaw, pose?.yaw ?? targetYaw, 1 - Math.exp(-12 * dt));

    escort.swimming = isInPond3D(escort.x, escort.z);
    if (escort.swimming) {
      escort.phase += dt * 4.5;
      const waterPhase = escort.phase;
      rig.bodyGroup.position.y = 0.075 + Math.sin(waterPhase) * 0.028;
      rig.bodyGroup.rotation.z = Math.sin(waterPhase * 0.75) * 0.055;
      rig.leftWingPivot.rotation.z = 0.26 + Math.sin(waterPhase * 1.6) * 0.18;
      rig.rightWingPivot.rotation.z = -0.26 - Math.sin(waterPhase * 1.6) * 0.18;
      rig.footLeftPivot.rotation.x = Math.sin(waterPhase * 2.7) * 0.38;
      rig.footRightPivot.rotation.x = -Math.sin(waterPhase * 2.7) * 0.38;
      rig.tailPivot.rotation.y = Math.sin(waterPhase * 0.7) * 0.12;
      escort.splashCooldown -= dt;
      if (escort.splashCooldown <= 0) {
        escort.splashCooldown = 0.62;
        particles.burst(escort.x, 0.22, escort.z, 'splash', 3);
      }
    } else if (speed > 0.28) {
      escort.phase += dt * Math.max(1.2, speed * 0.36);
      const gait = escort.phase * 15;
      rig.bodyGroup.position.y = Math.abs(Math.sin(gait)) * 0.055;
      rig.bodyGroup.rotation.z = Math.sin(gait) * 0.07;
      rig.footLeftPivot.rotation.x = Math.sin(gait) * 0.5;
      rig.footRightPivot.rotation.x = -Math.sin(gait) * 0.5;
      rig.leftWingPivot.rotation.z = 0.2 + Math.abs(Math.sin(gait)) * 0.22;
      rig.rightWingPivot.rotation.z = -0.2 - Math.abs(Math.sin(gait)) * 0.22;
      rig.headPivot.rotation.x = Math.sin(gait * 0.5) * 0.035;
      rig.tailPivot.rotation.y = Math.sin(gait) * 0.14;
    } else {
      const relax = Math.min(1, dt * 9);
      rig.bodyGroup.position.y += (Math.sin(elapsedSec * 3.05 + escort.slot * 1.4) * 0.012 - rig.bodyGroup.position.y) * relax;
      rig.bodyGroup.rotation.z += (0 - rig.bodyGroup.rotation.z) * relax;
      rig.leftWingPivot.rotation.z += (0 - rig.leftWingPivot.rotation.z) * relax;
      rig.rightWingPivot.rotation.z += (0 - rig.rightWingPivot.rotation.z) * relax;
      rig.footLeftPivot.rotation.x += (0 - rig.footLeftPivot.rotation.x) * relax;
      rig.footRightPivot.rotation.x += (0 - rig.footRightPivot.rotation.x) * relax;
      rig.headPivot.rotation.x = Math.sin(elapsedSec * 2.2 + escort.slot) * 0.055;
      rig.headPivot.rotation.z = Math.sin(elapsedSec * 1.25 + escort.slot) * 0.04;
      rig.tailPivot.rotation.y = Math.sin(elapsedSec * 7.5) * Math.max(0, Math.sin(elapsedSec * 0.9 + escort.slot) - 0.58) * 0.24;
    }

    if (rig.auraRing) rig.auraRing.rotation.z = -elapsedSec * 1.5;
    updateBlink(rig, elapsedSec, 1.1 + escort.slot * 0.8);
    rig.root.position.set(escort.x, pose?.height ?? groundHeightAt3D(escort.x, escort.z), escort.z);
    rig.root.rotation.y = escort.yaw;
  }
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
  escortDucks: EscortDuck3D[];
  outingPoses?: DuckPose[];
}

function addPropMesh(parent: THREE.Group, geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createPropMaterial(color: THREE.ColorRepresentation, roughness = 0.62, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function buildMiniProp(kind: 'gamepad' | 'cupcake'): THREE.Group {
  const group = new THREE.Group();
  if (kind === 'gamepad') {
    addPropMesh(group, new THREE.CapsuleGeometry(0.06, 0.2, 3, 8), createPropMaterial('#38BDF8', 0.46), [0, 0, 0]);
    addPropMesh(group, new THREE.SphereGeometry(0.035, 8, 6), createPropMaterial('#FF6B9E', 0.38), [0.095, 0.035, 0.07]);
    addPropMesh(group, new THREE.SphereGeometry(0.035, 8, 6), createPropMaterial('#FFE066', 0.38), [-0.095, 0.035, 0.07]);
    addPropMesh(group, new THREE.BoxGeometry(0.055, 0.018, 0.018), createPropMaterial('#1F4E79', 0.55), [0, 0.035, 0.07]);
    addPropMesh(group, new THREE.TorusGeometry(0.025, 0.008, 5, 10), createPropMaterial('#FFFFFF', 0.42), [0, -0.02, 0.07]);
  } else {
    addPropMesh(group, new THREE.CylinderGeometry(0.11, 0.08, 0.15, 10), createPropMaterial('#F59E0B', 0.72), [0, 0, 0]);
    addPropMesh(group, new THREE.SphereGeometry(0.12, 10, 8), createPropMaterial('#FFC2D4', 0.58), [0, 0.11, 0]);
    addPropMesh(group, new THREE.SphereGeometry(0.04, 8, 6), createPropMaterial('#EF4444', 0.38), [0.02, 0.22, 0.02]);
    addPropMesh(group, new THREE.SphereGeometry(0.027, 7, 5), createPropMaterial('#8DDE8A', 0.5), [-0.05, 0.2, 0.035]);
    addPropMesh(group, new THREE.TorusGeometry(0.1, 0.012, 5, 12), createPropMaterial('#FFF5E5', 0.62), [0, 0.12, 0]);
  }
  return group;
}

function disposeObjectResources(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (!mesh.material) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const texturedMaterial = material as THREE.Material & { map?: THREE.Texture; emissiveMap?: THREE.Texture };
      if (texturedMaterial.map && !texturedMaterial.map.userData?.sharedCache) texturedMaterial.map.dispose();
      if (texturedMaterial.emissiveMap && texturedMaterial.emissiveMap !== texturedMaterial.map && !texturedMaterial.emissiveMap.userData?.sharedCache) {
        texturedMaterial.emissiveMap.dispose();
      }
      material.dispose();
    }
  });
}

function clearPropGroup(propGroup: THREE.Group): void {
  while (propGroup.children.length > 0) {
    const child = propGroup.children[0];
    propGroup.remove(child);
    disposeObjectResources(child);
  }
  propGroup.visible = false;
}

function resetPivot(pivot: THREE.Object3D): void {
  pivot.rotation.set(0, 0, 0);
  pivot.scale.set(1, 1, 1);
}

function resetRigPose(actor: Actor3D): void {
  const avatar = actor.avatarRig;
  const duck = actor.duckRig;
  avatar.bodyGroup.position.set(0, 0, 0);
  avatar.bodyGroup.rotation.set(0, 0, 0);
  avatar.bodyGroup.scale.set(1, 1, 1);
  resetPivot(avatar.headPivot);
  resetPivot(avatar.leftArmPivot);
  resetPivot(avatar.rightArmPivot);
  avatar.leftLegPivot.position.y = avatar.rightLegPivot.position.y = .36;
  resetPivot(avatar.leftLegPivot);
  resetPivot(avatar.rightLegPivot);
  const restPropPosition = avatar.propGroup.userData.restPosition as THREE.Vector3 | undefined;
  if (restPropPosition) avatar.propGroup.position.copy(restPropPosition);
  else avatar.propGroup.position.set(0, 0.82, 0.34);
  avatar.propGroup.rotation.set(0, 0, 0);
  avatar.propGroup.scale.set(1, 1, 1);

  duck.bodyGroup.position.set(0, 0, 0);
  duck.bodyGroup.rotation.set(0, 0, 0);
  duck.bodyGroup.scale.set(1, 1, 1);
  resetPivot(duck.headPivot);
  resetPivot(duck.leftWingPivot);
  resetPivot(duck.rightWingPivot);
  resetPivot(duck.tailPivot);
  resetPivot(duck.footLeftPivot);
  resetPivot(duck.footRightPivot);
  if (duck.haloRing) {
    duck.haloRing.visible = false;
    duck.haloRing.rotation.set(0, 0, 0);
  }
}

function getBlinkTargets(rig: AvatarRig3D | DuckRig3D): THREE.Object3D[] {
  return rig.blinkTargets ?? [];
}

function updateBlink(rig: AvatarRig3D | DuckRig3D, elapsedSec: number, phaseOffset: number): void {
  const blinkPhase = (elapsedSec + phaseOffset) % 4.4;
  const closed = blinkPhase > 3.86 && blinkPhase < 4.02 ? 0.14 : 1;
  for (const target of getBlinkTargets(rig)) {
    const data = target.userData as { blinkBaseScaleY?: number };
    if (data.blinkBaseScaleY === undefined) data.blinkBaseScaleY = target.scale.y;
    target.scale.y = data.blinkBaseScaleY * closed;
  }
  rig.root.traverse((object) => {
    if (object.userData.blinkHide) object.visible = closed === 1;
  });
}

export function clearBubble3D(actor: Actor3D): void {
  if (!actor.bubble) return;
  actor.avatarRig.root.remove(actor.bubble);
  const material = actor.bubble.material as THREE.SpriteMaterial;
  if (material.map && !material.map.userData?.sharedCache) material.map.dispose();
  material.dispose();
  actor.bubble = null;
}

export function setBubble3D(actor: Actor3D, text: string): void {
  clearBubble3D(actor);
  const sprite = createSpeechBubbleSprite(text);
  actor.avatarRig.root.add(sprite);
  actor.bubble = sprite;
}

export function cancelEmote3D(actor: Actor3D): void {
  actor.emote = null;
  clearBubble3D(actor);
  clearPropGroup(actor.avatarRig.propGroup);
  resetRigPose(actor);
}

const DUAL_EMOTE_DURATIONS: Record<string, number> = {
  wave: 2800,
  quack: 2600,
  love: 3000,
  game: 3000,
  shop: 2800,
  happy: 2100,
};

export function startDualEmote3D(
  actor: Actor3D,
  rawEmoteId: string,
  text: string,
  particles: ParticleSystem3D,
  playAudio: boolean
): void {
  cancelEmote3D(actor);
  const emoteId = rawEmoteId === 'heart' ? 'love' : rawEmoteId;
  actor.emote = {
    id: emoteId,
    startedAt: performance.now(),
    durationMs: DUAL_EMOTE_DURATIONS[emoteId] ?? 2400,
    quackCount: 0,
    particleTick: 0,
  };
  setBubble3D(actor, text);

  if (emoteId === 'game') {
    actor.avatarRig.propGroup.add(buildMiniProp('gamepad'));
    actor.avatarRig.propGroup.visible = true;
    if (actor.duckRig.haloRing) actor.duckRig.haloRing.visible = true;
    particles.burst(actor.x, 1.28, actor.z, 'confetti', 14);
  } else if (emoteId === 'shop') {
    actor.avatarRig.propGroup.add(buildMiniProp('cupcake'));
    actor.avatarRig.propGroup.visible = true;
    particles.burst(actor.x, 1.14, actor.z, 'candy', 12);
  } else if (emoteId === 'love') {
    particles.burst(actor.x, 1.18, actor.z, 'hearts', 14);
  } else if (emoteId === 'quack') {
    particles.burst(actor.duckX, 0.62, actor.duckZ, 'notes', 8);
  } else if (emoteId === 'wave') {
    particles.burst(actor.x, 1.22, actor.z, 'stars', 12);
  } else {
    particles.burst(actor.x, 1.18, actor.z, 'sparkles', 10);
  }
  if (playAudio) playEmoteAudio(emoteId);
}

export function startV2Action3D(actor: Actor3D, kind: V2ActionKind, id: string, particles: ParticleSystem3D): void {
  const meta = findV2ActionMeta(kind, id);
  if (!meta) return;
  cancelEmote3D(actor);
  actor.lastV2Action = { kind, id };
  actor.emote = {
    id: `${kind}:${id}`,
    v2Kind: kind,
    v2ActionId: id,
    startedAt: performance.now(),
    durationMs: kind === 'combos' ? 3200 : 2400,
    quackCount: 0,
    particleTick: 0,
  };
  setBubble3D(actor, `${meta.icon} ${meta.label}`);
  const particleKind: ParticleKind3D =
    kind === 'combos' ? (id.includes('pet') || id.includes('nap') ? 'hearts' : 'confetti') : kind === 'duckExpr' || kind === 'duckAct' ? 'notes' : 'sparkles';
  particles.burst(actor.x, 1.18, actor.z, particleKind, 11);
}

function moveDuckToward(actor: Actor3D, targetX: number, targetZ: number, dt: number, followRate: number): void {
  const alpha = 1 - Math.exp(-followRate * dt);
  actor.duckX += (targetX - actor.duckX) * alpha;
  actor.duckZ += (targetZ - actor.duckZ) * alpha;
}

function setWingFlap(duck: DuckRig3D, amount: number, phase: number): void {
  const flap = Math.sin(phase) * amount;
  duck.leftWingPivot.rotation.z = 0.18 + flap;
  duck.rightWingPivot.rotation.z = -0.18 - flap;
}

function animateNormalAvatar(actor: Actor3D, elapsedSec: number, dt: number): void {
  const avatar = actor.avatarRig;
  const walking = actor.speed > 0.12;
  if (walking) {
    actor.walkPhase += dt * Math.max(0.8, actor.speed * 0.2);
    const gait = actor.walkPhase * 10;
    const stride = Math.sin(gait);
    // Lift the returning foot while the stance leg carries the body.
    const lift = Math.cos(gait) * .045;
    avatar.leftLegPivot.position.y = .36 + Math.max(0,lift);
    avatar.rightLegPivot.position.y = .36 + Math.max(0,-lift);
    avatar.bodyGroup.position.y = 0;
    avatar.bodyGroup.rotation.z = stride * 0.045;
    avatar.bodyGroup.rotation.x = 0.045;
    avatar.leftLegPivot.rotation.x = stride * 0.58;
    avatar.rightLegPivot.rotation.x = -stride * 0.58;
    avatar.leftArmPivot.rotation.x = -stride * 0.46;
    avatar.rightArmPivot.rotation.x = stride * 0.46;
    avatar.leftArmPivot.rotation.z = 0.03 * Math.cos(gait);
    avatar.rightArmPivot.rotation.z = 0.03 * Math.cos(gait);
    avatar.headPivot.rotation.x = Math.sin(gait * 0.5) * 0.035;
    avatar.headPivot.rotation.z = Math.sin(gait) * 0.035;
  } else {
    const relax = Math.min(1, dt * 9);
    const breathing = Math.sin(elapsedSec * 2.45 + (actor.isLocal ? 0 : 1.7)) * 0.014;
    avatar.leftLegPivot.position.y += (.36-avatar.leftLegPivot.position.y)*relax;
    avatar.rightLegPivot.position.y += (.36-avatar.rightLegPivot.position.y)*relax;
    avatar.bodyGroup.scale.y += (1 + breathing*.4 - avatar.bodyGroup.scale.y)*relax;
    avatar.bodyGroup.rotation.x += (0 - avatar.bodyGroup.rotation.x) * relax;
    avatar.bodyGroup.rotation.y += (0 - avatar.bodyGroup.rotation.y) * relax;
    avatar.bodyGroup.rotation.z += (0 - avatar.bodyGroup.rotation.z) * relax;
    avatar.leftLegPivot.rotation.x *= 1 - relax;
    avatar.rightLegPivot.rotation.x *= 1 - relax;
    avatar.leftArmPivot.rotation.x *= 1 - relax;
    avatar.rightArmPivot.rotation.x *= 1 - relax;
    avatar.leftArmPivot.rotation.y *= 1 - relax;
    avatar.rightArmPivot.rotation.y *= 1 - relax;
    avatar.leftArmPivot.rotation.z *= 1 - relax;
    avatar.rightArmPivot.rotation.z *= 1 - relax;
    avatar.headPivot.rotation.x += (Math.sin(elapsedSec * 1.6) * 0.028 - avatar.headPivot.rotation.x) * relax;
    avatar.headPivot.rotation.z += (Math.sin(elapsedSec * 1.15) * 0.03 - avatar.headPivot.rotation.z) * relax;
    const glance = Math.sin(elapsedSec * 0.31 + (actor.isLocal ? 0 : 2.1)) * 0.16;
    avatar.headPivot.rotation.y += (glance - avatar.headPivot.rotation.y) * relax;
    avatar.leftArmPivot.rotation.z += (0.07 + Math.sin(elapsedSec * 1.3) * 0.02 - avatar.leftArmPivot.rotation.z) * relax;
    avatar.rightArmPivot.rotation.z += (-0.07 - Math.sin(elapsedSec * 1.3) * 0.02 - avatar.rightArmPivot.rotation.z) * relax;
  }
}

function animateNormalDuck(actor: Actor3D, elapsedSec: number, dt: number, particles: ParticleSystem3D): void {
  const duck = actor.duckRig;
  actor.duckSwimming = isInPond3D(actor.duckX, actor.duckZ);
  if (actor.duckSwimming) {
    actor.duckPhase += dt * 4.5;
    const waterPhase = actor.duckPhase;
    duck.bodyGroup.position.y = 0.075 + Math.sin(waterPhase) * 0.028;
    duck.bodyGroup.rotation.z = Math.sin(waterPhase * 0.75) * 0.055;
    duck.leftWingPivot.rotation.z = 0.26 + Math.sin(waterPhase * 1.6) * 0.18;
    duck.rightWingPivot.rotation.z = -0.26 - Math.sin(waterPhase * 1.6) * 0.18;
    duck.footLeftPivot.rotation.x = Math.sin(waterPhase * 2.7) * 0.38;
    duck.footRightPivot.rotation.x = -Math.sin(waterPhase * 2.7) * 0.38;
    duck.tailPivot.rotation.y = Math.sin(waterPhase * 0.7) * 0.12;
    actor.splashCooldown -= dt;
    if (actor.splashCooldown <= 0) {
      actor.splashCooldown = 0.62;
      particles.burst(actor.duckX, 0.22, actor.duckZ, 'splash', 3);
    }
  } else {
    const duckSpeed = Math.hypot(actor.duckVx, actor.duckVz);
    const running = duckSpeed > 0.28;
    if (running) {
      actor.duckPhase += dt * Math.max(1.2, duckSpeed * 0.36);
      const gait = actor.duckPhase * 15;
      duck.bodyGroup.position.y = Math.abs(Math.sin(gait)) * 0.055;
      duck.bodyGroup.rotation.z = -Math.sin(gait) * 0.09;
      duck.footLeftPivot.rotation.x = Math.sin(gait) * 0.5;
      duck.footRightPivot.rotation.x = -Math.sin(gait) * 0.5;
      duck.leftWingPivot.rotation.z = 0.2 + Math.abs(Math.sin(gait)) * 0.22;
      duck.rightWingPivot.rotation.z = -0.2 - Math.abs(Math.sin(gait)) * 0.22;
      duck.headPivot.rotation.x = Math.sin(gait * 0.5) * 0.035;
      duck.tailPivot.rotation.y = Math.sin(gait) * 0.14;
    } else {
      const relax = Math.min(1, dt * 9);
      duck.bodyGroup.position.y += (Math.sin(elapsedSec * 3.05) * 0.012 - duck.bodyGroup.position.y) * relax;
      duck.bodyGroup.rotation.z += (0 - duck.bodyGroup.rotation.z) * relax;
      duck.leftWingPivot.rotation.z += (0 - duck.leftWingPivot.rotation.z) * relax;
      duck.rightWingPivot.rotation.z += (0 - duck.rightWingPivot.rotation.z) * relax;
      duck.footLeftPivot.rotation.x += (0 - duck.footLeftPivot.rotation.x) * relax;
      duck.footRightPivot.rotation.x += (0 - duck.footRightPivot.rotation.x) * relax;
      duck.headPivot.rotation.x = Math.sin(elapsedSec * 2.2) * 0.055;
      duck.headPivot.rotation.z = Math.sin(elapsedSec * 1.25) * 0.04;
      duck.tailPivot.rotation.y = Math.sin(elapsedSec * 7.5) * Math.max(0, Math.sin(elapsedSec * 0.9) - 0.58) * 0.24;
    }
  }
}

function updateV2Emote(actor: Actor3D, progress: number, elapsedSec: number, dt: number, particles: ParticleSystem3D): boolean {
  const emote = actor.emote;
  if (!emote) return false;
  const avatar = actor.avatarRig;
  const duck = actor.duckRig;
  const actionId = emote.v2ActionId || '';
  const actionKind = emote.v2Kind;
  const wave = Math.sin(progress * Math.PI * 2);
  const bounce = Math.abs(Math.sin(progress * Math.PI * 4));

  if (actionKind === 'combos') {
    if (actionId === 'combo_dance') {
      avatar.bodyGroup.position.y = bounce * 0.13;
      avatar.bodyGroup.rotation.y = progress * Math.PI * 2;
      avatar.leftArmPivot.rotation.z = 1.15 + wave * 0.28;
      avatar.rightArmPivot.rotation.z = -1.15 - wave * 0.28;
      actor.duckYaw = normalizeAngle(actor.duckYaw + dt * 7.5);
      duck.bodyGroup.position.y = bounce * 0.1;
      setWingFlap(duck, 0.42, elapsedSec * 14);
    } else if (actionId === 'combo_pet') {
      avatar.bodyGroup.rotation.x = 0.16;
      avatar.rightArmPivot.rotation.x = -1.15 + wave * 0.18;
      avatar.rightArmPivot.rotation.z = -0.48;
      duck.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 5)) * 0.04;
      duck.headPivot.rotation.z = Math.sin(progress * Math.PI * 6) * 0.18;
      const nuzzle = Math.sin(progress * Math.PI * 8) * 0.16;
      const sinYaw = Math.sin(actor.yaw);
      const cosYaw = Math.cos(actor.yaw);
      moveDuckToward(actor, actor.x + sinYaw * 0.35 + cosYaw * nuzzle, actor.z + cosYaw * 0.35 - sinYaw * nuzzle, dt, 9);
    } else if (actionId === 'combo_nap') {
      avatar.bodyGroup.rotation.z = -0.18;
      avatar.headPivot.rotation.z = -0.3;
      avatar.bodyGroup.position.y = -0.03;
      duck.bodyGroup.rotation.z = -0.28;
      duck.headPivot.rotation.z = 0.42;
      duck.bodyGroup.position.y = -0.015;
      if (emote.particleTick === 0) {
        emote.particleTick = 1;
        particles.burst(actor.x, 1.2, actor.z, 'sparkles', 5);
      }
    } else {
      avatar.bodyGroup.position.y = bounce * 0.19;
      avatar.leftArmPivot.rotation.z = 1.2 + wave * 0.35;
      avatar.rightArmPivot.rotation.z = -1.2 - wave * 0.35;
      duck.bodyGroup.position.y = bounce * 0.2;
      setWingFlap(duck, 0.62, elapsedSec * 16);
      if (Math.floor(progress * 5) > emote.particleTick) {
        emote.particleTick = Math.floor(progress * 5);
        particles.burst(actor.x, 1.2, actor.z, 'confetti', 4);
      }
    }
    return false;
  }

  if (actionKind === 'duckAct' || actionKind === 'duckExpr') {
    if (actionId === 'idle') {
      duck.headPivot.rotation.z = Math.sin(elapsedSec * 2) * 0.05;
    } else if (actionId === 'flap' || actionId === 'dance') {
      duck.bodyGroup.position.y = bounce * 0.13;
      setWingFlap(duck, 0.62, elapsedSec * 18);
      if (actionId === 'dance') actor.duckYaw = normalizeAngle(actor.duckYaw + dt * 7);
    } else if (actionId === 'hop') {
      duck.bodyGroup.position.y = bounce * 0.25;
      duck.footLeftPivot.rotation.x = wave * 0.35;
      duck.footRightPivot.rotation.x = -wave * 0.35;
    } else if (actionId === 'spin') {
      actor.duckYaw = normalizeAngle(actor.duckYaw + dt * 10);
      duck.bodyGroup.position.y = bounce * 0.08;
      setWingFlap(duck, 0.38, elapsedSec * 14);
    } else if (actionId === 'nuzzle' || actionId === 'love') {
      duck.headPivot.rotation.z = Math.sin(progress * Math.PI * 8) * 0.22;
      duck.bodyGroup.rotation.z = Math.sin(progress * Math.PI * 8) * 0.1;
    } else if (actionId === 'nap') {
      duck.bodyGroup.rotation.z = -0.3;
      duck.headPivot.rotation.z = 0.42;
      duck.bodyGroup.position.y = -0.02;
    } else if (actionId === 'sleepy') {
      duck.headPivot.rotation.x = 0.24;
      duck.headPivot.rotation.z = 0.26;
    } else if (actionId === 'surprised' || actionId === 'quack') {
      duck.headPivot.rotation.x = -0.22 - Math.abs(wave) * 0.16;
      duck.bodyGroup.position.y = bounce * 0.16;
      setWingFlap(duck, 0.5, elapsedSec * 17);
    } else {
      duck.headPivot.rotation.z = Math.sin(progress * Math.PI * 4) * 0.12;
      setWingFlap(duck, 0.35, elapsedSec * 11);
    }
    return false;
  }

  if (actionId === 'wink') avatar.headPivot.rotation.z = -0.12;
  else if (actionId === 'love') {
    avatar.bodyGroup.rotation.x = 0.12;
    avatar.leftArmPivot.rotation.z = 0.7;
    avatar.rightArmPivot.rotation.z = -0.7;
  } else if (actionId === 'starry') {
    avatar.headPivot.rotation.x = -0.12;
    avatar.bodyGroup.position.y = bounce * 0.05;
  } else if (actionId === 'shy') {
    avatar.headPivot.rotation.z = 0.2;
    avatar.leftArmPivot.rotation.z = 0.72;
    avatar.rightArmPivot.rotation.z = -0.72;
  } else if (actionId === 'sleepy') {
    avatar.bodyGroup.rotation.z = -0.16;
    avatar.headPivot.rotation.z = -0.26;
    avatar.bodyGroup.position.y = -0.025;
  } else if (actionId === 'surprised') {
    avatar.bodyGroup.position.y = bounce * 0.13;
    avatar.leftArmPivot.rotation.z = 0.85;
    avatar.rightArmPivot.rotation.z = -0.85;
    avatar.headPivot.rotation.x = -0.16;
  } else if (actionId === 'cool') {
    avatar.bodyGroup.rotation.y = 0.25;
    avatar.rightArmPivot.rotation.z = -1.25;
    avatar.leftArmPivot.rotation.z = 0.25;
  } else if (actionId === 'wave') {
    avatar.bodyGroup.position.y = bounce * 0.08;
    avatar.rightArmPivot.rotation.z = -1.25 + Math.sin(progress * Math.PI * 10) * 0.28;
  } else if (actionId === 'jump') {
    avatar.bodyGroup.position.y = bounce * 0.22;
    avatar.leftLegPivot.rotation.x = wave * 0.35;
    avatar.rightLegPivot.rotation.x = -wave * 0.35;
  } else if (actionId === 'dance') {
    avatar.bodyGroup.position.y = bounce * 0.1;
    avatar.bodyGroup.rotation.y = progress * Math.PI * 2;
    avatar.leftArmPivot.rotation.z = 1.2 + wave * 0.3;
    avatar.rightArmPivot.rotation.z = -1.2 - wave * 0.3;
  } else if (actionId === 'pet') {
    avatar.bodyGroup.rotation.x = 0.2;
    avatar.rightArmPivot.rotation.x = -1.25 + wave * 0.18;
    avatar.rightArmPivot.rotation.z = -0.5;
  } else if (actionId === 'sit') {
    avatar.bodyGroup.position.y = -0.08;
    avatar.leftLegPivot.rotation.x = -0.7;
    avatar.rightLegPivot.rotation.x = -0.7;
    avatar.bodyGroup.rotation.x = 0.12;
  } else if (actionId === 'sleep') {
    avatar.bodyGroup.rotation.z = -0.2;
    avatar.headPivot.rotation.z = -0.35;
    avatar.bodyGroup.position.y = -0.035;
  } else if (actionId === 'happy') {
    avatar.bodyGroup.position.y = bounce * 0.14;
    avatar.leftArmPivot.rotation.z = 0.85 + wave * 0.2;
    avatar.rightArmPivot.rotation.z = -0.85 - wave * 0.2;
  }
  return false;
}

function applyDualEmote(actor: Actor3D, progress: number, elapsedSec: number, dt: number, particles: ParticleSystem3D): boolean {
  const emote = actor.emote;
  if (!emote) return false;
  const avatar = actor.avatarRig;
  const duck = actor.duckRig;
  const emoteId = emote.id;
  const sinYaw = Math.sin(actor.yaw);
  const cosYaw = Math.cos(actor.yaw);
  const wave = Math.sin(progress * Math.PI * 2);

  if (emoteId === 'wave') {
    avatar.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 4)) * 0.1;
    avatar.bodyGroup.rotation.z = Math.sin(progress * Math.PI * 6) * 0.075;
    avatar.rightArmPivot.rotation.z = -1.28 + Math.sin(progress * Math.PI * 12) * 0.34;
    avatar.rightArmPivot.rotation.x = -0.25;
    avatar.leftArmPivot.rotation.z = 0.18;
    avatar.headPivot.rotation.z = Math.sin(progress * Math.PI * 6) * 0.1;
    const targetX = actor.x + sinYaw * 0.85 + cosYaw * 0.55;
    const targetZ = actor.z + cosYaw * 0.85 - sinYaw * 0.55;
    moveDuckToward(actor, targetX, targetZ, dt, 8);
    actor.duckYaw = normalizeAngle(actor.yaw + progress * Math.PI * 4);
    duck.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 6)) * 0.14;
    setWingFlap(duck, 0.5, elapsedSec * 20);
    if (progress > 0.42 && emote.particleTick === 0) {
      emote.particleTick = 1;
      particles.burst(actor.duckX, 0.58, actor.duckZ, 'stars', 8);
    }
    return true;
  }

  if (emoteId === 'quack') {
    const clap = Math.abs(Math.sin(progress * Math.PI * 6));
    avatar.bodyGroup.position.y = -0.055 + clap * 0.04;
    avatar.bodyGroup.rotation.x = 0.16;
    avatar.leftArmPivot.rotation.x = -0.92;
    avatar.rightArmPivot.rotation.x = -0.92;
    avatar.leftArmPivot.rotation.y = -0.32 - clap * 0.32;
    avatar.rightArmPivot.rotation.y = 0.32 + clap * 0.32;
    avatar.headPivot.rotation.x = Math.sin(progress * Math.PI * 6) * 0.09;
    const hopPhase = progress * 3;
    const hopIndex = Math.floor(hopPhase);
    const hopProgress = hopPhase - hopIndex;
    duck.bodyGroup.position.y = Math.sin(hopProgress * Math.PI) * 0.24;
    duck.headPivot.rotation.x = -0.32 * Math.sin(hopProgress * Math.PI);
    setWingFlap(duck, 0.62, hopProgress * Math.PI);
    if (hopIndex >= emote.quackCount && emote.quackCount < 3) {
      emote.quackCount = hopIndex + 1;
      particles.burst(actor.duckX, 0.63, actor.duckZ, 'notes', 5);
      if (actor.isLocal && emote.quackCount > 1) playSound('quack');
    }
    return false;
  }

  if (emoteId === 'love') {
    avatar.bodyGroup.position.y = -0.035;
    avatar.bodyGroup.rotation.x = 0.2;
    avatar.leftArmPivot.rotation.x = -0.84;
    avatar.rightArmPivot.rotation.x = -0.84;
    avatar.leftArmPivot.rotation.z = 0.58 + wave * 0.12;
    avatar.rightArmPivot.rotation.z = -0.58 - wave * 0.12;
    avatar.headPivot.rotation.z = Math.sin(progress * Math.PI * 4) * 0.12;
    const nuzzle = Math.sin(progress * Math.PI * 8) * 0.2;
    moveDuckToward(actor, actor.x + sinYaw * 0.48 + cosYaw * nuzzle, actor.z + cosYaw * 0.48 - sinYaw * nuzzle, dt, 10);
    actor.duckYaw = normalizeAngle(actor.yaw + Math.PI + Math.sin(progress * Math.PI * 8) * 0.32);
    duck.bodyGroup.rotation.z = Math.sin(progress * Math.PI * 8) * 0.2;
    duck.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 6)) * 0.07;
    if (progress > 0.34 && emote.particleTick === 0) {
      emote.particleTick = 1;
      particles.burst(actor.x, 1.08, actor.z, 'hearts', 12);
    }
    return true;
  }

  if (emoteId === 'game') {
    avatar.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 6)) * 0.2;
    avatar.leftArmPivot.rotation.x = -1.62;
    avatar.rightArmPivot.rotation.x = -1.62;
    avatar.leftLegPivot.rotation.x = Math.sin(progress * Math.PI * 12) * 0.42;
    avatar.rightLegPivot.rotation.x = -Math.sin(progress * Math.PI * 12) * 0.42;
    avatar.propGroup.position.y = 1.05 + Math.sin(progress * Math.PI * 6) * 0.1;
    avatar.propGroup.rotation.y = elapsedSec * 2.4;
    const orbitAngle = actor.yaw + progress * Math.PI * 2;
    moveDuckToward(actor, actor.x + Math.sin(orbitAngle) * 1.24, actor.z + Math.cos(orbitAngle) * 1.24, dt, 14);
    actor.duckYaw = normalizeAngle(orbitAngle + Math.PI / 2);
    duck.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 12)) * 0.12;
    setWingFlap(duck, 0.5, elapsedSec * 22);
    if (Math.floor(progress * 5) > emote.particleTick) {
      emote.particleTick = Math.floor(progress * 5);
      particles.burst(actor.duckX, 0.5, actor.duckZ, 'confetti', 5);
    }
    return true;
  }

  if (emoteId === 'shop') {
    avatar.bodyGroup.rotation.y = Math.sin(progress * Math.PI * 2) * 0.35;
    avatar.leftArmPivot.rotation.x = -1.25;
    avatar.rightArmPivot.rotation.x = -1.25;
    avatar.propGroup.position.y = 0.92 + Math.sin(progress * Math.PI * 4) * 0.055;
    avatar.propGroup.rotation.y = elapsedSec * 1.8;
    actor.duckYaw = normalizeAngle(actor.duckYaw + dt * 9.5);
    duck.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 10)) * 0.1;
    duck.footLeftPivot.rotation.x = Math.sin(progress * Math.PI * 20) * 0.5;
    duck.footRightPivot.rotation.x = -Math.sin(progress * Math.PI * 20) * 0.5;
    duck.headPivot.rotation.z = Math.sin(progress * Math.PI * 8) * 0.15;
    if (progress > 0.45 && emote.particleTick === 0) {
      emote.particleTick = 1;
      particles.burst(actor.x, 1.1, actor.z, 'candy', 10);
    }
    return false;
  }

  if (emoteId === 'happy') {
    avatar.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 5)) * 0.14;
    avatar.leftArmPivot.rotation.z = 0.82 + wave * 0.25;
    avatar.rightArmPivot.rotation.z = -0.82 - wave * 0.25;
    duck.bodyGroup.position.y = Math.abs(Math.sin(progress * Math.PI * 6)) * 0.14;
    setWingFlap(duck, 0.48, elapsedSec * 18);
    return false;
  }

  return updateV2Emote(actor, progress, elapsedSec, dt, particles);
}

function updateDuckFollow(actor: Actor3D, dt: number, remoteDuckTarget?: { x: number; z: number; yaw?: number }): void {
  let targetDuckX: number;
  let targetDuckZ: number;
  let targetYaw = actor.yaw;
  if (remoteDuckTarget) {
    targetDuckX = remoteDuckTarget.x;
    targetDuckZ = remoteDuckTarget.z;
    targetYaw = remoteDuckTarget.yaw ?? actor.yaw;
  } else {
    const sinYaw = Math.sin(actor.yaw);
    const cosYaw = Math.cos(actor.yaw);
    targetDuckX = actor.x - sinYaw * DUCK_LINE_SPACING;
    targetDuckZ = actor.z - cosYaw * DUCK_LINE_SPACING;
  }

  const deltaX = targetDuckX - actor.duckX;
  const deltaZ = targetDuckZ - actor.duckZ;
  const distance = Math.hypot(deltaX, deltaZ);
  if (distance > 12) {
    actor.duckX = targetDuckX;
    actor.duckZ = targetDuckZ;
    actor.duckVx = 0;
    actor.duckVz = 0;
    actor.duckYaw = targetYaw;
    return;
  }

  const stiffness = 27;
  const damping = 9;
  actor.duckVx += (deltaX * stiffness - actor.duckVx * damping) * dt;
  actor.duckVz += (deltaZ * stiffness - actor.duckVz * damping) * dt;
  const velocity = Math.hypot(actor.duckVx, actor.duckVz);
  const maxVelocity = 9.5;
  if (velocity > maxVelocity) {
    actor.duckVx = (actor.duckVx / velocity) * maxVelocity;
    actor.duckVz = (actor.duckVz / velocity) * maxVelocity;
  }
  if (distance < 0.045 && velocity < 0.08) {
    actor.duckVx = 0;
    actor.duckVz = 0;
  } else {
    actor.duckX += actor.duckVx * dt;
    actor.duckZ += actor.duckVz * dt;
  }

  const duckSpeed = Math.hypot(actor.duckVx, actor.duckVz);
  if (duckSpeed > 0.14) {
    targetYaw = Math.atan2(actor.duckVx, actor.duckVz);
  }
  actor.duckYaw = lerpAngle(actor.duckYaw, targetYaw, 1 - Math.exp(-12 * dt));
}

export function updateActorAnimation3D(
  actor: Actor3D,
  elapsedSec: number,
  dt: number,
  particles: ParticleSystem3D,
  remoteDuckTarget?: { x: number; z: number; yaw?: number },
  cameraOrbitYaw = 0,
  remoteEscortTargets?: Array<{ x: number; z: number; yaw?: number }>
): void {
  void cameraOrbitYaw;
  const now = performance.now();
  const avatar = actor.avatarRig;
  const duck = actor.duckRig;

  if (avatar.auraRing) avatar.auraRing.rotation.z = elapsedSec * 1.1;
  if (duck.auraRing) duck.auraRing.rotation.z = -elapsedSec * 1.5;
  if (duck.haloRing?.visible) duck.haloRing.rotation.y = elapsedSec * 4.5;
  updateBlink(avatar, elapsedSec, actor.isLocal ? 0 : 1.6);
  updateBlink(duck, elapsedSec, actor.isLocal ? 0.9 : 2.3);

  if (actor.emote && now - actor.emote.startedAt >= actor.emote.durationMs) cancelEmote3D(actor);

  let duckOverride = false;
  if (actor.emote) {
    const progress = Math.min(1, (now - actor.emote.startedAt) / actor.emote.durationMs);
    duckOverride = applyDualEmote(actor, progress, elapsedSec, dt, particles);
  } else {
    animateNormalAvatar(actor, elapsedSec, dt);
  }

  const pose=actor.outingPoses?.[0];
  if (pose && !duckOverride) {
    actor.duckVx=(pose.x-actor.duckX)/Math.max(.001,dt);
    actor.duckVz=(pose.z-actor.duckZ)/Math.max(.001,dt);
    actor.duckX=pose.x;
    actor.duckZ=pose.z;
    actor.duckYaw=lerpAngle(actor.duckYaw,pose.yaw,1-Math.exp(-14*dt));
  } else if (!duckOverride) updateDuckFollow(actor, dt, remoteDuckTarget);
  if (actor.emote) {
    if (duckOverride || actor.emote.id === 'quack' || actor.emote.id === 'shop' || actor.emote.id === 'happy' || actor.emote.v2Kind) {
      actor.duckSwimming = isInPond3D(actor.duckX, actor.duckZ);
    }
  } else {
    animateNormalDuck(actor, elapsedSec, dt, particles);
  }

  avatar.root.position.set(actor.x, groundHeightAt3D(actor.x, actor.z), actor.z);
  avatar.root.rotation.y = actor.yaw;
  if (!actor.emote) plantFeet(avatar);
  if(pose?.nod!==undefined) duck.headPivot.rotation.x=pose.nod;
  duck.root.position.set(actor.duckX,pose?.height ?? groundHeightAt3D(actor.duckX,actor.duckZ),actor.duckZ);
  duck.root.rotation.y = actor.duckYaw;

  updateEscortDucks(actor, elapsedSec, dt, particles, remoteEscortTargets);

  if (avatar.animController) {
    const state: 'idle' | 'walk' | 'run' | 'jump' | 'wave' = actor.emote ? 'wave' : actor.speed > 0.12 ? 'walk' : 'idle';
    avatar.animController.setState(state, 0.16, actor.speed > 0.12 ? Math.max(0.85, Math.min(1.5, actor.speed / 6.5)) : 1);
    avatar.animController.update(dt);
  }
  if (duck.animController) {
    const duckSpeed = Math.hypot(actor.duckVx, actor.duckVz);
    const state: 'idle' | 'walk' | 'run' | 'jump' | 'wave' = actor.emote ? 'wave' : duckSpeed > 0.35 ? 'walk' : 'idle';
    duck.animController.setState(state, 0.16, duckSpeed > 0.35 ? Math.max(0.9, Math.min(1.6, duckSpeed / 5)) : 1);
    duck.animController.update(dt);
  }
}

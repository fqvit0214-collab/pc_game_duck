import * as THREE from 'three';
import { clearWaist, syncWaist } from '../actors/waist3d';
import { zoneAt } from '../../maps/places';
import { DEFAULT_SPAWN } from '../../../constants/catalog';
import { COZY_HOME_BUILDING } from '../../../constants/catalogV2';
import { useGameStore } from '../../../store/useGameStore';
import type { Dir4, Pose3D, RemotePlayer } from '../../../types/game';
import { playSound } from '../../../utils/audio';
import { gameEventBus } from '../../eventBus';
import { snapToWalkableWorld } from '../../pathfinding';
import {
  cancelEmote3D,
  createNameplateSprite,
  escortFormationTarget,
  DUCK_LINE_SPACING,
  ParticleSystem3D,
  startDualEmote3D,
  startV2Action3D,
  updateActorAnimation3D,
  type Actor3D,
  type EscortDuck3D,
} from '../choreography3d';
import { groundHeightAt3D } from '../world/ground3d';
import { dirToYaw, lerpAngle, normalizeAngle, world2DTo3D, world3DTo2D, yawToDir4 } from '../coords3d';
import { modelCache3D } from '../modelLoader3d';
import type { TownWorld3D } from '../sceneWorld3d';
import type { CameraController } from './cameraController';
import type { InputController } from './inputController';

export interface RemoteEntity3D {
  data: RemotePlayer;
  actor: Actor3D;
  targetX3D: number;
  targetZ3D: number;
  targetYaw: number;
  remoteDuckTarget?: { x: number; z: number; yaw?: number };
  remoteEscortTargets?: Array<{ x: number; z: number; yaw?: number }>;
}

export interface MultiplayerSyncOptions {
  scene: THREE.Scene;
  world: TownWorld3D;
  particles: ParticleSystem3D;
  cameraController: CameraController;
}

export function disposeObjectMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const shared = material as THREE.MeshStandardMaterial & THREE.SpriteMaterial;
      if (shared.map && !shared.map.userData?.sharedCache) shared.map.dispose();
      if (shared.emissiveMap && shared.emissiveMap !== shared.map && !shared.emissiveMap.userData?.sharedCache) {
        shared.emissiveMap.dispose();
      }
      material.dispose();
    }
  });
}

export class MultiplayerSync {
  readonly remoteHitboxes: THREE.Mesh[] = [];
  readonly remoteEntities = new Map<string, RemoteEntity3D>();
  readonly localActor: Actor3D;
  private readonly scene: THREE.Scene;
  private readonly world: TownWorld3D;
  private readonly particles: ParticleSystem3D;
  private readonly cameraController: CameraController;
  private readonly swapSeqMap = new WeakMap<Actor3D, { avatar: number; duck: number }>();
  private readonly unsubs: Array<() => void> = [];
  private localPreviewProfile: { nickname: string; avatarId: string; duckId: string; duckIds?: string[] } | null = null;
  private inputController: InputController | null = null;
  private lastEmitMoveAt = 0;
  private disposed = false;

  constructor(options: MultiplayerSyncOptions) {
    this.scene = options.scene;
    this.world = options.world;
    this.particles = options.particles;
    this.cameraController = options.cameraController;
    const store = useGameStore.getState();
    const safeStart = snapToWalkableWorld(store.localPos.x || DEFAULT_SPAWN.x, store.localPos.y || DEFAULT_SPAWN.y);
    this.localActor = this.createActor(
      store.user.id || 'local',
      store.user.nickname || '小鸭冒险家',
      store.user.avatar_id || 'avatar_01_overalls',
      store.user.duck_id || 'duck_01_snow',
      safeStart.x,
      safeStart.y,
      dirToYaw(store.localPos.dir || 'down'),
      true,
      store.user.duck_ids
    );
    this.cameraController.snapTo(this.localActor.x, this.localActor.z);
    for (const player of Object.values(store.remotePlayers)) this.upsertRemoteEntity(player);
    this.bindEvents();
    void modelCache3D.preloadAll20().then(() => {
      if (this.disposed) return;
      this.swapActorRigs(this.localActor, this.localActor.nickname, this.localActor.avatarId, this.localActor.duckId);
      for (const entity of this.remoteEntities.values()) {
        this.swapActorRigs(entity.actor, entity.actor.nickname, entity.actor.avatarId, entity.actor.duckId);
      }
    }).catch(() => undefined);
  }

  attachInputController(inputController: InputController): void {
    this.inputController = inputController;
    inputController.setInputLocked(useGameStore.getState().activeModal !== null);
  }

  private buildEscortDucks(x: number, z: number, yaw: number, leadId: string, duckIds: string[] | undefined): EscortDuck3D[] {
    const ids = (duckIds ?? []).filter((id) => id !== leadId);
    return ids.map((id, slot) => {
      const rig = modelCache3D.createDuckRigSync(id);
      const target = escortFormationTarget({ x, z, yaw }, slot);
      rig.root.position.set(target.x, groundHeightAt3D(target.x, target.z), target.z);
      rig.root.rotation.y = yaw;
      this.scene.add(rig.root);
      return { duckId: id, rig, x: target.x, z: target.z, vx: 0, vz: 0, yaw, phase: slot * 1.7, swimming: false, splashCooldown: 0, slot };
    });
  }

  createActor(userId: string, nickname: string, avatarId: string, duckId: string, x2d: number, y2d: number, initialYaw: number, isLocal: boolean, duckIds?: string[]): Actor3D {
    const p3 = world2DTo3D(x2d, y2d);
    const avatarRig = modelCache3D.createAvatarRigSync(avatarId);
    const duckRig = modelCache3D.createDuckRigSync(duckId);
    const nameplate = createNameplateSprite(nickname, isLocal);
    avatarRig.root.add(nameplate);
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.55, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitbox.position.y = 0.8;
    hitbox.userData = { remoteUserId: isLocal ? null : userId };
    avatarRig.root.add(hitbox);
    if (!isLocal) this.remoteHitboxes.push(hitbox);
    const sinYaw = Math.sin(initialYaw);
    const cosYaw = Math.cos(initialYaw);
    const duckX = p3.x - sinYaw * DUCK_LINE_SPACING;
    const duckZ = p3.z - cosYaw * DUCK_LINE_SPACING;
    avatarRig.root.position.set(p3.x, 0, p3.z);
    avatarRig.root.rotation.y = initialYaw;
    duckRig.root.position.set(duckX, 0, duckZ);
    duckRig.root.rotation.y = initialYaw;
    this.scene.add(avatarRig.root, duckRig.root);
    return {
      userId, nickname, isLocal, avatarId, duckId, avatarRig, duckRig, nameplate, bubble: null, hitbox,
      x: p3.x, z: p3.z, yaw: initialYaw, speed: 0, walkPhase: 0,
      duckX, duckZ, duckVx: 0, duckVz: 0, duckYaw: initialYaw, duckPhase: 0,
      duckSwimming: false, splashCooldown: 0, emote: null, lastV2Action: null,
      escortDucks: this.buildEscortDucks(p3.x, p3.z, initialYaw, duckId, duckIds),
    };
  }

  private getSwapSeq(actor: Actor3D): { avatar: number; duck: number } {
    let value = this.swapSeqMap.get(actor);
    if (!value) {
      value = { avatar: 0, duck: 0 };
      this.swapSeqMap.set(actor, value);
    }
    return value;
  }

  swapActorRigs(actor: Actor3D, nickname: string, avatarId: string, duckId: string, duckIds?: string[]): void {
    const nicknameChanged = actor.nickname !== nickname;
    actor.nickname = nickname;
    actor.avatarId = avatarId;
    actor.duckId = duckId;
    const seq = this.getSwapSeq(actor);
    const avatarSeq = ++seq.avatar;
    const duckSeq = ++seq.duck;
    if (nicknameChanged) {
      actor.avatarRig.root.remove(actor.nameplate);
      const oldMaterial = actor.nameplate.material as THREE.SpriteMaterial;
      oldMaterial.map?.dispose();
      oldMaterial.dispose();
      actor.nameplate = createNameplateSprite(nickname, actor.isLocal);
      actor.avatarRig.root.add(actor.nameplate);
    }
    void modelCache3D.createAvatarRig(avatarId).then((nextRig) => {
      if (seq.avatar !== avatarSeq || actor.avatarId !== avatarId || this.disposed) {
        disposeObjectMaterials(nextRig.root);
        return;
      }
      clearWaist(actor.avatarRig);
      const previous = actor.avatarRig.root;
      nextRig.root.position.copy(previous.position);
      nextRig.root.rotation.copy(previous.rotation);
      nextRig.root.add(actor.nameplate, actor.hitbox);
      if (actor.bubble) nextRig.root.add(actor.bubble);
      this.scene.remove(previous);
      disposeObjectMaterials(previous);
      this.scene.add(nextRig.root);
      actor.avatarRig = nextRig;
    }).catch(() => undefined);
    void modelCache3D.createDuckRig(duckId).then((nextRig) => {
      if (seq.duck !== duckSeq || actor.duckId !== duckId || this.disposed) {
        disposeObjectMaterials(nextRig.root);
        return;
      }
      const previous = actor.duckRig.root;
      nextRig.root.position.copy(previous.position);
      nextRig.root.rotation.copy(previous.rotation);
      this.scene.remove(previous);
      disposeObjectMaterials(previous);
      this.scene.add(nextRig.root);
      actor.duckRig = nextRig;
    }).catch(() => undefined);

    const nextEscortIds = (duckIds ?? [duckId, ...actor.escortDucks.map((escort) => escort.duckId)])
      .filter((id) => id !== duckId);
    if (nextEscortIds.join(',') !== actor.escortDucks.map((escort) => escort.duckId).join(',')) {
      for (const escort of actor.escortDucks) {
        this.scene.remove(escort.rig.root);
        disposeObjectMaterials(escort.rig.root);
      }
      actor.escortDucks = this.buildEscortDucks(actor.x, actor.z, actor.yaw, duckId, [duckId, ...nextEscortIds]);
    }
  }

  removeActorFromScene(actor: Actor3D): void {
    const index = this.remoteHitboxes.indexOf(actor.hitbox);
    if (index >= 0) this.remoteHitboxes.splice(index, 1);
    const seq = this.getSwapSeq(actor);
    seq.avatar++;
    seq.duck++;
    clearWaist(actor.avatarRig);
    this.scene.remove(actor.avatarRig.root, actor.duckRig.root);
    disposeObjectMaterials(actor.avatarRig.root);
    disposeObjectMaterials(actor.duckRig.root);
    for (const escort of actor.escortDucks) {
      this.scene.remove(escort.rig.root);
      disposeObjectMaterials(escort.rig.root);
    }
    actor.escortDucks = [];
  }

  syncLocalProfileFromStore(): void {
    const profile = this.localPreviewProfile ?? {
      nickname: useGameStore.getState().user.nickname,
      avatarId: useGameStore.getState().user.avatar_id,
      duckId: useGameStore.getState().user.duck_id,
      duckIds: useGameStore.getState().user.duck_ids,
    };
    const currentIds = [this.localActor.duckId, ...this.localActor.escortDucks.map((escort) => escort.duckId)].join(',');
    const nextIds = (profile.duckIds ?? [profile.duckId]).join(',');
    if (profile.nickname !== this.localActor.nickname || profile.avatarId !== this.localActor.avatarId || profile.duckId !== this.localActor.duckId || currentIds !== nextIds) {
      this.swapActorRigs(this.localActor, profile.nickname, profile.avatarId, profile.duckId, profile.duckIds);
    }
  }

  emitLocalPosNow(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmitMoveAt < 65) return;
    this.lastEmitMoveAt = now;
    const p2 = world3DTo2D(this.localActor.x, this.localActor.z);
    const dir: Dir4 = yawToDir4(this.localActor.yaw);
    const pose: Pose3D = {
      yaw: this.localActor.yaw,
      speed: this.localActor.speed,
      duckX: this.localActor.duckX,
      duckZ: this.localActor.duckZ,
      duckYaw: this.localActor.duckYaw,
      ducks: this.localActor.escortDucks.map((escort) => ({ x: escort.x, z: escort.z, yaw: escort.yaw })),
    };
    useGameStore.getState().setLocalPos(Math.round(p2.x), Math.round(p2.y), dir, zoneAt(useGameStore.getState().currentMap, p2.x, p2.y), pose);
  }

  private upsertRemoteEntity(player: RemotePlayer): void {
    if (player.userId === useGameStore.getState().user.id) return;
    const existing = this.remoteEntities.get(player.userId);
    const p3 = world2DTo3D(player.x, player.y);
    const yaw = typeof player.yaw === 'number' ? player.yaw : dirToYaw(player.dir);
    if (existing) {
      existing.data = { ...existing.data, ...player };
      existing.targetX3D = p3.x;
      existing.targetZ3D = p3.z;
      existing.targetYaw = yaw;
      existing.remoteDuckTarget = typeof player.duckX === 'number' && typeof player.duckZ === 'number' ? { x: player.duckX, z: player.duckZ, yaw: player.duckYaw } : existing.remoteDuckTarget;
      if (Array.isArray(player.ducks)) existing.remoteEscortTargets = player.ducks;
      const escortChanged = player.duckIds !== undefined
        && player.duckIds.filter((id) => id !== player.duckId).join(',') !== existing.actor.escortDucks.map((escort) => escort.duckId).join(',');
      if (existing.actor.nickname !== player.nickname || existing.actor.avatarId !== player.avatarId || existing.actor.duckId !== player.duckId || escortChanged) this.swapActorRigs(existing.actor, player.nickname, player.avatarId, player.duckId, player.duckIds);
      return;
    }
    const actor = this.createActor(player.userId, player.nickname, player.avatarId, player.duckId, player.x, player.y, yaw, false, player.duckIds);
    if (typeof player.duckX === 'number' && typeof player.duckZ === 'number') {
      actor.duckX = player.duckX;
      actor.duckZ = player.duckZ;
      actor.duckYaw = player.duckYaw ?? actor.duckYaw;
    }
    this.remoteEntities.set(player.userId, {
      data: player, actor, targetX3D: p3.x, targetZ3D: p3.z, targetYaw: yaw,
      remoteDuckTarget: typeof player.duckX === 'number' && typeof player.duckZ === 'number' ? { x: player.duckX, z: player.duckZ, yaw: player.duckYaw } : undefined,
      remoteEscortTargets: Array.isArray(player.ducks) ? player.ducks : undefined,
    });
  }

  private bindEvents(): void {
    this.unsubs.push(
      gameEventBus.on('game:teleport', ({ x, y }) => {
        this.inputController?.clearWaypointsAndPending();
        const safe = snapToWalkableWorld(x, y);
        const p3 = world2DTo3D(safe.x, safe.y);
        this.localActor.x = p3.x;
        this.localActor.z = p3.z;
        this.localActor.speed = 0;
        this.localActor.duckX = p3.x - Math.sin(this.localActor.yaw) * DUCK_LINE_SPACING;
        this.localActor.duckZ = p3.z - Math.cos(this.localActor.yaw) * DUCK_LINE_SPACING;
        this.localActor.duckVx = 0;
        this.localActor.duckVz = 0;
        this.localActor.duckYaw = this.localActor.yaw;
        for (const escort of this.localActor.escortDucks) {
          const target = escortFormationTarget(this.localActor, escort.slot);
          escort.x = target.x;
          escort.z = target.z;
          escort.vx = 0;
          escort.vz = 0;
          escort.yaw = this.localActor.yaw;
        }
        this.cameraController.snapTo(p3.x, p3.z);
        this.particles.burst(p3.x, 1, p3.z, 'sparkles', 10);
        useGameStore.getState().setWalkTarget(null);
        this.emitLocalPosNow(true);
      }),
      gameEventBus.on('game:walkTo', ({ x, y }) => {
        this.inputController?.clearWaypointsAndPending();
        this.inputController?.startWalkTo2D(x, y);
      }),
      gameEventBus.on('game:localProfileUpdated', ({ nickname, avatarId, duckId, duckIds }) => { this.localPreviewProfile = null; this.swapActorRigs(this.localActor, nickname, avatarId, duckId, duckIds); }),
      gameEventBus.on('game:localProfilePreview', ({ nickname, avatarId, duckId, duckIds }) => { this.localPreviewProfile = { nickname, avatarId, duckId, duckIds }; this.swapActorRigs(this.localActor, nickname, avatarId, duckId, duckIds); }),
      gameEventBus.on('game:localEmote', ({ emoteId, text }) => startDualEmote3D(this.localActor, emoteId, text, this.particles, true)),
      gameEventBus.on('game:localV2Action', ({ kind, id }) => startV2Action3D(this.localActor, kind, id, this.particles)),
      gameEventBus.on('game:spawnParticles', ({ targetUserId, kind }) => {
        const target = targetUserId && targetUserId !== useGameStore.getState().user.id ? this.remoteEntities.get(targetUserId)?.actor : this.localActor;
        if (target) this.particles.burst(target.duckX, 0.85, target.duckZ, kind, 10);
      }),
      gameEventBus.on('game:remoteSnapshot', ({ players }) => {
        const keep = new Set(players.map((player) => player.userId));
        for (const [userId, entity] of this.remoteEntities) {
          if (!keep.has(userId)) { this.removeActorFromScene(entity.actor); this.remoteEntities.delete(userId); }
        }
        players.forEach((player) => this.upsertRemoteEntity(player));
      }),
      gameEventBus.on('game:remoteJoined', ({ player }) => this.upsertRemoteEntity(player)),
      gameEventBus.on('game:remoteLeft', ({ userId }) => {
        const entity = this.remoteEntities.get(userId);
        if (entity) { this.removeActorFromScene(entity.actor); this.remoteEntities.delete(userId); }
      }),
      gameEventBus.on('game:remoteMoved', ({ userId, x, y, dir, zone, yaw, duckX, duckZ, duckYaw, ducks }) => {
        const entity = this.remoteEntities.get(userId);
        if (!entity) return;
        const p3 = world2DTo3D(x, y);
        entity.data = { ...entity.data, x, y, dir, zone: zone ?? entity.data.zone, yaw, duckX, duckZ, duckYaw };
        entity.targetX3D = p3.x;
        entity.targetZ3D = p3.z;
        entity.targetYaw = typeof yaw === 'number' ? yaw : (Math.hypot(p3.x - entity.actor.x, p3.z - entity.actor.z) > 0.15 ? Math.atan2(p3.x - entity.actor.x, p3.z - entity.actor.z) : dirToYaw(dir));
        if (typeof duckX === 'number' && typeof duckZ === 'number') entity.remoteDuckTarget = { x: duckX, z: duckZ, yaw: duckYaw };
        if (Array.isArray(ducks)) entity.remoteEscortTargets = ducks;
      }),
      gameEventBus.on('game:remoteProfileUpdated', ({ userId, nickname, avatarId, duckId, duckIds }) => {
        const entity = this.remoteEntities.get(userId);
        if (!entity) return;
        entity.data = { ...entity.data, nickname, avatarId, duckId, ...(duckIds ? { duckIds } : {}) };
        this.swapActorRigs(entity.actor, nickname, avatarId, duckId, duckIds);
      }),
      gameEventBus.on('game:remoteEmote', ({ userId, emoteId, text }) => { const actor = this.remoteEntities.get(userId)?.actor; if (actor) startDualEmote3D(actor, emoteId, text, this.particles, false); }),
      gameEventBus.on('game:remoteV2Action', ({ userId, kind, id }) => { const actor = this.remoteEntities.get(userId)?.actor; if (actor) startV2Action3D(actor, kind, id, this.particles); }),
      gameEventBus.on('game:remotePetDuck', ({ targetUserId }) => { const actor = targetUserId === useGameStore.getState().user.id ? this.localActor : this.remoteEntities.get(targetUserId)?.actor; if (actor) this.particles.burst(actor.duckX, 0.85, actor.duckZ, 'hearts', 10); }),
      gameEventBus.on('game:setInputLocked', ({ locked }) => {
        this.inputController?.setInputLocked(locked);
        if (locked) cancelEmote3D(this.localActor);
      }),
    );
  }

  updateActors(elapsedSec: number, dt: number, cameraOrbitYaw: number): void {
    updateActorAnimation3D(this.localActor, elapsedSec, dt, this.particles, undefined, cameraOrbitYaw);
    const local = this.localActor;
    syncWaist(local.avatarRig, useGameStore.getState().equippedWaist, local.walkPhase, local.speed, elapsedSec);
    for (const entity of this.remoteEntities.values()) {
      const dx = entity.targetX3D - entity.actor.x;
      const dz = entity.targetZ3D - entity.actor.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 14) {
        entity.actor.x = entity.targetX3D;
        entity.actor.z = entity.targetZ3D;
        entity.actor.yaw = normalizeAngle(entity.targetYaw);
        entity.actor.speed = 0;
      } else if (distance > 0.05) {
        const alpha = 1 - Math.exp(-10 * dt);
        entity.actor.x += dx * alpha;
        entity.actor.z += dz * alpha;
        entity.actor.yaw = lerpAngle(entity.actor.yaw, Math.atan2(dx, dz), 1 - Math.exp(-12 * dt));
        entity.actor.speed = Math.min(8.6, distance * 8);
      } else {
        entity.actor.x = entity.targetX3D;
        entity.actor.z = entity.targetZ3D;
        entity.actor.yaw = lerpAngle(entity.actor.yaw, entity.targetYaw, 1 - Math.exp(-10 * dt));
        entity.actor.speed = 0;
      }
      updateActorAnimation3D(entity.actor, elapsedSec, dt, this.particles, entity.remoteDuckTarget, cameraOrbitYaw, entity.remoteEscortTargets);
      syncWaist(entity.actor.avatarRig, entity.data.waistId, entity.actor.walkPhase, entity.actor.speed, elapsedSec);
    }
  }

  getLocalActor(): Actor3D { return this.localActor; }

  getRemoteState(): Array<Record<string, unknown>> {
    return Array.from(this.remoteEntities.values()).map((entity) => {
      const pos = world3DTo2D(entity.actor.x, entity.actor.z);
      const duck = world3DTo2D(entity.actor.duckX, entity.actor.duckZ);
      return {
        userId: entity.data.userId, nickname: entity.actor.nickname, x: Math.round(pos.x), y: Math.round(pos.y), duckX: Math.round(duck.x), duckY: Math.round(duck.y),
        dir: yawToDir4(entity.actor.yaw), duckDir: yawToDir4(entity.actor.duckYaw), yaw: Number(entity.actor.yaw.toFixed(3)), duckYaw: Number(entity.actor.duckYaw.toFixed(3)),
        emotePlaying: entity.actor.emote !== null, activeEmoteId: entity.actor.emote?.id ?? null, duckKey: entity.actor.duckId, avatarKey: entity.actor.avatarId,
        duckKeys: [entity.actor.duckId, ...entity.actor.escortDucks.map((escort) => escort.duckId)],
        waistId: entity.actor.avatarRig.waist?.userData.itemId ?? null,
        baseAvatarGlb: entity.actor.avatarRig.baseGlbId, baseDuckGlb: entity.actor.duckRig.baseGlbId,
      };
    });
  }

  dispose(): void {
    this.disposed = true;
    this.unsubs.forEach((unsubscribe) => unsubscribe());
    this.unsubs.length = 0;
    this.removeActorFromScene(this.localActor);
    for (const entity of this.remoteEntities.values()) this.removeActorFromScene(entity.actor);
    this.remoteEntities.clear();
    this.remoteHitboxes.length = 0;
  }
}

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  DEFAULT_SPAWN,
  getZoneName,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type BuildingConfig,
} from '../constants/catalog';
import { COZY_HOME_BUILDING } from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import type { Dir4, Pose3D, RemotePlayer } from '../types/game';
import { playSound } from '../utils/audio';
import { gameEventBus } from './eventBus';
import { findSmoothPath, isWalkableWorld, snapToWalkableWorld, type GridPoint } from './pathfinding';
import {
  cancelEmote3D,
  createNameplateSprite,
  ParticleSystem3D,
  startDualEmote3D,
  startV2Action3D,
  updateActorAnimation3D,
  type Actor3D,
} from './three3d/choreography3d';
import {
  dirToYaw,
  lerpAngle,
  normalizeAngle,
  world2DTo3D,
  world3DTo2D,
  yawToDir4,
} from './three3d/coords3d';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { modelCache3D } from './three3d/modelLoader3d';
import { buildTownWorld3D } from './three3d/sceneWorld3d';

const CAM_HEIGHT = 7.4;
const CAM_BACK = 13.6;

interface RemoteEntity3D {
  data: RemotePlayer;
  actor: Actor3D;
  targetX3D: number;
  targetZ3D: number;
  targetYaw: number;
  remoteDuckTarget?: { x: number; z: number; yaw?: number };
}

function disposeObjectMaterials(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const sm = m as THREE.MeshStandardMaterial & THREE.SpriteMaterial;
        if (sm.map && !sm.map.userData?.sharedCache) sm.map.dispose();
        if (sm.emissiveMap && sm.emissiveMap !== sm.map && !sm.emissiveMap.userData?.sharedCache) {
          sm.emissiveMap.dispose();
        }
        m.dispose();
      }
    }
  });
}

export function Town3DView() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(320, container.clientWidth || 1280);
    const height = Math.max(240, container.clientHeight || 680);

    // 1. Scene, Renderer, Camera & Child-Friendly Anti-Glare Lighting
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#cfefff');
    scene.fog = new THREE.Fog('#d8f3ff', 54, 138);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 240);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const glCtx = renderer.getContext();
    const webglContext =
      typeof WebGL2RenderingContext !== 'undefined' && glCtx instanceof WebGL2RenderingContext
        ? 'webgl2'
        : 'webgl';

    const pmremGen = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGen.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGen.dispose();

    const hemiLight = new THREE.HemisphereLight('#eef9ff', '#a8de92', 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff7e2', 1.25);
    sunLight.position.set(22, 34, 20);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 110;
    const shadowHalf = 36;
    sunLight.shadow.camera.left = -shadowHalf;
    sunLight.shadow.camera.right = shadowHalf;
    sunLight.shadow.camera.top = shadowHalf;
    sunLight.shadow.camera.bottom = -shadowHalf;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 2. Build 120m x 120m Storybook 3D World & Particle System
    const world = buildTownWorld3D(scene);
    const particles = new ParticleSystem3D(scene);

    // 3. Actor Factory & Hot-Swap Rig Helper
    const remoteHitboxes: THREE.Mesh[] = [];

    const createActor = (
      userId: string,
      nickname: string,
      avatarId: string,
      duckId: string,
      x2d: number,
      y2d: number,
      initialYaw: number,
      isLocal: boolean
    ): Actor3D => {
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
      if (!isLocal) {
        remoteHitboxes.push(hitbox);
      }

      const sinY = Math.sin(initialYaw);
      const cosY = Math.cos(initialYaw);
      const duckX = p3.x + cosY * 0.95 - sinY * 0.85;
      const duckZ = p3.z - sinY * 0.95 - cosY * 0.85;

      avatarRig.root.position.set(p3.x, 0, p3.z);
      avatarRig.root.rotation.y = initialYaw;
      duckRig.root.position.set(duckX, 0, duckZ);
      duckRig.root.rotation.y = initialYaw;

      scene.add(avatarRig.root);
      scene.add(duckRig.root);

      return {
        userId,
        nickname,
        isLocal,
        avatarId,
        duckId,
        avatarRig,
        duckRig,
        nameplate,
        bubble: null,
        hitbox,
        x: p3.x,
        z: p3.z,
        yaw: initialYaw,
        speed: 0,
        walkPhase: 0,
        duckX,
        duckZ,
        duckVx: 0,
        duckVz: 0,
        duckYaw: initialYaw,
        duckPhase: 0,
        duckSwimming: false,
        splashCooldown: 0,
        emote: null,
        lastV2Action: null,
      };
    };

    const swapSeqMap = new WeakMap<Actor3D, { avatar: number; duck: number }>();
    const getSwapSeq = (actor: Actor3D) => {
      let entry = swapSeqMap.get(actor);
      if (!entry) {
        entry = { avatar: 0, duck: 0 };
        swapSeqMap.set(actor, entry);
      }
      return entry;
    };

    const swapActorRigs = (actor: Actor3D, nickname: string, avatarId: string, duckId: string) => {
      const nickChanged = actor.nickname !== nickname;
      actor.nickname = nickname;
      actor.avatarId = avatarId;
      actor.duckId = duckId;
      const seq = getSwapSeq(actor);
      const myAvatarSeq = ++seq.avatar;
      const myDuckSeq = ++seq.duck;

      const replaceAvatar = async () => {
        const nextRig = await modelCache3D.createAvatarRig(avatarId);
        if (seq.avatar !== myAvatarSeq || actor.avatarId !== avatarId || disposed) {
          disposeObjectMaterials(nextRig.root);
          return;
        }
        const prevRoot = actor.avatarRig.root;
        nextRig.root.position.copy(prevRoot.position);
        nextRig.root.rotation.copy(prevRoot.rotation);
        // Move nameplate, bubble, and hitbox to new rig
        nextRig.root.add(actor.nameplate);
        nextRig.root.add(actor.hitbox);
        if (actor.bubble) nextRig.root.add(actor.bubble);
        scene.remove(prevRoot);
        disposeObjectMaterials(prevRoot);
        scene.add(nextRig.root);
        actor.avatarRig = nextRig;
      };

      const replaceDuck = async () => {
        const nextDuck = await modelCache3D.createDuckRig(duckId);
        if (seq.duck !== myDuckSeq || actor.duckId !== duckId || disposed) {
          disposeObjectMaterials(nextDuck.root);
          return;
        }
        const prevRoot = actor.duckRig.root;
        nextDuck.root.position.copy(prevRoot.position);
        nextDuck.root.rotation.copy(prevRoot.rotation);
        scene.remove(prevRoot);
        disposeObjectMaterials(prevRoot);
        scene.add(nextDuck.root);
        actor.duckRig = nextDuck;
      };

      if (nickChanged) {
        actor.avatarRig.root.remove(actor.nameplate);
        const prevMat = actor.nameplate.material as THREE.SpriteMaterial;
        if (prevMat.map) prevMat.map.dispose();
        prevMat.dispose();
        actor.nameplate = createNameplateSprite(nickname, actor.isLocal);
        actor.avatarRig.root.add(actor.nameplate);
      }

      void replaceAvatar();
      void replaceDuck();
    };

    const removeActorFromScene = (actor: Actor3D) => {
      const idx = remoteHitboxes.indexOf(actor.hitbox);
      if (idx >= 0) remoteHitboxes.splice(idx, 1);
      scene.remove(actor.avatarRig.root);
      scene.remove(actor.duckRig.root);
      disposeObjectMaterials(actor.avatarRig.root);
      disposeObjectMaterials(actor.duckRig.root);
    };

    // 4. Local & Remote Actor State
    let disposed = false;
    const initialStore = useGameStore.getState();
    const safeStart = snapToWalkableWorld(
      initialStore.localPos.x || DEFAULT_SPAWN.x,
      initialStore.localPos.y || DEFAULT_SPAWN.y
    );
    const localActor = createActor(
      initialStore.user.id || 'local',
      initialStore.user.nickname || '小鸭冒险家',
      initialStore.user.avatar_id || 'avatar_01_overalls',
      initialStore.user.duck_id || 'duck_01_snow',
      safeStart.x,
      safeStart.y,
      dirToYaw(initialStore.localPos.dir || 'down'),
      true
    );

    let localPreviewProfile: { nickname: string; avatarId: string; duckId: string } | null = null;

    const syncLocalProfileFromStore = () => {
      const profile = localPreviewProfile ?? {
        nickname: useGameStore.getState().user.nickname,
        avatarId: useGameStore.getState().user.avatar_id,
        duckId: useGameStore.getState().user.duck_id,
      };
      if (
        profile.nickname !== localActor.nickname ||
        profile.avatarId !== localActor.avatarId ||
        profile.duckId !== localActor.duckId
      ) {
        swapActorRigs(localActor, profile.nickname, profile.avatarId, profile.duckId);
      }
    };

    const remoteEntities = new Map<string, RemoteEntity3D>();
    let waypoints: GridPoint[] = [];
    let pendingBuilding: BuildingConfig | null = null;
    let pendingCozyHome = false;
    let inputLocked = initialStore.activeModal !== null;
    let cameraZoom = 1.0;
    let cameraOrbitYaw = 0;
    let isOrbitDragging = false;
    let lastOrbitX = 0;
    const cameraTarget = new THREE.Vector3(localActor.x, 0.9, localActor.z);
    camera.position.set(localActor.x, CAM_HEIGHT, localActor.z + CAM_BACK);
    camera.lookAt(cameraTarget);

    const keysPressed = new Set<string>();
    const WALK_SPEED_M_S = 8.6; // ~172 px/s in 2D equivalent: brisk, child-friendly & responsive
    let lastEmitMoveAt = 0;

    const emitLocalPosNow = (force = false) => {
      const now = performance.now();
      if (!force && now - lastEmitMoveAt < 65) return;
      lastEmitMoveAt = now;
      const p2 = world3DTo2D(localActor.x, localActor.z);
      const x2 = Math.round(p2.x);
      const y2 = Math.round(p2.y);
      const dir: Dir4 = yawToDir4(localActor.yaw);
      const zone = getZoneName(x2, y2);
      const pose: Pose3D = {
        yaw: localActor.yaw,
        speed: localActor.speed,
        duckX: localActor.duckX,
        duckZ: localActor.duckZ,
        duckYaw: localActor.duckYaw,
      };
      useGameStore.getState().setLocalPos(x2, y2, dir, zone, pose);
    };

    const startWalkTo2D = (targetX2D: number, targetY2D: number): { dest: GridPoint; waypointCount: number } => {
      cancelEmote3D(localActor);
      const cur2D = world3DTo2D(localActor.x, localActor.z);
      const dest = snapToWalkableWorld(targetX2D, targetY2D);
      const path = findSmoothPath(cur2D.x, cur2D.y, dest.x, dest.y);
      waypoints = path;
      const dest3 = world2DTo3D(dest.x, dest.y);
      world.showClickRing(dest3.x, dest3.z);
      useGameStore.getState().setWalkTarget(dest);
      return { dest, waypointCount: path.length };
    };

    const upsertRemoteEntity = (p: RemotePlayer) => {
      if (p.userId === useGameStore.getState().user.id) return;
      const existing = remoteEntities.get(p.userId);
      const p3 = world2DTo3D(p.x, p.y);
      const yaw = typeof p.yaw === 'number' ? p.yaw : dirToYaw(p.dir);
      if (existing) {
        existing.data = { ...existing.data, ...p };
        existing.targetX3D = p3.x;
        existing.targetZ3D = p3.z;
        existing.targetYaw = yaw;
        if (typeof p.duckX === 'number' && typeof p.duckZ === 'number') {
          existing.remoteDuckTarget = { x: p.duckX, z: p.duckZ, yaw: p.duckYaw };
        }
        if (
          existing.actor.nickname !== p.nickname ||
          existing.actor.avatarId !== p.avatarId ||
          existing.actor.duckId !== p.duckId
        ) {
          swapActorRigs(existing.actor, p.nickname, p.avatarId, p.duckId);
        }
        return;
      }
      const actor = createActor(p.userId, p.nickname, p.avatarId, p.duckId, p.x, p.y, yaw, false);
      if (typeof p.duckX === 'number' && typeof p.duckZ === 'number') {
        actor.duckX = p.duckX;
        actor.duckZ = p.duckZ;
        if (typeof p.duckYaw === 'number') actor.duckYaw = p.duckYaw;
      }
      remoteEntities.set(p.userId, {
        data: p,
        actor,
        targetX3D: p3.x,
        targetZ3D: p3.z,
        targetYaw: yaw,
        remoteDuckTarget:
          typeof p.duckX === 'number' && typeof p.duckZ === 'number'
            ? { x: p.duckX, z: p.duckZ, yaw: p.duckYaw }
            : undefined,
      });
    };

    // Hydrate any remote players already in store
    for (const p of Object.values(initialStore.remotePlayers)) {
      upsertRemoteEntity(p);
    }

    // 5. Preload all 20 standardized .glb models and hot-upgrade initial actors
    void modelCache3D.preloadAll20().then(() => {
      if (disposed) return;
      swapActorRigs(localActor, localActor.nickname, localActor.avatarId, localActor.duckId);
      for (const ent of remoteEntities.values()) {
        swapActorRigs(ent.actor, ent.actor.nickname, ent.actor.avatarId, ent.actor.duckId);
      }
      renderer.render(scene, camera);
    });

    // 6. Raycaster Click & Wheel Zoom Input
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const groundPlaneMath = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    const onContextMenu = (ev: MouseEvent) => ev.preventDefault();
    const onPointerMove = (ev: PointerEvent) => {
      if (!isOrbitDragging) return;
      cameraOrbitYaw -= (ev.clientX - lastOrbitX) * 0.006;
      lastOrbitX = ev.clientX;
    };
    const onPointerUp = () => {
      isOrbitDragging = false;
    };

    const onPointerDown = (ev: PointerEvent) => {
      if (ev.button === 2) {
        isOrbitDragging = true;
        lastOrbitX = ev.clientX;
        return;
      }
      if (ev.button !== 0) return;
      if (inputLocked || useGameStore.getState().activeModal !== null) return;
      if (useGameStore.getState().sceneMode !== 'town') return;

      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      // Priority 1: Remote Player 3D Hitbox -> PlayerPopupCard
      if (remoteHitboxes.length > 0) {
        const hitPlayers = raycaster.intersectObjects(remoteHitboxes, false);
        if (hitPlayers.length > 0) {
          const uid = hitPlayers[0].object.userData?.remoteUserId as string | undefined;
          if (uid) {
            playSound('click_pop');
            useGameStore.getState().setSelectedPlayerId(uid);
            return;
          }
        }
      }

      // Priority 2: Cozy Home Cottage -> Walk / Enter Home
      const hitHome = raycaster.intersectObject(world.cozyHomeHitbox, false);
      if (hitHome.length > 0) {
        playSound('click_pop');
        const cur2D = world3DTo2D(localActor.x, localActor.z);
        if (Math.hypot(cur2D.x - COZY_HOME_BUILDING.x, cur2D.y - (COZY_HOME_BUILDING.y + 80)) <= 165) {
          useGameStore.getState().setSceneMode('home');
        } else {
          pendingBuilding = null;
          pendingCozyHome = true;
          startWalkTo2D(COZY_HOME_BUILDING.x, COZY_HOME_BUILDING.y + 88);
        }
        return;
      }

      // Priority 3: 4 Town Buildings -> Walk to Door / Open Modal
      const hitBuildings = raycaster.intersectObjects(world.buildingHitboxes, false);
      if (hitBuildings.length > 0) {
        const ud = hitBuildings[0].object.userData as {
          building?: BuildingConfig;
          doorX2D?: number;
          doorY2D?: number;
        };
        if (ud?.building && typeof ud.doorX2D === 'number' && typeof ud.doorY2D === 'number') {
          playSound('click_pop');
          const cur2D = world3DTo2D(localActor.x, localActor.z);
          if (Math.hypot(cur2D.x - ud.doorX2D, cur2D.y - ud.doorY2D) <= 145) {
            useGameStore.getState().setActiveModal(ud.building.modal, ud.building.shopTab);
          } else {
            pendingCozyHome = false;
            pendingBuilding = ud.building;
            startWalkTo2D(ud.doorX2D, ud.doorY2D);
          }
          return;
        }
      }

      // Priority 4: Ground Plane Intersection -> Smooth Path Walk (fountain/pond fall through cleanly)
      const hitPt = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlaneMath, hitPt)) {
        pendingBuilding = null;
        pendingCozyHome = false;
        const p2 = world3DTo2D(hitPt.x, hitPt.z);
        const clampedX = Math.max(70, Math.min(WORLD_WIDTH - 70, p2.x));
        const clampedY = Math.max(110, Math.min(WORLD_HEIGHT - 60, p2.y));
        startWalkTo2D(clampedX, clampedY);
      }
    };

    const onWheel = (ev: WheelEvent) => {
      if (useGameStore.getState().sceneMode !== 'town') return;
      cameraZoom = Math.max(0.72, Math.min(1.45, cameraZoom + Math.sign(ev.deltaY) * 0.08));
    };

    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const k = ev.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        keysPressed.add(k);
      }
    };

    const onKeyUp = (ev: KeyboardEvent) => {
      keysPressed.delete(ev.key.toLowerCase());
    };

    const onBlur = () => {
      keysPressed.clear();
    };

    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    // 7. ResizeObserver for 1280x720 / 1920x1080 / Responsive Viewports
    const handleResize = () => {
      const w = Math.max(200, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // 8. EventBus Subscriptions (full parity with TownScene + 3D pose sync)
    const unsubs = [
      gameEventBus.on('game:teleport', ({ x, y }) => {
        const safe = snapToWalkableWorld(x, y);
        const p3 = world2DTo3D(safe.x, safe.y);
        waypoints = [];
        pendingBuilding = null;
        pendingCozyHome = false;
        cancelEmote3D(localActor);
        localActor.x = p3.x;
        localActor.z = p3.z;
        localActor.speed = 0;
        const sinY = Math.sin(localActor.yaw);
        const cosY = Math.cos(localActor.yaw);
        localActor.duckX = p3.x + cosY * 0.95 - sinY * 0.85;
        localActor.duckZ = p3.z - sinY * 0.95 - cosY * 0.85;
        localActor.duckVx = 0;
        localActor.duckVz = 0;
        localActor.duckYaw = localActor.yaw;
        cameraTarget.set(p3.x, 0.8, p3.z);
        camera.position.set(p3.x, CAM_HEIGHT * cameraZoom, p3.z + CAM_BACK * cameraZoom);
        camera.lookAt(cameraTarget);
        particles.burst(p3.x, 1.0, p3.z, 'sparkles', 10);
        useGameStore.getState().setWalkTarget(null);
        emitLocalPosNow(true);
      }),
      gameEventBus.on('game:walkTo', ({ x, y }) => {
        pendingBuilding = null;
        pendingCozyHome = false;
        startWalkTo2D(x, y);
      }),
      gameEventBus.on('game:localProfileUpdated', ({ nickname, avatarId, duckId }) => {
        localPreviewProfile = null;
        swapActorRigs(localActor, nickname, avatarId, duckId);
      }),
      gameEventBus.on('game:localProfilePreview', ({ nickname, avatarId, duckId }) => {
        localPreviewProfile = { nickname, avatarId, duckId };
        swapActorRigs(localActor, nickname, avatarId, duckId);
      }),
      gameEventBus.on('game:localEmote', ({ emoteId, text }) => {
        startDualEmote3D(localActor, emoteId, text, particles, true);
      }),
      gameEventBus.on('game:localV2Action', ({ kind, id }) => {
        startV2Action3D(localActor, kind, id, particles);
      }),
      gameEventBus.on('game:spawnParticles', ({ targetUserId, kind }) => {
        if (!targetUserId || targetUserId === useGameStore.getState().user.id) {
          particles.burst(localActor.duckX, 0.85, localActor.duckZ, kind, 10);
          return;
        }
        const rem = remoteEntities.get(targetUserId);
        if (rem) {
          particles.burst(rem.actor.duckX, 0.85, rem.actor.duckZ, kind, 10);
        }
      }),
      gameEventBus.on('game:remoteSnapshot', ({ players }) => {
        const keep = new Set(players.map((p) => p.userId));
        for (const [uid, ent] of remoteEntities.entries()) {
          if (!keep.has(uid)) {
            removeActorFromScene(ent.actor);
            remoteEntities.delete(uid);
          }
        }
        for (const p of players) {
          upsertRemoteEntity(p);
        }
      }),
      gameEventBus.on('game:remoteJoined', ({ player }) => {
        upsertRemoteEntity(player);
      }),
      gameEventBus.on('game:remoteLeft', ({ userId }) => {
        const ent = remoteEntities.get(userId);
        if (ent) {
          removeActorFromScene(ent.actor);
          remoteEntities.delete(userId);
        }
      }),
      gameEventBus.on('game:remoteMoved', ({ userId, x, y, dir, zone, yaw, duckX, duckZ, duckYaw }) => {
        const ent = remoteEntities.get(userId);
        if (!ent) return;
        const p3 = world2DTo3D(x, y);
        ent.data.x = x;
        ent.data.y = y;
        ent.data.dir = dir;
        if (zone) ent.data.zone = zone;
        ent.targetX3D = p3.x;
        ent.targetZ3D = p3.z;
        if (typeof yaw === 'number') {
          ent.targetYaw = yaw;
        } else {
          const dx = p3.x - ent.actor.x;
          const dz = p3.z - ent.actor.z;
          ent.targetYaw = Math.hypot(dx, dz) > 0.15 ? Math.atan2(dx, dz) : dirToYaw(dir);
        }
        if (typeof duckX === 'number' && typeof duckZ === 'number') {
          ent.remoteDuckTarget = { x: duckX, z: duckZ, yaw: duckYaw };
        }
      }),
      gameEventBus.on('game:remoteProfileUpdated', ({ userId, nickname, avatarId, duckId }) => {
        const ent = remoteEntities.get(userId);
        if (!ent) return;
        ent.data.nickname = nickname;
        ent.data.avatarId = avatarId;
        ent.data.duckId = duckId;
        swapActorRigs(ent.actor, nickname, avatarId, duckId);
      }),
      gameEventBus.on('game:remoteEmote', ({ userId, emoteId, text }) => {
        const ent = remoteEntities.get(userId);
        if (!ent) return;
        startDualEmote3D(ent.actor, emoteId, text, particles, false);
      }),
      gameEventBus.on('game:remoteV2Action', ({ userId, kind, id }) => {
        const ent = remoteEntities.get(userId);
        if (!ent) return;
        startV2Action3D(ent.actor, kind, id, particles);
      }),
      gameEventBus.on('game:remotePetDuck', ({ targetUserId }) => {
        if (targetUserId === useGameStore.getState().user.id) {
          particles.burst(localActor.duckX, 0.85, localActor.duckZ, 'hearts', 10);
        } else {
          const ent = remoteEntities.get(targetUserId);
          if (ent) particles.burst(ent.actor.duckX, 0.85, ent.actor.duckZ, 'hearts', 10);
        }
      }),
      gameEventBus.on('game:setInputLocked', ({ locked }) => {
        inputLocked = locked;
        if (locked) keysPressed.clear();
      }),
    ];

    // 9. Rolling FPS Telemetry & Window Debug/E2E Bridge
    let fpsSamples = 0;
    let fpsAccum = 0;
    let currentFps = 60;

    const win = window as unknown as {
      __DUCK_TOWN_SCENE__?: Record<string, unknown>;
    };
    win.__DUCK_TOWN_SCENE__ = {
      setCameraZoom: (z: number) => {
        cameraZoom = Math.max(0.72, Math.min(1.45, Number(z) || 1.0));
        return cameraZoom;
      },
      walkToWorld: (x: number, y: number) => {
        pendingBuilding = null;
        pendingCozyHome = false;
        return startWalkTo2D(x, y);
      },
      worldToScreen: (x: number, y: number) => {
        const p3 = world2DTo3D(x, y);
        const v = new THREE.Vector3(p3.x, 0.05, p3.z);
        v.project(camera);
        const rect = renderer.domElement.getBoundingClientRect();
        return {
          clientX: Math.round(rect.left + ((v.x + 1) * 0.5) * rect.width),
          clientY: Math.round(rect.top + ((-v.y + 1) * 0.5) * rect.height),
        };
      },
      getState: () => {
        const local2D = world3DTo2D(localActor.x, localActor.z);
        const duck2D = world3DTo2D(localActor.duckX, localActor.duckZ);
        const lx = Math.round(local2D.x);
        const ly = Math.round(local2D.y);
        const dx = Math.round(duck2D.x);
        const dy = Math.round(duck2D.y);
        const lastWp = waypoints[waypoints.length - 1] ?? null;
        return {
          ready: true,
          engine: 'three-3d',
          webglContext,
          loadedGlbCount: modelCache3D.loadedIds.size,
          loadedGlbIds: Array.from(modelCache3D.loadedIds),
          failedGlbIds: Array.from(modelCache3D.failedIds),
          triangles: renderer.info.render.triangles,
          drawCalls: renderer.info.render.calls,
          fps: Math.round(currentFps),
          cameraZoom: Number(cameraZoom.toFixed(2)),
          localX: lx,
          localY: ly,
          duckX: dx,
          duckY: dy,
          duckDist: Math.round(Math.hypot(lx - dx, ly - dy)),
          localYaw: Number(localActor.yaw.toFixed(3)),
          localDuckYaw: Number(localActor.duckYaw.toFixed(3)),
          duckSwimming: localActor.duckSwimming,
          isMoving: waypoints.length > 0 || localActor.speed > 0.25,
          waypointCount: waypoints.length,
          target: lastWp ? { x: Math.round(lastWp.x), y: Math.round(lastWp.y) } : null,
          localAvatarKey: localActor.avatarId,
          localDuckKey: localActor.duckId,
          localDir: yawToDir4(localActor.yaw),
          localDuckDir: yawToDir4(localActor.duckYaw),
          localEmotePlaying: localActor.emote !== null,
          localActiveEmoteId: localActor.emote ? localActor.emote.id : null,
          localLastV2Action: localActor.lastV2Action,
          cozyHomePos: { x: COZY_HOME_BUILDING.x, y: COZY_HOME_BUILDING.y },
          has4DirSheet: true,
          remoteCount: remoteEntities.size,
          remotePlayers: Array.from(remoteEntities.values()).map((ent) => {
            const rp2 = world3DTo2D(ent.actor.x, ent.actor.z);
            const rd2 = world3DTo2D(ent.actor.duckX, ent.actor.duckZ);
            return {
              userId: ent.data.userId,
              nickname: ent.actor.nickname,
              x: Math.round(rp2.x),
              y: Math.round(rp2.y),
              duckX: Math.round(rd2.x),
              duckY: Math.round(rd2.y),
              dir: yawToDir4(ent.actor.yaw),
              duckDir: yawToDir4(ent.actor.duckYaw),
              yaw: Number(ent.actor.yaw.toFixed(3)),
              duckYaw: Number(ent.actor.duckYaw.toFixed(3)),
              emotePlaying: ent.actor.emote !== null,
              activeEmoteId: ent.actor.emote ? ent.actor.emote.id : null,
              duckKey: ent.actor.duckId,
              avatarKey: ent.actor.avatarId,
              baseAvatarGlb: ent.actor.avatarRig.baseGlbId,
              baseDuckGlb: ent.actor.duckRig.baseGlbId,
            };
          }),
        };
      },
    };

    gameEventBus.emit('ui:sceneReady', { ready: true });

    // 10. Main 60FPS Render & Physics Loop
    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);

      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const elapsedSec = (now - startTime) / 1000;

      // Rolling FPS
      fpsSamples += 1;
      fpsAccum += rawDt;
      if (fpsAccum >= 0.5) {
        currentFps = fpsSamples / fpsAccum;
        fpsSamples = 0;
        fpsAccum = 0;
      }

      // Skip heavy movement when inside Cozy Home, keep render loop alive
      const inTown = useGameStore.getState().sceneMode === 'town';
      if (inTown) {
        // Bootstrap and wardrobe updates can complete after this scene mounts.
        // Reconcile against the store so a late profile response cannot leave the 3D actor stale.
        syncLocalProfileFromStore();

        // A. Direct WASD / Arrow Keys
        let kdx = 0;
        let kdz = 0;
        if (!inputLocked && useGameStore.getState().activeModal === null) {
          if (keysPressed.has('w') || keysPressed.has('arrowup')) kdz -= 1;
          if (keysPressed.has('s') || keysPressed.has('arrowdown')) kdz += 1;
          if (keysPressed.has('a') || keysPressed.has('arrowleft')) kdx -= 1;
          if (keysPressed.has('d') || keysPressed.has('arrowright')) kdx += 1;
        }

        let movedThisFrame = false;
        if (kdx !== 0 || kdz !== 0) {
          waypoints = [];
          pendingBuilding = null;
          pendingCozyHome = false;
          useGameStore.getState().setWalkTarget(null);
          cancelEmote3D(localActor);

          const len = Math.hypot(kdx, kdz);
          const vx = (kdx / len) * WALK_SPEED_M_S;
          const vz = (kdz / len) * WALK_SPEED_M_S;
          const tryX = localActor.x + vx * dt;
          const tryZ = localActor.z + vz * dt;

          // Tangent wall sliding per axis against obstacle map
          const try2DAll = world3DTo2D(tryX, tryZ);
          if (isWalkableWorld(try2DAll.x, try2DAll.y)) {
            localActor.x = tryX;
            localActor.z = tryZ;
          } else {
            const try2DX = world3DTo2D(tryX, localActor.z);
            if (isWalkableWorld(try2DX.x, try2DX.y)) {
              localActor.x = tryX;
            }
            const try2DZ = world3DTo2D(localActor.x, tryZ);
            if (isWalkableWorld(try2DZ.x, try2DZ.y)) {
              localActor.z = tryZ;
            }
          }
          const targetYaw = Math.atan2(vx, vz);
          localActor.yaw = lerpAngle(localActor.yaw, targetYaw, 1 - Math.exp(-12 * dt));
          localActor.speed = WALK_SPEED_M_S;
          movedThisFrame = true;
        } else if (waypoints.length > 0) {
          // B. Smooth Click-to-Walk Waypoint Traversal with 360° Smooth Yaw
          const next2D = waypoints[0];
          const next3D = world2DTo3D(next2D.x, next2D.y);
          const dx = next3D.x - localActor.x;
          const dz = next3D.z - localActor.z;
          const dist = Math.hypot(dx, dz);
          const step = WALK_SPEED_M_S * dt;

          if (dist > 0.01) {
            const targetYaw = Math.atan2(dx, dz);
            localActor.yaw = lerpAngle(localActor.yaw, targetYaw, 1 - Math.exp(-14 * dt));
          }

          if (dist <= step) {
            localActor.x = next3D.x;
            localActor.z = next3D.z;
            waypoints.shift();
            if (waypoints.length === 0) {
              localActor.speed = 0;
              useGameStore.getState().setWalkTarget(null);
              emitLocalPosNow(true);
              if (pendingBuilding) {
                const b = pendingBuilding;
                pendingBuilding = null;
                useGameStore.getState().setActiveModal(b.modal, b.shopTab);
              } else if (pendingCozyHome) {
                pendingCozyHome = false;
                useGameStore.getState().setSceneMode('home');
              }
            }
          } else {
            localActor.x += (dx / dist) * step;
            localActor.z += (dz / dist) * step;
            localActor.speed = WALK_SPEED_M_S;
          }
          movedThisFrame = true;
        } else {
          localActor.speed = 0;
        }

        if (movedThisFrame) {
          emitLocalPosNow(false);
        }

        // C. Update Local Actor & Call Duck Physics/Choreography
        updateActorAnimation3D(localActor, elapsedSec, dt, particles, undefined, cameraOrbitYaw);

        // D. Update Remote Players Smooth Interpolation & Choreography
        for (const ent of remoteEntities.values()) {
          const rdx = ent.targetX3D - ent.actor.x;
          const rdz = ent.targetZ3D - ent.actor.z;
          const rdist = Math.hypot(rdx, rdz);
          if (rdist > 14) {
            ent.actor.x = ent.targetX3D;
            ent.actor.z = ent.targetZ3D;
            ent.actor.yaw = normalizeAngle(ent.targetYaw);
            ent.actor.speed = 0;
          } else if (rdist > 0.05) {
            const alpha = 1 - Math.exp(-10 * dt);
            ent.actor.x += rdx * alpha;
            ent.actor.z += rdz * alpha;
            const travelYaw = Math.atan2(rdx, rdz);
            ent.actor.yaw = lerpAngle(ent.actor.yaw, travelYaw, 1 - Math.exp(-12 * dt));
            ent.actor.speed = Math.min(WALK_SPEED_M_S, rdist * 8);
          } else {
            ent.actor.x = ent.targetX3D;
            ent.actor.z = ent.targetZ3D;
            ent.actor.yaw = lerpAngle(ent.actor.yaw, ent.targetYaw, 1 - Math.exp(-10 * dt));
            ent.actor.speed = 0;
          }
          updateActorAnimation3D(ent.actor, elapsedSec, dt, particles, ent.remoteDuckTarget, cameraOrbitYaw);
        }

        // E. Smooth Damped 34-deg Fairy-Tale Diorama Camera (with Right-Click Orbit)
        const horizDist = CAM_BACK * cameraZoom;
        const desiredCamX = localActor.x + Math.sin(cameraOrbitYaw) * horizDist;
        const desiredCamY = CAM_HEIGHT * cameraZoom;
        const desiredCamZ = localActor.z + Math.cos(cameraOrbitYaw) * horizDist;
        const camAlpha = 1 - Math.exp(-7.5 * dt);
        camera.position.x += (desiredCamX - camera.position.x) * camAlpha;
        camera.position.y += (desiredCamY - camera.position.y) * camAlpha;
        camera.position.z += (desiredCamZ - camera.position.z) * camAlpha;
        cameraTarget.x += (localActor.x - cameraTarget.x) * camAlpha;
        cameraTarget.y = 1.0;
        cameraTarget.z += (localActor.z - cameraTarget.z) * camAlpha;
        camera.lookAt(cameraTarget);

        sunLight.position.set(localActor.x + 22, 34, localActor.z + 20);
        sunLight.target.position.set(localActor.x, 0, localActor.z);
        sunLight.target.updateMatrixWorld();

        // F. Environment & Particles
        world.updateEnvironment(elapsedSec, dt);
        particles.update(dt);
        renderer.render(scene, camera);
      }
    };

    // Render frame 0 synchronously so WebGL canvas & triangle telemetry are ready immediately
    world.updateEnvironment(0, 0.016);
    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      unsubs.forEach((fn) => fn());
      removeActorFromScene(localActor);
      for (const ent of remoteEntities.values()) {
        removeActorFromScene(ent.actor);
      }
      remoteEntities.clear();
      particles.dispose();
      world.dispose();
      envTex.dispose();
      renderer.dispose();
      delete win.__DUCK_TOWN_SCENE__;
    };
  }, []);

  return <div ref={containerRef} data-testid="town-3d-canvas-wrap" className="w-full h-full cursor-pointer" />;
}

import * as THREE from 'three';
import { COZY_HOME_BUILDING } from '../../../constants/catalogV2';
import { WORLD_HEIGHT, WORLD_WIDTH, type BuildingConfig } from '../../../constants/catalog';
import { useGameStore } from '../../../store/useGameStore';
import { playSound } from '../../../utils/audio';
import { findSmoothPath, isWalkableWorld, snapToWalkableWorld, type GridPoint } from '../../pathfinding';
import { cancelEmote3D, type Actor3D } from '../choreography3d';
import { lerpAngle, world2DTo3D, world3DTo2D } from '../coords3d';
import type { TownWorld3D } from '../sceneWorld3d';
import type { CameraController } from './cameraController';

export interface InputControllerOptions {
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  world: TownWorld3D;
  cameraController: CameraController;
  localActor: Actor3D;
  remoteHitboxes: THREE.Mesh[];
  onBuildingPending: (building: BuildingConfig | null) => void;
  onCozyHomePending: (pending: boolean) => void;
  onEnterBuilding: (building: BuildingConfig) => void;
  onEnterHome: () => void;
  onArrive?: () => void;
}

export class InputController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly world: TownWorld3D;
  private readonly cameraController: CameraController;
  private readonly localActor: Actor3D;
  private readonly remoteHitboxes: THREE.Mesh[];
  private readonly onBuildingPending: InputControllerOptions['onBuildingPending'];
  private readonly onCozyHomePending: InputControllerOptions['onCozyHomePending'];
  private readonly onEnterBuilding: InputControllerOptions['onEnterBuilding'];
  private readonly onEnterHome: InputControllerOptions['onEnterHome'];
  private readonly onArrive?: () => void;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly keysPressed = new Set<string>();
  private readonly waypoints: GridPoint[] = [];
  private inputLocked = false;
  private disposed = false;
  private pendingBuilding: BuildingConfig | null = null;
  private pendingCozyHome = false;
  private readonly walkSpeed = 8.6;

  constructor(options: InputControllerOptions) {
    this.camera = options.camera;
    this.renderer = options.renderer;
    this.world = options.world;
    this.cameraController = options.cameraController;
    this.localActor = options.localActor;
    this.remoteHitboxes = options.remoteHitboxes;
    this.onBuildingPending = options.onBuildingPending;
    this.onCozyHomePending = options.onCozyHomePending;
    this.onEnterBuilding = options.onEnterBuilding;
    this.onEnterHome = options.onEnterHome;
    this.onArrive = options.onArrive;
    this.inputLocked = useGameStore.getState().activeModal !== null;

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private isTyping(event?: Event): boolean {
    const target = (event?.target ?? document.activeElement) as HTMLElement | null;
    return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable === true;
  }

  private canAct(event?: Event): boolean {
    return !this.disposed && !this.inputLocked && !this.isTyping(event) && useGameStore.getState().activeModal === null && useGameStore.getState().sceneMode === 'town';
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button === 0 && event.detail === 2) {
      this.cameraController.resetView();
      return;
    }
    if (event.button !== 0 || !this.canAct(event)) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    const playerHits = this.raycaster.intersectObjects(this.remoteHitboxes, false);
    if (playerHits.length > 0) {
      const userId = playerHits[0].object.userData?.remoteUserId as string | undefined;
      if (userId) {
        playSound('click_pop');
        useGameStore.getState().setSelectedPlayerId(userId);
        return;
      }
    }

    if (this.raycaster.intersectObject(this.world.cozyHomeHitbox, false).length > 0) {
      playSound('click_pop');
      const cur = world3DTo2D(this.localActor.x, this.localActor.z);
      if (Math.hypot(cur.x - COZY_HOME_BUILDING.x, cur.y - (COZY_HOME_BUILDING.y + 80)) <= 165) {
        this.onEnterHome();
      } else {
        this.clearPendingCallbacks();
        this.pendingCozyHome = true;
        this.onCozyHomePending(true);
        this.startWalkTo2D(COZY_HOME_BUILDING.x, COZY_HOME_BUILDING.y + 88);
      }
      return;
    }

    const buildingHits = this.raycaster.intersectObjects(this.world.buildingHitboxes, false);
    if (buildingHits.length > 0) {
      const data = buildingHits[0].object.userData as { building?: BuildingConfig; doorX2D?: number; doorY2D?: number };
      if (data.building && typeof data.doorX2D === 'number' && typeof data.doorY2D === 'number') {
        playSound('click_pop');
        const cur = world3DTo2D(this.localActor.x, this.localActor.z);
        if (Math.hypot(cur.x - data.doorX2D, cur.y - data.doorY2D) <= 145) {
          this.onEnterBuilding(data.building);
        } else {
          this.clearPendingCallbacks();
          this.pendingBuilding = data.building;
          this.onBuildingPending(data.building);
          this.startWalkTo2D(data.doorX2D, data.doorY2D);
        }
        return;
      }
    }

    const point = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, point)) {
      this.clearPendingCallbacks();
      const p2 = world3DTo2D(point.x, point.z);
      this.startWalkTo2D(
        Math.max(70, Math.min(WORLD_WIDTH - 70, p2.x)),
        Math.max(110, Math.min(WORLD_HEIGHT - 60, p2.y))
      );
    }
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.isTyping(event)) return;
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      this.keysPressed.add(key);
    }
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keysPressed.delete(event.key.toLowerCase());
  };

  private handleBlur = (): void => {
    this.keysPressed.clear();
  };

  private clearPendingCallbacks(): void {
    this.pendingBuilding = null;
    this.pendingCozyHome = false;
    this.onBuildingPending(null);
    this.onCozyHomePending(false);
  }

  startWalkTo2D(x: number, y: number): { dest: GridPoint; waypointCount: number } {
    cancelEmote3D(this.localActor);
    const current = world3DTo2D(this.localActor.x, this.localActor.z);
    const dest = snapToWalkableWorld(x, y);
    const path = findSmoothPath(current.x, current.y, dest.x, dest.y);
    this.waypoints.splice(0, this.waypoints.length, ...path);
    const dest3 = world2DTo3D(dest.x, dest.y);
    this.world.showClickRing(dest3.x, dest3.z);
    useGameStore.getState().setWalkTarget(dest);
    return { dest, waypointCount: path.length };
  }

  clearWaypointsAndPending(): void {
    this.waypoints.length = 0;
    this.clearPendingCallbacks();
    useGameStore.getState().setWalkTarget(null);
  }

  tickLocalMovement(dt: number): boolean {
    if (this.disposed || !this.canAct()) return false;
    let dx = 0;
    let dz = 0;
    if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) dz -= 1;
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) dz += 1;
    if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) dx -= 1;
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) dx += 1;

    if (dx !== 0 || dz !== 0) {
      this.waypoints.length = 0;
      this.clearPendingCallbacks();
      useGameStore.getState().setWalkTarget(null);
      cancelEmote3D(this.localActor);
      const len = Math.hypot(dx, dz);
      const vx = (dx / len) * this.walkSpeed;
      const vz = (dz / len) * this.walkSpeed;
      const nextX = this.localActor.x + vx * dt;
      const nextZ = this.localActor.z + vz * dt;
      const all = world3DTo2D(nextX, nextZ);
      if (isWalkableWorld(all.x, all.y)) {
        this.localActor.x = nextX;
        this.localActor.z = nextZ;
      } else {
        const xOnly = world3DTo2D(nextX, this.localActor.z);
        if (isWalkableWorld(xOnly.x, xOnly.y)) this.localActor.x = nextX;
        const zOnly = world3DTo2D(this.localActor.x, nextZ);
        if (isWalkableWorld(zOnly.x, zOnly.y)) this.localActor.z = nextZ;
      }
      this.localActor.yaw = lerpAngle(this.localActor.yaw, Math.atan2(vx, vz), 1 - Math.exp(-12 * dt));
      this.localActor.speed = this.walkSpeed;
      return true;
    }

    if (this.waypoints.length === 0) {
      this.localActor.speed = 0;
      return false;
    }
    const next = world2DTo3D(this.waypoints[0].x, this.waypoints[0].y);
    const dx3 = next.x - this.localActor.x;
    const dz3 = next.z - this.localActor.z;
    const distance = Math.hypot(dx3, dz3);
    const step = this.walkSpeed * dt;
    if (distance > 0.01) {
      this.localActor.yaw = lerpAngle(this.localActor.yaw, Math.atan2(dx3, dz3), 1 - Math.exp(-14 * dt));
    }
    if (distance <= step || distance < 0.01) {
      this.localActor.x = next.x;
      this.localActor.z = next.z;
      this.waypoints.shift();
      if (this.waypoints.length === 0) {
        this.localActor.speed = 0;
        useGameStore.getState().setWalkTarget(null);
        this.onArrive?.();
        this.finishPendingAction();
      }
    } else {
      this.localActor.x += (dx3 / distance) * step;
      this.localActor.z += (dz3 / distance) * step;
      this.localActor.speed = this.walkSpeed;
    }
    return true;
  }

  private finishPendingAction(): void {
    const building = this.pendingBuilding;
    const home = this.pendingCozyHome;
    this.clearPendingCallbacks();
    if (building) this.onEnterBuilding(building);
    if (home) this.onEnterHome();
  }

  setInputLocked(locked: boolean): void {
    this.inputLocked = locked;
    if (locked) this.keysPressed.clear();
  }

  getWaypoints(): GridPoint[] {
    return this.waypoints;
  }

  dispose(): void {
    this.disposed = true;
    this.keysPressed.clear();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.clearWaypointsAndPending();
  }
}

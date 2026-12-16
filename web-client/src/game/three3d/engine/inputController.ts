import * as THREE from 'three';
import { station } from '../../maps/regions';
import { COZY_HOME_BUILDING } from '../../../constants/catalogV2';
import { WORLD_HEIGHT, WORLD_WIDTH, type BuildingConfig } from '../../../constants/catalog';
import { useGameStore } from '../../../store/useGameStore';
import { playSound } from '../../../utils/audio';
import { hasLineOfSight, findSmoothPath, isWalkableWorld, snapToWalkableWorld, type GridPoint } from '../../pathfinding';
import { cancelEmote3D, type Actor3D } from '../choreography3d';
import { lerpAngle, world2DTo3D, world3DTo2D } from '../coords3d';
import type { TownWorld3D } from '../sceneWorld3d';
import { barrel, useView } from '../../preferences';
import type { CameraController } from './cameraController';

export interface InputControllerOptions {
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  world: TownWorld3D;
  cameraController: CameraController;
  localActor: Actor3D;
  remoteHitboxes: THREE.Mesh[];
  npcHitboxes: THREE.Mesh[];
  wildHitboxes: THREE.Mesh[];
  onEnterWildDuck: (wildId: string) => void;
  portalHitboxes?: THREE.Mesh[];
  propHitboxes?: THREE.Mesh[];
  onPortal?: (to: string) => void;
  onProp?: (kind: string, id: string, x2d: number, y2d: number) => void;
  onBuildingPending: (building: BuildingConfig | null) => void;
  onCozyHomePending: (pending: boolean) => void;
  onEnterBuilding: (building: BuildingConfig) => void;
  onEnterHome: () => void;
  onEnterNpc: (npcId: string) => void;
  onArrive?: () => void;
}

export class InputController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly world: TownWorld3D;
  private readonly cameraController: CameraController;
  private readonly localActor: Actor3D;
  private readonly remoteHitboxes: THREE.Mesh[];
  private readonly npcHitboxes: THREE.Mesh[];
  private readonly wildHitboxes: THREE.Mesh[];
  private readonly onEnterWildDuck: InputControllerOptions['onEnterWildDuck'];
  private pendingWild: string | null = null;
  private pendingProp: (()=>void) | null = null;
  private readonly portalHitboxes: THREE.Mesh[];
  private readonly propHitboxes: THREE.Mesh[];
  private readonly onPortal?: (to: string) => void;
  private readonly onProp?: (kind: string, id: string, x2d: number, y2d: number) => void;
  private readonly onEnterNpc: InputControllerOptions['onEnterNpc'];
  private pendingNpc: string | null = null;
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
    this.npcHitboxes = options.npcHitboxes;
    this.wildHitboxes = options.wildHitboxes;
    this.onEnterWildDuck = options.onEnterWildDuck;
    this.portalHitboxes = options.portalHitboxes ?? [];
    this.propHitboxes = options.propHitboxes ?? [];
    this.onPortal = options.onPortal;
    this.onProp = options.onProp;
    this.onEnterNpc = options.onEnterNpc;
    this.onBuildingPending = options.onBuildingPending;
    this.onCozyHomePending = options.onCozyHomePending;
    this.onEnterBuilding = options.onEnterBuilding;
    this.onEnterHome = options.onEnterHome;
    this.onArrive = options.onArrive;
    this.inputLocked = useGameStore.getState().activeModal !== null;

    this.cameraController.setWorldTapHandler(this.handleWorldTap);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private isTyping(event?: Event): boolean {
    const target = (event?.target ?? document.activeElement) as HTMLElement | null;
    return target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable === true;
  }

  private canAct(event?: Event): boolean {
    return !useView.getState().photo && !useView.getState().album && !this.disposed && !this.inputLocked && !this.isTyping(event) && useGameStore.getState().activeModal === null && useGameStore.getState().sceneMode === 'town';
  }

  followClue(c:import('../../maps/guide').Clue) {
    if (!this.canAct() || c.map!==useGameStore.getState().currentMap) return;
    this.clearWaypointsAndPending();
    if(station(c.map,c.id)) { this.visitStation(c.id);return; }
    if(c.npc)this.pendingNpc=c.id;
    else {
      const kind=c.id==='portrait'?'crown':c.id.startsWith('m3_plot')?'plot':c.id==='basket'?'clue':'mat';
      this.pendingProp=()=>this.onProp?.(kind,c.id,c.x,c.y);
    }
    const x=c.x+(c.id==='tea-rain'?43:0);
    const y=c.id==='portrait'?961:c.y+(c.id.startsWith('m3_plot')?51:c.npc?52:c.id==='basket'?46:c.id==='tea-rain'?4:-34);
    const pos=world3DTo2D(this.localActor.x,this.localActor.z);
    if(Math.hypot(pos.x-x,pos.y-y)<4)this.finishPendingAction();
    else this.startWalkTo2D(x,y);
  }

  visitStation(id:string): void {
    const s=station(useGameStore.getState().currentMap,id);
    if(!s || !this.canAct())return;
    this.clearWaypointsAndPending();
    const from=world3DTo2D(this.localActor.x,this.localActor.z);
    const run=()=>this.onProp?.('station',s.id,s.x,s.y);
    if (Math.hypot(s.x-from.x,s.y-from.y)<14) run();
    else {
      this.pendingProp=run;
      this.startWalkTo2D(s.x,s.y);
    }
  }

  private handleWorldTap = (event: PointerEvent): void => {
    if (!this.canAct(event)) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    window.dispatchEvent(new Event('duck-town:manual'));
    useView.setState({target:''});
    this.pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    const k=barrel();
    this.pointerNdc.multiplyScalar((1+k*this.pointerNdc.lengthSq())/(1+2*k));
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    this.clearWaypointsAndPending();

    const playerHits = this.raycaster.intersectObjects(this.remoteHitboxes, false);
    if (playerHits.length > 0) {
      const userId = playerHits[0].object.userData?.remoteUserId as string | undefined;
      if (userId) {
        playSound('click_pop');
        useGameStore.getState().setSelectedPlayerId(userId);
        return;
      }
    }

    const npcHits = this.raycaster.intersectObjects(this.npcHitboxes, false);
    if (npcHits.length > 0) {
      const data = npcHits[0].object.userData as { npcId?: string; npcX2D?: number; npcY2D?: number };
      if (data.npcId) {
        playSound('click_pop');
        const cur = world3DTo2D(this.localActor.x, this.localActor.z);
        if (typeof data.npcX2D === 'number' && typeof data.npcY2D === 'number' && Math.hypot(cur.x - data.npcX2D, cur.y - data.npcY2D) <= 150) {
          this.onEnterNpc(data.npcId);
        } else {
          this.clearPendingCallbacks();
          this.pendingNpc = data.npcId;
          if (typeof data.npcX2D === 'number' && typeof data.npcY2D === 'number') this.startWalkTo2D(data.npcX2D, data.npcY2D + 40);
        }
        return;
      }
    }

    const wildHits = this.raycaster.intersectObjects(this.wildHitboxes, false);
    if (wildHits.length > 0) {
      const data = wildHits[0].object.userData as { wildDuckId?: string; wildX2D?: number; wildY2D?: number };
      if (data.wildDuckId) {
        playSound('click_pop');
        const cur = world3DTo2D(this.localActor.x, this.localActor.z);
        if (typeof data.wildX2D === 'number' && typeof data.wildY2D === 'number' && Math.hypot(cur.x - data.wildX2D, cur.y - data.wildY2D) <= 150) {
          this.onEnterWildDuck(data.wildDuckId);
        } else {
          this.clearPendingCallbacks();
          this.pendingWild = data.wildDuckId;
          if (typeof data.wildX2D === 'number' && typeof data.wildY2D === 'number') this.startWalkTo2D(data.wildX2D, data.wildY2D + 30);
        }
        return;
      }
    }

    if (this.portalHitboxes.length > 0) {
      const portalHits = this.raycaster.intersectObjects(this.portalHitboxes, false);
      if (portalHits.length > 0) {
        const to = portalHits[0].object.userData?.portalTo as string | undefined;
        if (to) {
          playSound('click_pop');
          this.onPortal?.(to);
          return;
        }
      }
    }
    if (this.propHitboxes.length > 0) {
      const propHits = this.raycaster.intersectObjects(this.propHitboxes, false);
      if (propHits.length > 0) {
        const data = propHits[0].object.userData as { propKind?: string; propId?: string };
        if (data.propId && data.propKind) {
          playSound('click_pop');
          const wp = propHits[0].object.getWorldPosition(new THREE.Vector3());
          const p2 = world3DTo2D(wp.x, wp.z);
          const kind=data.propKind,id=data.propId;
          if (kind==='station') { this.visitStation(id); return; }
          const interact = ()=>this.onProp?.(kind,id,Math.round(p2.x),Math.round(p2.y));
          const cur=world3DTo2D(this.localActor.x,this.localActor.z);
          // Leave the front edge of the picnic blanket clear for the lead duck.
          const underAwning = id === 'tea-rain';
          const goalX = p2.x + (underAwning ? 43 : kind === 'swing' ? 29 : 0);
          const offset = underAwning ? 4 : kind === 'mat' ? -34 : kind === 'plot' ? 51 : 42;
          const goalY = kind === 'crown' ? 961 : p2.y + offset;
          const reach = kind === 'mat' ? 5 : kind === 'crown' ? 12 : kind === 'swing' ? 21 : 46;
          if(Math.hypot(cur.x-goalX,cur.y-goalY)>reach){
            this.pendingProp=interact;
            this.startWalkTo2D(goalX,goalY);
          } else interact();
          return;
        }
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
    if (this.isTyping(event) || !this.canAct(event)) return;
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      if(!event.repeat)window.dispatchEvent(new Event('duck-town:manual'));
      if(useView.getState().target)useView.setState({target:''});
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
    this.pendingNpc = null;
    this.pendingWild = null;
    this.pendingProp = null;
    this.onBuildingPending(null);
    this.onCozyHomePending(false);
  }

  startWalkTo2D(x: number, y: number): { dest: GridPoint; waypointCount: number } {
    cancelEmote3D(this.localActor);
    const current = world3DTo2D(this.localActor.x, this.localActor.z);
    const dest = snapToWalkableWorld(x, y);
    const path = findSmoothPath(current.x, current.y, dest.x, dest.y);
    this.waypoints.splice(0, this.waypoints.length, ...path);
    if (!path.length) {
      this.clearWaypointsAndPending();
      useGameStore.getState().showToast('这条路过不去，换个方向试试');
      return {dest,waypointCount:0};
    }
    const dest3 = world2DTo3D(dest.x, dest.y);
    this.world.showClickRing(dest3.x, dest3.z);
    useGameStore.getState().setWalkTarget(dest);
    return { dest, waypointCount: path.length };
  }

  clearWaypointsAndPending(): void {
    this.localActor.speed = 0;
    this.waypoints.length = 0;
    this.clearPendingCallbacks();
    useGameStore.getState().setWalkTarget(null);
  }

  tickLocalMovement(dt: number): boolean {
    if (this.disposed || !this.canAct()) return false;
    const camYaw = this.cameraController.getOrbitYaw();
    const fwdX = -Math.sin(camYaw);
    const fwdZ = -Math.cos(camYaw);
    const rightX = -fwdZ;
    const rightZ = fwdX;
    let dx = 0;
    let dz = 0;
    if (this.keysPressed.has('w') || this.keysPressed.has('arrowup')) { dx += fwdX; dz += fwdZ; }
    if (this.keysPressed.has('s') || this.keysPressed.has('arrowdown')) { dx -= fwdX; dz -= fwdZ; }
    if (this.keysPressed.has('d') || this.keysPressed.has('arrowright')) { dx += rightX; dz += rightZ; }
    if (this.keysPressed.has('a') || this.keysPressed.has('arrowleft')) { dx -= rightX; dz -= rightZ; }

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
      const current=world3DTo2D(this.localActor.x,this.localActor.z);
      if (hasLineOfSight(current,all)) {
        this.localActor.x = nextX;
        this.localActor.z = nextZ;
      } else {
        const xOnly = world3DTo2D(nextX, this.localActor.z);
        if (hasLineOfSight(current,xOnly)) this.localActor.x = nextX;
        const zOnly = world3DTo2D(this.localActor.x, nextZ);
        if (hasLineOfSight(world3DTo2D(this.localActor.x,this.localActor.z),zOnly)) this.localActor.z = nextZ;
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
    const npc = this.pendingNpc;
    const wild = this.pendingWild;
    const prop = this.pendingProp;
    if(useView.getState().target)useView.setState({target:''});
    this.clearPendingCallbacks();
    if (building) this.onEnterBuilding(building);
    if (home) this.onEnterHome();
    if (npc) this.onEnterNpc(npc);
    if (wild) this.onEnterWildDuck(wild);
    prop?.();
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
    this.cameraController.setWorldTapHandler(undefined);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.clearWaypointsAndPending();
  }
}

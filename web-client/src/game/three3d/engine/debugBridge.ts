import * as THREE from 'three';
import { COZY_HOME_BUILDING } from '../../../constants/catalogV2';
import { useGameStore } from '../../../store/useGameStore';
import { world2DTo3D, world3DTo2D, yawToDir4 } from '../coords3d';
import { modelCache3D } from '../modelLoader3d';
import { soleGap } from '../contact';
import type { Actor3D } from '../choreography3d';
import type { CameraController } from './cameraController';
import { listWildDucks } from '../actors/wildDucklings3d';
import type { InputController } from './inputController';
import type { MultiplayerSync } from './multiplayerSync';

import type { FrameMeter } from './display';

import { barrel } from '../../preferences';
interface DebugSceneContract {
  metrics: () => ReturnType<FrameMeter['read']>;
  setCameraZoom: (zoom: number) => number;
  resetCamera: () => void;
  walkToWorld: (x: number, y: number) => { dest: { x: number; y: number }; waypointCount: number };
  worldToScreen: (x: number, y: number) => { clientX: number; clientY: number };
  getState: () => Record<string, unknown>;
}

export interface DebugBridgeOptions {
  metrics: DebugSceneContract['metrics'];
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  cameraController: CameraController;
  inputController: InputController;
  multiplayerSync: MultiplayerSync;
  webglContext: string;
  getFps: () => number;
  getActivity?: () => string | null;
}

export class DebugBridge {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly cameraController: CameraController;
  private readonly inputController: InputController;
  private readonly multiplayerSync: MultiplayerSync;
  private readonly webglContext: string;
  private readonly getFps: () => number;
  private readonly getActivity?: () => string | null;
  private disposed = false;

  constructor(options: DebugBridgeOptions) {
    Object.assign(this, options);
    this.renderer = options.renderer;
    this.camera = options.camera;
    this.cameraController = options.cameraController;
    this.inputController = options.inputController;
    this.multiplayerSync = options.multiplayerSync;
    this.webglContext = options.webglContext;
    this.getFps = options.getFps;
    const win = window as typeof window & { __DUCK_TOWN_SCENE__?: DebugSceneContract };
    win.__DUCK_TOWN_SCENE__ = {
      setCameraZoom: (zoom) => this.cameraController.setZoom(zoom),
      resetCamera: () => this.cameraController.resetView(),
      walkToWorld: (x, y) => this.inputController.startWalkTo2D(x, y),
      worldToScreen: (x, y) => this.worldToScreen(x, y),
      metrics: options.metrics,
      getState: () => ({ ...this.getState(), ...options.metrics() }),
    };
  }

  private worldToScreen(x: number, y: number): { clientX: number; clientY: number } {
    const p3 = world2DTo3D(x, y);
    const projected = new THREE.Vector3(p3.x, 0.05, p3.z).project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    const k=barrel();
    if(k){
      const px=projected.x,py=projected.y;
      for(let i=0;i<4;i++){
        const scale=(1+2*k)/(1+k*(projected.x**2+projected.y**2));
        projected.x=px*scale;projected.y=py*scale;
      }
    }
    return {
      clientX: Math.round(rect.left + ((projected.x + 1) * 0.5) * rect.width),
      clientY: Math.round(rect.top + ((-projected.y + 1) * 0.5) * rect.height),
    };
  }

  private actorState(actor: Actor3D): Record<string, unknown> {
    const local = world3DTo2D(actor.x, actor.z);
    const duck = world3DTo2D(actor.duckX, actor.duckZ);
    return {
      localX: Math.round(local.x), localY: Math.round(local.y), duckX: Math.round(duck.x), duckY: Math.round(duck.y),
      duckDist: Math.round(Math.hypot(local.x - duck.x, local.y - duck.y)), localYaw: Number(actor.yaw.toFixed(3)), localDuckYaw: Number(actor.duckYaw.toFixed(3)),
      duckSwimming: actor.duckSwimming, isMoving: this.inputController.getWaypoints().length > 0 || actor.speed > 0.25,
      waistId: actor.avatarRig.waist?.userData.itemId ?? null,
      waistOnBody: actor.avatarRig.waist?.parent === actor.avatarRig.bodyGroup,
      waistAngle: actor.avatarRig.waist?.rotation.z,
      localAvatarKey: actor.avatarId, localDuckKey: actor.duckId, localDir: yawToDir4(actor.yaw), localDuckDir: yawToDir4(actor.duckYaw),
      outingDuckIds: [actor.duckId, ...actor.escortDucks.map((escort) => escort.duckId)],
      escortDucks: actor.escortDucks.map((escort) => {
        const pos = world3DTo2D(escort.x, escort.z);
        return { duckKey: escort.duckId, x: Math.round(pos.x), y: Math.round(pos.y), swimming: escort.swimming };
      }),
      localEmotePlaying: actor.emote !== null, localActiveEmoteId: actor.emote?.id ?? null, localLastV2Action: actor.lastV2Action,
    };
  }

  private getState(): Record<string, unknown> {
    const actor = this.multiplayerSync.getLocalActor();
    const actorState = this.actorState(actor);
    const waypoints = this.inputController.getWaypoints();
    const target = waypoints[waypoints.length - 1] ?? null;
    return {
      ready: true, engine: 'three-3d', webglContext: this.webglContext, loadedGlbCount: modelCache3D.loadedIds.size,
      loadedGlbIds: Array.from(modelCache3D.loadedIds), failedGlbIds: Array.from(modelCache3D.failedIds),
      triangles: this.renderer.info.render.triangles, drawCalls: this.renderer.info.render.calls, fps: Math.round(this.getFps()),
      geometries: this.renderer.info.memory.geometries, textures: this.renderer.info.memory.textures,
      roomId: useGameStore.getState().roomId, connected: useGameStore.getState().connected,
      cameraZoom: Number(this.cameraController.getZoom().toFixed(2)), cameraYaw: Number(this.cameraController.getOrbitYaw().toFixed(3)), cameraPitch: Number(this.cameraController.getOrbitPitch().toFixed(3)), cameraLooking: this.cameraController.isLooking(), ...actorState,
      waypointCount: waypoints.length, target: target ? { x: Math.round(target.x), y: Math.round(target.y) } : null,
      cozyHomePos: { x: COZY_HOME_BUILDING.x, y: COZY_HOME_BUILDING.y }, has4DirSheet: true,
      remoteCount: this.multiplayerSync.remoteEntities.size, remotePlayers: this.multiplayerSync.getRemoteState(),
      wildDucks: listWildDucks(),
      currentMap:useGameStore.getState().currentMap,
      weather:useGameStore.getState().weather,
      activity:this.getActivity?.() ?? null,
      supportGap:soleGap(actor.avatarRig),
      avatarHeight:Number(actor.avatarRig.root.position.y.toFixed(3)),
      duckHeight:Number(actor.duckRig.root.position.y.toFixed(3)),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const win = window as typeof window & { __DUCK_TOWN_SCENE__?: DebugSceneContract };
    delete win.__DUCK_TOWN_SCENE__;
  }
}

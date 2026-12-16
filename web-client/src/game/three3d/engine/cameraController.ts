import * as THREE from 'three';

import { usePrefs, useView, endPhoto } from '../../preferences';
import type { Actor3D } from '../choreography3d';

export const CAM_HEIGHT = 7.4;
export const CAM_BACK = 13.6;
export const MIN_ZOOM = 0.6;
export const MAX_ZOOM = 2.0;

const LOOK_Y = 1;
const CAM_DIST = Math.hypot(CAM_BACK, CAM_HEIGHT - LOOK_Y);
const DEFAULT_PITCH = Math.atan2(CAM_HEIGHT - LOOK_Y, CAM_BACK);
const PITCH_MIN = -0.1;
const PITCH_MAX = 1.15;
const TWO_PI = Math.PI * 2;

const HOLD_MS = 250;
const DRAG_PX = 6;
const DOUBLE_MS = 210;

export interface CameraBookmark {
  yaw: number;
  pitch: number;
  zoom: number;
}

interface DragCandidate {
  id: number;
  button: number;
  since: number;
  x: number;
  y: number;
  moved: boolean;
}

export interface CameraControllerOptions {
  bookmark?: CameraBookmark;
  domElement: HTMLElement;
  camera: THREE.PerspectiveCamera;
  initialTarget: { x: number; z: number };
  inputAllowed?: () => boolean;
}

// Commit left drags to the map view. Right drag and Q/E are temporary offsets.
export class CameraController {
  private readonly domElement: HTMLElement;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly target = new THREE.Vector3();
  private readonly lookAtTarget = new THREE.Vector3();
  private readonly inputAllowed: () => boolean;
  private zoom = 1;
  private zoomTarget = 1;
  private orbitYaw = 0;
  private orbitTargetYaw = 0;
  private orbitPitch = DEFAULT_PITCH;
  private orbitTargetPitch = DEFAULT_PITCH;
  private restYaw = 0;
  private restPitch = DEFAULT_PITCH;
  private drag?: DragCandidate;
  private orbitDragging = false;
  private onWorldTap?: (event: PointerEvent) => void;
  private pendingTap?: {event: PointerEvent; timer: number};
  private lastOrbitX = 0;
  private lastOrbitY = 0;
  private readonly keysPressed = new Set<string>();
  private disposed = false;
  private lastMode = 'follow';
  private saved?: CameraBookmark;
  private photoSaved?: CameraBookmark;
  private sway=0;
  private stride=0;
  private eye = new THREE.Vector3();
  private framing = new THREE.Vector3();

  constructor(options: CameraControllerOptions) {
    this.domElement = options.domElement;
    this.camera = options.camera;
    this.inputAllowed = options.inputAllowed ?? (() => true);
    this.target.set(options.initialTarget.x, 0, options.initialTarget.z);
    if (options.bookmark) {
      const saved = options.bookmark;
      this.orbitYaw = this.orbitTargetYaw = this.restYaw = saved.yaw;
      this.orbitPitch = this.orbitTargetPitch = this.restPitch = saved.pitch;
      this.zoom = this.setZoom(saved.zoom);
    }
    this.snapTo(options.initialTarget.x, options.initialTarget.z);
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handleCancel);
    this.domElement.addEventListener('lostpointercapture', this.handleCancel);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  private isTyping(): boolean {
    const active = document.activeElement as HTMLElement | null;
    return active?.tagName === 'INPUT' || active?.tagName === 'TEXTAREA' || active?.isContentEditable === true;
  }

  private canOrbit(): boolean {
    return !this.disposed && this.inputAllowed() && !this.isTyping();
  }

  private handleContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  restoreBookmark(saved:CameraBookmark):void {
    this.cancelGestures();
    this.restPitch = this.orbitTargetPitch = saved.pitch;
    this.restYaw = saved.yaw;
    this.orbitTargetYaw = this.nearestRestYaw(this.orbitYaw);
    this.setZoom(saved.zoom);
  }

  getBookmark(): CameraBookmark {
    return { yaw: this.restYaw, pitch: this.restPitch, zoom: this.zoomTarget };
  }

  setWorldTapHandler(handler?: (event: PointerEvent) => void): void {
    this.cancelGestures();
    this.onWorldTap = handler;
  }

  private clearTap(): void {
    if (this.pendingTap) window.clearTimeout(this.pendingTap.timer);
    this.pendingTap = undefined;
  }

  private finishDrag(): void {
    const id = this.drag?.id;
    this.drag = undefined;
    this.orbitDragging = false;
    this.domElement.style.cursor = '';
    if (id !== undefined && this.domElement.hasPointerCapture?.(id)) {
      this.domElement.releasePointerCapture(id);
    }
  }

  private cancelGestures(): void {
    this.clearTap();
    this.finishDrag();
    this.keysPressed.clear();
  }

  private handleCancel = (event: PointerEvent): void => {
    if (event.pointerId === this.drag?.id) this.cancelGestures();
  };

  private handlePointerDown = (event: PointerEvent): void => {
    if (this.drag || !this.canOrbit() || event.isPrimary === false) return;
    if (event.button !== 2 && event.button !== 0) return;
    if (this.pendingTap) {
      const first = this.pendingTap.event;
      this.clearTap();
      if (event.button === 0 && event.timeStamp - first.timeStamp <= DOUBLE_MS &&
          Math.hypot(event.clientX - first.clientX, event.clientY - first.clientY) <= 8) {
        this.resetView();
        return;
      }
      this.onWorldTap?.(first);
      if (!this.canOrbit()) return;
    }
    this.drag = { id: event.pointerId, button: event.button, since: event.timeStamp,
      x: event.clientX, y: event.clientY, moved: false };
    this.orbitDragging = event.button === 2;
    this.lastOrbitX = event.clientX;
    this.lastOrbitY = event.clientY;
    try {
      this.domElement.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic events may not provide an active pointer.
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.id) return;
    if (!this.canOrbit()) return this.cancelGestures();
    if (drag.button === 0 && !this.orbitDragging) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= DRAG_PX) drag.moved = true;
      if (event.timeStamp - drag.since < HOLD_MS) {
        this.lastOrbitX = event.clientX;
        this.lastOrbitY = event.clientY;
        return;
      }
      if (!drag.moved) return;
      this.orbitDragging = true;
    }
    this.domElement.style.cursor = 'grabbing';
    const speed=usePrefs.getState().sensitivity;
    const dx = (event.clientX - this.lastOrbitX)*speed;
    const dy = (event.clientY - this.lastOrbitY)*speed;
    this.orbitYaw = this.orbitTargetYaw -= dx * 0.006;
    this.orbitPitch = this.orbitTargetPitch = Math.max(this.lastMode==='first'?-.96:PITCH_MIN, Math.min(PITCH_MAX, this.orbitTargetPitch + dy * 0.005));
    this.lastOrbitX = event.clientX;
    this.lastOrbitY = event.clientY;
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.id) return;
    if (event.button !== drag.button || !this.canOrbit()) return this.cancelGestures();
    const tap = drag.button === 0 && !drag.moved && event.timeStamp - drag.since < HOLD_MS &&
      Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_PX;
    if (drag.button === 0 && this.orbitDragging) {
      this.restYaw = this.orbitTargetYaw;
      this.restPitch = this.orbitTargetPitch;
    }
    this.finishDrag();
    if (!tap) return;
    // A second press near the first cancels the action before it can enter a portal.
    const timer = window.setTimeout(() => {
      this.pendingTap = undefined;
      if (this.canOrbit()) this.onWorldTap?.(event);
    }, DOUBLE_MS);
    this.pendingTap = {event, timer};
  };

  private handleWheel = (event: WheelEvent): void => {
    if (!this.canOrbit()) return;
    const v=useView.getState();
    if(v.photo)useView.setState({lens:THREE.MathUtils.clamp(v.lens+Math.sign(event.deltaY)*3,20,85)});
    else if(!v.first)this.setZoom(this.zoomTarget + Math.sign(event.deltaY) * 0.08);
  };

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.canOrbit()) return;
    const key = event.key.toLowerCase();
    if (key === 'q' || key === 'e') this.keysPressed.add(key);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keysPressed.delete(event.key.toLowerCase());
  };

  private handleBlur = (): void => {
    this.cancelGestures();
    if (useView.getState().photo) endPhoto();
  };

  private nearestRestYaw(yaw: number): number {
    return this.restYaw + Math.round((yaw - this.restYaw) / TWO_PI) * TWO_PI;
  }

  private desiredPosition(out: THREE.Vector3): THREE.Vector3 {
    const dist = CAM_DIST * this.zoom;
    const horiz = Math.cos(this.orbitPitch) * dist;
    const y = Math.max(0.9, LOOK_Y + Math.sin(this.orbitPitch) * dist);
    return out.set(this.target.x + Math.sin(this.orbitYaw) * horiz, y, this.target.z + Math.cos(this.orbitYaw) * horiz);
  }

  snapTo(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.desiredPosition(this.camera.position);
    this.lookAtTarget.set(x, LOOK_Y, z);
    this.camera.lookAt(this.lookAtTarget);
  }

  update(targetX: number, targetZ: number, dt: number, externalKeys?: Set<string>, inputAllowed = true, elevation=0): void {
    if (this.disposed) return;
    this.camera.position.sub(this.framing);
    this.framing.set(0,0,0);
    const allowed = inputAllowed && this.inputAllowed() && !this.isTyping();
    if (!allowed && (this.drag || this.pendingTap || this.keysPressed.size)) this.cancelGestures();
    const qDown = allowed && !this.orbitDragging && (this.keysPressed.has('q') || externalKeys?.has('q') === true);
    const eDown = allowed && !this.orbitDragging && (this.keysPressed.has('e') || externalKeys?.has('e') === true);
    if (qDown) this.orbitTargetYaw -= dt * 1.65;
    if (eDown) this.orbitTargetYaw += dt * 1.65;
    const looking = this.orbitDragging || qDown || eDown;
    if (!looking) {
      // Return to the saved direction on the shortest arc.
      const rest = this.nearestRestYaw(this.orbitTargetYaw);
      const restAlpha = 1 - Math.exp(-5.5 * dt);
      this.orbitTargetYaw += (rest - this.orbitTargetYaw) * restAlpha;
      this.orbitTargetPitch += (this.restPitch - this.orbitTargetPitch) * restAlpha;
      if (Math.abs(this.orbitTargetYaw - rest) < 0.002) this.orbitTargetYaw = rest;
      if (Math.abs(this.orbitTargetPitch - this.restPitch) < 0.002) this.orbitTargetPitch = this.restPitch;
    }
    const alpha = 1 - Math.exp(-7.5 * dt);
    this.zoom += (this.zoomTarget - this.zoom) * alpha;
    this.orbitYaw += (this.orbitTargetYaw - this.orbitYaw) * alpha;
    this.orbitPitch += (this.orbitTargetPitch - this.orbitPitch) * alpha;
    this.target.y += (elevation-this.target.y)*alpha;
    this.target.x += (targetX - this.target.x) * alpha;
    this.target.z += (targetZ - this.target.z) * alpha;
    const desired = this.desiredPosition(new THREE.Vector3());
    this.camera.position.x += (desired.x - this.camera.position.x) * alpha;
    this.camera.position.y += (desired.y + this.target.y - this.camera.position.y) * alpha;
    this.camera.position.z += (desired.z - this.camera.position.z) * alpha;
    this.lookAtTarget.set(this.target.x, LOOK_Y + this.target.y, this.target.z);
    this.camera.lookAt(this.lookAtTarget);
  }

  setZoom(value: number): number {
    const next = Number(value);
    this.zoomTarget = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number.isFinite(next) ? next : 1));
    return this.zoomTarget;
  }

  resetView(): void {
    this.cancelGestures();
    this.restYaw = 0;
    this.restPitch = this.lastMode==='first'?.14:DEFAULT_PITCH;
    this.setZoom(1);
    this.orbitTargetYaw = this.nearestRestYaw(this.orbitYaw);
    this.orbitTargetPitch = this.restPitch;
  }

  private instant(b:CameraBookmark){
    this.restoreBookmark(b);
    this.orbitYaw=this.orbitTargetYaw=b.yaw;
    this.orbitPitch=this.orbitTargetPitch=b.pitch;
    this.zoom=b.zoom;
  }

  // A photo has its own bookmark even when entered from the player's eyes.
  adjustView(actor:Actor3D,dt:number,ride:boolean) {
    const v=useView.getState(), prefs=usePrefs.getState();
    const mode=v.photo?'photo':v.first&&!ride?'first':'follow';
    if(mode!==this.lastMode){
      if(this.lastMode==='photo' && this.photoSaved) {
        this.instant(this.photoSaved);
        this.photoSaved=undefined;
      }
      if(mode==='photo'){
        this.photoSaved=this.getBookmark();
        this.instant(this.saved??this.getBookmark());
      } else if(mode==='first' && !this.saved) {
        this.saved=this.getBookmark();
        this.instant({yaw:this.orbitYaw,pitch:.14,zoom:1});
      } else if(mode==='follow' && this.saved){
        this.instant(this.saved);this.saved=undefined;
      }
      this.snapTo(actor.x,actor.z);
      this.lastMode=mode;
    }
    const first=mode==='first';
    const fov=first?prefs.fov:v.photo?v.lens:38;
    if(this.camera.fov!==fov || this.camera.near!==(first?.035:.1)){
      this.camera.fov=fov;
      this.camera.near=first?.035:.1;
      this.camera.updateProjectionMatrix();
    }
    actor.avatarRig.root.visible=!first;
    if(first){
      this.eye.set(0,.206,.08);
      actor.avatarRig.headPivot.localToWorld(this.eye);
      const anchor=actor.avatarRig.root.position;
      const eyeHeight=THREE.MathUtils.clamp(this.eye.y-anchor.y,1.02,2.2);
      const walking=prefs.comfort||!prefs.dynamic?0:Math.min(1,actor.speed*.35);
      this.sway=THREE.MathUtils.damp(this.sway,walking,11,dt);
      this.stride+=dt*10.2;
      this.camera.position.set(anchor.x,anchor.y+eyeHeight+.021*Math.sin(this.stride)*this.sway,anchor.z);
      this.camera.rotation.set(-this.orbitPitch,this.orbitYaw,0,'YXZ');
    }
    if(v.photo){
      this.framing.copy(this.camera.position);
      this.camera.translateX(v.shiftX);
      this.camera.translateY(v.shiftY);
      this.camera.position.y=Math.max(.18,this.camera.position.y);
      this.framing.subVectors(this.camera.position,this.framing);
    }
    this.camera.updateMatrixWorld();
  }

  mapView(): CameraBookmark {
    return this.saved??this.photoSaved??this.getBookmark();
  }

  getZoom(): number {
    return this.zoomTarget;
  }

  getOrbitYaw(): number {
    return this.orbitYaw;
  }

  getOrbitPitch(): number {
    return this.orbitPitch;
  }

  isLooking(): boolean {
    return this.orbitDragging || this.keysPressed.has('q') || this.keysPressed.has('e');
  }

  dispose(): void {
    this.disposed = true;
    this.cancelGestures();
    this.onWorldTap = undefined;
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handleCancel);
    this.domElement.removeEventListener('lostpointercapture', this.handleCancel);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}

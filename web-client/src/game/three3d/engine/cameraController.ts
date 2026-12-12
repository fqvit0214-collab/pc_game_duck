import * as THREE from 'three';

export const CAM_HEIGHT = 7.4;
export const CAM_BACK = 13.6;
export const MIN_ZOOM = 0.72;
export const MAX_ZOOM = 1.45;

export interface CameraControllerOptions {
  domElement: HTMLElement;
  camera: THREE.PerspectiveCamera;
  initialTarget: { x: number; z: number };
  inputAllowed?: () => boolean;
}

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
  private orbitDragging = false;
  private lastOrbitX = 0;
  private readonly keysPressed = new Set<string>();
  private disposed = false;

  constructor(options: CameraControllerOptions) {
    this.domElement = options.domElement;
    this.camera = options.camera;
    this.inputAllowed = options.inputAllowed ?? (() => true);
    this.target.set(options.initialTarget.x, 0, options.initialTarget.z);
    this.snapTo(options.initialTarget.x, options.initialTarget.z);
    this.domElement.addEventListener('contextmenu', this.handleContextMenu);
    this.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.domElement.addEventListener('wheel', this.handleWheel, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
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

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 2 || !this.canOrbit()) return;
    this.orbitDragging = true;
    this.lastOrbitX = event.clientX;
    try {
      this.domElement.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic pointer events without active capture id
    }
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.orbitDragging || !this.canOrbit()) return;
    const deltaYaw = (event.clientX - this.lastOrbitX) * 0.006;
    this.orbitTargetYaw -= deltaYaw;
    this.orbitYaw = this.orbitTargetYaw;
    this.lastOrbitX = event.clientX;
  };

  private handlePointerUp = (): void => {
    this.orbitDragging = false;
  };

  private handleWheel = (event: WheelEvent): void => {
    if (!this.canOrbit()) return;
    this.setZoom(this.zoomTarget + Math.sign(event.deltaY) * 0.08);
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
    this.keysPressed.clear();
  };

  snapTo(x: number, z: number): void {
    this.target.set(x, 0, z);
    this.camera.position.set(x + Math.sin(this.orbitYaw) * CAM_BACK * this.zoom, CAM_HEIGHT * this.zoom, z + Math.cos(this.orbitYaw) * CAM_BACK * this.zoom);
    this.lookAtTarget.set(x, 1, z);
    this.camera.lookAt(this.lookAtTarget);
  }

  update(targetX: number, targetZ: number, dt: number, externalKeys?: Set<string>, inputAllowed = true): void {
    if (this.disposed) return;
    if (inputAllowed && this.inputAllowed() && !this.isTyping()) {
      const qDown = this.keysPressed.has('q') || externalKeys?.has('q') === true;
      const eDown = this.keysPressed.has('e') || externalKeys?.has('e') === true;
      if (qDown) this.orbitTargetYaw -= dt * 1.65;
      if (eDown) this.orbitTargetYaw += dt * 1.65;
    }
    const alpha = 1 - Math.exp(-7.5 * dt);
    this.zoom += (this.zoomTarget - this.zoom) * alpha;
    this.orbitYaw += (this.orbitTargetYaw - this.orbitYaw) * alpha;
    this.target.x += (targetX - this.target.x) * alpha;
    this.target.z += (targetZ - this.target.z) * alpha;
    const desiredX = this.target.x + Math.sin(this.orbitYaw) * CAM_BACK * this.zoom;
    const desiredY = CAM_HEIGHT * this.zoom;
    const desiredZ = this.target.z + Math.cos(this.orbitYaw) * CAM_BACK * this.zoom;
    this.camera.position.x += (desiredX - this.camera.position.x) * alpha;
    this.camera.position.y += (desiredY - this.camera.position.y) * alpha;
    this.camera.position.z += (desiredZ - this.camera.position.z) * alpha;
    this.lookAtTarget.set(this.target.x, 1, this.target.z);
    this.camera.lookAt(this.lookAtTarget);
  }

  setZoom(value: number): number {
    const next = Number(value);
    this.zoomTarget = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Number.isFinite(next) ? next : 1));
    return this.zoomTarget;
  }

  resetView(): void {
    this.setZoom(1);
    this.orbitTargetYaw = 0;
  }

  getZoom(): number {
    return this.zoomTarget;
  }

  getOrbitYaw(): number {
    return this.orbitYaw;
  }

  dispose(): void {
    this.disposed = true;
    this.orbitDragging = false;
    this.keysPressed.clear();
    this.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.domElement.removeEventListener('wheel', this.handleWheel);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
  }
}

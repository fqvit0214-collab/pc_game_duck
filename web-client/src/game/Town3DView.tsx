import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { DEFAULT_SPAWN } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';
import { gameEventBus } from './eventBus';
import { snapToWalkableWorld } from './pathfinding';
import { ParticleSystem3D } from './three3d/choreography3d';
import { world2DTo3D } from './three3d/coords3d';
import { buildTownWorld3D } from './three3d/sceneWorld3d';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CameraController } from './three3d/engine/cameraController';
import { DebugBridge } from './three3d/engine/debugBridge';
import { InputController } from './three3d/engine/inputController';
import { MultiplayerSync } from './three3d/engine/multiplayerSync';

export function Town3DView() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(320, container.clientWidth || 1280);
    const height = Math.max(240, container.clientHeight || 680);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#cfefff');
    scene.fog = new THREE.Fog('#d8f3ff', 54, 138);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 240);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.replaceChildren(renderer.domElement);

    const gl = renderer.getContext();
    const webglContext = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext ? 'webgl2' : 'webgl';
    const pmrem = new THREE.PMREMGenerator(renderer);
    const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = environment;
    scene.environmentIntensity = 0.28;
    pmrem.dispose();

    const hemiLight = new THREE.HemisphereLight('#dff4ff', '#7cb369', 0.62);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight('#fff2d6', 1.22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 110;
    sunLight.shadow.camera.left = -36;
    sunLight.shadow.camera.right = 36;
    sunLight.shadow.camera.top = 36;
    sunLight.shadow.camera.bottom = -36;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight, sunLight.target);

    const world = buildTownWorld3D(scene);
    const particles = new ParticleSystem3D(scene);
    const store = useGameStore.getState();
    const safeStart = snapToWalkableWorld(store.localPos.x || DEFAULT_SPAWN.x, store.localPos.y || DEFAULT_SPAWN.y);
    const start3d = world2DTo3D(safeStart.x, safeStart.y);
    const cameraController = new CameraController({
      domElement: renderer.domElement,
      camera,
      initialTarget: start3d,
      inputAllowed: () => useGameStore.getState().sceneMode === 'town' && useGameStore.getState().activeModal === null,
    });
    let disposed = false;
    const multiplayerSync = new MultiplayerSync({ scene, world, particles, cameraController });
    const inputController = new InputController({
      camera,
      renderer,
      world,
      cameraController,
      localActor: multiplayerSync.localActor,
      remoteHitboxes: multiplayerSync.remoteHitboxes,
      onBuildingPending: () => undefined,
      onCozyHomePending: () => undefined,
      onEnterBuilding: (building) => useGameStore.getState().setActiveModal(building.modal, building.shopTab),
      onEnterHome: () => useGameStore.getState().setSceneMode('home'),
      onArrive: () => multiplayerSync.emitLocalPosNow(true),
    });
    multiplayerSync.attachInputController(inputController);

    let currentFps = 60;
    const debugBridge = new DebugBridge({
      renderer,
      camera,
      cameraController,
      inputController,
      multiplayerSync,
      webglContext,
      getFps: () => currentFps,
    });
    const resetCameraEvent = () => cameraController.resetView();
    window.addEventListener('duck-town:reset-camera', resetCameraEvent);

    const resizeObserver = new ResizeObserver(() => {
      const nextWidth = Math.max(200, container.clientWidth);
      const nextHeight = Math.max(180, container.clientHeight);
      camera.aspect = nextWidth / nextHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(nextWidth, nextHeight, false);
    });
    resizeObserver.observe(container);

    gameEventBus.emit('ui:sceneReady', { ready: true });
    let frameId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;
    let fpsSamples = 0;
    let fpsElapsed = 0;

    const renderFrame = (now: number) => {
      if (disposed) return;
      frameId = window.requestAnimationFrame(renderFrame);
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const elapsedSec = (now - startTime) / 1000;
      fpsSamples += 1;
      fpsElapsed += rawDt;
      if (fpsElapsed >= 0.5) {
        currentFps = fpsSamples / fpsElapsed;
        fpsSamples = 0;
        fpsElapsed = 0;
      }

      if (useGameStore.getState().sceneMode === 'town') {
        multiplayerSync.syncLocalProfileFromStore();
        const actor = multiplayerSync.localActor;
        const moved = inputController.tickLocalMovement(dt);
        if (moved) multiplayerSync.emitLocalPosNow(false);
        multiplayerSync.updateActors(elapsedSec, dt, cameraController.getOrbitYaw());
        cameraController.update(actor.x, actor.z, dt, undefined, useGameStore.getState().activeModal === null);
        sunLight.position.set(actor.x + 22, 34, actor.z + 20);
        sunLight.target.position.set(actor.x, 0, actor.z);
        sunLight.target.updateMatrixWorld();
        world.updateEnvironment?.(elapsedSec, dt);
        particles.update(dt);
        renderer.render(scene, camera);
      }
    };

    world.updateEnvironment?.(0, 0.016);
    renderer.render(scene, camera);
    frameId = window.requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('duck-town:reset-camera', resetCameraEvent);
      resizeObserver.disconnect();
      debugBridge.dispose();
      inputController.dispose();
      multiplayerSync.dispose();
      cameraController.dispose();
      particles.dispose();
      world.dispose();
      environment.dispose();
      renderer.dispose();
      container.replaceChildren();
      gameEventBus.emit('ui:sceneReady', { ready: false });
    };
  }, []);

  return <div ref={containerRef} data-testid="town-3d-canvas-wrap" className="w-full h-full cursor-pointer" />;
}

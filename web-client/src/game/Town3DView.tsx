import { startVisit, trialCode } from '../market/observations';
import {createMarketRig} from '../market/props3d';
import {tick} from '../market/session';
import { regions } from './maps/regions';
import { RegionPlay } from './maps/regionPlay';
import { Outing } from './maps/outing';
import { useGroundForMap } from './three3d/world/ground3d';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DEFAULT_SPAWN } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';
import { gameEventBus } from './eventBus';
import { snapToWalkableWorld } from './pathfinding';
import { ParticleSystem3D } from './three3d/choreography3d';
import { buildNpcs3D } from './three3d/actors/npcs3d';
import { buildWildDucklings3D } from './three3d/actors/wildDucklings3d';
import { world2DTo3D } from './three3d/coords3d';
import { buildTownWorld3D } from './three3d/sceneWorld3d';
import { buildMapWorld3D, type MapWorld3D } from './maps/buildMapWorld3D';
import { getMapDef } from './maps/mapConfigs';
import { instanceLandscape,skyProbe } from './three3d/world/landscape';
import { CameraController, type CameraBookmark } from './three3d/engine/cameraController';
import { DebugBridge } from './three3d/engine/debugBridge';
import { InputController } from './three3d/engine/inputController';
import { MultiplayerSync } from './three3d/engine/multiplayerSync';

import { bindQuality, FrameMeter } from './three3d/engine/display';
import { FrameOverlay } from '../ui/DisplaySettings';

import { createPipeline } from './three3d/engine/pipeline';
import { enrichWorld } from './three3d/world/surfaces';
import { companion } from './three3d/world/companion';
import { useView, endPhoto } from './preferences';
import { snapshot,savePrint } from './maps/album';

export function Town3DView() {
  const photoMode=useView(s=>s.photo);
  const saving=useView(s=>s.saving);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [photoReady,setPhotoReady]=useState(false);
  const capture=useRef(false);
  const viewpoints = useRef(new Map<string, CameraBookmark>());
  const currentMap = useGameStore((s) => s.currentMap);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const mapDef = getMapDef(currentMap);
    useGroundForMap(currentMap);
    setPhotoReady(false);
    capture.current=false;

    const width = Math.max(320, container.clientWidth || 1280);
    const height = Math.max(240, container.clientHeight || 680);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(mapDef.sky);
    scene.fog = new THREE.Fog(mapDef.fog, mapDef.fogNear, mapDef.fogFar);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 240);
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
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
    const hemiLight = new THREE.HemisphereLight(mapDef.hemiSky, mapDef.hemiGround, 0.62);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(mapDef.sun, mapDef.sunIntensity);
    sunLight.castShadow = true;
    const shadowSize=regions[currentMap]?1024:2048;
    sunLight.shadow.mapSize.set(shadowSize,shadowSize);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 110;
    sunLight.shadow.camera.left = -36;
    sunLight.shadow.camera.right = 36;
    sunLight.shadow.camera.top = 36;
    sunLight.shadow.camera.bottom = -36;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight, sunLight.target);
    const unbindQuality = bindQuality(renderer, sunLight, shadowSize);
    const meter = new FrameMeter();

    const particles = new ParticleSystem3D(scene);
    const world = currentMap === 'town' ? buildTownWorld3D(scene) : buildMapWorld3D(mapDef, scene, particles);
    const mapWorld = world as MapWorld3D;
    instanceLandscape(scene);
    const environment=skyProbe(renderer,scene);
    const surfaces=enrichWorld(scene,currentMap,sunLight);
    const pipeline=createPipeline(renderer,scene,camera);
    const npcs = buildNpcs3D(scene, particles, mapDef.npcs.length > 0 ? mapDef.npcs : undefined);
    const wilds = buildWildDucklings3D(scene, particles, (name) => useGameStore.getState().showToast('🐣 鸭鸭宝宝「' + name + '」出现在地图上，点击它交谈领回家！'), mapDef.npcs.length ? mapDef.npcs : undefined);
    const store = useGameStore.getState();
    const safeStart = snapToWalkableWorld(store.localPos.x || DEFAULT_SPAWN.x, store.localPos.y || DEFAULT_SPAWN.y);
    const start3d = world2DTo3D(safeStart.x, safeStart.y);
    const cameraController = new CameraController({
      domElement: renderer.domElement,
      camera,
      initialTarget: start3d,
      bookmark: viewpoints.current.get(currentMap) ?? (regions[currentMap]?{
        yaw:0, pitch:currentMap==='map8'?.125:currentMap==='map9'?.26:currentMap==='map6'?.23:.145,
        zoom:currentMap==='map9'?1.55:1.17
      }:undefined),
      inputAllowed: () => useGameStore.getState().sceneMode === 'town' && useGameStore.getState().activeModal === null && !useView.getState().album,
    });
    let disposed = false;
    const multiplayerSync = new MultiplayerSync({ scene, world, particles, cameraController });
    const marketRig=createMarketRig();
    const buddy=companion(scene,currentMap,multiplayerSync.localActor);
    const outing = new Outing(currentMap,scene,multiplayerSync.localActor,particles,mapWorld,setPhotoReady);
    const trip=regions[currentMap] ? new RegionPlay(regions[currentMap],multiplayerSync.localActor,particles,mapWorld.regionScene!,cameraController,setPhotoReady) : null;
    const inputController = new InputController({
      camera,
      renderer,
      world,
      cameraController,
      localActor: multiplayerSync.localActor,
      remoteHitboxes: multiplayerSync.remoteHitboxes,
      npcHitboxes: npcs.hitboxes,
      wildHitboxes: wilds.hitboxes,
      portalHitboxes: mapWorld.portalHitboxes ?? [],
      propHitboxes: outing.targets,
      onPortal: (to) => {
        const target = getMapDef(to);
        if (!target.implemented) {
          useGameStore.getState().showToast('🚧 ' + target.name + ' 仍在规划中，敬请期待！');
          return;
        }
        useGameStore.getState().setCurrentMap(to);
      },
      onProp: (kind,id,x,y) => trip ? trip.interact(id) : outing.interact(kind,id,x,y),
      onEnterWildDuck: (wildId) => useGameStore.getState().openWildDuckDialog(wildId),
      onBuildingPending: () => undefined,
      onCozyHomePending: () => undefined,
      onEnterBuilding: (building) => {
        const store=useGameStore.getState();
        if(building.modal==='shop'||building.id==='duckshop'){
          store.setActiveModal('shop',building.id as import('../../../game-server/src/market').Stand);
        }else store.setActiveModal(building.modal,building.shopTab);
      },
      onEnterHome: () => useGameStore.getState().setSceneMode('home'),
      onEnterNpc: (npcId) => useGameStore.getState().openNpcDialog(npcId),
      onArrive: () => multiplayerSync.emitLocalPosNow(true),
    });
    const guide=(e:Event)=>inputController.followClue((e as CustomEvent).detail);
    const stopFollow=()=>inputController.clearWaypointsAndPending();
    window.addEventListener('duck-town:stop-follow',stopFollow);
    window.addEventListener('duck-town:lead',guide);
    const viewOff=useView.subscribe((v,prev)=>{
      if((v.photo&&!prev.photo)||(v.album&&!prev.album))inputController.clearWaypointsAndPending();
    });
    const offline=useGameStore.subscribe((s,b)=>{
      if((!s.connected && b.connected) || s.sceneMode!==b.sceneMode)endPhoto();
      if((s.activeModal && !b.activeModal) || s.sceneMode!==b.sceneMode){
        inputController.clearWaypointsAndPending();
        useView.setState({target:''});
      }
    });
    multiplayerSync.attachInputController(inputController);
    const offVisit = gameEventBus.on('game:station',({id})=>{
      if(id==='reel'||id==='postcard')trip?.interact(id);
      else inputController.visitStation(id);
    });

    const spawn = useGameStore.getState().consumeMapSpawn();
    if (spawn) {
      gameEventBus.emit('game:teleport', { x: spawn.x, y: spawn.y });
    }

    let currentFps = 60;
    const debugBridge = new DebugBridge({
      renderer,
      camera,
      cameraController,
      inputController,
      multiplayerSync,
      webglContext,
      getFps: () => currentFps,
      metrics: () => ({...meter.read(renderer,sunLight),...surfaces.stats,...buddy.stats,
        hdr:pipeline.stats.hdr, internalPixels:pipeline.stats.pixels, first:useView.getState().first, photo:useView.getState().photo,
        eye:camera.position.y,fov:camera.fov,bodyVisible:multiplayerSync.localActor.avatarRig.root.visible}),
      getActivity: () => trip?.active ?? outing.active,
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
    let lastTime = performance.now();
    const startTime = lastTime;
    let fpsSamples = 0;
    let fpsElapsed = 0;

    const hidden: THREE.Sprite[] = [];
    let hadPose=false;
    let waitingForFirstFrame=!!trialCode;
    const renderFrame = (now: number) => {
      if (disposed) return;
      meter.add(now - lastTime);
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
        world.updateEnvironment(elapsedSec,dt,actor.x,actor.z);
        outing.update(elapsedSec,dt);
        trip?.update(elapsedSec,dt);
        multiplayerSync.updateActors(elapsedSec, dt, cameraController.getOrbitYaw());
        outing.afterAnimation(elapsedSec);
        trip?.afterAnimation();
        if (moved || actor.outingPoses || hadPose) multiplayerSync.emitLocalPosNow(false);
        hadPose=!!actor.outingPoses;
        const frameOffset = outing.active === 'crown' ? -2.15 : outing.active === 'mat' ? .9 : 0;
        const partner=useGameStore.getState().remotePlayers[useView.getState().partner];
        const centre=partner ? world2DTo3D(partner.x,partner.y) : actor;
        cameraController.update(trip?.focus?.x??(actor.x+centre.x)/2, trip?.focus?.z??(actor.z+centre.z)/2+frameOffset, dt, undefined, useGameStore.getState().activeModal===null,trip?.focus?.y??0);
        // Group prints include the player even when the walk was in first person.
        const groupShot=capture.current && (outing.canTakePhoto || !!trip?.canTakePhoto);
        cameraController.adjustView(actor,dt,!!trip?.focus || groupShot);
        buddy.tick(elapsedSec,dt,!!trip?.active||!!outing.active);
        surfaces.update(elapsedSec,dt,actor.x,actor.z);
        environment.update(elapsedSec);
        world.sight.update(camera,actor.x,actor.z,dt);
        npcs.update(elapsedSec, dt, actor.x, actor.z, outing.canTakePhoto||trip?.canTakePhoto);
        wilds.update(elapsedSec, dt, actor.x, actor.z);
        particles.update(dt);
        // Capture only the 3D scene, without overhead labels, bubbles or the HUD.
        const view=useView.getState();
        if (!outing.canTakePhoto && !trip?.canTakePhoto) capture.current = false;
        if(view.shutter && view.photo){capture.current=true;useView.setState({shutter:false})}
        if (capture.current) {
          scene.traverseVisible(obj => {
            if (obj instanceof THREE.Sprite) hidden.push(obj);
          });
          hidden.forEach(sprite => { sprite.visible = false; });
        }
        const restore=marketRig.draw(actor,camera,renderer.domElement,tick(now,moved));
        pipeline.draw(now,dt);
        restore?.();
        if (waitingForFirstFrame && useGameStore.getState().initialized) {
          waitingForFirstFrame=false;
          startVisit(useGameStore.getState().user.coins);
        }
        hidden.forEach(sprite => { sprite.visible = true; });
        hidden.length = 0;
        if (capture.current) {
          capture.current=false;
          useView.setState({saving:true});
          const id=useGameStore.getState().user.id;
          const item=snapshot('photo-'+crypto.randomUUID(),mapDef.name.split('·')[0]+'合影');
          if(partner)item.detail='与'+partner.nickname+'一起拍照';
          const postcard=outing.active==='mat' && currentMap==='map2';
          renderer.domElement.toBlob(blob=>{
            if(!blob){useView.setState({saving:false});useGameStore.getState().showToast('无法导出，请重试');return}
            void savePrint(id,item,blob,postcard);
            if(partner)return;
            const link=document.createElement('a');
            link.href=URL.createObjectURL(blob);
            link.download=mapDef.name.split('·')[0]+'-鸭鸭合影-'+Date.now()+'.png';
            link.click();
            window.setTimeout(()=>URL.revokeObjectURL(link.href),5000);
          },'image/png');
        }
      }
    };

    world.updateEnvironment?.(0, 0.016);
    environment.update(0);
    renderer.render(scene, camera);
    renderer.setAnimationLoop(renderFrame);

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      unbindQuality();
      npcs.dispose();
      wilds.dispose();
      offVisit();
      trip?.dispose();
      outing.dispose();
      window.removeEventListener('duck-town:reset-camera', resetCameraEvent);
      resizeObserver.disconnect();
      debugBridge.dispose();
      window.removeEventListener('duck-town:stop-follow',stopFollow);
      window.removeEventListener('duck-town:lead',guide);
      viewOff();offline();
      buddy.dispose();surfaces.dispose();pipeline.dispose();
      viewpoints.current.set(currentMap,cameraController.mapView());
      inputController.dispose();
      marketRig.dispose();
      multiplayerSync.dispose();
      cameraController.dispose();
      particles.dispose();
      world.dispose();
      environment.dispose();
      sunLight.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      container.replaceChildren();
      gameEventBus.emit('ui:sceneReady', { ready: false });
    };
  }, [currentMap]);

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} data-testid="town-3d-canvas-wrap" className="w-full h-full cursor-pointer" />
      {!photoMode && <FrameOverlay />}
      {photoReady && !photoMode && <button type="button" data-testid="save-outing-photo" disabled={saving} onClick={()=>{capture.current=true;}}
        className="absolute left-1/2 bottom-32 z-10 -translate-x-1/2 rounded-full border-2 border-white bg-emerald-700 text-white px-5 py-2 text-sm font-bold shadow-lg">
        {saving?'合影保存中…':'保存鸭鸭合影'}
      </button>}
      {!photoMode && <div
        data-testid="camera-hint"
        className="pointer-events-none select-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/55 px-3 py-1 text-[11px] text-white"
      >
        左键长按拖动定视角 · 右键或 Q/E 临时环视 · 滚轮缩放 · 双击回正
      </div>}
    </div>
  );
}

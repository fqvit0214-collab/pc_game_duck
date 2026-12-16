import { usePrefs } from '../preferences';
import { readBook, editBook, dayKey } from './passport';
import { RegionScene } from './regionScene';
import { regions } from './regions';
import * as THREE from 'three';
import type { BuildingConfig } from '../../constants/catalog';
import { rebuildWorldObstacles } from '../pathfinding';
import { setActiveWaterZones, world2DTo3D } from '../three3d/coords3d';
import { buildAtmosphere3D } from '../three3d/world/atmosphere3d';
import { buildWeather3D } from '../three3d/world/weather3d';
import { createNameplateSprite, type ParticleSystem3D } from '../three3d/actors/particles3d';
import type { BuildingSlot3D, TownWorld3D } from '../three3d/sceneWorld3d';
import { DOOR_OFFSET, type MapDef } from './mapConfigs';
import { useGameStore } from '../../store/useGameStore';
import { setupLighting3D } from '../three3d/world/lighting3d';
import { disposeObjectTree } from '../three3d/sceneWorld3d';
import { addMeadow, blossomTree, Scenery, Sightlines, hitArea } from './scenery';
import { addGates, dressHouse } from './square';
import { buildFarmLandscape, parkKite, picnicMat } from './landmarks';

export interface MapWorld3D extends TownWorld3D {
  regionScene?:RegionScene;
  portalHitboxes: THREE.Mesh[];
  propHitboxes: THREE.Mesh[];
  clickProp: (id: string) => string;
  swingSeat: (id: string) => THREE.Object3D | undefined;
}

function addMesh(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material, position: [number, number, number], scale?: [number, number, number], rotation?: [number, number, number]): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function std(color: string, roughness = 0.8): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness });
}

export function buildMapWorld3D(map: MapDef, scene: THREE.Scene, particles: ParticleSystem3D): MapWorld3D {
  const envGroup = new THREE.Group();
  envGroup.name = 'MapEnvironment_' + map.id;
  scene.add(envGroup);

  const region=regions[map.id];
  const farm = map.id === 'map3';
  const sight = new Sightlines();
  setupLighting3D(scene,envGroup);
  const turf=new THREE.MeshStandardMaterial({color:region?map.ground:farm?'#fff1b6':'#efffd5',roughness:1});
  if(!region){
    const grass=new THREE.TextureLoader().load('assets/textures/grass_stylized.png');
    grass.colorSpace=THREE.SRGBColorSpace;
    grass.wrapS=grass.wrapT=THREE.RepeatWrapping;
    grass.repeat.set(17,12);
    turf.map=grass;
  }
  const ground = addMesh(envGroup,new THREE.PlaneGeometry(152,113),turf,[0,0,0],undefined,[-Math.PI/2,0,0]);
  ground.castShadow = false;
  ground.name = 'MapGround';
  if(region?.ground)ground.position.y=-23;
  if(!region)addMeadow(envGroup,farm);
  const regionScene=region?new RegionScene(envGroup,region,sight):undefined;
  const farmTick = farm ? buildFarmLandscape(envGroup) : undefined;
  const kiteTick = farm || region ? undefined : parkKite(envGroup);
  const gates = addGates(envGroup,map,sight);

  const buildingHitboxes: THREE.Object3D[] = [];
  const buildings: BuildingSlot3D[] = [];
  for (const b of map.buildings) {
    const p3 = world2DTo3D(b.x, b.y);
    const group = new THREE.Group();
    group.position.set(p3.x, 0, p3.z);
    const wall=std(b.body,.75);
    wall.name='TownWall';
    addMesh(group,new THREE.BoxGeometry(10.5,6.5,7.25),wall,[0,3.25,0]);
    addMesh(group, new THREE.ConeGeometry(7.6, 3.2, 4), std(b.roof, 0.7), [0, 8.1, 0], undefined, [0, Math.PI / 4, 0]);
    addMesh(group, new THREE.BoxGeometry(1.6, 2.6, 0.3), std('#8a5a3b', 0.6), [0, 1.3, 3.7]);
    const glass=std('#bfe6ff',.24);
    glass.emissive.set('#ffc95f');
    for(const x of [-3,3])addMesh(group,new THREE.BoxGeometry(2.6,1.6,.2),glass,[x,3.6,3.7]);
    dressHouse(group,farm);
    sight.register(group);
    const sign = createNameplateSprite(b.name, false);
    sign.position.set(0, 10.2, 0);
    group.add(sign);
    const hitbox = new THREE.Mesh(new THREE.BoxGeometry(11, 8, 8), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }));
    hitbox.position.y = 4;
    const config: BuildingConfig = { id: b.id, textureKey: 'generic_' + b.id, name: b.name, subtitle: b.subtitle, x: b.x, y: b.y, modal: 'shop', shopTab: b.shopTab };
    hitbox.userData = { building: config, doorX2D: b.x, doorY2D: b.y + DOOR_OFFSET };
    group.add(hitbox);
    envGroup.add(group);
    buildingHitboxes.push(hitbox);
    buildings.push({ config, centerX: p3.x, centerZ: p3.z, doorX2D: b.x, doorY2D: b.y + DOOR_OFFSET, group, hitbox });
  }

  const propHitboxes: THREE.Mesh[] = regionScene?.hits ?? [];
  const plots = new Map<string, { stage:number; sprout:THREE.Group; grown:THREE.Group; soil:THREE.MeshStandardMaterial; sign:THREE.Sprite }>();
  const swings = new Map<string, { seat: THREE.Object3D; until: number }>();
  let windmillBlades: THREE.Object3D | null = null;
  const leafMat = std(map.leafColor, 0.8);
  for (const p of map.props) {
    const p3 = world2DTo3D(p.x, p.y);
    const g = new THREE.Group();
    g.position.set(p3.x, 0, p3.z);
    envGroup.add(g);
    const s = p.scale ?? 1;
    g.scale.setScalar(s);
    if (p.kind === 'tree') {
      if (!farm) blossomTree(g,sight);
      else {
        addMesh(g,new THREE.CylinderGeometry(.25,.37,2.9,8),std('#825b3b'),[0,1.45,0]);
        addMesh(g,new THREE.IcosahedronGeometry(2.16,1),std('#94af45'),[0,3.35,0],[1.3,1,1]);
      }
    } else if (p.kind === 'bench') {
      addMesh(g, new THREE.BoxGeometry(2.2, 0.14, 0.7), std('#c98d5e', 0.8), [0, 0.55, 0]);
      addMesh(g, new THREE.BoxGeometry(2.2, 0.5, 0.12), std('#c98d5e', 0.8), [0, 0.95, -0.32]);
      addMesh(g, new THREE.BoxGeometry(0.14, 0.55, 0.6), std('#8a6a4a', 0.9), [-0.9, 0.27, 0]);
      addMesh(g, new THREE.BoxGeometry(0.14, 0.55, 0.6), std('#8a6a4a', 0.9), [0.9, 0.27, 0]);
    } else if (p.kind === 'lamp') {
      addMesh(g, new THREE.CylinderGeometry(0.07, 0.1, 2.6, 6), std('#5a6a7a', 0.6), [0, 1.3, 0]);
      addMesh(g, new THREE.SphereGeometry(0.22, 8, 6), new THREE.MeshStandardMaterial({ color: '#fff2c8', emissive: '#ffdf8a', emissiveIntensity: 0.7, roughness: 0.4 }), [0, 2.7, 0]);
    } else if (p.kind === 'swing') {
      addMesh(g, new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), std('#8a6a4a', 0.9), [-0.9, 1.2, 0]);
      addMesh(g, new THREE.CylinderGeometry(0.08, 0.08, 2.4, 6), std('#8a6a4a', 0.9), [0.9, 1.2, 0]);
      addMesh(g, new THREE.CylinderGeometry(0.06, 0.06, 2.0, 6), std('#8a6a4a', 0.9), [0, 2.4, 0], undefined, [0, 0, Math.PI / 2]);
      const seat = new THREE.Group();
      seat.position.set(0, 2.4, 0);
      addMesh(seat, new THREE.BoxGeometry(0.7, 0.08, 0.35), std('#F4C143', 0.7), [0, -1.5, 0]);
      addMesh(seat, new THREE.CylinderGeometry(0.02, 0.02, 1.5, 4), std('#6a4a2a', 0.9), [-0.3, -0.75, 0]);
      addMesh(seat, new THREE.CylinderGeometry(0.02, 0.02, 1.5, 4), std('#6a4a2a', 0.9), [0.3, -0.75, 0]);
      g.add(seat);
      swings.set(p.id, { seat, until: 0 });
    } else if (p.kind === 'mat') {
      picnicMat(g,Number(p.id.slice(-1))-1);
    } else if (p.kind === 'plot') {
      const soil = std('#a66a3f',.96);
      const bed = new THREE.BoxGeometry(4.1,.17,.69);
      for (const dz of [-.8,0,.8]) addMesh(g,bed,soil,[0,.095,dz]);
      const board = new Scenery(g);
      board.add('pole','#976040',[1.86,.54,-1.1],[.064,1.05,.064]);
      board.add('box','#ffe09b',[1.86,.94,-1.1],[.88,.49,.12]);
      board.add('leaf','#72953a',[1.86,.97,-1.02],[.22,.12,.06],[0,0,.44]);
      board.add('box','#cd8042',[1.55,.31,1.42],[.9,.44,.52]);
      board.add('box','#844226',[1.55,.545,1.42],[.76,.025,.42]);
      board.finish();
      const sprout = new THREE.Group(), grown = new THREE.Group();
      const mature=new Scenery(grown);
      const seedlings=new Scenery(sprout);
      for(const sx of [-1.52,-.5,.5,1.52]) for(const sz of [-.7,.23,.92]) {
        mature.sunflower(sx,sz,1.29-.25*sz+.15*mature.random(),-Math.sign(p3.x));
        for(const side of [-1,1]) seedlings.add('leaf','#7fb735',[sx+side*.13,.36,sz],[.21,.09,.1],[0,.4,side*.74]);
      }
      mature.finish();
      seedlings.finish();
      sprout.visible=grown.visible=false;
      const sign=createNameplateSprite('点击播种',false);
      sign.position.set(0,2.3,0);
      g.add(sign,sprout,grown);
      plots.set(p.id,{stage:0,sprout,grown,soil,sign});
    } else if (p.kind === 'flower') {
      if (farm) {
        const patch=new Scenery(g);
        for(let i=0;i<22;i++)patch.sunflower((i%6)*.46-1.3,Math.floor(i/6)*.49,.45+.42*patch.random(),-1);
        patch.finish();
      } else for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * Math.PI * 2;
        addMesh(g, new THREE.SphereGeometry(0.28, 7, 5), i % 2 ? leafMat : std('#F9D54C', 0.7), [Math.cos(a) * 0.9, 0.3 + (i % 3) * 0.16, Math.sin(a) * 0.9]);
      }
    } else if (p.kind === 'windmill') {
      addMesh(g, new THREE.CylinderGeometry(0.7, 1.1, 5.2, 8), std('#FFF7E4', 0.8), [0, 2.6, 0]);
      addMesh(g, new THREE.ConeGeometry(1.0, 1.4, 8), std('#D94B43', 0.7), [0, 5.9, 0]);
      const blades = new THREE.Group();
      blades.position.set(0, 4.6, 0.9);
      for (let i = 0; i < 4; i += 1) {
        const arm = new THREE.Group();
        arm.rotation.z = (i / 4) * Math.PI * 2;
        addMesh(arm, new THREE.BoxGeometry(0.59, 2.6, 0.12), std('#fff9e9', 0.8), [0, 1.4, 0]);
        blades.add(arm);
      }
      addMesh(blades,new THREE.SphereGeometry(.32,10,6),std('#ae5332'),[0,0,.12]);
      g.add(blades);
      windmillBlades = blades;
    } else if (p.kind === 'scarecrow') {
      addMesh(g, new THREE.CylinderGeometry(0.07, 0.09, 2.2, 6), std('#8a6a4a', 0.9), [0, 1.1, 0]);
      addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, 1.6, 5), std('#8a6a4a', 0.9), [0, 1.7, 0], undefined, [0, 0, Math.PI / 2]);
      addMesh(g, new THREE.SphereGeometry(0.34, 8, 6), std('#FBE28A', 0.8), [0, 2.35, 0]);
      addMesh(g, new THREE.ConeGeometry(0.45, 0.5, 7), std('#c98d5e', 0.8), [0, 2.7, 0]);
    } else if (p.kind === 'sign') {
      addMesh(g, new THREE.CylinderGeometry(0.08, 0.1, 1.8, 6), std('#8a6a4a', 0.9), [0, 0.9, 0]);
      const sign = createNameplateSprite(p.label ?? map.name, false);
      sign.position.set(0, 2.2, 0);
      g.add(sign);
    }
    if(p.kind==='plot') propHitboxes.push(hitArea(g,p.id,p.kind,[4.23,1.1,2.75]));
    else if(p.kind==='mat') propHitboxes.push(hitArea(g,p.id,p.kind,[3.24,.6,2.45]));
    else if(p.kind==='swing') propHitboxes.push(hitArea(g,p.id,p.kind,[2.2,2.55,1.5]));
    else if(p.label || p.kind==='windmill' || p.kind==='scarecrow') {
      propHitboxes.push(hitArea(g,p.id,p.kind,[2.2,p.kind==='windmill'?6:2.2,2.2]));
    }
  }

  setActiveWaterZones(map.water.map(w=>{
    const p=world2DTo3D(w.cx,w.cy);
    const shape=map.obstacles.find(o=>o.kind==='ellipse'&&o.cx===w.cx&&o.cy===w.cy);
    return {cx:p.x,cz:p.z,rx:w.rx/20+.18,rz:w.ry/20+.2,deck:shape?.kind==='ellipse'?shape.deck:undefined};
  }));
  rebuildWorldObstacles(map.obstacles,region?.ground);
  const cozyHomeHitbox=new THREE.Mesh();
  cozyHomeHitbox.raycast=()=>undefined;

  const atmosphere = buildAtmosphere3D(envGroup);
  const weather = buildWeather3D(scene);

  let ambience: THREE.InstancedMesh | null = null;
  const ambDummy = new THREE.Object3D();
  const ambSeeds: Array<{ x: number; z: number; phase: number; speed: number }> = [];
  if (map.ambience !== 'none') {
    ambience = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 5, 4), new THREE.MeshBasicMaterial({ color: map.leafColor, transparent: true, opacity: 0.85 }), 160);
    ambience.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ambience.castShadow = false;
    for (let i = 0; i < 160; i += 1) ambSeeds.push({ x: (Math.random() - 0.5) * 100, z: (Math.random() - 0.5) * 70, phase: Math.random() * 10, speed: 0.5 + Math.random() * 0.7 });
    envGroup.add(ambience);
  }

  let disposed = false;
  const showClickRing = (x3d: number, z3d: number): void => { if (!disposed) atmosphere.showClickRing(x3d, z3d); };
  const updateEnvironment = (elapsedSec: number, dt: number, centerX = 0, centerZ = 0): void => {
    if (disposed) return;
    atmosphere.update(elapsedSec, dt);
    weather.update(elapsedSec, dt, centerX, centerZ);
    if (windmillBlades) windmillBlades.rotation.z += dt * 1.1;
    gates.update(centerX,centerZ);
    regionScene?.update(elapsedSec,centerX,centerZ);
    farmTick?.(elapsedSec,dt);
    kiteTick?.(elapsedSec);
    const weatherKind = useGameStore.getState().weather;
    const wet = weatherKind === 'rain' || weatherKind === 'storm';
    const player=useGameStore.getState().user.id;
    const settings=usePrefs.getState();
    for(const [id,plot] of plots){
      const field=readBook(player).fields[id];
      if(field && wet && field.stage===1)editBook(player,p=>{p.fields[id].stage=2});
      plot.stage=field ? wet?2:field.stage : 0;
      plot.sprout.visible=plot.stage===1;
      plot.grown.visible=plot.stage===2;

      const point=plot.sign.parent!.position;
      plot.sign.visible=plot.stage===0 && Math.hypot(centerX-point.x,centerZ-point.z)<6.5;
      plot.soil.color.set(wet || plot.stage===2?'#74432c':'#b67446');
    }
    const now = performance.now() / 1000;
    for (const sw of swings.values()) {
      const target = now < sw.until ? Math.sin(elapsedSec * 3.2) * 0.5 : 0;
      sw.seat.rotation.x += (target - sw.seat.rotation.x) * Math.min(1, dt * 5);
    }
    const blossom=map.id==='map2' && settings.seasonal;
    if(ambience){
      ambience.visible=(weatherKind==='clear'||blossom) && settings.dynamic;
      ambience.count=blossom?160:map.id==='map2'?74:160;
      if(map.id==='map2'){
        const petals=ambience.material as THREE.MeshBasicMaterial;
        petals.color.set(blossom?'#ff82b1':map.leafColor);
        turf.color.set(blossom?'#fff0da':'#efffd5');
      }
    }
    if(ambience?.visible){
      for (let i = 0; i < ambSeeds.length; i += 1) {
        const sd = ambSeeds[i];
        const u = (elapsedSec * sd.speed * 0.12 + sd.phase) % 1;
        ambDummy.position.set(sd.x + Math.sin(elapsedSec * 0.8 + sd.phase) * 1.6, 6.5 - u * 6.4, sd.z + Math.cos(elapsedSec * 0.6 + sd.phase) * 1.2);
        ambDummy.rotation.set(elapsedSec + sd.phase, sd.phase, 0);
        ambDummy.scale.set(blossom?1.7:1,blossom?.45:1,1);
        ambDummy.updateMatrix();
        ambience.setMatrixAt(i, ambDummy.matrix);
      }
      ambience.instanceMatrix.needsUpdate = true;
    }
  };
  const clickProp = (id: string): string => {
    const plot = plots.get(id);
    if (plot) {
      const {user,weather,offlineMode}=useGameStore.getState();
      const wet=weather==='rain'||weather==='storm';
      const field=readBook(user.id).fields[id];
      if(!field){
        editBook(user.id,p=>{
          p.fields[id]={day:dayKey(),stage:wet?2:1,event:crypto.randomUUID()};
          p.lastStop='map3';
        });
        return wet?'rainWatered':'planted';
      }
      if(field.stage===1&&!wet){
        editBook(user.id,p=>{p.fields[id].stage=2});
        return 'watered';
      }
      editBook(user.id,p=>{
        delete p.fields[id];
        if(!p.firstSeed)p.firstSeed=field.day;
        if(!offlineMode)p.harvestQueue.push(field.event);
      });
      plot.stage=0;
      plot.grown.visible=false;
      const g = propHitboxes.find((h) => h.userData.propId === id);
      if (g) { const wp = g.getWorldPosition(new THREE.Vector3()); particles.burst(wp.x, 1.2, wp.z, 'confetti', 10); }
      return 'harvest';
    }
    const sw = swings.get(id);
    if (sw) { sw.until = performance.now() / 1000 + 4; return 'swing'; }
    const hb = propHitboxes.find((h) => h.userData.propId === id);
    if (hb && hb.userData.propKind === 'mat') {
      const wp = hb.getWorldPosition(new THREE.Vector3());
      particles.burst(wp.x, 1.0, wp.z, 'confetti', 12);
      return 'picnic';
    }
    return hb ? String(hb.userData.propKind) : 'none';
  };
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    weather.dispose();
    disposeObjectTree(envGroup);
    cozyHomeHitbox.geometry.dispose();
    (cozyHomeHitbox.material as THREE.Material).dispose();
    scene.remove(envGroup);
  };

  return { regionScene, groundPlane: ground, buildingHitboxes, cozyHomeHitbox, buildings, showClickRing, updateEnvironment, dispose,
    portalHitboxes:gates.hitboxes, propHitboxes, clickProp, sight,
    swingSeat:(id)=>swings.get(id)?.seat,
  };
}

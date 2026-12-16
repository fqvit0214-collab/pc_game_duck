import * as THREE from 'three';
import { batchRig } from '../actors/batchRig';
import { world2DTo3D } from '../coords3d';

export interface PondFountain3DResult {
  group: THREE.Group;
  update: (elapsedSec: number, dt: number) => void;
}

interface WaterAnimationState {
  pondWater: THREE.Mesh;
  fountainWater: THREE.Mesh;
  fountainTopWater: THREE.Mesh;
  ripples: Array<{ mesh: THREE.Mesh; phase: number }>;
  lotusPads: Array<{ group: THREE.Group; x: number; z: number; phase: number }>;
  jets: THREE.InstancedMesh;
  jetDummy: THREE.Object3D;
  poolWater: THREE.Mesh;
  poolRipples: Array<{ mesh: THREE.Mesh; phase: number }>;
  waterTexture: THREE.Texture;
}

function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position: [number, number, number],
  scale?: [number, number, number],
  rotation?: [number, number, number],
  castShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(position[0], position[1], position[2]);
  if (scale) mesh.scale.set(scale[0], scale[1], scale[2]);
  if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createSignSprite(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'rgba(72, 46, 20, 0.2)';
    context.beginPath();
    context.roundRect(17, 17, 386, 96, 28);
    context.fill();
    context.fillStyle = bgHex;
    context.beginPath();
    context.roundRect(11, 9, 386, 96, 26);
    context.fill();
    context.lineWidth = 5;
    context.strokeStyle = borderHex;
    context.stroke();
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#5c3317';
    context.font = '900 34px "Microsoft YaHei", "PingFang SC", sans-serif';
    context.fillText(title, 210, 42);
    context.fillStyle = '#8d5b2d';
    context.font = '700 21px "Microsoft YaHei", "PingFang SC", sans-serif';
    context.fillText(subtitle, 210, 82);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set(4.8, 1.5, 1);
  return sprite;
}

function createLilyPadGeometry(): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0.88, 0.33);
  shape.absarc(0, 0, 0.95, 0.35, Math.PI * 2 - 0.35, false);
  shape.lineTo(0, 0);
  shape.closePath();
  return new THREE.ShapeGeometry(shape, 12);
}

function addLotus(
  parent: THREE.Group,
  group: THREE.Group,
  petalGeometry: THREE.BufferGeometry,
  centerGeometry: THREE.BufferGeometry,
  pinkMaterial: THREE.Material,
  creamMaterial: THREE.Material,
  centerMaterial: THREE.Material,
  bloomIndex: number
): void {
  for (let index = 0; index < 6; index += 1) {
    const angle = (index / 6) * Math.PI * 2;
    addMesh(
      group,
      petalGeometry,
      index % 2 === 0 ? pinkMaterial : creamMaterial,
      [Math.cos(angle) * 0.23, 0.2 + Math.sin(angle * 2) * 0.015, Math.sin(angle) * 0.23],
      [0.72, 0.3, 1.1],
      [0, -angle, 0.2],
      false
    );
  }
  addMesh(group, centerGeometry, centerMaterial, [0, 0.32, 0], undefined, undefined, false);
  batchRig(group, []);
  group.name = `LotusBloom_${bloomIndex}`;
  parent.add(group);
}

function addCattailCluster(
  parent: THREE.Group,
  stemGeometry: THREE.BufferGeometry,
  tipGeometry: THREE.BufferGeometry,
  stemMaterial: THREE.Material,
  tipMaterial: THREE.Material,
  x: number,
  z: number,
  count: number
): void {
  const cluster = new THREE.Group();
  cluster.position.set(x, 0, z);
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    const stem = addMesh(
      cluster,
      stemGeometry,
      stemMaterial,
      [Math.cos(angle) * 0.18, 0.7 + (index % 2) * 0.15, Math.sin(angle) * 0.18],
      [0.045, 1.0 + (index % 3) * 0.16, 0.045],
      [0, angle * 0.25, Math.sin(angle) * 0.12],
      false
    );

    addMesh(
      cluster,
      tipGeometry,
      tipMaterial,
      [stem.position.x, stem.position.y + 0.62, stem.position.z],
      [0.1, 0.32, 0.1],
      undefined,
      false
    );
  }
  batchRig(cluster, []);
  parent.add(cluster);
}

function buildPond(
  parent: THREE.Group,
  waterTexture: THREE.Texture,
  waterMaterial: THREE.MeshStandardMaterial
): { group: THREE.Group; water: THREE.Mesh; lotusPads: Array<{ group: THREE.Group; x: number; z: number; phase: number }> } {
  const pondPosition = world2DTo3D(470, 1135);
  const group = new THREE.Group();
  group.name = 'LotusDuckPond';
  group.position.set(pondPosition.x, 0, pondPosition.z);

  const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#cbbda4', roughness: 0.9 });
  const pebbleMaterial = new THREE.MeshStandardMaterial({ color: '#a89b84', roughness: 0.92 });
  const innerStoneMaterial = new THREE.MeshStandardMaterial({ color: '#ded1b8', roughness: 0.87 });
  const pondBed = addMesh(group, new THREE.CylinderGeometry(10.2, 10.2, 0.08, 36), new THREE.MeshStandardMaterial({ color: '#1b6d96', roughness: 0.9 }), [0, 0.08, 0], [1, 1, 5.65 / 10.2], undefined, false);
  pondBed.name = 'PondDeepBed';
  const rim = addMesh(group, new THREE.TorusGeometry(1, 0.045, 8, 44), stoneMaterial, [0, 0.14, 0], [10.55, 5.88, 4.8], [Math.PI / 2, 0, 0]);
  rim.name = 'PondTieredStoneRim';
  const innerRim = addMesh(
    group,
    new THREE.TorusGeometry(1, 0.03, 6, 40),
    innerStoneMaterial,
    [0, 0.21, 0],
    [10.25, 5.65, 4.2],
    [Math.PI / 2, 0, 0]
  );
  // The local X and Y axes become world X and Z after X rotation, so this keeps the 10.25m by 5.65m pond ellipse.
  innerRim.name = 'PondInnerPebbleRing';
  const water = addMesh(
    group,
    new THREE.CylinderGeometry(10.2, 10.2, 0.05, 36),
    waterMaterial,
    [0, 0.19, 0],
    [1, 1, 5.65 / 10.2],
    undefined,
    false
  );
  water.name = 'PondWater';
  water.receiveShadow = true;

  const pebbleGeometry = new THREE.SphereGeometry(0.28, 6, 4);
  const pebbles = new THREE.InstancedMesh(pebbleGeometry, pebbleMaterial, 32);
  const pebbleDummy = new THREE.Object3D();
  for (let index = 0; index < 32; index += 1) {
    const angle = (index / 32) * Math.PI * 2;
    const radius = index % 2 === 0 ? 10.72 : 10.47;
    pebbleDummy.position.set(Math.cos(angle) * radius, 0.25, Math.sin(angle) * radius * 0.55);
    pebbleDummy.scale.setScalar(0.7 + (index % 3) * 0.12);
    pebbleDummy.rotation.y = angle;
    pebbleDummy.updateMatrix();
    pebbles.setMatrixAt(index, pebbleDummy.matrix);
  }
  pebbles.instanceMatrix.needsUpdate = true;
  pebbles.castShadow = true;
  pebbles.receiveShadow = true;
  group.add(pebbles);

  const padGeometry = createLilyPadGeometry();
  padGeometry.rotateX(-Math.PI / 2);
  const padMaterial = new THREE.MeshStandardMaterial({ color: '#3f9a5a', roughness: 0.82, side: THREE.DoubleSide });
  const petalGeometry = new THREE.SphereGeometry(0.34, 7, 5);
  const lotusCenterGeometry = new THREE.SphereGeometry(0.12, 7, 5);
  const pinkMaterial = new THREE.MeshStandardMaterial({ color: '#ff79a8', roughness: 0.67 });
  const creamMaterial = new THREE.MeshStandardMaterial({ color: '#fff0b0', roughness: 0.68 });
  const centerMaterial = new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.5 });
  const lotusPads: Array<{ group: THREE.Group; x: number; z: number; phase: number }> = [];
  for (let index = 0; index < 10; index += 1) {
    const angle = (index / 10) * Math.PI * 2 + 0.28;
    const x = Math.cos(angle) * (3.1 + (index % 3) * 1.65);
    const z = Math.sin(angle) * (1.45 + (index % 2) * 1.05);
    const padGroup = new THREE.Group();
    padGroup.position.set(x, 0.25, z);
    addMesh(padGroup, padGeometry, padMaterial, [0, 0, 0], [0.9 + (index % 2) * 0.12, 1, 0.82], undefined, false);
    if (index % 2 === 0) {
      addLotus(group, padGroup, petalGeometry, lotusCenterGeometry, pinkMaterial, creamMaterial, centerMaterial, index);
    } else {
      group.add(padGroup);
    }
    lotusPads.push({ group: padGroup, x, z, phase: index * 0.72 });
  }

  const plankMaterial = new THREE.MeshStandardMaterial({ color: '#b87b49', roughness: 0.88 });
  const railMaterial = new THREE.MeshStandardMaterial({ color: '#8a5a38', roughness: 0.88 });
  const pier = new THREE.Group();
  pier.name='LotusPier';
  plankMaterial.name='PierWood';
  pier.position.set(10.7, 0, 0);
  const pierPlankGeometry = new THREE.BoxGeometry(0.62, 0.16, 2.55);
  const pierPostGeometry = new THREE.CylinderGeometry(0.12, 0.15, 0.9, 7);
  const pierPilingGeometry = new THREE.CylinderGeometry(0.14, 0.16, 0.34, 7);
  const pierRailGeometry = new THREE.BoxGeometry(4.25, 0.12, 0.12);
  for (let index = 0; index < 7; index += 1) {
    addMesh(pier, pierPlankGeometry, plankMaterial, [index * 0.66 - 1.98, 0.25, 0], undefined, undefined, true);
  }
  for (const z of [-1.18, 1.18]) {
    addMesh(pier, pierRailGeometry, railMaterial, [0, 0.86, z], undefined, undefined, true);
    for (const x of [-1.95, 0, 1.95]) {
      addMesh(pier, pierPilingGeometry, railMaterial, [x, 0.17, z], undefined, undefined, true);
      addMesh(pier, pierPostGeometry, railMaterial, [x, 0.45, z], undefined, undefined, true);
    }
  }
  group.add(pier);

  const stemGeometry = new THREE.CylinderGeometry(1, 1, 1, 6);
  const cattailTipGeometry = new THREE.CylinderGeometry(1, 1, 1, 7);
  const stemMaterial = new THREE.MeshStandardMaterial({ color: '#6aa66c', roughness: 0.86 });
  const tipMaterial = new THREE.MeshStandardMaterial({ color: '#9c6846', roughness: 0.9 });
  addCattailCluster(group, stemGeometry, cattailTipGeometry, stemMaterial, tipMaterial, -8.9, -2.6, 5);
  addCattailCluster(group, stemGeometry, cattailTipGeometry, stemMaterial, tipMaterial, -7.8, 3.3, 4);
  addCattailCluster(group, stemGeometry, cattailTipGeometry, stemMaterial, tipMaterial, 7.3, -3.1, 5);
  addCattailCluster(group, stemGeometry, cattailTipGeometry, stemMaterial, tipMaterial, 6.5, 3.0, 4);

  const sign = createSignSprite('🪷 荷花鸭鸭池', '带柯尔鸭来戏水吧', '#f0f9ff', '#7dd3fc');
  sign.position.set(0, 3.25, -6.4);
  group.add(sign);
  parent.add(group);
  void waterTexture;
  return { group, water, lotusPads };
}

function buildFountain(
  parent: THREE.Group,
  waterMaterial: THREE.MeshStandardMaterial
): { group: THREE.Group; water: THREE.Mesh; topWater: THREE.Mesh; ripples: Array<{ mesh: THREE.Mesh; phase: number }>; jets: THREE.InstancedMesh; jetDummy: THREE.Object3D } {
  const group = new THREE.Group();
  group.name = 'DualTierDuckFountain';
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#e9e0d0', roughness: 0.82 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: '#cfc2aa', roughness: 0.86 });
  const goldMaterial = new THREE.MeshStandardMaterial({ color: '#ffdc70', roughness: 0.42, metalness: 0.14 });
  const beakMaterial = new THREE.MeshStandardMaterial({ color: '#f39a43', roughness: 0.52 });

  addMesh(group, new THREE.CylinderGeometry(3.85, 4.15, 0.72, 12), stoneMaterial, [0, 0.36, 0]);
  addMesh(group, new THREE.TorusGeometry(3.7, 0.22, 8, 28), trimMaterial, [0, 0.78, 0], undefined, [Math.PI / 2, 0, 0]);
  const water = addMesh(
    group,
    new THREE.CylinderGeometry(3.22, 3.22, 0.08, 32),
    waterMaterial,
    [0, 0.77, 0],
    undefined,
    undefined,
    false
  );
  water.name = 'FountainLowerWater';
  addMesh(group, new THREE.TorusGeometry(2.82, 0.11, 7, 28), trimMaterial, [0, 0.86, 0], undefined, [Math.PI / 2, 0, 0]);
  addMesh(group, new THREE.CylinderGeometry(0.5, 0.7, 1.9, 10), stoneMaterial, [0, 1.75, 0]);
  addMesh(group, new THREE.TorusGeometry(0.62, 0.08, 6, 14), trimMaterial, [0, 1.12, 0], undefined, [Math.PI / 2, 0, 0]);
  addMesh(group, new THREE.TorusGeometry(0.52, 0.08, 6, 14), trimMaterial, [0, 2.45, 0], undefined, [Math.PI / 2, 0, 0]);
  addMesh(group, new THREE.CylinderGeometry(1.55, 0.9, 0.46, 12), stoneMaterial, [0, 2.75, 0]);
  addMesh(group, new THREE.TorusGeometry(1.42, 0.15, 7, 24), trimMaterial, [0, 3.0, 0], undefined, [Math.PI / 2, 0, 0]);
  const topWater = addMesh(
    group,
    new THREE.CylinderGeometry(1.26, 1.26, 0.07, 24),
    waterMaterial,
    [0, 3.01, 0],
    undefined,
    undefined,
    false
  );
  topWater.name = 'FountainUpperWater';

  // 皇冠鸭雕像：配色对齐 duck_10_crown 金冠鸭（奶油身＋金翅＋头戴五尖金冠）
  const creamMaterial = new THREE.MeshStandardMaterial({ color: '#FFF7E4', roughness: 0.6 });
  const accentMaterial = new THREE.MeshStandardMaterial({ color: '#F4C143', roughness: 0.5 });
  const pearlMaterial = new THREE.MeshStandardMaterial({ color: '#FFF4C8', roughness: 0.3 });
  addMesh(group, new THREE.SphereGeometry(0.46, 12, 8), creamMaterial, [0, 3.5, -0.05], [1, 0.86, 1.12]);
  addMesh(group, new THREE.SphereGeometry(0.32, 10, 8), creamMaterial, [0, 3.92, 0.16], [1, 0.95, 1.05]);
  addMesh(group, new THREE.SphereGeometry(0.14, 8, 6), beakMaterial, [0, 3.87, 0.48], [1.1, 0.55, 1.2], undefined, false);
  for (const eyeX of [-0.11, 0.11]) {
    addMesh(group, new THREE.SphereGeometry(0.045, 6, 4), new THREE.MeshBasicMaterial({ color: '#3a2a1e' }), [eyeX, 4.02, 0.43], undefined, undefined, false);
  }
  for (const wingX of [-0.44, 0.44]) {
    addMesh(group, new THREE.SphereGeometry(0.18, 8, 6), accentMaterial, [wingX, 3.52, -0.05], [0.55, 0.85, 1.15]);
  }
  addMesh(group, new THREE.SphereGeometry(0.12, 7, 5), accentMaterial, [0, 3.66, -0.52], [1, 0.8, 1.3]);
  addMesh(group, new THREE.CylinderGeometry(0.16, 0.14, 0.09, 10), goldMaterial, [0, 4.2, 0.16]);
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    const px = Math.sin(a) * 0.13;
    const pz = 0.16 + Math.cos(a) * 0.13;
    const h = i === 0 ? 0.17 : 0.12;
    addMesh(group, new THREE.ConeGeometry(0.035, h, 4), goldMaterial, [px, 4.24 + h * 0.5, pz]);
    addMesh(group, new THREE.SphereGeometry(0.022, 5, 4), pearlMaterial, [px, 4.24 + h, pz], undefined, undefined, false);
  }
  addMesh(group, new THREE.SphereGeometry(0.03, 6, 4), new THREE.MeshStandardMaterial({ color: '#E88B28', roughness: 0.25 }), [0, 4.2, 0.315], [1, 1.3, 0.7], undefined, false);

  const rippleMaterial = new THREE.MeshBasicMaterial({ color: '#e8faff', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const ripples: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let index = 0; index < 3; index += 1) {
    const ripple = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.16, 28), rippleMaterial.clone());
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.86;
    ripple.scale.setScalar(0.8 + index * 0.42);
    group.add(ripple);
    ripples.push({ mesh: ripple, phase: index * 0.32 });
  }

  const dropletGeometry = new THREE.SphereGeometry(0.095, 7, 5);
  const dropletMaterial = new THREE.MeshBasicMaterial({ color: '#dff8ff', transparent: true, opacity: 0.9 });
  const jets = new THREE.InstancedMesh(dropletGeometry, dropletMaterial, 20);
  jets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  jets.castShadow = false;
  const jetDummy = new THREE.Object3D();
  group.add(jets);
  parent.add(group);
  return { group, water, topWater, ripples, jets, jetDummy };
}

function buildPaddlingPool(
  parent: THREE.Group,
  waterMaterial: THREE.MeshStandardMaterial
): { water: THREE.Mesh; ripples: Array<{ mesh: THREE.Mesh; phase: number }> } {
  const group = new THREE.Group();
  group.name = 'DuckPaddlingPool';
  group.position.set(14.5, 0, 3.0);
  const sandMaterial = new THREE.MeshStandardMaterial({ color: '#e8d9b0', roughness: 0.9 });
  const rimMaterial = new THREE.MeshStandardMaterial({ color: '#cfc2aa', roughness: 0.86 });
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: '#e9e0d0', roughness: 0.82 });
  addMesh(group, new THREE.CylinderGeometry(1, 1.06, 0.22, 28), sandMaterial, [0, 0.05, 0], [6.05, 1, 4.25]);
  const water = addMesh(group, new THREE.CylinderGeometry(1, 1, 0.1, 32), waterMaterial, [0, 0.12, 0], [5.85, 1, 4.05], undefined, false);
  water.name = 'PaddlingPoolWater';
  addMesh(group, new THREE.TorusGeometry(1, 0.09, 8, 36), rimMaterial, [0, 0.16, 0], [6.0, 4.2, 1], [Math.PI / 2, 0, 0]);
  addMesh(group, new THREE.CylinderGeometry(1, 1, 0.02, 24), new THREE.MeshStandardMaterial({ color: '#1f8fc4', roughness: 0.2, transparent: true, opacity: 0.55 }), [0, 0.175, 0], [3.2, 1, 2.2], undefined, false);
  const rippleMaterial = new THREE.MeshBasicMaterial({ color: '#e8faff', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  const ripples: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  for (let i = 0; i < 2; i += 1) {
    const ripple = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.94, 24), rippleMaterial.clone());
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.y = 0.18;
    ripple.scale.setScalar(0.7 + i * 0.5);
    group.add(ripple);
    ripples.push({ mesh: ripple, phase: i * 0.4 });
  }
  const stoneSpots: Array<[number, number]> = [[-5.6, 2.6], [-6.4, 0.4], [-5.9, -2.2]];
  for (const [sx, sz] of stoneSpots) addMesh(group, new THREE.CylinderGeometry(0.42, 0.5, 0.14, 8), stoneMaterial, [sx, 0.1, sz]);
  const sign = createSignSprite('🛟 鸭鸭戏水池', '浅滩可踩水·鸭鸭下水游泳', '#f0fdfa', '#5eead4');
  sign.position.set(-6.6, 2.0, -3.4);
  group.add(sign);
  parent.add(group);
  return { water, ripples };
}

export function buildPondFountain3D(parent: THREE.Group): PondFountain3DResult {
  const group = new THREE.Group();
  group.name = 'WaterFeatures';
  parent.add(group);

  const waterTexture = new THREE.TextureLoader().load('assets/textures/water_pond.png');
  waterTexture.wrapS = THREE.RepeatWrapping;
  waterTexture.wrapT = THREE.RepeatWrapping;
  waterTexture.repeat.set(4, 4);
  waterTexture.colorSpace = THREE.SRGBColorSpace;
  waterTexture.needsUpdate = true;
  const waterMaterial = new THREE.MeshStandardMaterial({
    map: waterTexture,
    color: '#2ea8dc',
    roughness: 0.18,
    metalness: 0.05,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
  });
  const pond = buildPond(group, waterTexture, waterMaterial);
  const fountain = buildFountain(group, waterMaterial);
  const pool = buildPaddlingPool(group, waterMaterial);
  const state: WaterAnimationState = {
    pondWater: pond.water,
    fountainWater: fountain.water,
    fountainTopWater: fountain.topWater,
    ripples: fountain.ripples,
    lotusPads: pond.lotusPads,
    jets: fountain.jets,
    jetDummy: fountain.jetDummy,
    poolWater: pool.water,
    poolRipples: pool.ripples,
    waterTexture,
  };

  const update = (elapsedSec: number, dt: number): void => {
    state.waterTexture.offset.x = (elapsedSec * 0.018) % 1;
    state.waterTexture.offset.y = (elapsedSec * 0.011) % 1;
    const shimmer = 0.84 + Math.sin(elapsedSec * 2.2) * 0.045;
    const waterMaterialRef = state.pondWater.material as THREE.MeshStandardMaterial;
    waterMaterialRef.opacity = shimmer;
    state.pondWater.position.y = 0.2 + Math.sin(elapsedSec * 1.4) * 0.006;
    state.fountainWater.position.y = 0.77 + Math.sin(elapsedSec * 1.8) * 0.01;
    state.fountainTopWater.position.y = 3.01 + Math.sin(elapsedSec * 2.1 + 0.5) * 0.012;
    state.poolWater.position.y = 0.12 + Math.sin(elapsedSec * 1.6 + 1.1) * 0.008;
    for (const ripple of state.poolRipples) {
      const phase = (elapsedSec * 0.6 + ripple.phase) % 1;
      ripple.mesh.scale.setScalar(0.6 + phase * 2.2);
      (ripple.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.4;
    }

    for (const lotus of state.lotusPads) {
      lotus.group.position.y = 0.25 + Math.sin(elapsedSec * 1.9 + lotus.phase) * 0.012;
      lotus.group.rotation.y = Math.sin(elapsedSec * 0.45 + lotus.phase) * 0.08;
    }

    for (const ripple of state.ripples) {
      const phase = (elapsedSec * 0.72 + ripple.phase) % 1;
      ripple.mesh.scale.setScalar(0.65 + phase * 1.6);
      (ripple.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.48;
    }

    for (let index = 0; index < 20; index += 1) {
      const u = (elapsedSec * 1.18 + index / 20) % 1;
      const angle = (index / 20) * Math.PI * 2;
      const radius = 0.35 + u * 2.48;
      const height = 3.0 + Math.sin(u * Math.PI) * 1.22 - u * u * 2.24;
      state.jetDummy.position.set(Math.cos(angle) * radius, Math.max(0.92, height), Math.sin(angle) * radius);
      state.jetDummy.scale.setScalar(0.8 + Math.sin((u + index) * Math.PI) * 0.16);
      state.jetDummy.updateMatrix();
      state.jets.setMatrixAt(index, state.jetDummy.matrix);
    }
    state.jets.instanceMatrix.needsUpdate = true;
    void dt;
  };

  return { group, update };
}

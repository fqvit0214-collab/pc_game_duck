import * as THREE from 'three';
import { batchRig } from '../actors/batchRig';
import { BUILDINGS_CONFIG, type BuildingConfig } from '../../../constants/catalog';
import { COZY_HOME_BUILDING } from '../../../constants/catalogV2';
import { world2DTo3D } from '../coords3d';
import type { BuildingSlot3D } from '../sceneWorld3d';
import { modelCache3D } from '../modelLoader3d';

export interface Buildings3DResult {
  group: THREE.Group;
  buildingHitboxes: THREE.Object3D[];
  cozyHomeHitbox: THREE.Mesh;
  buildings: BuildingSlot3D[];
  ferrisWheel: THREE.Group;
  update: (elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

interface ShopPalette {
  wall: string;
  roof: string;
  trim: string;
  accent: string;
  flower: string;
  border: string;
}

const SHOP_PALETTES: Record<string, ShopPalette> = {
  bakery: { wall: '#f7dbb8', roof: '#df6e48', trim: '#fff7e8', accent: '#c95c34', flower: '#ff8a7d', border: '#e07a52' },
  toyshop: { wall: '#d2ebff', roof: '#4e8fd8', trim: '#f2faff', accent: '#e8a82e', flower: '#ff96c2', border: '#5c9de0' },
  duckshop: { wall: '#fbe9a8', roof: '#e29e2e', trim: '#fffbe8', accent: '#d97828', flower: '#ffc247', border: '#e5a438' },
  arcade: { wall: '#e4d5fc', roof: '#8262cc', trim: '#f9f2ff', accent: '#e05592', flower: '#a589ef', border: '#9072d8' },
};

interface BuildingGeometrySet {
  box: THREE.BoxGeometry;
  sphere: THREE.SphereGeometry;
  cylinder: THREE.CylinderGeometry;
  smallCylinder: THREE.CylinderGeometry;
  cone: THREE.ConeGeometry;
  torus: THREE.TorusGeometry;
  halfArch: THREE.TorusGeometry;
  triangle: THREE.CircleGeometry;
}

interface BuildingMaterialSet {
  wood: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  brick: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  warmGlass: THREE.MeshStandardMaterial;
  mat: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  orange: THREE.MeshStandardMaterial;
  flowerPink: THREE.MeshStandardMaterial;
  flowerCream: THREE.MeshStandardMaterial;
  flowerBlue: THREE.MeshStandardMaterial;
}

function createSignSprite(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 420;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = 'rgba(72, 46, 20, 0.22)';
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
  sprite.scale.set(4.9, 1.5, 1);
  return sprite;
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

function makeGeometrySet(): BuildingGeometrySet {
  return {
    box: new THREE.BoxGeometry(1, 1, 1),
    sphere: new THREE.SphereGeometry(1, 10, 7),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 14),
    smallCylinder: new THREE.CylinderGeometry(1, 1, 1, 8),
    cone: new THREE.ConeGeometry(1, 1, 10),
    torus: new THREE.TorusGeometry(1, 0.1, 6, 18),
    halfArch: new THREE.TorusGeometry(1, 0.09, 6, 16, Math.PI),
    triangle: new THREE.CircleGeometry(1, 3),
  };
}

function makeMaterialSet(): BuildingMaterialSet {
  return {
    wood: new THREE.MeshStandardMaterial({ color: '#a86f42', roughness: 0.84 }),
    darkWood: new THREE.MeshStandardMaterial({ color: '#6d4630', roughness: 0.86 }),
    stone: new THREE.MeshStandardMaterial({ color: '#ded3c0', roughness: 0.9 }),
    brick: new THREE.MeshStandardMaterial({ color: '#c8795c', roughness: 0.88 }),
    glass: new THREE.MeshStandardMaterial({ color: '#b9e5f5', roughness: 0.2, metalness: 0.03 }),
    warmGlass: new THREE.MeshStandardMaterial({
      color: '#ffe5a6',
      emissive: '#ffc95f',
      emissiveIntensity: 0.42,
      roughness: 0.25,
    }),
    mat: new THREE.MeshStandardMaterial({ color: '#e6b875', roughness: 0.9 }),
    white: new THREE.MeshStandardMaterial({ color: '#fff9ec', roughness: 0.78 }),
    gold: new THREE.MeshStandardMaterial({ color: '#ffdc70', roughness: 0.42, metalness: 0.12 }),
    orange: new THREE.MeshStandardMaterial({ color: '#f29b4b', roughness: 0.54 }),
    flowerPink: new THREE.MeshStandardMaterial({ color: '#ff9ebb', roughness: 0.76 }),
    flowerCream: new THREE.MeshStandardMaterial({ color: '#ffe39a', roughness: 0.76 }),
    flowerBlue: new THREE.MeshStandardMaterial({ color: '#a6dcef', roughness: 0.76 }),
  };
}

function createFallbackBuilding(
  config: BuildingConfig,
  geometry: BuildingGeometrySet,
  materials: BuildingMaterialSet
): THREE.Group {
  const palette = SHOP_PALETTES[config.id] ?? SHOP_PALETTES.bakery;
  const group = new THREE.Group();
  const wallMaterial = new THREE.MeshStandardMaterial({ color: palette.wall, roughness: 0.84 });
  wallMaterial.name='TownWall';
  const roofMaterial = new THREE.MeshStandardMaterial({ color: palette.roof, roughness: 0.72 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: palette.trim, roughness: 0.76 });
  const accentMaterial = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.68 });
  for (const mat of [wallMaterial, roofMaterial, trimMaterial, accentMaterial]) {
    mat.userData.fallbackOnly = true;
  }

  addMesh(group, geometry.box, trimMaterial, [0, 0.16, 0], [7.9, 0.32, 6.25]);
  addMesh(group, geometry.box, wallMaterial, [0, 2.15, 0], [7.5, 3.55, 5.85]);
  addMesh(group, geometry.cone, roofMaterial, [0, 4.95, 0], [5.15, 1.18, 3.75], [0, Math.PI / 4, 0]);
  addMesh(group, geometry.box, accentMaterial, [0, 3.55, 2.96], [7.55, 0.16, 0.16]);
  addMesh(group, geometry.box, materials.darkWood, [0, 1.27, 3.02], [1.45, 2.22, 0.2]);
  addMesh(group, geometry.box, materials.orange, [0, 1.24, 3.14], [0.12, 0.12, 0.06], undefined, false);

  for (const windowX of [-2.25, 2.25]) {
    addMesh(group, geometry.box, materials.warmGlass, [windowX, 2.12, 3.01], [1.38, 1.14, 0.14], undefined, false);
    addMesh(group, geometry.box, trimMaterial, [windowX, 2.12, 3.1], [0.1, 1.18, 0.08], undefined, false);
    addMesh(group, geometry.box, trimMaterial, [windowX, 2.12, 3.1], [1.42, 0.1, 0.08], undefined, false);
  }
  return group;
}

function addWindowBox(
  parent: THREE.Group,
  geometry: BuildingGeometrySet,
  frameMaterial: THREE.Material,
  glassMaterial: THREE.Material,
  x: number,
  z: number,
  side: 'front' | 'left' | 'right'
): void {
  const isFront = side === 'front';
  const position: [number, number, number] = isFront ? [x, 2.0, z] : [x, 2.0, z];
  const scale: [number, number, number] = isFront ? [1.5, 1.15, 0.13] : [0.13, 1.15, 1.5];
  addMesh(parent, geometry.box, glassMaterial, position, scale, undefined, false);
  addMesh(parent, geometry.box, frameMaterial, isFront ? [x, 2.0, z + 0.09] : [x + (side === 'left' ? 0.09 : -0.09), 2.0, z], isFront ? [0.09, 1.2, 0.08] : [0.08, 1.2, 0.09], undefined, false);
  addMesh(parent, geometry.box, frameMaterial, isFront ? [x, 2.0, z + 0.09] : [x + (side === 'left' ? 0.09 : -0.09), 2.0, z], isFront ? [1.54, 0.09, 0.08] : [0.08, 0.09, 1.54], undefined, false);
}

function addBunting(
  parent: THREE.Group,
  geometry: BuildingGeometrySet,
  colors: THREE.Material[],
  z: number
): void {
  for (let index = 0; index < 7; index += 1) {
    const x = -2.7 + index * 0.9;
    addMesh(
      parent,
      geometry.triangle,
      colors[index % colors.length],
      [x, 4.05 - Math.abs(index - 3) * 0.12, z],
      [0.27, 0.27, 0.27],
      [Math.PI / 2, 0, index % 2 === 0 ? 0.16 : -0.16],
      false
    );
  }
}

function addFlowerBox(
  parent: THREE.Group,
  geometry: BuildingGeometrySet,
  materials: BuildingMaterialSet,
  x: number,
  z: number,
  flowerMaterial: THREE.Material
): void {
  addMesh(parent, geometry.box, materials.wood, [x, 1.45, z], [1.45, 0.25, 0.42], undefined, false);
  for (let index = -1; index <= 1; index += 1) {
    addMesh(parent, geometry.sphere, flowerMaterial, [x + index * 0.38, 1.7, z], [0.19, 0.19, 0.19], undefined, false);
  }
}

function addShopDecoration(
  parent: THREE.Group,
  config: BuildingConfig,
  geometry: BuildingGeometrySet,
  materials: BuildingMaterialSet
): THREE.MeshStandardMaterial {
  const palette = SHOP_PALETTES[config.id] ?? SHOP_PALETTES.bakery;
  const roofMaterial = new THREE.MeshStandardMaterial({ color: palette.roof, roughness: 0.72 });
  const accentMaterial = new THREE.MeshStandardMaterial({ color: palette.accent, roughness: 0.66 });
  const flowerMaterial = new THREE.MeshStandardMaterial({ color: palette.flower, roughness: 0.76 });
  const stripeMaterials = [
    accentMaterial,
    new THREE.MeshStandardMaterial({ color: '#fff8e9', roughness: 0.76 }),
    new THREE.MeshStandardMaterial({ color: palette.roof, roughness: 0.72 }),
  ];

  addMesh(parent, geometry.halfArch, roofMaterial, [0, 3.1, 3.23], [2.75, 0.95, 1], undefined, false);
  addMesh(parent, geometry.box, roofMaterial, [-2.7, 1.55, 3.23], [0.22, 3.1, 0.22]);
  addMesh(parent, geometry.box, roofMaterial, [2.7, 1.55, 3.23], [0.22, 3.1, 0.22]);
  for (let index = 0; index < 5; index += 1) {
    addMesh(parent, geometry.box, stripeMaterials[index % stripeMaterials.length], [-2.1 + index * 1.05, 3.05, 3.26], [0.88, 0.16, 0.86], undefined, false);
  }
  addWindowBox(parent, geometry, materials.white, materials.warmGlass, -3.82, 0.6, 'left');
  addWindowBox(parent, geometry, materials.white, materials.warmGlass, 3.82, 0.6, 'right');
  addFlowerBox(parent, geometry, materials, -2.25, 3.25, flowerMaterial);
  addFlowerBox(parent, geometry, materials, 2.25, 3.25, flowerMaterial);
  addBunting(parent, geometry, stripeMaterials, 3.34);
  addMesh(parent, geometry.box, materials.mat, [0, 0.06, 3.7], [1.8, 0.04, 0.65], undefined, false);

  const iconBoard = addMesh(parent, geometry.box, accentMaterial, [4.25, 4.0, 1.45], [1.1, 0.82, 0.14]);
  iconBoard.rotation.y = -0.16;
  addMesh(parent, geometry.torus, materials.white, [4.25, 4.0, 1.36], [0.34, 0.34, 0.1], [0, -0.16, 0], false);

  if (config.id === 'bakery') {
    const cart = new THREE.Group();
    cart.position.set(-4.8, 0, 3.4);
    addMesh(cart, geometry.box, materials.wood, [0, 0.7, 0], [1.3, 0.82, 0.82]);
    addMesh(cart, geometry.box, materials.white, [0, 1.3, 0], [1.45, 0.1, 0.92], undefined, false);
    for (const wheelX of [-0.48, 0.48]) {
      addMesh(cart, geometry.cylinder, materials.darkWood, [wheelX, 0.3, 0.45], [0.28, 0.12, 0.28], [Math.PI / 2, 0, 0]);
    }
    addMesh(cart, geometry.sphere, materials.orange, [-0.32, 1.52, 0], [0.25, 0.18, 0.25], undefined, false);
    addMesh(cart, geometry.sphere, materials.orange, [0.2, 1.5, 0.08], [0.25, 0.18, 0.25], undefined, false);
    parent.add(cart);
  } else if (config.id === 'toyshop') {
    const stand = new THREE.Group();
    stand.position.set(4.65, 0, 3.55);
    addMesh(stand, geometry.cylinder, materials.wood, [0, 0.55, 0], [0.7, 0.55, 0.7]);
    const blockColors = ['#ff8fab', '#72c5e8', '#ffd166'];
    for (let index = 0; index < 3; index += 1) {
      const blockMaterial = new THREE.MeshStandardMaterial({ color: blockColors[index], roughness: 0.7 });
      addMesh(stand, geometry.box, blockMaterial, [-0.35 + index * 0.35, 1.1 + (index % 2) * 0.25, 0], [0.38, 0.38, 0.38]);
    }
    addMesh(stand, geometry.smallCylinder, materials.orange, [0, 1.8, 0], [0.07, 0.7, 0.07]);
    addMesh(stand, geometry.cone, materials.flowerPink, [0, 2.2, 0], [0.38, 0.38, 0.38], [0, 0, Math.PI / 4], false);
    parent.add(stand);
  } else if (config.id === 'duckshop') {
    const pedestal = new THREE.Group();
    pedestal.position.set(4.6, 0, 3.55);
    addMesh(pedestal, geometry.cylinder, materials.stone, [0, 0.45, 0], [0.72, 0.45, 0.72]);
    addMesh(pedestal, geometry.sphere, materials.gold, [0, 1.22, 0], [0.45, 0.4, 0.52]);
    addMesh(pedestal, geometry.sphere, materials.gold, [0, 1.68, 0.08], [0.32, 0.32, 0.35]);
    addMesh(pedestal, geometry.cone, materials.orange, [0, 1.63, 0.42], [0.18, 0.12, 0.28], [Math.PI / 2, 0, 0], false);
    parent.add(pedestal);
  } else {
    const marqueeMaterial = new THREE.MeshStandardMaterial({
      color: '#ff9cc5',
      emissive: '#ff6fa7',
      emissiveIntensity: 0.65,
      roughness: 0.34,
    });
    const marquee = addMesh(parent, geometry.box, marqueeMaterial, [-4.55, 2.15, 3.2], [0.22, 1.28, 1.8]);
    marquee.name = 'arcadeMarquee';
    for (let index = 0; index < 4; index += 1) {
      addMesh(parent, geometry.sphere, index % 2 === 0 ? materials.flowerCream : materials.flowerBlue, [-4.48, 1.45 + index * 0.47, 3.28], [0.11, 0.11, 0.11], undefined, false);
    }
  }

  return accentMaterial;
}

function buildCozyHome(
  geometry: BuildingGeometrySet,
  materials: BuildingMaterialSet
): { group: THREE.Group; hitbox: THREE.Mesh; sign: THREE.Sprite } {
  const group = new THREE.Group();
  const wallMaterial = new THREE.MeshStandardMaterial({ color: '#fff0de', roughness: 0.86 });
  wallMaterial.name='TownWall';
  const roofMaterial = new THREE.MeshStandardMaterial({ color: '#ee8d91', roughness: 0.7 });
  const trimMaterial = new THREE.MeshStandardMaterial({ color: '#fffaf1', roughness: 0.74 });

  addMesh(group, geometry.box, trimMaterial, [0, 0.16, 0], [6.8, 0.32, 5.55]);
  addMesh(group, geometry.box, wallMaterial, [0, 1.95, 0], [6.1, 3.15, 4.95]);
  addMesh(group, geometry.cone, roofMaterial, [0, 4.62, 0], [4.9, 1.2, 3.9], [0, Math.PI / 4, 0]);
  addMesh(group, geometry.box, materials.brick, [1.85, 4.8, -0.78], [0.82, 1.72, 0.82]);
  addMesh(group, geometry.box, materials.stone, [1.85, 5.68, -0.78], [1.04, 0.22, 1.04]);
  for (let index = -1; index <= 1; index += 1) {
    addMesh(group, geometry.box, materials.brick, [1.85 + index * 0.26, 5.82, -0.78], [0.18, 0.08, 0.84], undefined, false);
  }

  addMesh(group, geometry.box, materials.darkWood, [0, 1.25, 2.53], [1.42, 2.1, 0.18]);
  addMesh(group, geometry.halfArch, materials.wood, [0, 2.3, 2.64], [0.72, 0.72, 0.72], undefined, false);
  addMesh(group, geometry.box, materials.mat, [0, 0.055, 3.02], [1.72, 0.04, 0.7], undefined, false);

  for (const windowX of [-1.9, 1.9]) {
    addWindowBox(group, geometry, trimMaterial, materials.warmGlass, windowX, 2.35, 'front');
    addMesh(group, geometry.box, materials.wood, [windowX, 2.35, 2.48], [0.08, 1.1, 0.08], undefined, false);
    addMesh(group, geometry.box, materials.wood, [windowX, 2.35, 2.48], [1.42, 0.08, 0.08], undefined, false);
    addFlowerBox(group, geometry, materials, windowX, 2.72, windowX < 0 ? materials.flowerPink : materials.flowerCream);
  }

  for (let index = -5; index <= 5; index += 1) {
    if (Math.abs(index) < 2) continue;
    addMesh(group, geometry.box, materials.white, [index * 0.48, 4.12, 2.18], [0.26, 0.38, 0.18], undefined, false);
  }

  const gardenMaterial = new THREE.MeshStandardMaterial({ color: '#f5f0df', roughness: 0.86 });
  for (const side of [-1, 1]) {
    for (let index = 0; index < 4; index += 1) {
      addMesh(group, geometry.box, gardenMaterial, [side * (1.2 + index * 0.52), 0.42, 3.35], [0.1, 0.68, 0.1]);
    }
    addMesh(group, geometry.box, materials.wood, [side * 2.0, 0.45, 3.35], [1.25, 0.1, 0.1], undefined, false);
  }

  const sign = createSignSprite('🏡 我的温馨小屋', '点击携宠回家装修', '#fff4f4', '#ee8d91');
  sign.position.set(0, 6.45, 0.9);
  group.add(sign);

  const hitbox = new THREE.Mesh(
    geometry.box,
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitbox.position.set(0, 2.9, 0);
  hitbox.scale.set(6.8, 5.8, 5.7);
  hitbox.userData = { cozyHome: true };
  group.add(hitbox);
  return { group, hitbox, sign };
}

function buildFerrisWheel(
  geometry: BuildingGeometrySet,
  materials: BuildingMaterialSet
): { group: THREE.Group; wheel: THREE.Group } {
  const group = new THREE.Group();
  group.position.set(39.5, 0, 5.5);
  group.rotation.y = -0.55;
  const frameMaterial = new THREE.MeshStandardMaterial({ color: '#fff7ee', roughness: 0.55 });
  const wheelMaterial = new THREE.MeshStandardMaterial({ color: '#ff94b5', roughness: 0.5 });
  addMesh(group, geometry.cylinder, frameMaterial, [-1.7, 4.45, 0], [0.22, 4.7, 0.22], [0, 0, -0.22]);
  addMesh(group, geometry.cylinder, frameMaterial, [1.7, 4.45, 0], [0.22, 4.7, 0.22], [0, 0, 0.22]);
  const wheel = new THREE.Group();
  wheel.position.set(0, 8.55, 0.4);
  addMesh(wheel, geometry.torus, wheelMaterial, [0, 0, 0], [4.7, 4.7, 1.0], undefined, false);
  const cabinMaterials = [materials.flowerPink, materials.flowerCream, materials.flowerBlue, wheelMaterial];
  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    addMesh(wheel, geometry.cylinder, frameMaterial, [0, 0, 0], [0.08, 4.7, 0.08], [0, 0, angle], undefined);
    addMesh(
      wheel,
      geometry.box,
      cabinMaterials[index % cabinMaterials.length],
      [Math.cos(angle) * 4.7, Math.sin(angle) * 4.7, 0.25],
      [0.85, 0.85, 0.72]
    );
  }
  group.add(wheel);
  return { group, wheel };
}

function disposeTemporaryObject(root: THREE.Object3D, disposeMaps: boolean): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const rawMaterial = mesh.material;
    const materialList = Array.isArray(rawMaterial) ? rawMaterial : rawMaterial ? [rawMaterial] : [];
    for (const material of materialList) {
      materials.add(material);
      if (disposeMaps) {
        const texturedMaterial = material as THREE.MeshStandardMaterial & THREE.SpriteMaterial;
        if (texturedMaterial.map && !texturedMaterial.map.userData?.sharedCache) textures.add(texturedMaterial.map);
      }
    }
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

function disposeFallbackMaterials(root: THREE.Object3D): void {
  const uniqueMaterials = new Set<THREE.Material>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    const rawMaterial = mesh.material;
    const materialList = Array.isArray(rawMaterial) ? rawMaterial : rawMaterial ? [rawMaterial] : [];
    for (const material of materialList) {
      if (material.userData?.fallbackOnly) {
        uniqueMaterials.add(material);
      }
    }
  });
  for (const material of uniqueMaterials) material.dispose();
}

export function buildBuildings3D(parent: THREE.Group): Buildings3DResult {
  const group = new THREE.Group();
  group.name = 'BuildingsAndShopfronts';
  parent.add(group);
  const geometry = makeGeometrySet();
  const materials = makeMaterialSet();
  const buildingHitboxes: THREE.Object3D[] = [];
  const buildings: BuildingSlot3D[] = [];
  let disposed = false;

  const buildingPlacement: Record<string, { x: number; z: number; doorX2D: number; doorY2D: number; bg: string; border: string }> = {
    bakery: { x: -24, z: -26.4, doorX2D: 720, doorY2D: 405, bg: '#fff8ec', border: '#ef956e' },
    toyshop: { x: 0, z: -26.4, doorX2D: 1200, doorY2D: 405, bg: '#f0f9ff', border: '#78b6ee' },
    duckshop: { x: 24, z: -26.4, doorX2D: 1680, doorY2D: 405, bg: '#fffbeb', border: '#f1bd52' },
    arcade: { x: 32, z: 10.1, doorX2D: 1840, doorY2D: 1130, bg: '#faf5ff', border: '#a489dd' },
  };

  for (const config of BUILDINGS_CONFIG) {
    const placement = buildingPlacement[config.id];
    const buildingGroup = new THREE.Group();
    buildingGroup.name = `${config.textureKey}_slot`;
    buildingGroup.position.set(placement.x, 0, placement.z);
    group.add(buildingGroup);

    const fallback = createFallbackBuilding(config, geometry, materials);
    fallback.name = `${config.textureKey}_fallback`;
    buildingGroup.add(fallback);

    void modelCache3D.createBuildingInstance(config.textureKey).then((glbModel) => {
      if (!glbModel) return;
      if (disposed) {
        disposeTemporaryObject(glbModel, false);
        return;
      }
      buildingGroup.remove(fallback);
      disposeFallbackMaterials(fallback);
      glbModel.name = config.textureKey;
      glbModel.traverse(obj=>{
        if (!(obj instanceof THREE.Mesh)) return;
        // Rigid storefronts have stable bounds. Keep offscreen meshes out of the main and mirror passes.
        obj.frustumCulled = true;
        const material = obj.material;
        if (!(material instanceof THREE.MeshStandardMaterial)) return;
        if (material.name==='Wall') material.name='TownWall';
        if (material.name==='Glass') material.emissive.set('#ffc95f');
      });
      buildingGroup.add(glbModel);
    });

    const sign = createSignSprite(config.name, config.subtitle, placement.bg, placement.border);
    sign.position.set(0, 7.15, 1.1);
    buildingGroup.add(sign);
    addShopDecoration(buildingGroup, config, geometry, materials);

    const hitbox = new THREE.Mesh(
      geometry.box,
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitbox.position.set(0, 3.2, 0);
    hitbox.scale.set(7.8, 6.4, 6.2);
    hitbox.userData = { building: config, doorX2D: placement.doorX2D, doorY2D: placement.doorY2D };
    buildingGroup.add(hitbox);
    buildingHitboxes.push(hitbox);
    buildings.push({
      config,
      centerX: placement.x,
      centerZ: placement.z,
      doorX2D: placement.doorX2D,
      doorY2D: placement.doorY2D,
      group: buildingGroup,
      hitbox,
    });
  }

  const cozyPosition = world2DTo3D(COZY_HOME_BUILDING.x, COZY_HOME_BUILDING.y);
  const cozyHome = buildCozyHome(geometry, materials);
  cozyHome.group.position.set(cozyPosition.x, 0, cozyPosition.z);
  group.add(cozyHome.group);

  const ferris = buildFerrisWheel(geometry, materials);
  group.add(ferris.group);

  batchRig(group, []);
  const marquee = group.getObjectByName('arcadeMarquee') as THREE.Mesh | undefined;
  const update = (elapsedSec: number, dt: number): void => {
    ferris.wheel.rotation.z += dt * 0.36;
    const arcadeLight = marquee;
    if (arcadeLight?.material instanceof THREE.MeshStandardMaterial) {
      arcadeLight.material.emissiveIntensity = 0.55 + Math.sin(elapsedSec * 3.2) * 0.15;
    }
  };

  const dispose = (): void => {
    disposed = true;
  };

  return {
    group,
    buildingHitboxes,
    cozyHomeHitbox: cozyHome.hitbox,
    buildings,
    ferrisWheel: ferris.wheel,
    update,
    dispose,
  };
}

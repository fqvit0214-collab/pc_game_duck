import * as THREE from 'three';
import { world2DTo3D, WORLD_SIZE_METERS } from '../coords3d';

export interface Terrain3DResult {
  group: THREE.Group;
  groundPlane: THREE.Mesh;
}

function loadRepeatTexture(url: string, repeatX: number, repeatY: number): THREE.Texture {
  const texture = new THREE.TextureLoader().load(url);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function addBox(
  parent: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  castShadow = false,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addRoad(
  parent: THREE.Group,
  x2d: number,
  y2d: number,
  width2d: number,
  height2d: number,
  baseTexture: THREE.Texture,
  textureRepeatX: number,
  textureRepeatY: number,
  color = '#e6d3b1'
): void {
  const center = world2DTo3D(x2d + width2d / 2, y2d + height2d / 2);
  const texture = baseTexture.clone();
  texture.repeat.set(textureRepeatX, textureRepeatY);
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    color,
    roughness: 0.88,
    metalness: 0,
  });
  const mesh = addBox(
    parent,
    new THREE.BoxGeometry(width2d / 20, 0.03, height2d / 20),
    material,
    center.x,
    0.025,
    center.z,
    false,
    true
  );
  mesh.name = 'CobblestoneRoad';
  mesh.renderOrder = 10;
}

function addSteppingPath(
  parent: THREE.Group,
  stoneGeometry: THREE.BufferGeometry,
  stoneMaterial: THREE.Material,
  from: THREE.Vector2,
  to: THREE.Vector2,
  count: number
): void {
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const x = THREE.MathUtils.lerp(from.x, to.x, t);
    const z = THREE.MathUtils.lerp(from.y, to.y, t);
    const pad = new THREE.Mesh(stoneGeometry, stoneMaterial);
    pad.position.set(x, 0.045, z);
    pad.rotation.y = (i % 2) * 0.25;
    pad.castShadow = true;
    pad.receiveShadow = true;
    parent.add(pad);
  }
}

function addFenceLine(
  parent: THREE.Group,
  postGeometry: THREE.BufferGeometry,
  railGeometry: THREE.BufferGeometry,
  material: THREE.Material,
  start: THREE.Vector2,
  end: THREE.Vector2,
  segments: number
): void {
  const direction = end.clone().sub(start);
  const length = direction.length();
  const angle = Math.atan2(direction.y, direction.x);
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const point = start.clone().lerp(end, t);
    const post = new THREE.Mesh(postGeometry, material);
    post.position.set(point.x, 0.48, point.y);
    post.castShadow = true;
    parent.add(post);
  }
  const rail = new THREE.Mesh(railGeometry, material);
  rail.position.set((start.x + end.x) / 2, 0.62, (start.y + end.y) / 2);
  rail.rotation.y = -angle;
  rail.scale.x = length / 2.7;
  rail.castShadow = true;
  parent.add(rail);
}

export function buildTerrain3D(parent: THREE.Group): Terrain3DResult {
  const group = new THREE.Group();
  group.name = 'TerrainAndPaths';
  parent.add(group);

  const grassTexture = loadRepeatTexture('assets/textures/grass_stylized.png', 30, 30);
  const groundMaterial = new THREE.MeshStandardMaterial({
    map: grassTexture,
    color: '#a6db84',
    roughness: 0.96,
    metalness: 0,
  });
  const groundGeometry = new THREE.PlaneGeometry(WORLD_SIZE_METERS + 48, WORLD_SIZE_METERS + 48);
  groundGeometry.rotateX(-Math.PI / 2);
  const groundPlane = new THREE.Mesh(groundGeometry, groundMaterial);
  groundPlane.name = 'GroundPlane';
  groundPlane.receiveShadow = true;
  groundPlane.renderOrder = 20;
  group.add(groundPlane);

  const meadowPatchGeometry = new THREE.CylinderGeometry(1, 1, 0.02, 18);
  const meadowPatchMaterials = [
    new THREE.MeshStandardMaterial({ color: '#7dc568', roughness: 0.96 }),
    new THREE.MeshStandardMaterial({ color: '#91d278', roughness: 0.96 }),
    new THREE.MeshStandardMaterial({ color: '#6cb85d', roughness: 0.96 }),
  ];
  const meadowPatches: Array<[number, number, number, number]> = [
    [-44, -28, 8, 0],
    [-41, 28, 9, 1],
    [43, -28, 8.5, 2],
    [43, 27, 9.5, 1],
    [-22, 34, 7, 2],
    [18, 34, 8, 0],
  ];
  for (const [x, z, radius, materialIndex] of meadowPatches) {
    const patch = new THREE.Mesh(meadowPatchGeometry, meadowPatchMaterials[materialIndex]);
    patch.position.set(x, 0.01, z);
    patch.scale.set(radius, 1, radius * 0.68);
    patch.receiveShadow = true;
    group.add(patch);
  }

  const cobbleTexture = loadRepeatTexture('assets/textures/plaza_cobble.png', 1, 1);
  addRoad(group, 490, 345, 1420, 225, cobbleTexture, 22, 3); // Commercial Street
  addRoad(group, 1110, 460, 180, 890, cobbleTexture, 3, 18); // North-South Avenue
  addRoad(group, 700, 990, 1200, 140, cobbleTexture, 18, 3); // Pond-Arcade Avenue
  addRoad(group, 450, 740, 680, 125, cobbleTexture, 11, 3, '#ebd9ba'); // Cozy Home Lane
  addRoad(group, 1565, 940, 510, 380, cobbleTexture, 8, 6, '#e0d4ef'); // Arcade Courtyard

  const borderBaseMaterial = new THREE.MeshStandardMaterial({ color: '#c8b390', roughness: 0.9 });
  const borderFlowerMaterials = [
    new THREE.MeshStandardMaterial({ color: '#ff9ebb', roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.8 }),
    new THREE.MeshStandardMaterial({ color: '#b8e0d2', roughness: 0.8 }),
  ];
  const borderGeometry = new THREE.BoxGeometry(1, 0.08, 0.55);
  const borderFlowerGeometry = new THREE.SphereGeometry(0.16, 6, 5);
  const borders: Array<[number, number, number, boolean]> = [
    [-16, -11.0, 10, true],
    [16, -11.0, 10, true],
    [-15.4, 11.4, 9, false],
    [15.4, 11.4, 9, false],
  ];
  for (const [x, z, length, horizontal] of borders) {
    const base = new THREE.Mesh(borderGeometry, borderBaseMaterial);
    base.position.set(x, 0.055, z);
    base.scale.x = horizontal ? length : 0.55;
    base.scale.z = horizontal ? 0.55 : length;
    group.add(base);
    for (let i = 0; i < 7; i += 1) {
      const flower = new THREE.Mesh(borderFlowerGeometry, borderFlowerMaterials[i % borderFlowerMaterials.length]);
      const offset = (i - 3) * (length / 7);
      flower.position.set(horizontal ? x + offset : x, 0.16, horizontal ? z : z + offset);
      group.add(flower);
    }
  }

  const plazaTexture = cobbleTexture.clone();
  plazaTexture.repeat.set(8, 8);
  plazaTexture.needsUpdate = true;
  const plazaMaterial = new THREE.MeshStandardMaterial({ map: plazaTexture, color: '#e8d6b6', roughness: 0.86 });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.45, 0.04, 44), plazaMaterial);
  plaza.position.y = 0.035;
  plaza.receiveShadow = true;
  plaza.name = 'FountainPlaza';
  group.add(plaza);

  const ringMaterials = [
    new THREE.MeshStandardMaterial({ color: '#c8ae82', roughness: 0.92, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: '#b09468', roughness: 0.92, side: THREE.DoubleSide }),
  ];
  for (const [radius, tube, y, materialIndex] of [
    [8.25, 0.13, 0.062, 0],
    [9.65, 0.12, 0.066, 1],
  ] as Array<[number, number, number, number]>) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(radius - tube, radius + tube, 44), ringMaterials[materialIndex]);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = y;
    ring.receiveShadow = true;
    group.add(ring);
  }

  const steppingStoneGeometry = new THREE.CylinderGeometry(0.42, 0.48, 0.04, 8);
  const steppingStoneMaterial = new THREE.MeshStandardMaterial({ color: '#d8c29a', roughness: 0.88 });
  addSteppingPath(group, steppingStoneGeometry, steppingStoneMaterial, new THREE.Vector2(-5.5, -9.7), new THREE.Vector2(-23.4, -24.1), 6);
  addSteppingPath(group, steppingStoneGeometry, steppingStoneMaterial, new THREE.Vector2(0, -10.0), new THREE.Vector2(0, -24.0), 5);
  addSteppingPath(group, steppingStoneGeometry, steppingStoneMaterial, new THREE.Vector2(5.5, -9.7), new THREE.Vector2(23.4, -24.1), 6);
  addSteppingPath(group, steppingStoneGeometry, steppingStoneMaterial, new THREE.Vector2(-9.8, -2.0), new THREE.Vector2(-32.5, -5.6), 6);
  addSteppingPath(group, steppingStoneGeometry, steppingStoneMaterial, new THREE.Vector2(-8.5, 6.5), new THREE.Vector2(-25.6, 15.9), 6);
  addSteppingPath(group, steppingStoneGeometry, steppingStoneMaterial, new THREE.Vector2(8.5, 6.5), new THREE.Vector2(27.3, 9.6), 6);
  addSteppingPath(group, steppingStoneGeometry, steppingStoneMaterial, new THREE.Vector2(-25.3, 16.0), new THREE.Vector2(-24.8, 16.15), 2);

  const fencePostGeometry = new THREE.CylinderGeometry(0.13, 0.17, 0.95, 6);
  const fenceRailGeometry = new THREE.BoxGeometry(2.7, 0.12, 0.12);
  const fenceMaterial = new THREE.MeshStandardMaterial({ color: '#a8754a', roughness: 0.88 });
  addFenceLine(group, fencePostGeometry, fenceRailGeometry, fenceMaterial, new THREE.Vector2(-58.3, -35.0), new THREE.Vector2(-58.3, 36.2), 18);
  addFenceLine(group, fencePostGeometry, fenceRailGeometry, fenceMaterial, new THREE.Vector2(58.3, -35.0), new THREE.Vector2(58.3, 36.2), 18);
  addFenceLine(group, fencePostGeometry, fenceRailGeometry, fenceMaterial, new THREE.Vector2(-56.9, -36.7), new THREE.Vector2(56.9, -36.7), 28);
  addFenceLine(group, fencePostGeometry, fenceRailGeometry, fenceMaterial, new THREE.Vector2(-56.9, 37.8), new THREE.Vector2(56.9, 37.8), 28);

  const planterGeometry = new THREE.BoxGeometry(1.35, 0.36, 0.7);
  const planterMaterial = new THREE.MeshStandardMaterial({ color: '#c68755', roughness: 0.88 });
  const planterFlowerGeometry = new THREE.SphereGeometry(0.16, 6, 5);
  const planterSpots: Array<[number, number]> = [
    [-57.0, -34.3],
    [57.0, -34.3],
    [-57.0, 35.4],
    [57.0, 35.4],
  ];
  for (const [x, z] of planterSpots) {
    const planter = new THREE.Mesh(planterGeometry, planterMaterial);
    planter.position.set(x, 0.18, z);
    planter.castShadow = true;
    group.add(planter);
    for (let i = 0; i < 3; i += 1) {
      const flower = new THREE.Mesh(planterFlowerGeometry, borderFlowerMaterials[i]);
      flower.position.set(x - 0.35 + i * 0.35, 0.44, z);
      group.add(flower);
    }
  }

  return { group, groundPlane };
}

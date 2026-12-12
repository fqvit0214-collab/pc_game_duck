import * as THREE from 'three';
import { type BuildingConfig } from '../../constants/catalog';
import { buildAtmosphere3D } from './world/atmosphere3d';
import { buildBuildings3D } from './world/buildings3d';
import { buildFoliageProps3D } from './world/foliageProps3d';
import { setupLighting3D } from './world/lighting3d';
import { buildPondFountain3D } from './world/pondFountain3d';
import { buildTerrain3D } from './world/terrain3d';

export interface BuildingSlot3D {
  config: BuildingConfig;
  centerX: number;
  centerZ: number;
  doorX2D: number;
  doorY2D: number;
  group: THREE.Group;
  hitbox: THREE.Mesh;
}

export interface TownWorld3D {
  groundPlane: THREE.Mesh;
  buildingHitboxes: THREE.Object3D[];
  cozyHomeHitbox: THREE.Mesh;
  buildings: BuildingSlot3D[];
  showClickRing: (x3d: number, z3d: number) => void;
  updateEnvironment: (elapsedSec: number, dt: number) => void;
  dispose: () => void;
}

function disposeObjectTree(root: THREE.Object3D): void {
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
      const texturedMaterial = material as THREE.MeshStandardMaterial & THREE.SpriteMaterial;
      if (texturedMaterial.map && !texturedMaterial.map.userData?.sharedCache) textures.add(texturedMaterial.map);
      if (
        texturedMaterial.emissiveMap &&
        texturedMaterial.emissiveMap !== texturedMaterial.map &&
        !texturedMaterial.emissiveMap.userData?.sharedCache
      ) {
        textures.add(texturedMaterial.emissiveMap);
      }
      if (texturedMaterial.alphaMap && !texturedMaterial.alphaMap.userData?.sharedCache) {
        textures.add(texturedMaterial.alphaMap);
      }
      if (texturedMaterial.normalMap && !texturedMaterial.normalMap.userData?.sharedCache) {
        textures.add(texturedMaterial.normalMap);
      }
    }
  });

  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

export function buildTownWorld3D(scene: THREE.Scene): TownWorld3D {
  const envGroup = new THREE.Group();
  envGroup.name = 'DuckTownEnvironment';
  scene.add(envGroup);

  setupLighting3D(scene, envGroup);
  const terrain = buildTerrain3D(envGroup);
  const buildings = buildBuildings3D(envGroup);
  const pondFountain = buildPondFountain3D(envGroup);
  const foliage = buildFoliageProps3D(envGroup);
  const atmosphere = buildAtmosphere3D(envGroup);

  let disposed = false;

  const showClickRing = (x3d: number, z3d: number): void => {
    if (!disposed) atmosphere.showClickRing(x3d, z3d);
  };

  const updateEnvironment = (elapsedSec: number, dt: number): void => {
    if (disposed) return;
    buildings.update(elapsedSec, dt);
    pondFountain.update(elapsedSec, dt);
    foliage.update(elapsedSec, dt);
    atmosphere.update(elapsedSec, dt);
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    buildings.dispose();
    disposeObjectTree(envGroup);
    scene.remove(envGroup);
  };

  return {
    groundPlane: terrain.groundPlane,
    buildingHitboxes: buildings.buildingHitboxes,
    cozyHomeHitbox: buildings.cozyHomeHitbox,
    buildings: buildings.buildings as BuildingSlot3D[],
    showClickRing,
    updateEnvironment,
    dispose,
  };
}

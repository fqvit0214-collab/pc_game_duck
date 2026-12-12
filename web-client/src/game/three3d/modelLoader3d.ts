import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import assetSpecsRaw from '../../data/asset_specs_3d.json';
import { AVATAR_SKIN_V2_MAP, DUCK_SKIN_V2_MAP } from '../../constants/catalogV2';
import type { V2AvatarSkin, V2DuckSkin } from '../../types/game';

interface AssetSpecs3D {
  ducks: Array<{ id: string; targetHeight: number; bodyColor: string; beakColor: string; accessoryColor: string }>;
  avatars: Array<{ id: string; targetHeight: number; skinColor: string; hairColor: string; shirtColor: string; outfitColor: string; hatColor: string }>;
  buildings: Array<{ id: string; targetHeight: number; wallColor: string; roofColor: string; accentColor: string }>;
}

const ASSET_SPECS = assetSpecsRaw as unknown as AssetSpecs3D;

export const ALL_GLB_IDS: string[] = [
  ...ASSET_SPECS.ducks.map((d) => d.id),
  ...ASSET_SPECS.avatars.map((a) => a.id),
  ...ASSET_SPECS.buildings.map((b) => b.id),
];

export const CLASSIC_DUCK_IDS = new Set(ASSET_SPECS.ducks.map((d) => d.id));
export const CLASSIC_AVATAR_IDS = new Set(ASSET_SPECS.avatars.map((a) => a.id));

const AVATAR_SHORT_TO_GLB: Record<string, string> = {
  avatar_01: 'avatar_01_overalls',
  avatar_02: 'avatar_02_strawhat',
  avatar_03: 'avatar_03_sunny',
  avatar_04: 'avatar_04_strawberry',
  avatar_05: 'avatar_05_beret',
  avatar_06: 'avatar_06_sailor',
};

export interface AvatarRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  auraRing: THREE.Mesh | null;
  propGroup: THREE.Group;
  avatarId: string;
  baseGlbId: string;
}

export interface DuckRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  tailPivot: THREE.Group;
  footLeftPivot: THREE.Group;
  footRightPivot: THREE.Group;
  auraRing: THREE.Mesh | null;
  haloRing: THREE.Mesh | null;
  duckId: string;
  baseGlbId: string;
}

function resolveBaseDuckGlbId(duckId: string): string {
  if (CLASSIC_DUCK_IDS.has(duckId)) return duckId;
  const v2 = DUCK_SKIN_V2_MAP[duckId];
  if (v2) {
    const hat = (v2.hat || '').toLowerCase();
    if (hat.includes('crown') || hat.includes('tiara') || hat.includes('king')) return 'duck_10_crown';
    if (hat.includes('sailor') || hat.includes('cap') || hat.includes('pilot')) return 'duck_05_sailor';
    if (hat.includes('flower') || hat.includes('sakura') || hat.includes('bow') || hat.includes('ribbon')) return 'duck_04_sakura';
    if (hat.includes('leaf') || hat.includes('sprout') || hat.includes('clover')) return 'duck_06_matcha';
    if (hat.includes('panda') || hat.includes('ear') || hat.includes('bunny')) return 'duck_07_panda';
    if (hat.includes('bee') || hat.includes('antenna')) return 'duck_08_bee';
    if (hat.includes('star') || hat.includes('moon') || hat.includes('halo')) return 'duck_09_starry';
    if (hat.includes('scarf')) return 'duck_01_snow';
    if (hat.includes('bowtie') || hat.includes('tie')) return 'duck_03_caramel';
    const idx = Math.max(0, (v2.index || 1) - 1) % ASSET_SPECS.ducks.length;
    return ASSET_SPECS.ducks[idx].id;
  }
  return 'duck_01_snow';
}

function resolveBaseAvatarGlbId(avatarId: string): string {
  if (CLASSIC_AVATAR_IDS.has(avatarId)) return avatarId;
  if (AVATAR_SHORT_TO_GLB[avatarId]) return AVATAR_SHORT_TO_GLB[avatarId];
  const v2 = AVATAR_SKIN_V2_MAP[avatarId];
  if (v2) {
    const hat = (v2.hat || '').toLowerCase();
    if (hat.includes('straw') || hat.includes('sun')) return 'avatar_02_strawhat';
    if (hat.includes('cap') || hat.includes('visor') || hat.includes('sport')) return 'avatar_03_sunny';
    if (hat.includes('bow') || hat.includes('ribbon') || hat.includes('flower')) return 'avatar_04_strawberry';
    if (hat.includes('beret') || hat.includes('crown')) return 'avatar_05_beret';
    if (hat.includes('sailor') || hat.includes('pirate') || hat.includes('captain')) return 'avatar_06_sailor';
    const idx = Math.max(0, (v2.index || 1) - 1) % ASSET_SPECS.avatars.length;
    return ASSET_SPECS.avatars[idx].id;
  }
  return 'avatar_01_overalls';
}

function lightenHex(hex: string, mix = 0.55): THREE.Color {
  const c = new THREE.Color(hex || '#ffffff');
  return c.lerp(new THREE.Color('#fffdf8'), mix);
}

function cloneSceneWithUniqueMaterials(source: THREE.Object3D): THREE.Group {
  const clone = source.clone(true) as THREE.Group;
  clone.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => m.clone());
      } else if (mesh.material) {
        mesh.material = mesh.material.clone();
      }
    }
  });
  return clone;
}

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const list: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      list.push(obj as THREE.Mesh);
    }
  });
  return list;
}

function mountMeshesInPivot(
  parent: THREE.Group,
  meshes: THREE.Mesh[],
  pivot: THREE.Vector3
): THREE.Group {
  const grp = new THREE.Group();
  grp.position.copy(pivot);
  for (const m of meshes) {
    m.position.sub(pivot);
    grp.add(m);
  }
  parent.add(grp);
  return grp;
}

function createAuraRing(colorHex: string, radius: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius * 0.72, radius, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.position.y = 0.035;
  return ring;
}

function applyV2DuckColors(root: THREE.Object3D, skin: V2DuckSkin): void {
  const bodyColor = new THREE.Color(skin.body || '#ffffff');
  const bellyColor = lightenHex(skin.body || '#ffffff', 0.58);
  const beakColor = new THREE.Color(skin.beak || '#ff9f43');
  const accColor = new THREE.Color(skin.accent || '#ffd93d');

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      const mat = rawMat as THREE.MeshStandardMaterial;
      if (!mat || !mat.color) continue;
      const mn = (mat.name || '').toLowerCase();
      if (mn.includes('duckbody')) {
        mat.color.copy(bodyColor);
      } else if (mn.includes('duckbelly')) {
        mat.color.copy(bellyColor);
      } else if (mn.includes('duckbeak')) {
        mat.color.copy(beakColor);
      } else if (mn.includes('duckacc') || mn.includes('goldcrown') || mn.includes('starglow')) {
        mat.color.copy(accColor);
        if (mat.emissive && (skin.rarity === 'SSR' || skin.rarity === 'UR')) {
          mat.emissive.copy(accColor).multiplyScalar(0.35);
        }
      }
    }
  });
}

function applyV2AvatarColors(root: THREE.Object3D, skin: V2AvatarSkin): void {
  const skinColor = new THREE.Color(skin.skin || '#ffe0c2');
  const hairColor = new THREE.Color(skin.hair || '#4a3222');
  const topColor = new THREE.Color(skin.top || '#ffffff');
  const bottomColor = new THREE.Color(skin.bottom || '#4b8df8');

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      const mat = rawMat as THREE.MeshStandardMaterial;
      if (!mat || !mat.color) continue;
      const mn = (mat.name || '').toLowerCase();
      if (mn === 'skin') {
        mat.color.copy(skinColor);
      } else if (mn === 'hair') {
        mat.color.copy(hairColor);
      } else if (mn === 'shirt') {
        mat.color.copy(topColor);
      } else if (mn === 'outfit') {
        mat.color.copy(bottomColor);
      } else if (mn === 'hat') {
        mat.color.copy(topColor).lerp(bottomColor, 0.35);
      }
    }
  });
}

function buildFallbackAvatarGroup(avatarId: string): THREE.Group {
  const g = new THREE.Group();
  const v2 = AVATAR_SKIN_V2_MAP[avatarId];
  const outfitColor = v2?.bottom || '#4b8df8';
  const shirtColor = v2?.top || '#ffffff';
  const skinColor = v2?.skin || '#ffe0c2';

  const makeBox = (name: string, geo: THREE.BufferGeometry, color: string, pos: [number, number, number]) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.78 }));
    m.name = name;
    m.position.set(pos[0], pos[1], pos[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  makeBox('LeftLeg', new THREE.CylinderGeometry(0.068, 0.068, 0.36, 10), outfitColor, [0.1, 0.22, 0]);
  makeBox('RightLeg', new THREE.CylinderGeometry(0.068, 0.068, 0.36, 10), outfitColor, [-0.1, 0.22, 0]);
  makeBox('Body', new THREE.CylinderGeometry(0.18, 0.21, 0.42, 12), outfitColor, [0, 0.56, 0]);
  makeBox('ShirtTop', new THREE.CylinderGeometry(0.185, 0.185, 0.18, 12), shirtColor, [0, 0.69, 0]);
  makeBox('LeftArm', new THREE.CylinderGeometry(0.056, 0.056, 0.32, 8), shirtColor, [0.24, 0.58, 0]);
  makeBox('RightArm', new THREE.CylinderGeometry(0.056, 0.056, 0.32, 8), shirtColor, [-0.24, 0.58, 0]);
  makeBox('Head', new THREE.SphereGeometry(0.25, 12, 10), skinColor, [0, 1.02, 0]);
  return g;
}

function buildFallbackDuckGroup(duckId: string): THREE.Group {
  const g = new THREE.Group();
  const v2 = DUCK_SKIN_V2_MAP[duckId];
  const bodyColor = v2?.body || '#ffffff';
  const beakColor = v2?.beak || '#ff9f43';

  const add = (name: string, geo: THREE.BufferGeometry, color: string, pos: [number, number, number]) => {
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.72 }));
    m.name = name;
    m.position.set(pos[0], pos[1], pos[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  };

  add('Body', new THREE.SphereGeometry(0.2, 12, 10), bodyColor, [0, 0.22, -0.04]);
  add('Head', new THREE.SphereGeometry(0.15, 12, 10), bodyColor, [0, 0.41, 0.1]);
  add('Beak', new THREE.SphereGeometry(0.06, 8, 6), beakColor, [0, 0.38, 0.24]);
  add('LeftWing', new THREE.SphereGeometry(0.08, 8, 6), bodyColor, [0.19, 0.23, -0.03]);
  add('RightWing', new THREE.SphereGeometry(0.08, 8, 6), bodyColor, [-0.19, 0.23, -0.03]);
  add('Tail', new THREE.ConeGeometry(0.05, 0.1, 8), bodyColor, [0, 0.27, -0.25]);
  add('FootLeft', new THREE.BoxGeometry(0.08, 0.04, 0.12), beakColor, [0.075, 0.025, 0.02]);
  add('FootRight', new THREE.BoxGeometry(0.08, 0.04, 0.12), beakColor, [-0.075, 0.025, 0.02]);
  return g;
}

function assembleAvatarRig(sourceGroup: THREE.Group, avatarId: string, baseGlbId: string): AvatarRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const meshes = collectMeshes(sourceGroup);
  const headMeshes: THREE.Mesh[] = [];
  const leftArmMeshes: THREE.Mesh[] = [];
  const rightArmMeshes: THREE.Mesh[] = [];
  const leftLegMeshes: THREE.Mesh[] = [];
  const rightLegMeshes: THREE.Mesh[] = [];
  const torsoMeshes: THREE.Mesh[] = [];

  for (const m of meshes) {
    const n = (m.name || '').toLowerCase();
    if (n.includes('leftarm') || n.includes('handleft')) {
      leftArmMeshes.push(m);
    } else if (n.includes('rightarm') || n.includes('handright')) {
      rightArmMeshes.push(m);
    } else if (n.includes('leftleg') || n.includes('shoeleft')) {
      leftLegMeshes.push(m);
    } else if (n.includes('rightleg') || n.includes('shoeright')) {
      rightLegMeshes.push(m);
    } else if (
      n.includes('head') ||
      n.includes('hair') ||
      n.includes('eye') ||
      n.includes('cheek') ||
      n.includes('hat') ||
      n.includes('cap') ||
      n.includes('bow') ||
      n.includes('beret') ||
      n.includes('sailor')
    ) {
      headMeshes.push(m);
    } else {
      torsoMeshes.push(m);
    }
  }

  for (const m of torsoMeshes) {
    bodyGroup.add(m);
  }

  const headPivot = mountMeshesInPivot(bodyGroup, headMeshes, new THREE.Vector3(0, 0.80, 0));
  const leftArmPivot = mountMeshesInPivot(bodyGroup, leftArmMeshes, new THREE.Vector3(0.22, 0.72, 0));
  const rightArmPivot = mountMeshesInPivot(bodyGroup, rightArmMeshes, new THREE.Vector3(-0.22, 0.72, 0));
  const leftLegPivot = mountMeshesInPivot(bodyGroup, leftLegMeshes, new THREE.Vector3(0.10, 0.39, 0));
  const rightLegPivot = mountMeshesInPivot(bodyGroup, rightLegMeshes, new THREE.Vector3(-0.10, 0.39, 0));

  // Optional hand-held choreography prop group (treat / gamepad)
  const propGroup = new THREE.Group();
  propGroup.visible = false;
  propGroup.position.set(0, 0.82, 0.34);
  bodyGroup.add(propGroup);

  const v2 = AVATAR_SKIN_V2_MAP[avatarId];
  let auraRing: THREE.Mesh | null = null;
  if (v2) {
    applyV2AvatarColors(bodyGroup, v2);
    if (v2.rarity === 'SSR' || v2.rarity === 'UR' || (v2.aura && v2.aura !== 'none')) {
      const auraColor = v2.rarity === 'UR' ? '#f43f5e' : v2.rarity === 'SSR' ? '#f59e0b' : '#a855f7';
      auraRing = createAuraRing(auraColor, 0.48);
      root.add(auraRing);
    }
  }

  return {
    root,
    bodyGroup,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    auraRing,
    propGroup,
    avatarId,
    baseGlbId,
  };
}

function assembleDuckRig(sourceGroup: THREE.Group, duckId: string, baseGlbId: string): DuckRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const meshes = collectMeshes(sourceGroup);
  const headMeshes: THREE.Mesh[] = [];
  const leftWingMeshes: THREE.Mesh[] = [];
  const rightWingMeshes: THREE.Mesh[] = [];
  const tailMeshes: THREE.Mesh[] = [];
  const footLeftMeshes: THREE.Mesh[] = [];
  const footRightMeshes: THREE.Mesh[] = [];
  const torsoMeshes: THREE.Mesh[] = [];

  for (const m of meshes) {
    const n = (m.name || '').toLowerCase();
    if (n.includes('leftwing')) {
      leftWingMeshes.push(m);
    } else if (n.includes('rightwing')) {
      rightWingMeshes.push(m);
    } else if (n.includes('tail') && !n.includes('scarf')) {
      tailMeshes.push(m);
    } else if (n.includes('footleft')) {
      footLeftMeshes.push(m);
    } else if (n.includes('footright')) {
      footRightMeshes.push(m);
    } else if (
      n.includes('head') ||
      n.includes('beak') ||
      n.includes('eye') ||
      n.includes('cheek') ||
      n.includes('blush') ||
      n.includes('petal') ||
      n.includes('flower') ||
      n.includes('sailor') ||
      n.includes('stem') ||
      n.includes('leaf') ||
      n.includes('ear') ||
      n.includes('patch') ||
      n.includes('ant') ||
      n.includes('startop') ||
      n.includes('crown')
    ) {
      headMeshes.push(m);
    } else {
      torsoMeshes.push(m);
    }
  }

  for (const m of torsoMeshes) {
    bodyGroup.add(m);
  }

  const headPivot = mountMeshesInPivot(bodyGroup, headMeshes, new THREE.Vector3(0, 0.34, 0.08));
  const leftWingPivot = mountMeshesInPivot(bodyGroup, leftWingMeshes, new THREE.Vector3(0.18, 0.24, -0.02));
  const rightWingPivot = mountMeshesInPivot(bodyGroup, rightWingMeshes, new THREE.Vector3(-0.18, 0.24, -0.02));
  const tailPivot = mountMeshesInPivot(bodyGroup, tailMeshes, new THREE.Vector3(0, 0.26, -0.20));
  const footLeftPivot = mountMeshesInPivot(bodyGroup, footLeftMeshes, new THREE.Vector3(0.075, 0.06, 0.01));
  const footRightPivot = mountMeshesInPivot(bodyGroup, footRightMeshes, new THREE.Vector3(-0.075, 0.06, 0.01));

  // Game choreography glowing halo above duck head (hidden unless playing 'game' emote)
  const haloGeo = new THREE.TorusGeometry(0.16, 0.022, 10, 24);
  haloGeo.rotateX(Math.PI / 2);
  const haloMat = new THREE.MeshStandardMaterial({
    color: '#ffe066',
    emissive: '#fbbf24',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.set(0, 0.62, 0.06);
  haloRing.visible = false;
  bodyGroup.add(haloRing);

  const v2 = DUCK_SKIN_V2_MAP[duckId];
  let auraRing: THREE.Mesh | null = null;
  if (v2) {
    applyV2DuckColors(bodyGroup, v2);
    if (v2.rarity === 'SSR' || v2.rarity === 'UR' || (v2.aura && v2.aura !== 'none')) {
      const auraColor = v2.rarity === 'UR' ? '#f43f5e' : v2.rarity === 'SSR' ? '#f59e0b' : '#38bdf8';
      auraRing = createAuraRing(auraColor, 0.34);
      root.add(auraRing);
    }
  }

  return {
    root,
    bodyGroup,
    headPivot,
    leftWingPivot,
    rightWingPivot,
    tailPivot,
    footLeftPivot,
    footRightPivot,
    auraRing,
    haloRing,
    duckId,
    baseGlbId,
  };
}

class ModelCache3D {
  private readonly loader = new GLTFLoader();
  private readonly scenes = new Map<string, THREE.Group>();
  private readonly inflight = new Map<string, Promise<THREE.Group | null>>();
  public readonly loadedIds = new Set<string>();
  public readonly failedIds = new Set<string>();

  async loadGlb(id: string): Promise<THREE.Group | null> {
    const cached = this.scenes.get(id);
    if (cached) return cached;
    const pending = this.inflight.get(id);
    if (pending) return pending;

    const url = `assets/models/${id}.glb`;
    const promise = new Promise<THREE.Group | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          const root = gltf.scene || gltf.scenes[0];
          if (root) {
            this.scenes.set(id, root);
            this.loadedIds.add(id);
            resolve(root);
          } else {
            this.failedIds.add(id);
            resolve(null);
          }
        },
        undefined,
        (err) => {
          console.warn(`[ModelCache3D] Failed to load ${url}:`, err);
          this.failedIds.add(id);
          resolve(null);
        }
      );
    });

    this.inflight.set(id, promise);
    return promise;
  }

  async preloadAll20(): Promise<number> {
    await Promise.all(ALL_GLB_IDS.map((id) => this.loadGlb(id)));
    return this.loadedIds.size;
  }

  createAvatarRigSync(avatarId: string): AvatarRig3D {
    const baseGlbId = resolveBaseAvatarGlbId(avatarId);
    const cached = this.scenes.get(baseGlbId);
    const src = cached ? cloneSceneWithUniqueMaterials(cached) : buildFallbackAvatarGroup(avatarId);
    return assembleAvatarRig(src, avatarId, baseGlbId);
  }

  async createAvatarRig(avatarId: string): Promise<AvatarRig3D> {
    const baseGlbId = resolveBaseAvatarGlbId(avatarId);
    const loaded = await this.loadGlb(baseGlbId);
    const src = loaded ? cloneSceneWithUniqueMaterials(loaded) : buildFallbackAvatarGroup(avatarId);
    return assembleAvatarRig(src, avatarId, baseGlbId);
  }

  createDuckRigSync(duckId: string): DuckRig3D {
    const baseGlbId = resolveBaseDuckGlbId(duckId);
    const cached = this.scenes.get(baseGlbId);
    const src = cached ? cloneSceneWithUniqueMaterials(cached) : buildFallbackDuckGroup(duckId);
    return assembleDuckRig(src, duckId, baseGlbId);
  }

  async createDuckRig(duckId: string): Promise<DuckRig3D> {
    const baseGlbId = resolveBaseDuckGlbId(duckId);
    const loaded = await this.loadGlb(baseGlbId);
    const src = loaded ? cloneSceneWithUniqueMaterials(loaded) : buildFallbackDuckGroup(duckId);
    return assembleDuckRig(src, duckId, baseGlbId);
  }

  async createBuildingInstance(buildingGlbId: string): Promise<THREE.Group | null> {
    const loaded = await this.loadGlb(buildingGlbId);
    if (!loaded) return null;
    return cloneSceneWithUniqueMaterials(loaded);
  }
}

export const modelCache3D = new ModelCache3D();

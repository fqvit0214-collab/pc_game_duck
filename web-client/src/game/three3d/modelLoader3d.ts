import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import assetSpecsRaw from '../../data/asset_specs_3d.json';
import { getAvatarMeta, getDuckMeta } from '../../constants/catalog';
import { AVATAR_SKIN_V2_MAP, DUCK_SKIN_V2_MAP } from '../../constants/catalogV2';
import { renderSkinPreviewToCanvas } from '../v2CanvasRenderer';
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

export type SkeletalAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'wave';

export class SkeletalAnimController3D {
  public readonly mixer: THREE.AnimationMixer;
  public readonly actions: Partial<Record<SkeletalAnimState, THREE.AnimationAction>> = {};
  public activeState: SkeletalAnimState | null = null;
  private activeAction: THREE.AnimationAction | null = null;

  constructor(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
    this.mixer = new THREE.AnimationMixer(root);

    const findClip = (patterns: RegExp[]): THREE.AnimationClip | undefined =>
      clips.find((c) => patterns.some((re) => re.test(c.name || '')));

    const idleClip = findClip([/idle/i, /stand/i, /breath/i]);
    const walkClip = findClip([/walk/i, /march/i, /waddle/i, /locomot/i]);
    const runClip = findClip([/run/i, /sprint/i, /jog/i]);
    const jumpClip = findClip([/jump/i, /hop/i, /cheer/i]);
    const waveClip = findClip([/wave/i, /dance/i, /greet/i, /happy/i]);

    const register = (state: SkeletalAnimState, clip?: THREE.AnimationClip) => {
      if (!clip) return;
      const action = this.mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      this.actions[state] = action;
    };

    register('idle', idleClip ?? clips[0]);
    register('walk', walkClip ?? runClip ?? clips[0]);
    register('run', runClip ?? walkClip ?? clips[0]);
    register('jump', jumpClip ?? waveClip ?? walkClip ?? clips[0]);
    register('wave', waveClip ?? jumpClip ?? idleClip ?? clips[0]);

    this.setState('idle', 0);
  }

  setState(next: SkeletalAnimState, fadeSec = 0.18, timeScale = 1.0): void {
    const nextAction = this.actions[next] ?? this.actions.idle;
    if (!nextAction) return;
    nextAction.timeScale = timeScale;

    if (this.activeAction === nextAction) {
      this.activeState = next;
      return;
    }

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (this.activeAction && fadeSec > 0) {
      this.activeAction.crossFadeTo(nextAction, fadeSec, false);
    } else if (this.activeAction) {
      this.activeAction.stop();
    }

    this.activeAction = nextAction;
    this.activeState = next;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
  }
}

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
  isStandee: boolean;
  standeeMesh?: THREE.Mesh;
  standeeBaseWidth?: number;
  facingSign: number;
  animController: SkeletalAnimController3D | null;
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
  isStandee: boolean;
  standeeMesh?: THREE.Mesh;
  standeeBaseWidth?: number;
  facingSign: number;
  animController: SkeletalAnimController3D | null;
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

function getTargetHeightForGlb(id: string): number {
  const d = ASSET_SPECS.ducks.find((x) => x.id === id);
  if (d) return d.targetHeight;
  const a = ASSET_SPECS.avatars.find((x) => x.id === id);
  if (a) return a.targetHeight;
  const b = ASSET_SPECS.buildings.find((x) => x.id === id);
  if (b) return b.targetHeight;
  return 1.35;
}

/**
 * Detects whether a loaded GLB is a real textured 3D asset (e.g. from Tripo3D / Mixamo)
 * rather than the legacy untextured primitive placeholder GLB.
 */
function hasTexturedMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if (found) return;
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      const std = rawMat as THREE.MeshStandardMaterial;
      if (std && std.map) {
        found = true;
        return;
      }
    }
  });
  return found;
}

function hasSkinnedMesh(root: THREE.Object3D): boolean {
  let found = false;
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      found = true;
    }
  });
  return found;
}

function normalizeLoadedGlb(root: THREE.Object3D, targetHeight: number): void {
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  if (size.y > 0.001 && Math.abs(size.y - targetHeight) / targetHeight > 0.08) {
    root.scale.multiplyScalar(targetHeight / size.y);
  }
  root.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(root);
  const center = scaledBox.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= scaledBox.min.y;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // prevents SkinnedMesh disappearing when bones animate
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const rawMat of mats) {
      const std = rawMat as THREE.MeshStandardMaterial;
      if (std && std.isMeshStandardMaterial) {
        std.metalness = Math.min(std.metalness ?? 0, 0.08);
        std.roughness = Math.max(std.roughness ?? 0.72, 0.65);
        std.envMapIntensity = 1.15;
        std.needsUpdate = true;
      }
    }
  });
}

function cloneSceneWithUniqueMaterials(source: THREE.Object3D): THREE.Group {
  const clone = SkeletonUtils.clone(source) as THREE.Group;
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

let cachedGroundShadowTex: THREE.CanvasTexture | null = null;
function getGroundShadowTexture(): THREE.CanvasTexture {
  if (cachedGroundShadowTex) return cachedGroundShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(38, 30, 22, 0.34)');
    grad.addColorStop(0.55, 'rgba(38, 30, 22, 0.16)');
    grad.addColorStop(1, 'rgba(38, 30, 22, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { sharedCache: true };
  tex.needsUpdate = true;
  cachedGroundShadowTex = tex;
  return tex;
}

function createGroundContactShadow(radiusX: number, radiusZ: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radiusX * 2, radiusZ * 2);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getGroundShadowTexture(),
    transparent: true,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(geo, mat);
  disc.position.y = 0.024;
  disc.renderOrder = 1;
  return disc;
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
      if (!mat || !mat.color || mat.map) continue;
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
      if (!mat || !mat.color || mat.map) continue;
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

const standeeTexLoader = new THREE.TextureLoader();
const standeeTexCache = new Map<string, THREE.Texture>();

function getStandeeTexture(
  pool: 'avatar' | 'duck',
  skinId: string,
  onAspectReady?: (aspect: number) => void
): THREE.Texture {
  const cacheKey = `${pool}:${skinId}`;
  const cached = standeeTexCache.get(cacheKey);
  if (cached) {
    const img = cached.image as { width?: number; height?: number } | undefined;
    if (img && img.width && img.height && onAspectReady) {
      onAspectReady(img.width / img.height);
    }
    return cached;
  }

  const v2Skin = pool === 'duck' ? DUCK_SKIN_V2_MAP[skinId] : AVATAR_SKIN_V2_MAP[skinId];
  const isClassic =
    pool === 'duck'
      ? CLASSIC_DUCK_IDS.has(skinId)
      : CLASSIC_AVATAR_IDS.has(skinId) || Boolean(AVATAR_SHORT_TO_GLB[skinId]);

  if (v2Skin && !isClassic) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    renderSkinPreviewToCanvas(canvas, pool, v2Skin, { expr: 'happy', act: 'idle' });
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.userData = { sharedCache: true };
    tex.needsUpdate = true;
    standeeTexCache.set(cacheKey, tex);
    if (onAspectReady) onAspectReady(1.0);
    return tex;
  }

  const meta = pool === 'duck' ? getDuckMeta(skinId) : getAvatarMeta(skinId);
  const tex = standeeTexLoader.load(meta.asset, (loaded) => {
    const img = loaded.image as { width?: number; height?: number } | undefined;
    if (img && img.width && img.height && onAspectReady) {
      onAspectReady(img.width / img.height);
    }
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.userData = { sharedCache: true };
  standeeTexCache.set(cacheKey, tex);
  return tex;
}

function buildStandeeAvatarRig(avatarId: string, baseGlbId: string): AvatarRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const targetHeight = 1.56;
  const defaultAspect = 0.62;
  const geo = new THREE.PlaneGeometry(1, 1);

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.94,
    metalness: 0.0,
    alphaTest: 0.35,
    transparent: false,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.42,
  });

  const standeeMesh = new THREE.Mesh(geo, mat);
  standeeMesh.castShadow = true;
  standeeMesh.receiveShadow = false;
  standeeMesh.position.set(0, targetHeight * 0.5 + 0.015, 0);
  const initialWidth = targetHeight * defaultAspect;
  standeeMesh.scale.set(initialWidth, targetHeight, 1);
  bodyGroup.add(standeeMesh);

  const rig: AvatarRig3D = {
    root,
    bodyGroup,
    headPivot: new THREE.Group(),
    leftArmPivot: new THREE.Group(),
    rightArmPivot: new THREE.Group(),
    leftLegPivot: new THREE.Group(),
    rightLegPivot: new THREE.Group(),
    auraRing: null,
    propGroup: new THREE.Group(),
    avatarId,
    baseGlbId,
    isStandee: true,
    standeeMesh,
    standeeBaseWidth: initialWidth,
    facingSign: 1,
    animController: null,
  };

  bodyGroup.add(rig.headPivot, rig.leftArmPivot, rig.rightArmPivot, rig.leftLegPivot, rig.rightLegPivot);
  rig.propGroup.visible = false;
  rig.propGroup.position.set(0, 0.9, 0.25);
  bodyGroup.add(rig.propGroup);

  const tex = getStandeeTexture('avatar', avatarId, (aspect) => {
    const w = targetHeight * aspect;
    rig.standeeBaseWidth = w;
    standeeMesh.scale.set(w * rig.facingSign, targetHeight, 1);
  });
  mat.map = tex;
  mat.emissiveMap = tex;
  mat.needsUpdate = true;

  root.add(createGroundContactShadow(0.42, 0.26));

  const v2 = AVATAR_SKIN_V2_MAP[avatarId];
  if (v2 && !CLASSIC_AVATAR_IDS.has(avatarId) && !AVATAR_SHORT_TO_GLB[avatarId]) {
    if (v2.rarity === 'SSR' || v2.rarity === 'UR' || (v2.aura && v2.aura !== 'none')) {
      const auraColor = v2.rarity === 'UR' ? '#f43f5e' : v2.rarity === 'SSR' ? '#f59e0b' : '#a855f7';
      rig.auraRing = createAuraRing(auraColor, 0.52);
      root.add(rig.auraRing);
    }
  }

  return rig;
}

function buildStandeeDuckRig(duckId: string, baseGlbId: string): DuckRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const targetHeight = 0.72;
  const defaultAspect = 0.75;
  const geo = new THREE.PlaneGeometry(1, 1);

  const mat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.94,
    metalness: 0.0,
    alphaTest: 0.35,
    transparent: false,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#ffffff'),
    emissiveIntensity: 0.42,
  });

  const standeeMesh = new THREE.Mesh(geo, mat);
  standeeMesh.castShadow = true;
  standeeMesh.receiveShadow = false;
  standeeMesh.position.set(0, targetHeight * 0.5 + 0.012, 0);
  const initialWidth = targetHeight * defaultAspect;
  standeeMesh.scale.set(initialWidth, targetHeight, 1);
  bodyGroup.add(standeeMesh);

  const haloGeo = new THREE.TorusGeometry(0.18, 0.022, 10, 24);
  haloGeo.rotateX(Math.PI / 2);
  const haloMat = new THREE.MeshStandardMaterial({
    color: '#ffe066',
    emissive: '#fbbf24',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.position.set(0, targetHeight + 0.14, 0);
  haloRing.visible = false;
  bodyGroup.add(haloRing);

  const rig: DuckRig3D = {
    root,
    bodyGroup,
    headPivot: new THREE.Group(),
    leftWingPivot: new THREE.Group(),
    rightWingPivot: new THREE.Group(),
    tailPivot: new THREE.Group(),
    footLeftPivot: new THREE.Group(),
    footRightPivot: new THREE.Group(),
    auraRing: null,
    haloRing,
    duckId,
    baseGlbId,
    isStandee: true,
    standeeMesh,
    standeeBaseWidth: initialWidth,
    facingSign: 1,
    animController: null,
  };

  bodyGroup.add(
    rig.headPivot,
    rig.leftWingPivot,
    rig.rightWingPivot,
    rig.tailPivot,
    rig.footLeftPivot,
    rig.footRightPivot
  );

  const tex = getStandeeTexture('duck', duckId, (aspect) => {
    const w = targetHeight * aspect;
    rig.standeeBaseWidth = w;
    standeeMesh.scale.set(w * rig.facingSign, targetHeight, 1);
  });
  mat.map = tex;
  mat.emissiveMap = tex;
  mat.needsUpdate = true;

  root.add(createGroundContactShadow(0.28, 0.18));

  const v2 = DUCK_SKIN_V2_MAP[duckId];
  if (v2 && !CLASSIC_DUCK_IDS.has(duckId)) {
    if (v2.rarity === 'SSR' || v2.rarity === 'UR' || (v2.aura && v2.aura !== 'none')) {
      const auraColor = v2.rarity === 'UR' ? '#f43f5e' : v2.rarity === 'SSR' ? '#f59e0b' : '#38bdf8';
      rig.auraRing = createAuraRing(auraColor, 0.36);
      root.add(rig.auraRing);
    }
  }

  return rig;
}

function assembleAvatarRig(
  sourceGroup: THREE.Group,
  avatarId: string,
  baseGlbId: string,
  clips: THREE.AnimationClip[] = []
): AvatarRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const preserveSkeleton = hasSkinnedMesh(sourceGroup) || clips.length > 0;
  let headPivot: THREE.Group;
  let leftArmPivot: THREE.Group;
  let rightArmPivot: THREE.Group;
  let leftLegPivot: THREE.Group;
  let rightLegPivot: THREE.Group;
  let animController: SkeletalAnimController3D | null = null;

  if (preserveSkeleton) {
    // Keep SkinnedMesh + Bone hierarchy intact for real 3D skeletal animation!
    bodyGroup.add(sourceGroup);
    headPivot = new THREE.Group();
    leftArmPivot = new THREE.Group();
    rightArmPivot = new THREE.Group();
    leftLegPivot = new THREE.Group();
    rightLegPivot = new THREE.Group();
    bodyGroup.add(headPivot, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot);
    if (clips.length > 0) {
      animController = new SkeletalAnimController3D(sourceGroup, clips);
    }
  } else {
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

    headPivot = mountMeshesInPivot(bodyGroup, headMeshes, new THREE.Vector3(0, 0.80, 0));
    leftArmPivot = mountMeshesInPivot(bodyGroup, leftArmMeshes, new THREE.Vector3(0.22, 0.72, 0));
    rightArmPivot = mountMeshesInPivot(bodyGroup, rightArmMeshes, new THREE.Vector3(-0.22, 0.72, 0));
    leftLegPivot = mountMeshesInPivot(bodyGroup, leftLegMeshes, new THREE.Vector3(0.10, 0.39, 0));
    rightLegPivot = mountMeshesInPivot(bodyGroup, rightLegMeshes, new THREE.Vector3(-0.10, 0.39, 0));
  }

  const propGroup = new THREE.Group();
  propGroup.visible = false;
  propGroup.position.set(0, 0.82, 0.34);
  bodyGroup.add(propGroup);

  const v2 = AVATAR_SKIN_V2_MAP[avatarId];
  let auraRing: THREE.Mesh | null = null;
  if (v2 && !CLASSIC_AVATAR_IDS.has(avatarId) && !AVATAR_SHORT_TO_GLB[avatarId]) {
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
    isStandee: false,
    facingSign: 1,
    animController,
  };
}

function assembleDuckRig(
  sourceGroup: THREE.Group,
  duckId: string,
  baseGlbId: string,
  clips: THREE.AnimationClip[] = []
): DuckRig3D {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const preserveSkeleton = hasSkinnedMesh(sourceGroup) || clips.length > 0;
  let headPivot: THREE.Group;
  let leftWingPivot: THREE.Group;
  let rightWingPivot: THREE.Group;
  let tailPivot: THREE.Group;
  let footLeftPivot: THREE.Group;
  let footRightPivot: THREE.Group;
  let animController: SkeletalAnimController3D | null = null;

  if (preserveSkeleton) {
    bodyGroup.add(sourceGroup);
    headPivot = new THREE.Group();
    leftWingPivot = new THREE.Group();
    rightWingPivot = new THREE.Group();
    tailPivot = new THREE.Group();
    footLeftPivot = new THREE.Group();
    footRightPivot = new THREE.Group();
    bodyGroup.add(headPivot, leftWingPivot, rightWingPivot, tailPivot, footLeftPivot, footRightPivot);
    if (clips.length > 0) {
      animController = new SkeletalAnimController3D(sourceGroup, clips);
    }
  } else {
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

    headPivot = mountMeshesInPivot(bodyGroup, headMeshes, new THREE.Vector3(0, 0.34, 0.08));
    leftWingPivot = mountMeshesInPivot(bodyGroup, leftWingMeshes, new THREE.Vector3(0.18, 0.24, -0.02));
    rightWingPivot = mountMeshesInPivot(bodyGroup, rightWingMeshes, new THREE.Vector3(-0.18, 0.24, -0.02));
    tailPivot = mountMeshesInPivot(bodyGroup, tailMeshes, new THREE.Vector3(0, 0.26, -0.20));
    footLeftPivot = mountMeshesInPivot(bodyGroup, footLeftMeshes, new THREE.Vector3(0.075, 0.06, 0.01));
    footRightPivot = mountMeshesInPivot(bodyGroup, footRightMeshes, new THREE.Vector3(-0.075, 0.06, 0.01));
  }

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
  if (v2 && !CLASSIC_DUCK_IDS.has(duckId)) {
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
    isStandee: false,
    facingSign: 1,
    animController,
  };
}

class ModelCache3D {
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private readonly scenes = new Map<string, THREE.Group>();
  private readonly animations = new Map<string, THREE.AnimationClip[]>();
  private readonly texturedIds = new Set<string>();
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
            normalizeLoadedGlb(root, getTargetHeightForGlb(id));
            this.scenes.set(id, root);
            this.animations.set(id, gltf.animations || []);
            this.loadedIds.add(id);
            if (hasTexturedMesh(root) || hasSkinnedMesh(root) || (gltf.animations && gltf.animations.length > 0)) {
              this.texturedIds.add(id);
            }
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
    if (cached && this.texturedIds.has(baseGlbId)) {
      const clips = this.animations.get(baseGlbId) || [];
      return assembleAvatarRig(cloneSceneWithUniqueMaterials(cached), avatarId, baseGlbId, clips);
    }
    return buildStandeeAvatarRig(avatarId, baseGlbId);
  }

  async createAvatarRig(avatarId: string): Promise<AvatarRig3D> {
    const baseGlbId = resolveBaseAvatarGlbId(avatarId);
    const loaded = await this.loadGlb(baseGlbId);
    if (loaded && this.texturedIds.has(baseGlbId)) {
      const clips = this.animations.get(baseGlbId) || [];
      return assembleAvatarRig(cloneSceneWithUniqueMaterials(loaded), avatarId, baseGlbId, clips);
    }
    return buildStandeeAvatarRig(avatarId, baseGlbId);
  }

  createDuckRigSync(duckId: string): DuckRig3D {
    const baseGlbId = resolveBaseDuckGlbId(duckId);
    const cached = this.scenes.get(baseGlbId);
    if (cached && this.texturedIds.has(baseGlbId)) {
      const clips = this.animations.get(baseGlbId) || [];
      return assembleDuckRig(cloneSceneWithUniqueMaterials(cached), duckId, baseGlbId, clips);
    }
    return buildStandeeDuckRig(duckId, baseGlbId);
  }

  async createDuckRig(duckId: string): Promise<DuckRig3D> {
    const baseGlbId = resolveBaseDuckGlbId(duckId);
    const loaded = await this.loadGlb(baseGlbId);
    if (loaded && this.texturedIds.has(baseGlbId)) {
      const clips = this.animations.get(baseGlbId) || [];
      return assembleDuckRig(cloneSceneWithUniqueMaterials(loaded), duckId, baseGlbId, clips);
    }
    return buildStandeeDuckRig(duckId, baseGlbId);
  }

  async createBuildingInstance(buildingGlbId: string): Promise<THREE.Group | null> {
    const loaded = await this.loadGlb(buildingGlbId);
    if (!loaded) return null;
    return cloneSceneWithUniqueMaterials(loaded);
  }
}

export const modelCache3D = new ModelCache3D();

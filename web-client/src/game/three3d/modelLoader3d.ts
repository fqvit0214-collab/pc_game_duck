import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import assetSpecsRaw from '../../data/asset_specs_3d.json';
import { AVATAR_SKIN_V2_MAP, DUCK_SKIN_V2_MAP } from '../../constants/catalogV2';
import type { V2AvatarSkin, V2DuckSkin } from '../../types/game';
import { buildAvatarProceduralRig } from './actors/avatarProcedural3d';
import { buildDuckProceduralRig } from './actors/duckProcedural3d';

interface AssetSpecs3D {
  ducks: Array<{ id: string; targetHeight: number; bodyColor: string; beakColor: string; accessoryColor: string }>;
  avatars: Array<{ id: string; targetHeight: number; skinColor: string; hairColor: string; shirtColor: string; outfitColor: string; hatColor: string }>;
  buildings: Array<{ id: string; targetHeight: number; wallColor: string; roofColor: string; accentColor: string }>;
}

const ASSET_SPECS = assetSpecsRaw as unknown as AssetSpecs3D;

export const ALL_GLB_IDS: string[] = [
  ...ASSET_SPECS.ducks.map((duck) => duck.id),
  ...ASSET_SPECS.avatars.map((avatar) => avatar.id),
  ...ASSET_SPECS.buildings.map((building) => building.id),
];

export const CLASSIC_DUCK_IDS = new Set(ASSET_SPECS.ducks.map((duck) => duck.id));
export const CLASSIC_AVATAR_IDS = new Set(ASSET_SPECS.avatars.map((avatar) => avatar.id));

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
      clips.find((clip) => patterns.some((pattern) => pattern.test(clip.name || '')));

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

  setState(next: SkeletalAnimState, fadeSec = 0.18, timeScale = 1): void {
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
    if (this.activeAction && fadeSec > 0) this.activeAction.crossFadeTo(nextAction, fadeSec, false);
    else if (this.activeAction) this.activeAction.stop();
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
  waist?: THREE.Group;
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
  blinkTargets?: THREE.Object3D[];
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
  blinkTargets?: THREE.Object3D[];
}

function resolveBaseDuckGlbId(duckId: string): string {
  if (CLASSIC_DUCK_IDS.has(duckId)) return duckId;
  const skin = DUCK_SKIN_V2_MAP[duckId];
  if (skin) {
    const hat = (skin.hat || '').toLowerCase();
    if (hat.includes('crown') || hat.includes('tiara') || hat.includes('king')) return 'duck_10_crown';
    if (hat.includes('sailor') || hat.includes('cap') || hat.includes('pilot')) return 'duck_05_sailor';
    if (hat.includes('flower') || hat.includes('sakura') || hat.includes('bow') || hat.includes('ribbon')) return 'duck_04_sakura';
    if (hat.includes('leaf') || hat.includes('sprout') || hat.includes('clover')) return 'duck_06_matcha';
    if (hat.includes('panda') || hat.includes('ear') || hat.includes('bunny')) return 'duck_07_panda';
    if (hat.includes('bee') || hat.includes('antenna')) return 'duck_08_bee';
    if (hat.includes('star') || hat.includes('moon') || hat.includes('halo')) return 'duck_09_starry';
    if (hat.includes('scarf')) return 'duck_01_snow';
    if (hat.includes('bowtie') || hat.includes('tie')) return 'duck_03_caramel';
    const index = Math.max(0, (skin.index || 1) - 1) % ASSET_SPECS.ducks.length;
    return ASSET_SPECS.ducks[index].id;
  }
  return 'duck_01_snow';
}

function resolveBaseAvatarGlbId(avatarId: string): string {
  if (CLASSIC_AVATAR_IDS.has(avatarId)) return avatarId;
  if (AVATAR_SHORT_TO_GLB[avatarId]) return AVATAR_SHORT_TO_GLB[avatarId];
  const skin = AVATAR_SKIN_V2_MAP[avatarId];
  if (skin) {
    const hat = (skin.hat || '').toLowerCase();
    if (hat.includes('straw') || hat.includes('sun')) return 'avatar_02_strawhat';
    if (hat.includes('cap') || hat.includes('visor') || hat.includes('sport')) return 'avatar_03_sunny';
    if (hat.includes('bow') || hat.includes('ribbon') || hat.includes('flower')) return 'avatar_04_strawberry';
    if (hat.includes('beret') || hat.includes('crown')) return 'avatar_05_beret';
    if (hat.includes('sailor') || hat.includes('pirate') || hat.includes('captain')) return 'avatar_06_sailor';
    const index = Math.max(0, (skin.index || 1) - 1) % ASSET_SPECS.avatars.length;
    return ASSET_SPECS.avatars[index].id;
  }
  return 'avatar_01_overalls';
}

function getTargetHeightForGlb(id: string): number {
  const duck = ASSET_SPECS.ducks.find((entry) => entry.id === id);
  if (duck) return duck.targetHeight;
  const avatar = ASSET_SPECS.avatars.find((entry) => entry.id === id);
  if (avatar) return avatar.targetHeight;
  const building = ASSET_SPECS.buildings.find((entry) => entry.id === id);
  if (building) return building.targetHeight;
  return 1.35;
}

function normalizeLoadedGlb(root: THREE.Object3D, targetHeight: number): void {
  const bounds = new THREE.Box3().setFromObject(root);
  const size = bounds.getSize(new THREE.Vector3());
  if (size.y > 0.001 && Math.abs(size.y - targetHeight) / targetHeight > 0.08) {
    root.scale.multiplyScalar(targetHeight / size.y);
  }
  root.updateMatrixWorld(true);
  const normalizedBounds = new THREE.Box3().setFromObject(root);
  const center = normalizedBounds.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= normalizedBounds.min.y;

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      const standardMaterial = material as THREE.MeshStandardMaterial;
      if (!standardMaterial.isMeshStandardMaterial) continue;
      standardMaterial.metalness = Math.min(standardMaterial.metalness ?? 0, 0.08);
      standardMaterial.roughness = Math.max(standardMaterial.roughness ?? 0.72, 0.65);
      standardMaterial.envMapIntensity = 1.15;
      standardMaterial.needsUpdate = true;
    }
  });
}

function cloneSceneWithUniqueMaterials(source: THREE.Object3D): THREE.Group {
  const clone = SkeletonUtils.clone(source) as THREE.Group;
  clone.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map((material) => material.clone());
    else if (mesh.material) mesh.material = mesh.material.clone();
  });
  return clone;
}

class ModelCache3D {
  private readonly loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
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
          if (!root) {
            this.failedIds.add(id);
            resolve(null);
            return;
          }
          normalizeLoadedGlb(root, getTargetHeightForGlb(id));
          this.scenes.set(id, root);
          this.loadedIds.add(id);
          resolve(root);
        },
        undefined,
        (error) => {
          console.warn(`[ModelCache3D] Failed to load ${url}:`, error);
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
    return buildAvatarProceduralRig(avatarId, baseGlbId);
  }

  async createAvatarRig(avatarId: string): Promise<AvatarRig3D> {
    const baseGlbId = resolveBaseAvatarGlbId(avatarId);
    await this.loadGlb(baseGlbId);
    return buildAvatarProceduralRig(avatarId, baseGlbId);
  }

  createDuckRigSync(duckId: string): DuckRig3D {
    const baseGlbId = resolveBaseDuckGlbId(duckId);
    return buildDuckProceduralRig(duckId, baseGlbId);
  }

  async createDuckRig(duckId: string): Promise<DuckRig3D> {
    const baseGlbId = resolveBaseDuckGlbId(duckId);
    await this.loadGlb(baseGlbId);
    return buildDuckProceduralRig(duckId, baseGlbId);
  }

  async createBuildingInstance(buildingGlbId: string): Promise<THREE.Group | null> {
    const loaded = await this.loadGlb(buildingGlbId);
    if (!loaded) return null;
    return cloneSceneWithUniqueMaterials(loaded);
  }
}

export const modelCache3D = new ModelCache3D();

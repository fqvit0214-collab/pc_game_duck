import * as THREE from 'three';
import { resolveDuckVisualSkin } from '../../../constants/catalogV2';
import type { V2DuckSkin } from '../../../types/game';

export interface ProceduralDuckRig3D {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headPivot: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  tailPivot: THREE.Group;
  footLeftPivot: THREE.Group;
  footRightPivot: THREE.Group;
  auraRing: THREE.Mesh | null;
  haloRing: THREE.Mesh;
  duckId: string;
  baseGlbId: string;
  isStandee: false;
  facingSign: number;
  animController: null;
  blinkTargets: THREE.Object3D[];
}

const CLASSIC_DUCK_STYLES: Record<string, Partial<Pick<V2DuckSkin, 'body' | 'accent' | 'beak' | 'hat' | 'pattern'>>> = {
  duck_01_snow: { body: '#FFFFFF', accent: '#FFD93D', beak: '#FF9F43', hat: 'scarf', pattern: 'solid' },
  duck_02_butter: { body: '#FFE999', accent: '#FF9AA2', beak: '#FF9234', hat: 'crest', pattern: 'solid' },
  duck_03_caramel: { body: '#D6A276', accent: '#E74C3C', beak: '#E67E22', hat: 'bowtie', pattern: 'solid' },
  duck_04_sakura: { body: '#FFC2D4', accent: '#FF6B9E', beak: '#FF9F68', hat: 'sakura', pattern: 'floral' },
  duck_05_sailor: { body: '#F7FBFF', accent: '#2D7FF9', beak: '#FF9F43', hat: 'sailor', pattern: 'solid' },
  duck_06_matcha: { body: '#B8E6B8', accent: '#2ECC71', beak: '#FFA94D', hat: 'sprout', pattern: 'solid' },
  duck_07_panda: { body: '#FFFFFF', accent: '#2C2C2C', beak: '#FF9F43', hat: 'panda', pattern: 'panda' },
  duck_08_bee: { body: '#FFD43B', accent: '#3B2F2F', beak: '#FF922B', hat: 'bee', pattern: 'stripes' },
  duck_09_starry: { body: '#9B7EDE', accent: '#FFF066', beak: '#FFB347', hat: 'star', pattern: 'sparkle' },
  duck_10_crown: { body: '#FFFDF5', accent: '#F7B731', beak: '#FF9F43', hat: 'crown', pattern: 'gold_trim' },
};

const SHADOW_TEXTURE_CACHE: { texture: THREE.CanvasTexture | null } = { texture: null };

function getGroundShadowTexture(): THREE.CanvasTexture {
  if (SHADOW_TEXTURE_CACHE.texture) return SHADOW_TEXTURE_CACHE.texture;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(64, 64, 4, 64, 64, 60);
    gradient.addColorStop(0, 'rgba(44, 35, 25, 0.32)');
    gradient.addColorStop(0.58, 'rgba(44, 35, 25, 0.14)');
    gradient.addColorStop(1, 'rgba(44, 35, 25, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.userData = { sharedCache: true };
  texture.needsUpdate = true;
  SHADOW_TEXTURE_CACHE.texture = texture;
  return texture;
}

function createMaterial(color: THREE.ColorRepresentation, roughness = 0.72, metalness = 0): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function addActorMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  position?: THREE.Vector3 | [number, number, number],
  scale?: THREE.Vector3 | [number, number, number],
  rotation?: THREE.Euler | [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (position) {
    if (position instanceof THREE.Vector3) mesh.position.copy(position);
    else mesh.position.set(position[0], position[1], position[2]);
  }
  if (scale) {
    if (scale instanceof THREE.Vector3) mesh.scale.copy(scale);
    else mesh.scale.set(scale[0], scale[1], scale[2]);
  }
  if (rotation) {
    if (rotation instanceof THREE.Euler) mesh.rotation.copy(rotation);
    else mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
  }
  parent.add(mesh);
  return mesh;
}

function addSphere(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  scale: [number, number, number],
  segments = 9,
  roughness = 0.72
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.SphereGeometry(1, segments, Math.max(5, Math.floor(segments * 0.72))),
    createMaterial(color, roughness),
    position,
    scale
  );
}

function addCapsule(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  radius: number,
  length: number,
  scale: [number, number, number] = [1, 1, 1],
  roughness = 0.72
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.CapsuleGeometry(radius, length, 3, 7),
    createMaterial(color, roughness),
    position,
    scale
  );
}

function addBox(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  size: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  roughness = 0.72
): THREE.Mesh {
  return addActorMesh(parent, new THREE.BoxGeometry(size[0], size[1], size[2]), createMaterial(color, roughness), position, undefined, rotation);
}

function addCylinder(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 9,
  roughness = 0.72
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    createMaterial(color, roughness),
    position
  );
}

function addTorus(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  majorRadius: number,
  tubeRadius: number,
  rotation: [number, number, number] = [0, 0, 0],
  roughness = 0.72
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.TorusGeometry(majorRadius, tubeRadius, 5, 14),
    createMaterial(color, roughness),
    position,
    undefined,
    rotation
  );
}

function addStar(parent: THREE.Object3D, color: THREE.ColorRepresentation, position: [number, number, number], scale: number): THREE.Mesh {
  const shape = new THREE.Shape();
  for (let index = 0; index < 10; index += 1) {
    const radius = index % 2 === 0 ? scale : scale * 0.42;
    const angle = Math.PI / 2 + (index * Math.PI) / 5;
    const pointX = Math.cos(angle) * radius;
    const pointY = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(pointX, pointY);
    else shape.lineTo(pointX, pointY);
  }
  shape.closePath();
  return addActorMesh(parent, new THREE.ExtrudeGeometry(shape, { depth: scale * 0.22, bevelEnabled: false }), createMaterial(color, 0.5, 0.04), position);
}

function addGroundShadow(root: THREE.Group): void {
  const geometry = new THREE.PlaneGeometry(0.56, 0.36);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: getGroundShadowTexture(), transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.position.y = 0.024;
  shadow.renderOrder = 1;
  root.add(shadow);
}

function createAuraRing(color: string, radius: number): THREE.Mesh {
  const geometry = new THREE.RingGeometry(radius * 0.72, radius, 22);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geometry, material);
  ring.position.y = 0.035;
  ring.castShadow = false;
  ring.receiveShadow = false;
  return ring;
}

function resolveSkin(duckId: string): V2DuckSkin {
  const visualSkin = resolveDuckVisualSkin(duckId);
  const classicStyle = CLASSIC_DUCK_STYLES[duckId];
  return { ...visualSkin, ...classicStyle, id: duckId };
}

function addScarf(parent: THREE.Group, color: string): void {
  addTorus(parent, color, [0, -0.05, 0], 0.155, 0.026, [Math.PI / 2, 0, 0], 0.78);
  addBox(parent, color, [0.11, -0.14, 0.02], [0.07, 0.22, 0.035], [0, 0, -0.08], 0.78);
  addBox(parent, color, [0.16, -0.22, 0.02], [0.06, 0.13, 0.035], [0, 0, -0.14], 0.78);
}

function addBowTie(parent: THREE.Group, color: string): void {
  addSphere(parent, color, [-0.065, 0.18, 0.205], [0.065, 0.04, 0.022], 7, 0.62);
  addSphere(parent, color, [0.065, 0.18, 0.205], [0.065, 0.04, 0.022], 7, 0.62);
  addSphere(parent, '#FFD166', [0, 0.18, 0.222], [0.025, 0.025, 0.018], 7, 0.55);
}

function addFlower(parent: THREE.Group, petalColor: string): void {
  for (let index = 0; index < 5; index += 1) {
    const angle = (index / 5) * Math.PI * 2;
    addSphere(parent, petalColor, [Math.cos(angle) * 0.095, 0.25, 0.02 + Math.sin(angle) * 0.05], [0.05, 0.04, 0.025], 7, 0.7);
  }
  addSphere(parent, '#F7C948', [0, 0.25, 0.06], [0.03, 0.03, 0.02], 7, 0.5);
}

function addSprout(parent: THREE.Group, color: string): void {
  addCylinder(parent, color, [0, 0.25, 0], 0.014, 0.02, 0.12, 6, 0.7);
  addSphere(parent, color, [-0.045, 0.33, 0], [0.06, 0.025, 0.025], 7, 0.7);
  addSphere(parent, color, [0.045, 0.33, 0], [0.06, 0.025, 0.025], 7, 0.7);
}

function addPandaDetails(parent: THREE.Group, accentColor: string): void {
  addSphere(parent, accentColor, [-0.078, 0.1, 0.142], [0.062, 0.072, 0.024], 8, 0.78);
  addSphere(parent, accentColor, [0.078, 0.1, 0.142], [0.062, 0.072, 0.024], 8, 0.78);
}

function addBeeDetails(bodyGroup: THREE.Group, headPivot: THREE.Group, accentColor: string): void {
  addCylinder(headPivot, accentColor, [-0.06, 0.295, 0], 0.012, 0.012, 0.07, 6, 0.66);
  addCylinder(headPivot, accentColor, [0.06, 0.295, 0], 0.012, 0.012, 0.07, 6, 0.66);
  addSphere(headPivot, '#3B2F2F', [-0.06, 0.33, 0], [0.025, 0.025, 0.025], 7, 0.64);
  addSphere(headPivot, '#3B2F2F', [0.06, 0.33, 0], [0.025, 0.025, 0.025], 7, 0.64);
  const wingMaterial = new THREE.MeshStandardMaterial({ color: '#DFF8FF', transparent: true, opacity: 0.5, roughness: 0.42, metalness: 0.02 });
  addActorMesh(bodyGroup, new THREE.SphereGeometry(1, 8, 6), wingMaterial, [-0.2, 0.31, -0.02], [0.12, 0.08, 0.018], [0, 0.25, -0.2]);
  addActorMesh(bodyGroup, new THREE.SphereGeometry(1, 8, 6), wingMaterial.clone(), [0.2, 0.31, -0.02], [0.12, 0.08, 0.018], [0, -0.25, 0.2]);
}

function addDuckHat(headPivot: THREE.Group, hat: string, accentColor: string, bodyColor: string): void {
  const hatName = hat.toLowerCase();
  if (!hatName || hatName === 'none') return;

  if (hatName.includes('scarf')) {
    addScarf(headPivot, accentColor);
  } else if (hatName.includes('sailor')) {
    addCylinder(headPivot, '#FFFFFF', [0, 0.29, 0], 0.13, 0.15, 0.07, 9, 0.82);
    addCylinder(headPivot, accentColor, [0, 0.25, 0], 0.2, 0.2, 0.025, 9, 0.68);
    addBox(headPivot, accentColor, [0, 0.29, 0.12], [0.1, 0.035, 0.018], [0, 0, 0], 0.66);
    addTorus(headPivot, '#183B72', [0, 0.25, 0], 0.16, 0.016, [Math.PI / 2, 0, 0], 0.72);
  } else if (hatName.includes('flower') || hatName.includes('sakura')) {
    addFlower(headPivot, accentColor);
  } else if (hatName.includes('sprout') || hatName.includes('leaf')) {
    addSprout(headPivot, accentColor);
  } else if (hatName.includes('panda') || hatName.includes('bear')) {
    addSphere(headPivot, accentColor, [-0.14, 0.24, -0.01], [0.08, 0.08, 0.07], 8, 0.75);
    addSphere(headPivot, accentColor, [0.14, 0.24, -0.01], [0.08, 0.08, 0.07], 8, 0.75);
  } else if (hatName.includes('bee')) {
    addBeeDetails(headPivot.parent instanceof THREE.Group ? headPivot.parent : headPivot, headPivot, accentColor);
  } else if (hatName.includes('star') || hatName.includes('moon')) {
    addStar(headPivot, accentColor, [0, 0.28, 0.01], 0.075);
    for (const horizontal of [-0.12, 0.12]) addStar(headPivot, '#FFF6A8', [horizontal, 0.27, 0.02], 0.025);
  } else if (hatName.includes('crown') || hatName.includes('tiara')) {
    addCylinder(headPivot, accentColor, [0, 0.25, 0], 0.14, 0.16, 0.035, 8, 0.42);
    for (const horizontal of [-0.1, 0, 0.1]) {
      addActorMesh(headPivot, new THREE.ConeGeometry(0.04, 0.12, 5), createMaterial(accentColor, 0.42, 0.08), [horizontal, 0.31, 0.01]);
    }
  } else if (hatName.includes('halo')) {
    addTorus(headPivot, '#FFE574', [0, 0.34, 0], 0.17, 0.012, [Math.PI / 2, 0, 0], 0.42);
  } else if (hatName.includes('headphone')) {
    addTorus(headPivot, accentColor, [0, 0.1, 0], 0.2, 0.018, [Math.PI / 2, 0, 0], 0.58);
    addSphere(headPivot, accentColor, [-0.19, 0.1, 0], [0.04, 0.06, 0.04], 7, 0.58);
    addSphere(headPivot, accentColor, [0.19, 0.1, 0], [0.04, 0.06, 0.04], 7, 0.58);
  } else if (hatName.includes('top_hat') || hatName.includes('beret') || hatName.includes('chef')) {
    addCylinder(headPivot, accentColor, [0, 0.3, 0], 0.11, 0.13, 0.13, 8, 0.72);
    addCylinder(headPivot, accentColor, [0, 0.25, 0], 0.18, 0.18, 0.025, 8, 0.72);
  } else if (hatName.includes('straw') || hatName.includes('bamboo')) {
    addCylinder(headPivot, accentColor, [0, 0.3, 0], 0.11, 0.13, 0.09, 8, 0.8);
    addCylinder(headPivot, '#D9A74A', [0, 0.25, 0], 0.22, 0.22, 0.025, 10, 0.82);
  } else if (hatName.includes('ribbon') || hatName.includes('bow')) {
    addBowTie(headPivot, accentColor);
  } else if (hatName.includes('flower_crown')) {
    addFlower(headPivot, accentColor);
  } else if (hatName.includes('shell')) {
    addSphere(headPivot, accentColor, [0, 0.26, 0], [0.11, 0.055, 0.08], 8, 0.68);
  } else if (hatName.includes('unicorn')) {
    addActorMesh(headPivot, new THREE.ConeGeometry(0.035, 0.16, 6), createMaterial(accentColor, 0.56), [0, 0.31, 0.02]);
  } else {
    addSphere(headPivot, accentColor, [0, 0.28, 0], [0.12, 0.06, 0.1], 8, 0.76);
  }

  void bodyColor;
}

function addDuckPattern(bodyGroup: THREE.Group, bellyColor: string, accentColor: string, pattern: string): void {
  const patternName = pattern.toLowerCase();
  if (patternName.includes('spots') || patternName.includes('sparkle') || patternName.includes('galaxy')) {
    for (const spot of [
      [-0.1, 0.28, 0.18],
      [0.08, 0.21, 0.2],
      [0.11, 0.34, 0.16],
    ] as Array<[number, number, number]>) {
      addSphere(bodyGroup, accentColor, spot, [0.025, 0.025, 0.012], 7, 0.58);
    }
  }
  if (patternName.includes('stripes') || patternName.includes('checker')) {
    addTorus(bodyGroup, accentColor, [0, 0.18, 0], 0.185, 0.016, [Math.PI / 2, 0, 0], 0.72);
    addTorus(bodyGroup, accentColor, [0, 0.3, 0], 0.17, 0.014, [Math.PI / 2, 0, 0], 0.72);
  }
  if (patternName.includes('floral')) {
    for (const [horizontal, vertical, depth] of [
      [-0.19, 0.28, 0.02],
      [0.19, 0.28, 0.02],
      [-0.12, 0.34, -0.14],
      [0.12, 0.34, -0.14],
      [0, 0.24, -0.19],
    ] as Array<[number, number, number]>) {
      addSphere(bodyGroup, accentColor, [horizontal, vertical, depth], [0.035, 0.028, 0.012], 7, 0.7);
    }
  }
  if (patternName.includes('boba')) {
    for (const horizontal of [-0.09, 0, 0.09]) addSphere(bodyGroup, '#3B2F2F', [horizontal, 0.14, 0.21], [0.018, 0.018, 0.012], 7, 0.48);
  }
  if (patternName.includes('gold_trim')) addTorus(bodyGroup, accentColor, [0, 0.22, 0], 0.19, 0.014, [Math.PI / 2, 0, 0], 0.42);
  void bellyColor;
}

function addCapelet(bodyGroup: THREE.Group, accentColor: string): void {
  addTorus(bodyGroup, accentColor, [0, 0.22, 0], 0.16, 0.022, [Math.PI / 2, 0, 0], 0.68);
  addBox(bodyGroup, '#B53A42', [0, 0.18, -0.16], [0.24, 0.11, 0.035], [0, 0, 0], 0.7);
}

function addTail(tailPivot: THREE.Group, bodyColor: string, accentColor: string): void {
  addSphere(tailPivot, bodyColor, [0, 0.01, 0], [0.14, 0.12, 0.1], 8, 0.76);
  addSphere(tailPivot, bodyColor, [-0.08, 0.04, -0.02], [0.09, 0.08, 0.07], 8, 0.76);
  addSphere(tailPivot, bodyColor, [0.08, 0.04, -0.02], [0.09, 0.08, 0.07], 8, 0.76);
  void accentColor;
}

export function buildDuckProceduralRig(duckId: string, baseGlbId: string): ProceduralDuckRig3D {
  const skin = resolveSkin(duckId);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headPivot = new THREE.Group();
  const leftWingPivot = new THREE.Group();
  const rightWingPivot = new THREE.Group();
  const tailPivot = new THREE.Group();
  const footLeftPivot = new THREE.Group();
  const footRightPivot = new THREE.Group();

  root.add(bodyGroup);
  bodyGroup.add(headPivot, leftWingPivot, rightWingPivot, tailPivot, footLeftPivot, footRightPivot);
  headPivot.position.set(0, 0.31, 0.035);
  leftWingPivot.position.set(0.18, 0.24, -0.02);
  rightWingPivot.position.set(-0.18, 0.24, -0.02);
  tailPivot.position.set(0, 0.29, -0.18);
  footLeftPivot.position.set(0.075, 0.065, 0.06);
  footRightPivot.position.set(-0.075, 0.065, 0.06);

  const bodyColor = skin.body || '#FFFFFF';
  const bellyColor = '#' + new THREE.Color(bodyColor).lerp(new THREE.Color('#FFF9EF'), 0.58).getHexString();
  const beakColor = skin.beak || '#FF9F43';
  const accentColor = skin.accent || '#FFD166';

  addSphere(bodyGroup, bodyColor, [0, 0.23, 0], [0.235, 0.22, 0.22], 11, 0.78);
  addSphere(bodyGroup, bellyColor, [0, 0.21, 0.19], [0.145, 0.16, 0.055], 9, 0.8);

  const leftWing = addCapsule(leftWingPivot, bodyColor, [0, 0, 0], 0.075, 0.12, [1.0, 1.32, 0.42], 0.8);
  const rightWing = addCapsule(rightWingPivot, bodyColor, [0, 0, 0], 0.075, 0.12, [1.0, 1.32, 0.42], 0.8);
  void leftWing;
  void rightWing;
  addTail(tailPivot, bodyColor, accentColor);

  addSphere(footLeftPivot, '#F6A23A', [0, -0.045, 0], [0.095, 0.045, 0.12], 8, 0.72);
  addSphere(footRightPivot, '#F6A23A', [0, -0.045, 0], [0.095, 0.045, 0.12], 8, 0.72);
  for (const horizontal of [-0.045, 0, 0.045]) {
    addSphere(footLeftPivot, '#F6A23A', [horizontal, -0.045, 0.09], [0.028, 0.025, 0.07], 7, 0.72);
    addSphere(footRightPivot, '#F6A23A', [horizontal, -0.045, 0.09], [0.028, 0.025, 0.07], 7, 0.72);
  }

  addSphere(headPivot, bodyColor, [0, 0.08, 0], [0.18, 0.18, 0.17], 10, 0.76);
  const eyeMaterial = createMaterial('#282530', 0.25, 0.02);
  const leftEye = addActorMesh(headPivot, new THREE.SphereGeometry(1, 8, 6), eyeMaterial, [-0.075, 0.1, 0.155], [0.042, 0.055, 0.032]);
  const rightEye = addActorMesh(headPivot, new THREE.SphereGeometry(1, 8, 6), eyeMaterial.clone(), [0.075, 0.1, 0.155], [0.042, 0.055, 0.032]);
  addSphere(headPivot, '#FFFFFF', [-0.09, 0.12, 0.181], [0.014, 0.018, 0.01], 6, 0.4);
  addSphere(headPivot, '#FFFFFF', [0.06, 0.12, 0.181], [0.014, 0.018, 0.01], 6, 0.4);
  addSphere(headPivot, '#FFFFFF', [-0.06, 0.085, 0.184], [0.008, 0.01, 0.006], 6, 0.4);
  addSphere(headPivot, '#FFFFFF', [0.09, 0.085, 0.184], [0.008, 0.01, 0.006], 6, 0.4);

  addSphere(headPivot, '#F69BA7', [-0.15, 0.035, 0.14], [0.055, 0.032, 0.018], 7, 0.84);
  addSphere(headPivot, '#F69BA7', [0.15, 0.035, 0.14], [0.055, 0.032, 0.018], 7, 0.84);
  addCapsule(headPivot, beakColor, [0, 0.02, 0.19], 0.045, 0.055, [1.15, 0.55, 0.8], 0.68);
  addCapsule(headPivot, '#F5A04C', [0, -0.035, 0.2], 0.034, 0.035, [1.12, 0.42, 0.75], 0.7);

  addDuckHat(headPivot, skin.hat || 'none', accentColor, bodyColor);
  addDuckPattern(bodyGroup, bellyColor, accentColor, skin.pattern || 'solid');

  const canonicalId = duckId;
  if (canonicalId === 'duck_02_butter') {
    addSphere(headPivot, '#FFE999', [0, 0.255, -0.01], [0.08, 0.09, 0.06], 8, 0.78);
    addSphere(headPivot, '#FF9AA2', [-0.17, 0.04, 0.14], [0.065, 0.04, 0.02], 7, 0.82);
    addSphere(headPivot, '#FF9AA2', [0.17, 0.04, 0.14], [0.065, 0.04, 0.02], 7, 0.82);
  } else if (canonicalId === 'duck_03_caramel') {
    addBowTie(bodyGroup, accentColor);
  } else if (canonicalId === 'duck_05_sailor') {
    addCapelet(bodyGroup, '#2D7FF9');
  } else if (canonicalId === 'duck_07_panda') {
    addPandaDetails(headPivot, accentColor);
    addCapsule(leftWingPivot, accentColor, [0, 0, 0], 0.075, 0.12, [1.0, 1.32, 0.42], 0.8);
    addCapsule(rightWingPivot, accentColor, [0, 0, 0], 0.075, 0.12, [1.0, 1.32, 0.42], 0.8);
    addSphere(tailPivot, accentColor, [0, 0.01, 0], [0.14, 0.12, 0.1], 8, 0.76);
  } else if (canonicalId === 'duck_10_crown') {
    addCapelet(bodyGroup, accentColor);
  }

  const haloGeometry = new THREE.TorusGeometry(0.16, 0.014, 6, 20);
  haloGeometry.rotateX(Math.PI / 2);
  const haloMaterial = new THREE.MeshStandardMaterial({
    color: '#FFE574',
    emissive: '#F7B731',
    emissiveIntensity: 0.8,
    roughness: 0.38,
    metalness: 0.04,
  });
  const haloRing = new THREE.Mesh(haloGeometry, haloMaterial);
  haloRing.position.set(0, 0.57, 0.035);
  haloRing.visible = false;
  haloRing.castShadow = true;
  haloRing.receiveShadow = true;
  bodyGroup.add(haloRing);

  const auraColor = skin.rarity === 'UR' ? '#F43F5E' : skin.rarity === 'SSR' ? '#F59E0B' : '#38BDF8';
  const shouldShowAura = skin.aura !== 'none' || skin.rarity === 'SSR' || skin.rarity === 'UR';
  let auraRing: THREE.Mesh | null = null;
  if (shouldShowAura) {
    auraRing = createAuraRing(auraColor, 0.35);
    root.add(auraRing);
    const auraName = skin.aura.toLowerCase();
    if (auraName.includes('sparkle') || auraName.includes('star') || auraName.includes('rainbow') || auraName.includes('floating')) {
      for (let index = 0; index < 3; index += 1) {
        const angle = (index / 3) * Math.PI * 2;
        addStar(root, index % 2 === 0 ? '#FFF4A8' : auraColor, [Math.cos(angle) * 0.38, 0.35, Math.sin(angle) * 0.38], 0.03);
      }
    }
    if (auraName.includes('wings')) {
      addSphere(root, auraColor, [-0.26, 0.36, -0.05], [0.12, 0.1, 0.025], 8, 0.58);
      addSphere(root, auraColor, [0.26, 0.36, -0.05], [0.12, 0.1, 0.025], 8, 0.58);
    }
  }

  addGroundShadow(root);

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
    animController: null,
    blinkTargets: [leftEye, rightEye],
  };
}

import * as THREE from 'three';
import { resolveAvatarVisualSkin } from '../../../constants/catalogV2';
import type { V2AvatarSkin } from '../../../types/game';

export interface ProceduralAvatarRig3D {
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
  isStandee: false;
  facingSign: number;
  animController: null;
  blinkTargets: THREE.Object3D[];
}

const AVATAR_SHORT_TO_ID: Record<string, string> = {
  avatar_01: 'avatar_01_overalls',
  avatar_02: 'avatar_02_strawhat',
  avatar_03: 'avatar_03_sunny',
  avatar_04: 'avatar_04_strawberry',
  avatar_05: 'avatar_05_beret',
  avatar_06: 'avatar_06_sailor',
};

const CLASSIC_STYLES: Record<
  string,
  Partial<Pick<V2AvatarSkin, 'skin' | 'hair' | 'top' | 'bottom' | 'hairStyle' | 'hat'>>
> = {
  avatar_01_overalls: {
    skin: '#FFE0C2',
    hair: '#4A3222',
    top: '#FFFDF7',
    bottom: '#4B8DF8',
    hairStyle: 'short',
    hat: 'none',
  },
  avatar_02_strawhat: {
    skin: '#FFE0C2',
    hair: '#6B4423',
    top: '#FFF2B2',
    bottom: '#7BC96F',
    hairStyle: 'twin_tails',
    hat: 'straw_hat',
  },
  avatar_03_sunny: {
    skin: '#FFD7B5',
    hair: '#2D2424',
    top: '#FF8C42',
    bottom: '#3B5998',
    hairStyle: 'short',
    hat: 'visor',
  },
  avatar_04_strawberry: {
    skin: '#FFE5CC',
    hair: '#5C3A21',
    top: '#FF7597',
    bottom: '#FF9EB5',
    hairStyle: 'long',
    hat: 'ribbon',
  },
  avatar_05_beret: {
    skin: '#FFE0C2',
    hair: '#3D2B1F',
    top: '#F8F1E5',
    bottom: '#9C6ADE',
    hairStyle: 'short',
    hat: 'beret',
  },
  avatar_06_sailor: {
    skin: '#FFE0C2',
    hair: '#2F3542',
    top: '#FFFFFF',
    bottom: '#2E86DE',
    hairStyle: 'short',
    hat: 'sailor_cap',
  },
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
  segments = 10,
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
    new THREE.CapsuleGeometry(radius, length, 4, 8),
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
  radialSegments = 10,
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
    new THREE.TorusGeometry(majorRadius, tubeRadius, 6, 16),
    createMaterial(color, roughness),
    position,
    undefined,
    rotation
  );
}

function addStar(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  scale: number,
  roughness = 0.62
): THREE.Mesh {
  const shape = new THREE.Shape();
  const pointCount = 5;
  for (let index = 0; index < pointCount * 2; index += 1) {
    const radius = index % 2 === 0 ? scale : scale * 0.42;
    const angle = Math.PI / 2 + (index * Math.PI) / pointCount;
    const pointX = Math.cos(angle) * radius;
    const pointY = Math.sin(angle) * radius;
    if (index === 0) shape.moveTo(pointX, pointY);
    else shape.lineTo(pointX, pointY);
  }
  shape.closePath();
  return addActorMesh(parent, new THREE.ExtrudeGeometry(shape, { depth: scale * 0.22, bevelEnabled: false }), createMaterial(color, roughness), position);
}

function addGroundShadow(root: THREE.Group): void {
  const geometry = new THREE.PlaneGeometry(0.82, 0.52);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: getGroundShadowTexture(), transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.position.y = 0.024;
  shadow.renderOrder = 1;
  root.add(shadow);
}

function createAuraRing(color: string, radius: number): THREE.Mesh {
  const geometry = new THREE.RingGeometry(radius * 0.72, radius, 24);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geometry, material);
  ring.position.y = 0.035;
  ring.castShadow = false;
  ring.receiveShadow = false;
  return ring;
}

function resolveSkin(avatarId: string): V2AvatarSkin {
  const canonicalId = AVATAR_SHORT_TO_ID[avatarId] ?? avatarId;
  const visualSkin = resolveAvatarVisualSkin(canonicalId);
  const classicStyle = CLASSIC_STYLES[canonicalId];
  return { ...visualSkin, ...classicStyle, id: canonicalId };
}

function addHairBangs(parent: THREE.Group, hairColor: string, hairStyle: string): void {
  const bangScale = hairStyle === 'spiky' ? 0.105 : 0.13;
  const bangPositions = hairStyle === 'spiky' ? [-0.18, -0.06, 0.07, 0.18] : [-0.15, 0, 0.15];
  for (const horizontal of bangPositions) {
    addSphere(parent, hairColor, [horizontal, 0.41 - Math.abs(horizontal) * 0.2, 0.225], [bangScale, 0.16, 0.065], 8, 0.68);
  }
}

function addHairStyle(parent: THREE.Group, hairColor: string, hairStyle: string): void {
  addSphere(parent, hairColor, [0, 0.29, -0.025], [0.295, 0.285, 0.285], 10, 0.74);
  addHairBangs(parent, hairColor, hairStyle);

  if (hairStyle === 'twin_tails') {
    addSphere(parent, hairColor, [-0.29, 0.26, -0.02], [0.12, 0.2, 0.12], 8, 0.72);
    addSphere(parent, hairColor, [0.29, 0.26, -0.02], [0.12, 0.2, 0.12], 8, 0.72);
    addSphere(parent, hairColor, [-0.31, 0.17, -0.03], [0.095, 0.15, 0.1], 8, 0.72);
    addSphere(parent, hairColor, [0.31, 0.17, -0.03], [0.095, 0.15, 0.1], 8, 0.72);
  } else if (hairStyle === 'bob') {
    addSphere(parent, hairColor, [-0.24, 0.02, -0.01], [0.105, 0.24, 0.12], 8, 0.72);
    addSphere(parent, hairColor, [0.24, 0.02, -0.01], [0.105, 0.24, 0.12], 8, 0.72);
  } else if (hairStyle === 'long' || hairStyle === 'wavy') {
    addSphere(parent, hairColor, [-0.255, -0.02, -0.01], [0.11, 0.32, 0.13], 8, 0.72);
    addSphere(parent, hairColor, [0.255, -0.02, -0.01], [0.11, 0.32, 0.13], 8, 0.72);
    if (hairStyle === 'wavy') {
      addSphere(parent, hairColor, [-0.27, -0.23, -0.01], [0.085, 0.16, 0.11], 8, 0.72);
      addSphere(parent, hairColor, [0.27, -0.23, -0.01], [0.085, 0.16, 0.11], 8, 0.72);
    }
  } else if (hairStyle === 'bun') {
    addSphere(parent, hairColor, [0, 0.55, -0.04], [0.14, 0.13, 0.12], 8, 0.72);
  } else if (hairStyle === 'twin_bun') {
    addSphere(parent, hairColor, [-0.2, 0.52, -0.03], [0.12, 0.12, 0.11], 8, 0.72);
    addSphere(parent, hairColor, [0.2, 0.52, -0.03], [0.12, 0.12, 0.11], 8, 0.72);
  } else if (hairStyle === 'ponytail') {
    addSphere(parent, hairColor, [0, 0.34, -0.28], [0.12, 0.22, 0.12], 8, 0.72);
  } else if (hairStyle === 'spiky') {
    for (const horizontal of [-0.2, -0.1, 0, 0.1, 0.2]) {
      addActorMesh(
        parent,
        new THREE.ConeGeometry(0.055, 0.16, 6),
        createMaterial(hairColor, 0.68),
        [horizontal, 0.55, 0.03],
        undefined,
        [0, horizontal * 0.8, 0]
      );
    }
  } else if (hairStyle === 'fluffy') {
    addSphere(parent, hairColor, [-0.22, 0.36, -0.01], [0.12, 0.15, 0.11], 8, 0.72);
    addSphere(parent, hairColor, [0.22, 0.36, -0.01], [0.12, 0.15, 0.11], 8, 0.72);
    addSphere(parent, hairColor, [0, 0.55, -0.01], [0.16, 0.11, 0.12], 8, 0.72);
  }
}

function addHat(parent: THREE.Group, hatValue: string, hatColor: string, hairColor: string): void {
  const hat = hatValue.toLowerCase();
  if (!hat || hat === 'none') return;

  if (hat.includes('straw') || hat.includes('bamboo')) {
    addCylinder(parent, hatColor, [0, 0.6, 0], 0.17, 0.19, 0.14, 12, 0.82);
    addCylinder(parent, '#E3A94B', [0, 0.52, 0], 0.4, 0.4, 0.045, 12, 0.82);
    addTorus(parent, '#D77C3D', [0, 0.55, 0], 0.19, 0.018, [Math.PI / 2, 0, 0], 0.76);
  } else if (hat.includes('witch')) {
    addCylinder(parent, hatColor, [0, 0.53, 0], 0.32, 0.32, 0.04, 12, 0.78);
    addActorMesh(parent, new THREE.ConeGeometry(0.17, 0.3, 9), createMaterial(hatColor, 0.78), [0, 0.7, 0], undefined, [0, 0, 0]);
    addTorus(parent, '#F59E0B', [0, 0.62, 0], 0.12, 0.014, [Math.PI / 2, 0, 0], 0.72);
  } else if (hat.includes('crown') || hat.includes('grad_cap')) {
    addCylinder(parent, hatColor, [0, 0.54, 0], 0.19, 0.2, 0.055, 10, 0.5);
    for (const horizontal of [-0.12, 0, 0.12]) {
      addActorMesh(parent, new THREE.ConeGeometry(0.055, 0.14, 5), createMaterial(hatColor, 0.5, 0.08), [horizontal, 0.63, 0], undefined, [0, horizontal * 0.25, 0]);
    }
    if (hat.includes('grad')) addBox(parent, '#2C3E70', [0, 0.63, 0], [0.28, 0.018, 0.28], [0, 0.2, 0], 0.65);
  } else if (hat.includes('flower')) {
    for (let index = 0; index < 5; index += 1) {
      const angle = (index / 5) * Math.PI * 2;
      addSphere(parent, hatColor, [Math.cos(angle) * 0.16, 0.55, Math.sin(angle) * 0.09 - 0.02], [0.07, 0.055, 0.04], 8, 0.7);
    }
    addSphere(parent, '#F8C24A', [0, 0.55, 0.08], [0.04, 0.04, 0.025], 8, 0.58);
  } else if (hat.includes('bunny')) {
    addSphere(parent, hatColor, [-0.12, 0.64, 0], [0.06, 0.2, 0.055], 8, 0.72);
    addSphere(parent, hatColor, [0.12, 0.64, 0], [0.06, 0.2, 0.055], 8, 0.72);
  } else if (hat.includes('bear')) {
    addSphere(parent, hatColor, [-0.24, 0.47, -0.02], [0.09, 0.09, 0.07], 8, 0.72);
    addSphere(parent, hatColor, [0.24, 0.47, -0.02], [0.09, 0.09, 0.07], 8, 0.72);
  } else if (hat.includes('beret')) {
    addSphere(parent, hatColor, [0.02, 0.54, -0.02], [0.24, 0.1, 0.2], 10, 0.76);
    addTorus(parent, '#8E2E46', [0, 0.51, 0], 0.19, 0.015, [Math.PI / 2, 0, 0], 0.76);
  } else if (hat.includes('bonnet') || hat.includes('beanie') || hat.includes('hoodie') || hat.includes('chef')) {
    addSphere(parent, hatColor, [0, 0.53, -0.015], [0.28, 0.16, 0.22], 10, 0.8);
    if (hat.includes('chef')) addCylinder(parent, '#FFFFFF', [0, 0.67, 0], 0.16, 0.12, 0.15, 9, 0.85);
  } else if (hat.includes('sailor') || hat.includes('pilot') || hat.includes('detective') || hat.includes('pirate')) {
    addCylinder(parent, hatColor, [0, 0.58, 0], 0.18, 0.2, 0.1, 10, 0.72);
    addCylinder(parent, hat.includes('pirate') ? '#F6E7C8' : hatColor, [0, 0.54, 0], 0.3, 0.3, 0.035, 10, 0.78);
    addBox(parent, hat.includes('pirate') ? '#2D2A5A' : '#FFFFFF', [0, 0.58, 0.17], [0.16, 0.035, 0.025], [0, 0, 0], 0.7);
  } else if (hat.includes('visor') || hat.includes('cap') || hat.includes('headband') || hat.includes('goggles')) {
    addSphere(parent, hatColor, [0, 0.55, -0.01], [0.25, 0.12, 0.21], 10, 0.75);
    addBox(parent, hatColor, [0, 0.52, 0.23], [0.31, 0.035, 0.12], [-0.08, 0, 0], 0.72);
    if (hat.includes('goggle')) addGlasses(parent, '#27364A', true);
  } else if (hat.includes('halo')) {
    addTorus(parent, '#F8D45A', [0, 0.67, 0], 0.23, 0.015, [Math.PI / 2, 0, 0], 0.48);
  } else if (hat.includes('headphones')) {
    addTorus(parent, '#5B4B8A', [0, 0.25, 0], 0.31, 0.025, [Math.PI / 2, 0, 0], 0.56);
    addSphere(parent, '#F472B6', [-0.29, 0.25, 0], [0.055, 0.09, 0.06], 8, 0.58);
    addSphere(parent, '#38BDF8', [0.29, 0.25, 0], [0.055, 0.09, 0.06], 8, 0.58);
  } else if (hat.includes('glasses') || hat.includes('shades')) {
    addGlasses(parent, hat.includes('shades') ? '#2B3548' : '#5A4638', false);
  } else if (hat.includes('astronaut')) {
    addTorus(parent, '#D9E5FF', [0, 0.16, 0.02], 0.3, 0.035, [Math.PI / 2, 0, 0], 0.58);
    addSphere(parent, '#BFD8FF', [0, 0.18, 0.01], [0.28, 0.23, 0.26], 10, 0.52);
  } else if (hat.includes('horn')) {
    addActorMesh(parent, new THREE.ConeGeometry(0.05, 0.18, 7), createMaterial(hairColor, 0.72), [-0.1, 0.63, 0], undefined, [0, 0, -0.35]);
    addActorMesh(parent, new THREE.ConeGeometry(0.05, 0.18, 7), createMaterial(hairColor, 0.72), [0.1, 0.63, 0], undefined, [0, 0, 0.35]);
  } else if (hat.includes('leaf') || hat.includes('hairpin') || hat.includes('shell')) {
    addSphere(parent, hatColor, [0.19, 0.53, 0.1], [0.08, 0.035, 0.035], 8, 0.66);
    addBox(parent, '#65A30D', [0.18, 0.56, 0.08], [0.02, 0.12, 0.06], [0, 0, -0.45], 0.68);
  } else {
    addSphere(parent, hatColor, [0, 0.54, -0.01], [0.25, 0.12, 0.2], 10, 0.78);
  }
}

function addGlasses(parent: THREE.Group, frameColor: string, darkLens: boolean): void {
  const lensMaterial = createMaterial(darkLens ? '#172033' : '#BFE8FF', 0.38, 0.05);
  const leftLens = addActorMesh(parent, new THREE.TorusGeometry(0.075, 0.012, 6, 12), lensMaterial, [-0.09, 0.2, 0.267], undefined, [0, 0, 0]);
  const rightLens = addActorMesh(parent, new THREE.TorusGeometry(0.075, 0.012, 6, 12), lensMaterial.clone(), [0.09, 0.2, 0.267], undefined, [0, 0, 0]);
  leftLens.scale.set(1, 1.08, 1);
  rightLens.scale.set(1, 1.08, 1);
  addBox(parent, frameColor, [0, 0.2, 0.267], [0.06, 0.014, 0.014], [0, 0, 0], 0.55);
}

function addOutfitDetails(bodyGroup: THREE.Group, avatarId: string, skin: V2AvatarSkin, skinColor: string, topColor: string, bottomColor: string): void {
  const canonicalId = AVATAR_SHORT_TO_ID[avatarId] ?? avatarId;

  if (canonicalId === 'avatar_01_overalls') {
    addBox(bodyGroup, bottomColor, [0, 0.63, 0.19], [0.28, 0.24, 0.04], [0, 0, 0], 0.72);
    addBox(bodyGroup, bottomColor, [-0.13, 0.69, 0.13], [0.045, 0.3, 0.035], [-0.18, 0, 0], 0.72);
    addBox(bodyGroup, bottomColor, [0.13, 0.69, 0.13], [0.045, 0.3, 0.035], [0.18, 0, 0], 0.72);
    addBox(bodyGroup, '#DDEBFF', [0, 0.62, 0.215], [0.12, 0.08, 0.012], [0, 0, 0], 0.72);
    addBox(bodyGroup, bottomColor, [0, 0.44, -0.18], [0.25, 0.27, 0.08], [0, 0, 0], 0.76);
  } else if (canonicalId === 'avatar_02_strawhat') {
    addActorMesh(bodyGroup, new THREE.ConeGeometry(0.3, 0.28, 10), createMaterial(bottomColor, 0.78), [0, 0.32, 0]);
    addBox(bodyGroup, '#FFF7CF', [0, 0.66, 0.2], [0.34, 0.04, 0.02], [0, 0, 0], 0.82);
    addTorus(bodyGroup, '#7CBF62', [0, 0.53, 0], 0.21, 0.018, [Math.PI / 2, 0, 0], 0.76);
  } else if (canonicalId === 'avatar_03_sunny') {
    addBox(bodyGroup, '#FFF6E8', [0, 0.61, 0.205], [0.035, 0.22, 0.02], [0, 0, 0], 0.8);
    addBox(bodyGroup, '#FFF6E8', [-0.16, 0.67, 0.19], [0.025, 0.12, 0.02], [0, 0, 0], 0.8);
    addBox(bodyGroup, '#FFF6E8', [0.16, 0.67, 0.19], [0.025, 0.12, 0.02], [0, 0, 0], 0.8);
    addCapsule(bodyGroup, bottomColor, [-0.11, 0.34, 0], 0.09, 0.15, [1, 0.8, 0.8], 0.72);
    addCapsule(bodyGroup, bottomColor, [0.11, 0.34, 0], 0.09, 0.15, [1, 0.8, 0.8], 0.72);
  } else if (canonicalId === 'avatar_04_strawberry') {
    addActorMesh(bodyGroup, new THREE.ConeGeometry(0.31, 0.34, 10), createMaterial(bottomColor, 0.76), [0, 0.33, 0]);
    addBox(bodyGroup, '#FFF6FA', [0, 0.67, 0.2], [0.25, 0.035, 0.025], [0, 0, 0], 0.78);
    for (const horizontal of [-0.14, 0, 0.14]) {
      addSphere(bodyGroup, '#FFF7E7', [horizontal, 0.3, 0.26], [0.018, 0.03, 0.012], 6, 0.74);
    }
  } else if (canonicalId === 'avatar_05_beret') {
    addBox(bodyGroup, '#D6B6A1', [0, 0.62, 0.205], [0.16, 0.025, 0.015], [0, 0, 0], 0.84);
    addCapsule(bodyGroup, bottomColor, [0, 0.35, 0], 0.16, 0.15, [1, 0.85, 0.8], 0.78);
    addBox(bodyGroup, '#A67C52', [0.19, 0.4, 0.02], [0.11, 0.19, 0.07], [0, 0, -0.12], 0.76);
  } else if (canonicalId === 'avatar_06_sailor') {
    addBox(bodyGroup, bottomColor, [-0.16, 0.68, 0.16], [0.18, 0.07, 0.025], [0, 0, -0.45], 0.72);
    addBox(bodyGroup, bottomColor, [0.16, 0.68, 0.16], [0.18, 0.07, 0.025], [0, 0, 0.45], 0.72);
    addBox(bodyGroup, '#F6C453', [0, 0.58, 0.23], [0.07, 0.09, 0.025], [0, 0, 0], 0.66);
  } else {
    const bottomLower = skin.hairStyle === 'long' || skin.hairStyle === 'wavy' ? 0.28 : 0.31;
    addActorMesh(bodyGroup, new THREE.CylinderGeometry(0.22, 0.26, 0.22, 10), createMaterial(bottomColor, 0.78), [0, bottomLower, 0]);
  }

  if (skin.hat.toLowerCase().includes('cape')) {
    addActorMesh(bodyGroup, new THREE.ConeGeometry(0.28, 0.42, 8, 1, true), createMaterial(bottomColor, 0.78), [0, 0.42, -0.11], undefined, [Math.PI, 0, 0]);
  }

  void skinColor;
  void topColor;
}

function addAuraExtras(root: THREE.Group, bodyGroup: THREE.Group, skin: V2AvatarSkin, color: string): THREE.Mesh | null {
  const auraName = skin.aura.toLowerCase();
  const shouldShowAura = skin.aura !== 'none' || skin.rarity === 'SSR' || skin.rarity === 'UR';
  if (!shouldShowAura) return null;

  const auraRing = createAuraRing(color, 0.49);
  root.add(auraRing);

  if (auraName.includes('wings') || auraName.includes('cyber')) {
    addSphere(bodyGroup, color, [-0.34, 0.72, -0.12], [0.18, 0.3, 0.04], 8, 0.58);
    addSphere(bodyGroup, color, [0.34, 0.72, -0.12], [0.18, 0.3, 0.04], 8, 0.58);
  }
  if (auraName.includes('sparkle') || auraName.includes('star') || auraName.includes('petal') || auraName.includes('music')) {
    for (let index = 0; index < 4; index += 1) {
      const angle = (index / 4) * Math.PI * 2;
      addStar(root, index % 2 === 0 ? '#FFF5A8' : color, [Math.cos(angle) * 0.52, 0.46 + (index % 2) * 0.22, Math.sin(angle) * 0.52], 0.045, 0.52);
    }
  }
  return auraRing;
}

export function buildAvatarProceduralRig(avatarId: string, baseGlbId: string): ProceduralAvatarRig3D {
  const skin = resolveSkin(avatarId);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const headPivot = new THREE.Group();
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();
  const leftLegPivot = new THREE.Group();
  const rightLegPivot = new THREE.Group();
  const propGroup = new THREE.Group();

  root.add(bodyGroup);
  bodyGroup.add(headPivot, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot, propGroup);
  headPivot.position.set(0, 0.8, 0);
  leftArmPivot.position.set(0.22, 0.72, 0);
  rightArmPivot.position.set(-0.22, 0.72, 0);
  leftLegPivot.position.set(0.1, 0.39, 0);
  rightLegPivot.position.set(-0.1, 0.39, 0);
  propGroup.position.set(0, 0.82, 0.34);
  propGroup.visible = false;

  const skinColor = skin.skin || '#FFE4C8';
  const hairColor = skin.hair || '#4A3222';
  const topColor = skin.top || '#FDE68A';
  const bottomColor = skin.bottom || '#4B8DF8';
  const canonicalId = AVATAR_SHORT_TO_ID[avatarId] ?? avatarId;

  addCapsule(bodyGroup, topColor, [0, 0.58, 0], 0.2, 0.28, [1.08, 0.94, 0.78], 0.76);
  addSphere(bodyGroup, skinColor, [0, 0.72, 0.02], [0.17, 0.18, 0.13], 9, 0.74);

  const leftLeg = addCapsule(leftLegPivot, bottomColor, [0, -0.15, 0], 0.063, 0.22, [1, 1, 0.82], 0.8);
  const rightLeg = addCapsule(rightLegPivot, bottomColor, [0, -0.15, 0], 0.063, 0.22, [1, 1, 0.82], 0.8);
  void leftLeg;
  void rightLeg;
  addSphere(leftLegPivot, '#FFF8ED', [0, -0.335, 0.055], [0.115, 0.065, 0.16], 9, 0.68);
  addSphere(rightLegPivot, '#FFF8ED', [0, -0.335, 0.055], [0.115, 0.065, 0.16], 9, 0.68);
  addBox(leftLegPivot, '#D7A56D', [0, -0.34, 0.14], [0.11, 0.018, 0.055], [0, 0, 0], 0.76);
  addBox(rightLegPivot, '#D7A56D', [0, -0.34, 0.14], [0.11, 0.018, 0.055], [0, 0, 0], 0.76);

  const leftSleeve = addCapsule(leftArmPivot, topColor, [0, -0.12, 0], 0.073, 0.15, [1, 1, 0.82], 0.78);
  const rightSleeve = addCapsule(rightArmPivot, topColor, [0, -0.12, 0], 0.073, 0.15, [1, 1, 0.82], 0.78);
  void leftSleeve;
  void rightSleeve;
  addCapsule(leftArmPivot, skinColor, [0, -0.29, 0.02], 0.052, 0.1, [1, 1, 0.8], 0.72);
  addCapsule(rightArmPivot, skinColor, [0, -0.29, 0.02], 0.052, 0.1, [1, 1, 0.8], 0.72);
  addSphere(leftArmPivot, skinColor, [0, -0.37, 0.045], [0.065, 0.065, 0.055], 8, 0.66);
  addSphere(rightArmPivot, skinColor, [0, -0.37, 0.045], [0.065, 0.065, 0.055], 8, 0.66);

  const head = addSphere(headPivot, skinColor, [0, 0.25, 0], [0.285, 0.29, 0.27], 12, 0.72);
  void head;
  addHairStyle(headPivot, hairColor, skin.hairStyle || 'short');

  const eyeMaterial = createMaterial('#2A2630', 0.28, 0.02);
  const leftEye = addActorMesh(headPivot, new THREE.SphereGeometry(1, 9, 7), eyeMaterial, [-0.105, 0.22, 0.245], [0.055, 0.075, 0.038]);
  const rightEye = addActorMesh(headPivot, new THREE.SphereGeometry(1, 9, 7), eyeMaterial.clone(), [0.105, 0.22, 0.245], [0.055, 0.075, 0.038]);
  addSphere(headPivot, '#FFFFFF', [-0.122, 0.245, 0.278], [0.018, 0.022, 0.012], 7, 0.42);
  addSphere(headPivot, '#FFFFFF', [0.088, 0.245, 0.278], [0.018, 0.022, 0.012], 7, 0.42);
  addBox(headPivot, hairColor, [-0.105, 0.33, 0.244], [0.09, 0.014, 0.018], [0, 0, -0.12], 0.7);
  addBox(headPivot, hairColor, [0.105, 0.33, 0.244], [0.09, 0.014, 0.018], [0, 0, 0.12], 0.7);
  addSphere(headPivot, '#F2B28F', [0, 0.14, 0.258], [0.035, 0.025, 0.018], 8, 0.74);
  addTorus(headPivot, '#B65361', [0, 0.085, 0.26], 0.052, 0.008, [0, 0, 0], 0.68);
  addSphere(headPivot, '#FF9AA2', [-0.205, 0.12, 0.23], [0.075, 0.042, 0.022], 8, 0.84);
  addSphere(headPivot, '#FF9AA2', [0.205, 0.12, 0.23], [0.075, 0.042, 0.022], 8, 0.84);

  addHat(headPivot, skin.hat || 'none', skin.hat === 'beret' ? '#D94862' : topColor, hairColor);
  addOutfitDetails(bodyGroup, canonicalId, skin, skinColor, topColor, bottomColor);

  const auraColor = skin.rarity === 'UR' ? '#F43F5E' : skin.rarity === 'SSR' ? '#F59E0B' : '#A855F7';
  const auraRing = addAuraExtras(root, bodyGroup, skin, auraColor);
  addGroundShadow(root);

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
    animController: null,
    blinkTargets: [leftEye, rightEye],
  };
}

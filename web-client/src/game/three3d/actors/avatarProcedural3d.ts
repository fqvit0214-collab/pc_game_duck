import * as THREE from 'three';
import { batchRig } from './batchRig';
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
  Partial<Pick<V2AvatarSkin, 'skin' | 'hair' | 'top' | 'bottom' | 'hairStyle' | 'hat' | 'aura'>>
> = {
  avatar_01_overalls: {
    skin: '#FFE1C6',
    hair: '#8C583B',
    top: '#FFFFFF',
    bottom: '#5C88B8',
    hairStyle: 'fluffy',
    hat: 'none',
    aura: 'none',
  },
  avatar_02_strawhat: {
    skin: '#FFE1C6',
    hair: '#B68662',
    top: '#8FC9A3',
    bottom: '#607A96',
    hairStyle: 'twin_tails',
    hat: 'straw_hat',
    aura: 'none',
  },
  avatar_03_sunny: {
    skin: '#FFDFC2',
    hair: '#383333',
    top: '#F5C542',
    bottom: '#C7A274',
    hairStyle: 'short',
    hat: 'none',
    aura: 'none',
  },
  avatar_04_strawberry: {
    skin: '#FFE5D0',
    hair: '#F2A2B4',
    top: '#EE6E73',
    bottom: '#FBF7F2',
    hairStyle: 'twin_tails',
    hat: 'ribbon',
    aura: 'none',
  },
  avatar_05_beret: {
    skin: '#FFE1C6',
    hair: '#D8A668',
    top: '#D96B43',
    bottom: '#5A4035',
    hairStyle: 'bob',
    hat: 'beret',
    aura: 'none',
  },
  avatar_06_sailor: {
    skin: '#FFE1C6',
    hair: '#7BBCEB',
    top: '#FFFFFF',
    bottom: '#3D5A88',
    hairStyle: 'short',
    hat: 'none',
    aura: 'none',
  },
};

const TEXTURE_CACHE: {
  shadow: THREE.CanvasTexture | null;
  strawberrySkirt: THREE.CanvasTexture | null;
  fairIsleSweater: THREE.CanvasTexture | null;
  strawWeave: THREE.CanvasTexture | null;
  pleatedSkirt: Map<string, THREE.CanvasTexture>;
} = {
  shadow: null,
  strawberrySkirt: null,
  fairIsleSweater: null,
  strawWeave: null,
  pleatedSkirt: new Map(),
};

function makeCachedCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  wrapRepeat = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (wrapRepeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
  }
  texture.userData = { sharedCache: true };
  texture.needsUpdate = true;
  return texture;
}

function getGroundShadowTexture(): THREE.CanvasTexture {
  if (TEXTURE_CACHE.shadow) return TEXTURE_CACHE.shadow;
  TEXTURE_CACHE.shadow = makeCachedCanvasTexture(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    gradient.addColorStop(0, 'rgba(44, 35, 25, 0.32)');
    gradient.addColorStop(0.58, 'rgba(44, 35, 25, 0.14)');
    gradient.addColorStop(1, 'rgba(44, 35, 25, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
  return TEXTURE_CACHE.shadow;
}

function getStrawberrySkirtTexture(): THREE.CanvasTexture {
  if (TEXTURE_CACHE.strawberrySkirt) return TEXTURE_CACHE.strawberrySkirt;
  TEXTURE_CACHE.strawberrySkirt = makeCachedCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#FBF7F2';
      ctx.fillRect(0, 0, w, h);

      // Coral-pink waist ribbon trim
      ctx.fillStyle = '#EE6E73';
      ctx.fillRect(0, 0, w, 16);

      // Soft coral polka dots
      ctx.fillStyle = '#F38B92';
      const dotCols = 8;
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < dotCols; col += 1) {
          const dx = ((col + (row % 2) * 0.5) / dotCols) * w;
          const dy = 38 + row * 46;
          ctx.beginPath();
          ctx.arc(dx, dy, 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Crisp painted red strawberries
      const drawStrawberry = (sx: number, sy: number, size: number) => {
        ctx.fillStyle = '#DF3444';
        ctx.beginPath();
        ctx.moveTo(sx, sy + size * 1.15);
        ctx.bezierCurveTo(sx - size * 1.15, sy + size * 0.1, sx - size * 0.85, sy - size * 0.75, sx, sy - size * 0.55);
        ctx.bezierCurveTo(sx + size * 0.85, sy - size * 0.75, sx + size * 1.15, sy + size * 0.1, sx, sy + size * 1.15);
        ctx.fill();

        // Seeds
        ctx.fillStyle = '#FFF5DC';
        for (const [ox, oy] of [
          [-0.3, -0.1],
          [0.3, -0.1],
          [0, 0.22],
          [-0.22, 0.48],
          [0.22, 0.48],
        ]) {
          ctx.beginPath();
          ctx.arc(sx + ox * size, sy + oy * size, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Green calyx leaves
        ctx.fillStyle = '#4C9A3E';
        ctx.beginPath();
        ctx.ellipse(sx - size * 0.36, sy - size * 0.62, size * 0.38, size * 0.2, -0.35, 0, Math.PI * 2);
        ctx.ellipse(sx + size * 0.36, sy - size * 0.62, size * 0.38, size * 0.2, 0.35, 0, Math.PI * 2);
        ctx.ellipse(sx, sy - size * 0.7, size * 0.24, size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      };

      const berryCols = 6;
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < berryCols; col += 1) {
          const bx = ((col + (row % 2) * 0.5 + 0.25) / berryCols) * w;
          const by = 54 + row * 56;
          drawStrawberry(bx, by, 14.5);
        }
      }

      // White scalloped lace hem along bottom
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, h - 24, w, 24);
      const scallops = 16;
      const step = w / scallops;
      for (let i = 0; i <= scallops; i += 1) {
        ctx.beginPath();
        ctx.arc(i * step, h - 24, step * 0.48, Math.PI, 0);
        ctx.fill();
      }
      ctx.strokeStyle = '#F2C1C6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, h - 22);
      ctx.lineTo(w, h - 22);
      ctx.stroke();
    },
    true
  );
  return TEXTURE_CACHE.strawberrySkirt;
}

function getFairIsleSweaterTexture(): THREE.CanvasTexture {
  if (TEXTURE_CACHE.fairIsleSweater) return TEXTURE_CACHE.fairIsleSweater;
  TEXTURE_CACHE.fairIsleSweater = makeCachedCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#D96B43';
      ctx.fillRect(0, 0, w, h);

      // Knit ribbing at collar and bottom hem
      ctx.fillStyle = '#C45732';
      ctx.fillRect(0, 0, w, 18);
      ctx.fillRect(0, h - 24, w, 24);
      ctx.fillStyle = '#E58059';
      for (let x = 0; x < w; x += 8) {
        ctx.fillRect(x, 0, 3, 18);
        ctx.fillRect(x, h - 24, 3, 24);
      }

      // Upper cream chevron row
      ctx.strokeStyle = '#F7EBD5';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        if (x === 0) ctx.moveTo(x, 42);
        else ctx.lineTo(x, x % 32 === 0 ? 42 : 56);
      }
      ctx.stroke();

      // Main cream Fair-Isle chest band
      ctx.fillStyle = '#F7EBD5';
      ctx.fillRect(0, 68, w, 68);

      // Terracotta diamond & snowflake motifs inside cream band
      ctx.fillStyle = '#D96B43';
      for (let x = 16; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 82);
        ctx.lineTo(x + 11, 102);
        ctx.lineTo(x, 122);
        ctx.lineTo(x - 11, 102);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#F7EBD5';
        ctx.beginPath();
        ctx.arc(x, 102, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#8F4329';
        ctx.beginPath();
        ctx.arc(x + 16, 102, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#D96B43';
      }

      // Dashed border trims above & below chest band
      ctx.fillStyle = '#8F4329';
      for (let x = 4; x < w; x += 12) {
        ctx.fillRect(x, 72, 6, 4);
        ctx.fillRect(x, 128, 6, 4);
      }

      // Lower zigzag band
      ctx.strokeStyle = '#F7EBD5';
      ctx.lineWidth = 5;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        if (x === 0) ctx.moveTo(x, 174);
        else ctx.lineTo(x, x % 32 === 0 ? 174 : 192);
      }
      ctx.stroke();
    },
    true
  );
  return TEXTURE_CACHE.fairIsleSweater;
}

function getStrawWeaveTexture(): THREE.CanvasTexture {
  if (TEXTURE_CACHE.strawWeave) return TEXTURE_CACHE.strawWeave;
  TEXTURE_CACHE.strawWeave = makeCachedCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#D8B589';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? '#C9A171' : '#E2C49A';
        ctx.fillRect(0, y, w, 3);
      }
      ctx.fillStyle = 'rgba(130, 96, 56, 0.16)';
      for (let x = 0; x < w; x += 8) {
        ctx.fillRect(x, 0, 2, h);
      }
    },
    true
  );
  return TEXTURE_CACHE.strawWeave;
}

function getPleatedSkirtTexture(baseHex: string): THREE.CanvasTexture {
  const existing = TEXTURE_CACHE.pleatedSkirt.get(baseHex);
  if (existing) return existing;
  const tex = makeCachedCanvasTexture(
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(20, 28, 42, 0.22)';
      for (let x = 0; x < w; x += 16) {
        ctx.fillRect(x, 0, 4, h);
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      for (let x = 6; x < w; x += 16) {
        ctx.fillRect(x, 0, 3, h);
      }
    },
    true
  );
  TEXTURE_CACHE.pleatedSkirt.set(baseHex, tex);
  return tex;
}

function createMaterial(
  color: THREE.ColorRepresentation,
  roughness = 0.72,
  metalness = 0,
  options?: { map?: THREE.Texture; transparent?: boolean; opacity?: number; emissive?: THREE.ColorRepresentation; emissiveIntensity?: number; side?: THREE.Side }
): THREE.MeshStandardMaterial {
  const params: THREE.MeshStandardMaterialParameters = { color, roughness, metalness };
  if (options?.map !== undefined) params.map = options.map;
  if (options?.transparent !== undefined) params.transparent = options.transparent;
  if (options?.opacity !== undefined) params.opacity = options.opacity;
  if (options?.emissive !== undefined) params.emissive = options.emissive;
  if (options?.emissiveIntensity !== undefined) params.emissiveIntensity = options.emissiveIntensity;
  if (options?.side !== undefined) params.side = options.side;
  return new THREE.MeshStandardMaterial(params);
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
  segments = 6,
  roughness = 0.72,
  rotation?: [number, number, number]
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.SphereGeometry(1, segments, Math.max(4, Math.floor(segments * 0.65))),
    createMaterial(color, roughness),
    position,
    scale,
    rotation
  );
}

function addCapsule(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  radius: number,
  length: number,
  scale: [number, number, number] = [1, 1, 1],
  roughness = 0.74,
  rotation?: [number, number, number]
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.CapsuleGeometry(radius, length, 1, 6),
    createMaterial(color, roughness),
    position,
    scale,
    rotation
  );
}

function addBox(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  size: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
  roughness = 0.74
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
  radialSegments = 8,
  roughness = 0.74,
  rotation?: [number, number, number],
  material?: THREE.Material
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments),
    material ?? createMaterial(color, roughness),
    position,
    undefined,
    rotation
  );
}

function addTorus(
  parent: THREE.Object3D,
  color: THREE.ColorRepresentation,
  position: [number, number, number],
  majorRadius: number,
  tubeRadius: number,
  rotation: [number, number, number] = [0, 0, 0],
  roughness = 0.72,
  arc = Math.PI * 2,
  tubularSegments = 10
): THREE.Mesh {
  return addActorMesh(
    parent,
    new THREE.TorusGeometry(majorRadius, tubeRadius, 3, tubularSegments, arc),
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
  roughness = 0.56
): THREE.Mesh {
  const star = addActorMesh(
    parent,
    new THREE.OctahedronGeometry(scale, 0),
    createMaterial(color, roughness, 0.1, { emissive: color, emissiveIntensity: 0.25 }),
    position,
    [1, 1.35, 0.6]
  );
  return star;
}

function addGroundShadow(root: THREE.Group): void {
  const geometry = new THREE.PlaneGeometry(0.76, 0.48);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ map: getGroundShadowTexture(), transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(geometry, material);
  shadow.position.y = 0.005;
  shadow.renderOrder = 1;
  root.add(shadow);
  const contactGeo = new THREE.PlaneGeometry(0.4, 0.26);
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({ map: getGroundShadowTexture(), transparent: true, opacity: 0.45, depthWrite: false });
  const contact = new THREE.Mesh(contactGeo, contactMat);
  contact.position.y = 0.007;
  contact.renderOrder = 2;
  root.add(contact);
}

function createAuraRing(color: string, radius: number): THREE.Mesh {
  const geometry = new THREE.RingGeometry(radius * 0.72, radius, 20);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.46,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geometry, material);
  ring.position.y = 0.032;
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

function darkenHex(hex: string, factor = 0.68): string {
  const color = new THREE.Color(hex);
  color.multiplyScalar(factor);
  return `#${color.getHexString()}`;
}

function isSkirtOrDressSkin(canonicalId: string, skin: V2AvatarSkin): boolean {
  if (canonicalId === 'avatar_02_strawhat' || canonicalId === 'avatar_04_strawberry') return true;
  if (canonicalId.startsWith('avatar_0') && canonicalId.length > 10) return false;
  const name = skin.name || '';
  return /裙|洛丽塔|女仆|芭蕾|仙女|水手服|汉服|浴衣|花嫁|爱丽丝|人鱼|泡沫/.test(name);
}

function isLongSleeveSkin(canonicalId: string, skin: V2AvatarSkin): boolean {
  if (canonicalId === 'avatar_02_strawhat' || canonicalId === 'avatar_03_sunny' || canonicalId === 'avatar_05_beret') {
    return true;
  }
  if (canonicalId === 'avatar_01_overalls' || canonicalId === 'avatar_04_strawberry' || canonicalId === 'avatar_06_sailor') {
    return false;
  }
  const name = skin.name || '';
  const hat = skin.hat.toLowerCase();
  return (
    hat === 'hoodie' ||
    hat === 'beanie' ||
    hat === 'santa_hat' ||
    hat === 'astronaut_helmet' ||
    hat === 'beret' ||
    /毛衣|卫衣|风衣|西装|袍|宇航|骑士|魔导|侠|冬|圣诞|针织|开衫/.test(name)
  );
}

function isShortsSkin(canonicalId: string, skin: V2AvatarSkin): boolean {
  if (canonicalId === 'avatar_03_sunny' || canonicalId === 'avatar_06_sailor') return true;
  const name = skin.name || '';
  return /篮球|网球|冲浪|沙滩|泳/.test(name);
}

function addChibiFace(headPivot: THREE.Group, hairColor: string): THREE.Object3D[] {
  // Soft storybook chibi eyes: flat-set glossy warm dark-brown ovals with crisp white catchlights
  const irisMaterial = createMaterial('#3B241C', 0.18, 0.04);
  const catchMaterial = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    emissive: '#FFFFFF',
    emissiveIntensity: 0.35,
    roughness: 0.12,
  });
  const lashMaterial = createMaterial('#2B1913', 0.55);

  const buildEye = (sideSign: number): THREE.Group => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(sideSign * 0.094, 0.206, 0.236);
    eyeGroup.rotation.set(-0.08, sideSign * 0.27, 0);
    headPivot.add(eyeGroup);

    // Flat-set oval iris
    addActorMesh(eyeGroup, new THREE.SphereGeometry(1, 6, 4), irisMaterial, [0, 0, 0], [0.048, 0.062, 0.011]);
    // Thin top lash line
    addActorMesh(
      eyeGroup,
      new THREE.BoxGeometry(0.086, 0.011, 0.012),
      lashMaterial,
      [0, 0.056, 0.004],
      undefined,
      [0, 0, -sideSign * 0.08]
    );
    // Primary upper-left catchlight
    const glint1 = addActorMesh(eyeGroup, new THREE.SphereGeometry(1, 4, 3), catchMaterial, [-0.015, 0.022, 0.011], [0.016, 0.019, 0.004]);
    glint1.userData.blinkHide = true;
    // Secondary tiny sparkle
    const glint2 = addActorMesh(eyeGroup, new THREE.SphereGeometry(1, 4, 3), catchMaterial, [0.014, -0.018, 0.011], [0.008, 0.009, 0.003]);
    glint2.userData.blinkHide = true;
    return eyeGroup;
  };

  const leftEye = buildEye(1);
  const rightEye = buildEye(-1);

  // Thin gentle curved storybook eyebrows (high & relaxed, not furrowed)
  const browColor = darkenHex(hairColor, 0.58);
  const browArc = Math.PI * 0.44;
  const browRotZ = Math.PI * 0.5 - browArc * 0.5;
  addTorus(headPivot, browColor, [0.092, 0.285, 0.236], 0.038, 0.0038, [0, 0.26, browRotZ - 0.08], 0.72, browArc, 5);
  addTorus(headPivot, browColor, [-0.092, 0.285, 0.236], 0.038, 0.0038, [0, -0.26, browRotZ + 0.08], 0.72, browArc, 5);

  // Peach-pink rosy cheeks flush on face curvature
  addSphere(headPivot, '#FFA3A3', [0.145, 0.148, 0.198], [0.045, 0.023, 0.008], 5, 0.88, [0.15, 0.52, 0]);
  addSphere(headPivot, '#FFA3A3', [-0.145, 0.148, 0.198], [0.045, 0.023, 0.008], 5, 0.88, [0.15, -0.52, 0]);

  // Subtle nose dot
  addSphere(headPivot, '#E9AC8C', [0, 0.162, 0.242], [0.011, 0.008, 0.006], 4, 0.78);

  // Subtle U-shaped smile arc (open half-torus, NO closed O-ring)
  const smileArc = Math.PI * 0.72;
  const smileRotZ = 1.5 * Math.PI - smileArc * 0.5;
  addTorus(headPivot, '#9E4B4D', [0, 0.152, 0.232], 0.032, 0.0055, [0.35, 0, smileRotZ], 0.68, smileArc, 6);

  return [leftEye, rightEye];
}

function addHairBangs(parent: THREE.Group, hairColor: string, hairStyle: string): void {
  const bangDark = darkenHex(hairColor, 0.92);
  if (hairStyle === 'spiky') {
    for (const [x, y, rotZ] of [
      [-0.17, 0.41, 0.28],
      [-0.06, 0.43, 0.12],
      [0.06, 0.43, -0.12],
      [0.17, 0.41, -0.28],
    ]) {
      addActorMesh(parent, new THREE.ConeGeometry(0.055, 0.14, 6), createMaterial(hairColor, 0.68), [x, y, 0.205], [1, 1, 0.55], [Math.PI * 0.88, 0, rotZ]);
    }
    return;
  }

  // Layered parted storybook bangs + cheek-framing side locks
  for (const [x, y, sx, sy, rotZ] of [
    [-0.16, 0.388, 0.095, 0.125, 0.22],
    [-0.085, 0.415, 0.105, 0.115, 0.08],
    [0.0, 0.422, 0.108, 0.112, 0],
    [0.085, 0.415, 0.105, 0.115, -0.08],
    [0.16, 0.388, 0.095, 0.125, -0.22],
  ]) {
    addSphere(parent, hairColor, [x, y, 0.195], [sx, sy, 0.056], 6, 0.7, [0.16, 0, rotZ]);
  }
  // Soft temple locks framing sides of cheeks
  addSphere(parent, bangDark, [-0.238, 0.255, 0.105], [0.054, 0.145, 0.065], 6, 0.72, [0, 0, 0.08]);
  addSphere(parent, bangDark, [0.238, 0.255, 0.105], [0.054, 0.145, 0.065], 6, 0.72, [0, 0, -0.08]);
}

function addHairStyle(parent: THREE.Group, hairColor: string, hairStyle: string, canonicalId: string): void {
  // Snug hair cap covering crown and back of head
  addSphere(parent, hairColor, [0, 0.292, -0.025], [0.292, 0.262, 0.268], 8, 0.74);
  addHairBangs(parent, hairColor, hairStyle);

  if (hairStyle === 'twin_tails') {
    const isStrawberry = canonicalId === 'avatar_04_strawberry';
    const tieColor = isStrawberry ? '#EE6E73' : canonicalId === 'avatar_02_strawhat' ? '#E8D4A8' : darkenHex(hairColor, 0.75);
    if (isStrawberry) {
      // Low fluffy side pigtails near jaw/shoulders
      for (const side of [-1, 1]) {
        addTorus(parent, tieColor, [side * 0.27, 0.13, -0.03], 0.035, 0.012, [0, Math.PI / 2, 0], 0.65);
        addSphere(parent, hairColor, [side * 0.325, 0.06, -0.04], [0.095, 0.125, 0.09], 7, 0.72, [0, 0, side * 0.28]);
        addSphere(parent, hairColor, [side * 0.35, -0.05, -0.04], [0.065, 0.075, 0.065], 6, 0.72);
      }
    } else {
      // Plump multi-tier wavy twin-tails cascading past shoulders
      for (const side of [-1, 1]) {
        addSphere(parent, tieColor, [side * 0.268, 0.23, -0.03], [0.038, 0.032, 0.032], 6, 0.68);
        addSphere(parent, hairColor, [side * 0.31, 0.14, -0.04], [0.088, 0.115, 0.088], 7, 0.72, [0, 0, side * 0.15]);
        addSphere(parent, hairColor, [side * 0.33, 0.01, -0.05], [0.082, 0.11, 0.082], 7, 0.72, [0, 0, -side * 0.1]);
        addSphere(parent, hairColor, [side * 0.32, -0.11, -0.04], [0.062, 0.085, 0.062], 6, 0.72);
      }
    }
  } else if (hairStyle === 'bob') {
    // Chin-length wavy bob with outward-flipped tips
    addSphere(parent, hairColor, [0, 0.12, -0.19], [0.245, 0.19, 0.1], 8, 0.74);
    for (const side of [-1, 1]) {
      addSphere(parent, hairColor, [side * 0.255, 0.13, -0.02], [0.095, 0.185, 0.115], 7, 0.72, [0, 0, side * 0.12]);
      addSphere(parent, hairColor, [side * 0.285, 0.01, -0.01], [0.075, 0.075, 0.085], 6, 0.72, [0, 0, side * 0.3]);
    }
  } else if (hairStyle === 'long') {
    addSphere(parent, hairColor, [0, 0.01, -0.2], [0.26, 0.31, 0.105], 8, 0.74);
    for (const side of [-1, 1]) {
      addSphere(parent, hairColor, [side * 0.25, 0.03, -0.02], [0.095, 0.28, 0.115], 7, 0.72);
    }
  } else if (hairStyle === 'wavy') {
    addSphere(parent, hairColor, [0, 0.02, -0.2], [0.27, 0.3, 0.115], 8, 0.74);
    for (const side of [-1, 1]) {
      addSphere(parent, hairColor, [side * 0.26, 0.1, -0.02], [0.1, 0.17, 0.115], 7, 0.72);
      addSphere(parent, hairColor, [side * 0.285, -0.09, -0.02], [0.09, 0.135, 0.105], 7, 0.72);
    }
  } else if (hairStyle === 'bun') {
    addSphere(parent, hairColor, [0, 0.54, -0.07], [0.125, 0.115, 0.115], 7, 0.72);
    addTorus(parent, darkenHex(hairColor, 0.72), [0, 0.48, -0.06], 0.085, 0.016, [Math.PI / 2, 0, 0], 0.68);
  } else if (hairStyle === 'twin_bun') {
    for (const side of [-1, 1]) {
      addSphere(parent, hairColor, [side * 0.2, 0.51, -0.03], [0.105, 0.105, 0.098], 7, 0.72);
      addTorus(parent, '#F472B6', [side * 0.18, 0.455, -0.025], 0.07, 0.013, [Math.PI / 2 - 0.3, 0, side * 0.4], 0.64);
    }
  } else if (hairStyle === 'ponytail') {
    addTorus(parent, '#E879A0', [0, 0.35, -0.27], 0.05, 0.015, [0.3, 0, 0], 0.65);
    addSphere(parent, hairColor, [0, 0.27, -0.32], [0.098, 0.175, 0.095], 7, 0.72, [-0.25, 0, 0]);
    addSphere(parent, hairColor, [0, 0.11, -0.34], [0.072, 0.115, 0.072], 6, 0.72);
  } else if (hairStyle === 'spiky') {
    for (const [x, y, z, rz, rx] of [
      [-0.19, 0.48, 0.03, 0.45, 0.15],
      [-0.08, 0.55, 0.02, 0.2, 0.05],
      [0.03, 0.57, 0.01, -0.1, -0.05],
      [0.16, 0.51, 0.03, -0.4, 0.1],
      [0, 0.48, -0.15, 0, -0.45],
    ]) {
      addActorMesh(parent, new THREE.ConeGeometry(0.068, 0.16, 6), createMaterial(hairColor, 0.68), [x, y, z], undefined, [rx, 0, rz]);
    }
  } else if (hairStyle === 'fluffy') {
    // Soft tousled layered boy hair (tucked close to skull, NO round top knobs or Mickey-buns)
    addSphere(parent, hairColor, [-0.235, 0.32, -0.015], [0.072, 0.115, 0.11], 6, 0.72, [0, 0, 0.14]);
    addSphere(parent, hairColor, [0.235, 0.32, -0.015], [0.072, 0.115, 0.11], 6, 0.72, [0, 0, -0.14]);
    addSphere(parent, hairColor, [-0.1, 0.51, -0.02], [0.115, 0.048, 0.12], 6, 0.72, [0, 0, 0.22]);
    addSphere(parent, hairColor, [0.1, 0.51, -0.02], [0.115, 0.048, 0.12], 6, 0.72, [0, 0, -0.22]);
    // Sleek angled hair-lock cowlick (not a ball)
    addActorMesh(parent, new THREE.ConeGeometry(0.036, 0.1, 5), createMaterial(hairColor, 0.72), [0.02, 0.545, -0.02], [1, 1, 0.6], [-0.15, 0, -0.65]);
  } else {
    // 'short': clean soft layered short hair hugging crown & temples (NO round top knob)
    addSphere(parent, hairColor, [-0.232, 0.315, -0.015], [0.065, 0.105, 0.105], 6, 0.72, [0, 0, 0.12]);
    addSphere(parent, hairColor, [0.232, 0.315, -0.015], [0.065, 0.105, 0.105], 6, 0.72, [0, 0, -0.12]);
    addActorMesh(parent, new THREE.ConeGeometry(0.032, 0.09, 5), createMaterial(hairColor, 0.72), [0.02, 0.54, -0.02], [1, 1, 0.6], [-0.15, 0, -0.62]);
  }
}

function addGlasses(parent: THREE.Group, frameColor: string, darkLens: boolean): void {
  const lensMat = createMaterial(darkLens ? '#1B2436' : '#CFEFFF', darkLens ? 0.25 : 0.18, 0.08, {
    transparent: !darkLens,
    opacity: darkLens ? 0.96 : 0.45,
  });
  for (const side of [-1, 1]) {
    addTorus(parent, frameColor, [side * 0.092, 0.208, 0.258], 0.058, 0.0085, [0, side * -0.22, 0], 0.48, Math.PI * 2, 12);
    addActorMesh(
      parent,
      new THREE.CircleGeometry(0.054, 10),
      lensMat,
      [side * 0.092, 0.208, 0.256],
      [1, 0.94, 1],
      [0, side * -0.22, 0]
    );
  }
  addBox(parent, frameColor, [0, 0.215, 0.264], [0.055, 0.01, 0.01], [0, 0, 0], 0.5);
}

function addMiniDuckOnHeadband(parent: THREE.Group): void {
  const duckGroup = new THREE.Group();
  duckGroup.position.set(-0.185, 0.515, 0.06);
  duckGroup.rotation.set(0.08, 0.18, 0.32);
  parent.add(duckGroup);

  // Body & plump head
  addSphere(duckGroup, '#FFE055', [0, 0, 0], [0.062, 0.05, 0.066], 5, 0.68);
  addSphere(duckGroup, '#FFE055', [0, 0.05, 0.024], [0.052, 0.048, 0.05], 5, 0.68);
  // Wing puff & tiny head tuft
  addSphere(duckGroup, '#F7CF3B', [-0.058, 0.01, -0.004], [0.016, 0.025, 0.036], 4, 0.72);
  addSphere(duckGroup, '#FFE055', [0, 0.098, 0.018], [0.011, 0.016, 0.012], 4, 0.7);
  // Orange beak
  addSphere(duckGroup, '#F28D35', [0, 0.044, 0.074], [0.022, 0.01, 0.022], 4, 0.62);
  // Tiny dark eyes & rosy cheeks
  addSphere(duckGroup, '#2B2118', [-0.024, 0.058, 0.062], [0.0065, 0.0075, 0.005], 4, 0.3);
  addSphere(duckGroup, '#2B2118', [0.024, 0.058, 0.062], [0.0065, 0.0075, 0.005], 4, 0.3);
  addSphere(duckGroup, '#FF99A2', [-0.034, 0.046, 0.056], [0.009, 0.0055, 0.005], 4, 0.85);
  addSphere(duckGroup, '#FF99A2', [0.034, 0.046, 0.056], [0.009, 0.0055, 0.005], 4, 0.85);
}

function addHat(parent: THREE.Group, canonicalId: string, hatValue: string, topColor: string, hairColor: string): void {
  const hat = hatValue.toLowerCase();
  if (!hat || hat === 'none') return;

  if (canonicalId === 'avatar_04_strawberry') {
    // Yellow headband (#F6CC4C) arcing ear-to-ear over crown + perched mini 3D yellow duck
    addTorus(parent, '#F6CC4C', [0, 0.28, 0.025], 0.286, 0.019, [0.14, 0, -0.03], 0.58, Math.PI * 1.06, 14);
    addMiniDuckOnHeadband(parent);
    return;
  }

  if (hat === 'straw_hat') {
    const strawMat = createMaterial('#FFFFFF', 0.84, 0, { map: getStrawWeaveTexture() });
    const ribbonColor = canonicalId === 'avatar_02_strawhat' ? '#7C694C' : '#5E7C52';
    addCylinder(parent, '#D8B589', [0, 0.585, -0.015], 0.18, 0.215, 0.135, 12, 0.84, [-0.06, 0, 0], strawMat);
    addCylinder(parent, '#D8B589', [0, 0.515, -0.015], 0.42, 0.42, 0.028, 14, 0.84, [-0.06, 0, 0], strawMat);
    addTorus(parent, ribbonColor, [0, 0.535, -0.015], 0.21, 0.02, [Math.PI / 2 - 0.06, 0, 0], 0.74);
    // Cute ribbon bow on side
    addBox(parent, ribbonColor, [0.21, 0.54, 0.04], [0.05, 0.035, 0.07], [0, 0.3, 0.2], 0.72);
    return;
  }

  if (hat === 'bamboo_hat') {
    const strawMat = createMaterial('#D8B589', 0.84, 0, { map: getStrawWeaveTexture() });
    addActorMesh(parent, new THREE.ConeGeometry(0.44, 0.2, 14), strawMat, [0, 0.57, -0.01], undefined, [-0.05, 0, 0]);
    addTorus(parent, '#5C4630', [0, 0.48, -0.01], 0.21, 0.012, [Math.PI / 2, 0, 0], 0.76);
    return;
  }

  if (hat === 'beret') {
    const beretColor = canonicalId === 'avatar_05_beret' ? '#C84B47' : topColor === '#FFFFFF' ? '#C84B47' : darkenHex(topColor, 0.88);
    const beretGroup = new THREE.Group();
    beretGroup.position.set(-0.045, 0.525, -0.015);
    beretGroup.rotation.set(-0.08, 0, 0.25);
    parent.add(beretGroup);
    addSphere(beretGroup, beretColor, [0, 0.025, 0], [0.245, 0.088, 0.225], 10, 0.78);
    addTorus(beretGroup, darkenHex(beretColor, 0.78), [0, -0.025, 0], 0.195, 0.018, [Math.PI / 2, 0, 0], 0.8);
    // Tiny stem on crown
    addCylinder(beretGroup, darkenHex(beretColor, 0.72), [0, 0.115, 0], 0.012, 0.015, 0.048, 6, 0.76, [0, 0, 0.15]);
    return;
  }

  if (hat === 'santa_hat') {
    addTorus(parent, '#FFFFFF', [0, 0.49, -0.01], 0.255, 0.042, [Math.PI / 2 - 0.06, 0, 0], 0.88);
    addActorMesh(parent, new THREE.ConeGeometry(0.22, 0.34, 10), createMaterial('#D63B3B', 0.76), [0.02, 0.64, -0.03], undefined, [-0.15, 0, -0.22]);
    addSphere(parent, '#FFFFFF', [0.1, 0.78, -0.07], [0.052, 0.052, 0.052], 7, 0.86);
    return;
  }

  if (hat === 'lion_hat') {
    const maneColor = '#E69B3A';
    const maneDeep = '#C97822';
    // Fluffy lion mane petals framing crown & sides
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 1.4 - Math.PI * 0.2;
      addSphere(parent, i % 2 === 0 ? maneColor : maneDeep, [Math.cos(angle) * 0.285, 0.3 + Math.sin(angle) * 0.25, -0.03], [0.095, 0.095, 0.085], 6, 0.82);
    }
    addSphere(parent, maneColor, [-0.21, 0.54, -0.02], [0.072, 0.072, 0.055], 6, 0.76);
    addSphere(parent, maneColor, [0.21, 0.54, -0.02], [0.072, 0.072, 0.055], 6, 0.76);
    addSphere(parent, '#FCD34D', [-0.21, 0.54, 0.015], [0.04, 0.04, 0.02], 5, 0.78);
    addSphere(parent, '#FCD34D', [0.21, 0.54, 0.015], [0.04, 0.04, 0.02], 5, 0.78);
    return;
  }

  if (hat === 'hanfu_hairpin') {
    const pinColor = '#F4D06F';
    const jadeColor = '#34D399';
    addCylinder(parent, pinColor, [0, 0.535, -0.07], 0.008, 0.008, 0.42, 6, 0.35, [0, 0, Math.PI * 0.42]);
    addSphere(parent, jadeColor, [-0.19, 0.59, -0.06], [0.032, 0.032, 0.032], 6, 0.32);
    addSphere(parent, '#FDA4AF', [0.19, 0.48, -0.06], [0.024, 0.038, 0.024], 6, 0.45);
    return;
  }

  if (hat === 'grad_cap') {
    addCylinder(parent, '#1F2A44', [0, 0.525, -0.01], 0.21, 0.23, 0.075, 10, 0.72);
    addBox(parent, '#1E293B', [0, 0.575, -0.01], [0.36, 0.022, 0.36], [0, Math.PI * 0.25, 0], 0.68);
    addSphere(parent, '#F5C542', [0, 0.592, -0.01], [0.022, 0.014, 0.022], 6, 0.4);
    addCylinder(parent, '#F5C542', [0.17, 0.51, 0.08], 0.01, 0.016, 0.14, 6, 0.5, [0, 0, -0.15]);
    return;
  }

  if (hat === 'top_hat') {
    addCylinder(parent, '#27272A', [0, 0.51, -0.01], 0.31, 0.31, 0.024, 12, 0.68);
    addCylinder(parent, '#27272A', [0, 0.64, -0.01], 0.185, 0.17, 0.24, 12, 0.68);
    addCylinder(parent, '#C83E4D', [0, 0.545, -0.01], 0.175, 0.175, 0.045, 12, 0.55);
    return;
  }

  if (hat === 'helmet') {
    addSphere(parent, topColor, [0, 0.34, -0.01], [0.31, 0.28, 0.295], 10, 0.35);
    addBox(parent, '#FFFFFF', [0, 0.56, 0.02], [0.055, 0.12, 0.32], [0.1, 0, 0], 0.32);
    addBox(parent, '#1E293B', [0, 0.33, 0.235], [0.32, 0.065, 0.09], [0, 0, 0], 0.24);
    return;
  }

  if (hat === 'imperial_crown') {
    addCylinder(parent, '#F5B82E', [0, 0.525, -0.01], 0.195, 0.21, 0.065, 10, 0.32, undefined, createMaterial('#F5B82E', 0.32, 0.35));
    addSphere(parent, '#DC2626', [0, 0.57, -0.01], [0.125, 0.09, 0.125], 8, 0.62);
    for (const [x, z, h, rz] of [
      [-0.14, 0.04, 0.12, 0.22],
      [0, 0.1, 0.16, 0],
      [0.14, 0.04, 0.12, -0.22],
    ]) {
      addActorMesh(parent, new THREE.ConeGeometry(0.042, h, 5), createMaterial('#F5B82E', 0.3, 0.38), [x, 0.605, z], undefined, [0, 0, rz]);
    }
    addSphere(parent, '#EF4444', [0, 0.555, 0.17], [0.024, 0.028, 0.016], 6, 0.22);
    return;
  }

  if (hat === 'sun_crown') {
    addTorus(parent, '#F59E0B', [0, 0.535, -0.01], 0.19, 0.018, [Math.PI / 2, 0, 0], 0.32);
    for (let i = 0; i < 7; i += 1) {
      const a = -0.9 + (i / 6) * 1.8;
      addActorMesh(
        parent,
        new THREE.ConeGeometry(0.032, i === 3 ? 0.16 : 0.115, 4),
        createMaterial('#FBBF24', 0.28, 0.35),
        [Math.sin(a) * 0.18, 0.605, Math.cos(a) * 0.14 - 0.01],
        undefined,
        [0.15, 0, -a * 0.35]
      );
    }
    addSphere(parent, '#F97316', [0, 0.565, 0.15], [0.026, 0.026, 0.016], 6, 0.24);
    return;
  }

  if (hat === 'moon_crown') {
    addTorus(parent, '#C4B5FD', [0, 0.53, -0.01], 0.19, 0.015, [Math.PI / 2, 0, 0], 0.32);
    addTorus(parent, '#FDE68A', [0, 0.625, 0.11], 0.068, 0.016, [0, 0, -Math.PI * 0.65], 0.28, Math.PI * 1.35, 10);
    addSphere(parent, '#A78BFA', [0, 0.56, 0.16], [0.022, 0.022, 0.014], 6, 0.22);
    return;
  }

  if (hat === 'ice_crown') {
    addTorus(parent, '#BAE6FD', [0, 0.53, -0.01], 0.19, 0.015, [Math.PI / 2, 0, 0], 0.25);
    for (const [x, z, h] of [
      [-0.13, 0.06, 0.11],
      [-0.065, 0.12, 0.14],
      [0, 0.145, 0.175],
      [0.065, 0.12, 0.14],
      [0.13, 0.06, 0.11],
    ]) {
      addActorMesh(parent, new THREE.ConeGeometry(0.028, h, 4), createMaterial('#7DD3FC', 0.2, 0.2), [x, 0.59, z]);
    }
    return;
  }

  if (hat === 'laurel_crown') {
    for (let i = 0; i < 8; i += 1) {
      const side = i < 4 ? -1 : 1;
      const idx = i % 4;
      const angle = 0.25 + idx * 0.48;
      addSphere(
        parent,
        idx % 2 === 0 ? '#65A30D' : '#84CC16',
        [side * Math.sin(angle) * 0.23, 0.51 + idx * 0.015, Math.cos(angle) * 0.19 - 0.02],
        [0.052, 0.024, 0.028],
        5,
        0.6,
        [0, 0, side * -0.45]
      );
    }
    return;
  }

  if (hat === 'shell_crown') {
    addTorus(parent, '#FDE68A', [0, 0.525, -0.01], 0.195, 0.015, [Math.PI / 2, 0, 0], 0.38);
    for (const [x, z, color, s] of [
      [-0.1, 0.13, '#F9A8D4', 0.055],
      [0, 0.165, '#93C5FD', 0.072],
      [0.1, 0.13, '#F9A8D4', 0.055],
    ] as const) {
      addSphere(parent, color, [x, 0.57, z], [s, s * 1.15, 0.022], 6, 0.45);
    }
    addSphere(parent, '#FFFFFF', [0, 0.545, 0.18], [0.024, 0.024, 0.02], 6, 0.2);
    return;
  }

  if (hat === 'crown') {
    addCylinder(parent, '#F5C542', [0, 0.535, -0.01], 0.175, 0.19, 0.055, 10, 0.34, undefined, createMaterial('#F5C542', 0.34, 0.32));
    for (const [x, z] of [
      [-0.12, 0.07],
      [0, 0.135],
      [0.12, 0.07],
      [-0.08, -0.09],
      [0.08, -0.09],
    ]) {
      addActorMesh(parent, new THREE.ConeGeometry(0.04, 0.12, 5), createMaterial('#F5C542', 0.34, 0.32), [x, 0.605, z]);
    }
    addSphere(parent, '#FB7185', [0, 0.545, 0.168], [0.02, 0.02, 0.014], 5, 0.22);
    return;
  }

  if (hat === 'flower_crown') {
    const palette = ['#FDA4AF', '#FDE68A', '#C4B5FD', '#93C5FD', '#F9A8D4', '#A7F3D0'];
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      addSphere(parent, palette[i], [Math.cos(a) * 0.215, 0.535, Math.sin(a) * 0.185 - 0.015], [0.055, 0.042, 0.045], 6, 0.68);
    }
    return;
  }

  if (hat === 'flower') {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      addSphere(parent, topColor, [0.19 + Math.cos(a) * 0.048, 0.51 + Math.sin(a) * 0.042, 0.07], [0.036, 0.036, 0.022], 5, 0.68);
    }
    addSphere(parent, '#F8C24A', [0.19, 0.51, 0.09], [0.025, 0.025, 0.018], 5, 0.5);
    return;
  }

  if (hat === 'witch_hat') {
    const witchColor = topColor === '#FFFFFF' ? '#4C1D95' : darkenHex(topColor, 0.65);
    addCylinder(parent, witchColor, [0, 0.51, -0.01], 0.36, 0.36, 0.03, 12, 0.78);
    addActorMesh(parent, new THREE.ConeGeometry(0.185, 0.34, 10), createMaterial(witchColor, 0.76), [0, 0.68, -0.02], undefined, [-0.08, 0, -0.08]);
    addTorus(parent, '#F59E0B', [0, 0.54, -0.01], 0.175, 0.016, [Math.PI / 2, 0, 0], 0.58);
    return;
  }

  if (hat === 'bunny_ears') {
    const earColor = '#FFFFFF';
    for (const side of [-1, 1]) {
      addSphere(parent, earColor, [side * 0.11, 0.66, -0.02], [0.052, 0.185, 0.042], 7, 0.76, [0, 0, side * -0.1]);
      addSphere(parent, '#FDA4AF', [side * 0.11, 0.655, 0.015], [0.026, 0.13, 0.014], 5, 0.8, [0, 0, side * -0.1]);
    }
    return;
  }

  if (hat === 'bear_ears') {
    const bearColor = '#C68B59';
    for (const side of [-1, 1]) {
      addSphere(parent, bearColor, [side * 0.21, 0.525, -0.02], [0.075, 0.075, 0.055], 6, 0.78);
      addSphere(parent, '#F5D0A9', [side * 0.21, 0.525, 0.02], [0.042, 0.042, 0.018], 5, 0.82);
    }
    return;
  }

  if (hat === 'ribbon') {
    const bowColor = topColor === '#FFFFFF' ? '#FB7185' : topColor;
    addTorus(parent, bowColor, [0, 0.285, 0.02], 0.285, 0.016, [0.12, 0, -0.03], 0.66, Math.PI * 1.05, 12);
    addSphere(parent, bowColor, [-0.055, 0.565, 0.03], [0.065, 0.042, 0.028], 6, 0.66, [0, 0, 0.22]);
    addSphere(parent, bowColor, [0.055, 0.565, 0.03], [0.065, 0.042, 0.028], 6, 0.66, [0, 0, -0.22]);
    addSphere(parent, darkenHex(bowColor, 0.8), [0, 0.562, 0.04], [0.024, 0.024, 0.022], 5, 0.64);
    return;
  }

  if (hat === 'headband') {
    addTorus(parent, topColor, [0, 0.29, 0.06], 0.278, 0.02, [0.28, 0, -0.02], 0.72, Math.PI * 1.06, 12);
    return;
  }

  if (hat === 'beanie') {
    addSphere(parent, topColor, [0, 0.42, -0.02], [0.275, 0.175, 0.245], 10, 0.84);
    addTorus(parent, darkenHex(topColor, 0.84), [0, 0.46, -0.01], 0.265, 0.03, [Math.PI / 2 - 0.12, 0, 0], 0.84);
    addSphere(parent, '#FFF7ED', [0, 0.61, -0.03], [0.05, 0.05, 0.05], 6, 0.86);
    return;
  }

  if (hat === 'hoodie') {
    addSphere(parent, topColor, [0, 0.34, -0.045], [0.315, 0.275, 0.275], 10, 0.82);
    return;
  }

  if (hat === 'bonnet') {
    addSphere(parent, '#FFF7F9', [0, 0.35, -0.04], [0.31, 0.24, 0.23], 10, 0.82);
    addTorus(parent, topColor, [0, 0.3, 0.11], 0.28, 0.024, [0.16, 0, -0.03], 0.78, Math.PI * 1.1, 12);
    return;
  }

  if (hat === 'chef_hat') {
    addCylinder(parent, '#FFFFFF', [0, 0.525, -0.01], 0.21, 0.22, 0.075, 10, 0.78);
    addSphere(parent, '#FFFFFF', [0, 0.625, -0.01], [0.23, 0.125, 0.21], 9, 0.82);
    return;
  }

  if (hat === 'detective_hat') {
    addCylinder(parent, '#8C6239', [0, 0.51, -0.01], 0.3, 0.3, 0.026, 12, 0.8);
    addCylinder(parent, '#8C6239', [0, 0.575, -0.01], 0.175, 0.2, 0.12, 10, 0.8);
    addTorus(parent, '#4A321F', [0, 0.53, -0.01], 0.195, 0.015, [Math.PI / 2, 0, 0], 0.76);
    return;
  }

  if (hat === 'pirate_hat') {
    addCylinder(parent, '#1F2937', [0, 0.535, -0.01], 0.34, 0.25, 0.11, 10, 0.76);
    addBox(parent, '#F5C542', [0, 0.555, 0.225], [0.1, 0.04, 0.02], [0, 0, 0], 0.45);
    addSphere(parent, '#FFFDF7', [0, 0.555, 0.238], [0.026, 0.026, 0.014], 6, 0.6);
    return;
  }

  if (hat === 'pilot_cap') {
    addSphere(parent, '#7C4D2B', [0, 0.4, -0.02], [0.29, 0.2, 0.26], 10, 0.78);
    addSphere(parent, '#7C4D2B', [-0.26, 0.22, -0.01], [0.055, 0.11, 0.075], 6, 0.78);
    addSphere(parent, '#7C4D2B', [0.26, 0.22, -0.01], [0.055, 0.11, 0.075], 6, 0.78);
    addBox(parent, '#38BDF8', [-0.075, 0.44, 0.215], [0.09, 0.055, 0.03], [0, 0.15, 0], 0.25);
    addBox(parent, '#38BDF8', [0.075, 0.44, 0.215], [0.09, 0.055, 0.03], [0, -0.15, 0], 0.25);
    return;
  }

  if (hat === 'visor') {
    addTorus(parent, topColor, [0, 0.44, 0.02], 0.26, 0.024, [Math.PI / 2 - 0.12, 0, 0], 0.7);
    addBox(parent, topColor, [0, 0.445, 0.24], [0.29, 0.026, 0.12], [0.12, 0, 0], 0.68);
    return;
  }

  if (hat === 'cap') {
    addSphere(parent, topColor, [0, 0.44, -0.02], [0.265, 0.15, 0.24], 10, 0.74);
    addBox(parent, darkenHex(topColor, 0.85), [0, 0.43, 0.24], [0.27, 0.026, 0.13], [0.1, 0, 0], 0.72);
    return;
  }

  if (hat === 'goggles') {
    addTorus(parent, '#475569', [0, 0.43, 0], 0.265, 0.02, [Math.PI / 2, 0, 0], 0.68);
    addBox(parent, '#334155', [-0.08, 0.43, 0.245], [0.095, 0.058, 0.028], [0, 0.16, 0], 0.45);
    addBox(parent, '#334155', [0.08, 0.43, 0.245], [0.095, 0.058, 0.028], [0, -0.16, 0], 0.45);
    addSphere(parent, '#38BDF8', [-0.08, 0.43, 0.258], [0.034, 0.022, 0.01], 6, 0.2);
    addSphere(parent, '#38BDF8', [0.08, 0.43, 0.258], [0.034, 0.022, 0.01], 6, 0.2);
    return;
  }

  if (hat === 'halo') {
    addActorMesh(
      parent,
      new THREE.TorusGeometry(0.215, 0.016, 5, 16),
      createMaterial('#FDE047', 0.25, 0.2, { emissive: '#FACC15', emissiveIntensity: 0.45 }),
      [0, 0.65, -0.01],
      undefined,
      [Math.PI / 2, 0, 0]
    );
    return;
  }

  if (hat === 'headphones') {
    addTorus(parent, '#4F46E5', [0, 0.25, 0], 0.305, 0.024, [0, 0, -0.02], 0.48, Math.PI * 1.04, 12);
    addSphere(parent, '#EC4899', [-0.305, 0.22, 0], [0.048, 0.085, 0.068], 7, 0.45);
    addSphere(parent, '#38BDF8', [0.305, 0.22, 0], [0.048, 0.085, 0.068], 7, 0.45);
    return;
  }

  if (hat === 'glasses' || hat === 'shades') {
    addGlasses(parent, hat === 'shades' ? '#1E293B' : '#5A4638', hat === 'shades');
    return;
  }

  if (hat === 'astronaut_helmet') {
    addTorus(parent, '#E2E8F0', [0, 0.03, 0], 0.23, 0.036, [Math.PI / 2, 0, 0], 0.45);
    addActorMesh(
      parent,
      new THREE.SphereGeometry(1, 10, 7),
      createMaterial('#BAE6FD', 0.16, 0.12, { transparent: true, opacity: 0.38 }),
      [0, 0.25, 0.01],
      [0.33, 0.31, 0.31]
    );
    return;
  }

  if (hat === 'horns') {
    const hornColor = '#F59E0B';
    addActorMesh(parent, new THREE.ConeGeometry(0.046, 0.16, 6), createMaterial(hornColor, 0.55), [-0.14, 0.56, 0.02], undefined, [0.1, 0, 0.38]);
    addActorMesh(parent, new THREE.ConeGeometry(0.046, 0.16, 6), createMaterial(hornColor, 0.55), [0.14, 0.56, 0.02], undefined, [0.1, 0, -0.38]);
    void hairColor;
    return;
  }

  if (hat === 'leaf') {
    addCylinder(parent, '#4D7C0F', [0.02, 0.57, 0], 0.01, 0.012, 0.09, 5, 0.68, [0, 0, -0.15]);
    addSphere(parent, '#65A30D', [0.08, 0.61, 0.02], [0.068, 0.022, 0.038], 6, 0.62, [0.2, 0, 0.3]);
    addSphere(parent, '#84CC16', [-0.04, 0.6, -0.01], [0.052, 0.018, 0.03], 5, 0.62, [-0.1, 0, -0.35]);
    return;
  }

  addSphere(parent, topColor, [0, 0.48, -0.01], [0.25, 0.11, 0.21], 9, 0.78);
}

function addClassicOutfit(bodyGroup: THREE.Group, canonicalId: string): void {
  if (canonicalId === 'avatar_01_overalls') {
    // Denim blue overalls: bib, pocket, twin straps, 2 bright yellow buttons, pelvis
    const denim = '#5C88B8';
    const denimDeep = '#4A74A3';
    addCylinder(bodyGroup, denim, [0, 0.425, 0], 0.172, 0.184, 0.15, 12, 0.76);
    addBox(bodyGroup, denim, [0, 0.585, 0.128], [0.22, 0.18, 0.032], [0, 0, 0], 0.74);
    addBox(bodyGroup, denimDeep, [0, 0.575, 0.146], [0.115, 0.085, 0.012], [0, 0, 0], 0.76);
    addBox(bodyGroup, denim, [0, 0.54, -0.125], [0.21, 0.16, 0.03], [0, 0, 0], 0.74);
    // Twin shoulder straps
    for (const side of [-1, 1]) {
      addBox(bodyGroup, denim, [side * 0.088, 0.705, 0.06], [0.038, 0.15, 0.025], [-0.35, 0, 0], 0.74);
      addBox(bodyGroup, denim, [side * 0.088, 0.68, -0.07], [0.038, 0.18, 0.025], [0.3, 0, 0], 0.74);
      // Bright yellow buttons (#F5C542)
      addSphere(bodyGroup, '#F5C542', [side * 0.088, 0.662, 0.146], [0.019, 0.019, 0.012], 6, 0.42);
    }
    return;
  }

  if (canonicalId === 'avatar_02_strawhat') {
    // Mint-green hoodie collar, drawstrings, kangaroo pocket, white hem peek & slate pleated skirt
    addTorus(bodyGroup, '#8FC9A3', [0, 0.745, -0.015], 0.145, 0.038, [Math.PI / 2 + 0.15, 0, 0], 0.78);
    addBox(bodyGroup, '#80BA94', [0, 0.515, 0.132], [0.18, 0.095, 0.02], [0, 0, 0], 0.78);
    addCylinder(bodyGroup, '#F5F2EB', [-0.042, 0.655, 0.142], 0.007, 0.007, 0.095, 5, 0.7);
    addCylinder(bodyGroup, '#F5F2EB', [0.042, 0.655, 0.142], 0.007, 0.007, 0.095, 5, 0.7);
    // White hem peek under hoodie (cleanly nested without Z-fighting)
    addCylinder(bodyGroup, '#FFFFFF', [0, 0.422, 0], 0.168, 0.174, 0.032, 12, 0.78);
    // Slate blue-grey pleated skirt (#607A96)
    const skirtMat = createMaterial('#FFFFFF', 0.78, 0, { map: getPleatedSkirtTexture('#607A96') });
    addCylinder(bodyGroup, '#607A96', [0, 0.33, 0], 0.164, 0.25, 0.165, 14, 0.78, undefined, skirtMat);
    return;
  }

  if (canonicalId === 'avatar_03_sunny') {
    // Bright sunflower-yellow open zip jacket over white inner tee + vertical zipper seam + side pockets + khaki shorts pelvis
    addBox(bodyGroup, '#FFFFFF', [0, 0.585, 0.125], [0.1, 0.27, 0.025], [0, 0, 0], 0.78);
    addBox(bodyGroup, '#D9A526', [-0.052, 0.585, 0.138], [0.012, 0.27, 0.01], [0, 0, 0], 0.58);
    addBox(bodyGroup, '#D9A526', [0.052, 0.585, 0.138], [0.012, 0.27, 0.01], [0, 0, 0], 0.58);
    addTorus(bodyGroup, '#F5C542', [0, 0.74, -0.01], 0.14, 0.034, [Math.PI / 2 + 0.18, 0, 0], 0.76);
    addBox(bodyGroup, '#E3B234', [-0.115, 0.51, 0.128], [0.068, 0.08, 0.016], [0, 0, 0.15], 0.74);
    addBox(bodyGroup, '#E3B234', [0.115, 0.51, 0.128], [0.068, 0.08, 0.016], [0, 0, -0.15], 0.74);
    addCylinder(bodyGroup, '#C7A274', [0, 0.405, 0], 0.168, 0.178, 0.12, 12, 0.78);
    return;
  }

  if (canonicalId === 'avatar_04_strawberry') {
    // Coral bodice white collar, buttons, small red bow + flared strawberry polka-dot skirt
    addSphere(bodyGroup, '#FFFFFF', [-0.062, 0.725, 0.105], [0.055, 0.02, 0.042], 6, 0.74, [0.25, 0, 0.25]);
    addSphere(bodyGroup, '#FFFFFF', [0.062, 0.725, 0.105], [0.055, 0.02, 0.042], 6, 0.74, [0.25, 0, -0.25]);
    addSphere(bodyGroup, '#D9434E', [-0.028, 0.715, 0.132], [0.028, 0.016, 0.012], 5, 0.65, [0, 0, 0.28]);
    addSphere(bodyGroup, '#D9434E', [0.028, 0.715, 0.132], [0.028, 0.016, 0.012], 5, 0.65, [0, 0, -0.28]);
    addSphere(bodyGroup, '#FFFFFF', [0, 0.64, 0.145], [0.012, 0.012, 0.008], 5, 0.55);
    addSphere(bodyGroup, '#FFFFFF', [0, 0.585, 0.152], [0.012, 0.012, 0.008], 5, 0.55);
    // Flared cream-white skirt with crisp strawberry polka-dot CanvasTexture + lace hem
    const skirtMat = createMaterial('#FFFFFF', 0.76, 0, { map: getStrawberrySkirtTexture() });
    addCylinder(bodyGroup, '#FBF7F2', [0, 0.365, 0], 0.162, 0.295, 0.23, 14, 0.76, undefined, skirtMat);
    return;
  }

  if (canonicalId === 'avatar_05_beret') {
    // Terracotta Fair-Isle collar + espresso-brown pants pelvis (NO hip box!)
    addTorus(bodyGroup, '#D96B43', [0, 0.745, 0], 0.115, 0.026, [Math.PI / 2, 0, 0], 0.8);
    addCylinder(bodyGroup, '#5A4035', [0, 0.405, 0], 0.168, 0.175, 0.12, 12, 0.78);
    return;
  }

  if (canonicalId === 'avatar_06_sailor') {
    // Deep navy sailor collar + white stripe trim + crisp bright red bow tie + navy shorts pelvis
    addBox(bodyGroup, '#3D5A88', [0, 0.695, -0.105], [0.22, 0.125, 0.025], [0.18, 0, 0], 0.74);
    addBox(bodyGroup, '#FFFFFF', [0, 0.64, -0.116], [0.21, 0.015, 0.01], [0.18, 0, 0], 0.74);
    for (const side of [-1, 1]) {
      addBox(bodyGroup, '#3D5A88', [side * 0.072, 0.695, 0.075], [0.068, 0.125, 0.058], [0.3, 0, side * 0.45], 0.74);
      addBox(bodyGroup, '#FFFFFF', [side * 0.075, 0.688, 0.102], [0.014, 0.115, 0.01], [0.3, 0, side * 0.45], 0.74);
    }
    // Bright red bow tie (#E35B5B) with bow wings + knot + tails
    addSphere(bodyGroup, '#E35B5B', [0, 0.642, 0.132], [0.02, 0.02, 0.016], 5, 0.62);
    addSphere(bodyGroup, '#E35B5B', [-0.036, 0.648, 0.13], [0.034, 0.022, 0.014], 5, 0.65, [0, 0, 0.2]);
    addSphere(bodyGroup, '#E35B5B', [0.036, 0.648, 0.13], [0.034, 0.022, 0.014], 5, 0.65, [0, 0, -0.2]);
    addBox(bodyGroup, '#E35B5B', [-0.022, 0.59, 0.138], [0.022, 0.075, 0.012], [0, 0, -0.24], 0.68);
    addBox(bodyGroup, '#E35B5B', [0.022, 0.59, 0.138], [0.022, 0.075, 0.012], [0, 0, 0.24], 0.68);
    addCylinder(bodyGroup, '#3D5A88', [0, 0.405, 0], 0.168, 0.178, 0.12, 12, 0.76);
  }
}

function addV2Outfit(bodyGroup: THREE.Group, canonicalId: string, skin: V2AvatarSkin, topColor: string, bottomColor: string): void {
  const isSkirt = isSkirtOrDressSkin(canonicalId, skin);
  if (isSkirt) {
    const skirtMat = createMaterial('#FFFFFF', 0.78, 0, { map: getPleatedSkirtTexture(bottomColor) });
    addCylinder(bodyGroup, bottomColor, [0, 0.34, 0], 0.168, 0.275, 0.2, 12, 0.78, undefined, skirtMat);
    addTorus(bodyGroup, topColor, [0, 0.44, 0], 0.168, 0.018, [Math.PI / 2, 0, 0], 0.74);
  } else {
    addCylinder(bodyGroup, bottomColor, [0, 0.405, 0], 0.168, 0.178, 0.12, 10, 0.78);
    addTorus(bodyGroup, darkenHex(bottomColor, 0.78), [0, 0.445, 0], 0.168, 0.015, [Math.PI / 2, 0, 0], 0.76);
  }
  // Clean collar trim
  addTorus(bodyGroup, '#FFFFFF', [0, 0.745, 0.008], 0.102, 0.018, [Math.PI / 2 + 0.1, 0, 0], 0.76);
}

function addLegAndShoe(
  legPivot: THREE.Group,
  canonicalId: string,
  skin: V2AvatarSkin,
  skinColor: string,
  topColor: string,
  bottomColor: string
): void {
  // Leg pivot is at y = 0.36; ground Y=0.0 corresponds to local y = -0.36
  const isSkirt = isSkirtOrDressSkin(canonicalId, skin);
  const isShorts = isShortsSkin(canonicalId, skin);
  const showBareLegs = isSkirt || isShorts;

  if (canonicalId === 'avatar_01_overalls') {
    // Denim leg + cuffed denim hem + bare ankle peek + white sock + bright yellow sneakers
    addCapsule(legPivot, '#5C88B8', [0, -0.095, 0], 0.06, 0.12, [1, 1, 0.92], 0.76);
    addCylinder(legPivot, '#4A74A3', [0, -0.172, 0], 0.066, 0.066, 0.032, 8, 0.78);
    addCylinder(legPivot, skinColor, [0, -0.205, 0], 0.044, 0.044, 0.04, 8, 0.74);
    addCylinder(legPivot, '#FFFFFF', [0, -0.242, 0], 0.048, 0.046, 0.042, 8, 0.76);
    // Bright yellow sneakers (#E8B93C)
    addCylinder(legPivot, '#E8B93C', [0, -0.28, 0], 0.056, 0.058, 0.055, 8, 0.66);
    addSphere(legPivot, '#E8B93C', [0, -0.308, 0.028], [0.064, 0.048, 0.092], 6, 0.64);
    addCylinder(legPivot, '#FAF6EB', [0, -0.348, 0.028], 0.068, 0.07, 0.024, 8, 0.72);
    return;
  }

  if (canonicalId === 'avatar_05_beret') {
    // Espresso-brown pants with cuffed hem + dark brown boots (#4A352C)
    addCapsule(legPivot, '#5A4035', [0, -0.105, 0], 0.06, 0.14, [1, 1, 0.92], 0.78);
    addCylinder(legPivot, '#735649', [0, -0.202, 0], 0.066, 0.066, 0.034, 8, 0.8);
    addCylinder(legPivot, '#4A352C', [0, -0.265, 0], 0.058, 0.058, 0.075, 8, 0.7);
    addSphere(legPivot, '#4A352C', [0, -0.308, 0.028], [0.065, 0.048, 0.094], 6, 0.68);
    addBox(legPivot, '#33241D', [0, -0.348, 0.028], [0.125, 0.024, 0.178], [0, 0, 0], 0.74);
    return;
  }

  if (showBareLegs) {
    if (isShorts) {
      addCylinder(legPivot, bottomColor, [0, -0.055, 0], 0.068, 0.066, 0.1, 8, 0.78);
    }
    addCapsule(legPivot, skinColor, [0, -0.13, 0], 0.046, 0.14, [1, 1, 0.92], 0.74);
  } else {
    addCapsule(legPivot, bottomColor, [0, -0.115, 0], 0.058, 0.15, [1, 1, 0.92], 0.78);
  }

  // White sock
  addCylinder(legPivot, '#FFFFFF', [0, -0.245, 0], 0.049, 0.047, 0.055, 8, 0.78);

  if (canonicalId === 'avatar_02_strawhat') {
    // Warm brown loafers (#8A6247)
    addSphere(legPivot, '#8A6247', [0, -0.308, 0.028], [0.064, 0.046, 0.092], 6, 0.66);
    addBox(legPivot, '#6E4C36', [0, -0.278, 0.036], [0.068, 0.014, 0.03], [0, 0, 0], 0.66);
    addBox(legPivot, '#EAE0D0', [0, -0.348, 0.028], [0.124, 0.024, 0.175], [0, 0, 0], 0.76);
  } else if (canonicalId === 'avatar_03_sunny') {
    // Warm brown sneakers (#8F6A4A) + white sole & laces
    addSphere(legPivot, '#8F6A4A', [0, -0.308, 0.028], [0.064, 0.048, 0.094], 6, 0.68);
    addBox(legPivot, '#FFFFFF', [0, -0.282, 0.04], [0.055, 0.012, 0.045], [-0.25, 0, 0], 0.68);
    addBox(legPivot, '#FFFFFF', [0, -0.348, 0.028], [0.126, 0.024, 0.18], [0, 0, 0], 0.74);
  } else if (canonicalId === 'avatar_04_strawberry') {
    // Coral-red Mary Jane shoes (#E36868)
    addSphere(legPivot, '#E36868', [0, -0.308, 0.028], [0.063, 0.046, 0.09], 6, 0.62);
    addBox(legPivot, '#E36868', [0, -0.276, 0.018], [0.088, 0.014, 0.02], [0, 0, 0], 0.62);
    addBox(legPivot, '#5A3333', [0, -0.348, 0.028], [0.12, 0.024, 0.172], [0, 0, 0], 0.74);
  } else if (canonicalId === 'avatar_06_sailor') {
    // Navy-and-white sneakers
    addSphere(legPivot, '#3D5A88', [0, -0.308, 0.024], [0.063, 0.047, 0.086], 6, 0.66);
    addSphere(legPivot, '#FFFFFF', [0, -0.314, 0.072], [0.048, 0.032, 0.04], 5, 0.66);
    addBox(legPivot, '#FFFFFF', [0, -0.348, 0.028], [0.126, 0.024, 0.178], [0, 0, 0], 0.74);
  } else {
    // V2 clean stylized sneakers accented with topColor
    const shoeColor = bottomColor === '#FFFFFF' ? topColor : darkenHex(bottomColor, 0.85);
    addSphere(legPivot, shoeColor, [0, -0.308, 0.026], [0.063, 0.046, 0.09], 6, 0.66);
    addBox(legPivot, '#FFFFFF', [0, -0.348, 0.028], [0.124, 0.024, 0.176], [0, 0, 0], 0.74);
  }
}

function addArmLimb(
  armPivot: THREE.Group,
  sideSign: number,
  canonicalId: string,
  skin: V2AvatarSkin,
  skinColor: string,
  topColor: string
): void {
  const armTilt = new THREE.Group();
  armTilt.rotation.z = sideSign * 0.16;
  armPivot.add(armTilt);

  const isLongSleeve = isLongSleeveSkin(canonicalId, skin);
  if (canonicalId === 'avatar_04_strawberry') {
    // Cute coral-pink puff short sleeve with white ruffle cuff seamlessly joined at shoulder
    addSphere(armTilt, topColor, [0, -0.028, 0], [0.068, 0.07, 0.065], 6, 0.76);
    addTorus(armTilt, '#FFFFFF', [0, -0.088, 0], 0.048, 0.012, [Math.PI / 2, 0, 0], 0.76);
    addCapsule(armTilt, skinColor, [0, -0.185, 0.01], 0.042, 0.13, [1, 1, 0.9], 0.72);
    addSphere(armTilt, skinColor, [0, -0.285, 0.02], [0.05, 0.05, 0.044], 6, 0.68);
    return;
  }

  // Smooth rounded shoulder cap joining sleeve seamlessly into torso
  addSphere(armTilt, topColor, [0, -0.012, 0], [0.062, 0.06, 0.058], 6, 0.76);

  if (isLongSleeve) {
    addCapsule(armTilt, topColor, [0, -0.105, 0], 0.057, 0.155, [1, 1, 0.9], 0.76);
    addCylinder(armTilt, darkenHex(topColor, 0.88), [0, -0.215, 0], 0.052, 0.048, 0.03, 8, 0.76);
    addSphere(armTilt, skinColor, [0, -0.265, 0.015], [0.05, 0.05, 0.045], 6, 0.68);
  } else {
    addCapsule(armTilt, topColor, [0, -0.055, 0], 0.059, 0.072, [1, 1, 0.9], 0.76);
    if (canonicalId === 'avatar_06_sailor') {
      // Navy + white sailor sleeve cuff
      addCylinder(armTilt, '#3D5A88', [0, -0.11, 0], 0.056, 0.056, 0.022, 8, 0.74);
    }
    addCapsule(armTilt, skinColor, [0, -0.185, 0.01], 0.042, 0.125, [1, 1, 0.9], 0.72);
    addSphere(armTilt, skinColor, [0, -0.285, 0.02], [0.05, 0.05, 0.044], 6, 0.68);
  }
}

function addAuraExtras(
  root: THREE.Group,
  bodyGroup: THREE.Group,
  headPivot: THREE.Group,
  skin: V2AvatarSkin,
  color: string
): THREE.Mesh | null {
  const auraName = skin.aura.toLowerCase();
  const shouldShowAura = auraName !== 'none' || skin.rarity === 'SSR' || skin.rarity === 'UR';
  if (!shouldShowAura) return null;

  const auraRing = createAuraRing(color, 0.48);
  root.add(auraRing);

  if (auraName === 'cyber_wings') {
    for (const side of [-1, 1]) {
      addBox(bodyGroup, '#38BDF8', [side * 0.25, 0.68, -0.15], [0.22, 0.08, 0.02], [0.1, 0, side * 0.45], 0.3);
      addBox(bodyGroup, '#EC4899', [side * 0.22, 0.56, -0.15], [0.17, 0.06, 0.02], [0.1, 0, side * 0.25], 0.3);
    }
  } else if (auraName === 'wings') {
    for (const side of [-1, 1]) {
      addSphere(bodyGroup, '#FFFDF7', [side * 0.26, 0.66, -0.15], [0.14, 0.22, 0.032], 6, 0.6, [0, side * 0.25, side * 0.35]);
    }
  } else if (auraName === 'cape') {
    const capeColor = skin.bottom === '#FFFFFF' ? skin.top : skin.bottom;
    addActorMesh(
      bodyGroup,
      new THREE.CylinderGeometry(0.14, 0.28, 0.44, 8, 1, true, Math.PI * 0.68, Math.PI * 0.64),
      createMaterial(capeColor, 0.78, 0, { side: THREE.DoubleSide }),
      [0, 0.52, -0.06]
    );
  } else if (auraName === 'ribbon_aura') {
    addTorus(bodyGroup, '#F9A8D4', [0, 0.56, -0.02], 0.34, 0.016, [0.45, 0.3, 0.2], 0.62);
    addTorus(bodyGroup, '#FDE68A', [0, 0.66, -0.02], 0.31, 0.014, [-0.4, -0.25, -0.2], 0.62);
  } else if (auraName === 'halo_ring') {
    if (!skin.hat.toLowerCase().includes('halo')) {
      addActorMesh(
        headPivot,
        new THREE.TorusGeometry(0.22, 0.014, 4, 14),
        createMaterial('#FDE047', 0.25, 0.2, { emissive: '#FACC15', emissiveIntensity: 0.4 }),
        [0, 0.67, -0.01],
        undefined,
        [Math.PI / 2, 0, 0]
      );
    }
  } else if (auraName === 'rainbow_trail') {
    const rainbowColors = ['#FB7185', '#FBBF24', '#34D399', '#38BDF8', '#A78BFA'];
    rainbowColors.forEach((rc, idx) => {
      addSphere(root, rc, [Math.cos(idx * 1.25) * 0.44, 0.24 + idx * 0.14, -0.26 - idx * 0.04], [0.036, 0.036, 0.036], 5, 0.45);
    });
  } else if (auraName === 'lantern') {
    addCylinder(root, '#EF4444', [0.46, 0.76, 0.08], 0.055, 0.055, 0.11, 8, 0.45, undefined, createMaterial('#EF4444', 0.45, 0, { emissive: '#F97316', emissiveIntensity: 0.55 }));
    addCylinder(root, '#F59E0B', [0.46, 0.825, 0.08], 0.042, 0.042, 0.018, 8, 0.4);
    addCylinder(root, '#F59E0B', [0.46, 0.695, 0.08], 0.042, 0.042, 0.018, 8, 0.4);
  } else if (auraName === 'petal_aura') {
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      addSphere(root, i % 2 === 0 ? '#FDA4AF' : '#FBCFE8', [Math.cos(a) * 0.48, 0.42 + (i % 2) * 0.24, Math.sin(a) * 0.48], [0.038, 0.018, 0.026], 5, 0.65, [0.3, a, 0.2]);
    }
  } else if (auraName === 'music_aura') {
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const nx = Math.cos(a) * 0.48;
      const nz = Math.sin(a) * 0.48;
      const ny = 0.52 + i * 0.14;
      addSphere(root, '#A855F7', [nx, ny, nz], [0.028, 0.022, 0.022], 5, 0.45);
      addCylinder(root, '#A855F7', [nx + 0.02, ny + 0.045, nz], 0.006, 0.006, 0.08, 5, 0.45);
    }
  } else if (auraName === 'sparkles' || auraName === 'floating_stars') {
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      addStar(root, i % 2 === 0 ? '#FFF5A8' : color, [Math.cos(a) * 0.48, 0.45 + (i % 2) * 0.22, Math.sin(a) * 0.48], 0.04, 0.48);
    }
  }

  return auraRing;
}

export function buildAvatarProceduralRig(avatarId: string, baseGlbId: string): ProceduralAvatarRig3D {
  const skin = resolveSkin(avatarId);
  const canonicalId = skin.id;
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
  leftArmPivot.position.set(0.172, 0.695, 0);
  rightArmPivot.position.set(-0.172, 0.695, 0);
  leftLegPivot.position.set(0.092, 0.36, 0);
  rightLegPivot.position.set(-0.092, 0.36, 0);
  propGroup.position.set(0, 0.82, 0.34);
  propGroup.visible = false;

  const skinColor = skin.skin || '#FFE1C6';
  const hairColor = skin.hair || '#8C583B';
  const topColor = skin.top || '#FFFFFF';
  const bottomColor = skin.bottom || '#5C88B8';

  // Torso (tailored rounded chibi torso; Fair-Isle CanvasTexture for avatar_05_beret)
  if (canonicalId === 'avatar_05_beret') {
    const sweaterMat = createMaterial('#FFFFFF', 0.82, 0, { map: getFairIsleSweaterTexture() });
    addCylinder(bodyGroup, topColor, [0, 0.585, 0], 0.155, 0.175, 0.31, 12, 0.82, undefined, sweaterMat);
    addSphere(bodyGroup, topColor, [0, 0.71, 0], [0.156, 0.06, 0.13], 8, 0.82);
  } else {
    addCapsule(bodyGroup, topColor, [0, 0.585, 0], 0.162, 0.16, [1.04, 1, 0.76], 0.76);
  }

  // Clean chibi neck connecting torso to head
  addCylinder(bodyGroup, skinColor, [0, 0.775, 0.005], 0.06, 0.072, 0.085, 8, 0.74);

  // Legs & per-avatar socks/shoes (grounded at Y = 0)
  addLegAndShoe(leftLegPivot, canonicalId, skin, skinColor, topColor, bottomColor);
  addLegAndShoe(rightLegPivot, canonicalId, skin, skinColor, topColor, bottomColor);

  // Arms & sleeves
  addArmLimb(leftArmPivot, 1, canonicalId, skin, skinColor, topColor);
  addArmLimb(rightArmPivot, -1, canonicalId, skin, skinColor, topColor);

  // Chibi head & tiny side ears
  addSphere(headPivot, skinColor, [0, 0.25, 0], [0.275, 0.265, 0.252], 10, 0.72);
  addSphere(headPivot, skinColor, [-0.272, 0.205, -0.01], [0.046, 0.058, 0.026], 5, 0.74);
  addSphere(headPivot, skinColor, [0.272, 0.205, -0.01], [0.046, 0.058, 0.026], 5, 0.74);

  // Hair & storybook chibi face
  addHairStyle(headPivot, hairColor, skin.hairStyle || 'short', canonicalId);
  const blinkTargets = addChibiFace(headPivot, hairColor);

  // Hat / hair accessories
  addHat(headPivot, canonicalId, skin.hat || 'none', topColor, hairColor);

  // Outfit layering
  if (CLASSIC_STYLES[canonicalId]) {
    addClassicOutfit(bodyGroup, canonicalId);
  } else {
    addV2Outfit(bodyGroup, canonicalId, skin, topColor, bottomColor);
  }

  // Aura & ground shadow
  const auraColor = skin.rarity === 'UR' ? '#F43F5E' : skin.rarity === 'SSR' ? '#F59E0B' : '#A855F7';
  const auraRing = addAuraExtras(root, bodyGroup, headPivot, skin, auraColor);
  addGroundShadow(root);
  batchRig(root,blinkTargets);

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
    blinkTargets,
  };
}

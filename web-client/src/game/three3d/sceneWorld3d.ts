import * as THREE from 'three';
import { BUILDINGS_CONFIG, type BuildingConfig } from '../../constants/catalog';
import { COZY_HOME_BUILDING } from '../../constants/catalogV2';
import { world2DTo3D, WORLD_SIZE_METERS } from './coords3d';
import { modelCache3D } from './modelLoader3d';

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

function createSignSprite(title: string, subtitle: string, bgHex: string, borderHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Pill shadow
    ctx.fillStyle = 'rgba(72, 46, 20, 0.22)';
    ctx.beginPath();
    ctx.roundRect(14, 14, 332, 86, 26);
    ctx.fill();

    // Pill card
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.roundRect(10, 8, 332, 86, 24);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = borderHex;
    ctx.stroke();

    // Title
    ctx.fillStyle = '#5c3317';
    ctx.font = '900 32px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 176, 38);

    // Subtitle
    ctx.fillStyle = '#8d5b2d';
    ctx.font = '700 20px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.fillText(subtitle, 176, 72);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(4.5, 1.4, 1);
  return sprite;
}

function addRoadStrip(
  parent: THREE.Group,
  x2d: number,
  y2d: number,
  w2d: number,
  h2d: number,
  colorHex: string,
  yPos = 0.025
): THREE.Mesh {
  const center = world2DTo3D(x2d + w2d / 2, y2d + h2d / 2);
  const w3 = w2d / 20;
  const d3 = h2d / 20;
  const geo = new THREE.BoxGeometry(w3, 0.05, d3);
  const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.9 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(center.x, yPos, center.z);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildFallbackBuilding(config: BuildingConfig): THREE.Group {
  const g = new THREE.Group();
  const palette: Record<string, { wall: string; roof: string; accent: string }> = {
    bakery: { wall: '#fff3dc', roof: '#f28b66', accent: '#d97742' },
    toyshop: { wall: '#e8f6ff', roof: '#5da9e9', accent: '#ffd166' },
    duckshop: { wall: '#fff9db', roof: '#f7b731', accent: '#ff9f43' },
    arcade: { wall: '#f3e8ff', roof: '#9b7ede', accent: '#ff6b9e' },
  };
  const colors = palette[config.id] ?? palette.bakery;
  const wall = new THREE.Mesh(
    new THREE.BoxGeometry(6.4, 3.6, 5.2),
    new THREE.MeshStandardMaterial({ color: colors.wall, roughness: 0.82 })
  );
  wall.position.y = 1.9;
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(4.9, 2.3, 4),
    new THREE.MeshStandardMaterial({ color: colors.roof, roughness: 0.72 })
  );
  roof.position.y = 4.85;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 2.1, 0.2),
    new THREE.MeshStandardMaterial({ color: '#8d5524', roughness: 0.75 })
  );
  door.position.set(0, 1.15, 2.65);
  g.add(door);

  return g;
}

function buildCozyHomeMesh(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: '#fff4e3', roughness: 0.84 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#f28482', roughness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.75 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#a46b39', roughness: 0.78 });
  const windowMat = new THREE.MeshStandardMaterial({
    color: '#ffe9a8',
    emissive: '#ffd166',
    emissiveIntensity: 0.35,
    roughness: 0.25,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.35, 5.2), trimMat);
  plinth.position.y = 0.175;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  g.add(plinth);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.1, 4.6), wallMat);
  walls.position.y = 1.85;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.55, 2.2, 4), roofMat);
  roof.position.y = 4.5;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 1.6, 0.75),
    new THREE.MeshStandardMaterial({ color: '#d97757', roughness: 0.85 })
  );
  chimney.position.set(1.55, 4.75, -0.8);
  chimney.castShadow = true;
  g.add(chimney);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.0, 0.16), woodMat);
  door.position.set(0, 1.35, 2.34);
  g.add(door);

  const winL = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 0.14), windowMat);
  winL.position.set(-1.65, 1.95, 2.33);
  g.add(winL);

  const winR = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.95, 0.14), windowMat);
  winR.position.set(1.65, 1.95, 2.33);
  g.add(winR);

  // Cute front flower boxes & picket posts
  const boxMat = new THREE.MeshStandardMaterial({ color: '#c98a5b', roughness: 0.8 });
  const bloomMat = new THREE.MeshStandardMaterial({ color: '#ff8fab', roughness: 0.7 });
  for (const sx of [-1.65, 1.65]) {
    const fbox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.25, 0.35), boxMat);
    fbox.position.set(sx, 1.35, 2.48);
    g.add(fbox);
    for (let k = -1; k <= 1; k += 1) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), bloomMat);
      fl.position.set(sx + k * 0.32, 1.54, 2.48);
      g.add(fl);
    }
  }

  return g;
}

export function buildTownWorld3D(scene: THREE.Scene): TownWorld3D {
  const envGroup = new THREE.Group();
  scene.add(envGroup);

  // 1. Ground plane (120m x 120m + soft outer meadow skirt so edges never show sky gaps)
  const texLoader = new THREE.TextureLoader();
  const loadRepeatTex = (url: string, repX: number, repY: number) => {
    const t = texLoader.load(url);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repX, repY);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const grassTex = loadRepeatTex('assets/textures/grass_stylized.png', 24, 24);
  const cobbleTex = loadRepeatTex('assets/textures/plaza_cobble.png', 7, 7);
  const waterTex = loadRepeatTex('assets/textures/water_pond.png', 4, 4);

  const groundGeo = new THREE.PlaneGeometry(WORLD_SIZE_METERS + 48, WORLD_SIZE_METERS + 48);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({ map: grassTex, color: '#ffffff', roughness: 0.94, metalness: 0.0 });
  const groundPlane = new THREE.Mesh(groundGeo, groundMat);
  groundPlane.receiveShadow = true;
  groundPlane.name = 'GroundPlane';
  envGroup.add(groundPlane);

  // Soft meadow grass patches for warm storybook variety
  const patchMatA = new THREE.MeshStandardMaterial({ color: '#9cd986', roughness: 0.95 });
  const patchMatB = new THREE.MeshStandardMaterial({ color: '#b7e8a1', roughness: 0.95 });
  const patchCoords: Array<[number, number, number, boolean]> = [
    [-22, -4, 9.5, true],
    [22, -2, 8.8, false],
    [-16, 26, 10.5, false],
    [16, 26, 9.2, true],
    [-42, -22, 11, true],
    [42, -20, 10, false],
  ];
  for (const [px, pz, r, useA] of patchCoords) {
    const patch = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02, 20), useA ? patchMatA : patchMatB);
    patch.position.set(px, 0.01, pz);
    patch.receiveShadow = true;
    envGroup.add(patch);
  }

  // 2. Cobblestone roads & Zone Plazas aligned with Minimap.tsx & pathfinding.ts
  addRoadStrip(envGroup, 490, 345, 1420, 225, '#f2e5c9', 0.025); // Commercial Street
  addRoadStrip(envGroup, 1110, 460, 180, 890, '#f2e5c9', 0.025); // North-South Avenue
  addRoadStrip(envGroup, 700, 990, 1200, 140, '#f2e5c9', 0.025); // Pond-Arcade Avenue
  addRoadStrip(envGroup, 450, 740, 680, 125, '#f4e9d2', 0.024); // Cozy Home Lane

  // Central Fountain Plaza disc at (0, 0) (2D 1200, 812; radius 224px = 11.2m)
  const plazaDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(11.2, 11.4, 0.07, 44),
    new THREE.MeshStandardMaterial({ map: cobbleTex, color: '#ffffff', roughness: 0.86 })
  );
  plazaDisc.position.set(0, 0.035, 0);
  plazaDisc.receiveShadow = true;
  envGroup.add(plazaDisc);

  const plazaInnerRing = new THREE.Mesh(
    new THREE.RingGeometry(7.2, 7.65, 40),
    new THREE.MeshStandardMaterial({ color: '#edd9b3', roughness: 0.9, side: THREE.DoubleSide })
  );
  plazaInnerRing.rotation.x = -Math.PI / 2;
  plazaInnerRing.position.set(0, 0.075, 0);
  plazaInnerRing.receiveShadow = true;
  envGroup.add(plazaInnerRing);

  // Arcade Courtyard (2D x:1565..2075, y:940..1320)
  addRoadStrip(envGroup, 1565, 940, 510, 380, '#efe2ff', 0.028);

  // 3. Dual-tier Duck Stone Fountain at (0, 0)
  const fountainGroup = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#ede6d8', roughness: 0.76 });
  const stoneTrimMat = new THREE.MeshStandardMaterial({ color: '#dcd2be', roughness: 0.8 });
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#6ecbf5',
    roughness: 0.16,
    metalness: 0.08,
    transparent: true,
    opacity: 0.92,
  });

  const fBase = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.85, 0.72, 28), stoneMat);
  fBase.position.y = 0.36;
  fBase.castShadow = true;
  fBase.receiveShadow = true;
  fountainGroup.add(fBase);

  const fRim = new THREE.Mesh(new THREE.TorusGeometry(3.48, 0.18, 10, 32), stoneTrimMat);
  fRim.rotation.x = Math.PI / 2;
  fRim.position.y = 0.74;
  fRim.castShadow = true;
  fountainGroup.add(fRim);

  const fWater = new THREE.Mesh(new THREE.CylinderGeometry(3.25, 3.25, 0.12, 28), waterMat);
  fWater.position.y = 0.69;
  fountainGroup.add(fWater);

  const fRipple = new THREE.Mesh(
    new THREE.RingGeometry(1.3, 1.55, 28),
    new THREE.MeshBasicMaterial({ color: '#e0f7ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide })
  );
  fRipple.rotation.x = -Math.PI / 2;
  fRipple.position.y = 0.765;
  fountainGroup.add(fRipple);

  const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.65, 1.95, 16), stoneMat);
  fPillar.position.y = 1.65;
  fPillar.castShadow = true;
  fountainGroup.add(fPillar);

  const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 0.85, 0.45, 20), stoneMat);
  fBowl.position.y = 2.65;
  fBowl.castShadow = true;
  fountainGroup.add(fBowl);

  const fTopWater = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.08, 20), waterMat);
  fTopWater.position.y = 2.885;
  fountainGroup.add(fTopWater);

  // Cute golden baby duck statue on top of fountain
  const goldDuckMat = new THREE.MeshStandardMaterial({ color: '#ffe07d', roughness: 0.42, metalness: 0.18 });
  const beakMat = new THREE.MeshStandardMaterial({ color: '#ff9f43', roughness: 0.5 });
  const statueBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), goldDuckMat);
  statueBody.scale.set(1, 0.86, 1.15);
  statueBody.position.set(0, 3.25, -0.05);
  statueBody.castShadow = true;
  fountainGroup.add(statueBody);

  const statueHead = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), goldDuckMat);
  statueHead.position.set(0, 3.68, 0.18);
  statueHead.castShadow = true;
  fountainGroup.add(statueHead);

  const statueBeak = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), beakMat);
  statueBeak.scale.set(1.1, 0.55, 1.15);
  statueBeak.position.set(0, 3.64, 0.46);
  fountainGroup.add(statueBeak);

  // Animated fountain water droplets
  const dropletGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const dropletMat = new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.85 });
  const fountainDroplets: Array<{ mesh: THREE.Mesh; angle: number; phase: number }> = [];
  for (let i = 0; i < 12; i += 1) {
    const mesh = new THREE.Mesh(dropletGeo, dropletMat);
    fountainGroup.add(mesh);
    fountainDroplets.push({ mesh, angle: (i / 12) * Math.PI * 2, phase: (i % 4) * 0.25 });
  }
  envGroup.add(fountainGroup);

  // 4. Lotus Duck Pond at 2D (470, 1135) -> 3D (-36.5, +16.15), rx=10.25m, rz=5.7m
  const pondPos = world2DTo3D(470, 1135);
  const pondGroup = new THREE.Group();
  pondGroup.position.set(pondPos.x, 0, pondPos.z);

  const pondRim = new THREE.Mesh(
    new THREE.CylinderGeometry(10.6, 10.9, 0.16, 36),
    new THREE.MeshStandardMaterial({ color: '#d9d0bd', roughness: 0.88 })
  );
  pondRim.scale.set(1, 1, 5.95 / 10.6);
  pondRim.position.y = 0.08;
  pondRim.receiveShadow = true;
  pondGroup.add(pondRim);

  const pondWater = new THREE.Mesh(
    new THREE.CylinderGeometry(10.15, 10.15, 0.18, 36),
    new THREE.MeshStandardMaterial({
      color: '#5ec8f2',
      roughness: 0.16,
      metalness: 0.06,
      transparent: true,
      opacity: 0.92,
    })
  );
  pondWater.scale.set(1, 1, 5.55 / 10.15);
  pondWater.position.y = 0.1;
  pondWater.receiveShadow = true;
  pondGroup.add(pondWater);

  // Lotus pads + pink lotus flowers
  const padMat = new THREE.MeshStandardMaterial({ color: '#52b788', roughness: 0.78 });
  const lotusMat = new THREE.MeshStandardMaterial({ color: '#ff9ebb', roughness: 0.65 });
  const lotusCenterMat = new THREE.MeshStandardMaterial({ color: '#ffe066', roughness: 0.5 });
  const lotusPads: THREE.Group[] = [];
  for (let i = 0; i < 8; i += 1) {
    const ang = (i / 8) * Math.PI * 2 + 0.35;
    const rad = 0.42 + (i % 3) * 0.18;
    const padGrp = new THREE.Group();
    padGrp.position.set(Math.cos(ang) * 8.2 * rad, 0.21, Math.sin(ang) * 4.4 * rad);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.05, 14), padMat);
    padGrp.add(pad);
    if (i % 2 === 0) {
      const bloom = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.28, 7), lotusMat);
      bloom.position.y = 0.14;
      bloom.rotation.x = Math.PI;
      padGrp.add(bloom);
      const center = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), lotusCenterMat);
      center.position.y = 0.22;
      padGrp.add(center);
    }
    pondGroup.add(padGrp);
    lotusPads.push(padGrp);
  }

  // Wooden pier dock on eastern shore (toward teleport-pond at x=-20.75, z=+15.65)
  const plankMat = new THREE.MeshStandardMaterial({ color: '#c48a54', roughness: 0.85 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 2.8), plankMat);
  pier.position.set(10.8, 0.18, -0.35);
  pier.castShadow = true;
  pier.receiveShadow = true;
  pondGroup.add(pier);
  for (const pz of [-1.2, 1.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.9, 8), plankMat);
    post.position.set(9.1, 0.45, -0.35 + pz);
    post.castShadow = true;
    pondGroup.add(post);
  }

  const pondSign = createSignSprite('🪷 荷花鸭鸭池', '带柯尔鸭来戏水吧', '#f0f9ff', '#7dd3fc');
  pondSign.position.set(0, 3.2, -5.8);
  pondGroup.add(pondSign);
  envGroup.add(pondGroup);

  // 5. Four .glb Buildings aligned with BUILDINGS_CONFIG & obstacle boxes
  const buildingHitboxes: THREE.Object3D[] = [];
  const buildings: BuildingSlot3D[] = [];

  const buildingPlacement3D: Record<string, { x3: number; z3: number; doorX2D: number; doorY2D: number; bg: string; border: string }> = {
    bakery: { x3: -24, z3: -26.4, doorX2D: 720, doorY2D: 405, bg: '#fff8ec', border: '#f28b66' },
    toyshop: { x3: 0, z3: -26.4, doorX2D: 1200, doorY2D: 405, bg: '#f0f9ff', border: '#5da9e9' },
    duckshop: { x3: 24, z3: -26.4, doorX2D: 1680, doorY2D: 405, bg: '#fffbeb', border: '#f7b731' },
    arcade: { x3: 32, z3: 10.1, doorX2D: 1840, doorY2D: 1130, bg: '#faf5ff', border: '#9b7ede' },
  };

  for (const cfg of BUILDINGS_CONFIG) {
    const slot = buildingPlacement3D[cfg.id];
    const group = new THREE.Group();
    group.position.set(slot.x3, 0, slot.z3);
    envGroup.add(group);

    // Mount fallback immediately, then replace cleanly when .glb finishes loading
    const fallback = buildFallbackBuilding(cfg);
    fallback.name = `${cfg.textureKey}_fallback`;
    group.add(fallback);

    void modelCache3D.createBuildingInstance(cfg.textureKey).then((glbModel) => {
      if (glbModel) {
        group.remove(fallback);
        glbModel.name = cfg.textureKey;
        group.add(glbModel);
      }
    });

    const sign = createSignSprite(cfg.name, cfg.subtitle, slot.bg, slot.border);
    sign.position.set(0, 7.1, 1.2);
    group.add(sign);

    const hitbox = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 6.4, 6.0),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitbox.position.set(0, 3.2, 0);
    hitbox.userData = { building: cfg, doorX2D: slot.doorX2D, doorY2D: slot.doorY2D };
    group.add(hitbox);
    buildingHitboxes.push(hitbox);

    buildings.push({
      config: cfg,
      centerX: slot.x3,
      centerZ: slot.z3,
      doorX2D: slot.doorX2D,
      doorY2D: slot.doorY2D,
      group,
      hitbox,
    });
  }

  // 6. Cozy Home Cottage (v2.0) at 2D (480, 700) -> 3D (-36, -5.6)
  const cozyPos = world2DTo3D(COZY_HOME_BUILDING.x, COZY_HOME_BUILDING.y);
  const cozyGroup = buildCozyHomeMesh();
  cozyGroup.position.set(cozyPos.x, 0, cozyPos.z);
  const cozySign = createSignSprite('🏡 我的温馨小屋', '点击携宠回家装修', '#fff5f5', '#f28482');
  cozySign.position.set(0, 6.4, 0.8);
  cozyGroup.add(cozySign);

  const cozyHomeHitbox = new THREE.Mesh(
    new THREE.BoxGeometry(6.6, 5.8, 5.4),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  cozyHomeHitbox.position.set(0, 2.9, 0);
  cozyHomeHitbox.userData = { cozyHome: true };
  cozyGroup.add(cozyHomeHitbox);
  envGroup.add(cozyGroup);

  // 7. Low-Poly Storybook Trees, Benches, Lamps, Flower Beds (well within <80k tris budget)
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#9c6644', roughness: 0.9 });
  const crownMats = [
    new THREE.MeshStandardMaterial({ color: '#6fcf78', roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: '#82d884', roughness: 0.82 }),
    new THREE.MeshStandardMaterial({ color: '#ffd1dc', roughness: 0.82 }), // occasional pastel sakura tree
  ];
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 1.7, 8);
  const crownGeo = new THREE.SphereGeometry(1.45, 10, 8);

  const treeCoords: Array<[number, number, number]> = [
    [-46, -32, 0], [-36, -33, 2], [-12, -33, 1], [12, -33, 2], [36, -33, 0], [46, -30, 1],
    [-48, -16, 1], [-48, 2, 0], [-48, 24, 2], [-44, 32, 0],
    [-22, 31, 1], [-8, 31, 0], [8, 31, 2], [22, 31, 1], [44, 28, 0],
    [46, 14, 2], [46, -6, 1], [46, -18, 0],
    [-14, -12, 2], [14, -12, 1], [-15, 6, 0], [15, 6, 2],
  ];
  for (const [tx, tz, cIdx] of treeCoords) {
    const tg = new THREE.Group();
    tg.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.85;
    trunk.castShadow = true;
    tg.add(trunk);

    const c1 = new THREE.Mesh(crownGeo, crownMats[cIdx % crownMats.length]);
    c1.position.set(0, 2.55, 0);
    c1.castShadow = true;
    c1.receiveShadow = true;
    tg.add(c1);

    const c2 = new THREE.Mesh(crownGeo, crownMats[(cIdx + 1) % crownMats.length]);
    c2.scale.set(0.68, 0.68, 0.68);
    c2.position.set(0.65, 2.25, 0.4);
    c2.castShadow = true;
    tg.add(c2);
    envGroup.add(tg);
  }

  // Park benches & glowing pastel street lamps around central plaza
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: '#c68b59', roughness: 0.84 });
  const benchLegMat = new THREE.MeshStandardMaterial({ color: '#6b4f3a', roughness: 0.85 });
  const lampPostMat = new THREE.MeshStandardMaterial({ color: '#6c584c', roughness: 0.7 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fff4cc',
    emissive: '#ffd166',
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });

  const benchSpots: Array<[number, number, number]> = [
    [-9.5, -5.5, 0.65],
    [9.5, -5.5, -0.65],
    [-9.5, 5.5, 2.45],
    [9.5, 5.5, -2.45],
  ];
  for (const [bx, bz, ry] of benchSpots) {
    const bg = new THREE.Group();
    bg.position.set(bx, 0, bz);
    bg.rotation.y = ry;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 0.65), benchWoodMat);
    seat.position.y = 0.52;
    seat.castShadow = true;
    bg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.5, 0.12), benchWoodMat);
    back.position.set(0, 0.84, -0.26);
    back.castShadow = true;
    bg.add(back);
    for (const lx of [-0.78, 0.78]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.55), benchLegMat);
      leg.position.set(lx, 0.25, 0);
      bg.add(leg);
    }
    envGroup.add(bg);
  }

  const lampSpots: Array<[number, number]> = [
    [-11.8, -11.8], [11.8, -11.8], [-11.8, 11.8], [11.8, 11.8],
    [-14, -18.5], [14, -18.5],
  ];
  for (const [lx, lz] of lampSpots) {
    const lg = new THREE.Group();
    lg.position.set(lx, 0, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 3.2, 8), lampPostMat);
    pole.position.y = 1.6;
    pole.castShadow = true;
    lg.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), lampBulbMat);
    bulb.position.y = 3.32;
    lg.add(bulb);
    envGroup.add(lg);
  }

  // Flower clusters along avenues
  const flowerColors = ['#ff8fab', '#ffd166', '#a8dadc', '#cdb4db'];
  const flowerGeo = new THREE.SphereGeometry(0.16, 6, 5);
  const flowerSpots: Array<[number, number]> = [
    [-7.5, -10.5], [7.5, -10.5], [-12.5, -1.5], [12.5, -1.5],
    [-17, -17], [17, -17], [-24, 6], [20, 18],
  ];
  flowerSpots.forEach(([fx, fz], idx) => {
    const mat = new THREE.MeshStandardMaterial({ color: flowerColors[idx % flowerColors.length], roughness: 0.75 });
    for (let j = 0; j < 4; j += 1) {
      const a = (j / 4) * Math.PI * 2;
      const fl = new THREE.Mesh(flowerGeo, mat);
      fl.position.set(fx + Math.cos(a) * 0.45, 0.16, fz + Math.sin(a) * 0.45);
      envGroup.add(fl);
    }
  });

  // 7.5 High-Density Storybook Dressing: Distant Rolling Hills, Plaza Parasols, Ferris Wheel & Butterflies
  const hillColors = ['#8ad479', '#7bc96c', '#98de85'];
  for (let i = 0; i < 14; i += 1) {
    const ang = (i / 14) * Math.PI * 2;
    const dist = 66 + (i % 3) * 8;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(15 + (i % 4) * 3.5, 14, 10),
      new THREE.MeshStandardMaterial({ color: hillColors[i % 3], roughness: 0.95 })
    );
    hill.scale.set(1.5, 0.45 + (i % 3) * 0.12, 1.3);
    hill.position.set(Math.cos(ang) * dist, -1.6, Math.sin(ang) * dist);
    envGroup.add(hill);
  }

  // Plaza-rim striped cafe parasols & lush bush planters so spawn view is immediately rich
  const parasolColors = ['#ff8fab', '#ffd166', '#72efdd', '#a0c4ff'];
  const parasolSpots: Array<[number, number]> = [[-8.6, -8.4], [8.6, -8.4], [-8.6, 8.4], [8.6, 8.4]];
  parasolSpots.forEach(([px, pz], idx) => {
    const pg = new THREE.Group();
    pg.position.set(px, 0, pz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), new THREE.MeshStandardMaterial({ color: '#ffffff' }));
    pole.position.y = 1.2;
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.35, 0.55, 8),
      new THREE.MeshStandardMaterial({ color: parasolColors[idx % parasolColors.length], roughness: 0.65 })
    );
    canopy.position.y = 2.45;
    canopy.castShadow = true;
    const tbl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 14), new THREE.MeshStandardMaterial({ color: '#fff8eb' }));
    tbl.position.y = 0.82;
    pg.add(pole, canopy, tbl);
    envGroup.add(pg);
  });

  // Rotating 3D Ferris Wheel next to Arcade Playground
  const ferrisGroup = new THREE.Group();
  ferrisGroup.position.set(39.5, 0, 5.5);
  ferrisGroup.rotation.y = -0.55;
  const fFrameMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5 });
  const fLeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 9.4, 8), fFrameMat);
  fLeg1.position.set(-1.7, 4.4, 0); fLeg1.rotation.z = -0.22; fLeg1.castShadow = true;
  const fLeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 9.4, 8), fFrameMat);
  fLeg2.position.set(1.7, 4.4, 0); fLeg2.rotation.z = 0.22; fLeg2.castShadow = true;
  const ferrisWheel = new THREE.Group();
  ferrisWheel.position.set(0, 8.4, 0.4);
  ferrisWheel.add(new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.16, 10, 28), new THREE.MeshStandardMaterial({ color: '#ff9eb5' })));
  const cabinPalette = ['#ff6b6b', '#ffd166', '#4ecdc4', '#5da9e9', '#a29bfe', '#ff9ff3', '#55efc4', '#fdcb6e'];
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 9.2, 6), fFrameMat);
    spoke.rotation.z = a;
    ferrisWheel.add(spoke);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.8), new THREE.MeshStandardMaterial({ color: cabinPalette[i], roughness: 0.55 }));
    cabin.position.set(Math.cos(a) * 4.6, Math.sin(a) * 4.6, 0.25);
    cabin.castShadow = true;
    ferrisWheel.add(cabin);
  }
  ferrisGroup.add(fLeg1, fLeg2, ferrisWheel);
  envGroup.add(ferrisGroup);

  // Fluttering butterflies around plaza
  const butterflies: Array<{ group: THREE.Group; wL: THREE.Mesh; wR: THREE.Mesh; cx: number; cz: number; r: number; speed: number; phase: number }> = [];
  for (let i = 0; i < 8; i += 1) {
    const bg = new THREE.Group();
    const bMat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#ffd166' : '#ff8fab', side: THREE.DoubleSide });
    const wL = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.18), bMat); wL.position.x = 0.11;
    const wR = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.18), bMat); wR.position.x = -0.11;
    bg.add(wL, wR);
    envGroup.add(bg);
    butterflies.push({ group: bg, wL, wR, cx: (i % 2 ? 1 : -1) * (4 + i * 1.4), cz: (i % 3 - 1) * 6, r: 2.2 + (i % 3), speed: 0.9 + (i % 4) * 0.2, phase: i * 0.9 });
  }

  // 8. Fluffy Drifting Low-Poly Clouds
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, metalness: 0 });
  const clouds: Array<{ group: THREE.Group; speed: number }> = [];
  for (let i = 0; i < 8; i += 1) {
    const cg = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8), cloudMat);
    const p2 = new THREE.Mesh(new THREE.SphereGeometry(1.8, 10, 8), cloudMat);
    p2.position.set(2.1, -0.35, 0.2);
    const p3 = new THREE.Mesh(new THREE.SphereGeometry(1.65, 10, 8), cloudMat);
    p3.position.set(-2.0, -0.4, -0.15);
    cg.add(p1, p2, p3);
    cg.position.set(-48 + i * 16, 18 + (i % 3) * 2.2, -36 + (i % 3) * 26);
    envGroup.add(cg);
    clouds.push({ group: cg, speed: 0.45 + (i % 3) * 0.22 });
  }
  void waterTex;

  // 9. Soft Cream Ground Click Ripple Ring
  const clickRingGroup = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#fff3c4',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const clickRingOuter = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 28), ringMat);
  clickRingOuter.rotation.x = -Math.PI / 2;
  clickRingOuter.position.y = 0.09;
  const ringInnerMat = new THREE.MeshBasicMaterial({
    color: '#fbbf24',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const clickRingInner = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), ringInnerMat);
  clickRingInner.rotation.x = -Math.PI / 2;
  clickRingInner.position.y = 0.095;
  clickRingGroup.add(clickRingOuter, clickRingInner);
  clickRingGroup.visible = false;
  envGroup.add(clickRingGroup);

  let clickRingAge = 99;
  const CLICK_RING_LIFE = 0.85;

  const showClickRing = (x3d: number, z3d: number) => {
    clickRingGroup.position.set(x3d, 0, z3d);
    clickRingGroup.visible = true;
    clickRingAge = 0;
  };

  const updateEnvironment = (elapsedSec: number, dt: number) => {
    // Fountain ripple pulse
    const pulse = (elapsedSec * 0.9) % 1;
    fRipple.scale.setScalar(0.55 + pulse * 1.45);
    (fRipple.material as THREE.MeshBasicMaterial).opacity = (1 - pulse) * 0.55;

    // Fountain arcing water droplets
    for (const d of fountainDroplets) {
      const u = (elapsedSec * 1.15 + d.phase) % 1;
      const r = 0.35 + u * 2.35;
      const y = 2.95 + Math.sin(u * Math.PI) * 1.15 - u * u * 2.15;
      d.mesh.position.set(Math.cos(d.angle) * r, Math.max(0.72, y), Math.sin(d.angle) * r);
    }

    // Gentle pond lotus bob
    lotusPads.forEach((pad, i) => {
      pad.position.y = 0.21 + Math.sin(elapsedSec * 2.1 + i * 0.9) * 0.02;
    });

    // Spin Ferris wheel & flutter butterflies
    ferrisWheel.rotation.z += 0.35 * dt;
    for (const bf of butterflies) {
      const a = elapsedSec * bf.speed + bf.phase;
      bf.group.position.set(bf.cx + Math.cos(a) * bf.r, 1.35 + Math.sin(a * 2.5) * 0.35, bf.cz + Math.sin(a) * bf.r);
      bf.group.rotation.y = -a;
      const flap = Math.sin(elapsedSec * 22 + bf.phase) * 0.8;
      bf.wL.rotation.y = flap;
      bf.wR.rotation.y = -flap;
    }

    // Drift clouds gently across sky
    for (const c of clouds) {
      c.group.position.x += c.speed * dt;
      if (c.group.position.x > 64) {
        c.group.position.x = -64;
      }
    }

    // Click ring animation
    if (clickRingAge < CLICK_RING_LIFE) {
      clickRingAge += dt;
      const p = Math.min(1, clickRingAge / CLICK_RING_LIFE);
      const scale = 0.55 + p * 1.55;
      clickRingOuter.scale.setScalar(scale);
      clickRingInner.scale.setScalar(1 - p * 0.45);
      ringMat.opacity = (1 - p) * 0.9;
      ringInnerMat.opacity = (1 - p) * 0.65;
      if (p >= 1) {
        clickRingGroup.visible = false;
      }
    }
  };

  const dispose = () => {
    envGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = mesh.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        const sm = mat as THREE.SpriteMaterial;
        if (sm.map) sm.map.dispose();
        mat.dispose();
      }
    });
    scene.remove(envGroup);
  };

  return {
    groundPlane,
    buildingHitboxes,
    cozyHomeHitbox,
    buildings,
    showClickRing,
    updateEnvironment,
    dispose,
  };
}

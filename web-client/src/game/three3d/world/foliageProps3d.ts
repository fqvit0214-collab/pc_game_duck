import * as THREE from 'three';

export interface FoliageProps3DResult {
  group: THREE.Group;
  update: (elapsedSec: number, dt: number) => void;
}

interface SharedFoliage {
  trunk: THREE.CylinderGeometry;
  leaf: THREE.SphereGeometry;
  pine: THREE.ConeGeometry;
  blossom: THREE.SphereGeometry;
  flower: THREE.SphereGeometry;
  post: THREE.CylinderGeometry;
  rail: THREE.BoxGeometry;
  slat: THREE.BoxGeometry;
  lampPole: THREE.CylinderGeometry;
  lampBody: THREE.BoxGeometry;
  lampArc: THREE.TorusGeometry;
  parasolCanopy: THREE.ConeGeometry;
  parasolTable: THREE.CylinderGeometry;
}

interface FoliageMaterials {
  trunk: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  leafGreen: THREE.MeshStandardMaterial;
  leafMint: THREE.MeshStandardMaterial;
  leafDeep: THREE.MeshStandardMaterial;
  sakura: THREE.MeshStandardMaterial;
  blossom: THREE.MeshStandardMaterial;
  blossomCream: THREE.MeshStandardMaterial;
  flowerPink: THREE.MeshStandardMaterial;
  flowerGold: THREE.MeshStandardMaterial;
  flowerBlue: THREE.MeshStandardMaterial;
  hedge: THREE.MeshStandardMaterial;
  lampMetal: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  benchWood: THREE.MeshStandardMaterial;
  benchDark: THREE.MeshStandardMaterial;
  signWood: THREE.MeshStandardMaterial;
  signCream: THREE.MeshStandardMaterial;
  parasolWhite: THREE.MeshStandardMaterial;
  hillA: THREE.MeshStandardMaterial;
  hillB: THREE.MeshStandardMaterial;
  hillC: THREE.MeshStandardMaterial;
  ferrisFrame: THREE.MeshStandardMaterial;
  ferrisPink: THREE.MeshStandardMaterial;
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

function addTree(
  parent: THREE.Group,
  shared: SharedFoliage,
  materials: FoliageMaterials,
  x: number,
  z: number,
  type: 'oak' | 'pine' | 'sakura',
  scale = 1
): void {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  tree.scale.setScalar(scale);
  addMesh(tree, shared.trunk, materials.trunk, [0, 0.95, 0], [1, 1.15, 1]);

  if (type === 'pine') {
    addMesh(tree, shared.pine, materials.leafDeep, [0, 2.15, 0], [1.1, 1.45, 1.1]);
    addMesh(tree, shared.pine, materials.leafGreen, [0, 3.05, 0], [0.9, 1.25, 0.9]);
    addMesh(tree, shared.pine, materials.leafMint, [0, 3.75, 0], [0.68, 1.0, 0.68]);
  } else {
    const leafMaterial = type === 'sakura' ? materials.sakura : materials.leafGreen;
    addMesh(tree, shared.leaf, leafMaterial, [0, 2.35, 0], [1.35, 0.92, 1.25]);
    addMesh(tree, shared.leaf, type === 'sakura' ? materials.blossom : materials.leafMint, [-0.72, 2.9, 0.1], [0.92, 0.72, 0.84]);
    addMesh(tree, shared.leaf, leafMaterial, [0.75, 2.85, -0.18], [0.98, 0.76, 0.92]);
    addMesh(tree, shared.leaf, type === 'sakura' ? materials.blossom : materials.leafGreen, [0, 3.45, 0.12], [0.76, 0.65, 0.74]);
    if (type === 'sakura') {
      for (let index = 0; index < 5; index += 1) {
        const angle = (index / 5) * Math.PI * 2;
        addMesh(
          tree,
          shared.blossom,
          index % 2 === 0 ? materials.blossom : materials.blossomCream,
          [Math.cos(angle) * 0.9, 2.8 + (index % 3) * 0.32, Math.sin(angle) * 0.82],
          [0.15, 0.15, 0.15],
          undefined,
          false
        );
      }
    }
  }
  parent.add(tree);
}

function addBush(
  parent: THREE.Group,
  shared: SharedFoliage,
  materials: FoliageMaterials,
  x: number,
  z: number,
  scale: number,
  flowerMaterial: THREE.Material
): void {
  const bush = new THREE.Group();
  bush.position.set(x, 0, z);
  addMesh(bush, shared.leaf, materials.hedge, [0, 0.44 * scale, 0], [1.45 * scale, 0.52 * scale, 0.62 * scale]);
  addMesh(bush, shared.leaf, materials.leafMint, [0.85 * scale, 0.46 * scale, 0.08], [0.88 * scale, 0.46 * scale, 0.54 * scale]);
  for (let index = 0; index < 4; index += 1) {
    addMesh(
      bush,
      shared.flower,
      flowerMaterial,
      [(-0.78 + index * 0.52) * scale, (0.82 + (index % 2) * 0.06) * scale, 0.22 * Math.sin(index)],
      [0.14, 0.14, 0.14],
      undefined,
      false
    );
  }
  parent.add(bush);
}

function addLamp(parent: THREE.Group, shared: SharedFoliage, materials: FoliageMaterials, x: number, z: number): void {
  const lamp = new THREE.Group();
  lamp.position.set(x, 0, z);
  addMesh(lamp, shared.lampPole, materials.lampMetal, [0, 0.14, 0], [1.6, 0.28, 1.6]);
  addMesh(lamp, shared.lampPole, materials.lampMetal, [0, 1.55, 0], [1, 3.1, 1]);
  addMesh(lamp, shared.lampArc, materials.lampMetal, [0.3276, 3.1, 0], [0.78, 0.78, 0.78]);
  addMesh(lamp, shared.lampBody, materials.lampMetal, [0.655, 2.99, 0], [0.32, 0.085, 0.32]);
  addMesh(lamp, shared.lampBody, materials.lampGlow, [0.655, 2.81, 0], [0.23, 0.27, 0.23], undefined, false);
  parent.add(lamp);
}

function addBench(parent: THREE.Group, shared: SharedFoliage, materials: FoliageMaterials, x: number, z: number, yaw: number): void {
  const bench = new THREE.Group();
  bench.position.set(x, 0, z);
  bench.rotation.y = yaw;
  for (const z of [-0.14, 0.14]) addMesh(bench, shared.slat, materials.benchWood, [0, 0.44, z], [2.1, 0.08, 0.22], undefined, true);
  for (const y of [0.72, 0.94]) addMesh(bench, shared.slat, materials.benchWood, [0, y, -0.26], [2.1, 0.16, 0.07], undefined, true);
  for (const xOffset of [-0.9, 0.9]) {
    addMesh(bench, shared.rail, materials.benchDark, [xOffset, 0.22, 0], [0.12, 0.44, 0.52]);
    addMesh(bench, shared.rail, materials.benchDark, [xOffset, 0.68, -0.26], [0.1, 0.56, 0.1]);
  }
  parent.add(bench);
}

function createSignLabelMaterial(label: string, lightBg: boolean): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = lightBg ? '#fff2c8' : '#a86f42';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = lightBg ? '#c68b59' : '#6d4630';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
    ctx.fillStyle = lightBg ? '#5c3317' : '#fff8ec';
    ctx.font = '800 26px "Microsoft YaHei", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: texture, roughness: 0.82 });
}

function addSignpost(
  parent: THREE.Group,
  shared: SharedFoliage,
  materials: FoliageMaterials,
  x: number,
  z: number,
  labels: string[]
): void {
  const signpost = new THREE.Group();
  signpost.position.set(x, 0, z);
  addMesh(signpost, shared.post, materials.signWood, [0, 1.25, 0], [1, 2.5, 1]);
  labels.forEach((label, index) => {
    const board = addMesh(
      signpost,
      shared.rail,
      createSignLabelMaterial(label, index % 2 === 0),
      [0, 1.82 + index * 0.44, 0],
      [0.95, 0.3, 0.1]
    );
    board.rotation.y = index % 2 === 0 ? 0.12 : -0.12;
  });
  parent.add(signpost);
}

function addParasol(
  parent: THREE.Group,
  shared: SharedFoliage,
  materials: FoliageMaterials,
  x: number,
  z: number,
  color: THREE.Material
): void {
  const parasol = new THREE.Group();
  parasol.position.set(x, 0, z);
  addMesh(parasol, shared.lampPole, materials.parasolWhite, [0, 1.175, 0], [0.45, 2.35, 0.45], undefined, false);
  addMesh(parasol, shared.parasolCanopy, color, [0, 2.35, 0], [1, 1, 1], undefined, true);
  addMesh(parasol, shared.parasolTable, materials.parasolWhite, [0, 0.82, 0], undefined, undefined, true);
  addMesh(parasol, shared.lampPole, materials.benchDark, [-0.42, 0.41, 0], [0.07, 0.82, 0.07]);
  addMesh(parasol, shared.lampPole, materials.benchDark, [0.42, 0.41, 0], [0.07, 0.82, 0.07]);
  parent.add(parasol);
}

function addHills(parent: THREE.Group, shared: SharedFoliage, materials: FoliageMaterials): void {
  const hillGeometry = new THREE.SphereGeometry(1, 12, 8);
  const hills = [materials.hillA, materials.hillB, materials.hillC];
  for (let index = 0; index < 14; index += 1) {
    const angle = (index / 14) * Math.PI * 2;
    const distance = 84 + (index % 3) * 5;
    const hill = addMesh(
      parent,
      hillGeometry,
      hills[index % hills.length],
      [Math.cos(angle) * distance, -1.7, Math.sin(angle) * distance],
      [15 + (index % 4) * 3.5, 5.5 + (index % 3) * 1.8, 13 + (index % 4) * 2.2],
      undefined,
      false
    );
    hill.name = 'DistantStorybookHill';
  }
  void shared;
}

function createSharedGeometry(): SharedFoliage {
  return {
    trunk: new THREE.CylinderGeometry(0.24, 0.36, 1.75, 8),
    leaf: new THREE.SphereGeometry(1, 8, 6),
    pine: new THREE.ConeGeometry(1, 1, 8),
    blossom: new THREE.SphereGeometry(1, 6, 4),
    flower: new THREE.SphereGeometry(1, 6, 4),
    post: new THREE.CylinderGeometry(0.11, 0.15, 1, 7),
    rail: new THREE.BoxGeometry(1, 1, 1),
    slat: new THREE.BoxGeometry(1, 1, 1),
    lampPole: new THREE.CylinderGeometry(0.08, 0.11, 1, 8),
    lampBody: new THREE.BoxGeometry(1, 1, 1),
    lampArc: new THREE.TorusGeometry(0.42, 0.07, 6, 12, Math.PI),
    parasolCanopy: new THREE.ConeGeometry(1.3, 0.52, 10),
    parasolTable: new THREE.CylinderGeometry(0.66, 0.66, 0.08, 14),
  };
}

function createMaterials(): FoliageMaterials {
  return {
    trunk: new THREE.MeshStandardMaterial({ color: '#956541', roughness: 0.92 }),
    darkWood: new THREE.MeshStandardMaterial({ color: '#65452f', roughness: 0.92 }),
    leafGreen: new THREE.MeshStandardMaterial({ color: '#75c979', roughness: 0.86 }),
    leafMint: new THREE.MeshStandardMaterial({ color: '#a3df91', roughness: 0.86 }),
    leafDeep: new THREE.MeshStandardMaterial({ color: '#4da467', roughness: 0.88 }),
    sakura: new THREE.MeshStandardMaterial({ color: '#f6a9c2', roughness: 0.84 }),
    blossom: new THREE.MeshStandardMaterial({ color: '#ffb4cc', roughness: 0.72 }),
    blossomCream: new THREE.MeshStandardMaterial({ color: '#ffe5a8', roughness: 0.74 }),
    flowerPink: new THREE.MeshStandardMaterial({ color: '#ff8fab', roughness: 0.76 }),
    flowerGold: new THREE.MeshStandardMaterial({ color: '#ffd166', roughness: 0.76 }),
    flowerBlue: new THREE.MeshStandardMaterial({ color: '#9fd9ee', roughness: 0.76 }),
    hedge: new THREE.MeshStandardMaterial({ color: '#63b976', roughness: 0.9 }),
    lampMetal: new THREE.MeshStandardMaterial({ color: '#6a5a52', roughness: 0.72 }),
    lampGlow: new THREE.MeshStandardMaterial({ color: '#fff1b2', emissive: '#ffd166', emissiveIntensity: 0.88, roughness: 0.26 }),
    benchWood: new THREE.MeshStandardMaterial({ color: '#c78b5a', roughness: 0.86 }),
    benchDark: new THREE.MeshStandardMaterial({ color: '#6f4d38', roughness: 0.9 }),
    signWood: new THREE.MeshStandardMaterial({ color: '#a86f42', roughness: 0.86 }),
    signCream: new THREE.MeshStandardMaterial({ color: '#fff2c8', roughness: 0.8 }),
    parasolWhite: new THREE.MeshStandardMaterial({ color: '#f7ebd5', roughness: 0.78 }),
    hillA: new THREE.MeshStandardMaterial({ color: '#8bd27a', roughness: 0.96 }),
    hillB: new THREE.MeshStandardMaterial({ color: '#78c66d', roughness: 0.96 }),
    hillC: new THREE.MeshStandardMaterial({ color: '#a3df8b', roughness: 0.96 }),
    ferrisFrame: new THREE.MeshStandardMaterial({ color: '#fff8ef', roughness: 0.55 }),
    ferrisPink: new THREE.MeshStandardMaterial({ color: '#ff9ebc', roughness: 0.52 }),
  };
}

export function buildFoliageProps3D(parent: THREE.Group): FoliageProps3DResult {
  const group = new THREE.Group();
  group.name = 'FoliageAndTownProps';
  parent.add(group);
  const shared = createSharedGeometry();
  const materials = createMaterials();

  const treeSpots: Array<[number, number, 'oak' | 'pine' | 'sakura', number]> = [
    [-49, -31, 'oak', 1.1],
    [-39, -33, 'sakura', 1.0],
    [-12, -33, 'pine', 1.05],
    [12, -33, 'oak', 1.05],
    [39, -32, 'sakura', 1.02],
    [50, -22, 'pine', 1.0],
    [-50, -5, 'pine', 1.04],
    [50, 1, 'oak', 1.0],
    [-50, 19, 'sakura', 1.0],
    [51, 27, 'pine', 1.04],
    [-32, 33, 'oak', 1.0],
    [-16, 35, 'sakura', 1.0],
    [10, 35, 'pine', 1.06],
    [29, 33, 'oak', 1.0],
    [-45, 29, 'sakura', 0.96],
    [45, 16, 'oak', 1.0],
  ];
  for (const [x, z, type, scale] of treeSpots) addTree(group, shared, materials, x, z, type, scale);

  addBush(group, shared, materials, -14, -8.8, 0.86, materials.flowerPink);
  addBush(group, shared, materials, 14, -8.8, 0.86, materials.flowerGold);
  addBush(group, shared, materials, -14, 8.8, 0.88, materials.flowerBlue);
  addBush(group, shared, materials, 14, 8.8, 0.88, materials.flowerPink);
  addBush(group, shared, materials, -45, -13.3, 0.9, materials.flowerGold);
  addBush(group, shared, materials, 44, 12.0, 0.86, materials.flowerBlue);

  const lampSpots: Array<[number, number]> = [
    [-11.7, -11.8],
    [11.7, -11.8],
    [-11.7, 11.8],
    [11.7, 11.8],
    [-16.2, -18.1],
    [16.2, -18.1],
    [-18.2, 18.1],
    [18.2, 18.1],
  ];
  for (const [x, z] of lampSpots) addLamp(group, shared, materials, x, z);

  addBench(group, shared, materials, -9.4, -5.7, 0.58);
  addBench(group, shared, materials, 9.4, -5.7, -0.58);
  addBench(group, shared, materials, -9.4, 5.7, 2.55);
  addBench(group, shared, materials, 9.4, 5.7, -2.55);

  addSignpost(group, shared, materials, -15.2, -12.7, ['商业街', '温馨小屋']);
  addSignpost(group, shared, materials, 15.2, -12.7, ['玩具屋', '游乐场']);
  addSignpost(group, shared, materials, -18.0, 12.2, ['荷花池', '木桥']);
  addSignpost(group, shared, materials, 18.0, 12.2, ['游乐场', '广场']);

  const parasolMaterials = [
    new THREE.MeshStandardMaterial({ color: '#ff7da9', roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: '#ffbf3c', roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: '#38bfb0', roughness: 0.72 }),
    new THREE.MeshStandardMaterial({ color: '#6ba6f5', roughness: 0.72 }),
  ];
  const parasolSpots: Array<[number, number]> = [
    [-7.9, -8.4],
    [7.9, -8.4],
    [-7.9, 8.4],
    [7.9, 8.4],
  ];
  parasolSpots.forEach(([x, z], index) => addParasol(group, shared, materials, x, z, parasolMaterials[index]));

  addHills(group, shared, materials);

  const wind = { value: 0 };
  for (const leaf of [materials.leafGreen,materials.leafMint,materials.leafDeep,materials.sakura]){
    leaf.onBeforeCompile=shader=>{
      shader.uniforms.leafWind=wind;
      shader.vertexShader='uniform float leafWind;\n'+shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        #ifdef USE_INSTANCING
          float phase=dot(instanceMatrix[3].xz,vec2(.43,.35));
          transformed.x+=.032*(position.y+.6)*sin(leafWind+phase);
        #endif
      `);
    };
  }
  const update = (elapsedSec: number, dt: number): void => {
    wind.value=Math.floor(elapsedSec*15)/12;
    void dt;
    const glow = 0.78 + Math.sin(elapsedSec * 2.4) * 0.18;
    materials.lampGlow.emissiveIntensity = glow;
  };

  return { group, update };
}

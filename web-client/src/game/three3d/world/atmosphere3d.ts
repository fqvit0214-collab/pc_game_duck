import * as THREE from 'three';

export interface Atmosphere3DResult {
  group: THREE.Group;
  showClickRing: (x3d: number, z3d: number) => void;
  update: (elapsedSec: number, dt: number) => void;
}

interface ButterflyState {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radius: number;
  speed: number;
  phase: number;
}

interface PetalState {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  speed: number;
  phase: number;
  drift: number;
}

interface CloudState {
  group: THREE.Group;
  speed: number;
}

function createSoftSpriteMaterial(color: string, opacity = 1): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
}

function createCloud(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  speed: number,
  material: THREE.Material,
  puffGeometry: THREE.BufferGeometry
): CloudState {
  const cloud = new THREE.Group();
  cloud.position.set(x, y, z);
  const puffs: Array<[number, number, number, number]> = [
    [0, 0, 0, 2.3],
    [2.1, -0.28, 0.12, 1.7],
    [-2.0, -0.35, -0.12, 1.55],
    [0.75, 0.45, -0.25, 1.45],
  ];
  for (const [px, py, pz, scale] of puffs) {
    const puff = new THREE.Mesh(puffGeometry, material);
    puff.position.set(px, py, pz);
    puff.scale.setScalar(scale);
    cloud.add(puff);
  }
  parent.add(cloud);
  return { group: cloud, speed };
}

function createButterfly(parent: THREE.Group, index: number, wingGeometry: THREE.BufferGeometry): ButterflyState {
  const group = new THREE.Group();
  const material = createSoftSpriteMaterial(index % 2 === 0 ? '#ffd166' : '#ff9ebb');
  const leftWing = new THREE.Mesh(wingGeometry, material);
  leftWing.position.x = 0.15;
  const rightWing = new THREE.Mesh(wingGeometry, material);
  rightWing.position.x = -0.15;
  group.add(leftWing, rightWing);
  parent.add(group);
  return {
    group,
    leftWing,
    rightWing,
    centerX: (index % 2 === 0 ? -1 : 1) * (3.8 + index * 1.35),
    centerZ: (index % 3 - 1) * 5.8,
    radius: 2.0 + (index % 3) * 0.72,
    speed: 0.7 + (index % 4) * 0.18,
    phase: index * 0.82,
  };
}

function createPetal(parent: THREE.Group, index: number, petalGeometry: THREE.BufferGeometry): PetalState {
  const material = createSoftSpriteMaterial(index % 2 === 0 ? '#ffb3c7' : '#ffe4a8', 0.9);
  const petal = new THREE.Mesh(petalGeometry, material);
  const baseX = -24 + (index % 7) * 7.6;
  const baseZ = -15 + (index % 5) * 7.8;
  petal.position.set(baseX, 5.2 + (index % 4) * 0.7, baseZ);
  petal.rotation.set(Math.PI / 2, 0, index * 0.7);
  parent.add(petal);
  return {
    mesh: petal,
    baseX,
    baseZ,
    speed: 0.28 + (index % 4) * 0.08,
    phase: index * 0.55,
    drift: 0.45 + (index % 3) * 0.22,
  };
}

function createMote(parent: THREE.Group, index: number, moteGeometry: THREE.BufferGeometry): THREE.Mesh {
  const mote = new THREE.Mesh(moteGeometry, createSoftSpriteMaterial('#ffe6a7', 0.62));
  const angle = (index / 20) * Math.PI * 2;
  const radius = 5.8 + (index % 5) * 1.5;
  mote.position.set(Math.cos(angle) * radius, 1.4 + (index % 4) * 0.62, Math.sin(angle) * radius);
  parent.add(mote);
  return mote;
}

export function buildAtmosphere3D(parent: THREE.Group): Atmosphere3DResult {
  const group = new THREE.Group();
  group.name = 'AtmosphereAndParticles';
  parent.add(group);

  const cloudMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.94, depthWrite: false });
  const cloudPuffGeometry = new THREE.SphereGeometry(1, 8, 6);
  const butterflyWingGeometry = new THREE.PlaneGeometry(0.27, 0.22);
  const petalGeometry = new THREE.PlaneGeometry(0.13, 0.2);
  const moteGeometry = new THREE.SphereGeometry(0.045, 5, 4);
  const clouds: CloudState[] = [];
  for (let index = 0; index < 7; index += 1) {
    clouds.push(createCloud(group, -50 + index * 17, 18 + (index % 3) * 2.4, -36 + (index % 4) * 23, 0.36 + (index % 3) * 0.13, cloudMaterial, cloudPuffGeometry));
  }

  const butterflies: ButterflyState[] = [];
  for (let index = 0; index < 8; index += 1) butterflies.push(createButterfly(group, index, butterflyWingGeometry));

  const petals: PetalState[] = [];
  for (let index = 0; index < 18; index += 1) petals.push(createPetal(group, index, petalGeometry));

  const motes: THREE.Mesh[] = [];
  for (let index = 0; index < 20; index += 1) motes.push(createMote(group, index, moteGeometry));

  const clickRingGroup = new THREE.Group();
  const outerMaterial = new THREE.MeshBasicMaterial({ color: '#fff0bf', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const innerMaterial = new THREE.MeshBasicMaterial({ color: '#f5bd4d', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 28), outerMaterial);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.08;
  const innerRing = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), innerMaterial);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.085;
  clickRingGroup.add(outerRing, innerRing);
  clickRingGroup.visible = false;
  group.add(clickRingGroup);
  let clickRingAge = 99;
  const clickRingLife = 0.88;

  const showClickRing = (x3d: number, z3d: number): void => {
    clickRingGroup.position.set(x3d, 0, z3d);
    clickRingGroup.visible = true;
    clickRingAge = 0;
    outerRing.scale.setScalar(0.55);
    innerRing.scale.setScalar(1);
  };

  const update = (elapsedSec: number, dt: number): void => {
    for (const cloud of clouds) {
      cloud.group.position.x += cloud.speed * dt;
      if (cloud.group.position.x > 64) cloud.group.position.x = -64;
    }

    for (const butterfly of butterflies) {
      const angle = elapsedSec * butterfly.speed + butterfly.phase;
      butterfly.group.position.set(
        butterfly.centerX + Math.cos(angle) * butterfly.radius,
        1.25 + Math.sin(angle * 2.4) * 0.34,
        butterfly.centerZ + Math.sin(angle) * butterfly.radius
      );
      butterfly.group.rotation.y = -angle;
      const flap = Math.sin(elapsedSec * 23 + butterfly.phase) * 0.78;
      butterfly.leftWing.rotation.y = flap;
      butterfly.rightWing.rotation.y = -flap;
    }

    for (const petal of petals) {
      const time = elapsedSec * petal.speed + petal.phase;
      petal.mesh.position.x = petal.baseX + Math.sin(time * 1.7) * petal.drift;
      petal.mesh.position.z = petal.baseZ + Math.cos(time * 1.3) * petal.drift;
      petal.mesh.position.y -= dt * petal.speed;
      petal.mesh.rotation.z += dt * (0.8 + petal.drift);
      if (petal.mesh.position.y < 0.65) {
        petal.mesh.position.y = 6.0 + (petal.phase % 1.5);
        petal.mesh.position.x = petal.baseX;
        petal.mesh.position.z = petal.baseZ;
      }
    }

    motes.forEach((mote, index) => {
      const angle = elapsedSec * (0.15 + (index % 4) * 0.025) + index;
      mote.position.y += Math.sin(elapsedSec * 1.3 + index) * dt * 0.05;
      mote.position.x += Math.cos(angle) * dt * 0.08;
      mote.position.z += Math.sin(angle) * dt * 0.08;
      const material = mote.material as THREE.MeshBasicMaterial;
      material.opacity = 0.45 + (Math.sin(elapsedSec * 2.4 + index) + 1) * 0.16;
    });

    if (clickRingAge < clickRingLife) {
      clickRingAge += dt;
      const progress = Math.min(1, clickRingAge / clickRingLife);
      outerRing.scale.setScalar(0.55 + progress * 1.6);
      innerRing.scale.setScalar(1 - progress * 0.42);
      outerMaterial.opacity = (1 - progress) * 0.88;
      innerMaterial.opacity = (1 - progress) * 0.65;
      if (progress >= 1) clickRingGroup.visible = false;
    }
  };

  return { group, showClickRing, update };
}

import * as THREE from 'three';
import type { AvatarRig3D } from './modelLoader3d';
import { groundHeightAt3D } from './world/ground3d';

// Cache the vertices around the actual soles after the rigid pieces have been batched.
// The two shoe shapes (round and rectangular) have different toe/heel offsets.
const soles = new WeakMap<THREE.Group, THREE.Vector3[]>();
function vertices(leg: THREE.Group) {
  const cached = soles.get(leg);
  if (cached) return cached;
  const points: THREE.Vector3[] = [];
  const v = new THREE.Vector3();
  for (const mesh of leg.children) {
    if (!(mesh instanceof THREE.Mesh)) continue;
    mesh.updateMatrix();
    const positions = mesh.geometry.getAttribute('position');
    for (let i=0; i<positions.count; i++) {
      v.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrix);
      if (v.y < -.29 && !points.some(p=>p.distanceToSquared(v)<1e-10)) points.push(v.clone());
    }
  }
  soles.set(leg,points);
  return points;
}

const point = new THREE.Vector3();
function gap(leg: THREE.Group) {
  const foot = vertices(leg);
  if (!foot.length) return 0;
  leg.updateWorldMatrix(true,false);
  let minY = Infinity;
  for (const vertex of foot) {
    point.copy(vertex).applyMatrix4(leg.matrixWorld);
    minY = Math.min(minY,point.y);
  }
  point.set(0,-.36,.028).applyMatrix4(leg.matrixWorld);
  return minY-groundHeightAt3D(point.x,point.z);
}

export function soleGap(rig: AvatarRig3D) {
  return Math.min(gap(rig.leftLegPivot),gap(rig.rightLegPivot));
}

export function plantFeet(rig: AvatarRig3D) {
  if (rig.animController || rig.isStandee) return;
  rig.bodyGroup.position.y -= THREE.MathUtils.clamp(soleGap(rig),-.22,.22);
}

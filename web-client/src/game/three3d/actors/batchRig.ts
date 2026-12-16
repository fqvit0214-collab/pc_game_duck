import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Bake only the rigid, untextured pieces attached to the same joint.
// Eye blinks, equipment pivots, shadows and animated overlays retain their objects.
export function batchRig(root: THREE.Group, animated: THREE.Object3D[]) {
  const groups: THREE.Group[] = [];
  root.traverse(obj => { if(obj instanceof THREE.Group) groups.push(obj); });
  for (const joint of groups) {
    const batches = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]>();
    for (const part of joint.children) {
      if (!(part instanceof THREE.Mesh) || part.children.length || !part.visible ||
          animated.includes(part) || part.userData.blinkHide || part.name) continue;
      const mat = part.material;
      if (!(mat instanceof THREE.MeshStandardMaterial) || mat.map || mat.transparent ||
          mat.vertexColors || mat.emissive.getHex() || mat.normalMap || mat.alphaMap ||
          mat.name || mat.roughnessMap || mat.metalnessMap || part instanceof THREE.InstancedMesh) continue;
      const key = [mat.side, mat.flatShading,
        part.renderOrder, part.castShadow, part.receiveShadow, !!part.geometry.index,
        Object.keys(part.geometry.attributes).sort().join()].join('/');
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key)!.push(part);
    }
    for (const parts of batches.values()) {
      if (parts.length < 2) continue;
      const geometries = parts.map(part => {
        part.updateMatrix();
        const g = part.geometry.clone().applyMatrix4(part.matrix);
        const count = g.getAttribute('position').count;
        const colors = new Float32Array(3 * count);
        const finish = new Float32Array(2 * count);
        for (let i=0; i<count; i++) {
          part.material.color.toArray(colors, i*3);
          finish[2*i] = part.material.roughness;
          finish[2*i+1] = part.material.metalness;
        }
        g.setAttribute('finish', new THREE.BufferAttribute(finish, 2));
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        return g;
      });
      const merged = mergeGeometries(geometries);
      geometries.forEach(g => g.dispose());
      if (!merged) continue;
      const first = parts[0];
      const material = first.material.clone();
      material.color.set(0xffffff);
      material.vertexColors = true;
      // Keep the exact surface finish per vertex instead of splitting each joint by colour and gloss.
      material.onBeforeCompile = shader => {
        shader.vertexShader = 'attribute vec2 finish; varying vec2 surfaceFinish;\n' +
          shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nsurfaceFinish=finish;');
        shader.fragmentShader = 'varying vec2 surfaceFinish;\n' + shader.fragmentShader
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=surfaceFinish.x;')
          .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=surfaceFinish.y;');
      };
      const mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      mesh.renderOrder = first.renderOrder;
      joint.remove(...parts);
      joint.add(mesh);
    }
  }
}

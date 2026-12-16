import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { WAIST_BY_ID, type WaistItem } from '../../../../../game-server/src/waist';
import { DESIGNS, enamel } from '../../waistArt';
import type { AvatarRig3D } from '../modelLoader3d';

// The catalogue uses absolute M, L, Q and C commands. Flip Y for the character rig.
function silhouette(item:WaistItem) {
  const shape = new THREE.Shape();
  const parts = DESIGNS[item.motif][0].match(/[A-Z]|-?\d+/g)!;
  let pos = 0;
  const x = () => Number(parts[pos++]) - 50;
  const y = () => -Number(parts[pos++]);
  while (pos < parts.length) {
    switch (parts[pos++]) {
      case 'M': shape.moveTo(x(), y()); break;
      case 'L': shape.lineTo(x(), y()); break;
      case 'Q': shape.quadraticCurveTo(x(), y(), x(), y()); break;
      case 'C': shape.bezierCurveTo(x(), y(), x(), y(), x(), y()); break;
      case 'Z': shape.closePath(); break;
      default: throw new Error('Invalid waist shape: ' + item.id);
    }
  }
  return shape;
}

function pendant(item:WaistItem) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#ffcf71';
  ctx.fillRect(0,0,128,128);
  ctx.translate(14,14);
  enamel(ctx,item);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  const body = new THREE.ExtrudeGeometry(silhouette(item), {
    depth: 9, curveSegments: 6, bevelThickness: 2, bevelSize: 1.8, bevelSegments: 2,
  });
  const uv = body.getAttribute('uv');
  const position = body.getAttribute('position');
  const caps = body.groups[0].count;
  for (let i=0; i<uv.count; i++) {
    if (i<caps) uv.setXY(i,(position.getX(i)+64)/128,(114+position.getY(i))/128);
    else uv.setXY(i,0.02,0.02);
  }
  body.clearGroups();
  body.translate(0,-30,-4.5);
  const mesh = new THREE.Mesh(body, new THREE.MeshStandardMaterial({
    map, roughness:0.36, metalness:0.16, emissiveMap:map, emissive:0x494949,
  }));
  mesh.name='enamel-'+item.id;
  return mesh;
}

function createWaist(item:WaistItem) {
  const pivot = new THREE.Group();
  pivot.name='waist-'+item.id;
  pivot.userData.itemId=item.id;
  pivot.position.set(0.222,0.469,0.087);
  pivot.scale.setScalar(0.00205);
  pivot.rotation.order='YXZ';
  const clasp = new THREE.TorusGeometry(10.5,3.5,6,18).translate(0,-9,0);
  const link = new THREE.CylinderGeometry(2.5,3,37,8).translate(0,-35,0);
  const bead = new THREE.SphereGeometry(6,10,6).translate(0,-25,0);
  const pin = new THREE.CylinderGeometry(3.5,4,50,8).rotateZ(Math.PI/2).translate(-24,0,0);
  const parts = [clasp,link,bead,pin];
  const metal = mergeGeometries(parts);
  parts.forEach(part=>part.dispose());
  pivot.add(new THREE.Mesh(metal,new THREE.MeshStandardMaterial({
    color:0xffd47a, metalness:0.45, roughness:0.27, emissive:0x482300,
  })),pendant(item));
  return pivot;
}

export function clearWaist(rig:AvatarRig3D){
  const current=rig.waist;
  if(!current)return;
  current.traverse(object=>{
    if(object instanceof THREE.Mesh){
      object.geometry.dispose();
      object.material.map?.dispose();
      object.material.dispose();
    }
  });
  current.removeFromParent();
  rig.waist=undefined;
}

export function syncWaist(rig:AvatarRig3D, id:string|null|undefined, phase:number, speed:number, time:number){
  if ((rig.waist?.userData.itemId ?? null) !== (id ?? null)) {
    clearWaist(rig);
    const item=id && WAIST_BY_ID.get(id);
    if(item) {
      rig.waist=createWaist(item);
      rig.bodyGroup.add(rig.waist);
    }
  }
  if(!rig.waist)return;
  const stride=Math.min(1,Math.abs(speed)/2.4);
  rig.waist.rotation.z=0.21+0.13*stride*Math.sin(phase)+0.025*Math.sin(time*2.3);
  rig.waist.rotation.x=0.12*stride*Math.cos(phase);
  rig.waist.rotation.y=0.24+0.09*Math.sin(time*2.4);
}

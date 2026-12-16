import * as THREE from 'three';
import { world2DTo3D } from '../three3d/coords3d';

type Shape = 'box' | 'leaf' | 'bud' | 'cone' | 'pole' | 'disk';
type XYZ = [number, number, number];
const geometry = {
  box: () => new THREE.BoxGeometry(),
  leaf: () => new THREE.IcosahedronGeometry(1, 0),
  bud: () => new THREE.IcosahedronGeometry(1, 1),
  cone: () => new THREE.ConeGeometry(1, 1, 9),
  pole: () => new THREE.CylinderGeometry(1, 1, 1, 10),
  disk: () => new THREE.CircleGeometry(1, 16),
};

export function groupAt(parent: THREE.Object3D, x: number, y: number) {
  const g = new THREE.Group();
  const p = world2DTo3D(x, y);
  g.position.set(p.x, 0, p.z);
  parent.add(g);
  return g;
}

export function mesh(parent: THREE.Object3D, shape: Shape, color: string, pos: XYZ, size: XYZ, rot: XYZ = [0,0,0]) {
  const obj = new THREE.Mesh(geometry[shape](), new THREE.MeshStandardMaterial({color, roughness: 0.78}));
  obj.position.set(...pos);
  obj.scale.set(...size);
  obj.rotation.set(...rot);
  obj.castShadow = obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}

export function hitArea(parent: THREE.Object3D, id: string, kind: string, size: XYZ, y = size[1] / 2) {
  const hit = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({visible: false}));
  hit.position.y = y;
  hit.userData = { propKind: kind, propId: id };
  parent.add(hit);
  return hit;
}

// Stable placements across visits. Each primitive is one instanced draw per batch.
export class Scenery {
  private seed = 7493;
  private batches = new Map<Shape, Array<{matrix: THREE.Matrix4; color: string}>>();
  private dummy = new THREE.Object3D();
  constructor(readonly root: THREE.Object3D) {}
  random() {
    this.seed = Math.imul(this.seed, 1664525) + 1013904223 >>> 0;
    return this.seed / 4294967296;
  }
  add(shape: Shape, color: string, pos: XYZ, size: XYZ, rot: XYZ = [0,0,0]) {
    const obj = this.dummy;
    obj.position.set(...pos);
    obj.scale.set(...size);
    obj.rotation.set(...rot);
    obj.updateMatrix();
    if (!this.batches.has(shape)) this.batches.set(shape, []);
    this.batches.get(shape)!.push({matrix: obj.matrix.clone(), color});
  }
  finish(shadows = true) {
    const color = new THREE.Color();
    for (const [shape, items] of this.batches) {
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.88, flatShading: true });
      const batch = new THREE.InstancedMesh(geometry[shape](),mat,items.length);
      items.forEach(({matrix,color:hex},i) => {
        batch.setMatrixAt(i,matrix);
        batch.setColorAt(i,color.set(hex));
      });
      batch.receiveShadow = true;
      batch.castShadow = shadows && shape !== 'disk';
      this.root.add(batch);
    }
    this.batches.clear();
  }
  groundPatch(x:number,z:number,rx:number,rz:number,color:string,y=0.012) {
    this.add('disk',color,[x,y,z],[rx,rz,1],[-Math.PI / 2,0,0]);
  }
  flowers(x:number,z:number,count:number,radius:number,palette:string[]) {
    for(let i=0;i<count;i++) {
      const a = i*2.4, r = radius*Math.sqrt(this.random());
      const dx=x+r*Math.sin(a), dz=z+r*Math.cos(a)*0.73;
      const h=0.09+this.random()*0.16;
      this.add('leaf',i%2 ? '#69994d' : '#8eb250',[dx,h*0.42,dz],[0.045,h,0.04],[0,a,0.32]);
      this.add('leaf',palette[i%palette.length],[dx,h*1.35,dz],[0.097,0.066,0.092]);
    }
  }
  sunflower(x:number,z:number,h:number,side:number) {
    const r = Math.min(0.34,h*0.255);
    const a = side*(0.18+this.random()*0.5);
    this.add('pole','#688737',[x,h/2,z],[0.033,h,0.033]);
    for (const sign of [-1,1]) {
      this.add('leaf',sign<0?'#72983b':'#88b94b',[x+sign*r*0.58,h*(0.49+0.09*sign),z],[r*0.82,r*0.28,r*0.36],[0,a,sign*0.5]);
    }
    for(let i=0;i<9;i++) {
      const theta = (i/9)*Math.PI*2;
      const dx=Math.sin(theta)*r*0.74;
      this.add('leaf',i%2?'#ffc326':'#ffdd46',[x+dx*Math.cos(a),h+Math.cos(theta)*r*0.7,z-dx*Math.sin(a)],[r*0.36,r*0.52,r*0.26],[-0.12,a,-theta]);
    }
    this.add('bud','#844820',[x,h,z],[r*0.59,r*0.59,r*0.34],[-0.16,a,0]);
    this.add('leaf','#b56926',[x+0.27*r*Math.sin(a),h+r*0.04,z+0.27*r*Math.cos(a)],[r*0.44,r*0.44,r*0.17],[-0.16,a,0]);
  }
}

// An occluder owns its materials. Invisible picking volumes stay independent.
export class Sightlines {
  private spans: Array<{nearGate:boolean; bounds:THREE.Box3; mats: Map<THREE.Material,{opacity:number;transparent:boolean;depthWrite:boolean}>; amount:number}> = [];
  private ray = new THREE.Ray();
  private point = new THREE.Vector3();
  private target = new THREE.Vector3();
  register(group: THREE.Object3D) {
    group.updateWorldMatrix(true,true);
    const bounds = new THREE.Box3();
    const mats = new Map<THREE.Material,{opacity:number;transparent:boolean;depthWrite:boolean}>();
    group.traverse(o=>{
      if (!(o instanceof THREE.Mesh) || Array.isArray(o.material) || !o.material.visible) return;
      bounds.expandByObject(o);
      const m=o.material;
      if(m.opacity>0)mats.set(m,{opacity:m.opacity,transparent:m.transparent,depthWrite:m.depthWrite});
    });
    if(group.name==='LotusPier')bounds.expandByVector(new THREE.Vector3(.28,.65,.28));
    // Include the near field of the lens, where a column can fill the edge of the view.
    if(group.name==='PortalArch')bounds.expandByVector(new THREE.Vector3(1.35,.6,1.75));
    this.spans.push({nearGate:group.name==='PortalArch',bounds,mats,amount:1});
  }
  update(camera: THREE.Camera,x:number,z:number,dt:number) {
    const end = this.target.set(x,1,z);
    this.ray.origin.copy(camera.position);
    this.ray.direction.subVectors(end,camera.position).normalize();
    const distance = camera.position.distanceTo(end);
    for(const span of this.spans) {
      const hit=this.ray.intersectBox(span.bounds,this.point);
      const hide=span.bounds.containsPoint(camera.position) || !!(hit && camera.position.distanceTo(hit)<distance-0.25);
      const goal=hide ? (span.nearGate?0:.035) : 1;
      if(span.amount===goal) continue;
      span.amount = THREE.MathUtils.damp(span.amount,goal,18,dt);
      if(Math.abs(span.amount-goal)<0.01) span.amount=goal;
      for(const [m,initial] of span.mats) {
        m.opacity=initial.opacity*span.amount;
        const blend=span.amount<1 || initial.transparent;
        m.depthWrite=span.amount===1 && initial.depthWrite;
        if(m.transparent!==blend) {
          m.transparent=blend;
          m.needsUpdate=true;
        }
      }
    }
  }
}

// The center of a ribbon follows a smooth curve. Its edges use the same
// tangent so the trail stays wide enough at bends.
export function trail(parent:THREE.Group, coords:number[][], width:number, color:string, y=0.024) {
  const curve=new THREE.CatmullRomCurve3(coords.map(([x,z])=>{
    const p=world2DTo3D(x,z);
    return new THREE.Vector3(p.x,y,p.z);
  }));
  const points=curve.getSpacedPoints(12*coords.length);
  const verts:number[]=[], indices:number[]=[];
  points.forEach((p,i)=>{
    const d=points[Math.min(points.length-1,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize();
    const half=width*(0.5+0.022*Math.sin(i*0.7));
    for (const side of [-1,1]) verts.push(p.x+d.z*half*side,y,p.z-d.x*half*side);
    const j=i*2;
    if(i) indices.push(j-2,j,j-1,j-1,j,j+1);
  });
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const strip=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.DoubleSide}));
  strip.receiveShadow=true;
  parent.add(strip);
  return points;
}

export function addMeadow(parent:THREE.Group,farm:boolean) {
  const batch=new Scenery(parent);
  const meadowColors=farm?['#acbe67','#c5ce78','#a0bd59']:['#92c473','#b3d981','#96c868'];
  const blooms=farm?['#ffc83c','#fff3ae','#fff8dd']:['#fff9ed','#f499a3','#fff3bc'];
  for(let i=0;i<64;i++) {
    const a=i*Math.PI/32;
    const x=Math.cos(a)*(77+batch.random()*14);
    const z=Math.sin(a)*(62+batch.random()*16);
    const h=5+batch.random()*12;
    batch.add('bud',i%3?'#96bd88':'#7daa83',[x,-1,z],[16,h,16]);
  }
  for(let i=0;i<96;i++) {
    const x=i<48 ? (i%2?65:-65) : (batch.random()-.5)*122;
    const z=i<48 ? (batch.random()-.5)*86 : i%2?45:-46;
    const h=2.3+batch.random()*5.3;
    batch.add('cone',i%3?'#77a168':'#608966',[x,h*.48,z],[1.8,h,1.8]);
  }
  for(let i=0;i<180;i++) {
    const x=batch.random()*118-59,z=batch.random()*76-38;
    if(farm && Math.abs(x)<3) continue;
    batch.groundPatch(x,z,1+batch.random()*2.4,0.5+batch.random(),meadowColors[i%3],0.004+i*0.00003);
    if(Math.abs(x)<6 && z>0)continue;
    batch.flowers(x,z,4+Math.floor(batch.random()*9),1.3,blooms);
  }
  const routes=farm ? [
    [[1200,1510],[1200,1310],[1100,1180],[1095,820],[1020,595],[500,520],[400,500]],
    [[1200,1300],[1310,1170],[1305,820],[1440,595],[1700,570],[2000,570]],
    [[420,520],[550,780],[630,1060],[850,1220],[1100,1190]],
    [[1310,1150],[1590,1150],[1800,1060],[1840,775],[1990,570]],
    [[1100,820],[750,825],[560,810]],[[1305,820],[1800,845],[2200,800]],
  ] : [
    [[1200,1510],[1200,1330],[1130,1180],[920,1100],[740,1040],[510,810],[400,535]],
    [[1130,1190],[1240,1000],[1180,800],[1200,530]],
    [[1190,830],[1440,890],[1710,1190],[1940,940],[2200,800]],
    [[1140,1280],[880,1325],[720,1370]],
  ];
  routes.forEach((route,index)=>{
    const points=trail(parent,route,index<2?2.6:1.75,farm?'#e4bd77':'#f1d8b1',0.016+index*0.0011);
    points.forEach((p,i)=>{
      if(i%4===0) batch.groundPatch(p.x+0.32,p.z,.28,.20,farm?'#cfa65e':'#e1bb90',0.027);
      if(!farm) for(let j=0;j<4;j++) {
        const x=p.x+batch.random()*3.2-1.6,z=p.z+batch.random()*2-1;
        batch.add('leaf',j%2?'#f79bb7':'#ffdee5',[x,.039,z],[.078,.014,.05],[0,i+j,0]);
      }
    });
  });
  for(const side of [-1,1]) for(let i=0;i<36;i++) {
    const z=27-i*.59,x=side*(4.6+Math.sin(i*.4)*.65+batch.random()*.76);
    batch.flowers(x,z,6,.45,blooms);
  }
  batch.finish(false);
}

export function blossomTree(parent:THREE.Group,sight:Sightlines) {
  const b=new Scenery(parent);
  b.add('pole','#84563e',[0,1.34,0],[.22,2.68,.22],[0,0,-.055]);
  for(const side of [-1,1]) b.add('pole','#8e5b44',[side*.53,2.08,0],[.13,1.9,.13],[0,0,-side*.72]);
  for(let i=0;i<15;i++) {
    const a=i*2.4,dx=Math.cos(a)*1.55,dz=Math.sin(a)*1.24;
    const h=2.84+0.35*Math.sin(i*7);
    b.add('bud',['#f992af','#ffb3c5','#ffc9d0','#ffd2dd'][i%4],[dx,h,dz],[1.08,.89,1.06]);
    for(let j=0;j<4;j++)b.add('leaf',j%2?'#ffe2e5':'#ffb7cf',[dx+b.random()*1.4-.7,h+.68,dz+b.random()*1.4-.7],[.45,.36,.44]);
  }
  b.add('bud','#ffcedb',[0,3.67,0],[1.92,1.23,1.7]);
  b.flowers(0,0,26,1.9,['#ffb5c6','#fff6e5']);
  b.finish();
  sight.register(parent);
}

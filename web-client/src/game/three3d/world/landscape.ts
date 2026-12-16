import * as T from 'three';
import { usePrefs } from '../../preferences';
import { useDisplay } from '../engine/display';
import { climate } from './climate';

// Only the static environment groups participate. Actors, signs, interactive volumes,
// animated water and individually fading parts keep their own transforms.
export function instanceLandscape(scene:T.Scene){
  for(const name of ['FoliageAndTownProps','TerrainAndPaths']){
    const root=scene.getObjectByName(name);
    if(!root)continue;
    root.updateWorldMatrix(true,true);
    const inverse=root.matrixWorld.clone().invert();
    const buckets=new Map<string,T.Mesh[]>();
    root.traverseVisible(o=>{
      if(!(o instanceof T.Mesh) || o instanceof T.InstancedMesh || o.children.length || o.name ||
        !(o.material instanceof T.MeshStandardMaterial) || o.material.transparent || o.material.emissive.getHex() ||
        o.userData.building || o.userData.propId)return;
      const key=[o.geometry.uuid,o.material.uuid,o.castShadow,o.receiveShadow].join('/');
      if(!buckets.has(key))buckets.set(key,[]);
      buckets.get(key)!.push(o);
    });
    for(const list of buckets.values()){
      if(list.length<3)continue;
      const first=list[0];
      const batch=new T.InstancedMesh(first.geometry,first.material,list.length);
      batch.castShadow=first.castShadow;
      batch.receiveShadow=first.receiveShadow;
      const matrix=new T.Matrix4();
      list.forEach((child,i)=>{
        batch.setMatrixAt(i,matrix.multiplyMatrices(inverse,child.matrixWorld));
        child.removeFromParent();
      });
      batch.computeBoundingSphere();
      root.add(batch);
    }
  }
}

// A 120 m light grid. Each cell carries diffuse colour from nearby surfaces
// and a separate rain exposure value under eaves.
export function bakeGround(scene:T.Scene){
  const n=96;
  const bytes=new Uint8Array(n*n*4);
  const surfaces:Array<{bounds:T.Box3; roof:boolean; tint:T.Color}>=[];
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{
    if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial))return;
    const roof=o.material.name==='TownWall';
    if(!roof && !['CobblestoneRoad','FountainPlaza','BridgeDeck'].includes(o.name))return;
    surfaces.push({bounds:new T.Box3().setFromObject(o),roof,tint:o.material.color});
  });
  const shade=new T.Color();
  const grass=new T.Color(.066,.132,.052);
  const paving=new T.Color(.202,.123,.075);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=(i+.5)*120/n-60, z=(j+.5)*120/n-60;
    let street=0, cover=0, wallBounce=0;
    const tint=new T.Color(0,0,0);
    for(const {bounds:b,roof,tint:wall} of surfaces){
      const distance=Math.hypot(Math.max(0,b.min.x-x,x-b.max.x),Math.max(0,b.min.z-z,z-b.max.z));
      if(roof){
        cover=Math.max(cover,1-T.MathUtils.smoothstep(distance,.45,1.8));
        const weight=.065*(1-T.MathUtils.smoothstep(distance,0,4));
        tint.r+=wall.r*weight;
        tint.g+=wall.g*weight;
        tint.b+=wall.b*weight;
        wallBounce+=weight;
      }else street=Math.max(street,1-T.MathUtils.smoothstep(distance,.1,4));
    }
    shade.copy(grass).lerp(paving,street);
    if(wallBounce)shade.add(tint);
    const k=4*(j*n+i);
    bytes[k]=Math.min(255,shade.r*850);
    bytes[k+1]=Math.min(255,shade.g*850);
    bytes[k+2]=Math.min(255,shade.b*850);
    bytes[k+3]=255*(1-cover*.97);
  }
  const grid=new T.DataTexture(bytes,n,n);
  grid.minFilter=grid.magFilter=T.LinearFilter;
  grid.needsUpdate=true;
  return grid;
}

export function skyProbe(renderer:T.WebGLRenderer,scene:T.Scene) {
  const sky=scene.getObjectByName('StorybookSkyDome') as T.Mesh;
  const room=new T.Scene();
  const dome=new T.Mesh(sky.geometry,sky.material);
  dome.frustumCulled=false;
  room.add(dome);
  const filter=new T.PMREMGenerator(renderer);
  let current:T.WebGLRenderTarget|undefined;
  let next=0, previous=-10, kind='';
  function update(time:number){
    if(time<next)return;
    const lite=useDisplay.getState().quality==='light';
    next=time+(lite?8:3);
    const key=climate.kind+usePrefs.getState().clouds+lite;
    if(kind===key && Math.abs(previous-climate.phase)<.09)return;
    kind=key;
    previous=climate.phase;
    const image=filter.fromScene(room,.045,.1,190,{size:64});
    scene.environment=image.texture;
    current?.dispose();
    current=image;
  }
  return {update,dispose(){
    scene.environment=null;
    current?.dispose();
    filter.dispose();
    room.clear();
  }};
}

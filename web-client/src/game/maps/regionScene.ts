import * as THREE from 'three';
import type { Region } from './regions';
import { RegionKit } from './regionModels';
import type { Sightlines } from './scenery';
import { coast, hotSprings, sweets } from './shoreAndVillage';
import { maple, reeds } from './forestAndMarsh';
import { carnival, aurora } from './skyAndLake';
import { readBook, suggest, useVisit } from './passport';
import { useGameStore } from '../../store/useGameStore';

const builders:Record<string,(k:RegionKit)=>void>={
  map4:coast,map5:sweets,map6:hotSprings,map7:reeds,map8:maple,map9:carnival,map10:aurora,
};

export class RegionScene extends RegionKit {
  private readonly cursor:THREE.Mesh;
  constructor(root:THREE.Group,region:Region,sight:Sightlines){
    super(root,region,sight);
    builders[region.id](this);
    this.finish();
    this.cursor=new THREE.Mesh(new THREE.ConeGeometry(.23,.44,6),new THREE.MeshBasicMaterial({color:'#ffcb33'}));
    this.cursor.rotation.z=Math.PI;
    root.add(this.cursor);
  }

  update(t:number,x:number,z:number) {
    const {weather,user,localPos}=useGameStore.getState();
    const p=readBook(user.id),now=Date.now();
    const visit=useVisit.getState();
    const target=suggest(this.region.id,p,weather==='storm',now,visit.kind,visit.until-now,localPos).id;
    this.cursor.visible=false;
    for(const [id,tag] of this.markers){
      const g=this.at(id);
      const distance=Math.hypot(x-g.position.x,z-g.position.z);
      tag.visible=distance>2.25 && (distance<5.9 || (id===target&&distance<18));
      if(id===target && g.visible && distance>2.25){
        this.cursor.visible=true;
        this.cursor.position.copy(g.position);
        this.cursor.position.y+=(tag.position.y+.62)*g.scale.y+.13*Math.cos(t*4);
      }
    }
    for(const tick of this.ticks)tick(t,p,weather,now);
  }
}

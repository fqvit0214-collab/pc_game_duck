import * as THREE from 'three';
import { createNameplateSprite } from '../three3d/actors/particles3d';
import { world2DTo3D } from '../three3d/coords3d';
import type { WeatherKind } from '../../types/game';
import type { Region } from './regions';
import type { Passport } from './passport';
import { groupAt, mesh, Scenery, Sightlines, hitArea, trail } from './scenery';

export const palette=['#ff6766','#ffab4c','#ffe15e','#73dc9b','#53d6de','#639dff','#b789fb','#f78acf'];
export const tau=2*Math.PI;
type Tick=(t:number,p:Passport,weather:WeatherKind,now:number)=>void;
export interface Motion {kind:string;id:string;start:number;duration:number}
export class RegionKit {
  readonly land:Scenery;
  readonly groups=new Map<string,THREE.Group>();
  readonly markers=new Map<string,THREE.Sprite>();
  readonly hits:THREE.Mesh[]=[];
  readonly ticks:Tick[]=[];
  readonly seats:THREE.Object3D[]=[];
  readonly cabins:THREE.Object3D[]=[];
  motion?:Motion;
  constructor(readonly root:THREE.Group,readonly region:Region,readonly sight:Sightlines) {
    this.land=new Scenery(root);
    for(const s of region.stops) {
      const nearWater=s.id.startsWith('bath')||s.id==='surf';
      const g=groupAt(root,s.x,s.y-(nearWater?12:25));
      g.name=s.id;
      const deck=region.obstacles.find(o=>o.kind==='ellipse'&&o.deck&&s.x>=o.deck.x && s.x<=o.deck.x+o.deck.w && s.y>=o.deck.y && s.y<=o.deck.y+o.deck.h);
      if(deck)g.position.y=.2;
      this.groups.set(s.id,g);
    }
  }
  at(id:string) {return this.groups.get(id)!;}
  target(g:THREE.Group,id:string,width:number,height:number,depth:number) {
    this.hits.push(hitArea(g,id,'station',[width,height,depth]));
  }
  finish() {
    this.land.finish();
    for (const s of this.region.stops) {
      const g=this.at(s.id);
      if(!g.children.length) {
        const label=new Scenery(g);
        label.add('pole','#794c33',[0,.45,0],[.06,.9,.06]);
        label.add('box','#ffdda4',[0,.88,0],[.85,.47,.16]);
        label.add('leaf',this.region.color,[0,.9,.11],[.18,.13,.07]);
        label.finish();
      }
      const tag=createNameplateSprite(g.userData.caption??s.title,false);
      tag.position.set(0,g.userData.labelHeight??1.68,0);
      g.add(tag);
      this.markers.set(s.id,tag);
      if(!this.hits.some(m=>m.parent===g)) this.target(g,s.id,1.95,1.65,1.9);
    }
  }
  path(points:number[][],color:string,width=2.6) {
    trail(this.root,points,width,color,.022+this.root.children.length*.00005);
  }
  progress(kind:string,t:number) {
    return this.motion?.kind===kind ? Math.min(1,Math.max(0,(t-this.motion.start)/this.motion.duration)):0;
  }
}

export function torus(parent:THREE.Object3D,color:string,r:number,tube:number,x:number,y:number,z:number,horizontal=false) {
  const ring=new THREE.Mesh(new THREE.TorusGeometry(r,tube,7,36),new THREE.MeshStandardMaterial({color,roughness:.56}));
  ring.position.set(x,y,z);
  if(horizontal)ring.rotation.x=-Math.PI/2;
  parent.add(ring);
  return ring;
}
export function glow(parent:THREE.Object3D,color:string,x:number,y:number,z:number,r=.14) {
  const star=new THREE.Mesh(new THREE.IcosahedronGeometry(r,1),new THREE.MeshBasicMaterial({color}));
  star.position.set(x,y,z);
  parent.add(star);
  return star;
}
export function hillRing(k:RegionKit,colors:string[],snow=false) {
  const b=k.land;
  for(let i=0;i<56;i++) {
    const a=i*tau/56;
    const x=Math.cos(a)*(81+b.random()*11),z=Math.sin(a)*(60+b.random()*11);
    const h=7+b.random()*14;
    b.add('cone',colors[i%colors.length],[x,h*.42-2,z],[12,h,12]);
    if(snow)b.add('cone','#f2f6fe',[x,h*.77-2,z],[3.8,h*.31,3.8]);
  }
}
export function pine(b:Scenery,x:number,z:number,h:number,snow=false) {
  b.add('pole','#765343',[x,.23*h,z],[.042*h,h*.46,.042*h]);
  for(let i=0;i<3;i++) {
    const radius=(.27-.055*i)*h;
    b.add('cone',i===0?'#28605b':'#39786c',[x,h*(.38+.18*i),z],[radius,.49*h,radius]);
    if(snow)b.add('cone','#f1faff',[x,h*(.45+.18*i),z],[.84*radius,.42*h,.84*radius]);
  }
}

export function grove(k:RegionKit,x:number,y:number,colors:string[],size=1) {
  const g=groupAt(k.root,x,y);
  g.scale.setScalar(size);
  const b=new Scenery(g);
  b.add('pole','#8c5832',[0,1.66,0],[.28,3.32,.28]);
  for(let j=0;j<7;j++) {
    const a=j*2.4;
    b.add('bud',colors[j%colors.length],[Math.sin(a)*1.08,3.25+j*.22,Math.cos(a)],[1.55,1.48,1.58]);
  }
  b.finish();
  k.sight.register(g);
}
export function hut(k:RegionKit,id:string,x:number,y:number,body:string,roof:string,style='cabin') {
  const g=groupAt(k.root,x,y);
  const b=new Scenery(g);
  const cake=style==='cake';
  b.add('box','#ae764d',[0,.21,.05],[10.3,.42,7.12]);
  if(cake) {
    b.add('pole',body,[0,2.53,0],[4.88,4.84,3.64]);
    b.add('bud',roof,[0,4.88,0],[5.38,1.6,4.03]);
    for(let i=0;i<22;i++) {
      const a=tau*i/22;
      b.add('bud','#fff3d8',[Math.cos(a)*4.72,4.74,Math.sin(a)*3.51],[.88,.88+.46*Math.cos(i*3),.63]);
    }
    b.add('bud','#ef5051',[0,6.65,0],[1.23,1.22,1.23]);
    b.add('leaf','#69ab53',[.52,7.84,0],[.72,.22,.35],[0,0,.3]);
  }else{
    b.add('box',body,[0,2.63,0],[10.05,4.95,6.85]);
    for(const side of [-1,1]) {
      b.add('box',roof,[side*2.65,6.23,0],[6.4,.43,8.35],[0,0,-side*.48]);
      b.add('box','#704833',[side*4.82,2.53,3.49],[.29,5.1,.25]);
    }
    b.add('cone',body,[0,5.75,0],[6,3.5,4.8],[0,Math.PI/4,0]);
    b.add('box','#9c6547',[3,6.5,-1.62],[.88,2.9,.94]);
    b.add('box',roof,[3,7.92,-1.62],[1.12,.29,1.14]);
  }
  for(const side of [-1,1]){
    const wx=side*3.1;
    b.add('box','#8a583c',[wx,2.42,3.46],[2.1,2.12,.39]);
    const pane=mesh(g,'box','#ffdf84',[wx,2.42,3.7],[1.8,1.85,.1]);
    pane.material.roughness=.24;
    pane.material.emissive.set('#ffc95f');
    pane.castShadow=false;
    b.add('box','#8a583c',[wx,2.42,3.8],[.11,1.85,.12]);
    b.add('box','#8a583c',[wx,2.42,3.8],[1.85,.1,.12]);
    b.add('box','#aa6e49',[wx,1.25,3.75],[2.45,.46,.5]);
    for(let i=-3;i<=3;i++)b.add('bud',i%2?'#ef806d':'#ffdd75',[wx+i*.31,1.61,3.85],[.21,.23,.2]);
  }
  b.add('box','#885536',[0,1.5,3.67],[2.08,3,.28]);
  b.add('bud','#885536',[0,2.94,3.67],[1.04,.76,.14]);
  b.add('bud','#ffcc6a',[.61,1.44,3.88],[.11,.11,.11]);
  b.add('box',roof,[0,.16,4.18],[3.26,.31,1.09]);
  b.finish();
  k.target(g,id,10,5.8,7.12);
  k.sight.register(g);
  return g;
}
export function kiosk(k:RegionKit,id:string,color:string) {
  const g=k.at(id);
  const b=new Scenery(g);
  b.add('box','#b77342',[0,.58,0],[2.25,1.16,1.12]);
  b.add('box','#ffe6af',[0,1.21,0],[2.6,.16,1.4]);
  for(const side of [-1,1])b.add('pole','#865135',[side,1.94,-.25],[.055,1.72,.055]);
  for(let j=0;j<8;j++){
    const tint=j%2?color:'#fff5d3',x=(j-3.5)*.36;
    b.add('box',tint,[x,2.78,0],[.37,.13,1.65],[.17,0,0]);
    b.add('bud',tint,[x,2.53,.79],[.205,.22,.1]);
  }
  b.finish();g.userData.labelHeight=3.47;
  k.target(g,id,2.64,3,1.47);
  return g;
}

export function trampoline(k:RegionKit,id:string,tint:string) {
  const g=k.at(id);
  mesh(g,'pole',tint,[0,.16,0],[1.9,.32,1.9]);
  torus(g,'#fff9d9',1.79,.15,0,.34,0,true);
  const pad=mesh(g,'pole','#ffca64',[0,.335,0],[1.42,.06,1.42]);
  k.target(g,id,3.8,.85,3.8);
  k.ticks.push(t=>{if(k.motion?.id===id)pad.position.y=.335+.14*Math.abs(Math.sin(t*8));else pad.position.y=.335;});
}
export function scatter(k:RegionKit,colors:string[],n=250){
  const b=k.land;
  for(let i=0;i<n;i++) {
    const x=b.random()*115-57.5,z=b.random()*71-35;
    if(Math.abs(x)<4||k.region.water.some(w=>Math.hypot((x*20+1200-w.cx)/w.rx,(z*20+812-w.cy)/w.ry)<1.06))continue;
    b.groundPatch(x,z,.44+b.random()*.6,.26+b.random()*.36,colors[i%colors.length],.014);
    if(i%3===0)b.flowers(x,z,5,.76,colors);
  }
}

export function pool(k:RegionKit,x:number,y:number,rx:number,ry:number,color:string,edge:string) {
  const g=groupAt(k.root,x,y);
  const water=mesh(g,'pole',color,[0,.064,0],[rx,.125,ry]);
  water.geometry.dispose();
  water.geometry=new THREE.CylinderGeometry(1,1,1,72);
  water.material.roughness=.23;
  water.name='Lagoon';
  const b=new Scenery(g);
  for(let i=0;i<64;i++){
    const a=i*tau/64;
    const size=Math.min(1.34,Math.max(.54,rx*.065));
    b.add('bud',i%3?edge:'#ffe6b5',[Math.cos(a)*rx,.04,Math.sin(a)*ry],[size,.18+b.random()*.14,size*.74]);
  }
  for(let i=0;i<60;i++){
    const a=i*2.4,rad=Math.sqrt(b.random())*.94;
    b.add('leaf','#c2ffff',[Math.cos(a)*rx*rad,.142,Math.sin(a)*ry*rad],[b.random()*.57+.1,.015,.055]);
  }
  b.finish(false);
  k.ticks.push(t=>{water.position.y=.064+.022*Math.sin(t*2);});
  return g;
}

export function boardwalk(k:RegionKit,wood:boolean){
  for(const o of k.region.obstacles){
    if(o.kind!=='ellipse'||!o.deck)continue;
    const d=o.deck, b=k.land, count=32;
    for(let i=0;i<count;i++){
      const p=world2DTo3D(d.x+d.w/2,d.y+(i+.5)*d.h/count);
      const color=wood?(i%2?'#b07a52':'#da9c60'):palette[Math.floor(i/4)];
      b.add('box',color,[p.x,.11,p.z],[d.w/20,.18,d.h/count/20-.018]);
      for(const side of [-1,1]) {
        const x=p.x+side*(d.w/40-.04);
        if(i%3===0){
          b.add('pole',wood?'#956341':'#ffecc6',[x,.42,p.z],[.12,.9,.12]);
          b.add('bud','#fff6ab',[x,.94,p.z],[.18,.18,.18]);
        }
      }
    }
  }
}

import * as THREE from 'three';
import { createNameplateSprite } from '../three3d/actors/particles3d';
import { getMapDef, type MapDef } from './mapConfigs';
import { groupAt, mesh, Scenery, Sightlines } from './scenery';

export function addGates(parent:THREE.Group, map:MapDef, sight:Sightlines) {
  const hitboxes:THREE.Mesh[]=[];
  const labels:THREE.Sprite[]=[];
  for(const gate of map.portals) {
    const g=groupAt(parent,gate.x,gate.y);
    const b=new Scenery(g);
    const dest=getMapDef(gate.to);
    const farm=dest.id==='map3';
    const gateColor=dest.id==='map4'?'#47c5d4':dest.id==='map5'?'#ed8a47':dest.leafColor;
    if(!dest.implemented) {
      for (const x of [-.6,.6]) b.add('pole','#895232',[x,.4,0],[.06,.8,.06]);
      b.add('box','#f5bb4f',[0,.74,0],[1.76,.46,.12]);
      for(let i=-2;i<=2;i++)b.add('box','#9c6126',[i*.32,.74,.072],[.12,.46,.02],[0,0,-.38]);
      b.flowers(0,0,14,1.1,['#fd9939','#ffeab0']);
    } else {
      const arch=new THREE.Group();
      g.add(arch);
      const frame=new Scenery(arch);
      for(const sign of [-1,1]){
        frame.add('pole','#eacf98',[sign*1.48,1.22,0],[.19,2.44,.19]);
        frame.add('pole','#aa7849',[sign*1.48,.22,0],[.32,.44,.32]);
        for(let i=0;i<5;i++){
          frame.add('leaf','#679657',[sign*1.48+.17*Math.cos(i*3),.6+i*.41,.16],[.29,.17,.22],[0,.32,i*.62]);
        }
        b.flowers(sign*1.48,0,18,.83,farm?['#ffde5c','#ee883d']:['#f988aa','#fffbd6']);
      }
      for(let i=0;i<=20;i++) {
        const a=i*Math.PI/20;
        const x=1.48*Math.cos(a),y=2.43+1.48*Math.sin(a);
        frame.add('bud',farm?'#89aa45':dest.id==='town'?'#75ad9a':gateColor,[x,y,0],[.29,.26,.26]);
        if(i%3===1) {
          frame.add('bud',farm?'#ffcc30':'#fff3df',[x,y,.17],[.29,.29,.13]);
          frame.add('bud',farm?'#905027':'#fa8e86',[x,y,.3],[.132,.132,.07]);
        }
      }
      frame.finish();
      arch.name='PortalArch';
      const curtain=new THREE.Mesh(new THREE.PlaneGeometry(2.55,2.66),new THREE.MeshBasicMaterial({
        color:farm?'#fff4aa':'#fce1ff',transparent:true,opacity:.15,side:THREE.DoubleSide,depthWrite:false
      }));
      curtain.position.y=1.38;
      arch.add(curtain);
      sight.register(arch);
    }
    b.finish();
    const label=createNameplateSprite(dest.implemented ? gate.label+'  ›' : gate.label+' · 筹备中',false);
    label.position.y=dest.implemented?4.85:1.48;
    g.add(label);
    labels.push(label);
    const hit=new THREE.Mesh(new THREE.BoxGeometry(dest.implemented?3.4:1.9,dest.implemented?4:1.05,.62),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.y=dest.implemented?2:.53;
    hit.userData.portalTo=gate.to;
    g.add(hit);
    hitboxes.push(hit);
  }
  const update=(x:number,z:number)=>{
    labels.forEach(label=>{
      const p=label.parent!.position;
      label.visible=Math.hypot(x-p.x,z-p.z)<10.5;
    });
  };
  return {hitboxes,update};
}

export function addMarket(parent:THREE.Group) {
  const cart=groupAt(parent,1550,1005);
  cart.rotation.y=-.5;
  const b=new Scenery(cart);
  b.add('box','#64c8bd',[0,.96,0],[2.28,1.01,1.11]);
  b.add('box','#f0cf95',[0,1.49,0],[2.55,.14,1.36]);
  for(const side of [-1,1]){
    b.add('pole','#8c593a',[side,.48,.55],[.41,.14,.41],[Math.PI/2,0,0]);
    b.add('pole','#ffd789',[side,.48,.635],[.2,.03,.2],[Math.PI/2,0,0]);
    b.add('pole','#966342',[side,1.95,0],[.055,1.6,.055]);
  }
  for(let i=0;i<8;i++) {
    const x=(i-3.5)*.36;
    const color=i%2?'#fdf1d2':'#fb8772';
    b.add('box',color,[x,2.75,0],[.365,.11,1.72],[.18,0,0]);
    b.add('bud',color,[x,2.52,.81],[.213,.2,.095]);
  }
  b.finish();
  const juices=new THREE.Group(),umbrellas=new THREE.Group();
  cart.add(juices,umbrellas);
  const glass=new Scenery(juices);
  for(let i=0;i<5;i++){
    const x=i*.36-.72;
    glass.add('pole',i%2?'#ffa738':'#ff8685',[x,1.76,0],[.134,.4,.134]);
    glass.add('pole','#fff5de',[x,1.98,0],[.15,.04,.15]);
    glass.add('pole','#58abbb',[x+.03,2.08,0],[.018,.25,.018],[0,0,-.22]);
  }
  glass.finish();
  for(let i=-1;i<=1;i++){
    const x=i*.55;
    mesh(umbrellas,'pole','#895b49',[x,1.91,0],[.024,.82,.024]);
    mesh(umbrellas,'cone',i?'#ffc341':'#76aadf',[x,2.19,0],[.36,.38,.36]);
  }
  const sign=createNameplateSprite('冰饮小车',false);
  const wetSign=createNameplateSprite('雨伞借用处',false);
  for(const l of [sign,wetSign]){l.position.set(0,3.25,0); cart.add(l);}
  return (wet:boolean,x:number,z:number)=>{
    juices.visible=!wet;
    umbrellas.visible=wet;
    const nearby=Math.hypot(x-cart.position.x,z-cart.position.z)<7;
    sign.visible=nearby&&!wet;
    wetSign.visible=nearby&&wet;
  };
}

export function addCrownReflection(parent:THREE.Group) {
  const crown=groupAt(parent,1200,866);
  const b=new Scenery(crown);
  b.add('box','#ffc441',[0,.89,0],[1.3,.06,.23]);
  for(let i=-1;i<=1;i++) {
    b.add('cone','#ffcf36',[i*.44,.905,0],[.243,.72-.18*Math.abs(i),.055],[-Math.PI/2,0,0]);
    b.add('bud','#fff2aa',[i*.44,.93,-.39+Math.abs(i)*.09],[.092,.05,.092]);
  }
  b.finish(false);
  const sign=createNameplateSprite('点皇冠 · 和鸭鸭合影',false);
  sign.position.set(0,1.48,0);
  crown.add(sign);
  return (t:number,x:number,z:number,posing:boolean)=>{
    crown.position.y=.025*Math.sin(t*3);
    sign.visible=!posing && Math.hypot(x,z-crown.position.z)<9;
  };
}

export function dressHouse(g:THREE.Group,farm:boolean) {
  const b=new Scenery(g);
  const trim=farm?'#fff4cb':'#9c583d';
  for(const x of [-5,-1.04,1.04,5]) {
    b.add('box',trim,[x,3.22,3.67],[.16,6.45,.16]);
  }
  for(const z of [-3.62,3.62]) {
    b.add('box',trim,[0,6.42,z],[11.05,.24,.28]);
  }
  for(const x of [-3,3]) {
    b.add('box',trim,[x,3.6,3.835],[.105,1.65,.09]);
    b.add('box',trim,[x,3.6,3.835],[2.73,.105,.09]);
    b.add('box','#975436',[x,2.66,3.87],[2.9,.32,.62]);
    for(let j=-4;j<=4;j++) {
      b.add('bud',j%2?'#faac9b':'#ffda6e',[x+j*.275,2.93,3.95],[.2,.24,.2]);
    }
  }
  for(let i=-4;i<=4;i++){
    b.add('box',i%2===0?'#ffefd6':farm?'#c94d35':'#f3839b',[i*.36,3.03,4.12],[.37,.14,1.45],[.26,0,0]);
  }
  b.add('box',trim,[0,.10,4.18],[2.55,.19,.9]);
  b.add('bud','#e3b646',[.55,1.13,3.92],[.105,.105,.1]);
  b.finish();
}

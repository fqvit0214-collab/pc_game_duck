import * as THREE from 'three';
import { useGameStore } from '../../store/useGameStore';
import { gameEventBus } from '../eventBus';
import { playSound } from '../../utils/audio';
import { cancelEmote3D, type Actor3D, type ParticleSystem3D } from '../three3d/choreography3d';
import { world2DTo3D } from '../three3d/coords3d';
import { createNameplateSprite } from '../three3d/actors/particles3d';
import { disposeObjectTree } from '../three3d/sceneWorld3d';
import { addMarket, addCrownReflection } from './square';
import { groupAt, mesh, hitArea, Scenery } from './scenery';
import { picnicMat } from './landmarks';
import { keepClue,retained } from './guide';
import { readBook } from './passport';
import { earn,remember } from './album';
import { advanceTrip, tripStage } from './diary';
import { CanalTrail, type DuckPose } from './canalTrail';
import type { MapWorld3D } from './buildMapWorld3D';

interface Activity {
  kind:'mat'|'crown'|'swing'|'harvest'|'letter'|'clue';
  id:string;
  x:number;
  z:number;
  age:number;
  initial:DuckPose[];
}

function footprintPath(root:THREE.Group,from:[number,number],to:[number,number],count:number){
  const steps=new THREE.Group();
  root.add(steps);
  const b=new Scenery(steps);
  const a=world2DTo3D(...from),end=world2DTo3D(...to);
  const angle=Math.atan2(end.x-a.x,end.z-a.z);
  for(let i=0;i<count;i++){
    const x=THREE.MathUtils.lerp(a.x,end.x,i/count)+.14*Math.cos(angle)*(i%2?1:-1);
    const z=THREE.MathUtils.lerp(a.z,end.z,i/count)-.14*Math.sin(angle)*(i%2?1:-1);
    b.add('leaf','#4d8c88',[x,.072,z],[.104,.013,.088],[0,angle,0]);
    for(const offset of [-.66,0,.66])b.add('leaf','#4d8c88',[x+.097*Math.sin(angle+offset),.072,z+.097*Math.cos(angle+offset)],[.043,.014,.093],[0,angle+offset,0]);
  }
  b.finish(false);
  return steps;
}

export class Outing {
  readonly targets:THREE.Mesh[]=[];
  private readonly root=new THREE.Group();
  private readonly history=new CanalTrail();
  private readonly cleanups:Array<()=>void>=[];
  private action?:Activity;
  private track?:THREE.Group;
  private following=false;
  private poolAge=0;
  private arrived=false;
  private ripple?:THREE.Mesh<THREE.RingGeometry,THREE.MeshBasicMaterial>;
  private readyToShoot=false;
  private awardPending=false;
  private readonly tickWeather:Array<(wet:boolean,time:number)=>void>=[];
  private readonly seatPoint=new THREE.Vector3();
  private readonly keepsake = new THREE.Group();
  private readonly seeds = new THREE.Group();
  get active(){return this.action?.kind ?? null;}
  get canTakePhoto(){return this.readyToShoot;}

  constructor(private map:string, scene:THREE.Scene, private actor:Actor3D, private particles:ParticleSystem3D,
    private world:Partial<MapWorld3D>,private photo:(ready:boolean)=>void){
    scene.add(this.root);
    this.root.add(this.keepsake, this.seeds);
    this.keepsake.visible = this.seeds.visible = false;
    if (map==='map3' || map==='town') {
      const note = new Scenery(this.keepsake);
      note.add('box',map==='town'?'#fff2c1':'#ffc3d9',[0,0,0],[.53,.35,.045]);
      note.add('box','#ef986d',[0,-.11,.031],[.43,.04,.016]);
      for (let i=0; i<5; i++) {
        const a = i*2*Math.PI/5;
        note.add('leaf',map==='town'?'#ffb800':'#ed507b',[Math.sin(a)*.067,.025+Math.cos(a)*.067,.042],[.04,.073,.022],[0,0,-a]);
      }
      note.add('bud','#fff4ad',[0,.025,.063],[.048,.048,.028]);
      note.finish(false);
    }
    if (map==='map3') {
      const grain = new Scenery(this.seeds);
      for (let i=0; i<5; i++) {
        grain.add('leaf',i%2?'#4d2c17':'#ffbd26',[(i%3-1)*.105,.06*Math.sin(i*3),.097*Math.cos(i*3)],[.063,.1,.052],[.3,i,i]);
      }
      grain.finish(false);
    }
    this.targets.push(...world.propHitboxes??[]);
    if(map==='town'){
      const reflect=addCrownReflection(this.root);
      const market=addMarket(this.root);
      const target=groupAt(this.root,1200,866);
      this.targets.push(hitArea(target,'portrait','crown',[2.6,1.2,2.05],1.01));
      this.track=footprintPath(this.root,[1280,960],[1404,922],13);
      this.ripple=new THREE.Mesh(new THREE.RingGeometry(.65,.73,36),new THREE.MeshBasicMaterial({
        transparent:true,color:'#eaffff',side:THREE.DoubleSide,depthWrite:false
      }));
      this.ripple.rotation.x=-Math.PI/2;
      this.ripple.visible=false;
      this.root.add(this.ripple);
      this.tickWeather.push((wet,time)=>{
        reflect(time,actor.x,actor.z,this.active==='crown');
        market(wet,actor.x,actor.z);
      });
    }
    if(map==='map2'){
      const tea=groupAt(this.root,1265,536);
      picnicMat(tea,2);
      const sign=createNameplateSprite('檐下野餐',false);
      sign.position.y=1.75;
      tea.add(sign);
      const canopy=new THREE.Group();
      tea.add(canopy);
      const roof=new Scenery(canopy);
      for(const side of [-1,1])roof.add('pole','#965634',[1.9*side,1.45,-1.3],[.08,2.9,.08]);
      for(let i=0;i<10;i++) roof.add('box',i%2?'#ffeac7':'#e47a91',[(i-4.5)*.42,2.87,0],[.42,.09,3.2],[.14,0,0]);
      roof.finish();
      world.sight?.register(canopy);
      const target=hitArea(tea,'tea-rain','mat',[3.25,.7,2.4]);
      const prints=footprintPath(this.root,[1208,735],[1265,564],17);
      this.tickWeather.push(wet=>{
        wet=wet||retained('tea-rain')||this.action?.id==='tea-rain';
        if(tea.visible!==wet)tea.visible=wet;
        prints.visible=wet;
        sign.visible=this.active!=='mat';
        this.toggleTarget(target,wet);
      });
    }
    if(map==='map3'){
      const basket=groupAt(this.root,1308,882);
      const b=new Scenery(basket);
      b.add('pole','#a7622c',[0,.34,0],[.57,.64,.57]);
      for(let i=0;i<10;i++)b.add('box','#e9ba60',[b.random()*.68-.34,.75,b.random()*.66-.33],[.11,.65,.12],[.3,i,.23]);
      b.add('box','#ffc7d4',[0,.88,.45],[.55,.34,.06],[0,0,.19]);
      b.finish();
      const sign=createNameplateSprite('便签在这里',false);
      sign.position.y=1.66;
      basket.add(sign);
      const target=hitArea(basket,'basket','clue',[1.65,1.43,1.6]);
      this.tickWeather.push(wet=>{
        const enabled=tripStage()==='farm' && (wet||retained('basket'));
        basket.visible=enabled;
        this.toggleTarget(target,enabled);
      });
    }
    this.cleanups.push(
      gameEventBus.on('game:poolTrail',()=>{this.following=true;this.arrived=false;}),
      gameEventBus.on('game:teleport',()=>{this.stop();this.history.clear();}),
      gameEventBus.on('game:tripHint',({kind})=>this.start(kind,'',actor.duckX,actor.duckZ))
    );
  }

  private toggleTarget(hit:THREE.Mesh,active:boolean){
    const i=this.targets.indexOf(hit);
    if(active && i<0)this.targets.push(hit);
    if(!active && i>=0)this.targets.splice(i,1);
  }

  private stop(){
    if (this.action) {
      this.actor.duckVx=this.actor.duckVz=0;
      for (const d of this.actor.escortDucks) d.vx=d.vz=0;
    }
    this.actor.nameplate.visible=true;
    this.keepsake.visible=this.seeds.visible=false;
    this.actor.outingPoses=undefined;
    this.action=undefined;
    if(this.readyToShoot)this.photo(false);
    this.readyToShoot=false;
  }

  private start(kind:Activity['kind'],id:string,x:number,z:number) {
    this.stop();
    const a=this.actor;
    cancelEmote3D(a);
    const initial=[{x:a.duckX,z:a.duckZ,yaw:a.duckYaw},...a.escortDucks.map(d=>({x:d.x,z:d.z,yaw:d.yaw}))];
    this.action={kind,id,x,z,age:0,initial};
    if(kind==='crown'||kind==='mat') a.yaw=0;
    if(kind==='mat')this.particles.burst(x,1.1,z,'hearts',8);
  }

  private async award(coins:number,mood:number,success:string) {
    this.awardPending=true;
    const st=useGameStore.getState();
    try {
      const ok=await st.adjustCoins(coins,mood);
      if(ok && useGameStore.getState().currentMap===this.map)st.showToast(success);
    } finally {this.awardPending=false;}
  }

  interact(kind:string,id:string,x2:number,y2:number) {
    const st=useGameStore.getState();
    const {x,z}=world2DTo3D(x2,y2);
    if(kind==='crown'){
      this.start('crown',id,x,z);
      return;
    }
    if(kind==='clue'||kind==='scarecrow'){
      if(kind==='clue' && !retained('basket') && st.weather!=='rain' && st.weather!=='storm'){
        st.showToast('天气放晴，去稻草人那里找便签吧。');return;
      }
      if(tripStage()==='farm' && kind==='scarecrow' && !retained('npc_m3_scare') && (st.weather==='rain'||st.weather==='storm')){
        st.showToast('便签藏在桥东的干草篮里。');
      } else if(advanceTrip('farm')){
        this.start('clue',id,x,z);
        st.showToast('鸭鸭找到了樱花便签，去春坡找花见奶奶！');
      } else st.showToast('稻草人向你点了点帽尖。');
      return;
    }
    if(kind==='mat' && id!=='tea-rain' && tripStage()==='picnic' &&
       (st.weather==='rain'||st.weather==='storm') && !retained('blanket')){
       st.showToast('带着便签去茶亭避雨吧！');return;
    }
    if(id==='tea-rain' && !retained('tea-rain') && st.weather!=='rain' && st.weather!=='storm') {
      st.showToast('雨停啦，去树下野餐吧！');
      return;
    }
    if(this.awardPending && (kind==='plot'||kind==='mat'))return;
    const result=this.world.clickProp?.(id);
    if(result==='harvest'){
      this.start('harvest',id,x,z);
      earn('map3',readBook(st.user.id));remember('harvest','第一次收获','和鸭鸭一起收下向日葵');
      if(st.offlineMode)void this.award(15,1,'🌻 收获向日葵！+15 金币');
      else st.showToast('向日葵已收获，播种日期收在回忆录里');
    } else if(kind==='mat'){
      this.start('mat',id,x,z);
      const earned=advanceTrip('picnic',id==='tea-rain');
      if(earned){
        const message='收到樱花明信片，保存合影就能贴到卡片上';
        if(st.offlineMode)void this.award(0,2,message);
        else st.showToast(message);
      } else {
        st.showToast('和鸭鸭一起坐下来，拍张合影吧');
      }
    } else if(kind==='swing') {
      this.start('swing',id,x,z);
      st.showToast('领队鸭坐上秋千啦！');
    } else if(result==='planted')st.showToast('🌱 已播种，再点一次浇水');
    else if(result==='watered')st.showToast('💧 葵花开了，再点一次收获');
    else if(result==='rainWatered')st.showToast('雨水浇透了土壤，点击葵花收获');
    else {
      this.particles.burst(x,1.25,z,kind==='windmill'?'confetti':'sparkles',12);
      st.showToast(kind==='windmill'?'风车转呀转，风送来了麦香。':kind==='tree'?'樱花替你记住了愿望。':kind==='sign'?'欢迎来到向日葵农场！':'鸭鸭追着花瓣跑了一圈。');
    }
  }

  private position(act:Activity,i:number,count:number):DuckPose {
    const {kind,x,z,age}=act;
    if(kind==='crown') {
      const rows = Math.ceil(count / 8);
      const width = Math.ceil(count/rows);
      const row = Math.floor(i / width);
      const rowSize = Math.min(width,count - row*width);
      const offset = count===1 ? 1.05 : (i%width - (rowSize-1)/2)*.84;
      return {x:this.actor.x+offset,z:this.actor.z+1.08+row*1.04-Math.abs(offset)*.24,yaw:0};
    }
    if(kind==='mat'){
      if(i===0)return {x,z:z+.22,height:.104,yaw:.15,nod:Math.sin(age*4)*.16};
      const ring = Math.floor((i-1)/10);
      const size = Math.min(10,count-1-10*ring);
      const start = act.id==='tea-rain' ? .53 : -.51;
      const span = act.id==='tea-rain' ? 4.28 : 4.13;
      const angle = start + (size===1 ? .12 : ((i-1)%10)*span/(size-1));
      const dx = Math.cos(angle)*(2.02+ring*.84);
      const dz = Math.sin(angle)*(1.52+ring*.84);
      return {x:x+dx,z:z+dz,yaw:Math.atan2(-dx,-dz)};
    }
    if(i===0 && kind==='swing'){
      const seat=this.world.swingSeat?.(act.id);
      if(seat){
        const p=seat.localToWorld(this.seatPoint.set(0,-1.445,0));
        return {x:p.x,z:p.z,height:p.y,yaw:0,nod:-seat.rotation.x*.38};
      }
    }
    if(i===0 && kind==='harvest')return {x:x+1.5,z:z+2.01,yaw:Math.PI,nod:Math.max(0,Math.sin(age*10))*.92};
    if(i===0 && (kind==='letter'||kind==='clue')){
      return {x,z,yaw:kind==='letter'?2.57:Math.PI,nod:Math.max(0,Math.sin(age*8))*.82};
    }
    return act.initial[i];
  }

  update(time:number,dt:number) {
    const weather=useGameStore.getState().weather;
    keepClue(this.map,this.actor.x*20+1200,this.actor.z*20+812,weather==='rain'||weather==='storm');
    for(const tick of this.tickWeather)tick(weather==='rain'||weather==='storm',time);
    const a=this.actor;
    if(this.action && (a.speed>.01 || a.emote || this.action.initial.length!==a.escortDucks.length+1))this.stop();
    if(this.map==='map3' && !a.emote && !this.action){
      a.outingPoses=this.history.sample(a,dt);
    } else a.outingPoses=undefined;
    if(this.action){
      const act=this.action, last=act.age;
      if ((act.kind==='letter'||act.kind==='clue') && useGameStore.getState().activeModal) return;
      act.age+=dt;
      const pass=(t:number)=>last<t && act.age>=t;
      const photograph=act.kind==='crown'||act.kind==='mat';
      if(photograph && pass(.88)){
        this.actor.nameplate.visible=false;
        this.readyToShoot=true;
        this.photo(true);
      }
      if(act.kind==='crown') {
        for(const [i,start] of [.55,.95,1.35].entries()) if(pass(start)) {
          this.particles.burst((i-1)*1.7,2.35-Math.abs(i-1)*.72,1.6,'splash',15);
        }
      }
      const mix=THREE.MathUtils.smoothstep(act.age,0,.72);
      a.outingPoses=act.initial.map((from,i)=>{
        const to=this.position(act,i,act.initial.length);
        const hop=i===0?Math.sin(mix*Math.PI)*.56:0;
        return {x:THREE.MathUtils.lerp(from.x,to.x,mix),z:THREE.MathUtils.lerp(from.z,to.z,mix),
          height:THREE.MathUtils.lerp(.05,to.height??.057,mix)+hop,yaw:to.yaw,nod:to.nod};
      });
      if (act.kind==='harvest') {
        const t=THREE.MathUtils.smoothstep(act.age,.88,1.64);
        this.seeds.visible=act.age>.38 && act.age<1.75;
        this.seeds.position.set(act.x+1.52, .21+.36*t+.53*Math.sin(t*Math.PI),act.z+1.76-t*.34);
        this.seeds.rotation.x=t*4;
      }
      if (act.kind==='letter'||act.kind==='clue') {
        if (act.kind==='letter' && (pass(.61)||pass(1.08))) playSound('quack');
        const lead=a.outingPoses[0];
        const lift=THREE.MathUtils.smoothstep(act.age,.5,1);
        this.keepsake.visible=true;
        this.keepsake.position.set(lead.x,.32+lift*.64+.04*Math.sin(act.age*6),lead.z+.28);
        this.keepsake.rotation.set(-.26,0,.14*Math.sin(act.age*3));
      }
      if(!photograph && act.age>(act.kind==='swing'?4.1:2.1)) this.stop();
    }
    if(this.track && this.ripple){
      const inPool=Math.hypot((a.x-14.5)/6.4,(a.z-3)/4.6)<1;
      if(inPool && !this.arrived) {
        this.poolAge=1.35;
        if(this.following)useGameStore.getState().showToast('找到啦！最后一只鸭鸭也来踩水了。');
        this.following=false;
      }
      this.arrived=inPool;
      this.track.visible=this.following;
      this.poolAge=Math.max(0,this.poolAge-dt);
      this.ripple.visible=this.poolAge>0;
      if(this.poolAge>0) {
        const last=a.escortDucks[a.escortDucks.length-1];
        this.ripple.position.set(last?.x??a.duckX,.219,last?.z??a.duckZ);
        this.ripple.scale.setScalar(.25+(1.35-this.poolAge)*.95);
        this.ripple.material.opacity=this.poolAge*.7;
      }
    }
  }

  afterAnimation(t:number){
    if(this.poolAge<=0)return;
    const a=this.actor;
    const tail=a.escortDucks[a.escortDucks.length-1]?.rig ?? a.duckRig;
    tail.tailPivot.rotation.y=Math.sin(t*22)*.56;
  }
  dispose(){
    this.cleanups.forEach(f=>f());
    this.root.removeFromParent();
    disposeObjectTree(this.root);
  }
}

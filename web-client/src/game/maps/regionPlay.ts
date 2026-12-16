import * as THREE from 'three';
import { gameEventBus } from '../eventBus';
import { useGameStore } from '../../store/useGameStore';
import { socketClient } from '../../net/socketClient';
import { playSound,playTone } from '../../utils/audio';
import { cancelEmote3D, DUCK_LINE_SPACING, type Actor3D, type ParticleSystem3D } from '../three3d/choreography3d';
import { world2DTo3D } from '../three3d/coords3d';
import { groundHeightAt3D } from '../three3d/world/ground3d';
import { isWalkableWorld } from '../pathfinding';
import type { CameraBookmark, CameraController } from '../three3d/engine/cameraController';
import { mesh } from './scenery';
import { type Region, station } from './regions';
import { type DuckPose } from './canalTrail';
import { dayKey, editBook, fishNames, readBook, stamp, useVisit } from './passport';
import type { RegionScene } from './regionScene';
import { type Motion, palette } from './regionModels';
import { earn,remember } from './album';
import { perform } from './activities';

function note(index:number) {
  if(useGameStore.getState().soundEnabled)playTone([523,587,659,698,784,880,988,1047][index%8],.45);
}

class Footpath {
  private path:{x:number;z:number}[]=[];
  clear(){this.path=[];}
  sample(a:Actor3D):DuckPose[] {
    const n=a.escortDucks.length+1;
    if(!this.path.length) {
      this.path.push({x:a.x,z:a.z});
      let yaw=a.yaw;
      for(let i=0;i<8;i++) {
        const angle=a.yaw+1.12+i*Math.PI/4;
        if(Array.from({length:n},(_,j)=>(j+1)*DUCK_LINE_SPACING).every(d=>
          isWalkableWorld(1200+(a.x-Math.sin(angle)*d)*20,812+(a.z-Math.cos(angle)*d)*20))){
          yaw=angle;break;
        }
      }
      this.path.push({x:a.x-n*DUCK_LINE_SPACING*Math.sin(yaw),z:a.z-n*DUCK_LINE_SPACING*Math.cos(yaw)});
    }
    const first=this.path[0];
    if(Math.hypot(first.x-a.x,first.z-a.z)>.013)this.path.unshift({x:a.x,z:a.z});
    const poses:DuckPose[]=[];
    let index=1,along=0;
    while(poses.length<n && index<this.path.length) {
      const last=this.path[index-1],p=this.path[index];
      const dx=p.x-last.x,dz=p.z-last.z,len=Math.hypot(dx,dz);
      const step=(poses.length+1)*DUCK_LINE_SPACING;
      if(along+len+.00001<step || len<.0001){along+=len;index++;continue;}
      const u=(step-along)/len;
      poses.push({x:last.x+u*dx,z:last.z+u*dz,yaw:Math.atan2(-dx,-dz)});
    }
    if(poses.length<n){this.clear();return this.sample(a);}
    this.path.length=Math.min(this.path.length,index+2);
    return poses;
  }
}

export class RegionPlay {
  private path=new Footpath();
  private missed=false;
  private played=-1;
  private notifiedAt=0;
  private bite=false;
  private prior?:CameraBookmark;
  private rideStartedOnline = false;
  private origin:DuckPose[]=[];
  private returning=0;
  private readonly off:()=>void;
  private readonly balloon=new THREE.Group();
  private readonly orb:THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  private position=new THREE.Vector3();
  private lastShell='';
  focus?:THREE.Vector3;
  canTakePhoto=false;
  get active(){return this.scene.motion?.kind??null;}
  constructor(private region:Region,private actor:Actor3D,private particles:ParticleSystem3D,
    private scene:RegionScene,private camera:CameraController,private photo:(ready:boolean)=>void) {
    this.off=gameEventBus.on('game:teleport',()=>{
      this.stop(true);this.path.clear();
    });
    this.orb=mesh(this.balloon,'bud','#ed4858',[0,2.26,0],[.39,.51,.39]);
    mesh(this.balloon,'pole','#fff6d5',[0,1.34,0],[.012,1.4,.012]);
    scene.root.add(this.balloon);
    this.balloon.visible=false;
  }

  private say(message:string){useGameStore.getState().showToast(message);}
  private captureTeam() {
    const a=this.actor;
    this.origin=[{x:a.duckX,z:a.duckZ,yaw:a.duckYaw,height:a.duckRig.root.position.y},
      ...a.escortDucks.map(d=>({x:d.x,z:d.z,yaw:d.yaw,height:d.rig.root.position.y}))];
  }
  private stop(snap=false) {
    const a=this.actor;
    if(this.prior)this.camera.restoreBookmark(this.prior);
    this.prior=undefined;
    this.rideStartedOnline = false;
    this.focus=undefined;
    if(this.canTakePhoto)this.photo(false);
    this.canTakePhoto=false;
    if(this.scene.motion){
      this.captureTeam();
      this.returning=Date.now();
      a.duckVx=a.duckVz=0;
      a.escortDucks.forEach(d=>{d.vx=d.vz=0;});
    }
    if(snap)this.returning=0;
    a.nameplate.visible=true;
    this.scene.motion=undefined;
    useVisit.setState({kind:'',until:0,target:''});
  }
  private start(kind:string,id:string,duration:number,now:number) {
    this.stop(true);
    cancelEmote3D(this.actor);
    this.captureTeam();
    this.played=-1;
    this.bite=false;
    if(kind==='wheel'||kind==='horse'){
      this.rideStartedOnline = useGameStore.getState().connected;
      this.prior=this.camera.getBookmark();
      this.camera.restoreBookmark({yaw:0,pitch:kind==='wheel'?.24:.17,zoom:kind==='wheel'?1.51:1.22});
    }
    if(kind==='photo')this.actor.yaw=this.camera.getOrbitYaw();
    this.scene.motion={id,kind,start:now,duration};
    useVisit.setState({kind,until:now+(kind==='fishing'?1850:duration),target:id});
  }

  interact(id:string){
    const st=useGameStore.getState(),user=st.user.id,now=Date.now(),map=this.region.id;
    const active=this.scene.motion;
    if(id==='postcard'){this.start('photo',id,0,now);return;}
    if(active?.kind==='fishing'&&(id===active.id||id==='reel')){
      if(st.weather==='storm'){this.stop();this.say('雷暴收竿，去渔具屋吧。');return;}
      const elapsed=now-active.start;
      if(elapsed<1850){this.say('等第二圈水纹亮起再收竿。');return;}
      if(elapsed>active.duration){this.stop();this.missed=true;this.say('再试一次，下一次多一秒。');return;}
      const fish=active.id;
      editBook(user,p=>{if(!p.fish.includes(fish))p.fish.push(fish);});
      this.missed=false;
      this.start('catch',fish,1450,now);
      this.say('钓到了'+fishNames[Number(fish.slice(4))]+'！');
      this.particles.burst(this.actor.x,1,this.actor.z,'splash',16);return;
    }
    if(!station(map,id))return;
    if(active && ['rest','wheel','horse','concert'].includes(active.kind))return;
    const had=readBook(user).stamps[map];
    let result:ReturnType<typeof perform>={text:''};
    const after=editBook(user,p=>{
      result=perform(map,p,id,st.weather==='storm',now);
      p.lastStop=map;
    });
    const earned=!had&&after.stamps[map];
    if(earned)this.reward();
    if(result.kind){
      const duration=result.duration??1500;
      this.start(result.kind,id,duration+(result.kind==='fishing'&&this.missed?1000:0),now);
      if(result.kind==='chime'){note(Number(id.slice(4)));playSound('quack');}
      if(id==='flute')note(4);
      const a=this.actor;
      this.particles.burst(a.x,.9,a.z,result.kind==='wave'?'splash':'sparkles',10);
    }
    this.say(earned?'已收集「'+this.region.stamp+'」邮戳 · '+result.text:result.text);
  }
  private reward() {
    earn(this.region.id,readBook(useGameStore.getState().user.id));
    if(this.region.id==='map10')remember('aurora','第一次极光','八音合奏完成');
    socketClient.syncJournal();
    playSound('coin');
    this.particles.burst(this.actor.x,1.2,this.actor.z,'confetti',24);
  }
  private complete(action:Motion,now:number) {
    const st=useGameStore.getState();
    const user=st.user.id,id=this.region.id;
    this.stop();
    switch(action.kind){
      case 'wave':
        editBook(user,p=>{p.wave=true;});
        this.say('鸭鸭带回浪花里的贝壳！');break;
      case 'rest':{
        const first=readBook(user).warmthDay!==dayKey();
        editBook(user,p=>{
          p.rested=true;
          p.warmthDay=dayKey();
          if(first && !st.offlineMode)p.restClaim=p.warmthDay;
        });
        if(first)socketClient.syncJournal(true);
        this.say(first?'暖暖的，今日首次休息，心情 +2':'休息好啦，去汤屋盖章吧。');break;
      }
      case 'fishing':
        this.missed=true;this.say('小鱼溜走啦！再抛一次，收竿时间延长 1 秒。');break;
      case 'horse':
      case 'wheel':
        editBook(user,p=>{if(!p.rides.includes(action.kind))p.rides.push(action.kind);});
        this.say('安全回站，乘坐印记已收好。');break;
      case 'concert':{
        const fresh=!readBook(user).stamps[id];
        editBook(user,p=>stamp(p,id));
        if(fresh)this.reward();
        this.start('photo','postcard',0,now);
        this.say(fresh?'极光邮戳已收好！快和鸭鸭合影吧。':'八音合奏结束，来张合影吧！');break;
      }
    }
  }
  private pose(m:Motion,i:number,n:number,t:number,now:number):DuckPose {
    const a=this.actor,from=this.origin[i];
    const p=this.scene.groups.get(m.id)?.position??a;
    const age=(now-m.start)/1000;
    const base=groundHeightAt3D(p.x,p.z);
    const centered=i-(n-1)*.5;
    const angle=i*2*Math.PI/n;
    const hop=Math.max(0,Math.sin(age*6-i*.62));
    if(m.kind==='photo'){
      const row=Math.floor(i/7),w=Math.min(7,n-row*7);
      const offset=n===1?.9:(i%7-(w-1)/2)*.84;
      const dz=.99+row*.93-.14*Math.abs(offset);
      return {x:a.x+offset*Math.cos(a.yaw)+dz*Math.sin(a.yaw),z:a.z-offset*Math.sin(a.yaw)+dz*Math.cos(a.yaw),yaw:a.yaw};
    }
    if(m.kind==='horse'||m.kind==='wheel') {
      const seats=m.kind==='wheel'?this.scene.cabins:this.scene.seats;
      const seat=seats[i];
      if(!seat)return from;
      const v=seat.getWorldPosition(this.position);
      return {x:v.x,z:v.z,height:v.y,yaw:m.kind==='wheel'?0:age*1.8+i*.63};
    }
    if(m.kind==='wave'){
      const u=Math.max(0,Math.min(1,(age-i*.08)/3.9));
      const wave=Math.sin(Math.PI*u);
      return {x:a.x+centered*.96+Math.sin(u*6.28)*1.3,z:a.z-.7-wave*6.3,yaw:u<.46?Math.PI:0};
    }
    if(m.kind==='rest'){
      if(m.id.startsWith('bath')){
        const pond=this.region.water[['bath0','bath2','bath1'].indexOf(m.id)];
        const center=world2DTo3D(pond.cx,pond.cy),r=n===1?0:i%2?2.45:1.4;
        return {x:center.x+Math.cos(angle+t*.33)*r,z:center.z+2.14+Math.sin(angle+t*.33)*r,
          nod:m.id==='bath1'?.53:.02,yaw:angle+t*.33};
      }
      return {x:p.x+Math.cos(angle)*1.95,z:p.z+Math.sin(angle)*1.75,yaw:Math.atan2(-Math.cos(angle),-Math.sin(angle))};
    }
    if(m.kind==='concert')return {x:a.x+(i%2?1.66:-1.66),z:a.z+Math.floor(i/2)*.86-1.5,yaw:0,height:base+.38*hop};
    if(m.kind==='bounce')return {x:p.x+Math.cos(angle)*1.52,z:p.z+Math.sin(angle)*1.22,height:(m.id.startsWith('bounce')?.44:base)+1.23*hop,yaw:0};
    if(i>0)return from;
    if(m.kind==='hide')return {x:p.x,z:p.z+.25,height:.24+Math.max(0,Math.sin(t*5))*.57,yaw:Math.PI};
    if(m.kind==='swing')return {x:p.x,z:p.z+.24*Math.sin(4*t),height:.91,yaw:0};
    if(m.kind==='fishing'||m.kind==='catch')return {x:p.x+.36,z:p.z+.96,height:base+.27,yaw:0,nod:this.bite?.36:.08};
    return {x:p.x+.88,z:p.z+.41,height:base+.13*hop,yaw:-1.91,nod:.86*hop};
  }

  private mix(poses:DuckPose[],fraction:number) {
    if(fraction>=1||poses.length!==this.origin.length)return poses;
    const u=THREE.MathUtils.smoothstep(fraction,0,1);
    return poses.map((to,i)=>{
      const from=this.origin[i];
      return {...to,x:THREE.MathUtils.lerp(from.x,to.x,u),z:THREE.MathUtils.lerp(from.z,to.z,u),
        height:THREE.MathUtils.lerp(from.height??.04,to.height??groundHeightAt3D(to.x,to.z),u)+.28*Math.sin(u*Math.PI)};
    });
  }
  update(t:number,dt:number){
    const a=this.actor,st=useGameStore.getState(),now=Date.now();
    const p=readBook(st.user.id),map=this.region.id;
    this.balloon.visible=map==='map9' && p.balloon>0;
    if(this.balloon.visible){
      this.orb.material.color.set(palette[p.balloon-1]);
      this.balloon.position.set(a.x+.68,1+.12*Math.cos(t*3),a.z);
    }
    const m=this.scene.motion;
    if(map==='map5' && p.baking==='oven' && p.bakedAt<=now && this.notifiedAt!==p.bakedAt){
      this.notifiedAt=p.bakedAt;note(7);playSound('quack');this.say('叮！烤好了，去烤箱取甜点。');
      if(!m)this.start('serve','oven',1250,now);
    }
    if(m) {
      if(a.speed>.01 || a.emote || this.origin.length!==a.escortDucks.length+1)this.stop();
      else if (this.rideStartedOnline && !st.connected) {
        this.stop(true);
        this.say('连接中断，鸭队已回到站台。已完成的乘坐印记已保存。');
      } else if(st.weather==='storm' && (['horse','wheel','wave','fishing'].includes(m.kind)||m.id.startsWith('bath'))){
        this.stop(true);this.say('雷暴暂停室外活动，鸭队已回到岸边或站台。');
      }else if(m.duration>0 && now-m.start>=m.duration)this.complete(m,now);
    }
    const action=this.scene.motion;
    if(!action){
      if(a.emote){this.path.clear();return;}
      const poses=this.path.sample(a);
      if(map==='map4'&&p.basket&&p.shells.length<5){
        const shell=this.region.stops.find(s=>s.id.startsWith('shell')&&!p.shells.includes(s.id)&&
          Math.hypot(s.x-1200-a.x*20,s.y-812-a.z*20)<60);
        if(shell){
          const pos=world2DTo3D(shell.x,shell.y);
          poses[0].yaw=Math.atan2(pos.x-poses[0].x,pos.z-poses[0].z);
          poses[0].nod=Math.max(0,Math.sin(t*8))*.85;
          if(this.lastShell!==shell.id)playSound('quack');
        }
        this.lastShell=shell?.id??'';
      }
      a.outingPoses=this.mix(poses,(now-this.returning)/500);
      return;
    }
    const elapsed=now-action.start;
    if(action.kind==='photo' && elapsed>620 && !this.canTakePhoto) {
      a.nameplate.visible=false;
      this.canTakePhoto=true;this.photo(true);
    }
    if(action.kind==='fishing'&&elapsed>=1850&&!this.bite) {
      this.bite=true;playSound('quack');this.say('双环亮起！现在收竿！');
    }
    if(action.kind==='concert') {
      const step=Math.floor(elapsed/530);
      if(step!==this.played&&p.notes[step]){
        this.played=step;note(Number(p.notes[step].slice(4)));
        this.particles.burst(a.x,1.6,a.z,'sparkles',18);
      }
    }
    if(action.kind==='hide'&&Math.random()<dt*7)this.particles.burst(a.x,.8,a.z-1.1,'confetti',3);
    const poses=this.origin.map((_,i)=>this.pose(action,i,this.origin.length,t,now));
    a.outingPoses=this.mix(poses,elapsed/530);
  }

  afterAnimation(){
    const m=this.scene.motion;
    if(!m)return;
    const a=this.actor;
    if(m.kind==='wheel'||m.kind==='horse'){
      const seat=(m.kind==='horse'?this.scene.seats:this.scene.cabins)[0];
      const v=seat.getWorldPosition(new THREE.Vector3());
      v.x-=.83;
      a.avatarRig.root.position.copy(v);
      a.avatarRig.root.rotation.y=0;
      this.focus=v;
    }
    if(m.kind==='hide')a.duckRig.tailPivot.rotation.y=.67*Math.sin(Date.now()*.02);
    if(m.kind==='guard'||m.kind==='serve')a.duckRig.leftWingPivot.rotation.z=.74*Math.sin(Date.now()*.018);
  }
  dispose(){
    this.off();this.stop(true);
  }
}

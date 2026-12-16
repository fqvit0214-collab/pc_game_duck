import * as T from 'three';
import { getWebAudio, playSound } from '../../../utils/audio';
import { useGameStore } from '../../../store/useGameStore';
import type { Actor3D } from '../choreography3d';
import { groundHeightAt3D } from './ground3d';
import { isInPond3D } from '../coords3d';
import { usePrefs,useView } from '../../preferences';
import { climate } from './climate';
import { clue } from '../../maps/guide';
import { regions } from '../../maps/regions';
import { isWalkableWorld } from '../../pathfinding';

function sounds(){
  const active=new Set<AudioScheduledSourceNode>();
  function play(pitch:number,pan:number,volume:number,duration:number,noise=false){
    const ctx=getWebAudio();
    if(!ctx||active.size>7||ctx.state!=='running')return;
    const now=ctx.currentTime;
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain(),position=ctx.createStereoPanner();
    filter.frequency.value=pitch*1.6;
    position.pan.value=T.MathUtils.clamp(pan,-1,1);
    gain.gain.setValueAtTime(volume,now);
    gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    let source:AudioScheduledSourceNode;
    if(noise){
      const s=ctx.createBufferSource();
      const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate);
      const data=b.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      s.buffer=b;source=s;
    }else{
      const s=ctx.createOscillator();s.type='triangle';
      s.frequency.setValueAtTime(pitch,now);
      s.frequency.exponentialRampToValueAtTime(pitch*.42,now+duration);source=s;
    }
    active.add(source);
    source.connect(filter).connect(position).connect(gain).connect(ctx.destination);
    source.onended=()=>{
      source.disconnect();filter.disconnect();gain.disconnect();position.disconnect();active.delete(source);
    };
    source.start(now);source.stop(now+duration);
  }
  return {play,count:()=>active.size,stop(){for(const s of active)s.stop();active.clear()}};
}

export function companion(scene:T.Scene,map:string,actor:Actor3D){
  const sound=sounds();
  const ring=new T.RingGeometry(.87,1,22);
  const foot=new T.CircleGeometry(1,9);
  const marks=Array.from({length:32},()=>{
    const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide});
    const mesh=new T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>(foot,material);
    mesh.rotation.x=-Math.PI/2;mesh.visible=false;
    scene.add(mesh);
    return {mesh,life:0,water:false};
  });
  const signal=new T.Mesh(new T.RingGeometry(.65,.74,32),new T.MeshBasicMaterial({
    transparent:true,opacity:.8,color:'#ffd85e',side:T.DoubleSide,depthWrite:false
  }));
  signal.visible=false;signal.rotation.x=-Math.PI/2;scene.add(signal);
  let cursor=0,ambientAt=0,step=0,voiceAt=0,still=0,hintSince=0,lastHint='',lastDuckX=actor.duckX,lastDuckZ=actor.duckZ;
  let previousX=actor.x,previousZ=actor.z,coatWet=false,shakeUntil=0;
  const stats={steps:0,ripples:0,hint:'',activeMarks:0,behaviour:'跟随',sources:0};
  const anchor=new T.Vector3();
  let welcomeUntil=0;
  const hello=()=>{welcomeUntil=performance.now()+3200};
  window.addEventListener('duck-town:welcome',hello);
  let mutedTarget='',coolUntil=0,previousT=0;
  const cancelHint=()=>{
    mutedTarget=lastHint;
    coolUntil=previousT+5;
    lastHint='';
    signal.visible=false;
  };
  window.addEventListener('duck-town:manual',cancelHint);
  const voices:Record<string,number>={map2:1720,map3:710,map4:570,map5:860,map6:380,map7:1250,map8:450,map9:1320,map10:920};
  const oven=regions.map5.stops.find(s=>s.id==='oven')!;
  const nearby=map==='map5'?[(oven.x-1200)/20,(oven.y-812)/20]:[-24,-26];
  let left=true;
  function print(x:number,z:number,duck:boolean,water:boolean){
    const entry=marks[cursor++%marks.length];
    const m=entry.mesh;
    entry.water=water;entry.life=water?.94:1.9;
    m.geometry=water?ring:foot;
    const height=groundHeightAt3D(x,z);
    m.position.set(x,water && isInPond3D(x,z)?Math.max(.15,height+.04):height+.022,z);
    m.scale.set(duck?.085:.12,duck?.11:.21,1);
    m.rotation.z=duck?actor.duckYaw:actor.yaw;
    m.material.color.set(water?'#c6faff':map==='map4'?'#ac713c':climate.wet>.1?'#345777':'#5c9349');
    m.visible=true;
    if(water)stats.ripples++;else stats.steps++;
  }

  function tick(t:number,dt:number,busy:boolean){
    const st=useGameStore.getState(),prefs=usePrefs.getState(),view=useView.getState();
    const a=actor,d=a.duckRig;
    const moving=Math.hypot(a.x-previousX,a.z-previousZ)>.001;
    const duckMoving=Math.hypot(a.duckX-lastDuckX,a.duckZ-lastDuckZ)>.002;
    previousX=a.x;previousZ=a.z;lastDuckX=a.duckX;lastDuckZ=a.duckZ;
    previousT=t;
    stats.sources=sound.count();
    const blocked=!!st.activeModal || view.album || view.photo || !!a.emote || busy;
    if(!st.soundEnabled)sound.stop();
    if(st.soundEnabled && t>ambientAt && !view.photo){
      ambientAt=t+.68;
      const distance=Math.hypot(a.x,a.z);
      if(map==='town' && distance<23)sound.play(2300,-a.x/14,.038/(1+distance*.21),.62,true);
      if(climate.wet>.5){
        const roof=Math.min(1,8/(1+Math.abs(a.z+22)));
        sound.play(3800+600*roof,Math.sin(t),.012+.024*roof,.6,true);
      }
      if(voices[map]){
        const z=map==='map4'?a.z+16:a.z;
        const level=.017/(1+Math.abs(z)*.045);
        sound.play(voices[map]+Math.sin(t*.4)*45,Math.cos(t*.72)*.5,level,.58,map!=='map10'&&map!=='map9');
      }
    }
    if(t>=step && (moving||duckMoving)){
      step=t+.245;
      const water=isInPond3D(a.x,a.z);
      left=!left;
      if(prefs.dynamic){
        if(moving){
          const rig=a.avatarRig;
          const stance=rig.leftLegPivot.position.y<=rig.rightLegPivot.position.y ? rig.leftLegPivot : rig.rightLegPivot;
          stance.localToWorld(anchor.set(0,-.36,.028));
          if(anchor.y<groundHeightAt3D(anchor.x,anchor.z)+.105)print(anchor.x,anchor.z,false,water);
        }
        if(duckMoving){
          const foot=left?d.footLeftPivot:d.footRightPivot;
          foot.localToWorld(anchor.set(0,-.055,.018));
          if(a.duckSwimming||anchor.y<groundHeightAt3D(anchor.x,anchor.z)+.35)print(anchor.x,anchor.z,true,a.duckSwimming);
        }
        if(busy && map==='map9')for(const entry of marks)entry.mesh.visible=false;
      }
      if(st.soundEnabled){
        if(moving)sound.play(water?1300:map==='map3'?185:121,0,water?.044:.028,.095,water);
        if(duckMoving)sound.play(a.duckSwimming?1810:420,(a.duckX-a.x)*.18,.012,.108,a.duckSwimming);
      }
    }
    stats.activeMarks=0;
    for(const entry of marks){
      if(!entry.mesh.visible)continue;
      entry.life-=dt;
      if(entry.life<=0||!prefs.dynamic){entry.mesh.visible=false;continue}
      stats.activeMarks++;
      entry.mesh.material.opacity=entry.life*(entry.water?.6:.18);
      if(entry.water)entry.mesh.scale.setScalar(.14+(.94-entry.life)*.63);
    }
    signal.visible=false;stats.hint='';
    still=moving?0:still+dt;
    if(a.duckSwimming)coatWet=true;
    else if(coatWet){coatWet=false;shakeUntil=t+1}
    if(view.photo && view.pose!=='同行'){
      d.root.rotation.y=useView.getState().pose==='望镜头'?a.avatarRig.root.rotation.y:0;
      if(view.pose==='展翅'){
        d.leftWingPivot.rotation.z=1.1;d.rightWingPivot.rotation.z=-1.1;
      }
    }
    if(blocked || a.duckSwimming || (map==='map3' && Math.abs(a.x)<5 && Math.abs(a.z)<3)){
      stats.behaviour='归队';lastHint='';return;
    }
    const point=prefs.tips?clue():undefined;
    const personality=prefs.personality;
    if(point && point.map===map && (view.target===point.id || point.id!==mutedTarget || t>coolUntil)){
      const x=(point.x-1200)/20,z=(point.y-812)/20;
      const distance=Math.hypot(x-a.x,z-a.z);
      if(distance<6.2 && (!moving||view.target===point.id)){
        if(lastHint!==point.id){lastHint=point.id;hintSince=t}
        stats.hint=point.id;stats.behaviour='提示';
        signal.visible=true;
        signal.position.set(x,groundHeightAt3D(x,z)+.14,z);
        signal.scale.setScalar(1+.12*Math.sin(t*4));
        const angle=Math.atan2(x-a.duckX,z-a.duckZ);
        d.root.rotation.y=angle;
        d.headPivot.rotation.z=personality==='好奇'?.37:.24;
        if(t-hintSince>.55){
          const nudge=.46*Math.sin(Math.min(1,(t-hintSince-.55)/1.3)*Math.PI);
          const nx=a.duckX+nudge*Math.sin(angle),nz=a.duckZ+nudge*Math.cos(angle);
          if(isWalkableWorld(1200+nx*20,812+nz*20)){
            d.root.position.x=nx;d.root.position.z=nz;
          }
          if(t>voiceAt && st.soundEnabled){voiceAt=t+9;playSound('quack')}
          if(t-hintSince>3.7)cancelHint();
        }
        return;
      }
    }
    lastHint='';stats.behaviour=personality;
    if(t<shakeUntil && prefs.dynamic)d.root.rotation.z=.16*Math.sin(t*32);
    if(performance.now()<welcomeUntil && !moving && prefs.dynamic){
      stats.behaviour='迎接';
      d.root.rotation.y=Math.atan2(a.x-a.duckX,a.z-a.duckZ);
      d.headPivot.rotation.x=-.2+.18*Math.sin(t*6);
      d.leftWingPivot.rotation.z=.65+.34*Math.sin(t*12);
      d.rightWingPivot.rotation.z=-d.leftWingPivot.rotation.z;
    }else if(personality==='胆小' && st.weather==='storm'){
      d.root.position.x=T.MathUtils.lerp(a.duckX,a.x,.16);
      d.root.position.z=T.MathUtils.lerp(a.duckZ,a.z,.16);
      d.root.rotation.y=Math.atan2(a.x-a.duckX,a.z-a.duckZ);
      d.headPivot.rotation.x=.3;d.root.position.y+=.03*Math.sin(t*21);
    }else if(personality==='贪吃' && (map==='town'||map==='map5') && Math.hypot(a.x-nearby[0],a.z-nearby[1])<12){
      d.leftWingPivot.rotation.z=.4+.31*Math.sin(t*9);
      d.headPivot.rotation.x=.36*Math.cos(t*7);
    }else if(personality==='活泼' && moving){
      if(prefs.dynamic)d.root.position.y+=.09*Math.max(0,Math.sin(t*12));
      if(t>voiceAt && (climate.wet>.4 || map==='map4' && a.z<-12)){
        print(a.duckX,a.duckZ,true,true);
        voiceAt=t+2;
      }
    }else if(still>.85){
      if(personality==='黏人'){
        d.root.rotation.y=Math.atan2(a.x-a.duckX,a.z-a.duckZ);
        const closeness=.19*Math.min(1,(still-.85)/2);
        d.root.position.x=T.MathUtils.lerp(a.duckX,a.x,closeness);
        d.root.position.z=T.MathUtils.lerp(a.duckZ,a.z,closeness);
        d.headPivot.rotation.x=-.32;
      }else if(still%12>8)d.headPivot.rotation.x=.54;
      else if(still%12>5){
        d.headPivot.rotation.y=1.15+.17*Math.sin(t*8);
        d.headPivot.rotation.x=.36+.15*Math.cos(t*7);
        d.leftWingPivot.rotation.z=.34;
      }
      else d.headPivot.rotation.y=.44*Math.sin(t*1.8);
    }
  }
  return {tick,stats,dispose(){
    window.removeEventListener('duck-town:welcome',hello);
    window.removeEventListener('duck-town:manual',cancelHint);
    sound.stop();signal.removeFromParent();signal.geometry.dispose();signal.material.dispose();
    for(const {mesh} of marks){mesh.removeFromParent();mesh.material.dispose()}
    ring.dispose();foot.dispose();
  }};
}

import * as T from 'three';
import type {Actor3D} from '../game/three3d/choreography3d';
import {useGameStore} from '../store/useGameStore';
import {products,pose,edible,smooth,wave,dropZones,hotDrink,crispy,shiver,type Product,type Performance,type Bag} from './session';

function orb(parent:T.Object3D,color:string,x:number,y:number,z:number,w:number,h:number,d:number){
  const mesh=new T.Mesh(new T.SphereGeometry(1,16,10),new T.MeshStandardMaterial({color,roughness:.58}));
  mesh.position.set(x,y,z);
  mesh.scale.set(w,h,d);
  parent.add(mesh);
  return mesh;
}
function discard(group:T.Group){
  group.traverse(part=>{
    if(part instanceof T.Mesh){
      part.geometry.dispose();
      part.material.dispose();
    }
  });
  group.removeFromParent();
  group.clear();
}
function outfit(hat:T.Group,neck:T.Group,worn:Bag['worn']){
  const cap=products.get(worn.hat??'');
  const scarf=products.get(worn.neck??'');
  const bell=products.get(worn.bell??'');
  if(cap){
    orb(hat,cap.color,0,.205,0,.158,.079,.16);
    orb(hat,cap.color,0,.18,.098,.18,.014,.14);
    orb(hat,'#fff1bd',0,.262,0,.047,.028,.047);
    if(cap.id==='night_hat'){
      for(let i=0;i<5;i++){
        const a=i*Math.PI*2/5;
        orb(hat,'#ffe775',Math.sin(a)*.022,.236+Math.cos(a)*.022,.146,.015,.026,.012).rotation.z=-a;
      }
    }else{
      orb(hat,'#aada62',.035,.301,0,.057,.019,.028).rotation.z=.59;
      orb(hat,'#7ac943',-.034,.293,0,.047,.016,.028).rotation.z=-.34;
    }
  }
  if(scarf){
    orb(neck,scarf.color,0,.282,.034,.178,.044,.17);
    orb(neck,scarf.color,.11,.231,.164,.047,.106,.025).rotation.z=.46;
    orb(neck,'#fff7db',.10,.274,.169,.036,.036,.023);
  }
  if(bell){
    orb(neck,bell.color,0,.239,.201,.043,.046,.042);
    orb(neck,'#9d5a1c',0,.208,.23,.012,.017,.012);
  }
}
// A concave profile leaves a visible scallop when the first piece comes away.
function roll(parent:T.Group,color:string,bitten:boolean){
  const shape=new T.Shape();
  shape.moveTo(-.85,-.5);
  shape.quadraticCurveTo(-1.23,.18,-.74,.58);
  if(bitten){
    shape.quadraticCurveTo(-.54,.1,-.23,.28);
    shape.quadraticCurveTo(.03,-.1,.26,.26);
    shape.quadraticCurveTo(.6,.12,.69,.56);
  }else shape.quadraticCurveTo(0,1.05,.69,.56);
  shape.quadraticCurveTo(1.23,.18,.85,-.5);
  shape.quadraticCurveTo(0,-.78,-.85,-.5);
  const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.68,bevelThickness:.13,bevelSize:.08,bevelSegments:3}),
    new T.MeshStandardMaterial({color}));
  mesh.position.z=-.34;
  parent.add(mesh);
  for(const sign of [-1,1])orb(mesh,'#ffe6a6',.39*sign,-.11,.82,.065,.18,.028).rotation.z=-.48;
  return mesh;
}
function snack(parent:T.Group,item:Product,bitten:boolean){
  const food = new T.Group();
  const {id,color} = item;
  parent.add(food);
  if(id==='sakura'){
    orb(food,'#bd7c3c',-.12,0,0,1.27,.052,.052);
    for(let i=0;i<(bitten?2:3);i++){
      orb(food,['#9dcc69','#fff4df',color][i],(i-1)*.73,0,0,.39,.42,.4);
    }
    food.rotation.z=.35;
  }else if(id==='corn'){
    orb(food,'#ffdf80',0,0,0,1,.37,.37);
    for(let i=-3;i<=3;i++)for(let j=-1;j<=1;j++){
      if(bitten&&j===1&&Math.abs(i)<=1)continue;
      orb(food,color,i*.265,j*.276,.29-Math.abs(j)*.1,.157,.195,.18);
    }
    orb(food,'#87ac56',-.67,-.29,.18,.58,.16,.14).rotation.z=-.31;
  }else if(id==='fair_pop'){
    const tub=new T.Mesh(new T.CylinderGeometry(.76,.56,.93,16),new T.MeshStandardMaterial({color:'#f1634b'}));
    tub.position.y=-.21;
    food.add(tub);
    for(const x of [-.36,0,.36])orb(food,'#fffae5',x,-.2,.65-x*x,.075,.46,.046);
    for(let i=0;i<(bitten?4:9);i++){
      orb(food,i%2?color:'#fff3bf',.49*Math.sin(i*2.4),.26+.05*i,.43*Math.cos(i*2.4),.27,.26,.25);
    }
  }else if(id==='maple'||id==='cake'){
    const base=id==='cake'?'#ffe3a9':color;
    for(let i=0;i<3;i++){
      orb(food,i===1?'#fff3d8':base,0,-.46+i*.33,0,.91,.25,.75);
    }
    orb(food,id==='cake'?color:'#b86528',0,.35,0,.87,.13,.74);
    if(!bitten)orb(food,id==='cake'?'#ed384a':'#ffe278',0,.57,0,.29,.21,.3);
  }else if(id==='matcha_cookie'){
    const rim=new T.Shape();
    rim.absarc(0,0,.91,bitten?2.11:0,bitten?7.31:Math.PI*2,false);
    if(bitten)rim.quadraticCurveTo(0,.05,-.467,.78);
    const mesh=new T.Mesh(new T.ExtrudeGeometry(rim,{depth:.26,bevelSize:.045,bevelThickness:.035}),
      new T.MeshStandardMaterial({color}));
    food.add(mesh);
    for(let i=0;i<6;i++){
      const angle=i*Math.PI/3;
      orb(food,'#5c4225',.59*Math.cos(angle),.59*Math.sin(angle),.295,.095,.084,.04);
    }
  }else{
    const loaf=roll(food,color,bitten);
    if(id==='flour_roll')loaf.scale.set(1.26,.68,.8);
    if(id==='cream_puff')orb(food,'#fff6ea',0,0,.09,1.08,.16,.84);
    if(id==='honey_bread')for(const x of [-.54,0,.54])orb(food,'#fbb045',x,-.12,.85,.14,.12,.05);
  }
  return food;
}
function makeProp(action:Performance){
  const {color,kind}=action.item;
  const group=new T.Group();
  const holding=new T.Group();
  group.add(holding);
  const animate:Array<(f:number)=>void>=[];
  if(kind==='eat'){
    const whole=snack(holding,action.item,false),piece=snack(holding,action.item,true);
    animate.push(f=>{
      whole.visible=f<24;
      piece.visible=f>=24&&f<46;
      piece.scale.setScalar(.86-.18*smooth(f,38,46));
      piece.rotation.z=.23*wave(f,25,35,46);
    });
    for(const sign of crispy(action.item)?[-1,-.48,.48,1]:[-1,1]){
      const crumb=orb(group,color,0,0,0,.096,.088,.08);
      animate.push(f=>{
        const t=(f-25)/14;
        crumb.visible=t>=0&&t<1;
        crumb.position.set(sign*(.28+t),.31-1.9*t*t,.34);
      });
    }
  }else if(kind==='drink'){
    const liquid=orb(holding,color,0,0,0,.64,.92,.64);
    const cup=new T.Mesh(new T.CylinderGeometry(.78,.65,2,20),
      new T.MeshStandardMaterial({color:'#e9faff',transparent:true,opacity:.38,depthWrite:false}));
    holding.add(cup);
    const rim=new T.Mesh(new T.TorusGeometry(.776,.05,6,24),new T.MeshStandardMaterial({color:'#fffcdf'}));
    rim.rotation.x=Math.PI/2;rim.position.y=.98;
    holding.add(rim);
    if(hotDrink(action.item)){
      for(let i=0;i<3;i++){
        const mist=orb(holding,'#fff8de',0,1,0,.115,.18,.09);
        mist.material.transparent=true;mist.material.depthWrite=false;
        animate.push(f=>{
          const rise=(f+i*7)%21/21;
          mist.material.opacity=.68*(1-rise);
          mist.position.set((i-1)*.33+.13*Math.sin(rise*6),1+rise*1.25,0);
        });
      }
    }else for(const sign of [-1,1]){
      const ice=new T.Mesh(new T.BoxGeometry(.33,.34,.33),new T.MeshStandardMaterial({color:'#c5faff'}));
      holding.add(ice);
      animate.push(f=>{
        ice.visible=f<43;
        ice.rotation.z=sign*(.32+.1*Math.sin(f*.28));
        ice.position.set(sign*.26,.64-1.28*smooth(f,22,45)+.09*Math.sin(f*.28+sign),.24);
      });
    }
    animate.push(f=>{
      liquid.scale.y=.88-.82*smooth(f,22,46);
      liquid.position.y=liquid.scale.y-.9;
      holding.rotation.x=-.2-.95*wave(f,9,32,53);
      holding.visible=f<53;
    });
  }else if(kind==='bubble'){
    orb(holding,color,0,0,0,.7,.66,.54);
    orb(holding,'#f9d299',0,.18,.48,.49,.45,.24);
    for(let i=0;i<14;i++){
      const ball=orb(group,['#acf7fb','#fdd0ff','#fff3a6'][i%3],0,0,0,1,1,1);
      ball.material.transparent=true;
      animate.push(f=>{
        const a=(f-i*2)/45;
        ball.visible=a>=0&&a<1;
        ball.material.opacity=.65*(1-a);
        ball.scale.setScalar(.2+(i%5)*.11);
        ball.position.set(3*Math.sin(i*3.7)*a,a*6,.6+a*Math.sin(i));
      });
    }
  }else if(kind==='spin'){
    orb(group,'#c69255',0,.62,0,.07,1.85,.07);
    holding.position.y=2.25;
    for(let i=0;i<4;i++){
      const blade=new T.Group();
      blade.rotation.z=i*Math.PI/2;
      holding.add(blade);
      orb(blade,[color,'#ffc24d','#68d6cd','#eb8fb0'][i],0,.82,0,.44,.8,.1).rotation.z=.35;
    }
    orb(holding,'#fffce3',0,0,.13,.23,.23,.17);
    animate.push(f=>holding.rotation.z=f*.29);
  }else{
    orb(holding,'#fff7eb',0,1.88,0,.024,2,.024);
    orb(holding,color,0,4.5,0,1.27,1.5,1.27);
    orb(holding,'#ffeded',.6,5.2,.95,.16,.29,.1);
    animate.push(f=>{holding.rotation.z=Math.sin(f*.1)*.18;holding.position.y=smooth(f,48,72)*7;});
  }
  return {group,animate};
}

// Poses are applied after locomotion and restored after the frame, including first person.
export function createMarketRig(){
  const hat=new T.Group(),neck=new T.Group();
  let wornKey='';
  let held:ReturnType<typeof makeProp>|null=null;
  let playing:Performance|null=null;
  const savedPosition=new T.Vector3(),savedRotation=new T.Quaternion();
  const vector=new T.Vector3();
  function draw(actor:Actor3D,camera:T.PerspectiveCamera,canvas:HTMLCanvasElement,action:Performance|null){
    const duck=actor.duckRig,player=actor.avatarRig;
    const worn=useGameStore.getState().market.worn;
    const key=[worn.hat,worn.neck,worn.bell].join('/');
    if(key!==wornKey||hat.parent!==duck.headPivot){
      discard(hat);discard(neck);
      duck.headPivot.add(hat);
      duck.bodyGroup.add(neck);
      outfit(hat,neck,worn);
      wornKey=key;
      const original=duck.headPivot.getObjectByName('skinHat');
      if(original)original.visible=!worn.hat;
    }
    neck.rotation.z=Math.sin(actor.walkPhase*10)*.06;
    hat.rotation.x=0;
    if(playing!==action){
      if(held)discard(held.group);
      held=action?makeProp(action):null;
      playing=action;
    }
    const rect=canvas.getBoundingClientRect();
    for(const who of ['duck','player'] as const){
      const rig=who==='duck'?duck:player;
      vector.copy(rig.root.position);
      vector.y+=who==='duck'?.26:.73;
      vector.project(camera);
      dropZones[who].x=rect.left+(vector.x+1)*rect.width/2;
      dropZones[who].y=rect.top+(1-vector.y)*rect.height/2;
    }
    if(!action||!held)return;
    const f=action.frame,duckTurn=action.target==='duck';
    const target=duckTurn?duck:player;
    const p=pose(f),food=edible(action.item);
    const oldVisible=target.root.visible,oldYaw=target.root.rotation.y;
    const others=[duckTurn?player.root:duck.root,...actor.escortDucks.map(entry=>entry.rig.root)];
    const restoreOthers=others.filter(root=>root.visible);
    restoreOthers.forEach(root=>root.visible=false);
    const oldLabel=actor.nameplate.visible;
    actor.nameplate.visible=false;
    target.root.visible=true;
    const yaw=Math.atan2(camera.position.x-target.root.position.x,camera.position.z-target.root.position.z);
    target.root.rotation.y=yaw+.40;
    const bill=duck.headPivot.getObjectByName('lowerBill');
    const prop=held.group;
    if(prop.parent!==target.bodyGroup)target.bodyGroup.add(prop);
    held.animate.forEach(run=>run(f));
    const scale=duckTurn?.062:.096;
    prop.scale.setScalar(scale);
    const drinking=action.item.kind==='drink';
    const reach=drinking?smooth(f,2,21)*(1-smooth(f,45,55)):p.reach;
    const height=duckTurn?.184+.119*reach:.536+.348*reach;
    prop.position.set(0,food?height:.76,duckTurn?.31-.045*reach:.332-.05*reach);
    const left=duckTurn?duck.leftWingPivot:player.leftArmPivot;
    const right=duckTurn?duck.rightWingPivot:player.rightArmPivot;
    const leftBefore=left.rotation.clone(),rightBefore=right.rotation.clone();
    const head=target.headPivot,headBefore=head.rotation.clone();
    head.rotation.x=drinking?-.25*reach:p.nod;
    if(drinking){
      head.rotation.z+=.11*shiver(action.item,f);
      if(hotDrink(action.item))head.rotation.x+=.15*wave(f,4,12,19);
    }else if(crispy(action.item))head.rotation.x-=.11*wave(f,24,27,32);
    if(duckTurn){
      if(bill)bill.position.y=.015-p.open*.026;
      hat.rotation.x=Math.sin(f)*.11*p.swallow;
      for(const side of [left,right]){
        const sign=side===left?1:-1;
        side.rotation.set(-.1*reach,sign*2.78,0);
        side.scale.z=1.65;
        side.position.set(sign*.14,.18+.092*reach,.062);
      }
    }else{
      const angle=food?-1.06-1.1*reach:-1.75;
      left.rotation.set(angle,-.46,-.04,'YXZ');
      right.rotation.set(angle,.46,.04,'YXZ');
    }
    const faces=target.blinkTargets??[];
    const eyeScale=faces.map(m=>m.scale.y);
    faces.forEach(m=>m.scale.y*=1-.89*p.swallow);
    savedPosition.copy(camera.position);
    savedRotation.copy(camera.quaternion);
    const focus=target.root.position;
    const zoom=duckTurn?1.11:food?2.12:3.25;
    const radius=zoom/Math.min(1,camera.aspect)*Math.tan(19*Math.PI/180)/Math.tan(camera.fov*Math.PI/360);
    const eye=duckTurn?.282:food?.796:.94;
    camera.position.set(focus.x+Math.sin(yaw)*radius,focus.y+eye+radius*.19,focus.z+Math.cos(yaw)*radius);
    camera.lookAt(focus.x,focus.y+eye,focus.z);
    return ()=>{
      camera.position.copy(savedPosition);camera.quaternion.copy(savedRotation);camera.updateMatrixWorld();
      target.root.visible=oldVisible;
      target.root.rotation.y=oldYaw;
      restoreOthers.forEach(root=>root.visible=true);
      actor.nameplate.visible=oldLabel;
      left.rotation.copy(leftBefore);right.rotation.copy(rightBefore);
      head.rotation.copy(headBefore);
      faces.forEach((m,i)=>m.scale.y=eyeScale[i]);
      if(duckTurn){
        if(bill)bill.position.y=.015;
        left.position.set(.162,.214,.012);
        right.position.set(-.162,.214,.012);
        left.scale.z=right.scale.z=1;
      }
    };
  }
  function dispose(){
    discard(hat);discard(neck);
    if(held)discard(held.group);
  }
  return {draw,dispose};
}

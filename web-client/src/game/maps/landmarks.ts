import * as THREE from 'three';
import { bridgeHeight } from '../three3d/world/ground3d';
import { FARM_DECK } from './mapConfigs';
import { groupAt, mesh, Scenery } from './scenery';

function addFence(b:Scenery,x:number,z:number,n:number,dx:number,dz:number) {
  const length=Math.hypot(dx,dz);
  for(let i=0;i<=n;i++) {
    b.add('box','#af7244',[x,.53,z],[.16,1.1,.16]);
    b.add('cone','#ffd28b',[x,1.14,z],[.14,.17,.14]);
    if(i<n) for(const h of [.37,.81]) {
      b.add('box','#e7ad68',[x+dx/2,h,z+dz/2],[length,.14,.09],[0,-Math.atan2(dz,dx),0]);
    }
    x+=dx;
    z+=dz;
  }
}

function lowBridge(root:THREE.Group,b:Scenery) {
  const {x,y,w,h}=FARM_DECK;
  const bridge=groupAt(root,x+w/2,y+h/2);
  bridge.name='葵花木桥';
  const boards=new Scenery(bridge);
  const half=w/40,depth=h/20;
  for(let i=0;i<24;i++) {
    const px=(i+.5)*w/480-half;
    const height=bridgeHeight(px+bridge.position.x,bridge.position.z);
    boards.add('box',i%3===0?'#cd864b':'#e5a965',[px,height-.083,0],[w/480-.008,.16,depth]);
    for(const s of [-1,1]) {
      if(i%4===0 || i===23) {
        boards.add('pole','#90562f',[px,height+.29,s*(depth/2+.045)],[.105,1.04,.105]);
        boards.add('pole','#f3c877',[px,height+.8,s*(depth/2+.045)],[.12,.085,.12]);
      }
      boards.add('box','#9e5e33',[px,height+.58,s*(depth/2+.045)],[w/480+.005,.11,.11]);
    }
  }
  boards.finish();
  bridge.children.forEach(batch=>{batch.name='BridgeDeck'});
  for (const side of [-1,1]) {
    for(let i=0;i<7;i++) b.groundPatch(side*(4.18+.34*i),.4,.34,.57,'#eccb93',.031);
  }
}

function wheel(parent:THREE.Object3D) {
  const wheel=groupAt(parent,1164,628);
  wheel.position.y=1.33;
  const wood=new Scenery(wheel);
  for(const x of [-.34,.34]) {
    const rim=new THREE.Mesh(new THREE.TorusGeometry(1.26,.093,6,32),new THREE.MeshStandardMaterial({color:'#8b5132'}));
    rim.rotation.y=Math.PI/2;
    rim.position.x=x;
    wheel.add(rim);
  }
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    wood.add('box','#9c5533',[0,.63*Math.cos(a),.63*Math.sin(a)],[.085,1.27,.085],[a,0,0]);
    wood.add('box','#cc8b50',[0,1.26*Math.cos(a),1.26*Math.sin(a)],[.88,.34,.15],[a,0,0]);
  }
  wood.add('pole','#583722',[0,0,0],[.16,1.56,.16],[0,0,Math.PI/2]);
  wood.finish();
  return wheel;
}

function hayWagon(parent:THREE.Group) {
  const cart=groupAt(parent,555,465);
  cart.rotation.y=-.46;
  const b=new Scenery(cart);
  b.add('box','#9b5d3c',[0,.7,0],[2.9,.26,1.55]);
  for(const s of [-1,1]) {
    for (const p of [-1,1]) {
      b.add('pole','#583922',[p,.45,s*.84],[.44,.16,.44],[Math.PI/2,0,0]);
      b.add('pole','#eda858',[p,.45,s*.935],[.19,.065,.19],[Math.PI/2,0,0]);
    }
    b.add('box','#ad6b3e',[0,1.0,s*.77],[2.91,.17,.09]);
  }
  for(const [x,y] of [[-.7,1.36],[.7,1.36],[0,2.29]]) {
    b.add('pole','#f4bc52',[x,y,0],[.62,1.38,.62],[Math.PI/2,0,0]);
    for(const z of [-.36,.36]) b.add('pole','#bc772d',[x,y,z],[.625,.075,.625],[Math.PI/2,0,0]);
  }
  b.finish();
}

export function buildFarmLandscape(parent:THREE.Group) {
  const b=new Scenery(parent);
  const canal=groupAt(parent,1200,850);
  const water=new THREE.MeshStandardMaterial({color:'#4abed1',roughness:.19,metalness:.04,opacity:.79,transparent:true,depthWrite:false});
  const texture=new THREE.TextureLoader().load('assets/textures/water_pond.png');
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(2,12);
  texture.colorSpace=THREE.SRGBColorSpace;
  water.map=texture;
  const surface=new THREE.Mesh(new THREE.CylinderGeometry(1,1,.08,84),water);
  surface.scale.set(2,1,16.5);
  surface.position.y=.127;
  canal.add(surface);
  b.groundPatch(0,1.9,2.03,16.6,'#66b7aa',.027);
  b.groundPatch(0,1.9,2.65,17.25,'#dcbc78',.023);
  const banks=new Scenery(parent);
  for(let i=0;i<200;i++) {
    const t=i*Math.PI/100;
    const x=Math.sin(t)*2.24,z=1.9+Math.cos(t)*16.8;
    if(Math.abs(z-.4)<4.2 || (x<0 && Math.abs(z+9.2)<2.7))continue;
    if(i%4===0) banks.add('bud',i%3?'#c4a887':'#edce9b',[x,.11,z],[.18,.16,.34]);
    if(i%9===0)for(let j=0;j<5;j++){
      banks.add('leaf',j%2?'#77a452':'#89b352',[x+.24*b.random(),.42,z+.5*b.random()],[.07,.36+b.random()*.5,.07],[.2,0,j*.2-.4]);
    }
  }
  for(const sign of [-1,1]) {
    // Three pockets on either side of the arrival path, even after harvesting all plots.
    for(const [index,z0] of [22.2,16.7,11.3].entries()) {
      const center=sign*[6.6,8.3,11.6][index];
      b.groundPatch(center,z0,3.5,2.45,'#ba8d49',.013);
      for(let row=0;row<4;row++)for(let i=0;i<8;i++) {
        const x=center+(i-3.5)*.75+b.random()*.23;
        const z=z0+1.48-row*.92+b.random()*.32;
        if(Math.abs(x-8.5)<2.2 && Math.abs(z-9.4)<1.65)continue;
        banks.sunflower(x,z,.58+.16*row+.22*index+b.random()*.31,-sign);
      }
    }
    for(let j=0;j<5;j++)for(let i=0;i<18;i++){
      const x=sign*(16.1+j*.85+b.random()*.37);
      const z=-9.9+i*1.15;
      banks.sunflower(x,z,1.25+b.random()*.72,-sign);
    }
    addFence(banks,sign*13,18,7,sign*1.85,0);
    addFence(banks,sign*21,-11,5,sign*1.6,0);
    addFence(banks,sign*9,-21,6,sign*1.9,0);
  }
  lowBridge(parent,b);
  hayWagon(parent);
  b.finish(false);
  banks.finish();
  const mill=wheel(parent);
  const fish=Array.from({length:6},(_,i)=>{
    const item=new THREE.Group();
    canal.add(item);
    mesh(item,'leaf',i%2?'#ed9146':'#fff2d6',[0,0,0],[.10,.065,.24]);
    mesh(item,'cone','#e58934',[0,0,-.24],[.105,.16,.065],[Math.PI/2,0,0]);
    return item;
  });
  return (time:number,dt:number) => {
    mill.rotation.x-=dt*.68;
    texture.offset.y=time*.021;
    fish.forEach((f,i)=>{
      const a=time*.75+i*2.4;
      f.position.set(Math.cos(a)*.68,.098,(i<3?-1:1)*(6.8+Math.sin(a)*2.25+(i%3)*1.36));
      f.rotation.y=Math.atan2(-Math.sin(a)*.68,(i<3?-1:1)*Math.cos(a)*2.25);
    });
  };
}

export function picnicMat(g:THREE.Group,index:number) {
  const color=['#ea7066','#edaa48','#78bd9b','#a583c1'][index%4];
  const b=new Scenery(g);
  b.add('box','#fff5db',[0,.053,0],[3.18,.067,2.38]);
  for(let i=0;i<8;i++)for(let j=0;j<6;j++){
    if((i+j)%2===0) b.add('box',color,[(i-3.5)*.39,.091,(j-2.5)*.39],[.39,.015,.39]);
  }
  b.add('box','#97532e',[.85,.23,-.48],[1.05,.30,.89]);
  b.add('box','#f4cf7b',[.85,.39,-.48],[.95,.04,.78]);
  for(let i=0;i<6;i++) b.add('bud',['#fff9ea','#ea674a','#92bd65'][i%3],[.55+(i%3)*.285,.47,-.63+Math.floor(i/3)*.31],[.14,.12,.14]);
  for(const x of [-1.18,-.76]) {
    b.add('pole','#fff7de',[x,.236,-.61],[.135,.30,.135]);
    b.add('pole','#955731',[x,.39,-.61],[.106,.012,.106]);
  }
  b.finish();
}

export function parkKite(parent:THREE.Group) {
  const kite=groupAt(parent,1728,1060);
  kite.position.y=1.07;
  const body=new THREE.Group();
  const string=new THREE.Mesh(new THREE.CylinderGeometry(.013,.013,1,5),new THREE.MeshBasicMaterial({color:'#7a5946'}));
  kite.add(string,body);
  const points=[0,1.3,0,-1.57,.6,0,-.55,-.56,0, 0,1.3,0,-.55,-.56,0,0,-1.28,0,
                0,1.3,0,1.57,.6,0,.55,-.56,0, 0,1.3,0,.55,-.56,0,0,-1.28,0];
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  body.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color:'#265673',side:THREE.DoubleSide})));
  mesh(body,'leaf','#f87740',[0,.24,.01],[.65,.8,.15]);
  const bows=Array.from({length:6},(_,i)=>mesh(body,'leaf',i%2?'#e92e5f':'#fdb642',[0,0,0],[.24,.13,.08]));
  const up=new THREE.Vector3(0,1,0);
  const vector=new THREE.Vector3();
  return (t:number)=>{
    body.position.set(-3+Math.sin(t)*1.15,6.4+Math.sin(t*1.6)*.5,-2.8);
    body.rotation.z=Math.sin(t)*.19;
    string.position.copy(body.position).multiplyScalar(.5);
    string.scale.y=body.position.length();
    string.quaternion.setFromUnitVectors(up,vector.copy(body.position).normalize());
    bows.forEach((bow,i)=>bow.position.set(.18*i+Math.sin(t*3-i*.45)*.26,-1.35-.25*i,0));
  };
}

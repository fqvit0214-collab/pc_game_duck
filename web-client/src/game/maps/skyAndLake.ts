import * as THREE from 'three';
import { groupAt, mesh, Scenery } from './scenery';
import { RegionKit, palette, tau, kiosk, trampoline, torus, glow, pool, pine, hillRing, boardwalk } from './regionModels';
import { world2DTo3D } from '../three3d/coords3d';
import { symbols } from './passport';

function island(k:RegionKit,x:number,y:number,r:number){
  const g=groupAt(k.root,x,y);
  const radius=r/20;
  const cap=mesh(g,'pole','#fff4dd',[0,-.51,0],[radius,1.03,radius]);
  cap.geometry.dispose();
  cap.geometry=new THREE.CylinderGeometry(1,1,1,60);
  mesh(g,'cone','#6ba8a2',[0,-radius*.48-.9,0],[radius*.93,radius,radius],[Math.PI,0,0]);
  torus(g,'#ffdfb3',radius-.54,.47,0,-.3,0,true);
  const b=new Scenery(g);
  for(let i=0;i<38;i++){
    const a=tau*i/38;
    const px=Math.sin(a)*radius,pz=Math.cos(a)*radius;
    b.add('bud','#f8feff',[px,-1.07,pz],[1.54,1.09,1.54]);
    if(i%3===0)b.add('leaf','#589771',[px*.87,-2.9,pz*.87],[.56,2.2,.66]);
    if(i%5===1)b.flowers(px*.82,pz*.82,12,.84,palette);
  }
  b.finish(false);
}
function carousel(k:RegionKit) {
  const g=groupAt(k.root,500,450);
  mesh(g,'pole','#ffe4a1',[0,.31,0],[4.29,.61,4.29]);
  mesh(g,'pole','#db9974',[0,2.66,0],[.56,5.12,.56]);
  mesh(g,'cone','#ff7291',[0,6.43,0],[4.96,3.4,4.96]);
  torus(g,'#ffde7f',4.49,.24,0,4.8,0,true);
  glow(g,'#fff5a7',0,8.27,0,.31);
  const ring=new THREE.Group();
  g.add(ring);
  for(let i=0;i<10;i++){
    const a=i*tau/10;
    const mount=new THREE.Group();
    ring.add(mount);
    mount.position.set(Math.sin(a)*3.15,0,Math.cos(a)*3.15);
    mount.rotation.y=a;
    const b=new Scenery(mount);
    b.add('pole','#ffda81',[0,2.71,0],[.055,4.02,.055]);
    b.add('bud',palette[i%8],[0,1.35,0],[.85,.43,.39]);
    b.add('bud','#fff6df',[.57,1.83,0],[.32,.47,.29]);
    b.add('bud','#553d53',[.71,1.94,.23],[.06,.07,.07]);
    for(const side of [-1,1])b.add('pole','#976274',[side*.43,.91,0],[.098,.66,.096],[0,0,side*.17]);
    b.finish();
    const seat=new THREE.Group();
    seat.position.set(-.22,1.73,.16);mount.add(seat);k.seats.push(seat);
  }
  k.ticks.push((t,p,w,now)=>{
    ring.rotation.y=k.motion?.kind==='horse'?k.progress('horse',now)*tau*2:w==='storm'?0:.14*Math.sin(t);
  });
  k.target(g,'horse',8.8,7.3,8.8);
}
function ferris(k:RegionKit) {
  const g=groupAt(k.root,1900,450);
  for(const side of [-1,1])mesh(g,'box','#d57980',[side*1.73,4.4,-.3],[.51,9.41,.52],[0,0,side*.38]);
  const wheel=new THREE.Group();
  g.add(wheel);wheel.position.y=8.68;
  torus(wheel,'#ffce79',7.02,.24,0,0,0);
  torus(wheel,'#fff8e3',6.23,.1,0,0,0);
  glow(wheel,'#ffec93',0,0,.53,.86);
  const cars:THREE.Group[]=[];
  for(let i=0;i<10;i++){
    const a=i*tau/10;
    const spoke=mesh(wheel,'pole','#fff0d1',[Math.sin(a)*3.5,-Math.cos(a)*3.5,0],[.083,7,.083]);
    spoke.rotation.z=a;
    const car=new THREE.Group();
    wheel.add(car);cars.push(car);
    car.position.set(Math.sin(a)*7,-Math.cos(a)*7,1.24);
    const b=new Scenery(car);
    b.add('box',palette[i%8],[0,-.63,0],[2.08,.45,1.55]);
    b.add('bud',palette[i%8],[0,1.39,0],[1.36,.36,1.12]);
    for (const s of [-1,1])b.add('pole','#ffdea2',[s*.92,.39,.03],[.075,1.93,.075]);
    b.add('box','#ffe4a9',[0,-.23,.74],[2.08,.13,.13]);
    b.finish();
    const seat=new THREE.Group();
    seat.position.set(.47,-.38,.18);
    car.add(seat);k.cabins.push(seat);
  }
  k.ticks.push((t,p,w,now)=>{
    const a=k.motion?.kind==='wheel'?k.progress('wheel',now)*tau:w==='storm'?0:.055*Math.sin(t*.66);
    wheel.rotation.z=a;
    cars.forEach(car=>{car.rotation.z=-a;});
  });
  k.target(g,'wheel',14.5,16.7,3.1);
}
export function carnival(k:RegionKit){
  const ground=k.region.ground!;
  for(const [x,y,r] of ground.islands)island(k,x,y,r);
  const b=k.land;
  for(const [a,c,x,y,width] of ground.bridges){
    const from=world2DTo3D(a,c),to=world2DTo3D(x,y);
    const dx=to.x-from.x,dz=to.z-from.z;
    const yaw=-Math.atan2(dz,dx),len=Math.hypot(dx,dz);
    for(let i=0;i<38;i++){
      const t=(i+.5)/38;
      if(t*len<16.9||(1-t)*len<9.88)continue;
      const sx=from.x+t*dx,sz=from.z+t*dz;
      b.add('box',palette[Math.floor(i/3)%8],[sx,-.16,sz],[len/38+.016,.357,width/20],[0,yaw,0]);
      if(t>.45 && t<.79 && i%2===0)for(const s of [-1,1]){
        b.add('bud','#fffffd',[sx+s*dz/len*3.38,.08,sz-s*dx/len*3.38],[.57,.49,.66]);
      }
    }
  }
  for(let i=0;i<125;i++){
    const a=i*2.4;
    b.add('bud','#fffeff',[48*Math.cos(a),-4-k.land.random()*10,38*Math.sin(a)],[6.4,3.46,5.2]);
  }
  for(let i=0;i<5;i++){
    const radius=7.61-i*.64;
    torus(k.root,palette[i],radius,.34,0,-.18,-.6,true);
  }
  for(let i=0;i<12;i++) {
    const a=i*tau/12;
    const x=11.5*Math.cos(a),z=11.5*Math.sin(a);
    if(Math.abs(Math.sin(a))<.87&&Math.abs(Math.sin(a))>.21)continue;
    if(z>9&&Math.abs(x)<4)continue;
    b.add('bud','#ffe9d9',[x,.25,z],[1.2,.58,1.2]);
    for(let j=0;j<4;j++){
      b.add('pole','#ae7861',[x+j*.23,1.56,z],[.026,2.75,.026]);
      b.add('bud',palette[(i+j)%8],[x+j*.33,2.89+j*.42,z+.55*Math.sin(j*3)],[.56,.62,.54]);
    }
  }
  kiosk(k,'host','#ec6c8a');kiosk(k,'tickets','#5eafcf');
  const stall=kiosk(k,'balloon','#f28353');
  for(let i=0;i<9;i++){
    const a=i*2.4;
    mesh(stall,'bud',palette[i%8],[Math.cos(a)*1.38,3.52+i*.19,Math.sin(a)*1.26],[.57,.76,.57]);
  }
  trampoline(k,'bounce2','#9ccaea');
  ferris(k);carousel(k);
}
function curtains(k:RegionKit) {
  const ribbons:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>[]=[];
  const layers=12;
  const upper=new THREE.Color('#775bee');
  for(let j=0;j<4;j++) {
    const vertices=[],colors=[],faces=[];
    for(let i=0;i<=72;i++){
      const a=i/72*tau,x=57*Math.cos(a),z=48*Math.sin(a),base=3.4+1.46*j+Math.sin(4*a+j)*2.4;
      const green=new THREE.Color('#63ffd3'),blue=new THREE.Color('#b696ff');
      const tint=green.lerp(blue,.5+.5*Math.cos(a*3+j));
      // Fade each ribbon vertically. The overlapping layers stay translucent during a concert.
      for(let layer=0;layer<=layers;layer++){
        const u=layer/layers;
        const scale=1-.08*u;
        const color=tint.clone().lerp(upper,u);
        const alpha=Math.sin(Math.PI*Math.pow(u,.64))*(.82+.18*Math.sin(a*19+j));
        vertices.push(x*scale,base+u*(6+Math.sin(7*a+j)*2.4),z*scale);
        colors.push(color.r,color.g,color.b,alpha);
        if(i>0 && layer>0){
          const end=i*(layers+1)+layer, prev=end-layers-1;
          faces.push(prev-1,prev,end-1,prev,end,end-1);
        }
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));geo.setIndex(faces);
    const curtain=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.39,depthWrite:false,side:THREE.DoubleSide}));
    k.root.add(curtain);ribbons.push(curtain);
  }
  k.ticks.push((t,p,w)=>ribbons.forEach((v,i)=>{
    v.visible=w!=='storm';
    v.rotation.y=.17*Math.sin(t*.36+i);
    v.position.y=1.42*Math.cos(t*.61+i);
    v.material.opacity=k.motion?.kind==='concert'?.58:w==='clear'?.38:.2;
  }));
}
export function aurora(k:RegionKit) {
  hillRing(k,['#25244f','#463562','#302751'],true);
  pool(k,1200,800,25,15,'#394d82','#90a1db');
  boardwalk(k,false);
  curtains(k);
  const dome=groupAt(k.root,1200,310);
  mesh(dome,'pole','#55477d',[0,1.77,0],[5,3.55,3.5]);
  const glass=new THREE.Mesh(new THREE.SphereGeometry(4.85,32,15,0,tau,0,Math.PI*.5),
    new THREE.MeshStandardMaterial({color:'#8fa2ff',transparent:true,opacity:.55,side:THREE.DoubleSide}));
  glass.position.y=3.42;glass.scale.z=.73;dome.add(glass);
  mesh(dome,'box','#ffd783',[0,1.36,3.42],[1.68,2.69,.15]);
  for(let i=0;i<30;i++){
    const a=i*2.4;
    glow(dome,'#fffbc1',Math.cos(a)*3.6,3.33+2*Math.abs(Math.sin(a*2)),Math.sin(a)*2.95,.09);
  }
  k.target(dome,'dome',10,8,7);
  k.sight.register(dome);
  for(let i=0;i<52;i++){
    const a=i*2.4;
    if(Math.sin(a)>.65&&Math.abs(Math.cos(a))<.36)continue;
    pine(k.land,Math.cos(a)*45,Math.sin(a)*32,2.42+k.land.random()*4.21,true);
  }
  for(let i=0;i<600;i++) {
    const x=k.land.random()*114-57,z=k.land.random()*72-36;
    k.land.add('bud',i%2?'#f3ebff':'#ffe07a',[x,.08+k.land.random()*.24,z],[.045,.08,.045]);
  }
  const cave=groupAt(k.root,340,800);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/11;
    mesh(cave,'bud','#736197',[Math.cos(a)*3,Math.sin(a)*4,0],[1.32,1.5,2.2]);
  }
  k.target(cave,'cave',8,5,5);
  for(let i=0;i<8;i++){
    const id='tone'+i,g=k.at(id);
    const main=mesh(g,'cone',palette[i],[0,1.63,0],[.85,3.25,.85]);
    main.material.emissive.set(palette[i]);
    for(const s of [-1,1])mesh(g,'cone',palette[i],[s*.69,.92,.08],[.53,1.85,.5],[0,0,-s*.34]);
    const orb=glow(g,palette[i],0,3.4,0,.19);
    g.userData.labelHeight=4.21;
    g.userData.caption=symbols[i]+' · '+['Do','Re','Mi','Fa','Sol','La','Si','Do ↑'][i];
    k.target(g,id,2.45,3.54,2.2);
    k.ticks.push((t,p,w,now)=>{
      const step=k.motion?.kind==='concert'?Math.floor((now-k.motion.start)/530):-1;
      const played=step>=0 && p.notes[step]===id;
      main.material.emissiveIntensity=played?2.4:p.notes.includes(id)?.8:.09;
      orb.position.y=3.54+Math.sin(t*2+i)*.21;
      orb.scale.setScalar(played?3:1);
      g.scale.y=played?1.35:1;
    });
  }
  const entrance=k.at('stars');
  for(let j=0;j<3;j++)torus(entrance,palette[j+3],1.08+j*.28,.065,0,.12,.1,true);
  glow(entrance,'#fff2b5',0,.8,0,.32);
  for(let i=0;i<16;i++){
    const x=(i%2?1:-1)*(3.8+.94*(i%3)),z=17.55+.84*i;
    k.land.add('cone',palette[i%8],[x,.46,z],[.4,.98,.42]);
    k.land.add('bud','#ffedb1',[x,1.05,z],[.12,.12,.12]);
  }
  const lamp=k.at('lantern');
  mesh(lamp,'pole','#7a478e',[0,.19,0],[.51,.31,.51]);
  glow(lamp,'#ffe897',0,.62,0,.41);
  const flotilla=Array.from({length:12},(_,i)=>{
    const obj=new THREE.Group();
    k.root.add(obj);
    mesh(obj,'pole',palette[i%8],[0,.22,0],[.38,.18,.38]);
    glow(obj,'#ffe5a5',0,.46,0,.23);
    return obj;
  });
  k.ticks.push((t,p,w,now)=>{
    const progress=k.progress('concert',now);
    flotilla.forEach((obj,i)=>{
      obj.visible=progress>0 || !!p.stamps.map10;
      const a=i*tau/12,dist=progress||1;
      obj.position.set((i%2?-1:1)*(3.65+dist*(6+i*.63)),.04*Math.sin(t+i),Math.sin(a)*dist*8);
    });
  });
}

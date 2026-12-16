import * as THREE from 'three';
import { groupAt, mesh, Scenery } from './scenery';
import { RegionKit, hillRing, hut, kiosk, trampoline, torus, pine, scatter, pool, glow, palette, tau } from './regionModels';

import { shellDesigns } from './shells';

export function coast(k:RegionKit) {
  const b=k.land;
  const ocean=mesh(k.root,'box','#41bdc4',[0,.017,-42],[175,.14,52.8]);
  ocean.material.roughness=.27;
  ocean.name='Lagoon';
  for(let n=0;n<4;n++) {
    const waves=new THREE.Group();
    k.root.add(waves);
    const foam=new Scenery(waves);
    for(let i=0;i<85;i++) {
      const x=i*1.65-70;
      foam.add('leaf',n%2?'#d3ffea':'#fffcee',[x,.12,.43*Math.sin(i*.63+n)],[1.75,.045,.36]);
    }
    foam.finish(false);
    k.ticks.push(t=>{waves.position.z=-15.68-n*4+Math.sin(t*1.5+n)*.46;});
  }
  for(let i=0;i<340;i++){
    const x=b.random()*121-60,z=b.random()*51-14;
    b.add('leaf',i%3?'#ffd889':'#fff0c9',[x,.013,z],[.28,.024,.079]);
  }
  for(let i=0;i<100;i++)b.add('leaf','#ffe195',[(b.random()-.5)*8,.13,-17-b.random()*35],[b.random()*.77,.031,.12]);
  const sun=glow(k.root,'#ffdf91',0,5,-67,4.1);
  const haze=glow(k.root,'#ffe2a7',0,5,-67,5.12);
  haze.material.transparent=true;haze.material.opacity=.19;haze.material.depthWrite=false;
  for(let j=0;j<50;j++){
    const x=j*.4-10,z=25-j*.27;
    b.add('leaf','#db9960',[Math.sin(j*.41)*.6-x*.27,.031,z],[.09,.01,.2],[0,.4,0]);
  }
  for(const side of [-1,1])for(let u=0;u<3;u++){
    const x=side*(6.2+u*4.63),z=21.55-u*2.91;
    const cloth=side===1?'#ff9874':'#5bc7d4';
    b.add('box',cloth,[x,.05,z],[2.35,.07,3.16],[0,.12*side,0]);
    for(const flip of [-1,1])b.add('box','#fff9d7',[x,.096,z+flip*1.15],[2.31,.02,.22],[0,.12*side,0]);
    b.add('pole','#985a31',[x+side*1.14,1.33,z-1.24],[.067,2.66,.067]);
    b.add('cone',u%2?'#f8c949':cloth,[x+side*1.14,2.79,z-1.24],[1.82,1.1,1.82]);
    for(let v=0;v<8;v++){
      const a=v*tau/8;
      b.add('bud','#fff3c5',[x+side*1.14+Math.sin(a)*1.33,2.47,z-1.24+Math.cos(a)*1.33],[.44,.14,.45]);
    }
  }
  for(let i=0;i<27;i++){
    const x=(i%2?1:-1)*(3.3+12.61*b.random()),z=12+b.random()*16;
    for(let j=0;j<5;j++)b.add('leaf',i%2?'#ff8267':'#feae6a',[x+Math.sin(j*tau/5)*.17,.055,z+Math.cos(j*tau/5)*.17],[.092,.041,.22],[0,j*tau/5,0]);
  }
  k.ticks.push((t,p,w)=>{sun.visible=haze.visible=w==='clear';});
  for(const side of [-1,1])for(let i=0;i<8;i++){
    const palm=groupAt(k.root,1200+side*(i<3?235+i*251:935),i<3?1220-i*35:1190-(i-2)*138);
    const tree=new Scenery(palm);
    for(let j=0;j<9;j++)tree.add('pole',j%2?'#a66b39':'#ba8242',[side*j*.069,j*.51+.25,0],[.31-j*.012,.59,.32-j*.012],[0,0,-side*.13]);
    for(let j=0;j<11;j++){
      const a=j*tau/11;
      tree.add('leaf',j%2?'#64ab52':'#87c652',[side*.57+Math.sin(a)*1.1,4.75,Math.cos(a)*1.1],[.63,.21,1.72],[.16,a,0]);
      tree.add('leaf','#5c9b42',[side*.57+Math.sin(a)*2.35,4.05,Math.cos(a)*2.35],[.55,.21,1.02],[.72,a,0]);
    }
    for(let j=-1;j<=1;j++)tree.add('bud','#985022',[side*.57+j*.39,4.28,.43],[.27,.37,.31]);
    tree.finish();k.sight.register(palm);
  }
  const house=hut(k,'craft',1790,900,'#ffe8bd','#ff9586');
  const shellRoof=new Scenery(house);
  for(let i=-4;i<=4;i++)shellRoof.add('bud',i%2?'#ffad9f':'#ffc7ad',[i*.95,5.81-.13*i*i,3.66],[.72,2.3,.57],[0,0,-i*.19]);
  shellRoof.finish();
  const tower=groupAt(k.root,510,620);
  const watch=new Scenery(tower);
  for(const x of [-1.65,1.65])for(const z of [-1.65,1.65])watch.add('pole','#af7042',[x,3.12,z],[.14,6.24,.14]);
  watch.add('box','#c88d51',[0,3.47,0],[4.2,.31,4.2]);
  watch.add('cone','#ed6551',[0,7.38,0],[3.45,2.4,3.45]);
  for(let i=0;i<9;i++)watch.add('box','#e6b477',[0,.39*i,2.01],[1,.11,.17]);
  watch.finish();
  torus(tower,'#ff7756',.77,.23,1.75,3.34,2.2);
  k.target(tower,'tower',4.3,7,4.3);
  const castle=groupAt(k.root,1190,795);
  const towers=new Scenery(castle);
  for(const x of [-2.12,0,2.12]){
    const h=x?1.94:3.62;
    towers.add('pole','#dca64c',[x,h/2,0],[1.24,h,1.24]);
    towers.add('cone','#ffca6d',[x,h+.91,0],[1.36,1.89,1.36]);
    towers.add('bud','#8d5e33',[x,.37,1.22],[.36,.72,.11]);
  }
  towers.add('pole','#785038',[0,5.82,0],[.045,1.61,.045]);
  towers.add('box','#f76567',[.58,6.27,0],[1.13,.56,.06]);
  towers.finish();
  k.sight.register(castle);
  k.target(castle,'castle',6,5.3,2.8);
  const basket=k.at('basket');
  mesh(basket,'pole','#bc803a',[0,.38,0],[.83,.74,.78]);
  torus(basket,'#79522f',.67,.07,0,.79,0);
  torus(basket,'#ffd875',.82,.066,0,.74,0,true);
  const tent=k.at('shelter');
  mesh(tent,'pole','#fce8b8',[0,1.32,0],[.07,2.64,.07]);
  const fabric=mesh(tent,'cone','#fc8876',[0,2.86,0],[2.5,1.2,2.5]);
  tent.userData.labelHeight=3.82;
  k.ticks.push((t,p,w)=>{
    castle.scale.y=.54+.16*p.sand;
    fabric.material.color.set(w==='storm'?'#6ccbe9':'#fc8876');
  });
  for (const s of k.region.stops.filter(v=>v.id.startsWith('shell'))) {
    const g=k.at(s.id);
    const fan=new Scenery(g),n=Number(s.id.slice(5));
    const radius=2+n%3;
    for(let i=-radius;i<=radius;i++)fan.add('bud',i%2?'#fff4cd':shellDesigns[n].color,
      [i*.13,.32-i*i*.012,0],[.13,.32+n*.022,.24],[-.52,0,-i*.22]);
    if(n===7||n===6)for(let i=0;i<(n===7?5:8);i++){
      const angle=i*tau/(n===7?5:8);
      fan.add('leaf',shellDesigns[n].color,[.54*Math.sin(angle),.5+.42*Math.cos(angle),0],[.1,.25,.1],[0,0,-angle]);
    }
    fan.finish();
    const gem=glow(g,'#fff9bc',0,1,0,.09);
    k.ticks.push((t,p)=>{g.visible=!p.shells.includes(s.id);gem.position.y=.9+.22*Math.sin(t*3+n);});
  }
  const surf=k.at('surf');
  surf.position.x+=1.6;
  torus(surf,'#fb6551',.76,.21,0,.44,0,true);
  for(let i=0;i<5;i++) {
    const bird=new THREE.Group();
    k.root.add(bird);
    for(const side of [-1,1])mesh(bird,'leaf','#fff8eb',[.47*side,0,0],[.6,.079,.2],[0,0,side*.26]);
    k.ticks.push(t=>{bird.position.set(19*Math.sin(.19*t+i),4+i*.64+.3*Math.sin(t+i),-18-4*i);});
  }
}

export function sweets(k:RegionKit) {
  hillRing(k,['#ffd6b0','#ffbdb1','#ffe5c9']);
  k.path([[1200,1510],[1200,1050],[940,845],[820,640],[950,370]],'#ffe9bb',4);
  k.path([[1200,1050],[1490,830],[1580,640],[1410,380]],'#fff1dc',4);
  k.path([[360,1100],[1200,1100],[2110,1100]],'#f9daad',2.2);
  for(const x of [820,1580])hut(k,x===820?'bakery':'shop',x,490,x===820?'#ffe4bd':'#ffdb8c',x===820?'#ee729a':'#db802c','cake');
  const b=k.land;
  for(const side of [-1,1])for(let i=0;i<20;i++){
    const x=side*(15+Math.sin(i*.5)*3);
    const z=28-i*2.6;
    b.add('pole','#fef7df',[x,1.04,z],[.1,2.1,.1]);
    b.add('bud',palette[i%8],[x,2.23,z],[.82,.82,.82]);
    b.add('bud','#fff9eb',[x-.23,2.55,z+.67],[.16,.19,.11]);
    b.add('bud',i%2?'#ffadbc':'#f9d286',[side*30,.56,z],[2.33,1.09,1.48]);
  }
  const f=groupAt(k.root,1200,800);
  mesh(f,'pole','#f8bd80',[0,.4,0],[4.5,.8,4.5]);
  mesh(f,'pole','#ffbdd7',[0,.87,0],[4.22,.22,4.22]);
  torus(f,'#fff5db',4.24,.26,0,1.02,0,true);
  torus(f,'#dc8738',1.78,.9,0,3.31,0);
  torus(f,'#f775a0',1.79,.78,0,3.43,.29);
  const beads=new Scenery(f);
  for(let i=0;i<44;i++){
    const a=i*tau/44;
    beads.add('leaf',palette[i%8],[Math.cos(a)*1.81,3.44+Math.sin(a)*1.81,1.05],[.09,.21,.08],[0,0,i*1.7]);
  }
  beads.finish();
  const jets=Array.from({length:19},(_,i)=>mesh(f,'bud',palette[i%8],[0,0,0],[.125,.125,.125]));
  k.ticks.push(t=>jets.forEach((m,i)=>{
    const a=t+i*2.4;
    m.position.set(2.85*Math.cos(a),1.31+Math.abs(Math.sin(a*1.41))*(k.motion?.kind==='serve'?4:1.8),2.85*Math.sin(a));
  }));
  k.target(f,'deliver',8,4.3,7);
  kiosk(k,'order','#ef6192');
  for(const side of [-1,1]){
    for(let i=0;i<6;i++) {
      const x=side*(4.5+i*.75),z=28-i*1.53;
      b.add('bud',i%2?'#ffc6bf':'#ffd287',[x,.28,z],[.87,.63,.83]);
      b.add('bud','#fff9df',[x,.83,z],[.55,.47,.56]);
      b.add('bud','#ed4669',[x,1.26,z],[.22,.22,.22]);
      b.flowers(x+side*.83,z,6,.62,['#ef7996','#ffe497']);
    }
  }
  const oven=k.at('oven');
  mesh(oven,'box','#dd6862',[0,.86,0],[2.2,1.75,1.2]);
  const door=mesh(oven,'box','#432d31',[0,.84,.65],[1.68,.92,.13]);
  door.material.roughness=.23;
  const warmth=new THREE.PointLight('#ff9438',0,5,2);
  warmth.position.set(0,1.25,1.1);
  oven.add(warmth);
  for(const x of [-.64,0,.64])mesh(oven,'bud','#ffe699',[x,1.56,.63],[.13,.13,.13]);
  oven.userData.labelHeight=2.17;
  const honey=k.at('honey');
  mesh(honey,'bud','#efa01a',[0,.77,0],[.76,.82,.76]);
  mesh(honey,'pole','#fff1c8',[0,1.48,0],[.58,.21,.58]);
  torus(honey,'#ec6759',.53,.098,0,1.28,0,true);
  k.ticks.push((t,p,w,now)=>{
    door.material.emissive.set(p.baking==='oven'?(p.bakedAt<=now?'#ffcc62':'#de5731'):'#361820');
    warmth.intensity=p.baking==='oven'?(p.bakedAt<=now?6:3+.5*Math.sin(t*3)):0;
    honey.rotation.y=t*.52;
  });
  trampoline(k,'bounce0','#db7baa');
  trampoline(k,'bounce1','#69bacc');
  scatter(k,['#ffc1ba','#ffecb9','#ffe3ef']);
}

export function hotSprings(k:RegionKit) {
  hillRing(k,['#87a4c3','#92b6c4','#7b92ac'],true);
  for(let i=0;i<90;i++) {
    const a=i*2.4;
    if(Math.sin(a)>.6 && Math.abs(Math.cos(a))<.42)continue;
    pine(k.land,Math.cos(a)*(46+8*k.land.random()),Math.sin(a)*(31+7*k.land.random()),3+k.land.random()*6,true);
  }
  k.path([[1200,1440],[1200,1120],[1200,800],[1450,570],[1200,430]],'#fefcff',3.5);
  k.path([[480,1050],[780,1100],[1200,1190],[1620,1100],[1980,990]],'#e7f5ff');
  hut(k,'inn',1200,330,'#a57851','#fffdfa');
  hut(k,'cabin',400,860,'#b2885a','#fff8f3');
  for(const side of [-1,1])for(let i=0;i<7;i++){
    const x=side*(4+Math.cos(i*.88)),z=25-i*4.7;
    const batch=k.land;
    batch.add('pole','#82472b',[x,.45,z],[.09,.91,.09]);
    batch.add('box','#ffc55a',[x,1.12,z],[.54,.6,.54]);
    batch.add('cone','#99513b',[x,1.6,z],[.65,.41,.65],[0,.8,0]);
    batch.add('cone','#ffffff',[x,1.73,z],[.57,.35,.57],[0,.8,0]);
    batch.add('bud','#fffefa',[x,.08,z],[.68,.19,.6]);
  }
  const fire=k.at('fire');
  mesh(fire,'pole','#6a4c3f',[0,.31,0],[.81,.61,.81]);
  const flame=mesh(fire,'cone','#fb8529',[0,1,0],[.49,.9,.49]);
  flame.material.emissive.set('#ef5c1e');
  const hearth=new THREE.PointLight('#ff9641',8,7,2);
  hearth.position.set(0,1.65,0);
  k.at('fire').add(hearth);
  k.ticks.push(t=>{flame.scale.y=.9+.17*Math.sin(t*8);});
  k.region.water.forEach((w,i)=>{
    const g=pool(k,w.cx,w.cy,w.rx/20,w.ry/20,['#6ed4c7','#7ec1dd','#60c9b2'][i],'#94a3a5');
    const steam=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),
      new THREE.MeshBasicMaterial({color:'#f0ffff',transparent:true,opacity:.15,depthWrite:false}),22);
    const drop=new THREE.Object3D();
    g.add(steam);
    const yuzu=mesh(g,'bud','#ffb330',[0,.33,0],[.41,.41,.41]);
    k.ticks.push((t,p,weather)=>{
      yuzu.position.set(Math.cos(t)*2,.39,2.67+Math.sin(t)*.6);
      steam.material.opacity=weather==='snow'?.08:.17;
      for(let j=0;j<22;j++){
        const u=(t*.36+j*.37)%1;
        drop.position.set((j%2?1:-1)*(4.1+Math.cos(t+j)*2),.28+u*2.5,Math.sin(j*2.41)*3.76);
        drop.scale.setScalar(Math.sin(u*Math.PI)*.76);
        drop.updateMatrix();steam.setMatrixAt(j,drop.matrix);
      }
      steam.instanceMatrix.needsUpdate=true;
    });
    const stairs=k.at(['bath0','bath2','bath1'][i]);
    for(let j=0;j<3;j++)mesh(stairs,'box','#ad7244',[0,.05+j*.09,-j*.4],[3.3,.12,.38]);
  });
  const snow=k.at('snow');
  const base=mesh(snow,'bud','#fffeff',[0,.56,0],[.79,.74,.79]);
  const head=mesh(snow,'bud','#fafcff',[0,1.57,0],[.59,.58,.59]);
  const nose=mesh(snow,'cone','#fa782f',[0,1.52,.72],[.12,.51,.12],[Math.PI/2,0,0]);
  const face=[-.23,.23].map(x=>mesh(snow,'bud','#2e3240',[x,1.66,.52],[.059,.068,.064]));
  const scarf=torus(snow,'#f15149',.51,.135,0,1.14,0,true);
  snow.userData.labelHeight=2.63;
  k.ticks.push((t,p)=>{
    base.scale.setScalar(p.snow?.79:.36);base.position.y=p.snow?.56:.27;
    head.visible=p.snow>0;face.forEach(v=>v.visible=head.visible);
    nose.visible=p.snow>=2;scarf.visible=p.snow>=3;
  });
  scatter(k,['#eef8fa','#ccdce7','#fffdfd'],150);
}

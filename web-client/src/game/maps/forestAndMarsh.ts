import * as THREE from 'three';
import { groupAt, mesh, Scenery } from './scenery';
import { RegionKit, boardwalk, hillRing, hut, torus, glow, pool, grove, tau, scatter } from './regionModels';

export function reeds(k:RegionKit) {
  hillRing(k,['#1f354c','#273b5b','#304861']);
  const lake=pool(k,1200,1100,47,15,'#24466c','#426657');
  boardwalk(k,true);
  const b=k.land;
  k.path([[420,735],[955,700],[1170,700],[1490,692],[1990,697]],'#687d67');
  k.path([[1200,763],[1200,470]],'#897654');
  k.path([[1200,1460],[635,1440],[390,1360]],'#768364');
  hut(k,'gear',500,655,'#78593e','#455d67');
  const tower=groupAt(k.root,1200,390);
  const frames=new Scenery(tower);
  for(const x of [-2,2])for(const z of [-2,2]){
    frames.add('pole','#875333',[x,4,z],[.2,8,.2]);
    frames.add('box','#ffb55f',[x,8,z],[.25,3,.25]);
  }
  frames.add('box','#734625',[0,7,0],[5.5,.55,5.5]);
  frames.add('cone','#5b455f',[0,11,0],[4.7,3.1,4.7],[0,Math.PI*.25,0]);
  frames.finish();
  glow(tower,'#ffe398',0,8.64,0,1.39);
  k.target(tower,'watch',5,9,5);
  k.sight.register(tower);
  glow(k.root,'#fff6cc',-11,13,-47,3.75);
  for(let i=0;i<72;i++){
    const x=(i%2?1:-1)*(19+11*b.random()),z=2+28*b.random();
    for(let j=0;j<9;j++){
      const dx=x+b.random()*2-1,dz=z+b.random()*2-1,h=.9+1.8*b.random();
      b.add('leaf','#79a064',[dx,h*.42,dz],[.065,h*.71,.09],[0,j,.25]);
      b.add('pole','#babc68',[dx,h*.5,dz],[.027,h,.027]);
      b.add('leaf','#e5bd72',[dx,h,dz],[.089,.37,.095]);
    }
  }
  for(let i=0;i<6;i++){
    const g=k.at('lamp'+i);
    g.position.x+=(i%2?1:-1)*2.4;
    mesh(g,'pole','#663e2c',[0,.82,0],[.11,1.64,.11]);
    mesh(g,'cone','#df8140',[0,2.4,0],[.6,.51,.6]);
    const light=glow(g,'#ffb96b',0,1.92,0,.43);
    g.userData.labelHeight=3.06;
    k.ticks.push((t,p)=>{
      light.material.color.set(p.lamps.includes('lamp'+i)?'#fff381':'#7d8693');
      light.scale.setScalar(p.lamps.includes('lamp'+i)?1+.09*Math.sin(t*4):.72);
    });
  }
  const floaters=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.073,0),new THREE.MeshBasicMaterial({color:'#ffec5a'}),210);
  lake.add(floaters);
  const dummy=new THREE.Object3D();
  k.ticks.push((t,p,w)=>{
    floaters.count=w==='storm'?0:w==='rain'?65:120+15*p.lamps.length;
    for(let i=0;i<floaters.count;i++){
      dummy.position.set(Math.cos(2.45*i)*((i%29)+3)+Math.cos(t+i),1.8+1.47*Math.sin(t*.8+i),13*Math.sin(i*1.4)+.4*Math.sin(t));
      dummy.scale.setScalar(.72+.47*Math.sin(t*3+i));
      dummy.updateMatrix();floaters.setMatrixAt(i,dummy.matrix);
    }
    floaters.instanceMatrix.needsUpdate=true;
  });
  for(let j=0;j<3;j++){
    const g=k.at('fish'+j);
    if(j===1)g.position.x-=2.08;
    const dock=new Scenery(g);
    for(let i=0;i<7;i++)dock.add('box',i%2?'#d68647':'#b67345',[0,.17,(i-3)*.31],[2.28,.19,.29]);
    dock.add('pole','#fa9956',[0,1.04,0],[.045,2.69,.045],[0,0,j===2?-.82:.82]);
    dock.add('box','#865133',[.72,.48,.13],[.47,.6,.55]);dock.finish();
    const point=new THREE.Group();
    point.position.set(j===1?-2.71:0,.16,j===1?0:3.61);
    g.add(point);
    const bob=glow(point,'#ff7164',0,.14,0,.16);
    const one=torus(point,'#f9ffe4',.55,.04,0,.07,0,true);
    const two=torus(point,'#ffe041',1.06,.064,0,.085,0,true);
    k.ticks.push((t,p,w,now)=>{
      point.visible=k.motion?.kind==='fishing' && k.motion.id===g.name;
      if(!point.visible)return;
      const age=now-k.motion!.start;
      bob.position.y=age>1850?.015:.15+.081*Math.sin(t*5);
      one.scale.setScalar(.9+.13*Math.sin(t*5));two.visible=age>=1850;
    });
  }
  const flute=k.at('flute');
  for(let i=0;i<6;i++)mesh(flute,'pole','#f3c066',[(i-2.5)*.19,.62,0],[.09,.72+i*.17,.095]);
}

export function maple(k:RegionKit) {
  const colors=['#bf452e','#ffac36','#ed6932','#e84922'];
  hillRing(k,['#f6bc59','#dc7647','#b84735']);
  const trunk=groupAt(k.root,1200,790);
  const b=new Scenery(trunk);
  b.add('pole','#8c4b29',[0,5,0],[3.48,10,3.48]);
  for(let i=0;i<24;i++) {
    const a=i*.4;
    b.add('box','#c1834c',[4.04*Math.sin(a),.33*i,4.04*Math.cos(a)],[1.85,.22,1.65],[0,a,0]);
    b.add('bud',colors[i%4],[Math.sin(a)*5.4,12.5+1.7*Math.cos(a*4),Math.cos(a)*4.22],[5.21,4.76,4.8]);
  }
  b.add('box','#f4be75',[0,8.7,4.37],[5.62,3.97,3.6]);
  b.add('box','#96542d',[0,6.92,4.72],[7.65,.47,4.97]);
  b.add('box','#995938',[0,8.05,6.24],[1.38,2.34,.2]);
  for(const side of [-1,1]){
    b.add('box','#ce5139',[side*1.59,11.1,4.4],[3.92,.31,4.65],[0,0,-side*.51]);
    b.add('box','#ffe788',[side*1.72,8.78,6.24],[1.21,1.44,.22]);
  }
  b.finish();
  k.target(trunk,'tree',9,12,10);
  k.sight.register(trunk);
  hut(k,'boil',545,1010,'#ffcf87','#ac3d28');
  const pot=k.at('boil');
  mesh(pot,'bud','#63423a',[0,.64,0],[.83,.61,.83]);
  const sugar=mesh(pot,'pole','#e88c15',[0,.92,0],[.72,.12,.72]);
  k.ticks.push((t,p)=>{sugar.position.y=p.syrupAt?.97+.056*Math.sin(t*7):.81;});
  k.path([[1190,1460],[1390,1190],[1450,880],[1380,590],[1150,528],[949,706],[972,956],[1210,1035],[1390,1190]],'#edb356',2.9);
  k.path([[1250,1060],[820,1150],[549,1110],[305,1120]],'#edb356');
  for(let i=0;i<21;i++){
    const a=tau*i/21;
    grove(k,1200+Math.cos(a)*915,800+Math.sin(a)*617,colors,1.15+k.land.random()*.78);
  }
  for(let i=0;i<4;i++){
    const id='tap'+i,g=k.at(id);
    g.position.x+=i===2?1.15:-1;
    mesh(g,'pole','#8e512c',[0,1.5,-.63],[.39,3,.39]);
    mesh(g,'bud',colors[i],[0,3.48,-.63],[1.37,1.05,1.4]);
    mesh(g,'pole','#c7823e',[0,.45,0],[.54,.84,.54]);
    torus(g,colors[i],.54,.063,0,.86,0,true);
    const sap=mesh(g,'pole','#ffbd20',[0,.22,0],[.46,.09,.46]);
    const drip=glow(g,'#ffe48b',0,1.4,0,.097);
    k.ticks.push((t,p,w,now)=>{
      const end=p.filling[id];
      drip.visible=!!end&&end>now;
      drip.position.y=1.62-(t*1.6)%1*.71;
      sap.visible=!!end;
      if(end)sap.position.y=.87+.07*Math.min(1,1-(end-now)/10000);
    });
  }
  const leaves=k.at('leaf');
  for(let i=0;i<26;i++){
    const a=i*2.4,r=1.86*Math.sqrt(i/26);
    mesh(leaves,'leaf',colors[i%4],[Math.sin(a)*r,1.02-r*.39,Math.cos(a)*r],[.71,.47,.75],[0,a,.5]);
  }
  const mushrooms=k.at('mushroom'),batch=new Scenery(mushrooms);
  for(let i=0;i<9;i++){
    const a=tau*i/9,x=Math.sin(a)*1.65,z=Math.cos(a)*1.65;
    batch.add('pole','#fff1ca',[x,.23,z],[.13,.48,.13]);
    batch.add('bud','#d74735',[x,.53,z],[.43,.28,.43]);
    batch.add('bud','#fff5d5',[x+.08,.77,z+.1],[.091,.07,.095]);
  }
  batch.finish();
  const swing=k.at('swing');
  for(const side of [-1,1]){
    mesh(swing,'pole','#934624',[side*1.25,1.89,0],[.14,3.78,.14]);
    mesh(swing,'pole','#7ba03b',[side*.63,2.22,0],[.048,2.76,.048]);
  }
  mesh(swing,'box','#a96037',[0,3.68,0],[2.97,.21,.29]);
  mesh(swing,'box','#ecb962',[0,.81,0],[1.41,.15,.63]);
  scatter(k,['#b8452c','#e2852b','#ffcc57','#e7b049'],450);
}

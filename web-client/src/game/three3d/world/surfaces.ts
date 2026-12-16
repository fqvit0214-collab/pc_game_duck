import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { usePrefs } from '../../preferences';
import { useDisplay } from '../engine/display';
import { bakeGround } from './landscape';
import { climate } from './climate';

// A 4 metre repeat. R/G encode tangent slope; B stores porosity, A depressions.
function paving(){
  const n=128, data=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=(y*n+x)*4, a=x*Math.PI/64,b=y*Math.PI/64;
    const grain=Math.sin(a*17+b*13)*Math.cos(a*23-b*29);
    data[i]=128+14*grain+12*Math.cos(a*8);
    data[i+1]=128+12*grain+10*Math.sin(b*11);
    data[i+2]=156+60*grain+28*Math.sin(a*7+b*3);
    data[i+3]=128+68*Math.cos(a+Math.cos(2*b))+38*Math.sin(b*3-a)+12*grain;
  }
  const t=new T.DataTexture(data,n,n);
  t.wrapS=t.wrapT=T.RepeatWrapping;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t;
}

function pondMirror(scene:T.Scene) {
  const pond=scene.getObjectByName('PondWater');
  if(!pond)return;
  const mirror=new Reflector(new T.CircleGeometry(1,48),{
    textureWidth:480,textureHeight:270,clipBias:.001,multisample:0,color:0x92999c
  });
  mirror.rotation.x=-Math.PI/2;
  mirror.scale.set(10.08,5.53,1);
  mirror.position.set(-36.5,.236,16.15);
  mirror.renderOrder=5;
  const mat=mirror.material as T.ShaderMaterial;
  mat.transparent=true;mat.depthWrite=false;
  // Fade towards the sky-lit water underneath when the previous view has no valid texels.
  mat.uniforms.nearWeight={value:0};
  mat.vertexShader='varying vec2 pondLocal;\n'+mat.vertexShader.replace('vUv =','pondLocal=position.xy; vUv =');
  mat.fragmentShader='uniform float nearWeight; varying vec2 pondLocal;\n'+mat.fragmentShader.replace(
    'vec4 base = texture2DProj( tDiffuse, vUv );',`
      vec2 projected=vUv.xy/max(vUv.w,.0001);
      vec2 edge=min(projected,1.-projected);
      float edgeWeight=smoothstep(.0,.065,min(edge.x,edge.y));
      float rimWeight=1.-smoothstep(.88,.995,length(pondLocal));
      float alpha=.39*nearWeight*edgeWeight*rimWeight*step(.001,vUv.w);
      vec4 base=texture2D(tDiffuse,clamp(projected,.0,1.));
    `).replace('color ), 1.0','color ), alpha');
  const reflect=mirror.onBeforeRender.bind(mirror);
  let last=-1e5;
  const origin=new T.Vector3(),look=new T.Quaternion();
  const exclusions:T.Object3D[]=[];
  const stats={passes:0};
  mirror.onBeforeRender=(...args)=>{
    const now=performance.now();
    const camera=args[2];
    const shifted=origin.distanceToSquared(camera.position)>.26 || look.angleTo(camera.quaternion)>.055;
    if(now-last<(shifted?80:240))return;
    origin.copy(camera.position);
    look.copy(camera.quaternion);
    last=now;
    scene.traverseVisible(o=>{if(o instanceof T.Sprite || o===pond)exclusions.push(o)});
    for(const obj of exclusions)obj.visible=false;
    try{
      reflect(...args);
      stats.passes++;
    } finally {
      mirror.visible=true;
      for(const obj of exclusions)obj.visible=true;
      exclusions.length=0;
    }
  };
  scene.add(mirror);
  return {mirror,mat,stats};
}

export function enrichWorld(scene:T.Scene,map:string,sun:T.DirectionalLight){
  const tile=paving();
  let grid=bakeGround(scene);
  const params={localLight:{value:grid},clockTime:{value:0},reflectSky:{value:1},tileData:{value:tile},rainFilm:{value:0},pools:{value:0},bounce:{value:1},twilight:{value:0},
    warmPoint:{value:new T.Vector3(0,-1000,0)},
    wetTint:{value:new T.Color()},coast:{value:map==='map4'?1:0}};
  const lights:T.Vector3[]=[];
  const glowing=new Set<T.MeshStandardMaterial>();
  const seen=new Set<T.MeshStandardMaterial>();
  const mirror=pondMirror(scene);
  scene.updateMatrixWorld(true);
  let changed=false;
  let shopWalls=0;
  const bindSurface=(o:T.Object3D)=>{
    if(!(o instanceof T.Mesh) || !(o.material instanceof T.MeshStandardMaterial))return;
    const m:T.MeshStandardMaterial=o.material;
    if(['ffc95f','ffd166'].includes(m.emissive.getHexString())){
      glowing.add(m);
      lights.push(o.getWorldPosition(new T.Vector3()));
    }
    if(seen.has(m) || m.userData.sharedCache)return;
    const wall=m.name==='TownWall';
    if(wall && o.name==='MainWall')shopWalls++;
    const paved=o.name==='CobblestoneRoad'||o.name==='FountainPlaza';
    const ground=o.name==='MapGround'||o.name==='GroundPlane';
    const water=o.name==='Lagoon'||o.name==='PondWater';
    if(!wall&&!ground&&!paved&&!water&&o.name!=='BridgeDeck'&&m.name!=='PierWood')return;
    seen.add(m);
    const code=wall?2:paved?1:ground?0:water?4:3;
    m.customProgramCacheKey=()=> 'rain-3-'+code;
    m.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,params);
      shader.vertexShader='varying vec3 site;\n'+shader.vertexShader.replace('#include <project_vertex>',
        `#include <project_vertex>
        vec4 placed=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          placed=instanceMatrix*placed;
        #endif
        site=(modelMatrix*placed).xyz;`);
      shader.fragmentShader=`
        varying vec3 site;
        uniform sampler2D tileData,localLight;
        uniform float clockTime,reflectSky;
        uniform float rainFilm,pools,bounce,coast,twilight;
        uniform vec3 wetTint,warmPoint;
        const int surfaceKind=${code};
      `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec2 uvGround=surfaceKind==2?(site.xy+vec2(site.z,0.)):site.xz;
        vec4 indirect=texture2D(localLight,site.xz/120.+.5);
        if(surfaceKind==3)uvGround*=vec2(1.75,.31);
        if(surfaceKind==4)uvGround+=vec2(.11,.06)*clockTime;
        vec4 detail=texture2D(tileData,uvGround*.25);
        float porosity=detail.b;
        float depression=detail.a*.62+texture2D(tileData,uvGround*.071).a*.38;
        float pool=smoothstep(.47,.71,depression)*pools*indirect.a;
        float exposure=surfaceKind==2?1.-smoothstep(.08,1.28,site.y):indirect.a;
        float wet=exposure*clamp(rainFilm*(1.-porosity*.43)+.62*pool,0.,1.);
        if(surfaceKind==0){
          float tide=coast*(1.-smoothstep(-15.3,-9.,site.z+detail.a*1.8));
          wet=max(wet*.5,tide*.86);
        }
        if(surfaceKind==4)wet=1.;
        if(surfaceKind==3)diffuseColor.rgb*=.93+.07*sin(43.*site.x+detail.g*8.);
        diffuseColor.rgb*=1.-wet*.31;
        float smoothFilm=surfaceKind==0?.32:.14;
        roughnessFactor=mix(roughnessFactor,smoothFilm+porosity*.12,wet);
      `)
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        normal=normalize(normal+vec3((detail.rg-.5)*(.34-.19*wet),0.));
      `).replace('#include <opaque_fragment>',`
        // Warm reflected paving and cool grass bounce fall off up the facade.
        vec3 localIrr=indirect.rgb*.30;
        if(surfaceKind==4){
          vec3 reflected=wetTint;
          float ripple=(detail.g-.5)*2.+.35*sin(site.z*1.85+clockTime*1.3+depression*12.);
          float band=pow(.5+.5*cos(site.x*.24+sin(site.z*.25+clockTime*.09)+ripple*.09),4.);
          if(twilight>.85)reflected+=vec3(.075,.3,.26)*band;
          outgoingLight=mix(outgoingLight,reflected,reflectSky*(.19+.105*ripple));
        }
        outgoingLight+=diffuseColor.rgb*localIrr*bounce*exp(-max(0.,site.y)*.54);
        if(surfaceKind==1 || surfaceKind==3){
          float fres=pow(1.-max(0.,dot(normal,normalize(vViewPosition))),3.);
          outgoingLight=mix(outgoingLight,wetTint,wet*(.08+fres*.32));
          vec3 ray=normalize(reflect(site-cameraPosition,vec3(0.,1.,0.)));
          vec3 lampVector=warmPoint-site;
          float alignment=clamp(dot(ray,normalize(lampVector)),0.,1.);
          float warm=pow(alignment,20.+detail.g*15.)/(1.+.055*dot(lampVector,lampVector));
          outgoingLight+=vec3(2.8,1.45,.58)*twilight*pool*warm*(.38+porosity);
        }
        #include <opaque_fragment>
      `);
    };
  };
  scene.traverse(bindSurface);
  const slots:T.Object3D[]=[];
  const onShopReady=({child}:{child:T.Object3D})=>{
    child.traverse(bindSurface);
    changed=true;
  };
  scene.traverse(obj=>{
    if(obj.name.endsWith('_slot')){
      slots.push(obj);
      obj.addEventListener('childadded',onShopReady);
    }
  });
  const lamp=new T.PointLight('#ffbc76',0,12,2);
  if(lights.length)scene.add(lamp);
  const focus=new T.Vector3();
  const right=new T.Vector3(),up=new T.Vector3(),snap=new T.Vector3();
  const stats={shopWalls:0,reflection:false,reflectionWeight:0,reflectionPasses:0,skyLight:0,bounce:0,wet:0,phase:0};
  let prevFrame=0;
  function update(t:number,dt:number,x:number,z:number){
    if(changed){
      grid.dispose();
      grid=bakeGround(scene);
      params.localLight.value=grid;
      changed=false;
    }
    stats.shopWalls=shopWalls;
    const settings=usePrefs.getState();
    const light=useDisplay.getState().quality==='light';
    const dusk=climate.night+.62*climate.dusk;
    params.clockTime.value=settings.dynamic?t:0;
    params.reflectSky.value=settings.reflection?1:0;
    params.rainFilm.value=climate.wet;
    params.pools.value=climate.pools;
    params.bounce.value=settings.bounce?1:0;
    params.wetTint.value.copy(climate.horizon);
    params.twilight.value=dusk;
    stats.wet=climate.wet;stats.phase=climate.phase;
    scene.environmentIntensity=settings.skylight ? .31+.11*climate.wet : 0;
    stats.skyLight=scene.environmentIntensity;
    stats.bounce=params.bounce.value;
    const distance=Math.hypot(x+36.5,z-16.15);
    stats.reflectionWeight=mirror && !light && settings.reflection ? 1-T.MathUtils.smoothstep(distance,20,25) : 0;
    stats.reflection=stats.reflectionWeight>0;
    if(mirror){
      mirror.mirror.visible=stats.reflection;
      mirror.mat.uniforms.nearWeight.value=stats.reflectionWeight;
      stats.reflectionPasses=mirror.stats.passes;
    }
    glowing.forEach(m=>m.emissiveIntensity=.39+1.2*dusk+.26*climate.wet);
    if(lights.length && t>prevFrame){
      prevFrame=t+.3;
      focus.set(x,2,z);
      const closest=lights.reduce((a,b)=>a.distanceToSquared(focus)<b.distanceToSquared(focus)?a:b);
      lamp.position.copy(closest);lamp.position.z+=.38;
      params.warmPoint.value.copy(lamp.position);
    }
    lamp.intensity=T.MathUtils.damp(lamp.intensity,(light?1:2.5)*(dusk+.3*climate.wet),4,dt);
    // Stabilize the shadow projection to the world texel grid as the player walks.
    const frequency=light?12:20;
    sun.shadow.autoUpdate=false;
    if(t<=dt || Math.floor(t*frequency)!==Math.floor((t-dt)*frequency)){
      const texel=(sun.shadow.camera.right-sun.shadow.camera.left)/sun.shadow.mapSize.x;
      right.crossVectors(climate.direction,sun.up).normalize();
      up.crossVectors(right,climate.direction).normalize();
      snap.set(x,0,z);
      const sx=snap.dot(right),sy=snap.dot(up);
      snap.addScaledVector(right,Math.round(sx/texel)*texel-sx);
      snap.addScaledVector(up,Math.round(sy/texel)*texel-sy);
      sun.target.position.copy(snap);
      sun.position.copy(snap).add(climate.direction);
      sun.target.updateMatrixWorld();
      sun.shadow.needsUpdate=true;
    }
  }
  return {update,stats,dispose(){
    for(const slot of slots)slot.removeEventListener('childadded',onShopReady);
    grid.dispose();tile.dispose();scene.remove(lamp);lamp.dispose();
    if(mirror){scene.remove(mirror.mirror);mirror.mirror.geometry.dispose();mirror.mirror.dispose()}
  }};
}

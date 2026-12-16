import * as THREE from 'three';

export interface Lighting3DResult {
  skyDome: THREE.Mesh;
  warmFill: THREE.PointLight;
  skyRim: THREE.DirectionalLight;
}

function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: true,
    fog: false,
    uniforms: {
      sunDir:{value:new THREE.Vector3(1,1,1).normalize()},
      time:{value:0},cloud:{value:1},warmth:{value:0},night:{value:0},
      horizonColor: { value: new THREE.Color('#ffe2c4') },
      skyColor: { value: new THREE.Color('#bfe7ff') },
      zenithColor: { value: new THREE.Color('#91bfe8') },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = (modelMatrix * vec4(position,1.)).xyz - cameraPosition;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position.z = gl_Position.w;
      }
    `,
    fragmentShader: `
      varying vec3 vDirection;
      uniform vec3 horizonColor;
      uniform vec3 skyColor;
      uniform vec3 zenithColor;
      uniform float cloud,time,warmth,night;
      uniform vec3 sunDir;
      float hash(vec2 p){return fract(sin(dot(mod(p,97.),vec2(91.7,157.2)))*8231.923);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      float field(vec2 p){return .57*noise(p)+.28*noise(p*2.08)+.15*noise(p*4.21);}
      void main(){
        vec3 v=normalize(vDirection);
        float h=smoothstep(-.12,.72,v.y);
        vec3 color=mix(mix(horizonColor,skyColor,smoothstep(0.,.48,h)),zenithColor,h);
        float sun=max(dot(v,sunDir),0.);
        color+=vec3(1.,.71,.32)*pow(sun,23.)*(1.-night);
        if(cloud>.5 && v.y>-.08){
          vec2 p=v.xz/(max(0.,v.y)+.21)*1.8+vec2(time,time*.22);
          float density=field(p);
          float shade=cloud>1.5?field(p+sunDir.xz*.35):density*.85;
          float mass=smoothstep(.47,.69,density)*smoothstep(-.08,.16,v.y);
          vec3 base=mix(vec3(.56,.61,.75),vec3(.98,.93,.83),(1.-smoothstep(.37,.64,shade)));
          base+=vec3(.87,.33,.13)*warmth*max(0.,density-shade)*3.;
          color=mix(color,base*(1.-.79*night),mass*.86);
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function setupLighting3D(scene: THREE.Scene, parent: THREE.Group): Lighting3DResult {
  scene.background = new THREE.Color('#cdebfd');
  scene.fog = new THREE.Fog('#cdebfd', 88, 195);
  scene.environmentIntensity = 0.28;

  let foundHemisphere = false;
  let foundDirectional = false;
  scene.traverse((object) => {
    if (object instanceof THREE.HemisphereLight) {
      foundHemisphere = true;
      object.color.set('#dff4ff');
      object.groundColor.set('#7ab366');
      object.intensity = 0.62;
    } else if (object instanceof THREE.DirectionalLight) {
      foundDirectional = true;
      object.color.set('#fff2d6');
      object.intensity = 1.22;
    }
  });

  if (!foundHemisphere) {
    const hemisphere = new THREE.HemisphereLight('#dff4ff', '#7ab366', 0.62);
    parent.add(hemisphere);
  }

  if (!foundDirectional) {
    const sun = new THREE.DirectionalLight('#fff2d6', 1.22);
    sun.position.set(24, 34, 22);
    sun.castShadow = true;
    parent.add(sun);
  }

  const warmFill = new THREE.PointLight('#ffd8a8', 0.14, 34, 2);
  warmFill.position.set(0, 4.5, 0);
  warmFill.castShadow = false;
  parent.add(warmFill);

  const skyRim = new THREE.DirectionalLight('#b9e6ff', 0.15);
  skyRim.position.set(-34, 28, -26);
  skyRim.castShadow = false;
  parent.add(skyRim);

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(110, 32, 20), createSkyMaterial());
  skyDome.name = 'StorybookSkyDome';
  skyDome.position.set(0, 7, 0);
  // Reject covered sky pixels against opaque geometry before shading either cloud layer.
  skyDome.renderOrder = 1000;
  parent.add(skyDome);

  return { skyDome, warmFill, skyRim };
}

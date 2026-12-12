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
    depthTest: false,
    fog: false,
    uniforms: {
      horizonColor: { value: new THREE.Color('#ffe2c4') },
      skyColor: { value: new THREE.Color('#bfe7ff') },
      zenithColor: { value: new THREE.Color('#91bfe8') },
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDirection;
      uniform vec3 horizonColor;
      uniform vec3 skyColor;
      uniform vec3 zenithColor;
      void main() {
        float height = clamp(vDirection.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 lower = mix(horizonColor, skyColor, smoothstep(0.08, 0.58, height));
        vec3 color = mix(lower, zenithColor, smoothstep(0.56, 1.0, height));
        gl_FragColor = vec4(color, 1.0);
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
  skyDome.renderOrder = -10;
  parent.add(skyDome);

  return { skyDome, warmFill, skyRim };
}

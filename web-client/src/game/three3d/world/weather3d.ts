import * as THREE from 'three';
import { useGameStore } from '../../../store/useGameStore';
import type { WeatherKind } from '../../../types/game';

export interface Weather3DResult {
  update: (elapsedSec: number, dt: number, centerX: number, centerZ: number) => void;
  dispose: () => void;
}

import { updateClimate } from './climate';
import { usePrefs, useView } from '../../preferences';
import { useDisplay } from '../engine/display';

const ORDER: WeatherKind[] = ['clear', 'rain', 'snow', 'storm'];
const AUTO_CYCLE_SEC = 90;
const SNOW_COUNT = 650;
const RAIN_COUNT = 850;
const AREA = 34;
const TOP = 15;

export function buildWeather3D(scene: THREE.Scene): Weather3DResult {
  const group = new THREE.Group();
  group.name = 'DuckTownWeather';
  scene.add(group);

  let hemi: THREE.HemisphereLight | null = null;
  let sun: THREE.DirectionalLight | null = null;
  scene.traverse((object) => {
    if (object instanceof THREE.HemisphereLight && !hemi) hemi = object;
    else if (object instanceof THREE.DirectionalLight && object.castShadow && !sun) sun = object;
  });
  const skyDome = scene.getObjectByName('StorybookSkyDome') as THREE.Mesh | undefined;
  const skyMat = skyDome?.material as THREE.ShaderMaterial | undefined;
  const rim = new THREE.DirectionalLight('#ffd9a0', 0);
  rim.position.set(-18, 12, -14);
  scene.add(rim);

  const snowGeo = new THREE.BufferGeometry();
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSeed = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPos[i * 3] = (Math.random() - 0.5) * AREA * 2;
    snowPos[i * 3 + 1] = Math.random() * TOP;
    snowPos[i * 3 + 2] = (Math.random() - 0.5) * AREA * 2;
    snowSeed[i] = Math.random() * Math.PI * 2;
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = new THREE.PointsMaterial({ color: '#ffffff', size: 0.14, sizeAttenuation: true, transparent: true, opacity: 0.92, depthWrite: false });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.visible = false;
  snow.frustumCulled = false;
  group.add(snow);

  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(RAIN_COUNT * 6);
  const rainSeed = new Float32Array(RAIN_COUNT * 3);
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainSeed[i * 3] = (Math.random() - 0.5) * AREA * 2;
    rainSeed[i * 3 + 1] = Math.random() * TOP;
    rainSeed[i * 3 + 2] = (Math.random() - 0.5) * AREA * 2;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: '#bcd8ee', transparent: true, opacity: 0.5, depthWrite: false });
  const rain = new THREE.LineSegments(rainGeo, rainMat);
  rain.visible = false;
  rain.frustumCulled = false;
  group.add(rain);

  let initial=true;
  const white=new THREE.Color('#fff');
  let applied: WeatherKind = 'clear';
  let cycleTimer = 0;
  let flash = 0;
  let nextStrike = 6;
  let disposed = false;

  const update = (elapsedSec: number, dt: number, centerX: number, centerZ: number): void => {
    if (disposed) return;
    const store = useGameStore.getState();
    let kind = store.weather;
    if (kind !== applied) {
      applied = kind;
      cycleTimer = 0;
    } else {
      cycleTimer += dt;
      if (!store.connected && !useView.getState().photo && cycleTimer >= AUTO_CYCLE_SEC) {
        cycleTimer = 0;
        const next = ORDER[(ORDER.indexOf(kind) + 1) % ORDER.length];
        store.setWeather(next);
        kind = next;
        applied = next;
      }
    }
    const c=updateClimate(store.currentMap,kind,dt,initial);
    initial=false;
    kind=c.kind;
    const settings=usePrefs.getState();
    const mix = 1 - Math.exp(-1.6 * dt);
    if (kind === 'storm') {
      nextStrike -= dt;
      if (nextStrike <= 0) {
        flash = 1;
        nextStrike = 5 + Math.random() * 7;
      }
    }
    flash = Math.max(0, flash - dt * 3.2);
    const flicker=settings.comfort || !settings.dynamic || kind!=='storm'?0:flash*.26;
    c.flash=flicker;
    if (scene.background instanceof THREE.Color) scene.background.copy(c.sky).lerp(white,flicker);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(c.horizon).lerp(c.sky,.65);
      scene.fog.near += ((kind==='clear'?72:kind==='storm'?32:46)-scene.fog.near)*mix;
      scene.fog.far += ((kind==='clear'?178:kind==='storm'?107:135)-scene.fog.far)*mix;
    }
    if(hemi){
      hemi.color.copy(c.sky).lerp(white,.56);
      hemi.intensity=.50+c.night*.38+flicker;
    }
    if(sun){
      sun.position.copy(c.direction);
      sun.position.x+=centerX;
      sun.position.z+=centerZ;
      sun.target.position.set(centerX,0,centerZ);
      sun.target.updateMatrixWorld();
      sun.color.copy(c.sunColor);
      sun.intensity=c.sun*(1.21+.16*c.dusk)+flicker;
    }
    rim.intensity=.17+.2*c.night;
    if(skyMat){
      const u=skyMat.uniforms;
      u.horizonColor.value.copy(c.horizon);
      u.skyColor.value.copy(c.sky);
      u.zenithColor.value.copy(c.zenith);
      u.sunDir.value.copy(c.direction).normalize();
      u.warmth.value=c.dusk;
      u.time.value=settings.dynamic ? elapsedSec*.003 : 0;
      u.cloud.value=settings.clouds ? (useDisplay.getState().quality==='light'?1:2):0;
      u.night.value=c.night;
    }
    snow.visible = kind === 'snow' && settings.dynamic;
    rain.visible = (kind === 'rain' || kind === 'storm') && settings.dynamic;
    if (snow.visible) {
      const arr = snowGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < SNOW_COUNT; i++) {
        let y = arr[i * 3 + 1] - dt * (1.15 + (snowSeed[i] % 1) * 0.7);
        let x = arr[i * 3] + Math.sin(elapsedSec * 0.9 + snowSeed[i]) * dt * 0.55;
        let z = arr[i * 3 + 2] + Math.cos(elapsedSec * 0.7 + snowSeed[i]) * dt * 0.4;
        if (y < 0) y = TOP;
        if (x - centerX > AREA) x -= AREA * 2; else if (x - centerX < -AREA) x += AREA * 2;
        if (z - centerZ > AREA) z -= AREA * 2; else if (z - centerZ < -AREA) z += AREA * 2;
        arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }
    if (rain.visible) {
      const arr = rainGeo.attributes.position.array as Float32Array;
      const speed = kind === 'storm' ? 21 : 15;
      const slant = kind === 'storm' ? 0.42 : 0.16;
      for (let i = 0; i < RAIN_COUNT; i++) {
        let y = rainSeed[i * 3 + 1] - dt * speed;
        let x = rainSeed[i * 3] + dt * speed * slant;
        let z = rainSeed[i * 3 + 2];
        if(z-centerZ>AREA)z-=AREA*2;else if(z-centerZ<-AREA)z+=AREA*2;
        rainSeed[i*3+2]=z;
        if (y < 0) { y = TOP; x = (Math.random() - 0.5) * AREA * 2; }
        if (x - centerX > AREA) x -= AREA * 2; else if (x - centerX < -AREA) x += AREA * 2;
        rainSeed[i * 3] = x; rainSeed[i * 3 + 1] = y;
        arr[i * 6] = x; arr[i * 6 + 1] = y; arr[i * 6 + 2] = z;
        arr[i * 6 + 3] = x - slant * 0.5; arr[i * 6 + 4] = y + 0.5; arr[i * 6 + 5] = z;
      }
      rainGeo.attributes.position.needsUpdate = true;
      rainMat.opacity = kind === 'storm' ? 0.62 : 0.45;
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    snowGeo.dispose(); snowMat.dispose(); rainGeo.dispose(); rainMat.dispose();
    scene.remove(rim);
    scene.remove(group);
  };

  return { update, dispose };
}

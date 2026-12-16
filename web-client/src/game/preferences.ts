import { create } from 'zustand';
import type { WeatherKind } from '../types/game';

export const hours = { auto: '自动', dawn: '清晨', noon: '正午', dusk: '黄昏', night: '夜晚' };
export type Hour = keyof typeof hours;
export type Personality = '活泼' | '胆小' | '贪吃' | '好奇' | '黏人';
export const characters: Personality[] = ['活泼', '胆小', '贪吃', '好奇', '黏人'];
const defaults = {
  hdr: true, skylight: true, bounce: true, reflection: true, clouds: true, dynamic: true, comfort: false,
  grain: false, vignette: false, bloom: true, distortion: false, time: 'auto' as Hour,
  fov: 70, sensitivity: 1, tips: true, story: true, seasonal: false, duet: false, wishlist: false,
  personality: '好奇' as Personality,
};
type Preferences = typeof defaults;
const key = 'duckTown.options.v3';
function restore(): Preferences {
  const result = {...defaults};
  try {
    const input = JSON.parse(localStorage.getItem(key) || '{}');
    for (const k of Object.keys(defaults) as (keyof Preferences)[]) {
      if (typeof defaults[k] === 'boolean' && typeof input[k] === 'boolean') Object.assign(result,{[k]:input[k]});
    }
    if (Object.hasOwn(hours,input.time)) result.time = input.time;
    if (characters.includes(input.personality)) result.personality = input.personality;
    if (input.fov >= 65 && input.fov <= 75) result.fov = Number(input.fov);
    if (input.sensitivity >= .4 && input.sensitivity <= 2) result.sensitivity = Number(input.sensitivity);
  } catch { /* A corrupt preference must not block startup. */ }
  return result;
}
export const usePrefs = create<Preferences>(()=>restore());
usePrefs.subscribe(value=>{
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Session settings still apply. */ }
});
export const useView = create<{
  first:boolean; photo:boolean; album:boolean; focus:number; aperture:number; lens:number;
  time:Hour|null; weather:WeatherKind|null; pose:'同行'|'望镜头'|'展翅'; shiftX:number; shiftY:number;
  partner:string; target:string; shutter:boolean; saving:boolean; selectedMemory:string;
}>(()=>({first:false,photo:false,album:false,focus:12,aperture:0,lens:38,
  weather:null,time:null,pose:'同行',shiftX:0,shiftY:0,partner:'',target:'',shutter:false,saving:false,selectedMemory:''}));
export function endPhoto(){
  const pending=useView.getState().shutter;
  useView.setState({photo:false,partner:'',weather:null,time:null,shutter:false,shiftX:0,shiftY:0,pose:'同行',
    ...(pending?{saving:false}:{})});
}
export function effectiveWeather(actual:WeatherKind) {
  const view=useView.getState();
  return view.photo && view.weather ? view.weather : actual;
}
export function barrel() {
  const p=usePrefs.getState();
  return !p.comfort && p.distortion && p.hdr && !useView.getState().photo ? .045 : 0;
}

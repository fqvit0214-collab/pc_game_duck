import * as T from 'three';
import { usePrefs, useView, effectiveWeather, type Hour } from '../../preferences';
import type { WeatherKind } from '../../../types/game';

const phases = [
  ['#efa473','#f7caa5','#9496cd','#ffcca2',.88],
  ['#ffe5c7','#bfe7ff','#7bb0df','#fff1d1',1.32],
  ['#ffc189','#efb9bb','#656aa6','#ffd2ab',1.03],
  ['#839ace','#344b73','#101c42','#c0d7ff',.67]
] as const;
const indices={dawn:0,noon:1,dusk:2,night:3};
let rainStart = 0;
let rainEnd = 0;
let dampAtEnd = 0;
let actualWetness = 0;
export function afterRain() {
  return actualWetness > .1;
}
try {
  const date=Number(sessionStorage.getItem('duck.lastRain'));
  if (date<=Date.now() && date>Date.now()-210000) {
    rainEnd=date;
    const saved=sessionStorage.getItem('duck.rainDepth');
    dampAtEnd=saved===null ? 1 : T.MathUtils.clamp(Number(saved)||0,0,1);
  }
} catch {}
export const climate = {
  wet:0, pools:0, dusk:0, night:0, phase:1, flash:0, sun:1,
  horizon:new T.Color(), sky:new T.Color(), zenith:new T.Color(), sunColor:new T.Color(),
  direction:new T.Vector3(22,34,20), kind:'clear' as WeatherKind
};
function phase(map:string,time:Hour,now:number) {
  if (map==='map7'||map==='map10') return 3;
  if(time!=='auto') return indices[time];
  if(map==='map4')return 2.05;
  return (now%1440000)/360000;
}
const from=new T.Color(), to=new T.Color(), direction=new T.Vector3();
export function updateClimate(map:string,real:WeatherKind,dt:number,init=false) {
  const now=Date.now(),prefs=usePrefs.getState(),v=useView.getState();
  const kind=effectiveWeather(real);
  const wet=real==='rain'||real==='storm';
  if(wet && !rainStart)rainStart=now;
  if(!wet && rainStart){
    rainEnd=now;
    dampAtEnd=Math.min(1,.42+(now-rainStart)/6500);
    rainStart=0;
    try {
      sessionStorage.setItem('duck.lastRain',String(now));
      sessionStorage.setItem('duck.rainDepth',String(dampAtEnd));
    } catch { /* Keep the real wetness in memory. */ }
  }
  const drying=Math.max(0,(now-rainEnd)/1000);
  const soak=wet?Math.min(1,.42+(now-rainStart)/6500):dampAtEnd*Math.exp(-drying/32);
  actualWetness=soak;
  const remaining=wet?soak:dampAtEnd*Math.exp(-drying/84);
  const preview=v.photo && v.weather!==null;
  climate.wet=preview?(kind==='clear'?.04:kind==='snow'?0:.95):soak;
  climate.pools=preview?climate.wet:remaining;
  const hour=phase(map,(v.photo?v.time:null)??prefs.time,now);
  const i=Math.floor(hour),j=(i+1)%4;
  const t=T.MathUtils.smoothstep(hour-i,0,1);
  const a=init?1:1-Math.exp(-2.1*dt);
  const overcast={clear:0,rain:.46,snow:.35,storm:.69}[kind];
  const overColor={clear:'#cdebfd',rain:'#9cafc0',snow:'#e1eef7',storm:'#56647e'}[kind];
  for(const [k,dest] of [climate.horizon,climate.sky,climate.zenith,climate.sunColor].entries()) {
    from.set(phases[i][k] as string).lerp(to.set(phases[j][k] as string),t);
    from.lerp(to.set(overColor),overcast);
    if(map==='map10' && k===0)from.set('#75508e');
    if(map==='map2' && prefs.seasonal && k===0)from.lerp(to.set('#ff95b8'),.43);
    dest.lerp(from,a);
  }
  climate.phase=hour;
  climate.kind=kind;
  climate.dusk=T.MathUtils.lerp(climate.dusk,Math.max(0,1-Math.abs(hour-2)),a);
  climate.night=T.MathUtils.lerp(climate.night,Math.max(0,1-Math.min(Math.abs(hour-3),hour+1)),a);
  const strength=T.MathUtils.lerp(phases[i][4],phases[j][4],t);
  climate.sun=T.MathUtils.lerp(climate.sun,strength*(1-.87*overcast),a);
  const angle=hour*Math.PI*.5;
  climate.direction.lerp(direction.set(30*Math.cos(angle)+9,15+21*Math.max(0,Math.sin(angle)),19),a);
  return climate;
}

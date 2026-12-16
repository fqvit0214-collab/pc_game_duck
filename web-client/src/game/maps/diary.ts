import { useSyncExternalStore } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { getAnyDuckDisplay } from '../../constants/catalogV2';

import { remember, earn } from './album';
import { editBook } from './passport';
import { consumeClue } from './guide';
import { afterRain } from '../three3d/world/climate';

export type TripStage = 'ready' | 'farm' | 'park' | 'picnic' | 'done';
export interface Postcard { day: string; duck: string; sheltered?: boolean; weather?:string; avatar?:string; companions?:string[]; map?:string }
interface Diary { stage: TripStage; cards: Postcard[] }

const diaries = new Map<string,Diary>();
const listeners = new Set<() => void>();
function subscribe(listener:()=>void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function keyFor(id:string) {
  return 'duckTown.pollen.v1.'+id;
}
function today() {
  const t=new Date();
  return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');
}

function read(id:string):Diary {
  const key=keyFor(id);
  const cached=diaries.get(key);
  if(cached) return cached;
  let book:Diary={stage:'ready',cards:[]};
  try {
    const saved=JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && ['ready','farm','park','picnic','done'].includes(saved.stage) && Array.isArray(saved.cards)) {
      book={stage:saved.stage,cards:saved.cards.filter((card:Postcard)=>card && typeof card.day==='string' && typeof card.duck==='string')};
    }
  } catch { /* A new diary is usable even if device storage is unavailable. */ }
  diaries.set(key,book);
  return book;
}

export function useDiary(){
  const id=useGameStore(s=>s.user.id);
  return useSyncExternalStore(subscribe,()=>read(id));
}

const steps:TripStage[]=['ready','farm','park','picnic','done'];
export function restoreTrip(id:string,day:string,step:number,items:import('./album').Moment[]){
  const old=read(id);
  const cards=[...old.cards];
  for(const item of items){
    if(item.id!=='picnic-'+item.day || item.map!=='map2'||cards.some(c=>c.day===item.day))continue;
    cards.push({day:item.day,duck:item.duck,avatar:item.avatar,companions:item.companions,
      weather:item.weather,map:item.map,sheltered:item.detail.includes('茶亭')});
  }
  cards.sort((a,b)=>b.day.localeCompare(a.day));
  let stage=old.stage;
  if(day===today() && steps[step]){
    const local=old.stage==='done' && old.cards[0]?.day!==day?0:steps.indexOf(old.stage);
    stage=steps[Math.max(local,step)];
  }
  if(cards[0]?.day===today())stage='done';
  if(cards.length===old.cards.length && stage===old.stage)return;
  const record={stage,cards,version:2};
  diaries.set(keyFor(id),record);
  try {localStorage.setItem(keyFor(id),JSON.stringify(record))}
  catch {window.dispatchEvent(new Event('duck-town:storage-full'))}
  listeners.forEach(notify=>notify());
}

export function tripStage():TripStage {
  const diary=read(useGameStore.getState().user.id);
  if(diary.stage==='done' && diary.cards[0]?.day!==today()) return 'ready';
  return diary.stage;
}

export function advanceTrip(expected: Exclude<TripStage,'done'>, sheltered=false) {
  const store=useGameStore.getState();
  const id=store.user.id;
  if(!id || expected!==tripStage())return false;
  const diary=read(id);
  const next = {ready:'farm',farm:'park',park:'picnic',picnic:'done'} as const;
  const day=today();
  let cards=diary.cards;
  if(expected==='picnic' && !cards.some(card=>card.day===day)){
    const weather=store.weather==='clear' && afterRain()?'雨后':({rain:'雨天',storm:'雷暴',snow:'雪天',clear:'晴天'})[store.weather];
    const card={day,sheltered,weather,map:'map2',avatar:store.user.avatar_id,companions:store.user.duck_ids,
      duck:getAnyDuckDisplay(store.user.duck_id).label};
    cards=[card,...cards];
    editBook(id,p=>{
      p.picnic=true;
      if (!store.offlineMode) p.picnicClaim=day;
    });
    earn('map2');
    remember('picnic-'+day,'沾了花粉的信',sheltered?'在茶亭檐下拆信':'在樱花树下拆信',{weather});
  }
  editBook(id,p=>{
    p.letterDay=day;
    p.letterStep=steps.indexOf(next[expected]);
    p.lastStop=expected==='ready'?'map3':expected==='picnic'?'map4':'map2';
  });
  consumeClue();
  const book={stage:next[expected],cards,version:2};
  const key=keyFor(id);
  try { localStorage.setItem(key,JSON.stringify(book)); }
  catch { store.showToast('本机存储不可用，旅行进度暂存在本次游戏中'); }
  diaries.set(key,book);
  listeners.forEach(listener=>listener());
  return expected!=='picnic' || cards!==diary.cards;
}

export const TRIP_HINTS:Record<TripStage,string>={
  ready:'找邮差接信',
  farm:'去农场找稻草人',
  park:'把便签交给花见奶奶',
  picnic:'到格纹垫上野餐',
  done:'明信片已收好',
};

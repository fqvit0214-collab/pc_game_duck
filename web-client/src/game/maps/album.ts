import { useSyncExternalStore } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { useView, effectiveWeather, usePrefs, endPhoto } from '../preferences';
import { getMapDef } from './mapConfigs';
import { getAnyDuckDisplay } from '../../constants/catalogV2';
import { dayKey, type Passport, shellName, symbols, recipes, fishNames } from './passport';
import { climate, afterRain } from '../three3d/world/climate';

export const gifts = [
  ['合照','喷泉广场合影','📷','在主镇喷泉前保存一张合影'],
  ['樱花','樱花野餐明信片','🌸','跟着邮差的信完成野餐'],
  ['花盆','向日葵花盆','🌻','到农场播种、浇水并收获'],
  ['贝壳','五色贝壳项链','🐚','在星光海岸完成串珠'],
  ['甜点','首单甜点餐盘','🍰','送出第一份甜点'],
  ['暖汤','雪人和红围巾','🧣','堆雪人并完成休憩'],
  ['萤灯','鱼影夜灯','🏮','让守萤人辨认鱼影'],
  ['枫叶','枫叶书签','🍁','将枫糖带到树屋'],
  ['云朵','彩色纪念票根','🎟️','坐完两种设施并盖章'],
  ['八音','极光八音盒','🎵','点亮八音并完成演奏']
];

export interface Moment {
  id:string; title:string; map:string; day:string; weather:string; avatar:string;
  waistId?:string; nearFountain?:boolean; companions:string[]; duck:string; detail:string; photo?:string; sequence?:string[]; time?:string;
}
export interface Album { version:2; items:Moment[]; frame:string; error?:string }
const cache=new Map<string,Album>();
const listeners=new Set<()=>void>();
const key=(user:string)=>'duckTown.album.2.'+user;
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
function valid(item:Moment){
  return item && typeof item.id==='string' && typeof item.title==='string' && typeof item.day==='string' &&
    typeof item.avatar==='string' && typeof item.map==='string' && /^(town|map[2-9]|map10)$/.test(item.map) &&
    (item.photo===undefined || typeof item.photo==='string') && Array.isArray(item.companions) && item.companions.every(v=>typeof v==='string') &&
    typeof item.detail==='string' && typeof item.duck==='string' && typeof item.weather==='string' &&
    (!item.sequence || Array.isArray(item.sequence) && item.sequence.every(v=>typeof v==='string'));
}
export function album(user:string):Album {
  const existing=cache.get(user);
  if(existing)return existing;
  let value:Album={version:2,items:[],frame:''};
  for(const suffix of ['','.backup']){
    try {
      const saved=JSON.parse(localStorage.getItem(key(user)+suffix)||'null');
      if(saved?.version===2 && Array.isArray(saved.items)){
        value={version:2,items:saved.items.filter(valid),frame:typeof saved.frame==='string'?saved.frame:''};
        break;
      }
    }catch{value.error='正在使用可恢复的相册索引'}
  }
  cache.set(user,value);
  return value;
}
export function useAlbum(user:string){return useSyncExternalStore(subscribe,()=>album(user))}
export function persistAlbum(user:string,a:Album,quiet=false){
  const next={...a,error:undefined as string|undefined};
  if([...pending.keys()].some(k=>k.startsWith(user+'/'))) next.error='照片暂存在本次游戏中。请释放空间并重试。';
  try {
    const json=JSON.stringify({...next,error:undefined});
    localStorage.setItem(key(user),json);
    localStorage.setItem(key(user)+'.backup',json);
  }catch{ next.error='本机空间不足，当前记录已暂存，清理空间后可重试。' }
  cache.set(user,next);
  listeners.forEach(fn=>fn());
  if(!quiet)window.dispatchEvent(new Event('duck-town:journal'));
}

const skies={rain:'雨天',storm:'雷暴',snow:'雪天',clear:'晴天'};
export function snapshot(id:string,title:string,detail=''):Moment {
  const {user,currentMap,weather,localPos,equippedWaist}=useGameStore.getState();
  const isCamera=id.startsWith('photo-');
  const sky=isCamera?effectiveWeather(weather):weather;
  const damp=isCamera?climate.wet>.1:afterRain();
  return {id,title,map:currentMap,day:dayKey(),
    nearFountain:isCamera && currentMap==='town' && Math.hypot(localPos.x-1200,localPos.y-812)<250,weather:sky==='clear'&&damp?'雨后':skies[sky],
    avatar:user.avatar_id,waistId:equippedWaist??undefined,companions:[...(user.duck_ids?.length?user.duck_ids:[user.duck_id])],
    duck:getAnyDuckDisplay(user.duck_id).label,detail,
    time:['清晨','正午','黄昏','夜晚'][Math.round(climate.phase)%4]};
}
export function remember(id:string,title:string,detail='',extra:Partial<Moment>={}){
  const user=useGameStore.getState().user.id;
  if(!user)return;
  const a=album(user);
  if(a.items.some(item=>item.id===id))return;
  const item={...snapshot(id,title,detail),...extra};
  persistAlbum(user,{...a,items:[item,...a.items]});
}
export function earn(map:string,book?:Passport){
  const number=map==='town'?1:Number(map.slice(3));
  const info=gifts[number-1];
  if(!info)return;
  let sequence:string[]|undefined;
  let detail=getMapDef(map).name.split('·')[0];
  if(book && number===4){ sequence=[...book.shells];detail=sequence.map(shellName).join(' · ') || '旧邮戳保留，拾贝顺序缺失' }
  if(book && number===10){ sequence=[...book.notes];detail=sequence.map(s=>symbols[Number(s.slice(4))]).join(' · ') || '旧邮戳保留，音序缺失' }
  if(book && number===9) detail+=' · '+(book.balloon?'气球色号 '+book.balloon:'木马与摩天轮');
  if(number===3)detail+=' · '+(book?.firstSeed||dayKey())+' 播种 · '+dayKey()+' 收获';
  if(number===5 && book?.orders)detail+=' · 首单 '+recipes[0];
  if(number===6)detail+=' · 红围巾雪人和暖汤';
  if(number===7 && book)detail+=' · '+(book.fish.map(id=>fishNames[Number(id.slice(4))]).join('、')||'渔具屋的鱼影');
  if(number===8 && book?.buckets.length)detail+=' · 糖桶 '+book.buckets.map(k=>Number(k.slice(3))+1).join('、');
  remember('gift-'+map,info[1],detail,{map,sequence,day:book?.stamps[map]||dayKey()});
}
export function mergeAlbum(user:string,remote:Moment[]){
  if(!Array.isArray(remote))return;
  const a=album(user);
  const known=new Set(a.items.map(m=>m.id));
  const additions:Moment[]=[];
  for(const item of remote.filter(valid)){
    if(known.has(item.id))continue;
    known.add(item.id);
    // IndexedDB references are private to the device and the active player.
    additions.push({...item,photo:undefined});
  }
  if(additions.length)persistAlbum(user,{...a,items:[...a.items,...additions]},true);
}

type ImageRecord={full:Blob;thumb:Blob};
const pending=new Map<string,ImageRecord>();
function transact(id:string,record?:ImageRecord):Promise<ImageRecord|undefined>{
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('DuckTownTravelImages',1);
    open.onblocked=()=>reject(new Error('照片库被其他窗口占用'));
    open.onupgradeneeded=()=>open.result.createObjectStore('prints');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      try{
        const tx=db.transaction('prints',record?'readwrite':'readonly');
        const table=tx.objectStore('prints');
        const task=record?table.put(record,id):table.get(id);
        tx.oncomplete=()=>{db.close();resolve(record??task.result)};
        tx.onabort=()=>{db.close();reject(tx.error)};
      }catch(error){db.close();reject(error)}
    };
  });
}
export async function getImage(id:string,full=false){
  const record=pending.get(id)??await transact(id).catch(()=>undefined);
  return full?(record?.full??record?.thumb):(record?.thumb??record?.full);
}
export async function retryImages(user:string){
  for(const [id,pair] of pending){
    if(!id.startsWith(user+'/'))continue;
    try {await transact(id,pair);pending.delete(id)}catch{return false}
  }
  persistAlbum(user,album(user));
  return !album(user).error;
}
export function choosePrint(user:string,memoryId:string,photo?:string){
  const a=album(user);
  if(photo && !a.items.some(m=>m.id.startsWith('photo-') && m.photo===photo && photo.startsWith(user+'/')))return;
  const items=a.items.map(m=>m.id===memoryId?{...m,photo}:m);
  persistAlbum(user,{...a,items},true);
}

export async function savePrint(user:string,item:Moment,blob:Blob,postcard=false) {
  const id=user+'/'+item.id;
  let thumb=blob;
  try{
    const source=await createImageBitmap(blob);
    const c=document.createElement('canvas');
    c.width=400;c.height=Math.round(400*source.height/source.width);
    c.getContext('2d')?.drawImage(source,0,0,c.width,c.height);
    source.close();
    thumb=await new Promise<Blob>(resolve=>c.toBlob(b=>resolve(b??blob),'image/jpeg',.83));
  }catch{ /* Preserve the full print if thumbnail decoding fails. */ }
  const pair={full:blob,thumb};
  let saved=true;
  try{await transact(id,pair)}catch{pending.set(id,pair);saved=false}
  const a=album(user);
  const card='picnic-'+item.day;
  // Bind just the first print. Further shots are selectable without overwriting a choice.
  const items=[{...item,photo:id},...a.items.map(m=>{
    if(m.id==='gift-map6' && item.map==='map6' && !m.photo)return {...m,photo:id};
    const linked=m.id===card || (m.id==='gift-map2' && m.day===item.day);
    return postcard && linked && !m.photo ? {...m,photo:id} : m;
  })];
  if(item.map==='town' && item.nearFountain && !items.some(m=>m.id==='gift-town')){
    items.push({...item,id:'gift-town',title:gifts[0][1],photo:id});
  }
  if(item.map==='map2'&&usePrefs.getState().seasonal&&!items.some(m=>m.id==='spring-card')){
    items.push({...item,id:'spring-card',title:'春日限定 · 落樱',photo:id});
  }
  persistAlbum(user,{...a,items});
  if(useGameStore.getState().user.id!==user){
    useView.setState({saving:false});
    return;
  }
  if(useView.getState().photo)endPhoto();
  useView.setState({saving:false});
  useGameStore.getState().showToast(saved&&!album(user).error?'合影已收入回忆录，回家可以装框':'请在回忆录中重试保存相片');
}

import { create } from 'zustand';
import { useSyncExternalStore } from 'react';
import { usePrefs } from '../preferences';
import { regions } from './regions';

export const useVisit=create<{kind:string;until:number;target:string}>(()=>({kind:'',until:0,target:''}));

export const recipes=['蜂蜜卷','莓果塔','奶油圈'];
export const fishNames=['月光鲫','灯笼鱼','芦花鲈'];
export const shells = regions.map4.stops.filter(stop => stop.id.startsWith('shell'));
export function shellName(id: string): string {
  return shells.find(shell => shell.id === id)?.title ?? '贝壳';
}
export const symbols=['圆','月','星','菱','花','雪','叶','心'];
export const stampIds=Object.keys(regions);

export interface Passport {
  version:number;
  permanent:number;
  migrated:boolean;
  picnic:boolean;
  picnicClaim:string;
  letterDay:string;
  letterStep:number;
  fields:Record<string,{stage:1|2;day:string;event:string}>;
  harvestQueue:string[];
  firstSeed:string;
  restClaim:string;
  lastStop:string;
  revision:number;
  level:number;
  stamps:Record<string,string>;
  basket:boolean;
  shells:string[];
  wave:boolean;
  sand:number;
  orders:number;
  baking:'idle'|'order'|'mixed'|'oven'|'ready';
  bakedAt:number;
  snow:number;
  rested:boolean;
  warmthDay:string;
  lamps:string[];
  fish:string[];
  silhouette:boolean;
  identified:boolean;
  trail:boolean;
  buckets:string[];
  filling:Record<string,number>;
  syrupAt:number;
  sugar:boolean;
  ticket:boolean;
  rides:string[];
  balloon:number;
  stars:boolean;
  notes:string[];
  pending:string[];
}

const cache=new Map<string,Passport>();
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void) {
  listeners.add(fn);
  return ()=>{listeners.delete(fn);};
}

export function dayKey() {
  const t=new Date();
  return [t.getFullYear(),String(t.getMonth()+1).padStart(2,'0'),String(t.getDate()).padStart(2,'0')].join('-');
}
function storageKey(id:string) {return 'duckTown.journey.1.'+id;}

export function readBook(id:string) {
  let p=cache.get(id);
  if (p) return p;
  p={letterDay:'',letterStep:0,fields:{},harvestQueue:[],firstSeed:'',restClaim:'',lastStop:'',
    version:2,permanent:1,migrated:false,picnic:false,picnicClaim:'',revision:0,level:1,stamps:{},basket:false,shells:[],wave:false,sand:0,orders:0,baking:'idle',bakedAt:0,
    snow:0,rested:false,warmthDay:'',lamps:[],fish:[],silhouette:false,identified:false,trail:false,
    buckets:[],filling:{},syrupAt:0,sugar:false,ticket:false,rides:[],balloon:0,stars:false,notes:[],pending:[]};
  try {
    const load=(k:string)=>{
      try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}
    };
    const legacy=load(storageKey(id));
    const previous=load('duckTown.journey.2.'+id);
    const backup=load('duckTown.before.2.'+id);
    const isRecord=(v:unknown)=>v!==null && typeof v==='object' && !Array.isArray(v);
    const raw=isRecord(legacy)?legacy:isRecord(previous)?previous:backup?.raw;
    const diary=load('duckTown.pollen.v1.'+id);
    if(raw && !raw.version && !backup){
      try {
        localStorage.setItem('duckTown.before.2.'+id,JSON.stringify({raw,diary}));
      } catch {
        window.dispatchEvent(new Event('duck-town:storage-full'));
      }
    }
    if(raw && typeof raw==='object') {
      for (const [field,init] of Object.entries(p)) {
        const v=raw[field];
        if(Array.isArray(init)) {
          if(Array.isArray(v))Object.assign(p,{[field]:v.filter(s=>typeof s==='string')});
        } else if(v!==null && !Array.isArray(v) && typeof v===typeof init)Object.assign(p,{[field]:v});
      }
    }
    p.version=2;
    p.picnic ||= previous?.picnic===true;
    p.picnic ||= Array.isArray(diary?.cards)&&diary.cards.some((c:any)=>typeof c?.day==='string' && typeof c?.duck==='string');
    p.permanent=Math.max(p.permanent,Number.isFinite(previous?.permanent)?previous.permanent:1);
    p.level=Math.max(1,p.level,p.permanent,Number.isFinite(previous?.level)?previous.level:1);
    // An older client can save a shorter list after rollback. Keep the original prefix.
    for(const key of ['shells','notes','rides','buckets','lamps','fish','pending'] as const){
      const older=previous?.[key];
      if(Array.isArray(older))p[key]=[...new Set([...older.filter(v=>typeof v==='string'),...p[key]])];
    }
    for(const key of ['basket','wave','rested','silhouette','identified','trail','sugar','ticket','stars'] as const){
      p[key] ||= previous?.[key]===true;
    }
    p.orders=Math.max(p.orders,Number.isSafeInteger(previous?.orders)?previous.orders:0);
    if(raw?.version!==2 && typeof previous?.picnicClaim==='string')p.picnicClaim=previous.picnicClaim;
    const unique=(ids:string[],rule:RegExp,max:number)=>[...new Set(ids.filter(id=>rule.test(id)))].slice(0,max);
    p.shells=unique(p.shells,/^shell[0-7]$/,5);
    p.notes=unique(p.notes,/^tone[0-7]$/,8);
    p.rides=unique(p.rides,/^(horse|wheel)$/,2);
    p.buckets=unique(p.buckets,/^tap[0-3]$/,2);
    p.fields=Object.fromEntries(Object.entries(p.fields).filter(([k,v])=>
      /^m3_plot[1-6]$/.test(k) && v && [1,2].includes(v.stage) && typeof v.day==='string' && typeof v.event==='string'));
    p.harvestQueue=unique(p.harvestQueue,/^[a-f0-9-]{36}$/,256);
    if(!['idle','order','mixed','oven','ready'].includes(p.baking))p.baking='idle';
    if(p.baking==='oven' && (!p.bakedAt||p.bakedAt>Date.now()+30000))p.bakedAt=Date.now()+30000;
    p.snow=Math.min(3,Math.max(0,Math.trunc(p.snow)));
    p.lamps=unique(p.lamps,/^lamp[0-5]$/,6);
    p.fish=unique(p.fish,/^fish[0-2]$/,3);
    p.pending=p.pending.filter(k=>stampIds.includes(k));
    p.filling=Object.fromEntries(Object.entries(p.filling).filter(([k,v])=>
      /^tap[0-3]$/.test(k) && !p.buckets.includes(k) && Number.isSafeInteger(v) && v>0));
    p.stamps=Object.fromEntries(Object.entries({...p.stamps,...previous?.stamps} as Record<string,string>).filter(([key,date])=>
      stampIds.includes(key)&&typeof date==='string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)));
  } catch { /* use a fresh journal for an unreadable entry */ }
  cache.set(id,p);
  return p;
}
export function useBook(id:string) {
  return useSyncExternalStore(subscribe,()=>readBook(id));
}
export function editBook(id:string,fn:(p:Passport)=>void,remote=false) {
  const p=structuredClone(readBook(id));
  fn(p);
  p.version=2;
  if(!remote)p.revision=Math.max(Date.now(),p.revision+1);
  p.permanent=Math.max(p.permanent,access(p,0,0));
  p.level=Math.max(p.level,p.permanent);
  cache.set(id,p);
  if(id){
    try {
      const json=JSON.stringify(p);
      const original=localStorage.getItem(storageKey(id));
      if(original && !localStorage.getItem('duckTown.before.2.'+id)){
        let hasVersion=false;
        try { hasVersion=JSON.parse(original)?.version===2; } catch { /* Keep a raw backup. */ }
        if(!hasVersion)localStorage.setItem('duckTown.before.2.'+id,JSON.stringify({original}));
      }
      localStorage.setItem('duckTown.journey.2.'+id,json);
      localStorage.setItem(storageKey(id),json);
    } catch {window.dispatchEvent(new Event('duck-town:storage-full'))}
  }
  listeners.forEach(f=>f());
  if(!remote)window.dispatchEvent(new Event('duck-town:journal'));
  return p;
}

export function access(p:Passport,coins:number,mood:number,story=usePrefs.getState().story) {
  const existing=Math.max(1,p.permanent,p.level);
  const legacy=Math.max(1,Math.floor((coins+mood*2)/120));
  if(!story)return Math.max(legacy,existing);
  const highest=Object.keys(p.stamps).reduce((prev,id)=>Math.max(prev,Number(id.slice(3))+1),0);
  return Math.max(existing,!p.migrated?legacy:1,p.picnic?4:3,Math.min(10,highest));
}
export function rememberLevel(id:string,level:number) {
  if(!id)return;
  const p=readBook(id);
  if(!p.migrated || level>p.level || level>p.permanent)editBook(id,d=>{
    d.level=Math.max(d.level,level);d.migrated=true;
  },!p.migrated);
}

export function stamp(p:Passport,map:string) {
  if(p.stamps[map])return;
  p.stamps[map]=dayKey();
  p.pending.push(map);
}

export type Recommendation={id:string;label:string;progress:string};
type Position = { x:number; y:number };

// Keep catalog order for equal distances and for callers without a player position.
function nearestShell(collected:string[],position?:Position) {
  let best:typeof shells[number] | undefined;
  let shortest=Infinity;
  for(const shell of shells){
    if(collected.includes(shell.id))continue;
    if(!position)return shell;
    const distance=(shell.x-position.x)**2+(shell.y-position.y)**2;
    if(distance<shortest){
      best=shell;
      shortest=distance;
    }
  }
  return best;
}

export function suggest(map:string,p:Passport,storm:boolean,now:number,active?:string|null,remaining=0,position?:Position):Recommendation {
  const goal=(id:string,label:string,progress:string)=>({id,label,progress});
  const next=(prefix:string,n:number,done:string[])=>{
    for(let i=0;i<n;i++)if(!done.includes(prefix+i))return prefix+i;
    return prefix+'0';
  };
  const countdown=(until:number)=>Math.max(0,Math.ceil((until-now)/1000))+' 秒';
  const wait=(label:string)=>goal('',label,'还有 '+Math.ceil(Math.max(0,remaining)/1000)+' 秒');
  const done=()=>goal('postcard','拍一张合影',regions[map].stamp+'邮戳已收好');
  if(p.stamps[map] && !active && map!=='map5' && map!=='map6')return done();
  if(active==='wave')return wait('鸭鸭追浪中');
  if(active==='rest')return wait('陪鸭鸭休息');
  if(active==='horse'||active==='wheel')return wait(active==='horse'?'木马旋转中':'摩天轮观景中');
  if(active==='fishing')return remaining>0?wait('等待第二道水纹'):goal('reel','现在收竿！','双环亮起了');
  if(active==='concert')return wait('聆听八音合奏');
  switch(map){
    case 'map4':
      if(p.stamps[map])return done();
      if(!p.basket)return goal('basket','领拾贝篮','跟着救生员去海边');
      if(p.shells.length<5){
        const progress='不同花纹 '+p.shells.length+' / 5';
        if(storm)return goal('shelter','翻漂流篮',progress);
        const spot=nearestShell(p.shells,position);
        if(spot)return goal(spot.id,'跟鸭鸭找'+spot.title,progress);
        return goal('basket','查看拾贝篮',progress);
      }
      if(!p.wave&&!storm)return goal('surf','浅滩追浪','贝壳已齐，去海边玩水');
      if(!p.stamps[map])return goal('craft','串贝壳项链','五种花纹收齐了');
      break;
    case 'map5': {
      const food=recipes[p.orders%3];
      if(p.baking==='idle')return p.stamps[map]?done():goal('order','向绵绵接单','今日甜点 · '+food);
      if(p.baking==='order')return goal('honey','领取蜂蜜','订单 · '+food);
      if(p.baking==='mixed')return goal('oven','烤制'+food,'材料已备齐');
      if(p.baking==='oven')return now>=p.bakedAt?goal('oven','取出'+food,'烤好啦！'):goal('bounce0','去蹦床等候','烘烤中 · '+countdown(p.bakedAt));
      return goal('deliver','交付'+food,'去甜甜圈喷泉');
    }
    case 'map6':
      if(p.snow<3)return goal('snow',['滚一个雪球','装上胡萝卜','系上红围巾'][p.snow],'堆雪人 '+p.snow+' / 3');
      if(!p.rested||p.warmthDay!==dayKey())return goal(storm?'fire':'bath1',storm?'进小屋烤火':'陪鸭鸭泡汤','停留 10 秒');
      if(!p.stamps[map])return goal('inn','到汤屋盖章','暖呼呼的旅程');
      break;
    case 'map7':
      if(p.stamps[map])return done();
      if(!p.fish.length && !p.silhouette){
        if(storm)return goal('gear','去渔具屋认鱼影','雷暴暂停垂钓');
        if(p.lamps.length<2)return goal(next('lamp',6,p.lamps),'点亮桥灯','亮灯 '+p.lamps.length+' / 2');
        return goal('fish1','到钓台抛竿','留意第二道水纹');
      }
      if(!p.identified)return goal('keeper','请守萤人辨认','带着你的发现');
      return goal('watch','到观萤塔盖章','鱼种已辨认');
    case 'map8':{
      if(!p.trail)return goal('trail','读松鼠路标','沿着树根找糖桶');
      const full=Object.keys(p.filling).find(id=>p.filling[id]<=now);
      if(full && p.buckets.length<2)return goal(full,'收取糖汁','糖桶装满了');
      if(p.buckets.length<2){
        const busy=Object.keys(p.filling);
        if(p.buckets.length+busy.length>=2)return goal('leaf','钻进落叶堆','接汁中 · '+countdown(Math.min(...Object.values(p.filling))));
        return goal(next('tap',4,[...p.buckets,...busy]),'挂好糖桶','已收 '+p.buckets.length+' / 2 桶');
      }
      if(!p.syrupAt)return goal('boil','去糖坊熬糖','两份糖汁已备好');
      if(now<p.syrupAt)return goal('leaf','找落叶里的鸭鸭','熬糖中 · '+countdown(p.syrupAt));
      if(!p.sugar)return goal('boil','领取枫糖块','熬好啦！');
      if(!p.stamps[map])return goal('tree','树屋分糖','和鸭队一起品尝');
      break;
    }
    case 'map9':
      if(!p.ticket)return goal('host','领取票根','云顶嘉年华');
      if(p.rides.length<2){
        if(storm)return goal('balloon','气球摊选色','雷暴暂停发车，桥面可通行');
        return goal(p.rides.includes('horse')?'wheel':'horse',p.rides.includes('horse')?'乘摩天轮':'坐旋转木马','乘坐印记 '+p.rides.length+' / 2');
      }
      if(!p.stamps[map])return goal('tickets','到奖券亭盖章','两枚乘坐印记已齐');
      break;
    case 'map10':
      if(!p.stars)return goal('stars','学习水晶音','沿彩虹桥走向湖畔');
      if(p.notes.length<8) {
        const order=[2,1,0,3,4,5,6,7].map(n=>'tone'+n);
        const id=order.find(n=>!p.notes.includes(n))!;
        return goal(id,'敲响「'+symbols[Number(id.slice(4))]+'」水晶','湖畔八音 '+p.notes.length+' / 8');
      }
      if(!p.stamps[map])return goal(storm?'dome':'lantern',storm?'穹顶合奏':'湖心放灯','八枚水晶全部亮起');
      break;
  }
  return done();
}

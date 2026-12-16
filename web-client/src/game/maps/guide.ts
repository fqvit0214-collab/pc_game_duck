import { getMapDef } from './mapConfigs';
import { tripStage, TRIP_HINTS, type TripStage } from './diary';
import { create } from 'zustand';
import { useGameStore } from '../../store/useGameStore';
import { useView } from '../preferences';
import { regions } from './regions';
import { readBook,suggest,useVisit } from './passport';
import { gameEventBus } from '../eventBus';

export interface Clue { map:string; id:string; x:number; y:number; label:string; npc?:boolean }
export function clue():Clue|undefined {
  const state=useGameStore.getState();
  const wet=state.weather==='rain'||state.weather==='storm';
  const map=state.currentMap;
  if(regions[map]){
    const p=readBook(state.user.id);
    const active=useVisit.getState();
    const now=Date.now();
    const next=suggest(map,p,state.weather==='storm',now,active.kind,active.until-now,state.localPos);
    if(!next.id || next.id==='postcard' || next.id==='reel')return;
    const spot=regions[map].stops.find(k=>k.id===next.id);
    return spot?{...spot,map,label:spot.title}:undefined;
  }
  return letterClue(tripStage(),wet,useHeldClue.getState());
}

export function letterClue(stage:TripStage,wet:boolean,held:string):Clue|undefined {
  const label=TRIP_HINTS[stage];
  switch(stage){
    case 'ready':return {map:'town',id:'npc_postman',x:1260,y:960,npc:true,label};
    case 'farm':
      if(held==='basket' || (wet && held!=='npc_m3_scare')){
        return {map:'map3',id:'basket',x:1308,y:882,label:'找农场桥东的干草篮'};
      }
      return {map:'map3',id:'npc_m3_scare',x:1500,y:900,npc:true,label};
    case 'park':return {map:'map2',id:'npc_m2_granny',x:1150,y:860,npc:true,label};
    case 'picnic':
      if(held==='tea-rain' || (wet && held!=='blanket')){
        return {map:'map2',id:'tea-rain',x:1265,y:536,label:'到茶亭檐下野餐'};
      }
      return {map:'map2',id:'m2_mat4',x:980,y:1160,label};
    case 'done':return;
  }
}

export function localActivity(kind:'crown'|'plot'){
  if(kind==='crown'){
    leadTo({map:'town',id:'portrait',x:1200,y:866,label:'喷泉合影'});
    return;
  }
  const field=readBook(useGameStore.getState().user.id).fields;
  const plot=Object.keys(field)[0]??'m3_plot5';
  const prop=getMapDef('map3').props.find(p=>p.id===plot);
  if(prop)leadTo({map:'map3',x:prop.x,y:prop.y,id:prop.id,label:'照料向日葵'});
}

function leadTo(point:Clue) {
  const state=useGameStore.getState();
  const view=useView.getState();
  if(point.map!==state.currentMap || state.activeModal || state.sceneMode!=='town' || view.photo || view.album)return;
  useView.setState({target:point.id});
  window.dispatchEvent(new CustomEvent('duck-town:lead',{detail:point}));
}

let travelling=false;
export async function requestGuide(){
  if(travelling)return;
  const st=useGameStore.getState();
  const point=clue();
  if(!point){
    if(regions[st.currentMap]){
      const visit=useVisit.getState();
      const now=Date.now();
      const next=suggest(st.currentMap,readBook(st.user.id),st.weather==='storm',now,visit.kind,visit.until-now,st.localPos);
      if(next.id==='reel'||next.id==='postcard')gameEventBus.emit('game:station',{id:next.id});
      else st.showToast(next.label+' · '+next.progress);
    } else {
      const book=readBook(st.user.id);
      if(book.permanent>=4 && !book.stamps.map4)await st.setCurrentMap('map4');
      else st.showToast('今天的明信片已收好，可以回家装框了');
    }
    return;
  }
  if(point.map===st.currentMap){
    leadTo(point);
    return;
  }
  // Register before the room switch. A synchronous render can beat the promise.
  travelling=true;
  const release=gameEventBus.on('ui:sceneReady',({ready})=>{
    if(!ready)return;
    release();
    travelling=false;
    const target=clue();
    if(target?.map===point.map)leadTo(target);
  });
  try {
    await st.setCurrentMap(point.map);
  } finally {
    if(useGameStore.getState().currentMap!==point.map){
      release();
      travelling=false;
    }
  }
}

// A nearby target remains valid across one weather transition, until the player leaves it.
export const useHeldClue=create<string>(()=>'');
let priorWet=false;
let priorMap='';
let nearDry='';
let nearWet='';
export function keepClue(map:string,x:number,y:number,wet:boolean){
  const nearby=(u:number,v:number)=>Math.hypot(x-u,y-v)<150;
  const dry=map==='map3'&&nearby(1500,900)?'npc_m3_scare':map==='map2'&&nearby(917,1100)?'blanket':'';
  const rainy=map==='map3'&&nearby(1308,882)?'basket':map==='map2'&&nearby(1265,536)?'tea-rain':'';
  let held=useHeldClue.getState();
  if(priorMap!==map) held='';
  else if(priorWet!==wet)held=priorWet?nearWet:nearDry;
  if(held!==dry && held!==rainy)held='';
  priorWet=wet;priorMap=map;nearDry=dry;nearWet=rainy;
  if(held!==useHeldClue.getState())useHeldClue.setState(held,true);
}
export function retained(name:string){return useHeldClue.getState()===name}
export function consumeClue(){useHeldClue.setState('',true)}

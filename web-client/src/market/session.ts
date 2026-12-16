import { finishAction, recordSample } from './observations';
import {create} from 'zustand';
import {useGameStore} from '../store/useGameStore';
import {FURNITURE_V2_MAP} from '../constants/catalogV2';
import {playSound,playTone} from '../utils/audio';
import {columns,rows,products,roomError,edible,crispy,hotDrink,type Product,type Spot} from '../../../game-server/src/market';
export * from '../../../game-server/src/market';

export type Performance = {
  item:Product;target:'player'|'duck';frame:number;
  phase:'ready'|'waiting'|'playing';start:number;scene:string;map:string;
  atCounter?:boolean;lamp?:string;waitingSince?:number;
};
export type Preview={item:Product;spot:Spot;revision:number};
export const useStage=create<{
  action:Performance|null;preview:Preview|null;shake:{id:string;at:number}|null;
  selected:string; quick:string;
}>(()=>({action:null,preview:null,shake:null,selected:'',quick:''}));
export const smooth=(f:number,a:number,b:number)=>{
  const x=Math.min(1,Math.max(0,(f-a)/(b-a)));
  return x*x*(3-2*x);
};
export const wave=(f:number,a:number,b:number,c:number)=>smooth(f,a,b)*(1-smooth(f,b,c));
export function shiver(item:Product,frame:number){
  return item.kind==='drink'&&!hotDrink(item) ? Math.sin(frame*1.9)*wave(frame,51,59,68) : 0;
}
export function pose(frame:number){
  const lift=wave(frame,0,20,36)+wave(frame,36,45,57);
  const hold=smooth(frame,0,14)*(1-smooth(frame,46,58));
  const swallow=wave(frame,52,59,70);
  return {lift,hold,swallow,open:wave(frame,15,22,24)+wave(frame,39,44,46),
    reach:hold*.57+lift*.43,
    nod:lift*.13+Math.sin(frame*1.2)*wave(frame,24,30,38)*.065-swallow*.24};
}
export function stopAction(){
  const current=useStage.getState().action;
  if(current?.phase==='ready')recordSample('cancel',current.item);
  useStage.setState({action:null});
}
function effect(freq:number){
  if(useGameStore.getState().soundEnabled)playTone(freq,.095,'triangle',.075,freq*.44);
}
export function startAction(item:Product,target:'player'|'duck',atCounter=false){
  const s=useGameStore.getState();
  if(s.marketBusy||s.marketPending||useStage.getState().action||!s.market.counts[item.id])return;
  useStage.setState({preview:null,selected:''});
  s.setActiveModal(null);
  const action:Performance={item,target,atCounter,frame:0,phase:'ready',start:performance.now(),scene:s.sceneMode,map:s.currentMap};
  useStage.setState({action,quick:edible(item)?item.id:useStage.getState().quick});
  effect(370);
}
async function commitUse(action:Performance){
  action.phase='waiting';
  action.waitingSince=performance.now();
  const ok=await useGameStore.getState().marketAction({type:'use',target:action.target,item:action.item.id});
  if(useStage.getState().action!==action)return;
  if(!ok){stopAction();return;}
  action.start=performance.now()-action.frame*1000/30;
  action.phase='playing';
}
export function tick(now:number,moved=false){
  const action=useStage.getState().action;
  if(!action)return null;
  const s=useGameStore.getState();
  if(moved||s.activeModal||s.sceneMode!==action.scene||s.currentMap!==action.map){
    stopAction();return null;
  }
  if(action.phase==='waiting'){
    if(action.waitingSince!==undefined&&now-action.waitingSince>1500){
      action.waitingSince=undefined;
      s.showToast?.('正在确认，离开后也会核对本次使用');
    }
    return action;
  }
  const previous=action.frame;
  const contact=edible(action.item)?22:4;
  action.frame=Math.max(previous,(now-action.start)*.03);
  if(action.phase==='ready'&&action.frame>=contact){
    action.frame=contact;
    void commitUse(action);
    return action;
  }
  const f=action.frame;
  if(previous<24&&f>=24)effect(action.item.kind==='drink'?420:crispy(action.item)?1450:840);
  if(previous<46&&f>=46)effect(action.item.kind==='drink'?310:crispy(action.item)?930:540);
  if(previous<55&&f>=55&&action.target==='duck')playSound('feed_happy');
  if(f>=72){
    finishAction(action,s.market.worn.hat);
    stopAction();return null;
  }
  return action;
}

function nearest(values:number[],value:number){
  return values.reduce((best,x)=>Math.abs(x-value)<Math.abs(best-value)?x:best);
}
export function blocked(item:string,spot:Spot){
  const s=useGameStore.getState();
  const error=roomError(s.market.room,item,spot);
  if(error)return error;
  for(const p of s.home.placements){
    const meta=FURNITURE_V2_MAP[p.id];
    if(!meta||p.id.includes('rug'))continue;
    if(Math.abs(p.x-spot.x)<meta.w*p.scale*.42+15&&Math.abs(p.y-spot.y)<meta.h*p.scale*.36+13)return '这里已有家具';
  }
  return '';
}
export function beginPlace(item:Product){
  const s=useGameStore.getState();
  recordSample('tryPlace',item);
  s.setActiveModal(null);
  s.setSceneMode('home');
  if(useGameStore.getState().decorateMode)s.toggleDecorateMode();
  const spots=rows.flatMap(y=>columns.map(x=>({x,y,turn:0})));
  spots.sort((a,b)=>Math.hypot(a.x-460,a.y-600)-Math.hypot(b.x-460,b.y-600));
  const spot=s.market.room[item.id]??spots.find(p=>!blocked(item.id,p))??spots[0];
  useStage.setState({preview:{item,spot,revision:s.market.rev},selected:''});
}
export function aim(x:number,y:number){
  const preview=useStage.getState().preview;
  if(!preview)return;
  const spot={x:nearest(columns,x),y:nearest(rows,y),turn:preview.spot.turn};
  useStage.setState({preview:{...preview,spot}});
}
export async function confirmPlace(){
  const {preview}=useStage.getState();
  if(!preview)return;
  const {item,spot,revision}=preview;
  const state=useGameStore.getState();
  if(blocked(item.id,spot))return;
  if(await state.marketAction({type:'place',item:item.id,spot},revision)){
    useStage.setState({selected:item.id,preview:null,shake:{id:item.id,at:performance.now()}});
    effect(520);
    window.dispatchEvent(new CustomEvent('town-place',{detail:spot}));
  }else if(useGameStore.getState().market.rev!==revision){
    useStage.setState({preview:null});
  }
}
export function touchHome(x:number,y:number){
  const stage=useStage.getState();
  const s=useGameStore.getState();
  if(stage.preview){aim(x,y);return true;}
  const hit=Object.entries(s.market.room).find(([,p])=>Math.abs(p.x-x)<33&&y>=p.y-57&&y<=p.y+14);
  if(!hit){if(stage.selected)useStage.setState({selected:''});return false;}
  const id=hit[0];
  useStage.setState({selected:id,shake:{id,at:performance.now()}});
  if(products.get(id)?.kind==='lamp')void s.marketAction({type:'power',item:id,on:!s.market.lit[id]});
  effect(780);
  return true;
}
export const dropZones={player:{x:0,y:0},duck:{x:0,y:0}};

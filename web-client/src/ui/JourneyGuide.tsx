import { useState, useEffect } from 'react';
import { useGameStore } from '../store/useGameStore';
import { gameEventBus } from '../game/eventBus';
import { useBook, suggest, useVisit, fishNames, symbols, shellName } from '../game/maps/passport';
import { ShellString } from './ShellString';
import { getMapDef } from '../game/maps/mapConfigs';
import { regions } from '../game/maps/regions';

export function JourneyGuide({map}:{map:string}) {
  const player=useGameStore(s=>s.user);
  const p=useBook(player.id);
  const storm=useGameStore(s=>s.weather==='storm');
  const collecting=map==='map4' && p.basket && p.shells.length<5 && !storm && !p.stamps.map4;
  const position=useGameStore(s=>collecting?s.localPos:undefined);
  const activity=useVisit();
  const [expanded,setExpanded]=useState(false);
  const [now,setTime]=useState(Date.now);
  useEffect(()=>{
    const id=window.setInterval(()=>setTime(Date.now()),180);
    return ()=>window.clearInterval(id);
  },[]);
  const region=regions[map];
  const action=suggest(map,p,storm,now,activity.kind,activity.until-now,position);
  const go=(id:string)=>{
    setExpanded(false);
    gameEventBus.emit('game:station',{id});
  };
  const track=map==='map10'?p.notes.map(n=>symbols[Number(n.slice(4))]).join(' · '):
    map==='map7'?p.fish.map(n=>fishNames[Number(n.slice(4))]).join(' · '):
    map==='map4'?p.shells.map(shellName).join(' · '):'';
  const stamp=p.stamps[map];
  return <section data-testid="journey" className="pointer-events-auto rounded-2xl border border-white bg-white/95 p-3 shadow-lg text-xs text-amber-950 w-[216px]">
    <button className="flex w-full items-center justify-between font-bold" type="button" onClick={()=>setExpanded(!expanded)} data-testid="show-stations">
      <span style={{color:region.color}}>{stamp?'✓ ':''}{region.stamp}邮戳</span>
      <span>{expanded?'收起 －':'游玩地点 ＋'}</span>
    </button>
    <p className="mt-2" data-testid="journey-progress">{action.progress}</p>
    {map==='map4' && !!p.shells.length && <ShellString values={p.shells}/>}
    {track && <p className="text-[10px] text-stone-600 mt-1">{track}</p>}
    <button style={{backgroundColor:region.color}} disabled={!action.id} type="button" data-testid="journey-next" data-goal={action.id}
      className="block w-full mt-2 py-2 rounded-xl text-white text-xs font-bold disabled:opacity-70"
      onClick={()=>go(action.id)}>{action.label}{action.id && action.id!=='reel'?'  ›':''}</button>
    {stamp && map!=='map10' && region.nextId && p.permanent>=Number(region.nextId.slice(3)) &&
      <button className="next-island" type="button" data-testid="next-island"
        onClick={()=>void useGameStore.getState().setCurrentMap(region.nextId)}>
        前往{getMapDef(region.nextId).name.split('·')[0]} ›
      </button>}
    {expanded && <div className="grid grid-cols-2 mt-2 gap-1 overflow-y-auto max-h-[27vh]">
      {region.stops.map(s=><button key={s.id} type="button" data-testid={'visit-'+s.id} onClick={()=>go(s.id)}
        className="text-[11px] p-1.5 bg-orange-50 hover:bg-amber-100 rounded-lg">{s.title}</button>)}
    </div>}
  </section>;
}

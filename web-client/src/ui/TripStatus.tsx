import { useState } from 'react';
import { useBook } from '../game/maps/passport';
import { useView } from '../game/preferences';
import { letterClue, requestGuide, useHeldClue } from '../game/maps/guide';
import { useAlbum } from '../game/maps/album';
import { TRIP_HINTS, useDiary, tripStage } from '../game/maps/diary';
import { useGameStore } from '../store/useGameStore';

export function TripStatus() {
  const diary=useDiary();
  const weather=useGameStore(s=>s.weather);
  const [open,setOpen]=useState(false);
  const [index,setIndex]=useState(0);
  const user=useGameStore(s=>s.user.id);
  const collection=useAlbum(user);
  const passport=useBook(user);
  const stage=tripStage();
  const card=diary.cards[index] ?? diary.cards[0];
  const rain=weather==='rain'||weather==='storm';
  const held=useHeldClue();
  const hint=letterClue(stage,rain,held)?.label??TRIP_HINTS.done;
  function openCard(){
    if(!card)return;
    const id='picnic-'+card.day;
    const entry=collection.items.find(m=>m.id===id);
    setOpen(false);
    useView.setState({album:true,selectedMemory:entry?.id??'gift-map2'});
  }
  return <div className="relative text-amber-950 text-xs">
    <button data-testid="trip-diary" type="button" className="glass-action border border-amber-300 rounded-full px-3 py-1.5 font-bold" onClick={()=>setOpen(!open)}>
      ✉ {hint}
    </button>
    {open && <div className="absolute top-full mt-2 right-0 w-56 max-h-[44vh] overflow-y-auto rounded-2xl p-3 shadow-xl bg-orange-50 border-2 border-orange-200">
      <div className="flex justify-between items-center font-extrabold text-sm">沾了花粉的信
        <button type="button" aria-label="收起旅行册" className="px-2" onClick={()=>setOpen(false)}>×</button>
      </div>
      <p className="mt-2 leading-relaxed">邮差 Sunny · 向日葵农场 · 花见奶奶 · 樱花野餐</p>
      {stage!=='done' && <button type="button" className="travel-primary" data-testid="trip-guide"
        onClick={()=>{setOpen(false);void requestGuide()}}>{hint} ›</button>}
      {card && <div data-testid="trip-postcard" className="rounded-xl mt-3 border border-rose-200 p-3 bg-gradient-to-br from-rose-100 to-yellow-50">
        <p className="font-bold text-rose-900">🌸 樱花春坡的野餐明信片</p>
        <p className="my-2 leading-relaxed">和{card.duck}坐在{card.sheltered?'茶亭檐下':'树下'}，拆开一封带着向日葵香气的信。</p>
        <p className="text-right text-[11px]">{card.weather} · {card.day}</p>
        <button className="travel-primary" data-testid="postcard-open" type="button" onClick={openCard}>选合影 · 放进相框</button>
      </div>}
      {stage==='done' && passport.permanent>=4 && !passport.stamps.map4 &&
        <button className="travel-primary" data-testid="postcard-coast" onClick={()=>{
          setOpen(false);
          void useGameStore.getState().setCurrentMap('map4');
        }}>下一站 · 星光海岸 ›</button>}
      {diary.cards.length>1 && <div className="flex justify-between mt-2">
        <button disabled={index===0} onClick={()=>setIndex(index-1)}>上一张</button>
        <span>{index+1} / {diary.cards.length}</span>
        <button disabled={index>=diary.cards.length-1} onClick={()=>setIndex(index+1)}>下一张</button>
      </div>}
    </div>}
  </div>;
}

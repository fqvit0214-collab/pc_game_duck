import { memo, useEffect, useRef } from 'react';
import { WAIST_BY_ID, WAIST_ITEMS } from '../../../game-server/src/waist';
import { resolveAvatarVisualSkin } from '../constants/catalogV2';
import { drawWaist } from '../game/waistArt';
import { drawHumanAvatar } from '../game/v2CanvasRenderer';
import { useGameStore } from '../store/useGameStore';

export const WaistIcon = memo(function WaistIcon({id,size=78}:{id:string; size?:number}) {
  const ref=useRef<HTMLCanvasElement>(null);
  const item=WAIST_BY_ID.get(id);
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d');
    if(!ctx || !item)return;
    ctx.clearRect(0,0,160,160);
    drawWaist(ctx,item,80,6,116);
  },[item]);
  return <canvas ref={ref} width={160} height={160} style={{width:size,height:size}}
    aria-label={item?.name} role="img" className="drop-shadow-sm"/>;
});

export function WaistExamples(){
  return <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-white to-amber-50 px-4 py-5 text-center text-amber-950">
    <h3 className="text-base font-extrabold">给腰间挂个小伙伴</h3>
    <p className="mt-1 text-xs">10 个系列，每个系列 30 款。抽到后点「挂到腰间」，也可以先去图鉴试戴。</p>
    <div className="mt-4 flex flex-wrap justify-center gap-3 sm:gap-6">
      {[7,42,88,174,298].map(index=>{
        const item=WAIST_ITEMS[index];
        return <figure key={item.id} className="flex flex-col items-center gap-1">
          <WaistIcon id={item.id} size={72}/>
          <figcaption className="text-xs font-bold">{item.name}</figcaption>
        </figure>;
      })}
    </div>
  </div>;
}

export function WaistFitting({id, onReset}:{id:string; onReset:()=>void}){
  const avatar=useGameStore(s=>s.user.avatar_id);
  const equipped=useGameStore(s=>s.equippedWaist);
  const owned=useGameStore(s=>s.ownedWaist.includes(id));
  const busy=useGameStore(s=>s.dealing);
  const equip=useGameStore(s=>s.equipWaist);
  const open=useGameStore(s=>s.openCollection);
  const ref=useRef<HTMLCanvasElement>(null);
  const item=WAIST_BY_ID.get(id);
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d');
    if(!ctx)return;
    ctx.clearRect(0,0,320,340);
    drawHumanAvatar(ctx,150,216,resolveAvatarVisualSkin(avatar),{scale:4.5,waistId:id,timeSec:0});
  },[avatar,id]);
  if(!item)return null;
  const wearing=id===equipped;
  return <aside data-testid="waist-fitting" className="bg-gradient-to-b from-emerald-50 via-white to-amber-50 text-amber-950 flex sm:flex-col items-center justify-center sm:justify-start gap-2 shrink-0 w-full sm:w-48 p-2 sm:py-4 border-amber-200 border-b sm:border-r sm:border-b-0 sm:overflow-y-auto">
    <h3 className="hidden sm:block text-sm font-black">{wearing?'当前穿戴':'腰间试戴'}</h3>
    <canvas ref={ref} width={320} height={340} className="w-20 sm:w-40" aria-label={'试戴'+item.name}/>
    <div className="text-center">
      <div className="font-extrabold text-sm">{item.name}</div>
      <div className="text-xs text-amber-700 my-1">#{id.slice(-3)} · {item.rarity} · {wearing?'穿戴中':owned?'已拥有':'未收集'}</div>
    </div>
    <div className="flex flex-col gap-2 items-center">
      <button type="button" data-testid="waist-fit-action" disabled={busy}
        className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-full text-xs font-extrabold disabled:opacity-50"
        onClick={()=>owned ? void equip(wearing?null:id) : open('gacha','waist')}>
        {wearing?'摘下腰饰':owned?'挂到腰间':'去抽腰饰'}
      </button>
      {equipped && !wearing && <button type="button" data-testid="waist-fit-reset" onClick={onReset}
        className="text-xs text-emerald-800 underline underline-offset-2">查看正在穿戴的腰饰</button>}
    </div>
  </aside>;
}

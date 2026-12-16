import {useEffect,useState} from 'react';
import {useGameStore} from '../store/useGameStore';
import {useView} from '../game/preferences';
import {useStage,products,closestStand,startAction,stopAction,dropZones,blocked,beginPlace,confirmPlace,edible,type Product} from './session';
import './market.css';

function QuickBite({item,amount}:{item:Product;amount:number}){
  const [pos,setPos]=useState<{x:number;y:number}|null>(null);
  return <button type="button" className="mk-quick" data-testid="quick-bite" title="点击自己吃，或拖给人物、鸭鸭"
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setPos({x:e.clientX,y:e.clientY});}}
    onPointerMove={e=>{if(pos)setPos({x:e.clientX,y:e.clientY});}}
    onPointerCancel={()=>setPos(null)}
    onPointerUp={e=>{
      setPos(null);
      const dist=(pt:{x:number;y:number})=>Math.hypot(pt.x-e.clientX,pt.y-e.clientY);
      const player=dist(dropZones.player),duck=dist(dropZones.duck);
      const box=e.currentTarget.getBoundingClientRect();
      if(Math.min(player,duck)<67)startAction(item,player<duck?'player':'duck');
      else if(e.clientY>=box.top&&e.clientY<=box.bottom&&e.clientX>=box.left&&e.clientX<=box.right)startAction(item,'player');
    }}
    onKeyDown={e=>{if(e.key==='Enter')startAction(item,'player')}}>
    {item.icon} × {amount} <span>吃一份</span>
    {pos&&<span style={{pointerEvents:'none',position:'fixed',left:pos.x-15,top:pos.y-14,fontSize:32}}>{item.icon}</span>}
  </button>;
}

export function MarketControls(){
  const {preview,selected,quick,action}=useStage();
  const scene=useGameStore(s=>s.sceneMode);
  const map=useGameStore(s=>s.currentMap);
  const pos=useGameStore(s=>s.localPos);
  const bag=useGameStore(s=>s.market);
  const busy=useGameStore(s=>s.marketBusy);
  const pending=useGameStore(s=>s.marketPending);
  const modal=useGameStore(s=>s.activeModal);
  const decorating=useGameStore(s=>s.decorateMode);
  const album=useView(s=>s.album);
  const close=()=>useStage.setState({preview:null,selected:''});
  const nearby=scene==='town'?closestStand(map,pos.x,pos.y):undefined;
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(modal||album||e.repeat||e.target instanceof HTMLInputElement)return;
      if(e.key==='Escape'){stopAction();close();}
      if(nearby&&e.key.toLowerCase()==='f'&&!action)useGameStore.getState().setActiveModal('shop',nearby[0]);
    };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  },[modal,album,nearby,action]);
  if(modal||album||decorating)return null;
  const item=products.get(selected);
  const store=useGameStore.getState();
  if(action)return <div className="mk-tools mk-action" data-testid="market-performing">
    <span>{action.target==='duck'?'鸭鸭':'我'} · {action.item.name}</span>
    <button onClick={stopAction}>结束动作</button>
  </div>;
  if(pending)return <div className="mk-tools"><button disabled={busy} onClick={()=>void store.marketAction()}>核对上一笔交易</button></div>;
  if(scene==='home'&&preview){
    const error=blocked(preview.item.id,preview.spot);
    return <div className="mk-tools" data-testid="placement">
      <strong>{preview.item.icon} {error||'可放 · 点选地面或拖动'}</strong>
      <button disabled={busy} onClick={()=>useStage.setState({preview:{...preview,spot:{...preview.spot,turn:(preview.spot.turn+1)%4}}})}>旋转 90°</button>
      <button disabled={busy} onClick={close}>取消</button>
      <button className="mk-primary" data-testid="place-now" disabled={busy||!!error} onClick={()=>void confirmPlace()}>放这里</button>
    </div>;
  }
  if(scene==='home'&&item&&bag.room[item.id]){
    return <div className="mk-tools" data-testid="placed-tools">
      <strong>{item.icon} {item.name}</strong>
      {item.kind==='lamp'?<button disabled={busy} data-testid="set-light" onClick={()=>void store.marketAction({type:'power',item:selected,on:!bag.lit[selected]})}>{bag.lit[selected]?'关灯':'开灯'}</button>:
        <button onClick={()=>useStage.setState({shake:{id:selected,at:performance.now()}})}>{item.kind==='plant'?'摇一摇':'上发条'}</button>}
      <button disabled={busy} onClick={()=>beginPlace(item)}>移动</button>
      <button disabled={busy} data-testid="store-item" onClick={async()=>{if(await store.marketAction({type:'store',item:selected}))close();}}>收起</button>
      <button onClick={close}>完成</button>
    </div>;
  }
  const fast=bag.counts[quick]?products.get(quick):[...products.values()].find(i=>bag.counts[i.id]&&edible(i));
  return <>
    {nearby&&<button data-testid="near-store" data-stand={nearby[0]} className="mk-near" onClick={()=>store.setActiveModal('shop',nearby[0])}>{nearby[5]} 逛逛{nearby[1]} · F</button>}
    {fast&&<QuickBite item={fast} amount={bag.counts[fast.id]}/>}
  </>;
}

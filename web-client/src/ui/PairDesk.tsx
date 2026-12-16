import { useEffect, useRef, useState } from 'react';
import type { Activity, PairState } from '../../../game-server/src/pairs';
import { socketClient } from '../net/socketClient';
import { useGameStore } from '../store/useGameStore';
import { gameEventBus } from '../game/eventBus';
import { usePrefs, useView, endPhoto } from '../game/preferences';
import { symbols } from '../game/maps/passport';
import { remember } from '../game/maps/album';
import { playTone } from '../utils/audio';

const names={follow:'跟我来',photo:'一起拍照',music:'一起合奏',home:'我先回家'};
const tones=[523,587,659,698,784,880,988,1047];

export function PairRoster(){
  const people=useGameStore(s=>s.remotePlayers);
  const show=useGameStore(s=>s.setSelectedPlayerId);
  const enabled=usePrefs(s=>s.duet);
  const [open,toggle]=useState(false);
  const players=Object.values(people);
  if(!enabled || !players.length)return null;
  return <div className="roster">
    <button data-testid="roster" onClick={()=>toggle(!open)}>同房伙伴 · {players.length}</button>
    {open && <aside>{players.map(p=>
      <button key={p.userId} data-testid="roster-player" onClick={()=>{toggle(false);show(p.userId)}}>
        {p.nickname}　›
      </button>)}</aside>}
  </div>;
}

export function InviteButtons({target}:{target:string}){
  const enabled=usePrefs(s=>s.duet);
  const connected=useGameStore(s=>s.connected);
  if(!enabled || !connected)return null;
  function send(kind:Activity|'home'){
    const st=useGameStore.getState();
    st.setSelectedPlayerId(null);
    socketClient.pair({action:kind==='home'?'home':'start',target,kind});
    if(kind==='home')st.setSceneMode('home');
  }
  return <div className="pair-buttons">
    {(Object.keys(names) as (keyof typeof names)[]).map(k=>
      <button key={k} data-testid={'pair-'+k} onClick={()=>send(k)}>{names[k]}</button>)}
  </div>;
}

export function PairDesk(){
  const enabled=usePrefs(s=>s.duet);
  const room=useGameStore(s=>s.roomId);
  const online=useGameStore(s=>s.connected);
  const me=useGameStore(s=>s.user.id);
  const indoor=useGameStore(s=>s.sceneMode==='home');
  const modal=useGameStore(s=>s.activeModal);
  const current=useRef<PairState|null>(null);
  const [pair,setPair]=useState<PairState|null>(null);
  const send=(action:string,extra={})=>socketClient.pair({action,id:current.current?.id,...extra});
  useEffect(()=>{
    if(!enabled || !online || indoor)return;
    const clear=()=>{
      const s=current.current;
      current.current=null;
      setPair(null);
      if(s?.phase!=='active')return;
      if(s.kind==='photo' && useView.getState().partner)endPhoto();
      if(s.kind==='follow' && s.members[1].userId===me)window.dispatchEvent(new Event('duck-town:stop-follow'));
    };
    const cancel=()=>{
      if(current.current)send('end');
      clear();
    };
    const receive=(event:Event)=>{
      const value=(event as CustomEvent<PairState>).detail;
      if(value.room!==useGameStore.getState().roomId)return;
      const old=current.current;
      if(value.phase!=='invite' && old?.id!==value.id)return;
      const st=useGameStore.getState();
      const other=value.members.find(member=>member.userId!==me);
      if(!other)return;
      if(value.phase==='closed'){
        clear();
        st.showToast(value.reason);
        return;
      }
      if(value.notes.length>(old?.notes.length??0) && st.soundEnabled){
        playTone(tones[value.notes[value.notes.length-1]],.38);
      }
      if(value.phase==='finished'){
        current.current=null;
        setPair(null);
        if(value.kind==='music'){
          remember('duet-'+value.id,'双人八音曲','与'+other.nickname+'轮流演奏',
            {sequence:value.notes.map(i=>'tone'+i)});
        }
        if(value.kind==='photo' && useView.getState().partner===other.userId){
          useView.setState({shutter:true,saving:true});
        }
        st.showToast(value.reason);
        return;
      }
      current.current=value;
      const v=useView.getState();
      if(st.activeModal || v.album || (v.photo&&!v.partner)){
        cancel();
        return;
      }
      setPair(value);
      if(value.phase!=='active' || old?.phase==='active')return;
      st.setSelectedPlayerId(null);
      remember('friend','第一次结伴旅行','与'+other.nickname+'一起旅行');
      if(value.kind==='photo'){
        useView.setState({photo:true,partner:other.userId,lens:54,shiftX:0,shiftY:0,pose:'望镜头',target:''});
      }
    };
    const onKey=(e:KeyboardEvent)=>{
      if(e.key==='Escape')cancel();
    };
    const off=useView.subscribe((next,prev)=>{
      if(current.current && (next.album || (next.photo && !next.partner) || (prev.partner&&!next.partner)))cancel();
    });
    window.addEventListener('duck-town:pair',receive);
    window.addEventListener('blur',cancel);
    window.addEventListener('keydown',onKey);
    window.addEventListener('duck-town:manual',cancel);
    socketClient.pair({action:'enable',value:true});
    return ()=>{
      off();
      window.removeEventListener('duck-town:pair',receive);
      window.removeEventListener('blur',cancel);
      window.removeEventListener('keydown',onKey);
      window.removeEventListener('duck-town:manual',cancel);
      clear();
      socketClient.pair({action:'enable',value:false});
    };
  },[room,online,enabled,indoor,me]);

  useEffect(()=>{
    if(modal && current.current)send('end');
  },[modal]);
  useEffect(()=>{
    if(pair?.phase!=='active' || pair.kind!=='follow' || pair.members[0].userId===me)return;
    const follow=()=>{
      const st=useGameStore.getState();
      const lead=st.remotePlayers[pair.members[0].userId];
      if(!lead||st.activeModal||!current.current)return;
      const dx=lead.x-st.localPos.x,dy=lead.y-st.localPos.y;
      const distance=Math.hypot(dx,dy);
      if(distance>95)gameEventBus.emit('game:walkTo',{x:lead.x-dx*65/distance,y:lead.y-dy*65/distance});
    };
    follow();
    const timer=setInterval(follow,850);
    return ()=>clearInterval(timer);
  },[pair,me]);
  if(!pair || !enabled || indoor || !online || modal)return null;
  const host=pair.members[0].userId===me;
  const other=pair.members[host?1:0];
  const invite=pair.phase==='invite';
  const waiting=pair.ready.includes(me);
  const turn=pair.notes.length%2===(host?0:1);
  return <section className="pair-card" data-testid="pair-card" aria-label="双人同行">
    <strong>{other.nickname} · {names[pair.kind]}</strong>
    {invite && (host?<span>等待回应</span>:<button data-testid="pair-accept" onClick={()=>send('accept')}>接受</button>)}
    {!invite && pair.kind==='follow' && <span>{host?'领路中':'跟随中，移动即可离开'}</span>}
    {!invite && pair.kind==='music' && <div>
      <small>{turn?'轮到你了':'等待伙伴'} · {pair.notes.length} / 8　{pair.notes.map(n=>symbols[n]).join(' ')}</small>
      <div className="pair-buttons">{symbols.map((s,i)=>
        <button key={s} disabled={!turn} data-testid={'pitch-'+i}
          onClick={()=>send('note',{pitch:i,index:pair.notes.length})}>{s}</button>)}</div>
    </div>}
    {!invite && pair.kind==='photo' && <button data-testid="pair-ready" disabled={waiting}
      onClick={()=>send('ready')}>{waiting?'等待伙伴':'准备好拍照'}</button>}
    <button data-testid="pair-end" onClick={()=>send('end')}>{invite?(host?'撤回':'谢绝'):'退出同行'}</button>
  </section>;
}

import { browseCatalog } from '../market/observations';
import { useEffect, useRef, useState } from 'react';
import { placesForMap, zoneAt } from '../game/maps/places';
import { regions } from '../game/maps/regions';
import { rememberLevel, useBook } from '../game/maps/passport';
import { JourneyGuide } from './JourneyGuide';
import { TripStatus } from './TripStatus';
import { ALLOWED_EMOTES } from '../constants/catalog';
import { getAnyDuckDisplay } from '../constants/catalogV2';
import { usePrefs } from '../game/preferences';
import { access } from '../game/maps/passport';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { Minimap } from './Minimap';
import { SkinCanvasPreview } from './SkinCanvasPreview';
import { V2EmotePanel } from './V2EmotePanel';

export function HudOverlay() {
  const user = useGameStore((s) => s.user);
  const sceneMode = useGameStore((s) => s.sceneMode);
  const mapId = useGameStore((s) => s.currentMap);
  const zoneLabel = useGameStore(s => zoneAt(s.currentMap, s.localPos.x, s.localPos.y));
  const bond = useGameStore((s) => s.bond);
  const pendingCount = useGameStore((s) => s.pendingRequests.length);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const sendEmote = useGameStore((s) => s.sendEmote);
  const petMyDuck = useGameStore((s) => s.petMyDuck);
  const teleportToPoint = useGameStore((s) => s.teleportToPoint);
  const [emoteCooling, setEmoteCooling] = useState(false);
  const [activeEmoteId, setActiveEmoteId] = useState<string | null>(null);
  const cooldownTimer = useRef<number | null>(null);
  const cooldownUntil = useRef(0);

  useEffect(() => () => {
    if (cooldownTimer.current !== null) window.clearTimeout(cooldownTimer.current);
  }, []);

  const handleEmoteClick = (emoteId: string) => {
    if (emoteCooling && Date.now() < cooldownUntil.current) return;
    cooldownUntil.current = Date.now() + 2500;
    setEmoteCooling(true);
    setActiveEmoteId(emoteId);
    sendEmote(emoteId);
    if (cooldownTimer.current !== null) window.clearTimeout(cooldownTimer.current);
    cooldownTimer.current = window.setTimeout(() => {
      setEmoteCooling(false);
      setActiveEmoteId(null);
      cooldownTimer.current = null;
    }, 2500);
  };

  const duckDisplay = getAnyDuckDisplay(user.duck_id);
  const book=useBook(user.id);
  const story=usePrefs(s=>s.story);
  const level=access(book,user.coins,user.mood,story);
  useEffect(()=>rememberLevel(user.id,level),[user.id,level]);
  const resetCamera = () => {
    (window as typeof window & { __DUCK_TOWN_SCENE__?: { resetCamera?: () => void } }).__DUCK_TOWN_SCENE__?.resetCamera?.();
  };

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {sceneMode === 'town' && <div className="sunlight-vignette absolute inset-0 pointer-events-none" />}

      <div style={{ left: 'max(10px, var(--safe-left))' }} className="compact-hud-tl pointer-events-auto absolute top-2.5 flex flex-col gap-1.5 w-[220px] sm:w-[260px]">
        <div className="glass-panel rounded-2xl p-2 flex items-center gap-2">
          <button type="button" data-testid="hud-avatar-btn" onClick={() => { playSound('click_pop'); setActiveModal('avatar'); }} title="点击自定义形象" className="w-10 h-10 sm:w-11 sm:h-11 rounded-full avatar-orb flex items-center justify-center shrink-0 overflow-hidden cursor-pointer hover:scale-105 transition">
            <SkinCanvasPreview pool="avatar" skinId={user.avatar_id} width={42} height={42} />
          </button>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span data-testid="hud-nickname" className="font-extrabold text-xs sm:text-sm text-amber-950 truncate">{user.nickname}</span>
              <span data-testid="hud-duck-name" className="glass-chip text-[10px] px-1.5 py-0.5 rounded-full text-amber-900 font-bold truncate">{duckDisplay.label}</span>
            </div>
            <div className="mt-1.5 grid grid-cols-[auto_1fr_auto] gap-x-1.5 gap-y-1 items-center text-[10px] text-amber-950">
              <span>❤️</span><div className="h-1.5 rounded-full bg-amber-100/80 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-rose-400 to-pink-300" style={{ width: `${user.mood}%` }} /></div><span data-testid="hud-mood" className="font-extrabold tabular-nums">{user.mood}</span>
              <span>🍞</span><div className="h-1.5 rounded-full bg-amber-100/80 overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300" style={{ width: `${user.hunger}%` }} /></div><span data-testid="hud-hunger" className="font-extrabold tabular-nums">{user.hunger}</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="glass-panel rounded-full px-2 py-1 flex items-center gap-1 text-[11px] font-extrabold text-amber-950"><img src="assets/items/item_gold_coin.png" alt="金币" className="w-3.5 h-3.5 object-contain" /><span data-testid="hud-coins">{user.coins}</span></span>
          <span className="glass-panel rounded-full px-2 py-1 hidden sm:inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-950">⭐ {story?'可达 '+Math.min(10,level)+' 地':'Lv.'+level}</span>
          <span className="glass-panel rounded-full px-2 py-1 hidden sm:inline-flex items-center gap-1 text-[11px] font-extrabold text-rose-800">💖 <span data-testid="hud-bond">{bond}</span></span>
          <button type="button" data-testid="btn-pet-my-duck" onClick={() => void petMyDuck()} className="btn-cute rounded-full px-2.5 py-1 bg-gradient-to-b from-amber-300 to-amber-400 border border-amber-500 text-amber-950 text-[11px] font-extrabold cursor-pointer">🦆 摸摸鸭</button>
        </div>
      </div>

      {sceneMode === 'town' && (
        <div style={{ right: 'max(10px, var(--safe-right))' }} className="compact-hud-tr pointer-events-auto absolute top-2.5 flex flex-col items-end gap-1.5">
          <div className="glass-panel rounded-2xl p-1.5 hidden sm:flex flex-col items-center">
            <div className="w-full flex items-center justify-between px-1 mb-1"><span data-testid="hud-zone" className="text-[10px] font-extrabold text-amber-950">📍 {zoneLabel}</span><button type="button" title="重置视角" onClick={resetCamera} className="camera-reset glass-chip rounded-full px-1.5 py-0.5 text-[10px] cursor-pointer">⌖</button></div>
            <Minimap />
          </div>
          <div className="flex items-center gap-1">
            <span className="glass-chip rounded-full px-2 py-1 sm:hidden text-[10px] font-extrabold text-amber-950">📍 {zoneLabel}</span>
            <button type="button" title="重置视角" onClick={resetCamera} className="glass-action rounded-full px-2 py-1 text-[10px] font-extrabold cursor-pointer sm:hidden">⌖</button>
          </div>
          <div className="flex flex-wrap justify-end gap-1 max-w-[270px]">
            <button type="button" data-testid="open-maps" onClick={() => useGameStore.getState().setActiveModal('maps')} className="glass-action px-2 py-1 rounded-full text-[10px] font-extrabold text-amber-950 cursor-pointer">🗺️ 地图</button>
            {placesForMap(mapId).map((zone) => <button key={zone.id} type="button" data-testid={`teleport-${zone.id}`} onClick={() => teleportToPoint(zone.x, zone.y, zone.zoneName)} className="glass-action px-2 py-1 rounded-full text-[10px] font-extrabold text-amber-950 cursor-pointer">{zone.emoji} {zone.label}</button>)}
          </div>
          {regions[mapId]?<JourneyGuide key={mapId} map={mapId}/>:<TripStatus />}
        </div>
      )}

      {sceneMode === 'town' && (
        <div style={{ left: 'max(10px, var(--safe-left))', bottom: 'max(10px, var(--safe-bottom))' }} className="compact-hud-bl pointer-events-auto absolute flex flex-col gap-1.5">
          <div data-testid="emote-bar" data-cooling={emoteCooling ? 'true' : 'false'} className="glass-panel rounded-2xl p-1.5 flex items-center gap-1 sm:gap-1.5 w-fit">
            {ALLOWED_EMOTES.map((emote, idx) => (
              <button key={emote.id} type="button" data-testid={`emote-${emote.id}`} data-emote-id={emote.id} data-emote-alias={emote.id === 'love' ? 'heart' : undefined} data-cooling={emoteCooling ? 'true' : 'false'} title={`${emote.label}：${emote.text}`} onClick={() => handleEmoteClick(emote.id)} className={`emote-btn w-11 h-11 sm:w-12 sm:h-12 lg:w-16 lg:h-16 rounded-2xl bg-gradient-to-b from-amber-50 to-orange-50/90 border-2 border-amber-200/90 text-xl sm:text-2xl lg:text-3xl flex items-center justify-center cursor-pointer shadow-sm ${emoteCooling ? activeEmoteId === emote.id ? 'emote-cooling bg-amber-100 border-amber-400' : 'opacity-75' : ''}`}>
                <span className={`emote-icon emote-icon-${emote.id}`} style={{ animationDelay: `${(idx * 0.4).toFixed(1)}s` }}>{emote.emoji}</span>
                {emoteCooling && activeEmoteId === emote.id && <svg viewBox="0 0 44 44" className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"><circle cx="22" cy="22" r="19" fill="none" stroke="#f59e0b" strokeWidth="3.5" strokeDasharray="119.38" className="emote-cooldown-ring" /></svg>}
              </button>
            ))}
          </div>
        </div>
      )}

      <V2EmotePanel />

      {sceneMode === 'town' && (
        <div style={{ right: 'max(10px, var(--safe-right))', bottom: 'max(10px, var(--safe-bottom))' }} className="compact-hud-br pointer-events-auto absolute flex items-center gap-1 sm:gap-1.5">
          <button type="button" data-testid="nav-avatar" onClick={() => { playSound('click_pop'); setActiveModal('avatar'); }} className="nav-dock-btn"><span>👕</span><span>换装</span></button>
          <button type="button" data-testid="nav-duck" onClick={() => { playSound('click_pop'); setActiveModal('duck'); }} className="nav-dock-btn"><span>🦆</span><span>鸭鸭</span></button>
          <button type="button" data-testid="nav-friends" onClick={() => { playSound('click_pop'); setActiveModal('friends'); }} className="nav-dock-btn relative">{pendingCount > 0 && <span data-testid="friend-badge" className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow ring-2 ring-white">{pendingCount}</span>}<span>🤝</span><span>好友</span></button>
          <button type="button" data-testid="nav-bag" onClick={() => setActiveModal('shop','bag')} className="nav-dock-btn"><span>🎒</span><span>背包</span></button>
          <button type="button" data-testid="nav-shop" onClick={() => { playSound('click_pop'); browseCatalog(); setActiveModal('shop', 'bakery'); }} className="nav-dock-btn"><span>🛍️</span><span>逛街</span></button>
          <button type="button" data-testid="nav-minigame" onClick={() => { playSound('click_pop'); setActiveModal('minigame'); }} className="nav-dock-btn nav-dock-primary"><span>🎮</span><span>小游戏</span></button>
        </div>
      )}
    </div>
  );
}

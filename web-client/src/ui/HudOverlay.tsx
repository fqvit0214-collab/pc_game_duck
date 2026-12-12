import { useEffect, useRef, useState } from 'react';
import { ALLOWED_EMOTES, getAvatarMeta, getDuckMeta, TELEPORT_ZONES } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { Minimap } from './Minimap';

export function HudOverlay() {
  const user = useGameStore((s) => s.user);
  const localPos = useGameStore((s) => s.localPos);
  const pendingCount = useGameStore((s) => s.pendingRequests.length);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const sendEmote = useGameStore((s) => s.sendEmote);
  const petMyDuck = useGameStore((s) => s.petMyDuck);
  const teleportToPoint = useGameStore((s) => s.teleportToPoint);

  const [emoteCooling, setEmoteCooling] = useState(false);
  const [activeEmoteId, setActiveEmoteId] = useState<string | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (cooldownTimerRef.current !== null) {
        window.clearTimeout(cooldownTimerRef.current);
      }
    };
  }, []);

  const handleEmoteClick = (emoteId: string) => {
    if (emoteCooling) return;
    setEmoteCooling(true);
    setActiveEmoteId(emoteId);
    sendEmote(emoteId);
    if (cooldownTimerRef.current !== null) {
      window.clearTimeout(cooldownTimerRef.current);
    }
    cooldownTimerRef.current = window.setTimeout(() => {
      setEmoteCooling(false);
      setActiveEmoteId(null);
      cooldownTimerRef.current = null;
    }, 1500);
  };

  const avatar = getAvatarMeta(user.avatar_id);
  const duck = getDuckMeta(user.duck_id);
  const level = Math.max(1, Math.floor((user.coins + user.mood * 2) / 120));

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {/* Subtle storybook sunlight vignette */}
      <div className="sunlight-vignette absolute inset-0 pointer-events-none" />

      {/* Top-left: Player & Duck Status */}
      <div
        style={{ left: 'max(12px, var(--safe-left))' }}
        className="compact-hud-tl pointer-events-auto absolute top-2.5 sm:top-3 flex flex-col gap-1.5 sm:gap-2 w-[238px] sm:w-[276px]"
      >
        <div className="glass-panel rounded-2xl p-2 sm:p-2.5 flex items-center gap-2.5">
          <button
            type="button"
            data-testid="hud-avatar-btn"
            onClick={() => {
              playSound('click_pop');
              setActiveModal('avatar');
            }}
            title="点击自定义形象"
            className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-b from-sky-50 to-sky-100 border-2 border-amber-400 flex items-center justify-center shrink-0 overflow-hidden cursor-pointer hover:scale-105 transition shadow-sm"
          >
            <img src={avatar.asset} alt={avatar.label} className="w-10 h-10 sm:w-11 sm:h-11 object-contain" />
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span data-testid="hud-nickname" className="font-extrabold text-xs sm:text-sm text-amber-950 truncate">
                {user.nickname}
              </span>
              <span
                data-testid="hud-duck-name"
                className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300/70 text-amber-900 font-bold shrink-0"
              >
                {duck.label}
              </span>
            </div>

            <div className="mt-1.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] text-amber-950">
                <span className="w-4 text-center shrink-0">❤️</span>
                <div className="flex-1 h-2 bg-amber-100/90 rounded-full overflow-hidden shadow-inner">
                  <div
                    className="h-full bg-gradient-to-r from-rose-400 to-pink-400 rounded-full transition-all duration-300"
                    style={{ width: `${user.mood}%` }}
                  />
                </div>
                <span data-testid="hud-mood" className="w-8 text-right font-extrabold tabular-nums shrink-0">
                  {user.mood}
                </span>
              </div>

              <div className="flex items-center gap-1.5 text-[11px] text-amber-950">
                <span className="w-4 text-center shrink-0">🍞</span>
                <div className="flex-1 h-2 bg-amber-100/90 rounded-full overflow-hidden shadow-inner">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-cyan-400 rounded-full transition-all duration-300"
                    style={{ width: `${user.hunger}%` }}
                  />
                </div>
                <span data-testid="hud-hunger" className="w-8 text-right font-extrabold tabular-nums shrink-0">
                  {user.hunger}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <div className="glass-panel rounded-full px-2.5 sm:px-3 py-1 flex items-center gap-1.5 text-xs font-extrabold text-amber-950 tabular-nums">
            <img src="assets/items/item_gold_coin.png" alt="金币" className="w-4 h-4 object-contain" />
            <span data-testid="hud-coins">{user.coins}</span>
          </div>
          <div className="glass-panel rounded-full px-2.5 py-1 hidden sm:flex items-center gap-1 text-xs font-extrabold text-amber-950">
            <span>⭐</span>
            <span>Lv.{level}</span>
          </div>
          <button
            type="button"
            data-testid="btn-pet-my-duck"
            onClick={() => void petMyDuck()}
            className="btn-cute rounded-full px-2.5 sm:px-3 py-1 bg-gradient-to-b from-amber-300 to-amber-400 border border-amber-500 text-amber-950 text-xs font-extrabold cursor-pointer"
          >
            🦆 摸摸鸭
          </button>
        </div>
      </div>

      {/* Top-right: Zone + Minimap + Quick Teleports */}
      <div
        style={{ right: 'max(12px, var(--safe-right))' }}
        className="compact-hud-tr pointer-events-auto absolute top-2.5 sm:top-3 flex flex-col items-end gap-1.5 sm:gap-2"
      >
        <div className="hide-short-viewport glass-panel rounded-2xl p-1.5 sm:p-2 hidden md:flex flex-col items-center">
          <div className="flex items-center justify-between w-full px-1 mb-1">
            <span data-testid="hud-zone" className="text-[11px] font-extrabold text-amber-950">
              📍 {localPos.zone}
            </span>
            <span className="text-[10px] text-amber-700 font-bold">小地图</span>
          </div>
          <Minimap />
        </div>

        {/* Compact zone pill for narrow/mobile or short landscape screens */}
        <div className="show-short-viewport glass-panel rounded-full px-2.5 py-1 md:hidden text-[11px] font-extrabold text-amber-950">
          📍 {localPos.zone}
        </div>

        <div className="flex flex-wrap justify-end gap-1 sm:gap-1.5 max-w-[260px] sm:max-w-none">
          {TELEPORT_ZONES.map((z) => (
            <button
              key={z.id}
              type="button"
              data-testid={`teleport-${z.id}`}
              onClick={() => teleportToPoint(z.x, z.y, z.zoneName)}
              className="glass-panel px-2 sm:px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold text-amber-950 hover:bg-amber-50 cursor-pointer transition"
            >
              {z.emoji} {z.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom-left: Child-Safe Whitelist Quick Emotes ONLY (No free text input) */}
      <div
        style={{ left: 'max(12px, var(--safe-left))', bottom: 'max(10px, var(--safe-bottom))' }}
        className="compact-hud-bl pointer-events-auto absolute flex flex-col gap-1.5"
      >
        <div
          data-testid="emote-bar"
          data-cooling={emoteCooling ? 'true' : 'false'}
          className="glass-panel rounded-2xl p-1.5 flex items-center gap-1 sm:gap-1.5 w-fit"
        >
          {ALLOWED_EMOTES.map((em, idx) => (
            <button
              key={em.id}
              type="button"
              data-testid={`emote-${em.id}`}
              data-cooling={emoteCooling ? 'true' : 'false'}
              title={`${em.label}：${em.text}`}
              onClick={() => handleEmoteClick(em.id)}
              className={`emote-btn w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-amber-50/90 hover:bg-amber-100 border border-amber-200/90 text-base sm:text-lg flex items-center justify-center cursor-pointer ${
                emoteCooling ? (activeEmoteId === em.id ? 'emote-cooling bg-amber-100 border-amber-400' : 'opacity-80') : ''
              }`}
            >
              <span
                className={`emote-icon emote-icon-${em.id}`}
                style={{ animationDelay: `${(idx * 0.4).toFixed(1)}s` }}
              >
                {em.emoji}
              </span>
            </button>
          ))}
        </div>
        <div className="hide-short-viewport hidden md:inline-flex items-center text-[11px] text-amber-950 glass-panel px-3 py-1 rounded-full font-bold whitespace-nowrap w-fit">
          💡 点击地图任意位置散步，点击建筑逛街，点击小伙伴互动
        </div>
      </div>

      {/* Bottom-right: 5 Core Function Buttons */}
      <div
        style={{ right: 'max(12px, var(--safe-right))', bottom: 'max(10px, var(--safe-bottom))' }}
        className="compact-hud-br pointer-events-auto absolute flex items-center gap-1.5 sm:gap-2"
      >
        <button
          type="button"
          data-testid="nav-avatar"
          onClick={() => {
            playSound('click_pop');
            setActiveModal('avatar');
          }}
          className="btn-cute glass-panel rounded-2xl w-12 h-14 sm:w-16 sm:h-[70px] flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:bg-amber-50"
        >
          <span className="text-xl sm:text-2xl">👕</span>
          <span className="text-[11px] sm:text-xs font-extrabold text-amber-950">换装</span>
        </button>

        <button
          type="button"
          data-testid="nav-duck"
          onClick={() => {
            playSound('click_pop');
            setActiveModal('duck');
          }}
          className="btn-cute glass-panel rounded-2xl w-12 h-14 sm:w-16 sm:h-[70px] flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:bg-amber-50"
        >
          <span className="text-xl sm:text-2xl">🦆</span>
          <span className="text-[11px] sm:text-xs font-extrabold text-amber-950">鸭鸭</span>
        </button>

        <button
          type="button"
          data-testid="nav-friends"
          onClick={() => {
            playSound('click_pop');
            setActiveModal('friends');
          }}
          className="relative btn-cute glass-panel rounded-2xl w-12 h-14 sm:w-16 sm:h-[70px] flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:bg-amber-50"
        >
          {pendingCount > 0 && (
            <span
              data-testid="friend-badge"
              className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[11px] font-bold flex items-center justify-center shadow ring-2 ring-white"
            >
              {pendingCount}
            </span>
          )}
          <span className="text-xl sm:text-2xl">🤝</span>
          <span className="text-[11px] sm:text-xs font-extrabold text-amber-950">好友</span>
        </button>

        <button
          type="button"
          data-testid="nav-shop"
          onClick={() => {
            playSound('click_pop');
            setActiveModal('shop', 'bakery');
          }}
          className="btn-cute glass-panel rounded-2xl w-12 h-14 sm:w-16 sm:h-[70px] flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:bg-amber-50"
        >
          <span className="text-xl sm:text-2xl">🛍️</span>
          <span className="text-[11px] sm:text-xs font-extrabold text-amber-950">逛街</span>
        </button>

        <button
          type="button"
          data-testid="nav-minigame"
          onClick={() => {
            playSound('click_pop');
            setActiveModal('minigame');
          }}
          className="btn-cute rounded-2xl w-12 h-14 sm:w-16 sm:h-[70px] bg-gradient-to-b from-amber-300 to-amber-400 border-2 border-amber-500 flex flex-col items-center justify-center gap-0.5 cursor-pointer"
        >
          <span className="text-xl sm:text-2xl">🎮</span>
          <span className="text-[11px] sm:text-xs font-extrabold text-amber-950">小游戏</span>
        </button>
      </div>
    </div>
  );
}

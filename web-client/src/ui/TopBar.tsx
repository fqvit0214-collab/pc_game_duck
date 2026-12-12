import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { detectPlatform, getPlatformLabel } from '../utils/platform';

export function TopBar() {
  const connected = useGameStore((s) => s.connected);
  const offlineMode = useGameStore((s) => s.offlineMode);
  const onlineCount = useGameStore((s) => s.onlineCount);
  const roomId = useGameStore((s) => s.roomId);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const roomLabel = roomId === 'room_sunshine_1' ? '1号阳光小镇' : roomId;
  const platformLabel = getPlatformLabel(detectPlatform());

  return (
    <header
      style={{ paddingTop: 'var(--safe-top)' }}
      className="min-h-[40px] bg-gradient-to-b from-[#fffdf5] to-[#fff6e2] border-b-2 border-[#e4c897] px-3 py-1 flex items-center justify-between gap-2 shrink-0 z-30 shadow-sm"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-6 h-6 rounded-full bg-gradient-to-b from-amber-200 to-amber-400 border border-amber-500 flex items-center justify-center text-sm shadow-sm shrink-0">
          🦆
        </span>
        <span className="text-xs sm:text-sm font-extrabold text-amber-950 tracking-wide truncate">
          鸭鸭小镇 - Duck Town
        </span>
        <span
          data-testid="connection-badge"
          className={`inline-flex items-center gap-1.5 text-[11px] px-2.5 py-0.5 rounded-full font-bold shrink-0 ${
            connected
              ? 'bg-emerald-100/95 text-emerald-800 border border-emerald-300'
              : offlineMode
              ? 'bg-amber-100/95 text-amber-800 border border-amber-300'
              : 'bg-sky-100/95 text-sky-800 border border-sky-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              connected ? 'bg-emerald-500 animate-pulse' : offlineMode ? 'bg-amber-400' : 'bg-sky-400'
            }`}
          />
          <span className="hidden sm:inline">
            {connected
              ? `在线联机 · ${roomLabel} (${onlineCount}人在线)`
              : offlineMode
              ? '离线单机模式 · 本地游玩'
              : '正在连接小镇...'}
          </span>
          <span className="sm:hidden">
            {connected ? `${onlineCount}人在线` : offlineMode ? '离线模式' : '连接中'}
          </span>
        </span>
        <span
          data-testid="platform-badge"
          className="hidden lg:inline-flex items-center text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold shrink-0"
        >
          {platformLabel}
        </span>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          data-testid="btn-toggle-sound"
          onClick={toggleSound}
          className="text-[11px] sm:text-xs px-2.5 sm:px-3 py-1 rounded-full bg-amber-100 hover:bg-amber-200 border border-amber-300/80 text-amber-950 font-bold transition cursor-pointer"
        >
          {soundEnabled ? '🔊 音效开' : '🔇 音效关'}
        </button>
        <button
          type="button"
          data-testid="btn-help"
          onClick={() => {
            playSound('click_pop');
            setActiveModal('help');
          }}
          className="text-[11px] sm:text-xs px-2.5 sm:px-3 py-1 rounded-full bg-sky-100 hover:bg-sky-200 border border-sky-300/80 text-sky-950 font-bold transition cursor-pointer"
        >
          ❓ 操作说明
        </button>
      </div>
    </header>
  );
}

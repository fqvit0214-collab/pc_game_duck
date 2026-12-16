import {trialCode} from '../market/observations';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { detectPlatform, getPlatformLabel } from '../utils/platform';
import type { WeatherKind } from '../types/game';

const WEATHER_ICON: Record<WeatherKind, string> = { clear: '☀️', rain: '🌧️', snow: '❄️', storm: '⛈️' };
const WEATHER_LABEL: Record<WeatherKind, string> = { clear: '晴天', rain: '下雨', snow: '下雪', storm: '雷暴' };
const NEXT_WEATHER: Record<WeatherKind, WeatherKind> = { clear: 'rain', rain: 'snow', snow: 'storm', storm: 'clear' };

export function TopBar() {
  const connected = useGameStore((s) => s.connected);
  const offlineMode = useGameStore((s) => s.offlineMode);
  const onlineCount = useGameStore((s) => s.onlineCount);
  const roomId = useGameStore((s) => s.roomId);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const sceneMode = useGameStore((s) => s.sceneMode);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const setSceneMode = useGameStore((s) => s.setSceneMode);
  const weather = useGameStore((s) => s.weather);
  const setWeather = useGameStore((s) => s.setWeather);
  const roomLabel = roomId === 'room_sunshine_1' ? '1号阳光小镇' : roomId;
  const platformLabel = getPlatformLabel(detectPlatform());

  return (
    <header style={{ paddingTop: 'var(--safe-top)' }} className="glass-topbar min-h-[42px] px-2.5 sm:px-4 py-1.5 flex items-center justify-between gap-2 shrink-0 z-30 overflow-hidden">
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
        <span className="duck-mark shrink-0" aria-hidden="true">🦆</span>
        <span className="text-xs sm:text-sm font-extrabold text-amber-950 tracking-wide truncate">鸭鸭小镇 · {trialCode ? '试玩 ' + trialCode : '漫游商店'}</span>
        <span
          data-testid="connection-badge"
          className={`inline-flex items-center gap-1 text-[10px] sm:text-[11px] px-2 sm:px-2.5 py-1 rounded-full font-bold shrink-0 ${
            connected ? 'status-online' : offlineMode ? 'status-offline' : 'status-pending'
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-emerald-500 animate-pulse' : offlineMode ? 'bg-amber-400' : 'bg-sky-400'}`} />
          <span className="hidden md:inline">
            {connected ? `在线联机 · ${roomLabel} (${onlineCount}人在线)` : offlineMode ? '离线漫游模式 · 本地游玩' : '正在连接小镇...'}
          </span>
          <span className="md:hidden">{connected ? `${onlineCount}人` : offlineMode ? '离线漫游' : '连接中'}</span>
        </span>
        <span data-testid="platform-badge" className="hidden xl:inline-flex items-center text-[10px] px-2 py-1 rounded-full glass-chip text-amber-800 font-semibold shrink-0">
          {platformLabel}
        </span>
      </div>

      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        <button
          type="button"
          data-testid="btn-weather"
          title={'当前天气：' + WEATHER_LABEL[weather] + '（点击切换，也会自动轮转）'}
          onClick={() => { playSound('click_pop'); setWeather(NEXT_WEATHER[weather]); }}
          className="glass-action text-[11px] sm:text-xs px-2 sm:px-2.5 py-1.5 rounded-full font-extrabold cursor-pointer"
        >
          <span>{WEATHER_ICON[weather]}</span><span className="hidden sm:inline ml-1">{WEATHER_LABEL[weather]}</span>
        </button>
        <button
          type="button"
          data-testid="btn-toggle-home"
          title={sceneMode === 'home' ? '返回阳光小镇' : '携带柯尔鸭回到温馨小家'}
          onClick={() => setSceneMode(sceneMode === 'home' ? 'town' : 'home')}
          className="glass-action text-[11px] sm:text-xs px-2 sm:px-2.5 py-1.5 rounded-full font-extrabold cursor-pointer"
        >
          <span>{sceneMode === 'home' ? '🌳' : '🏡'}</span><span className="hidden sm:inline ml-1">{sceneMode === 'home' ? '返回小镇' : '携宠回家'}</span>
        </button>
        <button type="button" data-testid="btn-open-gacha" title="金币盲盒 · 200 款皮肤与 300 款腰饰" onClick={() => { playSound('click_pop'); setActiveModal('gacha'); }} className="glass-action text-[11px] sm:text-xs px-2 sm:px-2.5 py-1.5 rounded-full font-extrabold cursor-pointer">
          <span>🎰</span><span className="hidden sm:inline ml-1">盲盒</span>
        </button>
        <button type="button" data-testid="btn-open-wardrobe" title="皮肤与配饰图鉴" onClick={() => { playSound('click_pop'); setActiveModal('wardrobe_v2'); }} className="glass-action text-[11px] sm:text-xs px-2 sm:px-2.5 py-1.5 rounded-full font-extrabold cursor-pointer">
          <span>✨</span><span className="hidden sm:inline ml-1">图鉴</span>
        </button>
        <button type="button" data-testid="btn-toggle-sound" title={soundEnabled ? '关闭音效' : '打开音效'} onClick={toggleSound} className="glass-action text-[11px] sm:text-xs px-2 sm:px-2.5 py-1.5 rounded-full font-bold cursor-pointer">
          <span>{soundEnabled ? '🔊' : '🔇'}</span><span className="hidden md:inline ml-1">{soundEnabled ? '音效开' : '音效关'}</span>
        </button>
        <button type="button" data-testid="btn-help" title="操作说明" onClick={() => { playSound('click_pop'); setActiveModal('help'); }} className="glass-action text-[11px] sm:text-xs px-2 sm:px-2.5 py-1.5 rounded-full font-bold cursor-pointer">
          <span>❓</span><span className="hidden md:inline ml-1">说明</span>
        </button>
      </div>
    </header>
  );
}

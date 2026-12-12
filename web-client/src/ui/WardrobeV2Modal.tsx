import { useMemo, useState } from 'react';
import {
  AVATAR_SKINS_V2,
  DUCK_SKINS_V2,
  RARITY_STYLE,
} from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import type { SkinPoolType, SkinRarity } from '../types/game';
import { playSound } from '../utils/audio';
import { SkinCanvasPreview } from './SkinCanvasPreview';
import { gameEventBus } from '../game/eventBus';

export function WardrobeV2Modal() {
  const user = useGameStore((s) => s.user);
  const ownedDucks = useGameStore((s) => s.ownedDucks);
  const ownedAvatars = useGameStore((s) => s.ownedAvatars);
  const equipV2Skin = useGameStore((s) => s.equipV2Skin);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [tab, setTab] = useState<SkinPoolType>('duck');
  const [themeFilter, setThemeFilter] = useState<string>('全部');
  const [rarityFilter, setRarityFilter] = useState<'全部' | SkinRarity>('全部');
  const [ownedFilter, setOwnedFilter] = useState<'all' | 'owned' | 'unowned'>('all');
  const [search, setSearch] = useState('');

  const allSkins = tab === 'duck' ? DUCK_SKINS_V2 : AVATAR_SKINS_V2;
  const ownedSet = useMemo(
    () => new Set(tab === 'duck' ? ownedDucks : ownedAvatars),
    [tab, ownedDucks, ownedAvatars]
  );
  const equippedId = tab === 'duck' ? user.duck_id : user.avatar_id;

  const themes = useMemo(() => {
    const uniq = Array.from(new Set(allSkins.map((s) => s.theme)));
    return ['全部', ...uniq];
  }, [allSkins]);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return allSkins.filter((s) => {
      if (themeFilter !== '全部' && s.theme !== themeFilter) return false;
      if (rarityFilter !== '全部' && s.rarity !== rarityFilter) return false;
      const isOwned = ownedSet.has(s.id);
      if (ownedFilter === 'owned' && !isOwned) return false;
      if (ownedFilter === 'unowned' && isOwned) return false;
      if (kw && !s.name.toLowerCase().includes(kw) && !s.theme.toLowerCase().includes(kw)) {
        return false;
      }
      return true;
    });
  }, [allSkins, themeFilter, rarityFilter, ownedFilter, search, ownedSet]);

  const handleTabSwitch = (next: SkinPoolType) => {
    playSound('click_pop');
    setTab(next);
    setThemeFilter('全部');
  };

  return (
    <div
      data-testid="modal-wardrobe-v2"
      className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-sky-100 via-amber-50 to-rose-100 border-b-2 border-amber-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">
              ✨ 200款全皮肤图鉴与衣橱
            </h2>
            <p className="text-[11px] sm:text-xs text-amber-800">
              100 款柯尔鸭 + 100 款人物造型，覆盖十大主题与五大稀有度，切换实时同步小镇与小家
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="btn-wardrobe-to-gacha"
              onClick={() => {
                playSound('click_pop');
                setActiveModal('gacha');
              }}
              className="btn-cute px-3 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-xs font-extrabold cursor-pointer"
            >
              🎰 去扭蛋
            </button>
            <button
              type="button"
              data-testid="close-modal"
              onClick={() => {
                playSound('click_pop');
                setActiveModal(null);
              }}
              className="w-8 h-8 rounded-full bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Pool Tabs & Filters */}
        <div className="px-5 py-3 bg-amber-50/80 border-b border-amber-200 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 mr-2">
            <button
              type="button"
              data-testid="wardrobe-tab-duck"
              onClick={() => handleTabSwitch('duck')}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer border transition ${
                tab === 'duck'
                  ? 'bg-amber-400 text-amber-950 border-amber-500'
                  : 'bg-white text-amber-900 border-amber-200 hover:bg-amber-100'
              }`}
            >
              🦆 柯尔鸭 ({ownedDucks.length}/{DUCK_SKINS_V2.length})
            </button>
            <button
              type="button"
              data-testid="wardrobe-tab-avatar"
              onClick={() => handleTabSwitch('avatar')}
              className={`px-3 py-1.5 rounded-full text-xs font-extrabold cursor-pointer border transition ${
                tab === 'avatar'
                  ? 'bg-rose-400 text-white border-rose-500'
                  : 'bg-white text-amber-900 border-amber-200 hover:bg-rose-50'
              }`}
            >
              👕 人物造型 ({ownedAvatars.length}/{AVATAR_SKINS_V2.length})
            </button>
          </div>

          <select
            data-testid="wardrobe-filter-theme"
            value={themeFilter}
            onChange={(e) => setThemeFilter(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-bold text-amber-950"
          >
            {themes.map((th) => (
              <option key={th} value={th}>
                主题：{th}
              </option>
            ))}
          </select>

          <select
            data-testid="wardrobe-filter-rarity"
            value={rarityFilter}
            onChange={(e) => setRarityFilter(e.target.value as '全部' | SkinRarity)}
            className="px-2.5 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-bold text-amber-950"
          >
            <option value="全部">稀有度：全部</option>
            <option value="N">N</option>
            <option value="R">R</option>
            <option value="SR">SR</option>
            <option value="SSR">SSR</option>
            <option value="UR">UR</option>
          </select>

          <select
            data-testid="wardrobe-filter-owned"
            value={ownedFilter}
            onChange={(e) => setOwnedFilter(e.target.value as 'all' | 'owned' | 'unowned')}
            className="px-2.5 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-bold text-amber-950"
          >
            <option value="all">状态：全部</option>
            <option value="owned">已拥有</option>
            <option value="unowned">未拥有</option>
          </select>

          <input
            type="text"
            data-testid="wardrobe-filter-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索名称或主题..."
            className="flex-1 min-w-[140px] px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-xs font-bold text-amber-950 focus:outline-none focus:ring-2 focus:ring-amber-400"
          />

          <span
            data-testid="wardrobe-count"
            className="text-xs font-extrabold text-amber-900 ml-auto tabular-nums"
          >
            匹配 {filtered.length} 款 · 已拥有 {ownedSet.size}/{allSkins.length}
          </span>
        </div>

        {/* Grid */}
        <div
          data-testid="wardrobe-grid"
          className="p-4 overflow-y-auto custom-scroll flex-1 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3 content-start"
        >
          {filtered.map((skin) => {
            const isOwned = ownedSet.has(skin.id);
            const isEquipped = equippedId === skin.id;
            const st = RARITY_STYLE[skin.rarity];
            return (
              <div
                key={skin.id}
                data-testid={`skin-card-${skin.id}`}
                className={`relative rounded-2xl p-2.5 border-2 bg-gradient-to-b ${st.bgClass} ${
                  isEquipped ? 'border-emerald-500 ring-2 ring-emerald-300' : st.borderClass
                } flex flex-col items-center gap-1 transition ${
                  isOwned ? '' : 'opacity-75 grayscale-[25%]'
                }`}
              >
                <span
                  className={`absolute top-1.5 left-1.5 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${st.badgeClass}`}
                >
                  {skin.rarity}
                </span>
                {isOwned && (
                  <span className="absolute top-1.5 right-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">
                    {isEquipped ? '穿戴中' : '已拥有'}
                  </span>
                )}
                <div className="mt-4">
                  <SkinCanvasPreview pool={tab} skinId={skin.id} width={82} height={78} />
                </div>
                <div className="text-xs font-extrabold text-amber-950 text-center truncate w-full">
                  {skin.name}
                </div>
                <div className="text-[10px] text-amber-700 truncate w-full text-center">
                  {skin.theme}
                </div>
                <button
                  type="button"
                  data-testid={`skin-action-${skin.id}`}
                  onClick={() => {
                    if (isOwned) {
                      if (tab === 'avatar') {
                        gameEventBus.emit('game:localProfilePreview', {
                          nickname: user.nickname,
                          avatarId: skin.id,
                          duckId: user.duck_id,
                        });
                      }
                      void equipV2Skin(tab, skin.id);
                    } else {
                      playSound('click_pop');
                      setActiveModal('gacha');
                    }
                  }}
                  className={`mt-1 w-full py-1 rounded-full text-[11px] font-extrabold cursor-pointer transition border ${
                    isEquipped
                      ? 'bg-emerald-500 text-white border-emerald-600'
                      : isOwned
                      ? 'bg-amber-300 hover:bg-amber-400 text-amber-950 border-amber-500'
                      : 'bg-slate-100 hover:bg-amber-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {isEquipped ? '✓ 已穿戴' : isOwned ? '穿戴' : '🔒 去扭蛋'}
                </button>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="col-span-full py-12 text-center text-sm font-bold text-amber-800">
              没有找到符合筛选条件的皮肤，试试清空关键词或切换筛选条件吧~
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

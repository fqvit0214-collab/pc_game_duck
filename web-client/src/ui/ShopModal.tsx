import { useState } from 'react';
import { getAvatarMeta, getDuckMeta, SHOP_ITEMS } from '../constants/catalog';
import { useGameStore } from '../store/useGameStore';
import type { ShopCategory } from '../types/game';
import { playSound } from '../utils/audio';

const TABS: Array<{ id: ShopCategory; label: string; emoji: string }> = [
  { id: 'bakery', label: '烘焙屋', emoji: '🥐' },
  { id: 'toyshop', label: '玩具屋', emoji: '🧸' },
  { id: 'duckshop', label: '鸭鸭工坊', emoji: '🦆' },
];

export function ShopModal() {
  const user = useGameStore((s) => s.user);
  const shopTab = useGameStore((s) => s.shopTab);
  const setShopTab = useGameStore((s) => s.setShopTab);
  const buyItem = useGameStore((s) => s.buyItem);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [buyingId, setBuyingId] = useState<string | null>(null);

  const avatar = getAvatarMeta(user.avatar_id);
  const duck = getDuckMeta(user.duck_id);
  const items = SHOP_ITEMS.filter((i) => i.category === shopTab);

  const handleBuy = async (itemId: string) => {
    setBuyingId(itemId);
    await buyItem(itemId);
    setBuyingId(null);
  };

  return (
    <div
      data-testid="modal-shop"
      className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-orange-100 to-amber-100 border-b-2 border-amber-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">🛍️ 童趣商业街</h2>
            <p className="text-xs text-amber-800">给柯尔鸭买美味零食和可爱玩具，提升饱食度与心情</p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="bg-white border-2 border-amber-300 rounded-full px-3.5 py-1 flex items-center gap-1.5 text-sm font-extrabold text-amber-950 tabular-nums shadow-sm">
              <img src="assets/items/item_gold_coin.png" alt="金币" className="w-5 h-5 object-contain" />
              <span data-testid="shop-coins">{user.coins}</span>
            </div>
            <button
              type="button"
              data-testid="close-modal"
              onClick={() => {
                playSound('click_pop');
                setActiveModal(null);
              }}
              className="w-8 h-8 rounded-full bg-white hover:bg-orange-200 border border-amber-300 text-amber-950 font-bold cursor-pointer transition"
            >
              ✕
            </button>
          </div>
        </div>

        {/* 3 Store Tabs */}
        <div className="px-5 pt-3 bg-amber-50/70 flex items-center gap-2 border-b border-amber-200">
          {TABS.map((t) => {
            const active = t.id === shopTab;
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`shop-tab-${t.id}`}
                onClick={() => {
                  playSound('click_pop');
                  setShopTab(t.id);
                }}
                className={`px-4 py-2 rounded-t-2xl text-xs sm:text-sm font-extrabold border-2 border-b-0 transition cursor-pointer ${
                  active
                    ? 'bg-gradient-to-b from-orange-300 to-amber-300 border-amber-400 text-amber-950 -mb-[1px] shadow-sm'
                    : 'bg-white/80 border-amber-200 text-amber-800 hover:bg-amber-50'
                }`}
              >
                {t.emoji} {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto custom-scroll grid grid-cols-1 sm:grid-cols-5 gap-4">
          {/* Left Character + Duck Status Preview */}
          <div className="sm:col-span-2 bg-gradient-to-b from-orange-50 to-amber-50 rounded-2xl border-2 border-amber-200 p-4 flex flex-col justify-between">
            <div className="flex items-end justify-center gap-2 h-40">
              <img src={avatar.asset} alt={avatar.label} className="h-36 object-contain drop-shadow" />
              <img src={duck.asset} alt={duck.label} className="h-24 object-contain drop-shadow" />
            </div>

            <div className="space-y-2.5 mt-3 bg-white/95 rounded-2xl p-3 border border-amber-200 shadow-sm">
              <div>
                <div className="flex justify-between text-xs font-extrabold text-amber-950 mb-1 tabular-nums">
                  <span>❤️ 心情</span>
                  <span>{user.mood} / 100</span>
                </div>
                <div className="h-2.5 bg-amber-100 rounded-full overflow-hidden shadow-inner">
                  <div
                    className="h-full bg-gradient-to-r from-rose-400 to-pink-400 rounded-full transition-all duration-300"
                    style={{ width: `${user.mood}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-xs font-extrabold text-amber-950 mb-1 tabular-nums">
                  <span>🍞 饱食度</span>
                  <span>{user.hunger} / 100</span>
                </div>
                <div className="h-2.5 bg-amber-100 rounded-full overflow-hidden shadow-inner">
                  <div
                    className="h-full bg-gradient-to-r from-sky-400 to-cyan-400 rounded-full transition-all duration-300"
                    style={{ width: `${user.hunger}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Product Grid (balanced 2-column grid) */}
          <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
            {items.map((item) => {
              const affordable = user.coins >= item.price;
              return (
                <div
                  key={item.id}
                  data-testid={`shop-item-${item.id}`}
                  className="bg-white rounded-2xl border-2 border-amber-200 hover:border-amber-300 p-3 flex flex-col justify-between gap-2.5 shadow-sm transition"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="w-14 h-14 rounded-2xl bg-gradient-to-b from-amber-50 to-orange-50 border border-amber-200 flex items-center justify-center shrink-0 p-1.5">
                      <img src={item.asset} alt={item.name} className="w-full h-full object-contain" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-amber-950 truncate">{item.name}</div>
                      <div className="text-[11px] text-amber-700 mt-0.5 leading-snug">{item.desc}</div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {item.hungerDelta > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-sky-50 text-sky-800 border border-sky-200 font-bold">
                            🍞 +{item.hungerDelta}
                          </span>
                        )}
                        {item.moodDelta > 0 && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold">
                            ❤️ +{item.moodDelta}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-amber-100">
                    <div className="flex items-center gap-1 text-xs font-extrabold text-amber-950 tabular-nums">
                      <img src="assets/items/item_gold_coin.png" alt="金币" className="w-4 h-4 object-contain" />
                      {item.price} 金币
                    </div>
                    <button
                      type="button"
                      disabled={buyingId === item.id}
                      data-testid={`btn-buy-${item.id}`}
                      onClick={() => void handleBuy(item.id)}
                      className={`btn-cute px-4 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${
                        affordable
                          ? 'bg-gradient-to-b from-orange-400 to-orange-500 text-white'
                          : 'bg-stone-200 text-stone-600'
                      }`}
                    >
                      {buyingId === item.id ? '购买中...' : '购买'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

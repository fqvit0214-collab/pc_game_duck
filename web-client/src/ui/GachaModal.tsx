import { WAIST_ITEMS } from '../../../game-server/src/waist';
import { WaistExamples, WaistIcon } from './WaistPreview';
import { usePrefs } from '../game/preferences';
import { useState } from 'react';
import {
  AVATAR_SKINS_V2,
  DUCK_SKINS_V2,
  GACHA_CONFIG_V2,
  RARITY_STYLE,
} from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import type { SkinPoolType } from '../types/game';
import { playSound } from '../utils/audio';
import { SkinCanvasPreview } from './SkinCanvasPreview';

export function GachaModal() {
  const user = useGameStore((s) => s.user);
  const wishing=usePrefs(s=>s.wishlist);
  const gachaPity = useGameStore((s) => s.gachaPity);
  const ownedDucks = useGameStore((s) => s.ownedDucks);
  const ownedAvatars = useGameStore((s) => s.ownedAvatars);
  const lastDraw = useGameStore((s) => s.lastGachaResults);
  const ownedWaist = useGameStore(s=>s.ownedWaist);
  const equippedWaist = useGameStore(s=>s.equippedWaist);
  const equipWaist = useGameStore(s=>s.equipWaist);
  const busy = useGameStore(s=>s.dealing);
  const openCollection = useGameStore(s=>s.openCollection);
  const lastGachaRefund = useGameStore((s) => s.lastGachaRefund);
  const pullGacha = useGameStore((s) => s.pullGacha);
  const equipV2Skin = useGameStore((s) => s.equipV2Skin);
  const claimBonusCoins = useGameStore((s) => s.claimBonusCoins);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const [pool, setPool] = useState<SkinPoolType>(()=>useGameStore.getState().collectionTab);
  const lastGachaResults = lastDraw[0]?.pool===pool ? lastDraw : [];
  const [pulling, setPulling] = useState(false);

  const ownedCount = pool==='waist' ? ownedWaist.length : pool === 'duck' ? ownedDucks.length : ownedAvatars.length;
  const totalCount = pool==='waist' ? WAIST_ITEMS.length : pool === 'duck' ? DUCK_SKINS_V2.length : AVATAR_SKINS_V2.length;

  const handlePull = async (count: 1 | 10) => {
    if (pulling) return;
    setPulling(true);
    try {
      await pullGacha(pool, count);
    } finally {
      setPulling(false);
    }
  };

  return (
    <div
      data-testid="modal-gacha"
      className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-amber-100 via-rose-50 to-purple-100 border-b-2 border-amber-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">
              🎁 小镇盲盒 · 皮肤与腰饰
            </h2>
            <p className="text-[11px] sm:text-xs text-amber-800">
              单抽 {GACHA_CONFIG_V2.single_cost} 金币 · 十连 {GACHA_CONFIG_V2.ten_cost} 金币（必出 SR+）· 三池共享 {GACHA_CONFIG_V2.pity_ssr_pulls} 抽保底 SSR/UR
            </p>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={() => {
              playSound('click_pop');
              setActiveModal(null);
            }}
            className="w-8 h-8 rounded-full bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Pool Switcher & Stats Bar */}
        <div className="px-5 py-3 bg-amber-50/75 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="gacha-pool-duck"
              onClick={() => {
                playSound('click_pop');
                setPool('duck');
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer border ${
                pool === 'duck'
                  ? 'bg-amber-400 text-amber-950 border-amber-500 shadow-sm'
                  : 'bg-white text-amber-900 border-amber-200 hover:bg-amber-100'
              }`}
            >
              🦆 柯尔鸭池 ({DUCK_SKINS_V2.length}款)
            </button>
            <button
              type="button"
              data-testid="gacha-pool-avatar"
              onClick={() => {
                playSound('click_pop');
                setPool('avatar');
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition cursor-pointer border ${
                pool === 'avatar'
                  ? 'bg-rose-400 text-white border-rose-500 shadow-sm'
                  : 'bg-white text-amber-900 border-amber-200 hover:bg-rose-50'
              }`}
            >
              👧 人物造型池 ({AVATAR_SKINS_V2.length}款)
            </button>
            <button type="button" data-testid="gacha-pool-waist" aria-pressed={pool==='waist'}
              onClick={()=>{playSound('click_pop');setPool('waist')}}
              className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition border ${pool==='waist'
                ? 'bg-emerald-700 text-white border-emerald-800' : 'bg-white text-emerald-900 border-emerald-300 hover:bg-emerald-50'}`}>
              腰饰盲盒 ({WAIST_ITEMS.length}款)
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
            <span
              data-testid="gacha-coins"
              className="px-2.5 py-1 rounded-full bg-white border border-amber-300 text-amber-950 tabular-nums"
            >
              🪙 {user.coins}
            </span>
            <span
              data-testid="gacha-pity"
              className="px-2.5 py-1 rounded-full bg-purple-100 border border-purple-300 text-purple-900 tabular-nums"
            >
              ⭐ 保底 {gachaPity}/{GACHA_CONFIG_V2.pity_ssr_pulls}
            </span>
            <span
              data-testid="gacha-collection"
              className="px-2.5 py-1 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-900 tabular-nums"
            >
              📚 已收集 {ownedCount}/{totalCount}
            </span>
            <button
              type="button"
              data-testid="btn-gacha-bonus"
              disabled={busy || pulling}
              onClick={async () => {
                setPulling(true);
                try { await claimBonusCoins(500); } finally { setPulling(false); }
              }}
              className="px-2.5 py-1 rounded-full bg-amber-200 hover:bg-amber-300 border border-amber-400 text-amber-950 cursor-pointer transition"
            >
              +500 体验金币
            </button>
          </div>
        </div>

        {/* Body: Pull controls + Results */}
        <div className="p-4 sm:p-5 overflow-y-auto custom-scroll flex-1 flex flex-col gap-4">
          {/* Rate & Refund Banner */}
          <div className="rounded-2xl bg-gradient-to-r from-amber-50 via-white to-purple-50 border border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900">
            <span>
              🎲 概率：<b>N 45%</b> · <b>R 30%</b> · <b>SR 16%</b> · <b>SSR 7%</b> · <b>UR 2%</b>
            </span>
            <span>
              {wishing?'重复装扮存为心愿值，可在衣橱兑换':'重复装扮返还金币'}　N +{GACHA_CONFIG_V2.duplicate_refund.N} / R +{GACHA_CONFIG_V2.duplicate_refund.R} / SR +{GACHA_CONFIG_V2.duplicate_refund.SR} / SSR +{GACHA_CONFIG_V2.duplicate_refund.SSR} / UR +{GACHA_CONFIG_V2.duplicate_refund.UR}
            </span>
          </div>

          {/* Pull Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={pulling || busy}
              data-testid="btn-gacha-single"
              onClick={() => void handlePull(1)}
              className="btn-cute px-6 py-2.5 rounded-2xl bg-gradient-to-b from-amber-200 to-amber-300 border-2 border-amber-500 text-amber-950 font-extrabold text-sm cursor-pointer disabled:opacity-60"
            >
              🎲 单抽一次（{GACHA_CONFIG_V2.single_cost} 🪙）
            </button>
            <button
              type="button"
              disabled={pulling || busy}
              data-testid="btn-gacha-ten"
              onClick={() => void handlePull(10)}
              className="btn-cute px-7 py-2.5 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 border-2 border-rose-500 text-white font-extrabold text-sm cursor-pointer disabled:opacity-60 shadow-md"
            >
              ✨ 十连抽（{GACHA_CONFIG_V2.ten_cost} 🪙 · 必出 SR+）
            </button>
            <button
              type="button"
              data-testid="btn-gacha-to-wardrobe"
              onClick={() => {
                playSound('click_pop');
                openCollection('wardrobe_v2',pool);
              }}
              className="btn-cute px-4 py-2.5 rounded-2xl bg-white hover:bg-amber-50 border-2 border-amber-300 text-amber-950 font-extrabold text-xs sm:text-sm cursor-pointer"
            >
              📖 {pool==='waist'?'配饰图鉴 · 300 款':'皮肤图鉴 · 200 款'}
            </button>
          </div>

          {/* Results Grid */}
          {lastGachaResults.length > 0 ? (
            <div data-testid="gacha-results" className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs font-extrabold text-amber-950">
                <span>🎉 本次扭蛋结果（共 {lastGachaResults.length} 件）</span>
                {lastGachaRefund > 0 && (
                  <span data-testid="gacha-refund-total" className="text-emerald-700">
                    ♻️ 重复款共返还 +{lastGachaRefund} 🪙
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {lastGachaResults.map((item, idx) => {
                  const st = RARITY_STYLE[item.skin.rarity];
                  const isEquipped =
                    item.pool === 'waist' ? equippedWaist === item.skin.id : item.pool === 'duck'
                      ? user.duck_id === item.skin.id
                      : user.avatar_id === item.skin.id;
                  return (
                    <div
                      key={`${item.skin.id}_${idx}`}
                      data-testid={`gacha-card-${idx}`}
                      className={`rounded-2xl p-2.5 border-2 bg-gradient-to-b ${st.bgClass} ${st.borderClass} flex flex-col items-center gap-1 relative shadow-sm`}
                    >
                      <span
                        className={`absolute top-1.5 left-1.5 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${st.badgeClass}`}
                      >
                        {item.skin.rarity}
                      </span>
                      <span
                        className={`absolute top-1.5 right-1.5 text-[10px] px-1.5 py-0.5 rounded-full font-extrabold ${
                          item.isNew
                            ? 'bg-emerald-500 text-white'
                            : 'bg-amber-200 text-amber-900'
                        }`}
                      >
                        {item.isNew ? 'NEW!' : item.credit ? `+${item.credit} 心愿` : `+${item.refund}🪙`}
                      </span>
                      <div className="mt-4">
                        {item.pool==='waist' ? <WaistIcon id={item.skin.id} size={76}/> : <SkinCanvasPreview
                          pool={item.pool}
                          skinId={item.skin.id}
                          width={76}
                          height={76}
                        />}
                      </div>
                      <div className="text-xs font-extrabold text-amber-950 text-center truncate w-full">
                        {item.skin.name}
                      </div>
                      <div className="text-[10px] text-amber-700">{item.skin.theme}</div>
                      <button
                        type="button"
                        data-testid={`btn-gacha-equip-${item.skin.id}`}
                        disabled={busy}
                        onClick={() => item.pool==='waist' ? void equipWaist(isEquipped?null:item.skin.id) : void equipV2Skin(item.pool, item.skin.id)}
                        className={`mt-1 w-full py-1 rounded-full text-[11px] font-extrabold cursor-pointer transition border ${
                          isEquipped
                            ? 'bg-emerald-500 text-white border-emerald-600'
                            : 'bg-amber-300 hover:bg-amber-400 text-amber-950 border-amber-500'
                        }`}
                      >
                        {item.pool==='waist' ? (isEquipped?'已挂上 · 摘下':'挂到腰间') : isEquipped ? '✓ 已穿戴' : '立即穿戴'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : pool==='waist' ? <WaistExamples/> : (
            <div className="rounded-2xl border-2 border-dashed border-amber-300/80 bg-amber-50/40 py-10 flex flex-col items-center justify-center gap-2 text-amber-800">
              <span className="text-4xl">🎁</span>
              <span className="text-sm font-bold">选择一个奖池，抽取鸭鸭皮肤、人物造型或腰饰。</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

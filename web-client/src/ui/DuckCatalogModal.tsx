import { DUCK_CATALOG } from '../constants/catalog';
import { getAnyDuckDisplay } from '../constants/catalogV2';
import { MAX_OUTING_DUCKS, useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { SkinCanvasPreview } from './SkinCanvasPreview';

export function DuckCatalogModal() {
  const user = useGameStore((s) => s.user);
  const switchDuck = useGameStore((s) => s.switchDuck);
  const toggleOutingDuck = useGameStore((s) => s.toggleOutingDuck);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const activeDuck = getAnyDuckDisplay(user.duck_id);
  const outingIds = user.duck_ids?.length ? user.duck_ids : [user.duck_id];

  return (
    <div
      data-testid="modal-duck"
      className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-amber-100 via-yellow-50 to-orange-100 border-b-2 border-amber-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">
              🦆 柯尔鸭图鉴与工坊（经典 10 款 + v2 100 款）
            </h2>
            <p className="text-xs text-amber-800">
              点击卡片切换领队鸭；点「跟随出行」最多带 {MAX_OUTING_DUCKS} 只鸭子一起上街，实时同步给同房好友
            </p>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={() => {
              playSound('click_pop');
              setActiveModal(null);
            }}
            className="w-8 h-8 rounded-full bg-white hover:bg-amber-200 border border-amber-300 text-amber-950 font-bold cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        <div className="p-4 overflow-y-auto custom-scroll grid grid-cols-2 sm:grid-cols-5 gap-3">
          {DUCK_CATALOG.map((duck) => {
            const isSelected = duck.id === user.duck_id;
            const isFollowing = outingIds.includes(duck.id);
            return (
              <div key={duck.id} className="relative">
                <button
                  type="button"
                  data-testid={'duck-card-' + duck.id}
                  onClick={() => void switchDuck(duck.id)}
                  className={
                    'relative w-full rounded-2xl p-2.5 pb-8 flex flex-col items-center gap-1 border-2 transition cursor-pointer ' +
                    (isSelected
                      ? 'bg-amber-100 border-amber-500 shadow-md ring-2 ring-amber-300'
                      : 'bg-white/95 border-amber-200 hover:bg-amber-50 hover:-translate-y-0.5')
                  }
                >
                  <span className="absolute top-1.5 left-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                    {duck.tag}
                  </span>
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-white text-[11px] font-bold flex items-center justify-center">
                      ✓
                    </span>
                  )}
                  <img
                    src={duck.asset}
                    alt={duck.label}
                    className="w-20 h-24 object-contain mt-3 drop-shadow-sm"
                  />
                  <span className="text-xs font-bold text-amber-950">{duck.label}</span>
                </button>
                {isSelected ? (
                  <span
                    data-testid={'duck-follow-' + duck.id}
                    className="absolute bottom-1.5 right-1.5 text-[10px] px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 font-extrabold border border-amber-500"
                  >
                    👑 领队
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid={'duck-follow-' + duck.id}
                    onClick={() => void toggleOutingDuck(duck.id)}
                    className={
                      'absolute bottom-1.5 right-1.5 text-[10px] px-2 py-0.5 rounded-full font-extrabold border cursor-pointer transition ' +
                      (isFollowing
                        ? 'bg-emerald-500 text-white border-emerald-600 hover:bg-emerald-600'
                        : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100')
                    }
                  >
                    {isFollowing ? '✓ 跟随中' : '＋ 跟随'}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 bg-amber-50 border-t-2 border-amber-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <SkinCanvasPreview pool="duck" skinId={user.duck_id} width={40} height={40} />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm text-amber-950 font-semibold truncate">
                当前领队：<span className="text-amber-700 font-bold">{activeDuck.label}</span> · {activeDuck.desc}
              </div>
              <div data-testid="outing-team" className="text-[11px] text-amber-800 font-semibold mt-0.5 flex flex-wrap items-center gap-1">
                <span>
                  出行队伍 {outingIds.length}/{MAX_OUTING_DUCKS}：
                </span>
                {outingIds.map((id, index) => (
                  <span
                    key={id}
                    className="px-1.5 py-0.5 rounded-full bg-white border border-amber-300 text-amber-950"
                  >
                    {index === 0 ? '👑 ' : ''}
                    {getAnyDuckDisplay(id).label}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playSound('click_pop');
                setActiveModal('gacha');
              }}
              className="btn-cute px-3.5 py-2 rounded-full bg-rose-100 hover:bg-rose-200 border border-rose-300 text-rose-950 text-xs font-extrabold cursor-pointer"
            >
              🎰 抽100款鸭皮肤
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('click_pop');
                setActiveModal('wardrobe_v2');
              }}
              className="btn-cute px-3.5 py-2 rounded-full bg-purple-100 hover:bg-purple-200 border border-purple-300 text-purple-950 text-xs font-extrabold cursor-pointer"
            >
              ✨ 皮肤与配饰图鉴
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('click_pop');
                setActiveModal(null);
              }}
              className="btn-cute px-5 py-2 rounded-full bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-sm font-bold cursor-pointer"
            >
              带着它们出发
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

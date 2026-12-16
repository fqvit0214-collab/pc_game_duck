import { useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { getWildDuckInfo, showWildBubble } from '../game/three3d/actors/wildDucklings3d';
import { playSound } from '../utils/audio';

export function WildDuckDialogModal() {
  const wildDuckId = useGameStore((s) => s.wildDuckId);
  const ownedDucks = useGameStore((s) => s.ownedDucks);
  const closeWildDuckDialog = useGameStore((s) => s.closeWildDuckDialog);
  const adoptWildDuck = useGameStore((s) => s.adoptWildDuck);
  const [reply, setReply] = useState<string | null>(null);
  const info = wildDuckId ? getWildDuckInfo(wildDuckId) : null;
  if (!info) return null;
  const owned = ownedDucks.includes(info.skinId);

  const ask = (text: string) => {
    playSound('click_pop');
    setReply(text);
    showWildBubble(info.id, text.length > 26 ? text.slice(0, 25) + '…' : text);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-3" onClick={closeWildDuckDialog}>
      <div
        data-testid="wild-dialog"
        className="w-full max-w-md rounded-3xl bg-amber-50 border-4 border-amber-300 shadow-2xl p-5 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-base font-extrabold text-amber-950">🐣 {info.name}·鸭鸭宝宝</div>
            <div className="text-[11px] text-amber-700 font-semibold">{info.skinLabel}·野外迷路的小家伙</div>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={closeWildDuckDialog}
            className="px-2.5 py-1 rounded-full bg-white border-2 border-amber-300 text-amber-800 font-extrabold text-xs cursor-pointer"
          >
            下次再说
          </button>
        </div>
        <div className="rounded-2xl bg-white border-2 border-amber-200 px-3.5 py-2.5 text-sm text-amber-950 font-semibold leading-relaxed">
          {reply ?? '嘎……你是来接我回家的吗？我会自己吃饭、自己游泳，还会排成一列跟在你身后！'}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-testid="wild-topic-hi" onClick={() => ask('嘎嘎！你好呀！我等你好久啦～')} className="px-3 py-1.5 rounded-full bg-white border-2 border-amber-300 text-amber-900 font-extrabold text-xs cursor-pointer">打招呼</button>
          <button type="button" data-testid="wild-topic-feed" onClick={() => ask('（啄啄啄）面包屑真好吃！跟你回家一定天天有吃的！')} className="px-3 py-1.5 rounded-full bg-white border-2 border-amber-300 text-amber-900 font-extrabold text-xs cursor-pointer">喂小面包</button>
          <button type="button" data-testid="wild-topic-skill" onClick={() => ask('我会游泳、会排队、还会卖萌！不信你带我出行试试～')} className="px-3 py-1.5 rounded-full bg-white border-2 border-amber-300 text-amber-900 font-extrabold text-xs cursor-pointer">问它会什么</button>
        </div>
        <button
          type="button"
          data-testid="wild-adopt"
          disabled={owned}
          onClick={adoptWildDuck}
          className={owned
            ? 'w-full px-3 py-2 rounded-2xl bg-amber-100 border-2 border-amber-200 text-amber-500 font-extrabold text-sm'
            : 'w-full px-3 py-2 rounded-2xl bg-amber-400 border-2 border-amber-500 text-amber-950 font-extrabold text-sm cursor-pointer hover:bg-amber-300'}
        >
          {owned ? '已是家人·去鸭鸭图鉴带它出行' : '🏠 领回家'}
        </button>
      </div>
    </div>
  );
}

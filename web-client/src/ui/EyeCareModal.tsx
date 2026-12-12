import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';

export function EyeCareModal() {
  const minutes = useGameStore((s) => s.eyeCareMinutes);
  const dismissEyeCare = useGameStore((s) => s.dismissEyeCare);

  if (!minutes) return null;

  return (
    <div
      data-testid="modal-eyecare"
      className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-sm p-6 text-center space-y-3">
        <div className="text-4xl">👀🦆</div>
        <h3 className="text-lg font-extrabold text-amber-950">护眼休息时间到啦！</h3>
        <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
          你已经在鸭鸭小镇玩了 {minutes} 分钟啦。和小鸭一起站起来伸个懒腰、看看远方绿色植物休息几分钟吧！
        </p>
        <button
          type="button"
          onClick={() => {
            playSound('click_pop');
            dismissEyeCare();
          }}
          className="btn-cute px-6 py-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-emerald-950 text-sm font-bold cursor-pointer"
        >
          休息好啦，继续玩
        </button>
      </div>
    </div>
  );
}

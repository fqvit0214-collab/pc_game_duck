import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';

const GUIDE_ITEMS = [
  { icon: '🚶', title: '点击散步与跟随', desc: '点击地图任意空地或使用 WASD / 方向键漫步，柯尔鸭会沿你的足迹摇摆跟随。' },
  { icon: '🎭', title: '5 页签表情动作与双人联动', desc: '底部表情动作栏支持人物 8 表情/7 动作、柯尔鸭 8 表情/7 动作与 4 种双人联动，实时同步同房好友。' },
  { icon: '🎰', title: '200 款皮肤扭蛋与图鉴', desc: '顶部「扭蛋」「200图鉴」覆盖 100 款柯尔鸭 + 100 款人物造型，单抽 50/十连 450 金币（必出 SR+，30 抽保底 SSR/UR）。' },
  { icon: '🏡', title: '携宠回家与自由装修', desc: '点击「携宠回家」或小镇「我的温馨小屋」进入室内，支持 3 光照、4 墙纸、4 地板与 24 件可交互家具自由摆放并自动保存。' },
  { icon: '🛍️', title: '商业街与游乐场小游戏', desc: '逛街买零食玩具提升饱食度与心情，在欢乐游乐场玩 20 秒接美食赢取金币。' },
  { icon: '🛡️', title: '儿童安全社交', desc: '全程禁用自由公屏输入，仅支持预设可爱表情气泡、好友码加好友与一键传送。' },
];

export function HelpModal() {
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  return (
    <div
      data-testid="modal-help"
      className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-lg overflow-hidden">
        <div className="px-5 py-3 bg-gradient-to-r from-sky-100 via-cyan-50 to-amber-50 border-b-2 border-amber-200 flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">📖 鸭鸭小镇游玩指南</h2>
            <p className="text-xs text-amber-800">支持 Windows / macOS / iOS / 微信小程序多端联机</p>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={() => {
              playSound('click_pop');
              setActiveModal(null);
            }}
            className="w-8 h-8 rounded-full bg-white hover:bg-amber-100 border border-amber-300 text-amber-950 font-bold cursor-pointer transition"
          >
            ✕
          </button>
        </div>

        <div className="p-3.5 sm:p-4 space-y-2">
          {GUIDE_ITEMS.map((item) => (
            <div
              key={item.title}
              className="flex items-start gap-3 rounded-2xl bg-white/90 border border-amber-200/90 px-3.5 py-2 shadow-sm"
            >
              <span className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-base shrink-0">
                {item.icon}
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-amber-950">{item.title}</div>
                <div className="text-[11px] sm:text-xs text-amber-800 leading-relaxed mt-0.5">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-2.5 bg-amber-50/90 border-t-2 border-amber-200 flex justify-end">
          <button
            type="button"
            data-testid="btn-help-ok"
            onClick={() => {
              playSound('click_pop');
              setActiveModal(null);
            }}
            className="btn-cute px-6 py-2 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 border border-amber-500 text-amber-950 text-sm font-extrabold cursor-pointer"
          >
            我知道啦
          </button>
        </div>
      </div>
    </div>
  );
}

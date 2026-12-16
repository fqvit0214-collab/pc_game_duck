import { useState } from 'react';
import { StudyDesk } from '../market/StudyDesk';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';

import { TravelSettings } from './TravelDesk';
import { DisplaySettings } from './DisplaySettings';

const GUIDE_ITEMS = [
  { icon: '🛍️', title: '逛街与试用', desc: '靠近店铺按 F，或点「逛街」查找十张地图的 19 个柜台。先试戴或试用，确认价格再购买。去游乐场玩小游戏可赚金币。' },
  { icon: '🎒', title: '随身背包', desc: '食物可自己吃、喂鸭鸭或打包。拖动快捷栏的食物到人物或鸭鸭身上也能吃。第一口前移动可取消。玩具可反复拿出来玩。' },
  { icon: '🏮', title: '开灯吃面包', desc: '在鸭鸭工坊买盏小夜灯，点「去布置」选好位置，点「放这里」后开灯。在家里打开背包，挑个餐包喂鸭鸭。点摆件可移动或收起。' },
  { icon: '✉️', title: '从一封信开始', desc: '点鸭鸭带路向邮差接信，再去农场、春坡。主镇喷泉合影、农场播种和春坡野餐各有一件纪念品。后七站依靠邮戳开放。' },
  { icon: '🎵', title: '和伙伴一起玩', desc: '两人开启双人同行后，点同房伙伴发出邀请。双方同意后可以跟随、合照或轮流演奏。按 Esc 或离开窗口即可结束。' },
  { icon: '🌸', title: '春樱节与心愿兑换', desc: '开启春日试点后在春坡拍照领取限定卡。开启心愿兑换后，重复装扮折为等额心愿值，可以在衣橱兑换新款或转回金币。' },
  { icon: '🚶', title: '点击散步与跟随', desc: '点击地图任意空地或使用 WASD / 方向键漫步，柯尔鸭会沿你的足迹摇摆跟随。' },
  { icon: '🎭', title: '5 页签表情动作与双人联动', desc: '底部表情动作栏支持人物 8 表情/7 动作、柯尔鸭 8 表情/7 动作与 4 种双人联动，实时同步同房好友。' },
  { icon: '🎰', title: '盲盒和腰饰', desc: '点「盲盒」选择鸭鸭、人物或腰饰。单抽 50 金币，十连 450 金币必出 SR+，三池共享 30 抽保底。到「图鉴」的腰饰页可试戴 300 款配饰。一次挂一件，换衣时保留，点已戴款可摘下。' },
  { icon: '🏡', title: '携宠回家与自由装修', desc: '点击「携宠回家」或小镇「我的温馨小屋」进入室内，支持 3 光照、4 墙纸、4 地板与 24 件可交互家具自由摆放并自动保存。' },
  { icon: '🛡️', title: '儿童安全社交', desc: '全程禁用自由公屏输入，仅支持预设可爱表情气泡、好友码加好友与一键传送。' },
];

export function HelpModal() {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const [study,openStudy] = useState(false);

  return (
    <div
      data-testid="modal-help"
      className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
        <div className="px-5 py-3 bg-gradient-to-r from-sky-100 via-cyan-50 to-amber-50 border-b-2 border-amber-200 flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">📖 鸭鸭小镇游玩指南</h2>
            <p className="text-xs text-amber-800">旅行版 · 按 M 打开回忆录，按 P 取景，按 V 切换视角</p>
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

        {study ? <StudyDesk close={() => openStudy(false)}/> : <>
        <button type="button" data-testid="study-open" className="m-3 px-4 py-2 rounded-xl bg-emerald-800 text-white font-bold text-sm" onClick={() => openStudy(true)}>本机试玩与回访</button>
        <DisplaySettings />
        <TravelSettings />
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
        </>}
      </div>
    </div>
  );
}

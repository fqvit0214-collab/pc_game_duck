import { useState } from 'react';
import { useGameStore } from '../store/useGameStore';
import { NPC_DEFS, WEATHER_NPC_LINE, showNpcBubble, waveNpc } from '../game/three3d/actors/npcs3d';
import { getMapDef } from '../game/maps/mapConfigs';
import { retained } from '../game/maps/guide';
import { advanceTrip, tripStage } from '../game/maps/diary';
import { gameEventBus } from '../game/eventBus';
import { playSound } from '../utils/audio';

export function NpcDialogModal() {
  const npcDialogId = useGameStore((s) => s.npcDialogId);
  const weather = useGameStore((s) => s.weather);
  const closeNpcDialog = useGameStore((s) => s.closeNpcDialog);
  const [reply, setReply] = useState<string | null>(null);
  const mapId=useGameStore(s=>s.currentMap);
  const defs=mapId==='town' ? NPC_DEFS : getMapDef(mapId).npcs;
  const npc = defs.find((n) => n.id === npcDialogId);
  if (!npc) return null;

  const ask = (label: string, text: string, emote?: 'wave' | 'hearts') => {
    playSound('click_pop');
    setReply(text);
    if (npc.id==='npc_postman' && label==='看看脚印') gameEventBus.emit('game:poolTrail',undefined);
    showNpcBubble(npc.id, text.length > 26 ? text.slice(0, 25) + '…' : text);
    if (emote === 'wave') waveNpc(npc.id);
    if (emote === 'hearts') waveNpc(npc.id);
  };

  const stage=tripStage();
  const wet=weather==='rain'||weather==='storm';
  const letterAction = npc.id==='npc_postman' && stage==='ready' ? '接下沾了花粉的信'
    : npc.id==='npc_m3_scare' && stage==='farm' ? '寻找樱花便签'
    : npc.id==='npc_m2_granny' && stage==='park' ? '交给奶奶' : null;
  const takeLetter=()=>{
    if(stage==='ready' && advanceTrip('ready')){
      ask('', wet?'雨来了！过了农场的木桥，去东边的干草篮找便签吧。':'领队鸭闻到了向日葵的香味！去农场过木桥，找稻草人问问吧。','wave');
      gameEventBus.emit('game:tripHint',{kind:'letter'});
    } else if(stage==='farm'){
      if(wet && !retained('npc_m3_scare')) ask('','雨来了！便签藏在木桥东头的干草篮里，点一下篮子就好。');
      else if(advanceTrip('farm')){
        ask('','鸭鸭找到了带樱花的便签，快去春坡交给花见奶奶！','hearts');
        gameEventBus.emit('game:tripHint',{kind:'clue'});
      }
    } else if(stage==='park' && advanceTrip('park')){
      ask('',wet?'是我的信呀！到花见茶亭檐下的餐垫一起野餐吧。':'是我的信呀！快带鸭鸭去树荫下点格纹垫，收下纪念明信片吧。','hearts');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-3" onClick={closeNpcDialog}>
      <div
        data-testid="npc-dialog"
        className="w-full max-w-md rounded-3xl bg-amber-50 border-4 border-amber-300 shadow-2xl p-5 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-base font-extrabold text-amber-950">{npc.name}</div>
            <div className="text-[11px] text-amber-700 font-semibold">{npc.title}</div>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={closeNpcDialog}
            className="px-2.5 py-1 rounded-full bg-white border-2 border-amber-300 text-amber-800 font-extrabold text-xs cursor-pointer"
          >
            告别
          </button>
        </div>
        <div className="rounded-2xl bg-white border-2 border-amber-200 px-3.5 py-2.5 text-sm text-amber-950 font-semibold leading-relaxed">
          {reply ?? npc.greeting}
        </div>
        <div className="flex flex-wrap gap-2">
          {letterAction && <button type="button" data-testid="trip-next" onClick={takeLetter}
            className="px-3 py-1.5 rounded-full bg-emerald-100 border-2 border-emerald-400 text-emerald-950 text-xs font-extrabold cursor-pointer">
            ✉ {letterAction}
          </button>}
          {npc.topics.map((topic) => (
            <button
              key={topic.label}
              type="button"
              data-testid={'npc-topic-' + topic.label}
              onClick={() => ask(topic.label, topic.dynamic === 'weather' ? WEATHER_NPC_LINE[weather] : topic.reply, topic.emote)}
              className="px-3 py-1.5 rounded-full bg-amber-200 hover:bg-amber-300 border-2 border-amber-400 text-amber-950 text-xs font-extrabold cursor-pointer"
            >
              {topic.label}
            </button>
          ))}
          <button
            type="button"
            data-testid="npc-wave"
            onClick={() => { waveNpc(npc.id); playSound('quack'); setReply('（' + npc.name + ' 朝你挥了挥手）'); }}
            className="px-3 py-1.5 rounded-full bg-sky-200 hover:bg-sky-300 border-2 border-sky-400 text-sky-950 text-xs font-extrabold cursor-pointer"
          >
            👋 挥挥手
          </button>
        </div>
        <div className="text-[10px] text-amber-600 font-semibold">靠近 NPC 点击即可交谈；话题回复会显示在 NPC 头顶气泡里。</div>
      </div>
    </div>
  );
}

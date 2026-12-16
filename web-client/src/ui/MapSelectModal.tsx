import { useGameStore } from '../store/useGameStore';
import { MAP_DEFS } from '../game/maps/mapConfigs';
import { regions } from '../game/maps/regions';
import { usePrefs } from '../game/preferences';
import { access,useBook } from '../game/maps/passport';
import { playSound } from '../utils/audio';

export function MapSelectModal() {
  const setActiveModal = useGameStore((s) => s.setActiveModal);
  const setCurrentMap = useGameStore((s) => s.setCurrentMap);
  const currentMap = useGameStore((s) => s.currentMap);
  const user = useGameStore((s) => s.user);
  const showToast = useGameStore((s) => s.showToast);
  const book=useBook(user.id);
  const story=usePrefs(s=>s.story);
  const level=access(book,user.coins,user.mood,story);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/35 p-3" onClick={() => setActiveModal(null)}>
      <div data-testid="map-select" className="w-full max-w-lg rounded-3xl bg-amber-50 border-4 border-amber-300 shadow-2xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-base font-extrabold text-amber-950">旅行地图 · 邮戳 {Object.keys(book.stamps).length} / 7</div>
            <div className="text-[11px] text-amber-700 font-semibold">{story?'已开放 '+Math.min(10,level)+' 地 · '+(level<4?'完成野餐开启海岸':level<10?'收集上一站邮戳开启下一站':'十地皆可回访'):'已解锁至 Lv.'+level}</div>
          </div>
          <button type="button" data-testid="close-modal" onClick={() => setActiveModal(null)} className="px-2.5 py-1 rounded-full bg-white border-2 border-amber-300 text-amber-800 font-extrabold text-xs cursor-pointer">关闭</button>
        </div>
        <div className="grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto">
          {MAP_DEFS.map((m) => {
            const locked = level < m.unlockLevel;
            const state = !m.implemented ? '规划中' : locked ? (story?(m.unlockLevel===4?'完成首次野餐':'收集上一站邮戳'):'Lv.' + m.unlockLevel + ' 解锁') : m.id === currentMap ? '当前' : '可前往';
            return (
              <button
                key={m.id}
                type="button"
                data-testid={'map-pick-' + m.id}
                onClick={() => {
                  playSound('click_pop');
                  if (!m.implemented) { showToast('🚧 ' + m.name + ' 仍在规划中，敬请期待！'); return; }
                  if (locked) { showToast(story?(m.unlockLevel===4?'完成花粉信野餐后开放':'先收集上一站邮戳'):'需要 Lv.'+m.unlockLevel+' 解锁'); return; }
                  setCurrentMap(m.id);
                }}
                className={m.id === currentMap
                  ? 'rounded-2xl border-2 border-amber-500 bg-amber-200 px-3 py-2 text-left'
                  : 'rounded-2xl border-2 border-amber-200 bg-white px-3 py-2 text-left cursor-pointer hover:bg-amber-100'}
              >
                <div className="text-sm font-extrabold text-amber-950">{m.emoji} {m.name}</div>
                <div className="text-[10px] font-bold text-amber-700">{state}
                  {regions[m.id] && <span style={{color:regions[m.id].color}} className="ml-2">{book.stamps[m.id]?'✓ '+regions[m.id].stamp+' · '+book.stamps[m.id]:'待收集 · '+regions[m.id].stamp+'邮戳'}</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

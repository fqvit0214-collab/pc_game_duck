import { useEffect, useState } from 'react';
import { getV2ActionOptions, V2_ACTION_TABS } from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import type { V2ActionKind } from '../types/game';

export function V2EmotePanel() {
  const sceneMode = useGameStore((s) => s.sceneMode);
  const decorateMode = useGameStore((s) => s.decorateMode);
  const activeTab = useGameStore((s) => s.activeV2ActionTab);
  const setActiveTab = useGameStore((s) => s.setActiveV2ActionTab);
  const triggerV2Action = useGameStore((s) => s.triggerV2Action);
  const [expanded, setExpanded] = useState(false);
  const [recentKey, setRecentKey] = useState<string | null>(null);
  const options = getV2ActionOptions(activeTab);

  useEffect(() => {
    if (!recentKey) return;
    const timer = window.setTimeout(() => setRecentKey(null), 900);
    return () => window.clearTimeout(timer);
  }, [recentKey]);

  const handleActionClick = (kind: V2ActionKind, id: string) => {
    triggerV2Action(kind, id);
    setRecentKey(`${kind}:${id}`);
  };

  if (sceneMode === 'home' && decorateMode) return null;

  return (
    <div data-testid="v2-emote-panel" className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 max-w-[min(490px,calc(100vw-24px))] ${sceneMode === 'home' ? 'bottom-[10px]' : 'bottom-[88px]'}`}>
      <button type="button" data-testid="btn-toggle-v2-emote" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="glass-action rounded-full px-3.5 py-1.5 text-[11px] font-extrabold text-amber-950 shadow cursor-pointer">
        {expanded ? '🎭 收起动作' : '🎭 表情与动作'}
      </button>
      {expanded && (
        <div className="glass-panel rounded-2xl px-2.5 py-2 flex flex-col gap-1.5 w-full max-w-[min(480px,calc(100vw-24px))]">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
            {V2_ACTION_TABS.map((tab) => (
              <button key={tab.id} type="button" data-testid={`v2-tab-${tab.id}`} onClick={() => setActiveTab(tab.id)} className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold whitespace-nowrap transition cursor-pointer shrink-0 ${tab.id === activeTab ? 'tab-active' : 'tab-idle'}`}>
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>
          <div data-testid="v2-action-buttons" className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {options.map((opt) => {
              const key = `${activeTab}:${opt.id}`;
              return (
                <button key={opt.id} type="button" data-testid={`v2-action-${activeTab}-${opt.id}`} onClick={() => handleActionClick(activeTab, opt.id)} className={`btn-cute px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap flex items-center gap-1 shrink-0 cursor-pointer border ${recentKey === key ? 'action-active' : 'action-idle'}`}>
                  <span>{opt.icon}</span><span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { getV2ActionOptions, V2_ACTION_TABS } from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import type { V2ActionKind } from '../types/game';

export function V2EmotePanel() {
  const sceneMode = useGameStore((s) => s.sceneMode);
  const decorateMode = useGameStore((s) => s.decorateMode);
  const activeTab = useGameStore((s) => s.activeV2ActionTab);
  const setActiveTab = useGameStore((s) => s.setActiveV2ActionTab);
  const triggerV2Action = useGameStore((s) => s.triggerV2Action);

  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [recentKey, setRecentKey] = useState<string | null>(null);

  const options = getV2ActionOptions(activeTab);

  const handleActionClick = (kind: V2ActionKind, id: string) => {
    triggerV2Action(kind, id);
    const key = `${kind}:${id}`;
    setRecentKey(key);
    window.setTimeout(() => {
      setRecentKey((cur) => (cur === key ? null : cur));
    }, 900);
  };

  if (sceneMode === 'home' && decorateMode) {
    return null;
  }

  return (
    <div
      data-testid="v2-emote-panel"
      className={`pointer-events-auto absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-1 max-w-[min(490px,calc(100vw-24px))] ${
        sceneMode === 'home'
          ? 'bottom-[10px]'
          : 'bottom-[96px]'
      }`}
    >
      {/* Mobile / short-viewport toggle pill */}
      <button
        type="button"
        data-testid="btn-toggle-v2-emote"
        onClick={() => setMobileExpanded((v) => !v)}
        className="md:hidden show-short-viewport glass-panel rounded-full px-3 py-1 text-[11px] font-extrabold text-amber-950 shadow cursor-pointer"
      >
        {mobileExpanded ? '🎭 收起表情动作' : '🎭 表情与动作'}
      </button>

      {/* Main 5-tab panel: always visible on md+ tall viewports, toggleable on narrow/short */}
      <div
        className={`${
          mobileExpanded ? 'flex' : 'hidden md:flex hide-short-viewport'
        } glass-panel rounded-2xl px-2 py-1.5 flex-col gap-1 w-full max-w-[min(480px,calc(100vw-24px))]`}
      >
        {/* 5 Category Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
          {V2_ACTION_TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`v2-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold whitespace-nowrap transition cursor-pointer shrink-0 ${
                  active
                    ? 'bg-gradient-to-b from-amber-300 to-amber-400 text-amber-950 border border-amber-500 shadow-sm'
                    : 'bg-amber-50/80 text-amber-900 border border-amber-200/80 hover:bg-amber-100'
                }`}
              >
                {tab.icon} {tab.label}
              </button>
            );
          })}
        </div>

        {/* Action Buttons for Selected Tab */}
        <div
          data-testid="v2-action-buttons"
          className="flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {options.map((opt) => {
            const key = `${activeTab}:${opt.id}`;
            const isActive = recentKey === key;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`v2-action-${activeTab}-${opt.id}`}
                onClick={() => handleActionClick(activeTab, opt.id)}
                className={`btn-cute px-2 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap flex items-center gap-1 shrink-0 cursor-pointer border ${
                  isActive
                    ? 'bg-amber-200 border-amber-500 text-amber-950 scale-95'
                    : 'bg-white/95 hover:bg-amber-50 border-amber-200/90 text-amber-950'
                }`}
              >
                <span>{opt.icon}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import { useGameStore } from '../store/useGameStore';

export function ToastBanner() {
  const toast = useGameStore((s) => s.toast);
  if (!toast) return null;

  return (
    <div className="pointer-events-none fixed top-[42px] left-1/2 z-50">
      <div
        key={toast.id}
        data-testid="toast-message"
        className="toast-anim glass-panel px-3.5 py-1.5 rounded-full text-xs font-extrabold text-amber-950 whitespace-nowrap"
      >
        {toast.message}
      </div>
    </div>
  );
}

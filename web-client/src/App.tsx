import { useEffect } from 'react';
import { PhaserGame } from './game/PhaserGame';
import { useGameStore } from './store/useGameStore';
import { AvatarModal } from './ui/AvatarModal';
import { DuckCatalogModal } from './ui/DuckCatalogModal';
import { EyeCareModal } from './ui/EyeCareModal';
import { FriendsModal } from './ui/FriendsModal';
import { HelpModal } from './ui/HelpModal';
import { HudOverlay } from './ui/HudOverlay';
import { MiniGameModal } from './ui/MiniGameModal';
import { PlayerPopupCard } from './ui/PlayerPopupCard';
import { ShopModal } from './ui/ShopModal';
import { ToastBanner } from './ui/ToastBanner';
import { TopBar } from './ui/TopBar';

export function App() {
  const activeModal = useGameStore((s) => s.activeModal);
  const bootstrap = useGameStore((s) => s.bootstrap);
  const setEyeCareMinutes = useGameStore((s) => s.setEyeCareMinutes);

  useEffect(() => {
    void bootstrap();
    if (window.electronAPI?.onEyeCareReminder) {
      return window.electronAPI.onEyeCareReminder((payload) => {
        setEyeCareMinutes(payload?.minutes || 45);
      });
    }
    return undefined;
  }, [bootstrap, setEyeCareMinutes]);

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-[#a8dc88]">
      <TopBar />
      <main className="relative flex-1 w-full overflow-hidden">
        <PhaserGame />
        <HudOverlay />
      </main>

      {activeModal === 'avatar' && <AvatarModal />}
      {activeModal === 'duck' && <DuckCatalogModal />}
      {activeModal === 'friends' && <FriendsModal />}
      {activeModal === 'shop' && <ShopModal />}
      {activeModal === 'minigame' && <MiniGameModal />}
      {activeModal === 'help' && <HelpModal />}

      <PlayerPopupCard />
      <EyeCareModal />
      <ToastBanner />
    </div>
  );
}

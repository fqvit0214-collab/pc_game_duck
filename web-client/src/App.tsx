import { useEffect } from 'react';
import { Town3DView } from './game/Town3DView';
import { useGameStore } from './store/useGameStore';
import { AvatarModal } from './ui/AvatarModal';
import { DuckCatalogModal } from './ui/DuckCatalogModal';
import { EyeCareModal } from './ui/EyeCareModal';
import { FriendsModal } from './ui/FriendsModal';
import { GachaModal } from './ui/GachaModal';
import { HelpModal } from './ui/HelpModal';
import { HomeSceneView } from './ui/HomeSceneView';
import { HudOverlay } from './ui/HudOverlay';
import { MiniGameModal } from './ui/MiniGameModal';
import { PlayerPopupCard } from './ui/PlayerPopupCard';
import { ShopModal } from './ui/ShopModal';
import { ToastBanner } from './ui/ToastBanner';
import { TopBar } from './ui/TopBar';
import { WardrobeV2Modal } from './ui/WardrobeV2Modal';

export function App() {
  const activeModal = useGameStore((s) => s.activeModal);
  const sceneMode = useGameStore((s) => s.sceneMode);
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
        <div className={sceneMode === 'home' ? 'absolute inset-0 invisible pointer-events-none' : 'w-full h-full'}>
          <Town3DView />
        </div>
        {sceneMode === 'home' && <HomeSceneView />}
        <HudOverlay />
      </main>

      {activeModal === 'avatar' && <AvatarModal />}
      {activeModal === 'duck' && <DuckCatalogModal />}
      {activeModal === 'friends' && <FriendsModal />}
      {activeModal === 'shop' && <ShopModal />}
      {activeModal === 'minigame' && <MiniGameModal />}
      {activeModal === 'help' && <HelpModal />}
      {activeModal === 'gacha' && <GachaModal />}
      {activeModal === 'wardrobe_v2' && <WardrobeV2Modal />}

      <PlayerPopupCard />
      <EyeCareModal />
      <ToastBanner />
    </div>
  );
}

import {useStage} from './market/session';
import {MarketControls} from './market/Controls';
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
import { NpcDialogModal } from './ui/NpcDialogModal';
import { WildDuckDialogModal } from './ui/WildDuckDialogModal';
import { MapSelectModal } from './ui/MapSelectModal';

import { PairDesk } from './ui/PairDesk';
import { TravelDesk } from './ui/TravelDesk';
import { useView } from './game/preferences';

export function App() {
  const perform=useStage(s=>!!s.action);
  const photo=useView(s=>s.photo);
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
      {!photo && <TopBar />}
      <main className="relative flex-1 w-full overflow-hidden" data-market-action={perform}>
        <div className={sceneMode === 'home' ? 'absolute inset-0 invisible pointer-events-none' : 'w-full h-full'}>
          <Town3DView />
        </div>
        {sceneMode === 'home' && <HomeSceneView />}
        {!photo && !perform && <HudOverlay />}
        <TravelDesk />
        <PairDesk />
      </main>

      {activeModal === 'avatar' && <AvatarModal />}
      {activeModal === 'duck' && <DuckCatalogModal />}
      {activeModal === 'friends' && <FriendsModal />}
      {activeModal === 'shop' && <ShopModal />}
      {activeModal === 'minigame' && <MiniGameModal />}
      {activeModal === 'help' && <HelpModal />}
      {activeModal === 'gacha' && <GachaModal />}
      {activeModal === 'wardrobe_v2' && <WardrobeV2Modal />}
      {activeModal === 'npc' && <NpcDialogModal />}
      {activeModal === 'wildDuck' && <WildDuckDialogModal />}
      {activeModal === 'maps' && <MapSelectModal />}

      {!photo && <MarketControls />}
      <PlayerPopupCard />
      <EyeCareModal />
      <ToastBanner />
    </div>
  );
}

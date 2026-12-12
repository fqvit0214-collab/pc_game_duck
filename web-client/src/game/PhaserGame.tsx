import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { useGameStore } from '../store/useGameStore';
import { BootScene } from './BootScene';
import { gameEventBus } from './eventBus';
import { TownScene } from './TownScene';

export function PhaserGame() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;

    const config: Phaser.Types.Core.GameConfig = {
      type: Phaser.AUTO,
      parent,
      width: parent.clientWidth || 1280,
      height: parent.clientHeight || 680,
      backgroundColor: '#a8dc88',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      render: {
        antialias: true,
        pixelArt: false,
      },
      scene: [BootScene, TownScene],
    };

    const game = new Phaser.Game(config);

    const unsubMoved = gameEventBus.on('ui:localMoved', ({ x, y, dir, zone }) => {
      useGameStore.getState().setLocalPos(x, y, dir, zone);
    });
    const unsubWalkTarget = gameEventBus.on('ui:walkTargetChanged', ({ target }) => {
      useGameStore.getState().setWalkTarget(target);
    });
    const unsubModal = gameEventBus.on('ui:openModal', ({ modal, shopTab }) => {
      useGameStore.getState().setActiveModal(modal, shopTab);
    });
    const unsubEnterHome = gameEventBus.on('ui:enterHome', () => {
      useGameStore.getState().setSceneMode('home');
    });
    const unsubSelect = gameEventBus.on('ui:selectRemotePlayer', ({ userId }) => {
      useGameStore.getState().setSelectedPlayerId(userId);
    });

    return () => {
      unsubMoved();
      unsubWalkTarget();
      unsubModal();
      unsubEnterHome();
      unsubSelect();
      game.destroy(true);
    };
  }, []);

  return <div ref={containerRef} className="w-full h-full cursor-pointer" />;
}

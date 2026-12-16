import type { Dir4, ModalType, Pose3D, RemotePlayer, ShopCategory, V2ActionKind, WireDir } from '../types/game';

export interface GameEventMap {
  'game:station': {id:string};
  // React -> Phaser / Home
  'game:teleport': { x: number; y: number; label?: string; silent?: boolean };
  'game:poolTrail': undefined;
  'game:tripHint': { kind: 'letter' | 'clue' };
  'game:walkTo': { x: number; y: number };
  'game:localProfileUpdated': { nickname: string; avatarId: string; duckId: string; duckIds?: string[] };
  'game:localProfilePreview': { nickname: string; avatarId: string; duckId: string; duckIds?: string[] };
  'game:localEmote': { emoteId: string; text: string };
  'game:localV2Action': { kind: V2ActionKind; id: string };
  'game:spawnParticles': { targetUserId?: string; kind: 'hearts' | 'sparkles' };
  'game:remoteSnapshot': { players: RemotePlayer[] };
  'game:remoteJoined': { player: RemotePlayer };
  'game:remoteLeft': { userId: string };
  'game:remoteMoved': { userId: string; x: number; y: number; dir: WireDir; zone?: string } & Pose3D;
  'game:remoteProfileUpdated': { userId: string; nickname: string; avatarId: string; duckId: string; duckIds?: string[] };
  'game:remoteEmote': { userId: string; emoteId: string; text: string };
  'game:remoteV2Action': { userId: string; kind: V2ActionKind; id: string };
  'game:remotePetDuck': { fromUserId: string; fromNickname: string; targetUserId: string };
  'game:setInputLocked': { locked: boolean };

  // Phaser -> React
  'ui:localMoved': { x: number; y: number; dir: Dir4; zone: string } & Pose3D;
  'ui:walkTargetChanged': { target: { x: number; y: number } | null };
  'ui:openModal': { modal: ModalType; shopTab?: ShopCategory };
  'ui:enterHome': { fromBuilding?: boolean };
  'ui:selectRemotePlayer': { userId: string };
  'ui:sceneReady': { ready: boolean };
}

type Listener<T> = (payload: T) => void;

class TypedEventBus {
  private readonly listeners = new Map<keyof GameEventMap, Set<Listener<unknown>>>();

  on<K extends keyof GameEventMap>(event: K, listener: Listener<GameEventMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener<unknown>);
    return () => {
      set?.delete(listener as Listener<unknown>);
    };
  }

  emit<K extends keyof GameEventMap>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      try {
        (fn as Listener<GameEventMap[K]>)(payload);
      } catch (err) {
        console.error(`[eventBus] listener failed for ${String(event)}`, err);
      }
    }
  }
}

export const gameEventBus = new TypedEventBus();

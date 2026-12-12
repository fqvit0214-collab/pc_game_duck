import type { Dir4, WireDir } from '../game/direction4';
export type { Dir4, WireDir };

export interface UserProfile {
  id: string;
  friend_code: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  coins: number;
  mood: number;
  hunger: number;
  created_at?: string;
}

export interface RemotePlayer {
  userId: string;
  friendCode?: string;
  nickname: string;
  avatarId: string;
  duckId: string;
  x: number;
  y: number;
  dir: WireDir;
  zone: string;
}

export interface FriendItem {
  id: string;
  friend_code: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  online: boolean;
  roomId: string | null;
  zone: string;
}

export interface PendingFriendRequest {
  requestId: number;
  fromUserId: string;
  friend_code: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  created_at: string;
}

export type ShopCategory = 'bakery' | 'toyshop' | 'duckshop';

export interface ShopItem {
  id: string;
  name: string;
  category: ShopCategory;
  shopLabel: string;
  price: number;
  hungerDelta: number;
  moodDelta: number;
  desc: string;
  asset: string;
}

export interface DuckCatalogItem {
  id: string;
  label: string;
  desc: string;
  asset: string;
  tag: string;
}

export interface AvatarCatalogItem {
  id: string;
  shortId: string;
  label: string;
  asset: string;
}

export interface EmoteItem {
  id: string;
  emoji: string;
  label: string;
  text: string;
}

export interface LeaderboardEntry {
  userId: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  best_score: number;
}

export type ModalType = 'avatar' | 'duck' | 'friends' | 'shop' | 'minigame' | 'help' | null;

export interface ElectronConfig {
  isElectron: boolean;
  serverUrl: string;
  profile: string;
  version: string;
  isDev: boolean;
}

export interface ElectronSettings {
  soundEnabled?: boolean;
  serverUrl?: string;
}

export interface ElectronBridgeAPI {
  isElectron: boolean;
  getConfig: () => Promise<ElectronConfig>;
  getSettings: () => Promise<ElectronSettings>;
  saveSettings: (patch: ElectronSettings) => Promise<ElectronSettings>;
  onEyeCareReminder: (callback: (payload: { minutes: number }) => void) => () => void;
}

declare global {
  interface Window {
    electronAPI?: ElectronBridgeAPI;
  }
}

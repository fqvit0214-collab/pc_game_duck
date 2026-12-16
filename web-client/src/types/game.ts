import type { Dir4, WireDir } from '../game/direction4';
export type { Dir4, WireDir };

export interface UserProfile {
  id: string;
  friend_code: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  /** Outing team, lead duck first, at most 3 entries. */
  duck_ids?: string[];
  coins: number;
  mood: number;
  hunger: number;
  created_at?: string;
}

export interface Pose3D {
  yaw?: number;
  speed?: number;
  duckX?: number;
  duckZ?: number;
  duckYaw?: number;
  /** Escort duck poses (slots after the lead), at most 2 entries. */
  ducks?: Array<{ x: number; z: number; yaw?: number }>;
}

export interface RemotePlayer extends Pose3D {
  userId: string;
  friendCode?: string;
  waistId?: string|null;
  nickname: string;
  avatarId: string;
  duckId: string;
  duckIds?: string[];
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

export type ShopCategory = import('../../../game-server/src/market').Stand | 'bag';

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

export type ModalType =
  | 'avatar'
  | 'duck'
  | 'friends'
  | 'shop'
  | 'minigame'
  | 'help'
  | 'gacha'
  | 'wardrobe_v2'
  | 'npc'
  | 'wildDuck'
  | 'maps'
  | null;

export type SceneMode = 'town' | 'home';
export type WeatherKind = 'clear' | 'rain' | 'snow' | 'storm';
export type V2ActionKind = 'combos' | 'humanExpr' | 'humanAct' | 'duckExpr' | 'duckAct';
export type SkinRarity = 'N' | 'R' | 'SR' | 'SSR' | 'UR';
export type SkinPoolType = import('../../../game-server/src/wardrobe').Pool;

export interface V2DuckSkin {
  id: string;
  index: number;
  name: string;
  theme: string;
  rarity: SkinRarity;
  body: string;
  accent: string;
  beak: string;
  hat: string;
  pattern: string;
  aura: string;
}

export interface V2AvatarSkin {
  id: string;
  index: number;
  name: string;
  theme: string;
  rarity: SkinRarity;
  skin: string;
  hair: string;
  top: string;
  bottom: string;
  hairStyle: string;
  hat: string;
  aura: string;
}

export interface V2FurnitureItem {
  id: string;
  name: string;
  category: string;
  price: number;
  w: number;
  h: number;
  interact: string;
  desc: string;
  layer?: 'wall' | 'floor' | string;
}

export interface V2EmoteOption {
  id: string;
  label: string;
  icon: string;
}

export type HomeLighting = 'day' | 'sunset' | 'night';
export type HomeWall = 'cream' | 'mint' | 'sakura' | 'wood';
export type HomeFloor = 'honey' | 'checker' | 'carpet' | 'tile';

export interface HomePlacement {
  uid: string;
  id: string;
  x: number;
  y: number;
  flip: boolean;
  scale: number;
}

export interface HomeState {
  lighting: HomeLighting;
  wall: HomeWall;
  floor: HomeFloor;
  fireOn: boolean;
  lampOn: boolean;
  starsOn: boolean;
  placements: HomePlacement[];
}

export interface GachaResultItem {
  pool: SkinPoolType;
  skin: V2DuckSkin | V2AvatarSkin | import('../../../game-server/src/waist').WaistItem;
  isNew: boolean;
  refund: number;
  credit?: number;
}

export interface V2SavePayload {
  market?: import('../../../game-server/src/market').Bag;
  marketRecovery?: {mood:number;hunger:number};
  walletBefore?:number;
  owner?:string;
  wishes?:string[];
  points?:number;
  playerName?: string;
  coins?: number;
  bond: number;
  pity: number;
  scene: SceneMode;
  equippedDuckId: string;
  outingDuckIds?: string[];
  equippedAvatarId: string;
  ownedDucks: string[];
  ownedAvatars: string[];
  ownedWaist: string[];
  equippedWaist: string|null;
  ownedFurniture: string[];
  home: HomeState;
}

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

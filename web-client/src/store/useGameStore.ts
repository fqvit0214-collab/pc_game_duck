import { trialCode, recordOrder, recordGuide, recordWallet, visit } from '../market/observations';
import { products, emptyBag, transact, type Bag, type Order, type Receipt, type Intent } from '../../../game-server/src/market';
import { create } from 'zustand';
import { WAIST_BY_ID, isWaist } from '../../../game-server/src/waist';
import { applyOperation,type WardrobeOperation,type WardrobeRequest } from '../../../game-server/src/wardrobe';
import { usePrefs } from '../game/preferences';
import {
  ALLOWED_EMOTES,
  DEFAULT_ROOM_ID,
  DEFAULT_SPAWN,
  getZoneName,
} from '../constants/catalog';
import {
  AVATAR_SKIN_V2_MAP,
  createDefaultHomeState,
  createInitialV2Save,
  DUCK_SKIN_V2_MAP,
  findV2ActionMeta,
  FURNITURE_V2_MAP,
  getAnyDuckDisplay,
  getDefaultHomePlacements,
  HOME_HEIGHT,
  HOME_WIDTH,
  V2_SAVE_KEY,
} from '../constants/catalogV2';
import { gameEventBus } from '../game/eventBus';
import { adoptWildDuckVisual, getWildDuckInfo } from '../game/three3d/actors/wildDucklings3d';
import { access,readBook,rememberLevel } from '../game/maps/passport';
import { roomIdForMap } from '../game/maps/mapConfigs';
import { regions } from '../game/maps/regions';
import { getMapDef } from '../game/maps/mapConfigs';
import { zoneAt } from '../game/maps/places';
import {
  apiAdjustCoins,
  apiCreateGuest,
  apiGetFriends,
  apiGetLeaderboard,
  apiGetUser,
  apiPetOwnDuck,
  apiRespondFriendRequest,
  apiSendFriendRequest,
  apiSubmitMinigameScore,
  apiUpdateProfile,
} from '../net/api';
import { socketClient } from '../net/socketClient';
import type { WeatherKind,
  Dir4,
  FriendItem,
  GachaResultItem,
  HomeFloor,
  HomeLighting,
  HomePlacement,
  HomeState,
  HomeWall,
  LeaderboardEntry,
  ModalType,
  PendingFriendRequest,
  Pose3D,
  RemotePlayer,
  SceneMode,
  ShopCategory,
  SkinPoolType,
  UserProfile,
  V2ActionKind,
  V2SavePayload,
  WireDir,
} from '../types/game';
import { playFanfare, playSound, setAudioEnabled } from '../utils/audio';

interface LocalPos {
  x: number;
  y: number;
  dir: Dir4;
  zone: string;
}

interface ToastState {
  id: number;
  message: string;
}

interface GameStoreState {
  initialized: boolean;
  serverUrl: string;
  profileKey: string;
  connected: boolean;
  offlineMode: boolean;
  roomId: string;
  onlineCount: number;
  user: UserProfile;
  localPos: LocalPos;
  walkTarget: { x: number; y: number } | null;
  remotePlayers: Record<string, RemotePlayer>;
  friends: FriendItem[];
  pendingRequests: PendingFriendRequest[];
  leaderboard: LeaderboardEntry[];
  activeModal: ModalType;
  shopTab: ShopCategory;
  selectedPlayerId: string | null;
  weather: WeatherKind;
  npcDialogId: string | null;
  soundEnabled: boolean;
  eyeCareMinutes: number | null;
  toast: ToastState | null;

  // v2.0 State
  sceneMode: SceneMode;
  decorateMode: boolean;
  selectedFurnUid: string | null;
  bond: number;
  wishes:string[];
  points:number;
  dealing:boolean;
  toggleWish:(skin:string)=>void;
  trade:(op:WardrobeOperation)=>Promise<boolean>;
  gachaPity: number;
  ownedDucks: string[];
  ownedAvatars: string[];
  ownedWaist: string[];
  equippedWaist: string|null;
  collectionTab: SkinPoolType;
  openCollection: (modal:'gacha'|'wardrobe_v2', tab:SkinPoolType) => void;
  equipWaist: (id:string|null) => Promise<void>;
  ownedFurniture: string[];
  home: HomeState;
  lastGachaResults: GachaResultItem[];
  lastGachaRefund: number;
  activeV2ActionTab: V2ActionKind;

  bootstrap: () => Promise<void>;
  showToast: (message: string) => void;
  setActiveModal: (modal: ModalType, shopTab?: ShopCategory, collectionTab?: SkinPoolType) => void;
  setShopTab: (tab: ShopCategory) => void;
  setSelectedPlayerId: (userId: string | null) => void;
  setWeather: (weather: WeatherKind) => void;
  openNpcDialog: (npcId: string) => void;
  wildDuckId: string | null;
  currentMap: string;
  pendingMapSpawn: { x: number; y: number } | null;
  setCurrentMap: (mapId: string) => Promise<void>;
  acceptTravelMood: (mood:number,coins?:number) => void;
  consumeMapSpawn: () => { x: number; y: number } | null;
  openWildDuckDialog: (wildId: string) => void;
  closeWildDuckDialog: () => void;
  adoptWildDuck: () => void;
  closeNpcDialog: () => void;
  toggleSound: () => void;
  dismissEyeCare: () => void;
  setEyeCareMinutes: (minutes: number) => void;

  setConnectionState: (connected: boolean, roomId?: string, onlineCount?: number) => void;
  setLocalPos: (x: number, y: number, dir: Dir4, zone: string, pose3d?: Pose3D) => void;
  setWalkTarget: (target: { x: number; y: number } | null) => void;
  walkToPoint: (x: number, y: number) => void;
  setRemoteSnapshot: (players: RemotePlayer[], roomId: string, onlineCount: number) => void;
  upsertRemotePlayer: (player: RemotePlayer, onlineCount?: number) => void;
  removeRemotePlayer: (userId: string, onlineCount?: number) => void;
  updateRemotePlayerPos: (userId: string, x: number, y: number, dir: WireDir, zone?: string, pose3d?: Pose3D) => void;
  updateRemotePlayerProfile: (userId: string, nickname: string, avatarId: string, duckId: string, duckIds?: string[]) => void;
  setFriendsState: (friends: FriendItem[], pendingRequests: PendingFriendRequest[]) => void;

  updateProfile: (patch: { nickname?: string; avatar_id?: string; duck_id?: string; duck_ids?: string[] }) => Promise<void>;
  switchDuck: (duckId: string) => Promise<void>;
  toggleOutingDuck: (duckId: string) => Promise<void>;
  sendEmote: (emoteId: string) => void;
  petMyDuck: () => Promise<void>;
  petRemoteDuck: (targetUserId: string) => void;
  sendFriendRequest: (targetCodeOrId: string) => Promise<boolean>;
  respondFriendRequest: (requestId: number, accept: boolean) => Promise<void>;
  teleportToFriend: (targetUserId: string) => Promise<void>;
  teleportToPoint: (x: number, y: number, label?: string) => void;
  market:Bag;
  marketBusy:boolean;
  marketPending:boolean;
  marketRemote:boolean;
  marketAction:(intent?:Intent,expectedRev?:number)=>Promise<boolean>;
  buyItem: (itemId: string) => Promise<boolean>;
  submitMiniGameResult: (score: number) => Promise<{ rewardCoins: number; bestScore: number }>;
  refreshLeaderboard: () => Promise<void>;

  // v2.0 Actions
  setSceneMode: (mode: SceneMode) => void;
  toggleDecorateMode: (force?: boolean) => void;
  setSelectedFurnUid: (uid: string | null) => void;
  setActiveV2ActionTab: (tab: V2ActionKind) => void;
  adjustCoins: (delta: number, moodDelta?: number) => Promise<boolean>;
  claimBonusCoins: (amount?: number) => Promise<void>;
  triggerV2Action: (kind: V2ActionKind, id: string) => void;
  pullGacha: (
    pool: SkinPoolType,
    count: 1 | 10
  ) => Promise<{ ok: boolean; results: GachaResultItem[]; totalRefund: number }>;
  equipV2Skin: (pool: SkinPoolType, skinId: string) => Promise<void>;
  setHomeLighting: (lighting: HomeLighting) => void;
  setHomeWall: (wall: HomeWall) => void;
  setHomeFloor: (floor: HomeFloor) => void;
  toggleHomeFlag: (flag: 'fireOn' | 'lampOn' | 'starsOn') => void;
  moveHomePlacement: (uid: string, x: number, y: number) => void;
  flipSelectedFurniture: () => void;
  scaleSelectedFurniture: (delta: number) => void;
  bringSelectedFurnitureFront: () => void;
  removeSelectedFurniture: () => void;
  resetHomeLayout: () => void;
  buyOrPlaceFurniture: (furnId: string) => Promise<boolean>;
  feedDuckInHome: () => Promise<void>;
}

const DEFAULT_LOCAL_USER: UserProfile = {
  id: 'local_guest',
  friend_code: 'DUCK-LOCAL',
  nickname: '小希',
  avatar_id: 'avatar_01_overalls',
  duck_id: 'duck_01_snow',
  coins: 300,
  mood: 85,
  hunger: 80,
};

export const MAX_OUTING_DUCKS = 10;

/** Outing team list: lead duck first, unique ids, at most MAX_OUTING_DUCKS (whole catalog) entries; they parade in a single file. */
export function normalizeOutingDucks(leadId: string, ids: string[] | undefined): string[] {
  const unique: string[] = [];
  for (const id of [leadId, ...(ids ?? [])]) {
    if (typeof id === 'string' && id && !unique.includes(id)) unique.push(id);
  }
  return unique.slice(0, MAX_OUTING_DUCKS);
}

function getStorageKey(profileKey: string): string {
  return `duck_town_user_id_${profileKey}`;
}

function getLocalSaveKey(profileKey: string): string {
  return `duck_town_local_profile_${profileKey}`;
}

function loadOfflineFallback(profileKey: string): UserProfile {
  try {
    const raw = localStorage.getItem(getLocalSaveKey(profileKey));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UserProfile>;
      return {
        ...DEFAULT_LOCAL_USER,
        ...parsed,
      };
    }
  } catch {
    // Ignore storage read error
  }
  const suffix = profileKey !== 'default' ? profileKey.slice(0, 4).toUpperCase() : '8026';
  return {
    ...DEFAULT_LOCAL_USER,
    id: `local_${profileKey}`,
    friend_code: `DUCK-${suffix}`,
    nickname: trialCode || profileKey === 'default' ? '小希' : `小鸭_${profileKey}`,
    coins: trialCode ? 100 : DEFAULT_LOCAL_USER.coins,
  };
}

function persistLocalSnapshot(profileKey: string, user: UserProfile): void {
  try {
    localStorage.setItem(getLocalSaveKey(profileKey), JSON.stringify(user));
  } catch {
    // Ignore storage write error
  }
}

function isLoopbackServer(serverUrl: string): boolean {
  try {
    const hostname = new URL(serverUrl).hostname.toLowerCase();
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
  } catch {
    return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\/?$/i.test(serverUrl.trim());
  }
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error('offline bootstrap timeout'));
    }, timeoutMs);
    promise.then(
      (value) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        reject(error);
      }
    );
  });
}

const waistKey = (owner:string) => 'duckTown.waist.1.' + owner;

// Clients before 0.4.3 rewrite the wardrobe without waist fields. Restore only
// these fields, so their newer coins, pity, outfits and housing stay current.
function restoreWaist(owner:string, saved:Partial<V2SavePayload>) {
  if (saved.owner !== owner || Object.hasOwn(saved, 'ownedWaist')) return;
  const raw = localStorage.getItem(waistKey(owner));
  if (!raw) return;
  try {
    const copy = JSON.parse(raw);
    if (copy?.owner !== owner || !Array.isArray(copy.ownedWaist)) return;
    saved.ownedWaist = copy.ownedWaist;
    saved.equippedWaist = copy.equippedWaist;
    if (Array.isArray(copy.wishes)) {
      const existing = Array.isArray(saved.wishes) ? saved.wishes : [];
      saved.wishes = [...new Set<string>([...existing, ...copy.wishes.filter(isWaist)])];
    }
  } catch { /* A damaged extension must not invalidate a readable base save. */ }
}

function commitWardrobe(owner:string, payload:V2SavePayload) {
  const scopedKey = V2_SAVE_KEY + '.' + owner;
  const oldSave = localStorage.getItem(scopedKey);
  const key = waistKey(owner);
  const wishes = payload.wishes?.filter(isWaist) ?? [];
  const {ownedWaist,equippedWaist} = payload;
  const json = JSON.stringify(payload);
  localStorage.setItem(scopedKey,json);
  try {
    if (ownedWaist.length || wishes.length) {
      const extension = JSON.stringify({owner,ownedWaist,equippedWaist,wishes});
      if (localStorage.getItem(key) !== extension) localStorage.setItem(key,extension);
    } else {
      localStorage.removeItem(key);
    }
  } catch (error) {
    // Keep failed offline draws out of both the wallet and the collection.
    if (oldSave === null) localStorage.removeItem(scopedKey);
    else localStorage.setItem(scopedKey,oldSave);
    throw error;
  }
  if (owner.startsWith('local_study051_')) return;
  try { localStorage.setItem(V2_SAVE_KEY,json); } catch { /* Scoped save is authoritative. */ }
}

function loadV2Save(id:string): V2SavePayload | null {
  try {
    const fallback=id.startsWith('local_study051_') ? null : localStorage.getItem(V2_SAVE_KEY);
    const scoped=localStorage.getItem(V2_SAVE_KEY+'.'+id);
    let parsed:Partial<V2SavePayload>|undefined;
    let raw='';
    for(const candidate of [scoped,fallback]){
      if(!candidate)continue;
      try{
        const item=JSON.parse(candidate);
        if(!item || typeof item!=='object' || Array.isArray(item))continue;
        if(item.owner!==id && (item.owner || scoped))continue;
        parsed=item;
        raw=candidate;
        break;
      }catch{ /* Try the last compatible mirror. */ }
    }
    if(!parsed)return null;
    if(!parsed.owner && !localStorage.getItem(V2_SAVE_KEY+'.backup')){
      try { localStorage.setItem(V2_SAVE_KEY+'.backup',raw); } catch { /* Read legacy data in place. */ }
    }
    const defaults = createInitialV2Save();
    const mergedHome: HomeState = {
      ...createDefaultHomeState(),
      ...(parsed.home || {}),
    };
    if (!Array.isArray(mergedHome.placements) || mergedHome.placements.length === 0) {
      mergedHome.placements = getDefaultHomePlacements();
    }
    const ownedDucks = Array.isArray(parsed.ownedDucks)
      ? Array.from(new Set(['duck_001', ...parsed.ownedDucks]))
      : defaults.ownedDucks;
    const ownedAvatars = Array.isArray(parsed.ownedAvatars)
      ? Array.from(new Set(['avatar_001', ...parsed.ownedAvatars]))
      : defaults.ownedAvatars;
    restoreWaist(id, parsed);
    const ownedWaist = Array.isArray(parsed.ownedWaist)
      ? [...new Set(parsed.ownedWaist.filter(isWaist))] : [];
    const equippedWaist = isWaist(parsed.equippedWaist) && ownedWaist.includes(parsed.equippedWaist)
      ? parsed.equippedWaist : null;
    const ownedFurniture = Array.isArray(parsed.ownedFurniture)
      ? Array.from(new Set([...defaults.ownedFurniture, ...parsed.ownedFurniture]))
      : defaults.ownedFurniture;
    return {
      ...defaults,
      ...parsed,
      ownedDucks,
      ownedAvatars,
      ownedWaist,
      equippedWaist,
      ownedFurniture,
      home: mergedHome,
    };
  } catch {
    return null;
  }
}

function persistV2SaveFromState(state: GameStoreState,walletBefore?:number): boolean {
  if(!state.initialized || !state.user.id)return false;
  try {
    const stored=localStorage.getItem(V2_SAVE_KEY+'.'+state.user.id);
    if(stored){
      const existing=JSON.parse(stored);
      if(existing.market?.rev>state.market.rev)return false;
    }
    const payload: V2SavePayload = {
      owner:state.user.id,
      market:state.market,
      marketRecovery:walletBefore!==undefined?{mood:state.user.mood,hunger:state.user.hunger}:undefined,
      walletBefore,
      wishes:state.wishes,
      points:state.points,
      playerName: state.user.nickname,
      coins: state.user.coins,
      bond: state.bond,
      pity: state.gachaPity,
      scene: state.sceneMode,
      equippedDuckId: state.user.duck_id,
      outingDuckIds: normalizeOutingDucks(state.user.duck_id, state.user.duck_ids),
      equippedAvatarId: state.user.avatar_id,
      ownedDucks: state.ownedDucks,
      ownedAvatars: state.ownedAvatars,
      ownedWaist: state.ownedWaist,
      equippedWaist: state.equippedWaist,
      ownedFurniture: state.ownedFurniture,
      home: state.home,
    };
    commitWardrobe(state.user.id,payload);
    return true;
  } catch {
    window.dispatchEvent(new Event('duck-town:storage-full'));
    return false;
  }
}

const initialV2 = createInitialV2Save();
let toastSeq = 0;
let toastClearTimer: number | null = null;

export const useGameStore = create<GameStoreState>((set, get) => ({
  initialized: false,
  serverUrl: 'http://127.0.0.1:3001',
  profileKey: 'default',
  connected: false,
  offlineMode: false,
  roomId: DEFAULT_ROOM_ID,
  onlineCount: 1,
  user: DEFAULT_LOCAL_USER,
  localPos: (() => {
    const offsetX = Math.round((Math.random() - 0.5) * 260);
    const offsetY = Math.round((Math.random() - 0.5) * 44);
    const x = DEFAULT_SPAWN.x + offsetX;
    const y = DEFAULT_SPAWN.y + offsetY;
    return { x, y, dir: 'down' as Dir4, zone: getZoneName(x, y) };
  })(),
  walkTarget: null,
  remotePlayers: {},
  friends: [],
  pendingRequests: [],
  leaderboard: [],
  activeModal: null,
  shopTab: 'bakery',
  selectedPlayerId: null,
  weather: 'clear',
  npcDialogId: null,
  soundEnabled: true,
  eyeCareMinutes: null,
  toast: null,

  // v2.0 State defaults
  sceneMode: 'town',
  decorateMode: false,
  selectedFurnUid: null,
  bond: initialV2.bond,
  wishes:[],points:0,dealing:false,
  gachaPity: initialV2.pity,
  ownedDucks: initialV2.ownedDucks,
  ownedAvatars: initialV2.ownedAvatars,
  ownedWaist: [],
  equippedWaist: null,
  collectionTab: 'duck',
  openCollection: (modal, tab) => {
    get().setActiveModal(modal,undefined,tab);
  },
  ownedFurniture: initialV2.ownedFurniture,
  home: initialV2.home,
  lastGachaResults: [],
  lastGachaRefund: 0,
  activeV2ActionTab: 'combos',

  showToast: (message: string) => {
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { id, message } });
    if (toastClearTimer !== null) {
      window.clearTimeout(toastClearTimer);
    }
    toastClearTimer = window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3000);
  },

  setActiveModal: (modal, shopTab, collectionTab='duck') => {
    set((state) => ({
      activeModal: modal,
      collectionTab,
      shopTab: shopTab ?? state.shopTab,
      selectedPlayerId: modal ? null : state.selectedPlayerId,
      toast: modal !== null && modal !== state.activeModal ? null : state.toast,
    }));
    const locked = modal !== null || get().sceneMode === 'home';
    gameEventBus.emit('game:setInputLocked', { locked });
    if (modal === 'minigame') {
      void get().refreshLeaderboard();
    }
  },

  setShopTab: (tab) => set({ shopTab: tab }),

  setSelectedPlayerId: (userId) => set({ selectedPlayerId: userId }),
  setWeather: (weather) => {
    set({weather});
    socketClient.syncWeather(weather);
  },
  openNpcDialog: (npcId) => set({ npcDialogId: npcId, activeModal: 'npc', selectedPlayerId: null }),
  wildDuckId: null,
  currentMap: 'town',
  pendingMapSpawn: null,
  openWildDuckDialog: (wildId) => set({ wildDuckId: wildId, activeModal: 'wildDuck', selectedPlayerId: null }),
  closeWildDuckDialog: () => set({ wildDuckId: null, activeModal: null }),
  acceptTravelMood: (mood,coins) => {
    const {user,profileKey}=get();
    const updated={...user,mood,coins:coins??user.coins};
    persistLocalSnapshot(profileKey,updated);
    set({user:updated});
  },
  setCurrentMap: async (mapId) => {
    const def = getMapDef(mapId);
    const {user,currentMap}=get();
    if (def.id!==mapId || !def.implemented) {
      get().showToast('该地区还在建设中');
      return;
    }
    if(currentMap===mapId) {
      get().setActiveModal(null);
      return;
    }
    rememberLevel(user.id,access(readBook(user.id),user.coins,user.mood));
    if(readBook(user.id).level<def.unlockLevel){
      get().showToast('需要达到 Lv.'+def.unlockLevel+' 才能前往'+def.name);
      return;
    }
    const room=await socketClient.switchRoom(roomIdForMap(mapId),def.spawn.x,def.spawn.y);
    if (!room) { get().showToast('切图未完成，请稍后再试'); return; }
    const open=[def.spawn,...(regions[mapId]?.stops.map(({x,y})=>({x,y}))??[])].find(
      pos=>room.players.every(r=>r.userId===user.id||Math.hypot(r.x-pos.x,r.y-pos.y)>95))??def.spawn;
    const remotePlayers=Object.fromEntries(room.players.filter(r=>r.userId!==user.id).map(r=>[r.userId,r]));
    set({currentMap:mapId,pendingMapSpawn:open,activeModal:null,selectedPlayerId:null,remotePlayers,
      localPos:{...open,dir:'down',zone:def.name},roomId:room.roomId,onlineCount:room.players.length||1,
      walkTarget:null,npcDialogId:null,wildDuckId:null,weather:room.weather??get().weather});
    get().showToast(def.emoji + ' 已传送：' + def.name);
  },
  consumeMapSpawn: () => {
    const spawn = get().pendingMapSpawn;
    if (spawn) set({ pendingMapSpawn: null });
    return spawn;
  },
  adoptWildDuck: () => {
    const state = get();
    const id = state.wildDuckId;
    const info = id ? getWildDuckInfo(id) : null;
    if (!id || !info) {
      set({ wildDuckId: null, activeModal: null });
      return;
    }
    if (state.ownedDucks.includes(info.skinId)) {
      get().showToast('🐣 ' + info.name + ' 已经是你的家人啦，去鸭鸭图鉴带它出行吧');
      adoptWildDuckVisual(id);
      set({ wildDuckId: null, activeModal: null });
      return;
    }
    set({ ownedDucks: [...state.ownedDucks, info.skinId] });
    persistV2SaveFromState(get());
    adoptWildDuckVisual(id);
    playSound('coin');
    get().showToast('🐣 ' + info.name + '（' + info.skinLabel + '）已领回家！打开鸭鸭图鉴即可带它出行');
    set({ wildDuckId: null, activeModal: null });
  },
  closeNpcDialog: () => set({ npcDialogId: null, activeModal: null }),

  toggleSound: () => {
    const next = !get().soundEnabled;
    setAudioEnabled(next);
    set({ soundEnabled: next });
    if (next) playSound('click_pop');
    if (window.electronAPI) {
      void window.electronAPI.saveSettings({ soundEnabled: next }).catch(() => {});
    }
  },

  dismissEyeCare: () => set({ eyeCareMinutes: null }),

  setEyeCareMinutes: (minutes) => set({ eyeCareMinutes: minutes }),

  setConnectionState: (connected, roomId, onlineCount) =>
    set((state) => ({
      connected,
      offlineMode: connected ? false : state.offlineMode,
      roomId: roomId ?? state.roomId,
      onlineCount: onlineCount ?? state.onlineCount,
    })),

  setLocalPos: (x, y, dir, zone, pose3d) => {
    set({ localPos: { x, y, dir, zone } });
    socketClient.emitMove(x, y, dir, pose3d);
  },

  setWalkTarget: (target) => set({ walkTarget: target }),

  walkToPoint: (x, y) => {
    playSound('click_pop');
    gameEventBus.emit('game:walkTo', { x, y });
  },

  setRemoteSnapshot: (players, roomId, onlineCount) => {
    const myId = get().user.id;
    const nextMap: Record<string, RemotePlayer> = {};
    const remoteList: RemotePlayer[] = [];
    for (const p of players) {
      if (p.userId === myId) continue;
      nextMap[p.userId] = p;
      remoteList.push(p);
    }
    set({ remotePlayers: nextMap, roomId, onlineCount });
    gameEventBus.emit('game:remoteSnapshot', { players: remoteList });

    const cur = get().localPos;
    const tooClose = remoteList.some((r) => Math.hypot(r.x - cur.x, r.y - cur.y) < 120);
    if (tooClose) {
      const locations=regions[get().currentMap];
      const slots: Array<[number, number]> = locations ? locations.stops.map(s=>[s.x,s.y]) : get().currentMap!=='town'
        ? [[1000,1320],[1400,1320],[960,1450],[1440,1450],[1190,1480]]
        : [
        [1085, 935],
        [1315, 935],
        [1135, 978],
        [1265, 978],
        [1035, 895],
        [1365, 895],
        [1200, 995],
        [1055, 968],
        [1345, 968],
      ];
      const openSlot = slots.find(([sx, sy]) =>
        remoteList.every((r) => Math.hypot(r.x - sx, r.y - sy) >= 120)
      );
      if (openSlot) {
        const [nx, ny] = openSlot;
        const zone = zoneAt(get().currentMap,nx,ny);
        set({ localPos: { x: nx, y: ny, dir: cur.dir, zone } });
        gameEventBus.emit('game:teleport', { x: nx, y: ny, silent: true });
        socketClient.emitMove(nx, ny, cur.dir);
      }
    }
  },

  upsertRemotePlayer: (player, onlineCount) => {
    if (player.userId === get().user.id) return;
    set((state) => ({
      remotePlayers: { ...state.remotePlayers, [player.userId]: player },
      onlineCount: onlineCount ?? Object.keys(state.remotePlayers).length + 2,
    }));
    gameEventBus.emit('game:remoteJoined', { player });
  },

  removeRemotePlayer: (userId, onlineCount) => {
    set((state) => {
      const next = { ...state.remotePlayers };
      delete next[userId];
      return {
        remotePlayers: next,
        selectedPlayerId: state.selectedPlayerId === userId ? null : state.selectedPlayerId,
        onlineCount: onlineCount ?? Object.keys(next).length + 1,
      };
    });
    gameEventBus.emit('game:remoteLeft', { userId });
  },

  updateRemotePlayerPos: (userId, x, y, dir, zone, pose3d) => {
    if (userId === get().user.id) return;
    set((state) => {
      const existing = state.remotePlayers[userId];
      if (!existing) return state;
      return {
        remotePlayers: {
          ...state.remotePlayers,
          [userId]: {
            ...existing,
            x,
            y,
            dir,
            zone: zone ?? getZoneName(x, y),
            ...(pose3d ?? {}),
          },
        },
      };
    });
    gameEventBus.emit('game:remoteMoved', { userId, x, y, dir, zone, ...(pose3d ?? {}) });
  },

  updateRemotePlayerProfile: (userId, nickname, avatarId, duckId, duckIds) => {
    if (userId === get().user.id) return;
    set((state) => {
      const existing = state.remotePlayers[userId];
      if (!existing) return state;
      return {
        remotePlayers: {
          ...state.remotePlayers,
          [userId]: { ...existing, nickname, avatarId, duckId, ...(duckIds ? { duckIds } : {}) },
        },
      };
    });
    gameEventBus.emit('game:remoteProfileUpdated', { userId, nickname, avatarId, duckId, duckIds });
  },

  setFriendsState: (friends, pendingRequests) => set({ friends, pendingRequests }),

  bootstrap: async () => {
    if (get().initialized) return;

    const params = new URLSearchParams(window.location.search);
    const explicitServerParam = Boolean(params.get('server')?.trim());
    let serverUrl = params.get('server') || 'http://127.0.0.1:3001';
    let profileKey = params.get('profile') || 'default';

    if (window.electronAPI) {
      try {
        const cfg = await window.electronAPI.getConfig();
        if (cfg.serverUrl) serverUrl = cfg.serverUrl;
        if (cfg.profile) profileKey = cfg.profile;
        const settings = await window.electronAPI.getSettings();
        if (typeof settings.soundEnabled === 'boolean') {
          setAudioEnabled(settings.soundEnabled);
          set({ soundEnabled: settings.soundEnabled });
        }
      } catch {
        // Use fallback defaults
      }
    }

    if (get().initialized) return;
    if (trialCode) profileKey = 'study051_' + trialCode;
    set({ serverUrl, profileKey });

    const storedUserId = localStorage.getItem(getStorageKey(profileKey));
    let activeUser: UserProfile | null = null;
    const hostName = window.location.hostname.toLowerCase();
    const isLocalHost = hostName === '127.0.0.1' || hostName === 'localhost' || hostName === '::1' || hostName === '';
    const staticPreviewMode = !explicitServerParam && isLoopbackServer(serverUrl) && !window.electronAPI && (window.location.protocol === 'https:' || !isLocalHost);
    let offlineMode = !!trialCode || staticPreviewMode;

    if (offlineMode) {
      activeUser = loadOfflineFallback(profileKey);
    } else {
      try {
        if (storedUserId) {
          // A slow lookup must never replace the saved player with a new guest.
          activeUser = await withTimeout(apiGetUser(serverUrl,storedUserId),6500);
        } else {
          const defaultName = profileKey === 'default' ? undefined : `小朋友_${profileKey}`;
          activeUser = await withTimeout(apiCreateGuest(serverUrl,defaultName),5000);
        }
        localStorage.setItem(getStorageKey(profileKey), activeUser.id);
        persistLocalSnapshot(profileKey, activeUser);
      } catch {
        offlineMode = true;
        activeUser = loadOfflineFallback(profileKey);
      }
    }

    const scopedKey=V2_SAVE_KEY+'.'+activeUser.id;
    const old=localStorage.getItem(scopedKey);
    if(old&&!localStorage.getItem(scopedKey+'.beforeMarket')){
      try{
        if(!JSON.parse(old).market)localStorage.setItem(scopedKey+'.beforeMarket',old);
      }catch{ /* The normal save loader handles damaged historical data. */ }
    }
    const savedV2 = loadV2Save(activeUser.id);
    if (savedV2) {
      // One scoped write commits both inventory and balance. Recover an interrupted profile mirror.
      if(offlineMode && savedV2.owner===activeUser.id && savedV2.walletBefore===activeUser.coins &&
        Number.isSafeInteger(savedV2.coins) && savedV2.coins!>=0){
        activeUser={...activeUser,...savedV2.marketRecovery,coins:savedV2.coins!};
        persistLocalSnapshot(profileKey,activeUser);
      }
      set({
        wishes:Array.isArray(savedV2.wishes)?savedV2.wishes.filter(k=>isWaist(k)||Object.hasOwn(DUCK_SKIN_V2_MAP,k)||Object.hasOwn(AVATAR_SKIN_V2_MAP,k)):[],
        points:Number.isSafeInteger(savedV2.points)?Math.max(0,savedV2.points!):0,
        bond: savedV2.bond,
        gachaPity: savedV2.pity,
        ownedDucks: savedV2.ownedDucks,
        ownedAvatars: savedV2.ownedAvatars,
        ownedWaist: savedV2.ownedWaist,
        equippedWaist: savedV2.equippedWaist,
        ownedFurniture: savedV2.ownedFurniture,
        home: savedV2.home,
      });
    }

    activeUser = {
      ...activeUser,
      duck_ids: normalizeOutingDucks(
        activeUser.duck_id,
        activeUser.duck_ids?.length ? activeUser.duck_ids : savedV2?.outingDuckIds
      ),
    };

    set({
      initialized: true,
      market:savedV2?.market?.version===1?savedV2.market:emptyBag(),
      marketRemote:!offlineMode||!activeUser.id.startsWith('local_'),
      marketPending:!!localStorage.getItem(scopedKey+'.market-pending'),
      offlineMode,
      user: activeUser,
    });
    persistV2SaveFromState(get());

    gameEventBus.emit('game:localProfileUpdated', {
      nickname: activeUser.nickname,
      avatarId: activeUser.avatar_id,
      duckId: activeUser.duck_id,
      duckIds: activeUser.duck_ids,
    });

    if (!offlineMode) {
      void get().marketAction();
      try {
        const [friendsData, leaderboard] = await Promise.all([
          apiGetFriends(serverUrl, activeUser.id),
          apiGetLeaderboard(serverUrl, activeUser.id),
        ]);
        set({
          friends: friendsData.friends,
          pendingRequests: friendsData.pendingRequests,
          leaderboard,
        });
      } catch {
        // Non-fatal
      }

      socketClient.connect(serverUrl, {
        userId: activeUser.id,
        nickname: activeUser.nickname,
        avatarId: activeUser.avatar_id,
        duckId: activeUser.duck_id,
        duckIds: activeUser.duck_ids,
        roomId: DEFAULT_ROOM_ID,
        x: get().localPos.x,
        y: get().localPos.y,
      });
    } else {
      set({
        leaderboard: [
          {
            userId: activeUser.id,
            nickname: activeUser.nickname,
            avatar_id: activeUser.avatar_id,
            duck_id: activeUser.duck_id,
            best_score: 0,
          },
        ],
      });
    }
  },

  updateProfile: async (patch) => {
    const { serverUrl, profileKey, user, offlineMode } = get();
    const nextLead = patch.duck_id ?? user.duck_id;
    const nextOuting = normalizeOutingDucks(nextLead, patch.duck_ids ?? user.duck_ids);
    let updated: UserProfile = {
      ...user,
      nickname: patch.nickname ?? user.nickname,
      avatar_id: patch.avatar_id ?? user.avatar_id,
      duck_id: nextLead,
      duck_ids: nextOuting,
    };

    if (!offlineMode) {
      try {
        updated = await apiUpdateProfile(serverUrl, user.id, { ...patch, duck_ids: nextOuting });
      } catch (err) {
        set({ offlineMode: true });
        get().showToast('已切换到离线漫游，形象会保存在本地');
      }
    }
    updated = { ...updated, duck_ids: normalizeOutingDucks(updated.duck_id, updated.duck_ids ?? nextOuting) };

    persistLocalSnapshot(profileKey, updated);
    set({ user: updated });
    persistV2SaveFromState(get());

    gameEventBus.emit('game:localProfileUpdated', {
      nickname: updated.nickname,
      avatarId: updated.avatar_id,
      duckId: updated.duck_id,
      duckIds: updated.duck_ids,
    });
    socketClient.emitProfileUpdate(updated.nickname, updated.avatar_id, updated.duck_id, updated.duck_ids);
  },

  switchDuck: async (duckId) => {
    const { user, serverUrl, profileKey, offlineMode } = get();
    const duckMeta = getAnyDuckDisplay(duckId);
    const nextOuting = normalizeOutingDucks(duckMeta.id, user.duck_ids);
    let updated: UserProfile = { ...user, duck_id: duckMeta.id, duck_ids: nextOuting };

    if (!offlineMode) {
      try {
        updated = await apiUpdateProfile(serverUrl, user.id, { duck_id: duckMeta.id, duck_ids: nextOuting });
      } catch (err) {
        set({ offlineMode: true });
        get().showToast('已切换到离线漫游，柯尔鸭会保存在本地');
      }
    }
    updated = { ...updated, duck_ids: normalizeOutingDucks(updated.duck_id, updated.duck_ids ?? nextOuting) };

    persistLocalSnapshot(profileKey, updated);
    set({ user: updated });
    persistV2SaveFromState(get());
    playSound('quack');
    gameEventBus.emit('game:localProfileUpdated', {
      nickname: updated.nickname,
      avatarId: updated.avatar_id,
      duckId: updated.duck_id,
      duckIds: updated.duck_ids,
    });
    gameEventBus.emit('game:spawnParticles', { kind: 'sparkles' });
    socketClient.emitDuckChangeSkin(updated.duck_id, updated.duck_ids);
    get().showToast(`🦆 已切换为「${duckMeta.label}」！`);
  },

  toggleOutingDuck: async (duckId) => {
    const { user } = get();
    const current = normalizeOutingDucks(user.duck_id, user.duck_ids);
    if (duckId === current[0]) {
      get().showToast('👑 领队鸭固定在队伍中，可在图鉴里切换领队');
      return;
    }
    const duckMeta = getAnyDuckDisplay(duckId);
    let next: string[];
    if (current.includes(duckId)) {
      next = current.filter((id) => id !== duckId);
    } else {
      if (current.length >= MAX_OUTING_DUCKS) {
        get().showToast(`🦆 最多同时带 ${MAX_OUTING_DUCKS} 只鸭子出行，先让一只回家休息吧`);
        return;
      }
      if (DUCK_SKIN_V2_MAP[duckId] && !get().ownedDucks.includes(duckId) && duckId !== 'duck_001') {
        get().showToast('🔒 尚未解锁该皮肤，先去金币扭蛋抽一发吧！');
        return;
      }
      next = [...current, duckId];
    }
    await get().updateProfile({ duck_ids: next });
    playSound('quack');
    get().showToast(
      next.includes(duckId)
        ? `🦆 「${duckMeta.label}」加入出行队伍（${next.length}/${MAX_OUTING_DUCKS}）`
        : `🏠 「${duckMeta.label}」回家休息了（${next.length}/${MAX_OUTING_DUCKS}）`
    );
  },

  sendEmote: (emoteId) => {
    const normalizedId = emoteId === 'heart' ? 'love' : emoteId;
    const emote = ALLOWED_EMOTES.find((e) => e.id === normalizedId);
    if (!emote) return;
    playSound(emote.id === 'quack' ? 'quack' : 'click_pop');
    gameEventBus.emit('game:localEmote', { emoteId: emote.id, text: emote.text });
    socketClient.emitEmote(emote.id, emote.text);
  },

  petMyDuck: async () => {
    const { serverUrl, profileKey, user, offlineMode } = get();
    let updated: UserProfile = { ...user, mood: Math.min(100, user.mood + 6) };
    if (!offlineMode) {
      try {
        updated = await apiPetOwnDuck(serverUrl, user.id);
      } catch {
        // Fallback to local mood bump
      }
    }
    persistLocalSnapshot(profileKey, updated);
    set({ user: updated });
    persistV2SaveFromState(get());
    playSound('quack');
    gameEventBus.emit('game:spawnParticles', { kind: 'hearts' });
    gameEventBus.emit('game:localEmote', { emoteId: 'quack', text: '🦆 嘎嘎嘎~' });
    get().showToast('❤️ 摸了摸自己的柯尔鸭，它开心地摇了摇尾巴！');
  },

  petRemoteDuck: (targetUserId) => {
    const target = get().remotePlayers[targetUserId];
    playSound('quack');
    gameEventBus.emit('game:spawnParticles', { targetUserId, kind: 'hearts' });
    socketClient.emitPetDuck(targetUserId);
    if (target) {
      get().showToast(`🦆 你摸了摸「${target.nickname}」的柯尔鸭，爱心满满！`);
    }
  },

  sendFriendRequest: async (targetCodeOrId) => {
    const { serverUrl, user, offlineMode } = get();
    const trimmed = targetCodeOrId.trim();
    if (!trimmed) {
      get().showToast('请先输入小伙伴的好友码哦');
      return false;
    }
    if (offlineMode) {
      get().showToast('当前处于离线模式，连接本地服务端后即可联机加好友');
      return false;
    }
    try {
      const res = await apiSendFriendRequest(serverUrl, user.id, trimmed);
      playSound('friend_join');
      if (res.alreadyFriends) {
        get().showToast(`🎉 你们已经是好友啦：${res.targetUser.nickname}`);
      } else {
        get().showToast(`💌 已向「${res.targetUser.nickname}」发送好友申请！`);
      }
      const friendsData = await apiGetFriends(serverUrl, user.id);
      set({ friends: friendsData.friends, pendingRequests: friendsData.pendingRequests });
      return true;
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : '发送好友申请失败');
      return false;
    }
  },

  respondFriendRequest: async (requestId, accept) => {
    const { serverUrl, user, offlineMode } = get();
    if (offlineMode) return;
    try {
      await apiRespondFriendRequest(serverUrl, user.id, requestId, accept);
      playSound(accept ? 'friend_join' : 'click_pop');
      get().showToast(accept ? '🎉 已同意好友申请，快一起带鸭鸭玩吧！' : '已忽略该好友申请');
      const friendsData = await apiGetFriends(serverUrl, user.id);
      set({ friends: friendsData.friends, pendingRequests: friendsData.pendingRequests });
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : '处理好友申请失败');
    }
  },

  teleportToFriend: async (targetUserId) => {
    const {user}=get();
    const limit=access(readBook(user.id),user.coins,user.mood);
    const res = await socketClient.emitFriendTeleport(targetUserId,limit);
    const requested=res.roomId?.split('_')[2];
    if(res.ok && requested?.startsWith('map') && getMapDef(requested).unlockLevel>limit){
      const here=get();
      await socketClient.switchRoom(here.roomId,here.localPos.x,here.localPos.y);
      get().showToast('完成前一站旅程后就能去找好友了');
      return;
    }
    if (!res.ok) {
      get().showToast(res.error || '暂时无法传送到好友身边');
      return;
    }
    playSound('click_pop');
    set({ activeModal: null, sceneMode: 'town', decorateMode: false, selectedFurnUid: null });
    gameEventBus.emit('game:setInputLocked', { locked: false });
    const destMap=res.roomId?.split('_')[2];
    const friendMap=destMap?.startsWith('map') ? destMap : 'town';
    if(get().currentMap!==friendMap && getMapDef(friendMap).id===friendMap) {
      set({currentMap:friendMap,pendingMapSpawn:{x:res.x,y:res.y}});
    } else gameEventBus.emit('game:teleport', {
      x: res.x,
      y: res.y,
      label: res.targetNickname ? `好友「${res.targetNickname}」身边` : res.zone,
    });
    get().showToast(`🚀 已传送到好友「${res.targetNickname ?? '小伙伴'}」身边！`);
  },

  teleportToPoint: (x, y, label) => {
    playSound('click_pop');
    if (get().sceneMode !== 'town') {
      set({ sceneMode: 'town', decorateMode: false, selectedFurnUid: null });
      gameEventBus.emit('game:setInputLocked', { locked: get().activeModal !== null });
    }
    gameEventBus.emit('game:teleport', { x, y, label });
    if (label) {
      get().showToast(`🚀 已快速前往：${label}`);
    }
  },

  market:emptyBag(),
  marketBusy:false,
  marketPending:false,
  marketRemote:false,
  marketAction: async (intent,expectedRev) => {
    const s=get();
    if(!s.initialized||s.marketBusy)return false;
    const userId=s.user.id;
    const scoped=V2_SAVE_KEY+'.'+userId;
    const orderKey=scoped+'.market-pending';
    const remote=s.marketRemote;
    const pending=remote?localStorage.getItem(orderKey):null;
    if(!remote&&s.offlineMode&&intent?.type==='buy'&&s.user.coins<intent.price){
      recordOrder(intent,s.user.coins,s.user.coins,false,'金币不足');
      s.showToast('金币不足，去游乐场赚金币吧');return false;
    }
    const order:Order|undefined=pending?JSON.parse(pending):intent?{
      id:crypto.randomUUID?.()??Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-"),rev:expectedRev??s.market.rev,intent,
    }:undefined;
    if(!order&&!remote)return true;
    set({marketBusy:true});
    try{
      let result:Receipt;
      if(remote){
        if(order&&!pending)localStorage.setItem(orderKey,JSON.stringify(order));
        const response=await fetch(s.serverUrl.replace(/\/+$/,'')+'/api/market',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({userId,order}),signal:AbortSignal.timeout(5500)
        });
        if(response.status===404){
          if(!pending)localStorage.removeItem(orderKey);
          s.showToast('联机商店需要 0.5.0 服务端，请更新后再试');
          return false;
        }
        if(!response.ok)throw new Error('connection');
        result=await response.json();
        if(!result.bag||!result.wallet)throw new Error('response');
      }else{
        // All offline state is committed to one owner-scoped entry before publishing it.
        const latest=loadV2Save(userId);
        if(latest?.market&&latest.market.rev!==s.market.rev){
          s.showToast('另一个窗口已修改背包，请重新进入游戏');
          return false;
        }
        result=transact(s.user,s.market,order!);
      }
      const current=get();
      if(current.user.id!==userId || result.bag.rev<current.market.rev)return false;
      const user={...current.user,...result.wallet};
      const change={market:result.bag,user};
      if(!persistV2SaveFromState({...current,...change},remote?undefined:current.user.coins)){
        throw new Error('storage');
      }
      persistLocalSnapshot(current.profileKey,user);
      set(change);
      if (order && trialCode) {
        recordOrder(order.intent,current.user.coins,user.coins,!!current.market.room[order.intent.item],
          result.ok ? undefined : result.message);
      }
      if(remote)localStorage.removeItem(orderKey);
      set({marketPending:false});
      if(!result.ok||pending||intent?.type==='wear'||intent?.type==='store'){
        s.showToast(pending&&result.ok?'已核对上次操作，背包已更新':result.message);
      }
      if(result.ok&&order?.intent.type==='buy')playSound('coin');
      return result.ok&&!pending;
    }catch{
      set({marketPending:remote&&!!localStorage.getItem(orderKey)});
      s.showToast(remote?'商店暂未连接，请在背包核对上次操作':'存档空间不足，本次操作未完成');
      return false;
    }finally{
      set({marketBusy:false});
    }
  },
  buyItem: async (itemId) => {
    const item=products.get(itemId);
    return item?get().marketAction({type:'buy',item:item.id,stand:item.stand,price:item.price}):false;
  },

  submitMiniGameResult: async (score) => {
    const { serverUrl, profileKey, user, offlineMode } = get();
    if (offlineMode) {
      const rewardCoins = Math.max(15, Math.min(300, Math.round(score * 0.6)));
      const nextUser: UserProfile = {
        ...user,
        coins: user.coins + rewardCoins,
        mood: Math.min(100, user.mood + 10),
      };
      persistLocalSnapshot(profileKey, nextUser);
      const prevBest = get().leaderboard.find((r) => r.userId === user.id)?.best_score ?? 0;
      const bestScore = Math.max(prevBest, score);
      set({
        user: nextUser,
        leaderboard: [
          {
            userId: nextUser.id,
            nickname: nextUser.nickname,
            avatar_id: nextUser.avatar_id,
            duck_id: nextUser.duck_id,
            best_score: bestScore,
          },
        ],
      });
      persistV2SaveFromState(get());
      playSound('coin');
      get().showToast(`🏆 小游戏结束！得分 ${score}，获得 ${rewardCoins} 金币！`);
      return { rewardCoins, bestScore };
    }

    try {
      const res = await apiSubmitMinigameScore(serverUrl, user.id, score);
      persistLocalSnapshot(profileKey, res.user);
      set({ user: res.user, leaderboard: res.leaderboard });
      persistV2SaveFromState(get());
      playSound('coin');
      get().showToast(`🏆 小游戏完成！得分 ${res.score}，获得 ${res.rewardCoins} 金币！`);
      return { rewardCoins: res.rewardCoins, bestScore: res.bestScore };
    } catch {
      const fallbackReward = Math.max(15, Math.round(score * 0.6));
      set({ offlineMode: true });
      const current = get().user;
      const nextUser: UserProfile = {
        ...current,
        coins: current.coins + fallbackReward,
        mood: Math.min(100, current.mood + 10),
      };
      const previousBest = get().leaderboard.find((entry) => entry.userId === current.id)?.best_score ?? 0;
      const bestScore = Math.max(previousBest, score);
      persistLocalSnapshot(profileKey, nextUser);
      set({
        user: nextUser,
        leaderboard: [{ userId: nextUser.id, nickname: nextUser.nickname, avatar_id: nextUser.avatar_id, duck_id: nextUser.duck_id, best_score: bestScore }],
      });
      persistV2SaveFromState(get());
      playSound('coin');
      get().showToast(`🏆 小游戏结束！得分 ${score}，获得 ${fallbackReward} 金币！`);
      return { rewardCoins: fallbackReward, bestScore };
    }
  },

  refreshLeaderboard: async () => {
    const { serverUrl, user, offlineMode } = get();
    if (offlineMode) return;
    try {
      const leaderboard = await apiGetLeaderboard(serverUrl, user.id);
      set({ leaderboard });
    } catch {
      // Non-fatal
    }
  },

  // =========================================================================
  // v2.0 Actions: Emotes/Actions, 200-Skin Gacha, Cozy Home Renovation
  // =========================================================================

  setSceneMode: (mode) => {
    const prev = get().sceneMode;
    if (prev === mode) return;
    playSound('click_pop');
    set({
      sceneMode: mode,
      decorateMode: mode === 'home' ? get().decorateMode : false,
      selectedFurnUid: mode === 'home' ? get().selectedFurnUid : null,
      selectedPlayerId: null,
    });
    gameEventBus.emit('game:setInputLocked', {
      locked: mode === 'home' || get().activeModal !== null,
    });
    persistV2SaveFromState(get());
    if (mode === 'home') {
      get().showToast('🏡 已携带柯尔鸭回到温馨小家！点击「装修模式」可自由布置家具');
    } else {
      get().showToast('🌳 已带着柯尔鸭回到阳光小镇！');
    }
  },

  toggleDecorateMode: (force) => {
    const next = typeof force === 'boolean' ? force : !get().decorateMode;
    playSound('click_pop');
    set({
      decorateMode: next,
      selectedFurnUid: next ? get().selectedFurnUid : null,
    });
    if (next) {
      get().showToast('🛋️ 装修模式已开启：拖动家具改位置，或从右侧购买摆放新家具');
    }
  },

  setSelectedFurnUid: (uid) => set({ selectedFurnUid: uid }),

  setActiveV2ActionTab: (tab) => set({ activeV2ActionTab: tab }),

  adjustCoins: async (delta, moodDelta = 0) => {
    const { serverUrl, profileKey, user, offlineMode } = get();
    const intDelta = Math.trunc(delta);
    if (user.coins + intDelta < 0) {
      get().showToast('🪙 金币不足啦！去玩小游戏或点扭蛋体验金币领取吧');
      return false;
    }

    if (offlineMode) {
      const nextUser: UserProfile = {
        ...user,
        coins: user.coins + intDelta,
        mood: Math.max(0, Math.min(100, user.mood + moodDelta)),
      };
      persistLocalSnapshot(profileKey, nextUser);
      set({ user: nextUser });
      persistV2SaveFromState(get());
      return true;
    }

    try {
      const updated = await apiAdjustCoins(serverUrl, user.id, intDelta, moodDelta);
      persistLocalSnapshot(profileKey, updated);
      set({ user: updated });
      persistV2SaveFromState(get());
      return true;
    } catch (err) {
      set({ offlineMode: true });
      const current = get().user;
      const nextUser: UserProfile = {
        ...current,
        coins: current.coins + intDelta,
        mood: Math.max(0, Math.min(100, current.mood + moodDelta)),
      };
      persistLocalSnapshot(profileKey, nextUser);
      set({ user: nextUser });
      persistV2SaveFromState(get());
      return true;
    }
  },

  claimBonusCoins: async (amount = 500) => {
    const ok = await get().adjustCoins(amount, 0);
    if (ok) {
      playSound('coin');
      get().showToast(`🪙 领取了 ${amount} 体验金币，可以抽皮肤或腰饰了！`);
    }
  },

  triggerV2Action: (kind, id) => {
    const meta = findV2ActionMeta(kind, id);
    if (!meta) return;

    if (kind === 'combos' && (id === 'combo_dance' || id === 'combo_cheer')) {
      playFanfare();
    } else if (
      (kind === 'combos' && id === 'combo_pet') ||
      (kind === 'duckExpr' && id === 'quack') ||
      (kind === 'duckAct' && (id === 'flap' || id === 'hop'))
    ) {
      playSound('quack');
    } else {
      playSound('click_pop');
    }

    gameEventBus.emit('game:localV2Action', { kind, id });
    socketClient.emitV2Action(kind, id);

    if (kind === 'combos' && id === 'combo_pet') {
      set((s) => ({ bond: s.bond + 1 }));
      void get().adjustCoins(5, 2);
      persistV2SaveFromState(get());
    }
  },

  toggleWish:skin=>{
    const s=get();
    if(!usePrefs.getState().wishlist || s.dealing)return;
    const wishes=s.wishes.includes(skin)?s.wishes.filter(k=>k!==skin):[...s.wishes,skin];
    if(persistV2SaveFromState({...s,wishes}))set({wishes});
  },

  trade:async operation=>{
    const s=get();
    if(s.dealing || !s.initialized)return false;
    const key='duckTown.pending.wardrobe.'+s.user.id;
    set({dealing:true});
    try {
      const previous=localStorage.getItem(key);
      const standardDraw=operation.action==='draw' && operation.payout==='coins';
      const fitting=operation.action==='equipWaist';
      if(!previous && (operation.action==='refund' || operation.action==='exchange') && !usePrefs.getState().wishlist)return false;
      if(!previous && operation.action==='read' && (s.offlineMode || !s.connected))return true;
      const info:WardrobeRequest=previous?JSON.parse(previous):{
        id:crypto.randomUUID(),operation,legacy:[...s.ownedDucks,...s.ownedAvatars],pity:s.gachaPity
      };
      const local=s.offlineMode && !previous && (standardDraw || fitting || s.user.id.startsWith('local_'));
      if(local && !s.user.id.startsWith('local_') && operation.action==='draw' && operation.pool==='waist'){
        s.showToast('联机角色恢复连接后即可抽取腰饰');
        return false;
      }
      if(!local && !s.connected){
        s.showToast('恢复连接后即可继续兑换');
        return false;
      }
      if(!local && !previous && operation.action!=='read')localStorage.setItem(key,JSON.stringify(info));
      const reply=local ? applyOperation({owned:[...info.legacy,...s.ownedWaist],equippedWaist:s.equippedWaist,points:s.points,pity:s.gachaPity},s.user.coins,info)
        : await socketClient.wardrobe(info);
      if(!reply.ok){
        localStorage.removeItem(key);
        const unsupported=info.operation.action==='draw' && info.operation.pool==='waist' && reply.error==='请选择扭蛋池';
        s.showToast(unsupported?'请连接支持腰饰的 0.4.3 或更新版服务端':reply.error);
        return false;
      }
      const current=get();
      if(current.user.id!==s.user.id)return false;
      const owned=new Set([...reply.owned,...current.ownedDucks,...current.ownedAvatars]);
      // Older servers do not send waist fields. Preserve the existing local collection in that case.
      const hasWaist = Object.hasOwn(reply, 'equippedWaist');
      const ownedWaist = hasWaist ? [...owned].filter(isWaist) : current.ownedWaist;
      const active = hasWaist ? reply.equippedWaist : current.equippedWaist;
      const equippedWaist = active && ownedWaist.includes(active) ? active : null;
      const coinsBack=info.operation.action==='draw' && info.operation.payout==='coins';
      const results:GachaResultItem[]=reply.draws.map(d=>({
        pool:isWaist(d.id)?'waist':d.id.startsWith('duck_')?'duck':'avatar',
        skin:WAIST_BY_ID.get(d.id)??DUCK_SKIN_V2_MAP[d.id]??AVATAR_SKIN_V2_MAP[d.id],isNew:d.isNew,
        credit:coinsBack?0:d.credit,refund:coinsBack?d.credit:0
      }));
      const update:Partial<GameStoreState>={
        ownedWaist, equippedWaist,
        ownedDucks:[...owned].filter(id=>id.startsWith('duck_')),
        ownedAvatars:[...owned].filter(id=>id.startsWith('avatar_')),
        wishes:current.wishes.filter(id=>!owned.has(id)),points:reply.points,gachaPity:reply.pity,
        user:{...current.user,coins:reply.coins}
      };
      if(info.operation.action==='draw'){
        update.lastGachaResults=results;
        update.lastGachaRefund=results.reduce((sum,item)=>sum+item.refund,0);
      }
      if(!persistV2SaveFromState({...current,...update},local?s.user.coins:undefined))return false;
      persistLocalSnapshot(current.profileKey,update.user!);
      set(update);
      localStorage.removeItem(key);
      if(previous)s.showToast('已恢复上一笔衣橱结算');
      else if(info.operation.action==='draw'){
        if(results.some(r=>r.skin.rarity==='SSR'||r.skin.rarity==='UR'))playFanfare();
        else playSound('coin');
        const settlement=coinsBack?'返还 '+update.lastGachaRefund+' 金币':'心愿值 '+reply.points;
        s.showToast('扭蛋完成，新增 '+results.filter(r=>r.isNew).length+' 款，'+settlement);
      }
      else if(operation.action==='equipWaist'){
        playSound('click_pop');
        s.showToast(equippedWaist ? '已经挂上「'+WAIST_BY_ID.get(equippedWaist)?.name+'」' : '腰饰已摘下');
      }
      else if(operation.action!=='read')s.showToast('衣橱已更新，剩余 '+reply.points+' 心愿值');
      return !previous;
    } catch {
      s.showToast('衣橱结算暂未确认，可重试上一笔');
      return false;
    } finally { set({dealing:false}); }
  },

  pullGacha: async (pool, count) => {
    const payout=usePrefs.getState().wishlist?'points':'coins';
    const ok=await get().trade({action:'draw',pool,count,payout});
    return {ok,results:ok?get().lastGachaResults:[],totalRefund:ok?get().lastGachaRefund:0};
  },

  equipWaist: async id => {
    const s = get();
    if (id!==null && (!isWaist(id) || !s.ownedWaist.includes(id))) {
      s.showToast('请先收集这件腰饰');
      return;
    }
    if (id===s.equippedWaist) return;
    await s.trade({action:'equipWaist', id});
  },

  equipV2Skin: async (pool, skinId) => {
    if(pool==='waist')return get().equipWaist(skinId);
    if (pool === 'duck') {
      const skin = DUCK_SKIN_V2_MAP[skinId];
      if (!skin) return;
      if (!get().ownedDucks.includes(skinId) && skinId !== 'duck_001') {
        get().showToast('🔒 尚未解锁该皮肤，先去金币扭蛋抽一发吧！');
        return;
      }
      await get().switchDuck(skinId);
      return;
    }

    const skin = AVATAR_SKIN_V2_MAP[skinId];
    if (!skin) return;
    if (!get().ownedAvatars.includes(skinId) && skinId !== 'avatar_001') {
      get().showToast('🔒 尚未解锁该皮肤，先去金币扭蛋抽一发吧！');
      return;
    }
    await get().updateProfile({ avatar_id: skinId });
    playSound('coin');
    gameEventBus.emit('game:spawnParticles', { kind: 'sparkles' });
    get().showToast(`✨ 已穿戴人物皮肤「${skin.name}」！`);
    set({ activeModal: null });
  },

  setHomeLighting: (lighting) => {
    playSound('click_pop');
    set((s) => ({ home: { ...s.home, lighting } }));
    persistV2SaveFromState(get());
  },

  setHomeWall: (wall) => {
    playSound('click_pop');
    set((s) => ({ home: { ...s.home, wall } }));
    persistV2SaveFromState(get());
  },

  setHomeFloor: (floor) => {
    playSound('click_pop');
    set((s) => ({ home: { ...s.home, floor } }));
    persistV2SaveFromState(get());
  },

  toggleHomeFlag: (flag) => {
    playSound('click_pop');
    const nextVal = !get().home[flag];
    set((s) => ({ home: { ...s.home, [flag]: nextVal } }));
    persistV2SaveFromState(get());
    if (flag === 'fireOn') {
      get().showToast(nextVal ? '🔥 壁炉点燃啦，房间暖融融的！' : '熄灭了壁炉火光');
    } else if (flag === 'lampOn') {
      get().showToast(nextVal ? '💡 暖黄氛围灯已开启！' : '氛围灯已关闭');
    } else {
      get().showToast(nextVal ? '🌌 星空投影仪开启，满屋星河！' : '已关闭星空投影');
    }
  },

  moveHomePlacement: (uid, x, y) => {
    const placements = get().home.placements;
    const target = placements.find((p) => p.uid === uid);
    if (!target) return;
    const meta = FURNITURE_V2_MAP[target.id];
    const snap = (v: number) => Math.round(v / 10) * 10;
    const minY = meta?.layer === 'wall' ? 75 : 335;
    const maxY = meta?.layer === 'wall' ? 275 : HOME_HEIGHT - 45;
    const nx = Math.max(60, Math.min(HOME_WIDTH - 60, snap(x)));
    const ny = Math.max(minY, Math.min(maxY, snap(y)));
    if(meta&&!target.id.includes('rug')&&Object.values(get().market.room).some(
      pt=>Math.abs(pt.x-nx)<meta.w*target.scale*.42+15&&Math.abs(pt.y-ny)<meta.h*target.scale*.36+13
    ))return;
    set((s) => ({
      home: {
        ...s.home,
        placements: s.home.placements.map((p) => (p.uid === uid ? { ...p, x: nx, y: ny } : p)),
      },
    }));
    persistV2SaveFromState(get());
  },

  flipSelectedFurniture: () => {
    const uid = get().selectedFurnUid;
    if (!uid) return;
    playSound('click_pop');
    set((s) => ({
      home: {
        ...s.home,
        placements: s.home.placements.map((p) => (p.uid === uid ? { ...p, flip: !p.flip } : p)),
      },
    }));
    persistV2SaveFromState(get());
  },

  scaleSelectedFurniture: (delta) => {
    const uid = get().selectedFurnUid;
    if (!uid) return;
    playSound('click_pop');
    set((s) => ({
      home: {
        ...s.home,
        placements: s.home.placements.map((p) =>
          p.uid === uid
            ? { ...p, scale: Number(Math.max(0.65, Math.min(1.5, p.scale + delta)).toFixed(2)) }
            : p
        ),
      },
    }));
    persistV2SaveFromState(get());
  },

  bringSelectedFurnitureFront: () => {
    const uid = get().selectedFurnUid;
    if (!uid) return;
    playSound('click_pop');
    set((s) => {
      const idx = s.home.placements.findIndex((p) => p.uid === uid);
      if (idx < 0) return s;
      const next = [...s.home.placements];
      const [item] = next.splice(idx, 1);
      next.push(item);
      return { home: { ...s.home, placements: next } };
    });
    persistV2SaveFromState(get());
  },

  removeSelectedFurniture: () => {
    const uid = get().selectedFurnUid;
    if (!uid) return;
    playSound('click_pop');
    set((s) => ({
      selectedFurnUid: null,
      home: {
        ...s.home,
        placements: s.home.placements.filter((p) => p.uid !== uid),
      },
    }));
    persistV2SaveFromState(get());
    get().showToast('📦 已将家具收起至仓库');
  },

  resetHomeLayout: () => {
    playSound('click_pop');
    set((s) => ({
      selectedFurnUid: null,
      home: {
        ...s.home,
        placements: getDefaultHomePlacements(),
      },
    }));
    persistV2SaveFromState(get());
    get().showToast('🔄 已重置为默认温馨布局！');
  },

  buyOrPlaceFurniture: async (furnId) => {
    const meta = FURNITURE_V2_MAP[furnId];
    if (!meta) return false;
    const owned = get().ownedFurniture.includes(furnId);
    if (!owned) {
      if (meta.price > 0) {
        const paid = await get().adjustCoins(-meta.price, 0);
        if (!paid) return false;
      }
      set((s) => ({
        ownedFurniture: Array.from(new Set([...s.ownedFurniture, furnId])),
      }));
      playSound('coin');
    } else {
      playSound('click_pop');
    }

    const uid = `f_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const newItem: HomePlacement = {
      uid,
      id: furnId,
      x: 550,
      y: meta.layer === 'wall' ? 140 : 480,
      flip: false,
      scale: 1.0,
    };
    set((s) => ({
      selectedFurnUid: uid,
      home: {
        ...s.home,
        placements: [...s.home.placements, newItem],
      },
    }));
    persistV2SaveFromState(get());
    get().showToast(`🪑 已将「${meta.name}」摆放到房间中，可拖拽调整位置`);
    return true;
  },

  feedDuckInHome: async () => {
    set((s) => ({ bond: s.bond + 2 }));
    await get().adjustCoins(15, 5);
    playSound('coin');
    persistV2SaveFromState(get());
    get().showToast('🌾 投喂柯尔鸭成功！亲密度 +2，金币 +15');
  },
}));

if (trialCode) {
  window.addEventListener('duck-town:trial-full', () => {
    useGameStore.getState().showToast('试玩记录无法保存，本场请改用人工记录');
  });
  useGameStore.subscribe((state, previous) => {
    if (!state.initialized) return;
    if (state.activeModal !== previous.activeModal || state.shopTab !== previous.shopTab) {
      visit(state.activeModal === 'shop' && state.shopTab !== 'bag' ? state.shopTab : '');
      if (state.activeModal === 'help') recordGuide();
    }
    if (previous.initialized) recordWallet(previous.user.coins, state.user.coins);
  });
}

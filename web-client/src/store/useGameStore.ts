import { create } from 'zustand';
import {
  ALLOWED_EMOTES,
  DEFAULT_ROOM_ID,
  DEFAULT_SPAWN,
  getZoneName,
  SHOP_ITEMS,
} from '../constants/catalog';
import {
  AVATAR_SKIN_V2_MAP,
  AVATAR_SKINS_V2,
  createDefaultHomeState,
  createInitialV2Save,
  DUCK_SKIN_V2_MAP,
  DUCK_SKINS_V2,
  findV2ActionMeta,
  FURNITURE_V2_MAP,
  GACHA_CONFIG_V2,
  getAnyDuckDisplay,
  getDefaultHomePlacements,
  HOME_HEIGHT,
  HOME_WIDTH,
  V2_SAVE_KEY,
} from '../constants/catalogV2';
import { gameEventBus } from '../game/eventBus';
import {
  apiAdjustCoins,
  apiBuyShopItem,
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
import type {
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
  SkinRarity,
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
  soundEnabled: boolean;
  eyeCareMinutes: number | null;
  toast: ToastState | null;

  // v2.0 State
  sceneMode: SceneMode;
  decorateMode: boolean;
  selectedFurnUid: string | null;
  bond: number;
  gachaPity: number;
  ownedDucks: string[];
  ownedAvatars: string[];
  ownedFurniture: string[];
  home: HomeState;
  lastGachaResults: GachaResultItem[];
  lastGachaRefund: number;
  activeV2ActionTab: V2ActionKind;

  bootstrap: () => Promise<void>;
  showToast: (message: string) => void;
  setActiveModal: (modal: ModalType, shopTab?: ShopCategory) => void;
  setShopTab: (tab: ShopCategory) => void;
  setSelectedPlayerId: (userId: string | null) => void;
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
  updateRemotePlayerProfile: (userId: string, nickname: string, avatarId: string, duckId: string) => void;
  setFriendsState: (friends: FriendItem[], pendingRequests: PendingFriendRequest[]) => void;

  updateProfile: (patch: { nickname?: string; avatar_id?: string; duck_id?: string }) => Promise<void>;
  switchDuck: (duckId: string) => Promise<void>;
  sendEmote: (emoteId: string) => void;
  petMyDuck: () => Promise<void>;
  petRemoteDuck: (targetUserId: string) => void;
  sendFriendRequest: (targetCodeOrId: string) => Promise<boolean>;
  respondFriendRequest: (requestId: number, accept: boolean) => Promise<void>;
  teleportToFriend: (targetUserId: string) => Promise<void>;
  teleportToPoint: (x: number, y: number, label?: string) => void;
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
    nickname: profileKey !== 'default' ? `小鸭_${profileKey}` : '小希',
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

function loadV2Save(): V2SavePayload | null {
  try {
    const raw = localStorage.getItem(V2_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<V2SavePayload>;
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
    const ownedFurniture = Array.isArray(parsed.ownedFurniture)
      ? Array.from(new Set([...defaults.ownedFurniture, ...parsed.ownedFurniture]))
      : defaults.ownedFurniture;
    return {
      ...defaults,
      ...parsed,
      ownedDucks,
      ownedAvatars,
      ownedFurniture,
      home: mergedHome,
    };
  } catch {
    return null;
  }
}

function persistV2SaveFromState(state: GameStoreState): void {
  try {
    const payload: V2SavePayload = {
      playerName: state.user.nickname,
      coins: state.user.coins,
      bond: state.bond,
      pity: state.gachaPity,
      scene: state.sceneMode,
      equippedDuckId: state.user.duck_id,
      equippedAvatarId: state.user.avatar_id,
      ownedDucks: state.ownedDucks,
      ownedAvatars: state.ownedAvatars,
      ownedFurniture: state.ownedFurniture,
      home: state.home,
    };
    localStorage.setItem(V2_SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage write error
  }
}

function rollGachaRarity(forceSR: boolean, forceSSR: boolean): SkinRarity {
  if (forceSSR) {
    return Math.random() < 0.25 ? 'UR' : 'SSR';
  }
  if (forceSR) {
    const r = Math.random();
    return r < 0.08 ? 'UR' : r < 0.3 ? 'SSR' : 'SR';
  }
  const r = Math.random();
  return r < 0.02 ? 'UR' : r < 0.09 ? 'SSR' : r < 0.25 ? 'SR' : r < 0.55 ? 'R' : 'N';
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
  soundEnabled: true,
  eyeCareMinutes: null,
  toast: null,

  // v2.0 State defaults
  sceneMode: 'town',
  decorateMode: false,
  selectedFurnUid: null,
  bond: initialV2.bond,
  gachaPity: initialV2.pity,
  ownedDucks: initialV2.ownedDucks,
  ownedAvatars: initialV2.ownedAvatars,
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

  setActiveModal: (modal, shopTab) => {
    set((state) => ({
      activeModal: modal,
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
      const slots: Array<[number, number]> = [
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
        const zone = getZoneName(nx, ny);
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

  updateRemotePlayerProfile: (userId, nickname, avatarId, duckId) => {
    if (userId === get().user.id) return;
    set((state) => {
      const existing = state.remotePlayers[userId];
      if (!existing) return state;
      return {
        remotePlayers: {
          ...state.remotePlayers,
          [userId]: { ...existing, nickname, avatarId, duckId },
        },
      };
    });
    gameEventBus.emit('game:remoteProfileUpdated', { userId, nickname, avatarId, duckId });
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

    set({ serverUrl, profileKey });

    const storedUserId = localStorage.getItem(getStorageKey(profileKey));
    let activeUser: UserProfile | null = null;
    const hostName = window.location.hostname.toLowerCase();
    const isLocalHost = hostName === '127.0.0.1' || hostName === 'localhost' || hostName === '::1' || hostName === '';
    const staticPreviewMode = !explicitServerParam && isLoopbackServer(serverUrl) && !window.electronAPI && (window.location.protocol === 'https:' || !isLocalHost);
    let offlineMode = staticPreviewMode;

    if (staticPreviewMode) {
      activeUser = loadOfflineFallback(profileKey);
    } else {
      try {
        if (storedUserId) {
          try {
            activeUser = await withTimeout(apiGetUser(serverUrl, storedUserId), 1200);
          } catch {
            activeUser = null;
          }
        }
        if (!activeUser) {
          const defaultName = profileKey === 'default' ? undefined : `小朋友_${profileKey}`;
          activeUser = await withTimeout(apiCreateGuest(serverUrl, defaultName), 1200);
        }
        localStorage.setItem(getStorageKey(profileKey), activeUser.id);
        persistLocalSnapshot(profileKey, activeUser);
      } catch {
        offlineMode = true;
        activeUser = loadOfflineFallback(profileKey);
      }
    }

    const savedV2 = loadV2Save();
    if (savedV2) {
      set({
        bond: savedV2.bond,
        gachaPity: savedV2.pity,
        ownedDucks: savedV2.ownedDucks,
        ownedAvatars: savedV2.ownedAvatars,
        ownedFurniture: savedV2.ownedFurniture,
        home: savedV2.home,
      });
    }

    set({
      initialized: true,
      offlineMode,
      user: activeUser,
    });
    persistV2SaveFromState(get());

    gameEventBus.emit('game:localProfileUpdated', {
      nickname: activeUser.nickname,
      avatarId: activeUser.avatar_id,
      duckId: activeUser.duck_id,
    });

    if (!offlineMode) {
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
    let updated: UserProfile = {
      ...user,
      nickname: patch.nickname ?? user.nickname,
      avatar_id: patch.avatar_id ?? user.avatar_id,
      duck_id: patch.duck_id ?? user.duck_id,
    };

    if (!offlineMode) {
      try {
        updated = await apiUpdateProfile(serverUrl, user.id, patch);
      } catch (err) {
        set({ offlineMode: true });
        get().showToast('已切换到离线漫游，形象会保存在本地');
      }
    }

    persistLocalSnapshot(profileKey, updated);
    set({ user: updated });
    persistV2SaveFromState(get());

    gameEventBus.emit('game:localProfileUpdated', {
      nickname: updated.nickname,
      avatarId: updated.avatar_id,
      duckId: updated.duck_id,
    });
    socketClient.emitProfileUpdate(updated.nickname, updated.avatar_id, updated.duck_id);
  },

  switchDuck: async (duckId) => {
    const { user, serverUrl, profileKey, offlineMode } = get();
    const duckMeta = getAnyDuckDisplay(duckId);
    let updated: UserProfile = { ...user, duck_id: duckMeta.id };

    if (!offlineMode) {
      try {
        updated = await apiUpdateProfile(serverUrl, user.id, { duck_id: duckMeta.id });
      } catch (err) {
        set({ offlineMode: true });
        get().showToast('已切换到离线漫游，柯尔鸭会保存在本地');
      }
    }

    persistLocalSnapshot(profileKey, updated);
    set({ user: updated });
    persistV2SaveFromState(get());
    playSound('quack');
    gameEventBus.emit('game:localProfileUpdated', {
      nickname: updated.nickname,
      avatarId: updated.avatar_id,
      duckId: updated.duck_id,
    });
    gameEventBus.emit('game:spawnParticles', { kind: 'sparkles' });
    socketClient.emitDuckChangeSkin(updated.duck_id);
    get().showToast(`🦆 已切换为「${duckMeta.label}」！`);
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
    const res = await socketClient.emitFriendTeleport(targetUserId);
    if (!res.ok) {
      get().showToast(res.error || '暂时无法传送到好友身边');
      return;
    }
    playSound('click_pop');
    set({ activeModal: null, sceneMode: 'town', decorateMode: false, selectedFurnUid: null });
    gameEventBus.emit('game:setInputLocked', { locked: false });
    gameEventBus.emit('game:teleport', {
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

  buyItem: async (itemId) => {
    const { serverUrl, profileKey, user, offlineMode } = get();
    const meta = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!meta) return false;

    if (offlineMode) {
      if (user.coins < meta.price) {
        get().showToast('金币不足，去游乐场玩小游戏赚金币吧！');
        return false;
      }
      const nextUser: UserProfile = {
        ...user,
        coins: user.coins - meta.price,
        hunger: Math.min(100, user.hunger + meta.hungerDelta),
        mood: Math.min(100, user.mood + meta.moodDelta),
      };
      persistLocalSnapshot(profileKey, nextUser);
      set({ user: nextUser });
      persistV2SaveFromState(get());
      playSound('feed_happy');
      gameEventBus.emit('game:spawnParticles', { kind: 'hearts' });
      get().showToast(`🛍️ 购买「${meta.name}」成功！柯尔鸭超开心~`);
      return true;
    }

    try {
      const res = await apiBuyShopItem(serverUrl, user.id, itemId);
      persistLocalSnapshot(profileKey, res.user);
      set({ user: res.user });
      persistV2SaveFromState(get());
      playSound('feed_happy');
      gameEventBus.emit('game:spawnParticles', { kind: 'hearts' });
      get().showToast(`🛍️ 购买「${res.item.name}」成功！饱食度与心情提升啦~`);
      return true;
    } catch (err) {
      set({ offlineMode: true });
      const nextUser: UserProfile = {
        ...get().user,
        coins: get().user.coins - meta.price,
        hunger: Math.min(100, get().user.hunger + meta.hungerDelta),
        mood: Math.min(100, get().user.mood + meta.moodDelta),
      };
      if (nextUser.coins < 0) {
        get().showToast('金币不足，去游乐场玩小游戏赚金币吧！');
        return false;
      }
      persistLocalSnapshot(profileKey, nextUser);
      set({ user: nextUser });
      persistV2SaveFromState(get());
      playSound('feed_happy');
      gameEventBus.emit('game:spawnParticles', { kind: 'hearts' });
      get().showToast(`🛍️ 购买「${meta.name}」成功！已保存到本地漫游档案`);
      return true;
    }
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
      get().showToast(`🪙 领取了 ${amount} 体验金币，快去试试 200 款皮肤扭蛋吧！`);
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

  pullGacha: async (pool, count) => {
    const cost = count === 10 ? GACHA_CONFIG_V2.ten_cost : GACHA_CONFIG_V2.single_cost;
    const state = get();
    if (state.user.coins < cost) {
      get().showToast('🪙 金币不足！点击「+500 体验金币」或去游乐场赚金币吧');
      return { ok: false, results: [], totalRefund: 0 };
    }

    const poolArr = pool === 'duck' ? DUCK_SKINS_V2 : AVATAR_SKINS_V2;
    const ownedSet = new Set(pool === 'duck' ? state.ownedDucks : state.ownedAvatars);
    let pity = state.gachaPity;
    let gotSR = false;
    let totalRefund = 0;
    const results: GachaResultItem[] = [];

    for (let i = 0; i < count; i += 1) {
      pity += 1;
      const forceSR = count === 10 && i === 9 && !gotSR;
      const forceSSR = pity >= GACHA_CONFIG_V2.pity_ssr_pulls;
      const rarity = rollGachaRarity(forceSR, forceSSR);
      if (rarity === 'SSR' || rarity === 'UR') {
        pity = 0;
      }
      if (rarity === 'SR' || rarity === 'SSR' || rarity === 'UR') {
        gotSR = true;
      }
      const candidates = poolArr.filter((s) => s.rarity === rarity);
      const picked = candidates[Math.floor(Math.random() * candidates.length)] ?? poolArr[0];
      const isNew = !ownedSet.has(picked.id);
      let refund = 0;
      if (isNew) {
        ownedSet.add(picked.id);
      } else {
        refund = GACHA_CONFIG_V2.duplicate_refund[picked.rarity] ?? 15;
        totalRefund += refund;
      }
      results.push({ pool, skin: picked, isNew, refund });
    }

    const netDelta = -cost + totalRefund;
    const coinOk = await get().adjustCoins(netDelta, 0);
    if (!coinOk) {
      return { ok: false, results: [], totalRefund: 0 };
    }

    const ownedList = Array.from(ownedSet);
    set({
      gachaPity: pity,
      ownedDucks: pool === 'duck' ? ownedList : get().ownedDucks,
      ownedAvatars: pool === 'avatar' ? ownedList : get().ownedAvatars,
      lastGachaResults: results,
      lastGachaRefund: totalRefund,
    });
    persistV2SaveFromState(get());

    const hasHighRarity = results.some((r) => r.skin.rarity === 'SSR' || r.skin.rarity === 'UR');
    if (hasHighRarity) {
      playFanfare();
    } else {
      playSound('coin');
    }

    const newCount = results.filter((r) => r.isNew).length;
    get().showToast(
      `🎰 扭蛋完成！获得 ${newCount} 款新皮肤${totalRefund > 0 ? `，重复返还 +${totalRefund} 🪙` : ''}`
    );
    return { ok: true, results, totalRefund };
  },

  equipV2Skin: async (pool, skinId) => {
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

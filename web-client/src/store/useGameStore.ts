import { create } from 'zustand';
import {
  ALLOWED_EMOTES,
  DEFAULT_ROOM_ID,
  DEFAULT_SPAWN,
  getDuckMeta,
  getZoneName,
  SHOP_ITEMS,
} from '../constants/catalog';
import { gameEventBus } from '../game/eventBus';
import {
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
  LeaderboardEntry,
  ModalType,
  PendingFriendRequest,
  RemotePlayer,
  ShopCategory,
  UserProfile,
  WireDir,
} from '../types/game';
import { playSound, setAudioEnabled } from '../utils/audio';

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

  bootstrap: () => Promise<void>;
  showToast: (message: string) => void;
  setActiveModal: (modal: ModalType, shopTab?: ShopCategory) => void;
  setShopTab: (tab: ShopCategory) => void;
  setSelectedPlayerId: (userId: string | null) => void;
  toggleSound: () => void;
  dismissEyeCare: () => void;
  setEyeCareMinutes: (minutes: number) => void;

  setConnectionState: (connected: boolean, roomId?: string, onlineCount?: number) => void;
  setLocalPos: (x: number, y: number, dir: Dir4, zone: string) => void;
  setWalkTarget: (target: { x: number; y: number } | null) => void;
  walkToPoint: (x: number, y: number) => void;
  setRemoteSnapshot: (players: RemotePlayer[], roomId: string, onlineCount: number) => void;
  upsertRemotePlayer: (player: RemotePlayer, onlineCount?: number) => void;
  removeRemotePlayer: (userId: string, onlineCount?: number) => void;
  updateRemotePlayerPos: (userId: string, x: number, y: number, dir: WireDir, zone?: string) => void;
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
    gameEventBus.emit('game:setInputLocked', { locked: modal !== null });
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

  setLocalPos: (x, y, dir, zone) => {
    set({ localPos: { x, y, dir, zone } });
    socketClient.emitMove(x, y, dir);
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

    // Avoid initial spawn overlap with existing players in the room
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

  updateRemotePlayerPos: (userId, x, y, dir, zone) => {
    if (userId === get().user.id) return;
    set((state) => {
      const existing = state.remotePlayers[userId];
      if (!existing) return state;
      return {
        remotePlayers: {
          ...state.remotePlayers,
          [userId]: { ...existing, x, y, dir, zone: zone ?? getZoneName(x, y) },
        },
      };
    });
    gameEventBus.emit('game:remoteMoved', { userId, x, y, dir, zone });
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
    let offlineMode = false;

    try {
      if (storedUserId) {
        try {
          activeUser = await apiGetUser(serverUrl, storedUserId);
        } catch {
          activeUser = null;
        }
      }
      if (!activeUser) {
        const defaultName = profileKey === 'default' ? undefined : `小朋友_${profileKey}`;
        activeUser = await apiCreateGuest(serverUrl, defaultName);
      }
      localStorage.setItem(getStorageKey(profileKey), activeUser.id);
      persistLocalSnapshot(profileKey, activeUser);
    } catch {
      offlineMode = true;
      activeUser = loadOfflineFallback(profileKey);
    }

    set({
      initialized: true,
      offlineMode,
      user: activeUser,
    });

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
        get().showToast(err instanceof Error ? err.message : '保存形象失败');
        return;
      }
    }

    persistLocalSnapshot(profileKey, updated);
    set({ user: updated });

    gameEventBus.emit('game:localProfileUpdated', {
      nickname: updated.nickname,
      avatarId: updated.avatar_id,
      duckId: updated.duck_id,
    });
    socketClient.emitProfileUpdate(updated.nickname, updated.avatar_id, updated.duck_id);
  },

  switchDuck: async (duckId) => {
    const { user, serverUrl, profileKey, offlineMode } = get();
    const duckMeta = getDuckMeta(duckId);
    let updated: UserProfile = { ...user, duck_id: duckMeta.id };

    if (!offlineMode) {
      try {
        updated = await apiUpdateProfile(serverUrl, user.id, { duck_id: duckMeta.id });
      } catch (err) {
        get().showToast(err instanceof Error ? err.message : '切换柯尔鸭失败');
        return;
      }
    }

    persistLocalSnapshot(profileKey, updated);
    set({ user: updated });
    playSound('quack');
    gameEventBus.emit('game:localProfileUpdated', {
      nickname: updated.nickname,
      avatarId: updated.avatar_id,
      duckId: updated.duck_id,
    });
    gameEventBus.emit('game:spawnParticles', { kind: 'sparkles' });
    socketClient.emitDuckChangeSkin(updated.duck_id);
    get().showToast(`🦆 已切换为「${duckMeta.label}」柯尔鸭！`);
  },

  sendEmote: (emoteId) => {
    const emote = ALLOWED_EMOTES.find((e) => e.id === emoteId);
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
    playSound('quack');
    gameEventBus.emit('game:spawnParticles', { kind: 'hearts' });
    gameEventBus.emit('game:localEmote', { emoteId: 'quack', text: '🦆 嘎嘎嘎~'  });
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
    set({ activeModal: null });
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
      playSound('feed_happy');
      gameEventBus.emit('game:spawnParticles', { kind: 'hearts' });
      get().showToast(`🛍️ 购买「${meta.name}」成功！柯尔鸭超开心~`);
      return true;
    }

    try {
      const res = await apiBuyShopItem(serverUrl, user.id, itemId);
      persistLocalSnapshot(profileKey, res.user);
      set({ user: res.user });
      playSound('feed_happy');
      gameEventBus.emit('game:spawnParticles', { kind: 'hearts' });
      get().showToast(`🛍️ 购买「${res.item.name}」成功！饱食度与心情提升啦~`);
      return true;
    } catch (err) {
      get().showToast(err instanceof Error ? err.message : '购买失败');
      return false;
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
      playSound('coin');
      get().showToast(`🏆 小游戏结束！得分 ${score}，获得 ${rewardCoins} 金币！`);
      return { rewardCoins, bestScore };
    }

    try {
      const res = await apiSubmitMinigameScore(serverUrl, user.id, score);
      persistLocalSnapshot(profileKey, res.user);
      set({ user: res.user, leaderboard: res.leaderboard });
      playSound('coin');
      get().showToast(`🏆 小游戏完成！得分 ${res.score}，获得 ${res.rewardCoins} 金币！`);
      return { rewardCoins: res.rewardCoins, bestScore: res.bestScore };
    } catch {
      const fallbackReward = Math.max(15, Math.round(score * 0.6));
      playSound('coin');
      return { rewardCoins: fallbackReward, bestScore: score };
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
}));

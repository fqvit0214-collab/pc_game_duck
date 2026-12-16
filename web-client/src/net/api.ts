import type {
  FriendItem,
  LeaderboardEntry,
  PendingFriendRequest,
  ShopItem,
  UserProfile,
} from '../types/game';

async function requestJson<T>(baseUrl: string, path: string, init?: RequestInit): Promise<T> {
  const url = `${baseUrl.replace(/\/+$/, '')}${path}`;
  const resp = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (!resp.ok || data.ok === false) {
    throw new Error(typeof data.error === 'string' ? data.error : `请求失败 (${resp.status})`);
  }
  return data as T;
}

export async function apiCreateGuest(serverUrl: string, nickname?: string): Promise<UserProfile> {
  const res = await requestJson<{ ok: true; user: UserProfile }>(serverUrl, '/api/auth/guest', {
    method: 'POST',
    body: JSON.stringify(nickname ? { nickname } : {}),
  });
  return res.user;
}

export async function apiGetUser(serverUrl: string, userId: string): Promise<UserProfile> {
  const res = await requestJson<{ ok: true; user: UserProfile }>(
    serverUrl,
    `/api/user/${encodeURIComponent(userId)}`
  );
  return res.user;
}

export async function apiUpdateProfile(
  serverUrl: string,
  userId: string,
  patch: { nickname?: string; avatar_id?: string; duck_id?: string; duck_ids?: string[] }
): Promise<UserProfile> {
  const res = await requestJson<{ ok: true; user: UserProfile }>(serverUrl, '/api/user/profile', {
    method: 'PATCH',
    body: JSON.stringify({ userId, ...patch }),
  });
  return res.user;
}

export async function apiPetOwnDuck(serverUrl: string, userId: string): Promise<UserProfile> {
  const res = await requestJson<{ ok: true; user: UserProfile }>(serverUrl, '/api/user/pet-duck', {
    method: 'POST',
    body: JSON.stringify({ userId }),
  });
  return res.user;
}

export async function apiAdjustCoins(
  serverUrl: string,
  userId: string,
  delta: number,
  moodDelta = 0
): Promise<UserProfile> {
  const res = await requestJson<{ ok: true; user: UserProfile }>(serverUrl, '/api/user/coins', {
    method: 'POST',
    body: JSON.stringify({ userId, delta, moodDelta }),
  });
  return res.user;
}

export async function apiGetFriends(
  serverUrl: string,
  userId: string
): Promise<{ friends: FriendItem[]; pendingRequests: PendingFriendRequest[] }> {
  const res = await requestJson<{
    ok: true;
    friends: FriendItem[];
    pendingRequests: PendingFriendRequest[];
  }>(serverUrl, `/api/friends/${encodeURIComponent(userId)}`);
  return { friends: res.friends, pendingRequests: res.pendingRequests };
}

export async function apiSendFriendRequest(
  serverUrl: string,
  fromUserId: string,
  targetCodeOrId: string
): Promise<{
  requestId: number;
  alreadyFriends?: boolean;
  targetUser: { id: string; nickname: string; friend_code: string };
}> {
  return requestJson(serverUrl, '/api/friends/request', {
    method: 'POST',
    body: JSON.stringify({ fromUserId, targetCodeOrId }),
  });
}

export async function apiRespondFriendRequest(
  serverUrl: string,
  userId: string,
  requestId: number,
  accept: boolean
): Promise<{ accepted: boolean }> {
  return requestJson(serverUrl, '/api/friends/respond', {
    method: 'POST',
    body: JSON.stringify({ userId, requestId, accept }),
  });
}

export async function apiBuyShopItem(
  serverUrl: string,
  userId: string,
  itemId: string
): Promise<{ user: UserProfile; item: ShopItem }> {
  return requestJson(serverUrl, '/api/shop/buy', {
    method: 'POST',
    body: JSON.stringify({ userId, itemId }),
  });
}

export async function apiSubmitMinigameScore(
  serverUrl: string,
  userId: string,
  score: number,
  gameId = 'duck_catch_food'
): Promise<{
  user: UserProfile;
  score: number;
  bestScore: number;
  rewardCoins: number;
  leaderboard: LeaderboardEntry[];
}> {
  return requestJson(serverUrl, '/api/minigame/score', {
    method: 'POST',
    body: JSON.stringify({ userId, gameId, score }),
  });
}

export async function apiGetLeaderboard(
  serverUrl: string,
  userId: string,
  gameId = 'duck_catch_food'
): Promise<LeaderboardEntry[]> {
  const res = await requestJson<{ ok: true; leaderboard: LeaderboardEntry[] }>(
    serverUrl,
    `/api/minigame/leaderboard/${encodeURIComponent(userId)}?gameId=${encodeURIComponent(gameId)}`
  );
  return res.leaderboard;
}

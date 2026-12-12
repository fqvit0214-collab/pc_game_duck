import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import {
  isValidDuckId,
  normalizeAvatarId,
  SHOP_ITEM_MAP,
  type ShopItemMeta,
} from './constants.js';

export interface UserRecord {
  id: string;
  friend_code: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  coins: number;
  mood: number;
  hunger: number;
  created_at: string;
}

export interface FriendUserRow {
  id: string;
  friend_code: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
}

export interface PendingRequestRow {
  requestId: number;
  fromUserId: string;
  friend_code: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  created_at: string;
}

export interface LeaderboardRow {
  userId: string;
  nickname: string;
  avatar_id: string;
  duck_id: string;
  best_score: number;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, '../data/duck_town.db');
const dbFilePath = process.env.DUCK_TOWN_DB_PATH
  ? path.resolve(process.env.DUCK_TOWN_DB_PATH)
  : defaultDbPath;

fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
const db = new DatabaseSync(dbFilePath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    friend_code TEXT UNIQUE NOT NULL,
    nickname TEXT NOT NULL,
    avatar_id TEXT NOT NULL DEFAULT 'avatar_01_overalls',
    duck_id TEXT NOT NULL DEFAULT 'duck_01_snow',
    coins INTEGER NOT NULL DEFAULT 300,
    mood INTEGER NOT NULL DEFAULT 85,
    hunger INTEGER NOT NULL DEFAULT 80,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS friendships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    friend_id TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, friend_id)
  );

  CREATE TABLE IF NOT EXISTS minigame_scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    game_id TEXT NOT NULL,
    best_score INTEGER NOT NULL DEFAULT 0,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, game_id)
  );
`);

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DEFAULT_NICKNAMES = ['小希', '糖糖', '阿宝', '团子', '乐乐', '朵朵', '果果', '可可'];

function generateFriendCode(): string {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    let suffix = '';
    const bytes = crypto.randomBytes(6);
    for (let idx = 0; idx < 4; idx += 1) {
      suffix += CODE_CHARS[bytes[idx] % CODE_CHARS.length];
    }
    const candidate = `DUCK-${suffix}`;
    const existing = db.prepare('SELECT id FROM users WHERE friend_code = ?').get(candidate);
    if (!existing) return candidate;
  }
  return `DUCK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function clampStat(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

function toUserRecord(row: unknown): UserRecord | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  return {
    id: String(r.id),
    friend_code: String(r.friend_code),
    nickname: String(r.nickname),
    avatar_id: normalizeAvatarId(String(r.avatar_id)) ?? 'avatar_01_overalls',
    duck_id: isValidDuckId(String(r.duck_id)) ? String(r.duck_id) : 'duck_01_snow',
    coins: Number(r.coins),
    mood: Number(r.mood),
    hunger: Number(r.hunger),
    created_at: String(r.created_at ?? ''),
  };
}

export function getDatabasePath(): string {
  return dbFilePath;
}

export function createGuestUser(nicknameInput?: string): UserRecord {
  const userId = `u_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const friendCode = generateFriendCode();
  const cleanName = typeof nicknameInput === 'string' && nicknameInput.trim()
    ? nicknameInput.trim().slice(0, 12)
    : DEFAULT_NICKNAMES[Math.floor(Math.random() * DEFAULT_NICKNAMES.length)];

  db.prepare(
    `INSERT INTO users (id, friend_code, nickname, avatar_id, duck_id, coins, mood, hunger)
     VALUES (?, ?, ?, 'avatar_01_overalls', 'duck_01_snow', 300, 85, 80)`
  ).run(userId, friendCode, cleanName);

  const created = getUserById(userId);
  if (!created) {
    throw new Error('Failed to create guest user');
  }
  return created;
}

export function getUserById(userId: string): UserRecord | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return toUserRecord(row);
}

export function getUserByFriendCode(friendCode: string): UserRecord | null {
  const normalized = friendCode.trim().toUpperCase();
  const row = db.prepare('SELECT * FROM users WHERE UPPER(friend_code) = ?').get(normalized);
  return toUserRecord(row);
}

export function updateUserProfile(
  userId: string,
  patch: { nickname?: string; avatar_id?: string; avatarId?: string; duck_id?: string; duckId?: string }
): { ok: true; user: UserRecord } | { ok: false; status: number; error: string } {
  const current = getUserById(userId);
  if (!current) {
    return { ok: false, status: 404, error: '用户不存在' };
  }

  let nextNickname = current.nickname;
  if (patch.nickname !== undefined) {
    const trimmed = String(patch.nickname).trim();
    if (!trimmed || trimmed.length > 12) {
      return { ok: false, status: 400, error: '昵称长度需在 1~12 个字符之间' };
    }
    nextNickname = trimmed;
  }

  let nextAvatar = current.avatar_id;
  const rawAvatar = patch.avatar_id ?? patch.avatarId;
  if (rawAvatar !== undefined) {
    const normalized = normalizeAvatarId(rawAvatar);
    if (!normalized) {
      return { ok: false, status: 400, error: '无效的角色形象 ID' };
    }
    nextAvatar = normalized;
  }

  let nextDuck = current.duck_id;
  const rawDuck = patch.duck_id ?? patch.duckId;
  if (rawDuck !== undefined) {
    if (!isValidDuckId(rawDuck)) {
      return { ok: false, status: 400, error: '无效的柯尔鸭 ID' };
    }
    nextDuck = rawDuck.trim();
  }

  db.prepare(
    'UPDATE users SET nickname = ?, avatar_id = ?, duck_id = ? WHERE id = ?'
  ).run(nextNickname, nextAvatar, nextDuck, userId);

  const updated = getUserById(userId)!;
  return { ok: true, user: updated };
}

export function purchaseShopItem(
  userId: string,
  itemId: string
): { ok: true; user: UserRecord; item: ShopItemMeta } | { ok: false; status: number; error: string } {
  const user = getUserById(userId);
  if (!user) {
    return { ok: false, status: 404, error: '用户不存在' };
  }
  const item = SHOP_ITEM_MAP.get(itemId);
  if (!item) {
    return { ok: false, status: 404, error: '商品不存在' };
  }
  if (user.coins < item.price) {
    return { ok: false, status: 400, error: '金币不足，去游乐场玩小游戏赚金币吧！' };
  }

  const nextCoins = user.coins - item.price;
  const nextHunger = clampStat(user.hunger + item.hungerDelta);
  const nextMood = clampStat(user.mood + item.moodDelta);

  db.prepare(
    'UPDATE users SET coins = ?, hunger = ?, mood = ? WHERE id = ?'
  ).run(nextCoins, nextHunger, nextMood, userId);

  return { ok: true, user: getUserById(userId)!, item };
}

export function petOwnDuck(
  userId: string
): { ok: true; user: UserRecord } | { ok: false; status: number; error: string } {
  const user = getUserById(userId);
  if (!user) {
    return { ok: false, status: 404, error: '用户不存在' };
  }
  const nextMood = clampStat(user.mood + 6);
  db.prepare('UPDATE users SET mood = ? WHERE id = ?').run(nextMood, userId);
  return { ok: true, user: getUserById(userId)! };
}

export function adjustUserCoins(
  userId: string,
  rawDelta: number,
  rawMoodDelta = 0
): { ok: true; user: UserRecord } | { ok: false; status: number; error: string } {
  const user = getUserById(userId);
  if (!user) {
    return { ok: false, status: 404, error: '用户不存在' };
  }
  const delta = Math.trunc(Number(rawDelta));
  if (!Number.isFinite(delta) || delta < -2000 || delta > 2000) {
    return { ok: false, status: 400, error: '无效的金币变更数额' };
  }
  const nextCoins = user.coins + delta;
  if (nextCoins < 0) {
    return { ok: false, status: 400, error: '金币不足' };
  }
  const moodDelta = Math.max(-20, Math.min(30, Math.trunc(Number(rawMoodDelta) || 0)));
  const nextMood = clampStat(user.mood + moodDelta);
  db.prepare('UPDATE users SET coins = ?, mood = ? WHERE id = ?').run(nextCoins, nextMood, userId);
  return { ok: true, user: getUserById(userId)! };
}

export function areFriends(userA: string, userB: string): boolean {
  const row = db
    .prepare(
      `SELECT id FROM friendships
       WHERE status = 'accepted'
         AND ((user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?))
       LIMIT 1`
    )
    .get(userA, userB, userB, userA);
  return Boolean(row);
}

export function createFriendRequest(
  fromUserId: string,
  targetCodeOrId: string
):
  | { ok: true; requestId: number; targetUser: UserRecord; alreadyFriends?: boolean }
  | { ok: false; status: number; error: string } {
  const sender = getUserById(fromUserId);
  if (!sender) {
    return { ok: false, status: 404, error: '当前用户不存在' };
  }
  const trimmed = String(targetCodeOrId ?? '').trim();
  if (!trimmed) {
    return { ok: false, status: 400, error: '请输入好友码或选择玩家' };
  }
  const target = getUserByFriendCode(trimmed) ?? getUserById(trimmed);
  if (!target) {
    return { ok: false, status: 404, error: '未找到对应好友码的小朋友' };
  }
  if (target.id === sender.id) {
    return { ok: false, status: 400, error: '不能添加自己为好友哦' };
  }
  if (areFriends(sender.id, target.id)) {
    return { ok: true, requestId: 0, targetUser: target, alreadyFriends: true };
  }

  // Check if target already sent a pending request to sender; if so, auto-accept
  const reversePending = db
    .prepare(
      `SELECT id FROM friendships WHERE user_id = ? AND friend_id = ? AND status = 'pending'`
    )
    .get(target.id, sender.id) as { id?: number } | undefined;

  if (reversePending && reversePending.id) {
    db.prepare(`UPDATE friendships SET status = 'accepted' WHERE id = ?`).run(reversePending.id);
    db.prepare(
      `INSERT OR REPLACE INTO friendships (user_id, friend_id, status) VALUES (?, ?, 'accepted')`
    ).run(sender.id, target.id);
    return { ok: true, requestId: Number(reversePending.id), targetUser: target, alreadyFriends: true };
  }

  const existing = db
    .prepare(`SELECT id, status FROM friendships WHERE user_id = ? AND friend_id = ?`)
    .get(sender.id, target.id) as { id?: number; status?: string } | undefined;

  if (existing && existing.id) {
    return { ok: true, requestId: Number(existing.id), targetUser: target };
  }

  const info = db
    .prepare(`INSERT INTO friendships (user_id, friend_id, status) VALUES (?, ?, 'pending')`)
    .run(sender.id, target.id);

  return { ok: true, requestId: Number(info.lastInsertRowid), targetUser: target };
}

export function respondFriendRequest(
  userId: string,
  requestId: number,
  accept: boolean
):
  | { ok: true; accepted: boolean; fromUserId: string; toUserId: string }
  | { ok: false; status: number; error: string } {
  const row = db
    .prepare(`SELECT id, user_id, friend_id, status FROM friendships WHERE id = ?`)
    .get(requestId) as { id: number; user_id: string; friend_id: string; status: string } | undefined;

  if (!row) {
    return { ok: false, status: 404, error: '好友申请不存在或已处理' };
  }
  if (row.friend_id !== userId) {
    return { ok: false, status: 403, error: '无权处理他人的好友申请' };
  }

  if (accept) {
    db.prepare(`UPDATE friendships SET status = 'accepted' WHERE id = ?`).run(requestId);
    db.prepare(
      `INSERT OR REPLACE INTO friendships (user_id, friend_id, status) VALUES (?, ?, 'accepted')`
    ).run(row.friend_id, row.user_id);
    return { ok: true, accepted: true, fromUserId: row.user_id, toUserId: row.friend_id };
  }

  db.prepare(`DELETE FROM friendships WHERE id = ?`).run(requestId);
  return { ok: true, accepted: false, fromUserId: row.user_id, toUserId: row.friend_id };
}

export function getFriendsAndPending(userId: string): {
  friends: FriendUserRow[];
  pendingRequests: PendingRequestRow[];
} {
  const friendRows = db
    .prepare(
      `SELECT DISTINCT u.id, u.friend_code, u.nickname, u.avatar_id, u.duck_id
       FROM friendships f
       JOIN users u ON u.id = f.friend_id
       WHERE f.user_id = ? AND f.status = 'accepted'
       ORDER BY u.nickname ASC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  const pendingRows = db
    .prepare(
      `SELECT f.id AS requestId, u.id AS fromUserId, u.friend_code, u.nickname, u.avatar_id, u.duck_id, f.created_at
       FROM friendships f
       JOIN users u ON u.id = f.user_id
       WHERE f.friend_id = ? AND f.status = 'pending'
       ORDER BY f.created_at DESC`
    )
    .all(userId) as Array<Record<string, unknown>>;

  return {
    friends: friendRows.map((r) => ({
      id: String(r.id),
      friend_code: String(r.friend_code),
      nickname: String(r.nickname),
      avatar_id: normalizeAvatarId(String(r.avatar_id)) ?? 'avatar_01_overalls',
      duck_id: isValidDuckId(String(r.duck_id)) ? String(r.duck_id) : 'duck_01_snow',
    })),
    pendingRequests: pendingRows.map((r) => ({
      requestId: Number(r.requestId),
      fromUserId: String(r.fromUserId),
      friend_code: String(r.friend_code),
      nickname: String(r.nickname),
      avatar_id: normalizeAvatarId(String(r.avatar_id)) ?? 'avatar_01_overalls',
      duck_id: isValidDuckId(String(r.duck_id)) ? String(r.duck_id) : 'duck_01_snow',
      created_at: String(r.created_at ?? ''),
    })),
  };
}

export function submitMinigameScore(
  userId: string,
  gameId: string,
  rawScore: number
):
  | { ok: true; user: UserRecord; score: number; bestScore: number; rewardCoins: number }
  | { ok: false; status: number; error: string } {
  const user = getUserById(userId);
  if (!user) {
    return { ok: false, status: 404, error: '用户不存在' };
  }
  const score = Math.max(0, Math.min(9999, Math.floor(Number(rawScore) || 0)));
  const cleanGameId = (gameId || 'duck_catch_food').trim().slice(0, 40);
  const rewardCoins = Math.max(15, Math.min(300, Math.round(score * 0.6)));
  const nextCoins = user.coins + rewardCoins;
  const nextMood = clampStat(user.mood + 10);

  db.prepare('UPDATE users SET coins = ?, mood = ? WHERE id = ?').run(nextCoins, nextMood, userId);

  const existing = db
    .prepare('SELECT best_score FROM minigame_scores WHERE user_id = ? AND game_id = ?')
    .get(userId, cleanGameId) as { best_score?: number } | undefined;

  const bestScore = Math.max(score, Number(existing?.best_score ?? 0));
  db.prepare(
    `INSERT INTO minigame_scores (user_id, game_id, best_score, updated_at)
     VALUES (?, ?, ?, CURRENT_TIMESTAMP)
     ON CONFLICT(user_id, game_id) DO UPDATE SET
       best_score = CASE WHEN excluded.best_score > minigame_scores.best_score THEN excluded.best_score ELSE minigame_scores.best_score END,
       updated_at = CURRENT_TIMESTAMP`
  ).run(userId, cleanGameId, bestScore);

  return {
    ok: true,
    user: getUserById(userId)!,
    score,
    bestScore,
    rewardCoins,
  };
}

export function getMinigameLeaderboard(userId: string, gameId = 'duck_catch_food'): LeaderboardRow[] {
  const cleanGameId = (gameId || 'duck_catch_food').trim().slice(0, 40);
  const rows = db
    .prepare(
      `SELECT u.id AS userId, u.nickname, u.avatar_id, u.duck_id, COALESCE(ms.best_score, 0) AS best_score
       FROM users u
       LEFT JOIN minigame_scores ms ON ms.user_id = u.id AND ms.game_id = ?
       WHERE u.id = ?
          OR u.id IN (
            SELECT friend_id FROM friendships WHERE user_id = ? AND status = 'accepted'
          )
       ORDER BY best_score DESC, u.nickname ASC
       LIMIT 20`
    )
    .all(cleanGameId, userId, userId) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    userId: String(r.userId),
    nickname: String(r.nickname),
    avatar_id: normalizeAvatarId(String(r.avatar_id)) ?? 'avatar_01_overalls',
    duck_id: isValidDuckId(String(r.duck_id)) ? String(r.duck_id) : 'duck_01_snow',
    best_score: Number(r.best_score ?? 0),
  }));
}

export function closeDatabase(): void {
  db.close();
}

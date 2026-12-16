import { emptyBag, transact, type Order, type Bag, type Receipt } from './market.js';
import fs from 'node:fs';
import { isWaist } from './waist.js';
import { applyOperation, type Collection, type WardrobeRequest, type WardrobeReply } from './wardrobe.js';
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
  /** Outing team, lead duck first, at most 3 entries. */
  duck_ids: string[];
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

const userColumns = db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
if (!userColumns.some((column) => column.name === 'duck_ids')) {
  db.exec("ALTER TABLE users ADD COLUMN duck_ids TEXT NOT NULL DEFAULT '[]'");
}

/** Outing team list: lead duck first, unique valid ids, at most 3 entries. */
function normalizeDuckIds(leadId: string, raw: unknown): string[] {
  let ids: string[] = [];
  if (Array.isArray(raw)) {
    ids = raw.filter((value): value is string => typeof value === 'string');
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) ids = parsed.filter((value): value is string => typeof value === 'string');
    } catch {
      // Ignore malformed stored JSON and fall back to the lead duck.
    }
  }
  const unique: string[] = [];
  for (const id of [leadId, ...ids]) {
    if (isValidDuckId(id) && !unique.includes(id)) unique.push(id);
  }
  return unique.slice(0, 10);
}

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
    duck_ids: normalizeDuckIds(isValidDuckId(String(r.duck_id)) ? String(r.duck_id) : 'duck_01_snow', r.duck_ids),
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
  patch: { nickname?: string; avatar_id?: string; avatarId?: string; duck_id?: string; duckId?: string; duck_ids?: unknown; duckIds?: unknown }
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

  const rawIds = patch.duck_ids ?? patch.duckIds;
  let idList: string[] | undefined;
  if (rawIds !== undefined) {
    if (!Array.isArray(rawIds) || rawIds.some((value) => typeof value !== 'string' || !isValidDuckId(value))) {
      return { ok: false, status: 400, error: '无效的柯尔鸭 ID' };
    }
    if (rawIds.length > 10) {
      return { ok: false, status: 400, error: '最多同时带 10 只鸭子出行' };
    }
    idList = rawIds as string[];
    if (rawDuck === undefined && idList.length > 0) {
      nextDuck = idList[0].trim();
    }
  }
  const nextIds = normalizeDuckIds(nextDuck, idList ?? current.duck_ids);

  db.prepare(
    'UPDATE users SET nickname = ?, avatar_id = ?, duck_id = ?, duck_ids = ? WHERE id = ?'
  ).run(nextNickname, nextAvatar, nextDuck, JSON.stringify(nextIds), userId);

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

db.exec(`
  CREATE TABLE IF NOT EXISTS travel_log (
    user_id TEXT NOT NULL REFERENCES users(id),
    reward TEXT NOT NULL,
    earned TEXT NOT NULL,
    PRIMARY KEY(user_id,reward)
  );
`);

db.exec(`CREATE TABLE IF NOT EXISTS journey_v2(
  user_id TEXT PRIMARY KEY REFERENCES users(id),
  level INTEGER NOT NULL, snapshot TEXT NOT NULL, moments TEXT NOT NULL
)`);

type SyncRecord=Record<string,unknown>;
function saveTrip(userId:string, stamps:Record<string,string>, raw:unknown, memories:unknown, story:boolean) {
  const row=db.prepare('SELECT level,snapshot,moments FROM journey_v2 WHERE user_id=?').get(userId);
  const prior:SyncRecord=row?JSON.parse(String(row.snapshot)):{};
  const history:SyncRecord[]=row?JSON.parse(String(row.moments)):[];
  const source=raw && typeof raw==='object'?raw as SyncRecord:{};
  const account=getUserById(userId)!;
  const all=new Map(history.map(m=>[m.id,m]));
  if(Array.isArray(memories))for(const item of memories.slice(0,120)){
    if(!item || typeof item.id!=='string' || all.has(item.id) || item.id.length>100 ||
      typeof item.day!=='string' || typeof item.title!=='string' || !Array.isArray(item.companions) ||
      !/^(town|map[2-9]|map10)$/.test(item.map) || JSON.stringify(item).length>1800)continue;
    const copy={...item};
    delete copy.photo;
    all.set(item.id,copy);
  }
  const entries=Array.from(all.values());
  const important=(item:SyncRecord)=>String(item.id).startsWith('gift-') || item.id==='first';
  const pinned=entries.filter(important).slice(0,11);
  const items=[...pinned,...entries.filter(m=>!important(m)).slice(-(240-pinned.length))];
  const picnic=prior.picnic===true || items.some(m=>m.id==='gift-map2' && m.map==='map2');
  // Freeze the historic entitlement on migration. Afterwards buying or saving coins
  // must not move the milestone for accounts using journey progression.
  const legacy=Math.max(1,Math.min(10,Math.floor((account.coins+account.mood*2)/120)));
  const base=!story || !row ? legacy : 1;
  const unlocked=story ? Math.max(picnic?4:3,...Object.keys(stamps).map(k=>Math.min(10,Number(k.slice(3))+1))) : 1;
  const level=Math.max(Number(row?.level)||1,base,unlocked);
  const snapshot:SyncRecord={...prior,picnic};
  const revision=Number(source.revision);
  const newer=Number.isSafeInteger(revision)&&revision>=Number(prior.revision??0)&&revision<=Date.now()+300000;
  if(newer){
    snapshot.revision=revision;
    if(typeof source.lastStop==='string' && /^map([2-9]|10)$/.test(source.lastStop))snapshot.lastStop=source.lastStop;
    if(typeof source.firstSeed==='string' && !prior.firstSeed && /^\d{4}-\d{2}-\d{2}$/.test(source.firstSeed))snapshot.firstSeed=source.firstSeed;
    if(typeof source.letterDay==='string' && /^\d{4}-\d{2}-\d{2}$/.test(source.letterDay) &&
        source.letterDay>=String(prior.letterDay??'') && Number.isInteger(source.letterStep)){
      const step=source.letterDay===prior.letterDay?Number(prior.letterStep):0;
      snapshot.letterDay=source.letterDay;
      snapshot.letterStep=Math.min(4,Math.max(step,Number(source.letterStep)));
    }
    if(source.fields && typeof source.fields==='object'){
      const fields=Object.entries(source.fields as Record<string,SyncRecord>).filter(([key,value])=>
        /^m3_plot[1-6]$/.test(key) && !!value && (value.stage===1 || value.stage===2) &&
        typeof value.day==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value.day) &&
        typeof value.event==='string' && /^[a-f\d-]{36}$/.test(value.event));
      snapshot.fields=Object.fromEntries(fields);
    }
    for(const k of ['basket','wave','rested','silhouette','identified','trail','sugar','ticket','stars']){
      snapshot[k]=!!prior[k]||source[k]===true;
    }
    for(const k of ['orders','snow','balloon','sand','bakedAt','syrupAt']){
      const n=Number(source[k]);
      if(Number.isSafeInteger(n)&&n>=0 && n<=Date.now()+86400000){
        if(k==='snow'||k==='orders')snapshot[k]=Math.max(Number(prior[k]??0),Math.min(n,k==='snow'?3:1000000));
        else if(k!=='balloon'||n<=8)snapshot[k]=n;
      }
    }
    if(Number(source.orders)<Number(prior.orders??0)){
      snapshot.baking=prior.baking;
      snapshot.bakedAt=prior.bakedAt;
    }else if(['idle','order','mixed','oven','ready'].includes(String(source.baking)))snapshot.baking=source.baking;
    const filling=source.filling;
    if(filling && typeof filling==='object')snapshot.filling=Object.fromEntries(Object.entries(filling)
      .filter(([k,v])=>/^tap[0-3]$/.test(k)&&Number.isSafeInteger(v)&&v<Date.now()+86400000));
  }
  const lists:[string,RegExp,number][]=[
    ['shells',/^shell[0-7]$/,5],['notes',/^tone[0-7]$/,8],['buckets',/^tap[0-3]$/,2],
    ['rides',/^(horse|wheel)$/,2],['fish',/^fish[0-2]$/,3],['lamps',/^lamp[0-5]$/,6]
  ];
  for(const [key,valid,max] of lists){
    const values=source[key];
    const ordered=Array.isArray(values)?values.filter(v=>typeof v==='string'&&valid.test(v)):[];
    snapshot[key]=[...new Set([...(prior[key] as string[]||[]),...ordered])].slice(0,max);
  }
  const collected=snapshot.buckets as string[];
  if(snapshot.filling){
    const free=Math.max(0,2-collected.length);
    snapshot.filling=Object.fromEntries(Object.entries(snapshot.filling).filter(([k])=>!collected.includes(k)).slice(0,free));
  }
  const lastRest=db.prepare("SELECT MAX(earned) AS day FROM travel_log WHERE user_id=? AND reward LIKE 'rest:%'").get(userId);
  if(lastRest?.day)snapshot.warmthDay=lastRest.day;
  db.prepare('INSERT INTO journey_v2 VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET level=excluded.level,snapshot=excluded.snapshot,moments=excluded.moments')
    .run(userId,level,JSON.stringify(snapshot),JSON.stringify(items));
  return {level,snapshot,items};
}

export function syncJourney(userId:string, records:Record<string,string>, warm:boolean, raw?:unknown, memories?:unknown, story=false) {
  const insert=db.prepare('INSERT OR IGNORE INTO travel_log(user_id,reward,earned) VALUES(?,?,?)');
  const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'});
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const key of ['map4','map5','map6','map7','map8','map9','map10']) {
      const date=records[key];
      if(typeof date==='string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date))insert.run(userId,key,date);
    }
    const record=raw as SyncRecord|undefined;
    const recovered=record?.rested===true && record.warmthDay===today && record.restClaim===today;
    const restReceipt=warm || recovered ? today : '';
    if(restReceipt && insert.run(userId,'rest:'+today,today).changes){
      db.prepare('UPDATE users SET mood=min(100,mood+2) WHERE id=?').run(userId);
    }
    const rows=db.prepare("SELECT reward,earned FROM travel_log WHERE user_id=? AND reward LIKE 'map%'").all(userId);
    const stamps=Object.fromEntries(rows.map(v=>[String(v.reward),String(v.earned)]));
    const data=saveTrip(userId,stamps,raw,memories,story);
    const claim=(raw as SyncRecord|undefined)?.picnicClaim;
    let picnicReceipt='';
    if(typeof claim==='string' && /^\d{4}-\d{2}-\d{2}$/.test(claim) && claim<=today &&
        data.snapshot.picnic && data.items.some(m=>m.id==='picnic-'+claim && m.day===claim && m.map==='map2')){
      if(insert.run(userId,'picnic:'+claim,claim).changes){
        db.prepare('UPDATE users SET mood=min(100,mood+2) WHERE id=?').run(userId);
      }
      picnicReceipt=claim;
    }
    const crops:string[]=[];
    if(Array.isArray(record?.harvestQueue) && data.items.some(m=>m.id==='gift-map3' && m.map==='map3')){
      for(const event of record.harvestQueue.slice(0,256)){
        if(typeof event!=='string' || !/^[a-f\d-]{36}$/.test(event))continue;
        if(insert.run(userId,'harvest:'+event,today).changes){
          db.prepare('UPDATE users SET coins=coins+15,mood=min(100,mood+1) WHERE id=?').run(userId);
        }
        crops.push(event);
      }
    }
    const {coins,mood}=getUserById(userId)!;
    db.exec('COMMIT');
    return {ok:true,stamps,mood,coins,crops,picnicReceipt,restReceipt,...data};
  }catch(error){db.exec('ROLLBACK');throw error;}
}

db.exec(`
  CREATE TABLE IF NOT EXISTS wardrobe_v1(
    player TEXT PRIMARY KEY REFERENCES users(id), data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS waist_equipment(
    player TEXT PRIMARY KEY REFERENCES users(id), item TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS wardrobe_receipts(
    player TEXT REFERENCES users(id), event TEXT, operation TEXT NOT NULL, result TEXT NOT NULL,
    PRIMARY KEY(player,event)
  );
`);

function readWardrobe(player:string):Collection | undefined {
  const row = db.prepare('SELECT data FROM wardrobe_v1 WHERE player=?').get(player);
  if(!row) return;
  const collection:Collection = JSON.parse(String(row.data));
  // 0.4.2 retains all owned IDs but removes the equipped field on its next write.
  // An explicit null in newer saves is an intentional unequip.
  const id = Object.hasOwn(collection,'equippedWaist') ? collection.equippedWaist :
    db.prepare('SELECT item FROM waist_equipment WHERE player=?').get(player)?.item;
  collection.equippedWaist = isWaist(id) && collection.owned.includes(id) ? id : null;
  return collection;
}

export function getEquippedWaist(player:string):string|null {
  return readWardrobe(player)?.equippedWaist ?? null;
}

export function wardrobeTransaction(player:string,request:WardrobeRequest):WardrobeReply{
  if(!request.operation || !/^[a-zA-Z0-9-]{8,80}$/.test(request.id))return {ok:false,error:'请重新打开衣橱'};
  const op=JSON.stringify(request.operation);
  db.exec('BEGIN IMMEDIATE');
  try {
    const account=getUserById(player);
    if(!account)throw new Error('未找到玩家');
    const previous=db.prepare('SELECT operation,result FROM wardrobe_receipts WHERE player=? AND event=?')
      .get(player,request.id);
    const initial=Number.isInteger(request.pity)?Math.min(29,Math.max(0,request.pity)):0;
    const inventory:Collection=readWardrobe(player) ?? {owned:['duck_001','avatar_001'],points:0,pity:initial};
    if(previous){
      const receipt:WardrobeReply=JSON.parse(String(previous.result));
      db.exec('COMMIT');
      if(op!==previous.operation)return {ok:false,error:'操作编号已使用'};
      return receipt.ok?{...receipt,...inventory,coins:account.coins}:receipt;
    }
    const result=applyOperation(inventory,account.coins,request);
    if(result.ok){
      const {owned,points,pity,equippedWaist}=result;
      db.prepare('INSERT INTO wardrobe_v1 VALUES(?,?) ON CONFLICT(player) DO UPDATE SET data=excluded.data')
        .run(player,JSON.stringify({owned,points,pity,equippedWaist}));
      if(equippedWaist){
        db.prepare('INSERT INTO waist_equipment VALUES(?,?) ON CONFLICT(player) DO UPDATE SET item=excluded.item')
          .run(player,equippedWaist);
      }else{
        db.prepare('DELETE FROM waist_equipment WHERE player=?').run(player);
      }
      if(account.coins!==result.coins)db.prepare('UPDATE users SET coins=? WHERE id=?').run(result.coins,player);
    }
    if(request.operation.action!=='read'){
      db.prepare('INSERT INTO wardrobe_receipts VALUES(?,?,?,?)').run(player,request.id,op,JSON.stringify(result));
    }
    db.exec('COMMIT');
    return result;
  } catch(error){
    db.exec('ROLLBACK');
    throw error;
  }
}

export function closeDatabase(): void {
  db.close();
}

db.exec(`
  CREATE TABLE IF NOT EXISTS market_bags(
    owner TEXT PRIMARY KEY REFERENCES users(id), data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS market_log(
    owner TEXT NOT NULL REFERENCES users(id), op TEXT NOT NULL, payload TEXT NOT NULL,
    ok INTEGER NOT NULL, message TEXT NOT NULL, PRIMARY KEY(owner,op)
  );
`);

// Replaying a receipt returns its original outcome with the latest wallet and inventory.
export function marketRequest(owner:string,order?:Order):Receipt|null {
  db.exec('BEGIN IMMEDIATE');
  try {
    const user=getUserById(owner);
    if(!user){db.exec('ROLLBACK');return null;}
    const {coins,hunger,mood}=user;
    const row=db.prepare('SELECT data FROM market_bags WHERE owner=?').get(owner);
    const bag:Bag=row?JSON.parse(String(row.data)):emptyBag();
    let result:Receipt={bag,wallet:{coins,hunger,mood},ok:true,message:''};
    if(order){
      if(typeof order.id!=='string'||!order.id.length||order.id.length>100)throw new Error('无效的订单编号');
      const payload=JSON.stringify(order);
      if(payload.length>900)throw new Error('订单内容过长');
      const old=db.prepare('SELECT payload,ok,message FROM market_log WHERE owner=? AND op=?').get(owner,order.id);
      if(old){
        if(old.payload!==payload)throw new Error('订单内容不一致');
        result.ok=!!old.ok;
        result.message=String(old.message);
      }else{
        result=transact(user,bag,order);
        if(result.ok){
          const next=result.wallet;
          db.prepare('UPDATE users SET coins=?,hunger=?,mood=? WHERE id=?').run(next.coins,next.hunger,next.mood,owner);
          db.prepare('INSERT INTO market_bags(owner,data) VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET data=excluded.data')
            .run(owner,JSON.stringify(result.bag));
        }
        db.prepare('INSERT INTO market_log VALUES(?,?,?,?,?)').run(owner,order.id,payload,Number(result.ok),result.message);
      }
    }
    db.exec('COMMIT');
    return result;
  }catch(error){
    db.exec('ROLLBACK');
    throw error;
  }
}

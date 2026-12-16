import http from 'node:http';
import { createRequire } from 'node:module';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import {
  ALLOWED_EMOTES,
  AVATAR_CATALOG,
  DUCK_CATALOG,
  SHOP_ITEMS,
} from './constants.js';
import {
  adjustUserCoins,
  closeDatabase,
  createFriendRequest,
  createGuestUser,
  getDatabasePath,
  getFriendsAndPending,
  getMinigameLeaderboard,
  getUserById,
  petOwnDuck,
  purchaseShopItem,
  marketRequest,
  respondFriendRequest,
  submitMinigameScore,
  updateUserProfile,
} from './db.js';
import { RoomManager } from './roomManager.js';
import { attachNativeWsBridge } from './wsBridge.js';

const {version}=createRequire(import.meta.url)('../package.json');
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = http.createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PATCH'],
  },
});

const roomManager = new RoomManager();
io.on('connection', (socket) => {
  roomManager.registerSocket(socket);
});
const nativeWss = attachNativeWsBridge(httpServer, roomManager);

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'duck-town-game-server',
    version,
    v2Features: true,
    engine3d: true,
    catalogV2Version: '2.0.0',
    multiplatform: true,
    protocols: ['socket.io', 'ws'],
    dbPath: getDatabasePath(),
  });
});

app.get('/api/catalog', (_req, res) => {
  res.json({
    ducks: DUCK_CATALOG,
    avatars: AVATAR_CATALOG,
    shopItems: SHOP_ITEMS,
    emotes: ALLOWED_EMOTES,
  });
});

app.post('/api/auth/guest', (req, res) => {
  try {
    const nickname = typeof req.body?.nickname === 'string' ? req.body.nickname : undefined;
    const user = createGuestUser(nickname);
    res.status(201).json({ ok: true, user });
  } catch (err) {
    res.status(500).json({ ok: false, error: err instanceof Error ? err.message : '创建游客账号失败' });
  }
});

app.get('/api/user/:id', (req, res) => {
  const userId = String(req.params.id ?? '').trim();
  const user = getUserById(userId);
  if (!user) {
    res.status(404).json({ ok: false, error: '用户不存在' });
    return;
  }
  res.json({ ok: true, user });
});

app.patch('/api/user/profile', (req, res) => {
  const userId = String(req.body?.userId ?? req.body?.id ?? '').trim();
  if (!userId) {
    res.status(400).json({ ok: false, error: '缺少 userId' });
    return;
  }
  const result = updateUserProfile(userId, {
    nickname: req.body?.nickname,
    avatar_id: req.body?.avatar_id,
    avatarId: req.body?.avatarId,
    duck_id: req.body?.duck_id,
    duckId: req.body?.duckId,
    duck_ids: req.body?.duck_ids,
    duckIds: req.body?.duckIds,
  });
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  roomManager.broadcastUserProfileUpdate(
    result.user.id,
    result.user.nickname,
    result.user.avatar_id,
    result.user.duck_id,
    result.user.duck_ids
  );
  res.json({ ok: true, user: result.user });
});

app.post('/api/user/pet-duck', (req, res) => {
  const userId = String(req.body?.userId ?? '').trim();
  if (!userId) {
    res.status(400).json({ ok: false, error: '缺少 userId' });
    return;
  }
  const result = petOwnDuck(userId);
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, user: result.user });
});

app.post('/api/user/coins', (req, res) => {
  const userId = String(req.body?.userId ?? '').trim();
  if (!userId) {
    res.status(400).json({ ok: false, error: '缺少 userId' });
    return;
  }
  const result = adjustUserCoins(userId, Number(req.body?.delta ?? 0), Number(req.body?.moodDelta ?? 0));
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, user: result.user });
});

app.get('/api/friends/:userId', (req, res) => {
  const userId = String(req.params.userId ?? '').trim();
  const user = getUserById(userId);
  if (!user) {
    res.status(404).json({ ok: false, error: '用户不存在' });
    return;
  }
  const data = getFriendsAndPending(userId);
  const friends = data.friends.map((f) => {
    const st = roomManager.getOnlineStatus(f.id);
    return {
      ...f,
      online: st.online,
      roomId: st.roomId ?? null,
      zone: st.zone ?? '离线',
    };
  });
  res.json({
    ok: true,
    friends,
    pendingRequests: data.pendingRequests,
  });
});

app.post('/api/friends/request', (req, res) => {
  const fromUserId = String(req.body?.fromUserId ?? '').trim();
  const targetCodeOrId = String(req.body?.targetCodeOrId ?? req.body?.friendCode ?? '').trim();
  const result = createFriendRequest(fromUserId, targetCodeOrId);
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  roomManager.notifyFriendsData(result.targetUser.id);
  roomManager.notifyFriendsData(fromUserId);
  res.status(201).json({
    ok: true,
    requestId: result.requestId,
    alreadyFriends: Boolean(result.alreadyFriends),
    targetUser: {
      id: result.targetUser.id,
      nickname: result.targetUser.nickname,
      friend_code: result.targetUser.friend_code,
    },
  });
});

app.post('/api/friends/respond', (req, res) => {
  const userId = String(req.body?.userId ?? '').trim();
  const requestId = Number(req.body?.requestId);
  const accept = Boolean(req.body?.accept);
  const result = respondFriendRequest(userId, requestId, accept);
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  roomManager.notifyFriendsData(result.fromUserId);
  roomManager.notifyFriendsData(result.toUserId);
  res.json({ ok: true, accepted: result.accepted });
});

app.post('/api/market', (req,res)=>{
  try {
    const result=marketRequest(String(req.body?.userId??''),req.body?.order);
    if(!result){res.status(404).json({error:'玩家不存在'});return;}
    res.json(result);
  }catch{
    res.status(400).json({error:'请核实订单后再试'});
  }
});

app.post('/api/shop/buy', (req, res) => {
  const userId = String(req.body?.userId ?? '').trim();
  const itemId = String(req.body?.itemId ?? '').trim();
  const result = purchaseShopItem(userId, itemId);
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  res.json({ ok: true, user: result.user, item: result.item });
});

app.post('/api/minigame/score', (req, res) => {
  const userId = String(req.body?.userId ?? '').trim();
  const gameId = String(req.body?.gameId ?? 'duck_catch_food').trim();
  const score = Number(req.body?.score ?? 0);
  const result = submitMinigameScore(userId, gameId, score);
  if (!result.ok) {
    res.status(result.status).json({ ok: false, error: result.error });
    return;
  }
  const leaderboard = getMinigameLeaderboard(userId, gameId);
  res.json({
    ok: true,
    user: result.user,
    score: result.score,
    bestScore: result.bestScore,
    rewardCoins: result.rewardCoins,
    leaderboard,
  });
});

app.get('/api/minigame/leaderboard/:userId', (req, res) => {
  const userId = String(req.params.userId ?? '').trim();
  const gameId = String(req.query?.gameId ?? 'duck_catch_food').trim();
  const leaderboard = getMinigameLeaderboard(userId, gameId);
  res.json({ ok: true, leaderboard });
});

httpServer.listen(PORT, HOST, () => {
  console.log(`[duck-town-server] listening on http://${HOST}:${PORT} (socket.io + /ws, db=${getDatabasePath()})`);
});

function shutdown() {
  nativeWss.close();
  io.close(() => {
    httpServer.close(() => {
      closeDatabase();
      process.exit(0);
    });
  });
}

// The integration harness imports these handles to run the compiled server in isolation.
export { app, io, httpServer, nativeWss, closeDatabase };

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

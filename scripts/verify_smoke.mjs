import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { io } from 'socket.io-client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'web-client', 'public', 'assets', 'assets_manifest.json');
const ASSETS_ROOT = path.join(ROOT, 'web-client', 'public', 'assets');
const SERVER_ENTRY = path.join(ROOT, 'game-server', 'dist', 'index.js');

const PORT = Number(process.env.SMOKE_PORT || 3101);
const BASE_URL = process.env.SMOKE_SERVER_URL || `http://127.0.0.1:${PORT}`;
const TEMP_DB = path.join(ROOT, 'game-server', 'data', `smoke_test_${Date.now()}.db`);

let serverProc = null;

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(pathname, init = {}) {
  const res = await fetch(`${BASE_URL}${pathname}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers || {}) },
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, body };
}

async function waitForHealth(timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`${BASE_URL}/api/health`);
      if (r.ok) return await r.json();
    } catch {
      // retry
    }
    await sleep(150);
  }
  throw new Error(`Server health check timed out at ${BASE_URL}`);
}

function waitForEvent(socket, eventName, predicate = () => true, timeoutMs = 500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out after ${timeoutMs}ms waiting for socket event "${eventName}"`));
    }, timeoutMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        resolve(payload);
      }
    }
    socket.on(eventName, handler);
  });
}

function assertNoEvent(socket, eventName, predicate, waitMs = 400) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      resolve(true);
    }, waitMs);

    function handler(payload) {
      if (predicate(payload)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        reject(new Error(`Unexpected socket event "${eventName}" received: ${JSON.stringify(payload)}`));
      }
    }
    socket.on(eventName, handler);
  });
}

function emitWithAck(socket, eventName, payload, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Ack timeout for ${eventName}`)), timeoutMs);
    socket.emit(eventName, payload, (resp) => {
      clearTimeout(timer);
      resolve(resp);
    });
  });
}

async function startTempServer() {
  if (process.env.SMOKE_SERVER_URL) {
    console.log(`[0] Using external server: ${BASE_URL}`);
    await waitForHealth();
    return;
  }
  assert.ok(fs.existsSync(SERVER_ENTRY), `Server build missing: ${SERVER_ENTRY}`);
  serverProc = spawn(process.execPath, [SERVER_ENTRY], {
    cwd: path.join(ROOT, 'game-server'),
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DUCK_TOWN_DB_PATH: TEMP_DB,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverProc.stderr.on('data', (chunk) => process.stderr.write(chunk));
  await waitForHealth();
  console.log(`[0] Temp game-server ready on ${BASE_URL} (db=${path.basename(TEMP_DB)})`);
}

async function cleanupTempServer() {
  if (serverProc && !serverProc.killed) {
    serverProc.kill('SIGTERM');
    await sleep(300);
    if (!serverProc.killed) {
      serverProc.kill('SIGKILL');
    }
  }
  for (const suffix of ['', '-wal', '-shm']) {
    const p = `${TEMP_DB}${suffix}`;
    if (fs.existsSync(p)) {
      try {
        fs.rmSync(p, { force: true });
      } catch {
        // ignore lock cleanup
      }
    }
  }
}

async function verifyAssetsManifest() {
  console.log('\n=== [1/3] 素材清单完整性校验 (assets_manifest.json) ===');
  assert.ok(fs.existsSync(MANIFEST_PATH), `Missing manifest: ${MANIFEST_PATH}`);
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
  assert.ok(Array.isArray(manifest.assets) && manifest.assets.length >= 37, 'Manifest assets array invalid');

  const counts = {};
  for (const entry of manifest.assets) {
    const fullPath = path.join(ASSETS_ROOT, ...entry.path.split('/'));
    assert.ok(fs.existsSync(fullPath), `Missing asset file: ${entry.path}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 0, `Empty asset file: ${entry.path}`);
    counts[entry.category] = (counts[entry.category] || 0) + 1;
  }

  assert.equal(counts.ducks, 10, `Expected 10 ducks, got ${counts.ducks}`);
  assert.equal(counts.avatars, 6, `Expected 6 avatars, got ${counts.avatars}`);
  assert.equal(counts.buildings, 4, `Expected 4 buildings, got ${counts.buildings}`);
  assert.equal(counts.props, 4, `Expected 4 props, got ${counts.props}`);
  assert.equal(counts.items, 4, `Expected 4 items, got ${counts.items}`);
  assert.equal(counts.tiles, 4, `Expected 4 tiles, got ${counts.tiles}`);
  assert.equal(counts.audio, 5, `Expected 5 audio wav files, got ${counts.audio}`);

  // Verify duck_01_snow.png ~ duck_10_crown.png explicitly
  const expectedDucks = [
    'duck_01_snow.png',
    'duck_02_butter.png',
    'duck_03_caramel.png',
    'duck_04_sakura.png',
    'duck_05_sailor.png',
    'duck_06_matcha.png',
    'duck_07_panda.png',
    'duck_08_bee.png',
    'duck_09_starry.png',
    'duck_10_crown.png',
  ];
  for (const filename of expectedDucks) {
    const fp = path.join(ASSETS_ROOT, 'ducks', filename);
    assert.ok(fs.existsSync(fp) && fs.statSync(fp).size > 0, `Missing duck png: ${filename}`);
  }

  console.log(
    `PASS: All ${manifest.assets.length} manifest assets verified (ducks=${counts.ducks}, avatars=${counts.avatars}, buildings=${counts.buildings}, props=${counts.props}, items=${counts.items}, tiles=${counts.tiles}, audio=${counts.audio}, ui_designs=${counts.ui_designs || 0})`
  );
}

async function verifyRestAndSqlite() {
  console.log('\n=== [2/3] 服务端 REST 与 SQLite 持久化校验 ===');
  const resA = await fetchJson('/api/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ nickname: '测试小希A' }),
  });
  const resB = await fetchJson('/api/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ nickname: '测试糖糖B' }),
  });

  assert.equal(resA.status, 201);
  assert.equal(resB.status, 201);
  const userA = resA.body.user;
  const userB = resB.body.user;

  assert.match(userA.friend_code, /^DUCK-[A-Z0-9]{4,}$/);
  assert.match(userB.friend_code, /^DUCK-[A-Z0-9]{4,}$/);
  assert.notEqual(userA.friend_code, userB.friend_code);
  assert.equal(userA.duck_id, 'duck_01_snow');
  assert.equal(userB.duck_id, 'duck_01_snow');
  assert.equal(userA.coins, 300);
  assert.equal(userB.coins, 300);
  console.log(`PASS: Created guest users userA(${userA.friend_code}) & userB(${userB.friend_code}), default duck=duck_01_snow, coins=300`);

  // Profile update + SQLite persistence
  const patchRes = await fetchJson('/api/user/profile', {
    method: 'PATCH',
    body: JSON.stringify({ userId: userA.id, duck_id: 'duck_10_crown', nickname: '金冠小希' }),
  });
  assert.equal(patchRes.status, 200);
  const readBack = await fetchJson(`/api/user/${encodeURIComponent(userA.id)}`);
  assert.equal(readBack.status, 200);
  assert.equal(readBack.body.user.duck_id, 'duck_10_crown');
  assert.equal(readBack.body.user.nickname, '金冠小希');
  console.log('PASS: PATCH /api/user/profile persisted duck_10_crown to SQLite');

  // Friend request & accept
  const reqRes = await fetchJson('/api/friends/request', {
    method: 'POST',
    body: JSON.stringify({ fromUserId: userA.id, targetCodeOrId: userB.friend_code }),
  });
  assert.equal(reqRes.status, 201);
  assert.ok(reqRes.body.requestId > 0);

  const acceptRes = await fetchJson('/api/friends/respond', {
    method: 'POST',
    body: JSON.stringify({ userId: userB.id, requestId: reqRes.body.requestId, accept: true }),
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.body.accepted, true);

  const friendsA = await fetchJson(`/api/friends/${encodeURIComponent(userA.id)}`);
  const friendsB = await fetchJson(`/api/friends/${encodeURIComponent(userB.id)}`);
  assert.ok(friendsA.body.friends.some((f) => f.id === userB.id), 'userA friends list missing userB');
  assert.ok(friendsB.body.friends.some((f) => f.id === userA.id), 'userB friends list missing userA');
  console.log('PASS: Mutual friend request -> accept -> list verified');

  // Shop purchase & insufficient balance guard
  const beforeHunger = readBack.body.user.hunger;
  const buyBread = await fetchJson('/api/shop/buy', {
    method: 'POST',
    body: JSON.stringify({ userId: userA.id, itemId: 'honey_bread' }),
  });
  assert.equal(buyBread.status, 200);
  assert.equal(buyBread.body.user.coins, 270);
  assert.ok(buyBread.body.user.hunger > beforeHunger, 'Hunger did not increase after buying bread');

  // Spend remaining coins (270 -> 170 -> 70), then attempt to buy 100-coin item
  await fetchJson('/api/shop/buy', { method: 'POST', body: JSON.stringify({ userId: userA.id, itemId: 'sunflower_scarf' }) });
  await fetchJson('/api/shop/buy', { method: 'POST', body: JSON.stringify({ userId: userA.id, itemId: 'sunflower_scarf' }) });
  const overdraw = await fetchJson('/api/shop/buy', {
    method: 'POST',
    body: JSON.stringify({ userId: userA.id, itemId: 'sunflower_scarf' }),
  });
  assert.equal(overdraw.status, 400, `Expected 400 on insufficient coins, got ${overdraw.status}`);
  const afterOverdraw = await fetchJson(`/api/user/${encodeURIComponent(userA.id)}`);
  assert.equal(afterOverdraw.body.user.coins, 70, 'Coins went negative or changed on rejected purchase');
  console.log('PASS: Shop buy deducted 30 coins (300->270), raised hunger, and blocked insufficient balance with HTTP 400');

  // Minigame score & leaderboard
  const scoreRes = await fetchJson('/api/minigame/score', {
    method: 'POST',
    body: JSON.stringify({ userId: userA.id, gameId: 'duck_catch_food', score: 150 }),
  });
  assert.equal(scoreRes.status, 200);
  assert.ok(scoreRes.body.rewardCoins > 0);
  assert.ok(scoreRes.body.user.coins > 70);
  assert.ok(scoreRes.body.leaderboard.some((row) => row.userId === userA.id && row.best_score === 150));
  console.log(`PASS: Minigame score submitted (150 pts -> +${scoreRes.body.rewardCoins} coins) and leaderboard updated`);

  return { userA, userB };
}

async function verifyMultiplayerWebsocket(userA, userB) {
  console.log('\n=== [3/3] 多人 WebSocket 联机同步与儿童安全校验 ===');
  const clientA = io(BASE_URL, { transports: ['websocket'], forceNew: true });
  const clientB = io(BASE_URL, { transports: ['websocket'], forceNew: true });

  try {
    await Promise.all([
      waitForEvent(clientA, 'connect', () => true, 3000),
      waitForEvent(clientB, 'connect', () => true, 3000),
    ]);

    const joinA = await emitWithAck(clientA, 'player:join', {
      userId: userA.id,
      nickname: '金冠小希',
      avatarId: userA.avatar_id,
      duckId: 'duck_10_crown',
      roomId: 'room_sunshine_1',
      x: 1200,
      y: 900,
    });
    const joinB = await emitWithAck(clientB, 'player:join', {
      userId: userB.id,
      nickname: userB.nickname,
      avatarId: userB.avatar_id,
      duckId: userB.duck_id,
      roomId: 'room_sunshine_1',
      x: 1260,
      y: 900,
    });

    assert.equal(joinA.ok, true);
    assert.equal(joinB.ok, true);
    assert.ok(joinB.players.some((p) => p.userId === userA.id), 'room:snapshot missing userA');
    console.log(`PASS: Both clients joined room_sunshine_1 (onlineCount=${joinB.onlineCount})`);

    // 1. Movement sync within 500ms
    const movePromise = waitForEvent(
      clientB,
      'player:move',
      (p) => p.userId === userA.id && p.x === 1050 && p.y === 620,
      500
    );
    clientA.emit('player:move', { userId: userA.id, x: 1050, y: 620, dir: -1 });
    const moveEvt = await movePromise;
    assert.equal(moveEvt.x, 1050);
    assert.equal(moveEvt.y, 620);
    console.log('PASS: player:move synced to clientB within 500ms at (1050, 620)');

    // 2. Profile / duck switch sync within 500ms
    const profilePromise = waitForEvent(
      clientB,
      'player:updateProfile',
      (p) => p.userId === userA.id && p.duckId === 'duck_04_sakura',
      500
    );
    const profAck = await emitWithAck(clientA, 'player:updateProfile', {
      userId: userA.id,
      duckId: 'duck_04_sakura',
    });
    assert.equal(profAck.ok, true);
    const profEvt = await profilePromise;
    assert.equal(profEvt.duckId, 'duck_04_sakura');
    console.log('PASS: player:updateProfile (duck_04_sakura) synced to clientB within 500ms');

    // 3. Whitelisted emote broadcast
    const emotePromise = waitForEvent(
      clientB,
      'player:emote',
      (p) => p.userId === userA.id && p.emoteId === 'wave',
      500
    );
    const emoteAck = await emitWithAck(clientA, 'player:emote', {
      userId: userA.id,
      emoteId: 'wave',
      text: '👋 你好呀！',
    });
    assert.equal(emoteAck.ok, true);
    await emotePromise;
    console.log('PASS: Whitelisted emote broadcast synced to clientB');

    // 4. Non-whitelisted arbitrary text rejected (Child Safety)
    const noFreeTextPromise = assertNoEvent(
      clientB,
      'player:emote',
      (p) => p.userId === userA.id && String(p.text || '').includes('自由打字'),
      400
    );
    const rejectedAck = await emitWithAck(clientA, 'player:emote', {
      userId: userA.id,
      text: '自由打字测试_禁止发送',
    });
    assert.equal(rejectedAck.ok, false);
    assert.equal(rejectedAck.code, 'EMOTE_NOT_ALLOWED');
    await noFreeTextPromise;
    console.log('PASS: Non-whitelisted free text rejected by server (EMOTE_NOT_ALLOWED)');

    // 5. Friend teleport + pet duck sync
    const tpAck = await emitWithAck(clientB, 'friend:teleport', { targetUserId: userA.id });
    assert.equal(tpAck.ok, true);
    assert.equal(tpAck.roomId, 'room_sunshine_1');
    assert.ok(Math.abs(tpAck.x - 1050) <= 100 && Math.abs(tpAck.y - 620) <= 100);

    const petPromise = waitForEvent(
      clientA,
      'player:petDuck',
      (p) => p.fromUserId === userB.id && p.targetUserId === userA.id,
      500
    );
    await emitWithAck(clientB, 'player:petDuck', { targetUserId: userA.id });
    await petPromise;
    console.log(`PASS: friend:teleport -> (${tpAck.x}, ${tpAck.y}) & player:petDuck synced`);
  } finally {
    clientA.disconnect();
    clientB.disconnect();
  }
}

async function main() {
  try {
    await verifyAssetsManifest();
    await startTempServer();
    const { userA, userB } = await verifyRestAndSqlite();
    await verifyMultiplayerWebsocket(userA, userB);
    console.log('\nALL SMOKE TESTS PASSED (Exit Code 0)');
  } finally {
    await cleanupTempServer();
  }
}

main().catch((err) => {
  console.error('\nSMOKE TEST FAILED:', err);
  process.exit(1);
});

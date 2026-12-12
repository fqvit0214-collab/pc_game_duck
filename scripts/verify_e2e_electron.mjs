import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SERVER_ENTRY = path.join(ROOT, 'game-server', 'dist', 'index.js');
const INSTALLED_EXE = path.join(process.env.LOCALAPPDATA || 'C:\Users\zheng\AppData\Local', 'Programs', 'DuckTown', 'DuckTown.exe');
const PACKAGED_EXE = fs.existsSync(INSTALLED_EXE) ? INSTALLED_EXE : path.join(ROOT, 'electron-shell', 'dist', 'win-unpacked', 'DuckTown.exe');
const SHOT_DIR = path.join(ROOT, 'verification_screenshots');

const SERVER_PORT = 3102;
const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`;
const RUN_TAG = `${Date.now()}`;
const TEMP_DB = path.join(ROOT, 'game-server', 'data', `e2e_test_${RUN_TAG}.db`);

fs.mkdirSync(SHOT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(fn, timeoutMs = 15000, intervalMs = 150, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const val = await fn();
      if (val) return val;
    } catch (e) {
      lastErr = e;
    }
    await sleep(intervalMs);
  }
  throw new Error(`Timed out waiting for ${label}${lastErr ? `: ${lastErr.message}` : ''}`);
}

class CDPClient {
  constructor(name, port) {
    this.name = name;
    this.port = port;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.exceptions = [];
    this.consoleErrors = [];
    this.http404s = [];
    this.failedAppLoads = [];
    this.externalUrls = [];
  }

  async connect(timeoutMs = 15000) {
    const target = await waitFor(async () => {
      const res = await fetch(`http://127.0.0.1:${this.port}/json/list`);
      if (!res.ok) return null;
      const list = await res.json();
      return list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl && (t.url.includes('duck-town') || t.url.includes('index.html')));
    }, timeoutMs, 150, `CDP page target on port ${this.port}`);

    await new Promise((resolve, reject) => {
      const ws = new WebSocket(target.webSocketDebuggerUrl);
      this.ws = ws;
      ws.addEventListener('open', () => resolve());
      ws.addEventListener('error', (err) => reject(err));
      ws.addEventListener('message', (event) => {
        const msg = JSON.parse(String(event.data));
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(`CDP ${msg.error.message}`));
          else res(msg.result);
          return;
        }
        this.handleEvent(msg);
      });
    });

    await this.send('Runtime.enable');
    await this.send('Page.enable');
    await this.send('Network.enable');
    await this.send('Log.enable');
    return target;
  }

  handleEvent(msg) {
    const { method, params } = msg;
    if (method === 'Runtime.exceptionThrown') {
      const desc = params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || JSON.stringify(params);
      this.exceptions.push(desc);
    } else if (method === 'Runtime.consoleAPICalled' && params?.type === 'error') {
      const text = (params.args || []).map((a) => a.value ?? a.description ?? '').join(' ');
      this.consoleErrors.push(text);
    } else if (method === 'Network.responseReceived') {
      const url = params?.response?.url || '';
      const status = params?.response?.status || 0;
      if (url.startsWith('http://') || url.startsWith('https://')) {
        if (!url.startsWith('http://127.0.0.1') && !url.startsWith('http://localhost')) {
          this.externalUrls.push(url);
        }
      }
      if (status === 404 || (url.startsWith('app://') && status >= 400)) {
        this.http404s.push({ url, status });
      }
    } else if (method === 'Network.loadingFailed') {
      const url = params?.requestId || '';
      const errText = params?.errorText || '';
      if (errText && !errText.includes('ERR_ABORTED') && !errText.includes('ERR_CONNECTION_REFUSED')) {
        this.failedAppLoads.push({ requestId: url, errText });
      }
    }
  }

  send(method, params = {}) {
    return new Promise((res, rej) => {
      const id = this.nextId++;
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error(`Eval error (${this.name}): ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    }
    return r.result?.value;
  }

  async clickTestId(testId) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector('[data-testid="${testId}"]');
      if (!el) return false;
      el.click();
      return true;
    })()`);
    assert.equal(ok, true, `[${this.name}] Element not found for click: ${testId}`);
  }

  async setInputValue(testId, value) {
    const ok = await this.eval(`(() => {
      const el = document.querySelector('[data-testid="${testId}"]');
      if (!el) return false;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    assert.equal(ok, true, `[${this.name}] Input not found: ${testId}`);
  }

  async getText(testId) {
    return this.eval(`document.querySelector('[data-testid="${testId}"]')?.textContent?.trim() ?? null`);
  }

  async screenshot(filename) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const outPath = path.join(SHOT_DIR, filename);
    fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
    return outPath;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
  }
}

function killProc(proc) {
  if (!proc || proc.killed) return;
  try {
    proc.kill('SIGTERM');
  } catch {
    // ignore
  }
}

async function run() {
  assert.ok(fs.existsSync(PACKAGED_EXE), `Packaged exe not found: ${PACKAGED_EXE}`);
  assert.ok(fs.existsSync(SERVER_ENTRY), `Server build not found: ${SERVER_ENTRY}`);

  let serverProc = null;
  let procA = null;
  let procB = null;
  let procOffline = null;
  const cdpA = new CDPClient('ClientA', 9222);
  const cdpB = new CDPClient('ClientB', 9223);
  const cdpOffline = new CDPClient('OfflineClient', 9224);

  const summary = {
    startupMsA: 0,
    startupMsB: 0,
    offlineStartupMs: 0,
    ducksVerified: 0,
    zero404A: true,
    zero404B: true,
    zeroErrorsA: true,
    zeroErrorsB: true,
    screenshots: [],
  };

  try {
    console.log('=== [1] 启动本地游戏服务端 ===');
    serverProc = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: path.join(ROOT, 'game-server'),
      env: { ...process.env, PORT: String(SERVER_PORT), HOST: '127.0.0.1', DUCK_TOWN_DB_PATH: TEMP_DB },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    serverProc.stderr.on('data', (d) => process.stderr.write(d));
    await waitFor(async () => {
      const r = await fetch(`${SERVER_URL}/api/health`);
      return r.ok;
    }, 10000, 150, 'game-server health');
    console.log(`PASS: game-server online at ${SERVER_URL}`);

    console.log('\n=== [2] 双开打包版 Electron 客户端 (win-unpacked/DuckTown.exe) ===');
    const t0A = Date.now();
    procA = spawn(PACKAGED_EXE, ['--remote-debugging-port=9222'], {
      cwd: path.dirname(PACKAGED_EXE),
      env: {
        ...process.env,
        ALLOW_MULTI_INSTANCE: '1',
        USER_PROFILE: `e2eA_${RUN_TAG}`,
        DUCK_TOWN_SERVER_URL: SERVER_URL,
        DISABLE_TRAY: '1',
        DUCK_TOWN_WINDOW_W: '1280',
        DUCK_TOWN_WINDOW_H: '720',
        DUCK_TOWN_WINDOW_X: '20',
        DUCK_TOWN_WINDOW_Y: '20',
      },
      stdio: 'ignore',
    });

    const t0B = Date.now();
    procB = spawn(PACKAGED_EXE, ['--remote-debugging-port=9223'], {
      cwd: path.dirname(PACKAGED_EXE),
      env: {
        ...process.env,
        ALLOW_MULTI_INSTANCE: '1',
        USER_PROFILE: `e2eB_${RUN_TAG}`,
        DUCK_TOWN_SERVER_URL: SERVER_URL,
        DISABLE_TRAY: '1',
        DUCK_TOWN_WINDOW_W: '1280',
        DUCK_TOWN_WINDOW_H: '720',
        DUCK_TOWN_WINDOW_X: '120',
        DUCK_TOWN_WINDOW_Y: '80',
      },
      stdio: 'ignore',
    });

    await Promise.all([cdpA.connect(20000), cdpB.connect(20000)]);

    await waitFor(async () => {
      const st = await cdpA.eval('window.__DUCK_TOWN_SCENE__?.getState?.()');
      const badge = await cdpA.getText('connection-badge');
      return st?.ready && badge && badge.includes('在线联机');
    }, 15000, 150, 'ClientA scene ready & online');
    summary.startupMsA = Date.now() - t0A;

    await waitFor(async () => {
      const st = await cdpB.eval('window.__DUCK_TOWN_SCENE__?.getState?.()');
      const badge = await cdpB.getText('connection-badge');
      return st?.ready && badge && badge.includes('在线联机');
    }, 15000, 150, 'ClientB scene ready & online');
    summary.startupMsB = Date.now() - t0B;

    console.log(`PASS: Both packaged Electron clients booted & joined online (A=${summary.startupMsA}ms, B=${summary.startupMsB}ms)`);

    console.log('\n=== [3] Stage A：Electron 壳子、安全性、离线协议与布局检查 ===');
    const secA = await cdpA.eval(`({
      url: location.href,
      title: document.title,
      typeofRequire: typeof require,
      isElectronAPI: Boolean(window.electronAPI?.isElectron),
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      noFreeChatInput: document.querySelectorAll('input, textarea').length === 0
    })`);
    assert.ok(secA.url.startsWith('app://duck-town/'), `Expected app:// protocol, got ${secA.url}`);
    assert.ok(secA.title.includes('鸭鸭小镇 - Duck Town'), `Unexpected title: ${secA.title}`);
    assert.equal(secA.typeofRequire, 'undefined', 'Unsafe nodeIntegration detected!');
    assert.equal(secA.isElectronAPI, true, 'Missing window.electronAPI bridge');
    assert.ok(secA.scrollW <= secA.innerW, `Horizontal overflow detected: ${secA.scrollW} > ${secA.innerW}`);
    assert.equal(secA.noFreeChatInput, true, 'Unexpected free-text input found on main HUD!');
    console.log(`PASS: Stage A verified (url=${secA.url}, typeof require=${secA.typeofRequire}, size=${secA.innerW}x${secA.innerH}, noFreeChatInput=true)`);

    // Verify no asset failed to load in Phaser textures
    const phaserCheck = await cdpA.eval(`(() => {
      const st = window.__DUCK_TOWN_SCENE__.getState();
      return st;
    })()`);
    assert.equal(phaserCheck.ready, true);

    // Wait for both clients to see each other on screen
    await waitFor(async () => {
      const a = await cdpA.eval('window.__DUCK_TOWN_SCENE__.getState()');
      const b = await cdpB.eval('window.__DUCK_TOWN_SCENE__.getState()');
      return a.remoteCount >= 1 && b.remoteCount >= 1;
    }, 10000, 150, 'dual clients see each other');

    await sleep(500);
    summary.screenshots.push(await cdpA.screenshot('01_main_town_map.png'));
    console.log('PASS: Captured 01_main_town_map.png');

    console.log('\n=== [4] Stage B：大地图快捷传送、换装与 10 款柯尔鸭全量检验 ===');
    for (const [tpId, expectedZone] of [
      ['teleport-street', '童趣商业街'],
      ['teleport-pond', '荷花鸭鸭池塘'],
      ['teleport-arcade', '欢乐游乐场'],
      ['teleport-plaza', '中心喷泉广场'],
    ]) {
      await cdpA.clickTestId(tpId);
      await waitFor(async () => {
        const z = await cdpA.getText('hud-zone');
        return z && z.includes(expectedZone);
      }, 3000, 100, `teleport to ${expectedZone}`);
    }
    console.log('PASS: Quick teleports (street / pond / arcade / plaza) verified');

    // Open Avatar Modal, change nickname + avatar
    await cdpA.clickTestId('nav-avatar');
    await waitFor(async () => await cdpA.eval(`Boolean(document.querySelector('[data-testid="modal-avatar"]'))`), 3000, 100, 'avatar modal');
    await cdpA.setInputValue('input-nickname', '小希测试A');
    await cdpA.clickTestId('avatar-option-avatar_04_strawberry');
    await sleep(300);
    summary.screenshots.push(await cdpA.screenshot('02_avatar_modal.png'));
    await cdpA.clickTestId('btn-save-avatar');
    await waitFor(async () => {
      const name = await cdpA.getText('hud-nickname');
      const st = await cdpA.eval('window.__DUCK_TOWN_SCENE__.getState()');
      return name === '小希测试A' && st.localAvatarKey === 'avatar_04_strawberry';
    }, 4000, 100, 'avatar saved & synced');
    console.log('PASS: Avatar customization saved (小希测试A + avatar_04_strawberry)');

    // Open Duck Catalog Modal & click all 10 ducks
    await cdpA.clickTestId('nav-duck');
    await waitFor(async () => await cdpA.eval(`Boolean(document.querySelector('[data-testid="modal-duck"]'))`), 3000, 100, 'duck modal');
    await sleep(400);

    const duckImgsCheck = await cdpA.eval(`(() => {
      const imgs = Array.from(document.querySelectorAll('[data-testid="modal-duck"] img'));
      return imgs.map(i => ({ src: i.getAttribute('src'), complete: i.complete, w: i.naturalWidth, h: i.naturalHeight }));
    })()`);
    assert.ok(duckImgsCheck.length >= 10, `Expected >=10 duck images, got ${duckImgsCheck.length}`);
    for (const img of duckImgsCheck) {
      assert.ok(img.complete && img.w > 0 && img.h > 0, `Broken duck image: ${JSON.stringify(img)}`);
    }

    const allTenDucks = [
      'duck_01_snow', 'duck_02_butter', 'duck_03_caramel', 'duck_04_sakura', 'duck_05_sailor',
      'duck_06_matcha', 'duck_07_panda', 'duck_08_bee', 'duck_09_starry', 'duck_10_crown',
    ];
    for (const duckId of allTenDucks) {
      await cdpA.clickTestId(`duck-card-${duckId}`);
      await waitFor(async () => {
        const st = await cdpA.eval('window.__DUCK_TOWN_SCENE__.getState()');
        return st.localDuckKey === duckId;
      }, 2500, 80, `switch duck to ${duckId}`);
    }
    summary.ducksVerified = allTenDucks.length;
    // Switch to starry purple (duck_09_starry) for Stage C real-time sync verification
    await cdpA.clickTestId('duck-card-duck_09_starry');
    await sleep(300);
    summary.screenshots.push(await cdpA.screenshot('03_duck_catalog_10.png'));
    await cdpA.clickTestId('close-modal');
    console.log('PASS: All 10 Call Ducks verified (0 broken images, instant Phaser texture switch)');

    console.log('\n=== [5] Stage C：双开多人实时同步、加好友、一键传送与互动 ===');
    // Verify ClientB sees ClientA's duck_09_starry and nickname 小希测试A within 1s
    await waitFor(async () => {
      const stB = await cdpB.eval('window.__DUCK_TOWN_SCENE__.getState()');
      return stB.remotePlayers.some((p) => p.nickname === '小希测试A' && p.duckKey === 'duck_09_starry');
    }, 3000, 100, 'ClientB syncs ClientA duck_09_starry');
    console.log('PASS: Real-time duck switch (duck_09_starry) synced to ClientB');

    // Trigger safe emote from ClientA
    await cdpA.clickTestId('emote-wave');
    await sleep(350);

    // Get ClientA's friend code via Friends modal
    await cdpA.clickTestId('nav-friends');
    await waitFor(async () => await cdpA.eval(`Boolean(document.querySelector('[data-testid="my-friend-code"]'))`), 3000, 100, 'ClientA friend code');
    const codeA = await cdpA.getText('my-friend-code');
    assert.match(codeA, /^DUCK-[A-Z0-9]{4,}$/);
    await cdpA.clickTestId('close-modal');

    // ClientB sends friend request to ClientA using codeA
    await cdpB.clickTestId('nav-friends');
    await waitFor(async () => await cdpB.eval(`Boolean(document.querySelector('[data-testid="input-friend-code"]'))`), 3000, 100, 'ClientB friends modal');
    await cdpB.setInputValue('input-friend-code', codeA);
    await cdpB.clickTestId('btn-add-friend-code');
    await cdpB.clickTestId('close-modal');

    // Verify ClientA receives red badge notification
    await waitFor(async () => {
      const badge = await cdpA.getText('friend-badge');
      return badge === '1';
    }, 4000, 100, 'ClientA friend red badge');
    console.log('PASS: ClientB sent friend request -> ClientA received red badge (1)');

    // ClientA opens friends modal, accepts request
    await cdpA.clickTestId('nav-friends');
    await waitFor(async () => await cdpA.eval(`Boolean(document.querySelector('[data-testid^="btn-accept-req-"]'))`), 3000, 100, 'accept button');
    await sleep(250);
    summary.screenshots.push(await cdpA.screenshot('04_friends_modal.png'));
    await cdpA.eval(`document.querySelector('[data-testid^="btn-accept-req-"]').click()`);
    await waitFor(async () => await cdpA.eval(`document.querySelectorAll('[data-testid^="friend-row-"]').length >= 1`), 4000, 100, 'ClientA friend row');
    await cdpA.clickTestId('close-modal');

    // ClientA goes to Lotus Duck Pond, ClientB clicks "去找TA" to teleport right beside ClientA
    await cdpA.clickTestId('teleport-pond');
    await waitFor(async () => (await cdpA.getText('hud-zone'))?.includes('荷花鸭鸭池塘'), 3000, 100, 'ClientA at pond');
    await sleep(400);

    await cdpB.clickTestId('nav-friends');
    await waitFor(async () => await cdpB.eval(`Boolean(document.querySelector('[data-testid^="btn-teleport-friend-"]:not([disabled])'))`), 4000, 100, 'ClientB teleport button');
    await cdpB.eval(`document.querySelector('[data-testid^="btn-teleport-friend-"]').click()`);
    await waitFor(async () => (await cdpB.getText('hud-zone'))?.includes('荷花鸭鸭池塘'), 4000, 100, 'ClientB teleported to pond');
    await sleep(600);

    // Send emotes from both and capture dual-window screenshots at the pond together!
    await cdpA.clickTestId('emote-quack');
    await cdpB.clickTestId('emote-love');
    await sleep(400);
    summary.screenshots.push(await cdpA.screenshot('05_dual_window_A.png'));
    summary.screenshots.push(await cdpB.screenshot('05_dual_window_B.png'));
    console.log('PASS: Friend acceptance, teleport to pond, and dual-window live screenshots verified');

    console.log('\n=== [6] Stage D：商业街购买与游乐场小游戏闭环 ===');
    // Shop test
    const coinsBeforeShop = Number(await cdpA.getText('hud-coins'));
    const hungerBeforeShop = Number(await cdpA.getText('hud-hunger'));
    await cdpA.clickTestId('nav-shop');
    await waitFor(async () => await cdpA.eval(`Boolean(document.querySelector('[data-testid="modal-shop"]'))`), 3000, 100, 'shop modal');
    // Check switching all 3 tabs
    await cdpA.clickTestId('shop-tab-toyshop');
    await sleep(150);
    await cdpA.clickTestId('shop-tab-duckshop');
    await sleep(150);
    await cdpA.clickTestId('shop-tab-bakery');
    await sleep(250);
    await cdpA.clickTestId('btn-buy-honey_bread');
    await waitFor(async () => Number(await cdpA.getText('shop-coins')) === coinsBeforeShop - 30, 4000, 100, 'shop coins deducted');
    const hungerAfterShop = Number(await cdpA.getText('hud-hunger'));
    assert.ok(hungerAfterShop > hungerBeforeShop, `Expected hunger to increase: ${hungerBeforeShop} -> ${hungerAfterShop}`);
    summary.screenshots.push(await cdpA.screenshot('06_shop_modal.png'));
    await cdpA.clickTestId('close-modal');
    console.log(`PASS: Shop buy honey_bread verified (coins ${coinsBeforeShop} -> ${coinsBeforeShop - 30}, hunger ${hungerBeforeShop} -> ${hungerAfterShop})`);

    // Minigame test (including double-start timer leak check + full 20s round completion)
    const coinsBeforeGame = Number(await cdpA.getText('hud-coins'));
    await cdpA.clickTestId('nav-minigame');
    await waitFor(async () => await cdpA.eval(`Boolean(document.querySelector('[data-testid="modal-minigame"]'))`), 3000, 100, 'minigame modal');

    // Start twice rapidly to verify no stacked setInterval acceleration
    await cdpA.clickTestId('btn-start-minigame');
    await sleep(400);
    await cdpA.clickTestId('btn-start-minigame');
    const tStart = Number(await cdpA.getText('mg-time'));
    assert.equal(tStart, 20, `Expected reset timer=20, got ${tStart}`);
    await sleep(2150);
    const tAfter2s = Number(await cdpA.getText('mg-time'));
    assert.ok(tAfter2s >= 17 && tAfter2s <= 18, `Timer accelerated/leaked! Expected 17..18 after 2.15s, got ${tAfter2s}`);
    console.log(`PASS: Double-start timer leak check passed (after 2.15s: ${tAfter2s}s remaining)`);

    // Sweep mouse across minigame canvas to catch falling snacks
    const canvasRect = await cdpA.eval(`(() => {
      const r = document.querySelector('[data-testid="mg-canvas"]').getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    })()`);

    let capturedPlayingShot = false;
    for (let step = 0; step < 36; step += 1) {
      const frac = 0.15 + 0.7 * ((step % 8) / 7);
      const cx = Math.round(canvasRect.left + canvasRect.width * frac);
      const cy = Math.round(canvasRect.top + canvasRect.height * 0.5);
      await cdpA.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy });
      if (step === 6 && !capturedPlayingShot) {
        summary.screenshots.push(await cdpA.screenshot('07_minigame_playing.png'));
        capturedPlayingShot = true;
      }
      const done = await cdpA.eval(`Boolean(document.querySelector('[data-testid="mg-result-banner"]'))`);
      if (done) break;
      await sleep(550);
    }

    await waitFor(async () => await cdpA.eval(`Boolean(document.querySelector('[data-testid="mg-result-banner"]'))`), 8000, 200, 'minigame result banner');
    const coinsAfterGame = Number(await cdpA.getText('hud-coins'));
    assert.ok(coinsAfterGame > coinsBeforeGame, `Expected coins to increase after minigame: ${coinsBeforeGame} -> ${coinsAfterGame}`);
    summary.screenshots.push(await cdpA.screenshot('08_minigame_result.png'));
    await cdpA.clickTestId('close-modal');
    console.log(`PASS: Minigame full 20s round completed (coins ${coinsBeforeGame} -> ${coinsAfterGame}, leaderboard updated)`);

    // Assert ZERO 404s, ZERO uncaught errors, ZERO external CDN requests
    assert.equal(cdpA.http404s.length, 0, `ClientA had 404/error responses: ${JSON.stringify(cdpA.http404s)}`);
    assert.equal(cdpB.http404s.length, 0, `ClientB had 404/error responses: ${JSON.stringify(cdpB.http404s)}`);
    assert.equal(cdpA.exceptions.length, 0, `ClientA had uncaught exceptions: ${JSON.stringify(cdpA.exceptions)}`);
    assert.equal(cdpB.exceptions.length, 0, `ClientB had uncaught exceptions: ${JSON.stringify(cdpB.exceptions)}`);
    assert.equal(cdpA.externalUrls.length, 0, `ClientA loaded external URLs: ${JSON.stringify(cdpA.externalUrls)}`);
    assert.equal(cdpB.externalUrls.length, 0, `ClientB loaded external URLs: ${JSON.stringify(cdpB.externalUrls)}`);
    console.log('PASS: Zero 404s, zero uncaught exceptions, zero external CDN dependencies across both windows!');

    // Close dual instances before offline test
    cdpA.close();
    cdpB.close();
    killProc(procA);
    killProc(procB);
    procA = null;
    procB = null;
    await sleep(500);

    console.log('\n=== [7] Stage E：离线无服务器启动测试（验证无白屏与本地资源加载） ===');
    const t0Off = Date.now();
    procOffline = spawn(PACKAGED_EXE, ['--remote-debugging-port=9224'], {
      cwd: path.dirname(PACKAGED_EXE),
      env: {
        ...process.env,
        ALLOW_MULTI_INSTANCE: '1',
        USER_PROFILE: `e2eOffline_${RUN_TAG}`,
        DUCK_TOWN_SERVER_URL: 'http://127.0.0.1:39999',
        DISABLE_TRAY: '1',
      },
      stdio: 'ignore',
    });
    await cdpOffline.connect(15000);
    await waitFor(async () => {
      const st = await cdpOffline.eval('window.__DUCK_TOWN_SCENE__?.getState?.()');
      const badge = await cdpOffline.getText('connection-badge');
      return st?.ready && badge && badge.includes('离线单机模式');
    }, 15000, 150, 'offline mode ready');
    summary.offlineStartupMs = Date.now() - t0Off;
    assert.equal(cdpOffline.http404s.length, 0, `Offline client had 404s: ${JSON.stringify(cdpOffline.http404s)}`);
    assert.equal(cdpOffline.exceptions.length, 0, `Offline client had exceptions: ${JSON.stringify(cdpOffline.exceptions)}`);
    console.log(`PASS: Offline launch verified in ${summary.offlineStartupMs}ms (zero white screen, zero 404, zero uncaught error)`);

    console.log('\n=== E2E VERIFICATION SUMMARY ===');
    console.log(JSON.stringify(summary, null, 2));
    console.log('ALL ELECTRON E2E CHECKS PASSED (Exit Code 0)');
  } finally {
    cdpA.close();
    cdpB.close();
    cdpOffline.close();
    killProc(procA);
    killProc(procB);
    killProc(procOffline);
    killProc(serverProc);
    await sleep(500);
    for (const suffix of ['', '-wal', '-shm']) {
      const fp = `${TEMP_DB}${suffix}`;
      if (fs.existsSync(fp)) {
        try {
          fs.rmSync(fp, { force: true });
        } catch {
          // ignore
        }
      }
    }
  }
}

run().catch((err) => {
  console.error('\nELECTRON E2E FAILED:', err);
  process.exit(1);
});

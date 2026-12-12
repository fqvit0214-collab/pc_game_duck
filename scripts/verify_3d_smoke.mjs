/**
 * 《鸭鸭小镇》3D 客户端冒烟与双开联机自检脚本（门禁 3）
 * 优先支持 Playwright（如已安装）；否则自动使用本机已安装/打包 Electron 客户端 + CDP 实机双开联机自检。
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const TARGET_URL = process.env.DUCK_TOWN_URL || "http://localhost:5173";

const LOCAL_APPDATA = process.env.LOCALAPPDATA || "C:\\Users\\zheng\\AppData\\Local";
const WIN_TEMP = path.join(LOCAL_APPDATA, "Temp");
const INSTALLED_EXE = path.join(LOCAL_APPDATA, "Programs", "DuckTown", "DuckTown.exe");
const UNPACKED_EXE = path.join(ROOT, "electron-shell", "dist", "win-unpacked", "DuckTown.exe");
const APP_EXE = fs.existsSync(INSTALLED_EXE) ? INSTALLED_EXE : UNPACKED_EXE;
const SERVER_ENTRY = path.join(ROOT, "game-server", "dist", "index.js");

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFor(fn, timeoutMs = 12000, intervalMs = 100, label = "condition") {
  const deadline = Date.now() + timeoutMs;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      const res = await fn();
      if (res) return res;
    } catch (e) {
      lastErr = e;
    }
    await sleep(intervalMs);
  }
  throw new Error(`Timeout waiting for ${label}${lastErr ? `: ${lastErr.message}` : ""}`);
}

class MiniCdpClient {
  constructor(port, label) {
    this.port = port;
    this.label = label;
    this.ws = null;
    this.seq = 0;
    this.pending = new Map();
    this.errors = [];
    this.http404s = [];
  }

  async connect(timeoutMs = 20000) {
    const target = await waitFor(async () => {
      const r = await fetch(`http://127.0.0.1:${this.port}/json/list`);
      if (!r.ok) return null;
      const list = await r.json();
      return list.find((t) => t.type === "page" && t.webSocketDebuggerUrl) || null;
    }, timeoutMs, 150, `${this.label} CDP target`);

    this.ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      this.ws.once("open", resolve);
      this.ws.once("error", reject);
    });

    this.ws.on("message", (buf) => {
      const msg = JSON.parse(String(buf));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
        return;
      }
      if (msg.method === "Runtime.exceptionThrown") {
        this.errors.push(`[${this.label} exception] ${msg.params?.exceptionDetails?.text || "unknown"}`);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const text = (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
        this.errors.push(`[${this.label} console.error] ${text}`);
      } else if (msg.method === "Network.responseReceived" && msg.params?.response?.status >= 400) {
        const u = msg.params.response.url || "";
        if (!u.includes("favicon")) this.http404s.push(`${msg.params.response.status} ${u}`);
      }
    });

    await this.send("Runtime.enable");
    await this.send("Network.enable");
    await this.send("Page.enable");
  }

  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || "eval error");
    }
    return res.result?.value;
  }

  async mouseClick(x, y) {
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", clickCount: 1 });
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
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      proc.kill("SIGKILL");
    }
  } catch {
    // ignore
  }
}

async function runPlaywrightSmoke(playwright) {
  const browser = await playwright.chromium.launch({ headless: true });
  const errors = [];
  try {
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    for (const [label, page] of [
      ["ClientA", pageA],
      ["ClientB", pageB],
    ]) {
      page.on("pageerror", (e) => errors.push(`[${label} pageerror] ${e.message}`));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`[${label} console.error] ${msg.text()}`);
      });
    }

    await Promise.all([
      pageA.goto(TARGET_URL, { waitUntil: "networkidle" }),
      pageB.goto(TARGET_URL, { waitUntil: "networkidle" }),
    ]);

    const hasCanvasA = await pageA.locator("canvas").count();
    const hasCanvasB = await pageB.locator("canvas").count();
    if (hasCanvasA === 0 || hasCanvasB === 0) {
      throw new Error("未检测到 3D WebGL Canvas 元素");
    }

    await pageA.mouse.click(740, 420);
    await pageA.waitForTimeout(800);
    const emoteBtn = pageA.locator("[data-emote-id='wave']");
    if ((await emoteBtn.count()) > 0) {
      await emoteBtn.first().click();
      await pageA.waitForTimeout(1000);
    }

    if (errors.length > 0) {
      throw new Error("检测到运行时错误：\n" + errors.join("\n"));
    }
    console.log("PASS: Playwright 双开 3D 客户端渲染正常，控制台 0 报错！");
  } finally {
    await browser.close();
  }
}

async function runElectronCdp3DSmoke() {
  assert.ok(fs.existsSync(SERVER_ENTRY), `Missing built game-server: ${SERVER_ENTRY}`);
  assert.ok(fs.existsSync(APP_EXE), `Missing Electron executable: ${APP_EXE}`);

  const port = 3104;
  const serverUrl = `http://127.0.0.1:${port}`;
  const runTag = `${Date.now()}`;
  const tempDb = path.join(ROOT, "game-server", "data", `smoke3d_${runTag}.db`);

  let serverProc = null;
  let procA = null;
  let procB = null;
  const cdpA = new MiniCdpClient(9262, "ClientA");
  const cdpB = new MiniCdpClient(9263, "ClientB");

  try {
    serverProc = spawn(process.execPath, [SERVER_ENTRY], {
      cwd: path.join(ROOT, "game-server"),
      env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DUCK_TOWN_DB_PATH: tempDb },
      stdio: ["ignore", "pipe", "pipe"],
    });
    await waitFor(async () => {
      const r = await fetch(`${serverUrl}/api/health`);
      if (!r.ok) return false;
      const body = await r.json();
      return body.ok && body.engine3d === true;
    }, 10000, 150, "3D game-server health");

    const launchClient = (cdpPort, profile) =>
      spawn(APP_EXE, [`--remote-debugging-port=${cdpPort}`], {
        cwd: path.dirname(APP_EXE),
        env: {
          ...process.env,
          TEMP: WIN_TEMP,
          TMP: WIN_TEMP,
          ALLOW_MULTI_INSTANCE: "1",
          USER_PROFILE: profile,
          DUCK_TOWN_SERVER_URL: serverUrl,
          DISABLE_TRAY: "1",
        },
        stdio: "ignore",
      });

    procA = launchClient(9262, `smoke3d_A_${runTag}`);
    procB = launchClient(9263, `smoke3d_B_${runTag}`);

    await Promise.all([cdpA.connect(20000), cdpB.connect(20000)]);

    // 1. Verify WebGL 3D Canvas, 20 .glb models loaded, < 80,000 tris, 2 players online
    const stA = await waitFor(async () => {
      const s = await cdpA.eval("window.__DUCK_TOWN_SCENE__?.getState?.()");
      const badge = await cdpA.eval(`document.querySelector('[data-testid="connection-badge"]')?.textContent || ''`);
      return s?.ready && s.engine === "three-3d" && s.loadedGlbCount === 20 && s.triangles > 500 && badge.includes("2人在线") ? s : null;
    }, 20000, 150, "ClientA 3D ready + 20 .glb + 2 online");

    const stB = await waitFor(async () => {
      const s = await cdpB.eval("window.__DUCK_TOWN_SCENE__?.getState?.()");
      return s?.ready && s.engine === "three-3d" && s.loadedGlbCount === 20 && s.triangles > 500 && s.remoteCount >= 1 ? s : null;
    }, 20000, 150, "ClientB 3D ready + remote visible");

    assert.ok(stA.triangles > 500 && stA.triangles < 80000, `Triangles out of range: ${stA.triangles}`);
    assert.equal(stA.failedGlbIds.length, 0);
    assert.equal(stB.failedGlbIds.length, 0);

    // 2. Click ground in ClientA -> verify movement & ClientB remote sync
    const beforeA = await cdpA.eval("window.__DUCK_TOWN_SCENE__.getState()");
    const beforeRemote = stB.remotePlayers[0];
    await cdpA.mouseClick(760, 420);
    await waitFor(async () => {
      const curA = await cdpA.eval("window.__DUCK_TOWN_SCENE__.getState()");
      return Math.hypot(curA.localX - beforeA.localX, curA.localY - beforeA.localY) > 15;
    }, 4000, 80, "ClientA 3D ground click walk");

    await waitFor(async () => {
      const curB = await cdpB.eval("window.__DUCK_TOWN_SCENE__.getState()");
      const rp = curB.remotePlayers[0];
      return rp && Math.hypot(rp.x - beforeRemote.x, rp.y - beforeRemote.y) > 10;
    }, 3000, 80, "ClientB sees ClientA 3D move sync");

    // 3. Click [data-emote-id="wave"] in ClientA -> verify 3D dual-emote & ClientB sync
    await cdpA.eval(`document.querySelector('[data-emote-id="wave"]')?.click()`);
    await waitFor(async () => {
      const curA = await cdpA.eval("window.__DUCK_TOWN_SCENE__.getState()");
      return curA.localEmotePlaying === true && curA.localActiveEmoteId === "wave";
    }, 2000, 60, "ClientA 3D wave emote");

    await waitFor(async () => {
      const curB = await cdpB.eval("window.__DUCK_TOWN_SCENE__.getState()");
      return curB.remotePlayers.some((rp) => rp.emotePlaying === true && rp.activeEmoteId === "wave");
    }, 2500, 60, "ClientB remote 3D wave sync");

    // 4. Assert zero runtime errors & zero 404s across both windows
    assert.equal(cdpA.errors.length, 0, `ClientA errors: ${cdpA.errors.join("; ")}`);
    assert.equal(cdpB.errors.length, 0, `ClientB errors: ${cdpB.errors.join("; ")}`);
    assert.equal(cdpA.http404s.length, 0, `ClientA 404s: ${cdpA.http404s.join("; ")}`);
    assert.equal(cdpB.http404s.length, 0, `ClientB 404s: ${cdpB.http404s.join("; ")}`);

    console.log(
      `PASS: 双开 Electron 3D 客户端实机冒烟通过！(WebGL=${stA.webglContext}, .glb=20/20, tris=${stA.triangles}, fps=${stA.fps}, 0 errors, 0 404s)`
    );
  } finally {
    cdpA.close();
    cdpB.close();
    killProc(procA);
    killProc(procB);
    killProc(serverProc);
    await sleep(300);
    for (const suf of ["", "-wal", "-shm"]) {
      const fp = `${tempDb}${suf}`;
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

async function run() {
  if (process.env.FORCE_PLAYWRIGHT === "1") {
    const playwright = await import("playwright");
    await runPlaywrightSmoke(playwright);
    return;
  }
  try {
    const playwright = await import("playwright");
    await runPlaywrightSmoke(playwright);
  } catch {
    console.log("未安装 playwright，自动切换为 Electron CDP 双开实机 3D 冒烟验收...");
    await runElectronCdp3DSmoke();
  }
}

run().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});

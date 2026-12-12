import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(ROOT, "electron-shell", "dist");
const SETUP_EXE = path.join(DIST_DIR, "鸭鸭小镇-Setup-0.2.0.exe");
const PORTABLE_EXE = path.join(DIST_DIR, "鸭鸭小镇-Portable-0.2.0.exe");
const APP_EXE_NAME = "DuckTown.exe";

const LOCAL_APPDATA = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "C:\\Users\\zheng", "AppData", "Local");
const APPDATA = process.env.APPDATA || path.join(process.env.USERPROFILE || "C:\\Users\\zheng", "AppData", "Roaming");
const USERPROFILE = process.env.USERPROFILE || "C:\\Users\\zheng";
const WIN_TEMP = path.join(LOCAL_APPDATA, "Temp");
const TARGET_DIR = path.join(LOCAL_APPDATA, "Programs", "DuckTown");
const DEFAULT_DIR = path.join(LOCAL_APPDATA, "Programs", "鸭鸭小镇");

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function stopExistingDuckTown() {
  const ps = `Get-Process | Where-Object { $_.ProcessName -in @("DuckTown", "鸭鸭小镇", "鸭鸭小镇-Setup-0.2.0", "鸭鸭小镇-Portable-0.2.0") } | Stop-Process -Force -ErrorAction SilentlyContinue`;
  spawnSync("powershell", ["-NoProfile", "-Command", ps], { stdio: "ignore" });
}

function findInstalledDir() {
  for (const dir of [TARGET_DIR, DEFAULT_DIR, path.join(LOCAL_APPDATA, "Programs", "duck-town-electron-shell")]) {
    if (fs.existsSync(path.join(dir, APP_EXE_NAME))) {
      return dir;
    }
  }
  return null;
}

function readShortcutTarget(lnkPath) {
  if (!fs.existsSync(lnkPath)) return null;
  try {
    const ps = `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $sh = New-Object -ComObject WScript.Shell; $s = $sh.CreateShortcut("${lnkPath.replace(/"/g, `\"`)}"); $s.TargetPath`;
    const r = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8" });
    return (r.stdout || "").trim() || null;
  } catch {
    return null;
  }
}

async function smokeLaunchExe(exePath, port, label) {
  console.log(`[launch-check] Starting ${label}: ${exePath}`);
  const t0 = Date.now();
  const child = spawn(exePath, [`--remote-debugging-port=${port}`], {
    cwd: path.dirname(exePath),
    env: {
      ...process.env,
      TEMP: WIN_TEMP,
      TMP: WIN_TEMP,
      ALLOW_MULTI_INSTANCE: "1",
      USER_PROFILE: `install_smoke_${Date.now()}`,
      DUCK_TOWN_SERVER_URL: "http://127.0.0.1:39998",
      DISABLE_TRAY: "1",
    },
    stdio: "ignore",
  });

  try {
    const deadline = Date.now() + 25000;
    let readyTarget = null;
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`);
        if (res.ok) {
          const list = await res.json();
          const page = list.find((t) => t.type === "page" && t.webSocketDebuggerUrl && (t.url.includes("duck-town") || t.url.includes("index.html")));
          if (page) {
            readyTarget = page;
            break;
          }
        }
      } catch {
        // wait
      }
      await sleep(200);
    }
    if (!readyTarget) {
      throw new Error(`${label} did not expose CDP page within 25s`);
    }
    const elapsed = Date.now() - t0;
    console.log(`[launch-check] PASS ${label} ready in ${elapsed}ms (${readyTarget.url})`);
    return { elapsed, url: readyTarget.url };
  } finally {
    try {
      child.kill("SIGTERM");
    } catch {
      // ignore
    }
    await sleep(600);
    stopExistingDuckTown();
  }
}

async function main() {
  if (!fs.existsSync(SETUP_EXE)) {
    throw new Error(`Setup installer not found: ${SETUP_EXE}`);
  }

  stopExistingDuckTown();
  for (const dir of [TARGET_DIR, DEFAULT_DIR, path.join(LOCAL_APPDATA, "Programs", "duck-town-electron-shell")]) {
    if (fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  console.log(`[install] Running NSIS silent installer: ${SETUP_EXE}`);
  console.log(`[install] Target dir: ${TARGET_DIR}`);
  console.log(`[install] Windows TEMP: ${WIN_TEMP}`);

  // Note: /D= MUST be the last argument and unquoted for NSIS
  const res = spawnSync(SETUP_EXE, ["/S", "/currentuser", `/D=${TARGET_DIR}`], {
    env: {
      ...process.env,
      TEMP: WIN_TEMP,
      TMP: WIN_TEMP,
    },
    stdio: "pipe",
    timeout: 90000,
  });

  console.log(`[install] exit status=${res.status}, signal=${res.signal || "none"}, error=${res.error?.message || "none"}`);

  let installedDir = findInstalledDir();
  if (res.status !== 0 || !installedDir) {
    stopExistingDuckTown();
    console.log("[install] Retrying silent install with default directory (/S /currentuser)...");
    const res2 = spawnSync(SETUP_EXE, ["/S", "/currentuser"], {
      env: {
        ...process.env,
        TEMP: WIN_TEMP,
        TMP: WIN_TEMP,
      },
      stdio: "pipe",
      timeout: 90000,
    });
    console.log(`[install] retry status=${res2.status}, signal=${res2.signal || "none"}, error=${res2.error?.message || "none"}`);
    installedDir = findInstalledDir();
    if (res2.status !== 0 || !installedDir) {
      throw new Error(`NSIS silent installation failed (status1=${res.status}, status2=${res2.status})`);
    }
  }

  const installedExe = path.join(installedDir, APP_EXE_NAME);
  const appAsar = path.join(installedDir, "resources", "app.asar");
  const uninstallerExe = fs.existsSync(path.join(installedDir, "Uninstall DuckTown.exe")) ? path.join(installedDir, "Uninstall DuckTown.exe") : path.join(installedDir, "Uninstall 鸭鸭小镇.exe");
  const desktopLnk = path.join(USERPROFILE, "Desktop", "鸭鸭小镇.lnk");
  const startMenuLnk = path.join(APPDATA, "Microsoft", "Windows", "Start Menu", "Programs", "鸭鸭小镇.lnk");

  const entries = fs.readdirSync(installedDir);
  const badExeFiles = entries.filter((f) => f.toLowerCase().endsWith(".exe") && f !== APP_EXE_NAME && !f.startsWith("Uninstall "));
  if (badExeFiles.length > 0) {
    throw new Error(`Unexpected/mojibake exe files found in install dir: ${badExeFiles.join(", ")}`);
  }

  const exeStat = fs.statSync(installedExe);
  const desktopTarget = readShortcutTarget(desktopLnk);
  const startMenuTarget = readShortcutTarget(startMenuLnk);

  const info = {
    installedDir,
    installedExe,
    exeSizeBytes: exeStat.size,
    hasAppAsar: fs.existsSync(appAsar),
    hasUninstaller: fs.existsSync(uninstallerExe),
    hasDesktopShortcut: fs.existsSync(desktopLnk),
    desktopTarget,
    hasStartMenuShortcut: fs.existsSync(startMenuLnk),
    startMenuTarget,
    desktopLnk,
    startMenuLnk,
  };
  console.log("[install] Installed metadata:", JSON.stringify(info, null, 2));

  if (exeStat.size < 100 * 1024 * 1024 || !info.hasAppAsar) {
    throw new Error("Installed files incomplete!");
  }
  if (!desktopTarget || !desktopTarget.toLowerCase().endsWith("ducktown.exe")) {
    throw new Error(`Desktop shortcut does not point to DuckTown.exe: ${desktopTarget}`);
  }

  // Launch check on installed app
  const installedLaunch = await smokeLaunchExe(installedExe, 9231, "Installed DuckTown.exe");

  // Optional portable launch check if --check-portable passed
  let portableLaunch = null;
  if (process.argv.includes("--check-portable") && fs.existsSync(PORTABLE_EXE)) {
    portableLaunch = await smokeLaunchExe(PORTABLE_EXE, 9232, "Portable 鸭鸭小镇-Portable-0.2.0.exe");
  }

  const manifestPath = path.join(ROOT, "electron-shell", "dist", "local-install-info.json");
  fs.writeFileSync(
    manifestPath,
    JSON.stringify({ ...info, installedLaunch, portableLaunch, verifiedAt: new Date().toISOString() }, null, 2),
    "utf8"
  );
  console.log(`[install] PASS! Wrote ${manifestPath}`);
}

main().catch((err) => {
  console.error("[install] FAILED:", err);
  process.exit(1);
});

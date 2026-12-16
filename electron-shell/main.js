const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage, protocol } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

// Packaged smoke test: a new, explicitly selected user-data directory and loopback server.
const checkRelease=process.argv.includes('--check-journey-release') &&
  process.argv.some(v=>v.startsWith('--user-data-dir=')) && process.env.ALLOW_MULTI_INSTANCE==='1';
const IS_MAC = process.platform === 'darwin';
const ALLOW_MULTI = process.env.ALLOW_MULTI_INSTANCE === '1';
const USER_PROFILE = (process.env.USER_PROFILE || '').trim();
const SERVER_URL = (process.env.DUCK_TOWN_SERVER_URL || 'http://127.0.0.1:3001').trim();
const DEV_URL = (process.env.VITE_DEV_SERVER_URL || 'http://127.0.0.1:5173').trim();
const EYE_CARE_MS = Number(process.env.EYE_CARE_INTERVAL_MS || 45 * 60 * 1000);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// 启用 WebGL2 硬件加速以确保 Three.js 3D 渲染稳定流畅
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion,IntensiveWakeUpThrottling');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

if (!USER_PROFILE && app.isPackaged && !process.argv.some(arg=>arg.startsWith('--user-data-dir='))) {
  app.setPath('userData', path.join(app.getPath('appData'), 'DuckTownJourney050'));
}
if (USER_PROFILE) {
  const safeProfile = USER_PROFILE.replace(/[^a-zA-Z0-9_-]/g, '_');
  app.setPath('userData', path.join(app.getPath('appData'), `duck-town-${safeProfile}`));
}

if (!ALLOW_MULTI) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
  }
}

let mainWindow = null;
let tray = null;
let eyeCareTimer = null;
let isQuitting = false;

function getSettingsPath() {
  return path.join(app.getPath('userData'), 'duck-town-settings.json');
}

function readSettings() {
  try {
    const filePath = getSettingsPath();
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    }
  } catch {
    // Ignore corrupt local settings
  }
  return { soundEnabled: true, serverUrl: SERVER_URL };
}

function writeSettings(patch) {
  const merged = { ...readSettings(), ...(patch && typeof patch === 'object' ? patch : {}) };
  try {
    const filePath = getSettingsPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(merged, null, 2), 'utf-8');
  } catch {
    // Ignore disk write failure
  }
  return merged;
}

function resolveProductionRoot() {
  const candidates = [
    path.join(__dirname, 'renderer-dist'),
    path.resolve(__dirname, '../web-client/dist'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return candidates[0];
}

function resolvePlatformIconPath() {
  const candidates = IS_MAC
    ? [path.join(__dirname, 'resources', 'icon.png'), path.join(__dirname, 'resources', 'icon.icns')]
    : [path.join(__dirname, 'resources', 'icon.ico'), path.join(__dirname, 'resources', 'icon.png')];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

function registerAppProtocol() {
  const distRoot = path.resolve(resolveProductionRoot());
  protocol.handle('app', async (request) => {
    try {
      const url = new URL(request.url);
      let relPath = decodeURIComponent(url.pathname || '/');
      if (relPath === '/' || relPath === '') {
        relPath = '/index.html';
      }
      const normalized = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
      const targetFile = path.resolve(distRoot, normalized);
      if (!targetFile.startsWith(distRoot)) {
        return new Response('Forbidden', { status: 403 });
      }
      if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
        return new Response('Not Found', { status: 404 });
      }
      const buf = await fs.promises.readFile(targetFile);
      const ext = path.extname(targetFile).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      return new Response(buf, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
        },
      });
    } catch (err) {
      return new Response(err instanceof Error ? err.message : 'Internal Error', { status: 500 });
    }
  });
}

function setupMacAppMenu() {
  if (!IS_MAC) return;
  const template = [
    {
      label: '鸭鸭小镇',
      submenu: [
        { role: 'about', label: '关于鸭鸭小镇' },
        { type: 'separator' },
        {
          label: '护眼休息提醒',
          click: () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send('duck-town:eye-care-reminder', { minutes: 45 });
            }
          },
        },
        { type: 'separator' },
        { role: 'hide', label: '隐藏鸭鸭小镇' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出鸭鸭小镇' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        { role: 'close', label: '关闭窗口' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const iconPath = resolvePlatformIconPath();
  const titleSuffix = USER_PROFILE ? ` (${USER_PROFILE})` : '';
  const winOpts = {
    show:!checkRelease,
    width: Number(process.env.DUCK_TOWN_WINDOW_W || 1280),
    height: Number(process.env.DUCK_TOWN_WINDOW_H || 720),
    minWidth: 1024,
    minHeight: 640,
    useContentSize: false,
    autoHideMenuBar: !IS_MAC,
    backgroundColor: '#a8dc88',
    title: `鸭鸭小镇 - Duck Town${titleSuffix}`,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
      backgroundThrottling: false,
    },
  };
  if (process.env.DUCK_TOWN_WINDOW_X !== undefined) {
    winOpts.x = Number(process.env.DUCK_TOWN_WINDOW_X);
  }
  if (process.env.DUCK_TOWN_WINDOW_Y !== undefined) {
    winOpts.y = Number(process.env.DUCK_TOWN_WINDOW_Y);
  }

  mainWindow = new BrowserWindow(winOpts);
  if (!IS_MAC) {
    mainWindow.setMenuBarVisibility(false);
  }

  if (process.env.NODE_ENV === 'development') {
    mainWindow.loadURL(DEV_URL);
  } else {
    mainWindow.loadURL('app://duck-town/index.html');
  }

  if(checkRelease){
    const target=mainWindow;
    const wc=target.webContents;
    const run=async()=>{
      const expiry=Date.now()+45000;
      while(Date.now()<expiry){
        const report=await wc.executeJavaScript(`(()=>{
          const scene=window.__DUCK_TOWN_SCENE__?.getState();
          if(!scene?.drawCalls || !scene.connected || !document.querySelector('[data-testid=lead]'))return null;
          return {build:document.querySelector('meta[name=duck-build]')?.content,entry:location.href,
            map:scene.currentMap,connected:scene.connected,quality:scene.quality,draws:scene.drawCalls};
        })()`);
        if(report){
          const out=path.join(app.getPath('userData'),'release-check.json');
          fs.writeFileSync(out,JSON.stringify({...report,version:app.getVersion(),arch:process.arch,
            packaged:app.isPackaged},null,2),{flag:'wx'});
          return;
        }
        await new Promise(resolve=>setTimeout(resolve,250));
      }
      throw new Error('No connection to the test server');
    };
    wc.once('did-finish-load',()=>run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>target.close()));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  if (eyeCareTimer) clearInterval(eyeCareTimer);
  if (EYE_CARE_MS > 0) {
    eyeCareTimer = setInterval(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('duck-town:eye-care-reminder', {
          minutes: Math.max(1, Math.round(EYE_CARE_MS / 60000)),
        });
      }
    }, EYE_CARE_MS);
  }
}

function createTray() {
  const iconPath = resolvePlatformIconPath();
  if (!iconPath) return;
  try {
    let icon = nativeImage.createFromPath(iconPath);
    if (IS_MAC) {
      icon = icon.resize({ width: 18, height: 18 });
    }
    tray = new Tray(icon);
    tray.setToolTip('鸭鸭小镇 - Duck Town');
    const menu = Menu.buildFromTemplate([
      {
        label: '显示鸭鸭小镇',
        click: () => {
          if (mainWindow) {
            if (mainWindow.isMinimized()) mainWindow.restore();
            mainWindow.show();
            mainWindow.focus();
          } else {
            createWindow();
          }
        },
      },
      {
        label: '护眼休息一下',
        click: () => {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('duck-town:eye-care-reminder', { minutes: 45 });
          }
        },
      },
      { type: 'separator' },
      {
        label: '退出鸭鸭小镇',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]);
    tray.setContextMenu(menu);
    tray.on('double-click', () => {
      if (mainWindow) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.show();
        mainWindow.focus();
      } else {
        createWindow();
      }
    });
  } catch {
    // Skip tray if unsupported
  }
}

ipcMain.handle('duck-town:get-config', () => {
  const settings = readSettings();
  return {
    isElectron: true,
    platform: process.platform,
    arch: process.arch,
    serverUrl: process.env.DUCK_TOWN_SERVER_URL || settings.serverUrl || SERVER_URL,
    profile: USER_PROFILE || 'default',
    version: app.getVersion(),
    isDev: process.env.NODE_ENV === 'development',
  };
});

ipcMain.handle('duck-town:get-settings', () => readSettings());
ipcMain.handle('duck-town:save-settings', (_event, patch) => writeSettings(patch));

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.whenReady().then(() => {
  registerAppProtocol();
  setupMacAppMenu();
  createWindow();
  if (!process.env.DISABLE_TRAY) {
    createTray();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  if (eyeCareTimer) {
    clearInterval(eyeCareTimer);
    eyeCareTimer = null;
  }
});

app.on('window-all-closed', () => {
  if (isQuitting || !IS_MAC) {
    app.quit();
  }
});

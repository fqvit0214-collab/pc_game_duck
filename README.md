# 鸭鸭小镇（Duck Town）v0.2.0

面向 6–12 岁儿童的治愈系 Three.js 3D 社交养成游戏（20 个标准化 .glb 模型、120m×120m 3D 小镇、360° 平滑转向与柯尔鸭弹簧跟随），支持 **Windows x64 / Mac x64 / iOS App / 微信小程序** 多端同房联机，具备鼠标/触控点击地图 A* 避障寻路、四向移动与柯尔鸭独立转向跟随、左下角灵动互动与双人联动演出、10 款柯尔鸭养成、儿童安全零自由打字社交及本地 SQLite 持久化。

## 目录结构

```text
duck-town/
├── package.json                       # 根 Monorepo 脚本（dev / slice:4dir / build:win / build:mac:x64 / install:local / test:e2e:1000）
├── slice_4dir_sprites.py              # 四向角色与 10 款柯尔鸭自动切图、边缘泛洪去背与 768x192 拼表脚本
├── raw_4dir/                          # 4 张四向母图放置目录（avatars_1_3 / 4_6 & ducks_1_5 / 6_10）
├── docs/                              # 四向移动与灵动双人互动接入规范文档
├── electron-shell/                    # Windows & macOS x64 Electron 32 桌面壳子与打包配置
│   ├── main.js                        # 主进程：app:// 本地安全协议、macOS 菜单、45 分钟护眼提醒、多开支持
│   ├── preload.js                     # contextIsolation 安全桥接（window.electronAPI）
│   ├── electron-builder.yml           # Windows NSIS/Portable + macOS DMG/ZIP 配置
│   ├── resources/                     # icon.ico (BMP/DIB 7 规格) / icon.icns / icon.png
│   └── dist/                          # 打包输出：鸭鸭小镇-Setup-0.2.0.exe / Portable / win-unpacked/DuckTown.exe
├── web-client/                        # Vite + React 18 + TypeScript + Tailwind + Phaser 3 前端
│   ├── public/assets/                 # 42 项游戏素材、assets_manifest.json 与 directions_manifest.json
│   └── src/
│       ├── game/                      # BootScene / TownScene / direction4.ts / pathfinding.ts (A* 避障) / eventBus
│       ├── ui/                        # TopBar / HudOverlay（错峰灵动互动栏）/ Minimap / 6 大弹窗与横竖屏自适应
│       └── net/                       # REST API + Socket.IO 联机客户端
├── game-server/                       # Node.js 24 + Express + Socket.IO + 原生 /ws + node:sqlite 联机服务端
│   └── src/                           # index.ts / db.ts / roomManager.ts / wsBridge.ts / constants.ts
├── ios-app/                           # Capacitor 6 iOS App 工程（含 5 规格 AppIcon 与同步脚本）
├── wechat-miniprogram/                # 微信小程序原生工程（Canvas 2D + 同源 A* 寻路 + 四向双人互动 + /ws，主包 850.1 KB）
├── .github/workflows/
│   └── build-multiplatform.yml        # GitHub Actions 多平台 CI（Windows x64 / Mac x64 / iOS）
├── scripts/
│   ├── sync_renderer.mjs              # 同步前端构建至 electron-shell/renderer-dist
│   ├── sync_ios.mjs                   # 同步前端构建至 ios-app/www 与 ios/App/App/public
│   ├── sync_wechat.mjs                # 同步核心素材至微信小程序并校验 < 2MB 主包限制
│   ├── install_local.mjs              # 本机静默安装 Windows 客户端并验证安装版/便携版启动
│   ├── verify_smoke.mjs               # REST + SQLite + Socket.IO + 儿童安全 + 素材冒烟测试
│   ├── verify_e2e_electron.mjs        # Electron 双开联机与全页面截图验收脚本
│   └── verify_e2e_1000.mjs            # 1,063 场景全量 E2E 自动化验证脚本
├── verification_screenshots/          # 12 张实机验收截图与 e2e_1000_report.json
└── ACCEPTANCE_REPORT.md               # v0.2.0 多平台发布级自测验收报告
```

## 快速启动与开发

```bash
cd duck-town

# 一键启动联机服务端、前端开发服务与 Electron 客户端
npm run dev
```

### 单独启动联机服务端与本机已安装客户端

```bash
# 启动联机服务端（默认 http://127.0.0.1:3001，同时支持 Socket.IO 与原生 /ws）
node game-server/dist/index.js

# 启动本机已安装的 Windows 客户端
"%LOCALAPPDATA%\Programs\DuckTown\DuckTown.exe"
```

## 四向精灵表素材切图（可选升级）

将 4 张四向母图（`avatars_1_3_3dir.jpg`、`avatars_4_6_3dir.jpg`、`ducks_1_5_3dir.jpg`、`ducks_6_10_3dir.jpg`）放入 `duck-town/raw_4dir/` 后执行：

```bash
cd duck-town

# 边缘泛洪去背并生成 64 张透明四向 PNG + 16 张 768x192 四向精灵表 + directions_manifest.json
npm run slice:4dir

# 重新构建多端产物并覆盖安装本机客户端
npm run build:win && npm run install:local
```

未放入母图时，客户端会自动无缝降级为单帧高清贴图并保持完整的四向移动、柯尔鸭跟随与双人联动演出。

## 多平台构建与本机安装

```bash
cd duck-town

# Windows x64 构建（自动编译前后端、同步 Electron/iOS/微信小程序产物并输出 Setup + Portable）
npm run build:win

# 本机静默安装并验证安装版 + 便携版启动
npm run install:local

# macOS x64 构建（在 macOS 宿主机或 GitHub Actions macos-13 运行）
npm run build:mac:x64
```

- **iOS App**：在 macOS 上进入 `duck-town/ios-app` 执行 `npm install && npx cap sync ios && npx cap open ios`（详见 `ios-app/README_IOS.md`）。
- **微信小程序**：使用微信开发者工具直接导入 `duck-town/wechat-miniprogram` 目录即可预览与真机调试（详见 `wechat-miniprogram/README_WECHAT.md`）。

## 自动化测试

```bash
cd duck-town

# 冒烟测试（42 项素材 + REST/SQLite + Socket.IO + 儿童安全）
npm run test:smoke

# 1,063 场景全量 E2E（A* 寻路 + REST/SQLite + Socket.IO/WS 四向跨端 + 实机 CDP 双人互动 + 多平台完整性）
npm run test:e2e:1000
```

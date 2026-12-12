# 《鸭鸭小镇（Duck Town）》Electron 客户端 + 内嵌网页 · 纳米Work 详细开发方案（MVP v0.1）

## 1. 项目定位与核心目标

- **产品定位**：面向 6–12 岁儿童的治愈系 2.5D 社交养成类小游戏。
- **运行形态**：Windows 桌面客户端（基于 **Electron**），主窗口内嵌 H5 游戏网页；支持本地静态资源加载与可选远程热更新。
- **MVP 核心闭环**：
  1. 玩家进入小镇，拥有可自定义的个人卡通形象，并**默认领养一只「经典纯白」柯尔鸭**。
  2. 内置 **10 款柯尔鸭形象**，玩家可在图鉴/鸭鸭工坊随时自由切换并实时同步给同房在线玩家。
  3. 在 `2400 × 1600` 无缝大型地图（喷泉广场、童趣商业街、荷花鸭鸭池塘、欢乐游乐场）中带着柯尔鸭散步逛街。
  4. 支持 **多人实时联机**、**地图偶遇/好友码加好友**、**一键传送找好友**、**儿童安全预设表情与动作互动（关闭自由公屏打字）**。
  5. 通过商业街买零食/玩具喂养柯尔鸭，在游乐场游玩内置小游戏赚取金币，形成正向养成循环。

---

## 2. 技术架构与选型规范

| 层级 | 推荐选型 | 说明 |
| :--- | :--- | :--- |
| Windows 客户端壳子 | **Electron 32+ / electron-builder** | 封装 Windows `.exe` 安装包（NSIS），提供固定 16:9 比例窗口、系统托盘、本地配置读写、防沉迷定时弹窗提醒 |
| 内嵌网页框架 | **Vite + React 18 + TypeScript + Tailwind CSS** | 负责 HUD、换装面板、10 款柯尔鸭图鉴、好友系统、商业街商店与弹窗 UI |
| 2.5D 游戏渲染引擎 | **Phaser 3 (v3.80+)** | 负责大地图渲染、角色/柯尔鸭移动与物理跟随、Y 轴深度排序、点击寻路、聊天气泡与小游戏场景 |
| 多人联机服务端 | **Node.js 20+ + Colyseus (或 Socket.IO)** | 负责分线房间（单房上限 30 人）、位置/外观/鸭鸭状态广播、好友申请与传送 |
| 数据持久化（MVP） | **SQLite (`better-sqlite3`)** | 单文件轻量部署，零外部数据库依赖，存储账号、自定义形象、当前柯尔鸭、金币、饱食度/心情与好友关系 |
| 通信安全与隔离 | `contextIsolation: true` + `preload.js` | 严格禁止 Renderer 直接访问 Node API，仅通过 `window.electronAPI` 暴露白名单能力 |

---

## 3. 标准工程目录结构（Monorepo）

请纳米Work 按以下目录结构初始化项目，确保前后端与 Electron 壳子解耦、可独立启动与联合打包：

```text
duck-town/
├── package.json                  # 根脚本：dev:all / build:win / test:smoke
├── electron-shell/               # Windows Electron 客户端壳子
│   ├── main.js                   # 主进程：窗口管理、加载内嵌网页、防沉迷提醒
│   ├── preload.js                # 安全桥接：暴露 window.electronAPI
│   ├── electron-builder.yml      # Windows NSIS 安装包打包配置
│   └── resources/icon.ico        # 客户端应用图标
├── web-client/                   # 内嵌 H5 网页游戏前端
│   ├── public/assets/            # 直接解压放入本交付的 duck_town_assets_pack.zip 内容
│   │   ├── ducks/                # 10 款柯尔鸭透明 PNG（duck_01_snow.png ~ duck_10_crown.png）
│   │   ├── avatars/              # 6 套小朋友形象 PNG
│   │   ├── buildings/            # 4 栋核心建筑 PNG
│   │   ├── props/                # 喷泉、樱花树、绿树、荷花池塘 PNG
│   │   ├── items/                # 蜂蜜面包、草莓冻、泡泡机、金币 PNG
│   │   ├── tiles/                # 草地、石板、水波、广场无缝瓦片 PNG
│   │   ├── audio/                # 鸭鸭叫、点击、金币、好友、喂食 WAV 音效
│   │   └── assets_manifest.json  # 资源清单
│   ├── src/
│   │   ├── game/                 # Phaser 3 场景（BootScene / TownScene / MiniGameScene）
│   │   ├── ui/                   # React HUD 与 5 大弹窗组件
│   │   ├── net/                  # WebSocket 客户端同步封装
│   │   └── store/                # Zustand 全局状态（player / duck / friends / coins）
│   └── vite.config.ts            # base: './' 确保 Electron file:// 加载正常
├── game-server/                  # 多人联机与存档服务端
│   ├── src/
│   │   ├── index.ts              # Express REST + Socket.IO/Colyseus 入口（默认端口 3001）
│   │   ├── db.ts                 # SQLite 表结构初始化与 CRUD
│   │   └── roomManager.ts        # 小镇分房、位置同步、好友与互动广播
│   └── data/duck_town.db         # 运行期自动生成
└── scripts/
    └── verify_smoke.mjs          # 纳米Work 自动化联机与接口冒烟测试脚本
```

---

## 4. 核心系统详细设计

### 4.1 Electron 客户端规范 (`electron-shell/main.js`)
- **窗口配置**：默认启动分辨率 `1280 × 720`，`minWidth: 1024`，`minHeight: 640`，`autoHideMenuBar: true`，标题「鸭鸭小镇 - Duck Town」。
- **开发/生产双模式加载**：
  - 开发态（`NODE_ENV=development`）：加载 `http://localhost:5173`。
  - 生产态：加载打包后的 `../web-client/dist/index.html`（或配置远程 CDN URL 支持热更新）。
- **儿童护眼定时提醒**：主进程每 45 分钟通过 `ipcRenderer` 向网页推送一次温柔休息提示弹窗。
- **单实例与多开测试开关**：默认单实例；当传入环境变量 `ALLOW_MULTI_INSTANCE=1` 时允许双开 Electron 窗口，方便本地联机自测。

### 4.2 大地图与柯尔鸭跟随系统 (`TownScene.ts`)
- **世界尺寸**：`2400 × 1600`，相机平滑跟随玩家（`camera.startFollow(playerSprite, true, 0.12, 0.12)`），边界钳制在世界范围内。
- **四大分区坐标约定**：
  - 中心喷泉广场：中心 `(1200, 820)`，半径 `220`
  - 童趣商业街（烘焙屋、玩具屋、鸭鸭工坊）：`y ∈ [260, 560], x ∈ [520, 1880]`
  - 荷花鸭鸭池塘：`x ∈ [220, 720], y ∈ [920, 1340]`
  - 欢乐游乐场：`x ∈ [1560, 2080], y ∈ [920, 1340]`
- **移动与交互**：支持鼠标点击地面移动 + 键盘 `WASD`/方向键移动；建筑碰撞盒可点击触发对应 React 弹窗（商业街商店、10 款鸭鸭工坊、游乐场小游戏）。
- **柯尔鸭物理跟随**：柯尔鸭目标点设在玩家后方 `48px`、纵向偏下 `12px`，使用阻尼插值追随，移动时播放左右摇摆（waddle）补间动画与脚步水花/爱心粒子。
- **深度排序**：每帧根据实体 `y` 坐标更新 `sprite.setDepth(sprite.y)`，确保人物、柯尔鸭、树木、建筑遮挡关系自然。

### 4.3 形象自定义与 10 款柯尔鸭配置
- **默认初始化**：首次登录自动生成唯一好友码（格式 `DUCK-XXXX`）、默认头像 `avatar_01`、默认领养 `duck_01_snow`（经典纯白）、初始金币 `300`、饱食度 `80`、心情 `85`。
- **10 款内置柯尔鸭 ID 映射**（与素材包 `ducks/` 一一对应）：
  1. `duck_01_snow`（经典纯白）
  2. `duck_02_butter`（奶油黄）
  3. `duck_03_caramel`（焦糖奶茶）
  4. `duck_04_sakura`（樱花粉）
  5. `duck_05_sailor`（晴空水手）
  6. `duck_06_matcha`（抹茶薄荷）
  7. `duck_07_panda`（熊猫黑白）
  8. `duck_08_bee`（蜜蜂条纹）
  9. `duck_09_starry`（星空紫）
  10. `duck_10_crown`（金冠鸭）
- **切换即时同步**：用户在「鸭鸭图鉴」点击切换后，立即更新本地 Phaser 贴图、播放 `quack.wav` 与星光粒子，并向服务端发送 `duck:changeSkin` 广播给同房间玩家。

### 4.4 多人联机通信协议（WebSocket 事件表）

| 事件名 | 方向 | Payload 示例 | 说明 |
| :--- | :--- | :--- | :--- |
| `player:join` | C → S | `{ userId, nickname, avatarId, duckId, roomId }` | 加入小镇房间，服务端返回房间内当前所有玩家快照 |
| `room:snapshot` | S → C | `{ players: [...], roomId, onlineCount }` | 首次进房同步他人坐标、形象与柯尔鸭 |
| `player:move` | C ↔ S | `{ userId, x, y, dir }` | 节流 `50ms` 上报坐标，服务端广播，客户端做线性插值平滑移动 |
| `player:updateProfile` | C ↔ S | `{ userId, nickname, avatarId, duckId }` | 换装或切换 10 款柯尔鸭后实时广播 |
| `player:emote` | C ↔ S | `{ userId, emoteId, text }` | 仅允许白名单安全表情/短语（防不当言论） |
| `player:petDuck` | C ↔ S | `{ fromUserId, targetUserId }` | 摸好友的柯尔鸭，双方客户端在目标鸭鸭头顶弹出爱心特效 |
| `friend:request` | C ↔ S | `{ fromUserId, targetCodeOrId }` | 通过好友码或地图点击发送好友申请 |
| `friend:respond` | C ↔ S | `{ requestId, accept: true }` | 同意/忽略好友申请，同意后写入 SQLite 并双向推送在线状态 |
| `friend:teleport` | C → S | `{ targetUserId }` | 校验双方为好友且目标在线后，返回目标 `(roomId, x, y)` 完成传送 |

### 4.5 数据库表结构（SQLite）

```sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  friend_code TEXT UNIQUE NOT NULL,
  nickname TEXT NOT NULL,
  avatar_id TEXT NOT NULL DEFAULT 'avatar_01',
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
  status TEXT NOT NULL, -- 'pending' | 'accepted'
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
```

---

## 5. 给纳米Work 的分阶段执行任务书（可直接粘贴派发）

### Phase 1：初始化 Monorepo 与 Electron 内嵌网页壳子
> **指令给纳米Work**：创建 `duck-town/` Monorepo，配置 `electron-shell/`（Electron 32+，启用 `contextIsolation: true`，支持 `ALLOW_MULTI_INSTANCE=1` 双开）与 `web-client/`（Vite + React + TypeScript + Tailwind + Phaser 3，`base: './'`）。将素材包解压至 `web-client/public/assets/`。实现 `npm run dev` 一键同时拉起 Vite 与 Electron 窗口，并验证无控制台报错。

### Phase 2：大地图场景、玩家漫游与 10 款柯尔鸭跟随
> **指令给纳米Work**：在 `web-client/src/game/TownScene.ts` 中基于 `assets/tiles/`、`assets/buildings/`、`assets/props/` 构建 `2400 × 1600` 鸭鸭小镇大地图，实现点击移动 + WASD 移动、相机平滑跟随、小地图实时红点与一键传送，以及柯尔鸭跟随动画。完成 React 换装弹窗（6 套基础形象 + 昵称修改）和 10 款柯尔鸭图鉴弹窗，切换即时生效并播放 `quack.wav`。

### Phase 3：多人联机服务端与好友互动系统
> **指令给纳米Work**：在 `game-server/` 使用 Node.js + Express + Socket.IO + SQLite 实现房间同步与存档服务。接入前端，实现多玩家同屏平滑移动、头顶昵称、白名单快捷表情气泡、点击地图玩家弹出互动卡（加好友/打招呼/摸鸭鸭），以及好友面板（我的好友码复制、好友申请同意/忽略、在线好友「去找TA」一键传送）。

### Phase 4：商业街逛街与游乐场小游戏闭环
> **指令给纳米Work**：实现商业街 3 个标签页（烘焙屋/玩具屋/鸭鸭工坊）商品购买逻辑，扣除金币并提升柯尔鸭饱食度与心情（持久化至 SQLite）。实现游乐场小游戏「鸭鸭接美食」（20 秒限时、鼠标/键盘操控柯尔鸭接掉落甜品、结算奖励金币并更新好友排行榜）。

### Phase 5：Windows `.exe` 打包与全量自测验收
> **指令给纳米Work**：配置 `electron-shell/electron-builder.yml`（NSIS 安装包 + 便携免安装版），执行 `npm run build:win` 生成 Windows 可执行文件；按照《02_纳米Work自行验证与验收手册.md》逐项执行自动化脚本与双开联机测试，输出最终验收报告。


---

## v2.0 升级方案补充（表情动作 · 200款皮肤扭蛋 · 温馨小家自由装修）

### 1. 角色与柯尔鸭表情及肢体动作系统
- **人物 8 种面部表情**：开心 (`happy`)、眨眼 (`wink`)、爱心 (`love`)、星眼 (`starry`)、害羞 (`shy`)、困倦 (`sleepy`)、惊喜 (`surprised`)、酷飒 (`cool`)。
- **人物 7 种肢体动作**：待机 (`idle`)、挥手 (`wave`)、跳跃 (`jump`)、跳舞 (`dance`)、摸鸭鸭 (`pet`)、坐下 (`sit`)、打盹 (`sleep`)。
- **柯尔鸭 8 种面部表情**：眯眼笑 (`happy`)、贴贴 (`love`)、星星眼 (`starry`)、嘎嘎叫 (`quack`)、害羞 (`shy`)、瞌睡 (`sleepy`)、惊呆 (`surprised`)、墨镜鸭 (`cool`)。
- **柯尔鸭 7 种肢体动作**：待机 (`idle`)、扑腾翅膀 (`flap`)、弹跳 (`hop`)、转圈圈 (`spin`)、蹭蹭 (`nuzzle`)、鸭鸭舞 (`dance`)、蜷缩睡 (`nap`)。
- **4 种双人联动**：双人共舞 (`combo_dance`)、贴贴摸鸭 (`combo_pet`)、一起打盹 (`combo_nap`)、欢呼跳跃 (`combo_cheer`)。

### 2. 200 款包罗万象皮肤与金币扭蛋系统
- 结构化数据见 `assets/skins_and_home_catalog_v2.json`：内置 **100 款柯尔鸭皮肤** + **100 款人物造型皮肤**，覆盖十大主题（甜点奶茶、萌宠动物、职业学院、古风国潮、奇幻童话、赛博科幻、四季自然、美食搞怪、艺术名画、传说限定）与五大稀有度（`N/R/SR/SSR/UR`）。
- **金币扭蛋规则**：单抽 50 金币，十连 450 金币（十连必出 `SR+`，每 30 抽触发 `SSR/UR` 保底）；重复皮肤自动返还金币（`N +15 / R +25 / SR +45 / SSR +80 / UR +150`）。

### 3. 温馨小家场景与自定义装修系统
- 玩家可通过小镇「🏡 我的温馨小屋」建筑或顶部「🏡 携宠回家」按钮携当前皮肤与柯尔鸭无缝进入室内场景（`1100x720`）。
- 支持 **3 种光照氛围**（白天/黄昏/夜景）、**4 款墙纸**、**4 款地板**、**24 件可摆放与交互家具**（初始预设 12 件温馨布局）。
- 装修模式支持拖拽改位置（10px 网格吸附）、水平翻转、放大/缩小、置顶图层、收起至仓库、金币购买新家具及重置默认布局，全部状态自动持久化到 `localStorage`（`duck_town_v2_save_v1`）。

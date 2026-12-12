# 《鸭鸭小镇》3D 升级（Three.js + .glb）验收增补 — 2026-12-12

| 门禁 | 命令 | 结果 |
| :--- | :--- | :--- |
| 门禁 1 资产校验 | `npm run assets:validate` | **20/20 PASS**（10 鸭 0.52m / 6 人 1.35m / 4 建筑 6.0–6.8m，minY=0.00，单文件 13–74 KB，单模型 ≤ 2,512 tris） |
| 门禁 2 手感 | E2E 3D Gate 场景 | 360° 最短角转向（南→北 yaw 0→π 平滑）、建筑/喷泉/池塘避障吸附、柯尔鸭左后方弹簧跟随、5 灵动图标 64px + 2.5s 冷却环 + 3D 双人编舞 |
| 门禁 3 双开联机 | `npm run test:smoke:3d` | **PASS**：WebGL2、.glb 20/20、全场景约 27.5k tris（< 80k）、双开 47 FPS、0 报错 0 404，移动与表情跨窗口同步 |
| 全量 E2E | `npm run test:e2e:1000` | **1102/1102 PASS（0 失败）**（A 420 / D 198 / C 240 / B 143 / E 101） |
| 门禁 5 安装 | `npm run install:local` | 安装版冷启动约 0.7s、便携版约 9.7s，桌面/开始菜单快捷方式指向 DuckTown.exe |

本轮修复：首帧同步渲染、Windows 遮挡/后台节流导致双开窗口 rAF 暂停、喷泉水面 Z-fighting、相机拉近（10.4m/11.6m）、PCFSoftShadowMap 废弃警告；测试侧修正 v2Action 用例顺序、HUD 遮挡点击、扭蛋稀有度读取与冷却等待竞态。
新增截图：`16_3d_plaza_overview.png`、`17_3d_dual_emote_choreo.png`、`18_3d_pond_and_buildings.png`。

---

# 《鸭鸭小镇（Duck Town）》v0.2.0 多平台发布级自测验收报告

- **验收日期**：2026-12-12
- **发布版本**：v0.2.0（Windows x64 / Mac x64 / iOS App / 微信小程序 + Node.js 24 双协议联机服务端）
- **核心技术栈**：Electron 32.3.3 + Phaser 3.86+ + React 18 + Tailwind CSS + Capacitor 6 + 微信小程序原生 Canvas 2D + Node.js 24（`node:sqlite` + Socket.IO + 原生 WebSocket `/ws`）
- **总体验收结论**：**全部通过（1063 / 1063 E2E 场景 PASS，0 失败，已完成本机正式安装与实机启动）**

---

## 1. 核心特性与多平台交付验收

### 1.1 鼠标 / 触控点击地图寻路与柯尔鸭足迹跟随
- **A* 避障寻路引擎**：40px 网格 A* 寻路，内置 12px 障碍安全余量与 8px 精度视线路径平滑（`web-client/src/game/pathfinding.ts` 与 `wechat-miniprogram/utils/catalog.js` 同源算法，绕行喷泉、池塘与 4 栋建筑零穿模）。
- **交互与视觉反馈**：支持鼠标左键 / 触控点击地图任意位置或按住拖动转向，障碍/越界点击自动吸附至最近可行走点；显示点击涟漪、暖金虚线路径与脉动爪印标记；点击远距离建筑自动步行至门口后再弹出商店/图鉴/游乐场面板；支持点击右上角小地图直接步行前往。
- **四向柯尔鸭跟随体验**：人物行走时记录足迹轨迹并实时计算四向朝向（`down / up / left / right`），柯尔鸭独立转向跟随并在停下（距离 `< 6px`）时自动对齐至主人身后同朝向位；每帧按 Y 坐标深度排序（Y-Sort），遮挡关系自然；荷花池塘附近呈现水花足迹。

### 1.2 四大平台工程与打包产物
| 平台 | 工程位置 / 产物 | 验证状态 | 实测指标 |
| :--- | :--- | :--- | :--- |
| **Windows x64（安装版）** | `duck-town/electron-shell/dist/鸭鸭小镇-Setup-0.2.0.exe` | **PASS（已本机安装并启动）** | 113,410,268 bytes（约 108.2 MB）；7 规格 BMP/DIB `icon.ico`；静默安装至 `C:\Users\zheng\AppData\Local\Programs\DuckTown\DuckTown.exe`，自动生成卸载程序 `Uninstall DuckTown.exe` 及桌面/开始菜单中文快捷方式「鸭鸭小镇」，安装版冷启动 **662ms** |
| **Windows x64（便携版）** | `duck-town/electron-shell/dist/鸭鸭小镇-Portable-0.2.0.exe` | **PASS（已实机启动验证）** | 116,621,021 bytes（约 111.2 MB）；免安装单文件冷启动 **7320ms** |
| **Mac x64** | `duck-town/electron-shell/`（`main.js` / `electron-builder.yml` / `resources/icon.icns`）+ `.github/workflows/build-multiplatform.yml` | **PASS（工程与 CI 配置就绪）** | 已补齐 macOS 原生中文菜单栏、`activate` 窗口恢复、`icon.icns` 与 DMG/ZIP 目标配置（原生 `.dmg`/`.zip` 需在 macOS 或 GitHub Actions `macos-13` runner 编译） |
| **iOS App** | `duck-town/ios-app/`（Capacitor 6 + Xcode 工程 + 5 规格无透明通道 AppIcon） | **PASS（构建同步 + 横竖屏视口实测）** | 已同步最新构建包至 `ios-app/www` 与 `ios-app/ios/App/App/public`；已实测 iPhone 竖屏 390×844、横屏 844×390 与 iPad 1024×768 零横向溢出（原生 `.ipa` 需在 macOS Xcode 或 CI `macos-14` 编译） |
| **微信小程序** | `duck-town/wechat-miniprogram/`（原生 Canvas 2D + 同源 A* 寻路 + `/ws` 联机） | **PASS（语法、包体与跨端协议实测）** | 全量同步素材后主包总计 **850.1 KB**（远低于 2048 KB 限制）；4 个 JS 文件全部通过 `node --check`；原生 `/ws` 网关与 Socket.IO 共享房间同屏互通，同步支持四向移动与双人联动演出 |

### 1.3 四向移动引擎与灵动双人互动升级
- **自动切图去背流水线就绪**：已集成 `slice_4dir_sprites.py`（边缘 BFS 泛洪去背 `RGB >= 238` + 1px 羽化 + `768×192` 四帧精灵表输出）、`raw_4dir/` 与 `web-client/public/assets/directions_manifest.json`；`BootScene.ts` 自动检测并加载 `<key>_4dir` 精灵表，无四向图集时无缝降级为单帧高清贴图并保持水平镜像。
- **四向移动与联机同步**：新增 `web-client/src/game/direction4.ts`（`calcDir4` 3px 死区、`DIR_TO_FRAME`、`getDuckFollowTarget`），服务端 `roomManager.ts` 向下兼容 `'down' | 'up' | 'left' | 'right'` 与旧版 `-1 | 1` 方向字段，Socket.IO 与原生 `/ws` 双协议同步。
- **左下角灵动互动栏与双人联动演出**：5 个快捷互动按钮支持错峰待机微动效（`0.0s / 0.4s / 0.8s / 1.2s / 1.6s`）、悬停 `1.16x` Q 弹反馈与 `1.5s` 温和冷却光晕；点击触发主角 + 柯尔鸭双人同步编排（`wave` 靠拢挥手+附近好友延迟回礼、`quack` 绕圈音符与「嘎嘎~」鸭气泡、`love` 脚边贴贴与爱心粒子、`game` 蓄力齐步起跳、`shop` 四向张望转圈），移动时立即 `cancelEmote()` 干净打断，且全房远端同步播放。
- **待补充素材说明**：`D:\duck_town_4dir_upgrade_kit.zip` 仅包含接入文档、切图脚本与目录占位说明，未附带 4 张四向母图（`avatars_1_3_3dir.jpg`、`avatars_4_6_3dir.jpg`、`ducks_1_5_3dir.jpg`、`ducks_6_10_3dir.jpg`）；放齐母图至 `duck-town/raw_4dir/` 后运行 `npm run slice:4dir && npm run build:win && npm run install:local` 即可自动启用真实四帧精灵表。

---

## 2. 自动化测试与 1,063 场景全量 E2E 验收结果

### 2.1 冒烟测试（`npm run test:smoke`）
- **结果**：**PASS（Exit Code 0）**
- 覆盖项：42 / 42 素材清单完整性校验、游客注册与唯一好友码、SQLite 持久化、双向好友系统、商业街扣费与 400 余额不足拦截、小游戏积分排行榜、Socket.IO 实时移动/换鸭/表情同步、儿童安全 `EMOTE_NOT_ALLOWED` 拦截、好友传送与摸鸭鸭。

### 2.2 全量 1,063 场景 E2E 回归（`npm run test:e2e:1000`）
- **报告文件**：`duck-town/verification_screenshots/e2e_1000_report.json`
- **总计**：**1063 / 1063 PASS（0 失败）**

| 测试分类 | 场景数 | 通过数 | 失败数 | 覆盖范围与实测要点 |
| :--- | ---: | ---: | ---: | :--- |
| **A. A* 寻路、避障与跨区路由** | 420 | 420 | 0 | 180 条跨区路径规划 + 60 个障碍物/越界点吸附 + 60 条喷泉/池塘/4 建筑 8px 精度零穿模绕障 + 120 组微信小程序与服务端分区一致性核验 |
| **D. REST API 与 SQLite 持久化** | 192 | 192 | 0 | `/api/health` v0.2.0、25 游客并发注册与超长昵称截断、10 鸭 + 6 形象 + 6 别名持久化、全部 8 件商品扣费与余额不足 400 拦截、20 组小游戏积分榜、好友申请/拒绝/防自加/异常码拦截 |
| **C. Socket.IO ↔ `/ws` 跨端联机与儿童安全** | 233 | 233 | 0 | 桌面/iOS（Socket.IO）与微信（`/ws`）4 客户端同房互通、40 组双向移动同步 + **8 组四向（`up/down/left/right`）跨协议方向同步**、越界钳位、10 鸭/6 形象/6 白名单表情跨端广播、**80 组违规自由文本模糊压测 100% 返回 `EMOTE_NOT_ALLOWED` 拦截**、4 大分区好友传送避障、摸鸭鸭与断线清理 |
| **B. 本机已安装客户端实机 CDP E2E** | 124 | 124 | 0 | 直接驱动 `C:\Users\zheng\AppData\Local\Programs\DuckTown\DuckTown.exe` 双开联机（窗口 A `3355ms`、窗口 B `3571ms`、离线冷启动 `4651ms`）；`app://duck-town/index.html` 安全协议与 `typeof require === "undefined"`；12 次真实鼠标点击地图寻路与柯尔鸭足迹跟随；**四向正交移动与鸭鸭停步朝向对齐**；**左下角 5 图标错峰动效延迟核验、`wave/love` 双人联动演出、1.5s 冷却、远端 ClientB 实时同步与点击地面即时打断**；10 款柯尔鸭零裂图；6 套人物换装；3 店铺标签/8 商品渲染与购买；20 秒小游戏计时防泄漏与结算；iPhone 竖/横屏、iPad、桌面 1280×720 零溢出；**全流程 0 个 404、0 个未捕获异常、0 个外部 CDN 请求** |
| **E. 多平台工程与本机安装完整性** | 94 | 94 | 0 | 42 项素材文件校验、`icon.ico` 全帧 BMP/DIB 校验、本机安装目录/卸载程序/桌面与开始菜单快捷方式校验、14 项 iOS 工程与 AppIcon 文件校验、微信小程序文件/语法/850.1 KB 主包门禁校验 |

---

## 3. 多轮最高审美视觉审查与打磨记录

通过实机逐屏截屏与图像审查，累计完成多轮市场发布级审美优化：
1. **大地图与绘本场景美学**：重构统一无缝石板路网（彻底消除 T 字路口接缝线）；移除荷花池塘旧版淡蓝叠层穿帮，精修双护栏木栈道与踏脚石；新增喷泉广场花箱、木长椅与暖光呼吸路灯；优化广场铭牌高度与初始视野构图；飘落樱花花瓣营造治愈系手绘氛围。
2. **多人同屏防重叠**：新增入房出生点自动避让槽位与 126px 好友同区智能传送间距，彻底避免双人名牌、表情气泡重叠及跨区误判。
3. **HUD 与全弹窗质感**：统一暖奶油木纹卡片与柔和粉彩渐变顶栏；左下角互动栏升级错峰微动效与双人联动演出；商业街升级为 8 件均衡 2×2 商品网格；补齐换装卡选中角标与防孤字折行；好友码输入框加宽避免占位符截断；小游戏重绘阳光草坡野花背景、柯尔鸭接地阴影、错位防重叠飘分动效及干净结算浮层；打开弹窗自动清理残留 Toast 防遮挡。
4. **移动端横屏自适应**：新增 `max-height: 500px` 紧凑模式，iPhone 横屏（844×390）下自动切换精简定位胶囊并隐藏大尺寸小地图与底部提示条，保证人物、池塘与核心按钮留白充裕。

### 实机截图证据（`duck-town/verification_screenshots/`）
- `01_main_town_map.png`：中心喷泉广场主界面与无缝路网
- `02_avatar_modal.png`：角色换装与昵称自定义弹窗
- `03_duck_catalog_10.png`：10 款柯尔鸭图鉴与工坊
- `04_friends_modal.png`：好友码与好友申请管理面板
- `05_dual_window_A.png` / `05_dual_window_B.png`：双开联机荷花池塘同屏互动
- `06_shop_modal.png`：童趣商业街均衡商品橱窗
- `07_minigame_playing.png` / `08_minigame_result.png`：游乐场小游戏错位飘分互动与结算排行榜
- `09_click_to_walk_path.png`：真实鼠标点击绕障寻路虚线轨迹与柯尔鸭跟随
- `10_help_modal.png`：游玩指南弹窗
- `11_ios_landscape_844x390.png`：iOS 横屏紧凑自适应视图

---

## 4. 本机部署状态与 Git 仓库说明
- **本机安装位置**：`C:\Users\zheng\AppData\Local\Programs\DuckTown\DuckTown.exe`（含卸载程序 `Uninstall DuckTown.exe`、桌面快捷方式「鸭鸭小镇」与开始菜单快捷方式）。
- **Git 仓库配置**：`duck-town/` 已配置 `.gitignore`（排除 `node_modules`、构建产物 `dist/`、运行期 SQLite 数据库文件等大体积/临时文件），初始化 `main` 分支并关联远程仓库 `https://github.com/fqvit0214-collab/pc_game_duck.git`，同时补齐 `game-server/package.json` 的 `ws` / `@types/ws` 依赖以确保 GitHub Actions 多平台 CI 可在干净环境编译运行。

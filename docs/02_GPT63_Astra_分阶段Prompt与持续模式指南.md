# GPT-6.3 Astra 3D 游戏开发最佳实践 & 分阶段执行指南（融合 X 社区与官方指南）

本指南结合 **OpenAI 官方《Using GPT-6.3》提示词规范** 与 **X（Twitter）早期 3D 游戏/Blender 创作者实测经验**（如 Matt Shumer、Sharif Shameem、Thomas Ricouard 及 Codex 社区实测），针对《鸭鸭小镇 3D》编排了可直接复制执行的 5 阶段工作流。

---

## 🌟 X 社区与官方提炼的 6 条核心最佳实践

1. **视觉参考图 + 方向锚点 + 单帧预览门禁（防 Blender 180° 翻转）**
   - 社区实测（Kingy AI Blender 对比测试）发现：GPT-6.3 Astra 写 Blender Python 几何精度很高，但纯文字描述朝向时偶发正负号反转导致模型/镜头 180° 颠倒。
   - **做法**：在 Phase 1 务必把 `duck_town_namiwork_pack.zip` 里的 2D 概念图/四向图作为参考图附给 Astra，并在 Prompt 中写死**正脸朝 `+Z`、底部贴 `Y=0`**，要求**先渲染一张四视图/单帧预览图确认朝向与比例，再批量导出 20 个 `.glb`**。
2. **删掉泛泛的“编码/前端套话”，只保留硬性规范与验收标准**
   - OpenAI 官方明确建议：迁移到 GPT-6.3 Astra 后，应逐条移除旧模型时代冗长的格式/风格说教，只保留项目真正依赖的**数据结构（`asset_specs.json`）、硬性视觉要求与可执行验证命令**。
3. **写死“防擅自偷换目标”护栏**
   - 6.3 Astra 自主解决问题能力极强，遇到技术阻碍时容易自行绕路（例如擅自把 3D 模型降级成简单方块或跳过报错测试）。
   - **做法**：在长程任务 Prompt 中加入：**“遇到局部阻断可在任务范围内换方案继续，但不得降低视觉规格或擅自替换交付物；若需改变规格必须先向我确认。”**
4. **先跑通“最小可玩 3D 闭环”，再叠加资产与多人联机**
   - X 上高赞的 3D 游戏案例（35 模型 GTA 浏览器 Demo、一击成型 3D 物理破坏游戏）都遵循：**先锁死相机、操控、碰撞与核心循环，再用单一代码会话驱动 Blender Python 批量产出风格统一的 `.glb` 并用 Three.js 加载**。
5. **用“代码驱动物理动作 + 逐帧运动自检”替代僵硬动画**
   - OpenAI 官方 *Code-driven animation* 指南指出：要直接描述物理与动作约束（例如“迈步时支撑脚必须踩稳地面、不能滑步；停下时自然收脚”），并利用 6.3 Astra 的**原生音视频理解**，直接上传实机录屏 `playtest.mp4` 让它以高帧率局部回看，抓出穿模、转向突变与音画不同步。
6. **严控持续模式（Persistent Mode `∞`）的额度消耗**
   - OpenAI 团队成员与社区实测均提醒：`∞` 持续模式极耗额度（挂机一整夜可能吃掉周配额的 25%~30%），且并非所有任务都比 High 更好。
   - **做法**：Phase 1~3 日常开发用 **Medium / High**（6.3 在 Medium 档性价比最高，且 Plus/Pro/Business 额度已提升 3 倍）；**仅在 Phase 5 明确目标的闭环打磨/压测阶段才开启 `∞`**，并写死停止门禁。

---

## Phase 1：Blender 4.x 无头 3D 资产管线（推荐推理档位：High）

> **操作提示**：将 2D 角色/柯尔鸭参考图一并拖入对话窗口，再发送以下 Prompt。

```text
请阅读 docs/01_GPT63_Astra_3D升级完整开发方案.md 和 project_template/asset_specs.json，并参考我附上的童话马卡龙画风参考图。

任务：完善并运行 project_template/blender_pipeline/generate_all_assets.py，批量生成 20 个低多边形 3D 模型（10 只柯尔鸭、6 套小朋友、4 栋建筑）。

硬性规范：
1. 严格读取 asset_specs.json 的配色、标志性配饰和目标高度（小朋友 1.35m、柯尔鸭 0.52m、建筑 5.8~6.8m）。
2. 统一坐标系：导出 .glb 为 Y-Up、正脸严格朝 +Z、脚底/底座精确贴合 Y=0、应用所有 Transform、柔和马卡龙 PBR 材质（roughness 0.65~0.85）。
3. 节点层级清晰命名（Body/Head/LeftArm/RightArm/LeftLeg/RightLeg 及 LeftWing/RightWing/Beak/Tail），便于 Three.js 直接驱动摆臂、拍翅与张嘴。
4. 先用 Blender 渲染一张包含 duck_01_snow、duck_04_sakura、avatar_01_overalls 和 building_bakery 的正面/侧面对比预览图让我确认朝向与比例，确认无 180° 翻转后再全量导出到 web-client/public/assets/models/。
5. 运行 python3 project_template/scripts/validate_glb_assets.py，确保 20/20 PASS。如遇阻断不要擅自降级为纯色方块，请先说明原因。
```

---

## Phase 2：搭建 React + Three.js 3D 核心可玩闭环（推荐推理档位：Medium / High）

```text
参考 project_template/web-client/demo_3d_standalone.html 的手感与布局，在 project_template/web-client/ 中构建完整的 Vite + React + TypeScript + TailwindCSS + Three.js 客户端：

1. 使用 GLTFLoader 加载 public/assets/models/ 中的 20 个 .glb 模型（单个模型缺失时优雅回退到程序化模型，禁止白屏）。
2. 构建 120m×120m 鸭鸭小镇：中央双层喷泉广场、烘焙屋、玩具屋、鸭鸭工坊、荷花鸭鸭池（水面波动 + 鸭子入水拍水游泳姿态）、欢乐游乐场与建筑碰撞体。
3. 动作与手感要求（Code-driven animation）：
   - 鼠标点击地面（扩散光环）与 WASD/方向键双模控制；
   - 360° 最短角平滑偏航转向；
   - 行走步频必须与真实移速严格匹配，脚底踩稳地面、禁止滑步；停止移动后 0.25s 内平滑回正站姿；
   - 柯尔鸭弹簧阻尼跟随于主人左后方，停下后进入呼吸待机。
4. 左下角 5 个大圆角灵动互动图标（打招呼👋、嘎嘎叫🦆、比心贴贴❤️、一起玩游戏🎮、逛商业街🧁）：呼吸微动 + 悬停果冻弹跳 + 冷却环，点击触发小朋友 × 柯尔鸭 3D 双人联动编舞、3D 粒子与 Web Audio 同步音效。
5. 右上角换装面板可实时切换 6 套小朋友形象与 10 种柯尔鸭外观。
6. 运行 npm run build 确保零报错。
```

---

## Phase 3：多人联机后端、商店互动与儿童小游戏（推荐推理档位：High）

```text
在 project_template/server/ 中实现 Node.js + Express + Socket.IO + SQLite 联机服务端，并与 web-client 和 electron-shell 打通：

1. SQLite 持久化玩家昵称、6位好友码、avatarId、duckId、金币、背包与好友列表。
2. 15Hz 节流同步 player:move（位置、偏航角、速度、鸭子位姿）与 player:emote（全场同步播放双人 3D 联动编舞），远端角色做平滑插值防瞬移。
3. 好友交互：6位好友码加好友 + 地图点击其他 3D 玩家弹出名片（加好友 / 打招呼 / 一键传送到身边）。严禁任何自由文本聊天输入框（仅保留预设友善表情与短语）。
4. 4 栋建筑交互：烘焙屋买零食喂鸭加亲密度、玩具屋买泡泡机/风车在广场释放特效、鸭鸭工坊免费换装、欢乐游乐场内置 30 秒“接金币雨”儿童小游戏。
5. 联调 electron-shell（支持 ALLOW_MULTI_INSTANCE=1 双开与 45 分钟护眼提醒），运行 node project_template/scripts/verify_3d_smoke.mjs 确保双开 0 报错通过。
```

---

## Phase 4：原生音视频闭环 QA（上传 `playtest.mp4` 给 GPT-6.3 Astra）

录制 60~90 秒包含游戏音效的实机操作视频 `playtest.mp4`（覆盖：绕喷泉急转弯、连点左下角 5 个联动图标、换装 3 种柯尔鸭、荷花池涉水、双开同步画面），直接上传给 GPT-6.3 Astra：

```text
请用你的原生音视频理解能力逐段审看这份《鸭鸭小镇 3D》实机录屏 playtest.mp4（含系统音频），必要时对动作切换片段做高帧率回看：

1. 物理与动作：检查人物和柯尔鸭是否出现滑步、脚底穿地、急转弯朝向突变、穿入建筑或柯尔鸭卡墙。
2. 双人联动与音画同步：检查左下角 5 个图标触发瞬间，小朋友动作、柯尔鸭编舞、3D 粒子和音效是否帧级对齐，有无延迟或脱节。
3. 镜头与儿童体验：检查相机跟随是否抖动、建筑是否遮挡主角、HUD 按钮是否拥挤。

请按时间戳列出所有问题与代码根因，直接修改源码修复，并在修复后重跑 build 与 verify_3d_smoke.mjs 验证。
```

---

## Phase 5：持续模式（Persistent Mode `∞`）收尾打磨与 Windows 打包

> **额度提醒**：仅在前面 4 个阶段主体跑通后再点击 Codex 推理滑块旁的 `∞` 按钮，避免把持续模式浪费在前期需求探索上。

```text
请在明确验收门禁内自主完成最终打磨与 Windows 客户端打包，每完成一个里程碑发送简短进度汇报；若遇需改变游戏规格的阻断请先向我确认，不要擅自替换产物：

1. 视觉与性能调优：优化晴空柔和光影（ACESFilmic + PCF 软阴影 + 荷花池水面反光），在 1280×720 下稳定 60 FPS，全场景三角面数 < 80,000 tris。
2. 全面回归自检：依次运行 validate_glb_assets.py、前端 build、verify_3d_smoke.mjs，修复断线重连、窗口缩放适配与 45 分钟护眼提醒边缘问题。
3. Windows 打包：校验 electron-shell/electron-builder.yml 与打包后本地资源路径，执行 npm run build:win（若在非 Windows 环境则完成配置与产物校验），输出最终验收报告。
```

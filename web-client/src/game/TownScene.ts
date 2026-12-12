import Phaser from 'phaser';
import {
  BUILDINGS_CONFIG,
  DEFAULT_SPAWN,
  getZoneName,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type BuildingConfig,
} from '../constants/catalog';
import {
  AVATAR_SKIN_V2_MAP,
  COZY_HOME_BUILDING,
  DUCK_SKIN_V2_MAP,
  findV2ActionMeta,
  isV2AvatarId,
  isV2DuckId,
} from '../constants/catalogV2';
import { useGameStore } from '../store/useGameStore';
import type { RemotePlayer, V2ActionKind } from '../types/game';
import { playSound } from '../utils/audio';
import { calcDir4, DIR_TO_FRAME, getDuckFollowTarget, normalizeDir4, type Dir4 } from './direction4';
import { gameEventBus } from './eventBus';
import { findSmoothPath, isWalkableWorld, snapToWalkableWorld, type GridPoint } from './pathfinding';
import { createV2SpriteCanvas } from './v2CanvasRenderer';

interface NameplateParts {
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
}

interface EmoteBubbleParts {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  timer?: Phaser.Time.TimerEvent;
}

interface CharacterVisual {
  container: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Image;
  nameplate: NameplateParts;
  bubble: EmoteBubbleParts;
  duckContainer: Phaser.GameObjects.Container;
  duckShadow: Phaser.GameObjects.Ellipse;
  duckSprite: Phaser.GameObjects.Image;
  duckBubble: EmoteBubbleParts;
  avatarId: string;
  duckId: string;
  baseAvatarScale: number;
  baseDuckScale: number;
  dir: Dir4;
  duckDir: Dir4;
  walkPhase: number;
  waddlePhase: number;
  trail: GridPoint[];
  emotePlaying: boolean;
  activeEmoteId: string | null;
  emoteDuckGoal: GridPoint | null;
  emoteTweens: Phaser.Tweens.Tween[];
  emoteTimers: Phaser.Time.TimerEvent[];
}

interface RemoteEntity {
  data: RemotePlayer;
  visual: CharacterVisual;
  targetX: number;
  targetY: number;
  hitZone: Phaser.GameObjects.Zone;
}

interface TreePlacement {
  x: number;
  y: number;
  key: 'prop_sakura_tree' | 'prop_green_tree';
  scale: number;
}

interface AmbientPetal {
  obj: Phaser.GameObjects.Ellipse;
  vx: number;
  vy: number;
  phase: number;
}

const TREE_PLACEMENTS: TreePlacement[] = [
  { x: 240, y: 260, key: 'prop_sakura_tree', scale: 0.56 },
  { x: 420, y: 240, key: 'prop_green_tree', scale: 0.52 },
  { x: 350, y: 540, key: 'prop_sakura_tree', scale: 0.55 },
  { x: 960, y: 210, key: 'prop_sakura_tree', scale: 0.5 },
  { x: 1440, y: 210, key: 'prop_sakura_tree', scale: 0.5 },
  { x: 2020, y: 270, key: 'prop_sakura_tree', scale: 0.58 },
  { x: 2160, y: 480, key: 'prop_green_tree', scale: 0.56 },
  { x: 2140, y: 780, key: 'prop_sakura_tree', scale: 0.54 },
  { x: 2180, y: 1260, key: 'prop_green_tree', scale: 0.56 },
  { x: 1980, y: 1440, key: 'prop_sakura_tree', scale: 0.56 },
  { x: 1460, y: 1420, key: 'prop_green_tree', scale: 0.54 },
  { x: 960, y: 1420, key: 'prop_sakura_tree', scale: 0.56 },
  { x: 520, y: 1460, key: 'prop_green_tree', scale: 0.54 },
  { x: 180, y: 1240, key: 'prop_sakura_tree', scale: 0.54 },
  { x: 190, y: 800, key: 'prop_green_tree', scale: 0.54 },
  { x: 860, y: 720, key: 'prop_sakura_tree', scale: 0.46 },
  { x: 1540, y: 720, key: 'prop_green_tree', scale: 0.46 },
];

export class TownScene extends Phaser.Scene {
  private local!: CharacterVisual;
  private localWaypoints: GridPoint[] = [];
  private pendingBuilding: BuildingConfig | null = null;
  private pendingEnterHome = false;
  private lastV2Action: { kind: V2ActionKind; id: string; at: number } | null = null;
  private pathGraphics?: Phaser.GameObjects.Graphics;
  private targetMarker?: Phaser.GameObjects.Container;
  private targetRing?: Phaser.GameObjects.Arc;
  private targetPin?: Phaser.GameObjects.Text;
  private pointerDownAt = 0;
  private isPointerSteering = false;

  private fountainWave?: Phaser.GameObjects.Ellipse;
  private pondRippleA?: Phaser.GameObjects.Ellipse;
  private pondRippleB?: Phaser.GameObjects.Ellipse;
  private pondDuck?: Phaser.GameObjects.Image;
  private lanternHalos: Phaser.GameObjects.Arc[] = [];
  private petals: AmbientPetal[] = [];

  private remoteEntities = new Map<string, RemoteEntity>();
  private unsubscribers: Array<() => void> = [];
  private inputLocked = false;
  private lastReportedPos = { x: DEFAULT_SPAWN.x, y: DEFAULT_SPAWN.y, zone: '' };
  private stepParticleCooldown = 0;

  private keys?: {
    w: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    s: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };

  constructor() {
    super({ key: 'TownScene' });
  }

  create(): void {
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.setBackgroundColor('#a8dc88');

    this.buildWorldGround();
    this.buildCozyTownDecor();
    this.buildZoneSignposts();
    this.buildFountain();
    this.buildPondDetails();
    this.buildBuildings();
    this.buildCozyHomeBuilding();
    this.buildTrees();
    this.buildAmbientPetals();

    this.pathGraphics = this.add.graphics().setDepth(-85);
    this.buildTargetMarker();

    const store = useGameStore.getState();
    const safeStart = snapToWalkableWorld(
      store.localPos.x || DEFAULT_SPAWN.x,
      store.localPos.y || DEFAULT_SPAWN.y
    );

    this.local = this.createCharacterVisual(
      safeStart.x,
      safeStart.y,
      store.user.nickname,
      store.user.avatar_id,
      store.user.duck_id,
      true
    );

    this.cameras.main.startFollow(this.local.container, true, 0.12, 0.12);
    this.applyResponsiveCameraZoom(this.scale.width, this.scale.height);
    this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
      this.applyResponsiveCameraZoom(gameSize.width, gameSize.height);
    });

    this.setupInputs();
    this.bindEventBus();

    const existingRemotes = Object.values(store.remotePlayers);
    for (const remote of existingRemotes) {
      this.upsertRemoteEntity(remote);
    }

    this.registerDebugHook();
    gameEventBus.emit('ui:sceneReady', { ready: true });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const unsub of this.unsubscribers) unsub();
      this.unsubscribers = [];
    });
  }

  private applyResponsiveCameraZoom(width: number, height: number): void {
    const zoom = width < 920 || height < 500 ? 0.82 : 1;
    this.cameras.main.setZoom(zoom);
  }

  private createPatternedShapeTexture(
    key: string,
    tileKey: string,
    width: number,
    height: number,
    drawClip: (ctx: CanvasRenderingContext2D) => void,
    drawStroke?: (ctx: CanvasRenderingContext2D) => void
  ): void {
    if (this.textures.exists(key)) return;
    const canvasTex = this.textures.createCanvas(key, width, height);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    const srcImg = this.textures.get(tileKey).getSourceImage() as HTMLImageElement | HTMLCanvasElement;

    ctx.save();
    drawClip(ctx);
    ctx.clip();
    const pattern = ctx.createPattern(srcImg, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.fillStyle = '#efe2c6';
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();

    if (drawStroke) {
      ctx.save();
      drawStroke(ctx);
      ctx.restore();
    }
    canvasTex.refresh();
  }

  private createRoundedPlaque(
    x: number,
    y: number,
    text: string,
    fillColor: number,
    strokeColor: number,
    depth: number,
    fontSize = '13px'
  ): { container: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text } {
    const label = this.add
      .text(0, 0, text, {
        fontFamily: '"PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
        fontSize,
        fontStyle: 'bold',
        color: '#5c3a21',
      })
      .setOrigin(0.5);

    const w = label.width + 24;
    const h = label.height + 12;

    const shadow = this.add.graphics();
    shadow.fillStyle(0x4a3418, 0.14);
    shadow.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, h / 2);

    const bg = this.add.graphics();
    bg.fillStyle(fillColor, 0.96);
    bg.lineStyle(2, strokeColor, 1);
    bg.fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);

    const container = this.add.container(x, y, [shadow, bg, label]).setDepth(depth);
    return { container, bg, label };
  }

  private buildWorldGround(): void {
    // 1. Seamless grass ground
    this.add.tileSprite(0, 0, WORLD_WIDTH, WORLD_HEIGHT, 'tile_grass').setOrigin(0, 0).setDepth(-200);

    // Soft sunlit meadow patches & wildflowers
    const flowerGfx = this.add.graphics().setDepth(-190);
    const flowerCoords = [
      [340, 380], [450, 680], [880, 620], [1520, 620], [2040, 600],
      [950, 1220], [1420, 1260], [1600, 1400], [640, 1400], [280, 660],
      [780, 880], [1620, 820], [1040, 1340], [1360, 1340],
    ];
    for (const [fx, fy] of flowerCoords) {
      flowerGfx.fillStyle(0x93ce72, 0.42);
      flowerGfx.fillEllipse(fx, fy, 120, 56);
      flowerGfx.fillStyle(0xfef08a, 0.92);
      flowerGfx.fillCircle(fx - 18, fy - 4, 4.2);
      flowerGfx.fillStyle(0xfbcfe8, 0.92);
      flowerGfx.fillCircle(fx + 16, fy + 6, 4.2);
      flowerGfx.fillStyle(0xffffff, 0.92);
      flowerGfx.fillCircle(fx + 2, fy - 11, 3.6);
      flowerGfx.fillStyle(0xbae6fd, 0.9);
      flowerGfx.fillCircle(fx - 8, fy + 10, 3.4);
    }

    // 2. Seamless unified road network (commercial street + central cross avenues)
    // Stroke the union silhouette first, then fill all cobbles together -> zero T-junction seam lines!
    if (!this.textures.exists('road_network_tex')) {
      const roadTex = this.textures.createCanvas('road_network_tex', 1520, 1140);
      if (roadTex) {
        const ctx = roadTex.getContext();
        const srcImg = this.textures.get('tile_cobble').getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        const ox = 440; // world x offset
        const oy = 310; // world y offset
        const rects: Array<[number, number, number, number, number]> = [
          [480 - ox, 350 - oy, 1440, 228, 52], // Commercial street horizontal avenue
          [1112 - ox, 468 - oy, 176, 904, 46], // Central vertical avenue
          [738 - ox, 991 - oy, 1164, 138, 44], // Pond <-> Plaza <-> Arcade avenue
        ];

        // Outer soft ground shadow
        ctx.save();
        ctx.fillStyle = 'rgba(72, 92, 48, 0.14)';
        for (const [rx, ry, rw, rh, rr] of rects) {
          ctx.beginPath();
          ctx.roundRect(rx, ry + 6, rw, rh, rr);
          ctx.fill();
        }
        ctx.restore();

        // Outer warm stone curb (expanded 7px around union)
        ctx.save();
        ctx.fillStyle = '#d4b889';
        for (const [rx, ry, rw, rh, rr] of rects) {
          ctx.beginPath();
          ctx.roundRect(rx - 7, ry - 7, rw + 14, rh + 14, rr + 6);
          ctx.fill();
        }
        ctx.restore();

        // Inner cream trim (expanded 3px)
        ctx.save();
        ctx.fillStyle = '#f9f1de';
        for (const [rx, ry, rw, rh, rr] of rects) {
          ctx.beginPath();
          ctx.roundRect(rx - 2, ry - 2, rw + 4, rh + 4, rr + 2);
          ctx.fill();
        }
        ctx.restore();

        // Seamless cobble fill across the union of all roads (no interior dividing strokes)
        ctx.save();
        ctx.beginPath();
        for (const [rx, ry, rw, rh, rr] of rects) {
          ctx.roundRect(rx, ry, rw, rh, rr);
        }
        ctx.clip();
        const pattern = ctx.createPattern(srcImg, 'repeat');
        ctx.fillStyle = pattern || '#efe2c6';
        ctx.fillRect(0, 0, 1520, 1140);
        ctx.restore();

        roadTex.refresh();
      }
    }
    this.add.image(440, 310, 'road_network_tex').setOrigin(0, 0).setDepth(-158);

    // 3. Central Fountain Plaza: center (1200, 820), radius 220
    this.createPatternedShapeTexture(
      'plaza_circle_tex',
      'tile_plaza',
      484,
      484,
      (ctx) => {
        ctx.beginPath();
        ctx.arc(242, 242, 224, 0, Math.PI * 2);
      },
      (ctx) => {
        ctx.strokeStyle = '#d6ba8c';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(242, 242, 224, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fff9ec';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(242, 242, 206, 0, Math.PI * 2);
        ctx.stroke();
      }
    );
    this.add.image(1200, 820, 'plaza_circle_tex').setDepth(-140);

    // 4. Arcade Zone Courtyard: x in [1560, 2080], y in [920, 1340]
    this.createPatternedShapeTexture(
      'arcade_court_tex',
      'tile_plaza',
      540,
      410,
      (ctx) => {
        ctx.beginPath();
        ctx.roundRect(12, 12, 516, 386, 58);
      },
      (ctx) => {
        ctx.strokeStyle = '#c4b5fd';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.roundRect(12, 12, 516, 386, 58);
        ctx.stroke();
        ctx.strokeStyle = '#f5f3ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(22, 22, 496, 366, 50);
        ctx.stroke();
      }
    );
    this.add.image(1820, 1130, 'arcade_court_tex').setDepth(-140);
  }

  private buildCozyTownDecor(): void {
    // Stepping stones leading from horizontal road to the lotus pond wooden pier
    const stoneGfx = this.add.graphics().setDepth(-148);
    const steppingStones = [
      [790, 1085, 22, 14],
      [756, 1104, 20, 13],
      [726, 1118, 22, 14],
      [1010, 680, 18, 12],
      [1390, 680, 18, 12],
    ];
    for (const [sx, sy, sw, sh] of steppingStones) {
      stoneGfx.fillStyle(0x4b5c34, 0.14);
      stoneGfx.fillEllipse(sx + 2, sy + 4, sw * 2, sh * 2);
      stoneGfx.fillStyle(0xf5ead2, 1);
      stoneGfx.lineStyle(2, 0xc9b086, 1);
      stoneGfx.fillEllipse(sx, sy, sw * 2, sh * 2);
      stoneGfx.strokeEllipse(sx, sy, sw * 2, sh * 2);
    }

    // Cozy wooden benches near the central fountain plaza
    const benches = [
      { x: 1030, y: 805 },
      { x: 1370, y: 805 },
    ];
    for (const b of benches) {
      const g = this.add.graphics().setDepth(b.y);
      g.fillStyle(0x4a3820, 0.16);
      g.fillEllipse(b.x, b.y + 14, 72, 18);
      // Legs
      g.fillStyle(0x6b4423, 1);
      g.fillRoundedRect(b.x - 24, b.y + 2, 7, 13, 2);
      g.fillRoundedRect(b.x + 17, b.y + 2, 7, 13, 2);
      // Seat & backrest
      g.fillStyle(0xd99b56, 1);
      g.lineStyle(2, 0x7c4d25, 1);
      g.fillRoundedRect(b.x - 30, b.y - 12, 60, 10, 4);
      g.strokeRoundedRect(b.x - 30, b.y - 12, 60, 10, 4);
      g.fillStyle(0xe8b26e, 1);
      g.fillRoundedRect(b.x - 32, b.y - 1, 64, 9, 4);
      g.strokeRoundedRect(b.x - 32, b.y - 1, 64, 9, 4);
    }

    // Small pastel flower planters beside central benches
    const planters = [
      { x: 982, y: 814 },
      { x: 1418, y: 814 },
    ];
    for (const pl of planters) {
      const pg = this.add.graphics().setDepth(pl.y);
      pg.fillStyle(0x4a3820, 0.14);
      pg.fillEllipse(pl.x, pl.y + 7, 36, 11);
      pg.fillStyle(0xc8874e, 1);
      pg.lineStyle(2, 0x8a5228, 1);
      pg.fillRoundedRect(pl.x - 14, pl.y - 5, 28, 12, 4);
      pg.strokeRoundedRect(pl.x - 14, pl.y - 5, 28, 12, 4);
      pg.fillStyle(0x69b85c, 1);
      pg.fillCircle(pl.x - 7, pl.y - 8, 8);
      pg.fillCircle(pl.x + 7, pl.y - 8, 8);
      pg.fillCircle(pl.x, pl.y - 12, 9);
      pg.fillStyle(0xfbcfe8, 1);
      pg.fillCircle(pl.x - 6, pl.y - 11, 3.2);
      pg.fillStyle(0xfef08a, 1);
      pg.fillCircle(pl.x + 6, pl.y - 10, 3.2);
      pg.fillStyle(0xffffff, 1);
      pg.fillCircle(pl.x, pl.y - 15, 3);
    }

    // Warm street lanterns along the commercial street & plaza (animated warm glow)
    const lanterns = [
      { x: 560, y: 550 },
      { x: 960, y: 550 },
      { x: 1440, y: 550 },
      { x: 1840, y: 550 },
      { x: 1040, y: 990 },
      { x: 1360, y: 990 },
    ];
    this.lanternHalos = [];
    for (const lp of lanterns) {
      const halo = this.add
        .circle(lp.x, lp.y - 56, 24, 0xfef08a, 0.26)
        .setDepth(lp.y - 1);
      this.lanternHalos.push(halo);

      const g = this.add.graphics().setDepth(lp.y);
      g.fillStyle(0x3a4a2a, 0.16);
      g.fillEllipse(lp.x, lp.y + 4, 24, 9);
      // Post
      g.fillStyle(0x6d5646, 1);
      g.fillRoundedRect(lp.x - 3, lp.y - 52, 6, 54, 3);
      g.fillRoundedRect(lp.x - 8, lp.y - 4, 16, 7, 3);
      // Lamp bulb
      g.fillStyle(0xfffbeb, 1);
      g.lineStyle(2, 0xd97706, 1);
      g.fillCircle(lp.x, lp.y - 56, 8);
      g.strokeCircle(lp.x, lp.y - 56, 8);
      // Cap
      g.fillStyle(0x6d5646, 1);
      g.fillRoundedRect(lp.x - 9, lp.y - 66, 18, 5, 2);
    }
  }

  private buildZoneSignposts(): void {
    const signs = [
      { x: 1200, y: 636, text: '⛲ 中心喷泉广场', fill: 0xfff8e1, stroke: 0xe5b96c },
      { x: 1200, y: 202, text: '🛍️ 童趣商业街', fill: 0xffedd5, stroke: 0xe8a060 },
      { x: 470, y: 938, text: '🪷 荷花鸭鸭池塘', fill: 0xe0f2fe, stroke: 0x7cc4fa },
      { x: 1820, y: 936, text: '🎮 欢乐游乐场', fill: 0xf3e8ff, stroke: 0xc084fc },
    ];
    for (const s of signs) {
      this.createRoundedPlaque(s.x, s.y, s.text, s.fill, s.stroke, -110, '13px');
    }
  }

  private buildFountain(): void {
    this.fountainWave = this.add
      .ellipse(1200, 818, 178, 92)
      .setStrokeStyle(3, 0xffffff, 0.72)
      .setDepth(-120);

    this.add
      .image(1200, 828, 'prop_fountain')
      .setOrigin(0.5, 0.82)
      .setScale(0.6)
      .setDepth(828);
  }

  private buildPondDetails(): void {
    // Organic grassy shoreline halo underneath prop_lotus_pond (no flat cyan double-oval!)
    const bankGfx = this.add.graphics().setDepth(-145);
    bankGfx.fillStyle(0x88c469, 0.55);
    bankGfx.fillEllipse(470, 1142, 540, 344);
    bankGfx.fillStyle(0x6ca956, 0.25);
    bankGfx.fillEllipse(470, 1145, 506, 314);

    // Main illustrated Lotus Duck Pond (seamless, crisp, storybook style)
    this.add
      .image(470, 1135, 'prop_lotus_pond')
      .setOrigin(0.5, 0.5)
      .setScale(1.56)
      .setDepth(-125);

    // Soft animated water shimmer rings inside the pond
    this.pondRippleA = this.add
      .ellipse(438, 1152, 86, 40)
      .setStrokeStyle(2, 0xffffff, 0.55)
      .setDepth(-120);
    this.pondRippleB = this.add
      .ellipse(518, 1122, 62, 28)
      .setStrokeStyle(2, 0xe0f2fe, 0.5)
      .setDepth(-120);

    // Handcrafted storybook wooden viewing pier bridging pond edge to stepping stones
    const dock = this.add.graphics().setDepth(-114);
    // Soft contact shadow
    dock.fillStyle(0x254d63, 0.2);
    dock.fillRoundedRect(652, 1110, 82, 46, 11);
    // Main warm wood deck
    dock.fillStyle(0xdfa86e, 1);
    dock.lineStyle(2.2, 0x8e5c31, 1);
    dock.fillRoundedRect(648, 1104, 80, 44, 10);
    dock.strokeRoundedRect(648, 1104, 80, 44, 10);
    // Subtle sunlit wood planks
    dock.fillStyle(0xf3cfa0, 0.48);
    dock.fillRoundedRect(652, 1107, 72, 6, 3);
    dock.lineStyle(1.5, 0xa26d3d, 0.72);
    for (let px = 663; px <= 715; px += 13) {
      dock.lineBetween(px, 1106, px, 1146);
    }
    // Top & bottom side rails
    dock.fillStyle(0xc98c50, 1);
    dock.lineStyle(1.6, 0x7d4c24, 1);
    dock.fillRoundedRect(646, 1101, 84, 5, 2.5);
    dock.strokeRoundedRect(646, 1101, 84, 5, 2.5);
    dock.fillRoundedRect(646, 1146, 84, 5, 2.5);
    dock.strokeRoundedRect(646, 1146, 84, 5, 2.5);
    // Rounded wooden mooring posts
    const posts = [
      [650, 1103],
      [688, 1103],
      [726, 1103],
      [650, 1148],
      [688, 1148],
      [726, 1148],
    ];
    for (const [px, py] of posts) {
      dock.fillStyle(0x9a6234, 1);
      dock.lineStyle(1.8, 0x6b3f1d, 1);
      dock.fillCircle(px, py, 5);
      dock.strokeCircle(px, py, 5);
      dock.fillStyle(0xf2cfa2, 0.9);
      dock.fillCircle(px - 1, py - 1, 2);
    }

    // Ambient swimming yellow butter duck in the lotus pond
    this.pondDuck = this.add
      .image(445, 1145, 'duck_02_butter')
      .setOrigin(0.5, 0.85)
      .setScale(0.24)
      .setDepth(1145);
  }

  private buildBuildings(): void {
    for (const b of BUILDINGS_CONFIG) {
      this.add
        .ellipse(b.x, b.y + 18, 258, 64, 0x3b4d2b, 0.18)
        .setDepth(b.y - 10);

      const img = this.add
        .image(b.x, b.y + 24, b.textureKey)
        .setOrigin(0.5, 0.88)
        .setScale(0.55)
        .setDepth(b.y)
        .setInteractive({ useHandCursor: true });

      const plaque = this.createRoundedPlaque(
        b.x,
        b.y + 42,
        `${b.name} · ${b.subtitle}`,
        0xfffcf2,
        0xdcb87e,
        b.y + 6,
        '12px'
      );

      img.on('pointerover', () => {
        if (this.inputLocked) return;
        this.tweens.add({ targets: img, scale: 0.58, duration: 120, ease: 'Sine.easeOut' });
        this.tweens.add({ targets: plaque.container, scale: 1.04, duration: 120, ease: 'Sine.easeOut' });
      });
      img.on('pointerout', () => {
        this.tweens.add({ targets: img, scale: 0.55, duration: 120, ease: 'Sine.easeOut' });
        this.tweens.add({ targets: plaque.container, scale: 1, duration: 120, ease: 'Sine.easeOut' });
      });
      img.on(
        'pointerdown',
        (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
          event.stopPropagation();
          if (this.inputLocked) return;
          playSound('click_pop');
          const doorX = b.x;
          const doorY = b.y + 72;
          const dist = Math.hypot(doorX - this.local.container.x, doorY - this.local.container.y);
          if (dist <= 260) {
            this.clearWalkTarget();
            gameEventBus.emit('ui:openModal', { modal: b.modal, shopTab: b.shopTab });
          } else {
            this.pendingBuilding = b;
            this.startWalkTo(doorX, doorY);
          }
        }
      );
    }
  }

  private buildCozyHomeBuilding(): void {
    const texKey = 'building_cozy_home';
    if (!this.textures.exists(texKey)) {
      const canvas = document.createElement('canvas');
      canvas.width = 260;
      canvas.height = 220;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Chimney
        ctx.fillStyle = '#d97757';
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(172, 24, 28, 52, 6);
        ctx.fill();
        ctx.stroke();

        // Cozy smoke puffs
        ctx.fillStyle = 'rgba(255,255,255,0.78)';
        ctx.beginPath();
        ctx.arc(192, 16, 8, 0, Math.PI * 2);
        ctx.arc(204, 10, 6, 0, Math.PI * 2);
        ctx.fill();

        // Walls
        ctx.fillStyle = '#fff7e6';
        ctx.strokeStyle = '#c9975b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.roundRect(38, 86, 184, 114, 16);
        ctx.fill();
        ctx.stroke();

        // Warm roof
        ctx.fillStyle = '#f97316';
        ctx.strokeStyle = '#9a3412';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(18, 100);
        ctx.lineTo(130, 22);
        ctx.lineTo(242, 100);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Roof scalloped trim
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(34, 94, 192, 9);

        // Arched wooden door
        ctx.fillStyle = '#b45309';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(104, 134, 52, 66, [26, 26, 4, 4]);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(144, 168, 4, 0, Math.PI * 2);
        ctx.fill();

        // Glowing windows
        [
          [56, 124],
          [172, 124],
        ].forEach(([wx, wy]) => {
          ctx.fillStyle = '#fef08a';
          ctx.strokeStyle = '#92400e';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(wx, wy, 34, 34, 8);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(wx + 17, wy);
          ctx.lineTo(wx + 17, wy + 34);
          ctx.moveTo(wx, wy + 17);
          ctx.lineTo(wx + 34, wy + 17);
          ctx.stroke();
        });

        // Duck wreath above door
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(130, 114, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Flower box base
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.roundRect(36, 192, 62, 14, 6);
        ctx.roundRect(162, 192, 62, 14, 6);
        ctx.fill();
        ['#fb7185', '#fde047', '#f472b6'].forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(48 + i * 18, 194, 5, 0, Math.PI * 2);
          ctx.arc(174 + i * 18, 194, 5, 0, Math.PI * 2);
          ctx.fill();
        });
      }
      this.textures.addCanvas(texKey, canvas);
    }

    const bx = COZY_HOME_BUILDING.x;
    const by = COZY_HOME_BUILDING.y;

    this.add.ellipse(bx, by + 18, 224, 54, 0x3b4d2b, 0.18).setDepth(by - 10);

    const img = this.add
      .image(bx, by + 24, texKey)
      .setOrigin(0.5, 0.88)
      .setScale(0.76)
      .setDepth(by)
      .setInteractive({ useHandCursor: true });

    const plaque = this.createRoundedPlaque(
      bx,
      by + 42,
      `🏡 ${COZY_HOME_BUILDING.name} · ${COZY_HOME_BUILDING.subtitle}`,
      0xfffbeb,
      0xf59e0b,
      by + 6,
      '12px'
    );

    img.on('pointerover', () => {
      if (this.inputLocked) return;
      this.tweens.add({ targets: img, scale: 0.8, duration: 120, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: plaque.container, scale: 1.04, duration: 120, ease: 'Sine.easeOut' });
    });
    img.on('pointerout', () => {
      this.tweens.add({ targets: img, scale: 0.76, duration: 120, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: plaque.container, scale: 1, duration: 120, ease: 'Sine.easeOut' });
    });
    img.on(
      'pointerdown',
      (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        if (this.inputLocked) return;
        playSound('click_pop');
        const doorX = bx;
        const doorY = by + 68;
        const dist = Math.hypot(doorX - this.local.container.x, doorY - this.local.container.y);
        if (dist <= 260) {
          this.clearWalkTarget();
          gameEventBus.emit('ui:enterHome', { fromBuilding: true });
        } else {
          this.pendingBuilding = null;
          this.pendingEnterHome = true;
          this.startWalkTo(doorX, doorY);
        }
      }
    );
  }

  private buildTrees(): void {
    for (const tr of TREE_PLACEMENTS) {
      this.add
        .ellipse(tr.x, tr.y + 8, 92 * tr.scale * 1.4, 28 * tr.scale * 1.4, 0x385028, 0.16)
        .setDepth(tr.y - 5);
      this.add
        .image(tr.x, tr.y + 10, tr.key)
        .setOrigin(0.5, 0.88)
        .setScale(tr.scale)
        .setDepth(tr.y);
    }
  }

  private buildAmbientPetals(): void {
    const colors = [0xfbcfe8, 0xfdf2f8, 0xfef08a, 0xffffff];
    for (let i = 0; i < 22; i += 1) {
      const px = Math.random() * WORLD_WIDTH;
      const py = Math.random() * WORLD_HEIGHT;
      const petal = this.add
        .ellipse(px, py, 7 + Math.random() * 4, 4 + Math.random() * 3, colors[i % colors.length], 0.72)
        .setDepth(1650);
      this.petals.push({
        obj: petal,
        vx: 10 + Math.random() * 14,
        vy: 14 + Math.random() * 16,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildTargetMarker(): void {
    this.targetRing = this.add
      .circle(0, 0, 15, 0xfbbf24, 0.22)
      .setStrokeStyle(3, 0xf59e0b, 0.95);
    const innerDot = this.add.circle(0, 0, 5, 0xffffff, 0.95).setStrokeStyle(2, 0xf59e0b, 1);
    this.targetPin = this.add
      .text(0, -24, '🐾', { fontSize: '16px' })
      .setOrigin(0.5);

    this.targetMarker = this.add
      .container(0, 0, [this.targetRing, innerDot, this.targetPin])
      .setDepth(-80)
      .setVisible(false);
  }

  private clearWalkTarget(): void {
    this.localWaypoints = [];
    this.pendingBuilding = null;
    this.pendingEnterHome = false;
    this.pathGraphics?.clear();
    this.targetMarker?.setVisible(false);
    gameEventBus.emit('ui:walkTargetChanged', { target: null });
  }

  public startWalkTo(worldX: number, worldY: number): GridPoint {
    this.cancelEmote(this.local);
    const startX = this.local.container.x;
    const startY = this.local.container.y;
    const path = findSmoothPath(startX, startY, worldX, worldY);
    this.localWaypoints = path;

    const finalDest = path[path.length - 1] ?? snapToWalkableWorld(worldX, worldY);
    if (this.targetMarker) {
      this.targetMarker.setPosition(finalDest.x, finalDest.y).setVisible(true);
      this.targetMarker.setDepth(finalDest.y - 25);
    }

    // Immediate brief click ripple feedback
    const ripple = this.add
      .circle(finalDest.x, finalDest.y, 10, 0xfbbf24, 0.35)
      .setStrokeStyle(2.5, 0xf59e0b, 0.95)
      .setDepth(finalDest.y - 24);
    this.tweens.add({
      targets: ripple,
      radius: 28,
      alpha: 0,
      duration: 380,
      ease: 'Cubic.easeOut',
      onComplete: () => ripple.destroy(),
    });

    this.drawPathTrail();
    gameEventBus.emit('ui:walkTargetChanged', { target: { x: Math.round(finalDest.x), y: Math.round(finalDest.y) } });
    return finalDest;
  }

  private drawPathTrail(): void {
    if (!this.pathGraphics) return;
    this.pathGraphics.clear();
    if (this.localWaypoints.length === 0) return;

    const points: GridPoint[] = [
      { x: this.local.container.x, y: this.local.container.y },
      ...this.localWaypoints,
    ];

    this.pathGraphics.fillStyle(0xfffbeb, 0.9);
    this.pathGraphics.lineStyle(1.5, 0xf59e0b, 0.85);

    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const segDist = Math.hypot(b.x - a.x, b.y - a.y);
      const count = Math.max(1, Math.floor(segDist / 26));
      for (let s = 1; s <= count; s += 1) {
        const t = s / (count + 1);
        const dx = a.x + (b.x - a.x) * t;
        const dy = a.y + (b.y - a.y) * t;
        this.pathGraphics.fillCircle(dx, dy, 4);
        this.pathGraphics.strokeCircle(dx, dy, 4);
      }
    }
  }

  private createNameplate(nickname: string, isLocal: boolean): NameplateParts {
    const label = this.add
      .text(0, -104, nickname, {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: isLocal ? '#78350f' : '#1e3a5f',
      })
      .setOrigin(0.5);

    const bg = this.add.graphics();
    this.redrawNameplate(bg, label, isLocal);
    return { bg, label };
  }

  private redrawNameplate(
    bg: Phaser.GameObjects.Graphics,
    label: Phaser.GameObjects.Text,
    isLocal: boolean
  ): void {
    const w = Math.max(54, label.width + 20);
    const h = 24;
    bg.clear();
    bg.fillStyle(isLocal ? 0xfffbeb : 0xf0f9ff, 0.95);
    bg.lineStyle(2, isLocal ? 0xf59e0b : 0x60a5fa, 1);
    bg.fillRoundedRect(-w / 2, -104 - h / 2, w, h, 12);
    bg.strokeRoundedRect(-w / 2, -104 - h / 2, w, h, 12);
  }

  private createEmoteBubble(offsetY = -138): EmoteBubbleParts {
    const bg = this.add.graphics();
    const label = this.add
      .text(0, 0, '', {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#78350f',
      })
      .setOrigin(0.5);
    const container = this.add.container(0, offsetY, [bg, label]).setVisible(false);
    return { container, bg, label };
  }

  private showBubbleParts(bubble: EmoteBubbleParts, text: string, durationMs = 3400, borderColor = 0xf59e0b): void {
    bubble.label.setText(text);
    const w = Math.max(66, bubble.label.width + 24);
    const h = 30;
    bubble.bg.clear();
    bubble.bg.fillStyle(0xffffff, 0.98);
    bubble.bg.lineStyle(2, borderColor, 1);
    bubble.bg.fillRoundedRect(-w / 2, -h / 2, w, h, 14);
    bubble.bg.strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    bubble.container.setVisible(true);
    bubble.container.setScale(0.75);
    this.tweens.add({
      targets: bubble.container,
      scale: 1,
      duration: 180,
      ease: 'Back.easeOut',
    });

    if (bubble.timer) {
      bubble.timer.remove(false);
    }
    bubble.timer = this.time.delayedCall(durationMs, () => {
      bubble.container.setVisible(false);
    });
  }

  private showEmoteOnVisual(visual: CharacterVisual, text: string): void {
    this.showBubbleParts(visual.bubble, text, 3400, 0xf59e0b);
  }

  private ensureV2Texture(
    part: 'avatar' | 'duck',
    skinId: string,
    expr = 'happy',
    act = 'idle'
  ): string | null {
    const skin = part === 'avatar' ? AVATAR_SKIN_V2_MAP[skinId] : DUCK_SKIN_V2_MAP[skinId];
    if (!skin) return null;
    const isDefault = expr === 'happy' && act === 'idle';
    const texKey = isDefault ? skinId : `${skinId}__${expr}__${act}`;
    if (!this.textures.exists(texKey)) {
      const canvas = createV2SpriteCanvas(part, skin, expr, act);
      this.textures.addCanvas(texKey, canvas);
    }
    return texKey;
  }

  private applyDirectionalTexture(visual: CharacterVisual, part: 'avatar' | 'duck'): void {
    if (part === 'avatar') {
      if (isV2AvatarId(visual.avatarId)) {
        const texKey = this.ensureV2Texture('avatar', visual.avatarId) ?? 'avatar_01_overalls';
        visual.baseAvatarScale = 0.56;
        visual.sprite.setTexture(texKey);
        visual.sprite.setOrigin(0.5, 0.88);
        visual.sprite.setFlipX(visual.dir === 'left');
        if (!visual.emotePlaying) {
          visual.sprite.setScale(visual.baseAvatarScale);
        }
        return;
      }
      const sheetKey = `${visual.avatarId}_4dir`;
      if (this.textures.exists(sheetKey)) {
        visual.baseAvatarScale = 0.43;
        visual.sprite.setTexture(sheetKey, DIR_TO_FRAME[visual.dir]);
        visual.sprite.setOrigin(0.5, 0.95);
        visual.sprite.setFlipX(false);
      } else {
        const safeAvatar = this.textures.exists(visual.avatarId) ? visual.avatarId : 'avatar_01_overalls';
        visual.baseAvatarScale = 0.29;
        visual.sprite.setTexture(safeAvatar);
        visual.sprite.setOrigin(0.5, 0.94);
        visual.sprite.setFlipX(visual.dir === 'left');
      }
      if (!visual.emotePlaying) {
        visual.sprite.setScale(visual.baseAvatarScale);
      }
      return;
    }

    if (isV2DuckId(visual.duckId)) {
      const texKey = this.ensureV2Texture('duck', visual.duckId) ?? 'duck_01_snow';
      visual.baseDuckScale = 0.46;
      visual.duckSprite.setTexture(texKey);
      visual.duckSprite.setOrigin(0.5, 0.84);
      visual.duckSprite.setFlipX(visual.duckDir === 'left');
      if (!visual.emotePlaying) {
        visual.duckSprite.setScale(visual.baseDuckScale);
      }
      return;
    }

    const duckSheetKey = `${visual.duckId}_4dir`;
    if (this.textures.exists(duckSheetKey)) {
      visual.baseDuckScale = 0.36;
      visual.duckSprite.setTexture(duckSheetKey, DIR_TO_FRAME[visual.duckDir]);
      visual.duckSprite.setOrigin(0.5, 0.95);
      visual.duckSprite.setFlipX(false);
    } else {
      const safeDuck = this.textures.exists(visual.duckId) ? visual.duckId : 'duck_01_snow';
      visual.baseDuckScale = 0.24;
      visual.duckSprite.setTexture(safeDuck);
      visual.duckSprite.setOrigin(0.5, 0.92);
      visual.duckSprite.setFlipX(visual.duckDir === 'left');
    }
    if (!visual.emotePlaying) {
      visual.duckSprite.setScale(visual.baseDuckScale);
    }
  }

  private spawnEmoteSymbols(x: number, y: number, symbols: string[], count = 6): void {
    for (let idx = 0; idx < count; idx += 1) {
      const delay = idx * 85;
      const offsetX = (Math.random() - 0.5) * 62;
      const offsetY = -28 - Math.random() * 20;
      const sym = this.add
        .text(x + offsetX * 0.4, y + offsetY, symbols[idx % symbols.length], {
          fontSize: '17px',
        })
        .setOrigin(0.5)
        .setAlpha(0)
        .setScale(0.55)
        .setDepth(y + 240);

      this.tweens.add({
        targets: sym,
        x: x + offsetX,
        y: y + offsetY - 42 - Math.random() * 22,
        alpha: { from: 0.95, to: 0 },
        scale: { from: 0.75, to: 1.32 },
        delay,
        duration: 760 + Math.random() * 240,
        ease: 'Cubic.easeOut',
        onComplete: () => sym.destroy(),
      });
    }
  }

  private trackEmoteTween(visual: CharacterVisual, config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const tw = this.tweens.add(config);
    visual.emoteTweens.push(tw);
    return tw;
  }

  private trackEmoteTimer(visual: CharacterVisual, delay: number, cb: () => void): Phaser.Time.TimerEvent {
    const ev = this.time.delayedCall(delay, cb);
    visual.emoteTimers.push(ev);
    return ev;
  }

  private cancelEmote(visual: CharacterVisual): void {
    for (const tw of visual.emoteTweens) {
      tw.stop();
    }
    visual.emoteTweens = [];
    for (const ev of visual.emoteTimers) {
      ev.remove(false);
    }
    visual.emoteTimers = [];
    visual.emotePlaying = false;
    visual.activeEmoteId = null;
    visual.emoteDuckGoal = null;
    visual.sprite.setPosition(0, 4).setRotation(0).setScale(visual.baseAvatarScale);
    visual.duckSprite.setPosition(0, 4).setRotation(0).setScale(visual.baseDuckScale);
    this.applyDirectionalTexture(visual, 'avatar');
    this.applyDirectionalTexture(visual, 'duck');
  }

  private playReplyWave(visual: CharacterVisual, towardX: number, towardY: number): void {
    if (visual.emotePlaying) return;
    visual.dir = calcDir4(towardX - visual.container.x, towardY - visual.container.y, 'down', 1);
    this.applyDirectionalTexture(visual, 'avatar');
    visual.emotePlaying = true;
    visual.activeEmoteId = 'wave_reply';
    this.trackEmoteTween(visual, {
      targets: visual.sprite,
      y: -8,
      rotation: { from: -0.14, to: 0.14 },
      duration: 180,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
    });
    this.trackEmoteTween(visual, {
      targets: visual.duckSprite,
      y: -6,
      rotation: { from: 0.12, to: -0.12 },
      duration: 180,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeInOut',
    });
    this.trackEmoteTimer(visual, 820, () => {
      this.cancelEmote(visual);
    });
  }

  private playDualEmote(visual: CharacterVisual, emoteId: string, text: string, isLocal: boolean): void {
    this.cancelEmote(visual);
    visual.emotePlaying = true;
    visual.activeEmoteId = emoteId;
    this.showEmoteOnVisual(visual, text);

    const px = visual.container.x;
    const py = visual.container.y;
    const dx = visual.duckContainer.x;
    const dy = visual.duckContainer.y;
    const avS = visual.baseAvatarScale;
    const dkS = visual.baseDuckScale;

    if (emoteId === 'wave') {
      let nearestX = px;
      let nearestY = py + 60;
      let nearestDist = 180;
      const nearbyRemotes: RemoteEntity[] = [];

      if (isLocal) {
        for (const remote of this.remoteEntities.values()) {
          const d = Math.hypot(remote.visual.container.x - px, remote.visual.container.y - py);
          if (d <= 180) {
            nearbyRemotes.push(remote);
            if (d < nearestDist) {
              nearestDist = d;
              nearestX = remote.visual.container.x;
              nearestY = remote.visual.container.y;
            }
          }
        }
      } else {
        const dLocal = Math.hypot(this.local.container.x - px, this.local.container.y - py);
        if (dLocal <= 180) {
          nearestX = this.local.container.x;
          nearestY = this.local.container.y;
          nearestDist = dLocal;
        }
      }

      visual.dir = nearestDist < 180 ? calcDir4(nearestX - px, nearestY - py, 'down', 1) : 'down';
      visual.duckDir = visual.dir;
      this.applyDirectionalTexture(visual, 'avatar');
      this.applyDirectionalTexture(visual, 'duck');

      const sideSign = dx >= px ? 1 : -1;
      visual.emoteDuckGoal = { x: px + sideSign * 28, y: py + 6 };

      this.trackEmoteTween(visual, {
        targets: visual.sprite,
        y: -8,
        duration: 185,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeOut',
      });
      this.trackEmoteTween(visual, {
        targets: visual.sprite,
        rotation: { from: -0.175, to: 0.175 },
        duration: 210,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeInOut',
      });
      this.trackEmoteTween(visual, {
        targets: visual.duckSprite,
        y: -7,
        duration: 185,
        delay: 60,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeOut',
      });
      this.trackEmoteTween(visual, {
        targets: visual.duckSprite,
        rotation: { from: -0.16, to: 0.16 },
        duration: 195,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeInOut',
      });
      this.spawnEmoteSymbols(px, py - 22, ['👋', '✨', '🌟'], 5);

      if (isLocal && nearbyRemotes.length > 0) {
        for (const remote of nearbyRemotes) {
          this.trackEmoteTimer(visual, 350, () => {
            if (Math.hypot(remote.targetX - remote.visual.container.x, remote.targetY - remote.visual.container.y) < 10) {
              this.playReplyWave(remote.visual, px, py);
            }
          });
        }
      }

      this.trackEmoteTimer(visual, 1450, () => this.cancelEmote(visual));
      return;
    }

    if (emoteId === 'quack') {
      visual.dir = calcDir4(dx - px, dy - py, 'down', 1);
      this.applyDirectionalTexture(visual, 'avatar');
      this.showBubbleParts(visual.duckBubble, '嘎嘎~', 1500, 0x38bdf8);

      this.trackEmoteTween(visual, {
        targets: visual.sprite,
        scaleX: avS * 1.07,
        scaleY: avS * 0.9,
        rotation: { from: -0.09, to: 0.09 },
        duration: 240,
        yoyo: true,
        repeat: 2,
        ease: 'Sine.easeInOut',
      });

      const spinDirs: Dir4[] = ['down', 'right', 'up', 'left', 'down'];
      const orbitOffsets: GridPoint[] = [
        { x: px + 36, y: py + 12 },
        { x: px + 18, y: py - 24 },
        { x: px - 28, y: py - 14 },
        { x: px - 36, y: py + 14 },
        { x: px + (dx >= px ? 32 : -32), y: py + 10 },
      ];
      spinDirs.forEach((d4, idx) => {
        this.trackEmoteTimer(visual, idx * 260, () => {
          visual.duckDir = d4;
          visual.emoteDuckGoal = orbitOffsets[idx];
          this.applyDirectionalTexture(visual, 'duck');
        });
      });

      this.trackEmoteTween(visual, {
        targets: visual.duckSprite,
        y: -10,
        rotation: { from: -0.18, to: 0.18 },
        duration: 210,
        yoyo: true,
        repeat: 2,
        ease: 'Quad.easeOut',
      });
      this.spawnEmoteSymbols((px + dx) / 2, Math.min(py, dy) - 18, ['🎵', '🎶', '⭐', '✨'], 6);
      this.trackEmoteTimer(visual, 1550, () => this.cancelEmote(visual));
      return;
    }

    if (emoteId === 'love') {
      visual.dir = calcDir4(dx - px, dy - py, 'down', 1);
      visual.duckDir = calcDir4(px - dx, py - dy, 'down', 1);
      this.applyDirectionalTexture(visual, 'avatar');
      this.applyDirectionalTexture(visual, 'duck');

      const towardSign = dx >= px ? 1 : -1;
      visual.emoteDuckGoal = { x: px + towardSign * 16, y: py + 4 };

      this.trackEmoteTween(visual, {
        targets: visual.sprite,
        x: towardSign * 10,
        scaleX: avS * 1.08,
        scaleY: avS * 1.08,
        duration: 360,
        yoyo: true,
        repeat: 1,
        ease: 'Sine.easeInOut',
      });
      this.trackEmoteTween(visual, {
        targets: visual.duckSprite,
        y: -8,
        rotation: { from: -0.15, to: 0.15 },
        duration: 165,
        yoyo: true,
        repeat: 3,
        ease: 'Sine.easeInOut',
      });
      this.spawnEmoteSymbols(px + towardSign * 8, py - 34, ['❤️', '💖', '💗', '💕'], 6);
      this.trackEmoteTimer(visual, 1550, () => this.cancelEmote(visual));
      return;
    }

    if (emoteId === 'game') {
      visual.dir = 'down';
      visual.duckDir = 'down';
      this.applyDirectionalTexture(visual, 'avatar');
      this.applyDirectionalTexture(visual, 'duck');

      this.trackEmoteTween(visual, {
        targets: visual.sprite,
        scaleX: avS * 1.12,
        scaleY: avS * 0.88,
        y: 7,
        duration: 160,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!visual.emotePlaying) return;
          this.trackEmoteTween(visual, {
            targets: visual.sprite,
            scaleX: avS * 0.94,
            scaleY: avS * 1.08,
            y: -14,
            duration: 240,
            yoyo: true,
            repeat: 1,
            ease: 'Cubic.easeOut',
          });
        },
      });
      this.trackEmoteTween(visual, {
        targets: visual.duckSprite,
        scaleX: dkS * 1.15,
        scaleY: dkS * 0.85,
        y: 7,
        duration: 160,
        ease: 'Quad.easeOut',
        onComplete: () => {
          if (!visual.emotePlaying) return;
          this.trackEmoteTween(visual, {
            targets: visual.duckSprite,
            scaleX: dkS * 0.95,
            scaleY: dkS * 1.1,
            y: -14,
            rotation: { from: -0.21, to: 0.21 },
            duration: 240,
            yoyo: true,
            repeat: 1,
            ease: 'Cubic.easeOut',
          });
        },
      });
      this.trackEmoteTimer(visual, 420, () => {
        this.spawnEmoteSymbols(px, py - 10, ['🎮', '⭐', '🌟', '✨'], 6);
      });
      this.trackEmoteTimer(visual, 1450, () => this.cancelEmote(visual));
      return;
    }

    if (emoteId === 'shop') {
      const lookSeq: Dir4[] = ['left', 'right', 'left', 'right', 'down'];
      lookSeq.forEach((d4, idx) => {
        this.trackEmoteTimer(visual, idx * 260, () => {
          visual.dir = d4;
          this.applyDirectionalTexture(visual, 'avatar');
        });
      });

      const duckSpin: Dir4[] = ['down', 'right', 'up', 'left', 'down', 'right', 'down'];
      duckSpin.forEach((d4, idx) => {
        this.trackEmoteTimer(visual, idx * 190, () => {
          visual.duckDir = d4;
          this.applyDirectionalTexture(visual, 'duck');
        });
      });

      this.trackEmoteTween(visual, {
        targets: visual.sprite,
        y: -3,
        duration: 165,
        yoyo: true,
        repeat: 3,
        ease: 'Sine.easeInOut',
      });
      this.trackEmoteTween(visual, {
        targets: visual.duckSprite,
        y: -6,
        duration: 150,
        yoyo: true,
        repeat: 4,
        ease: 'Sine.easeOut',
      });
      this.spawnEmoteSymbols((px + dx) / 2, py - 24, ['🧁', '🥐', '✨', '🌟'], 6);
      this.trackEmoteTimer(visual, 1550, () => this.cancelEmote(visual));
      return;
    }

    this.trackEmoteTween(visual, {
      targets: visual.sprite,
      y: -10,
      duration: 210,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeOut',
    });
    this.trackEmoteTween(visual, {
      targets: visual.duckSprite,
      y: -10,
      rotation: { from: -0.14, to: 0.14 },
      duration: 210,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.easeOut',
    });
    this.spawnEmoteSymbols(px, py - 20, ['😊', '✨', '💛'], 5);
    this.trackEmoteTimer(visual, 1250, () => this.cancelEmote(visual));
  }

  private playV2Action(
    visual: CharacterVisual,
    kind: V2ActionKind,
    id: string,
    isLocal: boolean
  ): void {
    const meta = findV2ActionMeta(kind, id);
    if (!meta) return;

    this.cancelEmote(visual);
    visual.emotePlaying = true;
    visual.activeEmoteId = `${kind}:${id}`;
    if (isLocal) {
      this.lastV2Action = { kind, id, at: Date.now() };
    }

    const px = visual.container.x;
    const py = visual.container.y;
    const dx = visual.duckContainer.x;
    const dy = visual.duckContainer.y;
    const avS = visual.baseAvatarScale;
    const dkS = visual.baseDuckScale;

    const applyV2ExprAct = (part: 'avatar' | 'duck', expr: string, act: string) => {
      const skinId = part === 'avatar' ? visual.avatarId : visual.duckId;
      const texKey = this.ensureV2Texture(part, skinId, expr, act);
      if (!texKey) return;
      if (part === 'avatar') {
        visual.sprite.setTexture(texKey);
      } else {
        visual.duckSprite.setTexture(texKey);
      }
    };

    if (kind === 'combos') {
      if (id === 'combo_dance') {
        applyV2ExprAct('avatar', 'starry', 'dance');
        applyV2ExprAct('duck', 'happy', 'dance');
        this.showBubbleParts(visual.bubble, '🎶 一起摇摆吧！', 2400, 0xf59e0b);
        this.showBubbleParts(visual.duckBubble, '🎵 嘎嘎摇摆舞！', 2400, 0xf59e0b);
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          y: -10,
          rotation: { from: -0.14, to: 0.14 },
          duration: 180,
          yoyo: true,
          repeat: 3,
          ease: 'Sine.easeInOut',
        });
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          y: -12,
          rotation: { from: 0.2, to: -0.2 },
          duration: 180,
          yoyo: true,
          repeat: 3,
          ease: 'Sine.easeInOut',
        });
        this.spawnEmoteSymbols(px, py - 24, ['🎵', '🎶', '✨'], 7);
        this.spawnEmoteSymbols(dx, dy - 16, ['🎵', '⭐'], 6);
      } else if (id === 'combo_pet') {
        applyV2ExprAct('avatar', 'love', 'pet');
        applyV2ExprAct('duck', 'love', 'nuzzle');
        this.showBubbleParts(visual.bubble, '💖 好乖的小鸭鸭~', 2400, 0xf43f5e);
        this.showBubbleParts(visual.duckBubble, '💕 贴贴主人最喜欢你！', 2400, 0xf43f5e);
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          rotation: 0.14,
          y: -4,
          duration: 240,
          yoyo: true,
          repeat: 2,
        });
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          scaleX: dkS * 1.12,
          scaleY: dkS * 0.92,
          y: -6,
          duration: 210,
          yoyo: true,
          repeat: 3,
        });
        this.spawnEmoteSymbols(dx, dy - 18, ['💖', '❤️', '💕', '✨'], 9);
      } else if (id === 'combo_nap') {
        applyV2ExprAct('avatar', 'sleepy', 'sleep');
        applyV2ExprAct('duck', 'sleepy', 'nap');
        this.showBubbleParts(visual.bubble, '🌙 晚安小鸭鸭...', 2600, 0x6366f1);
        this.showBubbleParts(visual.duckBubble, '💤 Zzz...', 2600, 0x6366f1);
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          y: 8,
          rotation: 0.18,
          duration: 420,
          yoyo: true,
          repeat: 1,
        });
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          scaleY: dkS * 0.8,
          y: 8,
          duration: 420,
          yoyo: true,
          repeat: 1,
        });
        this.spawnEmoteSymbols(px, py - 24, ['💤', '🌙'], 5);
        this.spawnEmoteSymbols(dx, dy - 14, ['💤'], 4);
      } else {
        applyV2ExprAct('avatar', 'happy', 'jump');
        applyV2ExprAct('duck', 'quack', 'hop');
        this.showBubbleParts(visual.bubble, '🎉 耶！太棒啦！', 2400, 0xf59e0b);
        this.showBubbleParts(visual.duckBubble, '✨ 嘎嘎冲呀！', 2400, 0xf59e0b);
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          y: -26,
          scaleY: avS * 1.08,
          duration: 200,
          yoyo: true,
          repeat: 2,
          ease: 'Quad.easeOut',
        });
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          y: -22,
          scaleY: dkS * 1.12,
          duration: 190,
          yoyo: true,
          repeat: 2,
          ease: 'Quad.easeOut',
        });
        this.spawnEmoteSymbols(px, py - 24, ['🎉', '✨', '⭐'], 9);
      }
      this.trackEmoteTimer(visual, 1550, () => this.cancelEmote(visual));
      return;
    }

    if (kind === 'humanExpr') {
      applyV2ExprAct('avatar', id, 'idle');
      this.showBubbleParts(visual.bubble, `${meta.icon} ${meta.label}！`, 2200, 0xf59e0b);
      this.trackEmoteTween(visual, {
        targets: visual.sprite,
        scaleX: avS * 1.07,
        scaleY: avS * 1.07,
        y: -6,
        duration: 210,
        yoyo: true,
        repeat: 1,
      });
      this.spawnEmoteSymbols(px, py - 26, [meta.icon, '✨'], 6);
    } else if (kind === 'humanAct') {
      applyV2ExprAct('avatar', 'happy', id);
      this.showBubbleParts(visual.bubble, `${meta.icon} ${meta.label}`, 2200, 0x0ea5e9);
      if (id === 'jump') {
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          y: -26,
          duration: 210,
          yoyo: true,
          repeat: 2,
          ease: 'Quad.easeOut',
        });
      } else if (id === 'dance' || id === 'wave') {
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          rotation: { from: -0.15, to: 0.15 },
          y: -8,
          duration: 180,
          yoyo: true,
          repeat: 3,
        });
      } else if (id === 'sit' || id === 'sleep') {
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          y: 10,
          rotation: id === 'sleep' ? 0.2 : 0,
          duration: 360,
          yoyo: true,
          repeat: 1,
        });
      } else {
        this.trackEmoteTween(visual, {
          targets: visual.sprite,
          rotation: 0.14,
          y: -4,
          duration: 200,
          yoyo: true,
          repeat: 2,
        });
      }
      this.spawnEmoteSymbols(px, py - 24, [meta.icon, id === 'dance' ? '🎵' : '✨'], 6);
    } else if (kind === 'duckExpr') {
      applyV2ExprAct('duck', id, 'idle');
      this.showBubbleParts(visual.duckBubble, `${meta.icon} 嘎嘎(${meta.label})`, 2200, 0xf59e0b);
      this.trackEmoteTween(visual, {
        targets: visual.duckSprite,
        scaleX: dkS * 1.12,
        scaleY: dkS * 0.92,
        y: -8,
        duration: 180,
        yoyo: true,
        repeat: 2,
      });
      this.spawnEmoteSymbols(dx, dy - 18, [meta.icon, '✨'], 6);
    } else if (kind === 'duckAct') {
      applyV2ExprAct('duck', 'happy', id);
      this.showBubbleParts(visual.duckBubble, `${meta.icon} ${meta.label}`, 2200, 0xf97316);
      if (id === 'hop' || id === 'flap') {
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          y: -22,
          scaleX: dkS * 1.12,
          duration: 180,
          yoyo: true,
          repeat: 2,
          ease: 'Quad.easeOut',
        });
      } else if (id === 'spin') {
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          scaleX: { from: dkS, to: -dkS },
          y: -10,
          duration: 170,
          yoyo: true,
          repeat: 2,
        });
      } else if (id === 'nap') {
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          scaleY: dkS * 0.78,
          y: 8,
          duration: 380,
          yoyo: true,
          repeat: 1,
        });
      } else {
        this.trackEmoteTween(visual, {
          targets: visual.duckSprite,
          rotation: { from: -0.2, to: 0.2 },
          y: -8,
          duration: 170,
          yoyo: true,
          repeat: 3,
        });
      }
      this.spawnEmoteSymbols(dx, dy - 16, [meta.icon, id === 'flap' ? '🪶' : '✨'], 7);
    }

    this.trackEmoteTimer(visual, 1450, () => this.cancelEmote(visual));
  }

  private createCharacterVisual(
    x: number,
    y: number,
    nickname: string,
    avatarId: string,
    duckId: string,
    isLocal: boolean,
    initialDir: Dir4 = 'down'
  ): CharacterVisual {
    if (isV2AvatarId(avatarId)) {
      this.ensureV2Texture('avatar', avatarId);
    }
    if (isV2DuckId(duckId)) {
      this.ensureV2Texture('duck', duckId);
    }
    const safeAvatar = this.textures.exists(avatarId) ? avatarId : 'avatar_01_overalls';
    const safeDuck = this.textures.exists(duckId) ? duckId : 'duck_01_snow';

    const shadow = this.add.ellipse(0, 2, 46, 16, 0x3b4d2b, 0.22);
    const sprite = this.add.image(0, 4, safeAvatar).setOrigin(0.5, 0.94).setScale(0.29);
    const nameplate = this.createNameplate(nickname, isLocal);
    const bubble = this.createEmoteBubble(-138);

    const container = this.add
      .container(x, y, [shadow, sprite, nameplate.bg, nameplate.label, bubble.container])
      .setDepth(y);

    const duckShadow = this.add.ellipse(0, 2, 34, 13, 0x3b4d2b, 0.2);
    const duckSprite = this.add.image(0, 4, safeDuck).setOrigin(0.5, 0.92).setScale(0.24);
    const duckBubble = this.createEmoteBubble(-84);
    const duckPos = getDuckFollowTarget(x, y, initialDir);
    const duckContainer = this.add
      .container(duckPos.x, duckPos.y, [duckShadow, duckSprite, duckBubble.container])
      .setDepth(duckPos.y);

    const visual: CharacterVisual = {
      container,
      shadow,
      sprite,
      nameplate,
      bubble,
      duckContainer,
      duckShadow,
      duckSprite,
      duckBubble,
      avatarId: safeAvatar,
      duckId: safeDuck,
      baseAvatarScale: 0.29,
      baseDuckScale: 0.24,
      dir: initialDir,
      duckDir: initialDir,
      walkPhase: 0,
      waddlePhase: 0,
      trail: [
        { x: duckPos.x, y: duckPos.y },
        { x, y },
      ],
      emotePlaying: false,
      activeEmoteId: null,
      emoteDuckGoal: null,
      emoteTweens: [],
      emoteTimers: [],
    };
    this.applyDirectionalTexture(visual, 'avatar');
    this.applyDirectionalTexture(visual, 'duck');
    return visual;
  }

  private spawnBurstParticles(x: number, y: number, kind: 'hearts' | 'sparkles'): void {
    const symbols = kind === 'hearts' ? ['❤️', '💖', '✨', '💛'] : ['✨', '⭐', '🌟', '💫'];
    for (let idx = 0; idx < 8; idx += 1) {
      const ang = (Math.PI * 2 * idx) / 8 + Math.random() * 0.35;
      const dist = 28 + Math.random() * 34;
      const sym = this.add
        .text(x, y - 24, symbols[idx % symbols.length], {
          fontSize: kind === 'hearts' ? '18px' : '16px',
        })
        .setOrigin(0.5)
        .setDepth(y + 200);

      this.tweens.add({
        targets: sym,
        x: x + Math.cos(ang) * dist,
        y: y - 34 + Math.sin(ang) * dist - 22,
        alpha: 0,
        scale: 1.35,
        duration: 720 + Math.random() * 240,
        ease: 'Cubic.easeOut',
        onComplete: () => sym.destroy(),
      });
    }
  }

  private spawnStepDroplet(x: number, y: number, inPondArea: boolean): void {
    const dot = this.add
      .circle(x, y + 2, inPondArea ? 4.5 : 3.2, inPondArea ? 0x38bdf8 : 0xfef08a, 0.8)
      .setDepth(y - 2);
    this.tweens.add({
      targets: dot,
      y: y - 10,
      scale: 0.2,
      alpha: 0,
      duration: 420,
      ease: 'Sine.easeOut',
      onComplete: () => dot.destroy(),
    });
  }

  private upsertRemoteEntity(player: RemotePlayer): void {
    const existing = this.remoteEntities.get(player.userId);
    if (existing) {
      existing.data = { ...existing.data, ...player };
      existing.targetX = player.x;
      existing.targetY = player.y;
      this.applyVisualProfile(existing.visual, player.nickname, player.avatarId, player.duckId, false);
      return;
    }

    const visual = this.createCharacterVisual(
      player.x,
      player.y,
      player.nickname,
      player.avatarId,
      player.duckId,
      false,
      normalizeDir4(player.dir, 'down')
    );

    const hitZone = this.add
      .zone(player.x, player.y - 36, 68, 98)
      .setInteractive({ useHandCursor: true })
      .setDepth(player.y + 30);

    hitZone.on(
      'pointerdown',
      (_pointer: Phaser.Input.Pointer, _lx: number, _ly: number, event: Phaser.Types.Input.EventData) => {
        event.stopPropagation();
        if (this.inputLocked) return;
        playSound('click_pop');
        gameEventBus.emit('ui:selectRemotePlayer', { userId: player.userId });
      }
    );

    this.remoteEntities.set(player.userId, {
      data: player,
      visual,
      targetX: player.x,
      targetY: player.y,
      hitZone,
    });
  }

  private removeRemoteEntity(userId: string): void {
    const entity = this.remoteEntities.get(userId);
    if (!entity) return;
    this.cancelEmote(entity.visual);
    entity.visual.bubble.timer?.remove(false);
    entity.visual.duckBubble.timer?.remove(false);
    entity.visual.container.destroy();
    entity.visual.duckContainer.destroy();
    entity.hitZone.destroy();
    this.remoteEntities.delete(userId);
  }

  private applyVisualProfile(
    visual: CharacterVisual,
    nickname: string,
    avatarId: string,
    duckId: string,
    isLocal: boolean
  ): void {
    if (isV2AvatarId(avatarId)) {
      this.ensureV2Texture('avatar', avatarId);
    }
    if (isV2DuckId(duckId)) {
      this.ensureV2Texture('duck', duckId);
    }
    if (this.textures.exists(avatarId) || this.textures.exists(`${avatarId}_4dir`)) {
      visual.avatarId = avatarId;
      this.applyDirectionalTexture(visual, 'avatar');
    }
    if (this.textures.exists(duckId) || this.textures.exists(`${duckId}_4dir`)) {
      visual.duckId = duckId;
      this.applyDirectionalTexture(visual, 'duck');
    }
    visual.nameplate.label.setText(nickname);
    this.redrawNameplate(visual.nameplate.bg, visual.nameplate.label, isLocal);
  }

  private setupInputs(): void {
    if (this.input.keyboard) {
      this.keys = {
        w: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, false),
        a: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, false),
        s: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, false),
        d: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, false),
        up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.UP, false),
        down: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, false),
        left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT, false),
        right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT, false),
      };
    }

    this.input.on(
      'pointerdown',
      (pointer: Phaser.Input.Pointer, currentlyOver: Phaser.GameObjects.GameObject[]) => {
        if (this.inputLocked) return;
        if (currentlyOver.length > 0) return;

        this.pendingBuilding = null;
        this.pendingEnterHome = false;
        this.pointerDownAt = Date.now();
        this.isPointerSteering = true;

        const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        this.startWalkTo(worldPoint.x, worldPoint.y);
      }
    );

    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.inputLocked || !this.isPointerSteering || !pointer.isDown) return;
      if (Date.now() - this.pointerDownAt < 180) return;
      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
      const last = this.localWaypoints[this.localWaypoints.length - 1];
      if (!last || Math.hypot(worldPoint.x - last.x, worldPoint.y - last.y) > 36) {
        this.startWalkTo(worldPoint.x, worldPoint.y);
      }
    });

    this.input.on('pointerup', () => {
      this.isPointerSteering = false;
    });
  }

  private bindEventBus(): void {
    this.unsubscribers.push(
      gameEventBus.on('game:setInputLocked', ({ locked }) => {
        this.inputLocked = locked;
        if (locked) {
          this.clearWalkTarget();
          this.isPointerSteering = false;
        }
      }),
      gameEventBus.on('game:walkTo', ({ x, y }) => {
        if (!this.inputLocked) {
          this.pendingBuilding = null;
          this.startWalkTo(x, y);
        }
      }),
      gameEventBus.on('game:teleport', ({ x, y, silent }) => {
        const dest = snapToWalkableWorld(x, y);
        this.cancelEmote(this.local);
        this.clearWalkTarget();
        this.local.container.setPosition(dest.x, dest.y);
        const duckPos = getDuckFollowTarget(dest.x, dest.y, this.local.dir);
        this.local.duckContainer.setPosition(duckPos.x, duckPos.y);
        this.local.duckDir = this.local.dir;
        this.applyDirectionalTexture(this.local, 'duck');
        this.local.trail = [
          { x: duckPos.x, y: duckPos.y },
          { x: dest.x, y: dest.y },
        ];
        if (!silent) {
          this.spawnBurstParticles(dest.x, dest.y, 'sparkles');
        }
        this.reportLocalPosition(true);
      }),
      gameEventBus.on('game:localProfileUpdated', ({ nickname, avatarId, duckId }) => {
        this.applyVisualProfile(this.local, nickname, avatarId, duckId, true);
      }),
      gameEventBus.on('game:localEmote', ({ emoteId, text }) => {
        this.playDualEmote(this.local, emoteId, text, true);
      }),
      gameEventBus.on('game:localV2Action', ({ kind, id }) => {
        this.playV2Action(this.local, kind, id, true);
      }),
      gameEventBus.on('game:spawnParticles', ({ targetUserId, kind }) => {
        if (!targetUserId || targetUserId === useGameStore.getState().user.id) {
          this.spawnBurstParticles(this.local.duckContainer.x, this.local.duckContainer.y, kind);
          return;
        }
        const remote = this.remoteEntities.get(targetUserId);
        if (remote) {
          this.spawnBurstParticles(remote.visual.duckContainer.x, remote.visual.duckContainer.y, kind);
        }
      }),
      gameEventBus.on('game:remoteSnapshot', ({ players }) => {
        const incomingIds = new Set(players.map((p) => p.userId));
        for (const existingId of Array.from(this.remoteEntities.keys())) {
          if (!incomingIds.has(existingId)) {
            this.removeRemoteEntity(existingId);
          }
        }
        for (const p of players) {
          this.upsertRemoteEntity(p);
        }
      }),
      gameEventBus.on('game:remoteJoined', ({ player }) => {
        this.upsertRemoteEntity(player);
      }),
      gameEventBus.on('game:remoteLeft', ({ userId }) => {
        this.removeRemoteEntity(userId);
      }),
      gameEventBus.on('game:remoteMoved', ({ userId, x, y, dir }) => {
        const entity = this.remoteEntities.get(userId);
        if (!entity) return;
        entity.targetX = x;
        entity.targetY = y;
        entity.visual.dir = normalizeDir4(dir, entity.visual.dir);
        this.applyDirectionalTexture(entity.visual, 'avatar');
      }),
      gameEventBus.on('game:remoteProfileUpdated', ({ userId, nickname, avatarId, duckId }) => {
        const entity = this.remoteEntities.get(userId);
        if (!entity) return;
        entity.data.nickname = nickname;
        entity.data.avatarId = avatarId;
        entity.data.duckId = duckId;
        this.applyVisualProfile(entity.visual, nickname, avatarId, duckId, false);
        this.spawnBurstParticles(entity.visual.duckContainer.x, entity.visual.duckContainer.y, 'sparkles');
      }),
      gameEventBus.on('game:remoteEmote', ({ userId, emoteId, text }) => {
        const entity = this.remoteEntities.get(userId);
        if (!entity) return;
        this.playDualEmote(entity.visual, emoteId, text, false);
      }),
      gameEventBus.on('game:remoteV2Action', ({ userId, kind, id }) => {
        const entity = this.remoteEntities.get(userId);
        if (!entity) return;
        this.playV2Action(entity.visual, kind, id, false);
      }),
      gameEventBus.on('game:remotePetDuck', ({ targetUserId }) => {
        if (targetUserId === useGameStore.getState().user.id) {
          this.spawnBurstParticles(this.local.duckContainer.x, this.local.duckContainer.y, 'hearts');
        } else {
          const entity = this.remoteEntities.get(targetUserId);
          if (entity) {
            this.spawnBurstParticles(entity.visual.duckContainer.x, entity.visual.duckContainer.y, 'hearts');
          }
        }
      })
    );
  }

  private reportLocalPosition(force = false): void {
    const x = Math.round(this.local.container.x);
    const y = Math.round(this.local.container.y);
    const zone = getZoneName(x, y);
    if (
      !force &&
      Math.abs(x - this.lastReportedPos.x) < 2 &&
      Math.abs(y - this.lastReportedPos.y) < 2 &&
      zone === this.lastReportedPos.zone
    ) {
      return;
    }
    this.lastReportedPos = { x, y, zone };
    gameEventBus.emit('ui:localMoved', { x, y, dir: this.local.dir, zone });
  }

  private recordTrailPoint(visual: CharacterVisual): void {
    const cx = visual.container.x;
    const cy = visual.container.y;
    const last = visual.trail[visual.trail.length - 1];
    if (!last || Math.hypot(cx - last.x, cy - last.y) >= 8) {
      visual.trail.push({ x: cx, y: cy });
      if (visual.trail.length > 48) {
        visual.trail.shift();
      }
    }
  }

  private sampleTrailFollowTarget(visual: CharacterVisual, followDistance = 48): GridPoint {
    const behind = getDuckFollowTarget(visual.container.x, visual.container.y, visual.dir);
    const trail = visual.trail;
    if (trail.length < 2) {
      return behind;
    }

    let accumulated = 0;
    let prevX = visual.container.x;
    let prevY = visual.container.y;

    for (let i = trail.length - 1; i >= 0; i -= 1) {
      const pt = trail[i];
      const seg = Math.hypot(prevX - pt.x, prevY - pt.y);
      if (accumulated + seg >= followDistance && seg > 0.01) {
        const remain = followDistance - accumulated;
        const t = remain / seg;
        return {
          x: prevX + (pt.x - prevX) * t,
          y: prevY + (pt.y - prevY) * t + 4,
        };
      }
      accumulated += seg;
      prevX = pt.x;
      prevY = pt.y;
    }

    return behind;
  }

  private updateDuckFollower(visual: CharacterVisual, dt: number, isOwnerMoving: boolean): void {
    if (visual.emotePlaying) {
      if (visual.emoteDuckGoal) {
        const smoothEmote = 1 - Math.exp(-9 * dt);
        visual.duckContainer.x += (visual.emoteDuckGoal.x - visual.duckContainer.x) * smoothEmote;
        visual.duckContainer.y += (visual.emoteDuckGoal.y - visual.duckContainer.y) * smoothEmote;
      }
      visual.duckContainer.setDepth(visual.duckContainer.y);
      return;
    }

    if (isOwnerMoving) {
      this.recordTrailPoint(visual);
    }

    const goal = isOwnerMoving
      ? this.sampleTrailFollowTarget(visual, 48)
      : getDuckFollowTarget(visual.container.x, visual.container.y, visual.dir);
    const dx = goal.x - visual.duckContainer.x;
    const dy = goal.y - visual.duckContainer.y;
    const dist = Math.hypot(dx, dy);

    const smooth = 1 - Math.exp(-7.8 * dt);
    if (dist > 1.2) {
      visual.duckContainer.x += dx * smooth;
      visual.duckContainer.y += dy * smooth;
    }

    const duckMoving = isOwnerMoving || dist >= 6;
    if (duckMoving) {
      visual.waddlePhase += dt * 13.5;
      const bounce = Math.abs(Math.sin(visual.waddlePhase)) * 4.8;
      const tilt = Math.sin(visual.waddlePhase) * 0.11;
      visual.duckSprite.setY(4 - bounce);
      visual.duckSprite.setRotation(tilt);
      const nextDuckDir = calcDir4(dx, dy, visual.duckDir, 3);
      if (nextDuckDir !== visual.duckDir) {
        visual.duckDir = nextDuckDir;
        this.applyDirectionalTexture(visual, 'duck');
      }
    } else {
      if (visual.duckDir !== visual.dir) {
        visual.duckDir = visual.dir;
        this.applyDirectionalTexture(visual, 'duck');
      }
      visual.waddlePhase += dt * 3;
      visual.duckSprite.setY(4 - Math.sin(visual.waddlePhase) * 1.2);
      visual.duckSprite.setRotation(0);
    }

    visual.duckContainer.setDepth(visual.duckContainer.y);
  }

  private registerDebugHook(): void {
    const win = window as unknown as Record<string, unknown>;
    win.__DUCK_TOWN_SCENE__ = {
      walkToWorld: (x: number, y: number) => {
        const dest = this.startWalkTo(x, y);
        return {
          dest,
          waypointCount: this.localWaypoints.length,
        };
      },
      worldToScreen: (x: number, y: number) => {
        const cam = this.cameras.main;
        const canvas = this.game.canvas;
        const rect = canvas.getBoundingClientRect();
        return {
          clientX: Math.round(rect.left + (x - cam.scrollX) * cam.zoom),
          clientY: Math.round(rect.top + (y - cam.scrollY) * cam.zoom),
        };
      },
      getState: () => {
        const lx = Math.round(this.local.container.x);
        const ly = Math.round(this.local.container.y);
        const dx = Math.round(this.local.duckContainer.x);
        const dy = Math.round(this.local.duckContainer.y);
        const lastWp = this.localWaypoints[this.localWaypoints.length - 1] ?? null;
        return {
          ready: true,
          localX: lx,
          localY: ly,
          duckX: dx,
          duckY: dy,
          duckDist: Math.round(Math.hypot(lx - dx, ly - dy)),
          isMoving: this.localWaypoints.length > 0,
          waypointCount: this.localWaypoints.length,
          target: lastWp ? { x: Math.round(lastWp.x), y: Math.round(lastWp.y) } : null,
          localAvatarKey: this.local.avatarId,
          localDuckKey: this.local.duckId,
          localDir: this.local.dir,
          localDuckDir: this.local.duckDir,
          localEmotePlaying: this.local.emotePlaying,
          localActiveEmoteId: this.local.activeEmoteId,
          localLastV2Action: this.lastV2Action,
          cozyHomePos: { x: COZY_HOME_BUILDING.x, y: COZY_HOME_BUILDING.y },
          has4DirSheet: this.textures.exists(`${this.local.avatarId}_4dir`),
          remoteCount: this.remoteEntities.size,
          remotePlayers: Array.from(this.remoteEntities.values()).map((e) => ({
            userId: e.data.userId,
            nickname: e.data.nickname,
            x: Math.round(e.visual.container.x),
            y: Math.round(e.visual.container.y),
            duckX: Math.round(e.visual.duckContainer.x),
            duckY: Math.round(e.visual.duckContainer.y),
            dir: e.visual.dir,
            duckDir: e.visual.duckDir,
            emotePlaying: e.visual.emotePlaying,
            activeEmoteId: e.visual.activeEmoteId,
            duckKey: e.visual.duckId,
            avatarKey: e.visual.avatarId,
          })),
        };
      },
    };
  }

  update(time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const t = time / 1000;

    // Ambient fountain, pond & drifting petals
    if (this.fountainWave) {
      const waveScale = 0.86 + Math.sin(t * 2.8) * 0.12;
      this.fountainWave.setScale(waveScale);
      this.fountainWave.setAlpha(0.35 + (1 - Math.abs(Math.sin(t * 2.8))) * 0.4);
    }
    if (this.pondRippleA) {
      const sA = 0.85 + Math.sin(t * 2.1) * 0.15;
      this.pondRippleA.setScale(sA).setAlpha(0.32 + Math.cos(t * 2.1) * 0.2);
    }
    if (this.pondRippleB) {
      const sB = 0.85 + Math.cos(t * 1.8) * 0.15;
      this.pondRippleB.setScale(sB).setAlpha(0.3 + Math.sin(t * 1.8) * 0.18);
    }
    if (this.pondDuck) {
      this.pondDuck.setX(450 + Math.sin(t * 0.85) * 34);
      this.pondDuck.setY(1145 + Math.cos(t * 1.35) * 9);
      this.pondDuck.setFlipX(Math.cos(t * 0.85) < 0);
    }
    for (let i = 0; i < this.lanternHalos.length; i += 1) {
      const h = this.lanternHalos[i];
      h.setAlpha(0.2 + Math.sin(t * 2.2 + i * 0.9) * 0.08);
      h.setScale(0.95 + Math.sin(t * 2.2 + i * 0.9) * 0.08);
    }
    for (const p of this.petals) {
      p.obj.x += (p.vx + Math.sin(t * 1.6 + p.phase) * 10) * dt;
      p.obj.y += p.vy * dt;
      p.obj.rotation += dt * 0.9;
      if (p.obj.x > WORLD_WIDTH + 20) p.obj.x = -20;
      if (p.obj.y > WORLD_HEIGHT + 20) p.obj.y = -20;
    }

    // Target destination marker pulse
    if (this.targetMarker?.visible && this.targetRing && this.targetPin) {
      this.targetRing.setScale(0.92 + Math.sin(t * 6) * 0.14);
      this.targetPin.setY(-24 - Math.abs(Math.sin(t * 5)) * 7);
    }

    // Local movement (keyboard overrides click path)
    const activeTag = document.activeElement?.tagName;
    const isTyping = activeTag === 'INPUT' || activeTag === 'TEXTAREA';

    let vx = 0;
    let vy = 0;
    if (!this.inputLocked && !isTyping && this.keys) {
      if (this.keys.a.isDown || this.keys.left.isDown) vx -= 1;
      if (this.keys.d.isDown || this.keys.right.isDown) vx += 1;
      if (this.keys.w.isDown || this.keys.up.isDown) vy -= 1;
      if (this.keys.s.isDown || this.keys.down.isDown) vy += 1;
    }

    const speed = 275;
    let isMoving = false;

    if (vx !== 0 || vy !== 0) {
      this.cancelEmote(this.local);
      this.clearWalkTarget();
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      const candX = Phaser.Math.Clamp(this.local.container.x + vx * speed * dt, 70, WORLD_WIDTH - 70);
      const candY = Phaser.Math.Clamp(this.local.container.y + vy * speed * dt, 110, WORLD_HEIGHT - 60);
      if (isWalkableWorld(candX, candY)) {
        this.local.container.setPosition(candX, candY);
      } else if (isWalkableWorld(candX, this.local.container.y)) {
        this.local.container.setX(candX);
      } else if (isWalkableWorld(this.local.container.x, candY)) {
        this.local.container.setY(candY);
      }
      const nextDir = calcDir4(vx * 10, vy * 10, this.local.dir, 1);
      if (nextDir !== this.local.dir) {
        this.local.dir = nextDir;
        this.applyDirectionalTexture(this.local, 'avatar');
      }
      isMoving = true;
    } else if (this.localWaypoints.length > 0) {
      const nextWp = this.localWaypoints[0];
      const dx = nextWp.x - this.local.container.x;
      const dy = nextWp.y - this.local.container.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 8) {
        const step = Math.min(dist, speed * dt);
        this.local.container.x += (dx / dist) * step;
        this.local.container.y += (dy / dist) * step;
        const nextDir = calcDir4(dx, dy, this.local.dir, 3);
        if (nextDir !== this.local.dir) {
          this.local.dir = nextDir;
          this.applyDirectionalTexture(this.local, 'avatar');
        }
        isMoving = true;
        this.drawPathTrail();
      } else {
        this.local.container.setPosition(nextWp.x, nextWp.y);
        this.localWaypoints.shift();
        if (this.localWaypoints.length === 0) {
          const arrivalBuilding = this.pendingBuilding;
          const arrivalHome = this.pendingEnterHome;
          this.clearWalkTarget();
          this.reportLocalPosition(true);
          if (arrivalHome) {
            gameEventBus.emit('ui:enterHome', { fromBuilding: true });
          } else if (arrivalBuilding) {
            gameEventBus.emit('ui:openModal', {
              modal: arrivalBuilding.modal,
              shopTab: arrivalBuilding.shopTab,
            });
          }
        } else {
          this.drawPathTrail();
        }
      }
    }

    if (isMoving) {
      this.local.walkPhase += dt * 11.5;
      this.local.sprite.setY(4 - Math.abs(Math.sin(this.local.walkPhase)) * 4);
      this.local.sprite.setRotation(Math.sin(this.local.walkPhase) * 0.07);
      this.stepParticleCooldown -= dt;
      if (this.stepParticleCooldown <= 0) {
        this.stepParticleCooldown = 0.2;
        const nearPond = this.local.container.x < 780 && this.local.container.y > 880;
        this.spawnStepDroplet(this.local.duckContainer.x, this.local.duckContainer.y, nearPond);
      }
      this.reportLocalPosition(false);
    } else if (!this.local.emotePlaying) {
      this.local.sprite.setY(4);
      this.local.sprite.setRotation(0);
    }

    this.local.container.setDepth(this.local.container.y);
    this.updateDuckFollower(this.local, dt, isMoving);

    // Remote players smooth interpolation + 4-dir + duck follow
    const remoteLerp = 1 - Math.exp(-10 * dt);
    for (const entity of this.remoteEntities.values()) {
      const dx = entity.targetX - entity.visual.container.x;
      const dy = entity.targetY - entity.visual.container.y;
      const dist = Math.hypot(dx, dy);
      const remoteMoving = dist > 2;

      if (dist > 24 && entity.visual.emotePlaying) {
        this.cancelEmote(entity.visual);
      }

      if (remoteMoving) {
        entity.visual.container.x += dx * remoteLerp;
        entity.visual.container.y += dy * remoteLerp;
        const moveDir = calcDir4(dx, dy, entity.visual.dir, 3);
        if (moveDir !== entity.visual.dir) {
          entity.visual.dir = moveDir;
          this.applyDirectionalTexture(entity.visual, 'avatar');
        }
        if (!entity.visual.emotePlaying) {
          entity.visual.walkPhase += dt * 10;
          entity.visual.sprite.setY(4 - Math.abs(Math.sin(entity.visual.walkPhase)) * 4);
          entity.visual.sprite.setRotation(Math.sin(entity.visual.walkPhase) * 0.07);
        }
      } else if (!entity.visual.emotePlaying) {
        entity.visual.sprite.setY(4);
        entity.visual.sprite.setRotation(0);
      }

      entity.visual.container.setDepth(entity.visual.container.y);
      entity.hitZone.setPosition(entity.visual.container.x, entity.visual.container.y - 36);
      entity.hitZone.setDepth(entity.visual.container.y + 30);
      this.updateDuckFollower(entity.visual, dt, remoteMoving);
    }
  }
}

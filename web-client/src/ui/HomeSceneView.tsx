import {aim,pose,tick,touchHome,useStage,stopAction} from '../market/session';
import {paintHome} from '../market/paint';
import { useView } from '../game/preferences';
import { useEffect, useRef, useState } from 'react';
import {
  findV2ActionMeta,
  FURNITURE_CATALOG_V2,
  FURNITURE_CATEGORIES,
  FURNITURE_V2_MAP,
  HOME_HEIGHT,
  HOME_WIDTH,
  resolveAvatarVisualSkin,
  resolveDuckVisualSkin,
} from '../constants/catalogV2';
import { gameEventBus } from '../game/eventBus';
import {
  computeHomeTransform,
  drawHomeSceneCanvas,
  renderFurnitureThumbToCanvas,
  type FloatingParticle,
  type HomeTransform,
} from '../game/v2CanvasRenderer';
import { useGameStore } from '../store/useGameStore';
import type { HomeFloor, HomeLighting, HomeWall, V2ActionKind, V2FurnitureItem } from '../types/game';
import { playSound } from '../utils/audio';

function FurnitureThumb({ item }: { item: V2FurnitureItem }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    renderFurnitureThumbToCanvas(ref.current, item);
  }, [item]);
  return (
    <canvas
      ref={ref}
      width={52}
      height={44}
      className="rounded-xl bg-amber-50 border border-amber-200 shrink-0"
    />
  );
}

const PARTICLE_ICONS: Record<string, string> = {
  heart: '💖',
  star: '✨',
  note: '🎵',
  zzz: '💤',
  feather: '🪶',
  coin: '🪙',
  confetti: '🎉',
  splash: '💧',
};

export function HomeSceneView() {
  const user = useGameStore((s) => s.user);
  const home = useGameStore((s) => s.home);
  const decorateMode = useGameStore((s) => s.decorateMode);
  const selectedFurnUid = useGameStore((s) => s.selectedFurnUid);
  const ownedFurniture = useGameStore((s) => s.ownedFurniture);
  const setSceneMode = useGameStore((s) => s.setSceneMode);
  const toggleDecorateMode = useGameStore((s) => s.toggleDecorateMode);
  const setSelectedFurnUid = useGameStore((s) => s.setSelectedFurnUid);
  const setHomeLighting = useGameStore((s) => s.setHomeLighting);
  const setHomeWall = useGameStore((s) => s.setHomeWall);
  const setHomeFloor = useGameStore((s) => s.setHomeFloor);
  const flipSelectedFurniture = useGameStore((s) => s.flipSelectedFurniture);
  const scaleSelectedFurniture = useGameStore((s) => s.scaleSelectedFurniture);
  const bringSelectedFurnitureFront = useGameStore((s) => s.bringSelectedFurnitureFront);
  const removeSelectedFurniture = useGameStore((s) => s.removeSelectedFurniture);
  const resetHomeLayout = useGameStore((s) => s.resetHomeLayout);
  const buyOrPlaceFurniture = useGameStore((s) => s.buyOrPlaceFurniture);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const transformRef = useRef<HomeTransform>({ scale: 1, offX: 0, offY: 0 });
  const draggingRef = useRef<{ uid: string; offX: number; offY: number } | null>(null);

  const [furnCat, setFurnCat] = useState<string>('全部');

  const actorRef = useRef({
    player: {
      x: 550,
      y: 575,
      tx: 550,
      ty: 575,
      walkPhase: 0,
      expr: 'happy',
      act: 'idle',
      actTimer: 0,
      bubble: '带着鸭鸭回到温馨小家啦！',
      bubbleTimer: 150,
    },
    duck: {
      x: 610,
      y: 590,
      tx: 610,
      ty: 590,
      dir: 1,
      waddle: 0,
      expr: 'happy',
      act: 'idle',
      actTimer: 0,
      bubble: '嘎嘎！家里好暖和~',
      bubbleTimer: 150,
    },
    particles: [] as FloatingParticle[],
    keys: {} as Record<string, boolean>,
  });

  const spawnHomeParticles = (x: number, y: number, kind: string, count = 8) => {
    const icon = PARTICLE_ICONS[kind] ?? '✨';
    for (let i = 0; i < count; i += 1) {
      actorRef.current.particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 1.4,
        vy: -0.9 - Math.random() * 1.2,
        life: 52 + Math.random() * 24,
        maxLife: 76,
        icon,
      });
    }
  };

  const applyV2ActionInHome = (kind: V2ActionKind, id: string) => {
    const { player, duck } = actorRef.current;
    const meta = findV2ActionMeta(kind, id);
    if (!meta) return;

    if (kind === 'combos') {
      if (id === 'combo_dance') {
        player.expr = 'starry';
        player.act = 'dance';
        player.actTimer = 180;
        duck.expr = 'happy';
        duck.act = 'dance';
        duck.actTimer = 180;
        player.bubble = '🎶 一起摇摆吧！';
        player.bubbleTimer = 150;
        duck.bubble = '🎵 嘎嘎摇摆舞！';
        duck.bubbleTimer = 150;
        spawnHomeParticles(player.x, player.y - 20, 'note', 8);
        spawnHomeParticles(duck.x, duck.y - 14, 'note', 8);
      } else if (id === 'combo_pet') {
        player.expr = 'love';
        player.act = 'pet';
        player.actTimer = 130;
        duck.expr = 'love';
        duck.act = 'nuzzle';
        duck.actTimer = 130;
        player.bubble = '好乖的小鸭鸭~';
        player.bubbleTimer = 140;
        duck.bubble = '贴贴主人最喜欢你！';
        duck.bubbleTimer = 140;
        spawnHomeParticles(duck.x, duck.y - 18, 'heart', 10);
      } else if (id === 'combo_nap') {
        player.expr = 'sleepy';
        player.act = 'sleep';
        player.actTimer = 0;
        duck.expr = 'sleepy';
        duck.act = 'nap';
        duck.actTimer = 0;
        player.bubble = '晚安小鸭鸭...';
        player.bubbleTimer = 150;
        duck.bubble = 'Zzz...';
        duck.bubbleTimer = 150;
        spawnHomeParticles(player.x, player.y - 24, 'zzz', 5);
        spawnHomeParticles(duck.x, duck.y - 16, 'zzz', 5);
      } else {
        player.expr = 'happy';
        player.act = 'jump';
        player.actTimer = 130;
        duck.expr = 'quack';
        duck.act = 'hop';
        duck.actTimer = 130;
        player.bubble = '耶！太棒啦！';
        player.bubbleTimer = 130;
        duck.bubble = '嘎嘎冲呀！';
        duck.bubbleTimer = 130;
        spawnHomeParticles(player.x, player.y - 24, 'confetti', 10);
        spawnHomeParticles(duck.x, duck.y - 16, 'star', 8);
      }
      return;
    }

    if (kind === 'humanExpr') {
      player.expr = id;
      player.bubble = `${meta.icon} ${meta.label}！`;
      player.bubbleTimer = 120;
      spawnHomeParticles(player.x, player.y - 24, id === 'love' ? 'heart' : 'star', 6);
    } else if (kind === 'humanAct') {
      player.act = id;
      player.actTimer = id === 'sit' || id === 'sleep' ? 0 : 140;
      player.bubble = `${meta.icon} ${meta.label}`;
      player.bubbleTimer = 120;
      if (id === 'pet') {
        applyV2ActionInHome('combos', 'combo_pet');
      } else {
        spawnHomeParticles(player.x, player.y - 20, id === 'dance' ? 'note' : 'star', 6);
      }
    } else if (kind === 'duckExpr') {
      duck.expr = id;
      duck.bubble = `${meta.icon} 嘎嘎(${meta.label})`;
      duck.bubbleTimer = 120;
      spawnHomeParticles(duck.x, duck.y - 16, id === 'love' ? 'heart' : 'star', 6);
    } else if (kind === 'duckAct') {
      duck.act = id;
      duck.actTimer = id === 'nap' ? 0 : 140;
      duck.bubble = `${meta.icon} ${meta.label}`;
      duck.bubbleTimer = 120;
      spawnHomeParticles(
        duck.x,
        duck.y - 14,
        id === 'flap' ? 'feather' : id === 'dance' ? 'note' : 'star',
        7
      );
    }
  };

  const interactWithFurnitureByUid = (uid: string) => {
    const store = useGameStore.getState();
    const p = store.home.placements.find((item) => item.uid === uid);
    if (!p) return;
    const meta = FURNITURE_V2_MAP[p.id];
    if (!meta) return;

    const { player, duck } = actorRef.current;
    playSound('click_pop');

    if (meta.interact === 'toggle_fire') {
      store.toggleHomeFlag('fireOn');
    } else if (meta.interact === 'toggle_lamp') {
      store.toggleHomeFlag('lampOn');
    } else if (meta.interact === 'toggle_stars') {
      store.toggleHomeFlag('starsOn');
    } else if (meta.interact === 'sit') {
      player.x = p.x;
      player.y = p.y + 10;
      player.tx = player.x;
      player.ty = player.y;
      player.act = 'sit';
      player.expr = 'happy';
      player.bubble = '在家躺平真舒服~';
      player.bubbleTimer = 150;
    } else if (meta.interact === 'sleep') {
      player.x = p.x - 16;
      player.y = p.y;
      player.tx = player.x;
      player.ty = player.y;
      duck.x = p.x + 28;
      duck.y = p.y + 10;
      duck.tx = duck.x;
      duck.ty = duck.y;
      applyV2ActionInHome('combos', 'combo_nap');
    } else if (meta.interact === 'duck_nap') {
      duck.x = p.x;
      duck.y = p.y - 4;
      duck.tx = p.x;
      duck.ty = p.y - 4;
      duck.act = 'nap';
      duck.expr = 'sleepy';
      duck.bubble = '窝里好软好香~ Zzz';
      duck.bubbleTimer = 160;
      spawnHomeParticles(duck.x, duck.y - 16, 'zzz', 5);
    } else if (meta.interact === 'duck_splash') {
      duck.x = p.x;
      duck.y = p.y - 6;
      duck.tx = p.x;
      duck.ty = p.y - 6;
      duck.act = 'flap';
      duck.actTimer = 120;
      duck.expr = 'quack';
      duck.bubble = '嘎嘎嘎！戏水最开心！';
      duck.bubbleTimer = 150;
      playSound('quack');
      spawnHomeParticles(duck.x, duck.y - 10, 'splash', 10);
    } else if (meta.interact === 'duck_play') {
      duck.act = 'spin';
      duck.actTimer = 110;
      duck.expr = 'starry';
      duck.bubble = '转圈圈啦！';
      duck.bubbleTimer = 130;
      playSound('quack');
      spawnHomeParticles(duck.x, duck.y - 10, 'star', 8);
    } else if (meta.interact === 'feed') {
      duck.expr = 'love';
      duck.act = 'hop';
      duck.actTimer = 90;
      duck.bubble = '好吃好吃！谢谢主人！';
      duck.bubbleTimer = 140;
      spawnHomeParticles(duck.x, duck.y - 10, 'heart', 8);
      void store.feedDuckInHome();
    } else if (meta.interact === 'dance') {
      store.triggerV2Action('combos', 'combo_dance');
    } else if (meta.interact === 'wardrobe') {
      store.setActiveModal('wardrobe_v2');
    } else if (meta.interact === 'minigame') {
      store.setActiveModal('minigame');
    } else {
      player.expr = 'happy';
      player.bubble = '来一杯下午茶~';
      player.bubbleTimer = 120;
      spawnHomeParticles(p.x, p.y - 16, 'heart', 5);
    }
  };

  useEffect(() => {
    const unsubV2 = gameEventBus.on('game:localV2Action', ({ kind, id }) => {
      applyV2ActionInHome(kind, id);
    });

    const onPlace=(event:Event)=>{
      const {x,y}=(event as CustomEvent).detail;
      const {player,duck}=actorRef.current;
      player.tx=Math.min(994,Math.max(72,x<825?x+38:x-118));player.ty=y-20;
      player.act='pet';player.actTimer=65;duck.act='hop';duck.actTimer=46;
      spawnHomeParticles(x,y-20,'star',5);
    };
    window.addEventListener('town-place',onPlace);
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      actorRef.current.keys[e.key.toLowerCase()] = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      actorRef.current.keys[e.key.toLowerCase()] = false;
    };
    const clear=()=>{actorRef.current.keys={}};
    const off=useView.subscribe(value=>{if(value.album)clear()});
    window.addEventListener('blur',clear);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Expose debug hook for automated E2E
    const win = window as unknown as Record<string, unknown>;
    win.__DUCK_TOWN_HOME__ = {
      getState: () => {
        const s = useGameStore.getState();
        return {
          sceneMode: s.sceneMode,
          decorateMode: s.decorateMode,
          lighting: s.home.lighting,
          wall: s.home.wall,
          floor: s.home.floor,
          fireOn: s.home.fireOn,
          lampOn: s.home.lampOn,
          starsOn: s.home.starsOn,
          placementCount: s.home.placements.length,
          selectedFurnUid: s.selectedFurnUid,
          placements: s.home.placements,
          equippedAvatarId: s.user.avatar_id,
          equippedWaist: s.equippedWaist,
          equippedDuckId: s.user.duck_id,
          playerPos: {
            x: Math.round(actorRef.current.player.x),
            y: Math.round(actorRef.current.player.y),
            expr: actorRef.current.player.expr,
            act: actorRef.current.player.act,
          },
          duckPos: {
            x: Math.round(actorRef.current.duck.x),
            y: Math.round(actorRef.current.duck.y),
            expr: actorRef.current.duck.expr,
            act: actorRef.current.duck.act,
          },
        };
      },
      selectFurniture: (uid: string) => {
        useGameStore.getState().setSelectedFurnUid(uid);
      },
      moveSelectedTo: (x: number, y: number) => {
        const uid = useGameStore.getState().selectedFurnUid;
        if (uid) {
          useGameStore.getState().moveHomePlacement(uid, x, y);
        }
      },
      interactFurniture: (uid: string) => {
        interactWithFurnitureByUid(uid);
      },
    };

    let rafId = 0;
    const renderLoop = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const parent = canvas.parentElement;
        const vw = parent?.clientWidth || window.innerWidth;
        const vh = parent?.clientHeight || window.innerHeight - 44;
        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw;
          canvas.height = vh;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const store = useGameStore.getState();
          const { player, duck, particles, keys } = actorRef.current;

          // Update movement
          let dx = 0;
          let dy = 0;
          if (!store.activeModal && !useView.getState().album) {
            if (keys['w'] || keys['arrowup']) dy -= 1;
            if (keys['s'] || keys['arrowdown']) dy += 1;
            if (keys['a'] || keys['arrowleft']) dx -= 1;
            if (keys['d'] || keys['arrowright']) dx += 1;
          }
          const speed = 4.2;
          if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy);
            player.x += (dx / len) * speed;
            player.y += (dy / len) * speed;
            player.tx = player.x;
            player.ty = player.y;
            player.walkPhase += 0.24;
            if (player.act === 'sit' || player.act === 'sleep') player.act = 'idle';
          } else {
            const dist = Math.hypot(player.tx - player.x, player.ty - player.y);
            if (dist > 4) {
              player.x += ((player.tx - player.x) / dist) * speed;
              player.y += ((player.ty - player.y) / dist) * speed;
              player.walkPhase += 0.22;
              if (player.act === 'sit' || player.act === 'sleep') player.act = 'idle';
            }
          }
          player.x = Math.max(70, Math.min(HOME_WIDTH - 70, player.x));
          player.y = Math.max(350, Math.min(HOME_HEIGHT - 48, player.y));

          // Duck follow
          const ftx = duck.act === 'nap' ? duck.tx : player.x + 56;
          const fty = duck.act === 'nap' ? duck.ty : player.y + 16;
          const dDist = Math.hypot(ftx - duck.x, fty - duck.y);
          if (dDist > 6) {
            duck.x += ((ftx - duck.x) / dDist) * Math.min(dDist, 4.4);
            duck.y += ((fty - duck.y) / dDist) * Math.min(dDist, 4.4);
            duck.dir = ftx - duck.x < -1 ? -1 : 1;
            duck.waddle += 0.28;
          }

          if (player.actTimer > 0) {
            player.actTimer -= 1;
            if (player.actTimer === 0) player.act = 'idle';
          }
          if (duck.actTimer > 0) {
            duck.actTimer -= 1;
            if (duck.actTimer === 0) duck.act = 'idle';
          }
          if (player.bubbleTimer > 0) player.bubbleTimer -= 1;
          if (duck.bubbleTimer > 0) duck.bubbleTimer -= 1;

          for (let i = particles.length - 1; i >= 0; i -= 1) {
            const pt = particles[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.life -= 1;
            if (pt.life <= 0) particles.splice(i, 1);
          }

          const action=tick(performance.now(),dx!==0||dy!==0);
          const duckEating=action?.target==='duck';
          const playerEating=action?.target==='player';
          if(action){player.tx=player.x;player.ty=player.y;}
          const face=pose(action?.frame??0);
          const skin=resolveDuckVisualSkin(store.user.duck_id);
          transformRef.current = drawHomeSceneCanvas({
            ctx,
            focus:action?(duckEating?duck:player):undefined,
            viewW: vw,
            viewH: vh,
            t: performance.now() / 1000,
            home: store.home,
            decorateMode: store.decorateMode,
            selectedFurnUid: store.selectedFurnUid,
            player: {
              x: player.x,
              y: player.y,
              walkPhase: player.walkPhase,
              expr: playerEating?(face.swallow>.3?'love':'happy'):player.expr,
              act: playerEating?'pet':player.act,
              bubble: !action&&player.bubbleTimer > 0 ? player.bubble : '',
              name: action?'':store.user.nickname,
              skin: resolveAvatarVisualSkin(store.user.avatar_id),
              waistId: store.equippedWaist,
            },
            duck: {
              x: duck.x,
              y: duck.y,
              waddle: duck.waddle,
              dir: duck.dir,
              expr: duckEating?(face.open>.24?'quack':face.swallow>.3?'love':'happy'):duck.expr,
              act: duckEating?'idle':duck.act,
              bubble: !action&&duck.bubbleTimer > 0 ? duck.bubble : '',
              skin: store.market.worn.hat?{...skin,hat:'none'}:skin,
            },
            particles,
          });
          paintHome(ctx,transformRef.current,store.market,player,duck,action);
        }
      }
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);

    return () => {
      window.removeEventListener('town-place',onPlace);
      useStage.setState({preview:null,selected:''});
      unsubV2();
      off();
      window.removeEventListener('blur',clear);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.cancelAnimationFrame(rafId);
      delete win.__DUCK_TOWN_HOME__;
    };
  }, []);

  const toHomePoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 550, y: 500 };
    const rect = canvas.getBoundingClientRect();
    const tf = computeHomeTransform(canvas.width, canvas.height, useGameStore.getState().decorateMode);
    transformRef.current = tf;
    return {
      x: (clientX - rect.left - tf.offX) / tf.scale,
      y: (clientY - rect.top - tf.offY) / tf.scale,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = toHomePoint(e.clientX, e.clientY);
    const store = useGameStore.getState();

    if(useStage.getState().action){stopAction();return;}
    if(!store.decorateMode&&touchHome(pt.x,pt.y)){
      if(useStage.getState().preview)e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // Hit test furniture top-down
    for (let i = store.home.placements.length - 1; i >= 0; i -= 1) {
      const p = store.home.placements[i];
      const meta = FURNITURE_V2_MAP[p.id];
      if (!meta) continue;
      const hw = (meta.w * p.scale) / 2;
      const hh = (meta.h * p.scale) / 2;
      if (pt.x >= p.x - hw && pt.x <= p.x + hw && pt.y >= p.y - hh && pt.y <= p.y + hh) {
        if (store.decorateMode) {
          store.setSelectedFurnUid(p.uid);
          draggingRef.current = { uid: p.uid, offX: pt.x - p.x, offY: pt.y - p.y };
          playSound('click_pop');
          return;
        }
        interactWithFurnitureByUid(p.uid);
        return;
      }
    }

    if (store.decorateMode) {
      store.setSelectedFurnUid(null);
      return;
    }

    // Normal mode: walk indoors
    actorRef.current.player.tx = Math.max(70, Math.min(HOME_WIDTH - 70, pt.x));
    actorRef.current.player.ty = Math.max(350, Math.min(HOME_HEIGHT - 48, pt.y));
    if (actorRef.current.duck.act === 'nap') {
      actorRef.current.duck.act = 'idle';
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if(useStage.getState().preview&&e.buttons===1){
      const pt=toHomePoint(e.clientX,e.clientY);
      aim(pt.x,pt.y);return;
    }
    if (!draggingRef.current || !useGameStore.getState().decorateMode) return;
    const pt = toHomePoint(e.clientX, e.clientY);
    useGameStore
      .getState()
      .moveHomePlacement(
        draggingRef.current.uid,
        pt.x - draggingRef.current.offX,
        pt.y - draggingRef.current.offY
      );
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const selectedPlacement = home.placements.find((p) => p.uid === selectedFurnUid) ?? null;
  const selectedMeta = selectedPlacement ? FURNITURE_V2_MAP[selectedPlacement.id] : null;
  const filteredFurniture = FURNITURE_CATALOG_V2.filter(
    (f) => furnCat === '全部' || f.category === furnCat
  );

  return (
    <div
      data-testid="home-scene-view"
      className="absolute inset-0 z-10 w-full h-full overflow-hidden bg-[#2d2424]"
    >
      <canvas
        ref={canvasRef}
        data-testid="home-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="w-full h-full block cursor-pointer"
      />

      {/* Top-right indoor controls */}
      <div
        style={{ right: decorateMode ? 'min(332px, calc(100vw - 12px))' : '12px' }}
        className="pointer-events-auto absolute top-2.5 sm:top-3 z-20 flex items-center gap-1.5 sm:gap-2 transition-all"
      >
        <span
          data-testid="home-scene-badge"
          className="glass-panel rounded-full px-3 py-1 text-xs font-extrabold text-amber-950"
        >
          🏡 温馨小家 ({HOME_WIDTH}×{HOME_HEIGHT})
        </span>
        <button type="button" data-testid="home-bag" className="btn-cute glass-panel rounded-full px-3 py-1 text-xs font-bold" onClick={()=>useGameStore.getState().setActiveModal('shop','bag')}>🎒 背包</button>
        <button
          type="button"
          data-testid="btn-decorate-mode"
          onClick={() => {useStage.setState({preview:null,selected:''});toggleDecorateMode();}}
          className={`btn-cute rounded-full px-3 py-1 text-xs font-extrabold border cursor-pointer ${
            decorateMode
              ? 'bg-emerald-500 text-white border-emerald-600'
              : 'bg-indigo-500 text-white border-indigo-600'
          }`}
        >
          {decorateMode ? '✅ 完成装修' : '🛋️ 装修模式'}
        </button>
        <button
          type="button"
          data-testid="btn-return-town"
          onClick={() => setSceneMode('town')}
          className="btn-cute glass-panel rounded-full px-3 py-1 text-xs font-extrabold text-amber-950 hover:bg-amber-50 cursor-pointer"
        >
          🌳 返回小镇
        </button>
      </div>

      {/* Right-side Decoration Drawer */}
      {decorateMode && (
        <aside
          data-testid="decorate-drawer"
          className="pointer-events-auto absolute top-2 right-2 bottom-2 w-[312px] max-w-[calc(100vw-16px)] z-30 wood-card rounded-3xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-2.5 bg-gradient-to-r from-indigo-100 via-amber-50 to-rose-100 border-b border-amber-200 flex items-center justify-between">
            <div>
              <div className="text-sm font-extrabold text-amber-950">🛋️ 温馨小家装修台</div>
              <div className="text-[10px] text-amber-800">拖拽家具 10px 网格吸附 · 自动持久保存</div>
            </div>
            <span className="text-xs font-extrabold text-amber-950 bg-white px-2 py-0.5 rounded-full border border-amber-300 tabular-nums">
              🪙 {user.coins}
            </span>
          </div>

          <div className="p-3 overflow-y-auto custom-scroll flex-1 flex flex-col gap-3">
            {/* Lighting / Wall / Floor */}
            <div className="bg-amber-50/80 rounded-2xl p-2.5 border border-amber-200 space-y-2">
              <div>
                <div className="text-[11px] font-extrabold text-amber-900 mb-1">☀️ 光照氛围</div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['day', '☀️ 白天'],
                      ['sunset', '🌇 黄昏'],
                      ['night', '🌙 夜景'],
                    ] as Array<[HomeLighting, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`home-light-${id}`}
                      onClick={() => setHomeLighting(id)}
                      className={`py-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        home.lighting === id
                          ? 'bg-amber-400 border-amber-600 text-amber-950'
                          : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-extrabold text-amber-900 mb-1">🎨 墙纸款式</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['cream', '奶油'],
                      ['mint', '薄荷'],
                      ['sakura', '樱粉'],
                      ['wood', '原木'],
                    ] as Array<[HomeWall, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`home-wall-${id}`}
                      onClick={() => setHomeWall(id)}
                      className={`py-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        home.wall === id
                          ? 'bg-amber-400 border-amber-600 text-amber-950'
                          : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-extrabold text-amber-900 mb-1">🪵 地板样式</div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ['honey', '蜂蜜木'],
                      ['checker', '棋盘砖'],
                      ['carpet', '粉绒毯'],
                      ['tile', '晴空砖'],
                    ] as Array<[HomeFloor, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      data-testid={`home-floor-${id}`}
                      onClick={() => setHomeFloor(id)}
                      className={`py-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        home.floor === id
                          ? 'bg-amber-400 border-amber-600 text-amber-950'
                          : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Selected Furniture Controls */}
            <div
              data-testid="selected-furn-controls"
              className="bg-indigo-50/80 rounded-2xl p-2.5 border border-indigo-200 space-y-2"
            >
              <div className="flex items-center justify-between text-[11px] font-extrabold text-indigo-950">
                <span>
                  {selectedMeta
                    ? `✨ 已选中：${selectedMeta.name} (${selectedPlacement?.x}, ${selectedPlacement?.y})`
                    : '👆 点击左侧房间家具可选中编辑'}
                </span>
              </div>
              {selectedPlacement && (
                <div className="grid grid-cols-5 gap-1">
                  <button
                    type="button"
                    data-testid="btn-furn-flip"
                    onClick={flipSelectedFurniture}
                    className="py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-300 text-[10px] font-bold text-indigo-950 cursor-pointer"
                  >
                    ↔️翻转
                  </button>
                  <button
                    type="button"
                    data-testid="btn-furn-scale-up"
                    onClick={() => scaleSelectedFurniture(0.1)}
                    className="py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-300 text-[10px] font-bold text-indigo-950 cursor-pointer"
                  >
                    ➕放大
                  </button>
                  <button
                    type="button"
                    data-testid="btn-furn-scale-down"
                    onClick={() => scaleSelectedFurniture(-0.1)}
                    className="py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-300 text-[10px] font-bold text-indigo-950 cursor-pointer"
                  >
                    ➖缩小
                  </button>
                  <button
                    type="button"
                    data-testid="btn-furn-front"
                    onClick={bringSelectedFurnitureFront}
                    className="py-1 rounded-lg bg-white hover:bg-indigo-100 border border-indigo-300 text-[10px] font-bold text-indigo-950 cursor-pointer"
                  >
                    ⬆️置顶
                  </button>
                  <button
                    type="button"
                    data-testid="btn-furn-remove"
                    onClick={removeSelectedFurniture}
                    className="py-1 rounded-lg bg-rose-100 hover:bg-rose-200 border border-rose-300 text-[10px] font-bold text-rose-900 cursor-pointer"
                  >
                    📦收起
                  </button>
                </div>
              )}
              <button
                type="button"
                data-testid="btn-home-reset"
                onClick={resetHomeLayout}
                className="w-full py-1 rounded-xl bg-white hover:bg-amber-100 border border-amber-300 text-[11px] font-bold text-amber-950 cursor-pointer"
              >
                🔄 重置为默认温馨布局（12件）
              </button>
            </div>

            {/* Furniture Catalog (24 items) */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-amber-950">
                  🪑 家具仓库与商店（共 {FURNITURE_CATALOG_V2.length} 件）
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {FURNITURE_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`furn-cat-${cat}`}
                    onClick={() => setFurnCat(cat)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                      furnCat === cat
                        ? 'bg-amber-400 border-amber-500 text-amber-950'
                        : 'bg-white border-amber-200 text-amber-900 hover:bg-amber-50'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="flex flex-col gap-1.5">
                {filteredFurniture.map((f) => {
                  const owned = ownedFurniture.includes(f.id);
                  return (
                    <div
                      key={f.id}
                      className="rounded-2xl bg-white/95 border border-amber-200 p-1.5 flex items-center gap-2"
                    >
                      <FurnitureThumb item={f} />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-extrabold text-amber-950 truncate">{f.name}</div>
                        <div className="text-[10px] text-amber-700 truncate">{f.desc}</div>
                      </div>
                      <button
                        type="button"
                        data-testid={`furn-buy-place-${f.id}`}
                        onClick={() => void buyOrPlaceFurniture(f.id)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border shrink-0 cursor-pointer ${
                          owned
                            ? 'bg-emerald-100 hover:bg-emerald-200 border-emerald-300 text-emerald-900'
                            : 'bg-amber-300 hover:bg-amber-400 border-amber-500 text-amber-950'
                        }`}
                      >
                        {owned ? '摆放' : `${f.price}🪙`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

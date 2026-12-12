import { useCallback, useEffect, useRef, useState } from 'react';
import { getDuckMeta } from '../constants/catalog';
import { DUCK_SKIN_V2_MAP } from '../constants/catalogV2';
import { drawCallDuck } from '../game/v2CanvasRenderer';
import { useGameStore } from '../store/useGameStore';
import { playSound } from '../utils/audio';
import { SkinCanvasPreview } from './SkinCanvasPreview';

interface FallingItem {
  x: number;
  y: number;
  vy: number;
  kind: 'bread' | 'parfait' | 'coin';
  points: number;
}

interface CatchPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  alpha: number;
}

const CANVAS_W = 540;
const CANVAS_H = 340;
const GAME_DURATION_SEC = 20;

export function MiniGameModal() {
  const user = useGameStore((s) => s.user);
  const leaderboard = useGameStore((s) => s.leaderboard);
  const submitMiniGameResult = useGameStore((s) => s.submitMiniGameResult);
  const setActiveModal = useGameStore((s) => s.setActiveModal);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const duckXRef = useRef(CANVAS_W / 2);
  const scoreRef = useRef(0);
  const itemsRef = useRef<FallingItem[]>([]);
  const popupsRef = useRef<CatchPopup[]>([]);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});

  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION_SEC);
  const [lastResult, setLastResult] = useState<{ score: number; rewardCoins: number; bestScore: number } | null>(null);
  const hasResultRef = useRef(false);

  const duckMeta = getDuckMeta(user.duck_id);

  const clearLoops = useCallback(() => {
    runningRef.current = false;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const drawBackdrop = (ctx: CanvasRenderingContext2D) => {
    const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    grad.addColorStop(0, '#bfe9ff');
    grad.addColorStop(0.58, '#e8f8ec');
    grad.addColorStop(1, '#bbf0b4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    // Soft warm sun glow
    const sunGlow = ctx.createRadialGradient(54, 46, 8, 54, 46, 56);
    sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.92)');
    sunGlow.addColorStop(0.45, 'rgba(254, 249, 195, 0.45)');
    sunGlow.addColorStop(1, 'rgba(254, 249, 195, 0)');
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(54, 46, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(54, 46, 17, 0, Math.PI * 2);
    ctx.fill();

    // Soft pastel clouds
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath();
    ctx.arc(140, 62, 18, 0, Math.PI * 2);
    ctx.arc(162, 55, 24, 0, Math.PI * 2);
    ctx.arc(186, 62, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(410, 50, 19, 0, Math.PI * 2);
    ctx.arc(432, 43, 24, 0, Math.PI * 2);
    ctx.arc(456, 50, 17, 0, Math.PI * 2);
    ctx.fill();

    // Rolling storybook background hills
    ctx.fillStyle = '#a7e69b';
    ctx.beginPath();
    ctx.ellipse(120, CANVAS_H - 40, 180, 48, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#96dc88';
    ctx.beginPath();
    ctx.ellipse(420, CANVAS_H - 38, 200, 54, 0, Math.PI, 0);
    ctx.fill();

    // Grass floor with sunlit top trim and wildflowers
    const grassGrad = ctx.createLinearGradient(0, CANVAS_H - 46, 0, CANVAS_H);
    grassGrad.addColorStop(0, '#82dc70');
    grassGrad.addColorStop(1, '#65c455');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, CANVAS_H - 46, CANVAS_W, 46);
    ctx.fillStyle = '#a7eb94';
    ctx.fillRect(0, CANVAS_H - 46, CANVAS_W, 4);

    const flowers: Array<[number, number, string]> = [
      [48, CANVAS_H - 22, '#fef08a'],
      [115, CANVAS_H - 14, '#fbcfe8'],
      [210, CANVAS_H - 28, '#ffffff'],
      [330, CANVAS_H - 18, '#fef08a'],
      [442, CANVAS_H - 26, '#fbcfe8'],
      [504, CANVAS_H - 15, '#ffffff'],
    ];
    for (const [fx, fy, color] of flowers) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(fx, fy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const v2DuckSkin = DUCK_SKIN_V2_MAP[user.duck_id];

  const drawDuckOnCanvas = useCallback(
    (ctx: CanvasRenderingContext2D, x: number, wobble = 0) => {
      if (v2DuckSkin) {
        drawCallDuck(ctx, x, CANVAS_H - 46, v2DuckSkin, {
          scale: 1.35,
          waddle: wobble,
          expr: 'happy',
          act: 'idle',
        });
        return;
      }
      const duckImg = imagesRef.current[duckMeta.asset];
      // Soft ground shadow under duck
      ctx.save();
      ctx.fillStyle = 'rgba(46, 98, 42, 0.22)';
      ctx.beginPath();
      ctx.ellipse(x, CANVAS_H - 24, 26, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(x, CANVAS_H - 54 + Math.sin(wobble) * 3);
      ctx.rotate(Math.sin(wobble) * 0.06);
      if (duckImg && duckImg.complete && duckImg.naturalWidth > 0) {
        ctx.drawImage(duckImg, -30, -40, 60, 74);
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    },
    [duckMeta.asset, v2DuckSkin]
  );

  const drawIdle = useCallback(
    (showHint = true) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawBackdrop(ctx);
      drawDuckOnCanvas(ctx, duckXRef.current, 0);
      if (showHint && !hasResultRef.current) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 253, 245, 0.88)';
        ctx.strokeStyle = '#e4c897';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(54, 108, CANVAS_W - 108, 42, 21);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#78350f';
        ctx.font = 'bold 15px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('移动鼠标或按 ← / → 方向键，帮柯尔鸭接住掉落美食！', CANVAS_W / 2, 134);
        ctx.restore();
      }
    },
    [drawDuckOnCanvas]
  );

  useEffect(() => {
    const urls = [
      duckMeta.asset,
      'assets/items/item_honey_bread.png',
      'assets/items/item_strawberry_parfait.png',
      'assets/items/item_gold_coin.png',
    ];
    for (const url of urls) {
      if (!imagesRef.current[url]) {
        const img = new Image();
        img.src = url;
        img.onload = () => {
          if (!runningRef.current) drawIdle();
        };
        imagesRef.current[url] = img;
      }
    }
    if (!runningRef.current) drawIdle();
  }, [duckMeta.asset, drawIdle]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keysRef.current.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      clearLoops();
    };
  }, [clearLoops]);

  const finishGame = useCallback(async () => {
    clearLoops();
    hasResultRef.current = true;
    setRunning(false);
    drawIdle(false);
    const finalScore = scoreRef.current;
    const res = await submitMiniGameResult(finalScore);
    setLastResult({ score: finalScore, rewardCoins: res.rewardCoins, bestScore: res.bestScore });
    drawIdle(false);
  }, [clearLoops, drawIdle, submitMiniGameResult]);

  const startGame = () => {
    clearLoops();
    hasResultRef.current = false;
    runningRef.current = true;
    scoreRef.current = 0;
    itemsRef.current = [];
    popupsRef.current = [];
    duckXRef.current = CANVAS_W / 2;
    setScore(0);
    setTimeLeft(GAME_DURATION_SEC);
    setLastResult(null);
    setRunning(true);
    playSound('click_pop');

    let remaining = GAME_DURATION_SEC;
    timerRef.current = window.setInterval(() => {
      remaining -= 1;
      setTimeLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        void finishGame();
      }
    }, 1000);

    let prev = performance.now();
    const loop = (now: number) => {
      if (!runningRef.current) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;

      if (keysRef.current.left) {
        duckXRef.current = Math.max(36, duckXRef.current - 360 * dt);
      }
      if (keysRef.current.right) {
        duckXRef.current = Math.min(CANVAS_W - 36, duckXRef.current + 360 * dt);
      }

      if (Math.random() < dt * 2.8) {
        const roll = Math.random();
        const kind: FallingItem['kind'] = roll < 0.45 ? 'bread' : roll < 0.8 ? 'parfait' : 'coin';
        itemsRef.current.push({
          x: 34 + Math.random() * (CANVAS_W - 68),
          y: -24,
          vy: 135 + Math.random() * 95,
          kind,
          points: kind === 'coin' ? 20 : kind === 'parfait' ? 15 : 10,
        });
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        drawBackdrop(ctx);
        drawDuckOnCanvas(ctx, duckXRef.current, now / 80);

        for (let i = itemsRef.current.length - 1; i >= 0; i -= 1) {
          const it = itemsRef.current[i];
          it.y += it.vy * dt;

          const assetUrl =
            it.kind === 'bread'
              ? 'assets/items/item_honey_bread.png'
              : it.kind === 'parfait'
              ? 'assets/items/item_strawberry_parfait.png'
              : 'assets/items/item_gold_coin.png';
          const img = imagesRef.current[assetUrl];
          if (img && img.complete && img.naturalWidth > 0) {
            ctx.drawImage(img, it.x - 19, it.y - 19, 38, 38);
          } else {
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(it.x, it.y, 14, 0, Math.PI * 2);
            ctx.fill();
          }

          if (Math.abs(it.x - duckXRef.current) < 42 && Math.abs(it.y - (CANVAS_H - 64)) < 36) {
            scoreRef.current += it.points;
            setScore(scoreRef.current);
            playSound('coin');
            const activeCount = popupsRef.current.length;
            const jitterX = ((activeCount % 3) - 1) * 24 + (Math.random() - 0.5) * 10;
            const staggerY = (activeCount % 3) * 18;
            popupsRef.current.push({
              x: Math.max(42, Math.min(CANVAS_W - 42, it.x + jitterX)),
              y: CANVAS_H - 88 - staggerY,
              text: `+${it.points}`,
              color: it.kind === "coin" ? "#d97706" : "#ea580c",
              alpha: 1,
            });
            itemsRef.current.splice(i, 1);
          } else if (it.y > CANVAS_H + 24) {
            itemsRef.current.splice(i, 1);
          }
        }

        for (let i = popupsRef.current.length - 1; i >= 0; i -= 1) {
          const pop = popupsRef.current[i];
          pop.y -= 48 * dt;
          pop.alpha -= 1.5 * dt;
          if (pop.alpha <= 0) {
            popupsRef.current.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = Math.max(0, pop.alpha);
          ctx.font = '800 18px "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#ffffff';
          ctx.strokeText(pop.text, pop.x, pop.y);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
          ctx.restore();
        }
      }

      rafRef.current = window.requestAnimationFrame(loop);
    };

    rafRef.current = window.requestAnimationFrame(loop);
  };

  const handlePointerMove = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = CANVAS_W / rect.width;
    duckXRef.current = Math.max(36, Math.min(CANVAS_W - 36, (clientX - rect.left) * ratio));
  };

  const estimatedCoins = Math.max(15, Math.min(300, Math.round(score * 0.6)));

  return (
    <div
      data-testid="modal-minigame"
      className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="wood-card modal-pop rounded-3xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-purple-100 via-fuchsia-50 to-pink-100 border-b-2 border-amber-200 flex items-center justify-between">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-amber-950">🎮 欢乐游乐场 · 鸭鸭接美食</h2>
            <p className="text-xs text-amber-800">20 秒限时挑战，帮柯尔鸭接住掉落的美食与金币，刷新好友排行榜！</p>
          </div>
          <button
            type="button"
            data-testid="close-modal"
            onClick={() => {
              clearLoops();
              playSound('click_pop');
              setActiveModal(null);
            }}
            className="w-8 h-8 rounded-full bg-white hover:bg-purple-200 border border-amber-300 text-amber-950 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto custom-scroll grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Left Game Canvas */}
          <div className="lg:col-span-2 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="bg-amber-50 border-2 border-amber-300 rounded-full px-3.5 py-1 text-xs sm:text-sm font-bold text-amber-950">
                ⭐ 得分：<span data-testid="mg-score" className="text-amber-600">{score}</span>
              </div>
              <div className="bg-sky-50 border-2 border-sky-300 rounded-full px-3.5 py-1 text-xs sm:text-sm font-bold text-amber-950">
                ⏱️ 剩余时间：<span data-testid="mg-time" className="text-sky-700">{timeLeft}</span> 秒
              </div>
              <div className="bg-yellow-50 border-2 border-yellow-300 rounded-full px-3.5 py-1 text-xs sm:text-sm font-bold text-amber-950">
                🪙 预计奖励：+{estimatedCoins}
              </div>
            </div>

            <div className="relative rounded-2xl overflow-hidden border-2 border-amber-300 shadow-inner bg-sky-100">
              <canvas
                ref={canvasRef}
                width={CANVAS_W}
                height={CANVAS_H}
                data-testid="mg-canvas"
                onMouseMove={(e) => handlePointerMove(e.clientX)}
                onTouchMove={(e) => {
                  if (e.touches[0]) handlePointerMove(e.touches[0].clientX);
                }}
                className="w-full h-auto block cursor-ew-resize"
              />
              {lastResult && !running && (
                <div
                  data-testid="mg-result-banner"
                  className="absolute inset-0 bg-amber-950/28 backdrop-blur-[2px] flex items-center justify-center p-4"
                >
                  <div className="glass-panel modal-pop rounded-3xl px-7 py-5 text-center space-y-2 shadow-xl">
                    <div className="text-lg font-extrabold text-amber-950">🏆 本局结算完成！</div>
                    <div className="text-sm font-extrabold text-amber-800 tabular-nums">
                      得分 {lastResult.score} · 最高纪录 {lastResult.bestScore}
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-xs sm:text-sm font-extrabold text-emerald-700">
                      🪙 获得奖励 +{lastResult.rewardCoins} 金币 · 柯尔鸭心情 +10
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-amber-800">提示：支持鼠标左右移动或键盘 A/D、←/→ 控制柯尔鸭</span>
              <button
                type="button"
                data-testid="btn-start-minigame"
                onClick={startGame}
                className="btn-cute px-6 py-2 rounded-full bg-amber-400 hover:bg-amber-300 border border-amber-500 text-amber-950 text-sm font-bold cursor-pointer shrink-0"
              >
                {running ? '重新开始' : lastResult ? '再来一局' : '开始游戏'}
              </button>
            </div>
          </div>

          {/* Right Friends Leaderboard */}
          <div className="bg-amber-50/90 rounded-2xl border-2 border-amber-200 p-3.5 flex flex-col">
            <div className="text-sm font-bold text-amber-950 text-center pb-2 mb-2 border-b border-amber-200">
              👑 好友排行榜
            </div>
            <div data-testid="mg-leaderboard" className="space-y-2 overflow-y-auto custom-scroll flex-1">
              {leaderboard.length === 0 ? (
                <div className="text-xs text-amber-700 text-center py-6">
                  快玩一局创造你的第一个高分纪录吧！
                </div>
              ) : (
                leaderboard.map((entry, idx) => {
                  const isMe = entry.userId === user.id;
                  return (
                    <div
                      key={entry.userId}
                      className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 border ${
                        isMe ? 'bg-amber-100 border-amber-400' : 'bg-white border-amber-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400 text-amber-950'
                              : idx === 1
                              ? 'bg-slate-300 text-slate-800'
                              : idx === 2
                              ? 'bg-orange-300 text-orange-950'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <SkinCanvasPreview pool="avatar" skinId={entry.avatar_id} width={32} height={32} />
                        <span className="text-xs font-bold text-amber-950 truncate">
                          {entry.nickname}
                          {isMe ? ' (我)' : ''}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-amber-800 shrink-0">
                        {entry.best_score} 分
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

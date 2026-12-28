import React, { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { drawWithDirectionalBlur } from '../utils/motionBlur';
import { drawHatchRect, sketchRect } from '../utils/sketchDraw';
import { getTargetCanvasDpr, isHardcoreMode, subscribeHardcoreMode } from '../utils/theme';

interface LoadingScreenProps {
  onComplete: () => void;
  onBackToMenu: () => void;
  slowerSpeed?: boolean;
}

// All 29 letters of the Vietnamese alphabet
const VN_ALPHABET_29 = [
  'a', 'ă', 'â', 'b', 'c', 'd', 'đ',
  'e', 'ê', 'g', 'h', 'i', 'k', 'l',
  'm', 'n', 'o', 'ô', 'ơ', 'p', 'q',
  'r', 's', 't', 'u', 'ư', 'v', 'x', 'y',
] as const;

interface BouncingBlock {
  char: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  seed: number;
  hitFlash: number;
  spawnDelay: number;
  spawnScale: number;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createBouncingBlocks(
  width: number,
  height: number,
  tileSize: number,
  depth: number,
  speedScale: number
): BouncingBlock[] {
  const shuffledChars = shuffleArray(VN_ALPHABET_29);
  const count = shuffledChars.length;
  const totalH = tileSize + depth;
  const pad = 12;
  const minX = pad;
  const maxX = Math.max(minX, width - pad - tileSize);
  const minY = pad;
  const maxY = Math.max(minY, height - pad - totalH);

  // Build shuffled fallback grid slots in case viewport is very tight
  const cols = Math.max(1, Math.ceil(Math.sqrt((count * width) / Math.max(1, height))));
  const rows = Math.ceil(count / cols);
  const usableW = Math.max(1, maxX - minX);
  const usableH = Math.max(1, maxY - minY);
  const cellW = cols > 1 ? usableW / (cols - 1) : 0;
  const cellH = rows > 1 ? usableH / (rows - 1) : 0;
  const gridSlots = shuffleArray(
    Array.from({ length: cols * rows }, (_, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        x: Math.max(minX, Math.min(maxX, minX + col * cellW + (Math.random() - 0.5) * Math.min(20, cellW * 0.25))),
        y: Math.max(minY, Math.min(maxY, minY + row * cellH + (Math.random() - 0.5) * Math.min(20, cellH * 0.25))),
      };
    })
  );

  const minCenterDist = tileSize * 1.15;
  const minCenterDistSq = minCenterDist * minCenterDist;
  const placed: { cx: number; cy: number }[] = [];
  let fallbackIdx = 0;

  return shuffledChars.map((char, idx) => {
    let x = minX;
    let y = minY;
    let found = false;

    for (let attempt = 0; attempt < 90; attempt++) {
      const candX = minX + Math.random() * Math.max(0, maxX - minX);
      const candY = minY + Math.random() * Math.max(0, maxY - minY);
      const cx = candX + tileSize * 0.5;
      const cy = candY + totalH * 0.5;
      const overlaps = placed.some((p) => {
        const dx = p.cx - cx;
        const dy = p.cy - cy;
        return dx * dx + dy * dy < minCenterDistSq;
      });
      if (!overlaps) {
        x = candX;
        y = candY;
        found = true;
        break;
      }
    }

    if (!found) {
      while (fallbackIdx < gridSlots.length) {
        const slot = gridSlots[fallbackIdx++];
        const cx = slot.x + tileSize * 0.5;
        const cy = slot.y + totalH * 0.5;
        const overlaps = placed.some((p) => {
          const dx = p.cx - cx;
          const dy = p.cy - cy;
          return dx * dx + dy * dy < (tileSize * 0.95) ** 2;
        });
        if (!overlaps || fallbackIdx >= gridSlots.length) {
          x = slot.x;
          y = slot.y;
          break;
        }
      }
    }

    placed.push({ cx: x + tileSize * 0.5, cy: y + totalH * 0.5 });

    // Random diagonal DVD angle avoiding flat horizontal/vertical trajectories
    const quad = Math.floor(Math.random() * 4);
    const angle = quad * (Math.PI / 2) + 0.28 + Math.random() * (Math.PI / 2 - 0.56);
    const speed = (88 + Math.random() * 52) * speedScale;

    return {
      char,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      seed: Math.floor(Math.random() * 100000) + idx * 37,
      hitFlash: 0,
      spawnDelay: Math.random() * 0.24,
      spawnScale: 0,
    };
  });
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  onComplete,
  onBackToMenu,
  slowerSpeed = false,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const doneRef = useRef(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Brief reading timer before entering the game
  useEffect(() => {
    doneRef.current = false;
    const baseMs = prefersReducedMotion ? 1800 : 3400;
    const durationMs = slowerSpeed ? Math.round(baseMs / 0.62) : baseMs;
    const doneTimer = window.setTimeout(() => {
      if (doneRef.current) return;
      doneRef.current = true;
      onComplete();
    }, durationMs);

    return () => {
      window.clearTimeout(doneTimer);
    };
  }, [onComplete, prefersReducedMotion, slowerSpeed]);

  // 29 bouncing DVD letter blocks with wall reflections & elastic block-to-block collisions
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const container = rootRef.current;
    const speedScale = (prefersReducedMotion ? 0.22 : 1) * (slowerSpeed ? 0.62 : 1);
    let viewW = Math.max(1, container?.clientWidth || window.innerWidth);
    let viewH = Math.max(1, container?.clientHeight || window.innerHeight);
    let dpr = getTargetCanvasDpr();

    const computeSize = (w: number, h: number) => {
      const s = Math.max(36, Math.min(50, Math.round(Math.min(w, h) / 14.5)));
      const d = Math.round(s * 0.2);
      return { tileSize: s, depth: d, totalH: s + d };
    };

    let { tileSize, depth, totalH } = computeSize(viewW, viewH);

    const applyCanvasSize = () => {
      viewW = Math.max(1, container?.clientWidth || window.innerWidth);
      viewH = Math.max(1, container?.clientHeight || window.innerHeight);
      dpr = getTargetCanvasDpr();
      canvas.width = Math.max(1, Math.floor(viewW * dpr));
      canvas.height = Math.max(1, Math.floor(viewH * dpr));
      canvas.style.width = `${viewW}px`;
      canvas.style.height = `${viewH}px`;
      ({ tileSize, depth, totalH } = computeSize(viewW, viewH));
    };

    applyCanvasSize();
    const blocks = createBouncingBlocks(viewW, viewH, tileSize, depth, speedScale);

    const handleResize = () => {
      applyCanvasSize();
      for (const b of blocks) {
        b.x = Math.max(0, Math.min(viewW - tileSize, b.x));
        b.y = Math.max(0, Math.min(viewH - totalH, b.y));
      }
    };
    window.addEventListener('resize', handleResize);
    const unsubHardcore = subscribeHardcoreMode(handleResize);
    const ro =
      typeof ResizeObserver !== 'undefined' && container
        ? new ResizeObserver(handleResize)
        : null;
    if (container && ro) ro.observe(container);

    const minSpeed = 72 * speedScale;
    const maxSpeed = 148 * speedScale;
    const startTime = performance.now();
    let lastTime = startTime;
    let rafId = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      const elapsedSec = (now - startTime) / 1000;
      lastTime = now;

      const maxX = Math.max(0, viewW - tileSize);
      const maxY = Math.max(0, viewH - totalH);

      // 1. Move & bounce off viewport edges (DVD screensaver style)
      for (const b of blocks) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.x <= 0) {
          b.x = 0;
          b.vx = Math.abs(b.vx);
          b.hitFlash = 1;
        } else if (b.x >= maxX) {
          b.x = maxX;
          b.vx = -Math.abs(b.vx);
          b.hitFlash = 1;
        }

        if (b.y <= 0) {
          b.y = 0;
          b.vy = Math.abs(b.vy);
          b.hitFlash = 1;
        } else if (b.y >= maxY) {
          b.y = maxY;
          b.vy = -Math.abs(b.vy);
          b.hitFlash = 1;
        }

        if (b.hitFlash > 0) {
          b.hitFlash = Math.max(0, b.hitFlash - dt * 4.5);
        }

        if (elapsedSec >= b.spawnDelay && b.spawnScale < 1) {
          b.spawnScale = Math.min(1, b.spawnScale + dt * 5.2);
        }
      }

      // 2. Elastic block-to-block collisions (swap normal velocity & separate so they redirect cleanly)
      const minDist = tileSize * 1.06;
      const minDistSq = minDist * minDist;

      for (let i = 0; i < blocks.length; i++) {
        const a = blocks[i];
        const acx = a.x + tileSize * 0.5;
        const acy = a.y + totalH * 0.5;

        for (let j = i + 1; j < blocks.length; j++) {
          const b = blocks[j];
          const bcx = b.x + tileSize * 0.5;
          const bcy = b.y + totalH * 0.5;

          const dx = bcx - acx;
          const dy = bcy - acy;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDistSq) {
            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dist > 0.001 ? dx / dist : 1;
            const ny = dist > 0.001 ? dy / dist : 0;

            const overlap = (minDist - dist) * 0.5;
            a.x = Math.max(0, Math.min(maxX, a.x - nx * overlap));
            a.y = Math.max(0, Math.min(maxY, a.y - ny * overlap));
            b.x = Math.max(0, Math.min(maxX, b.x + nx * overlap));
            b.y = Math.max(0, Math.min(maxY, b.y + ny * overlap));

            const dvx = a.vx - b.vx;
            const dvy = a.vy - b.vy;
            const relNormal = dvx * nx + dvy * ny;

            if (relNormal > 0) {
              a.vx -= relNormal * nx;
              a.vy -= relNormal * ny;
              b.vx += relNormal * nx;
              b.vy += relNormal * ny;

              a.hitFlash = 1;
              b.hitFlash = 1;
            }
          }
        }
      }

      // 3. Keep speeds steady in DVD range so no block ever stalls
      for (const b of blocks) {
        const spd = Math.hypot(b.vx, b.vy);
        if (spd < 0.001) {
          b.vx = minSpeed * 0.707;
          b.vy = minSpeed * 0.707;
        } else if (spd < minSpeed) {
          const k = minSpeed / spd;
          b.vx *= k;
          b.vy *= k;
        } else if (spd > maxSpeed) {
          const k = maxSpeed / spd;
          b.vx *= k;
          b.vy *= k;
        }
      }

      // 4. Draw all 29 monochrome 2.5D hand-drawn letter blocks
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = !isHardcoreMode();
      ctx.clearRect(0, 0, viewW, viewH);

      const fontSize = Math.round(tileSize * 0.56);

      for (const b of blocks) {
        if (b.spawnScale <= 0.01) continue;
        const bx = b.x;
        const by = b.y;
        const strokeWidth = 1.6 + b.hitFlash * 0.9;
        const popEase = 1 - Math.pow(1 - b.spawnScale, 2.2);
        const bcx = bx + tileSize * 0.5;
        const bcy = by + totalH * 0.5;
        const spd = Math.hypot(b.vx, b.vy);
        const blurPx = prefersReducedMotion
          ? 0
          : Math.min(4.2, Math.max(0, (spd - 52) / 36));

        // Soft cast shadow directly below block (unblurred on floor)
        ctx.save();
        if (popEase < 0.999) {
          ctx.globalAlpha = Math.min(1, popEase * 1.15);
        }
        ctx.fillStyle = `rgba(38, 24, 16, ${(0.08 + b.hitFlash * 0.06).toFixed(3)})`;
        ctx.fillRect(bx + 2, by + tileSize + depth - 1, tileSize - 1, 4);
        ctx.restore();

        drawWithDirectionalBlur(ctx, bcx, bcy, b.vx, b.vy, blurPx, dpr, (targetCtx) => {
          targetCtx.save();
          if (popEase < 0.999) {
            targetCtx.globalAlpha = Math.min(1, popEase * 1.15);
            targetCtx.translate(bcx, bcy);
            targetCtx.scale(0.35 + 0.65 * popEase, 0.35 + 0.65 * popEase);
            targetCtx.translate(-bcx, -bcy);
          }

          // 2.5D hatched bottom depth slab
          targetCtx.fillStyle = '#fffef8';
          targetCtx.fillRect(bx, by + tileSize, tileSize, depth);
          drawHatchRect(
            targetCtx,
            bx,
            by + tileSize,
            tileSize,
            depth,
            5,
            b.seed + 3,
            `rgba(38, 24, 16, ${(0.24 + b.hitFlash * 0.22).toFixed(3)})`
          );
          targetCtx.strokeStyle = `rgba(38, 24, 16, ${(0.42 + b.hitFlash * 0.35).toFixed(3)})`;
          targetCtx.lineWidth = strokeWidth;
          sketchRect(targetCtx, bx, by + tileSize, tileSize, depth, b.seed + 7, 0.55, false);

          // White top face
          targetCtx.fillStyle = '#fffef8';
          targetCtx.fillRect(bx, by, tileSize, tileSize);
          targetCtx.strokeStyle = `rgba(38, 24, 16, ${(0.5 + b.hitFlash * 0.45).toFixed(3)})`;
          targetCtx.lineWidth = strokeWidth;
          sketchRect(targetCtx, bx, by, tileSize, tileSize, b.seed, 0.65, false);

          // Lowered Mynerve letter glyph
          targetCtx.font = `400 ${fontSize}px "Mynerve", cursive`;
          targetCtx.textAlign = 'center';
          targetCtx.textBaseline = 'middle';
          targetCtx.fillStyle = `rgba(38, 24, 16, ${(0.68 + b.hitFlash * 0.32).toFixed(3)})`;
          targetCtx.fillText(b.char, bx + tileSize / 2, by + tileSize / 2 + 3.5);
          targetCtx.restore();
        });
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      unsubHardcore();
      ro?.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [prefersReducedMotion, slowerSpeed]);

  return (
    <motion.div
      ref={rootRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.2 : 0.55, ease: 'easeInOut' }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 z-[45] bg-[#fffef8] text-[#261810] flex flex-col items-center justify-center px-6 sm:px-14 select-none overflow-hidden"
    >
      {/* Full-stage 29 Vietnamese letter blocks bouncing DVD-style */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
      />

      <button
        type="button"
        aria-label="quay về menu"
        title="quay về menu"
        onClick={() => {
          if (doneRef.current) return;
          doneRef.current = true;
          onBackToMenu();
        }}
        className="fixed top-4 left-4 z-20 w-11 h-11 flex items-center justify-center rounded-full bg-[#fffef8]/85 text-[#261810]/70 hover:text-[#261810] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-5 h-5" />
      </button>

      {/* Center fact text kept cleanly legible above bouncing blocks */}
      <div className="relative z-10 w-full max-w-xl flex flex-col items-center text-center bg-[#fffef8]/88 backdrop-blur-[2px] px-6 py-5 sm:px-9 sm:py-6 rounded-2xl">
        <p className="text-base sm:text-lg leading-relaxed text-[#312016] max-w-lg text-balance">
          <strong className="text-[#4a3324]">fact: </strong>
          tiếng việt có khoảng{' '}
          <strong>
            <span className="font-num">18</span> đến <span className="font-num">19</span> nghìn
          </strong>{' '}
          tổ hợp âm tiết, nhưng trong đó chỉ có{' '}
          <strong>
            hơn <span className="font-num">6</span> nghìn (~<span className="font-num">1</span>/
            <span className="font-num">3</span>)
          </strong>{' '}
          là có nghĩa và được sử dụng.
        </p>
      </div>
    </motion.div>
  );
};

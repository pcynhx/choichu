import React, { useEffect, useRef } from 'react';
import { isMobilePerformanceMode } from '../utils/theme';

const W = 214;
const H = 120;

interface AnalogStaticOverlayProps {
  /** Optional element to apply subtle 1-2 frame horizontal VHS sync jitter during tape hiccups */
  stageRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Authentic VHS / CRT analog horror overlay.
 * Renders low-resolution pixelated luminance snow, codec/VHS macroblock smears,
 * horizontal tape-dropout comets, bottom VHS head-switching noise, sporadic rolling
 * tracking tear bands with faint chroma bleed, and micro sync jitter on the stage.
 */
export const AnalogStaticOverlay: React.FC<AnalogStaticOverlayProps> = ({ stageRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    canvas.width = W;
    canvas.height = H;

    const img = ctx.createImageData(W, H);
    const data = img.data;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = isMobilePerformanceMode();
    const frameIntervalMs = mobile ? 95 : 54; // ~10.5fps mobile, ~18.5fps desktop

    let rafId = 0;
    let lastDraw = 0;
    let tearUntil = 0;
    let tearY = 0;
    let tearH = 0;
    let nextTearAt = performance.now() + 1800 + Math.random() * 2600;
    let jitterTimeout: number | null = null;

    // Fast xorshift32 PRNG
    let seed = (Date.now() ^ 0x85ebca6b) >>> 0;
    const rand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };

    const triggerStageHiccup = (durationMs: number) => {
      const el = stageRef?.current;
      if (!el || reducedMotion) return;
      const dx = (rand() < 0.5 ? -1 : 1) * (1.0 + rand() * 2.4);
      const skew = (rand() - 0.5) * 0.35;
      el.style.filter = `contrast(1.14) brightness(${0.9 + rand() * 0.08}) saturate(0.76)`;
      el.style.marginLeft = `${dx.toFixed(1)}px`;
      el.style.marginRight = `${(-dx).toFixed(1)}px`;
      if (skew !== 0 && !mobile) {
        // Use outline-free horizontal jitter only so rotated portrait stage transform is never overwritten
        el.dataset.vhsHiccup = 'true';
      }
      if (jitterTimeout !== null) window.clearTimeout(jitterTimeout);
      jitterTimeout = window.setTimeout(() => {
        if (!el) return;
        el.style.filter = '';
        el.style.marginLeft = '';
        el.style.marginRight = '';
        delete el.dataset.vhsHiccup;
        jitterTimeout = null;
      }, durationMs);
    };

    const drawFrame = (now: number) => {
      const inTear = !reducedMotion && now < tearUntil;
      if (!reducedMotion && !inTear && now >= nextTearAt) {
        const dur = 110 + rand() * 230;
        tearUntil = now + dur;
        tearH = 4 + ((rand() * 13) | 0);
        tearY = 4 + ((rand() * (H - tearH - 10)) | 0);
        nextTearAt = tearUntil + 2200 + rand() * 4400;
        if (rand() < 0.72) {
          triggerStageHiccup(55 + rand() * 90);
        }
      }

      // 1) Low-res pixelated VHS luminance snow & subtle ordered dither
      for (let y = 0; y < H; y++) {
        const rowDim = (y & 1) === 0 ? 1 : 0.82;
        const inTearRow = inTear && y >= tearY && y < tearY + tearH;
        const rowOffset = y * W * 4;

        const tearDist = inTearRow
          ? Math.sin(((y - tearY) / Math.max(1, tearH)) * Math.PI)
          : 0;

        for (let x = 0; x < W; x++) {
          const i = rowOffset + x * 4;
          const n = rand();

          if (inTearRow) {
            // Softened smeared static with subtle magenta/cyan chroma bleed
            const bandNoise = n * 255;
            if (bandNoise > 120) {
              const chroma = rand();
              if (chroma < 0.15) {
                data[i] = 225;
                data[i + 1] = 148;
                data[i + 2] = 166;
                data[i + 3] = Math.min(255, (42 + 72 * tearDist) | 0);
              } else if (chroma < 0.24) {
                data[i] = 160;
                data[i + 1] = 212;
                data[i + 2] = 224;
                data[i + 3] = Math.min(255, (34 + 54 * tearDist) | 0);
              } else {
                const luma = (172 + rand() * 83) | 0;
                data[i] = luma;
                data[i + 1] = luma - 4;
                data[i + 2] = luma - 6;
                data[i + 3] = Math.min(255, (38 + 80 * tearDist * rand()) | 0);
              }
            } else {
              data[i] = 8;
              data[i + 1] = 6;
              data[i + 2] = 7;
              data[i + 3] = Math.min(255, (32 + 68 * tearDist * rand()) | 0);
            }
          } else {
            // Subtle VHS luminance grain + faint pixel-dither texture
            const checker = ((x ^ y) & 1) === 0;
            if (n < 0.16) {
              const bright = n < 0.068;
              if (bright) {
                const luma = (182 + rand() * 72) | 0;
                data[i] = luma;
                data[i + 1] = luma - 4;
                data[i + 2] = luma - 6;
                data[i + 3] = (8 + rand() * 14 * rowDim) | 0;
              } else {
                data[i] = 0;
                data[i + 1] = 0;
                data[i + 2] = 0;
                data[i + 3] = (10 + rand() * 18 * rowDim) | 0;
              }
            } else if (checker && (y & 2) === 0) {
              data[i] = 0;
              data[i + 1] = 0;
              data[i + 2] = 0;
              data[i + 3] = 4;
            } else {
              data[i + 3] = 0;
            }
          }
        }
      }

      // 2) Low-bitrate compression / VHS macroblock smear artifacts
      const blockCount = inTear ? 8 + ((rand() * 6) | 0) : 1 + ((rand() * 3) | 0);
      for (let b = 0; b < blockCount; b++) {
        const bw = 4 + ((rand() * (inTear ? 12 : 7)) | 0);
        const bh = 2 + ((rand() * 3) | 0);
        const bx = ((rand() * (W / 4)) | 0) * 4;
        const by =
          inTear && rand() < 0.55
            ? Math.min(H - bh, Math.max(0, tearY + ((rand() * Math.max(1, tearH - bh)) | 0)))
            : ((rand() * (H / 2)) | 0) * 2;
        const darkBlock = rand() < 0.45;
        const chromaTint = !darkBlock && rand() < 0.35;
        const ba = (inTear ? 18 + rand() * 34 : 8 + rand() * 14) | 0;
        const rCol = darkBlock ? 6 : chromaTint ? 215 : 196;
        const gCol = darkBlock ? 4 : chromaTint ? 145 : 192;
        const bCol = darkBlock ? 5 : chromaTint ? 160 : 190;
        for (let py = by; py < Math.min(H, by + bh); py++) {
          for (let px = bx; px < Math.min(W, bx + bw); px++) {
            const idx = (py * W + px) * 4;
            data[idx] = rCol;
            data[idx + 1] = gCol;
            data[idx + 2] = bCol;
            data[idx + 3] = Math.max(data[idx + 3], ba);
          }
        }
      }

      // 3) Subtle VHS horizontal dropout comets
      const cometCount = inTear ? 4 + ((rand() * 4) | 0) : 1 + ((rand() * 2) | 0);
      for (let c = 0; c < cometCount; c++) {
        const y = inTear && rand() < 0.6
          ? Math.min(H - 1, Math.max(0, tearY + ((rand() * tearH) | 0)))
          : (rand() * H) | 0;
        const startX = (rand() * W * 0.9) | 0;
        const len = inTear ? 10 + ((rand() * 42) | 0) : 4 + ((rand() * 18) | 0);
        const endX = Math.min(W, startX + len);
        const isDark = rand() < 0.28;
        const baseAlpha = inTear ? 90 : 54;
        for (let x = startX; x < endX; x++) {
          const t = 1 - (x - startX) / Math.max(1, len);
          const idx = (y * W + x) * 4;
          const a = (baseAlpha * t * (0.75 + 0.25 * rand())) | 0;
          if (isDark) {
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
            data[idx + 3] = Math.max(data[idx + 3], a);
          } else {
            const v = (210 + rand() * 45) | 0;
            data[idx] = v;
            data[idx + 1] = v - 6;
            data[idx + 2] = v - 8;
            data[idx + 3] = Math.max(data[idx + 3], a);
          }
        }
      }

      // 4) Softened bottom VHS head-switching noise ribbon
      const headH = inTear ? 5 : 3;
      const headShift = (rand() * 12) | 0;
      for (let dy = 0; dy < headH; dy++) {
        const y = H - 1 - dy;
        const fade = 1 - dy / headH;
        let streakVal = 128;
        let streakAlpha = 0;
        for (let x = 0; x < W; x++) {
          if ((x + headShift + dy * 2) % (2 + ((rand() * 3) | 0)) === 0) {
            const r = rand();
            if (r < 0.45) {
              streakVal = (195 + rand() * 60) | 0;
              streakAlpha = (52 + rand() * 65) * fade;
            } else if (r < 0.78) {
              streakVal = (8 + rand() * 35) | 0;
              streakAlpha = (55 + rand() * 55) * fade;
            } else {
              streakAlpha = 10 * fade;
            }
          }
          const idx = (y * W + x) * 4;
          data[idx] = streakVal;
          data[idx + 1] = streakVal > 120 ? streakVal - 5 : streakVal;
          data[idx + 2] = streakVal > 120 ? streakVal - 7 : streakVal;
          data[idx + 3] = Math.max(data[idx + 3], Math.min(255, streakAlpha | 0));
        }
      }

      ctx.putImageData(img, 0, 0);

      // Subtle CRT phosphor flicker
      if (!reducedMotion) {
        const flick = inTear ? 0.025 + rand() * 0.03 : rand() < 0.2 ? rand() * 0.014 : 0;
        if (flick > 0) {
          ctx.fillStyle = rand() < 0.65
            ? `rgba(0, 0, 0, ${flick})`
            : `rgba(255, 240, 236, ${flick * 0.75})`;
          ctx.fillRect(0, 0, W, H);
        }
      }
    };

    drawFrame(performance.now());
    if (reducedMotion) return;

    const tick = (now: number) => {
      if (now - lastDraw >= frameIntervalMs) {
        lastDraw = now;
        drawFrame(now);
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (jitterTimeout !== null) window.clearTimeout(jitterTimeout);
      const el = stageRef?.current;
      if (el) {
        el.style.filter = '';
        el.style.marginLeft = '';
        el.style.marginRight = '';
        delete el.dataset.vhsHiccup;
      }
    };
  }, [stageRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="analog-static-canvas pointer-events-none fixed inset-0 z-[901] w-full h-full"
    />
  );
};

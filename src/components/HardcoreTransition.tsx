import React, { useEffect, useRef, useState } from 'react';
import { soundFX } from '../utils/sound';
import { getStageSize } from '../utils/viewport';

interface HardcoreTransitionProps {
  active: boolean;
  origin: { x: number; y: number } | null;
  onApplyTheme?: () => void;
  onComplete: () => void;
}

const SCARY_LINE = 'đã bảo là đừng có tắt rồi mà...!';

interface GlitchRect {
  x: number;
  y: number;
  w: number;
  h: number;
  delay: number;
}

function buildGlitchRects(vw: number, vh: number, ox: number, oy: number): GlitchRect[] {
  const rects: GlitchRect[] = [];
  const maxDist = Math.max(
    Math.hypot(ox, oy),
    Math.hypot(vw - ox, oy),
    Math.hypot(ox, vh - oy),
    Math.hypot(vw - ox, vh - oy)
  );

  // Deterministic pseudo-random generator
  let seed = 133791;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Start directly over the clicked toggle button
  rects.push({
    x: ox - 46,
    y: oy - 26,
    w: 92,
    h: 52,
    delay: 0,
  });

  // Grid cells filled with organic expanding delay from (ox, oy)
  const cols = 14;
  const rows = 9;
  const cellW = vw / cols;
  const cellH = vh / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = (c + 0.5) * cellW;
      const cy = (r + 0.5) * cellH;
      const dist = Math.hypot(cx - ox, cy - oy) / (maxDist || 1);
      const jitter = (rand() - 0.5) * 0.24;
      const delay = Math.max(0.04, Math.min(1.85, (dist + jitter) * 1.68));
      const padX = cellW * (0.16 + rand() * 0.36);
      const padY = cellH * (0.16 + rand() * 0.36);
      rects.push({
        x: c * cellW - padX * 0.5,
        y: r * cellH - padY * 0.5,
        w: cellW + padX,
        h: cellH + padY,
        delay,
      });
    }
  }

  // Extra jagged horizontal error bars for corrupted screen feel
  for (let i = 0; i < 42; i++) {
    const cx = rand() * vw;
    const cy = rand() * vh;
    const dist = Math.hypot(cx - ox, cy - oy) / (maxDist || 1);
    const w = 60 + rand() * (vw * 0.42);
    const h = 10 + rand() * 44;
    rects.push({
      x: cx - w * 0.5,
      y: cy - h * 0.5,
      w,
      h,
      delay: Math.max(0.06, Math.min(1.9, dist * 1.55 + rand() * 0.25)),
    });
  }

  rects.sort((a, b) => a.delay - b.delay);
  return rects;
}

export const HardcoreTransition: React.FC<HardcoreTransitionProps> = ({
  active,
  origin,
  onApplyTheme,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onApplyThemeRef = useRef(onApplyTheme);
  onApplyThemeRef.current = onApplyTheme;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [phase, setPhase] = useState<'spread' | 'text'>('spread');
  const [visibleChars, setVisibleChars] = useState(0);
  const [glitchFlash, setGlitchFlash] = useState(false);
  const [jitter, setJitter] = useState({ x: 0, y: 0, skew: 0 });
  const [tearSlice, setTearSlice] = useState<{ top: number; height: number; offsetX: number } | null>(null);

  useEffect(() => {
    if (!active) return;

    setPhase('spread');
    setVisibleChars(0);
    setGlitchFlash(false);
    setJitter({ x: 0, y: 0, skew: 0 });
    setTearSlice(null);

    const { width: vw, height: vh } = getStageSize();
    const ox = origin?.x ?? vw * 0.5;
    const oy = origin?.y ?? vh * 0.5;
    const rects = buildGlitchRects(vw, vh, ox, oy);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    if (canvas && ctx) {
      // Crisp 1x geometric glitch rects render fast and sharp without stutter
      canvas.width = vw;
      canvas.height = vh;
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
    }

    // Block all keyboard shortcuts during cutscene
    const blockEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener('keydown', blockEvent, true);
    window.addEventListener('wheel', blockEvent, { capture: true, passive: false });

    const startTime = performance.now();
    let drawnCount = 0;
    let lastSoundTime = 0;
    let rafId = 0;
    const timers: number[] = [];
    let cancelled = false;
    let twitchIntervalId = 0;

    soundFX.playHardcoreGlitch(1.2);

    const startTextSequence = () => {
      if (cancelled) return;
      setPhase('text');

      // Apply dark hardcore mode immediately behind the opaque black curtain (zero delay, no flash of old menu)
      onApplyThemeRef.current?.();

      // Independent erratic horror twitching & tear-slice hiccups while text is onscreen
      twitchIntervalId = window.setInterval(() => {
        if (cancelled) return;
        const r = Math.random();
        if (r < 0.24) {
          setJitter({
            x: (Math.random() - 0.5) * 26,
            y: (Math.random() - 0.5) * 14,
            skew: (Math.random() - 0.5) * 18,
          });
          setTearSlice({
            top: Math.round(18 + Math.random() * 60),
            height: Math.round(5 + Math.random() * 18),
            offsetX: Math.round((Math.random() - 0.5) * 44),
          });
          if (r < 0.08) {
            setGlitchFlash(true);
            timers.push(
              window.setTimeout(() => {
                if (!cancelled) setGlitchFlash(false);
              }, 48 + Math.random() * 45)
            );
          }
        } else if (r < 0.48) {
          setJitter({
            x: (Math.random() - 0.5) * 5,
            y: (Math.random() - 0.5) * 4,
            skew: (Math.random() - 0.5) * 4,
          });
          setTearSlice(null);
        } else {
          setJitter({ x: 0, y: 0, skew: 0 });
          setTearSlice(null);
        }
      }, 75);

      const chars = Array.from(SCARY_LINE);
      let cursor = 0;

      const step = () => {
        if (cancelled) return;
        // Erratic bursts of 1–3 chars with scary micro-freezes
        const burst = Math.random() < 0.28 ? 2 : Math.random() < 0.12 ? 3 : 1;
        cursor = Math.min(chars.length, cursor + burst);
        setVisibleChars(cursor);
        soundFX.playHardcoreTextTick();

        const jx = (Math.random() - 0.5) * 18;
        const jy = (Math.random() - 0.5) * 12;
        const sk = (Math.random() - 0.5) * 12;
        setJitter({ x: jx, y: jy, skew: sk });

        if (Math.random() < 0.24) {
          setGlitchFlash(true);
          soundFX.playHardcoreGlitch(0.65);
          timers.push(
            window.setTimeout(() => {
              if (!cancelled) setGlitchFlash(false);
            }, 55 + Math.random() * 55)
          );
        }

        if (cursor < chars.length) {
          const isPause =
            Math.random() < 0.24 || chars[cursor - 1] === '.' || chars[cursor - 1] === ' ';
          const delayMs = isPause ? 130 + Math.random() * 210 : 34 + Math.random() * 88;
          timers.push(window.setTimeout(step, delayMs));
        } else {
          // Linger ominously longer after the sentence finishes, double-stutter slam, then HARD CUT
          soundFX.playHardcoreGlitch(1.35);
          timers.push(
            window.setTimeout(() => {
              if (cancelled) return;
              setGlitchFlash(true);
              setJitter({ x: -18, y: 6, skew: -14 });
              soundFX.playHardcoreGlitch(0.95);
              timers.push(
                window.setTimeout(() => {
                  if (cancelled) return;
                  setGlitchFlash(false);
                  setJitter({ x: 14, y: -5, skew: 10 });
                  timers.push(
                    window.setTimeout(() => {
                      if (cancelled) return;
                      setGlitchFlash(true);
                      timers.push(
                        window.setTimeout(() => {
                          if (!cancelled) onCompleteRef.current();
                        }, 115)
                      );
                    }, 95)
                  );
                }, 70)
              );
            }, 2400)
          );
        }
      };

      timers.push(window.setTimeout(step, 340));
    };

    const tickSpread = (now: number) => {
      if (cancelled) return;
      const elapsed = (now - startTime) / 1000;

      if (ctx) {
        let nextCount = drawnCount;
        while (nextCount < rects.length && rects[nextCount].delay <= elapsed) {
          nextCount++;
        }
        if (nextCount !== drawnCount || Math.random() < 0.38) {
          drawnCount = nextCount;
          // Two-pass union silhouette: crimson expanded rects first, then black exact rects on top
          // Plus erratic horizontal VHS tear strips and red/white corruption flashes
          ctx.clearRect(0, 0, vw, vh);
          ctx.fillStyle = '#e50914';
          for (let i = 0; i < drawnCount; i++) {
            const r = rects[i];
            const jitterX = Math.random() < 0.1 ? (Math.random() - 0.5) * 14 : 0;
            ctx.fillRect(r.x - 3 + jitterX, r.y - 3, r.w + 6, r.h + 6);
          }
          ctx.fillStyle = '#000000';
          for (let i = 0; i < drawnCount; i++) {
            const r = rects[i];
            ctx.fillRect(r.x, r.y, r.w, r.h);
          }
          // Sudden thin horizontal tracking-tear glitches cutting across the screen
          if (Math.random() < 0.55) {
            const barCount = 2 + Math.floor(Math.random() * 4);
            for (let b = 0; b < barCount; b++) {
              const by = Math.random() * vh;
              const bh = 2 + Math.random() * 7;
              ctx.fillStyle =
                Math.random() < 0.72
                  ? 'rgba(229, 9, 20, 0.78)'
                  : 'rgba(255, 240, 240, 0.65)';
              ctx.fillRect(0, by, vw, bh);
            }
          }
        }
      }

      if (elapsed - lastSoundTime > 0.14 + Math.random() * 0.12 && elapsed < 1.95) {
        lastSoundTime = elapsed;
        soundFX.playHardcoreGlitch(0.45 + Math.min(0.9, elapsed * 0.45));
      }

      if (elapsed < 2.05) {
        rafId = requestAnimationFrame(tickSpread);
      } else {
        if (ctx) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, vw, vh);
        }
        startTextSequence();
      }
    };

    rafId = requestAnimationFrame(tickSpread);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (twitchIntervalId) window.clearInterval(twitchIntervalId);
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('keydown', blockEvent, true);
      window.removeEventListener('wheel', blockEvent, true);
    };
  }, [active, origin]);

  if (!active) return null;

  const shownText = Array.from(SCARY_LINE).slice(0, visibleChars).join('');

  return (
    <div
      style={{
        cursor: 'none',
      }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerMove={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerUp={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      className="absolute inset-0 z-[999] pointer-events-auto select-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
      />

      {phase !== 'spread' && (
        <div
          className="absolute inset-0 flex items-center justify-center p-6"
          style={{
            backgroundColor: glitchFlash ? '#240005' : '#000000',
          }}
        >
          {/* Subtle scanline texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-28"
            style={{
              backgroundImage:
                'repeating-linear-gradient(0deg, rgba(255,0,20,0.14) 0px, rgba(255,0,20,0.14) 1px, transparent 1px, transparent 4px)',
            }}
          />

          {/* Erratic horizontal tear flash */}
          {tearSlice && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-0 right-0 opacity-55"
              style={{
                top: `${tearSlice.top}%`,
                height: `${tearSlice.height}px`,
                background:
                  'linear-gradient(90deg, rgba(255,20,36,0.35), rgba(255,255,255,0.22), rgba(160,0,18,0.45))',
                transform: `translate3d(${tearSlice.offsetX}px, 0, 0)`,
              }}
            />
          )}

          <div
            className="relative text-center max-w-[92vw] hardcore-text-shake will-change-transform"
            style={{
              transform: `translate3d(${jitter.x.toFixed(1)}px, ${jitter.y.toFixed(1)}px, 0) skewX(${jitter.skew.toFixed(1)}deg)`,
            }}
          >
            {/* Offset chromatic ghost silhouette */}
            <span
              aria-hidden="true"
              className="font-protest-revolution pointer-events-none absolute inset-0 inline-block text-[#8c0010] opacity-75 text-[38px] sm:text-[58px] md:text-[72px] leading-[1.2] tracking-wide"
              style={{
                transform: `translate3d(${(glitchFlash ? -8 : -3).toFixed(1)}px, ${(glitchFlash ? 3 : 1).toFixed(1)}px, 0)`,
              }}
            >
              {shownText}
            </span>
            <span
              className="font-protest-revolution relative inline-block text-[#ff1a2a] text-[38px] sm:text-[58px] md:text-[72px] leading-[1.2] tracking-wide"
              style={{
                textShadow: glitchFlash
                  ? '4px 0 0 #ffffff, -5px 0 0 #66000a'
                  : '0 0 14px rgba(255,20,36,0.65), 2px 2px 0 #3a0006',
              }}
            >
              {shownText}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

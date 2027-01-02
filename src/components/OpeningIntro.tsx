import React, { useEffect, useRef, useState } from 'react';
import { SkipForward } from 'lucide-react';
import { getLineBoilFrame, isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
import { drawHatchRect, sketchLine, sketchRect } from '../utils/sketchDraw';
import { soundFX } from '../utils/sound';
import { getTargetCanvasDpr } from '../utils/theme';
import { getStageSize } from '../utils/viewport';

export interface LogoViewportMetrics {
  scale: number;
  offsetX: number;
  offsetY: number;
}

interface OpeningIntroProps {
  logoMetricsRef: React.MutableRefObject<LogoViewportMetrics | null>;
  onComplete: () => void;
}

// Exact constants matching MainMenu.tsx so the camera aligns "chơi" and the blocks match pixel-for-pixel
const MENU_LOGICAL_W = 760;
const MENU_LOGICAL_H = 305;
const C1_POS = { x: 124, y: 122 };
const TILE_SIZE = 62;
const TILE_DEPTH = 16;
const TILE_STEP = 68;
const CHOI_SEEDS = [11, 22, 33, 44] as const;
const CHOI_CHARS = ['c', 'h', 'ơ', 'i'] as const;
const MENU_CHOI_CENTER_X = C1_POS.x + (3 * TILE_STEP + TILE_SIZE) / 2; // 257
const MENU_CHOI_GLYPH_CENTER_Y = C1_POS.y + TILE_SIZE / 2 + 5; // 158
const MENU_CHOI_TARGET_W = 236;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const u = clamp01(t);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColor(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number, t: number): string {
  const r = Math.round(lerp(r1, r2, t));
  const g = Math.round(lerp(g1, g2, t));
  const b = Math.round(lerp(b1, b2, t));
  return `rgb(${r}, ${g}, ${b})`;
}

function getFallbackLogoMetrics(stageW: number, stageH: number): LogoViewportMetrics {
  const isSm = stageW >= 640;
  const padX = 16;
  const padY = 20;
  const gap = isSm ? 28 : 12;
  const buttonsH = isSm ? 60 : 56;
  const availH = Math.max(120, Math.min(320, stageH - padY * 2 - gap - buttonsH));
  const availW = Math.max(160, Math.min(960, stageW - padX * 2));
  const scale = Math.min(availW / MENU_LOGICAL_W, availH / MENU_LOGICAL_H);
  const slotLeft = (stageW - availW) / 2;
  const totalContentH = availH + gap + buttonsH;
  const slotTop = (stageH - totalContentH) / 2;
  return {
    scale,
    offsetX: slotLeft + (availW - MENU_LOGICAL_W * scale) / 2,
    offsetY: slotTop + (availH - MENU_LOGICAL_H * scale) / 2,
  };
}

/**
 * Playfair-inspired vector grave accent locked vertically above the vowel slot.
 */
function drawSerifGrave(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  fontSize: number,
  alpha: number
) {
  if (alpha <= 0.01) return;
  const w = fontSize * 0.145;
  const h = fontSize * 0.155;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#fffef8';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.62, topY - h * 0.06);
  ctx.quadraticCurveTo(cx - w * 0.72, topY - h * 0.62, cx - w * 0.25, topY - h * 0.65);
  ctx.quadraticCurveTo(cx + w * 0.08, topY - h * 0.65, cx + w * 0.56, topY + h * 0.36);
  ctx.quadraticCurveTo(cx + w * 0.62, topY + h * 0.48, cx + w * 0.46, topY + h * 0.49);
  ctx.quadraticCurveTo(cx + w * 0.25, topY + h * 0.5, cx - w * 0.62, topY - h * 0.06);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Render one 2.5D hand-drawn letter block identical to MainMenu.tsx's renderBlock.
 */
function drawMenuMatchingBlock(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  scale: number,
  char: string,
  seed: number,
  alpha: number
) {
  if (alpha <= 0.005) return;
  const w = TILE_SIZE;
  const h = TILE_SIZE;
  const depth = TILE_DEPTH;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(dx, dy);
  ctx.scale(scale, scale);

  // Subtle floor shadow under the block
  ctx.fillStyle = 'rgba(38, 24, 16, 0.14)';
  ctx.beginPath();
  ctx.ellipse(w / 2, h + depth + 4, w * 0.48, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Extruded bottom face with ink hatching
  ctx.fillStyle = '#fffef8';
  ctx.fillRect(0, h, w, depth);
  drawHatchRect(ctx, 0, h, w, depth, 6, seed + 5, 'rgba(38, 24, 16, 0.42)');

  // Top square paper face
  ctx.fillStyle = '#fffef8';
  ctx.fillRect(0, 0, w, h);

  // Hand-drawn ink border matching MainMenu
  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.1;
  sketchRect(ctx, 0, 0, w, h, seed + 10, 0.85);
  sketchLine(ctx, 0, h, 0, h + depth, seed + 20, 0.75);
  sketchLine(ctx, w, h, w, h + depth, seed + 21, 0.75);
  sketchLine(ctx, 0, h + depth, w, h + depth, seed + 22, 0.8);

  // Letter inside with synchronized line-boil offset
  const liveBoilOn = isLineBoilEnabled();
  const boilIdx = getLineBoilFrame();
  const glyphBoilX = liveBoilOn ? (boilIdx === 1 ? -0.65 : boilIdx === 2 ? 0.65 : 0.15) : 0;
  const glyphBoilY = liveBoilOn ? (boilIdx === 1 ? 0.55 : boilIdx === 2 ? -0.55 : -0.15) : 0;
  const glyphBoilRot = liveBoilOn ? (boilIdx === 1 ? -0.022 : boilIdx === 2 ? 0.022 : 0.004) : 0;

  ctx.fillStyle = '#261810';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 38px "Mynerve", cursive';
  ctx.save();
  ctx.translate(w / 2 + glyphBoilX, h / 2 + 5 + glyphBoilY);
  ctx.rotate(glyphBoilRot);
  ctx.fillText(char, 0, 0);
  ctx.restore();

  ctx.restore();
}

/**
 * Compute DOWN -> HORIZONTAL -> UP 3-leg path position for the "ơi" / "o" swap.
 */
function evalDownSlideUp(
  startX: number,
  endX: number,
  baseY: number,
  dropY: number,
  rawT: number
): { x: number; y: number } {
  const t = clamp01(rawT);
  const leg1End = 0.27;
  const leg2End = 0.73;

  if (t <= leg1End) {
    const p = easeInOutCubic(t / leg1End);
    return { x: startX, y: lerp(baseY, dropY, p) };
  }
  if (t <= leg2End) {
    const p = easeInOutCubic((t - leg1End) / (leg2End - leg1End));
    return { x: lerp(startX, endX, p), y: dropY };
  }
  const p = easeInOutCubic((t - leg2End) / (1 - leg2End));
  return { x: endX, y: lerp(dropY, baseY, p) };
}

function tryEnterFullscreen() {
  if (typeof document === 'undefined') return;
  try {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const res = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.();
    if (res && typeof (res as Promise<void>).catch === 'function') {
      (res as Promise<void>).catch(() => {});
    }
  } catch {
    // ignore fullscreen errors in restricted iframes or unsupported browsers
  }
}

export const OpeningIntro: React.FC<OpeningIntroProps> = ({
  logoMetricsRef,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const clickedRef = useRef(false);
  const clickTimeRef = useRef(0);
  const completedRef = useRef(false);
  const pcynhxAlphaRef = useRef(0);
  const isDarkRef = useRef(false);
  const [isDark, setIsDark] = useState(false);
  const skippingRef = useRef(false);
  const skipStartRef = useRef(0);
  const skipSnapshotRef = useRef<HTMLCanvasElement | null>(null);
  const [isSkipping, setIsSkipping] = useState(false);
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const triggerAdvance = () => {
    if (clickedRef.current || completedRef.current || skippingRef.current) return;
    tryEnterFullscreen();
    soundFX.unlock();
    // Wait until "pcynhx" has begun appearing before letting click advance
    if (pcynhxAlphaRef.current < 0.25) return;
    clickedRef.current = true;
    clickTimeRef.current = performance.now();
    soundFX.playOpeningClick();
    soundFX.ensureIntroBgmStarted(0.75);
  };

  const handleSkip = () => {
    if (completedRef.current || skippingRef.current) return;
    tryEnterFullscreen();
    soundFX.unlock();
    soundFX.playOpeningClick();
    soundFX.fadeOutBgm(0.55);

    const canvas = canvasRef.current;
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      const snap = document.createElement('canvas');
      snap.width = canvas.width;
      snap.height = canvas.height;
      const snapCtx = snap.getContext('2d');
      if (snapCtx) {
        snapCtx.drawImage(canvas, 0, 0);
        skipSnapshotRef.current = snap;
      }
    }

    skippingRef.current = true;
    skipStartRef.current = performance.now();
    setIsSkipping(true);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        triggerAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    void Promise.all([
      document.fonts?.load?.('400 64px "Coral Pixels"'),
      document.fonts?.load?.('700 64px "Playfair Display"'),
      document.fonts?.load?.('800 64px "Playfair Display"'),
      document.fonts?.load?.('700 38px "Mynerve"'),
    ]);

    const mountTime = performance.now();
    let brandSfxPlayed = false;
    let darkFadeSfxPlayed = false;
    let wordInSfxPlayed = false;
    let swapStartSfxPlayed = false;
    let swapSlideSfxPlayed = false;
    let swapEndSfxPlayed = false;
    let camMoveSfxPlayed = false;
    const blockSfxPlayed = [false, false, false, false];
    let revealSfxPlayed = false;
    let clickFadeStartAlpha = 1;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    };

    const draw = (now: number) => {
      if (completedRef.current) return;

      const stage = getStageSize();
      const w = Math.max(1, stage.width || window.innerWidth);
      const h = Math.max(1, stage.height || window.innerHeight);
      const dpr = getTargetCanvasDpr();
      const targetW = Math.max(1, Math.floor(w * dpr));
      const targetH = Math.max(1, Math.floor(h * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Smooth skip cross-dissolve animation from whatever frame the user skipped at
      if (skippingRef.current) {
        const skipDur = prefersReduced ? 0.24 : 0.62;
        const p = clamp01((now - skipStartRef.current) / 1000 / skipDur);
        const eased = easeInOutCubic(p);
        const snap = skipSnapshotRef.current;

        if (snap) {
          const zoom = lerp(1, 1.045, eased);
          const alpha = 1 - eased;
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.scale(zoom, zoom);
          ctx.globalAlpha = alpha;
          ctx.drawImage(snap, -w / 2, -h / 2, w, h);
          ctx.restore();
        } else {
          ctx.save();
          ctx.globalAlpha = 1 - eased;
          ctx.fillStyle = isDarkRef.current ? '#080605' : '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }

        if (p >= 1) {
          finish();
          return;
        }
        animId = requestAnimationFrame(draw);
        return;
      }

      const sinceMount = (now - mountTime) / 1000;
      const t = clickedRef.current ? (now - clickTimeRef.current) / 1000 : -1;

      const spd = prefersReduced ? 0.52 : 1.0;

      // Blank pure white pause before bold "pcynhx" gradually fades in
      const T_PCYNHX_DELAY = prefersReduced ? 0.15 : 0.6;
      const T_PCYNHX_IN_DUR = prefersReduced ? 0.5 : 1.65;

      // Timeline markers (seconds after clicking "pcynhx")
      // 1) "pcynhx" fades out completely on pure white FIRST, holds blank white, THEN fades to black
      const T_PCYNHX_OUT = 1.05 * spd;
      const T_BG_DARK_START = 1.45 * spd;
      const T_BG_DARK_END = 2.85 * spd;
      // 2) "trời cho" fades in on pure black and holds
      const T_WORD_IN_START = 3.05 * spd;
      const T_WORD_IN_END = 4.15 * spd;
      // 3) "ơi" and "o" move DOWN -> HORIZONTAL -> UP to form "trò chơi" (grave accent stays vertically fixed)
      const T_SWAP_START = 5.3 * spd;
      const T_SWAP_END = 7.75 * spd;
      // 4) Hold "trò chơi", then pan & zoom the CAMERA so "chơi" aligns right onto Main Menu's "chơi" position
      const T_CAM_START = 8.75 * spd;
      const T_CAM_END = 10.75 * spd;
      // 5) Once aligned, "chơi" morphs in-place into the 4 hand-drawn wooden blocks matching MainMenu
      const T_MORPH_START = 10.9 * spd;
      const T_MORPH_END = 12.15 * spd;
      // 6) Smooth transition from black screen straight into Main Menu
      const T_TRANS_START = 12.15 * spd;
      const T_TRANS_END = 13.05 * spd;
      const T_BLOCKS_OUT_START = 12.55 * spd;
      const T_DONE = T_TRANS_END;

      if (t >= T_DONE) {
        finish();
        return;
      }

      const metrics = logoMetricsRef.current ?? getFallbackLogoMetrics(w, h);
      const transP =
        t < T_TRANS_START
          ? 0
          : easeInOutCubic((t - T_TRANS_START) / (T_TRANS_END - T_TRANS_START));

      // Sync skip button light/dark contrast with white -> black backdrop fade
      const darkNow =
        t >= (T_BG_DARK_START + T_BG_DARK_END) * 0.5 && t < T_TRANS_START + 0.45 * spd;
      if (darkNow !== isDarkRef.current) {
        isDarkRef.current = darkNow;
        setIsDark(darkNow);
      }

      // 1) Backdrop color: pure white -> (hold white) -> deep black -> smooth fade out into Main Menu
      if (t < 0 || t < T_BG_DARK_START) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      } else if (t < T_BG_DARK_END) {
        const darkP = easeInOutCubic((t - T_BG_DARK_START) / (T_BG_DARK_END - T_BG_DARK_START));
        ctx.fillStyle = lerpColor(255, 255, 255, 8, 6, 5, darkP);
        ctx.fillRect(0, 0, w, h);
      } else if (t < T_TRANS_START) {
        ctx.fillStyle = '#080605';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = `rgba(8, 6, 5, ${(1 - transP).toFixed(4)})`;
        ctx.fillRect(0, 0, w, h);
      }

      // 2) Initially blank pure white -> Coral Pixels "pcynhx" fades up letter by letter -> click fades it out BEFORE screen darkens
      const pcynhxFontSize = Math.round(Math.max(40, Math.min(76, w * 0.08)));
      if (t < 0) {
        if (!brandSfxPlayed && sinceMount >= T_PCYNHX_DELAY + 0.1) {
          brandSfxPlayed = true;
          soundFX.playOpeningBrandReveal();
          if (soundFX.isAudioRunning()) {
            soundFX.ensureIntroBgmStarted(0.85);
          }
        }

        if (sinceMount >= T_PCYNHX_DELAY) {
          const chars = ['p', 'c', 'y', 'n', 'h', 'x'];
          const overallIn = clamp01((sinceMount - T_PCYNHX_DELAY) / T_PCYNHX_IN_DUR);
          const breath =
            overallIn >= 1
              ? 0.93 + 0.07 * Math.sin((sinceMount - T_PCYNHX_DELAY - T_PCYNHX_IN_DUR) * 1.5)
              : 1;
          ctx.save();
          ctx.font = `400 ${pcynhxFontSize}px "Coral Pixels", monospace`;
          ctx.fillStyle = '#18120e';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const totalW = ctx.measureText('pcynhx').width;
          const startX = w / 2 - totalW / 2;
          let sumAlpha = 0;
          const staggerSpan = 0.42;
          const letterDur = 1 - staggerSpan;
          for (let i = 0; i < chars.length; i++) {
            const prefixW = i === 0 ? 0 : ctx.measureText(chars.slice(0, i).join('')).width;
            const localStart = (i / Math.max(1, chars.length - 1)) * staggerSpan;
            const lp = clamp01((overallIn - localStart) / letterDur);
            const eased = easeOutCubic(lp);
            const la = eased * breath;
            const dy = lerp(24, 0, eased);
            sumAlpha += la;
            if (la > 0.002) {
              ctx.save();
              ctx.globalAlpha = la;
              ctx.fillText(chars[i], startX + prefixW, h / 2 + dy);
              ctx.restore();
            }
          }
          ctx.restore();
          pcynhxAlphaRef.current = sumAlpha / chars.length;
          clickFadeStartAlpha = Math.max(0.01, breath);
        }
      } else if (t < T_PCYNHX_OUT) {
        const outP = easeInOutCubic(t / T_PCYNHX_OUT);
        const alpha = clickFadeStartAlpha * (1 - outP);
        const scale = lerp(1, 0.96, outP);
        pcynhxAlphaRef.current = alpha;

        if (alpha > 0.002) {
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.scale(scale, scale);
          ctx.globalAlpha = alpha;
          ctx.font = `400 ${pcynhxFontSize}px "Coral Pixels", monospace`;
          ctx.fillStyle = '#18120e';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('pcynhx', 0, 0);
          ctx.restore();
        }
      }

      // Trigger melodic Kenney.nl CC0 intro audio cues across the whole opening
      if (!darkFadeSfxPlayed && t >= T_BG_DARK_START) {
        darkFadeSfxPlayed = true;
        soundFX.playOpeningDarkFade();
      }
      if (!wordInSfxPlayed && t >= T_WORD_IN_START) {
        wordInSfxPlayed = true;
        soundFX.playOpeningWordAppear();
      }
      if (!camMoveSfxPlayed && t >= T_CAM_START) {
        camMoveSfxPlayed = true;
        soundFX.playOpeningCameraMove();
      }
      if (!revealSfxPlayed && t >= T_TRANS_START) {
        revealSfxPlayed = true;
        soundFX.playOpeningMenuReveal();
        soundFX.fadeOutBgm(0.88);
      }

      // 3) Black-screen anagram -> camera pan/zoom aligns "chơi" -> morphs in-place into 4 wooden blocks -> fade to Menu
      if (t >= T_WORD_IN_START) {
        const wordFontSize = Math.round(Math.max(40, Math.min(78, Math.min(w * 0.095, h * 0.145))));
        const wordFont = `700 ${wordFontSize}px "Playfair Display", Georgia, serif`;
        ctx.font = wordFont;
        ctx.textBaseline = 'middle';
        ctx.textAlign = 'left';

        // Sound cues synced to swap beats
        if (!swapStartSfxPlayed && t >= T_SWAP_START) {
          swapStartSfxPlayed = true;
          soundFX.playOpeningSwapLift();
        }
        if (!swapSlideSfxPlayed && t >= T_SWAP_START + (T_SWAP_END - T_SWAP_START) * 0.28) {
          swapSlideSfxPlayed = true;
          soundFX.playOpeningSwapSlide();
        }
        if (!swapEndSfxPlayed && t >= T_SWAP_END - 0.06) {
          swapEndSfxPlayed = true;
          soundFX.playOpeningSwapLand();
        }

        // Measure exact segment widths in Playfair Display so kerning matches native text
        const m = (str: string) => ctx.measureText(str).width;

        // Start phrase: "trời cho"
        const sTotal = m('trời cho');
        const sLeft = w / 2 - sTotal / 2;
        const sTrX = sLeft;
        const sHornOX = sLeft + m('tr');
        const sHornOW = m('trơ') - m('tr');
        const sChX = sLeft + m('trời ');
        const sOX = sLeft + m('trời ch');

        // End phrase: "trò chơi" (stays completely fixed together in world space!)
        const eTotal = m('trò chơi');
        const eLeft = w / 2 - eTotal / 2;
        const eTrX = eLeft;
        const eOX = eLeft + m('tr');
        const eOW = m('trò') - m('tr');
        const eChX = eLeft + m('trò ');
        const eCX = eChX;
        const eHornOX = eChX + m('ch');
        const choiW = m('chơi');
        const choiCx = eChX + choiW / 2;

        // Optical vertical center of "chơi" in Playfair Display (textBaseline = 'middle')
        const choiMetrics = ctx.measureText('chơi');
        const choiVisualOffsetY =
          typeof choiMetrics.actualBoundingBoxAscent === 'number' &&
          typeof choiMetrics.actualBoundingBoxDescent === 'number'
            ? (choiMetrics.actualBoundingBoxDescent - choiMetrics.actualBoundingBoxAscent) / 2
            : 0;

        const baseCy = h / 2;
        const wordInAlpha = easeOutCubic((t - T_WORD_IN_START) / (T_WORD_IN_END - T_WORD_IN_START));
        const wordInOffsetY = lerp(12, 0, wordInAlpha);
        const swapRaw = (t - T_SWAP_START) / (T_SWAP_END - T_SWAP_START);
        const horizP = easeInOutCubic(clamp01((swapRaw - 0.27) / (0.73 - 0.27)));

        const baseY = baseCy + wordInOffsetY;
        const choiCy = baseY + choiVisualOffsetY;
        // Grave accent stays strictly at ONE fixed vertical height relative to the word baseline
        const fixedGraveTopY = baseY - wordFontSize * 0.36;

        // Two distinct vertical lanes underneath so both "ơi" and "o" move DOWN -> HORIZONTAL -> UP cleanly
        const maxDown = Math.max(80, h - baseCy - wordFontSize * 0.9);
        const laneOi = Math.min(maxDown * 0.48, wordFontSize * 1.15);
        const laneO = Math.min(maxDown * 0.88, wordFontSize * 2.15);

        // Camera pan & zoom: world coordinates stay FIXED while the viewport moves
        // so "chơi" in "trò chơi" lands at the exact screen position & scale of "chơi" in Main Menu
        const camP =
          t < T_CAM_START
            ? 0
            : easeInOutCubic((t - T_CAM_START) / (T_CAM_END - T_CAM_START));

        const targetMenuCx = metrics.offsetX + MENU_CHOI_CENTER_X * metrics.scale;
        const targetMenuCy = metrics.offsetY + MENU_CHOI_GLYPH_CENTER_Y * metrics.scale;
        const targetCamScale = Math.max(
          0.75,
          Math.min(2.6, (MENU_CHOI_TARGET_W * metrics.scale) / Math.max(1, choiW))
        );

        const focusX = lerp(w / 2, choiCx, camP);
        const focusY = lerp(h / 2, choiCy, camP);
        const anchorX = lerp(w / 2, targetMenuCx, camP);
        const anchorY = lerp(h / 2, targetMenuCy, camP);
        const camScale = lerp(1, targetCamScale, camP);

        const morphRaw = (t - T_MORPH_START) / (T_MORPH_END - T_MORPH_START);
        const troFadeOut =
          t < T_MORPH_START
            ? 1
            : 1 - easeInOutCubic(clamp01((t - T_MORPH_START) / (0.65 * spd)));

        // 3) Staggered per-letter fade-up reveal for "trời cho" while t < T_WORD_IN_END;
        // once revealed, switch seamlessly to the exact camera-transformed swap & morph phrases.
        if (t < T_WORD_IN_END) {
          const revealP = clamp01((t - T_WORD_IN_START) / (T_WORD_IN_END - T_WORD_IN_START));
          const revealChars = ['t', 'r', 'ơ', 'i', ' ', 'c', 'h', 'o'];
          const staggerSpan = 0.52;
          const letterDur = 1 - staggerSpan;
          ctx.save();
          ctx.font = wordFont;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fffef8';
          const fixedRevealGraveTopY = baseCy - wordFontSize * 0.36;
          for (let i = 0; i < revealChars.length; i++) {
            const ch = revealChars[i];
            const lp = clamp01((revealP - (i / (revealChars.length - 1)) * staggerSpan) / letterDur);
            const eased = easeOutCubic(lp);
            if (eased <= 0.002 || ch === ' ') continue;
            const prefixW = i === 0 ? 0 : m(revealChars.slice(0, i).join(''));
            const dy = lerp(26, 0, eased);
            ctx.save();
            ctx.globalAlpha = eased;
            ctx.fillText(ch, sLeft + prefixW, baseCy + dy);
            if (ch === 'ơ') {
              drawSerifGrave(ctx, sHornOX + sHornOW * 0.48, fixedRevealGraveTopY + dy, wordFontSize, 1);
            }
            ctx.restore();
          }
          ctx.restore();
        } else if (troFadeOut > 0.005 || morphRaw <= 0) {
          ctx.save();
          ctx.translate(anchorX, anchorY);
          ctx.scale(camScale, camScale);
          ctx.translate(-focusX, -focusY);

          ctx.font = wordFont;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fffef8';

          // 3a) "trò" (slides naturally leftward as camera zooms onto "chơi", then fades gently during morph)
          if (troFadeOut > 0.005) {
            ctx.save();
            ctx.globalAlpha = wordInAlpha * troFadeOut;
            ctx.fillText('tr', lerp(sTrX, eTrX, horizP), baseY);

            const oPos = evalDownSlideUp(sOX, eOX, baseY, baseY + laneO, swapRaw);
            ctx.fillText('o', oPos.x, oPos.y);

            const graveStartCx = sHornOX + sHornOW * 0.48;
            const graveEndCx = eOX + eOW * 0.5;
            const graveX = lerp(graveStartCx, graveEndCx, horizP);
            drawSerifGrave(ctx, graveX, fixedGraveTopY, wordFontSize, 1);
            ctx.restore();
          }

          // 3b) "chơi" in world space while swapping & while the camera pans/zooms
          if (morphRaw <= 0) {
            ctx.save();
            ctx.globalAlpha = wordInAlpha;
            ctx.fillText('ch', lerp(sChX, eChX, horizP), baseY);

            const oiPos = evalDownSlideUp(sHornOX, eHornOX, baseY, baseY + laneOi, swapRaw);
            ctx.fillText('ơi', oiPos.x, oiPos.y);
            ctx.restore();
          }

          ctx.restore();
        }

        // 3c) Once camera has aligned "chơi" at the exact Main Menu spot, morph the 4 letters into 2.5D wooden blocks
        // Match exact world-space coordinates, baseline offset, and font transform scale from 3b at localMorph = 0
        // so there is zero single-frame snap when splitting from "chơi" into the 4 tiles.
        if (morphRaw > 0) {
          const blockFadeOut =
            t < T_BLOCKS_OUT_START
              ? 1
              : 1 - easeInOutCubic((t - T_BLOCKS_OUT_START) / (T_DONE - T_BLOCKS_OUT_START));

          const charWidths = [
            m('c'),
            m('h'),
            m('ơ'),
            m('i'),
          ];
          const worldStartLeftX = [
            eCX,
            eCX + m('ch') - charWidths[1],
            eHornOX,
            eHornOX + m('ơi') - charWidths[3],
          ];
          const worldCentersX = [
            worldStartLeftX[0] + charWidths[0] / 2,
            worldStartLeftX[1] + charWidths[1] / 2,
            worldStartLeftX[2] + charWidths[2] / 2,
            worldStartLeftX[3] + charWidths[3] / 2,
          ];

          const alignedGlyphBaselineY = targetMenuCy - choiVisualOffsetY * targetCamScale;
          const targetSerifScale = (38 * metrics.scale) / Math.max(1, wordFontSize);

          for (let i = 0; i < 4; i++) {
            const alignedCx = (worldCentersX[i] - choiCx) * targetCamScale + targetMenuCx;
            const alignedCardCy = targetMenuCy;

            const targetBx = metrics.offsetX + (C1_POS.x + i * TILE_STEP) * metrics.scale;
            const targetBy = metrics.offsetY + C1_POS.y * metrics.scale;
            const targetCx = targetBx + (TILE_SIZE * metrics.scale) / 2;
            const targetCy = targetBy + (TILE_SIZE * metrics.scale) / 2;
            const targetGlyphCy = targetCy + 5 * metrics.scale;

            const stagger = i * 0.06;
            const localProgress = clamp01((morphRaw - stagger) / (1 - 0.18));
            const localMorph = easeInOutCubic(localProgress);

            if (!blockSfxPlayed[i] && localMorph >= 0.18) {
              blockSfxPlayed[i] = true;
              soundFX.playOpeningBlockTap(i);
            }

            const localCardAppear = easeInOutCubic(clamp01((localProgress - 0.04) / 0.72));
            const localSerifFade = 1 - easeInOutCubic(clamp01((localProgress - 0.22) / 0.62));
            const localColorP = clamp01((localProgress - 0.1) / 0.5);
            const settleScaleBias = lerp(0.76, 1, localCardAppear);
            const blockAlpha = localCardAppear * blockFadeOut;

            const curCx = lerp(alignedCx, targetCx, localMorph);
            const curCardCy = lerp(alignedCardCy, targetCy, localMorph);
            const blockScale = metrics.scale * settleScaleBias;
            const curBx = curCx - (TILE_SIZE * blockScale) / 2;
            const curBy = curCardCy - (TILE_SIZE * blockScale) / 2;

            if (blockAlpha > 0.01) {
              drawMenuMatchingBlock(
                ctx,
                curBx,
                curBy,
                blockScale,
                CHOI_CHARS[i],
                CHOI_SEEDS[i],
                blockAlpha
              );
            }

            if (localSerifFade * wordInAlpha * blockFadeOut > 0.01) {
              const curGlyphScale = lerp(targetCamScale, targetSerifScale, localMorph);
              const curGlyphY = lerp(alignedGlyphBaselineY, targetGlyphCy, localMorph);
              ctx.save();
              ctx.globalAlpha = wordInAlpha * localSerifFade * blockFadeOut;
              ctx.translate(curCx, curGlyphY);
              ctx.scale(curGlyphScale, curGlyphScale);
              ctx.font = wordFont;
              ctx.fillStyle = lerpColor(255, 254, 248, 38, 24, 16, localColorP);
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(CHOI_CHARS[i], -charWidths[i] / 2, 0);
              ctx.restore();
            }
          }
        }
      }

      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
    };
  }, [logoMetricsRef]);

  return (
    <div
      onClick={triggerAdvance}
      role="button"
      tabIndex={0}
      aria-label="nhấn để bắt đầu"
      className="fixed inset-0 z-[120] cursor-pointer select-none touch-manipulation"
    >
      <canvas ref={canvasRef} className="w-full h-full block" />

      <button
        type="button"
        aria-label="bỏ qua"
        title="bỏ qua"
        disabled={isSkipping}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          handleSkip();
        }}
        style={
          isSkipping
            ? {
                transform: 'translateX(12px) scale(0.92)',
                opacity: 0,
              }
            : boilOn
              ? {
                  transform: `rotate(${boilFrame === 1 ? 2.2 : boilFrame === 2 ? -2.2 : 0.4}deg) translateY(${boilFrame === 1 ? 0.7 : boilFrame === 2 ? -0.6 : 0}px)`,
                }
              : undefined
        }
        className={`fixed bottom-6 right-6 z-20 h-11 px-2.5 flex items-center gap-1.5 transition-all duration-300 ease-out cursor-pointer ${
          isSkipping ? 'pointer-events-none' : ''
        } ${
          isDark
            ? 'text-[#fffef8]/60 hover:text-[#fffef8]'
            : 'text-[#261810]/60 hover:text-[#261810]'
        }`}
      >
        <span className="text-sm font-bold tracking-[0.08em] leading-none translate-y-[1px]">
          SKIP
        </span>
        <SkipForward className="w-5 h-5" />
      </button>
    </div>
  );
};

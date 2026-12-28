import { useEffect, useState } from 'react';
import { isHardcoreMode, isMobilePerformanceMode } from './theme';

/**
 * Real directional optical motion blur utilities for 2D Canvas.
 * Uses a perpendicular-stretched offscreen Gaussian pass so the blur streak
 * runs strictly along the 2D velocity vector (no discrete afterimage trails).
 */

let motionBlurEnabled = true;
const blurListeners = new Set<(enabled: boolean) => void>();

export function isMotionBlurEnabled(): boolean {
  return motionBlurEnabled;
}

export function setMotionBlurEnabled(enabled: boolean): void {
  if (motionBlurEnabled === enabled) return;
  motionBlurEnabled = enabled;
  for (const fn of blurListeners) fn(enabled);
}

export function useMotionBlurEnabled(): boolean {
  const [enabled, setEnabled] = useState<boolean>(() => motionBlurEnabled);
  useEffect(() => {
    setEnabled(motionBlurEnabled);
    blurListeners.add(setEnabled);
    return () => {
      blurListeners.delete(setEnabled);
    };
  }, []);
  return enabled;
}

const BUF_LOGICAL_W = 240;
const BUF_LOGICAL_H = 540;
const PERP_STRETCH = 2.6;

let rawCanvas: HTMLCanvasElement | null = null;
let rawCtx: CanvasRenderingContext2D | null = null;
let blurCanvas: HTMLCanvasElement | null = null;
let blurCtx: CanvasRenderingContext2D | null = null;
let cachedScale = 0;

function ensureBuffers(pxScale: number): boolean {
  if (typeof document === 'undefined') return false;
  if (!rawCanvas) {
    rawCanvas = document.createElement('canvas');
    rawCtx = rawCanvas.getContext('2d');
    blurCanvas = document.createElement('canvas');
    blurCtx = blurCanvas.getContext('2d');
  }
  if (!rawCanvas || !rawCtx || !blurCanvas || !blurCtx) return false;

  const minScale = isHardcoreMode() ? 0.35 : 0.5;
  const targetScale = Math.max(minScale, Math.min(1.5, pxScale));
  if (Math.abs(targetScale - cachedScale) > 0.02 || rawCanvas.width === 0) {
    cachedScale = targetScale;
    const w = Math.max(64, Math.round(BUF_LOGICAL_W * targetScale));
    const h = Math.max(128, Math.round(BUF_LOGICAL_H * targetScale));
    rawCanvas.width = w;
    rawCanvas.height = h;
    blurCanvas.width = w;
    blurCanvas.height = h;
  }
  return true;
}

export function drawWithDirectionalBlur(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  vx: number,
  vy: number,
  blurPx: number,
  pxScale: number,
  renderFn: (targetCtx: CanvasRenderingContext2D) => void
): void {
  const speed = Math.hypot(vx, vy);
  if (
    !motionBlurEnabled ||
    isMobilePerformanceMode() ||
    blurPx <= 0.12 ||
    speed <= 1 ||
    !ensureBuffers(pxScale) ||
    !rawCanvas ||
    !rawCtx ||
    !blurCanvas ||
    !blurCtx
  ) {
    renderFn(ctx);
    return;
  }

  const angle = Math.atan2(vy, vx);
  const effectiveScale = cachedScale;

  rawCtx.setTransform(1, 0, 0, 1, 0, 0);
  rawCtx.clearRect(0, 0, rawCanvas.width, rawCanvas.height);
  rawCtx.save();
  rawCtx.setTransform(
    effectiveScale,
    0,
    0,
    effectiveScale,
    (BUF_LOGICAL_W / 2) * effectiveScale,
    (BUF_LOGICAL_H / 2) * effectiveScale
  );
  rawCtx.scale(1, PERP_STRETCH);
  rawCtx.rotate(-angle);
  rawCtx.translate(-centerX, -centerY);
  renderFn(rawCtx);
  rawCtx.restore();

  blurCtx.setTransform(1, 0, 0, 1, 0, 0);
  blurCtx.clearRect(0, 0, blurCanvas.width, blurCanvas.height);
  blurCtx.save();
  blurCtx.imageSmoothingEnabled = !isHardcoreMode();
  blurCtx.filter = `blur(${(blurPx * effectiveScale).toFixed(2)}px)`;
  blurCtx.drawImage(rawCanvas, 0, 0);
  blurCtx.restore();
  blurCtx.filter = 'none';

  ctx.save();
  ctx.imageSmoothingEnabled = !isHardcoreMode();
  ctx.translate(centerX, centerY);
  ctx.rotate(angle);
  ctx.scale(1, 1 / PERP_STRETCH);
  ctx.drawImage(blurCanvas, -BUF_LOGICAL_W / 2, -BUF_LOGICAL_H / 2, BUF_LOGICAL_W, BUF_LOGICAL_H);
  ctx.restore();
}

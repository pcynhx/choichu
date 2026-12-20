import { useEffect, useState } from 'react';

const BOIL_INTERVAL_MS = 1000 / 3; // 3 fps (every 1/3s) like frame-by-frame animation
const BOIL_FRAME_COUNT = 3;

let currentFrame = 0;
let boilEnabled = true;
let reducedMotion = false;
let intervalId: number | null = null;
const listeners = new Set<(frame: number) => void>();

function syncReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return;
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function notifyAll() {
  for (const fn of listeners) fn(currentFrame);
}

export function isLineBoilEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  syncReducedMotion();
  return boilEnabled && !reducedMotion;
}

export function setLineBoilEnabled(enabled: boolean): void {
  boilEnabled = enabled;
  if (!enabled) {
    currentFrame = 0;
    notifyAll();
  }
}

function ensureTimer() {
  if (typeof window === 'undefined') return;
  syncReducedMotion();
  if (intervalId !== null) return;
  intervalId = window.setInterval(() => {
    syncReducedMotion();
    const next = isLineBoilEnabled() ? (currentFrame + 1) % BOIL_FRAME_COUNT : 0;
    if (next !== currentFrame) {
      currentFrame = next;
      notifyAll();
    }
  }, BOIL_INTERVAL_MS);
}

/** Fast zero-allocation read for canvas render loops */
export function getLineBoilFrame(): number {
  if (!isLineBoilEnabled()) return 0;
  return Math.floor(performance.now() / BOIL_INTERVAL_MS) % BOIL_FRAME_COUNT;
}

/** React hook sharing a single 3-fps timer across all sketch UI components */
export function useLineBoilFrame(): number {
  const [frame, setFrame] = useState<number>(() =>
    isLineBoilEnabled() ? currentFrame : 0
  );

  useEffect(() => {
    ensureTimer();
    listeners.add(setFrame);
    return () => {
      listeners.delete(setFrame);
      if (listeners.size === 0 && intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };
  }, []);

  return isLineBoilEnabled() ? frame : 0;
}

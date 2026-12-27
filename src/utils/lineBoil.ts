import { useEffect, useState } from 'react';

const BOIL_INTERVAL_MS = 1000 / 3; // 3 fps fixed interval
const BOIL_FRAME_COUNT = 3;

let currentFrame = 0;
let boilEnabled = true;
let reducedMotion = false;
let intervalId: number | null = null;
let lastCanvasReadAt = 0;
const listeners = new Set<(frame: number) => void>();

let reducedMotionInitialized = false;

function syncReducedMotion() {
  if (reducedMotionInitialized || typeof window === 'undefined' || !window.matchMedia) return;
  reducedMotionInitialized = true;
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  reducedMotion = mq.matches;
  const onChange = (e: MediaQueryListEvent) => {
    reducedMotion = e.matches;
    if (reducedMotion) {
      clearTimer();
      currentFrame = 0;
      notifyAll();
    }
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onChange);
  } else if (typeof mq.addListener === 'function') {
    mq.addListener(onChange);
  }
}

function notifyAll() {
  for (const fn of listeners) fn(currentFrame);
}

function pickRandomNextFrame(prev: number): number {
  const step = 1 + Math.floor(Math.random() * (BOIL_FRAME_COUNT - 1));
  return (prev + step) % BOIL_FRAME_COUNT;
}

function clearTimer() {
  if (intervalId !== null && typeof window !== 'undefined') {
    window.clearInterval(intervalId);
    intervalId = null;
  }
}

function startTimer() {
  if (typeof window === 'undefined' || intervalId !== null) return;
  intervalId = window.setInterval(() => {
    syncReducedMotion();

    const canvasActive = performance.now() - lastCanvasReadAt < 2000;
    if (listeners.size === 0 && !canvasActive) {
      clearTimer();
      return;
    }

    const next = isLineBoilEnabled() ? pickRandomNextFrame(currentFrame) : 0;
    if (next !== currentFrame) {
      currentFrame = next;
      notifyAll();
    }
  }, BOIL_INTERVAL_MS);
}

export function isLineBoilEnabled(): boolean {
  if (!boilEnabled || typeof window === 'undefined') return false;
  if (!reducedMotionInitialized) syncReducedMotion();
  return !reducedMotion;
}

export function setLineBoilEnabled(enabled: boolean): void {
  boilEnabled = enabled;
  if (!enabled) {
    clearTimer();
    currentFrame = 0;
    notifyAll();
  } else if (listeners.size > 0 || performance.now() - lastCanvasReadAt < 2000) {
    ensureTimer();
  }
}

function ensureTimer() {
  if (typeof window === 'undefined') return;
  syncReducedMotion();
  if (!isLineBoilEnabled()) return;
  startTimer();
}

/** Fast read for canvas render loops, synchronized with the randomized FBF timer */
export function getLineBoilFrame(): number {
  if (!isLineBoilEnabled()) return 0;
  lastCanvasReadAt = performance.now();
  if (intervalId === null) {
    ensureTimer();
  }
  return currentFrame;
}

/** React hook sharing the fixed 3-fps timer with randomized frames across all sketch UI components */
export function useLineBoilFrame(): number {
  const [frame, setFrame] = useState<number>(() =>
    isLineBoilEnabled() ? currentFrame : 0
  );

  useEffect(() => {
    ensureTimer();
    listeners.add(setFrame);
    return () => {
      listeners.delete(setFrame);
      if (listeners.size === 0 && performance.now() - lastCanvasReadAt >= 2000) {
        clearTimer();
      }
    };
  }, []);

  return isLineBoilEnabled() ? frame : 0;
}

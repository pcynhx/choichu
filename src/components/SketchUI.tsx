import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
import { useMotionBlurEnabled } from '../utils/motionBlur';
import { isMobilePerformanceMode } from '../utils/theme';
import { soundFX } from '../utils/sound';
import { clientToElementLocal } from '../utils/viewport';
import { resolvePointerClientCoords } from '../utils/virtualCursor';

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function buildWobblySegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  wobble: number
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const segments = Math.max(2, Math.min(8, Math.ceil(len / 48)));

  let d = `M ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    const prevT = (i - 1) / segments;
    const midT = (prevT + t) / 2;

    const ex = x1 + dx * t + (i < segments ? nx * (seededRand(seed + i * 7) - 0.5) * wobble : 0);
    const ey = y1 + dy * t + (i < segments ? ny * (seededRand(seed + i * 11) - 0.5) * wobble : 0);

    const cx = x1 + dx * midT + nx * (seededRand(seed + i * 19) - 0.5) * wobble * 1.5;
    const cy = y1 + dy * midT + ny * (seededRand(seed + i * 23) - 0.5) * wobble * 1.5;

    d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
  }
  return d;
}

const sketchRectPathsCache = new Map<string, string[]>();
const SKETCH_RECT_CACHE_MAX = 256;

function buildSketchRectPaths(
  w: number,
  h: number,
  pad: number,
  seed: number,
  wobble: number
): string[] {
  const rw = Math.round(w);
  const rh = Math.round(h);
  const key = `${rw}|${rh}|${pad}|${seed}|${wobble.toFixed(2)}`;
  const cached = sketchRectPathsCache.get(key);
  if (cached) return cached;

  const left = pad;
  const top = pad;
  const right = Math.max(left + 4, rw - pad);
  const bottom = Math.max(top + 4, rh - pad);

  const passes: string[] = [];
  for (let p = 0; p < 2; p++) {
    const wAmt = p === 0 ? wobble : wobble * 0.8;
    const s = seed + p * 101;
    const o = p === 0 ? 0 : 0.9;
    const j = wobble * 0.45;
    const cx1 = left + o + (seededRand(s + 2) - 0.5) * j;
    const cy1 = top - o * 0.5 + (seededRand(s + 3) - 0.5) * j;
    const cx2 = right - o * 0.5 + (seededRand(s + 4) - 0.5) * j;
    const cy2 = top + o * 0.5 + (seededRand(s + 5) - 0.5) * j;
    const cx3 = right - o + (seededRand(s + 6) - 0.5) * j;
    const cy3 = bottom - o * 0.5 + (seededRand(s + 7) - 0.5) * j;
    const cx4 = left + o + (seededRand(s + 8) - 0.5) * j;
    const cy4 = bottom - o * 0.5 + (seededRand(s + 9) - 0.5) * j;
    passes.push(
      buildWobblySegment(cx1, cy1, cx2, cy2, s + 1, wAmt),
      buildWobblySegment(cx2, cy2, cx3, cy3, s + 31, wAmt),
      buildWobblySegment(cx3, cy3, cx4, cy4, s + 61, wAmt),
      buildWobblySegment(cx4, cy4, cx1, cy1, s + 91, wAmt)
    );
  }
  if (sketchRectPathsCache.size >= SKETCH_RECT_CACHE_MAX) {
    sketchRectPathsCache.clear();
  }
  sketchRectPathsCache.set(key, passes);
  return passes;
}

interface SketchFrameProps {
  seed?: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  shadowOffset?: number;
  wobble?: number;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLDivElement>;
  children: React.ReactNode;
}

export const SketchFrame: React.FC<SketchFrameProps> = ({
  seed = 42,
  fill = '#fffef8',
  stroke = '#261810',
  strokeWidth = 2.4,
  shadowOffset = 6,
  wobble = 1.0,
  className = '',
  onClick,
  children,
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 360, h: 280 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) {
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const effWobble = boilOn ? Math.max(2.1, wobble * 2.45) : wobble * 0.85;
  const pad = 2;
  const frameSeed = seed + boilFrame * 37;
  const paths = useMemo(
    () => buildSketchRectPaths(size.w, size.h, pad, frameSeed, effWobble),
    [size.w, size.h, pad, frameSeed, effWobble]
  );
  const allowOverflow = className.includes('overflow-visible');
  const isLargeFrame = size.w > 220 || size.h > 140;
  const shadowJitterX = boilOn ? (seededRand(frameSeed + 201) - 0.5) * 1.8 : 0;
  const shadowJitterY = boilOn ? (seededRand(frameSeed + 209) - 0.5) * 1.8 : 0;
  const contentShiftX = boilOn ? (seededRand(frameSeed + 223) - 0.5) * (isLargeFrame ? 1.5 : 1.1) : 0;
  const contentShiftY = boilOn ? (seededRand(frameSeed + 227) - 0.5) * (isLargeFrame ? 1.5 : 1.1) : 0;
  const contentTilt = boilOn ? (seededRand(frameSeed + 229) - 0.5) * (isLargeFrame ? 0.52 : 0.88) : 0;
  const contentBoilStyle = boilOn
    ? {
        transform: `translate3d(${contentShiftX.toFixed(2)}px, ${contentShiftY.toFixed(2)}px, 0) rotate(${contentTilt.toFixed(2)}deg)`,
      }
    : undefined;

  return (
    <div
      ref={ref}
      onClick={onClick}
      className={`relative ${className}`}
    >
      {/* Background shadow & paper fill behind children */}
      <svg
        viewBox={`0 0 ${size.w} ${size.h}`}
        className="pointer-events-none absolute inset-0 z-0 w-full h-full overflow-visible"
        aria-hidden="true"
      >
        {shadowOffset > 0 && (
          <rect
            x={pad + shadowOffset + shadowJitterX}
            y={pad + shadowOffset + shadowJitterY}
            width={Math.max(4, size.w - pad * 2)}
            height={Math.max(4, size.h - pad * 2)}
            fill="#261810"
          />
        )}
        <rect
          x={pad}
          y={pad}
          width={Math.max(4, size.w - pad * 2)}
          height={Math.max(4, size.h - pad * 2)}
          fill={fill}
        />
        {allowOverflow &&
          paths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth={idx < 4 ? strokeWidth : strokeWidth * 0.65}
              strokeOpacity={idx < 4 ? 1 : 0.45}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
      </svg>

      {/* Children stay clipped cleanly inside the outer frame padding unless overflow-visible */}
      <div
        style={contentBoilStyle}
        className={`relative z-10 ${allowOverflow ? 'overflow-visible' : 'overflow-hidden'}`}
      >
        {children}
      </div>

      {/* Foreground hand-drawn ink border always stays crisply above clipped/scrolled children */}
      {!allowOverflow && (
        <svg
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="pointer-events-none absolute inset-0 z-20 w-full h-full overflow-visible"
          aria-hidden="true"
        >
          {paths.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke={stroke}
              strokeWidth={idx < 4 ? strokeWidth : strokeWidth * 0.65}
              strokeOpacity={idx < 4 ? 1 : 0.45}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>
      )}
    </div>
  );
};

interface SketchButtonProps {
  variant?: 'primary' | 'secondary' | 'danger';
  seed?: number;
  shadowOffset?: number;
  fbfStep?: number;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  className?: string;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  children: React.ReactNode;
}

export const SketchButton: React.FC<SketchButtonProps> = ({
  variant = 'secondary',
  seed = 77,
  shadowOffset = 4,
  fbfStep,
  disabled = false,
  ariaLabel,
  title,
  className = '',
  onClick,
  children,
}) => {
  const ref = useRef<HTMLButtonElement | null>(null);
  const [size, setSize] = useState({ w: 120, h: 44 });
  const [hovered, setHovered] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) {
        setSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const activeFrame = boilOn && fbfStep !== undefined ? fbfStep % 3 : boilFrame;
  const effWobble = boilOn ? 2.85 : 0.75;
  const pad = 1.5;
  const buttonSeed = seed + activeFrame * 37;
  const paths = useMemo(
    () => buildSketchRectPaths(size.w, size.h, pad, buttonSeed, effWobble),
    [size.w, size.h, pad, buttonSeed, effWobble]
  );
  const labelShiftX = boilOn && !disabled ? (activeFrame === 1 ? -0.55 : activeFrame === 2 ? 0.55 : 0) : 0;
  const labelShiftY = boilOn && !disabled ? (activeFrame === 1 ? 0.45 : activeFrame === 2 ? -0.45 : 0) : 0;
  const labelTilt = boilOn && !disabled ? (activeFrame === 1 ? -0.75 : activeFrame === 2 ? 0.75 : 0.15) : 0;
  const shadowJitterX = boilOn && !disabled ? (activeFrame === 1 ? 0.8 : activeFrame === 2 ? -0.6 : 0) : 0;
  const shadowJitterY = boilOn && !disabled ? (activeFrame === 1 ? -0.6 : activeFrame === 2 ? 0.8 : 0) : 0;

  const isPrimary = variant === 'primary';
  const isDanger = variant === 'danger';
  const mouseHovered = hovered && !disabled;
  const fill = disabled
    ? '#e9e6d6'
    : isDanger
      ? mouseHovered
        ? '#e02535'
        : '#c91d2c'
      : isPrimary
        ? mouseHovered
          ? '#38251a'
          : '#261810'
        : mouseHovered
          ? '#f6f4e8'
          : '#fffef8';

  const textColor = disabled
    ? 'text-[#7f6857]'
    : isDanger
      ? 'text-[#fff5f5]'
      : isPrimary
        ? 'text-[#fffef8]'
        : 'text-[#261810]';

  const strokeColor = disabled ? '#917a68' : '#261810';

  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      aria-disabled={disabled}
      aria-label={ariaLabel}
      title={title}
      onClick={disabled ? undefined : onClick}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') {
          setHovered(true);
          if (!disabled) soundFX.playHoverButton();
        }
      }}
      onPointerLeave={() => setHovered(false)}
      className={`relative inline-flex items-center justify-center select-none transition-transform ${
        disabled
          ? 'cursor-not-allowed'
          : 'cursor-pointer hover:-translate-x-[1px] hover:-translate-y-[1px] active:translate-x-[2px] active:translate-y-[2px]'
      } ${textColor} ${className}`}
    >
      <svg
        viewBox={`0 0 ${size.w} ${size.h}`}
        className="pointer-events-none absolute inset-0 w-full h-full overflow-visible"
        aria-hidden="true"
      >
        {!disabled && shadowOffset > 0 && (
          <rect
            x={pad + shadowOffset + shadowJitterX}
            y={pad + shadowOffset + shadowJitterY}
            width={Math.max(4, size.w - pad * 2)}
            height={Math.max(4, size.h - pad * 2)}
            fill="#261810"
          />
        )}
        <rect
          x={pad}
          y={pad}
          width={Math.max(4, size.w - pad * 2)}
          height={Math.max(4, size.h - pad * 2)}
          fill={fill}
        />
        {paths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={idx < 4 ? 2.15 : 1.35}
            strokeOpacity={idx < 4 ? 1 : 0.45}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>

      <span
        style={
          boilOn && !disabled
            ? {
                transform: `translate(${labelShiftX}px, ${labelShiftY}px) rotate(${labelTilt}deg)`,
              }
            : undefined
        }
        className="relative z-10 inline-flex items-center justify-center gap-1.5"
      >
        {children}
      </span>
    </button>
  );
};

interface SketchScrollAreaProps {
  maxHeight: number;
  fixedHeight?: number;
  reserveScrollbarSpace?: boolean;
  scrollResetKey?: string | number;
  seed?: number;
  className?: string;
  children: React.ReactNode;
}

export const SketchScrollArea: React.FC<SketchScrollAreaProps> = ({
  maxHeight,
  fixedHeight,
  reserveScrollbarSpace = false,
  scrollResetKey,
  seed = 313,
  className = '',
  children,
}) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const motionBlurEnabled = useMotionBlurEnabled();
  const rawFilterId = useId();
  const scrollFilterId = `sketch-scroll-blur-${rawFilterId.replace(/:/g, '')}`;
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const thumbGroupRef = useRef<SVGGElement | null>(null);
  const scrollFeBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const dragRef = useRef<{ grabOffset: number } | null>(null);
  const scrollBlurStateRef = useRef({
    lastTop: 0,
    lastTime: 0,
    velY: 0,
    blur: 0,
    active: false,
    rafId: 0,
  });

  const [metrics, setMetrics] = useState({
    scrollHeight: 0,
    clientHeight: 0,
    scrollTop: 0,
  });

  const triggerScrollBlur = useCallback(() => {
    const scrollEl = scrollRef.current;
    const contentEl = contentRef.current;
    const thumbEl = thumbGroupRef.current;
    const fe = scrollFeBlurRef.current;
    const st = scrollBlurStateRef.current;

    if (prefersReducedMotion || !motionBlurEnabled || isMobilePerformanceMode() || !scrollEl || !contentEl || !fe) {
      if (contentEl) contentEl.style.filter = '';
      if (thumbEl) thumbEl.removeAttribute('filter');
      if (fe) fe.setAttribute('stdDeviation', '0 0');
      st.active = false;
      st.blur = 0;
      st.velY = 0;
      return;
    }

    const now = performance.now();
    const curTop = scrollEl.scrollTop;
    const dt = st.lastTime > 0 ? Math.max(0.004, Math.min(0.05, (now - st.lastTime) / 1000)) : 0.016;
    const instVel = st.lastTime > 0 ? (curTop - st.lastTop) / dt : 0;
    st.lastTop = curTop;
    st.lastTime = now;
    st.velY += (instVel - st.velY) * 0.65;

    if (st.rafId) return;

    const tick = (t: number) => {
      const el = scrollRef.current;
      const cEl = contentRef.current;
      const tEl = thumbGroupRef.current;
      const fEl = scrollFeBlurRef.current;
      if (!el || !cEl || !fEl) {
        st.rafId = 0;
        return;
      }
      const frameDt = Math.max(0.004, Math.min(0.04, (t - st.lastTime) / 1000));
      const newTop = el.scrollTop;
      const frameInstVel = (newTop - st.lastTop) / frameDt;
      st.lastTop = newTop;
      st.lastTime = t;

      const velLerp = 1 - Math.exp(-24 * frameDt);
      st.velY += (frameInstVel - st.velY) * velLerp;

      const speedY = Math.abs(st.velY);
      const rawBlur = Math.min(6.5, Math.max(0, (speedY - 60) / 145));
      const blurLerp = 1 - Math.exp(-(rawBlur > st.blur ? 26 : 18) * frameDt);
      st.blur += (rawBlur - st.blur) * blurLerp;

      if (st.blur > 0.06) {
        fEl.setAttribute('stdDeviation', `0 ${st.blur.toFixed(2)}`);
        if (!st.active) {
          cEl.style.filter = `url(#${scrollFilterId})`;
          if (tEl) tEl.setAttribute('filter', `url(#${scrollFilterId})`);
          st.active = true;
        }
        st.rafId = requestAnimationFrame(tick);
      } else {
        cEl.style.filter = '';
        if (tEl) tEl.removeAttribute('filter');
        fEl.setAttribute('stdDeviation', '0 0');
        st.active = false;
        st.blur = 0;
        st.velY = 0;
        st.rafId = 0;
      }
    };

    st.rafId = requestAnimationFrame(tick);
  }, [prefersReducedMotion, motionBlurEnabled, scrollFilterId]);

  useEffect(() => {
    const st = scrollBlurStateRef.current;
    const cEl = contentRef.current;
    const tEl = thumbGroupRef.current;
    return () => {
      if (st.rafId) {
        cancelAnimationFrame(st.rafId);
        st.rafId = 0;
      }
      if (cEl) cEl.style.filter = '';
      if (tEl) tEl.removeAttribute('filter');
    };
  }, []);

  const syncMetrics = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const next = {
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      scrollTop: el.scrollTop,
    };
    setMetrics((prev) =>
      prev.scrollHeight === next.scrollHeight &&
      prev.clientHeight === next.clientHeight &&
      Math.abs(prev.scrollTop - next.scrollTop) < 0.5
        ? prev
        : next
    );
    triggerScrollBlur();
  }, [triggerScrollBlur]);

  useLayoutEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || scrollResetKey === undefined) return;
    scrollEl.scrollTop = 0;
    scrollBlurStateRef.current.lastTop = 0;
    scrollBlurStateRef.current.velY = 0;
    scrollBlurStateRef.current.blur = 0;
    setMetrics((prev) =>
      prev.scrollTop === 0 ? prev : { ...prev, scrollTop: 0 }
    );
  }, [scrollResetKey]);

  useLayoutEffect(() => {
    const scrollEl = scrollRef.current;
    const contentEl = contentRef.current;
    if (!scrollEl) return;
    scrollBlurStateRef.current.lastTop = scrollEl.scrollTop;
    scrollBlurStateRef.current.lastTime = performance.now();
    const updateSize = () => {
      const next = {
        scrollHeight: scrollEl.scrollHeight,
        clientHeight: scrollEl.clientHeight,
        scrollTop: scrollEl.scrollTop,
      };
      setMetrics((prev) =>
        prev.scrollHeight === next.scrollHeight &&
        prev.clientHeight === next.clientHeight &&
        Math.abs(prev.scrollTop - next.scrollTop) < 0.5
          ? prev
          : next
      );
    };
    updateSize();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSize);
      ro.observe(scrollEl);
      if (contentEl) ro.observe(contentEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, [maxHeight, fixedHeight, children]);

  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const effWobble = boilOn ? 1.7 : 0.6;
  const effSeed = seed + boilFrame * 37;

  const maxScroll = Math.max(0, metrics.scrollHeight - metrics.clientHeight);
  const canScroll = maxScroll > 2 && metrics.clientHeight > 24;
  const trackHeight = Math.max(40, metrics.clientHeight - 8);
  const thumbHeight = canScroll
    ? Math.max(28, Math.min(trackHeight - 8, Math.round((metrics.clientHeight / metrics.scrollHeight) * trackHeight)))
    : trackHeight;
  const thumbTravel = Math.max(1, trackHeight - thumbHeight);
  const scrollRatio = maxScroll > 0 ? Math.max(0, Math.min(1, metrics.scrollTop / maxScroll)) : 0;
  const thumbTop = Math.round(scrollRatio * thumbTravel);

  const railPath = useMemo(
    () => buildWobblySegment(11, 3, 11, trackHeight - 3, effSeed + 11, effWobble),
    [trackHeight, effSeed, effWobble]
  );
  const topCapPath = useMemo(
    () => buildWobblySegment(7, 3, 15, 3, effSeed + 23, effWobble * 0.6),
    [effSeed, effWobble]
  );
  const botCapPath = useMemo(
    () => buildWobblySegment(7, trackHeight - 3, 15, trackHeight - 3, effSeed + 31, effWobble * 0.6),
    [trackHeight, effSeed, effWobble]
  );
  const thumbPaths = useMemo(
    () =>
      canScroll
        ? buildSketchRectPaths(12, thumbHeight, 0.5, effSeed + 47, effWobble * 0.75)
        : [],
    [canScroll, thumbHeight, effSeed, effWobble]
  );

  const updateScrollFromLocalY = (localY: number, grabOffset: number) => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || maxScroll <= 0) return;
    const targetTop = Math.max(0, Math.min(thumbTravel, localY - grabOffset));
    scrollEl.scrollTop = (targetTop / thumbTravel) * maxScroll;
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const trackEl = trackRef.current;
    if (!trackEl || !canScroll) return;
    e.stopPropagation();
    const { clientX, clientY } = resolvePointerClientCoords(e.pointerType, e.clientX, e.clientY);
    const { y } = clientToElementLocal(trackEl, clientX, clientY);
    const inThumb = y >= thumbTop - 3 && y <= thumbTop + thumbHeight + 3;
    const grabOffset = inThumb ? y - thumbTop : thumbHeight / 2;
    dragRef.current = { grabOffset };
    if (!inThumb) {
      updateScrollFromLocalY(y, grabOffset);
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture fails
    }
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !trackRef.current) return;
    const { clientX, clientY } = resolvePointerClientCoords(e.pointerType, e.clientX, e.clientY);
    const { y } = clientToElementLocal(trackRef.current, clientX, clientY);
    updateScrollFromLocalY(y, dragRef.current.grabOffset);
  };

  const handleTrackPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return (
    <div className="relative flex items-stretch">
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        className="pointer-events-none absolute opacity-0"
      >
        <defs>
          <filter
            id={scrollFilterId}
            filterUnits="objectBoundingBox"
            x="-10%"
            y="-35%"
            width="120%"
            height="170%"
          >
            <feGaussianBlur ref={scrollFeBlurRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
        </defs>
      </svg>

      <div
        ref={scrollRef}
        onScroll={syncMetrics}
        style={fixedHeight !== undefined ? { height: fixedHeight, maxHeight } : { maxHeight }}
        className={`flex-1 min-w-0 overflow-y-auto overflow-x-hidden sketch-scroll-hide ${className}`}
      >
        <div
          ref={contentRef}
          className={canScroll || reserveScrollbarSpace ? 'pr-7' : undefined}
        >
          {children}
        </div>
      </div>

      {canScroll && (
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerEnd}
          onPointerCancel={handleTrackPointerEnd}
          style={{ height: trackHeight }}
          className="absolute right-0.5 top-1 w-[22px] touch-none cursor-pointer select-none z-20"
          aria-hidden="true"
        >
          <svg
            viewBox={`0 0 22 ${trackHeight}`}
            className="w-full h-full overflow-visible pointer-events-none"
          >
            <path
              d={railPath}
              fill="none"
              stroke="rgba(38, 24, 16, 0.28)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <path
              d={topCapPath}
              fill="none"
              stroke="rgba(38, 24, 16, 0.35)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path
              d={botCapPath}
              fill="none"
              stroke="rgba(38, 24, 16, 0.35)"
              strokeWidth="1.8"
              strokeLinecap="round"
            />

            <g ref={thumbGroupRef} transform={`translate(5, ${thumbTop})`}>
              <rect
                x="2"
                y="2"
                width="12"
                height={thumbHeight}
                rx="1.5"
                fill="rgba(38, 24, 16, 0.22)"
              />
              <rect
                x="0.5"
                y="0.5"
                width="11"
                height={Math.max(6, thumbHeight - 1)}
                rx="1.5"
                fill="#261810"
              />
              {thumbPaths.map((d, idx) => (
                <path
                  key={idx}
                  d={d}
                  fill="none"
                  stroke="#261810"
                  strokeWidth={idx < 4 ? 1.8 : 1.1}
                  strokeOpacity={idx < 4 ? 1 : 0.45}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}
              {/* White ink grip ticks */}
              <line
                x1="3.5"
                y1={thumbHeight / 2 - 2.5}
                x2="8.5"
                y2={thumbHeight / 2 - 2.5}
                stroke="#fffef8"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
              <line
                x1="3.5"
                y1={thumbHeight / 2 + 2.5}
                x2="8.5"
                y2={thumbHeight / 2 + 2.5}
                stroke="#fffef8"
                strokeWidth="1.4"
                strokeLinecap="round"
              />
            </g>
          </svg>
        </div>
      )}
    </div>
  );
};

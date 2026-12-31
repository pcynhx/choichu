import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useLineBoilFrame } from '../utils/lineBoil';
import { useMotionBlurEnabled } from '../utils/motionBlur';
import { setVirtualCursorState } from '../utils/virtualCursor';

const CURSOR_MAIN_PATHS = [
  'M 3.2 3.1 C 3.4 9.5, 4.1 15.2, 4.3 20.9 C 6.2 18.9, 8.1 17.1, 9.7 15.6 C 11.1 18.4, 12.4 20.9, 13.7 23.3 C 14.7 22.7, 15.6 22.2, 16.5 21.7 C 15.2 19.3, 13.8 16.8, 12.5 14.3 C 15 14.1, 17.6 13.9, 20.1 13.6 C 14.4 9.9, 8.9 6.5, 3.2 3.1 Z',
  'M 2.6 3.5 C 4.5 8.8, 3.1 16.2, 5.2 20.1 C 7.2 18.2, 7.3 18.1, 10.6 14.9 C 11.9 17.4, 11.6 21.9, 14.6 23.9 C 15.6 23.1, 14.9 21.2, 17.3 20.9 C 14.4 19.9, 14.8 15.8, 11.6 15.0 C 16.0 14.7, 16.8 12.8, 21.0 14.2 C 13.5 10.7, 9.8 5.4, 2.6 3.5 Z',
  'M 3.9 2.5 C 2.3 10.4, 5.3 14.2, 3.4 21.8 C 5.3 19.9, 9.1 16.0, 8.8 16.6 C 10.2 19.4, 13.4 19.8, 12.8 22.5 C 13.8 21.7, 16.5 23.0, 15.6 22.5 C 16.2 18.4, 12.8 17.8, 13.5 13.4 C 13.9 13.1, 18.7 14.8, 19.1 12.7 C 15.5 8.9, 7.8 7.5, 3.9 2.5 Z',
];

const CURSOR_ECHO_PATHS = [
  'M 3.8 2.6 L 4.9 20.4 L 9.9 15.1 L 14.1 22.8 M 12.9 14.8 L 19.8 13.2 L 3.4 3.7',
  'M 2.8 3.6 L 3.7 21.6 L 10.9 16.2 L 12.9 23.9 M 11.8 13.7 L 21.1 14.5 L 2.5 2.7',
  'M 4.7 2.1 L 5.9 19.4 L 8.8 14.0 L 15.1 21.7 M 13.9 15.8 L 18.6 12.0 L 4.4 4.5',
];

/**
 * Monochrome hand-drawn sketch cursor with slight smooth lag.
 * Only activates on fine-pointer (mouse/trackpad) devices.
 */
interface SketchCursorProps {
  cursorLag?: boolean;
}

export const SketchCursor: React.FC<SketchCursorProps> = ({ cursorLag = true }) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const motionBlurEnabled = useMotionBlurEnabled();
  const boilFrame = useLineBoilFrame();
  const [enabled, setEnabled] = useState(false);
  const cursorLagRef = useRef(cursorLag);
  cursorLagRef.current = cursorLag;
  const cursorRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const blurAlignRef = useRef<SVGGElement | null>(null);
  const blurUnalignRef = useRef<SVGGElement | null>(null);
  const feBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const [isDarkBg, setIsDarkBg] = useState(false);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      setEnabled(false);
      return;
    }
    const mq = window.matchMedia('(pointer: fine)');
    const sync = () => setEnabled(mq.matches);
    sync();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    if (typeof mq.addListener === 'function') {
      mq.addListener(sync);
      return () => mq.removeListener(sync);
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!enabled) {
      setVirtualCursorState(false, -100, -100);
      document.documentElement.classList.remove('sketch-cursor-active');
      return;
    }

    document.documentElement.classList.add('sketch-cursor-active');

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let visible = false;
    let pressed = false;
    let hovering = false;
    let dark = false;
    let smoothTilt = 0;
    let smoothVx = 0;
    let smoothVy = 0;
    let smoothBlur = 0;
    let filterActive = false;
    let rafId = 0;
    let lastTime = performance.now();
    let lastThemeCheck = 0;

    const applyVisibility = () => {
      const el = cursorRef.current;
      if (!el) return;
      el.style.opacity = visible ? '1' : '0';
    };

    const detectContext = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return;
      const interactive = Boolean(
        target.closest('button, a, [role="button"], input, textarea, select, .cursor-pointer')
      );
      hovering = interactive;

      const themeEl = target.closest('[data-cursor-theme]');
      const nextDark = themeEl?.getAttribute('data-cursor-theme') === 'dark';
      if (nextDark !== dark) {
        dark = nextDark;
        setIsDarkBg(nextDark);
      }
    };

    let lastVcx = -100;
    let lastVcy = -100;
    let lastVisible = false;

    const pushVirtualCursor = (vis: boolean, x: number, y: number) => {
      if (vis === lastVisible && Math.abs(x - lastVcx) < 0.05 && Math.abs(y - lastVcy) < 0.05) {
        return;
      }
      lastVisible = vis;
      lastVcx = x;
      lastVcy = y;
      setVirtualCursorState(vis, x, y);
    };

    const ensureLoop = () => {
      if (rafId !== 0) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(tick);
    };

    const handleMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!visible) {
        currentX = targetX;
        currentY = targetY;
        smoothVx = 0;
        smoothVy = 0;
        smoothBlur = 0;
        visible = true;
        pushVirtualCursor(true, currentX, currentY);
        applyVisibility();
      } else if (!cursorLagRef.current) {
        pushVirtualCursor(true, targetX, targetY);
      }
      const now = performance.now();
      if (now - lastThemeCheck >= 80) {
        lastThemeCheck = now;
        const probeX = cursorLagRef.current ? currentX : targetX;
        const probeY = cursorLagRef.current ? currentY : targetY;
        detectContext(document.elementFromPoint(probeX, probeY) ?? e.target);
      }
      ensureLoop();
    };

    const handleDown = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      pressed = true;
      if (!cursorLagRef.current) {
        targetX = e.clientX;
        targetY = e.clientY;
        pushVirtualCursor(true, targetX, targetY);
      }
      const probeX = cursorLagRef.current ? currentX : targetX;
      const probeY = cursorLagRef.current ? currentY : targetY;
      detectContext(visible ? (document.elementFromPoint(probeX, probeY) ?? e.target) : e.target);
      ensureLoop();
    };

    const handleUp = () => {
      pressed = false;
      ensureLoop();
    };

    const handleLeave = () => {
      visible = false;
      pressed = false;
      smoothVx = 0;
      smoothVy = 0;
      smoothBlur = 0;
      pushVirtualCursor(false, currentX, currentY);
      applyVisibility();
      ensureLoop();
    };

    const handleOver = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      const probeX = cursorLagRef.current ? currentX : targetX;
      const probeY = cursorLagRef.current ? currentY : targetY;
      detectContext(visible ? (document.elementFromPoint(probeX, probeY) ?? e.target) : e.target);
      ensureLoop();
    };

    const tick = (now: number) => {
      rafId = 0;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const lerpFactor =
        prefersReducedMotion || !cursorLagRef.current ? 1 : 1 - Math.exp(-24 * dt);
      const prevX = currentX;
      const prevY = currentY;
      currentX += (targetX - currentX) * lerpFactor;
      currentY += (targetY - currentY) * lerpFactor;

      if (Math.abs(targetX - currentX) < 0.08) currentX = targetX;
      if (Math.abs(targetY - currentY) < 0.08) currentY = targetY;

      pushVirtualCursor(visible, currentX, currentY);

      const instVx = visible ? (currentX - prevX) / dt : 0;
      const instVy = visible ? (currentY - prevY) / dt : 0;
      const velLerp = 1 - Math.exp(-28 * dt);
      smoothVx += (instVx - smoothVx) * velLerp;
      smoothVy += (instVy - smoothVy) * velLerp;
      if (Math.abs(smoothVx) < 0.25) smoothVx = 0;
      if (Math.abs(smoothVy) < 0.25) smoothVy = 0;

      const targetTilt = prefersReducedMotion
        ? 0
        : Math.max(-10, Math.min(10, smoothVx * 0.012));
      smoothTilt += (targetTilt - smoothTilt) * (1 - Math.exp(-16 * dt));
      if (Math.abs(targetTilt - smoothTilt) < 0.04) smoothTilt = targetTilt;

      const speed = Math.hypot(smoothVx, smoothVy);
      const rawBlur =
        prefersReducedMotion || !motionBlurEnabled || !visible
          ? 0
          : Math.min(6.4, Math.max(0, (speed - 170) / 245));
      const blurLerp = 1 - Math.exp(-(rawBlur > smoothBlur ? 24 : 18) * dt);
      smoothBlur += (rawBlur - smoothBlur) * blurLerp;
      if (rawBlur === 0 && smoothBlur < 0.04) smoothBlur = 0;

      const el = cursorRef.current;
      const cxStr = currentX.toFixed(1);
      const cyStr = currentY.toFixed(1);
      if (el && (el.dataset.tx !== cxStr || el.dataset.ty !== cyStr)) {
        el.dataset.tx = cxStr;
        el.dataset.ty = cyStr;
        el.style.transform = `translate3d(${cxStr}px, ${cyStr}px, 0)`;
      }

      const pressAngle = pressed ? -6 : 0;
      const svgAngle = smoothTilt + pressAngle;
      const svg = svgRef.current;
      if (svg) {
        const scale = pressed ? 0.86 : hovering ? 1.12 : 1;
        const rotStr = svgAngle.toFixed(1);
        const scStr = String(scale);
        if (svg.dataset.rot !== rotStr || svg.dataset.sc !== scStr) {
          svg.dataset.rot = rotStr;
          svg.dataset.sc = scStr;
          svg.style.transform = `rotate(${rotStr}deg) scale(${scStr})`;
        }
      }

      const alignGroup = blurAlignRef.current;
      const unalignGroup = blurUnalignRef.current;
      const feBlur = feBlurRef.current;
      if (alignGroup && unalignGroup && feBlur) {
        if (smoothBlur > 0.08 && speed > 1) {
          const velAngleDeg = (Math.atan2(smoothVy, smoothVx) * 180) / Math.PI;
          const localAngleDeg = velAngleDeg - svgAngle;
          const angleStr = localAngleDeg.toFixed(1);
          alignGroup.setAttribute('transform', `rotate(${angleStr} 14 14)`);
          unalignGroup.setAttribute('transform', `rotate(${(-localAngleDeg).toFixed(1)} 14 14)`);
          feBlur.setAttribute(
            'stdDeviation',
            `${smoothBlur.toFixed(2)} ${(smoothBlur * 0.08).toFixed(2)}`
          );
          if (!filterActive) {
            alignGroup.setAttribute('filter', 'url(#sketch-cursor-motion-blur)');
            filterActive = true;
          }
        } else if (filterActive) {
          alignGroup.removeAttribute('filter');
          alignGroup.removeAttribute('transform');
          unalignGroup.removeAttribute('transform');
          feBlur.setAttribute('stdDeviation', '0 0');
          filterActive = false;
        }
      }

      const needsMoreFrames =
        currentX !== targetX ||
        currentY !== targetY ||
        Math.abs(smoothVx) > 0 ||
        Math.abs(smoothVy) > 0 ||
        Math.abs(targetTilt - smoothTilt) > 0 ||
        smoothBlur > 0 ||
        filterActive;

      if (needsMoreFrames) {
        rafId = requestAnimationFrame(tick);
      }
    };

    window.addEventListener('pointermove', handleMove, { capture: true, passive: true });
    window.addEventListener('pointerover', handleOver, { capture: true, passive: true });
    window.addEventListener('pointerdown', handleDown, { capture: true, passive: true });
    window.addEventListener('pointerup', handleUp, { capture: true, passive: true });
    window.addEventListener('pointercancel', handleLeave, { capture: true, passive: true });
    document.addEventListener('mouseleave', handleLeave);
    window.addEventListener('blur', handleLeave);

    return () => {
      cancelAnimationFrame(rafId);
      setVirtualCursorState(false, currentX, currentY);
      document.documentElement.classList.remove('sketch-cursor-active');
      window.removeEventListener('pointermove', handleMove, { capture: true });
      window.removeEventListener('pointerover', handleOver, { capture: true });
      window.removeEventListener('pointerdown', handleDown, { capture: true });
      window.removeEventListener('pointerup', handleUp, { capture: true });
      window.removeEventListener('pointercancel', handleLeave, { capture: true });
      document.removeEventListener('mouseleave', handleLeave);
      window.removeEventListener('blur', handleLeave);
    };
  }, [enabled, prefersReducedMotion, motionBlurEnabled]);

  if (!enabled) return null;

  const mainStroke = isDarkBg ? '#fcfbf2' : '#261810';
  const mainFill = isDarkBg ? '#261810' : '#fffef8';
  const sketchEcho = isDarkBg ? 'rgba(252, 251, 242, 0.42)' : 'rgba(38, 24, 16, 0.34)';

  return (
    <div
      ref={cursorRef}
      aria-hidden="true"
      className="fixed top-0 left-0 z-[9999] pointer-events-none opacity-0 transition-opacity duration-150 will-change-transform"
    >
      <svg
        ref={svgRef}
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        className="overflow-visible origin-[3px_3px] -translate-x-[3px] -translate-y-[3px] will-change-transform"
      >
        <defs>
          <filter
            id="sketch-cursor-motion-blur"
            filterUnits="userSpaceOnUse"
            x="-28"
            y="-28"
            width="84"
            height="84"
          >
            <feGaussianBlur ref={feBlurRef} in="SourceGraphic" stdDeviation="0 0" edgeMode="none" />
          </filter>
        </defs>

        <g ref={blurAlignRef}>
          <g ref={blurUnalignRef}>
            {/* Subtle hand-drawn offset shadow */}
            <path
              d="M 5.4 5.2 L 6.6 22.8 L 11.4 17.8 L 15.2 25.2 L 18.2 23.6 L 14.3 16.4 L 21.8 15.9 Z"
              fill={isDarkBg ? 'rgba(255, 254, 248, 0.16)' : 'rgba(38, 24, 16, 0.18)'}
            />

            {/* Main wobbly hand-inked arrow pointer */}
            <path
              d={CURSOR_MAIN_PATHS[boilFrame]}
              fill={mainFill}
              stroke={mainStroke}
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Second loose sketch pass for authentic pen feel */}
            <path
              d={CURSOR_ECHO_PATHS[boilFrame]}
              stroke={sketchEcho}
              strokeWidth="0.95"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </svg>
    </div>
  );
};

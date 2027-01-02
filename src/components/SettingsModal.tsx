import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Music, Settings, Volume1, Volume2, VolumeX, X } from 'lucide-react';
import { GameSettings, MobileMode } from '../types/settings';
import { isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
import { soundFX } from '../utils/sound';
import { clientToElementLocal, getStageSize } from '../utils/viewport';
import { SketchButton, SketchFrame, SketchScrollArea } from './SketchUI';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onToggleMute?: () => void;
  onClose: () => void;
  onTriggerHardcore?: (origin: { x: number; y: number }) => void;
  hardcoreTransitioning?: boolean;
  showForbiddenSetting?: boolean;
  onExitComplete?: () => void;
}

const ToggleButton: React.FC<{
  checked: boolean;
  onToggle: () => void;
  seed: number;
  label: string;
  danger?: boolean;
}> = ({ checked, onToggle, seed, label, danger = false }) => (
  <SketchButton
    variant={checked ? (danger ? 'danger' : 'primary') : 'secondary'}
    seed={seed}
    shadowOffset={2}
    onClick={onToggle}
    ariaLabel={`${label}: ${checked ? 'bật' : 'tắt'}`}
    className="min-w-[78px] h-[38px] px-3.5 text-[15px] font-bold"
  >
    <span className="translate-y-[1px]">{checked ? 'bật' : 'tắt'}</span>
  </SketchButton>
);

const MOBILE_OPTIONS: { value: MobileMode; label: string }[] = [
  { value: 'auto', label: 'tự động' },
  { value: 'on', label: 'bật' },
  { value: 'off', label: 'tắt' },
];

type AudioKnob = 'volume' | 'bgmVolume' | 'sfxVolume';

const DIVIDER_PATHS = [
  'M 2 6 Q 90 3, 180 7 T 358 5',
  'M 2 5 Q 100 9, 190 4 T 358 7',
  'M 2 7 Q 85 4, 175 8 T 358 4',
];

const SLIDER_TRACK_PATHS = [
  'M 4 11 Q 85 8.5, 165 11.5 T 316 10.5',
  'M 4 12 Q 95 13.5, 170 9.5 T 316 12',
  'M 4 10 Q 75 12.5, 160 10 T 316 11.5',
];

const SLIDER_THUMB_PATHS = [
  'M 2 3 L 18 2.5 L 18.5 18.5 L 2.5 18 Z',
  'M 3 2 L 19 3.5 L 17.5 19 L 2 17.5 Z',
  'M 2.5 3.5 L 17.5 2 L 19 18 L 3 19 Z',
];

const GEAR_TILTS = [-5, 4, -2];
const HEADING_TILTS = [-0.6, 0.7, -0.35];

const BoilingDivider: React.FC<{ dashed?: boolean; boilFrame: number }> = ({
  dashed = true,
  boilFrame,
}) => (
  <svg
    viewBox="0 0 360 12"
    preserveAspectRatio="none"
    className="w-full h-3 overflow-visible"
    aria-hidden="true"
  >
    <path
      d={DIVIDER_PATHS[boilFrame]}
      fill="none"
      stroke="rgba(38, 24, 16, 0.25)"
      strokeWidth={dashed ? 2 : 2.4}
      strokeDasharray={dashed ? '8 6' : undefined}
      strokeLinecap="round"
    />
  </svg>
);

const TripleBoilingSlider: React.FC<{
  volume: number;
  bgmVolume: number;
  sfxVolume: number;
  onChangeAll: (next: { volume: number; bgmVolume: number; sfxVolume: number }) => void;
  boilFrame: number;
  boilOn: boolean;
}> = ({ volume, bgmVolume, sfxVolume, onChangeAll, boilFrame, boilOn }) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [draggingKnob, setDraggingKnob] = useState<AudioKnob | null>(null);

  const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
  const clampRatio = (r: number) => Math.max(0, Math.min(1, r));
  const volPct = clampPct(volume);
  const bgmPct = Math.min(volPct, clampPct(bgmVolume));
  const sfxPct = Math.min(volPct, clampPct(sfxVolume));

  // Store floating ratios (capped at <= 1) so dragging "tổng" scales both proportionally and never lets them exceed "tổng"
  const ratiosRef = useRef<{ bgm: number; sfx: number }>({
    bgm: volPct > 0 ? clampRatio(bgmPct / volPct) : 0.75,
    sfx: volPct > 0 ? clampRatio(sfxPct / volPct) : 1,
  });

  // Sync external changes when not actively dragging "tổng"
  useEffect(() => {
    if (draggingKnob === 'volume') return;
    if (volPct > 0) {
      ratiosRef.current = {
        bgm: clampRatio(bgmPct / volPct),
        sfx: clampRatio(sfxPct / volPct),
      };
    }
  }, [volPct, bgmPct, sfxPct, draggingKnob]);

  const applyKnobValue = React.useCallback(
    (knob: AudioKnob, nextVal: number) => {
      const clamped = clampPct(nextVal);
      if (knob === 'volume') {
        const nextBgm = Math.min(clamped, clampPct(clamped * ratiosRef.current.bgm));
        const nextSfx = Math.min(clamped, clampPct(clamped * ratiosRef.current.sfx));
        if (clamped !== volPct) soundFX.playSliderTick(clamped);
        onChangeAll({ volume: clamped, bgmVolume: nextBgm, sfxVolume: nextSfx });
        return;
      }
      if (knob === 'bgmVolume') {
        const capped = Math.min(volPct, clamped);
        if (volPct > 0) {
          ratiosRef.current.bgm = clampRatio(capped / volPct);
        }
        if (capped !== bgmPct) soundFX.playSliderTick(capped);
        onChangeAll({ volume: volPct, bgmVolume: capped, sfxVolume: sfxPct });
        return;
      }
      const capped = Math.min(volPct, clamped);
      if (volPct > 0) {
        ratiosRef.current.sfx = clampRatio(capped / volPct);
      }
      if (capped !== sfxPct) soundFX.playSliderTick(capped);
      onChangeAll({ volume: volPct, bgmVolume: bgmPct, sfxVolume: capped });
    },
    [onChangeAll, volPct, bgmPct, sfxPct]
  );

  const clientToPercent = React.useCallback((clientX: number, clientY: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const width = Math.max(1, el.clientWidth || el.offsetWidth);
    const local = clientToElementLocal(el, clientX, clientY);
    const pad = 11;
    const usable = Math.max(1, width - pad * 2);
    return clampPct(((local.x - pad) / usable) * 100);
  }, []);

  const startKnobDrag = (knob: AudioKnob, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (knob === 'volume' && volPct > 0) {
      ratiosRef.current = {
        bgm: clampRatio(bgmPct / volPct),
        sfx: clampRatio(sfxPct / volPct),
      };
    }
    setDraggingKnob(knob);
    const target = e.currentTarget as HTMLElement;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    const pct = clientToPercent(e.clientX, e.clientY);
    applyKnobValue(knob, pct);
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pct = clientToPercent(e.clientX, e.clientY);
    const dVol = Math.abs(pct - volPct);
    const dBgm = Math.abs(pct - bgmPct);
    const dSfx = Math.abs(pct - sfxPct);
    let targetKnob: AudioKnob = 'volume';
    if (dBgm < dVol && dBgm <= dSfx) targetKnob = 'bgmVolume';
    else if (dSfx < dVol && dSfx < dBgm) targetKnob = 'sfxVolume';
    startKnobDrag(targetKnob, e);
  };

  const endDrag = (e: React.PointerEvent) => {
    if (!draggingKnob) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    const cur = e.currentTarget as HTMLElement;
    try {
      if (cur.hasPointerCapture(e.pointerId)) cur.releasePointerCapture(e.pointerId);
      if (target && target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setDraggingKnob(null);
  };

  const handleKeyDown = (knob: AudioKnob, current: number, e: React.KeyboardEvent) => {
    const maxAllowed = knob === 'volume' ? 100 : volPct;
    let delta = 0;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = 2;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -2;
    else if (e.key === 'PageUp') delta = 10;
    else if (e.key === 'PageDown') delta = -10;
    else if (e.key === 'Home') {
      e.preventDefault();
      applyKnobValue(knob, 0);
      return;
    } else if (e.key === 'End') {
      e.preventDefault();
      applyKnobValue(knob, maxAllowed);
      return;
    }
    if (delta !== 0) {
      e.preventDefault();
      applyKnobValue(knob, current + delta);
    }
  };

  const jx = boilOn && !prefersReducedMotion ? (boilFrame === 1 ? 0.7 : boilFrame === 2 ? -0.7 : 0) : 0;
  const jy = boilOn && !prefersReducedMotion ? (boilFrame === 1 ? -0.6 : boilFrame === 2 ? 0.6 : 0) : 0;
  const tilt = boilOn && !prefersReducedMotion ? (boilFrame === 1 ? 3 : boilFrame === 2 ? -3 : -0.8) : 0;

  return (
    <div
      ref={trackRef}
      onPointerDown={handleTrackPointerDown}
      onPointerMove={(e) => {
        if (draggingKnob) applyKnobValue(draggingKnob, clientToPercent(e.clientX, e.clientY));
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="relative w-full h-[82px] select-none touch-none cursor-pointer"
    >
      {/* Single hand-drawn boiling track in vertical center */}
      <svg
        viewBox="0 0 320 22"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 w-full h-[22px] overflow-visible"
      >
        <path
          d={SLIDER_TRACK_PATHS[boilFrame]}
          fill="none"
          stroke="#261810"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d={SLIDER_TRACK_PATHS[boilFrame]}
          fill="none"
          stroke="#fffef8"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {volPct > 0 && (
          <line
            x1="4"
            y1={boilFrame === 1 ? 12 : boilFrame === 2 ? 10 : 11}
            x2={4 + (312 * volPct) / 100}
            y2={boilFrame === 1 ? 11 : boilFrame === 2 ? 11.5 : 10.5}
            stroke="#261810"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeOpacity={0.32}
          />
        )}
      </svg>

      {/* Knob 1 (top lane): Nhạc nền (BGM <= tổng) */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="âm lượng nhạc nền"
        aria-valuemin={0}
        aria-valuemax={volPct}
        aria-valuenow={bgmPct}
        onPointerDown={(e) => startKnobDrag('bgmVolume', e)}
        onKeyDown={(e) => handleKeyDown('bgmVolume', bgmPct, e)}
        style={{
          left: `calc(11px + (100% - 22px) * ${bgmPct / 100} + ${jx}px)`,
          transform: `translateX(-50%) translateY(${jy}px)`,
        }}
        className={`absolute top-0 z-20 flex flex-col items-center cursor-grab active:cursor-grabbing focus:outline-none ${
          draggingKnob === 'bgmVolume' ? 'z-40' : ''
        }`}
      >
        <div className="relative flex items-center justify-center">
          <div
            style={{ transform: `rotate(${-tilt * 0.7}deg)` }}
            className={`w-[22px] h-[22px] rounded-full bg-[#b91c1c] border-[2px] border-[#261810] shadow-[1.5px_1.5px_0_#261810] flex items-center justify-center text-[#fffef8] transition-transform ${
              draggingKnob === 'bgmVolume' ? 'scale-110' : 'hover:scale-105'
            }`}
          >
            <Music className="w-3 h-3" strokeWidth={2.5} />
          </div>
          <span
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] font-bold leading-none px-1.5 py-[3px] rounded-[3px] bg-[#fffef8]/92 border border-[#261810]/15 text-[#b91c1c] shadow-[1px_1px_0_rgba(38,24,16,0.1)] ${
              bgmPct > 52 ? 'right-[calc(100%+5px)]' : 'left-[calc(100%+5px)]'
            }`}
          >
            nhạc nền <span className="font-num tabular-nums">{bgmPct}%</span>
          </span>
        </div>
        <div className="w-[2px] h-[11px] bg-[#261810]" />
      </div>

      {/* Knob 2 (bottom lane): Hiệu ứng (SFX <= tổng) */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="âm lượng hiệu ứng"
        aria-valuemin={0}
        aria-valuemax={volPct}
        aria-valuenow={sfxPct}
        onPointerDown={(e) => startKnobDrag('sfxVolume', e)}
        onKeyDown={(e) => handleKeyDown('sfxVolume', sfxPct, e)}
        style={{
          left: `calc(11px + (100% - 22px) * ${sfxPct / 100} - ${jx}px)`,
          transform: `translateX(-50%) translateY(${-jy}px)`,
        }}
        className={`absolute bottom-0 z-20 flex flex-col items-center cursor-grab active:cursor-grabbing focus:outline-none ${
          draggingKnob === 'sfxVolume' ? 'z-40' : ''
        }`}
      >
        <div className="w-[2px] h-[11px] bg-[#261810]" />
        <div className="relative flex items-center justify-center">
          <div
            style={{ transform: `rotate(${tilt * 0.7}deg)` }}
            className={`w-[22px] h-[22px] rounded-md rotate-45 bg-[#fffef8] border-[2px] border-[#261810] shadow-[1.5px_1.5px_0_#261810] flex items-center justify-center text-[#261810] transition-transform ${
              draggingKnob === 'sfxVolume' ? 'scale-110' : 'hover:scale-105'
            }`}
          >
            <Volume1 className="w-3 h-3 -rotate-45" strokeWidth={2.6} />
          </div>
          <span
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] font-bold leading-none px-1.5 py-[3px] rounded-[3px] bg-[#fffef8]/92 border border-[#261810]/15 text-[#261810] shadow-[1px_1px_0_rgba(38,24,16,0.1)] ${
              sfxPct > 52 ? 'right-[calc(100%+6px)]' : 'left-[calc(100%+6px)]'
            }`}
          >
            hiệu ứng <span className="font-num tabular-nums">{sfxPct}%</span>
          </span>
        </div>
      </div>

      {/* Knob 3 (center track): Tổng (Master - scales both proportionally) */}
      <div
        role="slider"
        tabIndex={0}
        aria-label="âm lượng tổng"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={volPct}
        onPointerDown={(e) => startKnobDrag('volume', e)}
        onKeyDown={(e) => handleKeyDown('volume', volPct, e)}
        style={{
          left: `calc(11px + (100% - 22px) * ${volPct / 100} + ${jx}px)`,
          transform: `translateX(-50%) translateY(calc(-50% + ${jy}px))`,
        }}
        className={`absolute top-1/2 z-30 flex items-center justify-center cursor-grab active:cursor-grabbing focus:outline-none ${
          draggingKnob === 'volume' ? 'z-40' : ''
        }`}
      >
        <div
          style={{ transform: `rotate(${tilt}deg)` }}
          className={`w-[22px] h-[22px] transition-transform ${
            draggingKnob === 'volume' ? 'scale-115' : 'hover:scale-105'
          }`}
        >
          <svg viewBox="0 0 21 21" className="w-full h-full overflow-visible">
            <rect x="3.5" y="4" width="16" height="16" fill="rgba(38, 24, 16,0.28)" />
            <path
              d={SLIDER_THUMB_PATHS[boilFrame]}
              fill="#261810"
              stroke="#fffef8"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <circle cx="10.5" cy="10.5" r="2.4" fill="#fffef8" />
          </svg>
        </div>
        <span
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap text-[11px] font-bold leading-none px-1.5 py-[3px] rounded-[3px] bg-[#261810] text-[#fffef8] shadow-[1px_1px_0_rgba(38,24,16,0.25)] ${
            volPct > 52 ? 'right-[calc(100%+5px)]' : 'left-[calc(100%+5px)]'
          }`}
        >
          tổng <span className="font-num tabular-nums">{volPct}%</span>
        </span>
      </div>
    </div>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onChange,
  onToggleMute,
  onClose,
  onTriggerHardcore,
  hardcoreTransitioning = false,
  showForbiddenSetting = false,
  onExitComplete,
}) => {
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const forbiddenWrapRef = useRef<HTMLDivElement | null>(null);
  const forbiddenRowRef = useRef<HTMLDivElement | null>(null);
  const stainContainerRef = useRef<HTMLDivElement | null>(null);
  const stainBlobRef = useRef<HTMLDivElement | null>(null);
  const lastAudioRef = useRef<{ volume: number; bgmVolume: number; sfxVolume: number }>({
    volume: settings.volume > 0 ? settings.volume : 100,
    bgmVolume: settings.bgmVolume > 0 ? settings.bgmVolume : 75,
    sfxVolume: settings.sfxVolume > 0 ? settings.sfxVolume : 100,
  });
  const isSoundOn = settings.volume > 0 && (settings.bgmVolume > 0 || settings.sfxVolume > 0);
  if (isSoundOn) {
    lastAudioRef.current = {
      volume: settings.volume,
      bgmVolume: settings.bgmVolume,
      sfxVolume: settings.sfxVolume,
    };
  }

  const syncForbiddenStain = React.useCallback(() => {
    const containerEl = stainContainerRef.current;
    const blobEl = stainBlobRef.current;
    const rowEl = forbiddenRowRef.current;
    if (!containerEl || !blobEl || !rowEl) return;

    const offsetRoot = containerEl.offsetParent as HTMLElement | null;
    if (!offsetRoot) return;

    // Walk unrotated DOM layout offsets instead of getBoundingClientRect() so 90deg portrait rotation doesn't swap axes
    let rowLeft = 0;
    let rowTop = 0;
    let cur: HTMLElement | null = rowEl;
    let guard = 0;
    while (cur && cur !== offsetRoot && guard < 24) {
      rowLeft += cur.offsetLeft;
      rowTop += cur.offsetTop;
      const nextOp = cur.offsetParent as HTMLElement | null;
      if (nextOp && nextOp !== offsetRoot) {
        rowLeft += nextOp.clientLeft;
        rowTop += nextOp.clientTop;
      }
      cur = nextOp;
      guard++;
    }
    if (cur !== offsetRoot) return;

    let scrollAncestor: HTMLElement | null = rowEl.parentElement;
    let scrollGuard = 0;
    while (scrollAncestor && scrollAncestor !== offsetRoot && scrollGuard < 24) {
      rowLeft -= scrollAncestor.scrollLeft;
      rowTop -= scrollAncestor.scrollTop;
      scrollAncestor = scrollAncestor.parentElement;
      scrollGuard++;
    }

    rowLeft -= containerEl.offsetLeft;
    rowTop -= containerEl.offsetTop;

    const rowW = rowEl.offsetWidth;
    const rowH = rowEl.offsetHeight;
    if (rowW <= 0 || rowH <= 0) return;

    const cy = rowTop + rowH * 0.5;
    const leftCx = rowLeft + rowW * 0.24;
    const leftRx = Math.max(120, rowW * 0.44);
    const leftRy = Math.max(78, rowH * 1.62);

    const midCx = rowLeft + rowW * 0.55;
    const midCy = cy + 2;
    const midRx = Math.max(148, rowW * 0.62);
    const midRy = Math.max(88, rowH * 1.82);

    const rightCx = rowLeft + rowW + 22;
    const rightCy = cy + rowH * 0.42;
    const rightRx = Math.max(168, rowW * 0.66);
    const rightRy = Math.max(102, rowH * 2.15);

    blobEl.style.background = [
      `radial-gradient(ellipse ${rightRx.toFixed(0)}px ${rightRy.toFixed(0)}px at ${rightCx.toFixed(0)}px ${rightCy.toFixed(0)}px, #050102 0%, rgba(12, 2, 4, 0.94) 24%, rgba(44, 4, 9, 0.8) 42%, rgba(102, 10, 20, 0.54) 58%, rgba(146, 18, 30, 0.26) 74%, rgba(164, 24, 36, 0.08) 88%, rgba(164, 24, 36, 0) 100%)`,
      `radial-gradient(ellipse ${midRx.toFixed(0)}px ${midRy.toFixed(0)}px at ${midCx.toFixed(0)}px ${midCy.toFixed(0)}px, rgba(8, 2, 4, 0.94) 0%, rgba(18, 3, 6, 0.86) 28%, rgba(62, 6, 12, 0.66) 46%, rgba(114, 12, 22, 0.4) 64%, rgba(154, 20, 32, 0.16) 80%, rgba(164, 24, 36, 0.04) 92%, rgba(164, 24, 36, 0) 100%)`,
      `radial-gradient(ellipse ${leftRx.toFixed(0)}px ${leftRy.toFixed(0)}px at ${leftCx.toFixed(0)}px ${cy.toFixed(0)}px, rgba(8, 2, 4, 0.94) 0%, rgba(16, 3, 6, 0.85) 30%, rgba(66, 7, 13, 0.6) 50%, rgba(118, 13, 24, 0.34) 68%, rgba(156, 20, 32, 0.12) 84%, rgba(164, 24, 36, 0) 100%)`,
    ].join(', ');
  }, []);

  useEffect(() => {
    if (!open || settings.hardcoreMode || !showForbiddenSetting) return;
    syncForbiddenStain();
    const raf = requestAnimationFrame(syncForbiddenStain);
    const t1 = window.setTimeout(syncForbiddenStain, 90);
    const t2 = window.setTimeout(syncForbiddenStain, 240);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(syncForbiddenStain);
      if (stainContainerRef.current) ro.observe(stainContainerRef.current);
      if (forbiddenRowRef.current) ro.observe(forbiddenRowRef.current);
    }
    window.addEventListener('resize', syncForbiddenStain);
    window.addEventListener('orientationchange', syncForbiddenStain);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      ro?.disconnect();
      window.removeEventListener('resize', syncForbiddenStain);
      window.removeEventListener('orientationchange', syncForbiddenStain);
    };
  }, [open, settings.hardcoreMode, showForbiddenSetting, syncForbiddenStain]);

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const gearTilt = boilOn ? GEAR_TILTS[boilFrame] : 0;
  const headingTilt = boilOn ? HEADING_TILTS[boilFrame] : 0;

  return (
    <AnimatePresence onExitComplete={onExitComplete}>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-[#fffef8]/92 flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ scale: 0.92, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[780px] max-h-[90%] flex flex-col"
          >
            <div onScrollCapture={syncForbiddenStain} className="w-full">
              <SketchFrame
                seed={717}
                fill="#fffef8"
                stroke="#261810"
                strokeWidth={2.7}
                shadowOffset={7}
                wobble={1.3}
                className="w-full p-3.5 sm:p-5 overflow-hidden"
              >
                {!settings.hardcoreMode && showForbiddenSetting && (
                  <div
                    ref={stainContainerRef}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 z-[1] overflow-hidden"
                  >
                    <div ref={stainBlobRef} className="pointer-events-none absolute inset-0" />
                  </div>
                )}
                <SketchScrollArea
                  maxHeight={Math.max(150, getStageSize().height - 84)}
                  seed={790}
                  className="relative z-10 px-3 py-2 sm:px-4 sm:py-2.5"
                >
                {/* Header */}
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5 text-xl font-bold text-[#261810]">
                    <span
                      style={{ transform: `rotate(${gearTilt}deg)` }}
                      className="inline-flex"
                    >
                      <Settings className="w-5 h-5" />
                    </span>
                    <span
                      style={{ transform: `rotate(${headingTilt}deg)` }}
                      className="hc-title inline-block translate-y-[1px]"
                    >
                      cài đặt
                    </span>
                  </div>
                  <SketchButton
                    variant="secondary"
                    seed={718}
                    shadowOffset={3}
                    onClick={onClose}
                    ariaLabel="đóng"
                    className="w-10 h-10"
                  >
                    <X className="w-5 h-5" />
                  </SketchButton>
                </div>

                <BoilingDivider dashed={false} boilFrame={boilFrame} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 text-[#261810]">
                  {/* Left column: thị giác */}
                  <section>
                    <h3
                      style={{ transform: `rotate(${headingTilt}deg)` }}
                      className="inline-block text-xl font-bold text-[#261810] mb-3 tracking-wide"
                    >
                      thị giác
                    </h3>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-base">hiệu ứng frame-by-frame</span>
                        <ToggleButton
                          checked={settings.frameByFrame}
                          onToggle={() => update('frameByFrame', !settings.frameByFrame)}
                          seed={721}
                          label="hiệu ứng frame-by-frame"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-base">hiệu ứng motion blur</span>
                        <ToggleButton
                          checked={settings.motionBlur}
                          onToggle={() => update('motionBlur', !settings.motionBlur)}
                          seed={725}
                          label="hiệu ứng motion blur"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-base">tốc độ chậm hơn</span>
                        <ToggleButton
                          checked={settings.slowerSpeed}
                          onToggle={() => update('slowerSpeed', !settings.slowerSpeed)}
                          seed={723}
                          label="tốc độ chậm hơn"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-base">chú thích từ điển</span>
                        <ToggleButton
                          checked={settings.showDictionary}
                          onToggle={() => update('showDictionary', !settings.showDictionary)}
                          seed={737}
                          label="chú thích từ điển"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-base">độ trễ chuột</span>
                        <ToggleButton
                          checked={settings.cursorLag}
                          onToggle={() => update('cursorLag', !settings.cursorLag)}
                          seed={731}
                          label="độ trễ chuột"
                        />
                      </div>
                      {!settings.hardcoreMode && (
                        <>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-base whitespace-nowrap">màu giấy</span>
                            <div className="flex items-center gap-2 shrink-0">
                              {(
                                [
                                  { value: 'newsprint' as const, label: 'giấy báo' },
                                  { value: 'print' as const, label: 'giấy in' },
                                ]
                              ).map((opt, idx) => (
                                <SketchButton
                                  key={opt.value}
                                  variant={settings.paperTheme === opt.value ? 'primary' : 'secondary'}
                                  seed={742 + idx * 5}
                                  shadowOffset={2}
                                  onClick={() => update('paperTheme', opt.value)}
                                  className="h-[38px] px-2.5 text-[14px] font-bold whitespace-nowrap"
                                >
                                  <span className="translate-y-[1px]">{opt.label}</span>
                                </SketchButton>
                              ))}
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-base whitespace-nowrap">phông chữ</span>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {(
                                [
                                  { value: 'handwriting' as const, label: 'viết tay' },
                                  { value: 'print' as const, label: 'nghiêm túc' },
                                  { value: 'modern' as const, label: 'hiện đại' },
                                ]
                              ).map((opt, idx) => (
                                <SketchButton
                                  key={opt.value}
                                  variant={settings.fontStyle === opt.value ? 'primary' : 'secondary'}
                                  seed={754 + idx * 5}
                                  shadowOffset={2}
                                  onClick={() => update('fontStyle', opt.value)}
                                  className="h-[36px] px-2 text-[13px] font-bold whitespace-nowrap"
                                >
                                  <span className="translate-y-[1px]">{opt.label}</span>
                                </SketchButton>
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </section>

                  {/* Right column: thính giác & thiết bị */}
                  <div className="space-y-5 border-t-2 sm:border-t-0 sm:border-l-2 border-dashed border-[#261810]/20 pt-5 sm:pt-0 sm:pl-6 flex flex-col justify-start">
                    {/* Section 2: thính giác */}
                    <section>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <h3
                          style={{ transform: `rotate(${-headingTilt}deg)` }}
                          className="inline-block text-xl font-bold text-[#261810] tracking-wide"
                        >
                          thính giác
                        </h3>
                        <SketchButton
                          variant={isSoundOn ? 'primary' : 'secondary'}
                          seed={761}
                          shadowOffset={2}
                          onClick={() => {
                            if (onToggleMute) {
                              onToggleMute();
                            } else if (isSoundOn) {
                              lastAudioRef.current = {
                                volume: settings.volume,
                                bgmVolume: settings.bgmVolume,
                                sfxVolume: settings.sfxVolume,
                              };
                              onChange({ ...settings, volume: 0, bgmVolume: 0, sfxVolume: 0 });
                            } else {
                              const saved = lastAudioRef.current;
                              const restoreVol = saved.volume > 0 ? saved.volume : 100;
                              const hasSub = saved.bgmVolume > 0 || saved.sfxVolume > 0;
                              onChange({
                                ...settings,
                                volume: restoreVol,
                                bgmVolume: hasSub
                                  ? Math.min(restoreVol, saved.bgmVolume)
                                  : Math.min(restoreVol, 75),
                                sfxVolume: hasSub
                                  ? Math.min(restoreVol, saved.sfxVolume)
                                  : restoreVol,
                              });
                            }
                          }}
                          ariaLabel={isSoundOn ? 'tắt toàn bộ âm thanh' : 'bật lại âm thanh'}
                          title={isSoundOn ? 'tắt toàn bộ âm thanh' : 'bật lại âm thanh'}
                          className="w-9 h-9 flex items-center justify-center"
                        >
                          {isSoundOn ? (
                            <Volume2 className="w-[18px] h-[18px]" strokeWidth={2.4} />
                          ) : (
                            <VolumeX
                              className="w-[18px] h-[18px] text-[#b91c1c]"
                              strokeWidth={2.4}
                            />
                          )}
                        </SketchButton>
                      </div>

                      <TripleBoilingSlider
                        volume={settings.volume}
                        bgmVolume={settings.bgmVolume}
                        sfxVolume={settings.sfxVolume}
                        onChangeAll={(nextAudio) => onChange({ ...settings, ...nextAudio })}
                        boilFrame={boilFrame}
                        boilOn={boilOn}
                      />
                    </section>

                    <BoilingDivider dashed boilFrame={boilFrame} />

                    {/* Section 3: thiết bị */}
                    <section className="pb-1">
                      <h3
                        style={{ transform: `rotate(${headingTilt}deg)` }}
                        className="inline-block text-xl font-bold text-[#261810] mb-3 tracking-wide"
                      >
                        thiết bị
                      </h3>
                      <div className="flex flex-col gap-2.5">
                        <span className="text-base">mobile</span>
                        <div className="grid grid-cols-3 gap-2.5">
                          {MOBILE_OPTIONS.map((opt, idx) => (
                            <SketchButton
                              key={opt.value}
                              variant={settings.mobileMode === opt.value ? 'primary' : 'secondary'}
                              seed={730 + idx * 5}
                              shadowOffset={3}
                              onClick={() => update('mobileMode', opt.value)}
                              className="h-[40px] px-2 text-[14px] font-bold whitespace-nowrap"
                            >
                              <span className="translate-y-[1px]">{opt.label}</span>
                            </SketchButton>
                          ))}
                        </div>
                      </div>
                    </section>

                    {(settings.hardcoreMode || showForbiddenSetting) && (
                      <>
                        <BoilingDivider dashed boilFrame={boilFrame} />

                        {/* Forbidden setting row (or eerie empty void once triggered) */}
                        <section className="pb-1">
                          {settings.hardcoreMode ? (
                            <div
                              aria-hidden="true"
                              className="h-[46px] w-full rounded-sm bg-black/55 border border-dashed border-[#e8303e]/18 shadow-[inset_0_2px_12px_rgba(0,0,0,0.85)]"
                            />
                          ) : (
                            <div
                              ref={forbiddenRowRef}
                              className="relative flex items-center justify-between gap-2.5 min-h-[48px] pl-2.5 sm:pl-1.5"
                            >
                              <span
                                className="font-protest-revolution text-[17.5px] sm:text-[21px] leading-none text-[#fff5f5] tracking-wide translate-y-[1px]"
                                style={{ textShadow: '0 1px 6px rgba(0,0,0,0.9)' }}
                              >
                                đừng tắt cài đặt này
                              </span>
                              <div ref={forbiddenWrapRef} className="shrink-0">
                                <ToggleButton
                                  checked={!hardcoreTransitioning}
                                  onToggle={() => {
                                    if (hardcoreTransitioning) return;
                                    const rect = forbiddenWrapRef.current?.getBoundingClientRect();
                                    const origin = rect
                                      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
                                      : { x: window.innerWidth / 2, y: window.innerHeight / 2 };
                                    onTriggerHardcore?.(origin);
                                  }}
                                  seed={799}
                                  label="đừng tắt cài đặt này"
                                  danger
                                />
                              </div>
                            </div>
                          )}
                        </section>
                      </>
                    )}
                  </div>
                </div>
              </SketchScrollArea>
            </SketchFrame>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

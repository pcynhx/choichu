import React, { useEffect, useId, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Settings, Volume2, VolumeX, X } from 'lucide-react';
import { GameSettings, MobileMode } from '../types/settings';
import { isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
import { useMotionBlurEnabled } from '../utils/motionBlur';
import { getStageSize } from '../utils/viewport';
import { SketchButton, SketchFrame, SketchScrollArea } from './SketchUI';

interface SettingsModalProps {
  open: boolean;
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
  onTriggerHardcore?: (origin: { x: number; y: number }) => void;
  hardcoreTransitioning?: boolean;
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

const BoilingSlider: React.FC<{
  value: number;
  onChange: (value: number) => void;
  boilFrame: number;
  boilOn: boolean;
}> = ({ value, onChange, boilFrame, boilOn }) => {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const motionBlurEnabled = useMotionBlurEnabled();
  const rawId = useId();
  const filterId = `boiling-slider-blur-${rawId.replace(/:/g, '')}`;
  const thumbJitterX = boilOn ? (boilFrame === 1 ? 0.9 : boilFrame === 2 ? -0.9 : 0) : 0;
  const thumbJitterY = boilOn ? (boilFrame === 1 ? -0.9 : boilFrame === 2 ? 0.7 : 0) : 0;
  const thumbTilt = boilOn ? (boilFrame === 1 ? 4 : boilFrame === 2 ? -4 : -1) : 0;
  const pct = Math.max(0, Math.min(100, value));

  const thumbWrapRef = useRef<HTMLDivElement | null>(null);
  const feBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const pctRef = useRef(pct);
  pctRef.current = pct;
  const blurStateRef = useRef({
    lastPct: pct,
    lastTime: 0,
    vel: 0,
    blur: 0,
    active: false,
    rafId: 0,
  });

  useEffect(() => {
    if (prefersReducedMotion || !motionBlurEnabled) {
      const st = blurStateRef.current;
      if (st.rafId) {
        cancelAnimationFrame(st.rafId);
        st.rafId = 0;
      }
      if (thumbWrapRef.current) thumbWrapRef.current.style.filter = '';
      if (feBlurRef.current) feBlurRef.current.setAttribute('stdDeviation', '0 0');
      st.active = false;
      st.blur = 0;
      st.vel = 0;
      st.lastPct = pct;
      return;
    }
    const st = blurStateRef.current;
    if (Math.abs(pct - st.lastPct) < 0.05) return;
    if (!st.lastTime) st.lastTime = performance.now();

    if (st.rafId) return;
    const tick = (now: number) => {
      const thumbEl = thumbWrapRef.current;
      const fe = feBlurRef.current;
      if (!thumbEl || !fe) {
        st.rafId = 0;
        return;
      }
      const dt = Math.max(0.004, Math.min(0.04, (now - st.lastTime) / 1000));
      st.lastTime = now;
      const curPct = pctRef.current;
      const instVel = (((curPct - st.lastPct) / 100) * 300) / dt;
      st.lastPct = curPct;

      const velLerp = 1 - Math.exp(-26 * dt);
      st.vel += (instVel - st.vel) * velLerp;

      const speed = Math.abs(st.vel);
      const rawBlur = Math.min(5.5, Math.max(0, (speed - 55) / 135));
      const blurLerp = 1 - Math.exp(-(rawBlur > st.blur ? 26 : 18) * dt);
      st.blur += (rawBlur - st.blur) * blurLerp;

      if (st.blur > 0.06) {
        fe.setAttribute('stdDeviation', `${st.blur.toFixed(2)} 0`);
        if (!st.active) {
          thumbEl.style.filter = `url(#${filterId})`;
          st.active = true;
        }
        st.rafId = requestAnimationFrame(tick);
      } else {
        thumbEl.style.filter = '';
        fe.setAttribute('stdDeviation', '0 0');
        st.active = false;
        st.blur = 0;
        st.vel = 0;
        st.lastTime = 0;
        st.rafId = 0;
      }
    };
    st.rafId = requestAnimationFrame(tick);
  }, [pct, prefersReducedMotion, motionBlurEnabled, filterId]);

  useEffect(() => {
    const st = blurStateRef.current;
    const thumbEl = thumbWrapRef.current;
    return () => {
      if (st.rafId) {
        cancelAnimationFrame(st.rafId);
        st.rafId = 0;
      }
      if (thumbEl) thumbEl.style.filter = '';
    };
  }, []);

  return (
    <div className="relative w-full h-8 flex items-center">
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        className="pointer-events-none absolute opacity-0"
      >
        <defs>
          <filter
            id={filterId}
            filterUnits="objectBoundingBox"
            x="-60%"
            y="-20%"
            width="220%"
            height="140%"
          >
            <feGaussianBlur ref={feBlurRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
        </defs>
      </svg>

      {/* Visual boiling hand-drawn track & fill */}
      <svg
        viewBox="0 0 320 22"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none w-full h-[22px] overflow-visible"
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
        {pct > 0 && (
          <line
            x1="4"
            y1={boilFrame === 1 ? 12 : boilFrame === 2 ? 10 : 11}
            x2={4 + (312 * pct) / 100}
            y2={boilFrame === 1 ? 11 : boilFrame === 2 ? 11.5 : 10.5}
            stroke="#261810"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        )}
      </svg>

      {/* Visual boiling square hand-inked thumb */}
      <div
        ref={thumbWrapRef}
        aria-hidden="true"
        style={{
          left: `calc(${pct}% - 10px + ${thumbJitterX}px)`,
          transform: `translateY(${thumbJitterY}px) rotate(${thumbTilt}deg)`,
        }}
        className="pointer-events-none absolute top-1/2 -mt-[10px] w-[20px] h-[20px]"
      >
        <svg viewBox="0 0 21 21" className="w-full h-full overflow-visible">
          <rect x="3.5" y="4" width="16" height="16" fill="rgba(38, 24, 16,0.22)" />
          <path
            d={SLIDER_THUMB_PATHS[boilFrame]}
            fill="#261810"
            stroke="#261810"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="10.5" cy="10.5" r="2.2" fill="#fffef8" />
        </svg>
      </div>

      {/* Accessible native range input overlay */}
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        aria-label="âm thanh"
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  settings,
  onChange,
  onClose,
  onTriggerHardcore,
  hardcoreTransitioning = false,
}) => {
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const forbiddenWrapRef = useRef<HTMLDivElement | null>(null);

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const gearTilt = boilOn ? GEAR_TILTS[boilFrame] : 0;
  const headingTilt = boilOn ? HEADING_TILTS[boilFrame] : 0;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[80] bg-[#fffef8]/82 backdrop-blur-[2px] flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            initial={{ scale: 0.92, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[780px] max-h-[90%] flex flex-col"
          >
            <SketchFrame
              seed={717}
              fill="#fffef8"
              stroke="#261810"
              strokeWidth={2.7}
              shadowOffset={7}
              wobble={1.3}
              className="w-full p-3.5 sm:p-5 overflow-hidden"
            >
              {!settings.hardcoreMode && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-[3px] z-[1]"
                  style={{
                    background:
                      'radial-gradient(ellipse 52% 24% at 100% 100%, #050102 0%, rgba(12, 2, 4, 0.96) 30%, rgba(88, 6, 15, 0.8) 54%, rgba(152, 16, 28, 0.34) 74%, rgba(152, 16, 28, 0) 100%), radial-gradient(ellipse 36% 18% at 78% 99%, rgba(10, 2, 4, 0.88) 0%, rgba(112, 10, 20, 0.5) 55%, rgba(0, 0, 0, 0) 100%), radial-gradient(ellipse 22% 20% at 100% 88%, rgba(8, 2, 4, 0.78) 0%, rgba(124, 12, 22, 0.38) 55%, rgba(0, 0, 0, 0) 100%)',
                  }}
                />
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
                      <h3
                        style={{ transform: `rotate(${-headingTilt}deg)` }}
                        className="inline-block text-xl font-bold text-[#261810] mb-3 tracking-wide"
                      >
                        thính giác
                      </h3>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-2 text-base">
                            <span
                              style={{ transform: `rotate(${boilOn ? gearTilt * 0.7 : 0}deg)` }}
                              className="inline-flex"
                            >
                              {settings.volume <= 0 ? (
                                <VolumeX className="w-4.5 h-4.5 text-[#594030]" />
                              ) : (
                                <Volume2 className="w-4.5 h-4.5 text-[#261810]" />
                              )}
                            </span>
                            <span>âm thanh:</span>
                          </span>
                          <span className="text-base font-bold tabular-nums min-w-[48px] text-right">
                            <span className="font-num">{settings.volume}</span>%
                          </span>
                        </div>
                        <BoilingSlider
                          value={settings.volume}
                          onChange={(val) => update('volume', val)}
                          boilFrame={boilFrame}
                          boilOn={boilOn}
                        />
                      </div>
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

                    <BoilingDivider dashed boilFrame={boilFrame} />

                    {/* Forbidden setting row (or eerie empty void once triggered) */}
                    <section className="pb-1">
                      {settings.hardcoreMode ? (
                        <div
                          aria-hidden="true"
                          className="h-[46px] w-full rounded-sm bg-black/55 border border-dashed border-[#e8303e]/18 shadow-[inset_0_2px_12px_rgba(0,0,0,0.85)]"
                        />
                      ) : (
                        <div className="relative flex items-center justify-between gap-2.5 min-h-[48px]">
                          <span
                            className="font-protest-revolution text-[19px] sm:text-[21px] leading-none text-[#fff5f5] tracking-wide translate-y-[1px]"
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
                  </div>
                </div>
              </SketchScrollArea>
            </SketchFrame>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

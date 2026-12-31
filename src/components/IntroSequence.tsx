import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, Settings, SkipForward } from 'lucide-react';
import { isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
import { useMotionBlurEnabled } from '../utils/motionBlur';
import { soundFX } from '../utils/sound';

type SlideTheme = 'dark' | 'light';

interface IntroSlide {
  text: string;
  theme: SlideTheme;
}

const INTRO_SLIDES: IntroSlide[] = [
  {
    text: 'Thuở sơ khai, đất trời vạn vật chưa có tên.',
    theme: 'dark',
  },
  {
    text: 'Những câu chuyện chẳng thể nói thành tiếng...',
    theme: 'dark',
  },
  {
    text: 'Những nỗi niềm chẳng thể diễn đạt thành lời...',
    theme: 'dark',
  },
  {
    text: 'Qua bao đời, người dân đất Việt dần gây dựng nên **tiếng Việt...**',
    theme: 'dark',
  },
  {
    text: 'Các nhà truyền giáo mang đến **chữ viết...**',
    theme: 'dark',
  },
  {
    text: 'Để ngày hôm nay, ta có thể **nói lên những nỗi niềm bằng miệng, nghe những câu chuyện bằng tai, đọc những tác phẩm hay bằng mắt...**',
    theme: 'dark',
  },
  {
    text: '"Truyện Kiều còn, tiếng ta còn, tiếng ta còn, nước ta còn" - **Phạm Quỳnh**',
    theme: 'dark',
  },
  {
    text: '"Tiếng Việt của chúng ta rất giàu, tiếng Việt của chúng ta rất đẹp" - **Phạm Văn Đồng**',
    theme: 'dark',
  },
  {
    text: '"Chữ Quốc ngữ phải trở thành chữ viết của nước nhà. Cần phải nắm vững nó cho điều tốt đẹp và cho sự tiến bộ. Vì thế, chúng ta phải tìm mọi cách để phổ biến chữ viết này." - **Trương Vĩnh Ký**',
    theme: 'dark',
  },
  {
    text: 'Tiếng Việt và chữ Quốc ngữ **không chỉ là lời ăn tiếng nói hằng ngày** hay **những con chữ trên giấy tờ...**',
    theme: 'dark',
  },
  {
    text: 'Khi từng con chữ và dấu thanh trở thành thứ có thể **chạm vào, kéo thả và kết hợp lại…**',
    theme: 'dark',
  },
  {
    text: 'Trò chơi này là nơi bạn có thể tự tay **di chuyển từng chữ cái, ghép chúng thành từ có nghĩa và khám phá những hiệu ứng sống động từ chính nghĩa của từ ấy** như một cách tìm hiểu về vẻ đẹp của tiếng Việt...',
    theme: 'light',
  },
];

const FADE_DURATION_SEC = 0.75;
const NORMAL_CHAR_STEP_MS = 32;
// Parabolic interval curve: y = a * x^2 + c (with x in [-1, 1])
// Slow start (x = -1), smooth fastest flow at middle (x = 0), graceful slow landing (x = 1)
const PARABOLA_A = 1.45;
const PARABOLA_C = 0.5;

function buildParabolicRevealTimes(totalSteps: number): number[] {
  const times: number[] = new Array(totalSteps);
  let acc = 0;
  for (let i = 0; i < totalSteps; i++) {
    times[i] = acc;
    const p = totalSteps > 1 ? i / (totalSteps - 1) : 0;
    const x = p * 2 - 1;
    const y = PARABOLA_A * x * x + PARABOLA_C;
    acc += NORMAL_CHAR_STEP_MS * y;
  }
  return times;
}

interface CharToken {
  char: string;
  order: number;
  bold: boolean;
}

interface WordToken {
  chars: CharToken[];
}

function parseBoldWords(text: string): { word: { char: string; bold: boolean }[] }[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  const charsWithBold: { char: string; bold: boolean }[] = [];
  for (const part of parts) {
    if (!part) continue;
    const isBold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    const inner = isBold ? part.slice(2, -2) : part;
    for (const ch of segmentGraphemes(inner)) {
      charsWithBold.push({ char: ch, bold: isBold });
    }
  }

  const words: { word: { char: string; bold: boolean }[] }[] = [];
  let current: { char: string; bold: boolean }[] = [];
  for (const item of charsWithBold) {
    if (item.char === ' ') {
      if (current.length > 0) {
        words.push({ word: current });
        current = [];
      }
    } else {
      current.push(item);
    }
  }
  if (current.length > 0) words.push({ word: current });
  return words;
}

const segmentGraphemes = (word: string): string[] => {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const SegmenterCtor = (
      Intl as unknown as {
        Segmenter: new (
          locale: string,
          opts: { granularity: 'grapheme' }
        ) => { segment: (s: string) => Iterable<{ segment: string }> };
      }
    ).Segmenter;
    const segmenter = new SegmenterCtor('vi', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(word), (s) => s.segment);
  }
  return Array.from(word);
};

function boilRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface IntroSlideViewProps {
  slide: IntroSlide;
  slideIndex: number;
  prevTheme: SlideTheme;
  fadeDuration: number;
  isHolding: boolean;
  slowerSpeed?: boolean;
  paused?: boolean;
  prefersReducedMotion?: boolean;
  onActiveHeightMeasure?: (height: number) => void;
  onMountTheme: (theme: SlideTheme) => void;
  onSentenceRevealed: () => void;
}

const IntroSlideView: React.FC<IntroSlideViewProps> = ({
  slide,
  slideIndex,
  prevTheme,
  fadeDuration,
  isHolding,
  slowerSpeed = false,
  paused = false,
  prefersReducedMotion = false,
  onActiveHeightMeasure,
  onMountTheme,
  onSentenceRevealed,
}) => {
  const { wordTokens, totalSteps, revealTimes } = React.useMemo(() => {
    let order = 0;
    const words = parseBoldWords(slide.text);
    const tokens: WordToken[] = words.map((entry, wIdx) => {
      const chars = entry.word.map((item) => ({
        char: item.char,
        bold: item.bold,
        order: order++,
      }));
      if (wIdx < words.length - 1) {
        order++; // natural spacebeat between words
      }
      return { chars };
    });
    return {
      wordTokens: tokens,
      totalSteps: order,
      revealTimes: buildParabolicRevealTimes(order),
    };
  }, [slide.text]);

  const [visibleCount, setVisibleCount] = useState(0);
  const [started, setStarted] = useState(false);
  const notifiedRef = useRef(false);
  const holdingRef = useRef(isHolding);
  holdingRef.current = isHolding;

  const textBlockRef = useRef<HTMLDivElement | null>(null);
  const prevHeightRef = useRef(0);
  const linePushAnimRef = useRef<Animation | null>(null);
  const pRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    onMountTheme(slide.theme);
  }, [slide.theme, onMountTheme]);

  // Reset typing cleanly on new slide
  useEffect(() => {
    notifiedRef.current = false;
    prevHeightRef.current = 0;
    linePushAnimRef.current?.cancel();
    linePushAnimRef.current = null;
    setVisibleCount(0);
    setStarted(false);

    const themeChangedToLight = slide.theme === 'light' && prevTheme !== 'light';
    const initialDelayMs =
      slideIndex === 0 ? 850 : themeChangedToLight ? 800 : 180;

    const startId = window.setTimeout(() => {
      setStarted(true);
    }, initialDelayMs);

    return () => window.clearTimeout(startId);
  }, [slide.text, slide.theme, slideIndex, prevTheme]);

  // If user holds down during the initial delay, start typing immediately
  useEffect(() => {
    if (isHolding && !started) {
      setStarted(true);
    }
  }, [isHolding, started]);

  // Smooth upward push whenever text wraps onto a new line (FLIP animation via WAAPI)
  useLayoutEffect(() => {
    const pEl = pRef.current;
    const blockEl = textBlockRef.current;
    if (!pEl || !blockEl) return;

    const nextH = pEl.offsetHeight;
    onActiveHeightMeasure?.(nextH);
    const prevH = prevHeightRef.current;
    prevHeightRef.current = nextH;

    if (!prefersReducedMotion && prevH > 0 && nextH > prevH + 4) {
      const delta = (nextH - prevH) / 2;
      let currentOffset = 0;
      const transform = getComputedStyle(blockEl).transform;
      if (transform && transform !== 'none') {
        const match = transform.match(/matrix\([^,]+,[^,]+,[^,]+,[^,]+,[^,]+,\s*([^)]+)\)/);
        if (match) currentOffset = parseFloat(match[1]) || 0;
      }
      linePushAnimRef.current?.cancel();
      linePushAnimRef.current = blockEl.animate(
        [
          { transform: `translate3d(0, ${(currentOffset + delta).toFixed(2)}px, 0)` },
          { transform: 'translate3d(0, 0px, 0)' },
        ],
        {
          duration: 460,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        }
      );
    }
  }, [visibleCount, prefersReducedMotion, onActiveHeightMeasure]);

  useEffect(() => {
    return () => {
      linePushAnimRef.current?.cancel();
    };
  }, []);

  const slowerSpeedRef = useRef(slowerSpeed);
  slowerSpeedRef.current = slowerSpeed;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // Vsync-synced character reveal following parabolic speed curve y = ax^2 + c
  useEffect(() => {
    if (!started) return;
    if (totalSteps === 0) {
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        onSentenceRevealed();
      }
      return;
    }

    let rafId = 0;
    let settleId: number | null = null;
    let lastTime = performance.now();
    let elapsedMs = 0;
    let shown = 0;

    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(64, now - lastTime));
      lastTime = now;
      if (!pausedRef.current) {
        const speedMult = (holdingRef.current ? 2 : 1) * (slowerSpeedRef.current ? 0.62 : 1);
        elapsedMs += dt * speedMult;
      }

      while (shown < totalSteps && elapsedMs >= revealTimes[shown]) {
        shown += 1;
      }
      setVisibleCount((prev) => (prev === shown ? prev : shown));

      if (shown >= totalSteps) {
        if (!notifiedRef.current) {
          const settleMs = holdingRef.current ? 140 : 280;
          settleId = window.setTimeout(() => {
            if (!notifiedRef.current) {
              notifiedRef.current = true;
              onSentenceRevealed();
            }
          }, settleMs);
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (settleId !== null) window.clearTimeout(settleId);
    };
  }, [started, totalSteps, revealTimes, onSentenceRevealed]);

  const isLight = slide.theme === 'light';
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const motionBlurEnabled = useMotionBlurEnabled();
  const useCharBlurMotion = motionBlurEnabled && !prefersReducedMotion;

  return (
    <div
      ref={textBlockRef}
      className="relative z-10 w-full max-w-3xl flex flex-col items-center justify-center px-2 will-change-transform"
    >
      <motion.div
        key={slideIndex}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: fadeDuration * 0.4 }}
        className="w-full flex items-center justify-center"
      >
        <p
          ref={pRef}
          className={`text-center text-xl sm:text-2xl md:text-[28px] leading-relaxed tracking-[0.012em] transition-colors duration-700 ${
            isLight ? 'text-[#261810]' : 'text-[#fcfbf2]'
          }`}
        >
          {wordTokens.map((wordToken, wIdx) => {
            const renderedChars = wordToken.chars.filter((token) => token.order < visibleCount);
            if (renderedChars.length === 0) return null;

            const lastOrderInWord = wordToken.chars[wordToken.chars.length - 1]?.order ?? -1;
            const showTrailingSpace =
              wIdx < wordTokens.length - 1 && visibleCount > lastOrderInWord + 1;

            return (
              <React.Fragment key={wIdx}>
                <span className="inline-block whitespace-nowrap">
                  {renderedChars.map((token) => {
                    const s = token.order * 37 + boilFrame * 101 + slideIndex * 13;
                    const jx = boilOn ? (boilRand(s + 1) - 0.5) * 2.1 : 0;
                    const jy = boilOn ? (boilRand(s + 2) - 0.5) * 2.4 : 0;
                    const jRot = boilOn ? (boilRand(s + 3) - 0.5) * 4.2 : 0;

                    const isDigit = /[0-9]/.test(token.char);

                    return (
                      <span
                        key={token.order}
                        className={`${token.bold ? 'font-bold ' : ''}${
                          useCharBlurMotion ? 'intro-char-blur-motion' : 'inline intro-char-fade'
                        }${isDigit ? ' font-num' : ''}`}
                      >
                        <span
                          className="inline-block will-change-transform"
                          style={
                            boilOn
                              ? {
                                  transform: `translate3d(${jx.toFixed(2)}px, ${jy.toFixed(2)}px, 0) rotate(${jRot.toFixed(2)}deg)`,
                                }
                              : undefined
                          }
                        >
                          {token.char}
                        </span>
                      </span>
                    );
                  })}
                </span>
                {showTrailingSpace ? ' ' : ''}
              </React.Fragment>
            );
          })}
        </p>
      </motion.div>
    </div>
  );
};

interface PreviousSlideTextProps {
  text: string;
  activeTheme: SlideTheme;
}

const PreviousSlideText: React.FC<PreviousSlideTextProps> = ({ text, activeTheme }) => {
  const words = React.useMemo(() => parseBoldWords(text), [text]);
  const isLight = activeTheme === 'light';
  return (
    <p
      className={`text-center text-xl sm:text-2xl md:text-[28px] leading-relaxed tracking-[0.012em] transition-colors duration-700 ${
        isLight ? 'text-[#261810]' : 'text-[#fcfbf2]'
      }`}
    >
      {words.map((entry, wIdx) => (
        <React.Fragment key={wIdx}>
          <span className="inline-block whitespace-nowrap">
            {entry.word.map((item, cIdx) => {
              const isDigit = /[0-9]/.test(item.char);
              return (
                <span
                  key={cIdx}
                  className={`${item.bold ? 'font-bold' : ''}${isDigit ? ' font-num' : ''}`}
                >
                  {item.char}
                </span>
              );
            })}
          </span>
          {wIdx < words.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </p>
  );
};

interface IntroSequenceProps {
  onComplete: () => void;
  onBackToMenu: () => void;
  onOpenSettings: () => void;
  paused?: boolean;
  slowerSpeed?: boolean;
}

export const IntroSequence: React.FC<IntroSequenceProps> = ({
  onComplete,
  onBackToMenu,
  onOpenSettings,
  paused = false,
  slowerSpeed = false,
}) => {
  const [index, setIndex] = useState(0);
  const [previousSlides, setPreviousSlides] = useState<
    { index: number; text: string; startOffsetY: number }[]
  >([]);
  const [activeTheme, setActiveTheme] = useState<SlideTheme>('dark');
  const [isSentenceRevealed, setIsSentenceRevealed] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const completedRef = useRef(false);
  const lastAdvanceAtRef = useRef(0);
  const downWhenRevealedRef = useRef(false);
  const activeHeightRef = useRef(64);

  const handleActiveHeightMeasure = useCallback((h: number) => {
    if (h > 0) activeHeightRef.current = h;
  }, []);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  const handleSentenceRevealed = useCallback(() => {
    setIsSentenceRevealed(true);
  }, []);

  const goNextSlide = useCallback(() => {
    if (completedRef.current) return;
    const now = performance.now();
    if (now - lastAdvanceAtRef.current < 160) return;
    lastAdvanceAtRef.current = now;

    const nextIndex = index + 1;
    if (nextIndex >= INTRO_SLIDES.length) {
      finishIntro();
      return;
    }
    const prevHeight = activeHeightRef.current || 64;
    const entry = {
      index,
      text: INTRO_SLIDES[index].text,
      startOffsetY: Math.round(prevHeight / 2 + 52),
    };
    setPreviousSlides((prev) => {
      const next = [...prev, entry];
      return next.length > 5 ? next.slice(next.length - 5) : next;
    });
    setIsSentenceRevealed(false);
    setIndex(nextIndex);
  }, [index, finishIntro]);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      downWhenRevealedRef.current = isSentenceRevealed;
      setIsHolding(true);
    },
    [isSentenceRevealed]
  );

  const handlePointerEnd = useCallback(() => {
    setIsHolding(false);
  }, []);

  const handleClick = useCallback(() => {
    if (completedRef.current) return;
    if (isSentenceRevealed && downWhenRevealedRef.current) {
      goNextSlide();
    }
    downWhenRevealedRef.current = false;
  }, [isSentenceRevealed, goNextSlide]);

  useEffect(() => {
    soundFX.playIntroChime(0);
  }, []);

  useEffect(() => {
    const releaseHold = () => setIsHolding(false);
    window.addEventListener('pointerup', releaseHold);
    window.addEventListener('pointercancel', releaseHold);
    window.addEventListener('blur', releaseHold);
    return () => {
      window.removeEventListener('pointerup', releaseHold);
      window.removeEventListener('pointercancel', releaseHold);
      window.removeEventListener('blur', releaseHold);
    };
  }, []);

  useEffect(() => {
    if (paused) setIsHolding(false);
  }, [paused]);

  useEffect(() => {
    if (paused) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (isSentenceRevealed && !e.repeat) {
          goNextSlide();
        } else {
          setIsHolding(true);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finishIntro();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight') {
        setIsHolding(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [paused, isSentenceRevealed, goNextSlide, finishIntro]);

  const slide = INTRO_SLIDES[index];
  const prevTheme: SlideTheme = index > 0 ? INTRO_SLIDES[index - 1].theme : 'dark';
  const fadeDuration = prefersReducedMotion ? 0.2 : FADE_DURATION_SEC;

  return (
    <motion.div
      data-cursor-theme={activeTheme}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onPointerLeave={handlePointerEnd}
      onClick={handleClick}
      onContextMenu={(e) => e.preventDefault()}
      initial={false}
      animate={{
        backgroundColor: activeTheme === 'light' ? '#fffef8' : '#170e09',
      }}
      transition={{ duration: fadeDuration, ease: 'easeInOut' }}
      className="relative w-full h-full flex items-center justify-center px-6 sm:px-14 cursor-pointer select-none"
    >
      {/* Previous slides anchored independently so active line-wraps never move them */}
      <div
        style={{
          bottom: `calc(50% + ${Math.min(
            132,
            Math.max(58, Math.ceil((slide.text.length / 46) * 23 + 30))
          )}px)`,
        }}
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 w-full max-w-3xl px-6 sm:px-14 flex flex-col justify-end gap-4 sm:gap-5 overflow-visible z-[5]"
      >
        <AnimatePresence initial={false}>
          {previousSlides.map((prevItem, i) => {
            const depth = previousSlides.length - 1 - i;
            const layerOpacity = Math.max(0.03, 0.36 * Math.pow(0.56, depth));
            const layerScale = Math.max(0.76, 1 - (depth + 1) * 0.065);
            const layerBlur = Math.min(5.5, 1.0 + depth * 1.15);
            return (
              <motion.div
                key={prevItem.index}
                layout
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        y: prevItem.startOffsetY,
                        opacity: 1,
                        scale: 1,
                        filter: 'blur(0px)',
                      }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: layerOpacity }
                    : {
                        y: 0,
                        opacity: layerOpacity,
                        scale: layerScale,
                        filter: `blur(${layerBlur.toFixed(2)}px)`,
                      }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        y: -48,
                        opacity: 0,
                        scale: 0.72,
                        filter: 'blur(6px)',
                      }
                }
                transition={{
                  duration: prefersReducedMotion ? 0.2 : 0.72,
                  ease: [0.22, 1, 0.36, 1],
                  layout: { duration: prefersReducedMotion ? 0.2 : 0.65, ease: [0.22, 1, 0.36, 1] },
                }}
                className="w-full origin-bottom"
              >
                <PreviousSlideText text={prevItem.text} activeTheme={activeTheme} />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      <IntroSlideView
        slide={slide}
        slideIndex={index}
        prevTheme={prevTheme}
        fadeDuration={fadeDuration}
        isHolding={isHolding}
        slowerSpeed={slowerSpeed}
        paused={paused}
        prefersReducedMotion={prefersReducedMotion}
        onActiveHeightMeasure={handleActiveHeightMeasure}
        onMountTheme={setActiveTheme}
        onSentenceRevealed={handleSentenceRevealed}
      />

      <button
        type="button"
        aria-label="quay về menu"
        title="quay về menu"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          if (completedRef.current) return;
          completedRef.current = true;
          onBackToMenu();
        }}
        style={
          boilOn
            ? {
                transform: `rotate(${boilFrame === 1 ? -4 : boilFrame === 2 ? 4 : -1}deg) translateY(${boilFrame === 1 ? -0.6 : boilFrame === 2 ? 0.6 : 0}px)`,
              }
            : undefined
        }
        className={`fixed top-4 left-4 z-20 w-11 h-11 flex items-center justify-center transition-colors duration-700 cursor-pointer ${
          activeTheme === 'light'
            ? 'text-[#261810]/60 hover:text-[#261810]'
            : 'text-[#fffef8]/60 hover:text-[#fffef8]'
        }`}
      >
        <ArrowLeft className="w-5 h-5" />
      </button>

      <button
        type="button"
        aria-label="cài đặt"
        title="cài đặt"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onOpenSettings();
        }}
        style={
          boilOn
            ? {
                transform: `rotate(${boilFrame === 1 ? 6 : boilFrame === 2 ? -6 : -1}deg) translateY(${boilFrame === 1 ? -0.5 : boilFrame === 2 ? 0.5 : 0}px)`,
              }
            : undefined
        }
        className={`fixed top-4 right-4 z-20 w-11 h-11 flex items-center justify-center transition-colors duration-700 cursor-pointer ${
          activeTheme === 'light'
            ? 'text-[#261810]/60 hover:text-[#261810]'
            : 'text-[#fffef8]/60 hover:text-[#fffef8]'
        }`}
      >
        <Settings className="w-5 h-5" />
      </button>

      <button
        type="button"
        aria-label="bỏ qua"
        title="bỏ qua"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          finishIntro();
        }}
        style={
          boilOn
            ? {
                transform: `rotate(${boilFrame === 1 ? 2.2 : boilFrame === 2 ? -2.2 : 0.4}deg) translateY(${boilFrame === 1 ? 0.7 : boilFrame === 2 ? -0.6 : 0}px)`,
              }
            : undefined
        }
        className={`fixed bottom-6 right-6 z-20 h-11 px-2.5 flex items-center gap-1.5 transition-colors duration-700 cursor-pointer ${
          activeTheme === 'light'
            ? 'text-[#261810]/60 hover:text-[#261810]'
            : 'text-[#fffef8]/60 hover:text-[#fffef8]'
        }`}
      >
        <span className="text-sm font-bold tracking-[0.08em] leading-none translate-y-[1px]">
          SKIP
        </span>
        <SkipForward className="w-5 h-5" />
      </button>
    </motion.div>
  );
};

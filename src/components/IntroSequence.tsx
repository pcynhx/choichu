import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, SkipForward } from 'lucide-react';
import { isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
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
const HOLD_CHAR_STEP_MS = NORMAL_CHAR_STEP_MS / 2;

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
  onMountTheme,
  onSentenceRevealed,
}) => {
  const { wordTokens, totalSteps } = React.useMemo(() => {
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
    return { wordTokens: tokens, totalSteps: order };
  }, [slide.text]);

  const [visibleCount, setVisibleCount] = useState(0);
  const [started, setStarted] = useState(false);
  const notifiedRef = useRef(false);
  const holdingRef = useRef(isHolding);
  holdingRef.current = isHolding;

  useEffect(() => {
    onMountTheme(slide.theme);
  }, [slide.theme, onMountTheme]);

  // Initial delay before starting slide typing (waits cleanly for black fade-in on slide 0 or dark->light fade on slide 5)
  useEffect(() => {
    notifiedRef.current = false;
    setVisibleCount(0);
    setStarted(false);

    const themeChangedToLight = slide.theme === 'light' && prevTheme !== 'light';
    const initialDelayMs =
      slideIndex === 0 ? 850 : themeChangedToLight ? 800 : 120;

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

  // Character reveal timer: normal (32ms) when released, 2x speed (16ms) while held down
  useEffect(() => {
    if (!started) return;
    if (visibleCount >= totalSteps) {
      if (!notifiedRef.current) {
        const settleMs = holdingRef.current ? 140 : 280;
        const settleId = window.setTimeout(() => {
          if (!notifiedRef.current) {
            notifiedRef.current = true;
            onSentenceRevealed();
          }
        }, settleMs);
        return () => window.clearTimeout(settleId);
      }
      return;
    }

    const baseStepMs = isHolding ? HOLD_CHAR_STEP_MS : NORMAL_CHAR_STEP_MS;
    const stepMs = slowerSpeed ? Math.round(baseStepMs / 0.62) : baseStepMs;
    const timer = window.setTimeout(() => {
      setVisibleCount((prev) => Math.min(totalSteps, prev + 1));
    }, stepMs);

    return () => window.clearTimeout(timer);
  }, [started, visibleCount, totalSteps, isHolding, slowerSpeed, onSentenceRevealed]);

  const isLight = slide.theme === 'light';
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();

  return (
    <motion.div
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: fadeDuration, ease: 'easeInOut' }}
      className="relative z-10 w-full max-w-3xl min-h-[200px] flex items-center justify-center px-2"
    >
      <p
        className={`text-center text-xl sm:text-2xl md:text-[28px] leading-relaxed tracking-[0.012em] ${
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
                      className={`${
                        token.bold
                          ? 'inline font-bold intro-char-fade'
                          : 'inline intro-char-fade'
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
  );
};

interface IntroSequenceProps {
  onComplete: () => void;
  onBackToMenu: () => void;
  slowerSpeed?: boolean;
}

export const IntroSequence: React.FC<IntroSequenceProps> = ({
  onComplete,
  onBackToMenu,
  slowerSpeed = false,
}) => {
  const [index, setIndex] = useState(0);
  const [activeTheme, setActiveTheme] = useState<SlideTheme>('dark');
  const [isSentenceRevealed, setIsSentenceRevealed] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const prefersReducedMotion = Boolean(useReducedMotion());
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const completedRef = useRef(false);
  const lastAdvanceAtRef = useRef(0);
  const downWhenRevealedRef = useRef(false);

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
    soundFX.playIntroChime(nextIndex);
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
  }, [isSentenceRevealed, goNextSlide, finishIntro]);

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
      <AnimatePresence mode="wait">
        <IntroSlideView
          key={index}
          slide={slide}
          slideIndex={index}
          prevTheme={prevTheme}
          fadeDuration={fadeDuration}
          isHolding={isHolding}
          slowerSpeed={slowerSpeed}
          onMountTheme={setActiveTheme}
          onSentenceRevealed={handleSentenceRevealed}
        />
      </AnimatePresence>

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

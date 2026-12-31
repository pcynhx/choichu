import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ROOM_WORDS, WORD_DICTIONARY } from '../types/game';
import { isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
import { soundFX } from '../utils/sound';
import { getStageSize } from '../utils/viewport';
import { SketchButton, SketchFrame, SketchScrollArea } from './SketchUI';

interface WordListModalProps {
  open: boolean;
  room: 1 | 2 | 3 | 4;
  discoveredWords: string[];
  onClose: () => void;
}

const ROOMS: readonly (1 | 2 | 3 | 4)[] = [1, 2, 3, 4];

const SORTED_ROOM_WORDS: Record<1 | 2 | 3 | 4, string[]> = {
  1: [...(ROOM_WORDS[1] ?? [])].sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'variant' })),
  2: [...(ROOM_WORDS[2] ?? [])].sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'variant' })),
  3: [...(ROOM_WORDS[3] ?? [])].sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'variant' })),
  4: [...(ROOM_WORDS[4] ?? [])].sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'variant' })),
};

const DIVIDER_PATHS = [
  'M 2 6 Q 90 3, 180 7 T 358 5',
  'M 2 5 Q 100 9, 190 4 T 358 7',
  'M 2 7 Q 85 4, 175 8 T 358 4',
];

const HEADING_TILTS = [-0.6, 0.7, -0.35];

const WORD_PAGE_VARIANTS = {
  enter: (dir: 1 | -1) => ({ opacity: 0, x: dir * 20 }),
  center: { opacity: 1, x: 0 },
  exit: (dir: 1 | -1) => ({ opacity: 0, x: dir * -20 }),
};

export const WordListModal: React.FC<WordListModalProps> = ({
  open,
  room,
  discoveredWords,
  onClose,
}) => {
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const headingTilt = boilOn ? HEADING_TILTS[boilFrame] : 0;
  const [viewRoom, setViewRoom] = useState<1 | 2 | 3 | 4>(room);
  const [navDir, setNavDir] = useState<1 | -1>(1);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [stageHeight, setStageHeight] = useState<number>(() => getStageSize().height);

  useEffect(() => {
    const syncStage = () => setStageHeight(getStageSize().height);
    syncStage();
    window.addEventListener('resize', syncStage);
    window.addEventListener('orientationchange', syncStage);
    return () => {
      window.removeEventListener('resize', syncStage);
      window.removeEventListener('orientationchange', syncStage);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setViewRoom(room);
      setNavDir(1);
      setSelectedWord(null);
    } else {
      setSelectedWord(null);
    }
  }, [open, room]);

  const goToRoom = useCallback(
    (next: 1 | 2 | 3 | 4) => {
      if (next === viewRoom) return;
      const dir: 1 | -1 = next > viewRoom ? 1 : -1;
      setNavDir(dir);
      setViewRoom(next);
      setSelectedWord(null);
      soundFX.playBookFlip(dir > 0);
    },
    [viewRoom]
  );

  const stepRoom = useCallback(
    (delta: -1 | 1) => {
      const idx = ROOMS.indexOf(viewRoom);
      const nextIdx = Math.max(0, Math.min(ROOMS.length - 1, idx + delta));
      const nextRoom = ROOMS[nextIdx];
      if (nextRoom !== viewRoom) {
        goToRoom(nextRoom);
      }
    },
    [viewRoom, goToRoom]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepRoom(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepRoom(1);
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, stepRoom, onClose]);

  const words = SORTED_ROOM_WORDS[viewRoom];
  const discoveredSet = useMemo(() => new Set(discoveredWords), [discoveredWords]);
  const foundInRoom = useMemo(
    () => words.filter((w) => discoveredSet.has(w)).length,
    [words, discoveredSet]
  );
  const selectedEntry =
    selectedWord && discoveredSet.has(selectedWord) ? WORD_DICTIONARY[selectedWord] : undefined;
  const canPrev = viewRoom > 1;
  const canNext = viewRoom < 4;
  // Fixed inner page height keeps header, arrows, close button, and frame rock-steady across rooms 1-4
  const listViewportHeight = Math.max(150, Math.min(340, stageHeight - 168));
  const dictPanelHeight = Math.min(196, Math.max(132, listViewportHeight - 16));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="wordlist-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[1px] p-4"
        >
          <motion.div
            key="wordlist-card"
            initial={{ opacity: 0, scale: 0.94, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px]"
          >
            <SketchFrame
              seed={819}
              fill="#fffef8"
              stroke="#261810"
              strokeWidth={2.7}
              shadowOffset={7}
              wobble={1.3}
              className="w-full p-3.5 sm:p-5"
            >
              <div className="px-2 pt-1.5 sm:px-3 sm:pt-2">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <SketchButton
                      variant="secondary"
                      seed={827}
                      shadowOffset={2}
                      disabled={!canPrev}
                      onClick={() => stepRoom(-1)}
                      ariaLabel="xem màn trước"
                      title="màn trước"
                      className={`w-8 h-8 shrink-0 flex items-center justify-center ${
                        canPrev ? '' : 'opacity-35 pointer-events-none'
                      }`}
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </SketchButton>
                    <div className="w-[126px] sm:w-[144px] flex items-baseline justify-center gap-1.5 text-base sm:text-xl font-bold text-[#261810] whitespace-nowrap">
                      <span
                        style={{ transform: `rotate(${headingTilt}deg)` }}
                        className="hc-title inline-block translate-y-[1px]"
                      >
                        màn <span className="font-num">{viewRoom}</span>
                      </span>
                      <span className="text-sm font-bold text-[#594030] tabular-nums">
                        (<span className="font-num">{foundInRoom}</span>/
                        <span className="font-num">{words.length}</span>)
                      </span>
                    </div>
                    <SketchButton
                      variant="secondary"
                      seed={829}
                      shadowOffset={2}
                      disabled={!canNext}
                      onClick={() => stepRoom(1)}
                      ariaLabel="xem màn sau"
                      title="màn sau"
                      className={`w-8 h-8 shrink-0 flex items-center justify-center ${
                        canNext ? '' : 'opacity-35 pointer-events-none'
                      }`}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </SketchButton>
                  </div>
                  <SketchButton
                    variant="secondary"
                    seed={825}
                    shadowOffset={3}
                    onClick={onClose}
                    ariaLabel="đóng"
                    className="w-10 h-10 shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </SketchButton>
                </div>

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
                    strokeWidth={2.4}
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="relative mt-1" style={{ height: listViewportHeight }}>
                <SketchScrollArea
                  fixedHeight={listViewportHeight}
                  maxHeight={listViewportHeight}
                  reserveScrollbarSpace
                  scrollResetKey={viewRoom}
                  seed={823}
                  className="px-2 py-2 sm:px-3"
                >
                  <div className="relative">
                    <AnimatePresence mode="popLayout" initial={false} custom={navDir}>
                      <motion.ol
                        key={`room-words-${viewRoom}`}
                        custom={navDir}
                        variants={WORD_PAGE_VARIANTS}
                        initial="enter"
                        animate="center"
                        exit="exit"
                        transition={{ duration: 0.18, ease: 'easeOut' }}
                        style={
                          selectedEntry ? { paddingBottom: dictPanelHeight + 16 } : undefined
                        }
                        className="w-full pt-0.5 pb-1 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[#261810]"
                      >
                        {words.map((word, idx) => {
                          const found = discoveredSet.has(word);
                          const hasDict = found && Boolean(WORD_DICTIONARY[word]);
                          const isSelected = selectedWord === word && Boolean(selectedEntry);

                          return (
                            <li
                              key={word}
                              className="border-b border-dashed border-[#261810]/15 pb-1 text-base"
                            >
                              {hasDict ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    soundFX.playModalToggle(!isSelected);
                                    setSelectedWord((prev) => (prev === word ? null : word));
                                  }}
                                  aria-label={`xem nghĩa từ ${word}`}
                                  className={`w-full flex items-center justify-between gap-1 rounded px-1 -mx-1 py-0.5 text-left transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#261810]/10'
                                      : 'hover:bg-[#261810]/6 active:bg-[#261810]/12'
                                  }`}
                                >
                                  <span className="flex items-baseline gap-1.5 min-w-0">
                                    <span className="font-num text-sm font-bold text-[#594030] min-w-[22px] tabular-nums">
                                      {idx + 1}.
                                    </span>
                                    <span className="font-bold text-[#261810] truncate">{word}</span>
                                  </span>
                                  <span className="flex items-center gap-1 shrink-0">
                                    <BookOpen
                                      className="w-3.5 h-3.5 text-[#594030]"
                                      strokeWidth={2.2}
                                    />
                                    <Check className="w-4 h-4 text-[#261810]" strokeWidth={2.5} />
                                  </span>
                                </button>
                              ) : (
                                <div className="flex items-center justify-between gap-1 py-0.5">
                                  <span className="flex items-baseline gap-1.5 min-w-0">
                                    <span className="font-num text-sm font-bold text-[#594030] min-w-[22px] tabular-nums">
                                      {idx + 1}.
                                    </span>
                                    <span
                                      className={
                                        found
                                          ? 'font-bold text-[#261810] truncate'
                                          : 'text-[#3d291d] truncate'
                                      }
                                    >
                                      {word}
                                    </span>
                                  </span>
                                  {found && (
                                    <Check
                                      className="w-4 h-4 shrink-0 text-[#261810]"
                                      strokeWidth={2.5}
                                    />
                                  )}
                                </div>
                              )}
                            </li>
                          );
                        })}
                      </motion.ol>
                    </AnimatePresence>
                  </div>
                </SketchScrollArea>

                <AnimatePresence mode="wait">
                  {selectedEntry && (
                    <motion.div
                      key={selectedWord}
                      initial={{ opacity: 0, y: 14, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 12, scale: 0.985 }}
                      transition={{ duration: 0.16, ease: 'easeOut' }}
                      className="absolute inset-x-0 bottom-0 z-30 px-2 pb-1.5 sm:px-3"
                    >
                      <div style={{ height: dictPanelHeight }}>
                        <SketchFrame
                          seed={841}
                          fill="#fffef8"
                          stroke="#261810"
                          strokeWidth={2.2}
                          shadowOffset={4}
                          wobble={0.9}
                          className="h-full px-3.5 py-2.5 text-[#261810] flex flex-col overflow-hidden"
                        >
                          <div className="flex items-start justify-between gap-2 shrink-0 pb-1.5 border-b border-[#261810]/15">
                            <div className="hc-title text-[16px] font-bold leading-snug text-[#261810]">
                              {selectedEntry.title}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                soundFX.playModalToggle(false);
                                setSelectedWord(null);
                              }}
                              aria-label="đóng nghĩa từ"
                              className="shrink-0 w-7 h-7 flex items-center justify-center rounded border border-[#261810]/25 text-[#261810] hover:bg-[#261810]/8 active:bg-[#261810]/14 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="mt-1.5 flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5">
                            <div className="space-y-0.5 text-[13.5px] leading-snug text-[#312016]">
                              {selectedEntry.meanings.map((m, i) => (
                                <div key={i}>{m}</div>
                              ))}
                            </div>
                            {selectedEntry.note && (
                              <div className="pt-1.5 border-t border-dashed border-[#261810]/20 text-[12.5px] leading-snug text-[#594030]">
                                {selectedEntry.note}
                              </div>
                            )}
                          </div>
                        </SketchFrame>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </SketchFrame>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

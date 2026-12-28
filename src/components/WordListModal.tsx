import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Check, X } from 'lucide-react';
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

const DIVIDER_PATHS = [
  'M 2 6 Q 90 3, 180 7 T 358 5',
  'M 2 5 Q 100 9, 190 4 T 358 7',
  'M 2 7 Q 85 4, 175 8 T 358 4',
];

const HEADING_TILTS = [-0.6, 0.7, -0.35];

export const WordListModal: React.FC<WordListModalProps> = ({
  open,
  room,
  discoveredWords,
  onClose,
}) => {
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();
  const headingTilt = boilOn ? HEADING_TILTS[boilFrame] : 0;
  const [selectedWord, setSelectedWord] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSelectedWord(null);
    }
  }, [open]);

  useEffect(() => {
    setSelectedWord(null);
  }, [room]);

  const words = [...(ROOM_WORDS[room] ?? [])].sort((a, b) =>
    a.localeCompare(b, 'vi', { sensitivity: 'variant' })
  );
  const discoveredSet = new Set(discoveredWords);
  const foundInRoom = words.filter((w) => discoveredSet.has(w)).length;
  const selectedEntry =
    selectedWord && discoveredSet.has(selectedWord) ? WORD_DICTIONARY[selectedWord] : undefined;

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
              <SketchScrollArea
                maxHeight={Math.max(150, getStageSize().height - 84)}
                seed={823}
                className="px-3 py-2 sm:px-4 sm:py-2.5"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-baseline gap-2 text-lg sm:text-xl font-bold text-[#261810]">
                    <span
                      style={{ transform: `rotate(${headingTilt}deg)` }}
                      className="hc-title inline-block translate-y-[1px]"
                    >
                      các từ trong màn <span className="font-num">{room}</span>
                    </span>
                    <span className="text-sm font-bold text-[#594030] tabular-nums">
                      (<span className="font-num">{foundInRoom}</span>/
                      <span className="font-num">{words.length}</span>)
                    </span>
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

                <ol className="pt-3 pb-1 grid grid-cols-2 gap-x-3 gap-y-2 text-[#261810]">
                  {words.map((word, idx) => {
                    const found = discoveredSet.has(word);
                    const hasDict = found && Boolean(WORD_DICTIONARY[word]);
                    const isSelected = selectedWord === word && Boolean(selectedEntry);

                    return (
                      <li
                        key={word}
                        className="border-b border-dashed border-[#261810]/15 pb-1.5 text-base"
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
                              isSelected ? 'bg-[#261810]/10' : 'hover:bg-[#261810]/6 active:bg-[#261810]/12'
                            }`}
                          >
                            <span className="flex items-baseline gap-1.5 min-w-0">
                              <span className="font-num text-sm font-bold text-[#594030] min-w-[22px] tabular-nums">
                                {idx + 1}.
                              </span>
                              <span className="font-bold text-[#261810] truncate">{word}</span>
                            </span>
                            <span className="flex items-center gap-1 shrink-0">
                              <BookOpen className="w-3.5 h-3.5 text-[#594030]" strokeWidth={2.2} />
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
                                  found ? 'font-bold text-[#261810] truncate' : 'text-[#3d291d] truncate'
                                }
                              >
                                {word}
                              </span>
                            </span>
                            {found && (
                              <Check className="w-4 h-4 shrink-0 text-[#261810]" strokeWidth={2.5} />
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>

                <AnimatePresence mode="wait">
                  {selectedEntry && (
                    <motion.div
                      key={selectedWord}
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 6, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      className="mt-3 pt-2"
                    >
                      <SketchFrame
                        seed={841}
                        fill="#fffef8"
                        stroke="#261810"
                        strokeWidth={2.2}
                        shadowOffset={4}
                        wobble={0.9}
                        className="h-[190px] px-3.5 py-2.5 text-[#261810] flex flex-col overflow-hidden"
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
                    </motion.div>
                  )}
                </AnimatePresence>
              </SketchScrollArea>
            </SketchFrame>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

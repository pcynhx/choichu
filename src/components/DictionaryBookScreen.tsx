import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ChevronLeft, ChevronRight, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { WORD_DICTIONARY } from '../types/game';
import { isLineBoilEnabled, useLineBoilFrame } from '../utils/lineBoil';
import { soundFX } from '../utils/sound';
import { getStageSize } from '../utils/viewport';
import { SketchButton } from './SketchUI';

interface DictionaryBookScreenProps {
  open: boolean;
  discoveredWords: string[];
  onClose: () => void;
  hardcoreMode?: boolean;
}

interface DictionaryEntryData {
  word: string;
  title: string;
  meanings: string[];
  note?: string;
  extraNote?: string;
  hasCustomEntry: boolean;
}

interface StreamItem {
  type: 'title' | 'meaning' | 'note' | 'divider';
  text: string;
  word: string;
  cost: number;
}

interface PageData {
  pageNum: number;
  type: 'note-page' | 'toc' | 'words';
  items?: StreamItem[];
  tocEntries?: DictionaryEntryData[];
}

const TOC_NOTE_TEXT =
  'từ điển này chỉ chứa các từ mà bạn đã hoàn thành và nghĩa được chọn làm hiệu ứng của từ đó...';

const TOC_NOTE_EXTRA_TEXT =
  'lưu ý: trong trò chơi, mỗi từ sẽ chỉ được chọn một nghĩa, thường là nghĩa phổ biến, không chứa tất cả các nghĩa.';

const TOC_NOTE_RARE_TEXT =
  'không phải từ nào cũng được đưa vào, có những từ nghĩa cổ hoặc hiếm, sẽ không được đưa vào game.';

const TOC_NOTE_TEXT_HARDCORE =
  'để thoát, bạn cần phải hoàn thành thành tựu [VUA TIẾNG VIỆT] (hoàn thành tất cả các từ) trong chế độ hard này!';

export const DictionaryBookScreen: React.FC<DictionaryBookScreenProps> = ({
  open,
  discoveredWords,
  onClose,
  hardcoreMode = false,
}) => {
  const boilFrame = useLineBoilFrame();
  const boilOn = isLineBoilEnabled();

  const [spreadIndex, setSpreadIndex] = useState(0); // 0 = closed cover, 1 = spread 1 (p0 & p1), 2+ = subsequent spreads
  const [turningState, setTurningState] = useState<{
    fromSpread: number;
    toSpread: number;
    dir: 1 | -1;
    stage: 'lifting' | 'landing' | 'fading';
  } | null>(null);

  const swipeStartXRef = useRef<number | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() =>
    getStageSize()
  );

  const applyZoom = useCallback((nextRaw: number) => {
    const next = Math.max(0.7, Math.min(2.5, Math.round(nextRaw * 100) / 100));
    setZoom(next);
    if (next <= 1.01) {
      setPan({ x: 0, y: 0 });
    }
  }, []);

  useEffect(() => {
    if (!open) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
    }
  }, [open]);

  useEffect(() => {
    const syncSize = () => setStageSize(getStageSize());
    syncSize();
    window.addEventListener('resize', syncSize);
    window.addEventListener('orientationchange', syncSize);
    return () => {
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('orientationchange', syncSize);
    };
  }, [open]);

  // Strict alphabetical sorting using Vietnamese collation
  const sortedWords = useMemo(() => {
    const unique = Array.from(new Set(discoveredWords.filter(Boolean)));
    return unique.sort((a, b) => a.localeCompare(b, 'vi', { sensitivity: 'variant' }));
  }, [discoveredWords]);

  const allEntries = useMemo<DictionaryEntryData[]>(() => {
    return sortedWords.map((word) => {
      const entry = WORD_DICTIONARY[word];
      if (entry) {
        return {
          word,
          title: entry.title,
          meanings: Array.isArray(entry.meanings)
            ? entry.meanings.map((m) => m.replace(/^\*\s*/, ''))
            : [],
          note: entry.note,
          extraNote: entry.extraNote,
          hasCustomEntry: true,
        };
      }
      return {
        word,
        title: word,
        meanings: ['từ bạn đã ghép thành công trong màn chơi.'],
        hasCustomEntry: false,
      };
    });
  }, [sortedWords]);

  // Map each word to its 1-based numerical index according to alphabetical order
  const wordIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    allEntries.forEach((entry, idx) => {
      map.set(entry.word, idx + 1);
    });
    return map;
  }, [allEntries]);

  // Build continuous stream of text items so pages fill up completely
  // and continue smoothly onto the next page even mid-entry
  const allPages = useMemo<PageData[]>(() => {
    const pages: PageData[] = [];

    // Page 0: Sticky Note (trang 0 giữa bìa và mục lục)
    pages.push({
      pageNum: 0,
      type: 'note-page',
    });

    // TOC pages: up to 9 words per page
    const TOC_PAGE_CAPACITY = 9;
    let tocIdx = 0;
    let currentTocPageNum = 1;
    if (allEntries.length === 0) {
      pages.push({
        pageNum: currentTocPageNum,
        type: 'toc',
        tocEntries: [],
      });
      currentTocPageNum++;
    } else {
      while (tocIdx < allEntries.length) {
        pages.push({
          pageNum: currentTocPageNum,
          type: 'toc',
          tocEntries: allEntries.slice(tocIdx, tocIdx + TOC_PAGE_CAPACITY),
        });
        currentTocPageNum++;
        tocIdx += TOC_PAGE_CAPACITY;
      }
    }

    // Now stream the dictionary content items continuously
    const streamItems: StreamItem[] = [];
    allEntries.forEach((entry) => {
      streamItems.push({
        type: 'title',
        text: entry.title,
        word: entry.word,
        cost: 22,
      });

      entry.meanings.forEach((m) => {
        const len = m.length;
        const estCost = len > 90 ? 40 : len > 45 ? 26 : 15;
        streamItems.push({
          type: 'meaning',
          text: m,
          word: entry.word,
          cost: estCost,
        });
      });

      if (entry.note) {
        const len = entry.note.length;
        const estCost = len > 90 ? 38 : len > 45 ? 24 : 14;
        streamItems.push({
          type: 'note',
          text: entry.note,
          word: entry.word,
          cost: estCost,
        });
      } else if (!entry.hasCustomEntry) {
        streamItems.push({
          type: 'note',
          text: 'chưa có mục chú thích chi tiết cho từ này.',
          word: entry.word,
          cost: 14,
        });
      }

      if (entry.extraNote) {
        const len = entry.extraNote.length;
        const estCost = len > 90 ? 38 : len > 45 ? 24 : 14;
        streamItems.push({
          type: 'note',
          text: entry.extraNote,
          word: entry.word,
          cost: estCost,
        });
      }

      streamItems.push({
        type: 'divider',
        text: '',
        word: entry.word,
        cost: 6,
      });
    });

    const PAGE_HEIGHT_BUDGET = 245;
    let currentPageItems: StreamItem[] = [];
    let currentUsedHeight = 0;
    let wordPageNum = currentTocPageNum;

    streamItems.forEach((item) => {
      if (currentUsedHeight + item.cost > PAGE_HEIGHT_BUDGET && currentPageItems.length > 0) {
        pages.push({
          pageNum: wordPageNum,
          type: 'words',
          items: currentPageItems,
        });
        wordPageNum++;
        currentPageItems = [item];
        currentUsedHeight = item.cost;
      } else {
        currentPageItems.push(item);
        currentUsedHeight += item.cost;
      }
    });

    if (currentPageItems.length > 0) {
      pages.push({
        pageNum: wordPageNum,
        type: 'words',
        items: currentPageItems,
      });
    }

    // Ensure total page count is even for full two-page spreads
    if (pages.length % 2 !== 0) {
      pages.push({
        pageNum: pages.length,
        type: 'words',
        items: [],
      });
    }

    return pages;
  }, [allEntries]);

  // Lookup map: which page does a word's title first appear on?
  const wordStartPages = useMemo(() => {
    const map = new Map<string, number>();
    allPages.forEach((pg) => {
      if (pg.type === 'words' && pg.items) {
        pg.items.forEach((it) => {
          if (it.type === 'title' && !map.has(it.word)) {
            map.set(it.word, pg.pageNum);
          }
        });
      }
    });
    return map;
  }, [allPages]);

  // Total spreads:
  // Spread 0: Closed Front Cover
  // Spread 1..N: Open Two-Page Spreads
  // Spread backCoverSpread: Closed Blank Back Cover
  const backCoverSpread = 1 + Math.ceil(allPages.length / 2);
  const totalSpreads = backCoverSpread + 1;

  useEffect(() => {
    if (spreadIndex >= totalSpreads) {
      setSpreadIndex(Math.max(0, totalSpreads - 1));
    }
  }, [spreadIndex, totalSpreads]);

  const goToSpread = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(totalSpreads - 1, next));
      if (clamped === spreadIndex || turningState) return;

      const dir = clamped > spreadIndex ? 1 : -1;
      soundFX.playBookFlip(clamped > spreadIndex);

      // If opening or closing front/back cover, transition directly
      if (
        spreadIndex === 0 ||
        clamped === 0 ||
        spreadIndex === backCoverSpread ||
        clamped === backCoverSpread
      ) {
        setSpreadIndex(clamped);
        return;
      }

      // Realistic paper sheet flip between open book pages
      setTurningState({
        fromSpread: spreadIndex,
        toSpread: clamped,
        dir,
        stage: 'lifting',
      });
    },
    [totalSpreads, spreadIndex, turningState, backCoverSpread]
  );

  const jumpToWord = (word: string) => {
    const targetPageNum = wordStartPages.get(word) ?? 2;
    const targetSpread = 1 + Math.floor(targetPageNum / 2);
    goToSpread(targetSpread);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        soundFX.playModalToggle(false);
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (spreadIndex < totalSpreads - 1) goToSpread(spreadIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        if (spreadIndex > 0) goToSpread(spreadIndex - 1);
        else {
          soundFX.playModalToggle(false);
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, spreadIndex, totalSpreads, goToSpread, onClose]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (zoom > 1.01) {
      swipeStartXRef.current = null;
      return;
    }
    swipeStartXRef.current = e.touches[0]?.clientX ?? null;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (zoom > 1.01) {
      swipeStartXRef.current = null;
      return;
    }
    const startX = swipeStartXRef.current;
    swipeStartXRef.current = null;
    if (startX === null) return;
    const endX = e.changedTouches[0]?.clientX;
    if (typeof endX !== 'number') return;
    const dx = endX - startX;
    if (dx < -48 && spreadIndex < totalSpreads - 1) {
      goToSpread(spreadIndex + 1);
    } else if (dx > 48 && spreadIndex > 0) {
      goToSpread(spreadIndex - 1);
    }
  };

  const handleWheelZoom = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    applyZoom(zoom + (e.deltaY < 0 ? 0.15 : -0.15));
  };

  const handlePanPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (zoom <= 1.01) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) return;
    panDragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture failures
    }
  };

  const handlePanPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const maxOffset = 260 * zoom;
    const nx = Math.max(-maxOffset, Math.min(maxOffset, drag.origX + (e.clientX - drag.startX)));
    const ny = Math.max(-maxOffset, Math.min(maxOffset, drag.origY + (e.clientY - drag.startY)));
    setPan({ x: nx, y: ny });
  };

  const handlePanPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    panDragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const getPageByNumber = (pageNum: number): PageData | null => {
    return allPages.find((p) => p.pageNum === pageNum) ?? null;
  };

  const getSpreadPages = (spread: number) => {
    if (spread === 0) return { left: null, right: null };
    const leftPageNum = (spread - 1) * 2;
    const rightPageNum = leftPageNum + 1;
    return {
      left: getPageByNumber(leftPageNum),
      right: getPageByNumber(rightPageNum),
    };
  };

  const ribbonTilt = boilOn ? (boilFrame === 1 ? 1.4 : boilFrame === 2 ? -1.4 : 0) : 0;

  // Render content of a single page side
  const renderPageContent = (page: PageData | null, side: 'left' | 'right') => {
    if (!page) {
      return (
        <div className="relative w-full h-full p-4 sm:p-5 text-[#594030] overflow-hidden flex flex-col justify-between">
          <div className="flex-1" />
          <div
            className={`absolute bottom-2.5 ${
              side === 'left' ? 'right-4' : 'left-4'
            } font-num text-[11px] tabular-nums text-[#594030]/75 select-none pointer-events-none`}
          >
            —
          </div>
        </div>
      );
    }

    if (page.type === 'note-page') {
      return (
        <div className="relative w-full h-full p-4 sm:p-5 flex flex-col justify-between items-start text-left bg-[#fffef8] overflow-hidden">
          <div className="flex-1 w-full flex flex-col items-start justify-center">
            <div className="relative w-full max-w-[240px]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-[6px] left-[16%] w-[32px] h-[10px] bg-[#e8e0cf]/90 border border-[#261810]/25 -rotate-[7deg] z-10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-[5px] right-[16%] w-[30px] h-[10px] bg-[#e8e0cf]/90 border border-[#261810]/25 rotate-[6deg] z-10"
              />
              <div
                className="dict-note-paper-keep -rotate-[1deg] bg-[#f8f3e4] border border-[#261810]/55 shadow-[2px_3px_0_rgba(38,24,16,0.12)] px-3 py-2.5 text-[10.5px] sm:text-[11.5px] leading-snug text-[#111111] space-y-1.5"
                style={{ color: '#111111' }}
              >
                <div>{hardcoreMode ? TOC_NOTE_TEXT_HARDCORE : TOC_NOTE_TEXT}</div>
                <div className="pt-1 border-t border-dashed border-[#261810]/20">
                  {TOC_NOTE_EXTRA_TEXT}
                </div>
                <div className="pt-1 border-t border-dashed border-[#261810]/20">
                  {TOC_NOTE_RARE_TEXT}
                </div>
              </div>
            </div>
          </div>

          {/* Absolute page number: Bottom-Right for Left Page */}
          <div className="absolute bottom-2.5 right-4 font-num text-[11px] tabular-nums text-[#594030]/75 select-none pointer-events-none">
            0
          </div>
        </div>
      );
    }

    if (page.type === 'toc') {
      const entries = page.tocEntries || [];
      return (
        <div className="relative w-full h-full p-4 sm:p-5 text-[#261810] flex flex-col justify-between items-start text-left bg-[#fffef8] overflow-hidden">
          <div className="w-full flex-1 min-h-0">
            <div className="pb-1 mb-2 flex items-baseline justify-between">
              <h2 className="text-[16px] sm:text-[18px] font-bold">mục lục</h2>
              <span className="text-[10.5px] font-num text-[#594030]">
                {allEntries.length} từ
              </span>
            </div>

            {entries.length === 0 ? (
              <div className="text-[11.5px] text-[#594030] italic py-2">(chưa có từ nào)</div>
            ) : (
              <ul className="space-y-0.5">
                {entries.map((p, idx) => {
                  const targetPage = wordStartPages.get(p.word) ?? 2;
                  const prevTargetPage =
                    idx > 0 ? (wordStartPages.get(entries[idx - 1].word) ?? 2) : null;
                  const showPageNum = prevTargetPage !== targetPage;
                  const idxNum = wordIndexMap.get(p.word);
                  return (
                    <li key={p.word} className="w-full">
                      <button
                        type="button"
                        onClick={() => jumpToWord(p.word)}
                        className="w-full flex items-baseline justify-between gap-2 text-left text-[11px] sm:text-[12px] py-0 px-1 -mx-1 rounded hover:bg-[#261810]/8 cursor-pointer leading-tight"
                      >
                        <span className="font-bold truncate flex items-baseline gap-1">
                          {idxNum !== undefined && (
                            <span className="font-num text-[10.5px] text-[#594030]/80 shrink-0">
                              {idxNum}.
                            </span>
                          )}
                          <span className="truncate">{p.word}</span>
                        </span>
                        <span className="flex-1 min-w-[8px]" />
                        {showPageNum && (
                          <span className="font-num text-[10.5px] text-[#594030] shrink-0">
                            {targetPage}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Absolute page number */}
          <div
            className={`absolute bottom-2.5 ${
              side === 'left' ? 'right-4' : 'left-4'
            } font-num text-[11px] tabular-nums text-[#594030]/75 select-none pointer-events-none`}
          >
            {page.pageNum}
          </div>
        </div>
      );
    }

    // Continuous text content items with tighter line spacing
    const items = page.items || [];
    return (
      <div className="relative w-full h-full p-4 sm:p-5 text-[#261810] flex flex-col justify-between items-start text-left bg-[#fffef8] overflow-hidden">
        <div className="w-full flex-1 min-h-0 flex flex-col justify-start items-start space-y-0.5 overflow-hidden">
          {items.map((it, idx) => {
            if (it.type === 'title') {
              const idxNum = wordIndexMap.get(it.word);
              return (
                <div key={idx} className="w-full pt-1 first:pt-0">
                  <div className="hc-title text-[13.5px] sm:text-[15px] font-bold leading-tight text-[#261810] text-left flex items-baseline gap-1.5">
                    {idxNum !== undefined && (
                      <span className="font-num text-[12px] sm:text-[13px] text-[#594030]/85 select-none shrink-0">
                        {idxNum}.
                      </span>
                    )}
                    <span>{it.text}</span>
                  </div>
                </div>
              );
            }
            if (it.type === 'meaning') {
              return (
                <div key={idx} className="w-full text-[11px] sm:text-[12px] leading-snug text-[#312016] text-left">
                  {it.text}
                </div>
              );
            }
            if (it.type === 'note') {
              return (
                <div key={idx} className="w-full text-[10px] sm:text-[10.5px] leading-snug text-[#594030] text-left">
                  {it.text}
                </div>
              );
            }
            if (it.type === 'divider') {
              return <div key={idx} className="w-full h-1" />;
            }
            return null;
          })}
        </div>

        {/* Absolute page number: Bottom-Right for Left Page, Bottom-Left for Right Page */}
        <div
          className={`absolute bottom-2.5 ${
            side === 'left' ? 'right-4' : 'left-4'
          } font-num text-[11px] tabular-nums text-[#594030]/75 select-none pointer-events-none`}
        >
          {page.pageNum}
        </div>
      </div>
    );
  };

  const currentSpreadPages = getSpreadPages(spreadIndex);
  const isClosedCover = spreadIndex === 0 || spreadIndex === backCoverSpread;
  const baseBookW = isClosedCover ? 280 : 580;
  const baseBookH = 360;
  const isCompactStage = stageSize.width < 640;
  const availBookW = Math.max(160, stageSize.width - (isCompactStage ? 116 : 168));
  const availBookH = Math.max(160, stageSize.height - (isCompactStage ? 86 : 100));
  const bookScale = Math.max(
    0.4,
    Math.min(1, availBookW / (baseBookW + 24), availBookH / (baseBookH + 30))
  );

  return (
    <div
      className={`absolute inset-0 bg-[#fffef8] flex flex-col items-center justify-center px-3 py-4 sm:px-8 sm:py-6 overflow-hidden select-none ${
        zoom > 1.01 ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
      style={{ touchAction: zoom > 1.01 ? 'none' : undefined }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheelZoom}
      onPointerDown={handlePanPointerDown}
      onPointerMove={handlePanPointerMove}
      onPointerUp={handlePanPointerEnd}
      onPointerCancel={handlePanPointerEnd}
    >
      <div className="absolute top-4 left-4 z-30">
        <SketchButton
          variant="secondary"
          seed={905}
          shadowOffset={3}
          onClick={() => {
            soundFX.playModalToggle(false);
            onClose();
          }}
          ariaLabel="quay lại màn chơi"
          className="h-11 px-3.5 flex items-center gap-2 text-sm sm:text-[15px] font-bold"
        >
          <ArrowLeft className="w-4.5 h-4.5" />
          <span className="translate-y-[1px]">quay lại</span>
        </SketchButton>
      </div>

      <div className="absolute top-4 right-4 z-30 flex items-center gap-1.5">
        <SketchButton
          variant="secondary"
          seed={921}
          shadowOffset={2}
          disabled={zoom <= 0.7}
          onClick={() => applyZoom(zoom - 0.2)}
          ariaLabel="thu nhỏ từ điển"
          className={`h-9 w-9 flex items-center justify-center ${
            zoom <= 0.7 ? 'opacity-40 pointer-events-none' : ''
          }`}
        >
          <ZoomOut className="w-4 h-4" />
        </SketchButton>
        <div className="h-9 min-w-[50px] px-2 flex items-center justify-center rounded border-2 border-[#261810] bg-[#fffef8] text-[12px] font-num font-bold text-[#261810] tabular-nums shadow-[2px_2px_0_rgba(38,24,16,0.18)]">
          {Math.round(zoom * 100)}%
        </div>
        <SketchButton
          variant="secondary"
          seed={922}
          shadowOffset={2}
          disabled={zoom >= 2.5}
          onClick={() => applyZoom(zoom + 0.2)}
          ariaLabel="phóng to từ điển"
          className={`h-9 w-9 flex items-center justify-center ${
            zoom >= 2.5 ? 'opacity-40 pointer-events-none' : ''
          }`}
        >
          <ZoomIn className="w-4 h-4" />
        </SketchButton>
        {(zoom !== 1 || pan.x !== 0 || pan.y !== 0) && (
          <SketchButton
            variant="secondary"
            seed={923}
            shadowOffset={2}
            onClick={() => applyZoom(1)}
            ariaLabel="đặt lại thu phóng"
            className="h-9 w-9 flex items-center justify-center"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </SketchButton>
        )}
      </div>

      {/* Book Container with Generous Padding */}
      <div className="relative z-10 w-full max-w-[780px] flex items-center justify-center gap-3 sm:gap-6 mt-6 sm:mt-2 px-2 sm:px-6">
        <SketchButton
          variant="secondary"
          seed={911}
          shadowOffset={3}
          disabled={spreadIndex <= 0 || Boolean(turningState)}
          onClick={() => goToSpread(spreadIndex - 1)}
          ariaLabel="trang trước"
          className={`w-9 h-9 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center ${
            spreadIndex <= 0 || Boolean(turningState) ? 'opacity-30 pointer-events-none' : ''
          }`}
        >
          <ChevronLeft className="w-5 h-5" />
        </SketchButton>

        {/* Aspect-ratio-preserving scaled Book Area */}
        <div
          style={{
            width: Math.round(baseBookW * bookScale),
            height: Math.round(baseBookH * bookScale),
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="relative shrink-0"
        >
          <div
            style={{
              width: baseBookW,
              height: baseBookH,
              transform: `scale(${bookScale})`,
              transformOrigin: 'top left',
            }}
            className="relative flex items-center justify-center"
          >
          <AnimatePresence mode="wait" initial={false}>
            {spreadIndex === 0 ? (
              /* Closed Book Front Cover (Single page width: 280px x 360px) */
              <motion.div
                key="book-cover"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => goToSpread(1)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    goToSpread(1);
                  }
                }}
                aria-label="mở quyển từ điển"
                className="relative cursor-pointer w-[280px] h-[360px]"
              >
                <div className="pointer-events-none absolute top-[6px] bottom-[6px] -right-[7px] w-[10px] rounded-r bg-[#f3ecd8]" />
                <div className="pointer-events-none absolute top-[10px] bottom-[10px] -right-[11px] w-[6px] rounded-r bg-[#fffef8]" />

                <div
                  aria-hidden="true"
                  style={{ transform: `rotate(${ribbonTilt}deg)` }}
                  className="pointer-events-none absolute -bottom-[24px] right-[36px] w-[20px] h-[34px]"
                >
                  <svg viewBox="0 0 24 40" className="w-full h-full overflow-visible">
                    <path
                      d="M 2 0 L 22 0 L 22 38 L 12 29 L 2 38 Z"
                      fill="#261810"
                      stroke="#261810"
                      strokeWidth="1.5"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <div className="w-full h-full bg-[#fffef8] border-2 border-[#261810] rounded-md shadow-[6px_6px_0_rgba(38,24,16,0.2)] flex flex-col items-center justify-between p-6 relative overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-[22px] border-r-2 border-[#261810] bg-[#261810]/8 flex flex-col justify-around py-8 items-center"
                  >
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="w-2.5 h-[2px] bg-[#261810]/55 rounded-full" />
                    ))}
                  </div>

                  <div className="pl-4 pt-1" />

                  <div className="pl-4 flex flex-col items-center text-center gap-3">
                    <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight text-[#261810] tracking-wide">
                      từ điển
                      <br />
                      chơi chữ
                    </h1>
                    <div className="text-[12px] text-[#594030]">
                      đã mở khóa{' '}
                      <span className="font-num font-bold text-[#261810]">
                        {sortedWords.length}
                      </span>{' '}
                      từ
                    </div>
                  </div>

                  <div className="pl-4 text-[11px] text-[#594030]/75 italic">
                    (nhấn để mở sách)
                  </div>
                </div>
              </motion.div>
            ) : spreadIndex === backCoverSpread ? (
              /* Closed Blank Back Cover (Single page width: 280px x 360px, spine mirrored on right) */
              <motion.div
                key="book-back-cover"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => goToSpread(backCoverSpread - 1)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    goToSpread(backCoverSpread - 1);
                  }
                }}
                aria-label="mở lại trang cuối từ điển"
                className="relative cursor-pointer w-[280px] h-[360px]"
              >
                <div className="pointer-events-none absolute top-[6px] bottom-[6px] -left-[7px] w-[10px] rounded-l bg-[#f3ecd8]" />
                <div className="pointer-events-none absolute top-[10px] bottom-[10px] -left-[11px] w-[6px] rounded-l bg-[#fffef8]" />

                <div className="w-full h-full bg-[#fffef8] border-2 border-[#261810] rounded-md shadow-[6px_6px_0_rgba(38,24,16,0.2)] relative overflow-hidden">
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 w-[22px] border-l-2 border-[#261810] bg-[#261810]/8 flex flex-col justify-around py-8 items-center"
                  >
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="w-2.5 h-[2px] bg-[#261810]/55 rounded-full" />
                    ))}
                  </div>
                </div>
              </motion.div>
            ) : (
              /* Open Two-Page Book Spread (580px x 360px) with Real 3D Page Turn */
              <motion.div
                key="open-book-spread"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                style={{ perspective: '1800px' }}
                className="relative w-[580px] h-[360px]"
              >
                {/* Book hard cover backing underneath */}
                <div className="pointer-events-none absolute -inset-[6px] rounded-md border-2 border-[#261810] bg-[#e8e0cf] shadow-[5px_5px_0_rgba(38,24,16,0.16)]" />

                {/* Base Open Pages */}
                <div className="relative w-full h-full grid grid-cols-2 bg-[#fffef8] border-2 border-[#261810] rounded-sm overflow-hidden">
                  {/* Central Spine Shadow */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 w-[22px] z-20"
                    style={{
                      background:
                        'linear-gradient(to right, rgba(38,24,16,0), rgba(38,24,16,0.18) 50%, rgba(38,24,16,0))',
                    }}
                  />

                  {/* Base Left Page */}
                  <div className="relative h-full overflow-hidden bg-[#fffef8]">
                    {renderPageContent(
                      turningState
                        ? turningState.stage === 'fading'
                          ? getSpreadPages(turningState.toSpread).left
                          : turningState.dir === 1
                            ? getSpreadPages(turningState.fromSpread).left
                            : getSpreadPages(turningState.toSpread).left
                        : currentSpreadPages.left,
                      'left'
                    )}
                  </div>

                  {/* Base Right Page */}
                  <div className="relative h-full overflow-hidden bg-[#fffef8]">
                    {renderPageContent(
                      turningState
                        ? turningState.stage === 'fading'
                          ? getSpreadPages(turningState.toSpread).right
                          : turningState.dir === 1
                            ? getSpreadPages(turningState.toSpread).right
                            : getSpreadPages(turningState.fromSpread).right
                        : currentSpreadPages.right,
                      'right'
                    )}
                  </div>
                </div>

                {/* Realistic 3D Flipping Paper Sheet without inverted text */}
                {turningState && (
                  <div
                    className="absolute inset-0 z-30 pointer-events-none"
                    style={{ perspective: '1800px' }}
                  >
                    {turningState.dir === 1 ? (
                      /* Forward Flip: Right page lifts to spine (-90deg), then Left page lands down to flat (90deg -> 0deg), then fades */
                      turningState.stage === 'lifting' ? (
                        <motion.div
                          key={`forward-lift-${turningState.fromSpread}-${turningState.toSpread}`}
                          initial={{ rotateY: 0 }}
                          animate={{ rotateY: -90 }}
                          transition={{ duration: 0.18, ease: 'easeIn' }}
                          onAnimationComplete={() => {
                            setTurningState((prev) => (prev ? { ...prev, stage: 'landing' } : null));
                          }}
                          style={{
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: '50%',
                            width: '50%',
                            transformOrigin: 'left center',
                            transformStyle: 'preserve-3d',
                            willChange: 'transform',
                            zIndex: 35,
                          }}
                          className="bg-[#fffef8] border-r-2 border-y-2 border-[#261810] overflow-hidden"
                        >
                          {renderPageContent(
                            getSpreadPages(turningState.fromSpread).right,
                            'right'
                          )}
                          <motion.div
                            aria-hidden="true"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 0.25 }}
                            transition={{ duration: 0.18, ease: 'easeIn' }}
                            className="absolute inset-0 bg-gradient-to-r from-black/35 via-black/15 to-transparent pointer-events-none"
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key={`forward-land-${turningState.fromSpread}-${turningState.toSpread}`}
                          initial={{ rotateY: 90, opacity: 1 }}
                          animate={
                            turningState.stage === 'landing'
                              ? { rotateY: 0, opacity: 1 }
                              : { rotateY: 0, opacity: 0 }
                          }
                          transition={
                            turningState.stage === 'landing'
                              ? { duration: 0.2, ease: 'easeOut' }
                              : { duration: 0.15, ease: 'easeOut' }
                          }
                          onAnimationComplete={() => {
                            if (turningState.stage === 'landing') {
                              setSpreadIndex(turningState.toSpread);
                              setTurningState((prev) => (prev ? { ...prev, stage: 'fading' } : null));
                            } else {
                              setTurningState(null);
                            }
                          }}
                          style={{
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: 0,
                            width: '50%',
                            transformOrigin: 'right center',
                            transformStyle: 'preserve-3d',
                            willChange: 'transform, opacity',
                            zIndex: 35,
                          }}
                          className="bg-[#fffef8] border-l-2 border-y-2 border-[#261810] overflow-hidden"
                        >
                          {renderPageContent(
                            getSpreadPages(turningState.toSpread).left,
                            'left'
                          )}
                          <motion.div
                            aria-hidden="true"
                            initial={{ opacity: 0.25 }}
                            animate={{ opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="absolute inset-0 bg-gradient-to-l from-black/35 via-black/15 to-transparent pointer-events-none"
                          />
                        </motion.div>
                      )
                    ) : (
                      /* Backward Flip: Left page lifts to spine (90deg), then Right page lands down to flat (-90deg -> 0deg), then fades */
                      turningState.stage === 'lifting' ? (
                        <motion.div
                          key={`backward-lift-${turningState.fromSpread}-${turningState.toSpread}`}
                          initial={{ rotateY: 0 }}
                          animate={{ rotateY: 90 }}
                          transition={{ duration: 0.18, ease: 'easeIn' }}
                          onAnimationComplete={() => {
                            setTurningState((prev) => (prev ? { ...prev, stage: 'landing' } : null));
                          }}
                          style={{
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: 0,
                            width: '50%',
                            transformOrigin: 'right center',
                            transformStyle: 'preserve-3d',
                            willChange: 'transform',
                            zIndex: 35,
                          }}
                          className="bg-[#fffef8] border-l-2 border-y-2 border-[#261810] overflow-hidden"
                        >
                          {renderPageContent(
                            getSpreadPages(turningState.fromSpread).left,
                            'left'
                          )}
                          <motion.div
                            aria-hidden="true"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 0.25 }}
                            transition={{ duration: 0.18, ease: 'easeIn' }}
                            className="absolute inset-0 bg-gradient-to-l from-black/35 via-black/15 to-transparent pointer-events-none"
                          />
                        </motion.div>
                      ) : (
                        <motion.div
                          key={`backward-land-${turningState.fromSpread}-${turningState.toSpread}`}
                          initial={{ rotateY: -90, opacity: 1 }}
                          animate={
                            turningState.stage === 'landing'
                              ? { rotateY: 0, opacity: 1 }
                              : { rotateY: 0, opacity: 0 }
                          }
                          transition={
                            turningState.stage === 'landing'
                              ? { duration: 0.2, ease: 'easeOut' }
                              : { duration: 0.15, ease: 'easeOut' }
                          }
                          onAnimationComplete={() => {
                            if (turningState.stage === 'landing') {
                              setSpreadIndex(turningState.toSpread);
                              setTurningState((prev) => (prev ? { ...prev, stage: 'fading' } : null));
                            } else {
                              setTurningState(null);
                            }
                          }}
                          style={{
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: '50%',
                            width: '50%',
                            transformOrigin: 'left center',
                            transformStyle: 'preserve-3d',
                            willChange: 'transform, opacity',
                            zIndex: 35,
                          }}
                          className="bg-[#fffef8] border-r-2 border-y-2 border-[#261810] overflow-hidden"
                        >
                          {renderPageContent(
                            getSpreadPages(turningState.toSpread).right,
                            'right'
                          )}
                          <motion.div
                            aria-hidden="true"
                            initial={{ opacity: 0.25 }}
                            animate={{ opacity: 0 }}
                            transition={{ duration: 0.2, ease: 'easeOut' }}
                            className="absolute inset-0 bg-gradient-to-r from-black/35 via-black/15 to-transparent pointer-events-none"
                          />
                        </motion.div>
                      )
                    )}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          </div>
        </div>

        <SketchButton
          variant="secondary"
          seed={912}
          shadowOffset={3}
          disabled={spreadIndex >= totalSpreads - 1 || Boolean(turningState)}
          onClick={() => goToSpread(spreadIndex + 1)}
          ariaLabel="trang sau"
          className={`w-9 h-9 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center ${
            spreadIndex >= totalSpreads - 1 || Boolean(turningState)
              ? 'opacity-30 pointer-events-none'
              : ''
          }`}
        >
          <ChevronRight className="w-5 h-5" />
        </SketchButton>
      </div>


    </div>
  );
};

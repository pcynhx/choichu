import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react';
import { ArrowLeft, Award, BookOpen, RotateCcw, Settings } from 'lucide-react';
import { AchievementsModal } from './components/AchievementsModal';
import { AnalogStaticOverlay } from './components/AnalogStaticOverlay';
import { DictionaryBookScreen } from './components/DictionaryBookScreen';
import { GameCanvas } from './components/GameCanvas';
import { HardcoreTransition } from './components/HardcoreTransition';
import { IntroSequence } from './components/IntroSequence';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenu } from './components/MainMenu';
import { LogoViewportMetrics, OpeningIntro } from './components/OpeningIntro';
import { NewsprintGrainOverlay } from './components/NewsprintGrainOverlay';
import { SettingsModal } from './components/SettingsModal';
import { SketchCursor } from './components/SketchCursor';
import { SketchButton, SketchFrame } from './components/SketchUI';
import { VirtualJoystick } from './components/VirtualJoystick';
import { WordListModal } from './components/WordListModal';
import {
  createContinuousWorldTiles,
  createLevel2Tiles,
  createLevel3Tiles,
  createLevel4Tiles,
} from './engine/wordLogic';
import {
  ALL_DISCOVERABLE_WORDS,
  AppScreen,
  filterAchievementsWithoutRoom,
  GameOutcome,
  LetterTile,
  ROOM_WORDS,
  SavedProgress,
  StartMode,
} from './types/game';
import {
  GameSettings,
  loadSettings,
  resolveMobileActive,
  saveSettings,
} from './types/settings';
import {
  isLineBoilEnabled,
  setLineBoilEnabled,
  useLineBoilFrame,
} from './utils/lineBoil';

const WobblyIcon: React.FC<{ factor?: number; children: React.ReactNode }> = React.memo(
  ({ factor = 1, children }) => {
    const boilFrame = useLineBoilFrame();
    const boilOn = isLineBoilEnabled();
    const angle = boilOn ? (boilFrame === 1 ? 6 : boilFrame === 2 ? -6 : -1) * factor : 0;
    return (
      <span
        style={angle !== 0 ? { transform: `rotate(${angle.toFixed(2)}deg)` } : undefined}
        className="inline-flex"
      >
        {children}
      </span>
    );
  }
);
import { setMotionBlurEnabled } from './utils/motionBlur';
import { setFontStyle, setHardcoreMode, setMobilePerformanceMode, setPaperTheme } from './utils/theme';
import { clientToElementLocal, setStageMetrics } from './utils/viewport';
import { loadSavedProgress, saveGameProgress } from './utils/storage';
import { soundFX } from './utils/sound';

function createFreshHardcoreProgress(): SavedProgress {
  return {
    unlockedLevel: 1,
    hasSteeredTa: false,
    hasShownTaIntro: false,
    achievements: [],
    achievementRooms: {},
    discoveredWords: [],
    shownDictionaryWords: [],
    savedState: null,
  };
}

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('MENU');
  const screenRef = useRef<AppScreen>('MENU');
  screenRef.current = screen;
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [savedProgress, setSavedProgress] = useState<SavedProgress>(() => loadSavedProgress());
  const [hardcoreProgress, setHardcoreProgress] = useState<SavedProgress>(() =>
    createFreshHardcoreProgress()
  );
  const [isolatedNormalRun, setIsolatedNormalRun] = useState(false);
  const isolatedNormalRunRef = useRef(isolatedNormalRun);
  isolatedNormalRunRef.current = isolatedNormalRun;
  const [startRequest, setStartRequest] = useState<{ nonce: number; mode: StartMode }>({
    nonce: 0,
    mode: 'level1',
  });
  const [outcome, setOutcome] = useState<GameOutcome>('PLAYING');
  const [hideGame, setHideGame] = useState(true);
  const [menuEnterInstant, setMenuEnterInstant] = useState(true);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const hardcoreModeRef = useRef(settings.hardcoreMode);
  hardcoreModeRef.current = settings.hardcoreMode;
  const activeProgress =
    settings.hardcoreMode || isolatedNormalRun ? hardcoreProgress : savedProgress;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hardcoreSettingUnlocked, setHardcoreSettingUnlocked] = useState(false);
  const pendingHideForbiddenRef = useRef(false);
  const [showOpeningIntro, setShowOpeningIntro] = useState<boolean>(
    () => !loadSettings().hardcoreMode
  );
  const logoMetricsRef = useRef<LogoViewportMetrics | null>(null);
  const [mobileActive, setMobileActive] = useState<boolean>(() =>
    resolveMobileActive(loadSettings().mobileMode)
  );
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 960,
    h: typeof window !== 'undefined' ? window.innerHeight : 640,
  }));
  const prefersReducedMotion = useReducedMotion();
  const saveTriggerRef = useRef<(() => void) | null>(null);
  const replayTriggerRef = useRef<(() => 1 | 2 | 3 | 4) | null>(null);
  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const discoveredWords = activeProgress.discoveredWords;
  const discoveredSet = useMemo(() => new Set(discoveredWords ?? []), [discoveredWords]);
  const wordCount = useMemo(
    () => ALL_DISCOVERABLE_WORDS.filter((w) => discoveredSet.has(w)).length,
    [discoveredSet]
  );
  const wordTotal = ALL_DISCOVERABLE_WORDS.length;
  const [currentRoom, setCurrentRoom] = useState<1 | 2 | 3 | 4>(1);
  const roomWordList = ROOM_WORDS[currentRoom] ?? [];
  const roomWordCount = useMemo(
    () => roomWordList.filter((w) => discoveredSet.has(w)).length,
    [roomWordList, discoveredSet]
  );
  const roomWordTotal = roomWordList.length;
  const prevWordCountRef = useRef<number>(wordCount);
  const prevRoomWordCountRef = useRef<number>(roomWordCount);
  const prevCounterRoomRef = useRef<1 | 2 | 3 | 4>(currentRoom);
  const gameEnteredAtRef = useRef<number>(0);
  const counterControls = useAnimationControls();
  const [wordListOpen, setWordListOpen] = useState(false);
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [dictBookOpen, setDictBookOpen] = useState(false);
  const [tiBillionActive, setTiBillionActive] = useState(false);
  const [hcTransition, setHcTransition] = useState<{
    active: boolean;
    origin: { x: number; y: number } | null;
  }>({ active: false, origin: null });
  const openSettings = useCallback(() => {
    if (pendingHideForbiddenRef.current) {
      pendingHideForbiddenRef.current = false;
      setHardcoreSettingUnlocked(false);
    }
    setSettingsOpen(true);
  }, []);
  const closeSettings = useCallback(() => {
    if (hcTransition.active) return;
    if (hardcoreSettingUnlocked) {
      pendingHideForbiddenRef.current = true;
    }
    setSettingsOpen(false);
  }, [hcTransition.active, hardcoreSettingUnlocked]);
  const [hcSplitActive, setHcSplitActive] = useState(false);
  const [hcLostPlayer, setHcLostPlayer] = useState(false);
  const hardcoreShootRef = useRef<((vec: { x: number; y: number }) => void) | null>(null);
  const hardcoreCycleTileRef = useRef<(() => void) | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);
  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number | null>(null);
  const holdPointerIdRef = useRef<number | null>(null);
  const menuSlideWrapRef = useRef<HTMLDivElement | null>(null);
  const appMenuFeBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const gameSlideWrapRef = useRef<HTMLDivElement | null>(null);
  const dictSlideWrapRef = useRef<HTMLDivElement | null>(null);
  const appDictFeBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const prevDictBookOpenRef = useRef<boolean>(dictBookOpen);
  const isFirstDictMountRef = useRef<boolean>(true);

  const cancelCounterHold = useCallback(() => {
    if (holdRafRef.current !== null) {
      cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    holdStartRef.current = null;
    holdPointerIdRef.current = null;
    setHoldProgress(0);
  }, []);

  useEffect(() => {
    return () => {
      if (holdRafRef.current !== null) {
        cancelAnimationFrame(holdRafRef.current);
      }
    };
  }, []);

  const prevScreenRef = useRef<AppScreen>(screen);
  useEffect(() => {
    const prevScreen = prevScreenRef.current;
    prevScreenRef.current = screen;
    if (screen === 'GAME') {
      if (prevScreen !== 'GAME') {
        gameEnteredAtRef.current = performance.now();
      }
    } else {
      setWordListOpen(false);
      setAchievementsOpen(false);
      cancelCounterHold();
      prevWordCountRef.current = wordCount;
      prevRoomWordCountRef.current = roomWordCount;
      prevCounterRoomRef.current = currentRoom;
    }
  }, [screen, wordCount, roomWordCount, currentRoom, cancelCounterHold]);

  useEffect(() => {
    const el = menuSlideWrapRef.current;
    const fe = appMenuFeBlurRef.current;
    if (
      screen !== 'MENU' ||
      menuEnterInstant ||
      prefersReducedMotion ||
      !settings.motionBlur ||
      mobileActive ||
      !el ||
      !fe
    ) {
      if (el) el.style.filter = '';
      if (fe) fe.setAttribute('stdDeviation', '0 0');
      return;
    }

    el.style.filter = 'url(#app-menu-slide-blur)';
    const DUR_MS = 520;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const u = Math.min(1, (now - start) / DUR_MS);
      // Spring velocity envelope peaking cleanly during fast vertical descent
      const envelope = Math.sin(Math.pow(u, 0.45) * Math.PI);
      const blurY = Math.max(0, 7.5 * envelope);
      fe.setAttribute('stdDeviation', `0 ${blurY.toFixed(2)}`);
      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        el.style.filter = '';
        fe.setAttribute('stdDeviation', '0 0');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      el.style.filter = '';
      fe.setAttribute('stdDeviation', '0 0');
    };
  }, [screen, menuEnterInstant, prefersReducedMotion, settings.motionBlur, mobileActive]);

  // Optical horizontal motion blur while sliding between Game and Dictionary Book
  useEffect(() => {
    if (isFirstDictMountRef.current) {
      isFirstDictMountRef.current = false;
      prevDictBookOpenRef.current = dictBookOpen;
      return;
    }
    if (prevDictBookOpenRef.current === dictBookOpen) return;
    prevDictBookOpenRef.current = dictBookOpen;

    const gameEl = gameSlideWrapRef.current;
    const dictEl = dictSlideWrapRef.current;
    const fe = appDictFeBlurRef.current;

    if (prefersReducedMotion || !settings.motionBlur || mobileActive || !gameEl || !dictEl || !fe) {
      if (gameEl) gameEl.style.filter = '';
      if (dictEl) dictEl.style.filter = '';
      if (fe) fe.setAttribute('stdDeviation', '0 0');
      return;
    }

    gameEl.style.filter = 'url(#app-dict-slide-blur)';
    dictEl.style.filter = 'url(#app-dict-slide-blur)';

    const DUR_MS = 480;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const u = Math.min(1, (now - start) / DUR_MS);
      // Bell-shaped spring velocity curve peaking during fast horizontal translation
      const envelope = Math.sin(Math.pow(u, 0.48) * Math.PI);
      const blurX = Math.max(0, 8.5 * envelope);
      fe.setAttribute('stdDeviation', `${blurX.toFixed(2)} 0`);
      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        gameEl.style.filter = '';
        dictEl.style.filter = '';
        fe.setAttribute('stdDeviation', '0 0');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (gameEl) gameEl.style.filter = '';
      if (dictEl) dictEl.style.filter = '';
      if (fe) fe.setAttribute('stdDeviation', '0 0');
    };
  }, [dictBookOpen, prefersReducedMotion, settings.motionBlur, mobileActive]);

  useEffect(() => {
    if (screen !== 'GAME') {
      prevWordCountRef.current = wordCount;
      prevRoomWordCountRef.current = roomWordCount;
      prevCounterRoomRef.current = currentRoom;
      return;
    }
    const roomChanged = prevCounterRoomRef.current !== currentRoom;
    prevCounterRoomRef.current = currentRoom;
    const gainedGlobal = wordCount > prevWordCountRef.current;
    const gainedInRoom = !roomChanged && roomWordCount > prevRoomWordCountRef.current;
    prevWordCountRef.current = wordCount;
    prevRoomWordCountRef.current = roomWordCount;

    if (gainedGlobal || gainedInRoom) {
      const settled = performance.now() - gameEnteredAtRef.current > 180;
      if (!settled) return;

      counterControls.stop();
      counterControls.set({ scale: 1, y: 0, rotate: 0 });
      void counterControls.start(
        prefersReducedMotion
          ? {
              scale: [1, 1.08, 1],
              transition: { duration: 0.25, ease: 'easeOut' },
            }
          : {
              scale: [1, 1.2, 0.94, 1.04, 1],
              y: [0, -5, 2, -1, 0],
              rotate: [0, -4, 3, -1.2, 0],
              transition: {
                duration: 0.42,
                times: [0, 0.22, 0.52, 0.78, 1],
                ease: 'easeOut',
              },
            }
      );
    }
  }, [wordCount, roomWordCount, currentRoom, screen, counterControls, prefersReducedMotion]);

  const isRotated = viewport.h > viewport.w;
  const stageW = isRotated ? viewport.h : viewport.w;
  const stageH = isRotated ? viewport.w : viewport.h;
  useLayoutEffect(() => {
    setStageMetrics(isRotated, stageW, stageH);
  }, [isRotated, stageW, stageH]);

  useEffect(() => {
    const syncViewport = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  const lastNonZeroAudioRef = useRef<{ volume: number; bgmVolume: number; sfxVolume: number }>({
    volume: settings.volume > 0 ? settings.volume : 100,
    bgmVolume: settings.bgmVolume > 0 ? settings.bgmVolume : 75,
    sfxVolume: settings.sfxVolume > 0 ? settings.sfxVolume : 100,
  });
  if (settings.volume > 0 && (settings.bgmVolume > 0 || settings.sfxVolume > 0)) {
    lastNonZeroAudioRef.current = {
      volume: settings.volume,
      bgmVolume: settings.bgmVolume,
      sfxVolume: settings.sfxVolume,
    };
  }

  const handleToggleMasterMute = useCallback(() => {
    soundFX.unlock();
    setSettings((prev) => {
      const isSoundOn = prev.volume > 0 && (prev.bgmVolume > 0 || prev.sfxVolume > 0);
      if (isSoundOn) {
        lastNonZeroAudioRef.current = {
          volume: prev.volume,
          bgmVolume: prev.bgmVolume,
          sfxVolume: prev.sfxVolume,
        };
        return { ...prev, volume: 0, bgmVolume: 0, sfxVolume: 0 };
      }
      const saved = lastNonZeroAudioRef.current;
      const restoreVol = saved.volume > 0 ? Math.min(100, saved.volume) : 100;
      const hasSub = saved.bgmVolume > 0 || saved.sfxVolume > 0;
      const restoreBgm = hasSub ? Math.min(restoreVol, saved.bgmVolume) : Math.min(restoreVol, 75);
      const restoreSfx = hasSub ? Math.min(restoreVol, saved.sfxVolume) : restoreVol;
      return {
        ...prev,
        volume: restoreVol,
        bgmVolume: restoreBgm,
        sfxVolume: restoreSfx,
      };
    });
  }, []);

  useEffect(() => {
    soundFX.setVolume(settings.volume);
    soundFX.setBgmVolume(settings.bgmVolume);
    soundFX.setSfxVolume(settings.sfxVolume);
    soundFX.setBgmEnabled(true);
    soundFX.tryAutoStart();

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'pointerup',
      'touchend',
      'click',
      'keydown',
    ];
    const detach = () => {
      for (const ev of events) {
        window.removeEventListener(ev, onFirstInteract, true);
      }
    };
    const onFirstInteract = () => {
      soundFX.unlock();
      if (soundFX.isAudioRunning()) {
        detach();
      }
    };
    for (const ev of events) {
      window.addEventListener(ev, onFirstInteract, true);
    }

    const onGlobalClickSound = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      soundFX.unlock();
      const target = e.target;
      if (target instanceof Element) {
        if (target.closest('[disabled], [aria-disabled="true"]')) return;
        if (target.closest('canvas')) return;
      }
      soundFX.playMouseClick();
    };
    window.addEventListener('pointerdown', onGlobalClickSound, { capture: true, passive: true });

    return () => {
      detach();
      window.removeEventListener('pointerdown', onGlobalClickSound, { capture: true });
    };
  }, []);

  const prevShowIntroRef = useRef(showOpeningIntro);
  useEffect(() => {
    const wasIntro = prevShowIntroRef.current;
    prevShowIntroRef.current = showOpeningIntro;
    if (wasIntro && !showOpeningIntro) {
      soundFX.setBgmEnabled(true, { fadeInSec: 2.4, startDelaySec: 0.24 });
    } else if (!showOpeningIntro) {
      soundFX.setBgmEnabled(true);
    }
  }, [showOpeningIntro]);

  useEffect(() => {
    saveSettings(settings);
    setLineBoilEnabled(settings.frameByFrame);
    setMotionBlurEnabled(settings.motionBlur);
    setPaperTheme(settings.paperTheme);
    setFontStyle(settings.fontStyle);
    setHardcoreMode(settings.hardcoreMode);
    soundFX.setVolume(settings.volume);
    soundFX.setBgmVolume(settings.bgmVolume);
    soundFX.setSfxVolume(settings.sfxVolume);
  }, [settings]);

  useEffect(() => {
    const syncMobile = () => {
      setMobileActive(resolveMobileActive(settings.mobileMode));
    };
    syncMobile();
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null;
    window.addEventListener('resize', syncMobile);
    if (mq) {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', syncMobile);
      } else if (typeof mq.addListener === 'function') {
        mq.addListener(syncMobile);
      }
    }
    return () => {
      window.removeEventListener('resize', syncMobile);
      if (mq) {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', syncMobile);
        } else if (typeof mq.removeListener === 'function') {
          mq.removeListener(syncMobile);
        }
      }
    };
  }, [settings.mobileMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('pref-mobile-mode', mobileActive);
    setMobilePerformanceMode(mobileActive);
  }, [mobileActive]);

  useEffect(() => {
    if (!settingsOpen && !wordListOpen && !achievementsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (achievementsOpen) {
          soundFX.playModalToggle(false);
          setAchievementsOpen(false);
        } else if (wordListOpen) {
          soundFX.playModalToggle(false);
          setWordListOpen(false);
        } else if (settingsOpen) {
          closeSettings();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, wordListOpen, achievementsOpen, closeSettings]);

  const showJoystick =
    mobileActive &&
    screen === 'GAME' &&
    outcome === 'PLAYING' &&
    !settingsOpen &&
    !wordListOpen &&
    !achievementsOpen &&
    !dictBookOpen;
  useEffect(() => {
    if (!showJoystick) {
      joystickRef.current = { x: 0, y: 0 };
    }
  }, [showJoystick]);

  const handleJoystickChange = useCallback((vec: { x: number; y: number }) => {
    joystickRef.current = vec;
  }, []);

  const handleHardcoreJoystickRelease = useCallback((vec: { x: number; y: number }) => {
    hardcoreShootRef.current?.(vec);
  }, []);

  const handleTriggerHardcore = useCallback((origin: { x: number; y: number }) => {
    const stageEl = stageRef.current;
    const localOrigin = stageEl ? clientToElementLocal(stageEl, origin.x, origin.y) : origin;
    setHcTransition({ active: true, origin: localOrigin });
  }, []);

  const handleApplyHardcoreTheme = useCallback(() => {
    if (screenRef.current === 'GAME' && !hardcoreModeRef.current && !isolatedNormalRunRef.current) {
      saveTriggerRef.current?.();
    }
    hardcoreModeRef.current = true;
    isolatedNormalRunRef.current = false;
    setIsolatedNormalRun(false);
    setHardcoreProgress(createFreshHardcoreProgress());
    setHardcoreMode(true);
    setSettings((prev) => (prev.hardcoreMode ? prev : { ...prev, hardcoreMode: true }));
    setHcSplitActive(false);
    setHcLostPlayer(false);
    setSettingsOpen(false);
    pendingHideForbiddenRef.current = false;
    setHardcoreSettingUnlocked(false);
    setDictBookOpen(false);
    setWordListOpen(false);
    setAchievementsOpen(false);
    setOutcome('PLAYING');
    setMenuEnterInstant(true);
    setHideGame(true);
    setStartRequest((prev) => ({ nonce: prev.nonce + 1, mode: 'level1' }));
    setScreen('MENU');
  }, []);

  const handleHardcoreTransitionComplete = useCallback(() => {
    setHcTransition({ active: false, origin: null });
  }, []);

  const handleHardcoreFirstTimeLost = useCallback(() => {
    setSettings((prev) => (prev.hardcoreLostHintShown ? prev : { ...prev, hardcoreLostHintShown: true }));
  }, []);

  const handleHardcoreRoom1ToNormal = useCallback(() => {
    hardcoreModeRef.current = false;
    isolatedNormalRunRef.current = true;
    setIsolatedNormalRun(true);
    setHardcoreMode(false);
    setSettings((prev) => (prev.hardcoreMode ? { ...prev, hardcoreMode: false } : prev));
    setHcSplitActive(false);
    setHcLostPlayer(false);
  }, []);

  const handleExitHardcore = useCallback(() => {
    hardcoreModeRef.current = false;
    isolatedNormalRunRef.current = false;
    setIsolatedNormalRun(false);
    setHardcoreProgress(createFreshHardcoreProgress());
    setSettings((prev) => ({ ...prev, hardcoreMode: false }));
    setHardcoreMode(false);
    setHardcoreSettingUnlocked(false);
    setHcSplitActive(false);
    setHcLostPlayer(false);
    setOutcome('PLAYING');
    setHideGame(true);
    setScreen('MENU');
  }, []);

  const handleSaveProgress = useCallback(
    (snapshot: {
      currentRoom?: 1 | 2 | 3 | 4;
      tiles?: LetterTile[];
      hasSteeredTa?: boolean;
      hasCompletedTac?: boolean;
      hasSeenAc?: boolean;
      shownDictionaryWords?: string[];
    }) => {
      const buildNext = (prev: SavedProgress): SavedProgress => {
        const room = snapshot.currentRoom ?? prev.savedState?.currentRoom ?? prev.unlockedLevel ?? 1;
        const nextUnlocked = Math.max(prev.unlockedLevel, room) as 1 | 2 | 3 | 4;
        const savedTiles = Array.isArray(snapshot.tiles)
          ? snapshot.tiles.map((t) => ({
              id: t.id,
              char: t.char,
              x: t.x,
              y: t.y,
              seed: t.seed,
            }))
          : (prev.savedState?.tiles ?? []);

        return {
          unlockedLevel: nextUnlocked,
          hasSteeredTa: Boolean(prev.hasSteeredTa || snapshot.hasSteeredTa),
          hasShownTaIntro: prev.hasShownTaIntro,
          achievements: prev.achievements ?? [],
          achievementRooms: prev.achievementRooms ?? {},
          discoveredWords: prev.discoveredWords ?? [],
          shownDictionaryWords: snapshot.shownDictionaryWords ?? prev.shownDictionaryWords ?? [],
          savedState: {
            currentRoom: room,
            hasCompletedTac: Boolean(snapshot.hasCompletedTac ?? prev.savedState?.hasCompletedTac),
            hasSeenAc: Boolean(snapshot.hasSeenAc ?? prev.savedState?.hasSeenAc),
            tiles: savedTiles,
          },
        };
      };

      if (hardcoreModeRef.current || isolatedNormalRunRef.current) {
        setHardcoreProgress(buildNext);
        return;
      }

      setSavedProgress((prev) => {
        const next = buildNext(prev);
        saveGameProgress(next);
        return next;
      });
    },
    []
  );

  const handleMarkDictionaryWordShown = useCallback((word: string) => {
    const updateShown = (prev: SavedProgress): SavedProgress => {
      const existing = prev.shownDictionaryWords ?? [];
      if (existing.includes(word)) return prev;
      return {
        ...prev,
        shownDictionaryWords: [...existing, word],
      };
    };

    if (hardcoreModeRef.current || isolatedNormalRunRef.current) {
      setHardcoreProgress(updateShown);
      return;
    }

    setSavedProgress((prev) => {
      const next = updateShown(prev);
      if (next !== prev) saveGameProgress(next);
      return next;
    });
  }, []);

  const handleUnlockAchievement = useCallback((title: string, room: 1 | 2 | 3 | 4) => {
    const unlock = (prev: SavedProgress): SavedProgress => {
      const existing = prev.achievements ?? [];
      if (existing.includes(title)) return prev;
      return {
        ...prev,
        achievements: [...existing, title],
        achievementRooms: {
          ...(prev.achievementRooms ?? {}),
          [title]: room,
        },
        discoveredWords: prev.discoveredWords ?? [],
        shownDictionaryWords: prev.shownDictionaryWords ?? [],
      };
    };

    if (hardcoreModeRef.current || isolatedNormalRunRef.current) {
      setHardcoreProgress(unlock);
      return;
    }

    setSavedProgress((prev) => {
      const next = unlock(prev);
      if (next !== prev) saveGameProgress(next);
      return next;
    });
  }, []);

  const handleDiscoverWords = useCallback((words: string[]) => {
    if (words.length === 0) return;
    const discover = (prev: SavedProgress): SavedProgress => {
      const existing = prev.discoveredWords ?? [];
      const existingSet = new Set(existing);
      const added = words.filter((w) => !existingSet.has(w));
      if (added.length === 0) return prev;
      return {
        ...prev,
        discoveredWords: [...existing, ...added],
        shownDictionaryWords: prev.shownDictionaryWords ?? [],
      };
    };

    if (hardcoreModeRef.current || isolatedNormalRunRef.current) {
      setHardcoreProgress(discover);
      return;
    }

    setSavedProgress((prev) => {
      const next = discover(prev);
      if (next !== prev) saveGameProgress(next);
      return next;
    });
  }, []);

  const handleResetRoomAchievements = useCallback((room: 1 | 2 | 3 | 4) => {
    const resetRoom = (prev: SavedProgress): SavedProgress => {
      const filtered = filterAchievementsWithoutRoom(
        prev.achievements,
        prev.achievementRooms,
        room
      );
      return {
        ...prev,
        achievements: filtered.achievements,
        achievementRooms: filtered.achievementRooms,
        discoveredWords: prev.discoveredWords ?? [],
        shownDictionaryWords: prev.shownDictionaryWords ?? [],
      };
    };

    if (hardcoreModeRef.current || isolatedNormalRunRef.current) {
      setHardcoreProgress(resetRoom);
      return;
    }

    setSavedProgress((prev) => {
      const next = resetRoom(prev);
      saveGameProgress(next);
      return next;
    });
  }, []);

  const handlePlay = useCallback(
    (mode: StartMode) => {
      const isHc = hardcoreModeRef.current;
      if (!isHc) {
        isolatedNormalRunRef.current = false;
        setIsolatedNormalRun(false);
      }
      const currentProg = isHc ? hardcoreProgress : savedProgress;
      if (mode === 'level2' && currentProg.unlockedLevel < 2) return;
      if (mode === 'level3' && currentProg.unlockedLevel < 3) return;
      if (mode === 'level4' && currentProg.unlockedLevel < 4) return;

      const safeMode: StartMode =
        mode === 'continue' &&
        currentProg.savedState &&
        currentProg.savedState.currentRoom > currentProg.unlockedLevel
          ? 'level1'
          : mode;

      if (safeMode === 'restart') {
        const resetTiles = createContinuousWorldTiles();
        const buildRestart = (prev: SavedProgress): SavedProgress => ({
          unlockedLevel: 1,
          hasSteeredTa: false,
          hasShownTaIntro: prev.hasShownTaIntro,
          achievements: [],
          achievementRooms: {},
          discoveredWords: [],
          shownDictionaryWords: [],
          savedState: {
            currentRoom: 1,
            hasCompletedTac: false,
            hasSeenAc: false,
            tiles: resetTiles.map((t) => ({
              id: t.id,
              char: t.char,
              x: t.x,
              y: t.y,
              seed: t.seed,
            })),
          },
        });
        if (isHc) {
          setHardcoreProgress(buildRestart);
        } else {
          setSavedProgress((prev) => {
            const fresh = buildRestart(prev);
            saveGameProgress(fresh);
            return fresh;
          });
        }
      } else if (
        safeMode === 'level1' ||
        safeMode === 'level2' ||
        safeMode === 'level3' ||
        safeMode === 'level4'
      ) {
        const targetRoom: 1 | 2 | 3 | 4 =
          safeMode === 'level4'
            ? 4
            : safeMode === 'level3'
              ? 3
              : safeMode === 'level2'
                ? 2
                : 1;
        const buildLevel = (prev: SavedProgress): SavedProgress => {
          const nextTiles =
            targetRoom === 4
              ? createLevel4Tiles()
              : targetRoom === 3
                ? createLevel3Tiles()
                : targetRoom === 2
                  ? createLevel2Tiles()
                  : createContinuousWorldTiles();

          const filtered = filterAchievementsWithoutRoom(
            prev.achievements,
            prev.achievementRooms,
            targetRoom
          );

          return {
            unlockedLevel: prev.unlockedLevel,
            hasSteeredTa: prev.hasSteeredTa,
            hasShownTaIntro: prev.hasShownTaIntro,
            achievements: filtered.achievements,
            achievementRooms: filtered.achievementRooms,
            discoveredWords: prev.discoveredWords ?? [],
            shownDictionaryWords: prev.shownDictionaryWords ?? [],
            savedState: {
              currentRoom: targetRoom,
              hasCompletedTac: targetRoom >= 3,
              hasSeenAc: false,
              tiles: nextTiles.map((t) => ({
                id: t.id,
                char: t.char,
                x: t.x,
                y: t.y,
                seed: t.seed,
              })),
            },
          };
        };
        if (isHc) {
          setHardcoreProgress(buildLevel);
        } else {
          setSavedProgress((prev) => {
            const next = buildLevel(prev);
            saveGameProgress(next);
            return next;
          });
        }
      }

      setOutcome('PLAYING');
      setStartRequest((prev) => ({ nonce: prev.nonce + 1, mode: safeMode }));
      const shouldShowIntro =
        !isHc && (safeMode === 'level1' || safeMode === 'restart');
      setHideGame(true);
      setScreen(shouldShowIntro ? 'INTRO' : 'LOADING');
    },
    [
      savedProgress.unlockedLevel,
      savedProgress.savedState,
      hardcoreProgress.unlockedLevel,
      hardcoreProgress.savedState,
    ]
  );

  const handleResetProgress = useCallback(() => {
    if (hardcoreModeRef.current || isolatedNormalRunRef.current) {
      setHardcoreProgress(createFreshHardcoreProgress());
    } else {
      const fresh: SavedProgress = {
        unlockedLevel: 1,
        hasSteeredTa: false,
        achievements: [],
        achievementRooms: {},
        discoveredWords: [],
        savedState: null,
      };
      setSavedProgress(fresh);
      saveGameProgress(fresh);
    }
    setOutcome('PLAYING');
    setHideGame(true);
    setStartRequest((prev) => ({ nonce: prev.nonce + 1, mode: 'restart' }));
  }, []);

  const handleIntroComplete = useCallback(() => {
    setHideGame(true);
    setScreen('LOADING');
  }, []);

  const handleLoadingComplete = useCallback(() => {
    setHideGame(false);
    setScreen('GAME');
  }, []);

  const handleOverlayBackToMenu = useCallback(() => {
    soundFX.playBackToMenu();
    if (isolatedNormalRunRef.current) {
      isolatedNormalRunRef.current = false;
      setIsolatedNormalRun(false);
      setHardcoreProgress(createFreshHardcoreProgress());
    }
    setMenuEnterInstant(true);
    setHideGame(true);
    setScreen('MENU');
  }, []);

  const handleBackToMenu = useCallback(() => {
    soundFX.playBackToMenu();
    if (isolatedNormalRunRef.current) {
      isolatedNormalRunRef.current = false;
      setIsolatedNormalRun(false);
      setHardcoreProgress(createFreshHardcoreProgress());
    } else {
      saveTriggerRef.current?.();
    }
    setOutcome('PLAYING');
    setDictBookOpen(false);
    setMenuEnterInstant(false);
    setScreen('MENU');
  }, []);

  const handleReplay = useCallback(() => {
    setDictBookOpen(false);
    setOutcome('PLAYING');
    const replayedRoom = replayTriggerRef.current?.();
    if (replayedRoom === 1 && !settings.hardcoreMode) {
      setHideGame(false);
      setScreen('INTRO');
    }
  }, [settings.hardcoreMode]);

  const fadeSec = prefersReducedMotion ? 0.2 : 0.75;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="fixed inset-0 bg-[#fffef8] text-[#261810] overflow-hidden select-none"
    >
      {/* Rotated 90deg clockwise automatically when viewport is narrower than square (portrait phones) */}
      <div
        ref={stageRef}
        style={
          isRotated
            ? {
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: `${stageW}px`,
                height: `${stageH}px`,
                transform: 'translate(-50%, -50%) rotate(90deg)',
                transformOrigin: 'center center',
              }
            : {
                position: 'relative',
                width: '100%',
                height: '100%',
              }
        }
        className={`bg-[#fffef8] overflow-hidden ${
          settings.hardcoreMode ? 'vhs-stage-grade' : ''
        }`}
      >
      {/* Game View slides left when Dictionary Book opens from the right wall */}
      <motion.div
        ref={gameSlideWrapRef}
        initial={false}
        animate={{ x: dictBookOpen ? '-100%' : '0%' }}
        transition={{ type: 'spring', stiffness: 280, damping: 32, mass: 0.9 }}
        className={`absolute inset-0 bg-[#fffef8] ${
          hideGame ? 'invisible pointer-events-none' : ''
        }`}
      >
        <div className="absolute top-4 left-4 z-10 flex items-center gap-2.5">
          <SketchButton
            variant="secondary"
            seed={14}
            shadowOffset={3}
            onClick={handleBackToMenu}
            ariaLabel="quay về màn hình chính"
            className="w-11 h-11 flex items-center justify-center"
          >
            <WobblyIcon factor={-0.7}>
              <ArrowLeft className="w-5 h-5" />
            </WobblyIcon>
          </SketchButton>

          <SketchButton
            variant="secondary"
            seed={28}
            shadowOffset={3}
            onClick={handleReplay}
            ariaLabel="đặt lại màn hiện tại"
            title="đặt lại màn hiện tại"
            className={`w-11 h-11 flex items-center justify-center ${
              settings.hardcoreMode && hcLostPlayer ? 'hardcore-restart-pulse' : ''
            }`}
          >
            <WobblyIcon factor={0.85}>
              <RotateCcw className="w-5 h-5" />
            </WobblyIcon>
          </SketchButton>

          <SketchButton
            variant="secondary"
            seed={42}
            shadowOffset={3}
            onClick={() => {
              soundFX.playModalToggle(true);
              setAchievementsOpen(true);
            }}
            ariaLabel="xem thành tựu"
            title="thành tựu"
            className="w-11 h-11 flex items-center justify-center"
          >
            <WobblyIcon factor={-0.5}>
              <Award className="w-5 h-5" />
            </WobblyIcon>
          </SketchButton>
        </div>

        <GameCanvas
          isActive={screen === 'GAME'}
          isPaused={settingsOpen || wordListOpen || achievementsOpen || dictBookOpen}
          startRequest={startRequest}
          savedProgress={activeProgress}
          outcome={outcome}
          onOutcomeChange={setOutcome}
          onSaveProgress={handleSaveProgress}
          onUnlockAchievement={handleUnlockAchievement}
          onResetRoomAchievements={handleResetRoomAchievements}
          onDiscoverWords={handleDiscoverWords}
          onRoomChange={setCurrentRoom}
          onTiBillionChange={setTiBillionActive}
          onMarkDictionaryWordShown={handleMarkDictionaryWordShown}
          onOpenAchievements={() => {
            soundFX.playModalToggle(true);
            setAchievementsOpen(true);
          }}
          saveTriggerRef={saveTriggerRef}
          replayTriggerRef={replayTriggerRef}
          slowerSpeed={settings.slowerSpeed}
          showDictionary={settings.showDictionary}
          largerView={mobileActive}
          joystickRef={joystickRef}
          joystickVisible={showJoystick}
          hardcoreMode={settings.hardcoreMode}
          hardcoreLostHintShown={settings.hardcoreLostHintShown}
          onHardcoreLostPlayer={setHcLostPlayer}
          onHardcoreFirstTimeLost={handleHardcoreFirstTimeLost}
          onHardcoreRoom1ToNormal={handleHardcoreRoom1ToNormal}
          hardcoreSplitActive={hcSplitActive}
          onHardcoreSplitActiveChange={setHcSplitActive}
          hardcoreShootRef={hardcoreShootRef}
          hardcoreCycleTileRef={hardcoreCycleTileRef}
        />

        {/* Hand-drawn bookmark tab sticking out from the right wall edge at bottom-right */}
        {screen === 'GAME' && (
          <motion.button
            type="button"
            onClick={() => {
              if (dictBookOpen) return;
              soundFX.playModalToggle(true);
              setDictBookOpen(true);
            }}
            tabIndex={dictBookOpen ? -1 : 0}
            aria-hidden={dictBookOpen}
            aria-label="mở quyển từ điển"
            title="mở từ điển"
            initial={false}
            whileHover={dictBookOpen ? undefined : { x: -6 }}
            whileTap={dictBookOpen ? undefined : { x: -2, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className={`absolute right-[-28px] bottom-[10px] sm:bottom-[14px] z-20 focus:outline-none group ${
              dictBookOpen ? 'pointer-events-none opacity-30' : 'cursor-pointer'
            }`}
          >
            <div className="relative flex items-center h-[36px] sm:h-[40px] pl-6 pr-8 sm:pl-7 sm:pr-10 text-[#fffef8]">
              <svg
                viewBox="0 0 160 40"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full overflow-visible drop-shadow-[-2px_3px_0_rgba(38,24,16,0.2)]"
              >
                <path
                  d="M 160 2 L 4 2 Q 2 2 4 5 L 17 20 L 4 35 Q 2 38 4 38 L 160 38 Z"
                  fill="#261810"
                  stroke="#261810"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                {/* Inner dashed stitch line */}
                <path
                  d="M 160 7 L 13 7 L 23 20 L 13 33 L 160 33"
                  fill="none"
                  stroke="rgba(255, 254, 248, 0.35)"
                  strokeWidth="1.2"
                  strokeDasharray="3.5 3.5"
                />
              </svg>
              <span className="relative z-10 flex items-center gap-1.5 text-[12px] sm:text-[13.5px] font-bold whitespace-nowrap tracking-wide">
                <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2.2} />
                <span className="translate-y-[0.5px]">từ điển</span>
              </span>
            </div>
          </motion.button>
        )}
      </motion.div>

      {/* Right-side Dictionary Book Screen sliding in from the right edge */}
      <motion.div
        ref={dictSlideWrapRef}
        initial={false}
        animate={{ x: dictBookOpen ? '0%' : '100%' }}
        transition={{ type: 'spring', stiffness: 280, damping: 32, mass: 0.9 }}
        aria-hidden={!dictBookOpen}
        className={`absolute inset-0 z-20 ${dictBookOpen ? 'pointer-events-auto' : 'pointer-events-none'}`}
      >
        <DictionaryBookScreen
          open={dictBookOpen && screen === 'GAME'}
          discoveredWords={activeProgress.discoveredWords ?? []}
          hardcoreMode={settings.hardcoreMode}
          onClose={() => setDictBookOpen(false)}
        />
      </motion.div>

      {/* Main Menu always stays solid underneath intro/loading fade-in overlays */}
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        className="pointer-events-none absolute opacity-0"
      >
        <defs>
          <filter
            id="app-menu-slide-blur"
            filterUnits="objectBoundingBox"
            x="-10%"
            y="-35%"
            width="120%"
            height="170%"
          >
            <feGaussianBlur ref={appMenuFeBlurRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
          <filter
            id="app-dict-slide-blur"
            filterUnits="objectBoundingBox"
            x="-30%"
            y="-10%"
            width="160%"
            height="120%"
          >
            <feGaussianBlur ref={appDictFeBlurRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
        </defs>
      </svg>
      <AnimatePresence initial={false}>
        {screen === 'MENU' && (
          <motion.div
            ref={menuSlideWrapRef}
            key="menu"
            initial={menuEnterInstant ? { y: 0, opacity: 1 } : { y: '-100%', opacity: 1 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 1, transition: { duration: fadeSec + 0.1 } }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="absolute inset-0 z-30 bg-[#fffef8]"
          >
            <MainMenu
              savedProgress={activeProgress}
              onPlay={handlePlay}
              onResetGame={handleResetProgress}
              hardcoreMode={settings.hardcoreMode}
              onExitHardcore={handleExitHardcore}
              isPaused={settingsOpen}
              hardcoreSettingUnlocked={hardcoreSettingUnlocked}
              onUnlockHardcoreSetting={() => {
                pendingHideForbiddenRef.current = false;
                setHardcoreSettingUnlocked(true);
              }}
              logoMetricsRef={logoMetricsRef}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Atmospheric black fade curtain & intro before Level 1 */}
      <AnimatePresence custom={screen}>
        {screen === 'INTRO' && (
          <motion.div
            key="intro"
            custom={screen}
            variants={{
              hidden: { opacity: 0 },
              visible: {
                opacity: 1,
                transition: { duration: fadeSec, ease: 'easeInOut' },
              },
              exit: (nextScreen: AppScreen) =>
                nextScreen === 'MENU'
                  ? { opacity: 0, transition: { duration: prefersReducedMotion ? 0.15 : 0.35, ease: 'easeInOut' } }
                  : { opacity: 1, transition: { duration: fadeSec + 0.1 } },
            }}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="fixed inset-0 z-40 bg-[#170e09]"
          >
            <IntroSequence
              onComplete={handleIntroComplete}
              onBackToMenu={handleOverlayBackToMenu}
              onOpenSettings={openSettings}
              paused={settingsOpen}
              slowerSpeed={settings.slowerSpeed}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Loading screen with Vietnamese syllable fact tip before game starts */}
      <AnimatePresence>
        {screen === 'LOADING' && (
          <LoadingScreen
            key="loading"
            onComplete={handleLoadingComplete}
            onBackToMenu={handleOverlayBackToMenu}
            slowerSpeed={settings.slowerSpeed}
          />
        )}
      </AnimatePresence>

      {/* Virtual joystick in mobile mode while actively playing (switches to aim/shoot in hardcore split mode) */}
      {showJoystick && (
        <VirtualJoystick
          onChange={handleJoystickChange}
          onRelease={settings.hardcoreMode && hcSplitActive ? handleHardcoreJoystickRelease : undefined}
          mode={settings.hardcoreMode && hcSplitActive ? 'aim' : 'move'}
          ariaLabel={
            settings.hardcoreMode && hcSplitActive
              ? 'ngắm hướng và thả để bắn chữ'
              : 'cần điều khiển di chuyển'
          }
          size={124}
        />
      )}

      {/* Mobile Hardcore temporary split button (and quick tile selector when aiming) */}
      {showJoystick && settings.hardcoreMode && (
        <div className="fixed bottom-[62px] right-4 z-30 flex flex-col items-end gap-2.5 select-none">
          {hcSplitActive && (
            <SketchButton
              variant="secondary"
              seed={912}
              shadowOffset={3}
              onClick={() => hardcoreCycleTileRef.current?.()}
              ariaLabel="đổi chữ bắn"
              className="h-10 px-3.5 text-[14px] font-bold whitespace-nowrap"
            >
              đổi chữ
            </SketchButton>
          )}
          <SketchButton
            variant={hcSplitActive ? 'primary' : 'secondary'}
            seed={918}
            shadowOffset={4}
            onClick={() => setHcSplitActive((v) => !v)}
            ariaLabel={hcSplitActive ? 'hủy tách tạm thời' : 'tách tạm thời'}
            className="h-12 px-4 text-[15px] font-bold whitespace-nowrap"
          >
            {hcSplitActive ? 'hủy tách' : 'tách tạm thời'}
          </SketchButton>
        </div>
      )}

      {/* Top-right numbers-only counter during Gameplay (hold 3s to view all words in room) */}
      {screen === 'GAME' && !dictBookOpen && (
        <div
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            e.stopPropagation();
            cancelCounterHold();
            holdPointerIdRef.current = e.pointerId;
            holdStartRef.current = performance.now();
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore pointer capture issues
            }
            const HOLD_MS = 3000;
            const tick = (now: number) => {
              if (holdStartRef.current === null) return;
              const elapsed = now - holdStartRef.current;
              const prog = Math.min(1, elapsed / HOLD_MS);
              setHoldProgress(prog);
              if (elapsed >= HOLD_MS) {
                cancelCounterHold();
                soundFX.playModalToggle(true);
                setWordListOpen(true);
                return;
              }
              holdRafRef.current = requestAnimationFrame(tick);
            };
            holdRafRef.current = requestAnimationFrame(tick);
          }}
          onPointerUp={(e) => {
            if (holdPointerIdRef.current === e.pointerId) {
              cancelCounterHold();
            }
          }}
          onPointerCancel={(e) => {
            if (holdPointerIdRef.current === e.pointerId) {
              cancelCounterHold();
            }
          }}
          onLostPointerCapture={() => {
            cancelCounterHold();
          }}
          className="fixed top-4 right-[70px] z-20 pointer-events-auto cursor-pointer touch-none select-none"
          aria-label="nhấn giữ 3 giây để xem danh sách từ trong màn"
        >
          <motion.div animate={counterControls}>
            <SketchFrame
              seed={96}
              fill="#fffef8"
              stroke="#261810"
              strokeWidth={2.2}
              shadowOffset={3}
              wobble={0.95}
              className="inline-block text-[14.5px] sm:text-base font-bold text-[#261810]"
            >
              <div className="relative h-11 px-3 sm:px-3.5 flex items-center justify-center">
                {holdProgress > 0 && (
                  <span
                    aria-hidden="true"
                    style={{ width: `${Math.round(holdProgress * 100)}%` }}
                    className="pointer-events-none absolute inset-y-0 left-0 bg-[#261810]/15"
                  />
                )}
                <span className="relative z-10 tabular-nums leading-none translate-y-[1px] inline-flex items-baseline whitespace-nowrap">
                  {tiBillionActive ? (
                    <>
                      <span className="font-num text-[#b91c1c]">1 000 000 000</span>
                      /<span className="font-num">{roomWordTotal}</span>
                      <span className="ml-1 text-[13px] sm:text-[14px] text-[#594030]">
                        (<span className="font-num">{wordCount}</span>/
                        <span className="font-num">{wordTotal}</span>)
                      </span>
                    </>
                  ) : (
                    <>
                      <motion.span
                        key={`${currentRoom}-${roomWordCount}`}
                        initial={prefersReducedMotion ? false : { scale: 1.32, y: -2 }}
                        animate={{ scale: 1, y: 0 }}
                        transition={{ type: 'spring', stiffness: 440, damping: 22 }}
                        className="font-num inline-block"
                      >
                        {roomWordCount}
                      </motion.span>
                      /<span className="font-num">{roomWordTotal}</span>
                      <span className="ml-1 text-[13px] sm:text-[14px] text-[#594030]">
                        (<span className="font-num">{wordCount}</span>/
                        <span className="font-num">{wordTotal}</span>)
                      </span>
                    </>
                  )}
                </span>
              </div>
            </SketchFrame>
          </motion.div>
        </div>
      )}

      {/* Top-right Settings button on Menu and during Gameplay */}
      {(screen === 'MENU' || screen === 'GAME') && (
        <div className="fixed top-4 right-4 z-50">
          <SketchButton
            variant="secondary"
            seed={91}
            shadowOffset={3}
            onClick={openSettings}
            ariaLabel="cài đặt"
            title="cài đặt"
            className="w-11 h-11 flex items-center justify-center"
          >
            <WobblyIcon>
              <Settings className="w-5 h-5" />
            </WobblyIcon>
          </SketchButton>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onChange={setSettings}
        onToggleMute={handleToggleMasterMute}
        onClose={closeSettings}
        onExitComplete={() => {
          if (pendingHideForbiddenRef.current) {
            pendingHideForbiddenRef.current = false;
            setHardcoreSettingUnlocked(false);
          }
        }}
        onTriggerHardcore={handleTriggerHardcore}
        hardcoreTransitioning={hcTransition.active}
        showForbiddenSetting={hardcoreSettingUnlocked}
      />

      <WordListModal
        open={wordListOpen && screen === 'GAME'}
        room={currentRoom}
        discoveredWords={activeProgress.discoveredWords ?? []}
        onClose={() => {
          soundFX.playModalToggle(false);
          setWordListOpen(false);
        }}
      />

      <AchievementsModal
        open={achievementsOpen && screen === 'GAME'}
        unlockedAch={activeProgress.achievements ?? []}
        onClose={() => setAchievementsOpen(false)}
      />

      {/* Stage-bound Hardcore activation glitch cutscene */}
      <HardcoreTransition
        active={hcTransition.active}
        origin={hcTransition.origin}
        onApplyTheme={handleApplyHardcoreTheme}
        onComplete={handleHardcoreTransitionComplete}
      />

      {/* Cinematic opening sequence: white pcynhx -> black trời cho -> trò chơi -> chơi chữ */}
      {showOpeningIntro && screen === 'MENU' && !settings.hardcoreMode && (
        <OpeningIntro
          logoMetricsRef={logoMetricsRef}
          onComplete={() => setShowOpeningIntro(false)}
        />
      )}
      </div>

      {!settings.hardcoreMode && settings.paperTheme === 'newsprint' && !showOpeningIntro && (
        <NewsprintGrainOverlay />
      )}

      {settings.hardcoreMode && (
        <>
          <div
            aria-hidden="true"
            className="analog-horror-overlay pointer-events-none fixed inset-0 z-[900] overflow-hidden"
          >
            <div className="analog-horror-tracking" />
          </div>
          <AnalogStaticOverlay stageRef={stageRef} />
        </>
      )}

      {/* Hand-drawn sketch cursor stays outside rotated stage to track real pointer coords */}
      <SketchCursor cursorLag={settings.cursorLag} />
    </div>
  );
}

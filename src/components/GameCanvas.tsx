import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, X } from 'lucide-react';
import {
  applyTileDrop,
  clampTileToRoom,
  computeWordGroups,
  createContinuousWorldTiles,
  createLevel2Tiles,
  createLevel3Tiles,
  createLevel4Tiles,
  createLevel5Tiles,
  DragZone,
  ensureRoom2Tiles,
  findSnapCandidate,
  getTileDragZone,
  getTileTopHeight,
  getTileTotalHeight,
  getZoneBounds,
  isMagnetCompatible,
  isToneChar,
  isVowelForTone,
  TONE_STACK_OFFSET_Y,
  WORLD_CONFIG,
} from '../engine/wordLogic';
import { SketchButton, SketchFrame, SketchScrollArea } from './SketchUI';
import {
  CRAYON_COLORS,
  createInitialLevel4State,
  drawLevel4CrayonLayer,
  drawLevel4FloorEffects,
  drawLevel4ForegroundEffects,
  drawLevel4ScreenOverlays,
  drawOtDirectedFireBreath,
  drawTileTemporaryFlames,
  getGroupBounds,
  getHiddenLevel4TileIds,
  isShatterHit,
  Level4RuntimeState,
  preloadLevel4Sprites,
  spawnShatterShards,
  stepLevel4State,
} from '../utils/level4Effects';
import {
  ALL_DISCOVERABLE_WORDS,
  DragState,
  filterAchievementsWithoutRoom,
  GameOutcome,
  LetterTile,
  MoveRipple,
  ROOM_WORDS,
  SavedProgress,
  StartMode,
  TUA_ACHIEVEMENT_ID,
  TUA_ACHIEVEMENT_OVERFLOW_TEXT,
  VUA_TIENG_VIET_ACHIEVEMENT_ID,
  WORD_DICTIONARY,
  WordDictionaryEntry,
} from '../types/game';
import {
  addWaterVolumeAt,
  beginSpeechBubbleFrame,
  createWaterPool,
  displaceWaterAt,
  drainWaterPool,
  draw25DTile,
  draw25DTileShadow,
  drawWaterDrainPipes,
  drawAcDevilHorns,
  drawAtAceOfSpades,
  drawCaSingingNotes,
  drawCaSacFriedFish,
  drawCatSandGrains,
  drawQuoShadowSwipe,
  drawTuaSacWaterDrops,
  drawTuaSacWaterPools,
  drawChoiceDialogueBubble,
  drawFatUSacGroup,
  drawFatUSacGroupShadow,
  drawFloorCandy,
  drawHintAskBubble,
  drawMoveRipples,
  drawOtFireEffect,
  drawOtFloorAndWallScorch,
  drawPagedDialogueBubble,
  drawQLetterCaption,
  drawQuatShoutBubbles,
  drawRewindOverlay,
  drawRoomRimsAndPassage,
  drawSnapPreview,
  drawSpeechBubble,
  drawSpotlightOverlay,
  drawStaticContinuousWorld,
  drawToSpiderwebs,
  drawTuPlayingCards,
  drawWordAuraAndGlow,
  drawWordOutline,
  FireParticle,
  getWaterDepthAt,
  getWaterPoolMaxDepth,
  HintChoiceRect,
  QuatShoutBubble,
  SandGrain,
  splashWaterAt,
  stepWaterPool,
  TuCardSpec,
  WaterPoolState,
} from '../utils/sketchDraw';
import { drawWithDirectionalBlur, isMotionBlurEnabled } from '../utils/motionBlur';
import { hydrateTiles } from '../utils/storage';
import { soundFX } from '../utils/sound';
import {
  getFontStyle,
  getTargetCanvasDpr,
  isHardcoreMode,
  isMobilePerformanceMode,
  subscribeHardcoreMode,
  subscribeMobilePerformanceMode,
} from '../utils/theme';
import { clientToElementLocal, getStageSize } from '../utils/viewport';
import {
  getVirtualCursorCoords,
  isMouseOrPenPointer,
  isVirtualCursorActive,
  resolvePointerClientCoords,
} from '../utils/virtualCursor';

const VIEW_W = 960;
const VIEW_H = 640;
const ROOM2_CAMERA_Y = 704;
const ROOM3_CAMERA_Y = 1408;
const ROOM4_CAMERA_Y = 2112;
const ROOM5_CAMERA_Y = 2816;

const TAC_DIALOGUE_LINES = [
  '*úm ba la xì bùa~ **chiệu hồi tác dả**~!*',
  'chào bạn.',
  'tác giả đây!',
  'nói thật là tôi đang có hơi lo...',
  'lúc nãy, bạn có thấy rối chỗ nào không? có cần xem hướng dẫn không?',
  'thế thoai~',
  'cảm ơn vì đã ghé chơi!',
  'chúc bạn chơi vui vẻ!',
];
const TAC_GUIDE_CHOICE_STEP = 4;
const TAC_AFTER_CHOICE_STEP = 5;

const TAC_HARDCORE_DIALOGUE_LINES = [
  'chào, tác giả đây!',
  'chế độ khó thực sự rất khó...',
  'NÊN CHƠI VUI VẺ NHÉ!',
];

const AC_DIALOGUE_LINES = [
  '**muahahaha!!**',
  'giúp ta lấy chữ **"t"** rồi đặt ở phía trước đi~!',
  'ta thưởng **kẹo** cho~!',
];

const ROOM1_GATE_DIALOGUE_LINES = [
  'khoan đã... có phải hơi nhanh rồi không?',
  'chúng ta không phải nên tìm hiểu thêm sao?',
  'hay là quay lại tìm thêm các tổ hợp từ khác đi?',
];

interface SwipeableDictToastProps {
  item: { entry: WordDictionaryEntry; id: number };
  onExpand: (item: { entry: WordDictionaryEntry; id: number }) => void;
  onDismiss: (id: number) => void;
}

const SwipeableDictToast: React.FC<SwipeableDictToastProps> = ({
  item,
  onExpand,
  onDismiss,
}) => {
  const draggedRef = useRef(false);

  return (
    <motion.div
      layout
      drag="x"
      dragConstraints={{ left: 0, right: 260 }}
      dragElastic={{ left: 0.08, right: 0.9 }}
      dragSnapToOrigin
      initial={{ opacity: 0, scale: 0.78, x: 56, y: 14, rotate: 4 }}
      animate={{ opacity: 1, scale: 1, x: 0, y: 0, rotate: 0 }}
      exit={{
        opacity: 0,
        x: 240,
        y: -6,
        rotate: 7,
        scale: 0.88,
        transition: { duration: 0.28, ease: [0.4, 0, 0.9, 0.3] },
      }}
      whileHover={{ scale: 1.03, y: -2, rotate: -0.8 }}
      whileTap={{ scale: 0.97 }}
      transition={{
        layout: { type: 'spring', stiffness: 420, damping: 30 },
        type: 'spring',
        stiffness: 420,
        damping: 24,
        mass: 0.8,
      }}
      onDragStart={() => {
        draggedRef.current = true;
      }}
      onDragEnd={(_, info) => {
        if (info.offset.x > 64 || info.velocity.x > 360) {
          onDismiss(item.id);
        }
        window.setTimeout(() => {
          draggedRef.current = false;
        }, 60);
      }}
      onClick={() => {
        if (draggedRef.current) return;
        onExpand(item);
      }}
      role="button"
      tabIndex={0}
      aria-label={`mở rộng giải nghĩa từ ${item.entry.title}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onExpand(item);
        }
      }}
      className="pointer-events-auto cursor-grab active:cursor-grabbing touch-pan-y w-[min(170px,calc(100vw-16px))] sm:w-[200px] h-[66px] sm:h-[76px] shrink-0"
    >
      <SketchFrame
        seed={818 + (item.id % 7)}
        fill="#fffef8"
        stroke="#261810"
        strokeWidth={2.0}
        shadowOffset={3}
        wobble={0.85}
        className="w-full h-full px-2 py-1.5 sm:px-2.5 sm:py-2 text-[#261810] flex flex-col overflow-visible"
      >
        <div className="flex items-center justify-between gap-1.5 shrink-0">
          <div className="text-[11.5px] sm:text-[13px] font-bold leading-tight text-[#261810] truncate">
            {item.entry.title}
          </div>
          <motion.span
            initial={{ rotate: -14, scale: 0.72 }}
            animate={{ rotate: [0, -10, 7, -4, 0], scale: 1 }}
            transition={{ duration: 0.52, ease: 'easeOut', delay: 0.06 }}
            className="inline-flex shrink-0"
          >
            <BookOpen className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#594030]" strokeWidth={2.2} />
          </motion.span>
        </div>
        <div className="mt-0.5 space-y-0.5 text-[9.5px] sm:text-[11px] leading-tight text-[#312016] overflow-hidden line-clamp-1">
          {item.entry.meanings.map((m, idx) => (
            <div key={idx}>{m}</div>
          ))}
        </div>
        {item.entry.note && (
          <div className="mt-auto pt-0.5 text-[9px] sm:text-[10px] leading-tight text-[#594030] truncate">
            {item.entry.note}
          </div>
        )}
      </SketchFrame>
    </motion.div>
  );
};

function getInitialCameraForRoomAndTiles(
  room: 1 | 2 | 3 | 4,
  tiles: LetterTile[]
): number {
  const cfg = WORLD_CONFIG;
  const groups = computeWordGroups(tiles, cfg, null);
  const pg = groups.find((g) => g.isFirstPerson);
  const minRoomCamY =
    room === 4
      ? ROOM4_CAMERA_Y
      : room === 3
        ? ROOM3_CAMERA_Y
        : room === 2
          ? ROOM2_CAMERA_Y
          : 0;
  if (pg && pg.tiles.length >= 2) {
    const base = pg.tiles.filter((t) => t.char !== '´');
    const trackTile = base[0] ?? pg.tiles[0];
    const ty = trackTile.y;
    const enter1Start = cfg.room1Bottom - 70;
    const enter1End = cfg.room2Top;
    const enter2Start = cfg.room2Bottom - 70;
    const enter2End = cfg.room3Top;
    const enter3Start = cfg.room3Bottom - 70;
    const enter3End = cfg.room4Top;
    const enter4Start = cfg.room4Bottom - 70;
    const enter4End = cfg.room5Top;
    let camY = 0;
    if (ty <= enter1Start) camY = 0;
    else if (ty < enter1End) {
      camY = ((ty - enter1Start) / (enter1End - enter1Start)) * ROOM2_CAMERA_Y;
    } else if (ty <= enter2Start) camY = ROOM2_CAMERA_Y;
    else if (ty < enter2End) {
      camY =
        ROOM2_CAMERA_Y +
        ((ty - enter2Start) / (enter2End - enter2Start)) * (ROOM3_CAMERA_Y - ROOM2_CAMERA_Y);
    } else if (ty <= enter3Start) camY = ROOM3_CAMERA_Y;
    else if (ty < enter3End) {
      camY =
        ROOM3_CAMERA_Y +
        ((ty - enter3Start) / (enter3End - enter3Start)) * (ROOM4_CAMERA_Y - ROOM3_CAMERA_Y);
    } else if (ty <= enter4Start) {
      camY = ROOM4_CAMERA_Y;
    } else if (ty < enter4End) {
      camY =
        ROOM4_CAMERA_Y +
        ((ty - enter4Start) / (enter4End - enter4Start)) * (ROOM5_CAMERA_Y - ROOM4_CAMERA_Y);
    } else {
      camY = ROOM5_CAMERA_Y;
    }
    return Math.max(minRoomCamY, camY);
  }
  return minRoomCamY;
}

const QUAT_SHOUT_LINES = [
  'CON GÁI CON ĐỨA BUỘC TÓC CHO GỌN VÀO',
  'LỚN CHỪNG NÀY RỒI MÀ CÒN PHẢI ĐỂ TAO LÀM HỘ',
  'KHÔNG CHỊU HỌC THÌ SAU NÀY CHỈ CÓ BỐC CỨT',
  'NHÌN CON NHÀ NGƯỜI TA KÌA, NHÌN LẠI CON NHÀ MÌNH...',
  'LÌ XÌ NHÀ BÀ LAN ĐÂU, ĐƯA GIỮ HỘ XEM NÀO',
  'SUỐT NGÀY TRẦM CẢM VỚI CHẢ SÌ-TRÉT, NGÀY XƯA TAO KHỔ HƠN CHÚNG MÀY NHIỀU',
  'HỌC CHO MÀY CHỨ HỌC CHO TAO À',
  'TẠI CÁI ĐIỆN THOẠI ĐẤY! SAU NÀY CÁI ĐIỆN THOẠI NÓ NUÔI MÀY!',
];

const CARD_RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const CARD_SUITS: ('♠' | '♥' | '♦' | '♣')[] = ['♠', '♥', '♦', '♣'];

function generateRandomTuCards(count = 18): TuCardSpec[] {
  const cards: TuCardSpec[] = [];
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const dist = 62 + Math.random() * 145;
    cards.push({
      rank: CARD_RANKS[Math.floor(Math.random() * CARD_RANKS.length)],
      suit: CARD_SUITS[Math.floor(Math.random() * CARD_SUITS.length)],
      dx: Math.cos(ang) * dist,
      dy: Math.sin(ang) * dist * 0.78,
      angle: (Math.random() - 0.5) * 1.4,
      seed: 1000 + i * 37,
    });
  }
  return cards;
}

function shuffledQuatQueue(): string[] {
  const arr = [...QUAT_SHOUT_LINES];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface HistoryFrame {
  time: number;
  currentRoom: 1 | 2 | 3 | 4;
  cameraY: number;
  lockedDoor1: boolean;
  lockedDoor2: boolean;
  lockedDoor3: boolean;
  hasCreatedRoom1Qua: boolean;
  hasCreatedRoom3Qua: boolean;
  hasCreatedToSac: boolean;
  hasCompletedTac: boolean;
  hasSeenAc: boolean;
  tiles: { id: string; char: string; x: number; y: number; seed: number }[];
}

interface RewindState {
  elapsed: number;
  slowMoDur: number;
  rewindDur: number;
  fromTime: number;
  toTime: number;
  frames: HistoryFrame[];
}

function makeHistoryFrame(
  tiles: LetterTile[],
  currentRoom: 1 | 2 | 3 | 4,
  cameraY: number,
  time: number,
  lockedDoor1: boolean,
  lockedDoor2: boolean,
  lockedDoor3: boolean,
  hasCreatedRoom1Qua: boolean,
  hasCreatedRoom3Qua: boolean,
  hasCreatedToSac: boolean,
  hasCompletedTac: boolean,
  hasSeenAc: boolean
): HistoryFrame {
  return {
    time,
    currentRoom,
    cameraY,
    lockedDoor1,
    lockedDoor2,
    lockedDoor3,
    hasCreatedRoom1Qua,
    hasCreatedRoom3Qua,
    hasCreatedToSac,
    hasCompletedTac,
    hasSeenAc,
    tiles: tiles.map((t) => ({ id: t.id, char: t.char, x: t.x, y: t.y, seed: t.seed })),
  };
}

const SAND_ZONE_LIST: DragZone[] = [
  'room1',
  'hallway',
  'room2',
  'hallway2',
  'room3',
  'hallway3',
  'room4',
  'hallway4',
  'room5',
];

const SAND_ZONE_INDEX: Record<DragZone, number> = {
  room1: 0,
  hallway: 1,
  room2: 2,
  hallway2: 3,
  room3: 4,
  hallway3: 5,
  room4: 6,
  hallway4: 7,
  room5: 8,
};

function getParticleRoomBounds(
  zone: DragZone,
  cfg: typeof WORLD_CONFIG
): { minX: number; maxX: number; minY: number; floorY: number } {
  if (zone === 'hallway') {
    return {
      minX: cfg.passageLeft + 2,
      maxX: cfg.passageRight - 2,
      minY: cfg.room1Bottom - 16,
      floorY: cfg.room2Top - 2,
    };
  }
  if (zone === 'hallway2') {
    return {
      minX: cfg.passageLeft + 2,
      maxX: cfg.passageRight - 2,
      minY: cfg.room2Bottom - 16,
      floorY: cfg.room3Top - 2,
    };
  }
  if (zone === 'hallway3') {
    return {
      minX: cfg.passageLeft + 2,
      maxX: cfg.passageRight - 2,
      minY: cfg.room3Bottom - 16,
      floorY: cfg.room4Top - 2,
    };
  }
  if (zone === 'hallway4') {
    return {
      minX: cfg.passageLeft + 2,
      maxX: cfg.passageRight - 2,
      minY: cfg.room4Bottom - 16,
      floorY: cfg.room5Top - 2,
    };
  }
  const top =
    zone === 'room1'
      ? cfg.room1Top
      : zone === 'room2'
        ? cfg.room2Top
        : zone === 'room3'
          ? cfg.room3Top
          : zone === 'room4'
            ? cfg.room4Top
            : cfg.room5Top;
  const bottom =
    zone === 'room1'
      ? cfg.room1Bottom
      : zone === 'room2'
        ? cfg.room2Bottom
        : zone === 'room3'
          ? cfg.room3Bottom
          : zone === 'room4'
            ? cfg.room4Bottom
            : cfg.room5Bottom;
  return {
    minX: cfg.roomLeft + 2,
    maxX: cfg.roomRight - 2,
    minY: top + 4,
    floorY: bottom - 2,
  };
}

function createAllWaterPools(cfg: typeof WORLD_CONFIG): Record<DragZone, WaterPoolState> {
  const pools = {} as Record<DragZone, WaterPoolState>;
  for (const z of SAND_ZONE_LIST) {
    const pb = getParticleRoomBounds(z, cfg);
    const maxDepth = Math.min(140, (pb.floorY - pb.minY) * 0.36);
    pools[z] = createWaterPool(pb.minX, pb.maxX, pb.floorY, maxDepth);
  }
  return pools;
}

const MAX_CAT_GRAINS = 2200;
const MAX_AIRBORNE_WATER_DROPS = 320;
const WATER_DROP_VOLUME = 5.4;

function hasAnyPoolWater(pools: Record<DragZone, WaterPoolState>): boolean {
  for (let i = 0; i < SAND_ZONE_LIST.length; i++) {
    if (getWaterPoolMaxDepth(pools[SAND_ZONE_LIST[i]]) >= 0.25) return true;
  }
  return false;
}

function getGroupWaterInfo(
  groupTiles: LetterTile[],
  pools: Record<DragZone, WaterPoolState>,
  cfg: typeof WORLD_CONFIG,
  minDepth = 6
): {
  zone: DragZone;
  pool: WaterPoolState;
  avgWaterH: number;
  surfaceY: number;
  groupBottomY: number;
  centerX: number;
  centerY: number;
  seed: number;
} | null {
  if (groupTiles.length === 0) return null;
  const baseTiles = groupTiles.filter((t) => !isToneChar(t.char));
  const refTiles = baseTiles.length > 0 ? baseTiles : groupTiles;

  let minX = Infinity;
  let maxX = -Infinity;
  let maxBotY = -Infinity;
  let minTopY = Infinity;
  let refTile = refTiles[0];
  let seedSum = 0;
  for (let i = 0; i < refTiles.length; i++) {
    const t = refTiles[i];
    if (t.x < minX) minX = t.x;
    if (t.x + cfg.tileSize > maxX) maxX = t.x + cfg.tileSize;
    const bot = t.y + getTileTotalHeight(t.char, cfg);
    if (bot > maxBotY) {
      maxBotY = bot;
      refTile = t;
    }
    if (t.y < minTopY) minTopY = t.y;
    seedSum += t.seed;
  }

  const zone = getTileDragZone(refTile.y, cfg, refTile.char);
  const pool = pools[zone];
  if (!pool) return null;

  const spanW = maxX - minX;
  const d0 = getWaterDepthAt(pool, minX + spanW * 0.18);
  const d1 = getWaterDepthAt(pool, minX + spanW * 0.5);
  const d2 = getWaterDepthAt(pool, minX + spanW * 0.82);
  const avgWaterH = (d0 + d1 + d2) / 3;
  if (avgWaterH < minDepth) return null;

  return {
    zone,
    pool,
    avgWaterH,
    surfaceY: pool.floorY - avgWaterH,
    groupBottomY: maxBotY,
    centerX: (minX + maxX) * 0.5,
    centerY: (minTopY + maxBotY) * 0.5,
    seed: seedSum,
  };
}

function safeSetPointerCapture(el: HTMLCanvasElement, pointerId: number) {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    // Ignore expired/unsupported pointer capture in embedded frames
  }
}

function safeReleasePointerCapture(el: HTMLCanvasElement, pointerId: number) {
  try {
    if (el.hasPointerCapture(pointerId)) {
      el.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore already-released pointer capture
  }
}

interface GameCanvasProps {
  isActive: boolean;
  isPaused?: boolean;
  startRequest: { nonce: number; mode: StartMode };
  savedProgress: SavedProgress;
  outcome: GameOutcome;
  onOutcomeChange: (outcome: GameOutcome) => void;
  onSaveProgress: (snapshot: {
    currentRoom: 1 | 2 | 3 | 4;
    tiles: LetterTile[];
    hasSteeredTa: boolean;
    hasCompletedTac?: boolean;
    hasSeenAc?: boolean;
  }) => void;
  onUnlockAchievement: (title: string, room: 1 | 2 | 3 | 4) => void;
  onResetRoomAchievements: (room: 1 | 2 | 3 | 4) => void;
  onDiscoverWords: (words: string[]) => void;
  onRoomChange?: (room: 1 | 2 | 3 | 4) => void;
  onTiBillionChange?: (active: boolean) => void;
  onMarkDictionaryWordShown?: (word: string) => void;
  onOpenAchievements?: () => void;
  saveTriggerRef: React.MutableRefObject<(() => void) | null>;
  replayTriggerRef: React.MutableRefObject<(() => 1 | 2 | 3 | 4) | null>;
  slowerSpeed?: boolean;
  showDictionary?: boolean;
  largerView?: boolean;
  joystickRef?: React.MutableRefObject<{ x: number; y: number }>;
  joystickVisible?: boolean;
  hardcoreMode?: boolean;
  hardcoreLostHintShown?: boolean;
  onHardcoreLostPlayer?: (lost: boolean) => void;
  onHardcoreFirstTimeLost?: () => void;
  onHardcoreRoom1ToNormal?: () => void;
  hardcoreSplitActive?: boolean;
  onHardcoreSplitActiveChange?: (active: boolean) => void;
  hardcoreShootRef?: React.MutableRefObject<((vec: { x: number; y: number }) => void) | null>;
  hardcoreCycleTileRef?: React.MutableRefObject<(() => void) | null>;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  isActive,
  isPaused = false,
  startRequest,
  savedProgress,
  outcome,
  onSaveProgress,
  onUnlockAchievement,
  onResetRoomAchievements,
  onDiscoverWords,
  onRoomChange,
  onTiBillionChange,
  onMarkDictionaryWordShown,
  onOpenAchievements,
  saveTriggerRef,
  replayTriggerRef,
  slowerSpeed = false,
  showDictionary = true,
  largerView = false,
  joystickRef,
  joystickVisible = false,
  hardcoreMode = false,
  hardcoreLostHintShown = false,
  onHardcoreLostPlayer,
  onHardcoreFirstTimeLost,
  onHardcoreRoom1ToNormal,
  hardcoreSplitActive = false,
  onHardcoreSplitActiveChange,
  hardcoreShootRef,
  hardcoreCycleTileRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const camBlurAlignRef = useRef<HTMLDivElement | null>(null);
  const camBlurUnalignRef = useRef<HTMLDivElement | null>(null);
  const camFeBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const camBlurStateRef = useRef({ vx: 0, vy: 0, blur: 0, active: false });
  const tileVelRef = useRef<Map<string, { vx: number; vy: number; blur: number }>>(new Map());
  const level4Ref = useRef<Level4RuntimeState>(createInitialLevel4State());
  const wordGroupsCacheRef = useRef<{ sig: string; groups: ReturnType<typeof computeWordGroups> } | null>(null);
  const itHiddenIdsCacheRef = useRef<{ src: Level4RuntimeState['itFallTileMeta'] | null; set: Set<string> }>({
    src: null,
    set: new Set<string>(),
  });
  const emptyStringSetRef = useRef<Set<string>>(new Set<string>());
  const resizeCheckTickRef = useRef(0);
  const cursorWorldRef = useRef<{ x: number; y: number }>({ x: 480, y: 2440 });
  const onTiBillionChangeRef = useRef(onTiBillionChange);
  onTiBillionChangeRef.current = onTiBillionChange;
  const prefersReducedMotion = Boolean(useReducedMotion());
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;
  const [banner, setBanner] = useState<{ text: string; key: number } | null>(null);
  const [achievementBanner, setAchievementBanner] = useState<{ text: string; key: number } | null>(null);
  const [dictToasts, setDictToasts] = useState<{ entry: WordDictionaryEntry; id: number }[]>([]);
  const [expandedDict, setExpandedDict] = useState<{ entry: WordDictionaryEntry; id: number } | null>(null);
  const [guideSignOpen, setGuideSignOpen] = useState(false);
  const guideBackdropPointerIdRef = useRef<number | null>(null);
  const pendingRoom1GuideRef = useRef(false);
  const prevGuideSignOpenRef = useRef(false);
  const bannerTimerRef = useRef<number | null>(null);
  const achTimerRef = useRef<number | null>(null);
  const achDraggedRef = useRef(false);
  const dictTimersRef = useRef<Map<number, number>>(new Map());
  const nextDictIdRef = useRef(1);
  const onSaveProgressRef = useRef(onSaveProgress);
  onSaveProgressRef.current = onSaveProgress;
  const onUnlockAchievementRef = useRef(onUnlockAchievement);
  onUnlockAchievementRef.current = onUnlockAchievement;
  const onResetRoomAchievementsRef = useRef(onResetRoomAchievements);
  onResetRoomAchievementsRef.current = onResetRoomAchievements;
  const onDiscoverWordsRef = useRef(onDiscoverWords);
  onDiscoverWordsRef.current = onDiscoverWords;
  const onRoomChangeRef = useRef(onRoomChange);
  onRoomChangeRef.current = onRoomChange;
  const onMarkDictionaryWordShownRef = useRef(onMarkDictionaryWordShown);
  onMarkDictionaryWordShownRef.current = onMarkDictionaryWordShown;
  const onOpenAchievementsRef = useRef(onOpenAchievements);
  onOpenAchievementsRef.current = onOpenAchievements;
  const savedProgressRef = useRef(savedProgress);
  savedProgressRef.current = savedProgress;
  const isActiveRef = useRef(isActive);
  isActiveRef.current = isActive;
  const prevIsActiveRef = useRef(false);
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;
  const slowerSpeedRef = useRef(slowerSpeed);
  slowerSpeedRef.current = slowerSpeed;
  const showDictionaryRef = useRef(showDictionary);
  showDictionaryRef.current = showDictionary;
  const largerViewRef = useRef(largerView);
  largerViewRef.current = largerView;
  const hardcoreModeRef = useRef(hardcoreMode);
  hardcoreModeRef.current = hardcoreMode;
  const hardcoreLostHintShownRef = useRef(hardcoreLostHintShown);
  hardcoreLostHintShownRef.current = hardcoreLostHintShown;
  const onHardcoreLostPlayerRef = useRef(onHardcoreLostPlayer);
  onHardcoreLostPlayerRef.current = onHardcoreLostPlayer;
  const onHardcoreFirstTimeLostRef = useRef(onHardcoreFirstTimeLost);
  onHardcoreFirstTimeLostRef.current = onHardcoreFirstTimeLost;
  const onHardcoreRoom1ToNormalRef = useRef(onHardcoreRoom1ToNormal);
  onHardcoreRoom1ToNormalRef.current = onHardcoreRoom1ToNormal;
  const onHardcoreSplitActiveChangeRef = useRef(onHardcoreSplitActiveChange);
  onHardcoreSplitActiveChangeRef.current = onHardcoreSplitActiveChange;
  const [currentRoomState, setCurrentRoomState] = useState<1 | 2 | 3 | 4>(1);
  const [hcRoom1WarnDismissed, setHcRoom1WarnDismissed] = useState(false);
  const [hcLostBanner, setHcLostBanner] = useState(false);
  const [hcPeelDir, setHcPeelDir] = useState<'up' | 'down'>('up');
  const hcPeelDirRef = useRef<'up' | 'down'>('up');
  hcPeelDirRef.current = hcPeelDir;
  const resizeRef = useRef<(() => void) | null>(null);
  const finishPointerRef = useRef<((pointerId: number) => void) | null>(null);
  const syncVirtualCursorRef = useRef<(() => void) | null>(null);
  const pressedPointerIdsRef = useRef<Set<number>>(new Set());

  const clearCamMotionBlur = useCallback(() => {
    const cs = camBlurStateRef.current;
    cs.vx = 0;
    cs.vy = 0;
    cs.blur = 0;
    if (cs.active) {
      cs.active = false;
      const alignEl = camBlurAlignRef.current;
      const unalignEl = camBlurUnalignRef.current;
      const feBlur = camFeBlurRef.current;
      if (alignEl) {
        alignEl.style.filter = '';
        alignEl.style.transform = '';
      }
      if (unalignEl) {
        unalignEl.style.transform = '';
      }
      if (feBlur) {
        feBlur.setAttribute('stdDeviation', '0 0');
      }
    }
  }, []);

  useEffect(() => {
    if (isPaused || !isActive) {
      clearCamMotionBlur();
    }
    if (isPaused) {
      const s = stateRef.current;
      s.activePointerId = null;
      s.drag = null;
      s.floorSteering = false;
      s.sandDragging = false;
      s.lastSandPointer = null;
      s.velX = 0;
      s.velY = 0;
      pressedPointerIdsRef.current.clear();
    }
  }, [isPaused, isActive, clearCamMotionBlur]);

  useEffect(() => {
    resizeRef.current?.();
  }, [largerView]);

  const showBanner = useCallback((text: string) => {
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
    }
    setBanner({ text, key: Date.now() });
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner(null);
      bannerTimerRef.current = null;
    }, 2200);
  }, []);

  const clearAllDictToasts = useCallback(() => {
    dictTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    dictTimersRef.current.clear();
    setDictToasts([]);
    setExpandedDict(null);
  }, []);

  const showDictionaryToast = useCallback((word: string, force = false) => {
    if (!showDictionaryRef.current) return;
    const entry = WORD_DICTIONARY[word];
    if (!entry) return;

    const currentShown = savedProgressRef.current.shownDictionaryWords ?? [];
    if (!force && currentShown.includes(word)) return;

    if (!currentShown.includes(word)) {
      const nextShown = [...currentShown, word];
      savedProgressRef.current = {
        ...savedProgressRef.current,
        shownDictionaryWords: nextShown,
      };
      onMarkDictionaryWordShownRef.current?.(word);
    }

    const id = nextDictIdRef.current++;
    setDictToasts((prev) => {
      // Deduplicate same word if already visible by moving fresh copy to bottom, cap stack at 4
      const filtered = prev.filter((item) => item.entry.word !== entry.word);
      const next = [...filtered, { entry, id }];
      if (next.length > 4) {
        const dropped = next.shift();
        if (dropped) {
          const oldTimer = dictTimersRef.current.get(dropped.id);
          if (oldTimer !== undefined) {
            window.clearTimeout(oldTimer);
            dictTimersRef.current.delete(dropped.id);
          }
        }
      }
      return next;
    });
    const duration = entry.note ? 6800 : 5200;
    const timer = window.setTimeout(() => {
      dictTimersRef.current.delete(id);
      setDictToasts((prev) => prev.filter((item) => item.id !== id));
    }, duration);
    dictTimersRef.current.set(id, timer);
  }, []);

  const dismissDictToast = useCallback((id: number) => {
    const timer = dictTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      dictTimersRef.current.delete(id);
    }
    setDictToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const dismissAchievementBanner = useCallback(() => {
    if (achTimerRef.current) {
      window.clearTimeout(achTimerRef.current);
      achTimerRef.current = null;
    }
    setAchievementBanner(null);
  }, []);

  const expandDictToast = useCallback((item: { entry: WordDictionaryEntry; id: number }) => {
    const timer = dictTimersRef.current.get(item.id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      dictTimersRef.current.delete(item.id);
    }
    soundFX.playModalToggle(true);
    setDictToasts((prev) => prev.filter((t) => t.id !== item.id));
    setExpandedDict(item);
  }, []);

  const closeExpandedDict = useCallback(() => {
    setExpandedDict(null);
  }, []);

  useEffect(() => {
    if (!showDictionary) {
      clearAllDictToasts();
    }
  }, [showDictionary, clearAllDictToasts]);

  const triggerAchievement = useCallback(
    (title: string, roomOverride?: 1 | 2 | 3 | 4) => {
      const achRoom = roomOverride ?? stateRef.current.currentRoom;
      const already = savedProgressRef.current.achievements?.includes(title);
      onUnlockAchievementRef.current(title, achRoom);
      if (!already) {
        const nextAchievements = [...(savedProgressRef.current.achievements ?? []), title];
        savedProgressRef.current = {
          ...savedProgressRef.current,
          achievements: nextAchievements,
          achievementRooms: {
            ...(savedProgressRef.current.achievementRooms ?? {}),
            [title]: achRoom,
          },
        };
        soundFX.playAchievement();
        if (achTimerRef.current) {
          window.clearTimeout(achTimerRef.current);
        }
        setAchievementBanner({ text: title, key: Date.now() + Math.random() });
        achTimerRef.current = window.setTimeout(() => {
          setAchievementBanner(null);
          achTimerRef.current = null;
        }, 3400);

        if (title !== VUA_TIENG_VIET_ACHIEVEMENT_ID) {
          const discoveredSet = new Set(savedProgressRef.current.discoveredWords ?? []);
          const allWordsDone = ALL_DISCOVERABLE_WORDS.every((w) => discoveredSet.has(w));
          if (allWordsDone && !nextAchievements.includes(VUA_TIENG_VIET_ACHIEVEMENT_ID)) {
            window.setTimeout(() => {
              triggerAchievement(VUA_TIENG_VIET_ACHIEVEMENT_ID, 4);
            }, 900);
          }
        }
      }
    },
    []
  );

  // Also re-check "vua tiếng việt" whenever the player enters the game or progress updates
  // (unlocks as soon as all discoverable words are found).
  useEffect(() => {
    if (!isActive) return;
    const achList = savedProgress.achievements ?? [];
    if (achList.includes(VUA_TIENG_VIET_ACHIEVEMENT_ID)) return;
    const discoveredSet = new Set(savedProgress.discoveredWords ?? []);
    const allWordsDone = ALL_DISCOVERABLE_WORDS.every((w) => discoveredSet.has(w));
    if (allWordsDone) {
      triggerAchievement(VUA_TIENG_VIET_ACHIEVEMENT_ID, 4);
    }
  }, [isActive, savedProgress.discoveredWords, savedProgress.achievements, triggerAchievement]);

  const stateRef = useRef<{
    tiles: LetterTile[];
    drag: DragState | null;
    dragZone: DragZone;
    activePointerId: number | null;
    activePointerType: string;
    pointerInsideCanvas: boolean;
    hoveredTileId: string | null;
    floorSteering: boolean;
    steerClientX: number;
    steerClientY: number;
    ripples: MoveRipple[];
    velX: number;
    velY: number;
    passageAnim: number;
    passage2Anim: number;
    passage3Anim: number;
    quaAnim: number;
    tauAnim: number;
    auAnim: number;
    tuAnim: number;
    auRedTimer: number;
    auRedTileIds: Set<string>;
    aSacAnim: number;
    aSacPanic: {
      aId: string;
      toneId: string;
      vx: number;
      vy: number;
      timer: number;
      shoutCooldown: number;
    } | null;
    oSacAnim: number;
    oSacTiltTimer: number;
    oSacTiltAnim: number;
    oSacTileIds: Set<string>;
    oSacTiltPivot: { x: number; y: number } | null;
    taSacAnim: number;
    otAnim: number;
    otRedAnim: number;
    otRedTileIds: Set<string>;
    otFireTiles: LetterTile[];
    otFireParticles: FireParticle[];
    otFireSpawnAccum: number;
    atCardAnim: number;
    atCardTimer: number;
    atCardTiles: LetterTile[];
    quaSacTimer: number;
    quaSacScale: number;
    quaSacTileIds: Set<string>;
    quaSacPivot: { x: number; y: number } | null;
    uSacFatAnim: number;
    uSacTileIds: Set<string>;
    uSacPair: { uId: string; toneId: string } | null;
    uaAnim: number;
    uaYellowAnim: number;
    uaYellowTileIds: Set<string>;
    utScaleTimer: number;
    utScale: number;
    utScaleTileIds: Set<string>;
    utScalePivot: { x: number; y: number } | null;
    toWebAnim: number;
    toWebOrigin: { x: number; y: number };
    toWebBounds: { minX: number; maxX: number; minY: number; maxY: number };
    tuCardsAnim: number;
    tuCardsOrigin: { x: number; y: number };
    tuCardsBounds: { minX: number; maxX: number; minY: number; maxY: number };
    tuCardsList: TuCardSpec[];
    quatBubbles: QuatShoutBubble[];
    quatSpawnTimer: number;
    quatNextId: number;
    quatQueue: string[];
    quatAnchor: { x: number; y: number };
    room3StuckTimer: number;
    q3HintPhase: 'idle' | 'asking' | 'showing' | 'declined';
    q3PromptAnim: number;
    q3HintAnim: number;
    q3YesRect: HintChoiceRect | null;
    q3NoRect: HintChoiceRect | null;
    hoveredQ3Choice: 'yes' | 'no' | null;
    taHintAnim: number;
    hasSteeredTa: boolean;
    hadRoom1Qua: boolean;
    hadRoom3Qua: boolean;
    lastTauGroupId: string | null;
    lastAuGroupId: string | null;
    lastTuGroupId: string | null;
    lastTuaGroupId: string | null;
    lastASacGroupId: string | null;
    lastOSacGroupId: string | null;
    lastAtGroupId: string | null;
    lastOtGroupId: string | null;
    lastQuaSacGroupId: string | null;
    lastQuatGroupId: string | null;
    lastTaSacGroupId: string | null;
    lastToGroupId: string | null;
    lastTuSacGroupId: string | null;
    lastUSacGroupId: string | null;
    lastUaGroupId: string | null;
    lastUtGroupId: string | null;
    lastTacGroupId: string | null;
    lastAcGroupId: string | null;
    lastCaGroupId: string | null;
    lastCaSacGroupId: string | null;
    lastCatGroupId: string | null;
    lastQuoGroupId: string | null;
    lastTuaSacGroupId: string | null;
    lastDictGroupIds: Set<string>;
    hasCompletedTac: boolean;
    hasSeenAc: boolean;
    tacCutscene: {
      step: number;
      dimAnim: number;
      spotX: number;
      spotY: number;
      spotRadius: number;
      tileIds: string[];
      tId: string;
      aId: string;
      cId: string;
      toneId: string;
      prevRect: HintChoiceRect | null;
      nextRect: HintChoiceRect | null;
      yesRect: HintChoiceRect | null;
      noRect: HintChoiceRect | null;
      hoveredArrow: 'prev' | 'next' | 'yes' | 'no' | null;
      pendingGuideResume: boolean;
      spawnCandyAfter: boolean;
    } | null;
    room1GateCutscene: {
      step: number;
      dimAnim: number;
      spotX: number;
      spotY: number;
      spotRadius: number;
      tileIds: string[];
      prevRect: HintChoiceRect | null;
      nextRect: HintChoiceRect | null;
      hoveredArrow: 'prev' | 'next' | null;
    } | null;
    fadingSpotlights: {
      spotX: number;
      spotY: number;
      spotRadius: number;
      dimAnim: number;
    }[];
    hasShownRoom1GateCutscene: boolean;
    room1ExitAnim: number;
    hadRoom1ExitOpen: boolean;
    tacEjectImmuneIds: Set<string>;
    tacEjectImmuneTimer: number;
    acAnim: number;
    acTiles: LetterTile[];
    acStep: number;
    acFinishedDialogue: boolean;
    acPrevRect: HintChoiceRect | null;
    acNextRect: HintChoiceRect | null;
    hoveredAcArrow: 'prev' | 'next' | null;
    floorCandy: { x: number; y: number; popAnim: number; hovered: boolean } | null;
    caAnim: number;
    caTimer: number;
    caTiles: LetterTile[];
    caSacAnim: number;
    caSacTimer: number;
    caSacTiles: LetterTile[];
    caSacFishHovered: boolean;
    catEmitter: {
      x: number;
      y: number;
      floorY: number;
      zone: DragZone;
      timer: number;
      accum: number;
    } | null;
    catGrains: SandGrain[];
    catWriteIdx: number;
    sandActive: boolean;
    sandSorted: boolean;
    lastSandSoundAt: number;
    lastSandPointer: { x: number; y: number } | null;
    sandDragging: boolean;
    tuaSacEmitter: {
      x: number;
      y: number;
      floorY: number;
      zone: DragZone;
      timer: number;
      accum: number;
    } | null;
    tuaSacDrops: SandGrain[];
    waterPools: Record<DragZone, WaterPoolState>;
    waterFloatingIds: Set<string>;
    waterSubmergedIds: Set<string>;
    waterHoldTimers: Map<string, number>;
    waterFloatAngles: Map<string, number>;
    waterFloatAngVels: Map<string, number>;
    waterBuoyVels: Map<string, number>;
    waterActive: boolean;
    lastWaterSoundAt: number;
    quoSwipe: {
      elapsed: number;
      duration: number;
    } | null;
    elapsedGameTime: number;
    historyTimer: number;
    history: HistoryFrame[];
    rewind: RewindState | null;
    cameraX: number;
    cameraY: number;
    currentRoom: 1 | 2 | 3 | 4;
    introFade: number;
    viewTransform: { scale: number; offsetX: number; offsetY: number };
    dpr: number;
    dragVelX: number;
    dragVelY: number;
    lastDragX: number;
    lastDragY: number;
    lastDragTime: number;
    wasAnyTileMoving: boolean;
    lastHitSoundAt: number;
    lastWallSoundAt: number;
    lastHoverSoundAt: number;
    playerWallBlockedX: boolean;
    playerWallBlockedY: boolean;
    dragWallClamped: boolean;
    hadQ3Hint: boolean;
    hadAnyQua: boolean;
    hadDoor1Open: boolean;
    hadDoor2Open: boolean;
    hadDoor3Open: boolean;
    lockedDoor1: boolean;
    lockedDoor2: boolean;
    lockedDoor3: boolean;
    hasCreatedRoom1Qua: boolean;
    hasCreatedRoom3Qua: boolean;
    hasCreatedToSac: boolean;
    firstPersonNoticeTimer: number;
    firstPersonNoticeAnim: number;
    firstPersonNoticeWord: string | null;
    prevNonTaFirstPersonText: string | null;
    room1NoPlayerTimer: number;
    room1NoPlayerHintAnim: number;
    hadRoom1NoPlayerHint: boolean;
    room1GateReturnTimer: number;
    room1GateQHintAnim: number;
    room1GateQHintMode: 'none' | 'missing' | 'ready';
    room1GateQHintText: string;
    room1GateQMissingKey: string;
    hasShownTaSplitHint: boolean;
    taSplitHintTimer: number;
    taSplitHintAnim: number;
    dragStartedFromTa: boolean;
    fireCrackleTimer: number;
    stepDistAccum: number;
    hcSplitMode: boolean;
    hcSelectedTileId: string | null;
    hcAimDragging: boolean;
    hcAimDirX: number;
    hcAimDirY: number;
    hcShootImmune: { tileId: string; timer: number } | null;
    hcLostPlayerNotified: boolean;
    hcLostTimer: number;
    hcLostHintTriggeredThisRun: boolean;
    hcAutoSnapCooldown: number;
    hcMagnetTarget: {
      tileId: string;
      anchorId: string;
      offsetX: number;
      offsetY: number;
      isTone: boolean;
      chargeTimer: number;
    } | null;
  }>({
    tiles: createContinuousWorldTiles(),
    drag: null,
    dragZone: 'room1',
    activePointerId: null,
    activePointerType: 'mouse',
    pointerInsideCanvas: false,
    hoveredTileId: null,
    floorSteering: false,
    steerClientX: 0,
    steerClientY: 0,
    ripples: [],
    velX: 0,
    velY: 0,
    passageAnim: 0,
    passage2Anim: 0,
    passage3Anim: 0,
    quaAnim: 1,
    tauAnim: 0,
    auAnim: 0,
    tuAnim: 0,
    auRedTimer: 0,
    auRedTileIds: new Set(),
    aSacAnim: 0,
    aSacPanic: null,
    oSacAnim: 0,
    oSacTiltTimer: 0,
    oSacTiltAnim: 0,
    oSacTileIds: new Set(),
    oSacTiltPivot: null,
    taSacAnim: 0,
    otAnim: 0,
    otRedAnim: 0,
    otRedTileIds: new Set(),
    otFireTiles: [],
    otFireParticles: [],
    otFireSpawnAccum: 0,
    atCardAnim: 0,
    atCardTimer: 0,
    atCardTiles: [],
    quaSacTimer: 0,
    quaSacScale: 1,
    quaSacTileIds: new Set(),
    quaSacPivot: null,
    uSacFatAnim: 0,
    uSacTileIds: new Set(),
    uSacPair: null,
    uaAnim: 0,
    uaYellowAnim: 0,
    uaYellowTileIds: new Set(),
    utScaleTimer: 0,
    utScale: 1,
    utScaleTileIds: new Set(),
    utScalePivot: null,
    toWebAnim: 0,
    toWebOrigin: { x: 450, y: 1700 },
    toWebBounds: getZoneBounds('room3', WORLD_CONFIG),
    tuCardsAnim: 0,
    tuCardsOrigin: { x: 450, y: 1700 },
    tuCardsBounds: getZoneBounds('room3', WORLD_CONFIG),
    tuCardsList: [],
    quatBubbles: [],
    quatSpawnTimer: 0,
    quatNextId: 1,
    quatQueue: shuffledQuatQueue(),
    quatAnchor: { x: 450, y: 1660 },
    room3StuckTimer: 0,
    q3HintPhase: 'idle',
    q3PromptAnim: 0,
    q3HintAnim: 0,
    q3YesRect: null,
    q3NoRect: null,
    hoveredQ3Choice: null,
    taHintAnim: 1,
    hasSteeredTa: false,
    hadRoom1Qua: false,
    hadRoom3Qua: false,
    lastTauGroupId: null,
    lastAuGroupId: null,
    lastTuGroupId: null,
    lastTuaGroupId: null,
    lastASacGroupId: null,
    lastOSacGroupId: null,
    lastAtGroupId: null,
    lastOtGroupId: null,
    lastQuaSacGroupId: null,
    lastQuatGroupId: null,
    lastTaSacGroupId: null,
    lastToGroupId: null,
    lastTuSacGroupId: null,
    lastUSacGroupId: null,
    lastUaGroupId: null,
    lastUtGroupId: null,
    lastTacGroupId: null,
    lastAcGroupId: null,
    lastCaGroupId: null,
    lastCaSacGroupId: null,
    lastCatGroupId: null,
    lastQuoGroupId: null,
    lastTuaSacGroupId: null,
    lastDictGroupIds: new Set(),
    hasCompletedTac: false,
    hasSeenAc: false,
    tacCutscene: null,
    room1GateCutscene: null,
    fadingSpotlights: [],
    hasShownRoom1GateCutscene: false,
    room1ExitAnim: 1,
    hadRoom1ExitOpen: true,
    tacEjectImmuneIds: new Set(),
    tacEjectImmuneTimer: 0,
    acAnim: 0,
    acTiles: [],
    acStep: 0,
    acFinishedDialogue: false,
    acPrevRect: null,
    acNextRect: null,
    hoveredAcArrow: null,
    floorCandy: null,
    caAnim: 0,
    caTimer: 0,
    caTiles: [],
    caSacAnim: 0,
    caSacTimer: 0,
    caSacTiles: [],
    caSacFishHovered: false,
    catEmitter: null,
    catGrains: [],
    catWriteIdx: 0,
    sandActive: false,
    sandSorted: true,
    lastSandSoundAt: 0,
    lastSandPointer: null,
    sandDragging: false,
    tuaSacEmitter: null,
    tuaSacDrops: [],
    waterPools: createAllWaterPools(WORLD_CONFIG),
    waterFloatingIds: new Set(),
    waterSubmergedIds: new Set(),
    waterHoldTimers: new Map(),
    waterFloatAngles: new Map(),
    waterFloatAngVels: new Map(),
    waterBuoyVels: new Map(),
    waterActive: false,
    lastWaterSoundAt: 0,
    quoSwipe: null,
    elapsedGameTime: 0,
    historyTimer: 0,
    history: [],
    rewind: null,
    cameraX: 0,
    cameraY: 0,
    currentRoom: 1,
    introFade: 1,
    viewTransform: { scale: 1, offsetX: 0, offsetY: 0 },
    dpr: 1,
    dragVelX: 0,
    dragVelY: 0,
    lastDragX: 0,
    lastDragY: 0,
    lastDragTime: 0,
    wasAnyTileMoving: false,
    lastHitSoundAt: 0,
    lastWallSoundAt: 0,
    lastHoverSoundAt: 0,
    playerWallBlockedX: false,
    playerWallBlockedY: false,
    dragWallClamped: false,
    hadQ3Hint: false,
    hadAnyQua: false,
    hadDoor1Open: false,
    hadDoor2Open: false,
    hadDoor3Open: false,
    lockedDoor1: false,
    lockedDoor2: false,
    lockedDoor3: false,
    hasCreatedRoom1Qua: false,
    hasCreatedRoom3Qua: false,
    hasCreatedToSac: false,
    firstPersonNoticeTimer: 0,
    firstPersonNoticeAnim: 0,
    firstPersonNoticeWord: null,
    prevNonTaFirstPersonText: null,
    room1NoPlayerTimer: 0,
    room1NoPlayerHintAnim: 0,
    hadRoom1NoPlayerHint: false,
    room1GateReturnTimer: 0,
    room1GateQHintAnim: 0,
    room1GateQHintMode: 'none',
    room1GateQHintText: '',
    room1GateQMissingKey: '',
    hasShownTaSplitHint: false,
    taSplitHintTimer: 0,
    taSplitHintAnim: 0,
    dragStartedFromTa: false,
    fireCrackleTimer: 0,
    stepDistAccum: 0,
    hcSplitMode: false,
    hcSelectedTileId: null,
    hcAimDragging: false,
    hcAimDirX: 0,
    hcAimDirY: 0,
    hcShootImmune: null,
    hcLostPlayerNotified: false,
    hcLostTimer: 0,
    hcLostHintTriggeredThisRun: false,
    hcAutoSnapCooldown: 0,
    hcMagnetTarget: null,
  });

  const isAcSpotlightLocked = useCallback((): boolean => {
    const s = stateRef.current;
    if (s.hasCompletedTac || s.acTiles.length === 0) return false;
    if (s.acFinishedDialogue || s.acStep >= AC_DIALOGUE_LINES.length - 1) return false;
    const z = getTileDragZone(s.acTiles[0].y, WORLD_CONFIG, s.acTiles[0].char);
    if (s.currentRoom === 1) return z === 'room1' || (!s.lockedDoor1 && z === 'hallway');
    if (s.currentRoom === 2) return z === 'room2' || z === 'hallway' || (!s.lockedDoor2 && z === 'hallway2');
    if (s.currentRoom === 3) return z === 'room3' || z === 'hallway2' || (!s.lockedDoor3 && z === 'hallway3');
    return z === 'room4' || z === 'hallway3' || z === 'hallway4' || z === 'room5';
  }, []);

  const setHcSplitMode = useCallback((next: boolean) => {
    const s = stateRef.current;
    if (next && isAcSpotlightLocked()) return;
    if (s.hcSplitMode === next) return;
    s.hcSplitMode = next;
    s.hcAimDragging = false;
    s.hcAimDirX = 0;
    s.hcAimDirY = 0;
    if (!next) {
      s.hcSelectedTileId = null;
    } else {
      const groups = computeWordGroups(s.tiles, WORLD_CONFIG, null);
      const pg = groups.find((g) => g.isFirstPerson);
      if (pg && pg.tiles.length >= 2) {
        const base = pg.tiles.filter((t) => !isToneChar(t.char));
        s.hcSelectedTileId = (base[0] ?? pg.tiles[0]).id;
      } else {
        s.hcSplitMode = false;
        s.hcSelectedTileId = null;
      }
    }
    onHardcoreSplitActiveChangeRef.current?.(s.hcSplitMode);
  }, [isAcSpotlightLocked]);

  const fireHcSelectedTile = useCallback((dirX: number, dirY: number) => {
    const s = stateRef.current;
    if (!hardcoreModeRef.current || !s.hcSplitMode || isAcSpotlightLocked()) return;
    const mag = Math.hypot(dirX, dirY);
    if (mag < 0.12) {
      s.hcAimDragging = false;
      s.hcAimDirX = 0;
      s.hcAimDirY = 0;
      return;
    }
    const groups = computeWordGroups(s.tiles, WORLD_CONFIG, null);
    const pg = groups.find((g) => g.isFirstPerson);
    if (!pg || pg.tiles.length < 2) {
      setHcSplitMode(false);
      return;
    }
    const target =
      pg.tiles.find((t) => t.id === s.hcSelectedTileId) ?? pg.tiles[0];
    const nx = dirX / mag;
    const ny = dirY / mag;
    // Gentle soft "biu!" launch so blocks don't scatter uncontrollably
    const HC_PEW_SPEED = 245;
    target.x += nx * 16;
    target.y += ny * 16;
    target.flyVx = nx * HC_PEW_SPEED;
    target.flyVy = ny * HC_PEW_SPEED;
    target.z = Math.max(target.z, 9);
    target.targetZ = 0;
    target.scale = 1.15;
    s.hcShootImmune = { tileId: target.id, timer: 0.45 };
    s.velX = -nx * 36;
    s.velY = -ny * 36;
    s.floorSteering = false;
    s.activePointerId = null;
    soundFX.playSoftPew();
    setHcSplitMode(false);
    onSaveProgressRef.current({
      currentRoom: s.currentRoom,
      tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
      hasSteeredTa: s.hasSteeredTa,
      hasCompletedTac: s.hasCompletedTac,
      hasSeenAc: s.hasSeenAc,
    });
  }, [setHcSplitMode, isAcSpotlightLocked]);

  useEffect(() => {
    if (hardcoreShootRef) {
      hardcoreShootRef.current = (vec) => {
        fireHcSelectedTile(vec.x, vec.y);
      };
    }
    if (hardcoreCycleTileRef) {
      hardcoreCycleTileRef.current = () => {
        const s = stateRef.current;
        if (!s.hcSplitMode || isAcSpotlightLocked()) return;
        const groups = computeWordGroups(s.tiles, WORLD_CONFIG, null);
        const pg = groups.find((g) => g.isFirstPerson);
        if (!pg || pg.tiles.length < 2) return;
        const curIdx = pg.tiles.findIndex((t) => t.id === s.hcSelectedTileId);
        const nextTile = pg.tiles[(curIdx + 1) % pg.tiles.length];
        s.hcSelectedTileId = nextTile.id;
        soundFX.playPickup();
      };
    }
    return () => {
      if (hardcoreShootRef) hardcoreShootRef.current = null;
      if (hardcoreCycleTileRef) hardcoreCycleTileRef.current = null;
    };
  }, [hardcoreShootRef, hardcoreCycleTileRef, fireHcSelectedTile, isAcSpotlightLocked]);

  useEffect(() => {
    if (hardcoreSplitActive !== stateRef.current.hcSplitMode) {
      setHcSplitMode(hardcoreSplitActive);
    }
  }, [hardcoreSplitActive, setHcSplitMode]);

  useEffect(() => {
    if (!hardcoreMode) {
      setHcSplitMode(false);
      setHcLostBanner(false);
      onHardcoreLostPlayerRef.current?.(false);
    }
  }, [hardcoreMode, setHcSplitMode]);

  const resetEasterEggEffects = useCallback((
    s: typeof stateRef.current,
    groups: ReturnType<typeof computeWordGroups>,
    room: 1 | 2 | 3 | 4 = 1,
    completedTac = false,
    seenAc = false,
    preserveSandAndWater = false
  ) => {
    const r1Qua = groups.some((g) => g.isQua && getTileDragZone(g.tiles[0].y, WORLD_CONFIG) === 'room1');
    const r3Qua = groups.some((g) => g.isQua && getTileDragZone(g.tiles[0].y, WORLD_CONFIG) === 'room3');

    s.lockedDoor1 = room >= 2;
    s.lockedDoor2 = room >= 3;
    s.lockedDoor3 = room >= 4;
    s.hasCompletedTac = completedTac || room >= 3;
    s.hasSeenAc = seenAc;

    s.passageAnim = !s.lockedDoor1 && r1Qua ? 1 : 0;
    s.passage2Anim = !s.lockedDoor2 && s.hasCompletedTac ? 1 : 0;
    s.passage3Anim = !s.lockedDoor3 && r3Qua ? 1 : 0;
    s.quaAnim = r1Qua || r3Qua ? 1 : 0;
    s.tauAnim = 0;
    s.auAnim = groups.some((g) => g.isAu) ? 1 : 0;
    s.tuAnim = groups.some((g) => g.isTu) ? 1 : 0;
    s.auRedTimer = 0;
    s.auRedTileIds = new Set();

    s.aSacAnim = groups.some((g) => g.isASac) ? 1 : 0;
    s.aSacPanic = null;
    s.oSacAnim = groups.some((g) => g.isOSac) ? 1 : 0;
    s.oSacTiltTimer = 0;
    s.oSacTiltAnim = 0;
    s.oSacTileIds = new Set();
    s.oSacTiltPivot = null;
    s.taSacAnim = groups.some((g) => g.isTaSac) ? 1 : 0;
    s.otAnim = groups.some((g) => g.isOt) ? 1 : 0;
    s.otRedAnim = groups.some((g) => g.isOt) ? 1 : 0;
    const otGroup = groups.find((g) => g.isOt);
    s.otRedTileIds = new Set(otGroup ? otGroup.tiles.map((t) => t.id) : []);
    s.otFireTiles = otGroup ? [...otGroup.tiles] : [];
    s.otFireParticles = [];
    s.otFireSpawnAccum = 0;
    s.stepDistAccum = 0;

    const atGroup = groups.find((g) => g.isAt);
    s.atCardAnim = atGroup ? 1 : 0;
    s.atCardTimer = atGroup ? 3.0 : 0;
    s.atCardTiles = atGroup ? [...atGroup.tiles] : [];

    s.quaSacTimer = 0;
    s.quaSacScale = 1;
    s.quaSacTileIds = new Set();
    s.quaSacPivot = null;

    const uSacGroup = groups.find((g) => g.isUSac);
    s.uSacFatAnim = uSacGroup ? 1 : 0;
    s.uSacTileIds = new Set(uSacGroup ? uSacGroup.tiles.map((t) => t.id) : []);
    const uInit = uSacGroup?.tiles.find((t) => t.char === 'u');
    const toneInit = uSacGroup?.tiles.find((t) => isToneChar(t.char));
    s.uSacPair = uInit && toneInit ? { uId: uInit.id, toneId: toneInit.id } : null;

    const uaGroup = groups.find((g) => g.isUa);
    s.uaAnim = uaGroup ? 1 : 0;
    s.uaYellowAnim = uaGroup ? 1 : 0;
    s.uaYellowTileIds = new Set(uaGroup ? uaGroup.tiles.map((t) => t.id) : []);

    s.utScaleTimer = 0;
    s.utScale = 1;
    s.utScaleTileIds = new Set();
    s.utScalePivot = null;

    s.toWebAnim = 0;
    s.tuCardsAnim = 0;
    s.tuCardsList = [];
    s.quatBubbles = [];
    s.quatSpawnTimer = 0;
    s.quatQueue = shuffledQuatQueue();
    s.room3StuckTimer = 0;
    s.q3HintPhase = 'idle';
    s.q3PromptAnim = 0;
    s.q3HintAnim = 0;
    s.q3YesRect = null;
    s.q3NoRect = null;
    s.hoveredQ3Choice = null;
    s.hadQ3Hint = false;

    s.tacCutscene = null;
    s.room1GateCutscene = null;
    s.fadingSpotlights = [];
    s.hasShownRoom1GateCutscene = false;
    s.room1ExitAnim = 1;
    s.hadRoom1ExitOpen = true;
    s.tacEjectImmuneIds = new Set();
    s.tacEjectImmuneTimer = 0;
    const acGroup = groups.find((g) => g.isAc);
    s.acAnim = acGroup ? 1 : 0;
    s.acTiles = acGroup ? [...acGroup.tiles] : [];
    s.acStep = 0;
    s.acFinishedDialogue = false;
    s.acPrevRect = null;
    s.acNextRect = null;
    s.hoveredAcArrow = null;
    s.floorCandy = null;

    const caGroup = groups.find((g) => g.isCa);
    s.caAnim = caGroup ? 1 : 0;
    s.caTimer = caGroup ? 3.0 : 0;
    s.caTiles = caGroup ? [...caGroup.tiles] : [];

    const caSacGroup = groups.find((g) => g.isCaSac);
    s.caSacAnim = caSacGroup ? 1 : 0;
    s.caSacTimer = caSacGroup ? 3.0 : 0;
    s.caSacTiles = caSacGroup ? [...caSacGroup.tiles] : [];
    s.caSacFishHovered = false;

    s.catEmitter = null;
    s.lastSandPointer = null;
    s.sandDragging = false;
    s.tuaSacEmitter = null;
    if (!preserveSandAndWater) {
      s.catGrains = [];
      s.catWriteIdx = 0;
      s.sandActive = false;
      s.sandSorted = true;
      s.tuaSacDrops = [];
      for (const z of SAND_ZONE_LIST) {
        const p = s.waterPools[z];
        p.heights.fill(0);
        p.velocities.fill(0);
        p.blockedEdge.fill(0);
        p.drainBlocked = false;
        p.active = false;
      }
      s.waterActive = false;
    }
    s.waterFloatingIds.clear();
    s.waterSubmergedIds.clear();
    s.waterHoldTimers.clear();
    s.waterFloatAngles.clear();
    s.waterFloatAngVels.clear();
    s.waterBuoyVels.clear();
    s.quoSwipe = null;

    s.hadRoom1Qua = r1Qua;
    s.hadRoom3Qua = r3Qua;
    s.hadAnyQua = groups.some((g) => g.isQua);
    s.hadDoor1Open = !s.lockedDoor1 && r1Qua;
    s.hadDoor2Open = !s.lockedDoor2 && s.hasCompletedTac;
    s.hadDoor3Open = !s.lockedDoor3 && r3Qua;
    s.hasCreatedRoom1Qua = r1Qua;
    s.hasCreatedRoom3Qua = r3Qua;
    s.hasCreatedToSac = groups.some((g) => g.isToSac);
    const preNonTa = groups.find((g) => g.isFirstPerson && !g.isTa);
    s.prevNonTaFirstPersonText = preNonTa ? preNonTa.text : null;
    s.firstPersonNoticeWord = null;
    s.firstPersonNoticeTimer = 0;
    s.firstPersonNoticeAnim = 0;
    s.room1NoPlayerTimer = 0;
    s.room1NoPlayerHintAnim = 0;
    s.hadRoom1NoPlayerHint = false;
    s.room1GateReturnTimer = 0;
    s.room1GateQHintAnim = 0;
    s.room1GateQHintMode = 'none';
    s.room1GateQHintText = '';
    s.room1GateQMissingKey = '';
    s.hasShownTaSplitHint = false;
    s.taSplitHintTimer = 0;
    s.taSplitHintAnim = 0;
    s.dragStartedFromTa = false;
    s.fireCrackleTimer = 0;
    s.lastTauGroupId = groups.find((g) => g.isTau)?.id ?? null;
    s.lastAuGroupId = groups.find((g) => g.isAu)?.id ?? null;
    s.lastTuGroupId = groups.find((g) => g.isTu)?.id ?? null;
    s.lastTuaGroupId = groups.find((g) => g.isTua)?.id ?? null;
    s.lastASacGroupId = groups.find((g) => g.isASac)?.id ?? null;
    s.lastOSacGroupId = groups.find((g) => g.isOSac)?.id ?? null;
    s.lastAtGroupId = atGroup?.id ?? null;
    s.lastOtGroupId = otGroup?.id ?? null;
    s.lastQuaSacGroupId = groups.find((g) => g.isQuaSac)?.id ?? null;
    s.lastQuatGroupId = groups.find((g) => g.isQuat)?.id ?? null;
    s.lastTaSacGroupId = groups.find((g) => g.isTaSac)?.id ?? null;
    s.lastToGroupId = groups.find((g) => g.isTo)?.id ?? null;
    s.lastTuSacGroupId = groups.find((g) => g.isTuSac)?.id ?? null;
    s.lastUSacGroupId = uSacGroup?.id ?? null;
    s.lastUaGroupId = uaGroup?.id ?? null;
    s.lastUtGroupId = groups.find((g) => g.isUt)?.id ?? null;
    s.lastTacGroupId = groups.find((g) => g.isTac)?.id ?? null;
    s.lastAcGroupId = acGroup?.id ?? null;
    s.lastCaGroupId = caGroup?.id ?? null;
    s.lastCaSacGroupId = caSacGroup?.id ?? null;
    s.lastCatGroupId = groups.find((g) => g.isCat)?.id ?? null;
    s.lastQuoGroupId = groups.find((g) => g.isQuo)?.id ?? null;
    s.lastTuaSacGroupId = groups.find((g) => g.isTuaSac)?.id ?? null;
    s.lastDictGroupIds = new Set(
      groups.filter((g) => g.isWord && WORD_DICTIONARY[g.text]).map((g) => g.id)
    );
  }, []);

  useEffect(() => {
    saveTriggerRef.current = () => {
      const s = stateRef.current;
      onSaveProgressRef.current({
        currentRoom: s.currentRoom,
        tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
        hasSteeredTa: s.hasSteeredTa,
        hasCompletedTac: s.hasCompletedTac,
        hasSeenAc: s.hasSeenAc,
      });
    };
    return () => {
      saveTriggerRef.current = null;
    };
  }, [saveTriggerRef]);

  useEffect(() => {
    replayTriggerRef.current = () => {
      const s = stateRef.current;
      const room = s.currentRoom;
      const resetTiles =
        room === 4
          ? createLevel4Tiles()
          : room === 3
            ? createLevel3Tiles()
            : room === 2
              ? createLevel2Tiles()
              : createContinuousWorldTiles();
      const groups = computeWordGroups(resetTiles, WORLD_CONFIG, null);

      s.tiles = resetTiles;
      s.drag = null;
      s.activePointerId = null;
      s.dragZone =
        room === 4
          ? 'room4'
          : room === 3
            ? 'room3'
            : room === 2
              ? 'room2'
              : 'room1';
      s.hoveredTileId = null;
      s.floorSteering = false;
      s.steerClientX = 0;
      s.steerClientY = 0;
      s.ripples = [];
      s.velX = 0;
      s.velY = 0;
      if (room === 1) {
        s.hasSteeredTa = false;
        s.taHintAnim = 1;
      } else {
        s.taHintAnim = 0;
      }
      resetEasterEggEffects(s, groups, room, room >= 3, false, true);
      if (room === 4) {
        level4Ref.current = createInitialLevel4State();
        soundFX.setImSilence(false);
        soundFX.stopLoveMomentMusic();
        soundFX.stopFireBreathSound();
        onTiBillionChangeRef.current?.(false);
      }

      s.elapsedGameTime = 0;
      s.historyTimer = 0;
      const camY = getInitialCameraForRoomAndTiles(room, resetTiles);
      s.cameraX = 0;
      s.cameraY = camY;
      tileVelRef.current.clear();
      clearCamMotionBlur();
      setCurrentRoomState(room);
      if (room === 1) setHcRoom1WarnDismissed(false);
      onRoomChangeRef.current?.(room);
      s.history = [
        makeHistoryFrame(
          resetTiles,
          room,
          camY,
          0,
          s.lockedDoor1,
          s.lockedDoor2,
          s.lockedDoor3,
          s.hasCreatedRoom1Qua,
          s.hasCreatedRoom3Qua,
          s.hasCreatedToSac,
          s.hasCompletedTac,
          s.hasSeenAc
        ),
      ];
      s.rewind = null;
      s.introFade = room === 1 ? 0 : 0.65;
      s.dragVelX = 0;
      s.dragVelY = 0;
      s.lastDragX = 0;
      s.lastDragY = 0;
      s.lastDragTime = 0;
      s.wasAnyTileMoving = false;
      s.lastHitSoundAt = 0;

      if (achTimerRef.current) {
        window.clearTimeout(achTimerRef.current);
        achTimerRef.current = null;
      }
      setAchievementBanner(null);
      clearAllDictToasts();
      const filtered = filterAchievementsWithoutRoom(
        savedProgressRef.current.achievements,
        savedProgressRef.current.achievementRooms,
        room
      );
      savedProgressRef.current = {
        ...savedProgressRef.current,
        achievements: filtered.achievements,
        achievementRooms: filtered.achievementRooms,
      };
      onResetRoomAchievementsRef.current(room);

      if (room !== 1) {
        soundFX.playReplayReset();
        showBanner(`màn ${room}`);
      }
      onSaveProgressRef.current({
        currentRoom: room,
        tiles: resetTiles.map((t) => ({ ...t, trail: [] })),
        hasSteeredTa: s.hasSteeredTa,
        hasCompletedTac: s.hasCompletedTac,
        hasSeenAc: s.hasSeenAc,
      });
      return room;
    };
    return () => {
      replayTriggerRef.current = null;
    };
  }, [replayTriggerRef, showBanner, resetEasterEggEffects, showDictionaryToast, clearAllDictToasts]);

  useEffect(() => {
    const s = stateRef.current;
    if (startRequest.mode === 'restart') {
      savedProgressRef.current = {
        ...savedProgressRef.current,
        unlockedLevel: 1,
        hasSteeredTa: false,
        achievements: [],
        achievementRooms: {},
        discoveredWords: [],
      };
    }
    const saved = savedProgressRef.current;
    let initialTiles: LetterTile[];
    let initialRoom: 1 | 2 | 3 | 4 = 1;

    if (startRequest.mode === 'continue' && saved.savedState) {
      initialTiles = ensureRoom2Tiles(hydrateTiles(saved.savedState));
      initialRoom = saved.savedState.currentRoom;
    } else if (startRequest.mode === 'level5') {
      initialTiles = createLevel5Tiles();
      initialRoom = 4;
    } else if (startRequest.mode === 'level4') {
      initialTiles = createLevel4Tiles();
      initialRoom = 4;
    } else if (startRequest.mode === 'level3') {
      initialTiles = createLevel3Tiles();
      initialRoom = 3;
    } else if (startRequest.mode === 'level2') {
      initialTiles = createLevel2Tiles();
      initialRoom = 2;
    } else {
      initialTiles = createContinuousWorldTiles();
      initialRoom = 1;
    }

    const groups = computeWordGroups(initialTiles, WORLD_CONFIG, null);

    const alreadySteered =
      startRequest.mode !== 'restart' &&
      (startRequest.mode === 'level2' ||
        startRequest.mode === 'level3' ||
        startRequest.mode === 'level4' ||
        startRequest.mode === 'level5' ||
        Boolean(saved.hasSteeredTa));

    s.tiles = initialTiles;
    s.drag = null;
    s.activePointerId = null;
    s.dragZone =
      startRequest.mode === 'level5'
        ? 'room5'
        : initialRoom === 4
          ? 'room4'
          : initialRoom === 3
            ? 'room3'
            : initialRoom === 2
              ? 'room2'
              : 'room1';
    s.hoveredTileId = null;
    s.floorSteering = false;
    s.steerClientX = 0;
    s.steerClientY = 0;
    s.ripples = [];
    s.velX = 0;
    s.velY = 0;
    s.hcSplitMode = false;
    s.hcSelectedTileId = null;
    s.hcAimDragging = false;
    s.hcAimDirX = 0;
    s.hcAimDirY = 0;
    s.hcShootImmune = null;
    s.hcLostPlayerNotified = false;
    s.hcLostTimer = 0;
    s.hcLostHintTriggeredThisRun = false;
    s.hcMagnetTarget = null;
    setHcLostBanner(false);
    onHardcoreSplitActiveChangeRef.current?.(false);
    onHardcoreLostPlayerRef.current?.(false);
    s.hasSteeredTa = alreadySteered;
    s.taHintAnim = alreadySteered ? 0 : 1;
    s.currentRoom = initialRoom;
    const initCompletedTac =
      startRequest.mode === 'continue'
        ? Boolean(saved.savedState?.hasCompletedTac)
        : initialRoom >= 3;
    const initSeenAc =
      startRequest.mode === 'continue' ? Boolean(saved.savedState?.hasSeenAc) : false;
    resetEasterEggEffects(s, groups, initialRoom, initCompletedTac, initSeenAc);
    if (startRequest.mode === 'level5') {
      level4Ref.current = {
        ...createInitialLevel4State(),
        inRoom5: true,
        reachedLevel5: true,
        lockedDoor4: true,
      };
      showBanner('màn 5');
    } else {
      level4Ref.current = createInitialLevel4State();
    }

    s.elapsedGameTime = 0;
    s.historyTimer = 0;
    const initCamY = getInitialCameraForRoomAndTiles(initialRoom, initialTiles);
    s.cameraX = 0;
    s.cameraY = initCamY;
    tileVelRef.current.clear();
    clearCamMotionBlur();
    setCurrentRoomState(initialRoom);
    setHcRoom1WarnDismissed(false);
    onRoomChangeRef.current?.(initialRoom);
    s.history = [
      makeHistoryFrame(
        initialTiles,
        initialRoom,
        initCamY,
        0,
        s.lockedDoor1,
        s.lockedDoor2,
        s.lockedDoor3,
        s.hasCreatedRoom1Qua,
        s.hasCreatedRoom3Qua,
        s.hasCreatedToSac,
        s.hasCompletedTac,
        s.hasSeenAc
      ),
    ];
    s.rewind = null;
    s.introFade =
      startRequest.mode === 'level1' || startRequest.mode === 'restart' ? 0 : 1;
    s.dragVelX = 0;
    s.dragVelY = 0;
    s.lastDragX = 0;
    s.lastDragY = 0;
    s.lastDragTime = 0;
    s.wasAnyTileMoving = false;
    s.lastHitSoundAt = 0;
    if (achTimerRef.current) {
      window.clearTimeout(achTimerRef.current);
      achTimerRef.current = null;
    }
    setAchievementBanner(null);
    clearAllDictToasts();
    const isTaAlreadyKnown =
      (saved.discoveredWords ?? []).includes('ta') ||
      (saved.shownDictionaryWords ?? []).includes('ta');

    if (initialRoom === 1 && isActiveRef.current && showDictionaryRef.current && !isTaAlreadyKnown) {
      showDictionaryToast('ta');
    }
    if (initialRoom === 1 && hardcoreModeRef.current) {
      if (isActiveRef.current) {
        pendingRoom1GuideRef.current = false;
        setGuideSignOpen(true);
      } else {
        pendingRoom1GuideRef.current = true;
        setGuideSignOpen(false);
      }
    } else {
      pendingRoom1GuideRef.current = false;
      setGuideSignOpen(false);
    }
  }, [startRequest, resetEasterEggEffects, showDictionaryToast, clearAllDictToasts]);

  useEffect(() => {
    if (isActive && outcome === 'PLAYING' && pendingRoom1GuideRef.current) {
      pendingRoom1GuideRef.current = false;
      if (hardcoreModeRef.current) {
        setGuideSignOpen(true);
      }
    }
    prevIsActiveRef.current = isActive;
  }, [isActive, outcome]);

  useEffect(() => {
    const wasOpen = prevGuideSignOpenRef.current;
    prevGuideSignOpenRef.current = guideSignOpen;
    if (wasOpen && !guideSignOpen && isActiveRef.current) {
      const cut = stateRef.current.tacCutscene;
      if (cut && cut.pendingGuideResume) {
        cut.pendingGuideResume = false;
        cut.hoveredArrow = null;
        cut.step = TAC_AFTER_CHOICE_STEP;
        soundFX.playDialoguePage();
      }
    }
  }, [guideSignOpen]);

  useEffect(() => {
    if (!isActive || outcome !== 'PLAYING') {
      setGuideSignOpen(false);
      if (!isActive) {
        setExpandedDict(null);
      }
    }
  }, [isActive, outcome]);

  useEffect(() => {
    if (!guideSignOpen && !expandedDict) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        soundFX.playModalToggle(false);
        if (expandedDict) {
          closeExpandedDict();
        } else {
          setGuideSignOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideSignOpen, expandedDict, closeExpandedDict]);

  useEffect(() => {
    if (isActive) {
      showBanner(`màn ${stateRef.current.currentRoom}`);
    } else {
      const s = stateRef.current;
      s.activePointerId = null;
      s.drag = null;
      s.floorSteering = false;
      s.sandDragging = false;
      s.lastSandPointer = null;
      setBanner(null);
      if (bannerTimerRef.current) {
        window.clearTimeout(bannerTimerRef.current);
        bannerTimerRef.current = null;
      }
    }
  }, [isActive, startRequest, showBanner]);

  useEffect(() => {
    const timersMap = dictTimersRef.current;
    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (achTimerRef.current) window.clearTimeout(achTimerRef.current);
      timersMap.forEach((t) => window.clearTimeout(t));
      timersMap.clear();
    };
  }, []);

  const outcomeRef = useRef<GameOutcome>(outcome);
  outcomeRef.current = outcome;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let lastTime = performance.now();
    let inactiveSince: number | null = isActiveRef.current ? null : lastTime;

    const sandBinCounts = new Map<number, number>();
    const sandBinTopGrain = new Map<number, SandGrain>();

    const clearInputLocks = () => {
      const s = stateRef.current;
      s.activePointerId = null;
      s.drag = null;
      s.floorSteering = false;
      s.sandDragging = false;
      s.lastSandPointer = null;
      pressedPointerIdsRef.current.clear();
      lastTime = performance.now();
    };

    const handleVisibilityChange = () => {
      clearInputLocks();
    };

    const handleWindowPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pressedPointerIdsRef.current.add(e.pointerId);
    };

    const handleWindowPointerEnd = (e: PointerEvent) => {
      pressedPointerIdsRef.current.delete(e.pointerId);
      const s = stateRef.current;
      if (s.activePointerId !== null && e.pointerId === s.activePointerId) {
        finishPointerRef.current?.(e.pointerId);
      }
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = getTargetCanvasDpr();
      const w = Math.max(1, parent.clientWidth);
      const h = Math.max(1, parent.clientHeight);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));

      const scaleX = w / VIEW_W;
      const scaleY = h / VIEW_H;
      const zoom = largerViewRef.current ? 1.12 : 1;
      const scale = Math.min(scaleX, scaleY) * zoom;
      const offsetX = (w - VIEW_W * scale) / 2;
      const offsetY = (h - VIEW_H * scale) / 2;
      stateRef.current.viewTransform = { scale, offsetX, offsetY };
      stateRef.current.dpr = dpr;
    };

    resizeRef.current = resize;
    resize();
    const unsubMobilePerf = subscribeMobilePerformanceMode(() => resize());
    const unsubHardcore = subscribeHardcoreMode(() => resize());
    window.addEventListener('resize', resize);
    const parentEl = canvas.parentElement;
    const ro =
      typeof ResizeObserver !== 'undefined' && parentEl
        ? new ResizeObserver(resize)
        : null;
    if (parentEl && ro) ro.observe(parentEl);
    window.addEventListener('blur', clearInputLocks);
    window.addEventListener('pointerdown', handleWindowPointerDown, true);
    window.addEventListener('pointerup', handleWindowPointerEnd, true);
    window.addEventListener('pointercancel', handleWindowPointerEnd, true);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let lastRenderAt = 0;
    let pausedSince: number | null = null;
    const step = (now: number) => {
      if (isActiveRef.current) {
        inactiveSince = null;
      } else {
        if (inactiveSince === null) inactiveSince = now;
        // Let menu slide-down animation finish (~420ms), then pause background work while covered
        if (now - inactiveSince > 420) {
          lastTime = now;
          animId = requestAnimationFrame(step);
          return;
        }
      }

      if (isPausedRef.current) {
        if (pausedSince === null) pausedSince = now;
        if (now - pausedSince > 500 && lastRenderAt > 0 && now - lastRenderAt < 220) {
          lastTime = now;
          animId = requestAnimationFrame(step);
          return;
        }
      } else {
        pausedSince = null;
      }

      const minFrameMs = isMobilePerformanceMode() ? 22 : 15;
      if (lastRenderAt > 0 && now - lastRenderAt < minFrameMs) {
        animId = requestAnimationFrame(step);
        return;
      }
      lastRenderAt = now;

      let didCtxSave = false;
      try {
      const rawDt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;
      const timeSec = now / 1000;
      const s = stateRef.current;
      const prevCamX = s.cameraX;
      const prevCamY = s.cameraY;
      const cfg = WORLD_CONFIG;

      // Advance active rewind timeline if triggered by "tua"
      let dt = slowerSpeedRef.current ? rawDt * 0.62 : rawDt;
      let isRewindingMotion = false;
      if (s.rewind) {
        s.rewind.elapsed += rawDt;
        const rw = s.rewind;
        if (rw.elapsed < rw.slowMoDur) {
          dt = rawDt * 0.22;
        } else if (rw.elapsed < rw.slowMoDur + rw.rewindDur) {
          isRewindingMotion = true;
          const frac = (rw.elapsed - rw.slowMoDur) / rw.rewindDur;
          const eased =
            frac < 0.5 ? 2 * frac * frac : 1 - Math.pow(-2 * frac + 2, 2) / 2;
          const scrubTime = rw.fromTime - (rw.fromTime - rw.toTime) * eased;
          const frames = rw.frames;
          if (frames.length > 0) {
            let fA = frames[0];
            let fB = frames[frames.length - 1];
            for (let i = 0; i < frames.length - 1; i++) {
              if (frames[i].time <= scrubTime && frames[i + 1].time >= scrubTime) {
                fA = frames[i];
                fB = frames[i + 1];
                break;
              }
            }
            const span = Math.max(0.0001, fB.time - fA.time);
            const alpha = Math.max(0, Math.min(1, (scrubTime - fA.time) / span));
            s.cameraY = fA.cameraY + (fB.cameraY - fA.cameraY) * alpha;
            for (const tile of s.tiles) {
              const tA = fA.tiles.find((ft) => ft.id === tile.id);
              const tB = fB.tiles.find((ft) => ft.id === tile.id);
              if (tA && tB) {
                tile.x = tA.x + (tB.x - tA.x) * alpha;
                tile.y = tA.y + (tB.y - tA.y) * alpha;
                tile.z = 0;
                tile.targetZ = 0;
              }
            }
          }
          dt = rawDt;
        } else {
          const targetFrame =
            rw.frames.find((f) => f.time >= rw.toTime) ?? rw.frames[0];
          if (targetFrame) {
            const prevRoom = s.currentRoom;
            s.currentRoom = targetFrame.currentRoom;
            s.cameraX = 0;
            s.cameraY = targetFrame.cameraY;
            s.lockedDoor1 = targetFrame.lockedDoor1;
            s.lockedDoor2 = targetFrame.lockedDoor2;
            s.lockedDoor3 = targetFrame.lockedDoor3;
            s.hasCreatedRoom1Qua = targetFrame.hasCreatedRoom1Qua;
            s.hasCreatedRoom3Qua = targetFrame.hasCreatedRoom3Qua;
            s.hasCreatedToSac = targetFrame.hasCreatedToSac;
            s.hasCompletedTac = targetFrame.hasCompletedTac;
            s.hasSeenAc = targetFrame.hasSeenAc;
            for (const tile of s.tiles) {
              const snap = targetFrame.tiles.find((ft) => ft.id === tile.id);
              if (snap) {
                tile.x = snap.x;
                tile.y = snap.y;
                tile.vx = snap.x;
                tile.vy = snap.y;
                tile.z = 0;
                tile.targetZ = 0;
                tile.flyVx = 0;
                tile.flyVy = 0;
                tile.trail = [];
              }
            }
            if (prevRoom !== s.currentRoom) {
              setCurrentRoomState(s.currentRoom);
              showBanner(`màn ${s.currentRoom}`);
              onRoomChangeRef.current?.(s.currentRoom);
            }
            s.history = rw.frames.filter((f) => f.time <= rw.toTime);
            if (s.history.length === 0) {
              s.history = [targetFrame];
            }
            s.elapsedGameTime = targetFrame.time;
          }
          s.rewind = null;
          const restoredGroups = computeWordGroups(s.tiles, cfg, null);
          const restoredNonTa = restoredGroups.find((g) => g.isFirstPerson && !g.isTa);
          s.prevNonTaFirstPersonText = restoredNonTa ? restoredNonTa.text : null;
          s.firstPersonNoticeWord = null;
          s.firstPersonNoticeTimer = 0;
          s.firstPersonNoticeAnim = 0;
          s.room1NoPlayerTimer = 0;
          s.room1NoPlayerHintAnim = 0;
          s.hadRoom1NoPlayerHint = false;
          s.room1GateReturnTimer = 0;
          s.room1GateQHintAnim = 0;
          s.room1GateQHintMode = 'none';
          s.room1GateQHintText = '';
          s.room1GateQMissingKey = '';
          s.taSplitHintTimer = 0;
          s.taSplitHintAnim = 0;
          s.dragStartedFromTa = false;
          s.hadRoom1Qua = restoredGroups.some(
            (g) => g.isQua && getTileDragZone(g.tiles[0].y, cfg) === 'room1'
          );
          s.hadRoom3Qua = restoredGroups.some(
            (g) => g.isQua && getTileDragZone(g.tiles[0].y, cfg) === 'room3'
          );
          s.lastTauGroupId = restoredGroups.find((g) => g.isTau)?.id ?? null;
          s.lastAuGroupId = restoredGroups.find((g) => g.isAu)?.id ?? null;
          s.lastTuGroupId = restoredGroups.find((g) => g.isTu)?.id ?? null;
          s.lastTuaGroupId = restoredGroups.find((g) => g.isTua)?.id ?? null;
          s.lastASacGroupId = restoredGroups.find((g) => g.isASac)?.id ?? null;
          s.lastOSacGroupId = restoredGroups.find((g) => g.isOSac)?.id ?? null;
          s.lastAtGroupId = restoredGroups.find((g) => g.isAt)?.id ?? null;
          s.lastOtGroupId = restoredGroups.find((g) => g.isOt)?.id ?? null;
          s.lastQuaSacGroupId = restoredGroups.find((g) => g.isQuaSac)?.id ?? null;
          s.lastQuatGroupId = restoredGroups.find((g) => g.isQuat)?.id ?? null;
          s.lastTaSacGroupId = restoredGroups.find((g) => g.isTaSac)?.id ?? null;
          s.lastToGroupId = restoredGroups.find((g) => g.isTo)?.id ?? null;
          s.lastTuSacGroupId = restoredGroups.find((g) => g.isTuSac)?.id ?? null;
          s.lastUSacGroupId = restoredGroups.find((g) => g.isUSac)?.id ?? null;
          s.lastUaGroupId = restoredGroups.find((g) => g.isUa)?.id ?? null;
          s.lastUtGroupId = restoredGroups.find((g) => g.isUt)?.id ?? null;
          s.lastTacGroupId = restoredGroups.find((g) => g.isTac)?.id ?? null;
          s.lastAcGroupId = restoredGroups.find((g) => g.isAc)?.id ?? null;
          s.acFinishedDialogue = s.acStep >= AC_DIALOGUE_LINES.length - 1;
          s.lastCaGroupId = restoredGroups.find((g) => g.isCa)?.id ?? null;
          s.lastCaSacGroupId = restoredGroups.find((g) => g.isCaSac)?.id ?? null;
          s.lastCatGroupId = restoredGroups.find((g) => g.isCat)?.id ?? null;
          s.lastQuoGroupId = restoredGroups.find((g) => g.isQuo)?.id ?? null;
          s.lastTuaSacGroupId = restoredGroups.find((g) => g.isTuaSac)?.id ?? null;
          s.lastDictGroupIds = new Set(
            restoredGroups.filter((g) => g.isWord && WORD_DICTIONARY[g.text]).map((g) => g.id)
          );
          s.atCardTimer = s.lastAtGroupId ? 3.0 : 0;
          s.caTimer = s.lastCaGroupId ? 3.0 : 0;
          s.caSacTimer = s.lastCaSacGroupId ? 3.0 : 0;
          s.catEmitter = null;
          s.tuaSacEmitter = null;
          s.quoSwipe = null;
          s.tacCutscene = null;
          s.room1GateCutscene = null;
          s.fadingSpotlights = [];
          s.aSacPanic = null;
          s.oSacTiltTimer = 0;
          s.oSacTiltAnim = 0;
          s.oSacTileIds.clear();
          s.oSacTiltPivot = null;
          s.q3HintPhase = 'idle';
          s.q3PromptAnim = 0;
          s.q3HintAnim = 0;
          s.q3YesRect = null;
          s.q3NoRect = null;
          s.hoveredQ3Choice = null;
          onSaveProgressRef.current({
            currentRoom: s.currentRoom,
            tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
            hasSteeredTa: s.hasSteeredTa,
            hasCompletedTac: s.hasCompletedTac,
            hasSeenAc: s.hasSeenAc,
          });
          triggerAchievement(TUA_ACHIEVEMENT_ID);
        }
      }

      if (s.introFade > 0) {
        s.introFade = Math.max(0, s.introFade - dt * 2.8);
      }

      if (s.tacEjectImmuneTimer > 0) {
        s.tacEjectImmuneTimer = Math.max(0, s.tacEjectImmuneTimer - dt);
        if (s.tacEjectImmuneTimer === 0) {
          s.tacEjectImmuneIds.clear();
        }
      }

      for (let i = s.ripples.length - 1; i >= 0; i--) {
        s.ripples[i].age += dt;
        if (s.ripples[i].age >= 0.48) s.ripples.splice(i, 1);
      }

      syncVirtualCursorRef.current?.();

      const dragIdKey = s.drag?.tileId ?? '';
      let groupSig = `${dragIdKey}|${s.tiles.length}`;
      for (let ti = 0; ti < s.tiles.length; ti++) {
        const t = s.tiles[ti];
        groupSig += `;${t.id}:${t.char}:${t.x | 0}:${t.y | 0}`;
      }
      let groups: ReturnType<typeof computeWordGroups>;
      const cachedGroups = wordGroupsCacheRef.current;
      if (cachedGroups && cachedGroups.sig === groupSig) {
        groups = cachedGroups.groups;
      } else {
        groups = computeWordGroups(s.tiles, cfg, s.drag?.tileId);
        wordGroupsCacheRef.current = { sig: groupSig, groups };
      }
      const playerGroup = groups.find((g) => g.isFirstPerson);
      const nonTaFirstPerson = groups.find((g) => g.isFirstPerson && !g.isTa) ?? null;
      const quaGroups = groups.filter((g) => g.isQua);
      const room1QuaGroup = quaGroups.find((g) => getTileDragZone(g.tiles[0].y, cfg) === 'room1');
      const room3QuaGroup = quaGroups.find((g) => getTileDragZone(g.tiles[0].y, cfg) === 'room3');

      const tauGroup = groups.find((g) => g.isTau);
      const auGroup = groups.find((g) => g.isAu);
      const tuGroup = groups.find((g) => g.isTu);
      const tuaGroup = groups.find((g) => g.isTua);

      const aSacGroup = groups.find((g) => g.isASac);
      const oSacGroup = groups.find((g) => g.isOSac);
      const atGroup = groups.find((g) => g.isAt);
      const otGroup = groups.find((g) => g.isOt);
      const quaSacGroup = groups.find((g) => g.isQuaSac);
      const quatGroup = groups.find((g) => g.isQuat);
      const taSacGroup = groups.find((g) => g.isTaSac);
      const toGroup = groups.find((g) => g.isTo);
      const tuSacGroup = groups.find((g) => g.isTuSac);
      const uSacGroup = groups.find((g) => g.isUSac);
      const uaGroup = groups.find((g) => g.isUa);
      const utGroup = groups.find((g) => g.isUt);

      const tacGroup = groups.find((g) => g.isTac);
      const acGroup = groups.find((g) => g.isAc);
      const caGroup = groups.find((g) => g.isCa);
      const caSacGroup = groups.find((g) => g.isCaSac);
      const catGroup = groups.find((g) => g.isCat);
      const quoGroup = groups.find((g) => g.isQuo);
      const tuaSacGroup = groups.find((g) => g.isTuaSac);

      const hasRoom1Qua = Boolean(room1QuaGroup);
      const hasRoom3Qua = Boolean(room3QuaGroup);
      const hasAnyQua = quaGroups.length > 0;
      const hasTau = Boolean(tauGroup);
      const hasAu = Boolean(auGroup);
      const hasTu = Boolean(tuGroup);
      const hasTua = Boolean(tuaGroup);

      const hasASac = Boolean(aSacGroup);
      const hasOSac = Boolean(oSacGroup);
      const hasAt = Boolean(atGroup);
      const hasOt = Boolean(otGroup);
      const hasQuaSac = Boolean(quaSacGroup);
      const hasQuat = Boolean(quatGroup);
      const hasTaSac = Boolean(taSacGroup);
      const hasTo = Boolean(toGroup);
      const hasTuSac = Boolean(tuSacGroup);
      const hasUSac = Boolean(uSacGroup);
      const hasUa = Boolean(uaGroup);
      const hasUt = Boolean(utGroup);

      const hasTac = Boolean(tacGroup);
      const hasAc = Boolean(acGroup);
      const hasCa = Boolean(caGroup);
      const hasCaSac = Boolean(caSacGroup);
      const hasCat = Boolean(catGroup);
      const hasQuo = Boolean(quoGroup);
      const hasTuaSac = Boolean(tuaSacGroup);

      const spawnFloorCandyNear = (refTiles: LetterTile[]) => {
        if (
          s.floorCandy ||
          savedProgressRef.current.achievements?.includes('viên cẹo của ác nhân!')
        ) {
          return;
        }
        const base = refTiles.filter((t) => !isToneChar(t.char));
        const src = base.length > 0 ? base : refTiles;
        const cx = (src[0].x + src[src.length - 1].x + cfg.tileSize) / 2;
        const cy = src[0].y + cfg.tileSize + 64;
        const zone = getTileDragZone(src[0].y, cfg);
        const zb = getZoneBounds(zone, cfg);
        const clampedX = Math.max(zb.minX + 26, Math.min(zb.maxX - 26, cx));
        const clampedY =
          cy > zb.maxY - 24 ? Math.max(zb.minY + 34, src[0].y - 54) : Math.min(zb.maxY - 12, cy);
        s.floorCandy = { x: clampedX, y: clampedY, popAnim: 0.05, hovered: false };
        soundFX.playHintPop();
      };

      if (!isRewindingMotion) {
        if (hasRoom1Qua) s.hasCreatedRoom1Qua = true;
        if (hasRoom3Qua) s.hasCreatedRoom3Qua = true;
        if (groups.some((g) => g.isToSac)) s.hasCreatedToSac = true;

        const prevDiscovered = savedProgressRef.current.discoveredWords ?? [];
        const prevDiscoveredSet = new Set(prevDiscovered);
        const newlyDiscovered: string[] = [];
        for (const g of groups) {
          if (
            ALL_DISCOVERABLE_WORDS.includes(g.text) &&
            !prevDiscoveredSet.has(g.text) &&
            !newlyDiscovered.includes(g.text)
          ) {
            newlyDiscovered.push(g.text);
          }
        }
        if (newlyDiscovered.length > 0) {
          const merged = [...prevDiscovered, ...newlyDiscovered];
          savedProgressRef.current = {
            ...savedProgressRef.current,
            discoveredWords: merged,
          };
          onDiscoverWordsRef.current(newlyDiscovered);
          soundFX.playWordDiscovered();
          const achList = savedProgressRef.current.achievements ?? [];
          const mergedSet = new Set(merged);
          const allWordsDone = ALL_DISCOVERABLE_WORDS.every((w) => mergedSet.has(w));
          if (allWordsDone && !achList.includes(VUA_TIENG_VIET_ACHIEVEMENT_ID)) {
            triggerAchievement(VUA_TIENG_VIET_ACHIEVEMENT_ID, 4);
          }
        }

        // Level 4 runtime triggers & continuous updates (only active inside Room 4)
        const l4 = level4Ref.current;
        if (s.currentRoom === 4 && !l4.inRoom5) {
          preloadLevel4Sprites();
          stepLevel4State(l4, groups, s.tiles, dt, cfg, cursorWorldRef.current);
          if (l4.otBreathingFire) soundFX.startFireBreathSound();
          else soundFX.stopFireBreathSound();
        } else if (l4.otBreathingFire) {
          l4.otBreathingFire = false;
          soundFX.stopFireBreathSound();
        }

        // im: silence audio while formed (or show prompt if already muted)
        const imG = groups.find((g) => g.isIm);
        if (imG) {
          if (!l4.imActive) {
            l4.imActive = true;
            if (soundFX.isSoundActive()) {
              l4.imWarnedMuted = false;
              soundFX.setImSilence(true);
            } else {
              l4.imWarnedMuted = true;
            }
          }
        } else if (l4.imActive) {
          l4.imActive = false;
          l4.imWarnedMuted = false;
          soundFX.setImSilence(false);
        }

        // ít: keep "ít" + 1-2 extra Room 4 letters intact while the rest fall STRAIGHT down with motion blur
        const itG = groups.find((g) => g.isIt);
        if (itG) {
          if (!l4.itFallingActive) {
            l4.itFallingActive = true;
            l4.itFallingAge = 0;
            const keptIds = new Set(itG.tiles.map((t) => t.id));
            // Spare 2 random non-tone Room 4 base letters (plus any tone mark stacked right above them)
            const candidateBases = s.tiles.filter(
              (tile) =>
                !keptIds.has(tile.id) &&
                !isToneChar(tile.char) &&
                getTileDragZone(tile.y, cfg, tile.char) === 'room4'
            );
            const spareCount = Math.min(2, candidateBases.length);
            for (let si = 0; si < spareCount; si++) {
              const pickIdx = Math.floor(Math.random() * candidateBases.length);
              const spared = candidateBases.splice(pickIdx, 1)[0];
              if (!spared) continue;
              keptIds.add(spared.id);
              for (const tone of s.tiles) {
                if (
                  isToneChar(tone.char) &&
                  !keptIds.has(tone.id) &&
                  Math.abs(tone.x - spared.x) <= 8 &&
                  Math.abs(spared.y - TONE_STACK_OFFSET_Y - tone.y) <= 10
                ) {
                  keptIds.add(tone.id);
                }
              }
            }
            l4.itTileIds = Array.from(keptIds);
            const meta: Record<string, { delay: number; side: number; spin: number }> = {};
            const bodies: Level4RuntimeState['itFallBodies'] = {};
            let idx = 0;
            for (const tile of s.tiles) {
              if (keptIds.has(tile.id)) continue;
              if (getTileDragZone(tile.y, cfg, tile.char) !== 'room4') continue;
              const delay = (idx % 6) * 0.04 + Math.random() * 0.06;
              meta[tile.id] = {
                delay,
                side: 0,
                spin: 0,
              };
              bodies[tile.id] = {
                ox: 0,
                oy: 0,
                vx: (Math.random() - 0.5) * 44,
                vy: 0,
                rot: 0,
                vRot: (Math.random() - 0.5) * 0.5,
                delay,
                started: false,
                settled: false,
              };
              idx++;
            }
            l4.itFallTileMeta = meta;
            l4.itFallBodies = bodies;
          }
        } else if (l4.itFallingActive) {
          l4.itFallingActive = false;
          l4.itTileIds = [];
          l4.itFallTileMeta = {};
          l4.itFallBodies = {};
        }

        // mổ: trigger flying bird that pecks once per formation
        const moHoiG = groups.find((g) => g.isMoHoi);
        const moHoiId = moHoiG?.id ?? null;
        if (moHoiG && l4.lastSeenIds['moHoi'] !== moHoiId) {
          const b = getGroupBounds(moHoiG, cfg);
          l4.moBirdActive = true;
          l4.moBirdAge = 0;
          l4.moBirdPecked = false;
          l4.moBirdTargetX = b.cx;
          l4.moBirdTargetY = b.cy;
        }
        if (l4.moBirdActive && !l4.moBirdPecked && l4.moBirdAge >= 0.92) {
          l4.moBirdPecked = true;
          soundFX.playBirdPeck();
        }
        l4.lastSeenIds['moHoi'] = moHoiId;

        // ối: startled upward jump + pop sound
        const oiSacG = groups.find((g) => g.isOiSac);
        const oiSacId = oiSacG?.id ?? null;
        if (oiSacG && l4.lastSeenIds['oiSac'] !== oiSacId) {
          l4.oiJumpAge = 0;
          l4.oiJumpGroupId = oiSacId;
          soundFX.playOiStartle();
          for (const t of oiSacG.tiles) {
            t.z = Math.max(t.z, 34);
          }
        }
        l4.lastSeenIds['oiSac'] = oiSacId;

        // tỉ: override counter to 1 000 000 000 while formed
        const hasTiHoi = groups.some((g) => g.isTiHoi);
        if (hasTiHoi !== l4.tiHoiActive) {
          l4.tiHoiActive = hasTiHoi;
          onTiBillionChangeRef.current?.(hasTiHoi);
        }

        // tim: start/stop LOVE MOMENT music loop
        const hasTim = groups.some((g) => g.isTim);
        if (hasTim !== l4.timActive) {
          l4.timActive = hasTim;
          if (hasTim) soundFX.startLoveMomentMusic();
          else soundFX.stopLoveMomentMusic();
        }

        // tít: electronic beep-beep every ~1.2s while formed
        if (groups.some((g) => g.isTit)) {
          l4.titBeepTimer -= dt;
          if (l4.titBeepTimer <= 0) {
            l4.titBeepTimer = 1.25;
            soundFX.playTitElectronicBeep();
          }
        } else {
          l4.titBeepTimer = 0;
        }

        // tô: activate wax crayon drawing mode
        const hasToHat = groups.some((g) => g.isToHat);
        if (hasToHat && !l4.crayonActive) {
          l4.crayonColorIdx = (l4.crayonColorIdx + 1) % CRAYON_COLORS.length;
        }
        l4.crayonActive = hasToHat;

        // tơi: shatter into pieces on formation; click shards to reassemble
        const toiHornG = groups.find((g) => g.isToiHorn);
        const toiHornId = toiHornG?.id ?? null;
        if (toiHornG && l4.lastSeenIds['toiHorn'] !== toiHornId) {
          spawnShatterShards(l4, toiHornG, cfg);
          soundFX.playShatter();
        } else if (!toiHornG && l4.shatterActive) {
          l4.shatterActive = false;
          l4.shatterShards = [];
          l4.shatterFibers = [];
        }
        l4.lastSeenIds['toiHorn'] = toiHornId;

        // tởm: play squelch sound on formation
        const tomHoiG = groups.find((g) => g.isTomHornHoi);
        const tomHoiId = tomHoiG?.id ?? null;
        if (tomHoiG && l4.lastSeenIds['tomHoi'] !== tomHoiId) {
          soundFX.playDisgust();
        }
        l4.lastSeenIds['tomHoi'] = tomHoiId;

        // mốt / tố reset timers when newly formed
        const motG = groups.find((g) => g.isMot);
        if (motG && l4.lastMotGroupId !== motG.id) {
          l4.lastMotGroupId = motG.id;
          l4.motIndex = 0;
          l4.motTimer = 0;
        } else if (!motG) {
          l4.lastMotGroupId = null;
        }
        const toCourtG = groups.find((g) => g.isToHatSac);
        if (toCourtG && l4.lastToCourtGroupId !== toCourtG.id) {
          l4.lastToCourtGroupId = toCourtG.id;
          l4.toCourtIndex = 0;
          l4.toCourtTimer = 0;
        } else if (!toCourtG) {
          l4.lastToCourtGroupId = null;
        }

        const currentDictGroups = groups.filter((g) => g.isWord && WORD_DICTIONARY[g.text]);
        const shownDictSet = new Set(savedProgressRef.current.shownDictionaryWords ?? []);
        const newlyFormedDictWords: string[] = [];
        for (const g of currentDictGroups) {
          if (shownDictSet.has(g.text)) continue;
          if (!s.lastDictGroupIds.has(g.id) && !newlyFormedDictWords.includes(g.text)) {
            newlyFormedDictWords.push(g.text);
          }
        }
        s.lastDictGroupIds = new Set(currentDictGroups.map((g) => g.id));

        if (isActiveRef.current) {
          const wordsToShow =
            newlyDiscovered.length > 0 && newlyFormedDictWords.length > 0
              ? Array.from(new Set([...newlyDiscovered, ...newlyFormedDictWords]))
              : newlyDiscovered.length > 0
                ? newlyDiscovered
                : newlyFormedDictWords;
          for (const w of wordsToShow) {
            if (WORD_DICTIONARY[w] && !shownDictSet.has(w)) {
              // Never show dictionary popup again for words that are already unlocked/shown
              showDictionaryToast(w, false);
            }
          }
        }

        if (nonTaFirstPerson) {
          if (s.prevNonTaFirstPersonText !== nonTaFirstPerson.text) {
            s.firstPersonNoticeWord = nonTaFirstPerson.text;
            s.firstPersonNoticeTimer = 5.5;
            if (nonTaFirstPerson.isTau) {
              soundFX.playTauDialogue();
            } else {
              soundFX.playHintPop();
            }
          }
          s.prevNonTaFirstPersonText = nonTaFirstPerson.text;
        } else {
          s.prevNonTaFirstPersonText = null;
          s.firstPersonNoticeWord = null;
          s.firstPersonNoticeTimer = 0;
        }

        if (
          s.firstPersonNoticeTimer > 0 &&
          nonTaFirstPerson &&
          s.firstPersonNoticeWord === nonTaFirstPerson.text
        ) {
          s.firstPersonNoticeTimer = Math.max(0, s.firstPersonNoticeTimer - dt);
        } else if (!nonTaFirstPerson) {
          s.firstPersonNoticeTimer = 0;
          s.firstPersonNoticeWord = null;
        }

        if ((hasRoom1Qua && !s.hadRoom1Qua) || (hasRoom3Qua && !s.hadRoom3Qua)) {
          soundFX.playSecretOpen();
        } else if (hasAnyQua && !s.hadAnyQua) {
          soundFX.playQuaGlow();
        }

        // Level 2 "tác" spotlight cutscene & "ác" -> "tác" candy reward
        if (hasTac && tacGroup && tacGroup.id !== s.lastTacGroupId) {
          if (!s.hasCompletedTac && !s.tacCutscene) {
            const base = tacGroup.tiles
              .filter((t) => !isToneChar(t.char))
              .sort((a, b) => a.x - b.x);
            const tone = tacGroup.tiles.find((t) => isToneChar(t.char));
            if (base.length >= 3 && tone) {
              const spotX = (base[0].vx + base[base.length - 1].vx + cfg.tileSize) / 2;
              const spotY = base[0].vy + cfg.tileSize / 2 - 4;
              s.activePointerId = null;
              s.drag = null;
              s.floorSteering = false;
              s.sandDragging = false;
              s.velX = 0;
              s.velY = 0;
              s.tacCutscene = {
                step: 0,
                dimAnim: 0,
                spotX,
                spotY,
                spotRadius: 145,
                tileIds: tacGroup.tiles.map((t) => t.id),
                tId: base[0].id,
                aId: base[1].id,
                cId: base[2].id,
                toneId: tone.id,
                prevRect: null,
                nextRect: null,
                yesRect: null,
                noRect: null,
                hoveredArrow: null,
                pendingGuideResume: false,
                spawnCandyAfter: s.hasSeenAc,
            };
            soundFX.playSpotlightSummon();
          }
        } else if (s.hasCompletedTac && s.hasSeenAc) {
          spawnFloorCandyNear(tacGroup.tiles);
        }
      }

      if (hasAc && acGroup) {
        s.acTiles = [...acGroup.tiles];
        if (!s.hasCompletedTac) {
          s.hasSeenAc = true;
          if (acGroup.id !== s.lastAcGroupId) {
            s.acStep = 0;
            s.acFinishedDialogue = false;
            s.activePointerId = null;
            s.drag = null;
            s.floorSteering = false;
            s.sandDragging = false;
            s.hcAimDragging = false;
            s.velX = 0;
            s.velY = 0;
            if (s.hcSplitMode) {
              setHcSplitMode(false);
            }
            soundFX.playDevilLaugh();
          }
        }
      }

        if (hasCa && caGroup) {
          s.caTiles = [...caGroup.tiles];
          if (caGroup.id !== s.lastCaGroupId) {
            s.caTimer = 3.0;
            soundFX.playSingingMelody();
          }
        }

        if (hasCaSac && caSacGroup) {
          s.caSacTiles = [...caSacGroup.tiles];
          if (caSacGroup.id !== s.lastCaSacGroupId) {
            s.caSacTimer = 3.0;
            soundFX.playChiliHot();
          }
        }

        if (hasCat && catGroup && catGroup.id !== s.lastCatGroupId) {
          const baseCat = catGroup.tiles
            .filter((t) => !isToneChar(t.char))
            .sort((a, b) => a.vx - b.vx);
          if (baseCat.length > 0) {
            const minCx = baseCat[0].vx;
            const maxCx = baseCat[baseCat.length - 1].vx + cfg.tileSize;
            const topY = baseCat[0].vy - baseCat[0].z + 10;
            const catZone = getTileDragZone(baseCat[0].y, cfg, baseCat[0].char);
            const pb = getParticleRoomBounds(catZone, cfg);
            s.catEmitter = {
              x: (minCx + maxCx) / 2,
              y: topY,
              floorY: pb.floorY,
              zone: catZone,
              timer: 0.54,
              accum: 0,
            };
            soundFX.playSandRustle();
          }
        }

        if (hasQuo && quoGroup && quoGroup.id !== s.lastQuoGroupId) {
          s.quoSwipe = {
            elapsed: 0,
            duration: 0.68,
          };
          soundFX.playWindWhoosh();
        }

        if (hasTuaSac && tuaSacGroup && tuaSacGroup.id !== s.lastTuaSacGroupId) {
          const baseTua = tuaSacGroup.tiles
            .filter((t) => !isToneChar(t.char))
            .sort((a, b) => a.vx - b.vx);
          if (baseTua.length > 0) {
            const minTx = baseTua[0].vx;
            const maxTx = baseTua[baseTua.length - 1].vx + cfg.tileSize;
            const topY = baseTua[0].vy - baseTua[0].z + 8;
            const tuaZone = getTileDragZone(baseTua[0].y, cfg, baseTua[0].char);
            const pb = getParticleRoomBounds(tuaZone, cfg);
            s.tuaSacEmitter = {
              x: (minTx + maxTx) / 2,
              y: topY,
              floorY: pb.floorY,
              zone: tuaZone,
              timer: 0.72,
              accum: 0,
            };
            soundFX.playWaterSplash(1);
          }
        }

        if (hasAu && auGroup) {
          if (auGroup.id !== s.lastAuGroupId) {
            s.auRedTimer = 3.2;
            s.auRedTileIds = new Set(auGroup.tiles.map((t) => t.id));
            soundFX.playAuEasterEgg();
          } else if (s.auRedTimer > 0) {
            s.auRedTileIds = new Set(auGroup.tiles.map((t) => t.id));
          }
        }
        if (hasTu && tuGroup && tuGroup.id !== s.lastTuGroupId) {
          soundFX.playTuDialogue();
        }

        if (hasASac && aSacGroup) {
          if (aSacGroup.id !== s.lastASacGroupId) {
            const aTile = aSacGroup.tiles.find((t) => !isToneChar(t.char));
            const toneTile = aSacGroup.tiles.find((t) => isToneChar(t.char));
            if (aTile && toneTile) {
              const ang = (Math.random() < 0.5 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.4 + 0.45;
              const speed = 420;
              s.aSacPanic = {
                aId: aTile.id,
                toneId: toneTile.id,
                vx: Math.cos(ang) * speed,
                vy: Math.sin(ang) * speed,
                timer: 1.75,
                shoutCooldown: 0.34,
              };
            }
            soundFX.playShout();
          }
        }
        if (hasOSac && oSacGroup) {
          const oBase = oSacGroup.tiles.find((t) => !isToneChar(t.char)) ?? oSacGroup.tiles[0];
          s.oSacTileIds = new Set(oSacGroup.tiles.map((t) => t.id));
          s.oSacTiltPivot = {
            x: oBase.vx + cfg.tileSize / 2,
            y: oBase.vy - oBase.z + cfg.tileSize + cfg.tileDepth,
          };
          if (oSacGroup.id !== s.lastOSacGroupId) {
            s.oSacTiltTimer = 1.9;
            soundFX.playQuestion();
          }
        }
        if (hasAt && atGroup) {
          s.atCardTiles = [...atGroup.tiles];
          if (atGroup.id !== s.lastAtGroupId) {
            s.atCardTimer = 3.0;
            soundFX.playCardDeal();
          }
        }
        if (hasOt && otGroup) {
          s.otRedTileIds = new Set(otGroup.tiles.map((t) => t.id));
          s.otFireTiles = [...otGroup.tiles];
          if (otGroup.id !== s.lastOtGroupId) {
            soundFX.playChiliHot();
          }
        }
        if (hasQuaSac && quaSacGroup) {
          const minX = Math.min(...quaSacGroup.tiles.map((t) => t.vx));
          const maxX = Math.max(...quaSacGroup.tiles.map((t) => t.vx)) + cfg.tileSize;
          const minY = Math.min(...quaSacGroup.tiles.map((t) => t.vy));
          const maxY = Math.max(
            ...quaSacGroup.tiles.map((t) => t.vy + getTileTopHeight(t.char, cfg))
          );
          const qCx = (minX + maxX) / 2;
          const qCy = (minY + maxY) / 2;
          s.quaSacTileIds = new Set(quaSacGroup.tiles.map((t) => t.id));
          s.quaSacPivot = { x: qCx, y: qCy };

          if (quaSacGroup.id !== s.lastQuaSacGroupId) {
            s.quaSacTimer = 2.0;
            const quaZone = getTileDragZone(quaSacGroup.tiles[0].y, cfg, quaSacGroup.tiles[0].char);
            const playerGroupTileIds = new Set(playerGroup ? playerGroup.tiles.map((t) => t.id) : []);
            for (const other of s.tiles) {
              if (
                s.quaSacTileIds.has(other.id) ||
                playerGroupTileIds.has(other.id) ||
                other.id === s.drag?.tileId
              ) {
                continue;
              }
              if (getTileDragZone(other.y, cfg, other.char) !== quaZone) continue;

              const oCx = other.x + cfg.tileSize / 2;
              const oCy = other.y + getTileTopHeight(other.char, cfg) / 2;
              const dx = oCx - qCx;
              const dy = oCy - qCy;
              const dist = Math.hypot(dx, dy);
              if (dist < 320) {
                const nx = dist > 1 ? dx / dist : 1;
                const ny = dist > 1 ? dy / dist : 0;
                const pushSpeed = 105 + (1 - dist / 320) * 165;
                other.flyVx = (other.flyVx ?? 0) + nx * pushSpeed;
                other.flyVy = (other.flyVy ?? 0) + ny * pushSpeed;
                other.z = Math.max(other.z, 5);
              }
            }
            soundFX.playPopBig();
          }
        }
        if (hasTaSac && taSacGroup && taSacGroup.id !== s.lastTaSacGroupId) {
          soundFX.playTaSacCalc();
        }
        if (hasTo && toGroup) {
          const base = toGroup.tiles.filter((t) => t.char !== '´');
          s.toWebOrigin = {
            x: (base[0].vx + base[base.length - 1].vx + cfg.tileSize) / 2,
            y: base[0].vy + cfg.tileSize / 2,
          };
          s.toWebBounds = getZoneBounds(getTileDragZone(base[0].y, cfg), cfg);
          if (toGroup.id !== s.lastToGroupId) {
            soundFX.playWebShoot();
          }
        }
        if (hasTuSac && tuSacGroup) {
          const base = tuSacGroup.tiles.filter((t) => t.char !== '´');
          s.tuCardsOrigin = {
            x: (base[0].vx + base[base.length - 1].vx + cfg.tileSize) / 2,
            y: base[0].vy + cfg.tileSize / 2,
          };
          s.tuCardsBounds = getZoneBounds(getTileDragZone(base[0].y, cfg), cfg);
          if (tuSacGroup.id !== s.lastTuSacGroupId) {
            s.tuCardsList = generateRandomTuCards(18);
            soundFX.playCardDeal();
          }
        }
        if (hasUSac && uSacGroup) {
          s.uSacTileIds = new Set(uSacGroup.tiles.map((t) => t.id));
          const uT = uSacGroup.tiles.find((t) => t.char === 'u');
          const toneT = uSacGroup.tiles.find((t) => isToneChar(t.char));
          s.uSacPair = uT && toneT ? { uId: uT.id, toneId: toneT.id } : null;
          if (uSacGroup.id !== s.lastUSacGroupId) {
            soundFX.playPopBig();
          }
        }
        if (hasUa && uaGroup) {
          s.uaYellowTileIds = new Set(uaGroup.tiles.map((t) => t.id));
          if (uaGroup.id !== s.lastUaGroupId) {
            soundFX.playWilt();
          }
        }
        if (hasUt && utGroup) {
          const minX = Math.min(...utGroup.tiles.map((t) => t.vx));
          const maxX = Math.max(...utGroup.tiles.map((t) => t.vx)) + cfg.tileSize;
          const minY = Math.min(...utGroup.tiles.map((t) => t.vy));
          const maxY = Math.max(
            ...utGroup.tiles.map((t) => t.vy + getTileTopHeight(t.char, cfg))
          );
          s.utScaleTileIds = new Set(utGroup.tiles.map((t) => t.id));
          s.utScalePivot = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
          if (utGroup.id !== s.lastUtGroupId) {
            s.utScaleTimer = 2.4;
            soundFX.playShrink();
          }
        }

        if (hasQuat && quatGroup) {
          const base = quatGroup.tiles.filter((t) => t.char !== '´');
          s.quatAnchor = {
            x: (base[0].vx + base[base.length - 1].vx + cfg.tileSize) / 2,
            y: Math.min(...quatGroup.tiles.map((t) => t.vy - t.z)),
          };
          if (quatGroup.id !== s.lastQuatGroupId) {
            s.quatSpawnTimer = 0.01;
          }
          s.quatSpawnTimer -= dt;
          if (s.quatSpawnTimer <= 0) {
            s.quatSpawnTimer = 0.16;
            if (s.quatQueue.length === 0) s.quatQueue = shuffledQuatQueue();
            const line = s.quatQueue.pop() ?? QUAT_SHOUT_LINES[0];
            s.quatBubbles.push({
              id: s.quatNextId++,
              text: line,
              offsetX: (Math.random() - 0.5) * 380,
              offsetY: -44 - Math.random() * 195,
              tilt: (Math.random() - 0.5) * 0.16,
              age: 0,
              duration: 2.8,
              seed: 200 + s.quatNextId * 19,
            });
            if (s.quatBubbles.length > 16) {
              s.quatBubbles.shift();
            }
            soundFX.playShout(0.014);
          }
        }

        if (hasTua && tuaGroup && tuaGroup.id !== s.lastTuaGroupId && !s.rewind) {
          s.history.push(
            makeHistoryFrame(
              s.tiles,
              s.currentRoom,
              s.cameraY,
              s.elapsedGameTime,
              s.lockedDoor1,
              s.lockedDoor2,
              s.lockedDoor3,
              s.hasCreatedRoom1Qua,
              s.hasCreatedRoom3Qua,
              s.hasCreatedToSac,
              s.hasCompletedTac,
              s.hasSeenAc
            )
          );
          const fromTime = s.elapsedGameTime;
          const oldestTime = s.history[0]?.time ?? 0;
          const toTime = Math.max(oldestTime, fromTime - 5.0);
          s.drag = null;
          s.floorSteering = false;
          s.velX = 0;
          s.velY = 0;
          s.rewind = {
            elapsed: 0,
            slowMoDur: 0.65,
            rewindDur: 0.95,
            fromTime,
            toTime,
            frames: [...s.history],
          };
          soundFX.playRewind();
        }

        s.hadRoom1Qua = hasRoom1Qua;
        s.hadRoom3Qua = hasRoom3Qua;
        s.hadAnyQua = hasAnyQua;
        s.lastTauGroupId = tauGroup?.id ?? null;
        s.lastAuGroupId = auGroup?.id ?? null;
        s.lastTuGroupId = tuGroup?.id ?? null;
        s.lastTuaGroupId = tuaGroup?.id ?? null;
        s.lastASacGroupId = aSacGroup?.id ?? null;
        s.lastOSacGroupId = oSacGroup?.id ?? null;
        s.lastAtGroupId = atGroup?.id ?? null;
        s.lastOtGroupId = otGroup?.id ?? null;
        s.lastQuaSacGroupId = quaSacGroup?.id ?? null;
        s.lastQuatGroupId = quatGroup?.id ?? null;
        s.lastTaSacGroupId = taSacGroup?.id ?? null;
        s.lastToGroupId = toGroup?.id ?? null;
        s.lastTuSacGroupId = tuSacGroup?.id ?? null;
        s.lastUSacGroupId = uSacGroup?.id ?? null;
        s.lastUaGroupId = uaGroup?.id ?? null;
        s.lastUtGroupId = utGroup?.id ?? null;
        s.lastTacGroupId = tacGroup?.id ?? null;
        s.lastAcGroupId = acGroup?.id ?? null;
        s.lastCaGroupId = caGroup?.id ?? null;
        s.lastCaSacGroupId = caSacGroup?.id ?? null;
        s.lastCatGroupId = catGroup?.id ?? null;
        s.lastQuoGroupId = quoGroup?.id ?? null;
        s.lastTuaSacGroupId = tuaSacGroup?.id ?? null;
      }

      if (s.hcShootImmune) {
        s.hcShootImmune.timer -= dt;
        if (s.hcShootImmune.timer <= 0) {
          s.hcShootImmune = null;
        }
      }

      if (!playerGroup) {
        s.floorSteering = false;
        if (s.hcSplitMode) {
          s.hcSplitMode = false;
          s.hcSelectedTileId = null;
          s.hcAimDragging = false;
          onHardcoreSplitActiveChangeRef.current?.(false);
        }
        if (
          hardcoreModeRef.current &&
          isActiveRef.current &&
          outcomeRef.current === 'PLAYING' &&
          !isRewindingMotion &&
          !s.tacCutscene &&
          !s.room1GateCutscene
        ) {
          if (!s.hcLostPlayerNotified) {
            s.hcLostPlayerNotified = true;
            onHardcoreLostPlayerRef.current?.(true);
          }
          s.hcLostTimer += dt;
          if (
            s.hcLostTimer >= 0.65 &&
            !hardcoreLostHintShownRef.current &&
            !s.hcLostHintTriggeredThisRun
          ) {
            s.hcLostHintTriggeredThisRun = true;
            setHcLostBanner(true);
            soundFX.playHintPop();
            onHardcoreFirstTimeLostRef.current?.();
          }
        }
      } else {
        if (s.hcSplitMode && s.hcSelectedTileId && !playerGroup.tiles.some((t) => t.id === s.hcSelectedTileId)) {
          s.hcSelectedTileId = playerGroup.tiles[0]?.id ?? null;
        }
        if (s.hcLostPlayerNotified) {
          s.hcLostPlayerNotified = false;
          s.hcLostTimer = 0;
          setHcLostBanner(false);
          onHardcoreLostPlayerRef.current?.(false);
        }
      }

      // Advance active shouting bubbles
      for (let i = s.quatBubbles.length - 1; i >= 0; i--) {
        s.quatBubbles[i].age += dt * (hasQuat ? 1 : 2.6);
        if (s.quatBubbles[i].age >= s.quatBubbles[i].duration) {
          s.quatBubbles.splice(i, 1);
        }
      }

      // Track Room 1 3-second hint on "a" when "qua" is formed but "t" and "a" aren't joined into "ta"
      const room1QuaIds = new Set(room1QuaGroup ? room1QuaGroup.tiles.map((t) => t.id) : []);
      const looseRoom1A =
        s.currentRoom === 1 && hasRoom1Qua && !playerGroup
          ? s.tiles.find(
              (t) =>
                t.char === 'a' &&
                getTileDragZone(t.y, cfg, t.char) === 'room1' &&
                !room1QuaIds.has(t.id)
            ) ?? null
          : null;
      if (isActiveRef.current && outcomeRef.current === 'PLAYING' && !isRewindingMotion) {
        if (looseRoom1A) {
          s.room1NoPlayerTimer += dt;
          if (s.room1NoPlayerTimer >= 3 && !s.hadRoom1NoPlayerHint) {
            s.hadRoom1NoPlayerHint = true;
            soundFX.playHintPop();
          }
        } else {
          s.room1NoPlayerTimer = 0;
          s.hadRoom1NoPlayerHint = false;
        }
      }
      const showRoom1NoPlayerHint = Boolean(
        looseRoom1A && s.room1NoPlayerTimer >= 3 && s.drag?.tileId !== looseRoom1A.id
      );
      s.room1NoPlayerHintAnim +=
        ((showRoom1NoPlayerHint ? 1 : 0) - s.room1NoPlayerHintAnim) * (1 - Math.exp(-10 * dt));

      if (s.taSplitHintTimer > 0) {
        if (playerGroup || s.tacCutscene || s.currentRoom >= 3) {
          s.taSplitHintTimer = 0;
        } else if (isActiveRef.current && outcomeRef.current === 'PLAYING' && !isRewindingMotion) {
          s.taSplitHintTimer = Math.max(0, s.taSplitHintTimer - dt);
        }
      }
      const showTaSplitHint = Boolean(
        !hardcoreModeRef.current &&
          s.taSplitHintTimer > 0 &&
          !playerGroup &&
          !s.tacCutscene &&
          s.currentRoom <= 2
      );
      s.taSplitHintAnim +=
        ((showTaSplitHint ? 1 : 0) - s.taSplitHintAnim) * (1 - Math.exp(-10 * dt));

      // Track Room 3 (old Room 2) 30-second stuck hint prompt
      const q3Eligible =
        s.currentRoom === 3 &&
        !hasRoom3Qua &&
        !s.hasCreatedToSac &&
        !s.hasCreatedRoom3Qua;
      if (isActiveRef.current && outcomeRef.current === 'PLAYING' && !isRewindingMotion) {
        if (q3Eligible) {
          s.room3StuckTimer += dt;
          if (s.q3HintPhase === 'idle' && s.room3StuckTimer >= 30) {
            s.q3HintPhase = 'asking';
            s.hadQ3Hint = true;
            soundFX.playQuestion();
          }
        } else {
          s.room3StuckTimer = 0;
          s.hadQ3Hint = false;
          s.q3HintPhase = 'idle';
          s.q3YesRect = null;
          s.q3NoRect = null;
          s.hoveredQ3Choice = null;
        }
      }

      // Keep doorways from slamming shut onto straddling tiles; locked old doors stay closed
      const anyInDoorway1 = s.tiles.some(
        (t) =>
          !isToneChar(t.char) &&
          t.x + cfg.tileSize > cfg.passageLeft &&
          t.x < cfg.passageRight &&
          t.y + getTileTotalHeight(t.char, cfg) > cfg.room1Bottom + 2 &&
          t.y < cfg.room1Bottom + 14
      );
      const anyInDoorway2 = s.tiles.some(
        (t) =>
          !isToneChar(t.char) &&
          t.x + cfg.tileSize > cfg.passageLeft &&
          t.x < cfg.passageRight &&
          t.y + getTileTotalHeight(t.char, cfg) > cfg.room2Bottom + 2 &&
          t.y < cfg.room2Bottom + 14
      );
      const anyInDoorway3 = s.tiles.some(
        (t) =>
          !isToneChar(t.char) &&
          t.x + cfg.tileSize > cfg.passageLeft &&
          t.x < cfg.passageRight &&
          t.y + getTileTotalHeight(t.char, cfg) > cfg.room3Bottom + 2 &&
          t.y < cfg.room3Bottom + 14
      );
      const discSetForGate = new Set(savedProgressRef.current.discoveredWords ?? []);
      const room1MissingWords = ROOM_WORDS[1].filter((w) => !discSetForGate.has(w));
      const room1FoundCount = ROOM_WORDS[1].length - room1MissingWords.length;
      const room1ExitTargetOpen =
        s.lockedDoor1 ||
        !s.hasShownRoom1GateCutscene ||
        (hardcoreModeRef.current ? room1FoundCount >= 6 : room1FoundCount >= 4);

      // Track Room 1 'q' hint after being blocked by the Room 1-2 gate (no hints in Hardcore mode)
      const inRoom1GateReturn =
        !hardcoreModeRef.current &&
        s.hasShownRoom1GateCutscene &&
        !s.room1GateCutscene &&
        !s.lockedDoor1 &&
        s.currentRoom === 1;
      if (inRoom1GateReturn && isActiveRef.current && outcomeRef.current === 'PLAYING' && !isRewindingMotion) {
        if (room1FoundCount >= 4) {
          if (s.room1GateQHintMode !== 'ready') {
            s.room1GateQHintMode = 'ready';
            s.room1GateQHintText =
              'bạn ghép đủ số từ cần để qua màn 2 rồi. bạn có thể ghép thêm nếu muốn, hoặc đi tiếp...';
            soundFX.playHintPop();
          }
        } else {
          s.room1GateReturnTimer += dt;
          if (s.room1GateReturnTimer >= 10) {
            const missingPair = room1MissingWords.slice(0, 2);
            const missingKey = missingPair.join(', ');
            if (s.room1GateQHintMode !== 'missing' || s.room1GateQMissingKey !== missingKey) {
              const wasNotMissing = s.room1GateQHintMode !== 'missing';
              s.room1GateQHintMode = 'missing';
              s.room1GateQMissingKey = missingKey;
              s.room1GateQHintText = `nếu bạn không biết ghép từ gì thì đây là ý tưởng: (${missingKey})`;
              if (wasNotMissing) {
                soundFX.playHintPop();
              }
            }
          } else {
            s.room1GateQHintMode = 'none';
          }
        }
      }
      const showRoom1GateQHint = Boolean(
        inRoom1GateReturn && s.room1GateQHintMode !== 'none' && s.room1GateQHintText
      );
      s.room1GateQHintAnim +=
        ((showRoom1GateQHint ? 1 : 0) - s.room1GateQHintAnim) * (1 - Math.exp(-10 * dt));
      const l4Door = level4Ref.current;
      const anyInDoorway4 = s.tiles.some(
        (t) =>
          !isToneChar(t.char) &&
          t.x + cfg.tileSize > cfg.passageLeft &&
          t.x < cfg.passageRight &&
          t.y + getTileTotalHeight(t.char, cfg) > cfg.room4Bottom + 2 &&
          t.y < cfg.room4Bottom + 14
      );
      const hasOpenWord = groups.some((g) => g.isMoHornHoi || g.isToiHornSac);
      const door1TargetOpen = !s.lockedDoor1 && (hasRoom1Qua || hasOpenWord || anyInDoorway1);
      const door2TargetOpen = !s.lockedDoor2 && (s.hasCompletedTac || hasOpenWord || anyInDoorway2);
      const door3TargetOpen = !s.lockedDoor3 && (hasRoom3Qua || hasOpenWord || anyInDoorway3);
      const door4TargetOpen = !l4Door.lockedDoor4 && (hasOpenWord || anyInDoorway4);
      if (!isRewindingMotion) {
        if (door1TargetOpen !== s.hadDoor1Open) {
          soundFX.playDoorSlide(door1TargetOpen);
          s.hadDoor1Open = door1TargetOpen;
        }
        if (room1ExitTargetOpen !== s.hadRoom1ExitOpen) {
          soundFX.playDoorSlide(room1ExitTargetOpen);
          s.hadRoom1ExitOpen = room1ExitTargetOpen;
        }
        if (door2TargetOpen !== s.hadDoor2Open) {
          soundFX.playDoorSlide(door2TargetOpen);
          s.hadDoor2Open = door2TargetOpen;
        }
        if (door3TargetOpen !== s.hadDoor3Open) {
          soundFX.playDoorSlide(door3TargetOpen);
          s.hadDoor3Open = door3TargetOpen;
        }
        if (door4TargetOpen !== l4Door.hadDoor4Open) {
          soundFX.playDoorSlide(door4TargetOpen);
          l4Door.hadDoor4Open = door4TargetOpen;
        }
      }

      const animLerp = 1 - Math.exp(-10 * dt);
      s.passageAnim += ((door1TargetOpen ? 1 : 0) - s.passageAnim) * (1 - Math.exp(-7 * dt));
      s.room1ExitAnim += ((room1ExitTargetOpen ? 1 : 0) - s.room1ExitAnim) * (1 - Math.exp(-7 * dt));
      s.passage2Anim += ((door2TargetOpen ? 1 : 0) - s.passage2Anim) * (1 - Math.exp(-7 * dt));
      s.passage3Anim += ((door3TargetOpen ? 1 : 0) - s.passage3Anim) * (1 - Math.exp(-7 * dt));
      l4Door.door4Anim += ((door4TargetOpen ? 1 : 0) - l4Door.door4Anim) * (1 - Math.exp(-7 * dt));

      if (s.tacCutscene) {
        s.tacCutscene.dimAnim = Math.min(1, s.tacCutscene.dimAnim + dt * 4.5);
      }
      if (s.room1GateCutscene) {
        s.room1GateCutscene.dimAnim = Math.min(1, s.room1GateCutscene.dimAnim + dt * 4.5);
      }
      if (s.fadingSpotlights.length > 0) {
        for (let i = s.fadingSpotlights.length - 1; i >= 0; i--) {
          const sp = s.fadingSpotlights[i];
          sp.dimAnim -= dt * 2.4;
          sp.spotRadius += dt * 130;
          if (sp.dimAnim <= 0.01) {
            s.fadingSpotlights.splice(i, 1);
          }
        }
      }
      s.acAnim += ((hasAc ? 1 : 0) - s.acAnim) * animLerp;
      if (s.acAnim < 0.01 && !hasAc) {
        s.acTiles = [];
        s.acFinishedDialogue = false;
        s.acPrevRect = null;
        s.acNextRect = null;
        s.hoveredAcArrow = null;
      }
      if (!isRewindingMotion) {
        s.caTimer = hasCa ? Math.max(0, s.caTimer - dt) : 0;
        s.caSacTimer = hasCaSac ? Math.max(0, s.caSacTimer - dt) : 0;
      }

      const showCaImg = hasCa && s.caTimer > 0;
      s.caAnim += ((showCaImg ? 1 : 0) - s.caAnim) * (1 - Math.exp(-11 * dt));
      if (s.caAnim < 0.01 && !showCaImg) s.caTiles = [];

      const showCaSacImg = hasCaSac && s.caSacTimer > 0;
      s.caSacAnim += ((showCaSacImg ? 1 : 0) - s.caSacAnim) * (1 - Math.exp(-11 * dt));
      if (s.caSacAnim < 0.01 && !showCaSacImg) {
        s.caSacTiles = [];
        s.caSacFishHovered = false;
      }

      if (s.catGrains.length === 0 && s.tuaSacDrops.length === 0 && !hasAnyPoolWater(s.waterPools)) {
        s.sandDragging = false;
      }

      if (s.floorCandy && s.floorCandy.popAnim < 1) {
        s.floorCandy.popAnim = Math.min(1, s.floorCandy.popAnim + dt * 6);
      }

      // Erupt & simulate gravity-driven sand grains capped at MAX_CAT_GRAINS (reusing settled slots when full)
      if (!isRewindingMotion && s.catEmitter) {
        s.catEmitter.timer -= dt;
        s.catEmitter.accum += dt * 560;
        while (s.catEmitter.accum >= 1) {
          s.catEmitter.accum -= 1;
          const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.15;
          const speed = 190 + Math.random() * 245;
          const toneRoll = Math.random();
          const grain: SandGrain = {
            x: s.catEmitter.x + (Math.random() - 0.5) * 30,
            y: s.catEmitter.y + (Math.random() - 0.5) * 10,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            floorY: s.catEmitter.floorY + (Math.random() - 0.5) * 4,
            size: 1.45 + Math.random() * 1.45,
            settled: false,
            tone: toneRoll < 0.32 ? 0 : toneRoll < 0.68 ? 1 : 2,
            zone: s.catEmitter.zone,
          };
          if (s.catGrains.length < MAX_CAT_GRAINS) {
            s.catGrains.push(grain);
          } else {
            let slot = s.catWriteIdx % MAX_CAT_GRAINS;
            for (let probe = 0; probe < 12; probe++) {
              const idx = (s.catWriteIdx + probe) % MAX_CAT_GRAINS;
              if (s.catGrains[idx].settled) {
                slot = idx;
                break;
              }
            }
            s.catGrains[slot] = grain;
            s.catWriteIdx = (slot + 1) % MAX_CAT_GRAINS;
          }
        }
        s.sandActive = true;
        s.sandSorted = false;
        if (s.catEmitter.timer <= 0) {
          s.catEmitter = null;
        }
      }

      if (!isRewindingMotion && s.catGrains.length > 0 && (s.catEmitter !== null || s.sandActive)) {
        const BIN_W = 4;
        const GRAIN_STACK_H = 2.15;
        const COL_OFFSET = 4096;
        const ZONE_SHIFT = 14;
        const COL_MASK = (1 << ZONE_SHIFT) - 1;
        sandBinCounts.clear();
        sandBinTopGrain.clear();

        const zoneBoundsCache = SAND_ZONE_LIST.map((z) => getParticleRoomBounds(z, cfg));

        for (let i = 0; i < s.catGrains.length; i++) {
          const g = s.catGrains[i];
          if (!g.settled) continue;
          const zIdx = SAND_ZONE_INDEX[g.zone];
          const col = Math.round(g.x / BIN_W);
          const key = (zIdx << ZONE_SHIFT) | (col + COL_OFFSET);
          sandBinCounts.set(key, (sandBinCounts.get(key) ?? 0) + 1);
          const prevTop = sandBinTopGrain.get(key);
          if (!prevTop || g.y < prevTop.y) {
            sandBinTopGrain.set(key, g);
          }
        }

        let avalancheChecks = 0;
        let anySandUnsettled = s.catEmitter !== null;
        for (const [key, cnt] of sandBinCounts) {
          if (avalancheChecks > 90) break;
          const zIdx = key >> ZONE_SHIFT;
          const col = (key & COL_MASK) - COL_OFFSET;
          const baseKey = zIdx << ZONE_SHIFT;
          const leftCnt = sandBinCounts.get(baseKey | (col - 1 + COL_OFFSET)) ?? 0;
          const rightCnt = sandBinCounts.get(baseKey | (col + 1 + COL_OFFSET)) ?? 0;
          const zb = zoneBoundsCache[zIdx];
          const minCol = Math.ceil((zb.minX + 2) / BIN_W);
          const maxCol = Math.floor((zb.maxX - 2) / BIN_W);
          let slideDir = 0;
          if (col > minCol && cnt - leftCnt >= 2 && (col >= maxCol || leftCnt <= rightCnt)) {
            slideDir = -1;
          } else if (col < maxCol && cnt - rightCnt >= 2) {
            slideDir = 1;
          }
          if (slideDir !== 0) {
            const topG = sandBinTopGrain.get(key);
            if (topG) {
              topG.settled = false;
              topG.vx = slideDir * (38 + Math.random() * 34);
              topG.vy = -12;
              sandBinCounts.set(key, cnt - 1);
              avalancheChecks++;
              anySandUnsettled = true;
            }
          }
        }

        const vxDrag = Math.exp(-0.85 * dt);
        const tileColliders: { x1: number; y1: number; x2: number; y2: number; zone: DragZone; vx: number; vy: number }[] = [];
        for (let ti = 0; ti < s.tiles.length; ti++) {
          const t = s.tiles[ti];
          if (isToneChar(t.char)) continue;
          const th = getTileTotalHeight(t.char, cfg);
          const tz = getTileDragZone(Math.min(t.y + th - 2, t.y + th * 0.5), cfg, t.char);
          const isHeld = s.drag?.tileId === t.id;
          tileColliders.push({
            x1: t.x,
            y1: t.y,
            x2: t.x + cfg.tileSize,
            y2: t.y + th,
            zone: tz,
            vx: isHeld ? s.dragVelX : (t.flyVx ?? 0),
            vy: isHeld ? s.dragVelY : (t.flyVy ?? 0),
          });
        }

        for (let i = 0; i < s.catGrains.length; i++) {
          const g = s.catGrains[i];
          const zIdx = SAND_ZONE_INDEX[g.zone];
          const baseKey = zIdx << ZONE_SHIFT;

          if (g.settled) {
            const col = Math.round(g.x / BIN_W);
            const cnt = sandBinCounts.get(baseKey | (col + COL_OFFSET)) ?? 1;
            const targetY = g.floorY - Math.max(0, cnt - 1) * GRAIN_STACK_H;
            if (g.y < targetY - 3) {
              g.settled = false;
              anySandUnsettled = true;
            }
            continue;
          }

          anySandUnsettled = true;
          g.vy += 940 * dt;
          g.vx *= vxDrag;
          g.x += g.vx * dt;
          g.y += g.vy * dt;

          const zb = zoneBoundsCache[zIdx];
          const minGx = zb.minX + 1;
          const maxGx = zb.maxX - 1;
          const minGy = zb.minY + 2;
          if (g.x < minGx) {
            g.x = minGx;
            g.vx = Math.abs(g.vx) * 0.45;
          } else if (g.x > maxGx) {
            g.x = maxGx;
            g.vx = -Math.abs(g.vx) * 0.45;
          }
          if (g.y < minGy) {
            g.y = minGy;
            g.vy = Math.abs(g.vy) * 0.25;
          }

          // Collide airborne/rolling sand grains against letter tiles so grains bounce/slide off instead of passing through
          for (let ci = 0; ci < tileColliders.length; ci++) {
            const tc = tileColliders[ci];
            if (tc.zone !== g.zone) continue;
            if (g.x >= tc.x1 && g.x <= tc.x2 && g.y >= tc.y1 && g.y <= tc.y2) {
              const penL = g.x - tc.x1;
              const penR = tc.x2 - g.x;
              const penT = g.y - tc.y1;
              const penB = tc.y2 - g.y;
              const minPen = Math.min(penL, penR, penT, penB);
              if (minPen === penT) {
                g.y = tc.y1 - 0.5;
                g.vy = -Math.max(18, Math.abs(g.vy) * 0.22);
                g.vx += (g.x < (tc.x1 + tc.x2) * 0.5 ? -1 : 1) * (28 + Math.random() * 24) + tc.vx * 0.15;
              } else if (minPen === penL) {
                g.x = tc.x1 - 0.5;
                g.vx = -Math.max(25, Math.abs(g.vx) * 0.45) + tc.vx * 0.25;
              } else if (minPen === penR) {
                g.x = tc.x2 + 0.5;
                g.vx = Math.max(25, Math.abs(g.vx) * 0.45) + tc.vx * 0.25;
              } else {
                g.y = tc.y2 + 0.5;
                g.vy = Math.max(20, Math.abs(g.vy) * 0.25) + tc.vy * 0.2;
              }
            }
          }

          const col = Math.round(g.x / BIN_W);
          const key = baseKey | (col + COL_OFFSET);
          const cnt = sandBinCounts.get(key) ?? 0;
          const surfaceY = g.floorY - cnt * GRAIN_STACK_H;
          if (g.y >= surfaceY) {
            const leftCnt = sandBinCounts.get(baseKey | (col - 1 + COL_OFFSET)) ?? 0;
            const rightCnt = sandBinCounts.get(baseKey | (col + 1 + COL_OFFSET)) ?? 0;
            const minCol = Math.ceil((minGx + 2) / BIN_W);
            const maxCol = Math.floor((maxGx - 2) / BIN_W);

            if (
              col > minCol &&
              cnt - leftCnt >= 1 &&
              (col >= maxCol || leftCnt <= rightCnt) &&
              Math.random() < 0.72
            ) {
              g.y = surfaceY - 0.5;
              g.vx = -42 - Math.random() * 44;
              g.vy = -Math.min(48, Math.abs(g.vy) * 0.16);
            } else if (col < maxCol && cnt - rightCnt >= 1 && Math.random() < 0.72) {
              g.y = surfaceY - 0.5;
              g.vx = 42 + Math.random() * 44;
              g.vy = -Math.min(48, Math.abs(g.vy) * 0.16);
            } else if (g.vy > 95) {
              g.y = surfaceY;
              g.vy = -g.vy * 0.18;
              g.vx *= 0.55;
            } else {
              g.y = surfaceY;
              g.vx = 0;
              g.vy = 0;
              g.settled = true;
              sandBinCounts.set(key, cnt + 1);
            }
          }
        }

        s.sandActive = anySandUnsettled;
        s.sandSorted = true;
      }

      // Emit capped ballistic airborne water droplets from "túa" that merge seamlessly into calm 1D heightfield pools
      if (!isRewindingMotion && s.tuaSacEmitter) {
        s.tuaSacEmitter.timer -= dt;
        s.tuaSacEmitter.accum += dt * 420;
        while (s.tuaSacEmitter.accum >= 1) {
          s.tuaSacEmitter.accum -= 1;
          const isJet = Math.random() < 0.62;
          const spread = isJet ? 1.1 : 2.25;
          const angle = -Math.PI * 0.5 + (Math.random() - 0.5) * spread;
          const speed = isJet ? 290 + Math.random() * 310 : 175 + Math.random() * 260;
          const drop: SandGrain = {
            x: s.tuaSacEmitter.x + (Math.random() - 0.5) * (isJet ? 22 : 42),
            y: s.tuaSacEmitter.y + (Math.random() - 0.5) * 10,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - (isJet ? 85 : 35),
            floorY: s.tuaSacEmitter.floorY,
            size: 1.8 + Math.random() * 1.9,
            settled: false,
            tone: 0,
            zone: s.tuaSacEmitter.zone,
          };
          if (s.tuaSacDrops.length < MAX_AIRBORNE_WATER_DROPS) {
            s.tuaSacDrops.push(drop);
          } else {
            // Directly add volume to the pool if airborne droplet cap is reached
            addWaterVolumeAt(s.waterPools[drop.zone], drop.x, WATER_DROP_VOLUME);
          }
        }
        s.waterActive = true;
        if (s.tuaSacEmitter.timer <= 0) {
          s.tuaSacEmitter = null;
        }
      }

      if (!isRewindingMotion && (s.tuaSacDrops.length > 0 || s.waterActive || hasAnyPoolWater(s.waterPools))) {
        const zoneBoundsCache = SAND_ZONE_LIST.map((z) => getParticleRoomBounds(z, cfg));
        const wAirDrag = Math.exp(-0.28 * dt);

        // Update airborne droplets; absorb immediately into pool on contact with surface (swap-pop removal)
        for (let i = s.tuaSacDrops.length - 1; i >= 0; i--) {
          const d = s.tuaSacDrops[i];
          const zIdx = SAND_ZONE_INDEX[d.zone];
          const zb = zoneBoundsCache[zIdx];
          const pool = s.waterPools[d.zone];

          d.vy += 1180 * dt;
          d.vx *= wAirDrag;
          d.x += d.vx * dt;
          d.y += d.vy * dt;

          const minDx = zb.minX + 1;
          const maxDx = zb.maxX - 1;
          const minDy = zb.minY + 2;
          if (d.x < minDx) {
            d.x = minDx;
            d.vx = Math.abs(d.vx) * 0.3;
          } else if (d.x > maxDx) {
            d.x = maxDx;
            d.vx = -Math.abs(d.vx) * 0.3;
          }
          if (d.y < minDy) {
            d.y = minDy;
            d.vy = Math.abs(d.vy) * 0.22;
          }

          const surfaceY = pool.floorY - getWaterDepthAt(pool, d.x);
          if (d.y >= surfaceY) {
            if (d.tone === 0) {
              addWaterVolumeAt(pool, d.x, WATER_DROP_VOLUME);
            } else {
              const bIdx = Math.max(0, Math.min(pool.heights.length - 1, Math.floor((d.x - pool.minX) / pool.binW)));
              pool.velocities[bIdx] = Math.max(-160, pool.velocities[bIdx] - 18);
              pool.active = true;
            }
            const lastIdx = s.tuaSacDrops.length - 1;
            if (i < lastIdx) {
              s.tuaSacDrops[i] = s.tuaSacDrops[lastIdx];
            }
            s.tuaSacDrops.pop();
          }
        }

        // Rebuild tile dam barriers (blockedEdge & drainBlocked) so letters physically block water & plug the drain slit
        for (let z = 0; z < SAND_ZONE_LIST.length; z++) {
          const pool = s.waterPools[SAND_ZONE_LIST[z]];
          pool.blockedEdge.fill(0);
          pool.drainBlocked = false;
        }
        for (let ti = 0; ti < s.tiles.length; ti++) {
          const t = s.tiles[ti];
          if (isToneChar(t.char)) continue;
          const tTopY = t.y;
          const th = getTileTotalHeight(t.char, cfg);
          const tBotY = t.y + th;
          const tz = getTileDragZone(Math.min(tBotY - 2, t.y + th * 0.5), cfg, t.char);
          const pool = s.waterPools[tz];
          if (!pool || pool.heights.length < 2) continue;
          const tCx = t.x + cfg.tileSize * 0.5;
          const tRightX = t.x + cfg.tileSize;
          const isHeld = s.drag?.tileId === t.id;
          const atDrainCorner =
            pool.maxX - pool.minX >= 300 &&
            tRightX >= pool.maxX - 24 &&
            tBotY >= pool.floorY - 22 &&
            tTopY <= pool.floorY;

          if (atDrainCorner) {
            pool.drainBlocked = true;
          }

          const localD = getWaterDepthAt(pool, tCx);
          const isStandingOnFloor = tBotY >= pool.floorY - 14;
          const blocksFlow =
            isHeld
              ? tBotY >= pool.floorY - Math.max(14, localD + 6) && tTopY <= pool.floorY
              : atDrainCorner ||
                (isStandingOnFloor &&
                  localD < cfg.tileSize * 0.72);

          if (blocksFlow) {
            const minEdge = Math.max(0, Math.floor((t.x + 2 - pool.minX) / pool.binW));
            const maxEdge = Math.min(
              pool.blockedEdge.length - 1,
              Math.floor((tRightX - 2 - pool.minX) / pool.binW)
            );
            for (let ei = minEdge; ei <= maxEdge; ei++) {
              pool.blockedEdge[ei] = 1;
            }
          }
        }

        // Drain room pools gently out the bottom-right channel (if not plugged), then run wave & leveling solver
        let anyPoolActive = s.tuaSacEmitter !== null || s.tuaSacDrops.length > 0;
        for (let z = 0; z < SAND_ZONE_LIST.length; z++) {
          const pool = s.waterPools[SAND_ZONE_LIST[z]];
          if (SAND_ZONE_LIST[z] === 'room3' && drainWaterPool(pool, dt)) {
            anyPoolActive = true;
          }
          if (stepWaterPool(pool, dt)) {
            anyPoolActive = true;
          }
        }

        s.waterActive = anyPoolActive;
      }

      // Advance "quơ" sudden clockwise black silhouette sweep & give room sand/water a light wind gust
      if (!isRewindingMotion && s.quoSwipe) {
        s.quoSwipe.elapsed += dt;
        const prog = s.quoSwipe.elapsed / s.quoSwipe.duration;
        if (prog > 0.25 && prog < 0.8) {
          const gustForce = (220 + Math.random() * 140) * dt;
          let nudgedSand = false;
          for (let i = 0; i < s.catGrains.length; i++) {
            const g = s.catGrains[i];
            if (g.y > s.cameraY && g.y < s.cameraY + VIEW_H && Math.random() < 0.1) {
              g.settled = false;
              g.vx += gustForce;
              g.vy -= 55 * dt;
              nudgedSand = true;
            }
          }
          if (nudgedSand) {
            s.sandActive = true;
            s.sandSorted = false;
          }
          for (let z = 0; z < SAND_ZONE_LIST.length; z++) {
            const zone = SAND_ZONE_LIST[z];
            const pool = s.waterPools[zone];
            if (pool.floorY > s.cameraY && pool.floorY - pool.maxDepth < s.cameraY + VIEW_H) {
              const midX = (pool.minX + pool.maxX) * 0.5;
              const span = (pool.maxX - pool.minX) * 0.45;
              if (displaceWaterAt(pool, midX + (Math.random() - 0.5) * span, 72, 260)) {
                s.waterActive = true;
                if (s.tuaSacDrops.length < MAX_AIRBORNE_WATER_DROPS && Math.random() < 0.35) {
                  const sx = pool.minX + 20 + Math.random() * (pool.maxX - pool.minX - 40);
                  const sh = getWaterDepthAt(pool, sx);
                  if (sh >= 3) {
                    s.tuaSacDrops.push({
                      x: sx,
                      y: pool.floorY - sh - 2,
                      vx: 140 + Math.random() * 140,
                      vy: -(85 + Math.random() * 95),
                      floorY: pool.floorY,
                      size: 1.7 + Math.random() * 1.4,
                      settled: false,
                      tone: 1,
                      zone,
                    });
                  }
                }
              }
            }
          }
        }
        if (s.quoSwipe.elapsed >= s.quoSwipe.duration) {
          s.quoSwipe = null;
        }
      }

      s.quaAnim += ((hasAnyQua ? 1 : 0) - s.quaAnim) * animLerp;
      const showingFirstPersonNotice = Boolean(
        nonTaFirstPerson &&
          s.firstPersonNoticeTimer > 0 &&
          s.firstPersonNoticeWord === nonTaFirstPerson.text
      );
      s.firstPersonNoticeAnim += ((showingFirstPersonNotice ? 1 : 0) - s.firstPersonNoticeAnim) * animLerp;
      const showTauDialogue =
        hasTau && !(showingFirstPersonNotice && s.firstPersonNoticeWord === 'tau');
      s.tauAnim += ((showTauDialogue ? 1 : 0) - s.tauAnim) * animLerp;
      s.auAnim += ((hasAu ? 1 : 0) - s.auAnim) * animLerp;
      s.tuAnim += ((hasTu ? 1 : 0) - s.tuAnim) * animLerp;
      s.aSacAnim += ((hasASac ? 1 : 0) - s.aSacAnim) * animLerp;
      s.oSacAnim += ((hasOSac ? 1 : 0) - s.oSacAnim) * animLerp;
      if (s.oSacTiltTimer > 0) {
        s.oSacTiltTimer = Math.max(0, s.oSacTiltTimer - (hasOSac ? dt : dt * 4.5));
      }
      const targetOSacTilt = hasOSac && s.oSacTiltTimer > 0.35 ? 1 : 0;
      s.oSacTiltAnim += (targetOSacTilt - s.oSacTiltAnim) * (1 - Math.exp(-10 * dt));
      if (s.oSacTiltAnim < 0.005 && !hasOSac) {
        s.oSacTiltAnim = 0;
        s.oSacTileIds.clear();
        s.oSacTiltPivot = null;
      }
      s.taSacAnim += ((hasTaSac ? 1 : 0) - s.taSacAnim) * animLerp;
      s.otAnim += ((hasOt ? 1 : 0) - s.otAnim) * animLerp;
      s.otRedAnim += ((hasOt ? 1 : 0) - s.otRedAnim) * (1 - Math.exp(-8 * dt));
      if (s.otRedAnim < 0.01 && !hasOt) {
        s.otRedTileIds.clear();
        s.otFireTiles = [];
      }

      // Advance & spawn realistic turbulent fire, smoke, and spark particles for "ớt"
      if (hasOt && s.otFireTiles.length > 0 && !isRewindingMotion) {
        s.fireCrackleTimer -= dt;
        if (s.fireCrackleTimer <= 0) {
          s.fireCrackleTimer = 0.22 + Math.random() * 0.35;
          soundFX.playFireCrackle();
        }
        const baseFireTiles = s.otFireTiles.filter((t) => !isToneChar(t.char));
        const refF = baseFireTiles.length > 0 ? baseFireTiles : s.otFireTiles;
        const fMinX = Math.min(...refF.map((t) => t.vx)) - 6;
        const fMaxX = Math.max(...refF.map((t) => t.vx)) + cfg.tileSize + 6;
        const fTopY = Math.min(...refF.map((t) => t.vy - t.z));
        const fBotY = Math.max(...refF.map((t) => t.vy - t.z + cfg.tileSize));
        const fW = Math.max(40, fMaxX - fMinX);

        s.otFireSpawnAccum += dt * 110;
        while (s.otFireSpawnAccum >= 1) {
          s.otFireSpawnAccum -= 1;
          if (s.otFireParticles.length >= 130) break;

          const spawnX = fMinX + Math.random() * fW;
          const centerBias = 1 - Math.abs((spawnX - (fMinX + fW / 2)) / (fW / 2));
          const spawnY = fBotY - 12 - Math.random() * (fBotY - fTopY) * 0.55;
          const roll = Math.random();

          if (roll < 0.68) {
            s.otFireParticles.push({
              kind: 'flame',
              x: spawnX,
              y: spawnY,
              vx: (Math.random() - 0.5) * 28,
              vy: -(68 + Math.random() * 68 + centerBias * 32),
              age: 0,
              life: 0.36 + Math.random() * 0.34 + centerBias * 0.14,
              size: 15 + Math.random() * 14 + centerBias * 6,
              seed: Math.random() * 100,
              front: Math.random() < 0.24,
            });
          } else if (roll < 0.85) {
            s.otFireParticles.push({
              kind: 'spark',
              x: spawnX,
              y: spawnY - 8,
              vx: (Math.random() - 0.5) * 75,
              vy: -(110 + Math.random() * 125),
              age: 0,
              life: 0.45 + Math.random() * 0.45,
              size: 1.5 + Math.random() * 1.6,
              seed: Math.random() * 100,
              front: Math.random() < 0.45,
            });
          } else {
            s.otFireParticles.push({
              kind: 'smoke',
              x: spawnX + (Math.random() - 0.5) * 14,
              y: fTopY - 8 - Math.random() * 12,
              vx: (Math.random() - 0.5) * 22,
              vy: -(42 + Math.random() * 34),
              age: 0,
              life: 0.9 + Math.random() * 0.65,
              size: 18 + Math.random() * 14,
              seed: Math.random() * 100,
              front: false,
            });
          }
        }
      }

      for (let i = s.otFireParticles.length - 1; i >= 0; i--) {
        const p = s.otFireParticles[i];
        p.age += dt;
        if (p.age >= p.life) {
          s.otFireParticles.splice(i, 1);
          continue;
        }
        const curl = Math.sin(timeSec * 8.5 + p.seed + p.y * 0.04) * (p.kind === 'spark' ? 85 : 42);
        p.vx += curl * dt;
        p.vx *= Math.exp(-2.1 * dt);
        if (p.kind === 'flame') {
          p.vy -= 45 * dt;
        } else if (p.kind === 'spark') {
          p.vy += 28 * dt;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }

      if (!isRewindingMotion) {
        s.atCardTimer = hasAt ? Math.max(0, s.atCardTimer - dt) : 0;
      }
      const showAtCardImg = hasAt && s.atCardTimer > 0;
      s.atCardAnim += ((showAtCardImg ? 1 : 0) - s.atCardAnim) * (1 - Math.exp(-11 * dt));
      if (s.atCardAnim < 0.01 && !showAtCardImg) s.atCardTiles = [];

      s.uSacFatAnim += ((hasUSac ? 1 : 0) - s.uSacFatAnim) * (1 - Math.exp(-12 * dt));
      if (s.uSacFatAnim < 0.01 && !hasUSac) {
        s.uSacTileIds.clear();
        s.uSacPair = null;
      }

      s.uaAnim += ((hasUa ? 1 : 0) - s.uaAnim) * animLerp;
      s.uaYellowAnim += ((hasUa ? 1 : 0) - s.uaYellowAnim) * (1 - Math.exp(-8 * dt));
      if (s.uaYellowAnim < 0.01 && !hasUa) s.uaYellowTileIds.clear();

      if (s.utScaleTimer > 0) {
        if (!hasUt) {
          s.utScaleTimer = Math.max(0, s.utScaleTimer - dt * 4.5);
        } else {
          s.utScaleTimer = Math.max(0, s.utScaleTimer - dt);
        }
        const elapsedShrink = 2.4 - s.utScaleTimer;
        let targetUtScale = 1;
        if (hasUt) {
          if (elapsedShrink < 0.24) {
            const p = elapsedShrink / 0.24;
            targetUtScale = 1 - 0.48 * Math.sin(p * Math.PI * 0.5);
          } else if (elapsedShrink < 0.85) {
            targetUtScale = 0.52 + Math.sin(elapsedShrink * 14) * 0.015;
          } else {
            const back = Math.min(1, (elapsedShrink - 0.85) / 1.55);
            targetUtScale = 1 - 0.48 * Math.pow(1 - back, 1.4);
          }
        }
        s.utScale += (targetUtScale - s.utScale) * (1 - Math.exp(-14 * dt));
      } else {
        s.utScale += (1 - s.utScale) * (1 - Math.exp(-10 * dt));
        if (Math.abs(s.utScale - 1) < 0.005) {
          s.utScale = 1;
          if (!hasUt) {
            s.utScaleTileIds.clear();
            s.utScalePivot = null;
          }
        }
      }

      s.toWebAnim += ((hasTo ? 1 : 0) - s.toWebAnim) * (1 - Math.exp(-6.5 * dt));
      s.tuCardsAnim += ((hasTuSac ? 1 : 0) - s.tuCardsAnim) * (1 - Math.exp(-8.5 * dt));
      if (s.tuCardsAnim < 0.01 && !hasTuSac) s.tuCardsList = [];

      s.q3PromptAnim +=
        (((q3Eligible && s.q3HintPhase === 'asking') ? 1 : 0) - s.q3PromptAnim) * animLerp;
      s.q3HintAnim +=
        (((q3Eligible && s.q3HintPhase === 'showing') ? 1 : 0) - s.q3HintAnim) * animLerp;
      s.taHintAnim +=
        (((playerGroup && !s.hasSteeredTa) ? 1 : 0) - s.taHintAnim) * animLerp;

      if (s.quaSacTimer > 0) {
        if (!hasQuaSac) {
          s.quaSacTimer = Math.max(0, s.quaSacTimer - dt * 4.5);
        } else {
          s.quaSacTimer = Math.max(0, s.quaSacTimer - dt);
        }
        const elapsedPop = 2.0 - s.quaSacTimer;
        let targetScale = 1;
        if (hasQuaSac) {
          if (elapsedPop < 0.24) {
            const p = elapsedPop / 0.24;
            targetScale = 1 + 0.68 * Math.sin(p * Math.PI * 0.5);
          } else if (elapsedPop < 0.55) {
            targetScale = 1.66 + Math.sin(elapsedPop * 18) * 0.025;
          } else {
            const back = Math.min(1, (elapsedPop - 0.55) / 1.45);
            targetScale = 1 + 0.66 * Math.pow(1 - back, 1.45);
          }
        }
        s.quaSacScale += (targetScale - s.quaSacScale) * (1 - Math.exp(-14 * dt));
      } else {
        s.quaSacScale += (1 - s.quaSacScale) * (1 - Math.exp(-10 * dt));
        if (Math.abs(s.quaSacScale - 1) < 0.005) {
          s.quaSacScale = 1;
          if (!hasQuaSac) {
            s.quaSacTileIds.clear();
            s.quaSacPivot = null;
          }
        }
      }

      if (s.auRedTimer > 0) {
        if (!hasAu) {
          s.auRedTimer = Math.min(s.auRedTimer, 0.55);
          s.auRedTimer = Math.max(0, s.auRedTimer - dt * 2.8);
        } else {
          s.auRedTimer = Math.max(0, s.auRedTimer - dt);
        }
        if (s.auRedTimer === 0) {
          s.auRedTileIds.clear();
        }
      }

      if (
        outcomeRef.current === 'PLAYING' &&
        !isRewindingMotion &&
        !s.tacCutscene &&
        !s.room1GateCutscene
      ) {
        const playerTiles = playerGroup ? playerGroup.tiles : [];
        let targetVx = 0;
        let targetVy = 0;

        const acLocked = isAcSpotlightLocked();
        const joy = joystickRef?.current;
        const joyMag = joy ? Math.hypot(joy.x, joy.y) : 0;
        const joyDrivingAim = Boolean(hardcoreModeRef.current && s.hcSplitMode);
        if (!acLocked && playerTiles.length >= 2 && joy && joyMag > 0.08 && !joyDrivingAim) {
          const clampedMag = Math.min(1, joyMag);
          const speed = 270 * clampedMag;
          targetVx = (joy.x / joyMag) * speed;
          targetVy = (joy.y / joyMag) * speed;
          s.hasSteeredTa = true;
        } else if (!acLocked && playerTiles.length >= 2 && s.floorSteering && !s.hcAimDragging) {
          const steerCoords = resolvePointerClientCoords(
            s.activePointerType,
            s.steerClientX,
            s.steerClientY
          );
          const local = clientToElementLocal(canvas, steerCoords.clientX, steerCoords.clientY);
          const { scale, offsetX, offsetY } = s.viewTransform;
          const targetWx = (local.x - offsetX) / scale + s.cameraX;
          const targetWy = (local.y - offsetY) / scale + s.cameraY;

          const basePlayer = playerTiles.filter((t) => t.char !== '´');
          const refTiles = basePlayer.length > 0 ? basePlayer : playerTiles;
          const pCx = (refTiles[0].x + refTiles[refTiles.length - 1].x + cfg.tileSize) / 2;
          const pCy = refTiles[0].y + (cfg.tileSize + cfg.tileDepth) / 2;
          const dx = targetWx - pCx;
          const dy = targetWy - pCy;
          const dist = Math.hypot(dx, dy);

          if (dist > 10) {
            const maxSpeed = dist < 34 ? 270 * (dist / 34) : 270;
            targetVx = (dx / dist) * maxSpeed;
            targetVy = (dy / dist) * maxSpeed;
          }
        }

        // Responsive acceleration while steering, smooth momentum glide after releasing
        const isSteering = targetVx !== 0 || targetVy !== 0;
        const velLerp = 1 - Math.exp((isSteering ? -13 : -3.4) * dt);
        s.velX += (targetVx - s.velX) * velLerp;
        s.velY += (targetVy - s.velY) * velLerp;
        if (acLocked || (Math.hypot(s.velX, s.velY) < 2.5 && !isSteering)) {
          s.velX = 0;
          s.velY = 0;
        }

        const playerIds = new Set(playerTiles.map((t) => t.id));
        const tileH = cfg.tileSize + cfg.tileDepth;
        const minRoomX = cfg.roomLeft + 10;
        const maxRoomX = cfg.roomRight - cfg.tileSize - 10;
        const minHallX = cfg.passageLeft + 4;
        const maxHallX = cfg.passageRight - cfg.tileSize - 4;
        const WALL_E = 0.82;
        const BALL_E = 0.86;
        const minDist = cfg.tileSize + 2;
        const SUBSTEPS = 3;
        const subDt = dt / SUBSTEPS;

        const canPlacePlayerWalls = (tryDx: number, tryDy: number): boolean => {
          if (s.tacCutscene || s.room1GateCutscene || acLocked || playerTiles.length < 2) return false;
          const activePlayerTiles = playerTiles.filter((t) => playerIds.has(t.id));
          if (activePlayerTiles.length < 2) return false;

          const door1Passable =
            !s.lockedDoor1 && ((hasRoom1Qua && s.passageAnim > 0.7) || anyInDoorway1);
          const door2Passable =
            !s.lockedDoor2 && ((s.hasCompletedTac && s.passage2Anim > 0.7) || anyInDoorway2);
          const door3Passable =
            !s.lockedDoor3 && ((hasRoom3Qua && s.passage3Anim > 0.7) || anyInDoorway3);
          const door4Passable =
            !l4Door.lockedDoor4 && ((hasOpenWord && l4Door.door4Anim > 0.7) || anyInDoorway4);

          const baseActive = activePlayerTiles.filter((t) => !isToneChar(t.char));

          for (const t of activePlayerTiles) {
            const tileH = isToneChar(t.char)
              ? getTileTopHeight(t.char, cfg)
              : getTileTotalHeight(t.char, cfg);
            const nx = t.x + tryDx;
            const ny = t.y + tryDy;
            const nMaxX = nx + cfg.tileSize;
            const nMaxY = ny + tileH;

            if (nx < cfg.roomLeft + 10 || nMaxX > cfg.roomRight - 10) return false;

            // Stacked tone mark (`´`) floats above its host vowel inside the 2.5D top wall face;
            // let its host vowel enforce room/corridor Y transitions so "tớ" never snags near Room 2/3/4/5 top walls.
            const host = isToneChar(t.char)
              ? baseActive.find(
                  (v) =>
                    isVowelForTone(v.char) &&
                    Math.abs(t.x - v.x) <= 8 &&
                    Math.abs(v.y - TONE_STACK_OFFSET_Y - t.y) <= 10
                )
              : undefined;
            if (host) {
              if (ny < cfg.room1Top - TONE_STACK_OFFSET_Y + 4 || nMaxY > cfg.room5Bottom - 8) {
                return false;
              }
              continue;
            }

            if (ny < cfg.room1Top + 6 || nMaxY > cfg.room5Bottom - 8) return false;

            // Hallway 1 (Room 1 <-> Room 2)
            const inCorridor1 = nMaxY > cfg.room1Bottom && ny < cfg.room2Top;
            if (inCorridor1) {
              if (nx < cfg.passageLeft + 4 || nMaxX > cfg.passageRight - 4) return false;
              if (!door1Passable) {
                if (t.y >= cfg.room1Bottom + 12) {
                  if (ny < cfg.room1Bottom + 16) return false;
                } else {
                  return false;
                }
              }
            }
            // Keep the 2.5D exit wall into Room 2 closed until at least 4/6 Room 1 words are found
            if (!room1ExitTargetOpen && !s.lockedDoor1 && nMaxY > cfg.room2Top - 40) {
              if (t.y + tileH <= cfg.room2Top + 6) return false;
            }

            // Hallway 2 (Room 2 <-> Room 3)
            const inCorridor2 = nMaxY > cfg.room2Bottom && ny < cfg.room3Top;
            if (inCorridor2) {
              if (nx < cfg.passageLeft + 4 || nMaxX > cfg.passageRight - 4) return false;
              if (!door2Passable) {
                if (t.y >= cfg.room2Bottom + 12) {
                  if (ny < cfg.room2Bottom + 16) return false;
                } else {
                  return false;
                }
              }
            }

            // Hallway 3 (Room 3 <-> Room 4)
            const inCorridor3 = nMaxY > cfg.room3Bottom && ny < cfg.room4Top;
            if (inCorridor3) {
              if (nx < cfg.passageLeft + 4 || nMaxX > cfg.passageRight - 4) return false;
              if (!door3Passable) {
                if (t.y >= cfg.room3Bottom + 12) {
                  if (ny < cfg.room3Bottom + 16) return false;
                } else {
                  return false;
                }
              }
            }

            // Hallway 4 (Room 4 <-> Room 5)
            const inCorridor4 = nMaxY > cfg.room4Bottom && ny < cfg.room5Top;
            if (inCorridor4) {
              if (nx < cfg.passageLeft + 4 || nMaxX > cfg.passageRight - 4) return false;
              if (!door4Passable) {
                if (t.y >= cfg.room4Bottom + 12) {
                  if (ny < cfg.room4Bottom + 16) return false;
                } else {
                  return false;
                }
              }
            }
          }

          return true;
        };

        const getPlayerWallViolation = (tryDx: number, tryDy: number): number => {
          const activePlayerTiles = playerTiles.filter((t) => playerIds.has(t.id));
          if (activePlayerTiles.length < 2) return 0;

          const door1Passable =
            !s.lockedDoor1 && ((hasRoom1Qua && s.passageAnim > 0.7) || anyInDoorway1);
          const door2Passable =
            !s.lockedDoor2 && ((s.hasCompletedTac && s.passage2Anim > 0.7) || anyInDoorway2);
          const door3Passable =
            !s.lockedDoor3 && ((hasRoom3Qua && s.passage3Anim > 0.7) || anyInDoorway3);
          const door4Passable =
            !l4Door.lockedDoor4 && ((hasOpenWord && l4Door.door4Anim > 0.7) || anyInDoorway4);
          const baseActive = activePlayerTiles.filter((t) => !isToneChar(t.char));

          let viol = 0;
          for (const t of activePlayerTiles) {
            const tH = isToneChar(t.char)
              ? getTileTopHeight(t.char, cfg)
              : getTileTotalHeight(t.char, cfg);
            const nx = t.x + tryDx;
            const ny = t.y + tryDy;
            const nMaxX = nx + cfg.tileSize;
            const nMaxY = ny + tH;

            if (nx < cfg.roomLeft + 10) viol += cfg.roomLeft + 10 - nx;
            if (nMaxX > cfg.roomRight - 10) viol += nMaxX - (cfg.roomRight - 10);

            const host = isToneChar(t.char)
              ? baseActive.find(
                  (v) =>
                    isVowelForTone(v.char) &&
                    Math.abs(t.x - v.x) <= 8 &&
                    Math.abs(v.y - TONE_STACK_OFFSET_Y - t.y) <= 10
                )
              : undefined;
            if (host) {
              const minTY = cfg.room1Top - TONE_STACK_OFFSET_Y + 4;
              if (ny < minTY) viol += minTY - ny;
              if (nMaxY > cfg.room5Bottom - 8) viol += nMaxY - (cfg.room5Bottom - 8);
              continue;
            }

            if (ny < cfg.room1Top + 6) viol += cfg.room1Top + 6 - ny;
            if (nMaxY > cfg.room5Bottom - 8) viol += nMaxY - (cfg.room5Bottom - 8);

            const corridors = [
              { top: cfg.room1Bottom, bot: cfg.room2Top, open: door1Passable },
              { top: cfg.room2Bottom, bot: cfg.room3Top, open: door2Passable },
              { top: cfg.room3Bottom, bot: cfg.room4Top, open: door3Passable },
              { top: cfg.room4Bottom, bot: cfg.room5Top, open: door4Passable },
            ];
            for (const c of corridors) {
              if (nMaxY > c.top && ny < c.bot) {
                const leftPen = Math.max(0, cfg.passageLeft + 4 - nx);
                const rightPen = Math.max(0, nMaxX - (cfg.passageRight - 4));
                const horzPen = leftPen + rightPen;
                if (horzPen > 0) {
                  const vertPen = t.y >= c.top + 12 ? c.bot - ny : nMaxY - c.top;
                  viol += Math.min(horzPen, Math.max(0.1, vertPen));
                }
                if (!c.open) {
                  if (t.y >= c.top + 12) {
                    if (ny < c.top + 16) viol += c.top + 16 - ny;
                  } else {
                    viol += Math.max(0.1, nMaxY - c.top);
                  }
                }
              }
            }
            if (!room1ExitTargetOpen && !s.lockedDoor1 && nMaxY > cfg.room2Top - 40) {
              if (t.y + tH <= cfg.room2Top + 6) {
                viol += Math.max(0.1, nMaxY - (cfg.room2Top - 40));
              }
            }
          }
          return viol;
        };

        const tileZones = new Map<string, DragZone>();
        for (const t of s.tiles) {
          tileZones.set(t.id, getTileDragZone(t.y, cfg, t.char));
        }

        const clampBilliardWalls = (t: LetterTile, zone: DragZone) => {
          const b = getZoneBounds(zone, cfg, t.char);
          let bounceSpeed = 0;
          if (t.x < b.minX) {
            t.x = b.minX;
            bounceSpeed = Math.max(bounceSpeed, Math.abs(t.flyVx ?? 0));
            t.flyVx = Math.abs(t.flyVx ?? 0) * WALL_E;
          } else if (t.x > b.maxX) {
            t.x = b.maxX;
            bounceSpeed = Math.max(bounceSpeed, Math.abs(t.flyVx ?? 0));
            t.flyVx = -Math.abs(t.flyVx ?? 0) * WALL_E;
          }
          if (t.y < b.minY) {
            t.y = b.minY;
            bounceSpeed = Math.max(bounceSpeed, Math.abs(t.flyVy ?? 0));
            t.flyVy = Math.abs(t.flyVy ?? 0) * WALL_E;
          } else if (t.y > b.maxY) {
            t.y = b.maxY;
            bounceSpeed = Math.max(bounceSpeed, Math.abs(t.flyVy ?? 0));
            t.flyVy = -Math.abs(t.flyVy ?? 0) * WALL_E;
          }
          if (bounceSpeed > 18 && now - s.lastWallSoundAt > 60) {
            s.lastWallSoundAt = now;
            soundFX.playWallBounce(bounceSpeed);
          }
        };

        const getPairCollision = (a: LetterTile, b: LetterTile) => {
          const fatA = s.uSacTileIds.has(a.id) ? s.uSacFatAnim : 0;
          const fatB = s.uSacTileIds.has(b.id) ? s.uSacFatAnim : 0;
          const wA = cfg.tileSize * (1 + fatA * 0.34);
          const wB = cfg.tileSize * (1 + fatB * 0.34);
          const hA = getTileTopHeight(a.char, cfg) * (1 + fatA * 0.3);
          const hB = getTileTopHeight(b.char, cfg) * (1 + fatB * 0.3);

          const aCx = a.x + cfg.tileSize / 2;
          const aCy = a.y + getTileTopHeight(a.char, cfg) / 2;
          const bCx = b.x + cfg.tileSize / 2;
          const bCy = b.y + getTileTopHeight(b.char, cfg) / 2;
          const dx = bCx - aCx;
          const dy = bCy - aCy;

          // If either tile is plump round "ú", use true elliptical / circular shape collision
          if (fatA > 0.25 || fatB > 0.25) {
            const rx = (wA + wB) / 2;
            const ry = (hA + hB) / 2;
            const normDist = Math.hypot(dx / rx, dy / ry);
            if (normDist >= 1) return null;
            if (normDist < 0.001) return { nx: 1, ny: 0, overlap: rx };
            const ux = dx / (rx * rx);
            const uy = dy / (ry * ry);
            const uMag = Math.hypot(ux, uy) || 1;
            const overlap = (1 - normDist) * Math.min(rx, ry);
            return { nx: ux / uMag, ny: uy / uMag, overlap };
          }

          const reqX = (wA + wB) / 2 + 1;
          const reqY = (hA + hB) / 2;
          const overlapX = reqX - Math.abs(dx);
          const overlapY = reqY - Math.abs(dy);
          if (overlapX <= 0 || overlapY <= 0) return null;

          let nx = 0;
          let ny = 0;
          let overlap = 0;
          if (overlapX < 14 && overlapY < 14) {
            const sx = dx >= 0 ? 1 : -1;
            const sy = dy >= 0 ? 1 : -1;
            const cx = sx * overlapY;
            const cy = sy * overlapX;
            const mag = Math.hypot(cx, cy) || 1;
            nx = cx / mag;
            ny = cy / mag;
            overlap = Math.min(overlapX, overlapY);
          } else if (overlapX < overlapY) {
            nx = dx >= 0 ? 1 : -1;
            overlap = overlapX;
          } else {
            ny = dy >= 0 ? 1 : -1;
            overlap = overlapY;
          }
          return { nx, ny, overlap };
        };

        const trackStartTile = playerTiles[0];
        const prevPlayerX = trackStartTile ? trackStartTile.x : 0;
        const prevPlayerY = trackStartTile ? trackStartTile.y : 0;

        if (s.aSacPanic) {
          if (
            !hasASac ||
            s.drag?.tileId === s.aSacPanic.aId ||
            s.drag?.tileId === s.aSacPanic.toneId
          ) {
            s.aSacPanic = null;
          }
        }

        const panicIds = s.aSacPanic
          ? new Set([s.aSacPanic.aId, s.aSacPanic.toneId])
          : null;

        for (let stepIdx = 0; stepIdx < SUBSTEPS; stepIdx++) {
          if ((s.velX !== 0 || s.velY !== 0) && playerIds.size >= 2) {
            const taDx = s.velX * subDt;
            const taDy = s.velY * subDt;
            const baseViol = !canPlacePlayerWalls(0, 0) ? getPlayerWallViolation(0, 0) : 0;
            if (taDx !== 0) {
              let appliedDx = 0;
              if (canPlacePlayerWalls(taDx, 0)) {
                appliedDx = taDx;
              } else if (canPlacePlayerWalls(taDx * 0.5, 0)) {
                appliedDx = taDx * 0.5;
              } else if (canPlacePlayerWalls(taDx * 0.25, 0)) {
                appliedDx = taDx * 0.25;
              } else if (baseViol > 0 && getPlayerWallViolation(taDx, 0) < baseViol) {
                appliedDx = taDx;
              }
              if (appliedDx !== 0) {
                playerTiles.forEach((t) => {
                  if (playerIds.has(t.id)) t.x += appliedDx;
                });
                s.playerWallBlockedX = false;
              } else {
                const preSpeedX = Math.abs(s.velX);
                if (!s.playerWallBlockedX && preSpeedX > 45) {
                  soundFX.playPlayerWallBump(preSpeedX);
                  s.playerWallBlockedX = true;
                }
                s.velX = 0;
              }
            } else {
              s.playerWallBlockedX = false;
            }
            if (taDy !== 0) {
              let appliedDy = 0;
              if (canPlacePlayerWalls(0, taDy)) {
                appliedDy = taDy;
              } else if (canPlacePlayerWalls(0, taDy * 0.5)) {
                appliedDy = taDy * 0.5;
              } else if (canPlacePlayerWalls(0, taDy * 0.25)) {
                appliedDy = taDy * 0.25;
              } else if (baseViol > 0 && getPlayerWallViolation(0, taDy) < baseViol) {
                appliedDy = taDy;
              }
              if (appliedDy !== 0) {
                playerTiles.forEach((t) => {
                  if (playerIds.has(t.id)) t.y += appliedDy;
                });
                s.playerWallBlockedY = false;
              } else {
                const preSpeedY = Math.abs(s.velY);
                if (!s.playerWallBlockedY && preSpeedY > 45) {
                  soundFX.playPlayerWallBump(preSpeedY);
                  s.playerWallBlockedY = true;
                }
                s.velY = 0;
              }
            } else {
              s.playerWallBlockedY = false;
            }
          } else {
            s.playerWallBlockedX = false;
            s.playerWallBlockedY = false;
          }

          if (s.aSacPanic) {
            const aT = s.tiles.find((t) => t.id === s.aSacPanic?.aId);
            const toneT = s.tiles.find((t) => t.id === s.aSacPanic?.toneId);
            if (aT && toneT) {
              const aZone = tileZones.get(aT.id) ?? 'room1';
              const aB = getZoneBounds(aZone, cfg, aT.char);
              const toneMinY = getZoneBounds(aZone, cfg, toneT.char).minY + TONE_STACK_OFFSET_Y;
              const minCombinedY = Math.max(aB.minY, toneMinY);

              aT.x += s.aSacPanic.vx * subDt;
              aT.y += s.aSacPanic.vy * subDt;

              let bouncedWall = false;
              if (aT.x < aB.minX) {
                aT.x = aB.minX;
                s.aSacPanic.vx = Math.abs(s.aSacPanic.vx);
                bouncedWall = true;
              } else if (aT.x > aB.maxX) {
                aT.x = aB.maxX;
                s.aSacPanic.vx = -Math.abs(s.aSacPanic.vx);
                bouncedWall = true;
              }
              if (aT.y < minCombinedY) {
                aT.y = minCombinedY;
                s.aSacPanic.vy = Math.abs(s.aSacPanic.vy);
                bouncedWall = true;
              } else if (aT.y > aB.maxY) {
                aT.y = aB.maxY;
                s.aSacPanic.vy = -Math.abs(s.aSacPanic.vy);
                bouncedWall = true;
              }
              if (bouncedWall && now - s.lastWallSoundAt > 65) {
                s.lastWallSoundAt = now;
                soundFX.playWallBounce(420);
              }

              toneT.x = aT.x;
              toneT.y = aT.y - TONE_STACK_OFFSET_Y;
              const hop = 4 + Math.abs(Math.sin(timeSec * 20)) * 6;
              aT.z = hop;
              toneT.z = hop;
              aT.flyVx = 0;
              aT.flyVy = 0;
              toneT.flyVx = 0;
              toneT.flyVy = 0;

              for (const other of s.tiles) {
                if (other.id === aT.id || other.id === toneT.id || other.id === s.drag?.tileId) {
                  continue;
                }
                const hit = getPairCollision(aT, other) ?? getPairCollision(toneT, other);
                if (!hit) continue;
                const { nx, ny, overlap } = hit;
                const otherIsPlayer = playerIds.has(other.id);

                if (otherIsPlayer) {
                  aT.x -= nx * overlap;
                  aT.y -= ny * overlap;
                } else {
                  aT.x -= nx * overlap * 0.55;
                  aT.y -= ny * overlap * 0.55;
                  other.x += nx * overlap * 0.45;
                  other.y += ny * overlap * 0.45;
                  clampBilliardWalls(other, tileZones.get(other.id) ?? 'room1');
                }
                aT.x = Math.max(aB.minX, Math.min(aB.maxX, aT.x));
                aT.y = Math.max(minCombinedY, Math.min(aB.maxY, aT.y));
                toneT.x = aT.x;
                toneT.y = aT.y - TONE_STACK_OFFSET_Y;

                const oVx = otherIsPlayer ? s.velX : other.flyVx ?? 0;
                const oVy = otherIsPlayer ? s.velY : other.flyVy ?? 0;
                const rvx = oVx - s.aSacPanic.vx;
                const rvy = oVy - s.aSacPanic.vy;
                const velN = rvx * nx + rvy * ny;
                if (velN < 0) {
                  s.aSacPanic.vx -= 1.65 * (-velN) * nx;
                  s.aSacPanic.vy -= 1.65 * (-velN) * ny;
                  const pSpeed = Math.hypot(s.aSacPanic.vx, s.aSacPanic.vy) || 1;
                  s.aSacPanic.vx = (s.aSacPanic.vx / pSpeed) * 420;
                  s.aSacPanic.vy = (s.aSacPanic.vy / pSpeed) * 420;
                  if (!otherIsPlayer) {
                    other.flyVx = oVx - 0.9 * velN * nx;
                    other.flyVy = oVy - 0.9 * velN * ny;
                    other.z = Math.max(other.z, 6);
                  }
                  if (now - s.lastHitSoundAt > 55) {
                    s.lastHitSoundAt = now;
                    soundFX.playBilliardHit(Math.abs(velN));
                  }
                }
              }
            }
          }

          for (const t of s.tiles) {
            if (playerIds.has(t.id) || t.id === s.drag?.tileId || panicIds?.has(t.id)) {
              t.flyVx = 0;
              t.flyVy = 0;
              continue;
            }
            const vx = t.flyVx ?? 0;
            const vy = t.flyVy ?? 0;
            if (vx !== 0 || vy !== 0) {
              t.x += vx * subDt;
              t.y += vy * subDt;
              clampBilliardWalls(t, tileZones.get(t.id) ?? 'room1');
            }
          }

          const playerInHallwayGlobal = playerTiles.some((t) => {
            const z = tileZones.get(t.id) ?? 'room1';
            return z === 'hallway' || z === 'hallway2' || z === 'hallway3' || z === 'hallway4';
          });
          const peeledObsIds = new Set<string>();
          const peeledThisSubstepIds = new Set<string>();

          // Dedicated Hardcore obstacle-peeler pass (runs BEFORE general pair collisions so a grazed
          // neighbor tile never kicks the obstacle away before the outer edge letter can peel off).
          const peelUp = hcPeelDirRef.current === 'up';
          const movingInPeelDir = peelUp ? s.velY < -1 : s.velY > 1;
          if (
            hardcoreModeRef.current &&
            playerIds.size >= 2 &&
            !s.tacCutscene &&
            !s.room1GateCutscene &&
            !playerInHallwayGlobal &&
            movingInPeelDir
          ) {
            for (const obsTile of s.tiles) {
              if (playerIds.size < 2) break;
              if (
                playerIds.has(obsTile.id) ||
                peeledThisSubstepIds.has(obsTile.id) ||
                obsTile.id === s.drag?.tileId ||
                panicIds?.has(obsTile.id) ||
                isToneChar(obsTile.char)
              ) {
                continue;
              }
              if (
                s.tacEjectImmuneTimer > 0 &&
                s.tacEjectImmuneIds.has(obsTile.id)
              ) {
                continue;
              }
              if (Math.hypot(obsTile.flyVx ?? 0, obsTile.flyVy ?? 0) >= 380) {
                continue;
              }

              const pBase = playerTiles
                .filter((pt) => playerIds.has(pt.id) && !isToneChar(pt.char))
                .sort((u, v) => u.x - v.x);
              if (pBase.length < 2) break;

              // Find which base tile of the player word has the largest horizontal overlap with obsTile
              let bestIdx = -1;
              let bestOverlap = 0;
              let secondOverlap = 0;
              for (let k = 0; k < pBase.length; k++) {
                const pt = pBase[k];
                const ov =
                  Math.min(pt.x + cfg.tileSize, obsTile.x + cfg.tileSize) -
                  Math.max(pt.x, obsTile.x);
                if (ov > bestOverlap) {
                  secondOverlap = bestOverlap;
                  bestOverlap = ov;
                  bestIdx = k;
                } else if (ov > secondOverlap) {
                  secondOverlap = ov;
                }
              }

              const isOuterEdge = bestIdx === 0 || bestIdx === pBase.length - 1;
              if (!isOuterEdge || bestOverlap < 10 || bestOverlap <= secondOverlap + 2) {
                continue;
              }

              const pTile = pBase[bestIdx];
              const obsHit = getPairCollision(pTile, obsTile);
              if (!obsHit) continue;

              const obsH = getTileTopHeight(obsTile.char, cfg);
              const pH = getTileTopHeight(pTile.char, cfg);
              const obsCx = obsTile.x + cfg.tileSize * 0.5;
              const obsCy = obsTile.y + obsH * 0.5;
              const pCx = pTile.x + cfg.tileSize * 0.5;
              const pCy = pTile.y + pH * 0.5;
              const inFront = peelUp ? obsCy < pCy - 2 : obsCy > pCy + 2;
              const notSideGraze =
                bestOverlap >= 14 || Math.abs(obsCy - pCy) >= Math.abs(obsCx - pCx) * 0.5;
              if (!inFront || !notSideGraze) continue;

              const peeledIds = new Set<string>([pTile.id]);
              for (const pt of playerTiles) {
                if (
                  playerIds.has(pt.id) &&
                  isToneChar(pt.char) &&
                  Math.abs(pt.x - pTile.x) <= 10 &&
                  Math.abs(pTile.y - TONE_STACK_OFFSET_Y - pt.y) <= 14
                ) {
                  peeledIds.add(pt.id);
                }
              }
              for (const pid of peeledIds) {
                playerIds.delete(pid);
                peeledThisSubstepIds.add(pid);
              }

              const newPy = peelUp
                ? Math.max(obsTile.y + obsH + 2, pTile.y + 10)
                : Math.min(obsTile.y - pH - 2, pTile.y - 10);
              const deltaPy = newPy - pTile.y;
              for (const pid of peeledIds) {
                const live = s.tiles.find((t) => t.id === pid);
                if (live) {
                  live.y += deltaPy;
                  live.flyVx = 0;
                  live.flyVy = peelUp ? 110 : -110;
                  live.z = Math.max(live.z, 8);
                  live.scale = 1.12;
                  clampBilliardWalls(live, tileZones.get(live.id) ?? 'room1');
                }
              }

              const nudgeY = peelUp ? -4 : 4;
              if (playerIds.size >= 2 && canPlacePlayerWalls(0, nudgeY)) {
                playerTiles.forEach((pt) => {
                  if (playerIds.has(pt.id)) pt.y += nudgeY;
                });
              } else if (playerIds.size === 1) {
                // Remaining unblocked tile keeps a short forward inertia glide instead of stopping dead
                const rawVx = s.velX * 0.7;
                const rawVy = s.velY * 0.7;
                const minGlide = 95;
                const maxGlide = 155;
                const rawMag = Math.hypot(rawVx, rawVy);
                let glideVx = rawVx;
                let glideVy = rawVy;
                if (rawMag < minGlide) {
                  const dirY = peelUp ? -1 : 1;
                  const scale = rawMag > 1 ? minGlide / rawMag : 0;
                  glideVx = rawMag > 1 ? rawVx * scale : 0;
                  glideVy = rawMag > 1 ? rawVy * scale : dirY * minGlide;
                } else if (rawMag > maxGlide) {
                  const scale = maxGlide / rawMag;
                  glideVx = rawVx * scale;
                  glideVy = rawVy * scale;
                }
                for (const pt of playerTiles) {
                  if (!playerIds.has(pt.id)) continue;
                  const live = s.tiles.find((t) => t.id === pt.id);
                  if (live) {
                    live.y += nudgeY;
                    live.flyVx = glideVx;
                    live.flyVy = glideVy;
                    clampBilliardWalls(live, tileZones.get(live.id) ?? 'room1');
                  }
                  playerIds.delete(pt.id);
                  peeledThisSubstepIds.add(pt.id);
                }
                s.velX = 0;
                s.velY = 0;
                s.floorSteering = false;
                s.activePointerId = null;
              }

              // Keep obstacle firmly anchored during peel so it never flies off
              obsTile.flyVx = 0;
              obsTile.flyVy = 0;
              obsTile.z = 0;
              peeledObsIds.add(obsTile.id);

              s.hcShootImmune = { tileId: pTile.id, timer: 0.9 };
              if (
                s.hcMagnetTarget &&
                (peeledIds.has(s.hcMagnetTarget.tileId) ||
                  peeledIds.has(s.hcMagnetTarget.anchorId) ||
                  s.hcMagnetTarget.tileId === obsTile.id ||
                  s.hcMagnetTarget.anchorId === obsTile.id)
              ) {
                s.hcMagnetTarget = null;
              }
              soundFX.playSplitPlayer();
            }
          }

          for (let i = 0; i < s.tiles.length; i++) {
            const a = s.tiles[i];
            if (a.id === s.drag?.tileId || panicIds?.has(a.id)) continue;
            const aInPlayer = playerIds.has(a.id);

            for (let j = i + 1; j < s.tiles.length; j++) {
              const b = s.tiles[j];
              if (b.id === s.drag?.tileId || panicIds?.has(b.id)) continue;
              const bInPlayer = playerIds.has(b.id);
              if (aInPlayer && bInPlayer) continue;
              if (
                (aInPlayer && (peeledObsIds.has(b.id) || peeledThisSubstepIds.has(b.id))) ||
                (bInPlayer && (peeledObsIds.has(a.id) || peeledThisSubstepIds.has(a.id)))
              ) {
                continue;
              }
              if (
                s.tacEjectImmuneTimer > 0 &&
                ((s.tacEjectImmuneIds.has(a.id) && bInPlayer) ||
                  (s.tacEjectImmuneIds.has(b.id) && aInPlayer))
              ) {
                continue;
              }

              // If a fast thrown/launched block strikes "ta"/"tớ", allow splitting "ta"/"tớ" apart (except mid-hallway)
              const playerInHallway = playerInHallwayGlobal;
              const aFlySpeed = Math.hypot(a.flyVx ?? 0, a.flyVy ?? 0);
              const bFlySpeed = Math.hypot(b.flyVx ?? 0, b.flyVy ?? 0);
              const splitPlayerByB = aInPlayer && !playerInHallway && bFlySpeed >= 380;
              const splitPlayerByA = bInPlayer && !playerInHallway && aFlySpeed >= 380;

              const aSolid = aInPlayer && !splitPlayerByB;
              const bSolid = bInPlayer && !splitPlayerByA;

              const kickVx = s.velX * 1.1;
              const kickVy = s.velY * 1.1;
              const avx = aInPlayer ? (splitPlayerByB ? s.velX : kickVx) : a.flyVx ?? 0;
              const avy = aInPlayer ? (splitPlayerByB ? s.velY : kickVy) : a.flyVy ?? 0;
              const bvx = bInPlayer ? (splitPlayerByA ? s.velX : kickVx) : b.flyVx ?? 0;
              const bvy = bInPlayer ? (splitPlayerByA ? s.velY : kickVy) : b.flyVy ?? 0;
              if (avx === 0 && avy === 0 && bvx === 0 && bvy === 0) continue;

              const hit = getPairCollision(a, b);
              if (!hit) continue;
              const { nx, ny, overlap } = hit;

              if (aSolid) {
                b.x += nx * overlap;
                b.y += ny * overlap;
                clampBilliardWalls(b, tileZones.get(b.id) ?? 'room1');
                const remHit = getPairCollision(a, b);
                if (remHit && remHit.overlap > 0.5) {
                  const rx = -remHit.nx * remHit.overlap;
                  const ry = -remHit.ny * remHit.overlap;
                  const ax = canPlacePlayerWalls(rx, 0)
                    ? rx
                    : canPlacePlayerWalls(rx * 0.5, 0)
                      ? rx * 0.5
                      : canPlacePlayerWalls(rx * 0.25, 0)
                        ? rx * 0.25
                        : 0;
                  if (ax !== 0) {
                    playerTiles.forEach((t) => {
                      if (playerIds.has(t.id)) t.x += ax;
                    });
                  }
                  const ay = canPlacePlayerWalls(0, ry)
                    ? ry
                    : canPlacePlayerWalls(0, ry * 0.5)
                      ? ry * 0.5
                      : canPlacePlayerWalls(0, ry * 0.25)
                        ? ry * 0.25
                        : 0;
                  if (ay !== 0) {
                    playerTiles.forEach((t) => {
                      if (playerIds.has(t.id)) t.y += ay;
                    });
                  }
                }
              } else if (bSolid) {
                a.x -= nx * overlap;
                a.y -= ny * overlap;
                clampBilliardWalls(a, tileZones.get(a.id) ?? 'room1');
                const remHit = getPairCollision(a, b);
                if (remHit && remHit.overlap > 0.5) {
                  const rx = remHit.nx * remHit.overlap;
                  const ry = remHit.ny * remHit.overlap;
                  const ax = canPlacePlayerWalls(rx, 0)
                    ? rx
                    : canPlacePlayerWalls(rx * 0.5, 0)
                      ? rx * 0.5
                      : canPlacePlayerWalls(rx * 0.25, 0)
                        ? rx * 0.25
                        : 0;
                  if (ax !== 0) {
                    playerTiles.forEach((t) => {
                      if (playerIds.has(t.id)) t.x += ax;
                    });
                  }
                  const ay = canPlacePlayerWalls(0, ry)
                    ? ry
                    : canPlacePlayerWalls(0, ry * 0.5)
                      ? ry * 0.5
                      : canPlacePlayerWalls(0, ry * 0.25)
                        ? ry * 0.25
                        : 0;
                  if (ay !== 0) {
                    playerTiles.forEach((t) => {
                      if (playerIds.has(t.id)) t.y += ay;
                    });
                  }
                }
              } else {
                a.x -= nx * overlap * 0.5;
                a.y -= ny * overlap * 0.5;
                b.x += nx * overlap * 0.5;
                b.y += ny * overlap * 0.5;
                clampBilliardWalls(a, tileZones.get(a.id) ?? 'room1');
                clampBilliardWalls(b, tileZones.get(b.id) ?? 'room1');
                // If clamping one tile into a wall/corner kept them overlapped, push the other tile out immediately
                const remHit = getPairCollision(a, b);
                if (remHit && remHit.overlap > 0.25) {
                  a.x -= remHit.nx * remHit.overlap;
                  a.y -= remHit.ny * remHit.overlap;
                  clampBilliardWalls(a, tileZones.get(a.id) ?? 'room1');
                  const remHit2 = getPairCollision(a, b);
                  if (remHit2 && remHit2.overlap > 0.25) {
                    b.x += remHit2.nx * remHit2.overlap;
                    b.y += remHit2.ny * remHit2.overlap;
                    clampBilliardWalls(b, tileZones.get(b.id) ?? 'room1');
                  }
                }
              }

              const rvx = bvx - avx;
              const rvy = bvy - avy;
              const velAlongNormal = rvx * nx + rvy * ny;
              const isHcImmunePair = Boolean(
                s.hcShootImmune &&
                  (a.id === s.hcShootImmune.tileId || b.id === s.hcShootImmune.tileId)
              );

              // In Hardcore mode, touching ANY compatible tile with the first-person word can auto-snap it into a word!
              if (
                hardcoreModeRef.current &&
                !isHcImmunePair &&
                !s.tacCutscene &&
                !panicIds?.has(a.id) &&
                !panicIds?.has(b.id) &&
                (aSolid || bSolid) &&
                Math.abs(nx) >= Math.abs(ny)
              ) {
                const otherTile = aSolid ? b : a;
                const otherZone = tileZones.get(otherTile.id) ?? 'room1';
                const pZone = playerTiles[0] ? (tileZones.get(playerTiles[0].id) ?? 'room1') : otherZone;
                if (otherZone === pZone) {
                  const zoneTiles = s.tiles.filter(
                    (zt) => (tileZones.get(zt.id) ?? 'room1') === otherZone
                  );
                  const snap = findSnapCandidate(
                    otherTile.id,
                    otherTile.x,
                    otherTile.y,
                    zoneTiles,
                    cfg,
                    otherZone
                  );
                  if (
                    snap &&
                    (snap.kind === 'attach' ||
                      snap.kind === 'stackTop' ||
                      snap.kind === 'stackBottom')
                  ) {
                    const previewTiles = zoneTiles.map((t) =>
                      t.id === otherTile.id ? { ...t, x: snap.x, y: snap.y } : t
                    );
                    const previewGroups = computeWordGroups(previewTiles, cfg, null);
                    const formed = previewGroups.find((g) =>
                      g.tiles.some((t) => t.id === otherTile.id)
                    );
                    if (formed?.isWord) {
                      otherTile.x = snap.x;
                      otherTile.y = snap.y;
                      otherTile.z = 0;
                      otherTile.targetZ = 0;
                      otherTile.scale = 1.1;
                      for (const ft of formed.tiles) {
                        const live = s.tiles.find((t) => t.id === ft.id);
                        if (live) {
                          live.flyVx = 0;
                          live.flyVy = 0;
                        }
                      }
                      if (snap.kind === 'stackTop' || snap.kind === 'stackBottom') {
                        soundFX.playSnapTone();
                      } else {
                        soundFX.playDrop(true);
                      }
                      continue;
                    }
                  }
                }
              }

              if (velAlongNormal < 0) {
                if (aSolid) {
                  // Realistic inelastic push when player walks into a tile (prevents wall slingshot back onto player)
                  b.flyVx = bvx - 1.08 * velAlongNormal * nx;
                  b.flyVy = bvy - 1.08 * velAlongNormal * ny;
                  if (Math.abs(velAlongNormal) > 80) {
                    b.z = Math.max(b.z, 5);
                  }
                } else if (bSolid) {
                  a.flyVx = avx + 1.08 * velAlongNormal * nx;
                  a.flyVy = avy + 1.08 * velAlongNormal * ny;
                  if (Math.abs(velAlongNormal) > 80) {
                    a.z = Math.max(a.z, 5);
                  }
                } else {
                  const GENTLE_WORD_SNAP_IMPACT = hardcoreModeRef.current ? 210 : 115;
                  const maxPairSpeed = Math.max(aFlySpeed, bFlySpeed);
                  const impactSpeed = Math.abs(velAlongNormal);
                  let snappedWord = false;

                  if (
                    hardcoreModeRef.current &&
                    !s.tacCutscene &&
                    !isHcImmunePair &&
                    !panicIds?.has(a.id) &&
                    !panicIds?.has(b.id) &&
                    impactSpeed <= GENTLE_WORD_SNAP_IMPACT &&
                    maxPairSpeed <= GENTLE_WORD_SNAP_IMPACT
                  ) {
                    const mover = aFlySpeed >= bFlySpeed ? a : b;
                    const target = mover === a ? b : a;
                    const moverZone = tileZones.get(mover.id) ?? 'room1';
                    const targetZone = tileZones.get(target.id) ?? 'room1';
                    if (moverZone === targetZone) {
                      const snap = findSnapCandidate(
                        mover.id,
                        mover.x,
                        mover.y,
                        s.tiles,
                        cfg,
                        moverZone
                      );
                      if (
                        snap &&
                        (snap.kind === 'attach' ||
                          snap.kind === 'stackTop' ||
                          snap.kind === 'stackBottom')
                      ) {
                        const previewTiles = s.tiles.map((t) =>
                          t.id === mover.id ? { ...t, x: snap.x, y: snap.y } : t
                        );
                        const previewGroups = computeWordGroups(previewTiles, cfg, null);
                        const formed = previewGroups.find((g) =>
                          g.tiles.some((t) => t.id === mover.id)
                        );
                        if (formed?.isWord) {
                          mover.x = snap.x;
                          mover.y = snap.y;
                          mover.z = 0;
                          mover.targetZ = 0;
                          mover.scale = 1.1;
                          for (const ft of formed.tiles) {
                            const live = s.tiles.find((t) => t.id === ft.id);
                            if (live) {
                              live.flyVx = 0;
                              live.flyVy = 0;
                            }
                          }
                          if (snap.kind === 'stackTop' || snap.kind === 'stackBottom') {
                            soundFX.playSnapTone();
                          } else {
                            soundFX.playDrop(true);
                          }
                          snappedWord = true;
                        }
                      }
                    }
                  }

                  if (snappedWord) {
                    continue;
                  }

                  const imp = (-(1 + BALL_E) * velAlongNormal) / 2;
                  a.flyVx = avx - imp * nx;
                  a.flyVy = avy - imp * ny;
                  b.flyVx = bvx + imp * nx;
                  b.flyVy = bvy + imp * ny;

                  if (splitPlayerByB || splitPlayerByA) {
                    const hitTile = splitPlayerByB ? a : b;
                    const carryVx = s.velX * 0.7;
                    const carryVy = s.velY * 0.7;
                    const carryMag = Math.hypot(carryVx, carryVy);
                    const maxGlide = 155;
                    const glideScale = carryMag > maxGlide ? maxGlide / carryMag : 1;
                    const glideVx = carryVx * glideScale;
                    const glideVy = carryVy * glideScale;

                    playerIds.delete(hitTile.id);
                    hitTile.z = Math.max(hitTile.z, 6);

                    if (playerIds.size >= 2) {
                      // Unblocked remaining group keeps a short forward glide
                      s.velX = glideVx;
                      s.velY = glideVy;
                    } else {
                      // Single remaining unblocked tile receives short forward inertia via flyVx/flyVy
                      if (carryMag > 10) {
                        for (const pt of playerTiles) {
                          if (!playerIds.has(pt.id)) continue;
                          const live = s.tiles.find((t) => t.id === pt.id);
                          if (live) {
                            live.flyVx = glideVx;
                            live.flyVy = glideVy;
                          }
                          playerIds.delete(pt.id);
                        }
                      }
                      s.velX = 0;
                      s.velY = 0;
                    }

                    s.floorSteering = false;
                    s.activePointerId = null;
                    soundFX.playSplitPlayer();
                    if (
                      !hardcoreModeRef.current &&
                      !s.hasShownTaSplitHint &&
                      playerGroup?.isTa &&
                      s.currentRoom <= 2
                    ) {
                      s.hasShownTaSplitHint = true;
                      s.taSplitHintTimer = 5.5;
                      soundFX.playHintPop();
                    }
                  }
                }

                const impact = Math.abs(velAlongNormal);
                if (impact > 16 && now - s.lastHitSoundAt > 50) {
                  s.lastHitSoundAt = now;
                  soundFX.playBilliardHit(impact);
                }
              }
            }
          }

          // Extra positional-only de-overlap pass for corner wedges so 2 tiles never visibly overlap then pop apart
          for (let i = 0; i < s.tiles.length; i++) {
            const a = s.tiles[i];
            if (a.id === s.drag?.tileId || panicIds?.has(a.id)) continue;
            const aZone = tileZones.get(a.id) ?? 'room1';
            if (!isZoneInCurrentRoom(aZone)) continue;
            const aInPlayer = playerIds.has(a.id);

            for (let j = i + 1; j < s.tiles.length; j++) {
              const b = s.tiles[j];
              if (b.id === s.drag?.tileId || panicIds?.has(b.id)) continue;
              const bZone = tileZones.get(b.id) ?? 'room1';
              if (aZone !== bZone) continue;
              const bInPlayer = playerIds.has(b.id);
              if (aInPlayer && bInPlayer) continue;
              if (
                (aInPlayer && (peeledObsIds.has(b.id) || peeledThisSubstepIds.has(b.id))) ||
                (bInPlayer && (peeledObsIds.has(a.id) || peeledThisSubstepIds.has(a.id)))
              ) {
                continue;
              }
              if (
                s.tacEjectImmuneTimer > 0 &&
                ((s.tacEjectImmuneIds.has(a.id) && bInPlayer) ||
                  (s.tacEjectImmuneIds.has(b.id) && aInPlayer))
              ) {
                continue;
              }
              if (
                s.hcMagnetTarget &&
                s.hcMagnetTarget.chargeTimer >= 1.0 &&
                ((s.hcMagnetTarget.tileId === a.id && s.hcMagnetTarget.anchorId === b.id) ||
                  (s.hcMagnetTarget.tileId === b.id && s.hcMagnetTarget.anchorId === a.id))
              ) {
                continue;
              }
              const hit = getPairCollision(a, b);
              if (!hit || hit.overlap <= 0.35) continue;
              if (aInPlayer) {
                b.x += hit.nx * hit.overlap;
                b.y += hit.ny * hit.overlap;
                clampBilliardWalls(b, bZone);
                const rem = getPairCollision(a, b);
                if (rem && rem.overlap > 0.35) {
                  const rx = -rem.nx * rem.overlap;
                  const ry = -rem.ny * rem.overlap;
                  if (canPlacePlayerWalls(rx, ry)) {
                    playerTiles.forEach((t) => {
                      if (playerIds.has(t.id)) {
                        t.x += rx;
                        t.y += ry;
                      }
                    });
                  } else {
                    if (canPlacePlayerWalls(rx, 0)) {
                      playerTiles.forEach((t) => {
                        if (playerIds.has(t.id)) t.x += rx;
                      });
                    }
                    if (canPlacePlayerWalls(0, ry)) {
                      playerTiles.forEach((t) => {
                        if (playerIds.has(t.id)) t.y += ry;
                      });
                    }
                  }
                }
              } else if (bInPlayer) {
                a.x -= hit.nx * hit.overlap;
                a.y -= hit.ny * hit.overlap;
                clampBilliardWalls(a, aZone);
                const rem = getPairCollision(a, b);
                if (rem && rem.overlap > 0.35) {
                  const rx = rem.nx * rem.overlap;
                  const ry = rem.ny * rem.overlap;
                  if (canPlacePlayerWalls(rx, ry)) {
                    playerTiles.forEach((t) => {
                      if (playerIds.has(t.id)) {
                        t.x += rx;
                        t.y += ry;
                      }
                    });
                  } else {
                    if (canPlacePlayerWalls(rx, 0)) {
                      playerTiles.forEach((t) => {
                        if (playerIds.has(t.id)) t.x += rx;
                      });
                    }
                    if (canPlacePlayerWalls(0, ry)) {
                      playerTiles.forEach((t) => {
                        if (playerIds.has(t.id)) t.y += ry;
                      });
                    }
                  }
                }
              } else {
                a.x -= hit.nx * hit.overlap * 0.5;
                a.y -= hit.ny * hit.overlap * 0.5;
                b.x += hit.nx * hit.overlap * 0.5;
                b.y += hit.ny * hit.overlap * 0.5;
                clampBilliardWalls(a, aZone);
                clampBilliardWalls(b, bZone);
                const rem = getPairCollision(a, b);
                if (rem && rem.overlap > 0.35) {
                  a.x -= rem.nx * rem.overlap;
                  a.y -= rem.ny * rem.overlap;
                  clampBilliardWalls(a, aZone);
                }
              }
            }
          }

          // Hardcore Mode partner-anchored magnetic snap (1s telegraph charge before pulling; cancels if player moves away)
          if (hardcoreModeRef.current && !s.tacCutscene && !s.room1GateCutscene) {
            const MAGNET_RADIUS = 34;
            const MAGNET_DELAY = 1.0;
            const LOCK_DIST = 4;

            const curMag = s.hcMagnetTarget;
            let keepCurMag = false;
            if (curMag) {
              const mt = s.tiles.find((it) => it.id === curMag.tileId);
              const an = s.tiles.find((it) => it.id === curMag.anchorId);
              if (
                mt &&
                an &&
                mt.id !== s.drag?.tileId &&
                an.id !== s.drag?.tileId &&
                !playerIds.has(mt.id) &&
                !panicIds?.has(mt.id) &&
                !panicIds?.has(an.id) &&
                !(s.hcShootImmune && s.hcShootImmune.tileId === mt.id)
              ) {
                const tx = an.x + curMag.offsetX;
                const ty = an.y + curMag.offsetY;
                const d = Math.hypot(tx - mt.x, ty - mt.y);
                if (d <= MAGNET_RADIUS + 14) {
                  keepCurMag = true;
                }
              }
            }
            if (!keepCurMag) {
              s.hcMagnetTarget = null;
            }

            s.hcAutoSnapCooldown -= subDt;
            if (!s.hcMagnetTarget && s.hcAutoSnapCooldown <= 0) {
              s.hcAutoSnapCooldown = 0.06;
              const roomTiles = s.tiles.filter((rt) =>
                isZoneInCurrentRoom(tileZones.get(rt.id) ?? 'room1')
              );
              const roomGroups = computeWordGroups(roomTiles, cfg, null);
              let best: {
                tileId: string;
                anchorId: string;
                offsetX: number;
                offsetY: number;
                isTone: boolean;
                dist: number;
              } | null = null;

              for (const g of roomGroups) {
                if (g.tiles.some((gt) => panicIds?.has(gt.id))) continue;
                const base = g.tiles.filter((gt) => !isToneChar(gt.char));
                const gZone = tileZones.get(g.tiles[0].id) ?? 'room1';
                const gBounds = getZoneBounds(gZone, cfg, 'a');

                if (base.length === 0) {
                  // Loose tone mark (`´`): attract compatible vowels beneath it
                  const sac = g.tiles[0];
                  if (s.hcShootImmune && s.hcShootImmune.tileId === sac.id) continue;
                  for (const cand of roomTiles) {
                    if (cand.id === sac.id || playerIds.has(cand.id) || panicIds?.has(cand.id)) continue;
                    if (s.hcShootImmune && s.hcShootImmune.tileId === cand.id) continue;
                    if (!isVowelForTone(cand.char)) continue;
                    const slotX = sac.x;
                    const slotY = sac.y + TONE_STACK_OFFSET_Y;
                    const dist = Math.hypot(slotX - cand.x, slotY - cand.y);
                    if (dist > 2 && dist <= MAGNET_RADIUS && (!best || dist < best.dist)) {
                      best = {
                        tileId: cand.id,
                        anchorId: sac.id,
                        offsetX: 0,
                        offsetY: TONE_STACK_OFFSET_Y,
                        isTone: true,
                        dist,
                      };
                    }
                  }
                  continue;
                }

                // Attract a loose tone mark (`´`) onto any untoned vowel in this group
                for (const v of base) {
                  if (!isVowelForTone(v.char)) continue;
                  const alreadyToned = g.tiles.some(
                    (gt) =>
                      isToneChar(gt.char) &&
                      Math.abs(gt.x - v.x) <= 8 &&
                      Math.abs(v.y - TONE_STACK_OFFSET_Y - gt.y) <= 10
                  );
                  if (alreadyToned) continue;
                  for (const cand of roomTiles) {
                    if (!isToneChar(cand.char) || playerIds.has(cand.id) || panicIds?.has(cand.id)) continue;
                    if (s.hcShootImmune && s.hcShootImmune.tileId === cand.id) continue;
                    const slotX = v.x;
                    const slotY = v.y - TONE_STACK_OFFSET_Y;
                    const dist = Math.hypot(slotX - cand.x, slotY - cand.y);
                    if (dist > 2 && dist <= MAGNET_RADIUS && (!best || dist < best.dist)) {
                      best = {
                        tileId: cand.id,
                        anchorId: v.id,
                        offsetX: 0,
                        offsetY: -TONE_STACK_OFFSET_Y,
                        isTone: true,
                        dist,
                      };
                    }
                  }
                }

                const first = base[0];
                const last = base[base.length - 1];
                const groupIds = new Set(g.tiles.map((gt) => gt.id));
                const slots = [
                  { anchor: first, offsetX: -cfg.tileStep, isLeft: true },
                  { anchor: last, offsetX: cfg.tileStep, isLeft: false },
                ];

                for (const sl of slots) {
                  const slotX = sl.anchor.x + sl.offsetX;
                  const slotY = sl.anchor.y;
                  if (slotX < gBounds.minX - 2 || slotX > gBounds.maxX + 2) continue;

                  for (const cand of roomTiles) {
                    if (groupIds.has(cand.id) || isToneChar(cand.char)) continue;
                    if (playerIds.has(cand.id) || panicIds?.has(cand.id)) continue;
                    if (s.hcShootImmune && s.hcShootImmune.tileId === cand.id) continue;
                    if (Math.hypot(cand.flyVx ?? 0, cand.flyVy ?? 0) > 260) continue;

                    const candGroup = roomGroups.find((cg) => cg.tiles.some((ct) => ct.id === cand.id));
                    if (candGroup && candGroup.tiles.length > 1) continue;
                    const candText = candGroup ? candGroup.text : cand.char;
                    // Only single-letter or compatible word-building combinations magnetize
                    const combinedText = sl.isLeft ? candText + g.text : g.text + candText;
                    if (!isMagnetCompatible(combinedText)) continue;

                    const dist = Math.hypot(slotX - cand.x, slotY - cand.y);
                    if (dist <= 2 || dist > MAGNET_RADIUS) continue;
                    if (best && dist >= best.dist) continue;

                    const blocked = roomTiles.some(
                      (other) =>
                        other.id !== cand.id &&
                        !groupIds.has(other.id) &&
                        !isToneChar(other.char) &&
                        Math.abs(other.x - slotX) < cfg.tileSize * 0.85 &&
                        Math.abs(other.y - slotY) < cfg.tileSize * 0.85
                    );
                    if (blocked) continue;

                    best = {
                      tileId: cand.id,
                      anchorId: sl.anchor.id,
                      offsetX: sl.offsetX,
                      offsetY: 0,
                      isTone: false,
                      dist,
                    };
                  }
                }
              }

              if (best) {
                s.hcMagnetTarget = {
                  tileId: best.tileId,
                  anchorId: best.anchorId,
                  offsetX: best.offsetX,
                  offsetY: best.offsetY,
                  isTone: best.isTone,
                  chargeTimer: 0,
                };
              }
            }

            const mag = s.hcMagnetTarget;
            if (mag) {
              const mt = s.tiles.find((it) => it.id === mag.tileId);
              const an = s.tiles.find((it) => it.id === mag.anchorId);
              if (
                !mt ||
                !an ||
                mt.id === s.drag?.tileId ||
                an.id === s.drag?.tileId ||
                playerIds.has(mt.id) ||
                panicIds?.has(mt.id) ||
                panicIds?.has(an.id) ||
                (s.hcShootImmune && s.hcShootImmune.tileId === mt.id)
              ) {
                s.hcMagnetTarget = null;
              } else {
                const targetX = an.x + mag.offsetX;
                const targetY = an.y + mag.offsetY;
                const dist = Math.hypot(targetX - mt.x, targetY - mt.y);
                if (dist > MAGNET_RADIUS + 14) {
                  s.hcMagnetTarget = null;
                } else {
                  mag.chargeTimer += subDt;
                  if (mag.chargeTimer >= MAGNET_DELAY) {
                    if (dist <= LOCK_DIST) {
                      mt.x = targetX;
                      mt.y = targetY;
                      mt.flyVx = 0;
                      mt.flyVy = 0;
                      mt.z = 0;
                      mt.scale = 1.09;
                      clampBilliardWalls(mt, tileZones.get(mt.id) ?? 'room1');
                      if (mag.isTone) {
                        soundFX.playSnapTone();
                      } else {
                        soundFX.playDrop(true);
                      }
                      s.hcMagnetTarget = null;
                    } else {
                      const pull = 1 - Math.exp(-8.5 * subDt);
                      mt.x += (targetX - mt.x) * pull;
                      mt.y += (targetY - mt.y) * pull;
                      mt.flyVx = (mt.flyVx ?? 0) * Math.exp(-10 * subDt);
                      mt.flyVy = (mt.flyVy ?? 0) * Math.exp(-10 * subDt);
                      clampBilliardWalls(mt, tileZones.get(mt.id) ?? 'room1');
                    }
                  }
                }
              }
            }
          } else {
            s.hcMagnetTarget = null;
          }
        }

        if (s.aSacPanic) {
          s.aSacPanic.timer -= dt;
          s.aSacPanic.shoutCooldown -= dt;
          if (s.aSacPanic.shoutCooldown <= 0) {
            s.aSacPanic.shoutCooldown = 0.42;
            soundFX.playShout(0.025);
          }
          if (s.aSacPanic.timer <= 0) {
            const aT = s.tiles.find((t) => t.id === s.aSacPanic?.aId);
            const toneT = s.tiles.find((t) => t.id === s.aSacPanic?.toneId);
            if (aT && toneT) {
              const aZone = tileZones.get(aT.id) ?? 'room1';
              const shatterAng =
                Math.atan2(s.aSacPanic.vy, s.aSacPanic.vx) +
                Math.PI * 0.5 +
                (Math.random() - 0.5) * 0.7;
              const shatterSpeed = 340;
              const sx = Math.cos(shatterAng);
              const sy = Math.sin(shatterAng);
              aT.flyVx = sx * shatterSpeed;
              aT.flyVy = sy * shatterSpeed;
              toneT.flyVx = -sx * shatterSpeed * 1.15;
              toneT.flyVy = -sy * shatterSpeed * 1.15;
              aT.x += sx * 15;
              aT.y += sy * 15;
              toneT.x -= sx * 15;
              toneT.y -= sy * 15;
              clampBilliardWalls(aT, aZone);
              clampBilliardWalls(toneT, tileZones.get(toneT.id) ?? aZone);
              aT.z = 12;
              toneT.z = 14;
              soundFX.playSplitPlayer();
              soundFX.playWordBreak();
            }
            s.aSacPanic = null;
          }
        }

        if (trackStartTile && playerIds.size >= 2) {
          const movedDist = Math.hypot(
            trackStartTile.x - prevPlayerX,
            trackStartTile.y - prevPlayerY
          );
          if (movedDist > 0.15) {
            s.stepDistAccum += movedDist;
            if (s.stepDistAccum >= 36) {
              s.stepDistAccum = 0;
              soundFX.playStep();
            }
            if (s.catGrains.length > 0) {
              let kickedAny = false;
              const pZones = new Set<DragZone>();
              const pCoords: { cx: number; fy: number; zone: DragZone }[] = [];
              for (const pt of playerTiles) {
                if (!playerIds.has(pt.id)) continue;
                const z = getTileDragZone(pt.y, cfg, pt.char);
                pZones.add(z);
                pCoords.push({
                  cx: pt.x + cfg.tileSize * 0.5,
                  fy: pt.y + cfg.tileSize + cfg.tileDepth - 8,
                  zone: z,
                });
              }
              const rSq = 34 * 34;
              for (let gi = 0; gi < s.catGrains.length; gi++) {
                const g = s.catGrains[gi];
                if (!pZones.has(g.zone)) continue;
                for (let pi = 0; pi < pCoords.length; pi++) {
                  const pc = pCoords[pi];
                  if (pc.zone !== g.zone) continue;
                  const dx = g.x - pc.cx;
                  const dy = g.y - pc.fy;
                  const dSq = dx * dx + dy * dy;
                  if (dSq < rSq) {
                    const d = Math.sqrt(dSq);
                    const inv = d > 1 ? 1 / d : 1;
                    g.settled = false;
                    g.vx += s.velX * 0.55 + dx * inv * (55 + Math.random() * 55);
                    g.vy -= 95 + Math.random() * 115;
                    kickedAny = true;
                    break;
                  }
                }
              }
              if (kickedAny) {
                s.sandActive = true;
                s.sandSorted = false;
              }
            }
            let splashedAny = false;
            for (const pt of playerTiles) {
              if (!playerIds.has(pt.id)) continue;
              const pCx = pt.x + cfg.tileSize / 2;
              const pFootY = pt.y + cfg.tileSize + cfg.tileDepth - 8;
              const pZone = getTileDragZone(pt.y, cfg, pt.char);
              const pool = s.waterPools[pZone];
              const depth = getWaterDepthAt(pool, pCx);
              if (depth >= 3 && pFootY >= pool.floorY - depth - 8) {
                if (displaceWaterAt(pool, pCx, 36, s.velX || 90)) {
                  splashedAny = true;
                  if (s.tuaSacDrops.length < MAX_AIRBORNE_WATER_DROPS) {
                    const count = Math.min(3, MAX_AIRBORNE_WATER_DROPS - s.tuaSacDrops.length);
                    for (let k = 0; k < count; k++) {
                      s.tuaSacDrops.push({
                        x: pCx + (Math.random() - 0.5) * 26,
                        y: pool.floorY - depth - 1,
                        vx: s.velX * 0.45 + (Math.random() - 0.5) * 140,
                        vy: -(95 + Math.random() * 115),
                        floorY: pool.floorY,
                        size: 1.6 + Math.random() * 1.3,
                        settled: false,
                        tone: 1,
                        zone: pZone,
                      });
                    }
                  }
                }
              }
            }
            if (splashedAny) {
              s.waterActive = true;
              const now = performance.now();
              if (now - s.lastWaterSoundAt > 180) {
                s.lastWaterSoundAt = now;
                soundFX.playWaterSplash(0.45);
              }
            }
          } else {
            s.stepDistAccum = Math.min(s.stepDistAccum, 22);
          }
        }

        // Unused bounds vars suppressed safely — keep clean
        void minDist;
        void tileH;
        void minRoomX;
        void maxRoomX;
        void minHallX;
        void maxHallX;

        const dryFriction = Math.exp(-2.4 * dt);
        const waterFriction = Math.exp(-8.8 * dt);
        const hasWaterAny = hasAnyPoolWater(s.waterPools);
        let anyMoving = Boolean(s.aSacPanic);
        for (const t of s.tiles) {
          if (playerIds.has(t.id) || t.id === s.drag?.tileId || panicIds?.has(t.id)) {
            s.waterSubmergedIds.delete(t.id);
            continue;
          }
          const th = getTileTotalHeight(t.char, cfg);
          const tileBotY = t.y + th;
          const tileCx = t.x + cfg.tileSize * 0.5;
          const moveSpeed = Math.hypot(t.flyVx ?? 0, t.flyVy ?? 0);

          // Push sand grains outward when any moving/flying tile passes through sand
          if (!isToneChar(t.char) && s.catGrains.length > 0 && moveSpeed > 18) {
            const tzSand = getTileDragZone(Math.min(tileBotY - 2, t.y + th * 0.5), cfg, t.char);
            const tRight = t.x + cfg.tileSize;
            let pushedSand = false;
            for (let gi = 0; gi < s.catGrains.length; gi++) {
              const g = s.catGrains[gi];
              if (g.zone !== tzSand) continue;
              if (g.x >= t.x - 4 && g.x <= tRight + 4 && g.y >= t.y - 4 && g.y <= tileBotY + 4) {
                const side = g.x < tileCx ? -1 : 1;
                g.settled = false;
                g.vx += (t.flyVx ?? 0) * 0.65 + side * (55 + Math.random() * 55);
                g.vy -= 85 + Math.random() * 95 + Math.abs(t.flyVy ?? 0) * 0.15;
                pushedSand = true;
              }
            }
            if (pushedSand) {
              s.sandActive = true;
              s.sandSorted = false;
            }
          }

          let inWater = false;
          if (hasWaterAny) {
            const tz = getTileDragZone(Math.min(tileBotY - 2, t.y + th * 0.5), cfg, t.char);
            const pool = s.waterPools[tz];
            const depth = getWaterDepthAt(pool, tileCx);
            if (depth >= 4 && tileBotY >= pool.floorY - depth) {
              inWater = true;
              if (moveSpeed > 35 && Math.abs(t.flyVx ?? 0) > 25) {
                if (displaceWaterAt(pool, tileCx, 40, t.flyVx ?? 0)) {
                  s.waterActive = true;
                }
              }
              if (!s.waterSubmergedIds.has(t.id)) {
                s.waterSubmergedIds.add(t.id);
                const entrySpeed = moveSpeed;
                if (entrySpeed > 95) {
                  // Splash & ripples when thrown tile plunges into water
                  const strength = Math.min(1.15, Math.max(0.45, entrySpeed / 420));
                  splashWaterAt(pool, tileCx, 48, strength);
                  s.waterActive = true;
                  const splashCount = Math.min(
                    MAX_AIRBORNE_WATER_DROPS - s.tuaSacDrops.length,
                    Math.round(6 + Math.min(8, entrySpeed / 95))
                  );
                  const surfaceY = pool.floorY - depth;
                  for (let k = 0; k < splashCount; k++) {
                    const ratio = splashCount > 1 ? k / (splashCount - 1) - 0.5 : 0;
                    s.tuaSacDrops.push({
                      x: Math.max(pool.minX + 3, Math.min(pool.maxX - 3, tileCx + ratio * 52)),
                      y: surfaceY - 1,
                      vx: (t.flyVx ?? 0) * 0.18 + ratio * 220 + (Math.random() - 0.5) * 60,
                      vy: -(115 + Math.min(175, entrySpeed * 0.25) + Math.random() * 90),
                      floorY: pool.floorY,
                      size: 1.7 + Math.random() * 1.5,
                      settled: false,
                      tone: 1,
                      zone: tz,
                    });
                  }
                  const now = performance.now();
                  if (now - s.lastWaterSoundAt > 90) {
                    s.lastWaterSoundAt = now;
                    soundFX.playWaterSplash(Math.min(0.95, 0.35 + entrySpeed / 900));
                  }
                  // Brief underwater plunge hold before buoyancy lifts the tile back up
                  s.waterHoldTimers.set(t.id, Math.min(0.75, 0.28 + entrySpeed / 1200));
                  t.flyVx = (t.flyVx ?? 0) * 0.6;
                  t.flyVy = (t.flyVy ?? 0) * 0.56;
                }
              }
            } else {
              s.waterSubmergedIds.delete(t.id);
            }
          } else {
            s.waterSubmergedIds.delete(t.id);
          }

          const fric = inWater ? waterFriction : dryFriction;
          const vx = (t.flyVx ?? 0) * fric;
          const vy = (t.flyVy ?? 0) * fric;
          if (Math.hypot(vx, vy) < 10) {
            t.flyVx = 0;
            t.flyVy = 0;
          } else {
            t.flyVx = vx;
            t.flyVy = vy;
            anyMoving = true;
          }
        }

        if (s.wasAnyTileMoving && !anyMoving) {
          onSaveProgressRef.current({
            currentRoom: s.currentRoom,
            tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
            hasSteeredTa: s.hasSteeredTa,
            hasCompletedTac: s.hasCompletedTac,
            hasSeenAc: s.hasSeenAc,
          });
        }
        s.wasAnyTileMoving = anyMoving;

        // Tick down underwater plunge hold timers
        if (s.waterHoldTimers.size > 0) {
          for (const [id, rem] of s.waterHoldTimers) {
            const next = rem - dt;
            if (next <= 0) {
              s.waterHoldTimers.delete(id);
            } else {
              s.waterHoldTimers.set(id, next);
            }
          }
        }

        // Two-way buoyancy per connected word group with realistic draft, drain-plug anchoring, and spring overshoot
        if (!isRewindingMotion && (hasWaterAny || s.waterFloatingIds.size > 0)) {
          for (let gi = 0; gi < groups.length; gi++) {
            const g = groups[gi];
            const gTiles = g.tiles;
            const gKey = gTiles[0]?.id ?? '';
            if (gTiles.some((t) => t.id === s.drag?.tileId || panicIds?.has(t.id))) {
              s.waterBuoyVels.delete(gKey);
              continue;
            }
            const isPlayerGroup = gTiles.some((t) => playerIds.has(t.id));
            if (isSteering && isPlayerGroup) {
              for (let k = 0; k < gTiles.length; k++) {
                s.waterFloatingIds.delete(gTiles[k].id);
                s.waterHoldTimers.delete(gTiles[k].id);
              }
              s.waterBuoyVels.delete(gKey);
              continue;
            }

            // Keep any tile pressed against the bottom-right drain slit anchored as a cork/stopper
            const isDrainPlug = gTiles.some((t) => {
              if (isToneChar(t.char)) return false;
              const tz = getTileDragZone(t.y, cfg, t.char);
              const p = s.waterPools[tz];
              return (
                p &&
                p.maxX - p.minX >= 300 &&
                t.x + cfg.tileSize >= p.maxX - 24 &&
                t.y + getTileTotalHeight(t.char, cfg) >= p.floorY - 22
              );
            });
            if (isDrainPlug) {
              for (let k = 0; k < gTiles.length; k++) {
                s.waterFloatingIds.delete(gTiles[k].id);
              }
              s.waterBuoyVels.delete(gKey);
              continue;
            }

            const alreadyFloating = gTiles.some((t) => s.waterFloatingIds.has(t.id));
            const info = getGroupWaterInfo(gTiles, s.waterPools, cfg, alreadyFloating ? 0 : 6);
            if (!info) continue;

            const draftPx = cfg.tileSize * 0.28; // realistic ~28% submerged draft for wooden/ceramic block
            const isTouchingWater = info.avgWaterH >= 6 && info.groupBottomY >= info.surfaceY - 8;
            if (isTouchingWater) {
              for (let k = 0; k < gTiles.length; k++) {
                s.waterFloatingIds.add(gTiles[k].id);
              }
            } else if (!alreadyFloating) {
              continue;
            }

            const sinkInset = Math.min(info.avgWaterH, draftPx);
            const targetBottomY = Math.min(info.pool.floorY, info.surfaceY + sinkInset);
            const diffY = targetBottomY - info.groupBottomY;
            const isHeldUnderwater = gTiles.some((t) => (s.waterHoldTimers.get(t.id) ?? 0) > 0);

            if (isHeldUnderwater && diffY < 0) {
              s.waterBuoyVels.set(gKey, 0);
              continue;
            }

            // Lightly damped vertical buoyancy spring gives realistic rise & soft waterline overshoot
            let vyB = s.waterBuoyVels.get(gKey) ?? 0;
            const springK = diffY < 0 ? 34 : 42;
            vyB += diffY * springK * dt;
            vyB *= Math.exp(-5.6 * dt);
            const rawDeltaY = vyB * dt;

            if (Math.abs(diffY) > 0.35 || Math.abs(vyB) > 2) {
              const pb = getParticleRoomBounds(info.zone, cfg);
              const minGroupY = Math.min(...gTiles.map((t) => t.y));
              const minAllowedDelta = (pb.minY + 4) - minGroupY;
              const maxAllowedDelta = info.pool.floorY - info.groupBottomY;
              const deltaY = Math.max(minAllowedDelta, Math.min(maxAllowedDelta, rawDeltaY));
              if (deltaY !== rawDeltaY) vyB *= 0.2;
              if (Math.abs(deltaY) > 0.005) {
                for (let k = 0; k < gTiles.length; k++) {
                  gTiles[k].y += deltaY;
                }
              }
              s.waterBuoyVels.set(gKey, vyB);
            } else {
              s.waterBuoyVels.delete(gKey);
              if (info.avgWaterH < 1.0) {
                for (let k = 0; k < gTiles.length; k++) {
                  s.waterFloatingIds.delete(gTiles[k].id);
                }
              }
            }

            // Damped angular spring coupled to the ACTUAL water slope under the left/right edges of the group
            const baseRef = gTiles.filter((t) => !isToneChar(t.char));
            const refSpanTiles = baseRef.length > 0 ? baseRef : gTiles;
            const spanMinX = Math.min(...refSpanTiles.map((t) => t.x));
            const spanMaxX = Math.max(...refSpanTiles.map((t) => t.x)) + cfg.tileSize;
            const spanW = Math.max(24, spanMaxX - spanMinX);
            const hL = getWaterDepthAt(info.pool, spanMinX + spanW * 0.12);
            const hR = getWaterDepthAt(info.pool, spanMaxX - spanW * 0.12);
            const slopeDiff = hL - hR;
            const waveTilt =
              Math.abs(slopeDiff) > 0.22
                ? Math.max(-0.24, Math.min(0.24, Math.atan2(slopeDiff, spanW * 0.76) * 1.45))
                : 0;
            const restDrift =
              info.avgWaterH >= 6
                ? Math.sin(timeSec * 0.95 + info.seed * 0.37) * 0.013
                : 0;
            const targetAngle = waveTilt + restDrift;
            let ang = s.waterFloatAngles.get(gKey) ?? 0;
            let angV = s.waterFloatAngVels.get(gKey) ?? 0;
            angV += (targetAngle - ang) * 44 * dt;
            angV *= Math.exp(-6.0 * dt);
            ang += angV * dt;
            s.waterFloatAngles.set(gKey, ang);
            s.waterFloatAngVels.set(gKey, angV);
          }
        }

        // Player walking over floor candy ("viên cẹo của ác nhân!") or fried fish ("có con cá chiên")
        if (playerIds.size >= 2) {
          if (s.floorCandy) {
            const fc = s.floorCandy;
            const touchedCandy = playerTiles.some((t) => {
              if (!playerIds.has(t.id)) return false;
              const cx = t.x + cfg.tileSize / 2;
              const cy = t.y + getTileTopHeight(t.char, cfg) / 2;
              return Math.hypot(cx - fc.x, cy - fc.y) < 44;
            });
            if (touchedCandy) {
              s.floorCandy = null;
              soundFX.playCandyCollect();
              triggerAchievement('viên cẹo của ác nhân!');
            }
          }

          if (hasCaSac && caSacGroup && s.caSacAnim > 0.45) {
            const baseFish = caSacGroup.tiles.filter((t) => !isToneChar(t.char));
            const refFish = baseFish.length > 0 ? baseFish : caSacGroup.tiles;
            const fCx = (Math.min(...refFish.map((t) => t.vx)) + Math.max(...refFish.map((t) => t.vx)) + cfg.tileSize) / 2;
            const fCy = (Math.min(...refFish.map((t) => t.vy)) + Math.max(...refFish.map((t) => t.vy)) + cfg.tileSize + cfg.tileDepth) / 2;
            const fishIds = new Set(caSacGroup.tiles.map((t) => t.id));
            const touchedFish = playerTiles.some((t) => {
              if (!playerIds.has(t.id) || fishIds.has(t.id)) return false;
              const cx = t.x + cfg.tileSize / 2;
              const cy = t.y + getTileTopHeight(t.char, cfg) / 2;
              return Math.hypot(cx - fCx, cy - fCy) < 56;
            });
            if (touchedFish) {
              const zone = getTileDragZone(refFish[0].y, cfg, refFish[0].char);
              const zb = getZoneBounds(zone, cfg, 'a');
              const sortedFish = [...caSacGroup.tiles].sort((x, y) => x.x - y.x);
              const offsets = [
                { dx: -44, dy: -16, vx: -58, vy: -32 },
                { dx: 36, dy: 24, vx: 55, vy: 28 },
                { dx: 8, dy: -52, vx: 22, vy: -52 },
              ];
              sortedFish.forEach((ft, idx) => {
                const off = offsets[idx % offsets.length];
                const bTile = getZoneBounds(zone, cfg, ft.char);
                ft.x = Math.max(bTile.minX, Math.min(bTile.maxX, ft.x + off.dx));
                ft.y = Math.max(bTile.minY, Math.min(bTile.maxY, ft.y + off.dy));
                ft.flyVx = off.vx;
                ft.flyVy = off.vy;
                ft.z = 11;
              });
              void zb;
              s.caSacAnim = 0;
              s.caSacTimer = 0;
              s.caSacTiles = [];
              s.caSacFishHovered = false;
              s.wasAnyTileMoving = true;
              soundFX.playFishCollect();
              triggerAchievement('có con cá chiên');
              onSaveProgressRef.current({
                currentRoom: s.currentRoom,
                tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
                hasSteeredTa: s.hasSteeredTa,
                hasCompletedTac: s.hasCompletedTac,
                hasSeenAc: s.hasSeenAc,
              });
            }
          }
        }
      }

      // Smooth camera tracking along Rooms 1 -> 2 -> 3 -> 4 + focus on summoned tác / ác
      if (!isRewindingMotion) {
        const defaultRoomCamY =
          s.currentRoom === 4
            ? ROOM4_CAMERA_Y
            : s.currentRoom === 3
              ? ROOM3_CAMERA_Y
              : s.currentRoom === 2
                ? ROOM2_CAMERA_Y
                : 0;
        let targetCamX = 0;
        let targetCamY = defaultRoomCamY;

        if (s.tacCutscene) {
          const tacTiles = s.tacCutscene.tileIds
            .map((id) => s.tiles.find((t) => t.id === id))
            .filter((t): t is LetterTile => Boolean(t));
          const baseTac = tacTiles.filter((t) => !isToneChar(t.char));
          const refTac = baseTac.length > 0 ? baseTac : tacTiles;
          if (refTac.length > 0) {
            const cx =
              (Math.min(...refTac.map((t) => t.vx)) +
                Math.max(...refTac.map((t) => t.vx)) +
                cfg.tileSize) /
              2;
            const cy = refTac[0].vy + cfg.tileSize / 2 - 4;
            s.tacCutscene.spotX = cx;
            s.tacCutscene.spotY = cy;
          }
          targetCamX = s.tacCutscene.spotX - VIEW_W / 2;
          targetCamY = s.tacCutscene.spotY - VIEW_H / 2 - 36;
        } else if (s.room1GateCutscene) {
          const gateTiles = s.room1GateCutscene.tileIds
            .map((id) => s.tiles.find((t) => t.id === id))
            .filter((t): t is LetterTile => Boolean(t));
          const baseGate = gateTiles.filter((t) => !isToneChar(t.char));
          const refGate = baseGate.length > 0 ? baseGate : gateTiles;
          if (refGate.length > 0) {
            const cx =
              (Math.min(...refGate.map((t) => t.vx)) +
                Math.max(...refGate.map((t) => t.vx)) +
                cfg.tileSize) /
              2;
            const cy = refGate[0].vy + cfg.tileSize / 2 - 4;
            s.room1GateCutscene.spotX = cx;
            s.room1GateCutscene.spotY = cy;
          }
          targetCamX = s.room1GateCutscene.spotX - VIEW_W / 2;
          targetCamY = s.room1GateCutscene.spotY - VIEW_H / 2 - 36;
        } else if (!s.drag && playerGroup && playerGroup.tiles.length >= 2) {
          const enter1Start = cfg.room1Bottom - 70;
          const enter1End = cfg.room2Top;
          const enter2Start = cfg.room2Bottom - 70;
          const enter2End = cfg.room3Top;
          const enter3Start = cfg.room3Bottom - 70;
          const enter3End = cfg.room4Top;
          const basePlayer = playerGroup.tiles.filter((t) => t.char !== '´');
          const trackTile = basePlayer[0] ?? playerGroup.tiles[0];
          const ty = trackTile.y;

          if (ty <= enter1Start && !s.lockedDoor1) {
            targetCamY = 0;
            if (s.currentRoom !== 1) {
              s.currentRoom = 1;
              setCurrentRoomState(1);
              onRoomChangeRef.current?.(1);
              showBanner('màn 1');
              soundFX.playRoomEnter();
              onSaveProgressRef.current({
                currentRoom: 1,
                tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
                hasSteeredTa: s.hasSteeredTa,
                hasCompletedTac: s.hasCompletedTac,
                hasSeenAc: s.hasSeenAc,
              });
            }
          } else if (ty < enter1End && !s.lockedDoor1) {
            const frac = (ty - enter1Start) / (enter1End - enter1Start);
            targetCamY = frac * ROOM2_CAMERA_Y;
            // Trigger spotlight cutscene when player enters hallway 1 with insufficient Room 1 words
            // (Hardcore requires all 6/6; normal mode requires >= 4/6)
            if (
              !isRewindingMotion &&
              s.currentRoom === 1 &&
              !s.hasShownRoom1GateCutscene &&
              (hardcoreModeRef.current ? room1FoundCount < 6 : room1FoundCount <= 3) &&
              ty >= cfg.hallwayTop + 34
            ) {
              const refP = basePlayer.length > 0 ? basePlayer : playerGroup.tiles;
              const cx =
                (Math.min(...refP.map((t) => t.vx)) +
                  Math.max(...refP.map((t) => t.vx)) +
                  cfg.tileSize) /
                2;
              const cy = refP[0].vy + cfg.tileSize / 2 - 4;
              s.hasShownRoom1GateCutscene = true;
              s.drag = null;
              s.floorSteering = false;
              s.activePointerId = null;
              s.velX = 0;
              s.velY = 0;
              s.room1GateCutscene = {
                step: 0,
                dimAnim: 0.08,
                spotX: cx,
                spotY: cy,
                spotRadius: 96,
                tileIds: playerGroup.tiles.map((t) => t.id),
                prevRect: null,
                nextRect: null,
                hoveredArrow: null,
              };
              soundFX.playHintPop();
            }
          } else if (ty <= enter2Start && !s.lockedDoor2) {
            targetCamY = ROOM2_CAMERA_Y;
            if (s.currentRoom !== 2) {
              const cameFromRoom1 = s.currentRoom === 1;
              const wasHardcoreInRoom1 = cameFromRoom1 && hardcoreModeRef.current;
              s.currentRoom = 2;
              setCurrentRoomState(2);
              onRoomChangeRef.current?.(2);
              if (!s.lockedDoor1) {
                s.lockedDoor1 = true;
                soundFX.playDoorLock();
              }
              showBanner('màn 2');
              soundFX.playRoomEnter();
              if (cameFromRoom1) {
                triggerAchievement('toi biet noi tieng viet', 1);
              }
              if (wasHardcoreInRoom1) {
                hardcoreModeRef.current = false;
                s.hcSplitMode = false;
                s.hcSelectedTileId = null;
                s.hcAimDragging = false;
                s.hcAimDirX = 0;
                s.hcAimDirY = 0;
                s.hcMagnetTarget = null;
                s.hcLostPlayerNotified = false;
                s.hcLostTimer = 0;
                setHcLostBanner(false);
                onHardcoreLostPlayerRef.current?.(false);
                onHardcoreSplitActiveChangeRef.current?.(false);
                onHardcoreRoom1ToNormalRef.current?.();
              }
              onSaveProgressRef.current({
                currentRoom: 2,
                tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
                hasSteeredTa: s.hasSteeredTa,
                hasCompletedTac: s.hasCompletedTac,
                hasSeenAc: s.hasSeenAc,
              });
            }
          } else if (ty < enter2End && !s.lockedDoor2) {
            const frac = (ty - enter2Start) / (enter2End - enter2Start);
            targetCamY = ROOM2_CAMERA_Y + frac * (ROOM3_CAMERA_Y - ROOM2_CAMERA_Y);
          } else if (ty <= enter3Start && !s.lockedDoor3) {
            targetCamY = ROOM3_CAMERA_Y;
            if (s.currentRoom !== 3) {
              s.currentRoom = 3;
              setCurrentRoomState(3);
              onRoomChangeRef.current?.(3);
              s.lockedDoor1 = true;
              if (!s.lockedDoor2) {
                s.lockedDoor2 = true;
                soundFX.playDoorLock();
              }
              showBanner('màn 3');
              soundFX.playRoomEnter();
              onSaveProgressRef.current({
                currentRoom: 3,
                tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
                hasSteeredTa: s.hasSteeredTa,
                hasCompletedTac: s.hasCompletedTac,
                hasSeenAc: s.hasSeenAc,
              });
            }
          } else if (ty < enter3End && !s.lockedDoor3) {
            const frac = (ty - enter3Start) / (enter3End - enter3Start);
            targetCamY = ROOM3_CAMERA_Y + frac * (ROOM4_CAMERA_Y - ROOM3_CAMERA_Y);
          } else {
            const enter4Start = cfg.room4Bottom - 70;
            const enter4End = cfg.room5Top;
            if (ty <= enter4Start && !l4Door.lockedDoor4) {
              targetCamY = ROOM4_CAMERA_Y;
              if (s.currentRoom !== 4) {
                s.currentRoom = 4;
                setCurrentRoomState(4);
                onRoomChangeRef.current?.(4);
                s.lockedDoor1 = true;
                s.lockedDoor2 = true;
                if (!s.lockedDoor3) {
                  s.lockedDoor3 = true;
                  soundFX.playDoorLock();
                }
                showBanner('màn 4');
                soundFX.playWin();
                onSaveProgressRef.current({
                  currentRoom: 4,
                  tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
                  hasSteeredTa: s.hasSteeredTa,
                  hasCompletedTac: s.hasCompletedTac,
                  hasSeenAc: s.hasSeenAc,
                });
              }
            } else if (ty < enter4End && !l4Door.lockedDoor4) {
              const frac = (ty - enter4Start) / (enter4End - enter4Start);
              targetCamY = ROOM4_CAMERA_Y + frac * (ROOM5_CAMERA_Y - ROOM4_CAMERA_Y);
            } else {
              targetCamY = ROOM5_CAMERA_Y;
              if (!l4Door.inRoom5) {
                l4Door.inRoom5 = true;
                l4Door.reachedLevel5 = true;
                l4Door.lockedDoor4 = true;
                soundFX.playDoorLock();
                showBanner('màn 5');
                soundFX.playRoomEnter();
              }
            }
          }
        }
        const camLerp = 1 - Math.exp(-8 * dt);
        s.cameraX += (targetCamX - s.cameraX) * camLerp;
        s.cameraY += (targetCamY - s.cameraY) * camLerp;
      }

      // Record 6s rolling history when playing normally
      if (
        isActiveRef.current &&
        outcomeRef.current === 'PLAYING' &&
        !s.rewind &&
        !s.tacCutscene &&
        !s.room1GateCutscene
      ) {
        s.elapsedGameTime += dt;
        s.historyTimer += dt;
        if (s.historyTimer >= 0.05) {
          s.historyTimer = 0;
          s.history.push(
            makeHistoryFrame(
              s.tiles,
              s.currentRoom,
              s.cameraY,
              s.elapsedGameTime,
              s.lockedDoor1,
              s.lockedDoor2,
              s.lockedDoor3,
              s.hasCreatedRoom1Qua,
              s.hasCreatedRoom3Qua,
              s.hasCreatedToSac,
              s.hasCompletedTac,
              s.hasSeenAc
            )
          );
          const cutoff = s.elapsedGameTime - 6.0;
          while (s.history.length > 2 && s.history[1].time < cutoff) {
            s.history.shift();
          }
        }
      }

      const tileLerp = 1 - Math.exp(-20 * dt);
      const safeDt = Math.max(0.001, rawDt);
      const cs = camBlurStateRef.current;
      const instCamVx = (s.cameraX - prevCamX) / safeDt;
      const instCamVy = (s.cameraY - prevCamY) / safeDt;
      const camVelLerp = 1 - Math.exp(-24 * safeDt);
      cs.vx += (instCamVx - cs.vx) * camVelLerp;
      cs.vy += (instCamVy - cs.vy) * camVelLerp;

      const blurOn = isMotionBlurEnabled() && !isMobilePerformanceMode();
      const camScreenScale = s.viewTransform.scale || 1;
      const camSpeedPx = Math.hypot(cs.vx, cs.vy) * camScreenScale;
      const rawCamBlur =
        !blurOn || prefersReducedMotionRef.current || !isActiveRef.current || isPausedRef.current
          ? 0
          : Math.min(3.5, Math.max(0, (camSpeedPx - 120) / 220));
      const camBlurLerp = 1 - Math.exp(-(rawCamBlur > cs.blur ? 24 : 18) * safeDt);
      cs.blur += (rawCamBlur - cs.blur) * camBlurLerp;

      const alignEl = camBlurAlignRef.current;
      const unalignEl = camBlurUnalignRef.current;
      const feBlur = camFeBlurRef.current;
      if (alignEl && unalignEl && feBlur) {
        const camWorldSpeed = Math.hypot(cs.vx, cs.vy);
        if (cs.blur > 0.08 && camWorldSpeed > 1) {
          const camAngleDeg = (Math.atan2(cs.vy, cs.vx) * 180) / Math.PI;
          alignEl.style.transform = `rotate(${camAngleDeg.toFixed(2)}deg)`;
          unalignEl.style.transform = `rotate(${(-camAngleDeg).toFixed(2)}deg)`;
          feBlur.setAttribute(
            'stdDeviation',
            `${cs.blur.toFixed(2)} ${(cs.blur * 0.06).toFixed(2)}`
          );
          if (!cs.active) {
            alignEl.style.filter = 'url(#game-cam-motion-blur)';
            cs.active = true;
          }
        } else if (cs.active) {
          alignEl.style.filter = '';
          alignEl.style.transform = '';
          unalignEl.style.transform = '';
          feBlur.setAttribute('stdDeviation', '0 0');
          cs.active = false;
        }
      }

      const tvMap = tileVelRef.current;
      const tvLerp = 1 - Math.exp(-26 * safeDt);
      for (const tile of s.tiles) {
        const prevVx = tile.vx;
        const prevVy = tile.vy;
        const prevZ = tile.z;

        const isPanicTile =
          s.aSacPanic !== null &&
          (tile.id === s.aSacPanic.aId || tile.id === s.aSacPanic.toneId);

        if (
          s.drag?.tileId === tile.id ||
          isPanicTile ||
          Math.hypot(tile.flyVx ?? 0, tile.flyVy ?? 0) > 1
        ) {
          tile.vx = tile.x;
          tile.vy = tile.y;
        } else {
          tile.vx += (tile.x - tile.vx) * tileLerp;
          tile.vy += (tile.y - tile.vy) * tileLerp;
        }
        tile.z += (tile.targetZ - tile.z) * tileLerp;
        if (
          prevZ >= 2.2 &&
          tile.z < 2.2 &&
          tile.targetZ === 0 &&
          s.drag?.tileId !== tile.id &&
          !s.waterSubmergedIds.has(tile.id)
        ) {
          soundFX.playTileLand(prevZ);
        }
        tile.scale += (1 - tile.scale) * tileLerp;
        if (tile.trail.length > 0) tile.trail.length = 0;

        const instVx = (tile.vx - prevVx) / safeDt;
        const instVy = (tile.vy - tile.z - (prevVy - prevZ)) / safeDt;
        let tv = tvMap.get(tile.id);
        if (!tv) {
          tv = { vx: 0, vy: 0, blur: 0 };
          tvMap.set(tile.id, tv);
        }
        tv.vx += (instVx - tv.vx) * tvLerp;
        tv.vy += (instVy - tv.vy) * tvLerp;

        const relVx = tv.vx - cs.vx;
        const relVy = tv.vy - cs.vy;
        const relSpeed = Math.hypot(relVx, relVy);
        const rawTileBlur =
          !blurOn || prefersReducedMotionRef.current
            ? 0
            : Math.min(7.5, Math.max(0, (relSpeed - 95) / 185));
        const tileBlurLerp = 1 - Math.exp(-(rawTileBlur > tv.blur ? 24 : 18) * safeDt);
        tv.blur += (rawTileBlur - tv.blur) * tileBlurLerp;
      }

      if (parentEl && (resizeCheckTickRef.current++ & 15) === 0) {
        const expW = Math.max(1, Math.floor(parentEl.clientWidth * s.dpr));
        const expH = Math.max(1, Math.floor(parentEl.clientHeight * s.dpr));
        if (Math.abs(expW - canvas.width) > 1 || Math.abs(expH - canvas.height) > 1) {
          resize();
        }
      }
      const dpr = s.dpr;
      ctx.save();
      didCtxSave = true;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = !isHardcoreMode();
      ctx.fillStyle = '#fffef8';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const { scale, offsetX, offsetY } = s.viewTransform;
      ctx.setTransform(
        scale * dpr,
        0,
        0,
        scale * dpr,
        (offsetX - s.cameraX * scale) * dpr,
        (offsetY - s.cameraY * scale) * dpr
      );

      drawStaticContinuousWorld(ctx, cfg, dpr, {
        left: s.cameraX - offsetX / scale - 24,
        top: s.cameraY - offsetY / scale - 24,
        width: canvas.width / (scale * dpr) + 48,
        height: canvas.height / (scale * dpr) + 48,
      });
      if (s.otRedAnim > 0.015 && s.otFireTiles.length > 0) {
        drawOtFloorAndWallScorch(ctx, s.otFireTiles, cfg, s.otRedAnim, timeSec);
      }
      const l4Draw = level4Ref.current;
      const inActiveRoom4 = s.currentRoom === 4 && !l4Draw.inRoom5;
      let hiddenItTileIds = emptyStringSetRef.current;
      if (inActiveRoom4 && l4Draw.itFallingActive) {
        const itCache = itHiddenIdsCacheRef.current;
        if (itCache.src !== l4Draw.itFallTileMeta) {
          itCache.src = l4Draw.itFallTileMeta;
          itCache.set = new Set(Object.keys(l4Draw.itFallTileMeta));
        }
        hiddenItTileIds = itCache.set;
      }
      const visibleL4Groups =
        inActiveRoom4 && hiddenItTileIds.size > 0
          ? groups.filter((g) => !g.tiles.some((t) => hiddenItTileIds.has(t.id)))
          : groups;

      if (inActiveRoom4) {
        drawLevel4CrayonLayer(ctx, l4Draw, cfg);
        drawLevel4FloorEffects(ctx, visibleL4Groups, l4Draw, cfg, timeSec);
      }
      drawMoveRipples(ctx, s.ripples);

      // Spiderweb spans the entire continuous world underneath tiles
      if (s.toWebAnim > 0.01) {
        drawToSpiderwebs(
          ctx,
          s.toWebOrigin.x,
          s.toWebOrigin.y,
          cfg,
          s.toWebAnim,
          timeSec
        );
      }
      if (s.tuCardsAnim > 0.01) {
        drawTuPlayingCards(
          ctx,
          s.tuCardsOrigin.x,
          s.tuCardsOrigin.y,
          s.tuCardsList,
          s.tuCardsBounds,
          s.tuCardsAnim,
          timeSec
        );
      }

      drawRoomRimsAndPassage(
        ctx,
        cfg,
        door1TargetOpen,
        s.passageAnim,
        door2TargetOpen,
        s.passage2Anim,
        s.lockedDoor1,
        s.lockedDoor2,
        s.passage3Anim,
        s.lockedDoor3,
        s.room1ExitAnim,
        l4Draw.door4Anim,
        l4Draw.lockedDoor4
      );

      const viewTop = s.cameraY - 160;
      const viewBot = s.cameraY + VIEW_H + 160;
      const isTileVisible = (t: LetterTile) =>
        t.vy - t.z + cfg.tileSize + cfg.tileDepth >= viewTop && t.vy - t.z - 50 <= viewBot;

      const playerTileIds = new Set(playerGroup ? playerGroup.tiles.map((t) => t.id) : []);
      const quaTileIds = new Set(quaGroups.flatMap((g) => g.tiles.map((t) => t.id)));
      const atTileIds = new Set(s.atCardTiles.map((t) => t.id));
      const caTileIds = new Set(s.caTiles.map((t) => t.id));
      const caSacTileIds = new Set(s.caSacTiles.map((t) => t.id));
      const hiddenL4TileIds = inActiveRoom4
        ? getHiddenLevel4TileIds(visibleL4Groups)
        : emptyStringSetRef.current;

      for (const g of visibleL4Groups) {
        if (g.tiles.some((t) => hiddenL4TileIds.has(t.id))) continue;
        if (g.tiles.some(isTileVisible)) {
          drawWordAuraAndGlow(ctx, g, cfg, timeSec);
        }
      }

      if (s.drag) {
        const dragTile = s.tiles.find((t) => t.id === s.drag?.tileId);
        drawSnapPreview(ctx, s.drag, cfg, dragTile?.char ?? 'a');
      }

      // Pair each attached tone mark (`´`) with its underlying vowel so it docks seamlessly
      const attachedToneVowelSeed = new Map<string, number>();
      const toneToHostId = new Map<string, string>();
      const hostToToneId = new Map<string, string>();
      const uSacAttachedToneIds = new Set<string>();
      for (const g of groups) {
        const tones = g.tiles.filter((t) => isToneChar(t.char));
        const letters = g.tiles.filter((t) => !isToneChar(t.char));
        for (const tone of tones) {
          const host = letters.find(
            (v) =>
              isVowelForTone(v.char) &&
              Math.abs(tone.x - v.x) <= 8 &&
              Math.abs(v.y - TONE_STACK_OFFSET_Y - tone.y) <= 10
          );
          if (host) {
            attachedToneVowelSeed.set(tone.id, host.seed);
            toneToHostId.set(tone.id, host.id);
            hostToToneId.set(host.id, tone.id);
            if (s.uSacTileIds.has(host.id)) {
              uSacAttachedToneIds.add(tone.id);
            }
          }
        }
      }

      const wordTileIds = new Set(
        groups.filter((g) => g.isWord && g.tiles.length >= 2).flatMap((g) => g.tiles.map((t) => t.id))
      );
      const qTileRoom1 = s.tiles.find(
        (t) =>
          t.char === 'q' &&
          !playerTileIds.has(t.id) &&
          !wordTileIds.has(t.id) &&
          getTileDragZone(t.y, cfg, t.char) === 'room1'
      );
      const cTileRoom2 = s.tiles.find(
        (t) =>
          t.char === 'c' &&
          !playerTileIds.has(t.id) &&
          !caTileIds.has(t.id) &&
          !caSacTileIds.has(t.id) &&
          !(caGroup && caGroup.tiles.some((ct) => ct.id === t.id)) &&
          !(caSacGroup && caSacGroup.tiles.some((ct) => ct.id === t.id)) &&
          !(catGroup && catGroup.tiles.some((ct) => ct.id === t.id)) &&
          !(acGroup && acGroup.tiles.some((at) => at.id === t.id)) &&
          !(tacGroup && tacGroup.tiles.some((tt) => tt.id === t.id)) &&
          getTileDragZone(t.y, cfg, t.char) === 'room2'
      );
      const qTileRoom3 = s.tiles.find(
        (t) =>
          t.char === 'q' &&
          !playerTileIds.has(t.id) &&
          !wordTileIds.has(t.id) &&
          getTileDragZone(t.y, cfg, t.char) === 'room3'
      );

      const sortedTiles = [...s.tiles].sort((a, b) => {
        const aDrag = s.drag?.tileId === a.id ? 1 : 0;
        const bDrag = s.drag?.tileId === b.id ? 1 : 0;
        if (aDrag !== bDrag) return aDrag - bDrag;
        return a.vy - b.vy || a.vx - b.vx;
      });

      if (
        (s.otRedAnim > 0.015 && s.otFireTiles.length > 0) ||
        s.otFireParticles.length > 0
      ) {
        drawOtFireEffect(
          ctx,
          s.otFireTiles,
          s.otFireParticles,
          cfg,
          s.otRedAnim,
          timeSec,
          'back'
        );
      }

      let otFireCenter: { x: number; y: number } | null = null;
      if (s.otRedAnim > 0.02 && s.otFireTiles.length > 0) {
        const baseF = s.otFireTiles.filter((t) => !isToneChar(t.char));
        const refF = baseF.length > 0 ? baseF : s.otFireTiles;
        const minFx = Math.min(...refF.map((t) => t.vx));
        const maxFx = Math.max(...refF.map((t) => t.vx)) + cfg.tileSize;
        const minFy = Math.min(...refF.map((t) => t.vy - t.z));
        const maxFy = Math.max(...refF.map((t) => t.vy - t.z + cfg.tileSize));
        otFireCenter = { x: (minFx + maxFx) / 2, y: (minFy + maxFy) / 2 };
      }

      const uSacU = s.uSacPair ? s.tiles.find((t) => t.id === s.uSacPair?.uId) : undefined;
      const uSacTone = s.uSacPair ? s.tiles.find((t) => t.id === s.uSacPair?.toneId) : undefined;
      const useUnifiedFatUSac =
        Boolean(uSacU && uSacTone) &&
        s.uSacFatAnim > 0.02 &&
        s.drag?.tileId !== uSacU?.id &&
        s.drag?.tileId !== uSacTone?.id &&
        Math.abs((uSacU?.vx ?? 0) - (uSacTone?.vx ?? 0)) <= 10 &&
        Math.abs((uSacU?.vy ?? 0) - TONE_STACK_OFFSET_Y - (uSacTone?.vy ?? 0)) <= 12;
      const fatUSacHovered =
        useUnifiedFatUSac &&
        (s.hoveredTileId === uSacU?.id || s.hoveredTileId === uSacTone?.id);

      // Compute per-group floating pose driven by real wave-slope spring physics (level & serene when calm)
      const floatingTileMap = new Map<
        string,
        { bobY: number; tiltAngle: number; pivot: { x: number; y: number } }
      >();
      const floatingGroupMap = new Map<
        number,
        { bobY: number; tiltAngle: number; pivot: { x: number; y: number } }
      >();
      if (hasAnyPoolWater(s.waterPools)) {
        const cutIds = s.tacCutscene
          ? new Set([s.tacCutscene.tId, s.tacCutscene.aId, s.tacCutscene.cId, s.tacCutscene.toneId])
          : null;
        const panicIdsRender = s.aSacPanic
          ? new Set([s.aSacPanic.aId, s.aSacPanic.toneId])
          : null;
        const playerMoving = Math.hypot(s.velX, s.velY) > 15 || s.floorSteering;
        for (let gi = 0; gi < groups.length; gi++) {
          const g = groups[gi];
          const gTiles = g.tiles;
          if (!gTiles.some(isTileVisible)) continue;
          if (gTiles.some((t) => t.id === s.drag?.tileId || panicIdsRender?.has(t.id) || cutIds?.has(t.id))) {
            continue;
          }
          if (playerMoving && gTiles.some((t) => playerTileIds.has(t.id))) continue;
          if (!gTiles.some((t) => s.waterFloatingIds.has(t.id))) continue;

          const info = getGroupWaterInfo(gTiles, s.waterPools, cfg);
          if (!info || info.groupBottomY < info.surfaceY - 8) continue;

          const gKey = gTiles[0]?.id ?? '';
          const bobY = Math.sin(timeSec * 1.15 + info.seed * 0.43) * Math.min(1.1, info.avgWaterH * 0.035);
          const tiltAngle = s.waterFloatAngles.get(gKey) ?? 0;
          const pivot = { x: info.centerX, y: info.surfaceY };
          floatingGroupMap.set(gi, { bobY, tiltAngle, pivot });
          for (let k = 0; k < gTiles.length; k++) {
            floatingTileMap.set(gTiles[k].id, { bobY, tiltAngle, pivot });
          }
        }
      }

      const getTileAnimMods = (tile: LetterTile) => {
        const hostId = toneToHostId.get(tile.id);
        let tiltAngle = 0;
        let tiltPivot: { x: number; y: number } | null = null;
        let droopY = 0;
        let scaleYMultiplier = 1;

        if (s.oSacTileIds.has(tile.id) && s.oSacTiltAnim > 0.005) {
          tiltAngle = s.oSacTiltAnim * 0.24;
          tiltPivot = s.oSacTiltPivot;
        } else if (s.uaYellowTileIds.has(tile.id) && s.uaAnim > 0.01) {
          if (tile.char === 'a') {
            droopY = 6 * s.uaAnim;
            tiltAngle = 0.095 * s.uaAnim;
            tiltPivot = {
              x: tile.vx + cfg.tileSize / 2,
              y: tile.vy - tile.z + cfg.tileSize + cfg.tileDepth,
            };
            scaleYMultiplier = 1 - 0.055 * s.uaAnim;
          } else {
            const hostTile = hostId ? s.tiles.find((t) => t.id === hostId) : tile;
            const ref = hostTile ?? tile;
            droopY = 4.5 * s.uaAnim;
            tiltAngle = -0.055 * s.uaAnim;
            tiltPivot = {
              x: ref.vx + cfg.tileSize / 2,
              y: ref.vy - ref.z + cfg.tileSize + cfg.tileDepth,
            };
            scaleYMultiplier = 1 - 0.045 * s.uaAnim;
          }
        } else if (caTileIds.has(tile.id) && s.caAnim > 0.01) {
          const idx = s.caTiles.findIndex((t) => t.id === tile.id);
          const phase = idx >= 0 ? idx : 0;
          droopY = -Math.abs(Math.sin(timeSec * 6.2 + phase * 1.1)) * 7 * s.caAnim;
          tiltAngle = Math.sin(timeSec * 6.2 + phase * 1.4) * 0.1 * s.caAnim;
          tiltPivot = {
            x: tile.vx + cfg.tileSize / 2,
            y: tile.vy - tile.z + cfg.tileSize + cfg.tileDepth,
          };
          scaleYMultiplier = 1 + Math.sin(timeSec * 12.4 + phase) * 0.045 * s.caAnim;
        } else {
          const fl = floatingTileMap.get(tile.id);
          if (fl) {
            droopY = fl.bobY;
            tiltAngle = fl.tiltAngle;
            tiltPivot = fl.pivot;
          }
        }
        return { tiltAngle, tiltPivot, droopY, scaleYMultiplier };
      };

      // Draw calm static/waving water pools and small corner drain pipes beneath floating tiles
      const allWaterPools = SAND_ZONE_LIST.map((z) => s.waterPools[z]);
      drawTuaSacWaterPools(ctx, allWaterPools);
      drawWaterDrainPipes(ctx, [s.waterPools.room3]);

      // Pass 1: all ground shadows behind all tiles so enlarged words like "quá" never get covered
      for (const tile of sortedTiles) {
        if (!isTileVisible(tile)) continue;
        if (floatingTileMap.has(tile.id)) continue;
        if (useUnifiedFatUSac && uSacU && tile.id === uSacU.id) {
          drawFatUSacGroupShadow(ctx, uSacU, cfg, s.uSacFatAnim, fatUSacHovered);
          continue;
        }
        if (useUnifiedFatUSac && uSacTone && tile.id === uSacTone.id) {
          continue;
        }

        const isDragging = s.drag?.tileId === tile.id;
        const hostId = toneToHostId.get(tile.id);
        const attachedToneId = hostToToneId.get(tile.id);
        const isHovered =
          s.hoveredTileId === tile.id ||
          (hostId !== undefined && s.hoveredTileId === hostId) ||
          (attachedToneId !== undefined && s.hoveredTileId === attachedToneId);
        const fatProgress = s.uSacTileIds.has(tile.id) ? s.uSacFatAnim : 0;
        const fatOffsetY = uSacAttachedToneIds.has(tile.id) ? -8.5 * s.uSacFatAnim : 0;
        const scaleMultiplier = s.quaSacTileIds.has(tile.id)
          ? s.quaSacScale
          : s.utScaleTileIds.has(tile.id)
            ? s.utScale
            : 1;
        const scalePivot = s.quaSacTileIds.has(tile.id)
          ? s.quaSacPivot
          : s.utScaleTileIds.has(tile.id)
            ? s.utScalePivot
            : null;
        const l4Shadow = level4Ref.current;
        const hideShadowForShatter =
          l4Shadow.shatterActive &&
          groups.some((g) => g.isToiHorn && g.id === l4Shadow.shatterGroupId && g.tiles.some((gt) => gt.id === tile.id));
        const isItFallingShadow = hiddenItTileIds.has(tile.id);
        if (hideShadowForShatter || isItFallingShadow || hiddenL4TileIds.has(tile.id)) continue;

        const cardFade = atTileIds.has(tile.id)
          ? s.atCardAnim
          : caSacTileIds.has(tile.id)
            ? s.caSacAnim
            : 0;
        const isAttachedTone = !isDragging && attachedToneVowelSeed.has(tile.id);
        const { tiltAngle, droopY } = getTileAnimMods(tile);

        draw25DTileShadow(ctx, tile, cfg, {
          isHovered,
          isDragging,
          isAttachedTone,
          fatProgress,
          fatOffsetY,
          scaleMultiplier,
          scalePivot,
          tiltAngle,
          droopY,
          cardFade,
        });
      }

      // Outer contour border wrapping around all formed words
      for (let gi = 0; gi < groups.length; gi++) {
        const g = groups[gi];
        if (!g.isWord || g.tiles.length < 2) continue;
        if (!g.tiles.some(isTileVisible)) continue;
        if (g.isCaSac && s.caSacAnim > 0.25) {
          continue;
        }
        if (g.tiles.some((t) => hiddenL4TileIds.has(t.id) || hiddenItTileIds.has(t.id))) {
          continue;
        }
        if (level4Ref.current.shatterActive && g.id === level4Ref.current.shatterGroupId) {
          continue;
        }
        const outlineStroke =
          g.isOt && s.otRedAnim > 0.05
            ? 'rgba(217, 56, 15, 0.72)'
            : g.isAu && s.auRedTimer > 0
              ? 'rgba(220, 38, 38, 0.72)'
              : g.isUa && s.uaYellowAnim > 0.05
                ? 'rgba(161, 98, 7, 0.72)'
                : g.isFirstPerson
                  ? 'rgba(38, 24, 16, 0.78)'
                  : 'rgba(38, 24, 16, 0.58)';

        const oSacTilting = g.isOSac && s.oSacTiltAnim > 0.005;
        const flGroup = !oSacTilting && !(g.isUa && s.uaAnim > 0.01) && !(g.isCa && s.caAnim > 0.01)
          ? floatingGroupMap.get(gi)
          : undefined;

        drawWordOutline(ctx, g, cfg, {
          time: timeSec,
          scaleMultiplier: g.isQuaSac ? s.quaSacScale : g.isUt ? s.utScale : 1,
          scalePivot: g.isQuaSac ? s.quaSacPivot : g.isUt ? s.utScalePivot : null,
          tiltAngle: oSacTilting ? s.oSacTiltAnim * 0.24 : flGroup ? flGroup.tiltAngle : 0,
          tiltPivot: oSacTilting ? s.oSacTiltPivot : flGroup ? flGroup.pivot : null,
          fatProgress: g.isUSac ? s.uSacFatAnim : 0,
          droopOffset: (g.isUa ? 5 * s.uaAnim : 0) + (flGroup ? flGroup.bobY : 0),
          cardFade: g.isAt ? s.atCardAnim : 0,
          strokeColor: outlineStroke,
        });
      }

      // Pass 2: all 2.5D tile bodies on top of ground shadows
      let itBlurPassesUsed = 0;
      for (const tile of sortedTiles) {
        if (!isTileVisible(tile)) continue;
        let tileScorch = 0;
        let scorchDirX = 0;
        let scorchDirY = 0;
        if (otFireCenter && !s.otRedTileIds.has(tile.id)) {
          const tCx = tile.vx + cfg.tileSize / 2;
          const tCy = tile.vy - tile.z + getTileTopHeight(tile.char, cfg) / 2;
          const dx = otFireCenter.x - tCx;
          const dy = otFireCenter.y - tCy;
          const dist = Math.hypot(dx, dy);
          if (dist < 195) {
            tileScorch = s.otRedAnim * Math.pow(1 - dist / 195, 1.3);
            scorchDirX = dx;
            scorchDirY = dy;
          }
        }

        if (useUnifiedFatUSac && uSacU && uSacTone && tile.id === uSacU.id) {
          const uTv = tileVelRef.current.get(uSacU.id);
          const uRelVx = (uTv?.vx ?? 0) - camBlurStateRef.current.vx;
          const uRelVy = (uTv?.vy ?? 0) - camBlurStateRef.current.vy;
          const uBlur = uTv?.blur ?? 0;
          const uCx = uSacU.vx + cfg.tileSize / 2;
          const uCy = uSacU.vy - uSacU.z + getTileTotalHeight(uSacU.char, cfg) / 2;
          drawWithDirectionalBlur(ctx, uCx, uCy, uRelVx, uRelVy, uBlur, scale * dpr, (targetCtx) => {
            drawFatUSacGroup(
              targetCtx,
              uSacU,
              uSacTone,
              cfg,
              s.uSacFatAnim,
              fatUSacHovered,
              tileScorch,
              scorchDirX,
              scorchDirY
            );
          });
          continue;
        }
        if (useUnifiedFatUSac && uSacTone && tile.id === uSacTone.id) {
          continue;
        }

        const isDragging = s.drag?.tileId === tile.id;
        const hostId = toneToHostId.get(tile.id);
        const attachedToneId = hostToToneId.get(tile.id);
        const isHovered =
          s.hoveredTileId === tile.id ||
          (hostId !== undefined && s.hoveredTileId === hostId) ||
          (attachedToneId !== undefined && s.hoveredTileId === attachedToneId);
        const isReplaceTarget =
          s.drag?.snap?.kind === 'replace' && s.drag.snap.targetTileId === tile.id;
        const isInsertTarget =
          s.drag?.snap?.kind === 'insert' &&
          (s.drag.snap.insertAfterId === tile.id || s.drag.snap.insertBeforeId === tile.id);
        const auRedIntensity =
          s.auRedTileIds.has(tile.id) && s.auRedTimer > 0
            ? Math.min(1, s.auRedTimer / 1.0)
            : 0;
        const otRedIntensity = s.otRedTileIds.has(tile.id) ? s.otRedAnim : 0;
        const uaYellowIntensity = s.uaYellowTileIds.has(tile.id) ? s.uaYellowAnim : 0;
        const fatProgress = s.uSacTileIds.has(tile.id) ? s.uSacFatAnim : 0;
        const fatOffsetY = uSacAttachedToneIds.has(tile.id) ? -8.5 * s.uSacFatAnim : 0;
        const scaleMultiplier = s.quaSacTileIds.has(tile.id)
          ? s.quaSacScale
          : s.utScaleTileIds.has(tile.id)
            ? s.utScale
            : 1;
        const scalePivot = s.quaSacTileIds.has(tile.id)
          ? s.quaSacPivot
          : s.utScaleTileIds.has(tile.id)
            ? s.utScalePivot
            : null;
        const cardFade = atTileIds.has(tile.id)
          ? s.atCardAnim
          : caSacTileIds.has(tile.id)
            ? s.caSacAnim
            : hiddenL4TileIds.has(tile.id)
              ? 1
              : 0;
        const isAttachedTone = !isDragging && attachedToneVowelSeed.has(tile.id);
        const { tiltAngle, tiltPivot, droopY, scaleYMultiplier } = getTileAnimMods(tile);
        const tileTv = tileVelRef.current.get(tile.id);
        const tileRelVx = (tileTv?.vx ?? 0) - camBlurStateRef.current.vx;
        const tileRelVy = (tileTv?.vy ?? 0) - camBlurStateRef.current.vy;
        const tileBlur = tileTv?.blur ?? 0;
        const tileCenterX = tile.vx + cfg.tileSize / 2;
        const tileCenterY = tile.vy - tile.z + getTileTotalHeight(tile.char, cfg) / 2;

        const l4Tile = level4Ref.current;
        const hideForShatter =
          l4Tile.shatterActive &&
          groups.some((g) => g.isToiHorn && g.id === l4Tile.shatterGroupId && g.tiles.some((gt) => gt.id === tile.id));

        // Photo-replaced hidden tiles (mít, mố, ổ, ổi, tí, tôm, tốt): hide tile, aura, shadow, flames completely
        if (hiddenL4TileIds.has(tile.id)) continue;

        // ít: gravity drop + real bouncing off walls/floor/tiles with unmistakable directional motion blur
        const itMeta = hiddenItTileIds.has(tile.id) ? l4Tile.itFallTileMeta[tile.id] : undefined;
        const itBody = itMeta ? l4Tile.itFallBodies[tile.id] : undefined;
        const itOx = itBody?.ox ?? 0;
        const itOy = itBody?.oy ?? 0;
        const itRot = itBody?.rot ?? 0;
        const itVx = itBody?.vx ?? 0;
        const itVy = itBody?.vy ?? 0;
        const itSpeed = Math.hypot(itVx, itVy);
        const itIsMoving = Boolean(itBody && itBody.started && !itBody.settled && itSpeed > 90);
        const itDropBlur = itIsMoving ? Math.min(28, itSpeed * 0.025) : 0;

        if (!hideForShatter) {
          const drawTileObj =
            itMeta && (itOx !== 0 || itOy !== 0)
              ? {
                  ...tile,
                  x: tile.x + itOx,
                  y: tile.y + itOy,
                  vx: tile.vx + itOx,
                  vy: tile.vy + itOy,
                }
              : tile;
          const itPivot = itMeta
            ? { x: tileCenterX + itOx, y: tileCenterY + itOy }
            : tiltPivot;

          // Lightweight directional blur streaks behind fast-falling ít tiles (zero full tile redraws)
          if (itMeta && itIsMoving && itSpeed > 180) {
            const normX = itVx / itSpeed;
            const normY = itVy / itSpeed;
            const trailMax = Math.min(46, itSpeed * 0.038);
            const tileH = getTileTotalHeight(tile.char, cfg);
            const isTone = isToneChar(tile.char);
            const boxW = cfg.tileSize;
            const boxH = isTone ? Math.max(18, tileH - 4) : tileH - 6;
            ctx.save();
            ctx.fillStyle = isTone ? '#f5efe0' : '#fffef8';
            ctx.strokeStyle = 'rgba(38, 24, 16, 0.4)';
            ctx.lineWidth = 1.4;
            for (let gi = 2; gi >= 1; gi--) {
              const frac = gi / 2;
              const gx = -normX * trailMax * frac;
              const gy = -normY * trailMax * frac;
              ctx.save();
              ctx.globalAlpha = gi === 2 ? 0.14 : 0.24;
              ctx.translate(tileCenterX + itOx + gx, tileCenterY + itOy + gy);
              if (itRot !== 0) ctx.rotate(itRot);
              ctx.beginPath();
              ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 7);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
            ctx.restore();
          }

          const allowItFilterBlur = !itMeta || (itIsMoving && itBlurPassesUsed < 10);
          if (itMeta && itIsMoving && allowItFilterBlur) itBlurPassesUsed++;

          drawWithDirectionalBlur(
            ctx,
            tileCenterX + itOx,
            tileCenterY + itOy,
            itMeta ? itVx : tileRelVx,
            itMeta ? itVy : tileRelVy,
            itMeta ? (allowItFilterBlur ? itDropBlur : 0) : tileBlur,
            scale * dpr,
            (targetCtx) => {
              draw25DTile(targetCtx, drawTileObj, cfg, {
                isTaCharacter: playerTileIds.has(tile.id),
                isHovered: itMeta ? false : isHovered,
                isDragging: itMeta ? false : isDragging,
                isReplaceTarget: itMeta ? false : isReplaceTarget,
                isInsertTarget: itMeta ? false : isInsertTarget,
                isQuaGlow: !itMeta && !isDragging && quaTileIds.has(tile.id),
                isAttachedTone,
                skipShadow: true,
                glowPhaseSeed: attachedToneVowelSeed.get(tile.id),
                auRedIntensity: itMeta ? 0 : auRedIntensity,
                otRedIntensity: itMeta ? 0 : otRedIntensity,
                uaYellowIntensity: itMeta ? 0 : uaYellowIntensity,
                fatProgress,
                fatOffsetY,
                scaleMultiplier,
                scalePivot,
                tiltAngle: itMeta ? itRot : tiltAngle,
                tiltPivot: itPivot,
                droopY,
                scaleYMultiplier,
                cardFade,
                scorchIntensity: itMeta ? 0 : tileScorch,
                scorchDirX,
                scorchDirY,
                time: timeSec,
              });
            }
          );
          if (!itMeta) {
            const burnRem = l4Tile.burningTiles[tile.id] ?? 0;
            if (burnRem > 0) {
              drawTileTemporaryFlames(ctx, tile, Math.min(1, burnRem / 1.0), cfg, timeSec);
            }
          }
        }

        // Translucent submerged water draft & delicate waterline meniscus where each tile meets the water surface
        if (hasAnyPoolWater(s.waterPools) && !isDragging) {
          const holdRem = s.waterHoldTimers.get(tile.id) ?? 0;
          const tZone = getTileDragZone(tile.vy, cfg, tile.char);
          const pool = s.waterPools[tZone];
          const tDepth = getWaterDepthAt(pool, tile.vx + cfg.tileSize * 0.5);
          if (tDepth >= 4) {
            const totalH = getTileTotalHeight(tile.char, cfg);
            const fl = floatingTileMap.get(tile.id);
            const tileTopY = tile.vy - tile.z + (fl ? fl.bobY : 0);
            const tileBotY = tileTopY + totalH;
            const surfY = pool.floorY - tDepth;
            const submergedPx = Math.min(totalH, tileBotY - surfY);
            if (submergedPx > 2 || holdRem > 0) {
              const alpha =
                holdRem > 0
                  ? 0.34 + 0.24 * Math.min(1, holdRem / 0.25)
                  : fl
                    ? 0.34
                    : Math.min(0.42, Math.max(0, (submergedPx - 6) / 30));
              if (alpha > 0.02) {
                const clipTopY = Math.max(tileTopY, surfY);
                const veilH = Math.max(0, tileBotY - clipTopY);
                if (veilH > 1) {
                  ctx.save();
                  if (fl && fl.tiltAngle !== 0) {
                    ctx.translate(fl.pivot.x, fl.pivot.y);
                    ctx.rotate(fl.tiltAngle);
                    ctx.translate(-fl.pivot.x, -fl.pivot.y);
                  }
                  ctx.fillStyle = `rgba(56, 178, 240, ${alpha.toFixed(3)})`;
                  ctx.beginPath();
                  ctx.roundRect(tile.vx, clipTopY, cfg.tileSize, veilH, [0, 0, 6, 6]);
                  ctx.fill();
                  // Crisp subtle meniscus gleam right where the floating tile cuts the water surface
                  if (surfY > tileTopY + 2 && surfY < tileBotY - 2) {
                    ctx.strokeStyle = 'rgba(225, 246, 255, 0.72)';
                    ctx.lineWidth = 1.6;
                    ctx.beginPath();
                    ctx.moveTo(tile.vx + 1.5, surfY);
                    ctx.lineTo(tile.vx + cfg.tileSize - 1.5, surfY);
                    ctx.stroke();
                  }
                  ctx.restore();
                }
              }
            }
          }
        }
      }

      if (
        (s.otRedAnim > 0.015 && s.otFireTiles.length > 0) ||
        s.otFireParticles.length > 0
      ) {
        drawOtFireEffect(
          ctx,
          s.otFireTiles,
          s.otFireParticles,
          cfg,
          s.otRedAnim,
          timeSec,
          'front'
        );
      }

      if (s.atCardAnim > 0.02 && s.atCardTiles.length > 0) {
        drawAtAceOfSpades(ctx, s.atCardTiles, cfg, s.atCardAnim, timeSec);
      }

      if (s.acAnim > 0.02 && s.acTiles.length > 0) {
        drawAcDevilHorns(ctx, s.acTiles, cfg, s.acAnim, timeSec);
      }

      // Hardcore Mode temporary split selection ring & aiming trajectory arrow
      if (hardcoreModeRef.current && s.hcSplitMode && playerGroup && playerGroup.tiles.length >= 2) {
        const selectedTile =
          playerGroup.tiles.find((t) => t.id === s.hcSelectedTileId) ?? playerGroup.tiles[0];
        const ts = cfg.tileSize;
        const th = getTileTotalHeight(selectedTile.char, cfg);
        const cx = selectedTile.vx + ts * 0.5;
        const cy = selectedTile.vy - selectedTile.z + th * 0.5;
        const pulse = 1 + Math.sin(timeSec * 8) * 0.06;

        ctx.save();
        ctx.strokeStyle = '#ff2334';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([7, 4]);
        ctx.strokeRect(
          selectedTile.vx - 5 * pulse,
          selectedTile.vy - selectedTile.z - 5 * pulse,
          ts + 10 * pulse,
          th + 10 * pulse
        );
        ctx.setLineDash([]);

        // Determine aim direction from either desktop drag or mobile joystick
        let ax = s.hcAimDragging ? s.hcAimDirX : 0;
        let ay = s.hcAimDragging ? s.hcAimDirY : 0;
        const joy = joystickRef?.current;
        if (!s.hcAimDragging && joy && Math.hypot(joy.x, joy.y) > 0.12) {
          ax = joy.x;
          ay = joy.y;
        }
        const amag = Math.hypot(ax, ay);
        if (amag > 0.12) {
          const nx = ax / amag;
          const ny = ay / amag;
          const len = 58 + Math.min(1, amag) * 44;
          const ex = cx + nx * len;
          const ey = cy + ny * len;
          ctx.strokeStyle = '#ff2334';
          ctx.fillStyle = '#ff2334';
          ctx.lineWidth = 3.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          // Arrowhead
          const ang = Math.atan2(ny, nx);
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - Math.cos(ang - 0.52) * 14, ey - Math.sin(ang - 0.52) * 14);
          ctx.lineTo(ex - Math.cos(ang + 0.52) * 14, ey - Math.sin(ang + 0.52) * 14);
          ctx.closePath();
          ctx.fill();

          // Dotted soft-landing preview
          ctx.beginPath();
          ctx.arc(ex + nx * 16, ey + ny * 16, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (s.caAnim > 0.02 && s.caTiles.length > 0) {
        drawCaSingingNotes(ctx, s.caTiles, cfg, s.caAnim, timeSec);
      }

      if (s.caSacAnim > 0.02 && s.caSacTiles.length > 0) {
        drawCaSacFriedFish(ctx, s.caSacTiles, cfg, s.caSacAnim, s.caSacFishHovered, timeSec);
      }

      // ớt: cursor-directed fire breath stream
      const otForBreath = groups.find((g) => g.isOt);
      if (otForBreath && level4Ref.current.otBreathingFire) {
        drawOtDirectedFireBreath(
          ctx,
          otForBreath,
          cursorWorldRef.current.x,
          cursorWorldRef.current.y,
          cfg,
          timeSec
        );
      }

      if (s.catGrains.length > 0) {
        drawCatSandGrains(ctx, s.catGrains, s.sandSorted, viewTop, viewBot);
      }

      if (s.tuaSacDrops.length > 0) {
        drawTuaSacWaterDrops(ctx, s.tuaSacDrops);
      }

      if (s.floorCandy) {
        drawFloorCandy(
          ctx,
          s.floorCandy.x,
          s.floorCandy.y,
          s.floorCandy.popAnim,
          s.floorCandy.hovered,
          timeSec
        );
      }

      if (
        s.currentRoom === 1 &&
        qTileRoom1 &&
        !hasRoom1Qua &&
        !s.hasCreatedRoom1Qua &&
        getFontStyle() === 'handwriting' &&
        !hardcoreModeRef.current &&
        isTileVisible(qTileRoom1)
      ) {
        drawQLetterCaption(ctx, qTileRoom1, cfg, s.drag?.tileId === qTileRoom1.id);
      }

      // Hardcore magnet 1s telegraph symbol + countdown ring before pulling
      if (
        hardcoreModeRef.current &&
        s.hcMagnetTarget &&
        !s.tacCutscene &&
        !s.room1GateCutscene
      ) {
        const mag = s.hcMagnetTarget;
        const mt = s.tiles.find((t) => t.id === mag.tileId);
        const an = s.tiles.find((t) => t.id === mag.anchorId);
        if (mt && an) {
          const mtH = getTileTopHeight(mt.char, cfg);
          const mtCx = mt.vx + cfg.tileSize * 0.5;
          const mtCy = mt.vy - mt.z + mtH * 0.5;
          const slotX = an.vx + mag.offsetX;
          const slotY = an.vy - an.z + mag.offsetY;
          const slotCx = slotX + cfg.tileSize * 0.5;
          const slotCy = slotY + mtH * 0.5;
          const progress = Math.max(0, Math.min(1, mag.chargeTimer / 1.0));
          const pulling = progress >= 1;
          const midX = (mtCx + slotCx) * 0.5;
          const midY = Math.min(mtCy, slotCy) - 18;
          const pulse = 1 + Math.sin(timeSec * (pulling ? 20 : 12)) * 0.08;

          ctx.save();
          // Dashed attraction line between tile and target slot
          ctx.beginPath();
          ctx.setLineDash([5, 4]);
          ctx.lineDashOffset = -timeSec * (pulling ? 42 : 20);
          ctx.moveTo(mtCx, mtCy);
          ctx.lineTo(slotCx, slotCy);
          ctx.strokeStyle = pulling ? '#ff2a3c' : `rgba(239, 38, 53, ${0.55 + progress * 0.4})`;
          ctx.lineWidth = pulling ? 3 : 2.2;
          ctx.stroke();
          ctx.setLineDash([]);

          // Subtle dashed slot preview outline at destination
          ctx.strokeStyle = `rgba(239, 38, 53, ${0.35 + progress * 0.45})`;
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(slotX + 3, slotY + 3, cfg.tileSize - 6, mtH - 6);
          ctx.setLineDash([]);

          // Badge with countdown ring and U-shaped magnet glyph
          ctx.translate(midX, midY);
          ctx.scale(pulse, pulse);

          const r = 14;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fillStyle = '#1b0709';
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = 'rgba(255, 224, 224, 0.32)';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(0, 0, r, -Math.PI * 0.5, -Math.PI * 0.5 + progress * Math.PI * 2);
          ctx.strokeStyle = pulling ? '#ff2a3c' : '#ff5261';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.stroke();

          // U-shaped magnet icon
          ctx.strokeStyle = '#fff0f0';
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.moveTo(-5, -5.5);
          ctx.lineTo(-5, 0.5);
          ctx.arc(0, 0.5, 5, Math.PI, 0, true);
          ctx.lineTo(5, -5.5);
          ctx.stroke();
          // Red pole tips
          ctx.fillStyle = '#ff384a';
          ctx.fillRect(-6.4, -6.5, 2.8, 3);
          ctx.fillRect(3.6, -6.5, 2.8, 3);

          ctx.restore();
        }
      }

      const minBubbleTopY = s.cameraY + 12;
      beginSpeechBubbleFrame(
        timeSec,
        isActiveRef.current && !isPausedRef.current && outcomeRef.current === 'PLAYING',
        slowerSpeedRef.current
      );
      if (!s.tacCutscene && !s.room1GateCutscene) {
        // Draw player ("ta" / first-person) bubble first so it anchors cleanly at its natural height above the player
        if (
          nonTaFirstPerson &&
          s.firstPersonNoticeAnim > 0.02 &&
          s.firstPersonNoticeWord === nonTaFirstPerson.text
        ) {
          drawSpeechBubble(
            ctx,
            nonTaFirstPerson.tiles,
            cfg,
            'các từ dùng để chỉ ngôi thứ nhất (ví dụ như "ta", "tôi", "tao", "tớ",...) có thể trở thành người chơi!',
            s.firstPersonNoticeAnim,
            timeSec,
            minBubbleTopY
          );
        } else if (playerGroup && s.taHintAnim > 0.02) {
          drawSpeechBubble(
            ctx,
            playerGroup.tiles,
            cfg,
            'tôi là nhân vật mà bạn sẽ di chuyển, hãy nhấn chuột về bất kỳ phương nào, tôi sẽ đi về phương ấy.',
            s.taHintAnim,
            timeSec,
            minBubbleTopY
          );
        }

        if (qTileRoom1 && !hasRoom1Qua && !s.hasCreatedRoom1Qua) {
          drawSpeechBubble(
            ctx,
            [qTileRoom1],
            cfg,
            'ghép thành chữ **"qua"** để qua màn!',
            1.0,
            timeSec,
            minBubbleTopY
          );
        } else if (
          qTileRoom1 &&
          s.currentRoom === 1 &&
          s.room1GateQHintAnim > 0.02 &&
          s.room1GateQHintText
        ) {
          drawSpeechBubble(
            ctx,
            [qTileRoom1],
            cfg,
            s.room1GateQHintText,
            s.room1GateQHintAnim,
            timeSec,
            minBubbleTopY
          );
        }

        if (cTileRoom2 && s.currentRoom === 2 && !s.hasCompletedTac) {
          drawSpeechBubble(
            ctx,
            [cTileRoom2],
            cfg,
            'ghép lại thành chữ **"tác"**',
            1.0,
            timeSec,
            minBubbleTopY
          );
        }

        const tTileForSplitHint =
          s.taSplitHintAnim > 0.02 ? s.tiles.find((t) => t.char === 't') ?? null : null;
        if (tTileForSplitHint && s.taSplitHintAnim > 0.02) {
          drawSpeechBubble(
            ctx,
            [tTileForSplitHint],
            cfg,
            'cần phải ghép lại thành từ "ta" thì mới có thể di chuyển',
            s.taSplitHintAnim,
            timeSec,
            minBubbleTopY
          );
        }

        if (looseRoom1A && s.room1NoPlayerHintAnim > 0.02) {
          drawSpeechBubble(
            ctx,
            [looseRoom1A],
            cfg,
            'để qua màn, cần di chuyển nhân vật ngôi thứ nhất (ví dụ như "ta", "tôi", "tao", "tớ",...) ra cửa qua màn!',
            s.room1NoPlayerHintAnim,
            timeSec,
            minBubbleTopY
          );
        }

        if (qTileRoom3 && q3Eligible && s.q3HintPhase === 'asking' && s.q3PromptAnim > 0.02) {
          const rects = drawHintAskBubble(
            ctx,
            qTileRoom3,
            cfg,
            'bạn có cần **mẹo** không?',
            s.q3PromptAnim,
            s.hoveredQ3Choice,
            timeSec,
            minBubbleTopY
          );
          if (rects) {
            s.q3YesRect = rects.yesRect;
            s.q3NoRect = rects.noRect;
          }
        } else {
          s.q3YesRect = null;
          s.q3NoRect = null;
        }

        if (qTileRoom3 && q3Eligible && s.q3HintPhase === 'showing' && s.q3HintAnim > 0.02) {
          drawSpeechBubble(
            ctx,
            [qTileRoom3],
            cfg,
            '**mẹo:** ghép thành từ **"tớ"**, còn chữ a thì ghép vào **"qu"** để có **"qua"**!',
            s.q3HintAnim,
            timeSec,
            minBubbleTopY
          );
        }

        if (!s.hasCompletedTac && s.acAnim > 0.02 && s.acTiles.length > 0) {
          const baseAcSpot = s.acTiles.filter((t) => !isToneChar(t.char));
          const refAcSpot = baseAcSpot.length > 0 ? baseAcSpot : s.acTiles;
          const acSpotX =
            (Math.min(...refAcSpot.map((t) => t.vx)) +
              Math.max(...refAcSpot.map((t) => t.vx)) +
              cfg.tileSize) /
            2;
          const acSpotY = refAcSpot[0].vy - refAcSpot[0].z + cfg.tileSize / 2 - 4;
          drawSpotlightOverlay(
            ctx,
            cfg.worldWidth,
            s.cameraY,
            VIEW_H,
            acSpotX,
            acSpotY,
            138,
            s.acAnim * 0.92,
            timeSec,
            {
              left: s.cameraX - offsetX / scale - 24,
              top: s.cameraY - offsetY / scale - 24,
              width: canvas.width / (scale * dpr) + 48,
              height: canvas.height / (scale * dpr) + 48,
            }
          );
        }

        if (!s.hasCompletedTac && acGroup && s.acAnim > 0.02) {
          const acLine = AC_DIALOGUE_LINES[Math.min(AC_DIALOGUE_LINES.length - 1, s.acStep)];
          const acRects = drawPagedDialogueBubble(
            ctx,
            acGroup.tiles,
            cfg,
            acLine,
            s.acStep,
            AC_DIALOGUE_LINES.length,
            s.acAnim,
            s.hoveredAcArrow,
            timeSec,
            false,
            minBubbleTopY
          );
          s.acPrevRect = acRects?.prevRect ?? null;
          s.acNextRect = acRects?.nextRect ?? null;
        } else {
          s.acPrevRect = null;
          s.acNextRect = null;
        }
      } else {
        s.q3YesRect = null;
        s.q3NoRect = null;
        s.acPrevRect = null;
        s.acNextRect = null;
      }

      if (tauGroup && s.tauAnim > 0.02) {
        drawSpeechBubble(ctx, tauGroup.tiles, cfg, 'mi làm chi rứa?', s.tauAnim, timeSec, minBubbleTopY);
      }

      if (auGroup && s.auAnim > 0.02) {
        drawSpeechBubble(ctx, auGroup.tiles, cfg, 'đỏ au', s.auAnim, timeSec, minBubbleTopY);
      }

      if (tuGroup && s.tuAnim > 0.02) {
        drawSpeechBubble(
          ctx,
          tuGroup.tiles,
          cfg,
          'đã đi tu là không có gái gú vợ chồng gì hết!',
          s.tuAnim,
          timeSec,
          minBubbleTopY
        );
      }

      if (aSacGroup && s.aSacAnim > 0.02) {
        drawSpeechBubble(ctx, aSacGroup.tiles, cfg, 'á!!!', s.aSacAnim, timeSec, minBubbleTopY);
      }

      if (oSacGroup && s.oSacAnim > 0.02) {
        drawSpeechBubble(ctx, oSacGroup.tiles, cfg, 'ớ?', s.oSacAnim, timeSec, minBubbleTopY);
      }

      if (taSacGroup && s.taSacAnim > 0.02) {
        drawSpeechBubble(ctx, taSacGroup.tiles, cfg, 'tá = 12', s.taSacAnim, timeSec, minBubbleTopY);
      }

      if (otGroup && s.otAnim > 0.02) {
        drawSpeechBubble(
          ctx,
          otGroup.tiles,
          cfg,
          'quả gì mà cay cay thế xin thưa rằng quả: ',
          s.otAnim,
          timeSec,
          minBubbleTopY
        );
      }

      if (uaGroup && s.uaAnim > 0.02) {
        drawSpeechBubble(ctx, uaGroup.tiles, cfg, '🥀', s.uaAnim, timeSec, minBubbleTopY);
      }

      // Level 4 foreground effects, cutouts, translucent speech bubbles, birds, termites, hearts, crayon
      if (inActiveRoom4) {
        drawLevel4ForegroundEffects(
          ctx,
          visibleL4Groups,
          l4Draw,
          cfg,
          timeSec,
          cursorWorldRef.current,
          minBubbleTopY
        );
      }

      if (s.quatBubbles.length > 0) {
        drawQuatShoutBubbles(
          ctx,
          s.quatBubbles,
          s.quatAnchor.x,
          s.quatAnchor.y,
          cfg.worldWidth,
          timeSec
        );
      }

      if (s.tacCutscene) {
        drawSpotlightOverlay(
          ctx,
          cfg.worldWidth,
          s.cameraY,
          VIEW_H,
          s.tacCutscene.spotX,
          s.tacCutscene.spotY,
          s.tacCutscene.spotRadius,
          s.tacCutscene.dimAnim,
          timeSec,
          {
            left: s.cameraX - offsetX / scale - 24,
            top: s.cameraY - offsetY / scale - 24,
            width: canvas.width / (scale * dpr) + 48,
            height: canvas.height / (scale * dpr) + 48,
          }
        );
        const tacTilesForBubble = s.tacCutscene.tileIds
          .map((id) => s.tiles.find((t) => t.id === id))
          .filter((t): t is LetterTile => Boolean(t));
        const activeTacLines = hardcoreModeRef.current
          ? TAC_HARDCORE_DIALOGUE_LINES
          : TAC_DIALOGUE_LINES;
        const tacLine =
          activeTacLines[Math.min(activeTacLines.length - 1, s.tacCutscene.step)];
        if (s.tacCutscene.pendingGuideResume) {
          s.tacCutscene.prevRect = null;
          s.tacCutscene.nextRect = null;
          s.tacCutscene.yesRect = null;
          s.tacCutscene.noRect = null;
        } else if (!hardcoreModeRef.current && s.tacCutscene.step === TAC_GUIDE_CHOICE_STEP) {
          const hoveredControl =
            s.tacCutscene.hoveredArrow === 'prev' ||
            s.tacCutscene.hoveredArrow === 'yes' ||
            s.tacCutscene.hoveredArrow === 'no'
              ? s.tacCutscene.hoveredArrow
              : null;
          const tacChoiceRects = drawChoiceDialogueBubble(
            ctx,
            tacTilesForBubble,
            cfg,
            tacLine,
            Math.min(1, s.tacCutscene.dimAnim * 1.4),
            hoveredControl,
            timeSec,
            minBubbleTopY
          );
          s.tacCutscene.prevRect = tacChoiceRects?.prevRect ?? null;
          s.tacCutscene.nextRect = null;
          s.tacCutscene.yesRect = tacChoiceRects?.yesRect ?? null;
          s.tacCutscene.noRect = tacChoiceRects?.noRect ?? null;
        } else {
          const tacRects = drawPagedDialogueBubble(
            ctx,
            tacTilesForBubble,
            cfg,
            tacLine,
            s.tacCutscene.step,
            activeTacLines.length,
            Math.min(1, s.tacCutscene.dimAnim * 1.4),
            s.tacCutscene.hoveredArrow === 'prev' || s.tacCutscene.hoveredArrow === 'next'
              ? s.tacCutscene.hoveredArrow
              : null,
            timeSec,
            true,
            minBubbleTopY
          );
          s.tacCutscene.prevRect = tacRects?.prevRect ?? null;
          s.tacCutscene.nextRect = tacRects?.nextRect ?? null;
          s.tacCutscene.yesRect = null;
          s.tacCutscene.noRect = null;
        }
      }

      if (s.fadingSpotlights.length > 0) {
        const spotBounds = {
          left: s.cameraX - offsetX / scale - 24,
          top: s.cameraY - offsetY / scale - 24,
          width: canvas.width / (scale * dpr) + 48,
          height: canvas.height / (scale * dpr) + 48,
        };
        for (const sp of s.fadingSpotlights) {
          drawSpotlightOverlay(
            ctx,
            cfg.worldWidth,
            s.cameraY,
            VIEW_H,
            sp.spotX,
            sp.spotY,
            sp.spotRadius,
            Math.max(0, sp.dimAnim),
            timeSec,
            spotBounds
          );
        }
      }

      if (s.room1GateCutscene) {
        drawSpotlightOverlay(
          ctx,
          cfg.worldWidth,
          s.cameraY,
          VIEW_H,
          s.room1GateCutscene.spotX,
          s.room1GateCutscene.spotY,
          s.room1GateCutscene.spotRadius,
          s.room1GateCutscene.dimAnim,
          timeSec,
          {
            left: s.cameraX - offsetX / scale - 24,
            top: s.cameraY - offsetY / scale - 24,
            width: canvas.width / (scale * dpr) + 48,
            height: canvas.height / (scale * dpr) + 48,
          }
        );
        const gateTilesForBubble = s.room1GateCutscene.tileIds
          .map((id) => s.tiles.find((t) => t.id === id))
          .filter((t): t is LetterTile => Boolean(t));
        const hcGateLines = [
          'từ từ đã nào...',
          `bạn mới hoàn thành ${room1FoundCount}/6 từ của màn 1`,
          'nếu bạn muốn thoát ra khỏi đây...',
          'bạn phải hoàn thành đủ tất cả các từ để nhận thành tựu [vua tiếng việt] trong chế độ này!',
        ];
        const activeGateLines = hardcoreModeRef.current ? hcGateLines : ROOM1_GATE_DIALOGUE_LINES;
        const clampedGateStep = Math.min(activeGateLines.length - 1, s.room1GateCutscene.step);
        const gateLine = activeGateLines[clampedGateStep];
        const useSplashFont = hardcoreModeRef.current && clampedGateStep === activeGateLines.length - 1;
        const gateRects = drawPagedDialogueBubble(
          ctx,
          gateTilesForBubble,
          cfg,
          gateLine,
          clampedGateStep,
          activeGateLines.length,
          Math.min(1, s.room1GateCutscene.dimAnim * 1.4),
          s.room1GateCutscene.hoveredArrow,
          timeSec,
          true,
          minBubbleTopY,
          useSplashFont ? '"Splash", cursive' : undefined
        );
        s.room1GateCutscene.prevRect = gateRects?.prevRect ?? null;
        s.room1GateCutscene.nextRect = gateRects?.nextRect ?? null;
      }

      if (s.quoSwipe) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawQuoShadowSwipe(
          ctx,
          canvas.width / dpr,
          canvas.height / dpr,
          s.quoSwipe.elapsed / s.quoSwipe.duration
        );
      }

      if (s.rewind) {
        ctx.setTransform(scale * dpr, 0, 0, scale * dpr, offsetX * dpr, offsetY * dpr);
        const inSlowMo = s.rewind.elapsed < s.rewind.slowMoDur;
        const phase = inSlowMo ? 'slowmo' : 'rewind';
        const prog = inSlowMo
          ? s.rewind.elapsed / s.rewind.slowMoDur
          : (s.rewind.elapsed - s.rewind.slowMoDur) / s.rewind.rewindDur;
        drawRewindOverlay(ctx, VIEW_W, VIEW_H, phase, Math.min(1, prog), timeSec);
      }

      if (s.introFade > 0.005) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = `rgba(255, 254, 248, ${s.introFade})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      ctx.restore();
      didCtxSave = false;

      // Screen-space Level 4 overlays (tím purple wash, tối dim brightness, ti meme)
      if (inActiveRoom4) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawLevel4ScreenOverlays(
          ctx,
          canvas.width / dpr,
          canvas.height / dpr,
          level4Ref.current,
          timeSec
        );
        ctx.restore();
      }
      } catch (err) {
        if (didCtxSave) {
          try {
            ctx.restore();
          } catch {
            // ignore restore error
          }
        }
        console.error(err);
      } finally {
        animId = requestAnimationFrame(step);
      }
    };

    animId = requestAnimationFrame(step);
    return () => {
      resizeRef.current = null;
      unsubMobilePerf();
      unsubHardcore();
      ro?.disconnect();
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('blur', clearInputLocks);
      window.removeEventListener('pointerdown', handleWindowPointerDown, true);
      window.removeEventListener('pointerup', handleWindowPointerEnd, true);
      window.removeEventListener('pointercancel', handleWindowPointerEnd, true);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      soundFX.setImSilence(false);
      soundFX.stopLoveMomentMusic();
      soundFX.stopFireBreathSound();
      onTiBillionChangeRef.current?.(false);
    };
  }, [showBanner]);

  const toWorld = (clientX: number, clientY: number, pointerType?: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return { wx: 0, wy: 0 };
    const resolved = resolvePointerClientCoords(pointerType, clientX, clientY);
    const local = clientToElementLocal(canvas, resolved.clientX, resolved.clientY);
    const { scale, offsetX, offsetY } = stateRef.current.viewTransform;
    return {
      wx: (local.x - offsetX) / scale + stateRef.current.cameraX,
      wy: (local.y - offsetY) / scale + stateRef.current.cameraY,
    };
  };

  const inChoiceRect = (r: HintChoiceRect | null, wx: number, wy: number) =>
    Boolean(r && wx >= r.x - 2 && wx <= r.x + r.w + 2 && wy >= r.y - 2 && wy <= r.y + r.h + 2);

  const isZoneInCurrentRoom = (zone: DragZone): boolean => {
    const s = stateRef.current;
    if (s.currentRoom === 1) return zone === 'room1' || (!s.lockedDoor1 && zone === 'hallway');
    if (s.currentRoom === 2) {
      return zone === 'room2' || zone === 'hallway' || (!s.lockedDoor2 && zone === 'hallway2');
    }
    if (s.currentRoom === 3) {
      return zone === 'room3' || zone === 'hallway2' || (!s.lockedDoor3 && zone === 'hallway3');
    }
    if (level4Ref.current.inRoom5) {
      return zone === 'room5' || zone === 'hallway4';
    }
    return zone === 'room4' || zone === 'hallway3' || (!level4Ref.current.lockedDoor4 && zone === 'hallway4');
  };

  const isPointInCurrentRoom = (wy: number): boolean => {
    const s = stateRef.current;
    const cfg = WORLD_CONFIG;
    if (s.currentRoom === 1) {
      const maxY = s.lockedDoor1 ? cfg.room1Bottom : cfg.room2Top;
      return wy >= cfg.room1Top && wy <= maxY;
    }
    if (s.currentRoom === 2) {
      const minY = s.lockedDoor1 ? cfg.room1Bottom + 10 : cfg.room1Bottom;
      const maxY = s.lockedDoor2 ? cfg.room2Bottom : cfg.room3Top;
      return wy >= minY && wy <= maxY;
    }
    if (s.currentRoom === 3) {
      const minY = s.lockedDoor2 ? cfg.room2Bottom + 10 : cfg.room2Bottom;
      const maxY = s.lockedDoor3 ? cfg.room3Bottom : cfg.room4Top;
      return wy >= minY && wy <= maxY;
    }
    if (level4Ref.current.inRoom5) {
      const minY = level4Ref.current.lockedDoor4 ? cfg.room4Bottom + 10 : cfg.room4Bottom;
      return wy >= minY && wy <= cfg.room5Bottom;
    }
    const minY = s.lockedDoor3 ? cfg.room3Bottom + 10 : cfg.room3Bottom;
    const maxY = level4Ref.current.lockedDoor4 ? cfg.room4Bottom : cfg.room5Top;
    return wy >= minY && wy <= maxY;
  };

  const isOverCaSacFish = (wx: number, wy: number): boolean => {
    const s = stateRef.current;
    if (s.caSacAnim <= 0.45 || s.caSacTiles.length === 0) return false;
    const fishZone = getTileDragZone(s.caSacTiles[0].y, WORLD_CONFIG, s.caSacTiles[0].char);
    if (!isZoneInCurrentRoom(fishZone)) return false;
    const baseFish = s.caSacTiles.filter((t) => !isToneChar(t.char));
    const refFish = baseFish.length > 0 ? baseFish : s.caSacTiles;
    const fCx =
      (Math.min(...refFish.map((t) => t.vx)) +
        Math.max(...refFish.map((t) => t.vx)) +
        WORLD_CONFIG.tileSize) /
      2;
    const fCy =
      (Math.min(...refFish.map((t) => t.vy)) +
        Math.max(...refFish.map((t) => t.vy)) +
        WORLD_CONFIG.tileSize +
        WORLD_CONFIG.tileDepth) /
      2;
    return Math.hypot((wx - fCx) / 72, (wy - (fCy + 4)) / 44) <= 1.05;
  };

  const collectCaSacFish = () => {
    const s = stateRef.current;
    if (s.caSacTiles.length === 0) return;
    const cfg = WORLD_CONFIG;
    const refTile = s.caSacTiles[0];
    const zone = getTileDragZone(refTile.y, cfg, refTile.char);
    const sortedFish = [...s.caSacTiles].sort((a, b) => a.x - b.x);
    const offsets = [
      { dx: -44, dy: -16, vx: -58, vy: -32 },
      { dx: 36, dy: 24, vx: 55, vy: 28 },
      { dx: 8, dy: -52, vx: 22, vy: -52 },
    ];
    sortedFish.forEach((ft, idx) => {
      const off = offsets[idx % offsets.length];
      const bTile = getZoneBounds(zone, cfg, ft.char);
      ft.x = Math.max(bTile.minX, Math.min(bTile.maxX, ft.x + off.dx));
      ft.y = Math.max(bTile.minY, Math.min(bTile.maxY, ft.y + off.dy));
      ft.flyVx = off.vx;
      ft.flyVy = off.vy;
      ft.z = 11;
    });
    s.caSacAnim = 0;
    s.caSacTimer = 0;
    s.caSacTiles = [];
    s.caSacFishHovered = false;
    s.drag = null;
    s.wasAnyTileMoving = true;
    soundFX.playFishCollect();
    triggerAchievement('có con cá chiên');
    onSaveProgressRef.current({
      currentRoom: s.currentRoom,
      tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
      hasSteeredTa: s.hasSteeredTa,
      hasCompletedTac: s.hasCompletedTac,
      hasSeenAc: s.hasSeenAc,
    });
  };

  const collectFloorCandy = () => {
    const s = stateRef.current;
    if (!s.floorCandy) return;
    s.floorCandy = null;
    soundFX.playCandyCollect();
    triggerAchievement('viên cẹo của ác nhân!');
  };

  const stirSandAt = (wx: number, wy: number, moveVx: number, moveVy: number, burst = false) => {
    const s = stateRef.current;
    if (s.catGrains.length === 0 || !isPointInCurrentRoom(wy)) return false;
    const radius = burst ? 24 : 38;
    const rSq = radius * radius;
    let touched = 0;

    for (let i = 0; i < s.catGrains.length; i++) {
      const g = s.catGrains[i];
      if (!isZoneInCurrentRoom(g.zone)) continue;
      const dx = g.x - wx;
      const dy = g.y - wy;
      const dSq = dx * dx + dy * dy;
      if (dSq <= rSq) {
        const d = Math.sqrt(dSq);
        touched++;
        const falloff = 1 - d / radius;
        const inv = d > 1 ? 1 / d : 1;
        const radialPush = (burst ? 165 : 85) * falloff;
        g.settled = false;
        g.vx += moveVx * 0.26 * falloff + dx * inv * radialPush + (Math.random() - 0.5) * 75;
        g.vy -= (burst ? 185 : 105) * (0.45 + 0.65 * falloff) + Math.random() * 95;
      }
    }

    if (touched === 0) return false;
    s.sandActive = true;
    s.sandSorted = false;

    const now = performance.now();
    if (now - s.lastSandSoundAt > 90) {
      s.lastSandSoundAt = now;
      soundFX.playSandRustle();
    }
    return true;
  };

  const stirWaterAt = (wx: number, wy: number, moveVx: number, moveVy: number, burst = false) => {
    const s = stateRef.current;
    if (!isPointInCurrentRoom(wy)) return false;
    const zone = getTileDragZone(wy, WORLD_CONFIG, 'a');
    const pool = s.waterPools[zone];
    if (!pool) return false;
    const depth = getWaterDepthAt(pool, wx);
    const hitPadTop = burst ? 34 : 24;
    if (depth < 1.5 || wy < pool.floorY - depth - hitPadTop || wy > pool.floorY + 14) {
      return false;
    }

    if (burst) {
      const strength = Math.min(1.15, Math.max(0.55, depth / 20));
      if (!splashWaterAt(pool, wx, 56, strength)) return false;
      s.waterActive = true;

      // Crisp fountain-like crown splash of surrounding water shooting upward
      const splashCount = Math.min(
        MAX_AIRBORNE_WATER_DROPS - s.tuaSacDrops.length,
        Math.round(14 + Math.min(10, depth * 0.22))
      );
      const surfaceY = pool.floorY - depth;
      for (let k = 0; k < splashCount; k++) {
        const ratio = splashCount > 1 ? k / (splashCount - 1) - 0.5 : 0; // -0.5..0.5
        const isCenter = Math.abs(ratio) < 0.18;
        const spreadX = ratio * (isCenter ? 36 : 82) + (Math.random() - 0.5) * 14;
        const upSpeed = (isCenter ? 240 : 145) + Math.random() * (isCenter ? 130 : 105);
        const sideSpeed = ratio * 280 + (Math.random() - 0.5) * 65;
        s.tuaSacDrops.push({
          x: Math.max(pool.minX + 3, Math.min(pool.maxX - 3, wx + spreadX)),
          y: surfaceY - 1,
          vx: sideSpeed,
          vy: -upSpeed,
          floorY: pool.floorY,
          size: 1.7 + Math.random() * (isCenter ? 1.9 : 1.4),
          settled: false,
          tone: 1,
          zone,
        });
      }
    } else {
      const radius = 48;
      const pushVx = Math.abs(moveVx) > 10 ? moveVx : (Math.random() < 0.5 ? -1 : 1) * 120;
      if (!displaceWaterAt(pool, wx, radius, pushVx)) return false;
      s.waterActive = true;
      const swipeDrops = Math.min(2, MAX_AIRBORNE_WATER_DROPS - s.tuaSacDrops.length);
      for (let k = 0; k < swipeDrops; k++) {
        s.tuaSacDrops.push({
          x: wx + (Math.random() - 0.5) * 20,
          y: pool.floorY - depth - 1,
          vx: moveVx * 0.25 + (Math.random() - 0.5) * 100,
          vy: -Math.max(70, Math.abs(moveVy) * 0.15 + 85 + Math.random() * 65),
          floorY: pool.floorY,
          size: 1.6 + Math.random() * 1.3,
          settled: false,
          tone: 1,
          zone,
        });
      }
    }

    const now = performance.now();
    if (now - s.lastWaterSoundAt > 110) {
      s.lastWaterSoundAt = now;
      soundFX.playWaterSplash(burst ? 0.85 : 0.45);
    }
    return true;
  };

  const completeTacCutscene = () => {
    const s = stateRef.current;
    const cut = s.tacCutscene;
    if (!cut) return;
    const cfg = WORLD_CONFIG;

    if (cut.dimAnim > 0.01) {
      s.fadingSpotlights.push({
        spotX: cut.spotX,
        spotY: cut.spotY,
        spotRadius: cut.spotRadius,
        dimAnim: cut.dimAnim,
      });
    }
    s.tacCutscene = null;
    s.hasCompletedTac = true;
    s.drag = null;
    s.floorSteering = false;
    s.velX = 0;
    s.velY = 0;

    const tTile = s.tiles.find((t) => t.id === cut.tId);
    const aTile = s.tiles.find((t) => t.id === cut.aId);
    const cTile = s.tiles.find((t) => t.id === cut.cId);
    const toneTile = s.tiles.find((t) => t.id === cut.toneId);

    if (tTile && aTile) {
      tTile.flyVx = 0;
      tTile.flyVy = 0;
      aTile.flyVx = 0;
      aTile.flyVy = 0;
      // Keep "ta" snapped cleanly together after "c" and "´" launch out
      aTile.x = tTile.x + cfg.tileStep;
      aTile.y = tTile.y;

      const zone = getTileDragZone(aTile.y, cfg, aTile.char);
      const immune: string[] = [];

      if (cTile) {
        const cb = getZoneBounds(zone, cfg, cTile.char);
        const launchRight = aTile.x + cfg.tileSize * 2 + 28 <= cb.maxX + cfg.tileSize;
        if (launchRight) {
          cTile.x = Math.min(cb.maxX, aTile.x + cfg.tileSize + 24);
          cTile.y = Math.max(cb.minY, Math.min(cb.maxY, aTile.y));
          cTile.flyVx = 310;
          cTile.flyVy = aTile.y > (cfg.room2Top + cfg.room2Bottom) / 2 ? -155 : 155;
        } else {
          cTile.x = Math.max(cb.minX, tTile.x - cfg.tileSize - 24);
          cTile.y = Math.max(cb.minY, Math.min(cb.maxY, tTile.y));
          cTile.flyVx = -310;
          cTile.flyVy = aTile.y > (cfg.room2Top + cfg.room2Bottom) / 2 ? -155 : 155;
        }
        cTile.z = 12;
        immune.push(cTile.id);
      }

      if (toneTile) {
        const tb = getZoneBounds(zone, cfg, toneTile.char);
        const goUp = aTile.y - 46 >= tb.minY;
        toneTile.x = Math.max(tb.minX, Math.min(tb.maxX, aTile.x + 14));
        toneTile.y = goUp
          ? Math.max(tb.minY, aTile.y - 46)
          : Math.min(tb.maxY, aTile.y + cfg.tileSize + 18);
        toneTile.flyVx = 175;
        toneTile.flyVy = goUp ? -260 : 260;
        toneTile.z = 14;
        immune.push(toneTile.id);
      }

      s.tacEjectImmuneIds = new Set(immune);
      s.tacEjectImmuneTimer = 0.85;
      s.wasAnyTileMoving = immune.length > 0;

      if (
        cut.spawnCandyAfter &&
        !s.floorCandy &&
        !savedProgressRef.current.achievements?.includes('viên cẹo của ác nhân!')
      ) {
        const zb = getZoneBounds(zone, cfg, 'a');
        const taCx = (tTile.x + aTile.x + cfg.tileSize) / 2;
        const cy = aTile.y + cfg.tileSize + 64;
        s.floorCandy = {
          x: Math.max(zb.minX + 26, Math.min(zb.maxX - 26, taCx)),
          y:
            cy > zb.maxY - 24
              ? Math.max(zb.minY + 34, aTile.y - 54)
              : Math.min(zb.maxY - 12, cy),
          popAnim: 0.05,
          hovered: false,
        };
      }
    }

    soundFX.playPopBig();
    soundFX.playSecretOpen();
    onSaveProgressRef.current({
      currentRoom: s.currentRoom,
      tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
      hasSteeredTa: s.hasSteeredTa,
      hasCompletedTac: true,
      hasSeenAc: s.hasSeenAc,
    });
  };

  const hitTestTile = (wx: number, wy: number): LetterTile | null => {
    const s = stateRef.current;
    const { tiles } = s;
    const { tileSize } = WORLD_CONFIG;
    const l4Hit = level4Ref.current;
    const hitGroups = computeWordGroups(tiles, WORLD_CONFIG, null);
    const hiddenPhotoIds = getHiddenLevel4TileIds(hitGroups);
    const ordered = [...tiles].sort((a, b) => b.vy - a.vy || b.vx - a.vx);
    for (const t of ordered) {
      if (!isZoneInCurrentRoom(getTileDragZone(t.y, WORLD_CONFIG, t.char))) continue;
      if (l4Hit.itFallingActive && l4Hit.itFallTileMeta[t.id]) continue;
      if (hiddenPhotoIds.has(t.id)) continue;
      const fat = s.uSacTileIds.has(t.id) ? s.uSacFatAnim : 0;
      const extraW = (tileSize * fat * 0.48) / 2;
      const extraH = (getTileTopHeight(t.char, WORLD_CONFIG) * fat * 0.25) / 2;
      const totalH = getTileTotalHeight(t.char, WORLD_CONFIG);
      const maxHitY = t.vy - t.z + totalH + 4 + extraH;
      if (
        wx >= t.vx - 4 - extraW &&
        wx <= t.vx + tileSize + 4 + extraW &&
        wy >= t.vy - t.z - 4 - extraH &&
        wy <= maxHitY
      ) {
        return t;
      }
    }
    return null;
  };

  const syncTacCutsceneHover = (wx: number, wy: number) => {
    const s = stateRef.current;
    if (!s.tacCutscene) return;
    s.hoveredTileId = null;
    if (
      !hardcoreModeRef.current &&
      s.tacCutscene.step === TAC_GUIDE_CHOICE_STEP &&
      !s.tacCutscene.pendingGuideResume
    ) {
      s.tacCutscene.hoveredArrow = inChoiceRect(s.tacCutscene.yesRect, wx, wy)
        ? 'yes'
        : inChoiceRect(s.tacCutscene.noRect, wx, wy)
          ? 'no'
          : inChoiceRect(s.tacCutscene.prevRect, wx, wy)
            ? 'prev'
            : null;
      return;
    }
    s.tacCutscene.hoveredArrow = inChoiceRect(s.tacCutscene.prevRect, wx, wy)
      ? s.tacCutscene.step > 0
        ? 'prev'
        : null
      : inChoiceRect(s.tacCutscene.nextRect, wx, wy)
        ? 'next'
        : null;
  };

  const syncRoom1GateHover = (wx: number, wy: number) => {
    const s = stateRef.current;
    if (!s.room1GateCutscene) return;
    s.hoveredTileId = null;
    s.room1GateCutscene.hoveredArrow = inChoiceRect(s.room1GateCutscene.prevRect, wx, wy)
      ? s.room1GateCutscene.step > 0
        ? 'prev'
        : null
      : inChoiceRect(s.room1GateCutscene.nextRect, wx, wy)
        ? 'next'
        : null;
  };

  const syncDraggedTileToWorld = (wx: number, wy: number) => {
    const s = stateRef.current;
    if (!s.drag) return;
    const dragged = s.tiles.find((t) => t.id === s.drag?.tileId);
    if (!dragged) return;
    const groupsBefore = computeWordGroups(s.tiles, WORLD_CONFIG, s.drag.tileId);
    const passageOpen =
      !s.lockedDoor1 &&
      groupsBefore.some(
        (g) => g.isQua && getTileDragZone(g.tiles[0].y, WORLD_CONFIG) === 'room1'
      ) &&
      s.passageAnim > 0.7;
    const desiredX = wx - s.drag.offsetX;
    const desiredY = wy - s.drag.offsetY;
    const clamped = clampTileToRoom(
      desiredX,
      desiredY,
      WORLD_CONFIG,
      s.dragZone,
      passageOpen,
      dragged.char
    );
    const hitDragWall =
      Math.abs(clamped.x - desiredX) > 1.5 || Math.abs(clamped.y - desiredY) > 1.5;
    if (hitDragWall && !s.dragWallClamped) {
      soundFX.playDragCollision(Math.hypot(s.dragVelX, s.dragVelY), true);
    }
    s.dragWallClamped = hitDragWall;

    dragged.x = clamped.x;
    dragged.y = clamped.y;
    dragged.vx = clamped.x;
    dragged.vy = clamped.y;
    dragged.targetZ = 18;

    const now = performance.now();
    const rawDt = (now - s.lastDragTime) / 1000;
    const moveDist = Math.hypot(dragged.x - s.lastDragX, dragged.y - s.lastDragY);
    if (rawDt >= 0.006 || moveDist >= 0.5) {
      const elDt = Math.max(0.004, Math.min(0.08, rawDt));
      const instVx = (dragged.x - s.lastDragX) / elDt;
      const instVy = (dragged.y - s.lastDragY) / elDt;
      const alpha = 1 - Math.exp(-24 * elDt);
      s.dragVelX = s.dragVelX * (1 - alpha) + instVx * alpha;
      s.dragVelY = s.dragVelY * (1 - alpha) + instVy * alpha;
      s.lastDragX = dragged.x;
      s.lastDragY = dragged.y;
      s.lastDragTime = now;

      // Dragged letter physically pushes sand grains and displaces/splashes water
      if (moveDist >= 1.5 && !isToneChar(dragged.char)) {
        const dH = getTileTotalHeight(dragged.char, WORLD_CONFIG);
        const dBot = dragged.y + dH;
        const dRight = dragged.x + WORLD_CONFIG.tileSize;
        const dCx = dragged.x + WORLD_CONFIG.tileSize * 0.5;
        const dZone = getTileDragZone(Math.min(dBot - 2, dragged.y + dH * 0.5), WORLD_CONFIG, dragged.char);

        if (s.catGrains.length > 0) {
          let pushedAnySand = false;
          for (let gi = 0; gi < s.catGrains.length; gi++) {
            const g = s.catGrains[gi];
            if (g.zone !== dZone) continue;
            if (g.x >= dragged.x - 4 && g.x <= dRight + 4 && g.y >= dragged.y - 4 && g.y <= dBot + 4) {
              const side = g.x < dCx ? -1 : 1;
              g.settled = false;
              g.vx += instVx * 0.35 + side * (55 + Math.random() * 55);
              g.vy -= 80 + Math.random() * 90 + Math.abs(instVy) * 0.12;
              pushedAnySand = true;
            }
          }
          if (pushedAnySand) {
            s.sandActive = true;
            s.sandSorted = false;
            if (moveDist >= 3 && now - s.lastSandSoundAt > 120) {
              s.lastSandSoundAt = now;
              soundFX.playSandRustle();
            }
          }
        }

        const pool = s.waterPools[dZone];
        if (pool) {
          const depth = getWaterDepthAt(pool, dCx);
          if (depth >= 3 && dBot >= pool.floorY - depth - 2 && dragged.y <= pool.floorY) {
            const pushVx = Math.abs(instVx) > 20 ? instVx : (Math.random() < 0.5 ? -1 : 1) * 90;
            if (displaceWaterAt(pool, dCx, WORLD_CONFIG.tileSize * 0.85, pushVx)) {
              s.waterActive = true;
              if (s.tuaSacDrops.length < MAX_AIRBORNE_WATER_DROPS && Math.hypot(instVx, instVy) > 140) {
                s.tuaSacDrops.push({
                  x: Math.max(pool.minX + 3, Math.min(pool.maxX - 3, dCx + (Math.random() - 0.5) * 28)),
                  y: pool.floorY - depth - 1,
                  vx: instVx * 0.2 + (Math.random() - 0.5) * 110,
                  vy: -(90 + Math.random() * 90),
                  floorY: pool.floorY,
                  size: 1.6 + Math.random() * 1.3,
                  settled: false,
                  tone: 1,
                  zone: dZone,
                });
              }
            }
          }
        }
      }
    }

    const rawSnap = findSnapCandidate(
      dragged.id,
      dragged.x,
      dragged.y,
      s.tiles,
      WORLD_CONFIG,
      s.dragZone
    );
    if (
      rawSnap &&
      (!s.drag.snap ||
        s.drag.snap.targetTileId !== rawSnap.targetTileId ||
        s.drag.snap.insertAfterId !== rawSnap.insertAfterId ||
        s.drag.snap.insertBeforeId !== rawSnap.insertBeforeId ||
        s.drag.snap.kind !== rawSnap.kind)
    ) {
      soundFX.playSnapPreview();
    }
    s.drag.snap = rawSnap;
  };

  const updateHoverAtWorld = (wx: number, wy: number) => {
    const s = stateRef.current;
    if (s.currentRoom === 3 && s.q3HintPhase === 'asking' && s.q3PromptAnim > 0.35) {
      s.hoveredQ3Choice = inChoiceRect(s.q3YesRect, wx, wy)
        ? 'yes'
        : inChoiceRect(s.q3NoRect, wx, wy)
          ? 'no'
          : null;
    } else {
      s.hoveredQ3Choice = null;
    }

    if (
      !s.hasCompletedTac &&
      s.acAnim > 0.35 &&
      s.acTiles.length > 0 &&
      isZoneInCurrentRoom(getTileDragZone(s.acTiles[0].y, WORLD_CONFIG, s.acTiles[0].char))
    ) {
      s.hoveredAcArrow = inChoiceRect(s.acPrevRect, wx, wy)
        ? s.acStep > 0
          ? 'prev'
          : null
        : inChoiceRect(s.acNextRect, wx, wy)
          ? s.acStep < AC_DIALOGUE_LINES.length - 1
            ? 'next'
            : null
          : null;
    } else {
      s.hoveredAcArrow = null;
    }

    if (isAcSpotlightLocked()) {
      s.hoveredTileId = null;
      s.caSacFishHovered = false;
      if (s.floorCandy) s.floorCandy.hovered = false;
      return;
    }

    if (s.floorCandy) {
      s.floorCandy.hovered =
        isZoneInCurrentRoom(getTileDragZone(s.floorCandy.y, WORLD_CONFIG, 'a')) &&
        Math.hypot(wx - s.floorCandy.x, wy - s.floorCandy.y) <= 32;
    }

    s.caSacFishHovered = isOverCaSacFish(wx, wy);

    // Gentle cursor swipe on sand pile or water puddle lets player scatter particles playfully on hover
    if ((s.catGrains.length > 0 || hasAnyPoolWater(s.waterPools)) && !s.hoveredAcArrow && !s.hoveredQ3Choice) {
      const prev = s.lastSandPointer ?? { x: wx, y: wy };
      const dist = Math.hypot(wx - prev.x, wy - prev.y);
      if (dist > 4) {
        stirSandAt(wx, wy, (wx - prev.x) * 24, (wy - prev.y) * 24, false);
        stirWaterAt(wx, wy, (wx - prev.x) * 24, (wy - prev.y) * 24, false);
        s.lastSandPointer = { x: wx, y: wy };
      }
    } else {
      s.lastSandPointer = { x: wx, y: wy };
    }

    const hit =
      outcomeRef.current === 'PLAYING' &&
      !s.hoveredQ3Choice &&
      !s.hoveredAcArrow &&
      !s.caSacFishHovered &&
      !s.floorCandy?.hovered
        ? hitTestTile(wx, wy)
        : null;
    const nextId = hit?.id ?? null;
    if (nextId && nextId !== s.hoveredTileId) {
      const now = performance.now();
      if (now - s.lastHoverSoundAt > 45) {
        s.lastHoverSoundAt = now;
        soundFX.playHoverTile();
      }
    }
    s.hoveredTileId = nextId;
  };

  syncVirtualCursorRef.current = () => {
    const s = stateRef.current;
    if (
      isPausedRef.current ||
      outcomeRef.current !== 'PLAYING' ||
      s.rewind ||
      !isVirtualCursorActive() ||
      !isMouseOrPenPointer(s.activePointerType)
    ) {
      return;
    }
    const vc = getVirtualCursorCoords();
    if (!vc) return;
    const { wx, wy } = toWorld(vc.x, vc.y, s.activePointerType);
    if (s.tacCutscene) {
      syncTacCutsceneHover(wx, wy);
    } else if (s.room1GateCutscene) {
      syncRoom1GateHover(wx, wy);
    } else if (s.drag) {
      syncDraggedTileToWorld(wx, wy);
    } else if (s.sandDragging) {
      const prev = s.lastSandPointer ?? { x: wx, y: wy };
      if (Math.hypot(wx - prev.x, wy - prev.y) > 1) {
        stirSandAt(wx, wy, (wx - prev.x) * 32, (wy - prev.y) * 32, false);
        stirWaterAt(wx, wy, (wx - prev.x) * 32, (wy - prev.y) * 32, false);
        s.lastSandPointer = { x: wx, y: wy };
      }
    } else if (!s.floorSteering && s.pointerInsideCanvas) {
      updateHoverAtWorld(wx, wy);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (isPausedRef.current || outcomeRef.current !== 'PLAYING' || s.rewind) return;

    // Hardcore Mode: right-click toggles temporary split mode
    if (e.pointerType === 'mouse' && e.button === 2) {
      if (hardcoreModeRef.current && !s.tacCutscene && !s.room1GateCutscene && !isAcSpotlightLocked()) {
        e.preventDefault();
        soundFX.playPickup();
        setHcSplitMode(!s.hcSplitMode);
      }
      return;
    }

    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (s.activePointerId !== null) {
      const hasActiveInteraction = Boolean(s.drag || s.floorSteering || s.sandDragging);
      const isStale =
        !hasActiveInteraction ||
        e.pointerType === 'mouse' ||
        e.pointerId === s.activePointerId ||
        !pressedPointerIdsRef.current.has(s.activePointerId);
      if (isStale) {
        finishPointerInteraction(s.activePointerId, e.currentTarget);
        s.activePointerId = null;
      } else {
        // Ignore secondary touches while primary pointer is still genuinely pressed
        return;
      }
    }
    pressedPointerIdsRef.current.add(e.pointerId);
    s.activePointerType = e.pointerType;
    s.pointerInsideCanvas = true;
    const { wx, wy } = toWorld(e.clientX, e.clientY, e.pointerType);
    cursorWorldRef.current = { x: wx, y: wy };

    // tơi: click shattered shards to reassemble!
    if (isShatterHit(level4Ref.current, wx, wy)) {
      level4Ref.current.shatterActive = false;
      level4Ref.current.shatterShards = [];
      level4Ref.current.shatterFibers = [];
      soundFX.playReform();
      return;
    }

    // tô: start drawing with wax crayon when clicking floor space while tô is formed
    if (level4Ref.current.crayonActive) {
      const hitTile = s.tiles.some(
        (t) =>
          wx >= t.x - 4 &&
          wx <= t.x + WORLD_CONFIG.tileSize + 4 &&
          wy >= t.y - 4 &&
          wy <= t.y + getTileTotalHeight(t.char, WORLD_CONFIG) + 4
      );
      if (!hitTile) {
        level4Ref.current.isDrawingCrayon = true;
        level4Ref.current.crayonStrokes.push({
          color: CRAYON_COLORS[level4Ref.current.crayonColorIdx % CRAYON_COLORS.length],
          points: [{ x: wx, y: wy }],
        });
        if (level4Ref.current.crayonStrokes.length > 48) {
          level4Ref.current.crayonStrokes.shift();
        }
        return;
      }
    }

    // Lock all gameplay while "tác" spotlight cutscene is active; only navigate dialogue controls
    if (s.tacCutscene) {
      const activeTacLines = hardcoreModeRef.current
        ? TAC_HARDCORE_DIALOGUE_LINES
        : TAC_DIALOGUE_LINES;
      if (
        !hardcoreModeRef.current &&
        s.tacCutscene.step === TAC_GUIDE_CHOICE_STEP &&
        !s.tacCutscene.pendingGuideResume
      ) {
        if (inChoiceRect(s.tacCutscene.yesRect, wx, wy)) {
          s.tacCutscene.hoveredArrow = null;
          s.tacCutscene.pendingGuideResume = true;
          guideBackdropPointerIdRef.current = null;
          soundFX.playModalToggle(true);
          setGuideSignOpen(true);
        } else if (inChoiceRect(s.tacCutscene.noRect, wx, wy)) {
          s.tacCutscene.hoveredArrow = null;
          s.tacCutscene.step = TAC_AFTER_CHOICE_STEP;
          soundFX.playDialoguePage();
        } else if (inChoiceRect(s.tacCutscene.prevRect, wx, wy)) {
          s.tacCutscene.hoveredArrow = null;
          s.tacCutscene.step -= 1;
          soundFX.playDialoguePage();
        }
        return;
      }
      if (inChoiceRect(s.tacCutscene.prevRect, wx, wy) && s.tacCutscene.step > 0) {
        s.tacCutscene.step -= 1;
        soundFX.playDialoguePage();
      } else if (inChoiceRect(s.tacCutscene.nextRect, wx, wy)) {
        if (s.tacCutscene.step < activeTacLines.length - 1) {
          s.tacCutscene.step += 1;
          soundFX.playDialoguePage();
        } else {
          completeTacCutscene();
        }
      }
      return;
    }

    if (s.room1GateCutscene) {
      if (inChoiceRect(s.room1GateCutscene.prevRect, wx, wy) && s.room1GateCutscene.step > 0) {
        s.room1GateCutscene.step -= 1;
        soundFX.playDialoguePage();
      } else if (inChoiceRect(s.room1GateCutscene.nextRect, wx, wy)) {
        const totalGateLines = hardcoreModeRef.current ? 4 : ROOM1_GATE_DIALOGUE_LINES.length;
        if (s.room1GateCutscene.step < totalGateLines - 1) {
          s.room1GateCutscene.step += 1;
          soundFX.playDialoguePage();
        } else {
          const gateCut = s.room1GateCutscene;
          if (gateCut.dimAnim > 0.01) {
            s.fadingSpotlights.push({
              spotX: gateCut.spotX,
              spotY: gateCut.spotY,
              spotRadius: gateCut.spotRadius,
              dimAnim: gateCut.dimAnim,
            });
          }
          s.room1GateCutscene = null;
          s.drag = null;
          s.floorSteering = false;
          s.velX = 0;
          s.velY = 0;
          soundFX.playDoorSlide(false);
        }
      }
      return;
    }

    if (
      !s.hasCompletedTac &&
      s.acAnim > 0.35 &&
      s.acTiles.length > 0 &&
      isZoneInCurrentRoom(getTileDragZone(s.acTiles[0].y, WORLD_CONFIG, s.acTiles[0].char)) &&
      (s.acPrevRect || s.acNextRect)
    ) {
      if (inChoiceRect(s.acPrevRect, wx, wy)) {
        if (s.acStep > 0) {
          s.acStep -= 1;
          soundFX.playDialoguePage();
        }
        return;
      }
      if (inChoiceRect(s.acNextRect, wx, wy)) {
        if (s.acStep < AC_DIALOGUE_LINES.length - 1) {
          s.acStep += 1;
          if (s.acStep >= AC_DIALOGUE_LINES.length - 1) {
            s.acFinishedDialogue = true;
          }
          soundFX.playDialoguePage();
        }
        return;
      }
    }

    if (isAcSpotlightLocked()) {
      return;
    }

    if (s.currentRoom === 3 && s.q3HintPhase === 'asking' && s.q3PromptAnim > 0.35) {
      if (inChoiceRect(s.q3YesRect, wx, wy)) {
        s.q3HintPhase = 'showing';
        s.hoveredQ3Choice = null;
        s.q3YesRect = null;
        s.q3NoRect = null;
        soundFX.playHintPop();
        return;
      }
      if (inChoiceRect(s.q3NoRect, wx, wy)) {
        s.q3HintPhase = 'declined';
        s.hoveredQ3Choice = null;
        s.q3YesRect = null;
        s.q3NoRect = null;
        soundFX.playModalToggle(false);
        return;
      }
    }

    if (
      s.floorCandy &&
      isZoneInCurrentRoom(getTileDragZone(s.floorCandy.y, WORLD_CONFIG, 'a')) &&
      Math.hypot(wx - s.floorCandy.x, wy - s.floorCandy.y) <= 32
    ) {
      collectFloorCandy();
      return;
    }

    if (isOverCaSacFish(wx, wy)) {
      collectCaSacFish();
      return;
    }

    const hit = hitTestTile(wx, wy);
    const preGroupsCheck = hit ? computeWordGroups(s.tiles, WORLD_CONFIG, null) : [];
    const playerGroupCheck = hit ? preGroupsCheck.find((g) => g.isFirstPerson) : undefined;
    const isHallwayPlayerHit = Boolean(
      hit &&
        playerGroupCheck &&
        playerGroupCheck.tiles.some((t) => t.id === hit.id) &&
        playerGroupCheck.tiles.some((t) => {
          const z = getTileDragZone(t.y, WORLD_CONFIG, t.char);
          return z === 'hallway' || z === 'hallway2' || z === 'hallway3' || z === 'hallway4';
        })
    );

    // Hardcore Mode temporary split mode: select letter or aim-and-shoot on release
    if (hardcoreModeRef.current && s.hcSplitMode) {
      const preGroups = computeWordGroups(s.tiles, WORLD_CONFIG, null);
      const pg = preGroups.find((g) => g.isFirstPerson);
      if (!pg || pg.tiles.length < 2) {
        setHcSplitMode(false);
        return;
      }
      if (hit && pg.tiles.some((t) => t.id === hit.id)) {
        s.hcSelectedTileId = hit.id;
        soundFX.playPickup();
      }
      const target = pg.tiles.find((t) => t.id === s.hcSelectedTileId) ?? pg.tiles[0];
      const cx = target.x + WORLD_CONFIG.tileSize * 0.5;
      const cy = target.y + getTileTotalHeight(target.char, WORLD_CONFIG) * 0.5;
      s.hcAimDragging = true;
      s.hcAimDirX = wx - cx;
      s.hcAimDirY = wy - cy;
      s.activePointerId = e.pointerId;
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      return;
    }

    if (hit && !isHallwayPlayerHit && !hardcoreModeRef.current) {

      safeSetPointerCapture(e.currentTarget, e.pointerId);
      s.activePointerId = e.pointerId;
      s.floorSteering = false;
      s.sandDragging = false;
      if (s.aSacPanic && (hit.id === s.aSacPanic.aId || hit.id === s.aSacPanic.toneId)) {
        s.aSacPanic = null;
      }
      s.waterFloatingIds.delete(hit.id);
      s.waterSubmergedIds.delete(hit.id);
      s.waterHoldTimers.delete(hit.id);
      s.waterBuoyVels.delete(hit.id);
      s.waterFloatAngles.delete(hit.id);
      s.waterFloatAngVels.delete(hit.id);
      hit.flyVx = 0;
      hit.flyVy = 0;
      hit.targetZ = 18;
      hit.scale = 1.07;
      s.dragZone = getTileDragZone(hit.y, WORLD_CONFIG, hit.char);
      s.dragVelX = 0;
      s.dragVelY = 0;
      s.lastDragX = hit.x;
      s.lastDragY = hit.y;
      s.lastDragTime = performance.now();
      s.drag = {
        tileId: hit.id,
        offsetX: wx - hit.x,
        offsetY: wy - hit.y,
        startX: hit.x,
        startY: hit.y,
        snap: null,
      };
      const preGroups = computeWordGroups(s.tiles, WORLD_CONFIG, null);
      s.dragStartedFromTa = preGroups.some(
        (g) => g.isTa && g.tiles.some((t) => t.id === hit.id)
      );
      const brokeWord = preGroups.some(
        (g) => g.tiles.length >= 2 && g.tiles.some((t) => t.id === hit.id)
      );
      soundFX.playPickup();
      if (brokeWord) {
        soundFX.playWordBreak();
      }
      return;
    }

    const groups = computeWordGroups(s.tiles, WORLD_CONFIG, null);
    const playerGroup = groups.find((g) => g.isFirstPerson);

    const stirredSand = stirSandAt(wx, wy, 0, -90, true);
    const stirredWater = stirWaterAt(wx, wy, 0, -110, true);
    const stirredAny = stirredSand || stirredWater;

    if (playerGroup && playerGroup.tiles.length >= 2) {
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      s.activePointerId = e.pointerId;
      s.floorSteering = true;
      s.hasSteeredTa = true;
      s.stepDistAccum = 28;
      s.steerClientX = e.clientX;
      s.steerClientY = e.clientY;
      s.ripples.push({ x: wx, y: wy, age: 0 });
      if (!stirredAny) {
        soundFX.playFloorTap();
      }
      return;
    }

    if (stirredAny) {
      safeSetPointerCapture(e.currentTarget, e.pointerId);
      s.activePointerId = e.pointerId;
      s.sandDragging = true;
      s.lastSandPointer = { x: wx, y: wy };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.rewind || isPausedRef.current) return;
    if (
      e.pointerType === 'mouse' &&
      (e.buttons & 1) === 0 &&
      (s.drag || s.floorSteering || s.sandDragging)
    ) {
      finishPointerInteraction(s.activePointerId ?? e.pointerId, e.currentTarget);
      return;
    }
    if (
      s.activePointerId !== null &&
      e.pointerId !== s.activePointerId &&
      (s.drag || s.floorSteering || s.sandDragging)
    ) {
      return;
    }
    if (!s.drag && !s.floorSteering && !s.sandDragging) {
      s.activePointerType = e.pointerType;
    }
    s.pointerInsideCanvas = true;
    const { wx, wy } = toWorld(e.clientX, e.clientY, e.pointerType);
    cursorWorldRef.current = { x: wx, y: wy };
    if (level4Ref.current.isDrawingCrayon && level4Ref.current.crayonStrokes.length > 0) {
      const stroke = level4Ref.current.crayonStrokes[level4Ref.current.crayonStrokes.length - 1];
      const last = stroke.points[stroke.points.length - 1];
      if (!last || Math.hypot(wx - last.x, wy - last.y) >= 4) {
        stroke.points.push({ x: wx, y: wy });
      }
      return;
    }

    if (s.tacCutscene) {
      syncTacCutsceneHover(wx, wy);
      return;
    }
    if (s.room1GateCutscene) {
      syncRoom1GateHover(wx, wy);
      return;
    }
    if (isAcSpotlightLocked()) {
      updateHoverAtWorld(wx, wy);
      return;
    }

    if (s.hcAimDragging && hardcoreModeRef.current && s.hcSplitMode) {
      const target = s.tiles.find((t) => t.id === s.hcSelectedTileId);
      if (target) {
        const cx = target.x + WORLD_CONFIG.tileSize * 0.5;
        const cy = target.y + getTileTotalHeight(target.char, WORLD_CONFIG) * 0.5;
        s.hcAimDirX = wx - cx;
        s.hcAimDirY = wy - cy;
      }
      return;
    }

    if (s.drag) {
      syncDraggedTileToWorld(wx, wy);
    } else if (s.sandDragging) {
      const prev = s.lastSandPointer ?? { x: wx, y: wy };
      stirSandAt(wx, wy, (wx - prev.x) * 32, (wy - prev.y) * 32, false);
      stirWaterAt(wx, wy, (wx - prev.x) * 32, (wy - prev.y) * 32, false);
      s.lastSandPointer = { x: wx, y: wy };
    } else if (s.floorSteering) {
      s.steerClientX = e.clientX;
      s.steerClientY = e.clientY;
    } else {
      updateHoverAtWorld(wx, wy);
    }
  };

  const finishPointerInteraction = (pointerId: number, el?: HTMLCanvasElement | null) => {
    const s = stateRef.current;
    if (s.activePointerId !== null && pointerId !== s.activePointerId) return;
    if (el) {
      safeReleasePointerCapture(el, pointerId);
    }
    s.activePointerId = null;

    if (s.hcAimDragging) {
      const dx = s.hcAimDirX;
      const dy = s.hcAimDirY;
      s.hcAimDragging = false;
      s.hcAimDirX = 0;
      s.hcAimDirY = 0;
      if (Math.hypot(dx, dy) >= 18) {
        fireHcSelectedTile(dx, dy);
      }
      return;
    }

    if (s.sandDragging) {
      s.sandDragging = false;
      s.lastSandPointer = null;
      return;
    }

    if (s.rewind || s.tacCutscene || isAcSpotlightLocked()) {
      s.floorSteering = false;
      s.drag = null;
      s.hcAimDragging = false;
      return;
    }

    if (s.floorSteering) {
      s.floorSteering = false;
      onSaveProgressRef.current({
        currentRoom: s.currentRoom,
        tiles: s.tiles.map((t) => ({ ...t, trail: [] })),
        hasSteeredTa: s.hasSteeredTa,
        hasCompletedTac: s.hasCompletedTac,
        hasSeenAc: s.hasSeenAc,
      });
      return;
    }

    if (!s.drag) return;
    if (isMouseOrPenPointer(s.activePointerType)) {
      const vc = getVirtualCursorCoords();
      if (vc) {
        const { wx, wy } = toWorld(vc.x, vc.y, s.activePointerType);
        syncDraggedTileToWorld(wx, wy);
      }
    }
    const dragged = s.tiles.find((t) => t.id === s.drag?.tileId);
    if (dragged) {
      const idleMs = performance.now() - s.lastDragTime;
      let throwVel: { vx: number; vy: number } | undefined;
      if (idleMs <= 85) {
        const speed = Math.hypot(s.dragVelX, s.dragVelY);
        if (speed > 95) {
          const maxThrow = 1150;
          const scaleThrow = speed > maxThrow ? maxThrow / speed : 1;
          throwVel = {
            vx: s.dragVelX * scaleThrow,
            vy: s.dragVelY * scaleThrow,
          };
        }
      }

      const throwSpeed = throwVel ? Math.hypot(throwVel.vx, throwVel.vy) : 0;
      const effectiveSnap = throwSpeed > 820 ? null : s.drag.snap;

      const groupsBefore = computeWordGroups(s.tiles, WORLD_CONFIG, s.drag.tileId);
      const passageOpen =
        !s.lockedDoor1 &&
        groupsBefore.some(
          (g) => g.isQua && getTileDragZone(g.tiles[0].y, WORLD_CONFIG) === 'room1'
        ) &&
        s.passageAnim > 0.7;
      const nextTiles = applyTileDrop(
        s.tiles,
        dragged.id,
        dragged.x,
        dragged.y,
        effectiveSnap,
        WORLD_CONFIG,
        s.dragZone,
        passageOpen,
        throwVel
      );
      s.tiles = nextTiles;
      // Gentle entry splash & brief plunge hold if dropped directly into deep water
      if (hasAnyPoolWater(s.waterPools)) {
        const droppedTile = nextTiles.find((t) => t.id === dragged.id);
        if (droppedTile) {
          const dTh = getTileTotalHeight(droppedTile.char, WORLD_CONFIG);
          const tBotY = droppedTile.y + dTh;
          const tz = getTileDragZone(Math.min(tBotY - 2, droppedTile.y + dTh * 0.5), WORLD_CONFIG, droppedTile.char);
          const pool = s.waterPools[tz];
          const tCx = droppedTile.x + WORLD_CONFIG.tileSize * 0.5;
          const depth = getWaterDepthAt(pool, tCx);
          if (depth >= 12 && tBotY > pool.floorY - depth + 14) {
            const surfY = pool.floorY - depth;
            const strength = Math.min(1.0, Math.max(0.45, throwSpeed / 450 + 0.35));
            splashWaterAt(pool, tCx, 46, strength);
            s.waterActive = true;
            s.waterSubmergedIds.add(droppedTile.id);
            s.waterHoldTimers.set(droppedTile.id, Math.min(0.65, 0.28 + throwSpeed / 1200));
            const splashCount = Math.min(MAX_AIRBORNE_WATER_DROPS - s.tuaSacDrops.length, 8);
            for (let k = 0; k < splashCount; k++) {
              const ratio = splashCount > 1 ? k / (splashCount - 1) - 0.5 : 0;
              s.tuaSacDrops.push({
                x: Math.max(pool.minX + 3, Math.min(pool.maxX - 3, tCx + ratio * 46)),
                y: surfY - 1,
                vx: ratio * 190 + (Math.random() - 0.5) * 50,
                vy: -(115 + Math.random() * 110),
                floorY: pool.floorY,
                size: 1.7 + Math.random() * 1.4,
                settled: false,
                tone: 1,
                zone: tz,
              });
            }
            const now = performance.now();
            if (now - s.lastWaterSoundAt > 90) {
              s.lastWaterSoundAt = now;
              soundFX.playWaterSplash(0.6);
            }
          }
        }
      }
      if (
        !hardcoreModeRef.current &&
        s.dragStartedFromTa &&
        !s.hasShownTaSplitHint &&
        !s.tacCutscene &&
        s.currentRoom <= 2
      ) {
        const afterGroups = computeWordGroups(nextTiles, WORLD_CONFIG, null);
        const stillHasPlayer = afterGroups.some((g) => g.isFirstPerson);
        const formedTac = afterGroups.some((g) => g.isTac);
        if (!stillHasPlayer && !formedTac) {
          s.hasShownTaSplitHint = true;
          s.taSplitHintTimer = 5.5;
          soundFX.playHintPop();
        }
      }
      s.dragStartedFromTa = false;
      s.wasAnyTileMoving = nextTiles.some(
        (t) => Math.hypot(t.flyVx ?? 0, t.flyVy ?? 0) > 10
      );
      if (effectiveSnap?.kind === 'insert') {
        soundFX.playSnapInsert();
      } else if (effectiveSnap?.kind === 'replace') {
        soundFX.playSnapReplace();
      } else if (effectiveSnap?.kind === 'stackTop' || effectiveSnap?.kind === 'stackBottom') {
        soundFX.playSnapTone();
      } else if (throwSpeed > 95) {
        soundFX.playThrow(throwSpeed);
      } else {
        soundFX.playDrop(false);
      }
      onSaveProgressRef.current({
        currentRoom: s.currentRoom,
        tiles: nextTiles.map((t) => ({ ...t, trail: [] })),
        hasSteeredTa: s.hasSteeredTa,
        hasCompletedTac: s.hasCompletedTac,
        hasSeenAc: s.hasSeenAc,
      });
    }
    s.drag = null;
    s.dragWallClamped = false;
  };
  finishPointerRef.current = (pointerId) => finishPointerInteraction(pointerId, canvasRef.current);

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    level4Ref.current.isDrawingCrayon = false;
    finishPointerInteraction(e.pointerId, e.currentTarget);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    finishPointerInteraction(e.pointerId, e.currentTarget);
  };

  const handleLostPointerCapture = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (s.activePointerId !== null && e.pointerId !== s.activePointerId) return;
    finishPointerInteraction(e.pointerId, null);
  };

  return (
    <div className="relative w-full h-full overflow-hidden">
      <svg className="pointer-events-none absolute w-0 h-0 overflow-hidden" aria-hidden="true">
        <defs>
          <filter
            id="game-cam-motion-blur"
            filterUnits="objectBoundingBox"
            x="-6%"
            y="-6%"
            width="112%"
            height="112%"
          >
            <feGaussianBlur
              ref={camFeBlurRef}
              in="SourceGraphic"
              stdDeviation="0 0"
              edgeMode="none"
            />
          </filter>
        </defs>
      </svg>

      <div ref={camBlurAlignRef} className="w-full h-full will-change-transform">
        <div ref={camBlurUnalignRef} className="w-full h-full will-change-transform">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            onPointerLeave={() => {
              stateRef.current.pointerInsideCanvas = false;
            }}
            onTouchStart={(e) => {
              if (typeof window !== 'undefined' && 'PointerEvent' in window) return;
              const t = e.changedTouches[0];
              if (!t) return;
              handlePointerDown({
                pointerId: t.identifier,
                pointerType: 'touch',
                button: 0,
                buttons: 1,
                clientX: t.clientX,
                clientY: t.clientY,
                currentTarget: e.currentTarget,
                preventDefault: () => e.preventDefault(),
              } as unknown as React.PointerEvent<HTMLCanvasElement>);
            }}
            onTouchMove={(e) => {
              if (typeof window !== 'undefined' && 'PointerEvent' in window) return;
              const t = e.changedTouches[0];
              if (!t) return;
              handlePointerMove({
                pointerId: t.identifier,
                pointerType: 'touch',
                button: 0,
                buttons: 1,
                clientX: t.clientX,
                clientY: t.clientY,
                currentTarget: e.currentTarget,
                preventDefault: () => e.preventDefault(),
              } as unknown as React.PointerEvent<HTMLCanvasElement>);
            }}
            onTouchEnd={(e) => {
              if (typeof window !== 'undefined' && 'PointerEvent' in window) return;
              const t = e.changedTouches[0];
              if (!t) return;
              handlePointerUp({
                pointerId: t.identifier,
                pointerType: 'touch',
                button: 0,
                buttons: 0,
                clientX: t.clientX,
                clientY: t.clientY,
                currentTarget: e.currentTarget,
                preventDefault: () => e.preventDefault(),
              } as unknown as React.PointerEvent<HTMLCanvasElement>);
            }}
            onTouchCancel={(e) => {
              if (typeof window !== 'undefined' && 'PointerEvent' in window) return;
              const t = e.changedTouches[0];
              if (!t) return;
              handlePointerCancel({
                pointerId: t.identifier,
                pointerType: 'touch',
                currentTarget: e.currentTarget,
              } as unknown as React.PointerEvent<HTMLCanvasElement>);
            }}
            onLostPointerCapture={handleLostPointerCapture}
            onContextMenu={(e) => e.preventDefault()}
            className="w-full h-full block touch-none cursor-pointer"
          />
        </div>
      </div>

      <AnimatePresence>
        {banner && (
          <motion.div
            key={banner.key}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="pointer-events-none fixed top-6 left-1/2 -translate-x-1/2 z-20"
          >
            <SketchFrame
              seed={707}
              fill="rgba(38, 24, 16, 0.86)"
              stroke="#261810"
              strokeWidth={2}
              shadowOffset={0}
              wobble={0.8}
              className="hc-title px-7 py-2 text-[#fffef8] text-xl font-bold tracking-wide"
            >
              {banner.text.split(/([0-9]+)/g).map((seg, idx) =>
                /^[0-9]+$/.test(seg) ? (
                  <span key={idx} className="font-num">
                    {seg}
                  </span>
                ) : (
                  seg
                )
              )}
            </SketchFrame>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {achievementBanner && (
          <motion.div
            key={achievementBanner.key}
            role="button"
            tabIndex={0}
            drag="x"
            dragConstraints={{ left: 0, right: 320 }}
            dragElastic={{ left: 0.08, right: 0.9 }}
            dragSnapToOrigin
            onDragStart={() => {
              achDraggedRef.current = true;
            }}
            onDragEnd={(_, info) => {
              if (info.offset.x > 72 || info.velocity.x > 360) {
                dismissAchievementBanner();
              }
              window.setTimeout(() => {
                achDraggedRef.current = false;
              }, 60);
            }}
            onClick={() => {
              if (achDraggedRef.current) return;
              dismissAchievementBanner();
              onOpenAchievementsRef.current?.();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                dismissAchievementBanner();
                onOpenAchievementsRef.current?.();
              }
            }}
            aria-label="nhấn để xem danh sách thành tựu"
            title="nhấn để xem thành tựu"
            initial={{ opacity: 0, x: 42, y: -8 }}
            animate={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
            exit={{
              opacity: 0,
              x: 340,
              rotate: 4,
              scale: 0.95,
              transition: { duration: 0.34, ease: [0.4, 0, 0.9, 0.3] },
            }}
            whileHover={{ x: -3, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="pointer-events-auto cursor-grab active:cursor-grabbing touch-pan-y text-left fixed top-[74px] right-4 z-30 overflow-visible focus:outline-none"
          >
            <SketchFrame
              seed={808}
              fill="#fffef8"
              stroke="#261810"
              strokeWidth={2.4}
              shadowOffset={5}
              wobble={0.9}
              className={`px-5 py-3 text-[#261810] ${
                achievementBanner.text === TUA_ACHIEVEMENT_ID ? 'w-[300px] overflow-visible' : ''
              }`}
            >
              <div className="text-[11px] font-bold tracking-wider text-[#594030]">
                chúc mừng, bạn đã nhận được thành tựu:
              </div>
              <div
                className={`hc-title text-base font-bold mt-0.5 ${
                  achievementBanner.text === TUA_ACHIEVEMENT_ID
                    ? 'whitespace-nowrap'
                    : ''
                }`}
              >
                {(achievementBanner.text === TUA_ACHIEVEMENT_ID
                  ? TUA_ACHIEVEMENT_OVERFLOW_TEXT
                  : achievementBanner.text
                )
                  .split(/([0-9]+)/g)
                  .map((seg, idx) =>
                    /^[0-9]+$/.test(seg) ? (
                      <span key={idx} className="font-num">
                        {seg}
                      </span>
                    ) : (
                      seg
                    )
                  )}
              </div>
            </SketchFrame>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Stacked fixed-size dictionary notification cards at bottom-right above the bookmark tab */}
      <div
        className={`pointer-events-none fixed right-2.5 sm:right-3.5 z-30 flex flex-col-reverse items-end gap-2 ${
          joystickVisible && hardcoreMode
            ? hardcoreSplitActive
              ? 'bottom-[168px] max-h-[calc(100%-184px)]'
              : 'bottom-[124px] max-h-[calc(100%-140px)]'
            : 'bottom-14 sm:bottom-16 max-h-[calc(100%-88px)]'
        }`}
      >
        <AnimatePresence>
          {!expandedDict &&
            dictToasts.map((item) => (
              <SwipeableDictToast
                key={item.id}
                item={item}
                onExpand={expandDictToast}
                onDismiss={dismissDictToast}
              />
            ))}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {expandedDict && (
          <motion.div
            key={`dict-expanded-${expandedDict.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              soundFX.playModalToggle(false);
              closeExpandedDict();
            }}
            className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/25 backdrop-blur-[1px] p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[min(360px,92vw)] h-[270px] sm:h-[300px]"
            >
              <SketchFrame
                seed={818}
                fill="#fffef8"
                stroke="#261810"
                strokeWidth={2.6}
                shadowOffset={6}
                wobble={1.0}
                className="w-full h-full px-4 py-3.5 sm:px-5 sm:py-4 text-[#261810] flex flex-col overflow-hidden"
              >
                <div className="flex items-start justify-between gap-3 shrink-0 pb-2">
                  <div className="flex items-center gap-2 text-[19px] sm:text-[21px] font-bold leading-snug text-[#261810]">
                    <BookOpen className="w-5 h-5 shrink-0 text-[#594030]" strokeWidth={2.2} />
                    <span className="hc-title">{expandedDict.entry.title}</span>
                  </div>
                  <SketchButton
                    variant="secondary"
                    seed={829}
                    shadowOffset={2}
                    onClick={() => {
                      soundFX.playModalToggle(false);
                      closeExpandedDict();
                    }}
                    ariaLabel="đóng chú thích từ điển"
                    className="w-9 h-9 shrink-0"
                  >
                    <X className="w-4.5 h-4.5" />
                  </SketchButton>
                </div>
                <div className="mt-2.5 flex-1 min-h-0 overflow-y-auto pr-1 space-y-2.5">
                  <div className="space-y-1 text-[15px] sm:text-[16px] leading-relaxed text-[#312016]">
                    {expandedDict.entry.meanings.map((m, idx) => (
                      <div key={idx}>{m}</div>
                    ))}
                  </div>
                  {expandedDict.entry.note && (
                    <div className="pt-2.5 text-[13.5px] sm:text-[14.5px] leading-relaxed text-[#594030]">
                      {expandedDict.entry.note}
                    </div>
                  )}
                  {expandedDict.entry.extraNote && (
                    <div className="pt-2 text-[13px] sm:text-[14px] leading-relaxed text-[#594030]/90 italic">
                      {expandedDict.entry.extraNote}
                    </div>
                  )}
                </div>
              </SketchFrame>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {guideSignOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onPointerDown={(e) => {
              if (
                e.target === e.currentTarget &&
                (e.pointerType !== 'mouse' || e.button === 0)
              ) {
                guideBackdropPointerIdRef.current = e.pointerId;
              }
            }}
            onPointerUp={(e) => {
              if (
                e.target === e.currentTarget &&
                guideBackdropPointerIdRef.current === e.pointerId
              ) {
                guideBackdropPointerIdRef.current = null;
                soundFX.playModalToggle(false);
                setGuideSignOpen(false);
              } else {
                guideBackdropPointerIdRef.current = null;
              }
            }}
            onPointerCancel={() => {
              guideBackdropPointerIdRef.current = null;
            }}
            className="fixed inset-0 z-50 bg-[#fffef8]/80 backdrop-blur-[1.5px] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className={`w-full ${hardcoreMode ? 'max-w-[490px]' : 'max-w-[420px]'}`}
            >
              <SketchFrame
                seed={851}
                fill="#fffef8"
                stroke="#261810"
                strokeWidth={2.6}
                shadowOffset={7}
                wobble={1.0}
                className="w-full p-5 sm:p-6 text-[#261810]"
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-lg font-bold">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#261810] text-[#fffef8] text-xs font-sans font-bold">
                      ?
                    </span>
                    <span className="hc-title translate-y-[1px]">cách chơi</span>
                  </div>
                  <SketchButton
                    variant="secondary"
                    seed={853}
                    shadowOffset={2}
                    ariaLabel="đóng"
                    onClick={() => {
                      soundFX.playModalToggle(false);
                      setGuideSignOpen(false);
                    }}
                    className="w-8 h-8 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </SketchButton>
                </div>

                <SketchScrollArea
                  maxHeight={Math.max(140, getStageSize().height - 135)}
                  seed={855}
                  className="pr-1"
                >
                  {hardcoreMode ? (
                    <div className="space-y-2.5 text-[14.5px] leading-snug text-[#312016]">
                      {/* 1. Di chuyển & đẩy */}
                      <div className="flex items-center gap-3 rounded-sm border border-[#261810]/20 bg-[#261810]/6 p-2.5">
                        <svg
                          viewBox="0 0 112 58"
                          aria-hidden="true"
                          className="w-[104px] h-[54px] shrink-0 overflow-visible"
                        >
                          {/* Player word [ta] */}
                          <rect x="6" y="14" width="24" height="24" rx="3" fill="#fffef8" stroke="#261810" strokeWidth="1.8" />
                          <rect x="31" y="14" width="24" height="24" rx="3" fill="#fffef8" stroke="#261810" strokeWidth="1.8" />
                          <text x="18" y="30" textAnchor="middle" fill="#fff2f2" fontSize="14" fontWeight="700">t</text>
                          <text x="43" y="30" textAnchor="middle" fill="#fff2f2" fontSize="14" fontWeight="700">a</text>
                          {/* Push arrow */}
                          <path d="M 59 26 L 75 26" stroke="#261810" strokeWidth="2.2" strokeLinecap="round" />
                          <path d="M 71 21 L 77 26 L 71 31" fill="none" stroke="#261810" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                          {/* Target tile [c] */}
                          <rect x="81" y="14" width="24" height="24" rx="3" fill="#f2efe0" stroke="#261810" strokeWidth="1.6" strokeDasharray="3 2" />
                          <text x="93" y="30" textAnchor="middle" fill="#ff8f98" fontSize="14" fontWeight="700">c</text>
                          {/* Label */}
                          <text x="30" y="51" textAnchor="middle" fill="#ff5c6a" fontSize="9.5" fontWeight="700">lái đẩy</text>
                          <text x="93" y="51" textAnchor="middle" fill="#ff8f98" fontSize="9">bị đẩy</text>
                        </svg>
                        <div>
                          <div className="hc-title font-bold text-[#261810]">1. di chuyển &amp; đẩy</div>
                          <div>
                            giữ chuột trái (hoặc joystick) để lái từ ngôi thứ nhất (<strong className="font-bold text-[#261810]">ta</strong>, <strong className="font-bold text-[#261810]">tôi</strong>, <strong className="font-bold text-[#261810]">tớ</strong>...) đẩy các chữ. <em>không kéo thả chữ bằng chuột.</em>
                          </div>
                        </div>
                      </div>

                      {/* 2. Ghép chữ (hút) */}
                      <div className="flex items-center gap-3 rounded-sm border border-[#261810]/20 bg-[#261810]/6 p-2.5">
                        <svg
                          viewBox="0 0 112 58"
                          aria-hidden="true"
                          className="w-[104px] h-[54px] shrink-0 overflow-visible"
                        >
                          <rect x="8" y="14" width="24" height="24" rx="3" fill="#fffef8" stroke="#261810" strokeWidth="1.8" />
                          <text x="20" y="30" textAnchor="middle" fill="#fff2f2" fontSize="14" fontWeight="700">t</text>
                          {/* Magnetic pull waves */}
                          <path d="M 38 19 C 43 23, 43 29, 38 33" fill="none" stroke="#261810" strokeWidth="1.8" strokeLinecap="round" />
                          <path d="M 45 16 C 51 22, 51 30, 45 36" fill="none" stroke="#261810" strokeWidth="1.6" strokeLinecap="round" />
                          <path d="M 74 19 C 69 23, 69 29, 74 33" fill="none" stroke="#261810" strokeWidth="1.8" strokeLinecap="round" />
                          <path d="M 67 16 C 61 22, 61 30, 67 36" fill="none" stroke="#261810" strokeWidth="1.6" strokeLinecap="round" />
                          <rect x="80" y="14" width="24" height="24" rx="3" fill="#fffef8" stroke="#261810" strokeWidth="1.8" />
                          <text x="92" y="30" textAnchor="middle" fill="#fff2f2" fontSize="14" fontWeight="700">a</text>
                          <text x="56" y="51" textAnchor="middle" fill="#ff5c6a" fontSize="9.5" fontWeight="700">tự hút dính</text>
                        </svg>
                        <div>
                          <div className="hc-title font-bold text-[#261810]">2. ghép chữ</div>
                          <div>
                            đẩy chữ lại gần chữ ghép được để tự hút dính thành từ có nghĩa.
                          </div>
                        </div>
                      </div>

                      {/* 3. Tách chữ (bắn) */}
                      <div className="flex items-center gap-3 rounded-sm border border-[#261810]/20 bg-[#261810]/6 p-2.5">
                        <svg
                          viewBox="0 0 112 58"
                          aria-hidden="true"
                          className="w-[104px] h-[54px] shrink-0 overflow-visible"
                        >
                          <rect x="6" y="16" width="23" height="23" rx="3" fill="#fffef8" stroke="#261810" strokeWidth="1.6" />
                          <text x="17.5" y="32" textAnchor="middle" fill="#fff2f2" fontSize="13.5" fontWeight="700">t</text>
                          {/* Selected shooting letter */}
                          <circle cx="48" cy="27.5" r="15" fill="none" stroke="#261810" strokeWidth="1.5" strokeDasharray="3 2.5" />
                          <rect x="36.5" y="16" width="23" height="23" rx="3" fill="#f2efe0" stroke="#261810" strokeWidth="2" />
                          <text x="48" y="32" textAnchor="middle" fill="#ff4d5a" fontSize="13.5" fontWeight="700">a</text>
                          {/* Aim trajectory arrow */}
                          <path d="M 65 25 L 95 16" stroke="#261810" strokeWidth="2" strokeDasharray="4 2.5" strokeLinecap="round" />
                          <path d="M 88 13 L 97 15.5 L 92 23" fill="none" stroke="#261810" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                          <text x="56" y="52" textAnchor="middle" fill="#ff5c6a" fontSize="9" fontWeight="700">chọn chữ → kéo bắn</text>
                        </svg>
                        <div>
                          <div className="hc-title font-bold text-[#261810]">3. tách chữ (bắn)</div>
                          <div>
                            bấm chuột phải (hoặc nút <strong className="font-bold text-[#261810]">tách</strong>), chọn 1 chữ trong từ rồi thả để bắn rời ra.
                          </div>
                        </div>
                      </div>

                      {/* 4. Tách bằng vật cản */}
                      <div className="flex items-center gap-3 rounded-sm border border-[#261810]/20 bg-[#261810]/6 p-2.5">
                        <svg
                          viewBox="0 0 112 66"
                          aria-hidden="true"
                          className="w-[104px] h-[62px] shrink-0 overflow-visible"
                        >
                          {/* Left half: Peel up (tách) */}
                          <rect x="27" y="4" width="18" height="17" rx="2.5" fill="#f2efe0" stroke="#594030" strokeWidth="1.4" />
                          <text x="36" y="16" textAnchor="middle" fill="#ff9ca4" fontSize="10.5" fontWeight="700">o</text>
                          {/* [t][a] going up hitting [o] on [a] */}
                          <rect x="7" y="29" width="18" height="18" rx="2.5" fill="#fffef8" stroke="#261810" strokeWidth="1.6" />
                          <text x="16" y="42" textAnchor="middle" fill="#fff2f2" fontSize="11" fontWeight="700">t</text>
                          <rect x="27" y="34" width="18" height="18" rx="2.5" fill="#f2efe0" stroke="#261810" strokeWidth="1.6" strokeDasharray="2.5 2" />
                          <text x="36" y="47" textAnchor="middle" fill="#ff4d5a" fontSize="11" fontWeight="700">a</text>
                          {/* Up arrow + peel down arrow */}
                          <path d="M 16 26 L 16 14" stroke="#261810" strokeWidth="1.7" strokeLinecap="round" />
                          <path d="M 12.5 17.5 L 16 13 L 19.5 17.5" fill="none" stroke="#261810" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                          <path d="M 36 22 L 36 31" stroke="#594030" strokeWidth="1.5" strokeLinecap="round" />
                          <text x="26" y="62" textAnchor="middle" fill="#ff5c6a" fontSize="8.8" fontWeight="700">↑ tách rìa</text>

                          {/* Divider */}
                          <line x1="56" y1="6" x2="56" y2="58" stroke="rgba(38, 24, 16, 0.25)" strokeWidth="1.2" strokeDasharray="3 2" />

                          {/* Right half: Push down (đẩy) */}
                          <rect x="65" y="10" width="18" height="18" rx="2.5" fill="#fffef8" stroke="#261810" strokeWidth="1.6" />
                          <rect x="84" y="10" width="18" height="18" rx="2.5" fill="#fffef8" stroke="#261810" strokeWidth="1.6" />
                          <text x="74" y="23" textAnchor="middle" fill="#fff2f2" fontSize="11" fontWeight="700">t</text>
                          <text x="93" y="23" textAnchor="middle" fill="#fff2f2" fontSize="11" fontWeight="700">a</text>
                          {/* Down push arrow */}
                          <path d="M 93 30 L 93 39" stroke="#261810" strokeWidth="1.7" strokeLinecap="round" />
                          <path d="M 89.5 36 L 93 40 L 96.5 36" fill="none" stroke="#261810" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                          <rect x="84" y="42" width="18" height="14" rx="2.5" fill="#f2efe0" stroke="#594030" strokeWidth="1.4" />
                          <text x="93" y="52.5" textAnchor="middle" fill="#ff9ca4" fontSize="9.5" fontWeight="700">o</text>
                          <text x="83" y="62" textAnchor="middle" fill="#ff8f98" fontSize="8.8" fontWeight="700">↓ đẩy đi</text>
                        </svg>
                        <div>
                          <div className="hc-title font-bold text-[#261810]">4. tách bằng vật cản</div>
                          <div>
                            đâm chữ rìa (vd: <strong className="font-bold text-[#261810]">ta</strong>, <strong className="font-bold text-[#261810]">tau</strong>) vào chữ khác theo chiều <strong className="font-bold text-[#261810]">↑ tách</strong> để bóc chữ rìa ra; đi chiều <strong className="font-bold text-[#261810]">↓ đẩy</strong> thì đẩy nguyên cụm. <em>(đổi chiều ở nút góc dưới trái)</em>
                          </div>
                        </div>
                      </div>

                      {/* 5. Qua màn */}
                      <div className="flex items-center gap-3 rounded-sm border border-[#261810]/20 bg-[#261810]/6 p-2.5">
                        <svg
                          viewBox="0 0 112 52"
                          aria-hidden="true"
                          className="w-[104px] h-[48px] shrink-0 overflow-visible"
                        >
                          <rect x="10" y="8" width="92" height="32" rx="4" fill="#fffef8" stroke="#261810" strokeWidth="1.8" />
                          <path d="M 22 24 L 27 29 L 36 18" fill="none" stroke="#261810" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
                          <text x="64" y="28" textAnchor="middle" fill="#fff2f2" fontSize="13" fontWeight="700">đủ từ</text>
                        </svg>
                        <div>
                          <div className="hc-title font-bold text-[#261810]">5. qua màn</div>
                          <div>
                            ghép đủ tất cả các từ của màn đó (xem tiến độ ở nút <strong className="font-bold text-[#261810]">từ vựng</strong>).
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <ul className="space-y-2 text-[15.5px] leading-snug text-[#312016]">
                      <li>
                        <strong className="font-bold text-[#261810]">• qua màn:</strong> ghép các từ mở cửa (<strong className="font-bold text-[#261810]">mở</strong>, <strong className="font-bold text-[#261810]">qua</strong>, <strong className="font-bold text-[#261810]">tiếp</strong>,...) để mở lối đi.
                      </li>
                      <li>
                        <strong className="font-bold text-[#261810]">• di chuyển:</strong> giữ chuột (hoặc joystick) để điều khiển từ ngôi thứ nhất (<strong className="font-bold text-[#261810]">ta</strong>, <strong className="font-bold text-[#261810]">tôi</strong>, <strong className="font-bold text-[#261810]">tao</strong>, <strong className="font-bold text-[#261810]">tớ</strong>, <strong className="font-bold text-[#261810]">mình</strong>,...).
                      </li>
                    </ul>
                  )}
                </SketchScrollArea>
              </SketchFrame>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {hardcoreMode && isActive && currentRoomState === 1 && !hcRoom1WarnDismissed && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-live="polite"
            style={{
              backgroundColor: '#000000',
              color: '#ffffff',
              borderColor: 'rgba(255, 255, 255, 0.72)',
              boxShadow: '0 4px 16px rgba(0, 0, 0, 0.85)',
            }}
            className="fixed top-[72px] left-1/2 -translate-x-1/2 z-30 pointer-events-auto border-[1.5px] rounded-sm px-3.5 py-1.5 flex items-center gap-2.5 max-w-[90vw]"
          >
            <span
              style={{ color: '#ffffff' }}
              className="text-[13px] sm:text-[14px] font-normal tracking-wide whitespace-nowrap"
            >
              chế độ chưa hoàn thành.
            </span>
            <button
              type="button"
              onClick={() => {
                soundFX.playModalToggle(false);
                setHcRoom1WarnDismissed(true);
              }}
              aria-label="đóng cảnh báo"
              style={{ color: '#ffffff' }}
              className="w-5 h-5 inline-flex items-center justify-center rounded-sm opacity-80 hover:opacity-100 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" style={{ color: '#ffffff', stroke: '#ffffff' }} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {hcLostBanner && hardcoreMode && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.18 }}
            aria-hidden="true"
            className="fixed top-[68px] left-[72px] w-[40px] z-30 pointer-events-none flex justify-center"
          >
            <svg
              viewBox="0 0 40 62"
              className="w-10 h-[62px] hc-arrow-bob drop-shadow-[0_0_8px_rgba(232,48,62,0.85)]"
              fill="none"
            >
              <path
                d="M20 4 L5 23 H14.5 V58 H25.5 V23 H35 Z"
                fill="#ef2635"
                stroke="#fff2f2"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
      {hardcoreMode && isActive && (
        <div
          className={`fixed left-4 z-30 pointer-events-auto select-none ${
            joystickVisible ? 'bottom-[164px]' : 'bottom-4'
          }`}
        >
          <SketchButton
            variant="secondary"
            seed={923}
            shadowOffset={3}
            ariaLabel="đổi luật đẩy lên và đẩy xuống"
            title="đổi luật đẩy lên và đẩy xuống"
            onClick={() => {
              setHcPeelDir((prev) => {
                const next = prev === 'up' ? 'down' : 'up';
                soundFX.playModalToggle(next === 'down');
                return next;
              });
            }}
            className="h-10 px-3.5 text-[13.5px] font-bold whitespace-nowrap"
          >
            <span>{hcPeelDir === 'up' ? '↑ tách · ↓ đẩy' : '↓ tách · ↑ đẩy'}</span>
          </SketchButton>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Lock,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { ALL_ACHIEVEMENTS, SavedProgress, StartMode } from '../types/game';
import { getLineBoilFrame, isLineBoilEnabled } from '../utils/lineBoil';
import { drawWithDirectionalBlur, useMotionBlurEnabled } from '../utils/motionBlur';
import {
  drawBlockChainWordOutline,
  drawHatchRect,
  sketchLine,
  sketchRect,
} from '../utils/sketchDraw';
import { soundFX } from '../utils/sound';
import { getTargetCanvasDpr, isHardcoreMode, isMobilePerformanceMode } from '../utils/theme';
import { clientToElementLocal, getStageSize } from '../utils/viewport';
import {
  getVirtualCursorCoords,
  isMouseOrPenPointer,
  resolvePointerClientCoords,
} from '../utils/virtualCursor';
import { AchievementsModal } from './AchievementsModal';
import { SketchButton, SketchFrame, SketchScrollArea } from './SketchUI';

interface MainMenuProps {
  savedProgress: SavedProgress;
  onPlay: (mode: StartMode) => void;
  onResetGame?: () => void;
  hardcoreMode?: boolean;
  onExitHardcore?: () => void;
  isPaused?: boolean;
  hardcoreSettingUnlocked?: boolean;
  onUnlockHardcoreSetting?: () => void;
  logoMetricsRef?: React.MutableRefObject<{
    scale: number;
    offsetX: number;
    offsetY: number;
  } | null>;
}

interface LogoPiece {
  id: string;
  char: string;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  w: number;
  h: number;
  depth: number;
  seed: number;
  bounceY: number;
  velY: number;
  squash: number;
  squashVel: number;
  tilt: number;
  hoverOffset: number;
  hovered: boolean;
  isTilde?: boolean;
  isAuthor?: boolean;
  isSticker?: boolean;
  draggable?: boolean;
  linkedId?: string;
}

const LOGICAL_W = 760;
const LOGICAL_H = 305;
const C1_POS = { x: 124, y: 122 };
const C2_POS = { x: 124 + 68 * 4 + 34, y: 122 };

function createLogoPieces(): LogoPiece[] {
  const yBase = 122;
  const size = 62;
  const depth = 16;
  const step = 68;

  const x1 = C1_POS.x; // "chơi"
  const x2 = C2_POS.x; // "chữ"

  const makePiece = (
    id: string,
    char: string,
    x: number,
    y: number,
    seed: number,
    extra?: Partial<LogoPiece>
  ): LogoPiece => ({
    id,
    char,
    x,
    y,
    homeX: x,
    homeY: y,
    w: size,
    h: size,
    depth,
    seed,
    bounceY: 0,
    velY: 0,
    squash: 0,
    squashVel: 0,
    tilt: 0,
    hoverOffset: 0,
    hovered: false,
    ...extra,
  });

  return [
    makePiece('m-c1', 'c', x1, yBase, 11),
    makePiece('m-h1', 'h', x1 + step, yBase, 22),
    makePiece('m-o', 'ơ', x1 + step * 2, yBase, 33),
    makePiece('m-i', 'i', x1 + step * 3, yBase, 44),

    makePiece('m-c2', 'c', x2, yBase, 55),
    makePiece('m-h2', 'h', x2 + step, yBase, 66),
    makePiece('m-u', 'ư', x2 + step * 2, yBase, 77, { linkedId: 'm-tilde' }),
    makePiece('m-tilde', '~', x2 + step * 2, yBase - Math.round(size / 2), 88, {
      h: Math.round(size / 2),
      depth: 0,
      isTilde: true,
      linkedId: 'm-u',
    }),
    makePiece('m-author', 'pcynhx', Math.round((LOGICAL_W - 140) / 2), yBase + size + depth + 24, 99, {
      w: 140,
      h: 36,
      depth: 8,
      isAuthor: true,
    }),
  ];
}

function triggerPieceBounce(p: LogoPiece, strength = 1) {
  p.velY = -175 * strength;
  p.squash = -0.075 * strength;
  p.squashVel = 0.85 * strength;
  p.tilt = ((p.seed % 2 === 0 ? 1 : -1) * 0.038) * strength;
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function buildSketchEdge(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  wobble: number
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const mx = (x1 + x2) / 2 + nx * ((seededRand(seed) - 0.5) * 2 * wobble);
  const my = (y1 + y2) / 2 + ny * ((seededRand(seed + 1) - 0.5) * 2 * wobble);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function drawMissingSlotC(
  ctx: CanvasRenderingContext2D,
  dx: number,
  dy: number,
  w: number,
  h: number,
  seed: number,
  highlight: boolean
) {
  ctx.save();

  // Subtle recessed slot fill
  ctx.fillStyle = highlight ? '#f2f2ef' : '#f7f7f5';
  ctx.fillRect(dx, dy, w, h);

  // Dashed outline showing the missing letter position (static size, no pulsing)
  ctx.save();
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = highlight ? '#261810' : 'rgba(38, 24, 16, 0.48)';
  ctx.lineWidth = highlight ? 2.2 : 1.7;
  sketchRect(ctx, dx, dy, w, h, seed + 10, 0.65);
  ctx.restore();

  // Faint ghost 'c' guide (lowered slightly for Mynerve)
  ctx.fillStyle = highlight ? 'rgba(38, 24, 16, 0.36)' : 'rgba(38, 24, 16, 0.22)';
  ctx.font = '700 38px "Mynerve", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('c', dx + w / 2, dy + h / 2 + 5);

  ctx.restore();
}

function evalQuadBezier(
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  t: number
) {
  const mt = 1 - t;
  return {
    x: mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
    y: mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
    dx: 2 * mt * (cx - x0) + 2 * t * (x1 - cx),
    dy: 2 * mt * (cy - y0) + 2 * t * (y1 - cy),
  };
}

function drawCurvedTextOnQuad(
  ctx: CanvasRenderingContext2D,
  text: string,
  lx0: number,
  ly0: number,
  cx: number,
  cy: number,
  rx1: number,
  ry1: number,
  normalOffset: number,
  alpha: number
) {
  if (alpha <= 0.01) return;

  // Build arc-length lookup table along left -> right curve so characters stay evenly spaced
  const samples = 120;
  const table: { t: number; s: number; x: number; y: number; dx: number; dy: number }[] = [];
  let acc = 0;
  let prevX = lx0;
  let prevY = ly0;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const pt = evalQuadBezier(lx0, ly0, cx, cy, rx1, ry1, t);
    if (i > 0) acc += Math.hypot(pt.x - prevX, pt.y - prevY);
    table.push({ t, s: acc, x: pt.x, y: pt.y, dx: pt.dx, dy: pt.dy });
    prevX = pt.x;
    prevY = pt.y;
  }
  const totalLen = acc;
  if (totalLen < 20) return;

  const sampleAtS = (targetS: number) => {
    const s = Math.max(0, Math.min(totalLen, targetS));
    let lo = 0;
    let hi = table.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (table[mid].s < s) lo = mid;
      else hi = mid;
    }
    const a = table[lo];
    const b = table[hi];
    const frac = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
    const x = a.x + (b.x - a.x) * frac;
    const y = a.y + (b.y - a.y) * frac;
    const dx = a.dx + (b.dx - a.dx) * frac;
    const dy = a.dy + (b.dy - a.dy) * frac;
    return { x, y, dx, dy };
  };

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 18px "Mynerve", cursive';
  ctx.fillStyle = '#261810';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = Array.from(text);
  const tracking = 0.6;
  const widths = chars.map((ch) => ctx.measureText(ch).width + tracking);
  const textWidth = widths.reduce((sum, w) => sum + w, 0) - tracking;
  let cursor = (totalLen - textWidth) / 2;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = widths[i];
    const midS = cursor + (cw - tracking) / 2;
    cursor += cw;
    const pt = sampleAtS(midS);
    const len = Math.hypot(pt.dx, pt.dy) || 1;
    const ang = Math.atan2(pt.dy, pt.dx);
    // Outward upward normal for left->right curve
    const nx = pt.dy / len;
    const ny = -pt.dx / len;

    ctx.save();
    ctx.translate(pt.x + nx * normalOffset, pt.y + ny * normalOffset);
    ctx.rotate(ang);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }

  ctx.restore();
}

function drawSimpleHintArrow(
  ctx: CanvasRenderingContext2D,
  progress: number,
  timeSec: number,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number
) {
  if (progress <= 0.01) return;

  const startX = fromX;
  const startY = fromY - 10;
  const endX = toX;
  const endY = toY - 14;
  const cpX = (startX + endX) / 2;
  const cpY = Math.min(startY, endY) - 86;

  const bob = Math.sin(timeSec * 3) * 1.4;

  ctx.save();
  ctx.translate(0, bob);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.5;

  // Draw clean smooth arched stroke from c2 home -> c1 home
  const totalSamples = 64;
  const maxSample = Math.max(2, Math.floor(totalSamples * Math.min(1, progress)));
  let tipX = startX;
  let tipY = startY;
  let prevX = startX;
  let prevY = startY;

  ctx.beginPath();
  for (let i = 0; i <= maxSample; i++) {
    const t = i / totalSamples;
    const pt = evalQuadBezier(startX, startY, cpX, cpY, endX, endY, t);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
    if (i === Math.max(0, maxSample - 3)) {
      prevX = pt.x;
      prevY = pt.y;
    }
    tipX = pt.x;
    tipY = pt.y;
  }
  ctx.stroke();

  // Crisp arrowhead pointing onto the missing "c" slot
  if (progress >= 0.86) {
    const ang = Math.atan2(tipY - prevY, tipX - prevX);
    const headLen = 13;
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(
      tipX - Math.cos(ang - 0.56) * headLen,
      tipY - Math.sin(ang - 0.56) * headLen
    );
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(
      tipX - Math.cos(ang + 0.56) * headLen,
      tipY - Math.sin(ang + 0.56) * headLen
    );
    ctx.stroke();
  }

  // Curved instruction text arching above the arrow (fixed left -> right)
  const textAlpha = Math.max(0, Math.min(1, (progress - 0.2) / 0.5));
  drawCurvedTextOnQuad(
    ctx,
    'kéo chữ c vào đây để chơi',
    endX,
    endY,
    cpX,
    cpY,
    startX,
    startY,
    18,
    textAlpha
  );

  ctx.restore();
}

interface SketchTileCardProps {
  seed: number;
  variant: 'active' | 'unlocked' | 'locked';
  disabled?: boolean;
  ariaLabel?: string;
  onClick?: () => void;
  children?: React.ReactNode;
}

const SketchTileCard: React.FC<SketchTileCardProps> = React.memo(({
  seed,
  variant,
  disabled = false,
  ariaLabel,
  onClick,
  children,
}) => {
  const w = 52;
  const h = 52;
  const pad = 2.5;
  const depth = variant === 'locked' ? 4 : 6;
  const faceBottom = h - pad - depth;
  const left = pad;
  const right = w - pad;
  const top = pad;
  const bottom = h - pad;

  const faceFill =
    variant === 'active'
      ? '#fffef8'
      : variant === 'unlocked'
        ? '#4f3727'
        : '#f6f4e8';

  const sideFill =
    variant === 'active'
      ? '#e9e6d6'
      : variant === 'unlocked'
        ? '#38251a'
        : '#e9e6d6';

  const strokeColor = variant === 'locked' ? '#b8a695' : '#261810';
  const strokeWidth = variant === 'locked' ? 1.5 : 2;
  const wobble = variant === 'locked' ? 0.55 : 0.75;

  const paths = React.useMemo(
    () => [
      buildSketchEdge(left, top, right, top, seed + 1, wobble),
      buildSketchEdge(right, top, right, faceBottom, seed + 2, wobble),
      buildSketchEdge(right, faceBottom, left, faceBottom, seed + 3, wobble),
      buildSketchEdge(left, faceBottom, left, top, seed + 4, wobble),
      buildSketchEdge(left, faceBottom, left, bottom, seed + 5, wobble * 0.7),
      buildSketchEdge(right, faceBottom, right, bottom, seed + 6, wobble * 0.7),
      buildSketchEdge(left, bottom, right, bottom, seed + 7, wobble),
    ],
    [left, top, right, faceBottom, bottom, seed, wobble]
  );

  const textColor =
    variant === 'active'
      ? 'text-[#261810]'
      : variant === 'unlocked'
        ? 'text-[#fffef8]'
        : 'text-[#917a68]';

  return (
    <button
      type="button"
      disabled={disabled}
      aria-disabled={disabled}
      aria-label={ariaLabel}
      onClick={disabled ? undefined : onClick}
      className={`relative aspect-square w-full select-none transition-transform ${
        disabled
          ? 'cursor-not-allowed'
          : 'cursor-pointer hover:-translate-y-0.5 active:translate-y-0.5'
      }`}
    >
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-full block overflow-visible"
        aria-hidden="true"
      >
        {variant !== 'locked' && (
          <rect
            x={left + 2}
            y={top + 2.5}
            width={right - left}
            height={bottom - top}
            rx={1.5}
            fill="rgba(38, 24, 16,0.16)"
          />
        )}
        <rect
          x={left}
          y={faceBottom}
          width={right - left}
          height={depth}
          fill={sideFill}
        />
        <rect
          x={left}
          y={top}
          width={right - left}
          height={faceBottom - top}
          fill={faceFill}
        />
        {paths.map((d, idx) => (
          <path
            key={idx}
            d={d}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>

      {children && (
        <div
          className={`absolute inset-x-0 top-0 flex flex-col items-center justify-center ${textColor}`}
          style={{ bottom: `${(depth / h) * 100}%` }}
        >
          {children}
        </div>
      )}
    </button>
  );
});

export const MainMenu: React.FC<MainMenuProps> = ({
  savedProgress,
  onPlay,
  onResetGame,
  hardcoreMode = false,
  onExitHardcore,
  isPaused = false,
  hardcoreSettingUnlocked = false,
  onUnlockHardcoreSetting,
  logoMetricsRef,
}) => {
  const hcExitTapsRef = useRef(0);
  const secretUTapsRef = useRef(0);
  const hardcoreSettingUnlockedRef = useRef(hardcoreSettingUnlocked);
  hardcoreSettingUnlockedRef.current = hardcoreSettingUnlocked;
  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;
  const boilOn = isLineBoilEnabled();
  const prefersReducedMotion = Boolean(useReducedMotion());
  const motionBlurEnabled = useMotionBlurEnabled();
  const prefersReducedMotionRef = useRef(prefersReducedMotion);
  prefersReducedMotionRef.current = prefersReducedMotion;

  const hasSavedGame =
    savedProgress.unlockedLevel > 1 ||
    Boolean(savedProgress.hasSteeredTa) ||
    Boolean(savedProgress.savedState?.hasCompletedTac) ||
    Boolean(savedProgress.savedState?.hasSeenAc) ||
    (savedProgress.achievements?.length ?? 0) > 0 ||
    (savedProgress.discoveredWords ?? []).some((w) => w !== 'ta');
  const hasSavedGameRef = useRef(hasSavedGame);
  hasSavedGameRef.current = hasSavedGame;

  const [menuPage, setMenuPage] = useState<'home' | 'levels'>('home');
  const menuPageRef = useRef<'home' | 'levels'>('home');
  menuPageRef.current = menuPage;
  const [showAchievements, setShowAchievements] = useState(false);
  const showAchievementsRef = useRef(false);
  showAchievementsRef.current = showAchievements;
  const [showRestartConfirm, setShowRestartConfirm] = useState(false);
  const [confirmLevelSelect, setConfirmLevelSelect] = useState<1 | 2 | 3 | 4 | null>(null);
  const [hintRevealed, setHintRevealed] = useState(false);
  const [playDropped, setPlayDropped] = useState(false);
  const [playBtnKey, setPlayBtnKey] = useState(0);
  const [puzzleSolved, setPuzzleSolved] = useState(() => hasSavedGame);
  const [fallBoilStep, setFallBoilStep] = useState(0);
  const prevHardcoreRef = useRef(hardcoreMode);
  const dirtyCanvasRef = useRef(true);

  const page1Ref = useRef<HTMLDivElement | null>(null);
  const page2Ref = useRef<HTMLDivElement | null>(null);
  const slideFeBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const prevMenuPageRef = useRef<'home' | 'levels'>('home');
  const dropBlurAlignRef = useRef<HTMLDivElement | null>(null);
  const dropBlurUnalignRef = useRef<HTMLDivElement | null>(null);
  const dropFeBlurRef = useRef<SVGFEGaussianBlurElement | null>(null);
  const logoSlotRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const piecesRef = useRef<LogoPiece[]>(
    (() => {
      const initial = createLogoPieces();
      if (hasSavedGame) {
        const c2 = initial.find((p) => p.id === 'm-c2');
        if (c2) {
          c2.x = C1_POS.x;
          c2.y = C1_POS.y;
        }
      }
      return initial;
    })()
  );
  const pieceVelRef = useRef<
    Map<string, { prevX: number; prevY: number; vx: number; vy: number }>
  >(new Map());
  const c1DropPrevRef = useRef<{
    active: boolean;
    prevX: number;
    prevY: number;
    vx: number;
    vy: number;
  }>({ active: false, prevX: 0, prevY: 0, vx: 0, vy: 0 });
  const hoveredIdRef = useRef<string | null>(null);
  const hoverCooldownRef = useRef<Map<string, number>>(new Map());
  const hcLogoBoxRef = useRef<HTMLDivElement | null>(null);
  const hcLogoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastHoverPointerTypeRef = useRef<string | null>(null);
  const dragPointerTypeRef = useRef<string>('mouse');
  const dragRef = useRef<{
    pieceId: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const viewRef = useRef({ scale: 1, offsetX: 0, offsetY: 0, canvasW: 960, canvasH: 600 });
  const c1DropRef = useRef<{ active: boolean; elapsed: number; done: boolean }>({
    active: false,
    elapsed: 0,
    done: hasSavedGame,
  });
  const hintRevealedRef = useRef(false);
  const puzzleSolvedRef = useRef(hasSavedGame);
  const stickerPeelElapsedRef = useRef(0);
  const c2UnlockedBounceRef = useRef(false);
  const hintAnimRef = useRef(0);
  const wordOutlineAnimRef = useRef(hasSavedGame ? 1 : 0);
  const solveTimerRef = useRef<number | null>(null);
  const ejectTimerRef = useRef<number | null>(null);
  const c2EjectAnimRef = useRef<{
    startX: number;
    startY: number;
    targetX: number;
    targetY: number;
    elapsed: number;
    duration: number;
  } | null>(null);

  hintRevealedRef.current = hintRevealed;
  puzzleSolvedRef.current = puzzleSolved;

  const rawRoom = savedProgress.savedState?.currentRoom ?? savedProgress.unlockedLevel;
  const activeLevel: 1 | 2 | 3 | 4 =
    rawRoom > savedProgress.unlockedLevel ? savedProgress.unlockedLevel : rawRoom;
  const totalLevelSlots = 30;
  const unlockedAch = savedProgress.achievements ?? [];

  useEffect(() => {
    return () => {
      if (solveTimerRef.current !== null) {
        window.clearTimeout(solveTimerRef.current);
      }
      if (ejectTimerRef.current !== null) {
        window.clearTimeout(ejectTimerRef.current);
      }
    };
  }, []);

  const prevHasSavedRef = useRef(hasSavedGame);

  useEffect(() => {
    const modeChanged = prevHardcoreRef.current !== hardcoreMode;
    const savedChanged = prevHasSavedRef.current !== hasSavedGame;
    prevHardcoreRef.current = hardcoreMode;
    prevHasSavedRef.current = hasSavedGame;

    if (modeChanged || hardcoreMode || savedChanged) {
      if (solveTimerRef.current !== null) window.clearTimeout(solveTimerRef.current);
      if (ejectTimerRef.current !== null) window.clearTimeout(ejectTimerRef.current);
      dragRef.current = null;
      c2EjectAnimRef.current = null;
      const freshPieces = createLogoPieces();
      if (hasSavedGameRef.current) {
        const c2 = freshPieces.find((p) => p.id === 'm-c2');
        if (c2) {
          c2.x = C1_POS.x;
          c2.y = C1_POS.y;
        }
      }
      piecesRef.current = freshPieces;
      pieceVelRef.current.clear();
      hoverCooldownRef.current.clear();
      c1DropRef.current = { active: false, elapsed: 0, done: hasSavedGameRef.current };
      c1DropPrevRef.current.active = false;
      stickerPeelElapsedRef.current = 0;
      c2UnlockedBounceRef.current = false;
      hintAnimRef.current = 0;
      wordOutlineAnimRef.current = hasSavedGameRef.current ? 1 : 0;
      hintRevealedRef.current = false;
      puzzleSolvedRef.current = hasSavedGameRef.current;
      setPlayDropped(false);
      setPlayBtnKey((k) => k + 1);
      setHintRevealed(false);
      setPuzzleSolved(hasSavedGameRef.current);
      hcExitTapsRef.current = 0;
      secretUTapsRef.current = 0;
      dirtyCanvasRef.current = true;
    }

    if (hardcoreMode) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let last = performance.now();

    const resize = () => {
      const pageEl = page1Ref.current;
      const slotEl = logoSlotRef.current;
      if (!pageEl || !slotEl) return;
      const dpr = getTargetCanvasDpr();
      const w = Math.max(1, pageEl.clientWidth);
      const h = Math.max(1, pageEl.clientHeight);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));

      const slotW = Math.max(1, slotEl.clientWidth);
      const slotH = Math.max(1, slotEl.clientHeight);
      const scale = Math.min(slotW / LOGICAL_W, slotH / LOGICAL_H);
      const nextMetrics = {
        scale,
        offsetX: slotEl.offsetLeft + (slotW - LOGICAL_W * scale) / 2,
        offsetY: slotEl.offsetTop + (slotH - LOGICAL_H * scale) / 2,
      };
      if (logoMetricsRef) {
        logoMetricsRef.current = nextMetrics;
      }
      viewRef.current = {
        ...nextMetrics,
        canvasW: w,
        canvasH: h,
      };
    };

    resize();
    window.addEventListener('resize', resize);
    const pageEl = page1Ref.current;
    const slotEl = logoSlotRef.current;
    const ro =
      typeof ResizeObserver !== 'undefined' && (pageEl || slotEl)
        ? new ResizeObserver(resize)
        : null;
    if (ro && pageEl) ro.observe(pageEl);
    if (ro && slotEl) ro.observe(slotEl);

    let lastRenderAt = 0;
    let lastBoilRendered = -1;
    let lastBoilEnabledRendered = isLineBoilEnabled();
    let cachedTildeOffsetY: number | null = null;
    const onFontsReady = () => {
      cachedTildeOffsetY = null;
      dirtyCanvasRef.current = true;
    };
    document.fonts?.addEventListener?.('loadingdone', onFontsReady);
    let lastVcX = -1;
    let lastVcY = -1;

    const draw = (now: number) => {
      // Skip offscreen/covered rendering completely while preserving smooth return timing
      if (menuPageRef.current !== 'home' || isPausedRef.current || showAchievementsRef.current) {
        last = now;
        dirtyCanvasRef.current = true;
        animId = requestAnimationFrame(draw);
        return;
      }

      const liveBoilOn = isLineBoilEnabled();
      const liveBoilFrame = getLineBoilFrame();
      const vcNow = getVirtualCursorCoords();
      const vcMoved =
        Boolean(vcNow) &&
        (Math.abs(vcNow!.x - lastVcX) > 0.25 || Math.abs(vcNow!.y - lastVcY) > 0.25);
      const piecesNow = piecesRef.current;
      let hasActiveMotion =
        dirtyCanvasRef.current ||
        dragRef.current !== null ||
        c2EjectAnimRef.current !== null ||
        (c1DropRef.current.active && !c1DropRef.current.done) ||
        (hintRevealedRef.current && !puzzleSolvedRef.current && stickerPeelElapsedRef.current < 1.8) ||
        Math.abs(hintAnimRef.current - (hintRevealedRef.current && !puzzleSolvedRef.current && stickerPeelElapsedRef.current >= 0.36 ? 1 : 0)) > 0.005 ||
        Math.abs(wordOutlineAnimRef.current - (puzzleSolvedRef.current ? 1 : 0)) > 0.005 ||
        vcMoved;

      if (!hasActiveMotion) {
        for (const p of piecesNow) {
          const targetHover = p.hovered ? 4 : 0;
          if (
            p.bounceY < -0.05 ||
            Math.abs(p.velY) > 0.1 ||
            Math.abs(p.squash) > 0.001 ||
            Math.abs(p.squashVel) > 0.005 ||
            Math.abs(p.tilt) > 0.001 ||
            Math.abs(p.hoverOffset - targetHover) > 0.05
          ) {
            hasActiveMotion = true;
            break;
          }
        }
      }

      const boilChanged =
        liveBoilOn !== lastBoilEnabledRendered || (liveBoilOn && liveBoilFrame !== lastBoilRendered);

      if (!hasActiveMotion && !boilChanged) {
        last = now;
        animId = requestAnimationFrame(draw);
        return;
      }

      const minFrameMs = isMobilePerformanceMode() ? 26 : 16;
      if (hasActiveMotion && lastRenderAt > 0 && now - lastRenderAt < minFrameMs) {
        animId = requestAnimationFrame(draw);
        return;
      }
      lastRenderAt = now;
      lastBoilRendered = liveBoilFrame;
      lastBoilEnabledRendered = liveBoilOn;
      dirtyCanvasRef.current = false;
      if (vcNow) {
        lastVcX = vcNow.x;
        lastVcY = vcNow.y;
      }

      const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000));
      last = now;
      const timeSec = now / 1000;
      const dpr = getTargetCanvasDpr();
      if (pageEl) {
        const expW = Math.max(1, Math.floor(pageEl.clientWidth * dpr));
        const expH = Math.max(1, Math.floor(pageEl.clientHeight * dpr));
        if (Math.abs(expW - canvas.width) > 1 || Math.abs(expH - canvas.height) > 1) {
          resize();
        }
      }
      const { scale, offsetX, offsetY, canvasH } = viewRef.current;

      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, offsetX * dpr, offsetY * dpr);

      const pieces = piecesRef.current;
      const uTile = pieces.find((p) => p.id === 'm-u');
      const c1Piece = pieces.find((p) => p.id === 'm-c1');
      const c2Piece = pieces.find((p) => p.id === 'm-c2');
      const activeDrag = dragRef.current;

      // Advance sticker peel animation after clicking "chơi"
      if (hintRevealedRef.current && !puzzleSolvedRef.current) {
        stickerPeelElapsedRef.current += dt;
        if (!c2UnlockedBounceRef.current && stickerPeelElapsedRef.current >= 0.42 && c2Piece) {
          c2UnlockedBounceRef.current = true;
          triggerPieceBounce(c2Piece, 0.72);
        }
      }

      // Update curly arrow animation progress (starts slightly after sticker starts peeling away)
      const targetHint =
        hintRevealedRef.current && !puzzleSolvedRef.current && stickerPeelElapsedRef.current >= 0.36
          ? 1
          : 0;
      hintAnimRef.current += (targetHint - hintAnimRef.current) * (1 - Math.exp(-3.4 * dt));
      if (targetHint === 0 && hintAnimRef.current < 0.01) hintAnimRef.current = 0;

      for (const p of pieces) {
        if (p.bounceY < 0 || p.velY !== 0) {
          p.velY += 920 * dt;
          p.bounceY += p.velY * dt;
          if (p.bounceY >= 0) {
            p.bounceY = 0;
            if (Math.abs(p.velY) > 55) {
              p.velY = -p.velY * 0.3;
              p.squash = 0.065;
              p.squashVel = -1.1;
            } else {
              p.velY = 0;
              hoverCooldownRef.current.set(p.id, timeSec + 0.35);
            }
          }
        }

        const k = 105;
        const damp = 14;
        const accel = -k * p.squash - damp * p.squashVel;
        p.squashVel += accel * dt;
        p.squash += p.squashVel * dt;
        p.tilt *= Math.exp(-8 * dt);
        const isDragged = activeDrag?.pieceId === p.id;
        p.hoverOffset +=
          ((isDragged ? 12 : p.hovered ? 4 : 0) - p.hoverOffset) * (1 - Math.exp(-14 * dt));
      }

      const c1Detached = hintRevealedRef.current || puzzleSolvedRef.current;

      // Smooth simple slide-out animation when returning from level select (no billiard physics)
      const eject = c2EjectAnimRef.current;
      if (eject && c2Piece && activeDrag?.pieceId !== 'm-c2') {
        eject.elapsed += dt;
        const p = Math.min(1, eject.elapsed / eject.duration);
        const ease = 1 - Math.pow(1 - p, 3);
        c2Piece.x = eject.startX + (eject.targetX - eject.startX) * ease;
        c2Piece.y = eject.startY + (eject.targetY - eject.startY) * ease;
        if (p >= 1) {
          c2EjectAnimRef.current = null;
          hoverCooldownRef.current.set('m-c2', timeSec + 0.35);
        }
      }

      const canHoverHitPiece = (p: LogoPiece, lx: number, ly: number) => {
        const ms = p.isTilde && uTile ? uTile : p;
        const ejectActive = p.id === 'm-c2' && c2EjectAnimRef.current !== null;
        if (ejectActive || ms.bounceY < -1.2 || Math.abs(ms.velY) > 14) {
          return false;
        }
        const top = p.hovered
          ? Math.min(p.y - 6, p.y + ms.bounceY - ms.hoverOffset - 6)
          : p.y + ms.bounceY - 6;
        const bottom = p.hovered
          ? Math.max(p.y + p.h + p.depth + 4, p.y + ms.bounceY + p.h + p.depth + 4)
          : p.y + ms.bounceY + p.h + p.depth + 4;
        return lx >= p.x - 4 && lx <= p.x + p.w + 4 && ly >= top && ly <= bottom;
      };

      // Keep dragged logo piece and hover state locked to the lagged fake cursor every frame
      const vc = getVirtualCursorCoords();
      const canvasEl = canvasRef.current;
      if (vc && canvasEl) {
        const local = clientToElementLocal(canvasEl, vc.x, vc.y);
        const lx = (local.x - offsetX) / scale;
        const ly = (local.y - offsetY) / scale;
        if (activeDrag && isMouseOrPenPointer(dragPointerTypeRef.current)) {
          const dp = pieces.find((p) => p.id === activeDrag.pieceId);
          if (dp) {
            dp.x = Math.max(8, Math.min(LOGICAL_W - dp.w - 8, lx - activeDrag.offsetX));
            dp.y = Math.max(12, Math.min(LOGICAL_H - dp.h - dp.depth - 8, ly - activeDrag.offsetY));
            dp.hovered = true;
          }
        } else if (!activeDrag && isMouseOrPenPointer(lastHoverPointerTypeRef.current ?? undefined)) {
          const c1DetachedNow = hintRevealedRef.current || puzzleSolvedRef.current;
          let hit: LogoPiece | null = null;
          for (const id of ['m-author', 'm-c2']) {
            const topPiece = pieces.find((p) => p.id === id);
            if (topPiece && canHoverHitPiece(topPiece, lx, ly)) {
              hit = topPiece;
              break;
            }
          }
          if (!hit) {
            for (let i = pieces.length - 1; i >= 0; i--) {
              const p = pieces[i];
              if (p.id === 'm-c2' || p.id === 'm-author') continue;
              if (p.id === 'm-c1' && c1DetachedNow) continue;
              if (canHoverHitPiece(p, lx, ly)) {
                hit = p;
                break;
              }
            }
          }
          if (hit && hoveredIdRef.current !== hit.id) {
            const cooldownUntil = hoverCooldownRef.current.get(hit.id) ?? 0;
            if (timeSec >= cooldownUntil) {
              triggerPieceBounce(hit, 0.25);
              if (hit.linkedId) {
                const linked = pieces.find((p) => p.id === hit!.linkedId);
                if (linked) triggerPieceBounce(linked, 0.25);
              }
              hoverCooldownRef.current.set(hit.id, timeSec + 0.28);
              soundFX.playMenuTick(hit.seed % 5);
            }
          }
          hoveredIdRef.current = hit?.id ?? null;
          for (const p of pieces) {
            p.hovered = hit?.id === p.id || hit?.linkedId === p.id;
          }
          if (logoSlotRef.current) {
            if (hit?.id === 'm-c2' && hintRevealedRef.current && !puzzleSolvedRef.current) {
              logoSlotRef.current.style.cursor = 'grab';
            } else if (hit) {
              logoSlotRef.current.style.cursor = 'pointer';
            } else {
              logoSlotRef.current.style.cursor = 'default';
            }
          }
        }
      }

      // Track smoothed velocity in logical & screen px/sec for directional motion blur
      const safeDt = Math.max(0.004, dt);
      const velLerp = 1 - Math.exp(-26 * safeDt);
      const velMap = pieceVelRef.current;
      for (const p of pieces) {
        const ms = p.isTilde && uTile ? uTile : p;
        const curX = p.x;
        const curY = p.y + ms.bounceY - ms.hoverOffset;
        const prev = velMap.get(p.id);
        if (!prev) {
          velMap.set(p.id, { prevX: curX, prevY: curY, vx: 0, vy: 0 });
        } else {
          const instVx = (curX - prev.prevX) / safeDt;
          const instVy = (curY - prev.prevY) / safeDt;
          prev.vx += (instVx - prev.vx) * velLerp;
          prev.vy += (instVy - prev.vy) * velLerp;
          prev.prevX = curX;
          prev.prevY = curY;
        }
      }

      // Check if dragged c2 is close to the missing c1 slot
      const nearSlot =
        Boolean(activeDrag?.pieceId === 'm-c2' && c1Piece && c2Piece && !puzzleSolvedRef.current) &&
        Math.hypot(c2Piece!.x - c1Piece!.x, c2Piece!.y - c1Piece!.y) < 68;

      // Pass 1: ground shadows behind solid 2.5D blocks (excluding m-c2 and m-author drawn on higher layers)
      for (const p of pieces) {
        if (p.isTilde || p.id === 'm-c2' || p.id === 'm-author') continue;
        if (p.id === 'm-c1' && c1Detached) continue;
        const heightRatio = Math.max(0.65, 1 + p.bounceY / 75 - p.hoverOffset / 90);
        ctx.fillStyle = 'rgba(38, 24, 16, 0.14)';
        ctx.beginPath();
        ctx.ellipse(
          p.x + p.w / 2,
          p.y + p.h + p.depth + 4,
          p.w * 0.48 * heightRatio,
          7 * heightRatio,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Pass 2: dashed slots and fixed hint arrow + curved text BEHIND all solid letter blocks
      if (c1Piece && hintRevealedRef.current && !puzzleSolvedRef.current) {
        drawMissingSlotC(
          ctx,
          c1Piece.x,
          c1Piece.y,
          c1Piece.w,
          c1Piece.h,
          c1Piece.seed,
          nearSlot
        );
      }

      if (c2Piece && Math.hypot(c2Piece.x - c2Piece.homeX, c2Piece.y - c2Piece.homeY) > 12) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.strokeStyle = 'rgba(38, 24, 16, 0.16)';
        ctx.lineWidth = 1.4;
        sketchRect(ctx, c2Piece.homeX, c2Piece.homeY, c2Piece.w, c2Piece.h, 901, 0.5);
        ctx.restore();
      }

      if (hintAnimRef.current > 0.01 && c1Piece && c2Piece) {
        drawSimpleHintArrow(
          ctx,
          hintAnimRef.current,
          timeSec,
          c2Piece.homeX + c2Piece.w / 2,
          c2Piece.homeY,
          c1Piece.homeX + c1Piece.w / 2,
          c1Piece.homeY
        );
      }

      // Word-formed outline around "chơi" once "c" is joined into place (matching in-game outline)
      const targetOutline = puzzleSolvedRef.current ? 1 : 0;
      wordOutlineAnimRef.current +=
        (targetOutline - wordOutlineAnimRef.current) * (1 - Math.exp(-16 * dt));
      if (targetOutline === 0 && wordOutlineAnimRef.current < 0.01) {
        wordOutlineAnimRef.current = 0;
      }
      if (wordOutlineAnimRef.current > 0.01 && c2Piece) {
        const choiPieces = [
          c2Piece,
          pieces.find((p) => p.id === 'm-h1'),
          pieces.find((p) => p.id === 'm-o'),
          pieces.find((p) => p.id === 'm-i'),
        ].filter((p): p is LogoPiece => Boolean(p));

        if (choiPieces.length === 4) {
          const outlineAlpha = Math.min(1, wordOutlineAnimRef.current);
          const cols = choiPieces.map((p) => {
            const topY = p.y + p.bounceY - p.hoverOffset;
            return {
              x: p.x,
              topY,
              bottomY: topY + p.h + p.depth,
              width: p.w,
            };
          });
          drawBlockChainWordOutline(ctx, cols, {
            seed: 733,
            pad: 8,
            radius: 10,
            strokeColor: 'rgba(38, 24, 16, 0.62)',
            lineWidth: 2.2,
            alpha: outlineAlpha,
          });
        }
      }

      // Helper to draw elevated cast shadow on the floor (unblurred)
      const drawElevatedShadow = (p: LogoPiece) => {
        const motionSource = p.isTilde && uTile ? uTile : p;
        const heightRatio = Math.max(
          0.65,
          1 + motionSource.bounceY / 75 - motionSource.hoverOffset / 90
        );
        ctx.fillStyle =
          activeDrag?.pieceId === p.id ? 'rgba(38, 24, 16, 0.18)' : 'rgba(38, 24, 16, 0.14)';
        ctx.beginPath();
        ctx.ellipse(
          p.x + p.w / 2,
          p.y + p.h + p.depth + (activeDrag?.pieceId === p.id ? 8 : 4),
          p.w * (activeDrag?.pieceId === p.id ? 0.5 : 0.48 * heightRatio),
          activeDrag?.pieceId === p.id ? 8 : 7 * heightRatio,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      };

      // Helper to render one 2.5D block onto any targetCtx (allows offscreen directional blur pass)
      const renderBlock = (p: LogoPiece, targetCtx: CanvasRenderingContext2D) => {
        const motionSource = p.isTilde && uTile ? uTile : p;
        const dx = p.x;
        const dy = p.y + motionSource.bounceY - motionSource.hoverOffset;

        targetCtx.save();
        const pivotX = motionSource.x + motionSource.w / 2;
        const pivotY =
          motionSource.y +
          motionSource.bounceY -
          motionSource.hoverOffset +
          motionSource.h +
          motionSource.depth;
        targetCtx.translate(pivotX, pivotY);
        targetCtx.rotate(motionSource.tilt + (activeDrag?.pieceId === p.id ? 0.045 : 0));
        targetCtx.scale(
          (1 + motionSource.squash) * (activeDrag?.pieceId === p.id ? 1.05 : 1),
          (1 - motionSource.squash) * (activeDrag?.pieceId === p.id ? 1.05 : 1)
        );
        targetCtx.translate(-pivotX, -pivotY);

        if (p.depth > 0) {
          targetCtx.fillStyle = '#fffef8';
          targetCtx.fillRect(dx, dy + p.h, p.w, p.depth);
          drawHatchRect(
            targetCtx,
            dx,
            dy + p.h,
            p.w,
            p.depth,
            6,
            p.seed + 5,
            'rgba(38, 24, 16,0.42)'
          );
        }

        targetCtx.fillStyle = p.hovered || activeDrag?.pieceId === p.id ? '#fcfbf2' : '#fffef8';
        targetCtx.fillRect(dx, dy, p.w, p.h);

        targetCtx.strokeStyle = '#261810';
        targetCtx.lineWidth = p.hovered || activeDrag?.pieceId === p.id ? 2.5 : 2.1;
        sketchRect(targetCtx, dx, dy, p.w, p.h, p.seed + 10, 0.85);
        if (p.depth > 0) {
          sketchLine(targetCtx, dx, dy + p.h, dx, dy + p.h + p.depth, p.seed + 20, 0.75);
          sketchLine(
            targetCtx,
            dx + p.w,
            dy + p.h,
            dx + p.w,
            dy + p.h + p.depth,
            p.seed + 21,
            0.75
          );
          sketchLine(
            targetCtx,
            dx,
            dy + p.h + p.depth,
            dx + p.w,
            dy + p.h + p.depth,
            p.seed + 22,
            0.8
          );
        }

        const liveBoilOn = isLineBoilEnabled();
        const boilIdx = getLineBoilFrame();
        const glyphBoilX = liveBoilOn ? (boilIdx === 1 ? -0.65 : boilIdx === 2 ? 0.65 : 0.15) : 0;
        const glyphBoilY = liveBoilOn ? (boilIdx === 1 ? 0.55 : boilIdx === 2 ? -0.55 : -0.15) : 0;
        const glyphBoilRot = liveBoilOn ? (boilIdx === 1 ? -0.022 : boilIdx === 2 ? 0.022 : 0.004) : 0;

        targetCtx.fillStyle = '#261810';
        targetCtx.textAlign = 'center';
        if (p.isTilde) {
          targetCtx.font = '700 36px "Mynerve", cursive';
          targetCtx.textBaseline = 'alphabetic';
          if (cachedTildeOffsetY === null) {
            const m = targetCtx.measureText(p.char);
            cachedTildeOffsetY = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 + 2;
          }
          const gx = dx + p.w / 2 + glyphBoilX;
          const gy = dy + p.h / 2 + cachedTildeOffsetY + glyphBoilY;
          targetCtx.save();
          targetCtx.translate(gx, gy);
          targetCtx.rotate(glyphBoilRot);
          targetCtx.fillText(p.char, 0, 0);
          targetCtx.restore();
        } else {
          targetCtx.textBaseline = 'middle';
          targetCtx.font = p.isAuthor
            ? '700 20px "Mynerve", cursive'
            : '700 38px "Mynerve", cursive';
          const gx = dx + p.w / 2 + glyphBoilX;
          const gy = dy + p.h / 2 + (p.isAuthor ? 3 : 5) + glyphBoilY;
          targetCtx.save();
          targetCtx.translate(gx, gy);
          targetCtx.rotate(glyphBoilRot);
          targetCtx.fillText(p.char, 0, 0);
          targetCtx.restore();
        }

        targetCtx.restore();
      };

      const drawPieceBlurred = (p: LogoPiece, isElevated: boolean) => {
        if (isElevated) drawElevatedShadow(p);
        const ms = p.isTilde && uTile ? uTile : p;
        const pv = pieceVelRef.current.get(p.id);
        const vx = pv?.vx ?? 0;
        const vy = pv?.vy ?? 0;
        const screenSpeed = Math.hypot(vx, vy) * scale;
        const blurPx = prefersReducedMotionRef.current
          ? 0
          : Math.min(7.5, Math.max(0, (screenSpeed - 90) / 145));
        const cx = p.x + p.w / 2;
        const cy = p.y + ms.bounceY - ms.hoverOffset + (p.h + p.depth) / 2;
        drawWithDirectionalBlur(ctx, cx, cy, vx, vy, blurPx, scale * dpr, (targetCtx) => {
          renderBlock(p, targetCtx);
        });
      };

      // Pass 3: all other solid blocks (below movable m-c2 and m-author)
      for (const p of pieces) {
        if (p.id === 'm-c2' || p.id === 'm-author') continue;
        if (p.id === 'm-c1' && c1Detached) continue;
        drawPieceBlurred(p, false);
      }

      // Pass 4: m-c2 above regular logo letters
      if (c2Piece) {
        drawPieceBlurred(c2Piece, true);
      }

      // Pass 5: "pcynhx" always on the highest layer so no letter can cover it
      const authorPiece = pieces.find((p) => p.id === 'm-author');
      if (authorPiece) {
        drawPieceBlurred(authorPiece, true);
      }

      // Pass 6: the actual original m-c1 block itself falling off the bottom of the screen
      const c1Drop = c1DropRef.current;
      if (c1Piece && c1Drop.active && !c1Drop.done) {
        c1Drop.elapsed += dt;
        const FALL_DUR = 1.05;
        const tNorm = Math.min(1, c1Drop.elapsed / FALL_DUR);
        const peelSplit = 0.2;
        const dropLogicalY = Math.max(680, (canvasH - offsetY) / Math.max(0.1, scale) + 180);

        let dropX = 0;
        let dropY = 0;
        let dropRotDeg = 0;
        if (tNorm <= peelSplit) {
          const p = tNorm / peelSplit;
          const easeOut = 1 - (1 - p) * (1 - p);
          dropX = -8 * easeOut;
          dropY = 12 * easeOut;
          dropRotDeg = -10 * easeOut;
        } else {
          const u = (tNorm - peelSplit) / (1 - peelSplit);
          const easeIn = u * u;
          dropX = -8 + (-32 - -8) * easeIn;
          dropY = 12 + (dropLogicalY - 12) * easeIn;
          dropRotDeg = -10 + (-24 - -10) * easeIn;
        }

        const dropPrev = c1DropPrevRef.current;
        if (!dropPrev.active) {
          dropPrev.active = true;
          dropPrev.prevX = dropX;
          dropPrev.prevY = dropY;
          dropPrev.vx = 0;
          dropPrev.vy = 0;
        } else {
          const instVx = (dropX - dropPrev.prevX) / safeDt;
          const instVy = (dropY - dropPrev.prevY) / safeDt;
          dropPrev.vx += (instVx - dropPrev.vx) * velLerp;
          dropPrev.vy += (instVy - dropPrev.vy) * velLerp;
          dropPrev.prevX = dropX;
          dropPrev.prevY = dropY;
        }

        const dropScreenSpeed = Math.hypot(dropPrev.vx, dropPrev.vy) * scale;
        const dropBlurPx = prefersReducedMotionRef.current
          ? 0
          : Math.min(8, Math.max(0, (dropScreenSpeed - 85) / 140));

        const cx = c1Piece.x + c1Piece.w / 2;
        const cy = c1Piece.y + (c1Piece.h + c1Piece.depth) / 2;
        drawWithDirectionalBlur(
          ctx,
          cx + dropX,
          cy + dropY,
          dropPrev.vx,
          dropPrev.vy,
          dropBlurPx,
          scale * dpr,
          (targetCtx) => {
            targetCtx.save();
            targetCtx.translate(cx + dropX, cy + dropY);
            targetCtx.rotate((dropRotDeg * Math.PI) / 180);
            targetCtx.translate(-cx, -cy);
            renderBlock(c1Piece, targetCtx);
            targetCtx.restore();
          }
        );

        if (c1Drop.elapsed >= FALL_DUR) {
          c1Drop.done = true;
          c1DropPrevRef.current.active = false;
        }
      } else {
        c1DropPrevRef.current.active = false;
      }

      ctx.restore();
      animId = requestAnimationFrame(draw);
    };

    animId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(animId);
      document.fonts?.removeEventListener?.('loadingdone', onFontsReady);
      ro?.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [hardcoreMode]);

  const toLogical = (clientX: number, clientY: number, pointerType?: string) => {
    const canvas = canvasRef.current;
    if (!canvas) return { lx: 0, ly: 0 };
    const resolved = resolvePointerClientCoords(pointerType, clientX, clientY);
    const local = clientToElementLocal(canvas, resolved.clientX, resolved.clientY);
    const { scale, offsetX, offsetY } = viewRef.current;
    return {
      lx: (local.x - offsetX) / scale,
      ly: (local.y - offsetY) / scale,
    };
  };

  const findPieceAt = (lx: number, ly: number, allowAirborne = false): LogoPiece | null => {
    const pieces = piecesRef.current;
    const uTile = pieces.find((p) => p.id === 'm-u');
    const c1Detached = hintRevealedRef.current || puzzleSolvedRef.current;
    const matchesPiece = (p: LogoPiece) => {
      const ms = p.isTilde && uTile ? uTile : p;
      const ejectActive = p.id === 'm-c2' && c2EjectAnimRef.current !== null;
      if (!allowAirborne && (ejectActive || ms.bounceY < -1.2 || Math.abs(ms.velY) > 14)) {
        return false;
      }
      const top = p.hovered
        ? Math.min(p.y - 6, p.y + ms.bounceY - ms.hoverOffset - 6)
        : p.y + ms.bounceY - (allowAirborne ? ms.hoverOffset : 0) - 6;
      const bottom = p.hovered
        ? Math.max(p.y + p.h + p.depth + 4, p.y + ms.bounceY + p.h + p.depth + 4)
        : p.y + ms.bounceY - (allowAirborne ? ms.hoverOffset : 0) + p.h + p.depth + 4;
      return lx >= p.x - 4 && lx <= p.x + p.w + 4 && ly >= top && ly <= bottom;
    };
    // Check m-author first, then m-c2 since they render on the highest layers
    const topIds = ['m-author', 'm-c2'];
    for (const id of topIds) {
      const topPiece = pieces.find((p) => p.id === id);
      if (topPiece && matchesPiece(topPiece)) {
        return topPiece;
      }
    }
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i];
      if (p.id === 'm-c2' || p.id === 'm-author') continue;
      if (p.id === 'm-c1' && c1Detached) continue;
      if (matchesPiece(p)) {
        return p;
      }
    }
    return null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    dirtyCanvasRef.current = true;
    const { lx, ly } = toLogical(e.clientX, e.clientY, e.pointerType);

    if (dragRef.current) {
      const dp = piecesRef.current.find((p) => p.id === dragRef.current?.pieceId);
      if (dp) {
        dp.x = Math.max(8, Math.min(LOGICAL_W - dp.w - 8, lx - dragRef.current.offsetX));
        dp.y = Math.max(12, Math.min(LOGICAL_H - dp.h - dp.depth - 8, ly - dragRef.current.offsetY));
        dp.hovered = true;
      }
      if (logoSlotRef.current) logoSlotRef.current.style.cursor = 'grabbing';
      return;
    }

    lastHoverPointerTypeRef.current = e.pointerType;
    const hit = findPieceAt(lx, ly, false);
    const nowSec = performance.now() / 1000;

    if (hit && hoveredIdRef.current !== hit.id) {
      const cooldownUntil = hoverCooldownRef.current.get(hit.id) ?? 0;
      if (nowSec >= cooldownUntil) {
        triggerPieceBounce(hit, 0.25);
        if (hit.linkedId) {
          const linked = piecesRef.current.find((p) => p.id === hit.linkedId);
          if (linked) triggerPieceBounce(linked, 0.25);
        }
        hoverCooldownRef.current.set(hit.id, nowSec + 0.28);
        soundFX.playMenuTick(hit.seed % 5);
      }
    }
    hoveredIdRef.current = hit?.id ?? null;

    piecesRef.current.forEach((p) => {
      const isDirect = hit?.id === p.id;
      const isLinked = hit?.linkedId === p.id;
      p.hovered = isDirect || isLinked;
    });

    if (logoSlotRef.current) {
      if (hit?.id === 'm-c2' && hintRevealedRef.current && !puzzleSolvedRef.current) {
        logoSlotRef.current.style.cursor = 'grab';
      } else if (hit) {
        logoSlotRef.current.style.cursor = 'pointer';
      } else {
        logoSlotRef.current.style.cursor = 'default';
      }
    }
  };

  const handlePointerLeave = () => {
    dirtyCanvasRef.current = true;
    lastHoverPointerTypeRef.current = null;
    if (dragRef.current) return;
    hoveredIdRef.current = null;
    piecesRef.current.forEach((p) => {
      p.hovered = false;
    });
    if (logoSlotRef.current) logoSlotRef.current.style.cursor = 'default';
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    lastHoverPointerTypeRef.current = e.pointerType;
    const { lx, ly } = toLogical(e.clientX, e.clientY, e.pointerType);
    const hit = findPieceAt(lx, ly, true);
    if (!hit) return;

    if (hit.id === 'm-c2' && hintRevealedRef.current && !puzzleSolvedRef.current) {
      c2EjectAnimRef.current = null;
      dragPointerTypeRef.current = e.pointerType;
      dragRef.current = {
        pieceId: hit.id,
        offsetX: lx - hit.x,
        offsetY: ly - hit.y,
      };
      hit.hovered = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      soundFX.playPickup();
      if (logoSlotRef.current) logoSlotRef.current.style.cursor = 'grabbing';
      return;
    }

    triggerPieceBounce(hit, 1.0);
    dirtyCanvasRef.current = true;
    if (hit.linkedId) {
      const linked = piecesRef.current.find((p) => p.id === hit.linkedId);
      if (linked) {
        triggerPieceBounce(linked, 1.0);
      }
    }
    if (!hardcoreMode && (hit.id === 'm-u' || hit.id === 'm-tilde')) {
      if (!hardcoreSettingUnlockedRef.current) {
        secretUTapsRef.current += 1;
        if (secretUTapsRef.current >= 10) {
          secretUTapsRef.current = 0;
          soundFX.playSecretOpen();
          onUnlockHardcoreSetting?.();
          return;
        }
      }
    }
    soundFX.playMenuTick((hit.seed % 7) + 1);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const activeDrag = dragRef.current;
    if (!activeDrag) return;
    const dragPt = dragPointerTypeRef.current;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already released
    }

    const c2Piece = piecesRef.current.find((p) => p.id === activeDrag.pieceId);
    const c1Piece = piecesRef.current.find((p) => p.id === 'm-c1');

    if (c2Piece && isMouseOrPenPointer(dragPt) && getVirtualCursorCoords()) {
      const { lx, ly } = toLogical(e.clientX, e.clientY, dragPt);
      c2Piece.x = Math.max(8, Math.min(LOGICAL_W - c2Piece.w - 8, lx - activeDrag.offsetX));
      c2Piece.y = Math.max(
        12,
        Math.min(LOGICAL_H - c2Piece.h - c2Piece.depth - 8, ly - activeDrag.offsetY)
      );
    }

    if (c2Piece && c1Piece && !puzzleSolvedRef.current) {
      const dist = Math.hypot(c2Piece.x - c1Piece.x, c2Piece.y - c1Piece.y);
      if (dist < 68) {
        c2EjectAnimRef.current = null;
        c2Piece.x = c1Piece.x;
        c2Piece.y = c1Piece.y;
        triggerPieceBounce(c2Piece, 0.85);

        // Celebrate with a gentle wave bounce on "chơi"
        ['m-h1', 'm-o', 'm-i'].forEach((id, idx) => {
          const piece = piecesRef.current.find((p) => p.id === id);
          if (piece) triggerPieceBounce(piece, 0.45 + idx * 0.08);
        });

        puzzleSolvedRef.current = true;
        hintRevealedRef.current = false;
        setPuzzleSolved(true);
        setHintRevealed(false);
        soundFX.playDrop(true);
        soundFX.playSecretOpen();

        if (solveTimerRef.current !== null) window.clearTimeout(solveTimerRef.current);
        solveTimerRef.current = window.setTimeout(() => {
          soundFX.playModalToggle(true);
          setMenuPage('levels');
        }, 560);
      } else {
        soundFX.playDrop(false);
      }
    }

    if (logoSlotRef.current) logoSlotRef.current.style.cursor = 'default';
  };

  const handleBackFromLevels = () => {
    soundFX.playBackToMenu();
    setShowRestartConfirm(false);
    setConfirmLevelSelect(null);
    setMenuPage('home');

    if (solveTimerRef.current !== null) window.clearTimeout(solveTimerRef.current);
    if (ejectTimerRef.current !== null) window.clearTimeout(ejectTimerRef.current);

    // Once player has started playing, keep "c" settled in its dragged slot (no puzzle reset)
    if (hasSavedGameRef.current) {
      return;
    }

    // First-play / post-reset exploration: gently push "c" out of "chơi" right as home slides back in
    ejectTimerRef.current = window.setTimeout(() => {
      const c2Piece = piecesRef.current.find((p) => p.id === 'm-c2');
      const c1Piece = piecesRef.current.find((p) => p.id === 'm-c1');
      if (c2Piece && c1Piece) {
        c2EjectAnimRef.current = {
          startX: c1Piece.x,
          startY: c1Piece.y,
          targetX: c1Piece.x + 12,
          targetY: c1Piece.y + 92,
          elapsed: 0,
          duration: 0.3,
        };
        triggerPieceBounce(c2Piece, 0.75);
        const h1 = piecesRef.current.find((p) => p.id === 'm-h1');
        if (h1) triggerPieceBounce(h1, 0.4);
        soundFX.playDrop(false);
      }
      puzzleSolvedRef.current = false;
      hintRevealedRef.current = true;
      setPuzzleSolved(false);
      setHintRevealed(true);
    }, 90);
  };

  const handlePlayButtonClick = () => {
    if (hardcoreMode) {
      soundFX.playModalToggle(true);
      setMenuPage('levels');
      return;
    }
    if (playDropped) return;

    c1DropRef.current = { active: true, elapsed: 0, done: false };
    stickerPeelElapsedRef.current = 0;
    c2UnlockedBounceRef.current = false;
    dirtyCanvasRef.current = true;
    setPlayDropped(true);
    setHintRevealed(true);
    soundFX.playStickerPeel();
  };

  const handleSecretExitTap = () => {
    if (!hardcoreMode) return;
    hcExitTapsRef.current += 1;
    if (hcExitTapsRef.current >= 5) {
      hcExitTapsRef.current = 0;
      soundFX.playHardcoreGlitch(0.8);
      onExitHardcore?.();
    }
  };

  const dropDistance = Math.max(780, getStageSize().height + 220);

  useEffect(() => {
    if (!playDropped || !boilOn) {
      setFallBoilStep(0);
      return;
    }
    const id = window.setInterval(() => {
      setFallBoilStep((s) => (s + 1) % 3);
    }, 140);
    return () => window.clearInterval(id);
  }, [playDropped, boilOn]);

  // Low-res pixelated canvas renderer for Hardcore Mode menu hero logo ("CHƠI CHỮ / hảdcỏe mode")
  useEffect(() => {
    if (!hardcoreMode) return;
    const box = hcLogoBoxRef.current;
    const canvas = hcLogoCanvasRef.current;
    if (!box || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderHcLogo = () => {
      const boilFrame = getLineBoilFrame();
      const liveBoilOn = isLineBoilEnabled();
      const w = Math.max(120, box.clientWidth);
      const h = Math.max(80, box.clientHeight);
      const dpr = getTargetCanvasDpr();
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = !isHardcoreMode();
      ctx.clearRect(0, 0, w, h);

      const ww = getStageSize().width || (typeof window !== 'undefined' ? window.innerWidth : 960);
      const titleSize = ww >= 768 ? 106 : ww >= 640 ? 84 : 52;
      const subSize = ww >= 768 ? 36 : ww >= 640 ? 30 : 22;
      const gapY = ww >= 640 ? 12 : 8;

      const titleH = titleSize * 1.06;
      const totalH = titleH + gapY + subSize;
      const topY = (h - totalH) * 0.5;
      const titleY = topY + titleH * 0.52;
      const subY = topY + titleH + gapY + subSize * 0.46;

      // 1) "CHƠI CHỮ" in Oi serif
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `400 ${titleSize}px "Oi", serif`;
      const letters: Array<{ ch: string; red: boolean; idx: number }> = [
        { ch: 'C', red: true, idx: 0 },
        { ch: 'H', red: true, idx: 1 },
        { ch: 'Ơ', red: true, idx: 2 },
        { ch: 'I', red: true, idx: 3 },
        { ch: ' ', red: false, idx: 4 },
        { ch: 'C', red: false, idx: 1 },
        { ch: 'H', red: false, idx: 2 },
        { ch: 'Ữ', red: false, idx: 3 },
      ];
      const spacing = Math.round(titleSize * 0.045);
      const widths = letters.map((l) => ctx.measureText(l.ch).width + spacing);
      const totalTitleW = widths.reduce((a, b) => a + b, 0) - spacing;
      let cursorX = w * 0.5 - totalTitleW * 0.5;
      const shadowDx = liveBoilOn ? (boilFrame === 1 ? 2.5 : boilFrame === 2 ? -2.5 : 0) : 0;
      const shadowDy = liveBoilOn ? (boilFrame === 2 ? 5 : 6) : 6;

      for (let i = 0; i < letters.length; i++) {
        const item = letters[i];
        const cw = widths[i] - spacing;
        const cx = cursorX + cw * 0.5;
        cursorX += widths[i];
        if (item.ch === ' ') continue;

        const p = (boilFrame + item.idx) % 3;
        const rotDeg = !liveBoilOn
          ? 0
          : item.red
            ? p === 1 ? -2.4 : p === 2 ? 2.2 : -0.6
            : p === 1 ? 2.2 : p === 2 ? -2.3 : 0.6;
        const dy = !liveBoilOn ? 0 : p === 1 ? (item.red ? -1 : 1) : p === 2 ? (item.red ? 1 : -1) : 0;
        const sc = !liveBoilOn ? 1 : p === 1 ? (item.red ? 1.02 : 0.985) : p === 2 ? (item.red ? 0.985 : 1.02) : 1.004;

        ctx.save();
        ctx.translate(cx, titleY + dy);
        ctx.rotate((rotDeg * Math.PI) / 180);
        ctx.scale(sc, sc);
        ctx.fillStyle = '#8f0c18';
        ctx.fillText(item.ch, shadowDx, shadowDy);
        ctx.fillStyle = item.red ? '#ff2334' : '#f6f1f1';
        ctx.fillText(item.ch, 0, 0);
        ctx.restore();
      }

      // 2) "hảdcỏe mode" in Protest Revolution
      ctx.font = `400 ${subSize}px "Protest Revolution", cursive, sans-serif`;
      const subChars = Array.from('hảdcỏe mode');
      const subTrack = Math.round(subSize * 0.08);
      const subWidths = subChars.map((ch) =>
        ch === ' ' ? subSize * 0.38 : ctx.measureText(ch).width + subTrack
      );
      const totalSubW = subWidths.reduce((a, b) => a + b, 0) - subTrack;
      let subX = w * 0.5 - totalSubW * 0.5;
      const subShadowDx = liveBoilOn ? (boilFrame === 1 ? 1.5 : boilFrame === 2 ? -1.5 : 0) : 0;

      for (let i = 0; i < subChars.length; i++) {
        const ch = subChars[i];
        const sw = ch === ' ' ? subSize * 0.38 : subWidths[i] - subTrack;
        const cx = subX + sw * 0.5;
        subX += subWidths[i];
        if (ch === ' ') continue;

        const p = (boilFrame + i) % 3;
        const rotDeg = !liveBoilOn ? 0 : p === 1 ? -2 : p === 2 ? 1.9 : -0.45;
        const sc = !liveBoilOn ? 1 : p === 1 ? 1.02 : p === 2 ? 0.98 : 1.005;

        ctx.save();
        ctx.translate(cx, subY);
        ctx.rotate((rotDeg * Math.PI) / 180);
        ctx.scale(sc, sc);
        ctx.fillStyle = '#5a060f';
        ctx.fillText(ch, subShadowDx, 3);
        ctx.fillStyle = '#ff2334';
        ctx.fillText(ch, 0, 0);
        ctx.restore();
      }
    };

    renderHcLogo();
    let cancelled = false;
    const hcBoilTimer = window.setInterval(() => {
      if (!cancelled && menuPageRef.current === 'home' && !isPausedRef.current) {
        renderHcLogo();
      }
    }, 333);
    void document.fonts?.ready?.then(() => {
      if (!cancelled) renderHcLogo();
    });
    const onFontsLoaded = () => {
      if (!cancelled) renderHcLogo();
    };
    document.fonts?.addEventListener?.('loadingdone', onFontsLoaded);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(renderHcLogo) : null;
    ro?.observe(box);
    window.addEventListener('resize', renderHcLogo);
    return () => {
      cancelled = true;
      window.clearInterval(hcBoilTimer);
      document.fonts?.removeEventListener?.('loadingdone', onFontsLoaded);
      ro?.disconnect();
      window.removeEventListener('resize', renderHcLogo);
    };
  }, [hardcoreMode]);

  // Real horizontal directional blur during Home <-> Levels slide transition
  useEffect(() => {
    const p1 = page1Ref.current;
    const p2 = page2Ref.current;
    const fe = slideFeBlurRef.current;
    if (prevMenuPageRef.current === menuPage) return;
    prevMenuPageRef.current = menuPage;

    if (prefersReducedMotion || !motionBlurEnabled || isMobilePerformanceMode() || !p1 || !p2 || !fe) {
      if (p1) p1.style.filter = '';
      if (p2) p2.style.filter = '';
      if (fe) fe.setAttribute('stdDeviation', '0 0');
      return;
    }

    p1.style.filter = 'url(#menu-slide-blur)';
    p2.style.filter = 'url(#menu-slide-blur)';
    const DUR_MS = 480;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const u = Math.min(1, (now - start) / DUR_MS);
      // Matches cubic-bezier(0.22, 1, 0.36, 1) speed envelope: rapid ramp, smooth tail
      const envelope = Math.sin(Math.pow(u, 0.52) * Math.PI);
      const blurX = Math.max(0, 7.2 * envelope);
      fe.setAttribute('stdDeviation', `${blurX.toFixed(2)} 0`);
      if (u < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        p1.style.filter = '';
        p2.style.filter = '';
        fe.setAttribute('stdDeviation', '0 0');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      p1.style.filter = '';
      p2.style.filter = '';
      fe.setAttribute('stdDeviation', '0 0');
    };
  }, [menuPage, prefersReducedMotion, motionBlurEnabled]);

  // Real velocity-aligned optical blur while the "chơi" button drops off-screen
  useEffect(() => {
    const alignEl = dropBlurAlignRef.current;
    const unalignEl = dropBlurUnalignRef.current;
    const fe = dropFeBlurRef.current;
    if (!playDropped || prefersReducedMotion || !motionBlurEnabled || isMobilePerformanceMode() || !alignEl || !unalignEl || !fe) {
      if (alignEl) {
        alignEl.style.filter = '';
        alignEl.style.transform = '';
      }
      if (unalignEl) unalignEl.style.transform = '';
      if (fe) fe.setAttribute('stdDeviation', '0 0');
      return;
    }

    const FALL_DUR = 1.02;
    const start = performance.now();
    let rafId = 0;
    let prevX = 0;
    let prevY = 0;
    let prevT = start;
    let smoothVx = 0;
    let smoothVy = 0;
    let smoothBlur = 0;
    let filterActive = false;

    const evalDrop = (tSec: number) => {
      const tNorm = Math.min(1, tSec / FALL_DUR);
      if (tNorm <= 0.18) {
        const p = tNorm / 0.18;
        const easeOut = 1 - (1 - p) * (1 - p);
        return { x: 6 * easeOut, y: 10 * easeOut };
      }
      const u = (tNorm - 0.18) / (1 - 0.18);
      const easeIn = u * u;
      return {
        x: 6 + (20 - 6) * easeIn,
        y: 10 + (dropDistance - 10) * easeIn,
      };
    };

    const tick = (now: number) => {
      const dt = Math.max(0.004, Math.min(0.04, (now - prevT) / 1000));
      prevT = now;
      const elapsed = (now - start) / 1000;
      const pos = evalDrop(elapsed);
      const instVx = (pos.x - prevX) / dt;
      const instVy = (pos.y - prevY) / dt;
      prevX = pos.x;
      prevY = pos.y;

      const lerp = 1 - Math.exp(-26 * dt);
      smoothVx += (instVx - smoothVx) * lerp;
      smoothVy += (instVy - smoothVy) * lerp;

      const speed = Math.hypot(smoothVx, smoothVy);
      const rawBlur = elapsed < FALL_DUR ? Math.min(7.5, Math.max(0, (speed - 85) / 145)) : 0;
      smoothBlur += (rawBlur - smoothBlur) * lerp;

      if (smoothBlur > 0.08 && speed > 1) {
        const angleDeg = (Math.atan2(smoothVy, smoothVx) * 180) / Math.PI;
        alignEl.style.transform = `rotate(${angleDeg.toFixed(2)}deg)`;
        unalignEl.style.transform = `rotate(${(-angleDeg).toFixed(2)}deg)`;
        fe.setAttribute('stdDeviation', `${smoothBlur.toFixed(2)} ${(smoothBlur * 0.06).toFixed(2)}`);
        if (!filterActive) {
          alignEl.style.filter = 'url(#menu-drop-blur)';
          filterActive = true;
        }
      } else if (filterActive) {
        alignEl.style.filter = '';
        alignEl.style.transform = '';
        unalignEl.style.transform = '';
        fe.setAttribute('stdDeviation', '0 0');
        filterActive = false;
      }

      if (elapsed < FALL_DUR + 0.08) {
        rafId = requestAnimationFrame(tick);
      } else {
        alignEl.style.filter = '';
        alignEl.style.transform = '';
        unalignEl.style.transform = '';
        fe.setAttribute('stdDeviation', '0 0');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      alignEl.style.filter = '';
      alignEl.style.transform = '';
      unalignEl.style.transform = '';
      fe.setAttribute('stdDeviation', '0 0');
    };
  }, [playDropped, dropDistance, prefersReducedMotion, motionBlurEnabled]);

  return (
    <div className="relative w-full h-full bg-[#fffef8] text-[#261810] overflow-hidden">
      <svg
        width="0"
        height="0"
        aria-hidden="true"
        className="pointer-events-none absolute opacity-0"
      >
        <defs>
          <filter
            id="menu-slide-blur"
            filterUnits="objectBoundingBox"
            x="-20%"
            y="-10%"
            width="140%"
            height="120%"
          >
            <feGaussianBlur ref={slideFeBlurRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
          <filter
            id="menu-drop-blur"
            filterUnits="objectBoundingBox"
            x="-60%"
            y="-80%"
            width="220%"
            height="260%"
          >
            <feGaussianBlur ref={dropFeBlurRef} in="SourceGraphic" stdDeviation="0 0" />
          </filter>
        </defs>
      </svg>

      {/* Page 1: Home / Logo menu (pushes left when entering level select) */}
      <motion.div
        ref={page1Ref}
        initial={false}
        animate={{ x: menuPage === 'levels' ? '-100%' : '0%' }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-0 flex flex-col items-center justify-center gap-3 sm:gap-7 py-5 px-4 bg-[#fffef8]"
      >
        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 z-20 w-full h-full block ${
            hardcoreMode ? 'hidden' : ''
          }`}
          aria-hidden="true"
        />

        {hardcoreMode ? (
          <div className="relative z-10 flex-1 w-full max-w-[960px] min-h-0 max-h-[320px] flex flex-col items-center justify-center gap-2 sm:gap-3 px-4 hc-logo-twitch">
            <div
              ref={hcLogoBoxRef}
              className="relative flex flex-col items-center justify-center gap-2 sm:gap-3 px-6 py-4"
            >
              {/* Low-res pixelated Hardcore title canvas visually overlays the layout box */}
              <canvas
                ref={hcLogoCanvasRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full h-full block"
              />

              {/* Chromatic glitch afterimage that briefly slices across the logo */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 sm:gap-3 hc-logo-ghost select-none"
              >
                <div className="font-oi text-center text-[52px] sm:text-[84px] md:text-[106px] leading-[1.06] tracking-wider text-[#ff2334] whitespace-nowrap">
                  CHƠI CHỮ
                </div>
                <div className="font-protest-revolution text-center text-[22px] sm:text-[30px] md:text-[36px] leading-none tracking-[0.08em] text-[#f6f1f1] whitespace-nowrap">
                  hảdcỏe mode
                </div>
              </div>

              <h1
                className="relative font-oi text-center text-[52px] sm:text-[84px] md:text-[106px] leading-[1.06] tracking-wider select-none pointer-events-none"
              >
                <span className="text-transparent inline-block whitespace-nowrap">
                  {(['C', 'H', 'Ơ', 'I'] as const).map((ch, idx) => (
                    <span key={idx} className="inline-block origin-center">
                      {ch}
                    </span>
                  ))}
                </span>{' '}
                <span className="text-transparent inline-block whitespace-nowrap">
                  {(['C', 'H', 'Ữ'] as const).map((ch, idx) => (
                    <span
                      key={idx}
                      role={ch === 'Ữ' ? 'presentation' : undefined}
                      onClick={ch === 'Ữ' ? handleSecretExitTap : undefined}
                      className={`inline-block origin-center ${
                        ch === 'Ữ' ? 'pointer-events-auto' : ''
                      }`}
                    >
                      {ch}
                    </span>
                  ))}
                </span>
              </h1>
              <div
                aria-hidden="true"
                className="relative font-protest-revolution text-center text-[22px] sm:text-[30px] md:text-[36px] leading-none tracking-[0.08em] text-transparent select-none pointer-events-none"
              >
                hảdcỏe mode
              </div>
            </div>
          </div>
        ) : (
          <div
            ref={logoSlotRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onContextMenu={(e) => e.preventDefault()}
            className="relative z-10 flex-1 w-full max-w-[960px] min-h-0 max-h-[320px] flex items-center justify-center touch-none"
          />
        )}

        <div className="relative z-10 shrink-0 flex flex-col items-center gap-3 px-4 pb-1">
          <div className="flex items-center justify-center gap-3">
            {hasSavedGame ? (
              <SketchButton
                variant="secondary"
                seed={111}
                shadowOffset={5}
                onClick={() => {
                  soundFX.playModalToggle(true);
                  setMenuPage('levels');
                }}
                className="min-w-[156px] sm:min-w-[184px] h-[52px] sm:h-[56px] px-6 sm:px-8 text-xl font-bold whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current translate-y-[1px]" />
                <span className="leading-none translate-y-[2.5px]">chơi tiếp</span>
              </SketchButton>
            ) : (
              <div className="relative min-w-[156px] sm:min-w-[184px] h-[52px] sm:h-[56px] flex items-center justify-center">
                <motion.div
                  key={playBtnKey}
                  initial={false}
                  animate={
                    playDropped
                      ? {
                          y: [0, 10, dropDistance],
                          x: [0, 6, 20],
                          rotate: [0, 5, 16],
                        }
                      : { y: 0, x: 0, rotate: 0 }
                  }
                  transition={
                    playDropped
                      ? {
                          duration: 1.02,
                          times: [0, 0.18, 1],
                          ease: ['easeOut', 'easeIn'],
                        }
                      : { duration: 0 }
                  }
                  className={`w-full ${playDropped ? 'pointer-events-none' : ''}`}
                >
                  <div ref={dropBlurAlignRef} className="w-full will-change-transform">
                    <div ref={dropBlurUnalignRef} className="w-full will-change-transform">
                      <SketchButton
                        variant="secondary"
                        seed={111}
                        shadowOffset={5}
                        fbfStep={playDropped ? fallBoilStep : undefined}
                        onClick={handlePlayButtonClick}
                        className="w-full min-w-[156px] sm:min-w-[184px] h-[52px] sm:h-[56px] px-7 sm:px-9 text-xl font-bold whitespace-nowrap"
                      >
                        <span className="leading-none translate-y-[2.5px]">chơi</span>
                      </SketchButton>
                    </div>
                  </div>
                </motion.div>
              </div>
            )}

            <SketchButton
              variant="secondary"
              seed={119}
              shadowOffset={5}
              ariaLabel="thành tựu"
              title="thành tựu"
              onClick={() => {
                soundFX.playModalToggle(true);
                setShowAchievements(true);
              }}
              className="h-[52px] sm:h-[56px] px-4 text-base font-bold whitespace-nowrap"
            >
              <Award className="w-5 h-5 translate-y-[1px]" />
              <span className="tabular-nums leading-none translate-y-[3px]">
                <span className="font-num">{unlockedAch.length}</span>/
                <span className="font-num">{ALL_ACHIEVEMENTS.length}</span>
              </span>
            </SketchButton>
          </div>
        </div>
      </motion.div>

      {/* Page 2: Separate Level Select Screen (slides in from right, pushes home left) */}
      <motion.div
        ref={page2Ref}
        initial={false}
        animate={{ x: menuPage === 'levels' ? '0%' : '100%' }}
        transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-0 bg-[#fffef8] flex flex-col items-center justify-center p-4"
        aria-hidden={menuPage !== 'levels'}
      >
        <div className="absolute top-5 left-5 z-10">
          <SketchButton
            variant="secondary"
            seed={405}
            shadowOffset={3}
            ariaLabel="quay lại"
            title="quay lại"
            onClick={handleBackFromLevels}
            className="w-10 h-10 flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </SketchButton>
        </div>

        <div className="max-w-[470px] w-full max-h-[92%] flex flex-col">
          <SketchFrame
            seed={401}
            fill="#fffef8"
            stroke="#261810"
            strokeWidth={2.6}
            shadowOffset={7}
            wobble={1.0}
            className="w-full p-3 sm:p-4"
          >
            <SketchScrollArea
              maxHeight={Math.max(150, getStageSize().height - 80)}
              seed={490}
              className="p-1.5 sm:p-2"
            >
            <div className="grid grid-cols-6 gap-2 sm:gap-2.5 mb-4 sm:mb-5">
              {Array.from({ length: totalLevelSlots }, (_, index) => {
                const levelNum = index + 1;
                const seed = 300 + levelNum * 17;
                const selectPlayedLevel = (lvl: 1 | 2 | 3 | 4) => {
                  const hasPlayedBefore =
                    Boolean(savedProgress.savedState) || savedProgress.unlockedLevel > 1;
                  if (!hasPlayedBefore && lvl === 1) {
                    soundFX.playDrop(true);
                    onPlay('level1');
                    return;
                  }
                  soundFX.playModalToggle(true);
                  setConfirmLevelSelect(lvl);
                };

                if (levelNum === 1 || levelNum === 2 || levelNum === 3 || levelNum === 4) {
                  const lvl = levelNum as 1 | 2 | 3 | 4;
                  const isUnlocked = savedProgress.unlockedLevel >= lvl;
                  const variant = !isUnlocked
                    ? 'locked'
                    : activeLevel === lvl
                      ? 'active'
                      : 'unlocked';

                  return isUnlocked ? (
                    <SketchTileCard
                      key={levelNum}
                      seed={seed}
                      variant={variant}
                      ariaLabel={`màn ${lvl}`}
                      onClick={() => selectPlayedLevel(lvl)}
                    >
                      <span className="font-level-num text-[21px] leading-none tabular-nums translate-y-[1px]">
                        {lvl}
                      </span>
                      <Play className="w-2.5 h-2.5 fill-current mt-0.5" />
                    </SketchTileCard>
                  ) : (
                    <SketchTileCard
                      key={levelNum}
                      seed={seed}
                      variant="locked"
                      disabled
                      ariaLabel={`màn ${lvl} bị khóa`}
                    >
                      <Lock className="w-4 h-4" />
                    </SketchTileCard>
                  );
                }

                if (levelNum === 5) {
                  return (
                    <SketchTileCard
                      key={levelNum}
                      seed={seed}
                      variant="unlocked"
                      ariaLabel="màn 5"
                      onClick={() => {
                        soundFX.playDrop(true);
                        onPlay('level5');
                      }}
                    >
                      <span className="font-level-num text-[21px] leading-none tabular-nums translate-y-[1px]">
                        5
                      </span>
                      <Play className="w-2.5 h-2.5 fill-current mt-0.5" />
                    </SketchTileCard>
                  );
                }

                return (
                  <SketchTileCard
                    key={levelNum}
                    seed={seed}
                    variant="locked"
                    disabled
                    ariaLabel={`màn ${levelNum}`}
                  />
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <SketchButton
                variant="secondary"
                seed={501}
                shadowOffset={3}
                onClick={() => {
                  soundFX.playDrop(true);
                  onPlay(savedProgress.savedState ? 'continue' : 'level1');
                }}
                className="px-4 py-2.5 text-sm sm:text-[15px] font-bold whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{hasSavedGame ? 'chơi tiếp' : 'chơi'}</span>
              </SketchButton>

              {hasSavedGame && (
                <SketchButton
                  variant="secondary"
                  seed={502}
                  shadowOffset={3}
                  onClick={() => {
                    soundFX.playModalToggle(true);
                    setShowRestartConfirm(true);
                  }}
                  className="px-4 py-2.5 text-sm sm:text-[15px] font-bold whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>chơi lại từ đầu</span>
                </SketchButton>
              )}
            </div>
            </SketchScrollArea>
          </SketchFrame>
        </div>
      </motion.div>

      <AnimatePresence>
        {showRestartConfirm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-[#fffef8]/85 flex items-center justify-center p-4 z-[60]"
            onClick={() => {
              soundFX.playModalToggle(false);
              setShowRestartConfirm(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="max-w-[340px] w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <SketchFrame
                seed={611}
                fill="#fffef8"
                stroke="#261810"
                strokeWidth={2.6}
                shadowOffset={7}
                wobble={1.0}
                className="w-full p-4 sm:p-6 text-center"
              >
                <SketchScrollArea
                  maxHeight={Math.max(140, getStageSize().height - 88)}
                  seed={619}
                  className="p-1"
                >
                <div className="flex justify-center mb-3">
                  <SketchFrame
                    seed={615}
                    fill="#f6f4e8"
                    strokeWidth={2}
                    shadowOffset={2}
                    wobble={0.7}
                    className="w-11 h-11 flex items-center justify-center"
                  >
                    <AlertTriangle className="w-6 h-6 text-[#261810]" />
                  </SketchFrame>
                </div>
                <h2 className="text-xl font-bold text-[#261810] mb-2">
                  chơi lại từ đầu?
                </h2>
                <p className="text-sm text-[#4a3324] mb-5 leading-relaxed">
                  toàn bộ tiến trình, từ đã tìm, thành tựu và các màn đã mở sẽ được đặt lại về màn{' '}
                  <span className="font-level-num">1</span>.
                </p>

                <div className="flex items-center justify-center gap-3">
                  <SketchButton
                    variant="secondary"
                    seed={621}
                    shadowOffset={3}
                    onClick={() => {
                      soundFX.playModalToggle(false);
                      setShowRestartConfirm(false);
                    }}
                    className="px-5 py-2 text-sm font-bold whitespace-nowrap"
                  >
                    hủy
                  </SketchButton>

                  <SketchButton
                    variant="secondary"
                    seed={622}
                    shadowOffset={3}
                    onClick={() => {
                      soundFX.playDrop(true);
                      setShowRestartConfirm(false);
                      if (onResetGame) {
                        if (solveTimerRef.current !== null) window.clearTimeout(solveTimerRef.current);
                        if (ejectTimerRef.current !== null) window.clearTimeout(ejectTimerRef.current);
                        dragRef.current = null;
                        c2EjectAnimRef.current = null;
                        piecesRef.current = createLogoPieces();
                        pieceVelRef.current.clear();
                        c1DropRef.current = { active: false, elapsed: 0, done: false };
                        c1DropPrevRef.current.active = false;
                        stickerPeelElapsedRef.current = 0;
                        c2UnlockedBounceRef.current = false;
                        hintAnimRef.current = 0;
                        wordOutlineAnimRef.current = 0;
                        hintRevealedRef.current = false;
                        puzzleSolvedRef.current = false;
                        setPlayDropped(false);
                        setHintRevealed(false);
                        setPuzzleSolved(false);
                        onResetGame();
                        setMenuPage('home');
                      } else {
                        onPlay('restart');
                      }
                    }}
                    className="px-5 py-2 text-sm font-bold whitespace-nowrap"
                  >
                    xác nhận
                  </SketchButton>
                </div>
                </SketchScrollArea>
              </SketchFrame>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {confirmLevelSelect !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-[#fffef8]/85 flex items-center justify-center p-4 z-[60]"
            onClick={() => {
              soundFX.playModalToggle(false);
              setConfirmLevelSelect(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 14 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              className="max-w-[340px] w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <SketchFrame
                seed={631}
                fill="#fffef8"
                stroke="#261810"
                strokeWidth={2.6}
                shadowOffset={7}
                wobble={1.0}
                className="w-full p-4 sm:p-6 text-center"
              >
                <SketchScrollArea
                  maxHeight={Math.max(140, getStageSize().height - 88)}
                  seed={639}
                  className="p-1"
                >
                <div className="flex justify-center mb-3">
                  <SketchFrame
                    seed={635}
                    fill="#f6f4e8"
                    strokeWidth={2}
                    shadowOffset={2}
                    wobble={0.7}
                    className="w-11 h-11 flex items-center justify-center"
                  >
                    <RotateCcw className="w-6 h-6 text-[#261810]" />
                  </SketchFrame>
                </div>
                <h2 className="text-xl font-bold text-[#261810] mb-2">
                  chơi lại màn <span className="font-level-num">{confirmLevelSelect}</span>?
                </h2>
                <p className="text-sm text-[#4a3324] mb-5 leading-relaxed">
                  bạn có muốn chơi lại màn <span className="font-level-num">{confirmLevelSelect}</span> từ đầu màn không? các thành tựu trong màn này sẽ bị trừ, còn các màn đã mở vẫn được giữ nguyên.
                </p>

                <div className="flex items-center justify-center gap-3">
                  <SketchButton
                    variant="secondary"
                    seed={641}
                    shadowOffset={3}
                    onClick={() => {
                      soundFX.playModalToggle(false);
                      setConfirmLevelSelect(null);
                    }}
                    className="px-5 py-2 text-sm font-bold whitespace-nowrap"
                  >
                    hủy
                  </SketchButton>

                  <SketchButton
                    variant="secondary"
                    seed={642}
                    shadowOffset={3}
                    onClick={() => {
                      const chosen = confirmLevelSelect;
                      soundFX.playDrop(true);
                      setConfirmLevelSelect(null);
                      onPlay(
                        chosen === 4
                          ? 'level4'
                          : chosen === 3
                            ? 'level3'
                            : chosen === 2
                              ? 'level2'
                              : 'level1'
                      );
                    }}
                    className="px-5 py-2 text-sm font-bold whitespace-nowrap"
                  >
                    đồng ý
                  </SketchButton>
                </div>
                </SketchScrollArea>
              </SketchFrame>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AchievementsModal
        open={showAchievements}
        unlockedAch={unlockedAch}
        onClose={() => setShowAchievements(false)}
      />
    </div>
  );
};

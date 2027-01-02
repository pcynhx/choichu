import { DragState, LetterTile, MoveRipple, WorldConfig, WordGroup } from '../types/game';
import {
  getTileDepth,
  getTileTopHeight,
  getTileTotalHeight,
  isToneChar,
  TONE_STACK_OFFSET_Y,
} from '../engine/wordLogic';
import { getLineBoilFrame, isLineBoilEnabled } from './lineBoil';
import { isMotionBlurEnabled } from './motionBlur';
import { soundFX } from './sound';
import {
  isHardcoreMode,
  isMobilePerformanceMode,
  subscribeFontStyle,
  subscribeHardcoreMode,
  subscribeMobilePerformanceMode,
  subscribePaperTheme,
} from './theme';
import friedFishPhotoUrl from '../assets/images/fried_fish_photo_1797743712920.jpg';

/** Deterministic PRNG for steady hand-drawn wobble */
export function seededRand(seed: number): () => number {
  let s = seed | 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cached Path2D pool to avoid recomputing organic lines every frame */
const pathCache = new Map<string, Path2D>();
const MAX_PATH_CACHE = 6000;

function cacheSketchPath(key: string, path: Path2D) {
  if (pathCache.size >= MAX_PATH_CACHE) {
    // Evict only the oldest ~600 entries instead of wiping all static world/tile paths
    let removed = 0;
    for (const k of pathCache.keys()) {
      pathCache.delete(k);
      if (++removed >= 600) break;
    }
  }
  pathCache.set(key, path);
}

function getSketchLinePath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  wobble: number,
  doublePass: boolean
): Path2D {
  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const effSeed = seed + boil * 97;
  const effWobble = boilOn ? Math.max(2.0, wobble * 2.35) : wobble * 0.85;
  const key = `L:${effSeed}:${boilOn ? 1 : 0}:${Math.round(effWobble * 10)}:${doublePass ? 1 : 0}:${Math.round(x2 - x1)}:${Math.round(y2 - y1)}`;
  const cached = pathCache.get(key);
  if (cached) return cached;

  const p = new Path2D();
  const rand = seededRand(effSeed);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const passes = doublePass ? 2 : 1;
  for (let pass = 0; pass < passes; pass++) {
    const midX = dx / 2 + (rand() - 0.5) * effWobble * 1.65;
    const midY = dy / 2 + (rand() - 0.5) * effWobble * 1.65;
    const endJitter = boilOn
      ? effWobble * (pass === 0 ? 0.65 : 1.05)
      : pass === 0
        ? 0
        : effWobble * 0.35;
    const sx = (rand() - 0.5) * endJitter;
    const sy = (rand() - 0.5) * endJitter;
    const ex = dx + (rand() - 0.5) * endJitter;
    const ey = dy + (rand() - 0.5) * endJitter;
    p.moveTo(sx, sy);
    p.quadraticCurveTo(midX, midY, ex, ey);
  }
  cacheSketchPath(key, p);
  return p;
}

export function sketchLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  seed: number,
  wobble = 1.3,
  doublePass = true
) {
  if (Math.hypot(x2 - x1, y2 - y1) < 0.5) return;
  const path = getSketchLinePath(x1, y1, x2, y2, seed, wobble, doublePass);
  ctx.save();
  ctx.translate(x1, y1);
  ctx.stroke(path);
  ctx.restore();
}

function getSketchRectPath(
  w: number,
  h: number,
  seed: number,
  wobble: number,
  doublePass: boolean
): Path2D {
  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const effSeed = seed + boil * 97;
  const effWobble = boilOn ? Math.max(2.1, wobble * 2.35) : wobble * 0.85;
  const cornerJitter = boilOn ? effWobble * 0.95 : effWobble * 0.6;
  const key = `R:${effSeed}:${boilOn ? 1 : 0}:${Math.round(w)}:${Math.round(h)}:${Math.round(effWobble * 10)}:${doublePass ? 1 : 0}`;
  const cached = pathCache.get(key);
  if (cached) return cached;

  const p = new Path2D();
  const rand = seededRand(effSeed);
  const passes = doublePass ? 2 : 1;
  const addEdge = (ax: number, ay: number, bx: number, by: number) => {
    const mx = (ax + bx) / 2 + (rand() - 0.5) * effWobble * 1.75;
    const my = (ay + by) / 2 + (rand() - 0.5) * effWobble * 1.75;
    p.moveTo(ax + (rand() - 0.5) * cornerJitter, ay + (rand() - 0.5) * cornerJitter);
    p.quadraticCurveTo(mx, my, bx + (rand() - 0.5) * cornerJitter, by + (rand() - 0.5) * cornerJitter);
  };
  for (let pass = 0; pass < passes; pass++) {
    addEdge(0, 0, w, 0);
    addEdge(w, 0, w, h);
    addEdge(w, h, 0, h);
    addEdge(0, h, 0, 0);
  }
  cacheSketchPath(key, p);
  return p;
}

export function sketchRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  wobble = 1.2,
  doublePass = true
) {
  if (w < 1 || h < 1) return;
  const path = getSketchRectPath(w, h, seed, wobble, doublePass);
  ctx.save();
  ctx.translate(x, y);
  ctx.stroke(path);
  ctx.restore();
}

/** Pre-baked 3-frame seamless boiling diagonal hatch CanvasPatterns */
const hatchPatternCache = new Map<string, CanvasPattern | null>();

function getHatchPattern(
  ctx: CanvasRenderingContext2D,
  spacing: number,
  strokeStyle: string,
  boilFrame: number,
  boilOn: boolean
): CanvasPattern | null {
  const frameKey = boilOn ? boilFrame : 0;
  const key = `${spacing}:${strokeStyle}:${frameKey}`;
  if (hatchPatternCache.has(key)) return hatchPatternCache.get(key) ?? null;

  const tile = document.createElement('canvas');
  const count = 4;
  const size = spacing * count;
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  tctx.strokeStyle = strokeStyle;
  tctx.lineWidth = 1;
  tctx.lineCap = 'round';
  for (let i = -count; i < count * 2; i++) {
    const offset = i * spacing;
    const modIdx = ((i % count) + count) % count;
    const bulge = boilOn
      ? (seededRand(701 + frameKey * 97 + modIdx * 31)() - 0.5) * 2.6
      : 0;
    const mx = offset + size * 0.5 + bulge;
    const my = size * 0.5 + bulge;
    tctx.beginPath();
    tctx.moveTo(offset, size);
    tctx.quadraticCurveTo(mx, my, offset + size, 0);
    tctx.stroke();
  }
  const pattern = ctx.createPattern(tile, 'repeat');
  hatchPatternCache.set(key, pattern);
  return pattern;
}

export function drawHatchRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  spacing: number,
  _seed: number,
  strokeStyle = 'rgba(38, 24, 16, 0.34)',
  _lineWidth = 1
) {
  if (w <= 0 || h <= 0) return;
  const boilOn = isLineBoilEnabled();
  const boilFrame = getLineBoilFrame();
  const pattern = getHatchPattern(ctx, spacing, strokeStyle, boilFrame, boilOn);
  if (pattern) {
    ctx.save();
    ctx.fillStyle = pattern;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
}

function traceSketchRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  seed: number,
  wobble = 1.05
) {
  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  if (!boilOn || w < 4 || h < 4) {
    ctx.beginPath();
    if (typeof (ctx as { roundRect?: unknown }).roundRect === 'function') {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    return;
  }

  const rand = seededRand(seed + boil * 97);
  const wAmt = Math.max(1.2, wobble * 1.45);
  const jitter = () => (rand() - 0.5) * wAmt;

  ctx.beginPath();
  ctx.moveTo(x + r + jitter(), y + jitter());
  ctx.quadraticCurveTo(x + w * 0.5 + jitter(), y + jitter(), x + w - r + jitter(), y + jitter());
  ctx.quadraticCurveTo(x + w + jitter(), y + jitter(), x + w + jitter(), y + r + jitter());
  ctx.quadraticCurveTo(x + w + jitter(), y + h * 0.5 + jitter(), x + w + jitter(), y + h - r + jitter());
  ctx.quadraticCurveTo(x + w + jitter(), y + h + jitter(), x + w - r + jitter(), y + h + jitter());
  ctx.quadraticCurveTo(x + w * 0.5 + jitter(), y + h + jitter(), x + r + jitter(), y + h + jitter());
  ctx.quadraticCurveTo(x + jitter(), y + h + jitter(), x + jitter(), y + h - r + jitter());
  ctx.quadraticCurveTo(x + jitter(), y + h * 0.5 + jitter(), x + jitter(), y + r + jitter());
  ctx.quadraticCurveTo(x + jitter(), y + jitter(), x + r + jitter(), y + jitter());
  ctx.closePath();
}

function traceSketchBubbleWithTail(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  radius: number,
  seed: number,
  wobble: number,
  tailTipX: number,
  tailSide: 'bottom' | 'top' = 'bottom'
) {
  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const r = Math.max(0, Math.min(radius, bw / 2, bh / 2));
  const tailX = Math.max(bx + r + 8, Math.min(bx + bw - r - 8, tailTipX));
  const tipY = tailSide === 'bottom' ? by + bh + 11 : by - 11;

  if (!boilOn || bw < 4 || bh < 4) {
    ctx.beginPath();
    ctx.moveTo(bx + r, by);
    if (tailSide === 'top') {
      ctx.lineTo(tailX - 7, by);
      ctx.lineTo(tailTipX, tipY);
      ctx.lineTo(tailX + 7, by);
    }
    ctx.lineTo(bx + bw - r, by);
    ctx.arcTo(bx + bw, by, bx + bw, by + r, r);
    ctx.lineTo(bx + bw, by + bh - r);
    ctx.arcTo(bx + bw, by + bh, bx + bw - r, by + bh, r);
    if (tailSide === 'bottom') {
      ctx.lineTo(tailX + 7, by + bh);
      ctx.lineTo(tailTipX, tipY);
      ctx.lineTo(tailX - 7, by + bh);
    }
    ctx.lineTo(bx + r, by + bh);
    ctx.arcTo(bx, by + bh, bx, by + bh - r, r);
    ctx.lineTo(bx, by + r);
    ctx.arcTo(bx, by, bx + r, by, r);
    ctx.closePath();
    return;
  }

  const rand = seededRand(seed + boil * 97);
  const wAmt = Math.max(1.2, wobble * 1.45);
  const j = () => (rand() - 0.5) * wAmt;

  const tlX = bx + r + j();
  const tlY = by + j();
  const trX = bx + bw - r + j();
  const trY = by + j();
  const rTopX = bx + bw + j();
  const rTopY = by + r + j();
  const rBotX = bx + bw + j();
  const rBotY = by + bh - r + j();
  const brX = bx + bw - r + j();
  const brY = by + bh + j();
  const blX = bx + r + j();
  const blY = by + bh + j();
  const lBotX = bx + j();
  const lBotY = by + bh - r + j();
  const lTopX = bx + j();
  const lTopY = by + r + j();

  ctx.beginPath();
  ctx.moveTo(tlX, tlY);
  if (tailSide === 'top') {
    const tL = tailX - 7 + j() * 0.4;
    const tR = tailX + 7 + j() * 0.4;
    const tyL = by + j() * 0.4;
    const tyR = by + j() * 0.4;
    ctx.quadraticCurveTo((tlX + tL) * 0.5 + j() * 0.55, by + j() * 0.85, tL, tyL);
    ctx.lineTo(tailTipX + j() * 0.35, tipY + j() * 0.35);
    ctx.lineTo(tR, tyR);
    ctx.quadraticCurveTo((tR + trX) * 0.5 + j() * 0.55, by + j() * 0.85, trX, trY);
  } else {
    ctx.quadraticCurveTo(bx + bw * 0.5 + j(), by + j(), trX, trY);
  }

  ctx.quadraticCurveTo(bx + bw + j(), by + j(), rTopX, rTopY);
  ctx.quadraticCurveTo(bx + bw + j(), by + bh * 0.5 + j(), rBotX, rBotY);
  ctx.quadraticCurveTo(bx + bw + j(), by + bh + j(), brX, brY);

  if (tailSide === 'bottom') {
    const tR = tailX + 7 + j() * 0.4;
    const tL = tailX - 7 + j() * 0.4;
    const tyR = by + bh + j() * 0.4;
    const tyL = by + bh + j() * 0.4;
    ctx.quadraticCurveTo((brX + tR) * 0.5 + j() * 0.55, by + bh + j() * 0.85, tR, tyR);
    ctx.lineTo(tailTipX + j() * 0.35, tipY + j() * 0.35);
    ctx.lineTo(tL, tyL);
    ctx.quadraticCurveTo((tL + blX) * 0.5 + j() * 0.55, by + bh + j() * 0.85, blX, blY);
  } else {
    ctx.quadraticCurveTo(bx + bw * 0.5 + j(), by + bh + j(), blX, blY);
  }

  ctx.quadraticCurveTo(bx + j(), by + bh + j(), lBotX, lBotY);
  ctx.quadraticCurveTo(bx + j(), by + bh * 0.5 + j(), lTopX, lTopY);
  ctx.quadraticCurveTo(bx + j(), by + j(), tlX, tlY);
  ctx.closePath();
}

/** 3-frame offscreen cache for boiling static paper floors and outer walls */
const cachedContinuousWorldFrames: Array<{
  canvas: HTMLCanvasElement;
  dpr: number;
  width: number;
  height: number;
  boilOn: boolean;
} | null> = [null, null, null];

const clearWorldCaches = () => {
  hatchPatternCache.clear();
  cachedContinuousWorldFrames[0] = null;
  cachedContinuousWorldFrames[1] = null;
  cachedContinuousWorldFrames[2] = null;
  blurredCensorCache.clear();
};

subscribePaperTheme(clearWorldCaches);
subscribeFontStyle(clearWorldCaches);
subscribeHardcoreMode(clearWorldCaches);
subscribeMobilePerformanceMode(clearWorldCaches);

// Re-bake cached floor numerals once web fonts finish loading so fallback fonts never stick
if (typeof document !== 'undefined' && document.fonts) {
  void document.fonts.ready.then(() => {
    clearWorldCaches();
  });
  document.fonts.addEventListener?.('loadingdone', () => {
    clearWorldCaches();
  });
}

export function drawStaticContinuousWorld(
  ctx: CanvasRenderingContext2D,
  cfg: WorldConfig,
  dpr: number,
  viewRect?: { left: number; top: number; width: number; height: number }
) {
  const mobilePerf = isMobilePerformanceMode();
  const boilOn = isLineBoilEnabled() && !mobilePerf;
  const hardcore = isHardcoreMode();
  const boilFrame = mobilePerf ? 0 : getLineBoilFrame();
  const cacheDpr = hardcore ? dpr : mobilePerf ? 1 : Math.min(dpr, 1.5);
  let cachedContinuousWorld = cachedContinuousWorldFrames[boilFrame];
  if (
    !cachedContinuousWorld ||
    cachedContinuousWorld.dpr !== cacheDpr ||
    cachedContinuousWorld.width !== cfg.worldWidth ||
    cachedContinuousWorld.height !== cfg.worldHeight ||
    cachedContinuousWorld.boilOn !== boilOn
  ) {
    const off = document.createElement('canvas');
    off.width = Math.round(cfg.worldWidth * cacheDpr);
    off.height = Math.round(cfg.worldHeight * cacheDpr);
    const octx = off.getContext('2d');
    if (octx) {
      octx.setTransform(cacheDpr, 0, 0, cacheDpr, 0, 0);
      octx.imageSmoothingEnabled = !hardcore;

      octx.fillStyle = '#fffef8';
      octx.fillRect(0, 0, cfg.worldWidth, cfg.worldHeight);

      const {
        roomLeft,
        roomRight,
        room1Top,
        room1Bottom,
        room2Top,
        room2Bottom,
        room3Top,
        room3Bottom,
        room4Top,
        room4Bottom,
        room5Top,
        room5Bottom,
        passageLeft,
        passageRight,
      } = cfg;
      const wallThick = 14;
      const wallFaceH = 26;

      // 1. Synchronized continuous 64x64 paper floor grid across Rooms 1 -> 2 -> 3 -> 4 -> 5
      octx.save();
      octx.strokeStyle = boilOn ? 'rgba(38, 24, 16, 0.088)' : 'rgba(38, 24, 16, 0.068)';
      octx.lineWidth = 1.05;
      const cell = 64;
      let s = 100;

      for (let gx = roomLeft + cell; gx < roomRight; gx += cell) {
        if (gx > passageLeft && gx < passageRight) {
          sketchLine(octx, gx, room1Top, gx, room5Bottom, s++, 1.05, false);
        } else {
          sketchLine(octx, gx, room1Top, gx, room1Bottom, s++, 1.05, false);
          sketchLine(octx, gx, room2Top, gx, room2Bottom, s++, 1.05, false);
          sketchLine(octx, gx, room3Top, gx, room3Bottom, s++, 1.05, false);
          sketchLine(octx, gx, room4Top, gx, room4Bottom, s++, 1.05, false);
          sketchLine(octx, gx, room5Top, gx, room5Bottom, s++, 1.05, false);
        }
      }

      for (let gy = room1Top + cell; gy < room5Bottom; gy += cell) {
        if (gy < room1Bottom) {
          sketchLine(octx, roomLeft, gy, roomRight, gy, s++, 1.05, false);
        } else if (gy <= room2Top) {
          sketchLine(octx, passageLeft, gy, passageRight, gy, s++, 1.05, false);
        } else if (gy < room2Bottom) {
          sketchLine(octx, roomLeft, gy, roomRight, gy, s++, 1.05, false);
        } else if (gy <= room3Top) {
          sketchLine(octx, passageLeft, gy, passageRight, gy, s++, 1.05, false);
        } else if (gy < room3Bottom) {
          sketchLine(octx, roomLeft, gy, roomRight, gy, s++, 1.05, false);
        } else if (gy <= room4Top) {
          sketchLine(octx, passageLeft, gy, passageRight, gy, s++, 1.05, false);
        } else if (gy < room4Bottom) {
          sketchLine(octx, roomLeft, gy, roomRight, gy, s++, 1.05, false);
        } else if (gy <= room5Top) {
          sketchLine(octx, passageLeft, gy, passageRight, gy, s++, 1.05, false);
        } else {
          sketchLine(octx, roomLeft, gy, roomRight, gy, s++, 1.05, false);
        }
      }

      // Faint hand-drawn level numerals on floors (subtly jitter per boil frame)
      const rCx = (roomLeft + roomRight) / 2;
      const r1Cy = (room1Top + room1Bottom) / 2 + 6;
      const r2Cy = (room2Top + room2Bottom) / 2 + 6;
      const r3Cy = (room3Top + room3Bottom) / 2 + 6;
      const r4Cy = (room4Top + room4Bottom) / 2 + 6;
      const r5Cy = (room5Top + room5Bottom) / 2 + 6;
      octx.fillStyle = 'rgba(38, 24, 16, 0.08)';
      octx.font = '700 160px "Mynerve", cursive';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      const drawFloorLabel = (text: string, lx: number, ly: number, seed: number) => {
        if (!boilOn) {
          octx.fillText(text, lx, ly);
          return;
        }
        const nRand = seededRand(seed + boilFrame * 83);
        octx.save();
        octx.translate(lx + (nRand() - 0.5) * 2.4, ly + (nRand() - 0.5) * 2.4);
        octx.rotate((nRand() - 0.5) * 0.026);
        octx.fillText(text, 0, 0);
        octx.restore();
      };
      drawFloorLabel('1', rCx, r1Cy, 811);
      drawFloorLabel('2', rCx, r2Cy, 812);
      drawFloorLabel('3', rCx, r3Cy, 813);
      drawFloorLabel('4', rCx, r4Cy, 814);
      drawFloorLabel('5', rCx, r5Cy, 815);

      // Uniform paper grain stipples (shift subtly between boil frames)
      octx.fillStyle = 'rgba(38, 24, 16, 0.095)';
      const rand = seededRand(9001 + (boilOn ? boilFrame * 43 : 0));
      const addStipples = (x0: number, x1: number, y0: number, y1: number, count: number) => {
        for (let i = 0; i < count; i++) {
          const px = x0 + 14 + rand() * Math.max(8, x1 - x0 - 28);
          const py = y0 + 14 + rand() * Math.max(8, y1 - y0 - 28);
          octx.beginPath();
          octx.arc(px, py, 0.7 + rand() * 0.9, 0, Math.PI * 2);
          octx.fill();
        }
      };
      addStipples(roomLeft, roomRight, room1Top, room1Bottom, 65);
      addStipples(passageLeft, passageRight, room1Bottom, room2Top, 16);
      addStipples(roomLeft, roomRight, room2Top, room2Bottom, 65);
      addStipples(passageLeft, passageRight, room2Bottom, room3Top, 16);
      addStipples(roomLeft, roomRight, room3Top, room3Bottom, 65);
      addStipples(passageLeft, passageRight, room3Bottom, room4Top, 16);
      addStipples(roomLeft, roomRight, room4Top, room4Bottom, 65);
      addStipples(passageLeft, passageRight, room4Bottom, room5Top, 16);
      addStipples(roomLeft, roomRight, room5Top, room5Bottom, 65);
      octx.restore();

      // 2. Static Wall Fills & Hatches (Rooms 1 -> 5 + Hallways 1 -> 4)
      const r1OuterTop = room1Top - wallFaceH - wallThick;
      const r1OuterBot = room1Bottom + wallThick;
      const r2OuterTop = room2Top - wallFaceH - wallThick;
      const r2OuterBot = room2Bottom + wallThick;
      const r3OuterTop = room3Top - wallFaceH - wallThick;
      const r3OuterBot = room3Bottom + wallThick;
      const r4OuterTop = room4Top - wallFaceH - wallThick;
      const r4OuterBot = room4Bottom + wallThick;
      const r5OuterTop = room5Top - wallFaceH - wallThick;
      const r5OuterBot = room5Bottom + wallThick;

      const fillHatchedWall = (x: number, y: number, w: number, h: number, seed: number, alpha = 0.22) => {
        if (w <= 0 || h <= 0) return;
        octx.fillStyle = '#fffef8';
        octx.fillRect(x, y, w, h);
        drawHatchRect(octx, x, y, w, h, 7, seed, `rgba(38, 24, 16,${alpha})`);
      };

      // Room 1 walls
      fillHatchedWall(roomLeft - wallThick, r1OuterTop, wallThick, r1OuterBot - r1OuterTop, 201);
      fillHatchedWall(roomRight, r1OuterTop, wallThick, r1OuterBot - r1OuterTop, 202);
      fillHatchedWall(roomLeft, r1OuterTop, roomRight - roomLeft, wallThick, 203);
      fillHatchedWall(roomLeft, room1Top - wallFaceH, roomRight - roomLeft, wallFaceH, 204, 0.42);
      fillHatchedWall(roomLeft, room1Bottom, passageLeft - roomLeft, wallThick, 205);
      fillHatchedWall(passageRight, room1Bottom, roomRight - passageRight, wallThick, 206);

      // Hallway 1 side walls
      fillHatchedWall(passageLeft - wallThick, r1OuterBot, wallThick, r2OuterTop - r1OuterBot, 207);
      fillHatchedWall(passageRight, r1OuterBot, wallThick, r2OuterTop - r1OuterBot, 208);

      // Room 2 walls (open top AND bottom passage)
      fillHatchedWall(roomLeft - wallThick, r2OuterTop, wallThick, r2OuterBot - r2OuterTop, 209);
      fillHatchedWall(roomRight, r2OuterTop, wallThick, r2OuterBot - r2OuterTop, 210);
      fillHatchedWall(roomLeft, r2OuterTop, passageLeft - roomLeft, wallThick, 211);
      fillHatchedWall(passageRight, r2OuterTop, roomRight - passageRight, wallThick, 212);
      fillHatchedWall(roomLeft, room2Top - wallFaceH, passageLeft - roomLeft, wallFaceH, 213, 0.42);
      fillHatchedWall(passageRight, room2Top - wallFaceH, roomRight - passageRight, wallFaceH, 214, 0.42);
      fillHatchedWall(roomLeft, room2Bottom, passageLeft - roomLeft, wallThick, 215);
      fillHatchedWall(passageRight, room2Bottom, roomRight - passageRight, wallThick, 216);

      // Hallway 2 side walls
      fillHatchedWall(passageLeft - wallThick, r2OuterBot, wallThick, r3OuterTop - r2OuterBot, 217);
      fillHatchedWall(passageRight, r2OuterBot, wallThick, r3OuterTop - r2OuterBot, 218);

      // Room 3 walls (open top AND bottom passage)
      fillHatchedWall(roomLeft - wallThick, r3OuterTop, wallThick, r3OuterBot - r3OuterTop, 219);
      fillHatchedWall(roomRight, r3OuterTop, wallThick, r3OuterBot - r3OuterTop, 220);
      fillHatchedWall(roomLeft, r3OuterTop, passageLeft - roomLeft, wallThick, 221);
      fillHatchedWall(passageRight, r3OuterTop, roomRight - passageRight, wallThick, 222);
      fillHatchedWall(roomLeft, room3Top - wallFaceH, passageLeft - roomLeft, wallFaceH, 223, 0.42);
      fillHatchedWall(passageRight, room3Top - wallFaceH, roomRight - passageRight, wallFaceH, 224, 0.42);
      fillHatchedWall(roomLeft, room3Bottom, passageLeft - roomLeft, wallThick, 225);
      fillHatchedWall(passageRight, room3Bottom, roomRight - passageRight, wallThick, 226);

      // Hallway 3 side walls
      fillHatchedWall(passageLeft - wallThick, r3OuterBot, wallThick, r4OuterTop - r3OuterBot, 227);
      fillHatchedWall(passageRight, r3OuterBot, wallThick, r4OuterTop - r3OuterBot, 228);

      // Room 4 walls (open top AND bottom passage toward Level 5)
      fillHatchedWall(roomLeft - wallThick, r4OuterTop, wallThick, r4OuterBot - r4OuterTop, 229);
      fillHatchedWall(roomRight, r4OuterTop, wallThick, r4OuterBot - r4OuterTop, 230);
      fillHatchedWall(roomLeft, r4OuterTop, passageLeft - roomLeft, wallThick, 231);
      fillHatchedWall(passageRight, r4OuterTop, roomRight - passageRight, wallThick, 232);
      fillHatchedWall(roomLeft, room4Top - wallFaceH, passageLeft - roomLeft, wallFaceH, 233, 0.42);
      fillHatchedWall(passageRight, room4Top - wallFaceH, roomRight - passageRight, wallFaceH, 234, 0.42);
      fillHatchedWall(roomLeft, room4Bottom, passageLeft - roomLeft, wallThick, 235);
      fillHatchedWall(passageRight, room4Bottom, roomRight - passageRight, wallThick, 236);

      // Hallway 4 side walls
      fillHatchedWall(passageLeft - wallThick, r4OuterBot, wallThick, r5OuterTop - r4OuterBot, 237);
      fillHatchedWall(passageRight, r4OuterBot, wallThick, r5OuterTop - r4OuterBot, 238);

      // Room 5 walls (empty room — open top passage from Level 4, solid bottom wall)
      fillHatchedWall(roomLeft - wallThick, r5OuterTop, wallThick, r5OuterBot - r5OuterTop, 239);
      fillHatchedWall(roomRight, r5OuterTop, wallThick, r5OuterBot - r5OuterTop, 240);
      fillHatchedWall(roomLeft, r5OuterTop, passageLeft - roomLeft, wallThick, 241);
      fillHatchedWall(passageRight, r5OuterTop, roomRight - passageRight, wallThick, 242);
      fillHatchedWall(roomLeft, room5Top - wallFaceH, passageLeft - roomLeft, wallFaceH, 243, 0.42);
      fillHatchedWall(passageRight, room5Top - wallFaceH, roomRight - passageRight, wallFaceH, 244, 0.42);
      fillHatchedWall(roomLeft, room5Bottom, roomRight - roomLeft, wallThick, 245);

      // 3. Static Ink Outlines
      octx.strokeStyle = '#261810';
      octx.lineWidth = 2.2;

      // Room 1 outline
      sketchLine(octx, roomLeft - wallThick, r1OuterTop, roomRight + wallThick, r1OuterTop, 301, 0.9);
      sketchLine(octx, roomLeft - wallThick, r1OuterTop, roomLeft - wallThick, r1OuterBot, 302, 0.9);
      sketchLine(octx, roomRight + wallThick, r1OuterTop, roomRight + wallThick, r1OuterBot, 303, 0.9);
      sketchLine(octx, roomLeft, room1Top - wallFaceH, roomRight, room1Top - wallFaceH, 304, 0.9);
      sketchLine(octx, roomLeft, room1Top, roomRight, room1Top, 305, 0.9);
      sketchLine(octx, roomLeft, room1Top - wallFaceH, roomLeft, room1Bottom, 306, 0.9);
      sketchLine(octx, roomRight, room1Top - wallFaceH, roomRight, room1Bottom, 307, 0.9);
      sketchLine(octx, roomLeft, room1Bottom, passageLeft, room1Bottom, 308, 0.9);
      sketchLine(octx, passageRight, room1Bottom, roomRight, room1Bottom, 309, 0.9);
      sketchLine(octx, roomLeft - wallThick, r1OuterBot, passageLeft - wallThick, r1OuterBot, 310, 0.9);
      sketchLine(octx, passageRight + wallThick, r1OuterBot, roomRight + wallThick, r1OuterBot, 311, 0.9);

      // Hallway 1 outline
      sketchLine(octx, passageLeft - wallThick, r1OuterBot, passageLeft - wallThick, r2OuterTop, 312, 0.9);
      sketchLine(octx, passageRight + wallThick, r1OuterBot, passageRight + wallThick, r2OuterTop, 313, 0.9);
      sketchLine(octx, passageLeft, room1Bottom, passageLeft, room2Top, 314, 0.9);
      sketchLine(octx, passageRight, room1Bottom, passageRight, room2Top, 315, 0.9);

      // Room 2 outline (top & bottom passage)
      sketchLine(octx, roomLeft - wallThick, r2OuterTop, passageLeft - wallThick, r2OuterTop, 316, 0.9);
      sketchLine(octx, passageRight + wallThick, r2OuterTop, roomRight + wallThick, r2OuterTop, 317, 0.9);
      sketchLine(octx, roomLeft - wallThick, r2OuterTop, roomLeft - wallThick, r2OuterBot, 318, 0.9);
      sketchLine(octx, roomRight + wallThick, r2OuterTop, roomRight + wallThick, r2OuterBot, 319, 0.9);
      sketchLine(octx, roomLeft, room2Top - wallFaceH, passageLeft, room2Top - wallFaceH, 320, 0.9);
      sketchLine(octx, passageRight, room2Top - wallFaceH, roomRight, room2Top - wallFaceH, 321, 0.9);
      sketchLine(octx, roomLeft, room2Top, passageLeft, room2Top, 322, 0.9);
      sketchLine(octx, passageRight, room2Top, roomRight, room2Top, 323, 0.9);
      sketchLine(octx, roomLeft, room2Top - wallFaceH, roomLeft, room2Bottom, 324, 0.9);
      sketchLine(octx, roomRight, room2Top - wallFaceH, roomRight, room2Bottom, 325, 0.9);
      sketchLine(octx, roomLeft, room2Bottom, passageLeft, room2Bottom, 326, 0.9);
      sketchLine(octx, passageRight, room2Bottom, roomRight, room2Bottom, 327, 0.9);
      sketchLine(octx, roomLeft - wallThick, r2OuterBot, passageLeft - wallThick, r2OuterBot, 328, 0.9);
      sketchLine(octx, passageRight + wallThick, r2OuterBot, roomRight + wallThick, r2OuterBot, 329, 0.9);

      // Hallway 2 outline
      sketchLine(octx, passageLeft - wallThick, r2OuterBot, passageLeft - wallThick, r3OuterTop, 330, 0.9);
      sketchLine(octx, passageRight + wallThick, r2OuterBot, passageRight + wallThick, r3OuterTop, 331, 0.9);
      sketchLine(octx, passageLeft, room2Bottom, passageLeft, room3Top, 332, 0.9);
      sketchLine(octx, passageRight, room2Bottom, passageRight, room3Top, 333, 0.9);

      // Room 3 outline (top & bottom passage)
      sketchLine(octx, roomLeft - wallThick, r3OuterTop, passageLeft - wallThick, r3OuterTop, 334, 0.9);
      sketchLine(octx, passageRight + wallThick, r3OuterTop, roomRight + wallThick, r3OuterTop, 335, 0.9);
      sketchLine(octx, roomLeft - wallThick, r3OuterTop, roomLeft - wallThick, r3OuterBot, 336, 0.9);
      sketchLine(octx, roomRight + wallThick, r3OuterTop, roomRight + wallThick, r3OuterBot, 337, 0.9);
      sketchLine(octx, roomLeft, room3Top - wallFaceH, passageLeft, room3Top - wallFaceH, 338, 0.9);
      sketchLine(octx, passageRight, room3Top - wallFaceH, roomRight, room3Top - wallFaceH, 339, 0.9);
      sketchLine(octx, roomLeft, room3Top, passageLeft, room3Top, 340, 0.9);
      sketchLine(octx, passageRight, room3Top, roomRight, room3Top, 341, 0.9);
      sketchLine(octx, roomLeft, room3Top - wallFaceH, roomLeft, room3Bottom, 342, 0.9);
      sketchLine(octx, roomRight, room3Top - wallFaceH, roomRight, room3Bottom, 343, 0.9);
      sketchLine(octx, roomLeft, room3Bottom, passageLeft, room3Bottom, 344, 0.9);
      sketchLine(octx, passageRight, room3Bottom, roomRight, room3Bottom, 345, 0.9);
      sketchLine(octx, roomLeft - wallThick, r3OuterBot, passageLeft - wallThick, r3OuterBot, 346, 0.9);
      sketchLine(octx, passageRight + wallThick, r3OuterBot, roomRight + wallThick, r3OuterBot, 347, 0.9);

      // Hallway 3 outline
      sketchLine(octx, passageLeft - wallThick, r3OuterBot, passageLeft - wallThick, r4OuterTop, 348, 0.9);
      sketchLine(octx, passageRight + wallThick, r3OuterBot, passageRight + wallThick, r4OuterTop, 349, 0.9);
      sketchLine(octx, passageLeft, room3Bottom, passageLeft, room4Top, 350, 0.9);
      sketchLine(octx, passageRight, room3Bottom, passageRight, room4Top, 351, 0.9);

      // Room 4 outline
      sketchLine(octx, roomLeft - wallThick, r4OuterTop, passageLeft - wallThick, r4OuterTop, 352, 0.9);
      sketchLine(octx, passageRight + wallThick, r4OuterTop, roomRight + wallThick, r4OuterTop, 353, 0.9);
      sketchLine(octx, roomLeft - wallThick, r4OuterTop, roomLeft - wallThick, r4OuterBot, 354, 0.9);
      sketchLine(octx, roomRight + wallThick, r4OuterTop, roomRight + wallThick, r4OuterBot, 355, 0.9);
      sketchLine(octx, roomLeft, room4Top - wallFaceH, passageLeft, room4Top - wallFaceH, 356, 0.9);
      sketchLine(octx, passageRight, room4Top - wallFaceH, roomRight, room4Top - wallFaceH, 357, 0.9);
      sketchLine(octx, roomLeft, room4Top, passageLeft, room4Top, 358, 0.9);
      sketchLine(octx, passageRight, room4Top, roomRight, room4Top, 359, 0.9);
      sketchLine(octx, roomLeft, room4Top - wallFaceH, roomLeft, room4Bottom, 360, 0.9);
      sketchLine(octx, roomRight, room4Top - wallFaceH, roomRight, room4Bottom, 361, 0.9);
      sketchLine(octx, roomLeft, room4Bottom, passageLeft, room4Bottom, 362, 0.9);
      sketchLine(octx, passageRight, room4Bottom, roomRight, room4Bottom, 363, 0.9);
      sketchLine(octx, roomLeft - wallThick, r4OuterBot, passageLeft - wallThick, r4OuterBot, 364, 0.9);
      sketchLine(octx, passageRight + wallThick, r4OuterBot, roomRight + wallThick, r4OuterBot, 365, 0.9);

      // Hallway 4 outline
      sketchLine(octx, passageLeft - wallThick, r4OuterBot, passageLeft - wallThick, r5OuterTop, 366, 0.9);
      sketchLine(octx, passageRight + wallThick, r4OuterBot, passageRight + wallThick, r5OuterTop, 367, 0.9);
      sketchLine(octx, passageLeft, room4Bottom, passageLeft, room5Top, 368, 0.9);
      sketchLine(octx, passageRight, room4Bottom, passageRight, room5Top, 369, 0.9);

      // Room 5 outline (open top passage, closed bottom wall)
      sketchLine(octx, roomLeft - wallThick, r5OuterTop, passageLeft - wallThick, r5OuterTop, 370, 0.9);
      sketchLine(octx, passageRight + wallThick, r5OuterTop, roomRight + wallThick, r5OuterTop, 371, 0.9);
      sketchLine(octx, roomLeft - wallThick, r5OuterTop, roomLeft - wallThick, r5OuterBot, 372, 0.9);
      sketchLine(octx, roomRight + wallThick, r5OuterTop, roomRight + wallThick, r5OuterBot, 373, 0.9);
      sketchLine(octx, roomLeft, room5Top - wallFaceH, passageLeft, room5Top - wallFaceH, 374, 0.9);
      sketchLine(octx, passageRight, room5Top - wallFaceH, roomRight, room5Top - wallFaceH, 375, 0.9);
      sketchLine(octx, roomLeft, room5Top, passageLeft, room5Top, 376, 0.9);
      sketchLine(octx, passageRight, room5Top, roomRight, room5Top, 377, 0.9);
      sketchLine(octx, roomLeft, room5Top - wallFaceH, roomLeft, room5Bottom, 378, 0.9);
      sketchLine(octx, roomRight, room5Top - wallFaceH, roomRight, room5Bottom, 379, 0.9);
      sketchLine(octx, roomLeft, room5Bottom, roomRight, room5Bottom, 380, 0.9);
      sketchLine(octx, roomLeft - wallThick, r5OuterBot, roomRight + wallThick, r5OuterBot, 381, 0.9);
    }

    cachedContinuousWorld = {
      canvas: off,
      dpr: cacheDpr,
      width: cfg.worldWidth,
      height: cfg.worldHeight,
      boilOn,
    };
    cachedContinuousWorldFrames[boilFrame] = cachedContinuousWorld;
  }

  if (viewRect) {
    const sx = Math.max(0, Math.floor(viewRect.left));
    const sy = Math.max(0, Math.floor(viewRect.top));
    const ex = Math.min(cfg.worldWidth, Math.ceil(viewRect.left + viewRect.width));
    const ey = Math.min(cfg.worldHeight, Math.ceil(viewRect.top + viewRect.height));
    const sw = ex - sx;
    const sh = ey - sy;
    if (sw > 0 && sh > 0) {
      const cDpr = cachedContinuousWorld.dpr;
      ctx.drawImage(
        cachedContinuousWorld.canvas,
        sx * cDpr,
        sy * cDpr,
        sw * cDpr,
        sh * cDpr,
        sx,
        sy,
        sw,
        sh
      );
      return;
    }
  }
  ctx.drawImage(cachedContinuousWorld.canvas, 0, 0, cfg.worldWidth, cfg.worldHeight);
}

function drawPassageDoorAtY(
  ctx: CanvasRenderingContext2D,
  doorY: number,
  passageLeft: number,
  passageRight: number,
  secretAnim: number,
  seedOffset: number,
  isLocked = false
) {
  const wallThick = 14;
  const closedFrac = Math.max(0, Math.min(1, 1 - secretAnim));
  if (closedFrac <= 0.01) return;

  ctx.save();
  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.2;

  if (closedFrac >= 0.985) {
    const w = passageRight - passageLeft;
    ctx.fillStyle = '#fffef8';
    ctx.fillRect(passageLeft, doorY, w, wallThick);
    drawHatchRect(ctx, passageLeft, doorY, w, wallThick, 7, 515 + seedOffset, 'rgba(38, 24, 16,0.22)');
    sketchLine(ctx, passageLeft, doorY, passageRight, doorY, 531 + seedOffset, 0.8);
    sketchLine(ctx, passageLeft, doorY + wallThick, passageRight, doorY + wallThick, 532 + seedOffset, 0.8);

    if (isLocked) {
      const mx = (passageLeft + passageRight) / 2;
      const my = doorY + wallThick / 2;
      const lBoil = isLineBoilEnabled() ? getLineBoilFrame() : 0;
      const lShift = lBoil === 1 ? 0.5 : lBoil === 2 ? -0.5 : 0;
      ctx.save();
      ctx.translate(lShift, -lShift * 0.5);
      ctx.fillStyle = '#fffef8';
      ctx.strokeStyle = '#261810';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(mx, my - 3.5, 4.2, Math.PI, 0, false);
      ctx.stroke();

      traceSketchRoundRect(ctx, mx - 6.5, my - 3, 13, 10, 2, 540 + seedOffset, 0.7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#261810';
      ctx.beginPath();
      ctx.arc(mx, my + 2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  const halfSpan = (passageRight - passageLeft) / 2;
  const doorW = halfSpan * closedFrac;

  const drawDoorWing = (x: number, w: number, seedBase: number) => {
    if (w < 1.5) return;
    ctx.fillStyle = '#fffef8';
    ctx.fillRect(x, doorY, w, wallThick);
    drawHatchRect(ctx, x, doorY, w, wallThick, 7, seedBase + 10, 'rgba(38, 24, 16,0.22)');

    sketchLine(ctx, x, doorY, x + w, doorY, seedBase + 31, 0.8);
    sketchLine(ctx, x, doorY + wallThick, x + w, doorY + wallThick, seedBase + 32, 0.8);
    const innerEdge = x === passageLeft ? x + w : x;
    sketchLine(ctx, innerEdge, doorY, innerEdge, doorY + wallThick, seedBase + 33, 0.7);
  };

  drawDoorWing(passageLeft, doorW, 510 + seedOffset);
  drawDoorWing(passageRight - doorW, doorW, 520 + seedOffset);
  ctx.restore();
}

function drawPassageWall25DAtY(
  ctx: CanvasRenderingContext2D,
  roomTop: number,
  passageLeft: number,
  passageRight: number,
  openAnim: number,
  seedOffset: number
) {
  const wallThick = 14;
  const wallFaceH = 26;
  const topY = roomTop - wallFaceH - wallThick;
  const faceY = roomTop - wallFaceH;
  const closedFrac = Math.max(0, Math.min(1, 1 - openAnim));
  if (closedFrac <= 0.01) return;

  ctx.save();

  const drawWallSegment = (x: number, w: number, isFull: boolean, seedBase: number, innerEdgeX?: number) => {
    if (w < 1.5) return;

    // Grounded floor cast shadow right under the extruded 2.5D front face
    ctx.fillStyle = 'rgba(38, 24, 16, 0.11)';
    ctx.fillRect(x, roomTop, w, 7);

    // Top horizontal cap (matches Room 2 static top wall cap: alpha 0.22)
    ctx.fillStyle = '#fffef8';
    ctx.fillRect(x, topY, w, wallThick);
    drawHatchRect(ctx, x, topY, w, wallThick, 7, seedBase + 11, 'rgba(38, 24, 16, 0.22)');

    // Front vertical 2.5D face (matches Room 2 static front wall face: alpha 0.42)
    ctx.fillStyle = '#fffef8';
    ctx.fillRect(x, faceY, w, wallFaceH);
    drawHatchRect(ctx, x, faceY, w, wallFaceH, 7, seedBase + 17, 'rgba(38, 24, 16, 0.42)');

    // Hand-drawn ink outlines matching static room walls
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 2.2;
    sketchLine(ctx, x, topY, x + w, topY, seedBase + 31, 0.9);
    sketchLine(ctx, x, faceY, x + w, faceY, seedBase + 32, 0.9);
    sketchLine(ctx, x, roomTop, x + w, roomTop, seedBase + 33, 0.9);

    if (!isFull && innerEdgeX !== undefined) {
      sketchLine(ctx, innerEdgeX, topY, innerEdgeX, roomTop, seedBase + 34, 0.8);
    }
  };

  if (closedFrac >= 0.985) {
    drawWallSegment(passageLeft, passageRight - passageLeft, true, 610 + seedOffset);
    ctx.restore();
    return;
  }

  const halfSpan = (passageRight - passageLeft) / 2;
  const wingW = halfSpan * closedFrac;
  drawWallSegment(passageLeft, wingW, false, 620 + seedOffset, passageLeft + wingW);
  drawWallSegment(passageRight - wingW, wingW, false, 640 + seedOffset, passageRight - wingW);
  ctx.restore();
}

export function drawRoomRimsAndPassage(
  ctx: CanvasRenderingContext2D,
  cfg: WorldConfig,
  _door1Open: boolean,
  door1Anim: number,
  _door2Open = false,
  door2Anim = 0,
  door1Locked = false,
  door2Locked = false,
  door3Anim = 0,
  door3Locked = false,
  room1ExitAnim = 1,
  door4Anim = 0,
  door4Locked = false
) {
  drawPassageDoorAtY(ctx, cfg.room1Bottom, cfg.passageLeft, cfg.passageRight, door1Anim, 0, door1Locked);
  if (room1ExitAnim < 0.99) {
    drawPassageWall25DAtY(ctx, cfg.room2Top, cfg.passageLeft, cfg.passageRight, room1ExitAnim, 300);
  }
  drawPassageDoorAtY(ctx, cfg.room2Bottom, cfg.passageLeft, cfg.passageRight, door2Anim, 100, door2Locked);
  drawPassageDoorAtY(ctx, cfg.room3Bottom, cfg.passageLeft, cfg.passageRight, door3Anim, 200, door3Locked);
  drawPassageDoorAtY(ctx, cfg.room4Bottom, cfg.passageLeft, cfg.passageRight, door4Anim, 300, door4Locked);
}

export function drawMoveRipples(ctx: CanvasRenderingContext2D, ripples: MoveRipple[]) {
  if (ripples.length === 0) return;
  ctx.save();
  for (const r of ripples) {
    const t = r.age / 0.48;
    const alpha = Math.max(0, 1 - t);
    const radius = 5 + t * 18;
    ctx.strokeStyle = `rgba(38, 24, 16, ${alpha * 0.45})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, radius, radius * 0.65, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function traceRoundedPolygon(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  radius: number,
  boilSeed = 0
) {
  const n = pts.length;
  if (n < 3) return;
  const boilOn = boilSeed > 0 && isLineBoilEnabled();
  const boil = boilOn ? getLineBoilFrame() : 0;
  const rand = boilOn ? seededRand(boilSeed + boil * 97) : null;
  const effPts = rand
    ? pts.map((p) => ({
        x: p.x + (rand() - 0.5) * 2.8,
        y: p.y + (rand() - 0.5) * 2.8,
      }))
    : pts;

  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = effPts[(i - 1 + n) % n];
    const curr = effPts[i];
    const next = effPts[(i + 1) % n];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const d1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const d2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(radius, d1 * 0.44, d2 * 0.44);
    const p1x = curr.x + (v1x / d1) * r;
    const p1y = curr.y + (v1y / d1) * r;
    const p2x = curr.x + (v2x / d2) * r;
    const p2y = curr.y + (v2y / d2) * r;

    if (i === 0) {
      ctx.moveTo(p1x, p1y);
    } else {
      ctx.lineTo(p1x, p1y);
    }
    ctx.quadraticCurveTo(curr.x, curr.y, p2x, p2y);
  }
  ctx.closePath();
}

export function drawWordOutline(
  ctx: CanvasRenderingContext2D,
  group: WordGroup,
  cfg: WorldConfig,
  options: {
    time: number;
    scaleMultiplier?: number;
    scalePivot?: { x: number; y: number } | null;
    tiltAngle?: number;
    tiltPivot?: { x: number; y: number } | null;
    scaleYMultiplier?: number;
    fatProgress?: number;
    droopOffset?: number;
    cardFade?: number;
    strokeColor?: string;
  }
) {
  if (!group.isWord || group.tiles.length < 2) return;
  const {
    time,
    scaleMultiplier = 1,
    scalePivot = null,
    tiltAngle = 0,
    tiltPivot = null,
    scaleYMultiplier = 1,
    fatProgress = 0,
    droopOffset = 0,
    cardFade = 0,
    strokeColor = 'rgba(38, 24, 16, 0.58)',
  } = options;
  if (cardFade >= 0.96) return;

  const baseChain = group.tiles
    .filter((t) => !isToneChar(t.char))
    .sort((a, b) => a.vx - b.vx);
  if (baseChain.length === 0) return;

  const tones = group.tiles.filter((t) => isToneChar(t.char));
  const pad = 7;

  ctx.save();
  if (cardFade > 0.01) {
    ctx.globalAlpha = Math.max(0, 1 - cardFade);
  }

  if (scaleMultiplier !== 1 && scalePivot) {
    ctx.translate(scalePivot.x, scalePivot.y);
    ctx.scale(scaleMultiplier, scaleMultiplier);
    ctx.translate(-scalePivot.x, -scalePivot.y);
  }
  if ((tiltAngle !== 0 || scaleYMultiplier !== 1) && tiltPivot) {
    ctx.translate(tiltPivot.x, tiltPivot.y);
    if (tiltAngle !== 0) ctx.rotate(tiltAngle);
    if (scaleYMultiplier !== 1) ctx.scale(1, scaleYMultiplier);
    ctx.translate(-tiltPivot.x, -tiltPivot.y);
  }

  // Unified plump "ú" gets a matching rounded capsule halo
  if (group.isUSac && fatProgress > 0.02 && baseChain.length === 1 && tones.length === 1) {
    const uTile = baseChain[0];
    const toneTile = tones[0];
    const topY = toneTile.vy - uTile.z;
    const botFaceY = uTile.vy - uTile.z + cfg.tileSize;
    const baseFaceH = Math.max(cfg.tileSize, botFaceY - topY);
    const cx = uTile.vx + cfg.tileSize / 2;
    const cy = topY + baseFaceH / 2;
    const swellW = cfg.tileSize * (1 + fatProgress * 0.48) + pad * 2;
    const swellH = baseFaceH * (1 + fatProgress * 0.16) + cfg.tileDepth + pad * 2;
    const roundR = Math.min(swellW, swellH) * 0.47 * fatProgress + 6 * (1 - fatProgress);

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    traceSketchRoundRect(ctx, cx - swellW / 2, cy - swellH / 2, swellW, swellH, roundR, uTile.seed + 911, 1.3);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const colTops: number[] = [];
  const colBots: number[] = [];
  for (const col of baseChain) {
    const hostGlow = group.isQua ? Math.sin(time * 2.8 + col.seed * 0.08) * 2.5 : 0;
    const matchedTone = tones.find(
      (tn) =>
        Math.abs(tn.x - col.x) <= 8 &&
        Math.abs(col.y - TONE_STACK_OFFSET_Y - tn.y) <= 10
    );
    const topRef = matchedTone ? matchedTone.vy - matchedTone.z : col.vy - col.z;
    colTops.push(topRef - hostGlow + droopOffset - pad);
    colBots.push(col.vy - col.z - hostGlow + droopOffset + cfg.tileSize + cfg.tileDepth + pad);
  }

  const botY = Math.max(...colBots);
  const pts: { x: number; y: number }[] = [];
  pts.push({ x: baseChain[0].vx - pad, y: colTops[0] });

  for (let i = 0; i < baseChain.length - 1; i++) {
    if (Math.abs(colTops[i + 1] - colTops[i]) > 2) {
      const stepX =
        colTops[i + 1] < colTops[i]
          ? baseChain[i + 1].vx - pad
          : baseChain[i].vx + cfg.tileSize + pad;
      pts.push({ x: stepX, y: colTops[i] });
      pts.push({ x: stepX, y: colTops[i + 1] });
    }
  }

  const lastX = baseChain[baseChain.length - 1].vx + cfg.tileSize + pad;
  pts.push({ x: lastX, y: colTops[baseChain.length - 1] });
  pts.push({ x: lastX, y: botY });
  pts.push({ x: baseChain[0].vx - pad, y: botY });

  const wordSeed = baseChain[0].seed + 733;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  traceRoundedPolygon(ctx, pts, 9, wordSeed);
  ctx.stroke();

  if (isLineBoilEnabled()) {
    ctx.save();
    ctx.globalAlpha *= 0.42;
    ctx.lineWidth = 1.25;
    traceRoundedPolygon(ctx, pts, 9, wordSeed + 199);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawBlockChainWordOutline(
  ctx: CanvasRenderingContext2D,
  cols: { x: number; topY: number; bottomY: number; width: number }[],
  options: {
    seed?: number;
    pad?: number;
    radius?: number;
    strokeColor?: string;
    lineWidth?: number;
    alpha?: number;
  } = {}
) {
  if (cols.length < 2) return;
  const {
    seed = 733,
    pad = 8,
    radius = 10,
    strokeColor = 'rgba(38, 24, 16, 0.58)',
    lineWidth = 2.1,
    alpha = 1,
  } = options;
  if (alpha <= 0.01) return;

  const sorted = [...cols].sort((a, b) => a.x - b.x);
  const colTops = sorted.map((c) => c.topY - pad);
  const botY = Math.max(...sorted.map((c) => c.bottomY + pad));

  const pts: { x: number; y: number }[] = [];
  pts.push({ x: sorted[0].x - pad, y: colTops[0] });

  for (let i = 0; i < sorted.length - 1; i++) {
    if (Math.abs(colTops[i + 1] - colTops[i]) > 2) {
      const stepX =
        colTops[i + 1] < colTops[i]
          ? sorted[i + 1].x - pad
          : sorted[i].x + sorted[i].width + pad;
      pts.push({ x: stepX, y: colTops[i] });
      pts.push({ x: stepX, y: colTops[i + 1] });
    }
  }

  const last = sorted[sorted.length - 1];
  const lastX = last.x + last.width + pad;
  pts.push({ x: lastX, y: colTops[sorted.length - 1] });
  pts.push({ x: lastX, y: botY });
  pts.push({ x: sorted[0].x - pad, y: botY });

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = lineWidth;
  traceRoundedPolygon(ctx, pts, radius, seed);
  ctx.stroke();

  if (isLineBoilEnabled()) {
    ctx.save();
    ctx.globalAlpha *= 0.42;
    ctx.lineWidth = lineWidth * 0.62;
    traceRoundedPolygon(ctx, pts, radius, seed + 199);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawWordAuraAndGlow(
  ctx: CanvasRenderingContext2D,
  group: WordGroup,
  cfg: WorldConfig,
  time: number
) {
  if (group.tiles.length === 0) return;

  const minX = Math.min(...group.tiles.map((t) => t.vx));
  const maxX = Math.max(...group.tiles.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...group.tiles.map((t) => t.vy - t.z));
  const maxY = Math.max(
    ...group.tiles.map((t) => t.vy - t.z + getTileTotalHeight(t.char, cfg))
  );
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  if (group.isQua) {
    ctx.save();
    const boilOn = isLineBoilEnabled();
    const boil = getLineBoilFrame();
    const w = maxX - minX;
    const h = maxY - minY;
    const breathe = 0.5 + 0.5 * Math.sin(time * 2.8);
    const rayCount = 12;

    ctx.strokeStyle = `rgba(38, 24, 16, ${0.34 + breathe * 0.22})`;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    for (let i = 0; i < rayCount; i++) {
      const rRand = boilOn ? seededRand(311 + i * 19 + boil * 61) : null;
      const angJitter = rRand ? (rRand() - 0.5) * 0.08 : 0;
      const lenJitter = rRand ? (rRand() - 0.5) * 3.4 : 0;
      const ang = (Math.PI * 2 * i) / rayCount + angJitter;
      const rx = w / 2 + 12;
      const ry = h / 2 + 11;
      const len = (i % 2 === 0 ? 11.5 : 7.5) + breathe * 3.5 + lenJitter;
      sketchLine(
        ctx,
        cx + Math.cos(ang) * rx,
        cy + Math.sin(ang) * ry,
        cx + Math.cos(ang) * (rx + len),
        cy + Math.sin(ang) * (ry + len),
        410 + i * 17,
        0.85,
        false
      );
    }
    ctx.restore();
  }
}

export function draw25DTileShadow(
  ctx: CanvasRenderingContext2D,
  tile: LetterTile,
  cfg: WorldConfig,
  options: {
    isHovered: boolean;
    isDragging: boolean;
    isAttachedTone?: boolean;
    fatProgress?: number;
    fatOffsetY?: number;
    scaleMultiplier?: number;
    scalePivot?: { x: number; y: number } | null;
    tiltAngle?: number;
    droopY?: number;
    cardFade?: number;
  }
) {
  const { tileSize } = cfg;
  const {
    isHovered,
    isDragging,
    isAttachedTone = false,
    fatProgress = 0,
    fatOffsetY = 0,
    scaleMultiplier = 1,
    scalePivot = null,
    tiltAngle = 0,
    droopY = 0,
    cardFade = 0,
  } = options;

  if (isAttachedTone || cardFade >= 0.98) return;

  const isTone = isToneChar(tile.char);
  const faceH = getTileTopHeight(tile.char, cfg);
  const depth = getTileDepth(tile.char, cfg);
  const hoverLift = isHovered && !isDragging ? 3 : 0;
  const lift = tile.z + hoverLift;
  const shadowScale = Math.max(0.76, 1 - lift * 0.008);
  const fatX = 1 + fatProgress * 0.34;
  const fatY = 1 + fatProgress * 0.3;

  const rawSx = tile.vx + tileSize / 2 + Math.sin(tiltAngle) * 10;
  const rawSy = tile.vy + faceH + depth - 2 + lift * 0.25 + fatOffsetY + droopY * 0.65;
  const sx =
    scalePivot && scaleMultiplier !== 1
      ? scalePivot.x + (rawSx - scalePivot.x) * scaleMultiplier
      : rawSx;
  const sy =
    scalePivot && scaleMultiplier !== 1
      ? scalePivot.y + (rawSy - scalePivot.y) * scaleMultiplier
      : rawSy;

  ctx.save();
  if (cardFade > 0.01) {
    ctx.globalAlpha = Math.max(0, 1 - cardFade);
  }
  ctx.fillStyle = isDragging ? 'rgba(38, 24, 16, 0.13)' : 'rgba(38, 24, 16, 0.18)';
  ctx.beginPath();
  ctx.ellipse(
    sx,
    sy,
    tileSize * 0.48 * shadowScale * fatX * scaleMultiplier,
    (isTone ? 5.5 : 8.5) * shadowScale * fatY * scaleMultiplier,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();
}

export function draw25DTile(
  ctx: CanvasRenderingContext2D,
  tile: LetterTile,
  cfg: WorldConfig,
  options: {
    isTaCharacter: boolean;
    isHovered: boolean;
    isDragging: boolean;
    isReplaceTarget: boolean;
    isInsertTarget: boolean;
    isQuaGlow: boolean;
    isAttachedTone?: boolean;
    skipShadow?: boolean;
    glowPhaseSeed?: number;
    auRedIntensity?: number;
    otRedIntensity?: number;
    uaYellowIntensity?: number;
    fatProgress?: number;
    fatOffsetY?: number;
    scaleMultiplier?: number;
    scalePivot?: { x: number; y: number } | null;
    tiltAngle?: number;
    tiltPivot?: { x: number; y: number } | null;
    droopY?: number;
    scaleYMultiplier?: number;
    cardFade?: number;
    scorchIntensity?: number;
    scorchDirX?: number;
    scorchDirY?: number;
    time: number;
  }
) {
  const { tileSize } = cfg;
  const {
    isTaCharacter,
    isHovered,
    isDragging,
    isReplaceTarget,
    isInsertTarget,
    isQuaGlow,
    isAttachedTone = false,
    skipShadow = false,
    glowPhaseSeed,
    auRedIntensity = 0,
    otRedIntensity = 0,
    uaYellowIntensity = 0,
    fatProgress = 0,
    fatOffsetY = 0,
    scaleMultiplier = 1,
    scalePivot = null,
    tiltAngle = 0,
    tiltPivot = null,
    droopY = 0,
    scaleYMultiplier = 1,
    cardFade = 0,
    scorchIntensity = 0,
    scorchDirX = 0,
    scorchDirY = 0,
    time,
  } = options;

  if (cardFade >= 0.98) return;

  const isTone = isToneChar(tile.char);
  const faceH = getTileTopHeight(tile.char, cfg);
  const depth = isAttachedTone ? 0 : getTileDepth(tile.char, cfg);

  const hoverLift = isHovered && !isDragging ? 3 : 0;
  const glowFloat = isQuaGlow
    ? Math.sin(time * 2.8 + (glowPhaseSeed ?? tile.seed) * 0.08) * 2.5
    : 0;

  const drawX = tile.vx;
  const drawY = tile.vy - tile.z - hoverLift - glowFloat + fatOffsetY + droopY;

  const auT = Math.max(0, Math.min(1, auRedIntensity));
  const otT = Math.max(0, Math.min(1, otRedIntensity));
  const yellowT = Math.max(0, Math.min(1, uaYellowIntensity));
  const burnT = Math.max(0, Math.min(1, scorchIntensity));
  const firePulse =
    otT > 0.01 || burnT > 0.01 ? 0.5 + 0.5 * Math.sin(time * 11 + tile.seed * 0.25) : 0;

  const lerpAu = (a: number, b: number) => Math.round(a + (b - a) * auT);
  const lerpOt = (a: number, b: number) => Math.round(a + (b - a) * otT);
  const lerpYel = (a: number, b: number) => Math.round(a + (b - a) * yellowT);
  const lerpBurn = (a: number, b: number) => Math.round(a + (b - a) * burnT);

  const makeOtFireGrad = (x0: number, y0: number, y1: number) => {
    const grad = ctx.createLinearGradient(x0, y0, x0, y1);
    grad.addColorStop(
      0,
      `rgb(${lerpOt(38, 220)}, ${lerpOt(24, Math.round(34 + firePulse * 14))}, ${lerpOt(16, 20)})`
    );
    grad.addColorStop(
      0.52,
      `rgb(${lerpOt(38, 244)}, ${lerpOt(24, Math.round(98 + firePulse * 24))}, ${lerpOt(16, 14)})`
    );
    grad.addColorStop(
      1,
      `rgb(${lerpOt(38, 234)}, ${lerpOt(24, Math.round(168 + firePulse * 18))}, ${lerpOt(16, 12)})`
    );
    return grad;
  };

  const makeBurnGrad = () => {
    const dLen = Math.hypot(scorchDirX, scorchDirY) || 1;
    const ux = scorchDirX / dLen;
    const uy = scorchDirY / dLen;
    const bCx = drawX + tileSize / 2;
    const bCy = drawY + faceH / 2;
    const span = tileSize * 0.65;
    const grad = ctx.createLinearGradient(
      bCx + ux * span,
      bCy + uy * span,
      bCx - ux * span,
      bCy - uy * span
    );
    grad.addColorStop(
      0,
      `rgb(${lerpBurn(38, 238)}, ${lerpBurn(24, Math.round(115 + firePulse * 25))}, ${lerpBurn(16, 16)})`
    );
    grad.addColorStop(
      0.48,
      `rgb(${lerpBurn(38, 198)}, ${lerpBurn(24, 42)}, ${lerpBurn(16, 16)})`
    );
    grad.addColorStop(1, `rgb(${lerpBurn(38, 38)}, ${lerpBurn(24, 22)}, ${lerpBurn(16, 18)})`);
    return grad;
  };

  const inkColor: string | CanvasGradient =
    otT > 0.01
      ? makeOtFireGrad(drawX, drawY, drawY + faceH)
      : burnT > 0.01
        ? makeBurnGrad()
        : auT > 0.01
          ? `rgb(${lerpAu(38, 198)}, ${lerpAu(24, 28)}, ${lerpAu(16, 28)})`
          : yellowT > 0.01
            ? `rgb(${lerpYel(38, 146)}, ${lerpYel(24, 98)}, ${lerpYel(16, 8)})`
            : '#261810';
  const letterColor: string | CanvasGradient =
    otT > 0.01
      ? makeOtFireGrad(drawX, drawY + 6, drawY + faceH - 6)
      : burnT > 0.01
        ? makeBurnGrad()
        : auT > 0.01
          ? `rgb(${lerpAu(38, 212)}, ${lerpAu(24, 24)}, ${lerpAu(16, 24)})`
          : yellowT > 0.01
            ? `rgb(${lerpYel(38, 161)}, ${lerpYel(24, 108)}, ${lerpYel(16, 10)})`
            : '#261810';

  // White tile parts always stay pure white; color effects apply only to black/gray ink & hatching
  const faceColor = isReplaceTarget ? '#f2efe0' : '#fffef8';

  const hatchColor =
    otT > 0.01
      ? `rgba(${lerpOt(38, 234)}, ${lerpOt(24, Math.round(88 + firePulse * 48))}, ${lerpOt(16, 12)}, 0.56)`
      : burnT > 0.01
        ? `rgba(${lerpBurn(38, 214)}, ${lerpBurn(24, Math.round(68 + firePulse * 30))}, ${lerpBurn(16, 16)}, ${0.35 + burnT * 0.22})`
        : auT > 0.01
          ? `rgba(${lerpAu(38, 198)}, ${lerpAu(24, 28)}, ${lerpAu(16, 28)}, 0.45)`
          : yellowT > 0.01
            ? `rgba(${lerpYel(38, 146)}, ${lerpYel(24, 98)}, ${lerpYel(16, 8)}, 0.5)`
            : isTaCharacter
              ? 'rgba(38, 24, 16, 0.5)'
              : 'rgba(38, 24, 16, 0.35)';

  ctx.save();
  if (cardFade > 0.01) {
    ctx.globalAlpha = Math.max(0, 1 - cardFade);
  }

  const fatX = 1 + fatProgress * 0.34;
  const fatY = 1 + fatProgress * 0.3;

  if (!skipShadow) {
    draw25DTileShadow(ctx, tile, cfg, {
      isHovered,
      isDragging,
      isAttachedTone,
      fatProgress,
      fatOffsetY,
      scaleMultiplier,
      scalePivot,
      cardFade,
    });
  }

  if (scaleMultiplier !== 1 && scalePivot) {
    ctx.translate(scalePivot.x, scalePivot.y);
    ctx.scale(scaleMultiplier, scaleMultiplier);
    ctx.translate(-scalePivot.x, -scalePivot.y);
  }
  if (tiltAngle !== 0) {
    const px = tiltPivot ? tiltPivot.x : drawX + tileSize / 2;
    const py = tiltPivot ? tiltPivot.y : drawY + faceH + depth;
    ctx.translate(px, py);
    ctx.rotate(tiltAngle);
    ctx.translate(-px, -py);
  }

  const cx = drawX + tileSize / 2;
  const cy = drawY + faceH / 2;
  const localScaleX = tile.scale * (scalePivot ? 1 : scaleMultiplier) * fatX;
  const localScaleY = tile.scale * (scalePivot ? 1 : scaleMultiplier) * fatY * scaleYMultiplier;
  if (localScaleX !== 1 || localScaleY !== 1) {
    ctx.translate(cx, cy);
    ctx.scale(localScaleX, localScaleY);
    ctx.translate(-cx, -cy);
  }

  if (fatProgress > 0.02) {
    const roundR = Math.min(tileSize, faceH) * 0.48 * fatProgress;
    // Chubby rounded 2.5D bottom skirt
    if (depth > 0) {
      ctx.save();
      traceSketchRoundRect(ctx, drawX, drawY + depth, tileSize, faceH, roundR, tile.seed + 131, 1.0);
      ctx.fillStyle = '#fffef8';
      ctx.fill();
      ctx.clip();
      drawHatchRect(
        ctx,
        drawX,
        drawY + faceH * 0.45,
        tileSize,
        faceH * 0.6 + depth,
        6,
        tile.seed + 50,
        hatchColor
      );
      ctx.restore();

      ctx.strokeStyle = inkColor;
      ctx.lineWidth = 1.9;
      traceSketchRoundRect(ctx, drawX, drawY + depth, tileSize, faceH, roundR, tile.seed + 131, 1.0);
      ctx.stroke();
    }

    // Chubby rounded top face
    ctx.fillStyle = faceColor;
    traceSketchRoundRect(ctx, drawX, drawY, tileSize, faceH, roundR, tile.seed + 141, 1.05);
    ctx.fill();
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = isDragging || isReplaceTarget ? 2.5 : isTaCharacter ? 2.2 : 2.0;
    ctx.stroke();

    // Subtle cartoon plump highlight arc when round
    if (fatProgress > 0.25) {
      ctx.strokeStyle = `rgba(38, 24, 16, ${0.24 * fatProgress})`;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(drawX + tileSize * 0.34, drawY + faceH * 0.34, tileSize * 0.26, Math.PI * 1.08, Math.PI * 1.42);
      ctx.stroke();
    }
  } else {
    if (depth > 0) {
      ctx.fillStyle = '#fffef8';
      ctx.fillRect(drawX, drawY + faceH, tileSize, depth);
      drawHatchRect(
        ctx,
        drawX,
        drawY + faceH,
        tileSize,
        depth,
        6,
        tile.seed + 50,
        hatchColor
      );
    }

    ctx.fillStyle = faceColor;
    ctx.fillRect(drawX, drawY, tileSize, faceH);

    if (isTaCharacter) {
      ctx.strokeStyle = 'rgba(38, 24, 16, 0.45)';
      ctx.lineWidth = 1.2;
      sketchLine(ctx, drawX + 5, drawY + 9, drawX + 5, drawY + 5, tile.seed + 151, 0.6, false);
      sketchLine(ctx, drawX + 5, drawY + 5, drawX + 9, drawY + 5, tile.seed + 152, 0.6, false);
      sketchLine(ctx, drawX + tileSize - 9, drawY + faceH - 5, drawX + tileSize - 5, drawY + faceH - 5, tile.seed + 153, 0.6, false);
      sketchLine(ctx, drawX + tileSize - 5, drawY + faceH - 5, drawX + tileSize - 5, drawY + faceH - 9, tile.seed + 154, 0.6, false);
    }

    ctx.strokeStyle = inkColor;
    ctx.lineWidth = isDragging || isReplaceTarget ? 2.5 : isTaCharacter ? 2.2 : 1.9;
    sketchRect(ctx, drawX, drawY, tileSize, faceH, tile.seed + 100, 1.0);
    if (depth > 0) {
      sketchLine(ctx, drawX, drawY + faceH, drawX, drawY + faceH + depth, tile.seed + 201, 0.85);
      sketchLine(ctx, drawX + tileSize, drawY + faceH, drawX + tileSize, drawY + faceH + depth, tile.seed + 202, 0.85);
      sketchLine(ctx, drawX, drawY + faceH + depth, drawX + tileSize, drawY + faceH + depth, tile.seed + 203, 0.95);
    }
  }

  if (isReplaceTarget) {
    ctx.save();
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 4]);
    sketchRect(ctx, drawX - 4, drawY - 4, tileSize + 8, faceH + 8, tile.seed + 303, 0.8, false);
    ctx.fillStyle = '#261810';
    ctx.font = '700 15px "Mynerve", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⇄', drawX + tileSize - 11, drawY + 12);
    ctx.restore();
  }

  if (isInsertTarget) {
    ctx.save();
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([3, 3]);
    sketchRect(ctx, drawX - 3, drawY - 3, tileSize + 6, faceH + 6, tile.seed + 404, 0.7, false);
    ctx.restore();
  }

  // Subtle 3-fps FBF hand-lettered micro-jitter on glyph inside each tile
  const glyphBoilOn = isLineBoilEnabled();
  const glyphBoil = glyphBoilOn ? getLineBoilFrame() : 0;
  const gRand = glyphBoilOn ? seededRand(tile.seed + glyphBoil * 71 + 907) : null;
  const gDx = gRand ? (gRand() - 0.5) * 1.5 : 0;
  const gDy = gRand ? (gRand() - 0.5) * 1.5 : 0;
  const gRot = gRand ? (gRand() - 0.5) * 0.055 : 0;

  ctx.save();
  ctx.translate(cx + gDx, cy + gDy);
  if (gRot !== 0) ctx.rotate(gRot);
  ctx.translate(-cx, -cy);

  if (isTone) {
    // Extract and center the exact acute accent glyph from 'á' in the original Mynerve font
    ctx.fillStyle = letterColor;
    ctx.font = '700 34px "Mynerve", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    if (tile.char === '´' || tile.char === '̉') {
      const sampleToneChar = tile.char === '̉' ? 'ả' : 'á';
      const mA = ctx.measureText('a');
      const mAc = ctx.measureText(sampleToneChar);
      const ascA = mA.actualBoundingBoxAscent || 16;
      const ascAc = mAc.actualBoundingBoxAscent || 26;
      if (ascAc > ascA + 3) {
        const markMidAboveBase = (ascAc + ascA + 1.5) / 2;
        const baseY = cy + markMidAboveBase;
        const clipBot = Math.min(drawY + faceH - 2, baseY - ascA - 0.8);
        if (clipBot > drawY + 2) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(drawX + 4, drawY + 2, tileSize - 8, clipBot - (drawY + 2));
          ctx.clip();
          ctx.fillText(sampleToneChar, cx, baseY);
          ctx.restore();
        }
      } else {
        const m = ctx.measureText(tile.char);
        ctx.fillText(tile.char, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
      }
    } else {
      const m = ctx.measureText(tile.char);
      ctx.fillText(tile.char, cx, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    }
  } else {
    ctx.fillStyle = letterColor;
    ctx.font =
      fatProgress > 0.2
        ? '900 34px "Mynerve", cursive'
        : '700 32px "Mynerve", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (fatProgress > 0.05) {
      ctx.save();
      ctx.translate(cx, cy + 5);
      ctx.scale(1 + fatProgress * 0.22, 1 + fatProgress * 0.16);
      ctx.lineWidth = 2.6 * fatProgress;
      ctx.strokeStyle = letterColor;
      ctx.lineJoin = 'round';
      ctx.strokeText(tile.char, 0, 0);
      ctx.fillText(tile.char, 0, 0);
      ctx.restore();
    } else {
      ctx.fillText(tile.char, cx, cy + 5);
    }
  }
  ctx.restore();

  ctx.restore();
}

export function drawSnapPreview(
  ctx: CanvasRenderingContext2D,
  drag: DragState,
  cfg: WorldConfig,
  dragTileChar = 'a'
) {
  if (!drag.snap) return;
  const { snap } = drag;
  const { tileSize, tileDepth } = cfg;
  const faceH = getTileTopHeight(dragTileChar, cfg);
  const depth = snap.kind === 'stackTop' ? 0 : getTileDepth(dragTileChar, cfg);

  ctx.save();
  if (snap.kind === 'insert' && snap.gapX !== undefined) {
    const lineX = snap.gapX;
    const topY = snap.y - 6;
    const botY = snap.y + tileSize + tileDepth + 6;

    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(lineX, topY);
    ctx.lineTo(lineX, botY);
    ctx.stroke();

    // Crisp "+" insert symbol badge between the two tiles (matching replace's "⇄")
    ctx.setLineDash([]);
    const badgeCy = snap.y - 12;
    ctx.fillStyle = '#261810';
    ctx.beginPath();
    ctx.arc(lineX, badgeCy, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fffef8';
    ctx.font = '700 16px "Mynerve", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', lineX, badgeCy + 1);
  } else if (
    snap.kind === 'attach' ||
    snap.kind === 'stackTop' ||
    snap.kind === 'stackBottom'
  ) {
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    ctx.fillStyle = 'rgba(38, 24, 16, 0.05)';
    ctx.fillRect(snap.x, snap.y, tileSize, faceH + depth);
    sketchRect(ctx, snap.x, snap.y, tileSize, faceH, 9501, 0.9, false);
    if (depth > 0) {
      sketchLine(ctx, snap.x, snap.y + faceH + depth, snap.x + tileSize, snap.y + faceH + depth, 9502, 0.8, false);
    }
  }
  ctx.restore();
}

interface RichTextRun {
  text: string;
  bold: boolean;
  isNum?: boolean;
}

function parseBoldRuns(text: string): RichTextRun[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  const runs: RichTextRun[] = [];
  for (const part of parts) {
    if (!part) continue;
    const isBold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    const raw = isBold ? part.slice(2, -2) : part;
    const segs = raw.split(/([0-9]+)/g);
    for (const seg of segs) {
      if (!seg) continue;
      runs.push({ text: seg, bold: isBold, isNum: /^[0-9]+$/.test(seg) });
    }
  }
  return runs;
}

function setRichRunFont(
  ctx: CanvasRenderingContext2D,
  bold: boolean,
  fontSize: number,
  isNum = false
) {
  if (isNum) {
    ctx.font = `400 ${fontSize}px "Mansalva", "Mynerve", cursive`;
  } else {
    ctx.font = bold
      ? `400 ${fontSize}px "Mansalva", "Mynerve", cursive`
      : `400 ${fontSize}px "Mynerve", cursive`;
  }
}

function drawTextWithDigitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  baseFont: string,
  numFont: string,
  align: 'left' | 'center' = 'left'
) {
  const segs = text.split(/([0-9]+)/g).filter(Boolean);
  let totalW = 0;
  for (const seg of segs) {
    ctx.font = /^[0-9]+$/.test(seg) ? numFont : baseFont;
    totalW += ctx.measureText(seg).width;
  }
  let curX = align === 'center' ? x - totalW / 2 : x;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const seg of segs) {
    ctx.font = /^[0-9]+$/.test(seg) ? numFont : baseFont;
    ctx.fillText(seg, curX, y);
    curX += ctx.measureText(seg).width;
  }
  ctx.textAlign = prevAlign;
}

function measureRichLine(
  ctx: CanvasRenderingContext2D,
  runs: RichTextRun[],
  fontSize: number
): number {
  let total = 0;
  for (const run of runs) {
    setRichRunFont(ctx, run.bold, fontSize, run.isNum);
    total += ctx.measureText(run.text).width;
  }
  return total;
}

function drawRichLineCentered(
  ctx: CanvasRenderingContext2D,
  runs: RichTextRun[],
  cx: number,
  cy: number,
  fontSize: number
) {
  const totalW = measureRichLine(ctx, runs, fontSize);
  let x = cx - totalW / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const run of runs) {
    setRichRunFont(ctx, run.bold, fontSize, run.isNum);
    ctx.fillText(run.text, x, cy);
    x += ctx.measureText(run.text).width;
  }
}

function wrapRichRuns(
  ctx: CanvasRenderingContext2D,
  runs: RichTextRun[],
  fontSize: number,
  maxLineW: number
): RichTextRun[][] {
  type Token = { kind: 'space'; text: string } | { kind: 'word'; parts: RichTextRun[] };
  const tokens: Token[] = [];
  let curWord: RichTextRun[] = [];

  const flushWord = () => {
    if (curWord.length > 0) {
      tokens.push({ kind: 'word', parts: curWord });
      curWord = [];
    }
  };

  for (const run of runs) {
    const pieces = run.text.split(/(\s+)/g);
    for (const p of pieces) {
      if (!p) continue;
      if (/^\s+$/.test(p)) {
        flushWord();
        tokens.push({ kind: 'space', text: ' ' });
      } else {
        curWord.push({ text: p, bold: run.bold, isNum: run.isNum });
      }
    }
  }
  flushWord();

  const lines: RichTextRun[][] = [];
  let curLine: RichTextRun[] = [];
  let curW = 0;
  let pendingSpace = false;

  setRichRunFont(ctx, false, fontSize, false);
  const spaceW = ctx.measureText(' ').width;

  for (const tok of tokens) {
    if (tok.kind === 'space') {
      if (curLine.length > 0) pendingSpace = true;
      continue;
    }
    const wordW = measureRichLine(ctx, tok.parts, fontSize);
    const addedW = (pendingSpace ? spaceW : 0) + wordW;
    if (curLine.length > 0 && curW + addedW > maxLineW) {
      lines.push(curLine);
      curLine = [...tok.parts];
      curW = wordW;
      pendingSpace = false;
    } else {
      if (pendingSpace) {
        curLine.push({ text: ' ', bold: false, isNum: false });
        curW += spaceW;
      }
      curLine.push(...tok.parts);
      curW += wordW;
      pendingSpace = false;
    }
  }
  if (curLine.length > 0) lines.push(curLine);
  return lines.length > 0 ? lines : [runs];
}

interface FrameBubbleRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const activeFrameBubbleRects: FrameBubbleRect[] = [];

const DIALOGUE_CHAR_ANIM_DUR = 0.28;
const DIALOGUE_STALE_SEC = 0.35;

interface DialogueRevealEntry {
  elapsed: number;
  lastSeenSec: number;
  lastSoundCharIdx: number;
  graphemes: string[];
  revealTimes: number[];
  boldFlags: boolean[];
}

const dialogueRevealMap = new Map<string, DialogueRevealEntry>();
let bubbleFrameTimeSec = 0;
let bubbleFrameLastTimeSec = 0;
let bubbleFrameDt = 0.016;
let bubbleFrameActive = true;
let bubbleFrameSlower = false;

function dialogueBoilRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

let cachedViSegmenter: { segment: (s: string) => Iterable<{ segment: string }> } | null | undefined;
const dialogueGraphemeCache = new Map<string, string[]>();
const DIALOGUE_GRAPHEME_CACHE_MAX = 250;

function segmentDialogueGraphemes(text: string): string[] {
  const cached = dialogueGraphemeCache.get(text);
  if (cached) return cached;
  if (cachedViSegmenter === undefined) {
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const SegmenterCtor = (
        Intl as unknown as {
          Segmenter: new (
            locale: string,
            opts: { granularity: 'grapheme' }
          ) => { segment: (s: string) => Iterable<{ segment: string }> };
        }
      ).Segmenter;
      cachedViSegmenter = new SegmenterCtor('vi', { granularity: 'grapheme' });
    } else {
      cachedViSegmenter = null;
    }
  }
  const result = cachedViSegmenter
    ? Array.from(cachedViSegmenter.segment(text), (s) => s.segment)
    : Array.from(text);
  if (dialogueGraphemeCache.size >= DIALOGUE_GRAPHEME_CACHE_MAX) {
    dialogueGraphemeCache.clear();
  }
  dialogueGraphemeCache.set(text, result);
  return result;
}

function buildDialogueRevealSchedule(
  graphemes: string[]
): number[] {
  const n = graphemes.length;
  const times: number[] = [];
  if (n === 0) return times;
  // Slightly parabolic intro-inspired pacing: crisp start, lively middle, gentle close
  const baseStep = n > 65 ? 0.026 : n > 30 ? 0.031 : 0.038;
  let acc = 0.02;
  for (let i = 0; i < n; i++) {
    times.push(acc);
    const ch = graphemes[i];
    const t = n > 1 ? i / (n - 1) : 0.5;
    const x = t * 2 - 1;
    const curve = 1.18 - 0.34 * (1 - x * x); // gentle parabolic arc
    if (ch === ' ') {
      acc += baseStep * 0.52;
    } else if (ch === '.' || ch === '!' || ch === '?') {
      const nextIsPunct = i + 1 < n && /[.!?]/.test(graphemes[i + 1]);
      acc += baseStep * (nextIsPunct ? 0.9 : 3.2);
    } else if (ch === ',' || ch === ':' || ch === ';') {
      acc += baseStep * 2.1;
    } else {
      acc += baseStep * curve;
    }
  }
  return times;
}

function advanceDialogueReveal(
  key: string,
  graphemes: string[],
  boldFlags: boolean[],
  voiceSeed: number
): DialogueRevealEntry {
  let entry = dialogueRevealMap.get(key);
  if (!entry) {
    entry = {
      elapsed: 0,
      lastSeenSec: bubbleFrameTimeSec,
      lastSoundCharIdx: -1,
      graphemes,
      revealTimes: buildDialogueRevealSchedule(graphemes),
      boldFlags,
    };
    dialogueRevealMap.set(key, entry);
  } else {
    entry.elapsed += bubbleFrameDt;
    entry.lastSeenSec = bubbleFrameTimeSec;
  }

  // Trigger soft Kenney typing tick once per newly revealed non-whitespace grapheme
  if (bubbleFrameActive && entry.lastSoundCharIdx < entry.graphemes.length - 1) {
    let newestIdx = entry.lastSoundCharIdx;
    for (let i = entry.lastSoundCharIdx + 1; i < entry.graphemes.length; i++) {
      if (entry.elapsed >= entry.revealTimes[i]) {
        newestIdx = i;
      } else {
        break;
      }
    }
    if (newestIdx > entry.lastSoundCharIdx) {
      entry.lastSoundCharIdx = newestIdx;
      const ch = entry.graphemes[newestIdx];
      if (ch && ch.trim().length > 0) {
        soundFX.playDialogueTypeTick(voiceSeed, Boolean(entry.boldFlags[newestIdx]));
      }
    }
  }

  return entry;
}

function advanceRichDialogueReveal(
  key: string,
  wrappedLines: RichTextRun[][],
  voiceSeed: number
): DialogueRevealEntry {
  const existing = dialogueRevealMap.get(key);
  if (existing) {
    return advanceDialogueReveal(key, existing.graphemes, existing.boldFlags, voiceSeed);
  }
  const graphemes: string[] = [];
  const boldFlags: boolean[] = [];
  for (let li = 0; li < wrappedLines.length; li++) {
    for (const run of wrappedLines[li]) {
      const gs = segmentDialogueGraphemes(run.text);
      for (const g of gs) {
        graphemes.push(g);
        boldFlags.push(run.bold);
      }
    }
  }
  return advanceDialogueReveal(key, graphemes, boldFlags, voiceSeed);
}

function drawRichLinesTyped(
  ctx: CanvasRenderingContext2D,
  wrappedLines: RichTextRun[][],
  centerX: number,
  startY: number,
  lineH: number,
  fontSize: number,
  entry: DialogueRevealEntry,
  boilSeed: number
) {
  const boilOn = isLineBoilEnabled();
  const boilFrame = boilOn ? getLineBoilFrame() : 0;
  const blurOn = isMotionBlurEnabled();
  const baseAlpha = ctx.globalAlpha;

  let charIdx = 0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const lastRevealTime =
    entry.revealTimes.length > 0 ? entry.revealTimes[entry.revealTimes.length - 1] : 0;
  const allSettled = entry.elapsed >= lastRevealTime + DIALOGUE_CHAR_ANIM_DUR;

  if (!boilOn && allSettled) {
    ctx.globalAlpha = baseAlpha;
    for (let li = 0; li < wrappedLines.length; li++) {
      const lineRuns = wrappedLines[li];
      const totalW = measureRichLine(ctx, lineRuns, fontSize);
      let x = centerX - totalW / 2;
      const baseY = startY + li * lineH;
      for (const run of lineRuns) {
        setRichRunFont(ctx, run.bold, fontSize, run.isNum);
        ctx.fillText(run.text, x, baseY);
        x += ctx.measureText(run.text).width;
      }
    }
    return;
  }

  for (let li = 0; li < wrappedLines.length; li++) {
    const lineRuns = wrappedLines[li];
    const totalW = measureRichLine(ctx, lineRuns, fontSize);
    let x = centerX - totalW / 2;
    const baseY = startY + li * lineH;

    for (const run of lineRuns) {
      setRichRunFont(ctx, run.bold, fontSize, run.isNum);
      const gs = segmentDialogueGraphemes(run.text);
      for (let gi = 0; gi < gs.length; gi++) {
        const g = gs[gi];
        const w = ctx.measureText(g).width;
        const rTime = entry.revealTimes[charIdx] ?? 0;
        const age = entry.elapsed - rTime;

        if (age >= 0 && g.trim().length > 0) {
          const p = Math.min(1, age / DIALOGUE_CHAR_ANIM_DUR);
          const ease = 1 - Math.pow(1 - p, 3);
          const yRise = (1 - ease) * 3.8;
          const scaleChar = 0.88 + 0.12 * ease;

          const s = charIdx * 37 + boilFrame * 101 + boilSeed * 13;
          const jx = boilOn ? (dialogueBoilRand(s + 1) - 0.5) * 1.15 : 0;
          const jy = boilOn ? (dialogueBoilRand(s + 2) - 0.5) * 1.35 : 0;
          const jRot = boilOn ? (dialogueBoilRand(s + 3) - 0.5) * 0.04 : 0;

          if (p < 0.999 || (boilOn && (jx !== 0 || jy !== 0 || jRot !== 0))) {
            ctx.save();
            ctx.globalAlpha = baseAlpha * ease;
            if (blurOn && p < 0.98) {
              ctx.shadowColor = `rgba(38, 24, 16, ${0.55 * (1 - ease)})`;
              ctx.shadowBlur = (1 - ease) * 5.2;
            }
            const cxChar = x + w * 0.5 + jx;
            const cyChar = baseY + yRise + jy;
            ctx.translate(cxChar, cyChar);
            if (jRot !== 0) ctx.rotate(jRot);
            if (scaleChar < 0.999) ctx.scale(scaleChar, scaleChar);
            ctx.fillText(g, -w * 0.5, 0);
            ctx.restore();
          } else {
            ctx.globalAlpha = baseAlpha;
            ctx.fillText(g, x, baseY);
          }
        }
        x += w;
        charIdx++;
      }
    }
  }
  ctx.globalAlpha = baseAlpha;
}

function drawCustomLinesTyped(
  ctx: CanvasRenderingContext2D,
  wrappedLines: string[],
  centerX: number,
  startY: number,
  lineH: number,
  fontSize: number,
  customFont: string,
  entry: DialogueRevealEntry,
  boilSeed: number
) {
  const boilOn = isLineBoilEnabled();
  const boilFrame = boilOn ? getLineBoilFrame() : 0;
  const blurOn = isMotionBlurEnabled();
  const baseAlpha = ctx.globalAlpha;

  ctx.font = `400 ${fontSize}px ${customFont}`;
  ctx.textBaseline = 'middle';

  const lastRevealTime =
    entry.revealTimes.length > 0 ? entry.revealTimes[entry.revealTimes.length - 1] : 0;
  if (!boilOn && entry.elapsed >= lastRevealTime + DIALOGUE_CHAR_ANIM_DUR) {
    ctx.textAlign = 'center';
    ctx.globalAlpha = baseAlpha;
    for (let li = 0; li < wrappedLines.length; li++) {
      ctx.fillText(wrappedLines[li], centerX, startY + li * lineH);
    }
    return;
  }

  ctx.textAlign = 'left';
  let charIdx = 0;
  for (let li = 0; li < wrappedLines.length; li++) {
    const line = wrappedLines[li];
    const totalW = ctx.measureText(line).width;
    let x = centerX - totalW / 2;
    const baseY = startY + li * lineH;
    const gs = segmentDialogueGraphemes(line);

    for (let gi = 0; gi < gs.length; gi++) {
      const g = gs[gi];
      const w = ctx.measureText(g).width;
      const rTime = entry.revealTimes[charIdx] ?? 0;
      const age = entry.elapsed - rTime;

      if (age >= 0 && g.trim().length > 0) {
        const p = Math.min(1, age / DIALOGUE_CHAR_ANIM_DUR);
        const ease = 1 - Math.pow(1 - p, 3);
        const yRise = (1 - ease) * 3.8;
        const scaleChar = 0.88 + 0.12 * ease;

        const s = charIdx * 37 + boilFrame * 101 + boilSeed * 13;
        const jx = boilOn ? (dialogueBoilRand(s + 1) - 0.5) * 1.15 : 0;
        const jy = boilOn ? (dialogueBoilRand(s + 2) - 0.5) * 1.35 : 0;
        const jRot = boilOn ? (dialogueBoilRand(s + 3) - 0.5) * 0.04 : 0;

        if (p < 0.999 || (boilOn && (jx !== 0 || jy !== 0 || jRot !== 0))) {
          ctx.save();
          ctx.globalAlpha = baseAlpha * ease;
          if (blurOn && p < 0.98) {
            ctx.shadowColor = `rgba(38, 24, 16, ${0.55 * (1 - ease)})`;
            ctx.shadowBlur = (1 - ease) * 5.2;
          }
          ctx.translate(x + w * 0.5 + jx, baseY + yRise + jy);
          if (jRot !== 0) ctx.rotate(jRot);
          if (scaleChar < 0.999) ctx.scale(scaleChar, scaleChar);
          ctx.fillText(g, -w * 0.5, 0);
          ctx.restore();
        } else {
          ctx.globalAlpha = baseAlpha;
          ctx.fillText(g, x, baseY);
        }
      }
      x += w;
      charIdx++;
    }
  }
  ctx.globalAlpha = baseAlpha;
}

export function beginSpeechBubbleFrame(
  timeSec = 0,
  active = true,
  slowerSpeed = false
) {
  activeFrameBubbleRects.length = 0;
  bubbleFrameActive = active;
  bubbleFrameSlower = slowerSpeed;
  if (timeSec > 0) {
    const rawDt =
      bubbleFrameLastTimeSec > 0 ? Math.max(0, Math.min(0.064, timeSec - bubbleFrameLastTimeSec)) : 0.016;
    bubbleFrameLastTimeSec = timeSec;
    bubbleFrameTimeSec = timeSec;
    bubbleFrameDt = active ? rawDt * (bubbleFrameSlower ? 0.62 : 1) : 0;
  } else {
    bubbleFrameDt = active ? 0.016 * (bubbleFrameSlower ? 0.62 : 1) : 0;
  }

  if (active && dialogueRevealMap.size > 0) {
    for (const [k, entry] of dialogueRevealMap) {
      if (bubbleFrameTimeSec - entry.lastSeenSec > DIALOGUE_STALE_SEC) {
        dialogueRevealMap.delete(k);
      }
    }
  }
}

function resolveBubblePlacement(
  desiredBx: number,
  desiredBy: number,
  bw: number,
  bh: number,
  minTopY: number,
  worldWidth?: number
): { x: number; y: number } {
  const GAP = 10;
  let bx = desiredBx;
  let by = Math.max(minTopY, desiredBy);

  const overlaps = (x: number, y: number, r: FrameBubbleRect) =>
    x < r.x + r.w + GAP && x + bw + GAP > r.x && y < r.y + r.h + GAP && y + bh + GAP > r.y;

  // First pass: if an overlapping bubble is primarily to the left/right (small edge graze),
  // nudge horizontally so bubbles sit side-by-side without lifting a bubble high off its word.
  if (typeof worldWidth === 'number') {
    const minX = 16;
    const maxX = Math.max(minX, worldWidth - bw - 16);
    for (let i = 0; i < activeFrameBubbleRects.length; i++) {
      const r = activeFrameBubbleRects[i];
      if (!overlaps(bx, by, r)) continue;
      const candLeft = r.x - bw - GAP;
      const candRight = r.x + r.w + GAP;
      const myCenter = bx + bw / 2;
      const rCenter = r.x + r.w / 2;
      const horizOverlap = Math.min(bx + bw, r.x + r.w) - Math.max(bx, r.x);
      const canNudgeSide = horizOverlap <= Math.min(bw, r.w) * 0.45;
      if (!canNudgeSide) continue;

      const tryOrder = myCenter <= rCenter ? [candLeft, candRight] : [candRight, candLeft];
      for (const candX of tryOrder) {
        if (candX < minX || candX > maxX) continue;
        if (Math.abs(candX - bx) > 180) continue;
        const hitsAny = activeFrameBubbleRects.some((other) => overlaps(candX, by, other));
        if (!hitsAny) {
          bx = candX;
          activeFrameBubbleRects.push({ x: bx, y: by, w: bw, h: bh });
          return { x: bx, y: by };
        }
      }
    }
  }

  // Vertical stacking pass when side-by-side isn't possible
  for (let iter = 0; iter < 16; iter++) {
    let collided: FrameBubbleRect | null = null;
    for (let i = 0; i < activeFrameBubbleRects.length; i++) {
      const r = activeFrameBubbleRects[i];
      if (overlaps(bx, by, r)) {
        collided = r;
        break;
      }
    }
    if (!collided) break;
    const nextBy = collided.y - bh - GAP;
    if (nextBy >= minTopY) {
      by = nextBy;
    } else {
      by = collided.y + collided.h + GAP;
      break;
    }
  }

  // Secondary safety pass in case stacking below collided with another lower bubble
  for (let iter = 0; iter < 12; iter++) {
    let collided: FrameBubbleRect | null = null;
    for (let i = 0; i < activeFrameBubbleRects.length; i++) {
      const r = activeFrameBubbleRects[i];
      if (overlaps(bx, by, r)) {
        collided = r;
        break;
      }
    }
    if (!collided) break;
    by = collided.y + collided.h + GAP;
  }

  activeFrameBubbleRects.push({ x: bx, y: by, w: bw, h: bh });
  return { x: bx, y: by };
}

function resolveBubbleY(
  bx: number,
  desiredBy: number,
  bw: number,
  bh: number,
  minTopY: number
): number {
  return resolveBubblePlacement(bx, desiredBy, bw, bh, minTopY).y;
}

export function drawSpeechBubble(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  text: string,
  popProgress: number,
  time = 0,
  minTopY = 12
) {
  if (tiles.length === 0 || popProgress <= 0.01) return;

  const minX = Math.min(...tiles.map((t) => t.vx));
  const maxX = Math.max(...tiles.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...tiles.map((t) => t.vy - t.z));
  const maxY = Math.max(...tiles.map((t) => t.vy - t.z + cfg.tileSize + cfg.tileDepth));

  const cx = (minX + maxX) / 2;
  const gentleBob = Math.sin(time * 2.8) * 2;
  const bottomY = minY - 14 + gentleBob;

  ctx.save();
  const isSingleEmoji = text === '🥀';
  const runs = isSingleEmoji ? [] : parseBoldRuns(text);
  const wrappedLines = isSingleEmoji ? [] : wrapRichRuns(ctx, runs, 17, 360);
  const textWidth = isSingleEmoji
    ? (() => {
        ctx.font = '700 24px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
        return ctx.measureText(text).width;
      })()
    : Math.max(...wrappedLines.map((l) => measureRichLine(ctx, l, 17)));
  const lineH = 22;
  const bw = Math.max(isSingleEmoji ? 66 : 160, textWidth + (wrappedLines.length > 1 ? 32 : 28));
  const bh = isSingleEmoji ? 44 : wrappedLines.length > 1 ? wrappedLines.length * lineH + 18 : 38;

  const clampedCx = Math.max(bw / 2 + 16, Math.min(cfg.worldWidth - bw / 2 - 16, cx));
  const desiredBx = clampedCx - bw / 2;
  const placeBelow = bottomY - bh - 12 < minTopY;
  const anchorY = placeBelow ? maxY + 12 + gentleBob : bottomY;
  const desiredBy = placeBelow ? anchorY + 12 : Math.max(minTopY, bottomY - bh - 12);
  const placed = resolveBubblePlacement(desiredBx, desiredBy, bw, bh, minTopY, cfg.worldWidth);
  const bx = placed.x;
  const by = placed.y;

  const centerX = bx + bw / 2;
  const scaleOriginY = placeBelow ? by : by + bh;
  const scale = 0.78 + 0.22 * popProgress;
  ctx.globalAlpha = Math.min(1, popProgress * 1.25);
  ctx.translate(centerX, scaleOriginY);
  ctx.scale(scale, scale);
  ctx.translate(-centerX, -scaleOriginY);

  const boilSeed = Math.round(tiles[0].seed + bw);
  const tailSide: 'top' | 'bottom' = placeBelow ? 'top' : 'bottom';
  ctx.fillStyle = 'rgba(38, 24, 16, 0.13)';
  traceSketchBubbleWithTail(ctx, bx + 4, by + 4, bw, bh, 12, boilSeed + 1, 0.9, cx + 4, tailSide);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 254, 248, 0.72)';
  traceSketchBubbleWithTail(ctx, bx, by, bw, bh, 12, boilSeed + 2, 1.05, cx, tailSide);
  ctx.fill();

  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.fillStyle = '#261810';
  const bubbleKey = `sb:${tiles.map((t) => t.id).sort().join(',')}:${text}`;
  const voiceSeed = Math.round(tiles[0].seed || 0);
  if (isSingleEmoji) {
    const emojiReveal = advanceDialogueReveal(bubbleKey, [text], [false], voiceSeed);
    const ep = Math.min(1, emojiReveal.elapsed / 0.32);
    const ee = 1 - Math.pow(1 - ep, 3);
    ctx.save();
    ctx.globalAlpha *= ee;
    ctx.translate(bx + bw / 2, by + bh / 2 + 1 + (1 - ee) * 4);
    const es = 0.72 + 0.28 * ee;
    ctx.scale(es, es);
    ctx.font = '700 24px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  } else {
    const revealEntry = advanceRichDialogueReveal(bubbleKey, wrappedLines, voiceSeed);
    const startY =
      by + bh / 2 - ((wrappedLines.length - 1) * lineH) / 2 + (wrappedLines.length > 1 ? 1 : 2);
    drawRichLinesTyped(ctx, wrappedLines, bx + bw / 2, startY, lineH, 17, revealEntry, boilSeed);
  }

  ctx.restore();
}

export function drawQLetterCaption(
  ctx: CanvasRenderingContext2D,
  tile: LetterTile,
  cfg: WorldConfig,
  isDragging = false
) {
  const cx = tile.vx + cfg.tileSize / 2;
  const cy = tile.vy - tile.z + cfg.tileSize + cfg.tileDepth + 13;

  ctx.save();
  ctx.globalAlpha = isDragging ? 0.5 : 0.85;
  ctx.font = '700 12px "Fuzzy Bubbles", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(255, 254, 248, 0.92)';
  ctx.strokeText('đây là chữ q', cx, cy);
  ctx.fillStyle = 'rgba(38, 24, 16, 0.85)';
  ctx.fillText('đây là chữ q', cx, cy);
  ctx.restore();
}

export interface HintChoiceRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function drawHintAskBubble(
  ctx: CanvasRenderingContext2D,
  tile: LetterTile,
  cfg: WorldConfig,
  questionText: string,
  popProgress: number,
  hoveredChoice: 'yes' | 'no' | null,
  time = 0,
  minTopY = 12
): { yesRect: HintChoiceRect; noRect: HintChoiceRect } | null {
  if (popProgress <= 0.01) return null;

  const minX = tile.vx;
  const maxX = tile.vx + cfg.tileSize;
  const minY = tile.vy - tile.z;
  const cx = (minX + maxX) / 2;
  const gentleBob = Math.sin(time * 2.6) * 1.8;
  const bottomY = minY - 14 + gentleBob;

  ctx.save();
  const questionRuns = parseBoldRuns(questionText);
  const textW = measureRichLine(ctx, questionRuns, 17);
  const bw = Math.max(210, textW + 30);
  const btnW = 72;
  const btnH = 26;
  const btnGap = 14;
  const bh = 74;

  const clampedCx = Math.max(bw / 2 + 16, Math.min(cfg.worldWidth - bw / 2 - 16, cx));
  const bx = clampedCx - bw / 2;
  const desiredBy = Math.max(minTopY, bottomY - bh - 12);
  const by = resolveBubbleY(bx, desiredBy, bw, bh, minTopY);

  const scale = 0.78 + 0.22 * popProgress;
  ctx.globalAlpha = Math.min(1, popProgress * 1.25);
  ctx.translate(clampedCx, by + bh);
  ctx.scale(scale, scale);
  ctx.translate(-clampedCx, -(by + bh));

  const hintSeed = tile.seed + 521;
  // Bubble shadow
  ctx.fillStyle = 'rgba(38, 24, 16, 0.13)';
  traceSketchBubbleWithTail(ctx, bx + 4, by + 4, bw, bh, 12, hintSeed + 1, 0.9, cx + 4, 'bottom');
  ctx.fill();

  // Bubble face
  ctx.fillStyle = 'rgba(255, 254, 248, 0.72)';
  traceSketchBubbleWithTail(ctx, bx, by, bw, bh, 12, hintSeed + 2, 1.05, cx, 'bottom');
  ctx.fill();

  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Single-line question text with intro-like gradual reveal
  ctx.fillStyle = '#261810';
  const askKey = `ask:${tile.id}:${questionText}`;
  const askReveal = advanceRichDialogueReveal(askKey, [questionRuns], Math.round(tile.seed || 0));
  drawRichLinesTyped(ctx, [questionRuns], bx + bw / 2, by + 22, 22, 17, askReveal, hintSeed);

  // Yes / No crisp hand-drawn rectangular choice buttons
  const totalBtnsW = btnW * 2 + btnGap;
  const startBtnX = bx + (bw - totalBtnsW) / 2;
  const btnY = by + 39;
  const yesRect: HintChoiceRect = { x: startBtnX, y: btnY, w: btnW, h: btnH };
  const noRect: HintChoiceRect = { x: startBtnX + btnW + btnGap, y: btnY, w: btnW, h: btnH };

  const drawBtn = (rect: HintChoiceRect, label: string, active: boolean, isPrimary: boolean, bSeed: number) => {
    const lift = active ? -1.5 : 0;
    ctx.fillStyle = 'rgba(38, 24, 16, 0.18)';
    traceSketchRoundRect(ctx, rect.x + 2, rect.y + 2.5, rect.w, rect.h, 6, bSeed + 1, 0.85);
    ctx.fill();

    ctx.fillStyle = isPrimary
      ? active
        ? '#38251a'
        : '#261810'
      : active
        ? '#f6f4e8'
        : 'rgba(255, 254, 248, 0.82)';
    traceSketchRoundRect(ctx, rect.x, rect.y + lift, rect.w, rect.h, 6, bSeed + 2, 0.95);
    ctx.fill();

    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = '700 15px "Mynerve", cursive';
    ctx.fillStyle = isPrimary ? '#fffef8' : '#261810';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + lift + rect.h / 2 + 0.5);
  };

  drawBtn(yesRect, 'có', hoveredChoice === 'yes', true, hintSeed + 31);
  drawBtn(noRect, 'không', hoveredChoice === 'no', false, hintSeed + 41);

  ctx.restore();
  return { yesRect, noRect };
}

export function drawRewindOverlay(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  phase: 'slowmo' | 'rewind',
  progress: number,
  timeSec: number
) {
  ctx.save();

  // Subtle slow-motion / VHS rewind tint and scanlines
  const tintAlpha = phase === 'slowmo' ? 0.08 * progress : 0.12;
  ctx.fillStyle = `rgba(38, 24, 16, ${tintAlpha})`;
  ctx.fillRect(0, 0, viewW, viewH);

  if (phase === 'rewind') {
    ctx.strokeStyle = 'rgba(255, 254, 248, 0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const y = ((timeSec * 220 + i * 110) % viewH);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(viewW, y);
      ctx.stroke();
    }
  }

  // Crisp hand-drawn "↺ 5s" rewind icon badge
  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const cx = viewW / 2 + (boilOn ? (boil === 1 ? 0.9 : boil === 2 ? -0.9 : 0) : 0);
  const cy = 62 + (boilOn ? (boil === 1 ? -0.8 : boil === 2 ? 0.8 : 0) : 0);
  const radius = 30;

  ctx.fillStyle = 'rgba(38, 24, 16, 0.22)';
  ctx.beginPath();
  ctx.arc(cx + 3, cy + 3, radius + 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fffef8';
  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Counter-clockwise rewind arc + arrowhead around "5s"
  const spin = phase === 'slowmo' ? -progress * 0.45 : -progress * Math.PI * 3.2;
  const r = 19;
  const arcStart = spin - Math.PI * 0.35;
  const arcEnd = spin + Math.PI * 1.15;

  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, arcStart, arcEnd, true);
  ctx.stroke();

  // Arrowhead at arcEnd pointing counter-clockwise
  const ax = cx + Math.cos(arcEnd) * r;
  const ay = cy + Math.sin(arcEnd) * r;
  const tangentAngle = arcEnd - Math.PI / 2;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - Math.cos(tangentAngle - 0.55) * 7, ay - Math.sin(tangentAngle - 0.55) * 7);
  ctx.moveTo(ax, ay);
  ctx.lineTo(ax - Math.cos(tangentAngle + 0.55) * 7, ay - Math.sin(tangentAngle + 0.55) * 7);
  ctx.stroke();

  // "5s" inside the rewind circle (Mansalva for digit "5")
  ctx.fillStyle = '#261810';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  drawTextWithDigitFont(
    ctx,
    '5s',
    cx,
    cy + 1,
    '700 15px "Mynerve", cursive',
    '400 15px "Mansalva", "Mynerve", cursive',
    'center'
  );

  // Small double-chevron rewind indicator beside the badge
  const pulse = 0.55 + 0.45 * Math.sin(timeSec * 12);
  ctx.globalAlpha = phase === 'rewind' ? 1 : pulse;
  ctx.font = '700 18px "Mynerve", cursive';
  ctx.fillText('«', cx - radius - 18, cy + 1);

  ctx.restore();
}

export interface TuCardSpec {
  rank: string;
  suit: '♠' | '♥' | '♦' | '♣';
  dx: number;
  dy: number;
  angle: number;
  seed: number;
}

export interface QuatShoutBubble {
  id: number;
  text: string;
  offsetX: number;
  offsetY: number;
  tilt: number;
  age: number;
  duration: number;
  seed: number;
}

function drawSpadePath(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.56);
  ctx.bezierCurveTo(
    cx + size * 0.68,
    cy - size * 0.05,
    cx + size * 0.52,
    cy + size * 0.42,
    cx + size * 0.08,
    cy + size * 0.22
  );
  ctx.lineTo(cx + size * 0.16, cy + size * 0.54);
  ctx.lineTo(cx - size * 0.16, cy + size * 0.54);
  ctx.lineTo(cx - size * 0.08, cy + size * 0.22);
  ctx.bezierCurveTo(
    cx - size * 0.52,
    cy + size * 0.42,
    cx - size * 0.68,
    cy - size * 0.05,
    cx,
    cy - size * 0.56
  );
  ctx.closePath();
}

export function drawAtAceOfSpades(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  progress: number,
  time: number
) {
  if (progress <= 0.02 || tiles.length === 0) return;
  const baseTiles = tiles.filter((t) => t.char !== '´');
  const refTiles = baseTiles.length > 0 ? baseTiles : tiles;
  const minX = Math.min(...refTiles.map((t) => t.vx));
  const maxX = Math.max(...refTiles.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...refTiles.map((t) => t.vy));
  const maxY = Math.max(...refTiles.map((t) => t.vy)) + cfg.tileSize + cfg.tileDepth;

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2 - 4 + Math.sin(time * 2.4) * 2 * progress;
  const cardW = 90;
  const cardH = 128;
  const s = 0.55 + 0.45 * progress;

  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const aceTilt = boilOn ? (boil === 1 ? 0.022 : boil === 2 ? -0.022 : 0) : 0;

  ctx.save();
  ctx.globalAlpha = Math.min(1, progress * 1.15);
  ctx.translate(cx, cy);
  ctx.rotate(-0.04 * progress + aceTilt);
  ctx.scale(s, s);

  // Drop shadow
  ctx.fillStyle = 'rgba(38, 24, 16, 0.2)';
  traceSketchRoundRect(ctx, -cardW / 2 + 4, -cardH / 2 + 6, cardW, cardH, 8, 801, 0.9);
  ctx.fill();

  // Card body
  ctx.fillStyle = '#fffef8';
  traceSketchRoundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 8, 802, 1.05);
  ctx.fill();
  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  // Inner sketch frame
  ctx.strokeStyle = 'rgba(38, 24, 16, 0.35)';
  ctx.lineWidth = 1.1;
  sketchRect(ctx, -cardW / 2 + 6, -cardH / 2 + 6, cardW - 12, cardH - 12, 811, 0.9, false);

  // Corner indices (top-left & rotated bottom-right)
  const drawCorner = () => {
    ctx.fillStyle = '#261810';
    ctx.font = '700 18px "Mynerve", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A', -cardW / 2 + 15, -cardH / 2 + 17);
    ctx.font = '700 14px "Mynerve", cursive';
    ctx.fillText('♠', -cardW / 2 + 15, -cardH / 2 + 33);
  };
  drawCorner();
  ctx.save();
  ctx.rotate(Math.PI);
  drawCorner();
  ctx.restore();

  // Large Ace of Spades center pip
  ctx.fillStyle = '#261810';
  drawSpadePath(ctx, 0, 2, 46);
  ctx.fill();
  ctx.strokeStyle = '#fffef8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.quadraticCurveTo(-12, 2, -8, 10);
  ctx.stroke();

  ctx.restore();
}

export function drawToSpiderwebs(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  cfg: WorldConfig,
  progress: number,
  time: number
) {
  if (progress <= 0.01) return;
  const eased = 1 - Math.pow(1 - Math.min(1, progress), 2.2);

  ctx.save();
  ctx.beginPath();
  // Clip across all playable interiors: Rooms 1..4 and Hallways 1..3
  ctx.rect(cfg.roomLeft, cfg.room1Top, cfg.roomRight - cfg.roomLeft, cfg.room1Bottom - cfg.room1Top);
  ctx.rect(cfg.passageLeft, cfg.room1Bottom, cfg.passageRight - cfg.passageLeft, cfg.room2Top - cfg.room1Bottom);
  ctx.rect(cfg.roomLeft, cfg.room2Top, cfg.roomRight - cfg.roomLeft, cfg.room2Bottom - cfg.room2Top);
  ctx.rect(cfg.passageLeft, cfg.room2Bottom, cfg.passageRight - cfg.passageLeft, cfg.room3Top - cfg.room2Bottom);
  ctx.rect(cfg.roomLeft, cfg.room3Top, cfg.roomRight - cfg.roomLeft, cfg.room3Bottom - cfg.room3Top);
  ctx.rect(cfg.passageLeft, cfg.room3Bottom, cfg.passageRight - cfg.passageLeft, cfg.room4Top - cfg.room3Bottom);
  ctx.rect(cfg.roomLeft, cfg.room4Top, cfg.roomRight - cfg.roomLeft, cfg.room4Bottom - cfg.room4Top);
  ctx.rect(cfg.passageLeft, cfg.room4Bottom, cfg.passageRight - cfg.passageLeft, cfg.room5Top - cfg.room4Bottom);
  ctx.rect(cfg.roomLeft, cfg.room5Top, cfg.roomRight - cfg.roomLeft, cfg.room5Bottom - cfg.room5Top);
  ctx.clip();

  const rayCount = 28;
  const maxReach = 2400 * eased;
  const ends: { x: number; y: number }[] = [];

  ctx.strokeStyle = `rgba(38, 24, 16, ${0.42 * Math.min(1, progress * 1.2)})`;
  ctx.lineWidth = 1.5;
  ctx.lineCap = 'round';

  for (let i = 0; i < rayCount; i++) {
    const jitter = (seededRand(700 + i)() - 0.5) * 0.12;
    const ang = (Math.PI * 2 * i) / rayCount + jitter + Math.sin(time * 1.5 + i) * 0.012;
    const ex = originX + Math.cos(ang) * maxReach;
    const ey = originY + Math.sin(ang) * maxReach;
    ends.push({ x: Math.cos(ang), y: Math.sin(ang) });

    ctx.beginPath();
    ctx.moveTo(originX, originY);
    const mx = (originX + ex) / 2 + Math.cos(ang + Math.PI / 2) * 10;
    const my = (originY + ey) / 2 + Math.sin(ang + Math.PI / 2) * 10;
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  // Concentric curved web rings expanding across all rooms from "tơ"
  const ringRadii = [58, 118, 195, 290, 410, 560, 740, 950, 1190, 1460, 1760, 2090];
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = `rgba(38, 24, 16, ${0.32 * Math.min(1, progress * 1.2)})`;
  for (let rIdx = 0; rIdx < ringRadii.length; rIdx++) {
    const r = ringRadii[rIdx] * eased;
    if (r < 12) continue;
    ctx.beginPath();
    for (let i = 0; i < rayCount; i++) {
      const a0 = ends[i];
      const a1 = ends[(i + 1) % rayCount];
      const x0 = originX + a0.x * r;
      const y0 = originY + a0.y * r;
      const x1 = originX + a1.x * r;
      const y1 = originY + a1.y * r;
      const sag = 0.86 + Math.sin(time * 2.2 + rIdx + i * 0.4) * 0.025;
      const cx = originX + ((a0.x + a1.x) / 2) * r * sag;
      const cy = originY + ((a0.y + a1.y) / 2) * r * sag;
      if (i === 0) ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
    }
    ctx.closePath();
    ctx.stroke();
  }

  ctx.restore();
}

export function drawTuPlayingCards(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  cards: TuCardSpec[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  progress: number,
  time: number
) {
  if (progress <= 0.01 || cards.length === 0) return;

  const cardW = 38;
  const cardH = 54;
  ctx.save();
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    const localP = Math.max(0, Math.min(1, progress * 1.35 - i * 0.02));
    if (localP <= 0.01) continue;
    const eased = 1 - Math.pow(1 - localP, 2.5);

    const targetX = Math.max(bounds.minX + 20, Math.min(bounds.maxX + 36, originX + c.dx));
    const targetY = Math.max(bounds.minY + 24, Math.min(bounds.maxY + 42, originY + c.dy));
    const cx = originX + (targetX - originX) * eased;
    const cy = originY + (targetY - originY) * eased + Math.sin(time * 2.1 + c.seed) * 1.2;

    const boilOn = isLineBoilEnabled();
    const boil = getLineBoilFrame();
    const cTilt = boilOn ? (boil === 1 ? 0.032 : boil === 2 ? -0.032 : 0) : 0;

    ctx.save();
    ctx.globalAlpha = Math.min(1, localP);
    ctx.translate(cx, cy);
    ctx.rotate(c.angle * eased + cTilt);
    ctx.scale(0.55 + 0.45 * eased, 0.55 + 0.45 * eased);

    ctx.fillStyle = 'rgba(38, 24, 16, 0.16)';
    traceSketchRoundRect(ctx, -cardW / 2 + 2.5, -cardH / 2 + 3, cardW, cardH, 5, c.seed + 11, 0.85);
    ctx.fill();

    ctx.fillStyle = '#fffef8';
    traceSketchRoundRect(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 5, c.seed + 12, 0.95);
    ctx.fill();
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.7;
    ctx.stroke();

    const isRedSuit = c.suit === '♥' || c.suit === '♦';
    ctx.fillStyle = isRedSuit ? '#b91c1c' : '#261810';
    ctx.font = /^[0-9]+$/.test(c.rank)
      ? '400 11px "Mansalva", "Mynerve", cursive'
      : '700 11px "Mynerve", cursive';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(c.rank, -cardW / 2 + 4, -cardH / 2 + 3);

    ctx.font = '700 20px "Mynerve", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.suit, 0, 4);

    ctx.restore();
  }
  ctx.restore();
}

function sampleRoundedRectPerimeter(
  halfW: number,
  halfH: number,
  t: number
): { x: number; y: number; nx: number; ny: number } {
  const ang = t * Math.PI * 2;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  // Superellipse (p = 3.2) keeps corners roomy and gives uniform spike spacing around wide boxes
  const p = 3.2;
  const exp = 2 / p;
  const x = Math.sign(ca) * Math.pow(Math.abs(ca), exp) * halfW;
  const y = Math.sign(sa) * Math.pow(Math.abs(sa), exp) * halfH;
  const nLen = Math.hypot(ca / Math.max(1, halfW), sa / Math.max(1, halfH)) || 1;
  return {
    x,
    y,
    nx: (ca / Math.max(1, halfW)) / nLen,
    ny: (sa / Math.max(1, halfH)) / nLen,
  };
}

function traceMangaShoutBubble(
  ctx: CanvasRenderingContext2D,
  coreW: number,
  coreH: number,
  seed: number,
  tailTargetLocal: { x: number; y: number } | null
) {
  const halfW = coreW / 2;
  const halfH = coreH / 2;
  const rand = seededRand(seed);
  const spikeCount = Math.max(14, Math.min(22, Math.round((coreW + coreH) / 24)));

  const tailAngle = tailTargetLocal
    ? Math.atan2(tailTargetLocal.y, tailTargetLocal.x)
    : Math.PI * 0.5;
  let bestTailIdx = -1;
  let bestAngDiff = Infinity;

  const tips: { x: number; y: number; nx: number; ny: number }[] = [];
  for (let i = 0; i < spikeCount; i++) {
    const jitterT = (rand() - 0.5) * (0.28 / spikeCount);
    const t = i / spikeCount + jitterT;
    const pt = sampleRoundedRectPerimeter(halfW, halfH, t);
    const ang = Math.atan2(pt.y, pt.x);
    let diff = Math.abs(ang - tailAngle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff < bestAngDiff) {
      bestAngDiff = diff;
      bestTailIdx = i;
    }

    const spikeLen = 10 + rand() * 8;
    tips.push({
      x: pt.x + pt.nx * spikeLen,
      y: pt.y + pt.ny * spikeLen,
      nx: pt.nx,
      ny: pt.ny,
    });
  }

  if (tailTargetLocal && bestTailIdx >= 0) {
    const tPt = tips[bestTailIdx];
    const dist = Math.hypot(tailTargetLocal.x - tPt.x, tailTargetLocal.y - tPt.y);
    const reach = Math.min(30, Math.max(16, dist * 0.45));
    const dx = tailTargetLocal.x - tPt.x;
    const dy = tailTargetLocal.y - tPt.y;
    const d = Math.hypot(dx, dy) || 1;
    tips[bestTailIdx] = {
      ...tPt,
      x: tPt.x + (dx / d) * reach,
      y: tPt.y + (dy / d) * reach,
    };
  }

  ctx.beginPath();
  ctx.moveTo(tips[0].x, tips[0].y);
  for (let i = 0; i < spikeCount; i++) {
    const a = tips[i];
    const b = tips[(i + 1) % spikeCount];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const avgNx = a.nx + b.nx;
    const avgNy = a.ny + b.ny;
    const nMag = Math.hypot(avgNx, avgNy) || 1;
    const isTailSide =
      tailTargetLocal && (i === bestTailIdx || (i + 1) % spikeCount === bestTailIdx);
    const scoopDepth = isTailSide ? 8.5 : 7.5 + rand() * 4.5;
    const cx = mx - (avgNx / nMag) * scoopDepth;
    const cy = my - (avgNy / nMag) * scoopDepth;
    ctx.quadraticCurveTo(cx, cy, b.x, b.y);
  }
  ctx.closePath();
}

export function drawQuatShoutBubbles(
  ctx: CanvasRenderingContext2D,
  bubbles: QuatShoutBubble[],
  anchorX: number,
  anchorY: number,
  worldWidth: number,
  time: number
) {
  if (bubbles.length === 0) return;

  ctx.save();
  for (const b of bubbles) {
    // Elastic comic pop-in (0 -> 0.24s) + gentle drift + clean shrink-pop exit
    const enterRaw = Math.min(1, b.age / 0.24);
    const exitDur = 0.28;
    const exitRaw =
      b.age > b.duration - exitDur
        ? Math.max(0, (b.duration - b.age) / exitDur)
        : 1;
    const alpha = Math.min(Math.min(1, b.age / 0.08), exitRaw);
    if (alpha <= 0.01) continue;

    // Back-out elastic overshoot for energetic comic punch
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const enterElastic =
      enterRaw >= 1
        ? 1
        : 1 + c3 * Math.pow(enterRaw - 1, 3) + c1 * Math.pow(enterRaw - 1, 2);
    const exitEase = exitRaw < 1 ? 0.62 + 0.38 * exitRaw : 1;
    const lifePulse = 1 + Math.sin((b.age * 9 + b.seed) * 0.9) * 0.014 * Math.max(0, 1 - b.age * 0.55);
    const popScale = Math.max(0.2, enterElastic * exitEase * lifePulse);

    ctx.save();
    ctx.font = '400 15.5px "Mansalva", "Mynerve", cursive';

    // Wrap long shouting phrases inside comic bubbles so text never spills past spikes
    const maxLineW = 290;
    const words = b.text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxLineW && cur) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);

    const maxTextW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const lineH = 20;
    const coreW = Math.max(165, maxTextW + 40);
    const coreH = Math.max(46, lines.length * lineH + 26);

    const riseY = Math.pow(Math.min(1, b.age / b.duration), 0.72) * 16;
    const rawCx = anchorX + b.offsetX;
    const padX = coreW * 0.55 + 26;
    const clampedCx = Math.max(padX, Math.min(worldWidth - padX, rawCx));
    const cy = Math.max(54, anchorY + b.offsetY - riseY);

    const settleTilt = b.tilt * (1 + (1 - enterRaw) * 0.45);
    const tailLocal = {
      x: anchorX - clampedCx,
      y: anchorY - cy,
    };

    ctx.globalAlpha = alpha;
    ctx.translate(clampedCx, cy);
    ctx.rotate(settleTilt);
    ctx.scale(popScale, popScale);

    // Soft manga offset ink shadow
    ctx.save();
    ctx.translate(4, 5);
    ctx.fillStyle = 'rgba(38, 24, 16, 0.2)';
    traceMangaShoutBubble(ctx, coreW, coreH, b.seed, tailLocal);
    ctx.fill();
    ctx.restore();

    // Semi-transparent comic burst balloon + bold ink border
    ctx.fillStyle = 'rgba(255, 254, 248, 0.74)';
    traceMangaShoutBubble(ctx, coreW, coreH, b.seed, tailLocal);
    ctx.fill();
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Animated comic impact speed ticks radiating around the burst
    const tickRand = seededRand(b.seed + 77);
    const tickCount = 6;
    const tickPulse = 0.85 + 0.35 * Math.sin(time * 10 + b.seed);
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < tickCount; i++) {
      const t = (i + tickRand() * 0.5) / tickCount;
      const pt = sampleRoundedRectPerimeter(coreW * 0.5, coreH * 0.5, t);
      const r0 = 18 + tickRand() * 6;
      const len = (7 + tickRand() * 7) * tickPulse;
      ctx.beginPath();
      ctx.moveTo(pt.x + pt.nx * r0, pt.y + pt.ny * r0);
      ctx.lineTo(pt.x + pt.nx * (r0 + len), pt.y + pt.ny * (r0 + len));
      ctx.stroke();
    }

    // Draw steady bold comic text (supports multi-line & blurred "CỨT")
    ctx.textBaseline = 'middle';
    const censorWord = 'CỨT';
    const startY = -((lines.length - 1) * lineH) / 2 + 1;
    const baseShoutFont = '400 15.5px "Mansalva", "Mynerve", cursive';
    const numShoutFont = '400 15.5px "Mansalva", "Mynerve", cursive';
    lines.forEach((line, li) => {
      const ly = startY + li * lineH;
      const idx = line.indexOf(censorWord);
      if (idx !== -1) {
        const lineW = ctx.measureText(line).width;
        const before = line.slice(0, idx);
        const after = line.slice(idx + censorWord.length);
        const wBefore = ctx.measureText(before).width;
        const wCensor = ctx.measureText(censorWord).width;
        const startX = -lineW / 2;

        ctx.textAlign = 'left';
        ctx.fillStyle = '#261810';
        drawTextWithDigitFont(ctx, before, startX, ly, baseShoutFont, numShoutFont, 'left');

        const blurStamp = getBlurredCensorStamp(censorWord, baseShoutFont, wCensor);
        ctx.drawImage(
          blurStamp.canvas,
          startX + wBefore - blurStamp.pad,
          ly - blurStamp.halfH,
          blurStamp.w,
          blurStamp.h
        );

        if (after.length > 0) {
          ctx.fillStyle = '#261810';
          drawTextWithDigitFont(
            ctx,
            after,
            startX + wBefore + wCensor,
            ly,
            baseShoutFont,
            numShoutFont,
            'left'
          );
        }
      } else {
        ctx.fillStyle = '#261810';
        drawTextWithDigitFont(ctx, line, 0, ly, baseShoutFont, numShoutFont, 'center');
      }
    });

    ctx.restore();
  }
  ctx.restore();
}

const blurredCensorCache = new Map<
  string,
  { canvas: HTMLCanvasElement; pad: number; w: number; h: number; halfH: number }
>();

function getBlurredCensorStamp(word: string, font: string, wordW: number) {
  const key = `${font}|${word}`;
  const cached = blurredCensorCache.get(key);
  if (cached) return cached;

  const pad = 12;
  const w = Math.ceil(wordW + pad * 2);
  const h = 44;
  const dpr = 2;
  const canvas = document.createElement('canvas');
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  const bctx = canvas.getContext('2d');
  if (bctx) {
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.font = font;
    bctx.textAlign = 'left';
    bctx.textBaseline = 'middle';
    // Soft ink smudge offsets instead of runtime ctx.filter Gaussian blur readback
    bctx.fillStyle = 'rgba(38, 24, 16, 0.14)';
    const offsets = [
      [-3, -2],
      [3, -2],
      [-3, 2],
      [3, 2],
      [-4, 0],
      [4, 0],
      [0, -3],
      [0, 3],
      [-1.5, -1],
      [1.5, 1],
      [0, 0],
    ];
    for (const [ox, oy] of offsets) {
      bctx.fillText(word, pad + ox, h / 2 + oy);
    }
  }
  const entry = { canvas, pad, w, h, halfH: h / 2 };
  blurredCensorCache.set(key, entry);
  return entry;
}

export function drawFatUSacGroupShadow(
  ctx: CanvasRenderingContext2D,
  uTile: LetterTile,
  cfg: WorldConfig,
  fatProgress: number,
  isHovered: boolean
) {
  const { tileSize, tileDepth } = cfg;
  const hoverLift = isHovered ? 3 : 0;
  const lift = uTile.z + hoverLift;
  const shadowScale = Math.max(0.76, 1 - lift * 0.008);
  const fatX = 1 + fatProgress * 0.48;
  const fatY = 1 + fatProgress * 0.25;

  const sx = uTile.vx + tileSize / 2;
  const sy = uTile.vy + tileSize + tileDepth - 2 + lift * 0.25 + fatProgress * 6;

  ctx.save();
  ctx.fillStyle = 'rgba(38, 24, 16, 0.2)';
  ctx.beginPath();
  ctx.ellipse(
    sx,
    sy,
    tileSize * 0.52 * shadowScale * fatX,
    9.5 * shadowScale * fatY,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();
  ctx.restore();
}

export function drawFatUSacGroup(
  ctx: CanvasRenderingContext2D,
  uTile: LetterTile,
  toneTile: LetterTile,
  cfg: WorldConfig,
  fatProgress: number,
  isHovered: boolean,
  scorchIntensity = 0,
  scorchDirX = 0,
  scorchDirY = 0
) {
  const { tileSize, tileDepth } = cfg;
  const hoverLift = isHovered ? 3 : 0;
  const topY = toneTile.vy - uTile.z - hoverLift;
  const botFaceY = uTile.vy - uTile.z - hoverLift + tileSize;
  const baseFaceH = Math.max(tileSize, botFaceY - topY);

  const cx = uTile.vx + tileSize / 2;
  const cy = topY + baseFaceH / 2;

  const swellW = tileSize * (1 + fatProgress * 0.48);
  const swellH = baseFaceH * (1 + fatProgress * 0.16);
  const gx = cx - swellW / 2;
  const gy = cy - swellH / 2;
  const roundR = Math.min(swellW, swellH) * 0.47 * fatProgress;

  ctx.save();

  const burnT = Math.max(0, Math.min(1, scorchIntensity));
  const lerpBurn = (a: number, b: number) => Math.round(a + (b - a) * burnT);
  let inkStroke: string | CanvasGradient = '#261810';
  let hatchInk = 'rgba(38, 24, 16, 0.36)';
  if (burnT > 0.01) {
    const dLen = Math.hypot(scorchDirX, scorchDirY) || 1;
    const ux = scorchDirX / dLen;
    const uy = scorchDirY / dLen;
    const span = swellW * 0.6;
    const grad = ctx.createLinearGradient(
      cx + ux * span,
      cy + uy * span,
      cx - ux * span,
      cy - uy * span
    );
    grad.addColorStop(0, `rgb(${lerpBurn(38, 238)}, ${lerpBurn(24, 118)}, ${lerpBurn(16, 16)})`);
    grad.addColorStop(0.5, `rgb(${lerpBurn(38, 198)}, ${lerpBurn(24, 42)}, ${lerpBurn(16, 16)})`);
    grad.addColorStop(1, `rgb(${lerpBurn(38, 38)}, ${lerpBurn(24, 22)}, ${lerpBurn(16, 18)})`);
    inkStroke = grad;
    hatchInk = `rgba(${lerpBurn(38, 214)}, ${lerpBurn(24, 74)}, ${lerpBurn(16, 16)}, 0.52)`;
  }

  // Unified chubby 2.5D hatched skirt (white stays white; only ink & hatch lines burn)
  ctx.save();
  traceSketchRoundRect(ctx, gx, gy + tileDepth, swellW, swellH, roundR, uTile.seed + 601, 1.05);
  ctx.fillStyle = '#fffef8';
  ctx.fill();
  ctx.clip();
  drawHatchRect(
    ctx,
    gx,
    gy + swellH * 0.55,
    swellW,
    swellH * 0.45 + tileDepth,
    6,
    uTile.seed + 50,
    hatchInk
  );
  ctx.restore();

  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = 2.1;
  traceSketchRoundRect(ctx, gx, gy + tileDepth, swellW, swellH, roundR, uTile.seed + 601, 1.05);
  ctx.stroke();

  // Unified chubby white face
  ctx.fillStyle = '#fffef8';
  traceSketchRoundRect(ctx, gx, gy, swellW, swellH, roundR, uTile.seed + 602, 1.1);
  ctx.fill();
  ctx.strokeStyle = inkStroke;
  ctx.lineWidth = isHovered ? 2.4 : 2.1;
  ctx.stroke();

  // Seam fades away as the two pieces fuse into one fat group
  const seamAlpha = Math.max(0, 1 - fatProgress * 2.2);
  if (seamAlpha > 0.02) {
    ctx.save();
    ctx.globalAlpha = seamAlpha;
    ctx.strokeStyle = inkStroke;
    ctx.lineWidth = 1.6;
    sketchLine(ctx, gx + 3, gy + swellH * 0.33, gx + swellW - 3, gy + swellH * 0.33, uTile.seed + 603, 0.9, false);
    ctx.restore();
  }

  // Glossy plump highlight arc
  if (fatProgress > 0.2) {
    ctx.strokeStyle =
      burnT > 0.01
        ? `rgba(${lerpBurn(38, 220)}, ${lerpBurn(24, 68)}, ${lerpBurn(16, 16)}, ${0.24 * fatProgress})`
        : `rgba(38, 24, 16, ${0.22 * fatProgress})`;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(
      gx + swellW * 0.33,
      gy + swellH * 0.27,
      swellW * 0.19,
      swellH * 0.14,
      -0.35,
      Math.PI * 1.05,
      Math.PI * 1.65
    );
    ctx.stroke();
  }

  // Unified chubby 'ú' glyph (both '´' and 'u' puff out together cleanly inside the group)
  const scaleLetterX = 1 + fatProgress * 0.34;
  const scaleLetterY = 1 + fatProgress * 0.16;
  const fatBoilOn = isLineBoilEnabled();
  const fatBoil = fatBoilOn ? getLineBoilFrame() : 0;
  const fatRand = fatBoilOn ? seededRand(uTile.seed + fatBoil * 79 + 611) : null;
  const fatDx = fatRand ? (fatRand() - 0.5) * 1.4 : 0;
  const fatDy = fatRand ? (fatRand() - 0.5) * 1.4 : 0;
  const fatRot = fatRand ? (fatRand() - 0.5) * 0.05 : 0;

  // Chubby acute accent mark extracted from 'á'
  const toneCy = gy + swellH * (0.1667 + fatProgress * 0.075);
  ctx.save();
  ctx.translate(cx + fatDx, toneCy + fatDy);
  if (fatRot !== 0) ctx.rotate(fatRot);
  ctx.scale(scaleLetterX, scaleLetterY);
  const letterInk = burnT > 0.01 ? inkStroke : '#261810';
  ctx.fillStyle = letterInk;
  ctx.strokeStyle = letterInk;
  ctx.lineJoin = 'round';
  ctx.font = '900 35px "Mynerve", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const mA = ctx.measureText('a');
  const mAc = ctx.measureText('á');
  const ascA = mA.actualBoundingBoxAscent || 16;
  const ascAc = mAc.actualBoundingBoxAscent || 26;
  if (ascAc > ascA + 3) {
    const markMidAboveBase = (ascAc + ascA + 1.5) / 2;
    const baseY = markMidAboveBase;
    const clipBot = baseY - ascA - 0.8;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-tileSize * 0.5, -26, tileSize, clipBot + 26);
    ctx.clip();
    if (fatProgress > 0.05) {
      ctx.lineWidth = 3.2 * fatProgress;
      ctx.strokeText('á', 0, baseY);
    }
    ctx.fillText('á', 0, baseY);
    ctx.restore();
  }
  ctx.restore();

  // Chubby 'u' body
  const uCy = gy + swellH * (0.6667 - fatProgress * 0.025);
  ctx.save();
  ctx.translate(cx + fatDx, uCy + fatDy);
  if (fatRot !== 0) ctx.rotate(fatRot);
  ctx.scale(scaleLetterX, scaleLetterY);
  ctx.fillStyle = letterInk;
  ctx.strokeStyle = letterInk;
  ctx.lineJoin = 'round';
  ctx.font = '900 35px "Mynerve", cursive';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (fatProgress > 0.05) {
    ctx.lineWidth = 3.4 * fatProgress;
    ctx.strokeText('u', 0, 1);
  }
  ctx.fillText('u', 0, 1);
  ctx.restore();

  ctx.restore();
}

export interface FireParticle {
  kind: 'flame' | 'smoke' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  seed: number;
  front: boolean;
}

export function drawOtFloorAndWallScorch(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  scorchAlpha: number,
  time: number
) {
  if (scorchAlpha <= 0.015 || tiles.length === 0) return;

  const baseTiles = tiles.filter((t) => !isToneChar(t.char));
  const refTiles = baseTiles.length > 0 ? baseTiles : tiles;
  const minX = Math.min(...refTiles.map((t) => t.vx));
  const maxX = Math.max(...refTiles.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...refTiles.map((t) => t.vy - t.z));
  const maxY = Math.max(...refTiles.map((t) => t.vy - t.z + getTileTotalHeight(t.char, cfg)));

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2 + 4;
  const radius = Math.max(175, (maxX - minX) * 1.45);
  const a = Math.max(0, Math.min(1, scorchAlpha));
  const pulse = 0.5 + 0.5 * Math.sin(time * 11.5);

  const makeFireInkGrad = (r: number) => {
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
    g.addColorStop(0, `rgba(234, ${Math.round(170 + pulse * 26)}, 14, ${0.95 * a})`);
    g.addColorStop(0.28, `rgba(249, ${Math.round(98 + pulse * 22)}, 16, ${0.88 * a})`);
    g.addColorStop(0.58, `rgba(216, 36, 18, ${0.72 * a})`);
    g.addColorStop(0.82, `rgba(48, 24, 16, ${0.42 * a})`);
    g.addColorStop(1, 'rgba(38, 24, 16, 0)');
    return g;
  };

  // 1. Floor burn effect: white floor stays white; floor ink grid lines + hand-drawn ember cracks burn red-orange-yellow-charcoal
  ctx.save();
  ctx.beginPath();
  ctx.rect(cfg.roomLeft, cfg.room1Top, cfg.roomRight - cfg.roomLeft, cfg.room1Bottom - cfg.room1Top);
  ctx.rect(cfg.passageLeft, cfg.room1Bottom, cfg.passageRight - cfg.passageLeft, cfg.room2Top - cfg.room1Bottom);
  ctx.rect(cfg.roomLeft, cfg.room2Top, cfg.roomRight - cfg.roomLeft, cfg.room2Bottom - cfg.room2Top);
  ctx.rect(cfg.passageLeft, cfg.room2Bottom, cfg.passageRight - cfg.passageLeft, cfg.room3Top - cfg.room2Bottom);
  ctx.rect(cfg.roomLeft, cfg.room3Top, cfg.roomRight - cfg.roomLeft, cfg.room3Bottom - cfg.room3Top);
  ctx.rect(cfg.passageLeft, cfg.room3Bottom, cfg.passageRight - cfg.passageLeft, cfg.room4Top - cfg.room3Bottom);
  ctx.rect(cfg.roomLeft, cfg.room4Top, cfg.roomRight - cfg.roomLeft, cfg.room4Bottom - cfg.room4Top);
  ctx.rect(cfg.passageLeft, cfg.room4Bottom, cfg.passageRight - cfg.passageLeft, cfg.room5Top - cfg.room4Bottom);
  ctx.rect(cfg.roomLeft, cfg.room5Top, cfg.roomRight - cfg.roomLeft, cfg.room5Bottom - cfg.room5Top);
  ctx.clip();

  const fireInk = makeFireInkGrad(radius);
  const cell = 64;

  // Glow the 64x64 paper grid lines near the fire just like the tile borders & letters
  ctx.strokeStyle = fireInk;
  ctx.lineWidth = 1.9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let gx = cfg.roomLeft + cell; gx < cfg.roomRight; gx += cell) {
    if (Math.abs(gx - cx) > radius) continue;
    ctx.moveTo(gx, Math.max(cfg.room1Top, cy - radius));
    ctx.lineTo(gx, Math.min(cfg.room5Bottom, cy + radius));
  }
  for (let gy = cfg.room1Top + cell; gy < cfg.room5Bottom; gy += cell) {
    if (Math.abs(gy - cy) > radius) continue;
    ctx.moveTo(Math.max(cfg.roomLeft, cx - radius), gy);
    ctx.lineTo(Math.min(cfg.roomRight, cx + radius), gy);
  }
  ctx.stroke();

  // Crisp hand-drawn burnt crackle lines & fine char hatching radiating on the floor around "ớt"
  const rand = seededRand(4129);
  ctx.strokeStyle = fireInk;
  for (let i = 0; i < 18; i++) {
    const ang = (Math.PI * 2 * i) / 18 + (rand() - 0.5) * 0.24;
    const r0 = 16 + rand() * 14;
    const len = 34 + rand() * 72;
    const rMid = r0 + len * 0.52;
    const rEnd = r0 + len;
    const wobbleAng = ang + (rand() - 0.5) * 0.28;

    const x0 = cx + Math.cos(ang) * r0;
    const y0 = cy + Math.sin(ang) * r0 * 0.78;
    const xm = cx + Math.cos(wobbleAng) * rMid;
    const ym = cy + Math.sin(wobbleAng) * rMid * 0.78;
    const x1 = cx + Math.cos(ang + (rand() - 0.5) * 0.22) * rEnd;
    const y1 = cy + Math.sin(ang + (rand() - 0.5) * 0.22) * rEnd * 0.78;

    ctx.lineWidth = 1.6 + rand() * 1.1;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(xm, ym);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    if (i % 2 === 0) {
      const bAng = ang + (rand() > 0.5 ? 0.55 : -0.55);
      const bLen = 14 + rand() * 24;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(xm, ym);
      ctx.lineTo(xm + Math.cos(bAng) * bLen, ym + Math.sin(bAng) * bLen * 0.78);
      ctx.stroke();
    }
  }

  // Crisp hand-drawn diagonal hatch ticks beneath "ớt" where heat is hottest
  ctx.lineWidth = 1.25;
  for (let i = 0; i < 22; i++) {
    const hx = cx + (rand() - 0.5) * (maxX - minX + 76);
    const hy = cy + (rand() - 0.5) * 58;
    const tick = 7 + rand() * 10;
    ctx.beginPath();
    ctx.moveTo(hx - tick * 0.5, hy + tick * 0.45);
    ctx.lineTo(hx + tick * 0.5, hy - tick * 0.45);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Wall burn effect: white wall body stays white; only wall hatch lines & ink edges burn red-orange-yellow-charcoal
  const wallThick = 14;
  const wallFaceH = 26;
  const wallZones: { x: number; y: number; w: number; h: number }[] = [
    { x: cfg.roomLeft - wallThick, y: cfg.room1Top - wallFaceH - wallThick, w: wallThick, h: cfg.room1Bottom - cfg.room1Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomRight, y: cfg.room1Top - wallFaceH - wallThick, w: wallThick, h: cfg.room1Bottom - cfg.room1Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomLeft, y: cfg.room1Top - wallFaceH - wallThick, w: cfg.roomRight - cfg.roomLeft, h: wallFaceH + wallThick },
    { x: cfg.roomLeft, y: cfg.room1Bottom, w: cfg.passageLeft - cfg.roomLeft, h: wallThick },
    { x: cfg.passageRight, y: cfg.room1Bottom, w: cfg.roomRight - cfg.passageRight, h: wallThick },
    { x: cfg.passageLeft - wallThick, y: cfg.room1Bottom + wallThick, w: wallThick, h: cfg.room2Top - cfg.room1Bottom - wallThick },
    { x: cfg.passageRight, y: cfg.room1Bottom + wallThick, w: wallThick, h: cfg.room2Top - cfg.room1Bottom - wallThick },
    { x: cfg.roomLeft - wallThick, y: cfg.room2Top - wallFaceH - wallThick, w: wallThick, h: cfg.room2Bottom - cfg.room2Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomRight, y: cfg.room2Top - wallFaceH - wallThick, w: wallThick, h: cfg.room2Bottom - cfg.room2Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomLeft, y: cfg.room2Top - wallFaceH - wallThick, w: cfg.passageLeft - cfg.roomLeft, h: wallFaceH + wallThick },
    { x: cfg.passageRight, y: cfg.room2Top - wallFaceH - wallThick, w: cfg.roomRight - cfg.passageRight, h: wallFaceH + wallThick },
    { x: cfg.roomLeft, y: cfg.room2Bottom, w: cfg.passageLeft - cfg.roomLeft, h: wallThick },
    { x: cfg.passageRight, y: cfg.room2Bottom, w: cfg.roomRight - cfg.passageRight, h: wallThick },
    { x: cfg.passageLeft - wallThick, y: cfg.room2Bottom + wallThick, w: wallThick, h: cfg.room3Top - cfg.room2Bottom - wallThick },
    { x: cfg.passageRight, y: cfg.room2Bottom + wallThick, w: wallThick, h: cfg.room3Top - cfg.room2Bottom - wallThick },
    { x: cfg.roomLeft - wallThick, y: cfg.room3Top - wallFaceH - wallThick, w: wallThick, h: cfg.room3Bottom - cfg.room3Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomRight, y: cfg.room3Top - wallFaceH - wallThick, w: wallThick, h: cfg.room3Bottom - cfg.room3Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomLeft, y: cfg.room3Top - wallFaceH - wallThick, w: cfg.passageLeft - cfg.roomLeft, h: wallFaceH + wallThick },
    { x: cfg.passageRight, y: cfg.room3Top - wallFaceH - wallThick, w: cfg.roomRight - cfg.passageRight, h: wallFaceH + wallThick },
    { x: cfg.roomLeft, y: cfg.room3Bottom, w: cfg.passageLeft - cfg.roomLeft, h: wallThick },
    { x: cfg.passageRight, y: cfg.room3Bottom, w: cfg.roomRight - cfg.passageRight, h: wallThick },
    { x: cfg.passageLeft - wallThick, y: cfg.room3Bottom + wallThick, w: wallThick, h: cfg.room4Top - cfg.room3Bottom - wallThick },
    { x: cfg.passageRight, y: cfg.room3Bottom + wallThick, w: wallThick, h: cfg.room4Top - cfg.room3Bottom - wallThick },
    { x: cfg.roomLeft - wallThick, y: cfg.room4Top - wallFaceH - wallThick, w: wallThick, h: cfg.room4Bottom - cfg.room4Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomRight, y: cfg.room4Top - wallFaceH - wallThick, w: wallThick, h: cfg.room4Bottom - cfg.room4Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomLeft, y: cfg.room4Top - wallFaceH - wallThick, w: cfg.passageLeft - cfg.roomLeft, h: wallFaceH + wallThick },
    { x: cfg.passageRight, y: cfg.room4Top - wallFaceH - wallThick, w: cfg.roomRight - cfg.passageRight, h: wallFaceH + wallThick },
    { x: cfg.roomLeft, y: cfg.room4Bottom, w: cfg.passageLeft - cfg.roomLeft, h: wallThick },
    { x: cfg.passageRight, y: cfg.room4Bottom, w: cfg.roomRight - cfg.passageRight, h: wallThick },
    { x: cfg.passageLeft - wallThick, y: cfg.room4Bottom + wallThick, w: wallThick, h: cfg.room5Top - cfg.room4Bottom - wallThick },
    { x: cfg.passageRight, y: cfg.room4Bottom + wallThick, w: wallThick, h: cfg.room5Top - cfg.room4Bottom - wallThick },
    { x: cfg.roomLeft - wallThick, y: cfg.room5Top - wallFaceH - wallThick, w: wallThick, h: cfg.room5Bottom - cfg.room5Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomRight, y: cfg.room5Top - wallFaceH - wallThick, w: wallThick, h: cfg.room5Bottom - cfg.room5Top + wallFaceH + wallThick * 2 },
    { x: cfg.roomLeft, y: cfg.room5Top - wallFaceH - wallThick, w: cfg.passageLeft - cfg.roomLeft, h: wallFaceH + wallThick },
    { x: cfg.passageRight, y: cfg.room5Top - wallFaceH - wallThick, w: cfg.roomRight - cfg.passageRight, h: wallFaceH + wallThick },
    { x: cfg.roomLeft, y: cfg.room5Bottom, w: cfg.roomRight - cfg.roomLeft, h: wallThick },
  ];

  const wallReach = 180;
  const wallFireGrad = makeFireInkGrad(wallReach);
  ctx.save();
  ctx.beginPath();
  for (const wz of wallZones) {
    ctx.rect(wz.x, wz.y, wz.w, wz.h);
  }
  ctx.clip();
  ctx.beginPath();
  ctx.arc(cx, cy - 8, wallReach, 0, Math.PI * 2);
  ctx.clip();

  // Fiery diagonal hatching inside wall strips
  ctx.strokeStyle = wallFireGrad;
  ctx.lineWidth = 1.6;
  const spacing = 7;
  const xStart = Math.floor((cx - wallReach) / spacing) * spacing;
  const xEnd = cx + wallReach;
  const yTop = cy - 8 - wallReach;
  const yBot = cy - 8 + wallReach;
  ctx.beginPath();
  for (let hx = xStart - wallReach * 2; hx <= xEnd + wallReach * 2; hx += spacing) {
    ctx.moveTo(hx, yBot);
    ctx.lineTo(hx + (yBot - yTop), yTop);
  }
  ctx.stroke();
  ctx.restore();

  // Burn wall ink outlines cleanly within circle without wall-rect clipping edges
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy - 8, wallReach, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = wallFireGrad;
  ctx.lineWidth = 2.2;
  for (const wz of wallZones) {
    if (
      wz.x + wz.w < cx - wallReach ||
      wz.x > cx + wallReach ||
      wz.y + wz.h < cy - wallReach ||
      wz.y > cy + wallReach
    ) {
      continue;
    }
    ctx.strokeRect(wz.x, wz.y, wz.w, wz.h);
  }
  ctx.restore();
}

export function drawOtFireEffect(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  particles: FireParticle[],
  cfg: WorldConfig,
  progress: number,
  time: number,
  layer: 'back' | 'front' = 'back'
) {
  if (progress <= 0.015 && particles.length === 0) return;

  const baseTiles = tiles.filter((t) => !isToneChar(t.char));
  const refTiles = baseTiles.length > 0 ? baseTiles : tiles;

  if (layer === 'back' && refTiles.length > 0 && progress > 0.015) {
    const minX = Math.min(...refTiles.map((t) => t.vx));
    const maxX = Math.max(...refTiles.map((t) => t.vx)) + cfg.tileSize;
    const minY = Math.min(...refTiles.map((t) => t.vy - t.z));
    const maxY = Math.max(...refTiles.map((t) => t.vy - t.z + getTileTotalHeight(t.char, cfg)));

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const w = maxX - minX;
    const flicker = 0.88 + 0.12 * Math.sin(time * 17) + 0.06 * Math.cos(time * 29);

    ctx.save();
    ctx.globalAlpha = Math.min(1, progress);

    // Volumetric atmospheric fire halo (additive blending via pre-baked sprite)
    const sprites = getOtFireSprites();
    ctx.globalCompositeOperation = 'lighter';
    const haloRx = w * 1.15 * flicker;
    const haloRy = (maxY - minY) * 1.2;
    ctx.drawImage(sprites.halo, cx - haloRx, cy - 12 - haloRy, haloRx * 2, haloRy * 2);

    // Base ember bed directly underneath and hugging the "ớt" letters
    const emberRx = w * 0.72;
    const emberRy = 22;
    ctx.drawImage(sprites.emberBed, cx - emberRx, maxY - 13 - emberRy, emberRx * 2, emberRy * 2);
    ctx.restore();
  }

  const sprites = getOtFireSprites();

  // 1. Dark smoke plumes (back layer only, drawn with normal blending)
  if (layer === 'back') {
    ctx.save();
    for (const p of particles) {
      if (p.kind !== 'smoke') continue;
      const t = Math.max(0, Math.min(1, p.age / p.life));
      const fade = Math.sin(t * Math.PI) * (1 - t * 0.35);
      if (fade <= 0.01) continue;
      const r = p.size * (0.7 + t * 1.35);
      ctx.globalAlpha = fade;
      ctx.drawImage(sprites.smoke, p.x - r, p.y - r, r * 2, r * 2);
    }
    ctx.restore();
  }

  // 2. Luminous additive volumetric flame puffs & sparks
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const p of particles) {
    if (p.kind === 'smoke') continue;
    if (layer === 'front' && !p.front) continue;
    if (layer === 'back' && p.front) continue;

    const t = Math.max(0, Math.min(1, p.age / p.life));
    if (t >= 1) continue;

    if (p.kind === 'flame') {
      const lifeEnv = t < 0.16 ? t / 0.16 : 1 - (t - 0.16) / 0.84;
      const r = p.size * (0.85 + Math.sin(t * Math.PI) * 0.35) * (1 - t * 0.35);
      if (r <= 1 || lifeEnv <= 0.01) continue;

      const stretchY = 1.38 + (1 - t) * 0.35;
      const swayTilt = Math.sin(time * 9 + p.seed) * 0.18;
      const sprite =
        t < 0.25 ? sprites.flameCore : t < 0.6 ? sprites.flameMid : sprites.flameTip;

      ctx.save();
      ctx.globalAlpha = lifeEnv;
      ctx.translate(p.x, p.y);
      ctx.rotate(swayTilt);
      ctx.scale(1, stretchY);
      ctx.drawImage(sprite, -r, -r, r * 2, r * 2);
      ctx.restore();
    } else if (p.kind === 'spark') {
      const alpha = (1 - t) * (t < 0.1 ? t / 0.1 : 1);
      if (alpha <= 0.02) continue;
      const tailX = p.x - p.vx * 0.032;
      const tailY = p.y - p.vy * 0.032;

      ctx.strokeStyle = t < 0.4 ? `rgba(255, 235, 130, ${alpha})` : `rgba(249, 115, 22, ${alpha})`;
      ctx.lineWidth = Math.max(0.8, p.size * (1 - t * 0.4));
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 248, 200, ${alpha})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.7, p.size * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function drawSpotlightOverlay(
  ctx: CanvasRenderingContext2D,
  worldWidth: number,
  cameraY: number,
  viewH: number,
  spotX: number,
  spotY: number,
  spotRadius: number,
  dimAlpha: number,
  time: number,
  coverBounds?: { left: number; top: number; width: number; height: number }
) {
  if (dimAlpha <= 0.01) return;
  const r = spotRadius + Math.sin(time * 2.1) * 3.5;
  const a = Math.max(0, Math.min(1, dimAlpha));

  const left = coverBounds?.left ?? -40;
  const top = coverBounds?.top ?? cameraY - 40;
  const width = coverBounds?.width ?? worldWidth + 80;
  const height = coverBounds?.height ?? viewH + 80;

  ctx.save();

  // 1. Full-viewport smooth radial darkness spotlight (zero harsh cutout edge)
  const outerR = r * 1.48;
  const maskGrad = ctx.createRadialGradient(spotX, spotY, r * 0.25, spotX, spotY, outerR);
  maskGrad.addColorStop(0, 'rgba(20, 12, 8, 0)');
  maskGrad.addColorStop(0.46, 'rgba(20, 12, 8, 0)');
  maskGrad.addColorStop(0.64, `rgba(20, 12, 8, ${0.18 * a})`);
  maskGrad.addColorStop(0.8, `rgba(20, 12, 8, ${0.56 * a})`);
  maskGrad.addColorStop(0.92, `rgba(20, 12, 8, ${0.8 * a})`);
  maskGrad.addColorStop(1, `rgba(20, 12, 8, ${0.88 * a})`);
  ctx.fillStyle = maskGrad;
  ctx.fillRect(left, top, width, height);

  // 2. Delicate theatrical top-down stage light cone onto "tác"
  const beamTopY = top - 20;
  const beamGrad = ctx.createLinearGradient(spotX, beamTopY, spotX, spotY + r * 0.7);
  beamGrad.addColorStop(0, `rgba(255, 254, 248, ${0.13 * a})`);
  beamGrad.addColorStop(0.65, `rgba(255, 254, 248, ${0.06 * a})`);
  beamGrad.addColorStop(1, 'rgba(255, 254, 248, 0)');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(spotX - r * 0.32, beamTopY);
  ctx.lineTo(spotX + r * 0.32, beamTopY);
  ctx.lineTo(spotX + r * 1.05, spotY + r * 0.55);
  ctx.lineTo(spotX - r * 1.05, spotY + r * 0.55);
  ctx.closePath();
  ctx.fill();

  // 3. Soft bright halo lift centered directly over the illuminated word
  const glowGrad = ctx.createRadialGradient(spotX, spotY, 8, spotX, spotY, r * 0.9);
  glowGrad.addColorStop(0, `rgba(255, 254, 248, ${0.12 * a})`);
  glowGrad.addColorStop(0.65, `rgba(255, 254, 248, ${0.04 * a})`);
  glowGrad.addColorStop(1, 'rgba(255, 254, 248, 0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(spotX, spotY, r * 0.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawPagedDialogueBubble(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  text: string,
  step: number,
  totalSteps: number,
  popProgress: number,
  hoveredArrow: 'prev' | 'next' | null,
  time = 0,
  allowNextOnLast = false,
  minTopY = 12,
  customFont?: string
): { prevRect: HintChoiceRect; nextRect: HintChoiceRect } | null {
  if (tiles.length === 0 || popProgress <= 0.01) return null;

  const minX = Math.min(...tiles.map((t) => t.vx));
  const maxX = Math.max(...tiles.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...tiles.map((t) => t.vy - t.z));

  const cx = (minX + maxX) / 2;
  const gentleBob = Math.sin(time * 2.6) * 1.8;
  const bottomY = minY - 14 + gentleBob;

  ctx.save();
  const arrowW = 28;
  const arrowH = 26;
  const sideGap = 10;
  const padX = 12;
  const maxTextW = Math.min(460, cfg.worldWidth - 140);
  const useCustom = Boolean(customFont);
  const fontSize = useCustom ? 19 : 16.5;
  const lineH = useCustom ? 26 : 22;

  let wrappedCustomLines: string[] = [];
  let dialogueRuns: RichTextRun[] = [];
  let wrappedRichLines: RichTextRun[][] = [];
  let textW = 0;

  if (useCustom && customFont) {
    ctx.font = `400 ${fontSize}px ${customFont}`;
    const words = text.split(' ');
    let cur = '';
    for (const w of words) {
      const cand = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(cand).width <= maxTextW || !cur) {
        cur = cand;
      } else {
        wrappedCustomLines.push(cur);
        cur = w;
      }
    }
    if (cur) wrappedCustomLines.push(cur);
    textW = Math.max(...wrappedCustomLines.map((l) => ctx.measureText(l).width));
  } else {
    dialogueRuns = parseBoldRuns(text);
    wrappedRichLines = wrapRichRuns(ctx, dialogueRuns, fontSize, maxTextW);
    textW = Math.max(...wrappedRichLines.map((l) => measureRichLine(ctx, l, fontSize)));
  }

  const lineCount = useCustom ? wrappedCustomLines.length : wrappedRichLines.length;
  const bw = Math.max(210, padX * 2 + arrowW * 2 + sideGap * 2 + textW);
  const bh = Math.max(46, lineCount * lineH + (lineCount > 1 ? 22 : 24));

  const clampedCx = Math.max(bw / 2 + 14, Math.min(cfg.worldWidth - bw / 2 - 14, cx));
  const bx = clampedCx - bw / 2;
  const desiredBy = Math.max(minTopY, bottomY - bh - 12);
  const by = resolveBubbleY(bx, desiredBy, bw, bh, minTopY);

  const scale = 0.78 + 0.22 * popProgress;
  ctx.globalAlpha = Math.min(1, popProgress * 1.25);
  ctx.translate(clampedCx, by + bh);
  ctx.scale(scale, scale);
  ctx.translate(-clampedCx, -(by + bh));

  const dlgSeed = Math.round(tiles[0].seed + bw + 333);
  // Drop shadow
  ctx.fillStyle = 'rgba(38, 24, 16, 0.14)';
  traceSketchBubbleWithTail(ctx, bx + 4, by + 4, bw, bh, 12, dlgSeed + 1, 0.9, cx + 4, 'bottom');
  ctx.fill();

  // Bubble fill & tail
  ctx.fillStyle = 'rgba(255, 254, 248, 0.72)';
  traceSketchBubbleWithTail(ctx, bx, by, bw, bh, 12, dlgSeed + 2, 1.1, cx, 'bottom');
  ctx.fill();

  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Previous / Next clickable arrow buttons flanking the text
  const arrowY = by + (bh - arrowH) / 2;
  const prevRect: HintChoiceRect = { x: bx + padX, y: arrowY, w: arrowW, h: arrowH };
  const nextRect: HintChoiceRect = { x: bx + bw - padX - arrowW, y: arrowY, w: arrowW, h: arrowH };

  const canPrev = step > 0;
  const canNext = allowNextOnLast ? step < totalSteps : step < totalSteps - 1;

  const drawArrowBtn = (
    rect: HintChoiceRect,
    dir: 'prev' | 'next',
    enabled: boolean,
    hovered: boolean,
    aSeed: number
  ) => {
    ctx.save();
    ctx.globalAlpha *= enabled ? 1 : 0.28;
    const lift = enabled && hovered ? -1.2 : 0;

    ctx.fillStyle = enabled && hovered ? '#261810' : 'rgba(255, 254, 248, 0.82)';
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.7;
    traceSketchRoundRect(ctx, rect.x, rect.y + lift, rect.w, rect.h, 7, aSeed, 0.95);
    ctx.fill();
    ctx.stroke();

    const acx = rect.x + rect.w / 2;
    const acy = rect.y + lift + rect.h / 2;
    ctx.strokeStyle = enabled && hovered ? '#fffef8' : '#261810';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (dir === 'prev') {
      sketchLine(ctx, acx + 2.5, acy - 5, acx - 3, acy, aSeed + 2, 0.55, false);
      sketchLine(ctx, acx - 3, acy, acx + 2.5, acy + 5, aSeed + 3, 0.55, false);
    } else {
      sketchLine(ctx, acx - 2.5, acy - 5, acx + 3, acy, aSeed + 2, 0.55, false);
      sketchLine(ctx, acx + 3, acy, acx - 2.5, acy + 5, aSeed + 3, 0.55, false);
    }
    ctx.restore();
  };

  drawArrowBtn(prevRect, 'prev', canPrev, hoveredArrow === 'prev', dlgSeed + 41);
  drawArrowBtn(nextRect, 'next', canNext, hoveredArrow === 'next', dlgSeed + 51);

  // Dialogue text centered between the two arrows with intro-like gradual reveal
  ctx.fillStyle = '#261810';
  const startY = by + bh / 2 - ((lineCount - 1) * lineH) / 2 + 1;
  const pagedKey = `paged:${tiles.map((t) => t.id).sort().join(',')}:${step}:${text}`;
  const pagedVoiceSeed = Math.round((tiles[0].seed || 0) + step * 7);
  if (useCustom && customFont) {
    const customExisting = dialogueRevealMap.get(pagedKey);
    const customEntry = customExisting
      ? advanceDialogueReveal(pagedKey, customExisting.graphemes, customExisting.boldFlags, pagedVoiceSeed)
      : (() => {
          const gs: string[] = [];
          const bf: boolean[] = [];
          for (const line of wrappedCustomLines) {
            for (const g of segmentDialogueGraphemes(line)) {
              gs.push(g);
              bf.push(true);
            }
          }
          return advanceDialogueReveal(pagedKey, gs, bf, pagedVoiceSeed);
        })();
    drawCustomLinesTyped(
      ctx,
      wrappedCustomLines,
      bx + bw / 2,
      startY,
      lineH,
      fontSize,
      customFont,
      customEntry,
      dlgSeed
    );
  } else {
    const pagedReveal = advanceRichDialogueReveal(pagedKey, wrappedRichLines, pagedVoiceSeed);
    drawRichLinesTyped(
      ctx,
      wrappedRichLines,
      bx + bw / 2,
      startY,
      lineH,
      fontSize,
      pagedReveal,
      dlgSeed
    );
  }

  ctx.restore();
  return { prevRect, nextRect };
}

export function drawChoiceDialogueBubble(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  text: string,
  popProgress: number,
  hoveredControl: 'prev' | 'yes' | 'no' | null,
  time = 0,
  minTopY = 12
): { prevRect: HintChoiceRect; yesRect: HintChoiceRect; noRect: HintChoiceRect } | null {
  if (tiles.length === 0 || popProgress <= 0.01) return null;

  const minX = Math.min(...tiles.map((t) => t.vx));
  const maxX = Math.max(...tiles.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...tiles.map((t) => t.vy - t.z));

  const cx = (minX + maxX) / 2;
  const gentleBob = Math.sin(time * 2.6) * 1.8;
  const bottomY = minY - 14 + gentleBob;

  ctx.save();
  const runs = parseBoldRuns(text);
  const wrappedLines = wrapRichRuns(ctx, runs, 16.5, 340);
  const textW = Math.max(...wrappedLines.map((l) => measureRichLine(ctx, l, 16.5)));
  const lineH = 22;

  const arrowW = 28;
  const arrowH = 26;
  const padX = 12;
  const sideGap = 10;
  const bw = Math.max(260, padX * 2 + arrowW + sideGap + textW + sideGap);
  const btnW = 78;
  const btnH = 28;
  const btnGap = 16;
  const topPad = 14;
  const textBlockH = wrappedLines.length * lineH;
  const bh = topPad + textBlockH + 10 + btnH + 12;

  const clampedCx = Math.max(bw / 2 + 14, Math.min(cfg.worldWidth - bw / 2 - 14, cx));
  const bx = clampedCx - bw / 2;
  const desiredBy = Math.max(minTopY, bottomY - bh - 12);
  const by = resolveBubbleY(bx, desiredBy, bw, bh, minTopY);

  const scale = 0.78 + 0.22 * popProgress;
  ctx.globalAlpha = Math.min(1, popProgress * 1.25);
  ctx.translate(clampedCx, by + bh);
  ctx.scale(scale, scale);
  ctx.translate(-clampedCx, -(by + bh));

  const dlgSeed = Math.round(tiles[0].seed + bw + 419);
  ctx.fillStyle = 'rgba(38, 24, 16, 0.14)';
  traceSketchBubbleWithTail(ctx, bx + 4, by + 4, bw, bh, 12, dlgSeed + 1, 0.9, cx + 4, 'bottom');
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 254, 248, 0.72)';
  traceSketchBubbleWithTail(ctx, bx, by, bw, bh, 12, dlgSeed + 2, 1.1, cx, 'bottom');
  ctx.fill();

  ctx.strokeStyle = '#261810';
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Back arrow button on left
  const prevRect: HintChoiceRect = {
    x: bx + padX,
    y: by + topPad + (textBlockH - arrowH) / 2,
    w: arrowW,
    h: arrowH,
  };
  {
    const hovered = hoveredControl === 'prev';
    const lift = hovered ? -1.2 : 0;
    ctx.fillStyle = hovered ? '#261810' : 'rgba(255, 254, 248, 0.82)';
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.7;
    traceSketchRoundRect(ctx, prevRect.x, prevRect.y + lift, prevRect.w, prevRect.h, 7, dlgSeed + 41, 0.95);
    ctx.fill();
    ctx.stroke();

    const acx = prevRect.x + prevRect.w / 2;
    const acy = prevRect.y + lift + prevRect.h / 2;
    ctx.strokeStyle = hovered ? '#fffef8' : '#261810';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    sketchLine(ctx, acx + 2.5, acy - 5, acx - 3, acy, dlgSeed + 43, 0.55, false);
    sketchLine(ctx, acx - 3, acy, acx + 2.5, acy + 5, dlgSeed + 44, 0.55, false);
  }

  // Wrapped question text centered beside back arrow with intro-like gradual reveal
  const textBoil = isLineBoilEnabled() ? getLineBoilFrame() : 0;
  const textShiftY = textBoil === 1 ? -0.5 : textBoil === 2 ? 0.5 : 0;
  const textAreaCenterX = bx + padX + arrowW + sideGap + (bw - padX * 2 - arrowW - sideGap) / 2;
  ctx.fillStyle = '#261810';
  const choiceKey = `choice:${tiles.map((t) => t.id).sort().join(',')}:${text}`;
  const choiceReveal = advanceRichDialogueReveal(
    choiceKey,
    wrappedLines,
    Math.round(tiles[0].seed || 0)
  );
  drawRichLinesTyped(
    ctx,
    wrappedLines,
    textAreaCenterX,
    by + topPad + lineH * 0.55,
    lineH,
    16.5,
    choiceReveal,
    dlgSeed
  );

  // Yes / No sketch buttons
  const totalBtnsW = btnW * 2 + btnGap;
  const startBtnX = bx + (bw - totalBtnsW) / 2;
  const btnY = by + topPad + textBlockH + 10;
  const yesRect: HintChoiceRect = { x: startBtnX, y: btnY, w: btnW, h: btnH };
  const noRect: HintChoiceRect = { x: startBtnX + btnW + btnGap, y: btnY, w: btnW, h: btnH };

  const drawBtn = (rect: HintChoiceRect, label: string, active: boolean, isPrimary: boolean, bSeed: number) => {
    const lift = active ? -1.5 : 0;
    ctx.fillStyle = 'rgba(38, 24, 16, 0.18)';
    traceSketchRoundRect(ctx, rect.x + 2, rect.y + 2.5, rect.w, rect.h, 6, bSeed + 1, 0.85);
    ctx.fill();

    ctx.fillStyle = isPrimary
      ? active
        ? '#38251a'
        : '#261810'
      : active
        ? '#f6f4e8'
        : 'rgba(255, 254, 248, 0.82)';
    traceSketchRoundRect(ctx, rect.x, rect.y + lift, rect.w, rect.h, 6, bSeed + 2, 0.95);
    ctx.fill();

    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.font = '700 15px "Mynerve", cursive';
    ctx.fillStyle = isPrimary ? '#fffef8' : '#261810';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, rect.x + rect.w / 2, rect.y + lift + rect.h / 2 + 0.5 + textShiftY * 0.6);
  };

  drawBtn(yesRect, 'có', hoveredControl === 'yes', true, dlgSeed + 61);
  drawBtn(noRect, 'không', hoveredControl === 'no', false, dlgSeed + 71);

  ctx.restore();
  return { prevRect, yesRect, noRect };
}

export function drawAcDevilHorns(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  progress: number,
  time: number
) {
  if (progress <= 0.02 || tiles.length === 0) return;
  const baseTiles = tiles
    .filter((t) => !isToneChar(t.char))
    .sort((a, b) => a.vx - b.vx);
  if (baseTiles.length === 0) return;

  const leftTile = baseTiles[0];
  const rightTile = baseTiles[baseTiles.length - 1];
  const eased = 1 - Math.pow(1 - Math.min(1, progress), 2.4);
  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const hornBoil = boilOn ? (boil === 1 ? 0.045 : boil === 2 ? -0.045 : 0.01) : 0;
  const wiggle = Math.sin(time * 5.2) * 0.04 * eased + hornBoil * eased;

  const drawHorn = (anchorX: number, anchorY: number, dir: -1 | 1) => {
    ctx.save();
    ctx.translate(anchorX, anchorY);
    ctx.scale(dir * eased, eased);
    ctx.rotate(wiggle);

    // Shadow
    ctx.fillStyle = 'rgba(38, 24, 16, 0.16)';
    ctx.beginPath();
    ctx.moveTo(-2, 4);
    ctx.quadraticCurveTo(20, -2, 32, -32);
    ctx.quadraticCurveTo(10, -14, -4, -9);
    ctx.closePath();
    ctx.fill();

    // Bold black-ink devil horn body
    ctx.fillStyle = '#261810';
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, 5);
    ctx.bezierCurveTo(16, 2, 29, -12, 32, -34);
    ctx.bezierCurveTo(22, -21, 10, -14, -3, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White specular ink arc & horn ridge ticks
    ctx.strokeStyle = '#fffef8';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.quadraticCurveTo(18, -11, 25, -24);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(8, -2);
    ctx.lineTo(6, -8);
    ctx.moveTo(16, -7);
    ctx.lineTo(13, -13);
    ctx.stroke();

    ctx.restore();
  };

  // Sprout from the left side of the first letter and right side of the last letter
  drawHorn(leftTile.vx + 2, leftTile.vy - leftTile.z + 12, -1);
  drawHorn(rightTile.vx + cfg.tileSize - 2, rightTile.vy - rightTile.z + 12, 1);
}

export function drawCaSingingNotes(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  progress: number,
  time: number
) {
  if (progress <= 0.02 || tiles.length === 0) return;
  const baseTiles = tiles.filter((t) => !isToneChar(t.char));
  const refTiles = baseTiles.length > 0 ? baseTiles : tiles;
  const minX = Math.min(...refTiles.map((t) => t.vx));
  const maxX = Math.max(...refTiles.map((t) => t.vx)) + cfg.tileSize;
  const topY = Math.min(...refTiles.map((t) => t.vy - t.z));
  const cx = (minX + maxX) / 2;

  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const notes = [
    { glyph: '♪', phase: 0.0, ox: -34, drift: -16, amp: 10, size: 24, speed: 0.62, tilt: -0.18 },
    { glyph: '♫', phase: 0.22, ox: 26, drift: 18, amp: 12, size: 25, speed: 0.56, tilt: 0.16 },
    { glyph: '♩', phase: 0.45, ox: -4, drift: -10, amp: 9, size: 22, speed: 0.68, tilt: -0.1 },
    { glyph: '♬', phase: 0.68, ox: 12, drift: 22, amp: 11, size: 23, speed: 0.59, tilt: 0.14 },
    { glyph: '♪', phase: 0.86, ox: -22, drift: -20, amp: 13, size: 21, speed: 0.64, tilt: -0.22 },
  ];

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    const t = (time * n.speed + n.phase) % 1;
    const fadeIn = Math.min(1, t / 0.16);
    const fadeOut = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
    const alpha = progress * fadeIn * fadeOut * 0.92;
    if (alpha <= 0.02) continue;

    const nx = cx + n.ox + t * n.drift + Math.sin(time * 3.1 + i * 1.9) * n.amp;
    const ny = topY - 10 - t * 92;
    const sc = (0.72 + Math.sin(Math.min(1, t * 2.1) * Math.PI * 0.5) * 0.36) * (0.85 + 0.15 * progress);
    const boilRot = boilOn ? (boil === 1 ? 0.05 : boil === 2 ? -0.05 : 0) : 0;
    const rot = n.tilt + Math.sin(time * 3.6 + i * 2.3) * 0.16 + boilRot;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(nx, ny);
    ctx.rotate(rot);
    ctx.scale(sc, sc);
    ctx.font = `700 ${n.size}px "Segoe UI Symbol", "Apple Symbols", "DejaVu Sans", sans-serif`;
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = 'rgba(255, 254, 248, 0.92)';
    ctx.strokeText(n.glyph, 0, 0);
    ctx.fillStyle = '#261810';
    ctx.fillText(n.glyph, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

let friedFishSprite: HTMLCanvasElement | null = null;
let friedFishLoading = false;

function getFriedFishCutoutSprite(): HTMLCanvasElement | null {
  if (friedFishSprite) return friedFishSprite;
  if (friedFishLoading || typeof window === 'undefined') return null;
  friedFishLoading = true;

  const img = new Image();
  img.referrerPolicy = 'no-referrer';
  img.onload = () => {
    try {
      const maxDim = 320;
      const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.round(img.naturalWidth * ratio));
      const h = Math.max(1, Math.round(img.naturalHeight * ratio));

      const raw = document.createElement('canvas');
      raw.width = w;
      raw.height = h;
      const rctx = raw.getContext('2d', { willReadFrequently: true });
      if (!rctx) return;
      rctx.drawImage(img, 0, 0, w, h);

      const imgData = rctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const visited = new Uint8Array(w * h);
      const stack = new Int32Array(w * h);
      let sp = 0;

      const isBg = (idx: number) => {
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        // Studio backdrop is near-white and low-saturation gray (including soft edge shadow)
        return mn > 205 && mx - mn < 26;
      };

      const pushIfBg = (x: number, y: number) => {
        if (x < 0 || x >= w || y < 0 || y >= h) return;
        const idx = y * w + x;
        if (visited[idx]) return;
        if (isBg(idx)) {
          visited[idx] = 1;
          stack[sp++] = idx;
        }
      };

      for (let x = 0; x < w; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        pushIfBg(0, y);
        pushIfBg(w - 1, y);
      }

      while (sp > 0) {
        const idx = stack[--sp];
        const p = idx * 4;
        data[p + 3] = 0;
        const x = idx % w;
        const y = (idx - x) / w;
        if (x > 0) pushIfBg(x - 1, y);
        if (x < w - 1) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y < h - 1) pushIfBg(x, y + 1);
      }

      // Soften the 1px halo touching transparent pixels
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          const p = idx * 4;
          if (data[p + 3] === 0) continue;
          const touchesEmpty =
            data[(idx - 1) * 4 + 3] === 0 ||
            data[(idx + 1) * 4 + 3] === 0 ||
            data[(idx - w) * 4 + 3] === 0 ||
            data[(idx + w) * 4 + 3] === 0;
          if (touchesEmpty) {
            const mx = Math.max(data[p], data[p + 1], data[p + 2]);
            const mn = Math.min(data[p], data[p + 1], data[p + 2]);
            if (mn > 175 && mx - mn < 32) {
              data[p + 3] = Math.round(data[p + 3] * 0.25);
            }
          }
        }
      }

      rctx.putImageData(imgData, 0, 0);

      // Crop tight to visible fried fish pixels
      let minX = w;
      let minY = h;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (data[(y * w + x) * 4 + 3] > 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX > minX && maxY > minY) {
        const pad = 4;
        minX = Math.max(0, minX - pad);
        minY = Math.max(0, minY - pad);
        maxX = Math.min(w - 1, maxX + pad);
        maxY = Math.min(h - 1, maxY + pad);
        const cw = maxX - minX + 1;
        const ch = maxY - minY + 1;
        const cropped = document.createElement('canvas');
        cropped.width = cw;
        cropped.height = ch;
        const cctx = cropped.getContext('2d');
        if (cctx) {
          cctx.drawImage(raw, minX, minY, cw, ch, 0, 0, cw, ch);
          friedFishSprite = cropped;
          return;
        }
      }
      friedFishSprite = raw;
    } catch {
      // Fallback: ignore cutout failure safely
    }
  };
  img.src = friedFishPhotoUrl;
  return null;
}

export function preloadFriedFishSprite(): void {
  getFriedFishCutoutSprite();
}

if (typeof window !== 'undefined') {
  preloadFriedFishSprite();
}

export function drawCaSacFriedFish(
  ctx: CanvasRenderingContext2D,
  tiles: LetterTile[],
  cfg: WorldConfig,
  progress: number,
  isHovered: boolean,
  time: number
) {
  if (progress <= 0.02 || tiles.length === 0) return;
  const sprite = getFriedFishCutoutSprite();
  const baseTiles = tiles.filter((t) => !isToneChar(t.char));
  const refTiles = baseTiles.length > 0 ? baseTiles : tiles;
  const minX = Math.min(...refTiles.map((t) => t.vx));
  const maxX = Math.max(...refTiles.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...refTiles.map((t) => t.vy - t.z));
  const maxY = Math.max(...refTiles.map((t) => t.vy - t.z + cfg.tileSize + cfg.tileDepth));

  const cx = (minX + maxX) / 2;
  const hoverLift = isHovered ? 5 : 0;
  const cy = (minY + maxY) / 2 - hoverLift + Math.sin(time * 2.6) * 1.6 * progress;
  const s = (0.65 + 0.35 * progress) * (isHovered ? 1.08 : 1);

  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const fishTilt = boilOn ? (boil === 1 ? 0.022 : boil === 2 ? -0.022 : 0) : 0;

  ctx.save();
  ctx.globalAlpha = Math.min(1, progress * 1.15);
  ctx.translate(cx, cy);
  if (fishTilt !== 0) ctx.rotate(fishTilt);
  ctx.scale(s, s);

  // Soft natural drop shadow only (no sketch border or dashed stroke)
  ctx.fillStyle = 'rgba(38, 24, 16, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 30 + hoverLift * 0.45, 58, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sprite) {
    const drawW = 140;
    const drawH = drawW * (sprite.height / Math.max(1, sprite.width));
    ctx.drawImage(sprite, -drawW / 2, -drawH / 2 + 2, drawW, drawH);
  } else {
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(0, 2, 48, 24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft, realistic rising white steam/smoke plumes above the hot fried fish
  for (let i = 0; i < 9; i++) {
    const cycle = (time * 0.42 + i / 9) % 1;
    const fade = Math.sin(cycle * Math.PI) * 0.52;
    if (fade <= 0.01) continue;
    const px =
      (i % 3 - 1) * 26 +
      Math.sin(time * 1.8 + i * 2.1) * (8 + cycle * 14);
    const py = -16 - cycle * 76;
    const r = 14 + cycle * 26;
    const sg = ctx.createRadialGradient(px, py, 2, px, py, r);
    sg.addColorStop(0, `rgba(255, 255, 255, ${fade.toFixed(3)})`);
    sg.addColorStop(0.55, `rgba(246, 246, 244, ${(fade * 0.48).toFixed(3)})`);
    sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawFloorCandy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  popAnim: number,
  isHovered: boolean,
  time: number
) {
  if (popAnim <= 0.01) return;
  const s = Math.min(1.08, popAnim) * (isHovered ? 1.12 : 1);
  const bob = Math.sin(time * 3.4) * 2.5;
  const lift = isHovered ? -3 : 0;

  ctx.save();
  ctx.translate(x, y + bob + lift);

  // Ground shadow
  ctx.fillStyle = 'rgba(38, 24, 16, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 18 - bob * 0.4, 24 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  const boilOn = isLineBoilEnabled();
  const boil = getLineBoilFrame();
  const candyBoilTilt = boilOn ? (boil === 1 ? 0.045 : boil === 2 ? -0.045 : 0) : 0;
  ctx.rotate(-0.22 + Math.sin(time * 2.2) * 0.04 + candyBoilTilt);
  ctx.scale(s, s);

  const ink = isHovered ? '#b91c1c' : '#261810';
  // Left & right twisted candy wrapper tails
  ctx.fillStyle = '#fffef8';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';

  const drawTail = (dir: -1 | 1) => {
    ctx.beginPath();
    ctx.moveTo(dir * 13, 0);
    ctx.lineTo(dir * 27, -10);
    ctx.lineTo(dir * 25, 0);
    ctx.lineTo(dir * 28, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };
  drawTail(-1);
  drawTail(1);

  // Candy center body
  ctx.fillStyle = '#fffef8';
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Crisp diagonal stripes inside candy (white stays white, stripes in dark ink/crimson)
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = '#991b1b';
  ctx.lineWidth = 3.2;
  for (let sx = -14; sx <= 14; sx += 9) {
    ctx.beginPath();
    ctx.moveTo(sx - 5, 13);
    ctx.lineTo(sx + 6, -13);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 11.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Sparkle twinkles around candy
  const sp = 0.55 + 0.45 * Math.sin(time * 5);
  ctx.strokeStyle = `rgba(38, 24, 16, ${0.55 * sp})`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-22, -16);
  ctx.lineTo(-22, -10);
  ctx.moveTo(-25, -13);
  ctx.lineTo(-19, -13);
  ctx.moveTo(21, -18);
  ctx.lineTo(21, -13);
  ctx.moveTo(18.5, -15.5);
  ctx.lineTo(23.5, -15.5);
  ctx.stroke();

  ctx.restore();
}

export interface SandGrain {
  x: number;
  y: number;
  vx: number;
  vy: number;
  floorY: number;
  size: number;
  settled: boolean;
  tone: number;
  zone: 'room1' | 'hallway' | 'room2' | 'hallway2' | 'room3' | 'hallway3' | 'room4' | 'hallway4' | 'room5';
}

export function drawCatSandGrains(
  ctx: CanvasRenderingContext2D,
  grains: SandGrain[],
  _alreadySorted = false,
  viewTop = -Infinity,
  viewBot = Infinity
) {
  if (grains.length === 0) return;

  ctx.save();
  // Batched soft ground shadows under settled sand grains (single path fill for high FPS)
  ctx.fillStyle = 'rgba(38, 24, 16, 0.11)';
  ctx.beginPath();
  for (let i = 0; i < grains.length; i++) {
    const g = grains[i];
    if (!g.settled || g.y + g.size + 4 < viewTop || g.y - g.size - 2 > viewBot) continue;
    const rx = g.size * 1.45;
    ctx.moveTo(g.x + 0.8 + rx, g.y + 1.4);
    ctx.ellipse(g.x + 0.8, g.y + 1.4, rx, g.size * 0.85, 0, 0, Math.PI * 2);
  }
  ctx.fill();

  // Batched fill passes by tone so thousands of sand grains stay smooth at 60fps
  const toneColors = ['#261810', '#9a7438', '#cfa357'];
  for (let tone = 0; tone < 3; tone++) {
    ctx.fillStyle = toneColors[tone];
    ctx.beginPath();
    for (let i = 0; i < grains.length; i++) {
      const g = grains[i];
      if (g.tone !== tone || g.y + g.size + 2 < viewTop || g.y - g.size - 2 > viewBot) continue;
      ctx.moveTo(g.x + g.size, g.y);
      ctx.arc(g.x, g.y, g.size, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  // Crisp subtle ink rim only on larger light/medium grains
  ctx.strokeStyle = 'rgba(38, 24, 16, 0.45)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  for (let i = 0; i < grains.length; i++) {
    const g = grains[i];
    if (g.tone === 0 || g.size < 1.9 || g.y + g.size + 2 < viewTop || g.y - g.size - 2 > viewBot) {
      continue;
    }
    ctx.moveTo(g.x + g.size, g.y);
    ctx.arc(g.x, g.y, g.size, 0, Math.PI * 2);
  }
  ctx.stroke();

  ctx.restore();
}

export interface WaterPoolState {
  minX: number;
  maxX: number;
  floorY: number;
  binW: number;
  heights: Float32Array;
  velocities: Float32Array;
  blockedEdge: Uint8Array;
  drainBlocked: boolean;
  maxDepth: number;
  active: boolean;
}

export const WATER_BIN_W = 8;
const WATER_COLOR = 'rgba(56, 178, 240, 0.72)';

export function createWaterPool(
  minX: number,
  maxX: number,
  floorY: number,
  maxDepth: number
): WaterPoolState {
  const numBins = Math.max(4, Math.ceil((maxX - minX) / WATER_BIN_W));
  return {
    minX,
    maxX,
    floorY,
    binW: WATER_BIN_W,
    heights: new Float32Array(numBins),
    velocities: new Float32Array(numBins),
    blockedEdge: new Uint8Array(Math.max(1, numBins - 1)),
    drainBlocked: false,
    maxDepth: Math.max(24, maxDepth),
    active: false,
  };
}

export function getWaterDepthAt(pool: WaterPoolState, x: number): number {
  const h = pool.heights;
  const n = h.length;
  if (n === 0 || x < pool.minX || x > pool.maxX) return 0;
  const pos = (x - pool.minX) / pool.binW - 0.5;
  if (pos <= 0) return h[0];
  if (pos >= n - 1) return h[n - 1];
  const i0 = Math.floor(pos);
  const f = pos - i0;
  return h[i0] * (1 - f) + h[i0 + 1] * f;
}

export function getWaterPoolMaxDepth(pool: WaterPoolState): number {
  let max = 0;
  const h = pool.heights;
  for (let i = 0; i < h.length; i++) {
    if (h[i] > max) max = h[i];
  }
  return max;
}

export function addWaterVolumeAt(pool: WaterPoolState, x: number, amount: number): void {
  const h = pool.heights;
  const be = pool.blockedEdge;
  const n = h.length;
  if (n === 0 || amount <= 0) return;
  const idx = Math.max(0, Math.min(n - 1, Math.floor((x - pool.minX) / pool.binW)));
  const maxD = pool.maxDepth;
  const canL = idx > 0 && be[idx - 1] === 0;
  const canR = idx < n - 1 && be[idx] === 0;
  if (canL && canR) {
    h[idx - 1] = Math.min(maxD, h[idx - 1] + amount * 0.25);
    h[idx] = Math.min(maxD, h[idx] + amount * 0.5);
    h[idx + 1] = Math.min(maxD, h[idx + 1] + amount * 0.25);
  } else if (canL) {
    h[idx] = Math.min(maxD, h[idx] + amount * 0.65);
    h[idx - 1] = Math.min(maxD, h[idx - 1] + amount * 0.35);
  } else if (canR) {
    h[idx] = Math.min(maxD, h[idx] + amount * 0.65);
    h[idx + 1] = Math.min(maxD, h[idx + 1] + amount * 0.35);
  } else {
    h[idx] = Math.min(maxD, h[idx] + amount);
  }
  pool.active = true;
}

export function displaceWaterAt(
  pool: WaterPoolState,
  x: number,
  radius: number,
  pushVx: number
): boolean {
  const h = pool.heights;
  const v = pool.velocities;
  const n = h.length;
  if (n < 3) return false;
  const centerIdx = Math.floor((x - pool.minX) / pool.binW);
  const radBins = Math.max(1, Math.ceil(radius / pool.binW));
  let touched = false;
  const dir = pushVx >= 0 ? 1 : -1;
  const strength = Math.min(1.6, Math.max(0.25, Math.abs(pushVx) / 420));

  for (let i = Math.max(0, centerIdx - radBins); i <= Math.min(n - 1, centerIdx + radBins); i++) {
    if (h[i] <= 0.6) continue;
    const dist = Math.abs(i - centerIdx) / Math.max(1, radBins);
    const falloff = 1 - dist;
    const shift = Math.min(h[i] * 0.12, falloff * strength);
    if (shift <= 0.02) continue;
    const target = i + dir * 2;
    if (target >= 0 && target < n && h[target] < pool.maxDepth) {
      const edgeA = Math.min(i, i + dir);
      const edgeB = Math.min(i + dir, target);
      if (pool.blockedEdge[edgeA] === 1 || pool.blockedEdge[edgeB] === 1) continue;
      const actual = Math.min(shift, pool.maxDepth - h[target]);
      h[i] -= actual;
      h[target] += actual;
      v[i] -= falloff * 18 * strength;
      v[target] += falloff * 18 * strength;
      touched = true;
    }
  }
  if (touched) pool.active = true;
  return touched;
}

export function splashWaterAt(
  pool: WaterPoolState,
  x: number,
  radius: number,
  strength = 1
): boolean {
  const h = pool.heights;
  const v = pool.velocities;
  const n = h.length;
  if (n < 5) return false;
  const centerIdx = Math.max(0, Math.min(n - 1, Math.floor((x - pool.minX) / pool.binW)));
  const radBins = Math.max(2, Math.ceil(radius / pool.binW));
  const localDepth = h[centerIdx];
  if (localDepth < 1.5) return false;

  const amp = Math.min(localDepth * 0.42, 11.5 * strength);
  const velAmp = Math.min(115, 78 * strength * Math.min(1.15, localDepth / 18 + 0.35));
  let touched = false;

  // Volume-conserving Mexican-hat splash impulse: dip at click, raised ring crests flanking left & right
  const iStart = Math.max(0, centerIdx - radBins);
  const iEnd = Math.min(n - 1, centerIdx + radBins);
  let deltaSum = 0;
  let velSum = 0;
  const deltas: number[] = [];
  const velDeltas: number[] = [];
  for (let i = iStart; i <= iEnd; i++) {
    const t = (i - centerIdx) / radBins; // -1..1
    const env = Math.cos(t * Math.PI * 0.5);
    const shape = (2.1 * t * t - 0.85) * env * env;
    const dh = shape * amp;
    const dv = shape * velAmp;
    deltas.push(dh);
    velDeltas.push(dv);
    deltaSum += dh;
    velSum += dv;
  }

  const count = iEnd - iStart + 1;
  const deltaBias = deltaSum / count;
  const velBias = velSum / count;
  for (let idx = 0; idx < count; idx++) {
    const i = iStart + idx;
    if (h[i] <= 0.4) continue;
    const nextH = Math.max(0, Math.min(pool.maxDepth, h[i] + (deltas[idx] - deltaBias)));
    h[i] = nextH;
    v[i] = Math.max(-180, Math.min(180, v[i] + (velDeltas[idx] - velBias)));
    touched = true;
  }

  if (touched) pool.active = true;
  return touched;
}

export function stepWaterPool(pool: WaterPoolState, dt: number): boolean {
  if (!pool.active) return false;
  const h = pool.heights;
  const v = pool.velocities;
  const be = pool.blockedEdge;
  const n = h.length;
  if (n === 0) {
    pool.active = false;
    return false;
  }

  const clampedDt = Math.min(0.033, Math.max(0.001, dt));
  const substeps = 6;
  const subDt = clampedDt / substeps;
  // c = 58 bins/sec (464 px/sec); Courant number <= 0.32 << 0.7 for fast, stable equalization
  const waveK = 58 * 58;
  const damp = Math.exp(-3.1 * subDt);
  const levelK = Math.min(0.24, subDt * 18.0);
  const maxD = pool.maxDepth;

  // Partition pool into independent connected components split wherever a tile blocks water
  const segStarts: number[] = [];
  const segEnds: number[] = [];
  const segVols: number[] = [];
  let sStart = 0;
  let totalAll = 0;
  for (let i = 0; i < n; i++) {
    const isEnd = i === n - 1 || be[i] === 1;
    if (isEnd) {
      let vol = 0;
      for (let k = sStart; k <= i; k++) vol += h[k];
      segStarts.push(sStart);
      segEnds.push(i);
      segVols.push(vol);
      totalAll += vol;
      sStart = i + 1;
    }
  }

  if (totalAll < 0.05) {
    h.fill(0);
    v.fill(0);
    pool.active = false;
    return false;
  }

  let anySegActive = false;
  for (let sg = 0; sg < segStarts.length; sg++) {
    const a = segStarts[sg];
    const b = segEnds[sg];
    const len = b - a + 1;
    const targetVol = segVols[sg];
    if (targetVol < 0.02) {
      for (let i = a; i <= b; i++) {
        h[i] = 0;
        v[i] = 0;
      }
      continue;
    }
    if (len === 1) {
      h[a] = Math.min(maxD, targetVol);
      v[a] = 0;
      continue;
    }

    for (let s = 0; s < substeps; s++) {
      for (let i = a; i <= b; i++) {
        const hL = i > a ? h[i - 1] : h[i];
        const hR = i < b ? h[i + 1] : h[i];
        const accel = (hL + hR - 2 * h[i]) * waveK;
        const vL = i > a ? v[i - 1] : v[i];
        const vR = i < b ? v[i + 1] : v[i];
        const smoothV = v[i] + (vL + vR - 2 * v[i]) * 0.05;
        v[i] = (smoothV + accel * subDt) * damp;
      }

      for (let i = a; i <= b; i++) {
        let nextH = h[i] + v[i] * subDt;
        if (nextH < 0) {
          nextH = 0;
          if (v[i] < 0) v[i] *= -0.2;
        } else if (nextH > maxD) {
          nextH = maxD;
          if (v[i] > 0) v[i] *= -0.2;
        }
        h[i] = nextH;
      }

      for (let i = a; i < b; i++) {
        const diff = (h[i] - h[i + 1]) * levelK;
        h[i] -= diff;
        h[i + 1] += diff;
      }
      for (let i = b - 1; i >= a; i--) {
        const diff = (h[i] - h[i + 1]) * levelK;
        h[i] -= diff;
        h[i + 1] += diff;
      }
    }

    let minH = Infinity;
    let maxH = -Infinity;
    let sumH = 0;
    let maxAbsV = 0;
    for (let i = a; i <= b; i++) {
      const hv = h[i];
      if (hv < minH) minH = hv;
      if (hv > maxH) maxH = hv;
      sumH += hv;
      const av = Math.abs(v[i]);
      if (av > maxAbsV) maxAbsV = av;
    }

    if (sumH > 0.05 && targetVol / len < maxD - 0.1) {
      const drift = (targetVol - sumH) / len;
      if (Math.abs(drift) > 0.0005 && Math.abs(drift) < 1.5) {
        for (let i = a; i <= b; i++) {
          h[i] = Math.max(0, Math.min(maxD, h[i] + drift));
        }
      }
    }

    if (maxH - minH < 0.14 && maxAbsV < 0.7) {
      const avg = Math.min(maxD, targetVol / len);
      for (let i = a; i <= b; i++) {
        h[i] = avg < 0.05 ? 0 : avg;
        v[i] = 0;
      }
    } else {
      anySegActive = true;
    }
  }

  pool.active = anySegActive;
  return anySegActive;
}

export function drainWaterPool(pool: WaterPoolState, dt: number): boolean {
  if (pool.drainBlocked) return false;
  const h = pool.heights;
  const v = pool.velocities;
  const n = h.length;
  if (n < 3) return false;

  // Measure only the connected segment touching the bottom-right drain slit
  let segStart = n - 1;
  while (segStart > 0 && pool.blockedEdge[segStart - 1] === 0) {
    segStart--;
  }

  let segVol = 0;
  for (let i = segStart; i < n; i++) segVol += h[i];
  if (segVol < 0.05) return false;

  const segLen = n - segStart;
  const avgH = segVol / segLen;
  if (avgH < 0.16) {
    for (let i = segStart; i < n; i++) {
      h[i] = 0;
      v[i] = 0;
    }
    pool.active = true;
    return false;
  }

  const pipeDepth = Math.max(h[n - 1], h[n - 2], h[n - 3]);
  if (pipeDepth < 0.25) {
    pool.active = true;
    return true;
  }

  const clampedDt = Math.min(0.033, Math.max(0.001, dt));
  const drainRatePx = 0.85 + pipeDepth * 0.038;
  const targetDrainVol = Math.min(segVol, drainRatePx * segLen * clampedDt);
  const w0 = segStart <= n - 3 ? 0.2 : 0;
  const w1 = segStart <= n - 2 ? 0.35 : 0;
  const w2 = 0.45;
  const wSum = w0 + w1 + w2;
  const d0 = w0 > 0 ? Math.min(h[n - 3], targetDrainVol * (w0 / wSum)) : 0;
  const d1 = w1 > 0 ? Math.min(h[n - 2], targetDrainVol * (w1 / wSum)) : 0;
  const d2 = Math.min(h[n - 1], targetDrainVol * (w2 / wSum));
  if (w0 > 0) h[n - 3] -= d0;
  if (w1 > 0) h[n - 2] -= d1;
  h[n - 1] -= d2;

  if (d0 + d1 + d2 > 0.0005) {
    pool.active = true;
    return true;
  }
  return false;
}

export function drawWaterDrainPipes(
  ctx: CanvasRenderingContext2D,
  pools: WaterPoolState[]
) {
  ctx.save();
  for (let p = 0; p < pools.length; p++) {
    const pool = pools[p];
    // Draw hand-drawn drain channel only on main rooms (skip narrow hallway connectors)
    if (pool.maxX - pool.minX < 300) continue;

    const h = pool.heights;
    const n = h.length;
    const pipeDepth = n >= 3 ? Math.max(h[n - 1], h[n - 2], h[n - 3]) : 0;

    const startX = pool.maxX - 1;
    const wallOuterX = pool.maxX + 16;
    const endX = pool.maxX + 1800;
    const ch = 12;
    const rimH = 8;
    const topY = pool.floorY - ch;
    const botY = pool.floorY;
    const seed = 7200 + p * 37;

    // 1. Carve clean warm paper channel straight through the hatched right room wall to screen edge
    ctx.fillStyle = '#fffef8';
    ctx.fillRect(startX, topY, endX - startX, ch);

    // Subtle hand-drawn floor grid tick continuation inside the channel
    ctx.strokeStyle = 'rgba(38, 24, 16, 0.09)';
    ctx.lineWidth = 1;
    for (let gx = wallOuterX + 36; gx < endX; gx += 64) {
      ctx.beginPath();
      ctx.moveTo(gx, topY);
      ctx.lineTo(gx, botY);
      ctx.stroke();
    }

    // 2. Flat monochrome water stream flowing out along the channel when not blocked
    if (pipeDepth >= 0.35 && !pool.drainBlocked) {
      const streamH = Math.min(ch - 1.5, Math.max(2.5, pipeDepth * 0.65));
      ctx.fillStyle = WATER_COLOR;
      ctx.fillRect(startX - 1, botY - streamH, endX - startX + 1, streamH);
    }

    // 3. Matching hatched wall rims above and below the narrow channel so it matches the room wall style
    ctx.fillStyle = '#fffef8';
    ctx.fillRect(wallOuterX, topY - rimH, endX - wallOuterX, rimH);
    ctx.fillRect(wallOuterX, botY, endX - wallOuterX, rimH);
    drawHatchRect(ctx, wallOuterX, topY - rimH, 680, rimH, 7, seed + 1, 'rgba(38, 24, 16, 0.2)');
    drawHatchRect(ctx, wallOuterX, botY, 680, rimH, 7, seed + 2, 'rgba(38, 24, 16, 0.2)');

    // 4. Hand-drawn ink borders using sketchLine so it shares the room's exact pen texture & line boil
    ctx.strokeStyle = '#261810';
    sketchLine(ctx, startX, topY, endX, topY, seed + 10, 2.0, true);
    sketchLine(ctx, startX, botY, endX, botY, seed + 11, 2.0, true);
    // Faint outer rim edges continuing off-screen
    ctx.strokeStyle = 'rgba(38, 24, 16, 0.65)';
    sketchLine(ctx, wallOuterX, topY - rimH, endX, topY - rimH, seed + 12, 1.4, false);
    sketchLine(ctx, wallOuterX, botY + rimH, endX, botY + rimH, seed + 13, 1.4, false);
    // Vertical cut caps where the channel exits the room wall
    ctx.strokeStyle = '#261810';
    sketchLine(ctx, wallOuterX, topY - rimH, wallOuterX, topY, seed + 14, 1.8, false);
    sketchLine(ctx, wallOuterX, botY, wallOuterX, botY + rimH, seed + 15, 1.8, false);
  }
  ctx.restore();
}

export function drawTuaSacWaterPools(
  ctx: CanvasRenderingContext2D,
  pools: WaterPoolState[]
) {
  let anyVisible = false;
  for (let p = 0; p < pools.length; p++) {
    if (getWaterPoolMaxDepth(pools[p]) >= 0.25) {
      anyVisible = true;
      break;
    }
  }
  if (!anyVisible) return;

  ctx.save();
  ctx.fillStyle = WATER_COLOR;

  for (let p = 0; p < pools.length; p++) {
    const pool = pools[p];
    const h = pool.heights;
    const n = h.length;
    if (n === 0) continue;

    let minH = Infinity;
    let maxH = -Infinity;
    let sumH = 0;
    for (let i = 0; i < n; i++) {
      const v = h[i];
      if (v < minH) minH = v;
      if (v > maxH) maxH = v;
      sumH += v;
    }
    if (maxH < 0.25) continue;

    // Completely settled pool: razor-clean static horizontal rectangle
    if (!pool.active || maxH - minH < 0.2) {
      const avgH = sumH / n;
      if (avgH >= 0.25) {
        ctx.fillRect(pool.minX, pool.floorY - avgH, pool.maxX - pool.minX, avgH);
      }
      continue;
    }

    // Actively leveling pool: smooth flat-capped curve without waves or jitter
    let segStart = -1;
    const renderSegment = (sIdx: number, eIdx: number) => {
      if (eIdx < sIdx) return;
      const leftEdgeX = Math.max(pool.minX, pool.minX + sIdx * pool.binW);
      const rightEdgeX = Math.min(pool.maxX, pool.minX + (eIdx + 1) * pool.binW);

      ctx.beginPath();
      ctx.moveTo(leftEdgeX, pool.floorY);
      const firstX = pool.minX + (sIdx + 0.5) * pool.binW;
      const firstY = pool.floorY - h[sIdx];
      ctx.quadraticCurveTo(leftEdgeX, firstY, firstX, firstY);

      for (let i = sIdx; i < eIdx; i++) {
        const x0 = pool.minX + (i + 0.5) * pool.binW;
        const y0 = pool.floorY - h[i];
        const x1 = pool.minX + (i + 1.5) * pool.binW;
        const y1 = pool.floorY - h[i + 1];
        ctx.quadraticCurveTo(x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5);
      }

      const lastX = pool.minX + (eIdx + 0.5) * pool.binW;
      const lastY = pool.floorY - h[eIdx];
      ctx.quadraticCurveTo(rightEdgeX, lastY, rightEdgeX, pool.floorY);
      ctx.closePath();
      ctx.fill();
    };

    for (let i = 0; i < n; i++) {
      if (h[i] > 0.25) {
        if (segStart === -1) segStart = i;
      } else if (segStart !== -1) {
        renderSegment(segStart, i - 1);
        segStart = -1;
      }
    }
    if (segStart !== -1) {
      renderSegment(segStart, n - 1);
    }
  }

  ctx.restore();
}

export function drawTuaSacWaterDrops(
  ctx: CanvasRenderingContext2D,
  airborne: SandGrain[]
) {
  if (airborne.length === 0) return;

  ctx.save();
  ctx.fillStyle = WATER_COLOR;

  // Only airborne / splashing droplets: flat single-color teardrops aligned to velocity
  for (let i = 0; i < airborne.length; i++) {
    const d = airborne[i];
    const speed = Math.hypot(d.vx, d.vy);
    const r = Math.max(1.8, d.size * 1.15);
    const headX = r * 0.95;
    const tailX = r * Math.min(3.4, 1.45 + speed / 220);
    const ang = speed > 8 ? Math.atan2(d.vy, d.vx) : Math.PI * 0.5;

    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(headX, 0);
    ctx.quadraticCurveTo(headX * 0.25, -r * 0.92, -tailX, 0);
    ctx.quadraticCurveTo(headX * 0.25, r * 0.92, headX, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

export function drawQuoShadowSwipe(
  ctx: CanvasRenderingContext2D,
  screenW: number,
  screenH: number,
  progress: number
) {
  if (progress <= 0 || progress >= 1 || screenW <= 0 || screenH <= 0) return;

  // Snappy ease-in-out sweep: whips fast right across the center of the viewport
  const ease =
    progress < 0.5
      ? 4 * progress * progress * progress
      : 1 - Math.pow(-2 * progress + 2, 3) / 2;

  // Pivot anchored deeply outside the bottom-left corner of the FULL viewport
  // so the base/shoulder end can never enter the visible screen on any aspect ratio.
  const pivotX = -screenW * 0.22 - 120;
  const pivotY = screenH * 1.28 + 120;

  const corners = [
    { x: 0, y: 0 },
    { x: screenW, y: 0 },
    { x: 0, y: screenH },
    { x: screenW, y: screenH },
  ];
  let minCornerAngle = Infinity;
  let maxCornerAngle = -Infinity;
  let maxCornerDist = 0;
  let topLeftDist = Infinity;
  let bottomRightDist = Infinity;

  for (let i = 0; i < corners.length; i++) {
    const c = corners[i];
    const dx = c.x - pivotX;
    const dy = c.y - pivotY;
    const d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx);
    if (a < minCornerAngle) minCornerAngle = a;
    if (a > maxCornerAngle) maxCornerAngle = a;
    if (d > maxCornerDist) maxCornerDist = d;
    if (i === 0) topLeftDist = d;
    if (i === 3) bottomRightDist = d;
  }

  const distCenter = Math.hypot(screenW * 0.5 - pivotX, screenH * 0.5 - pivotY);

  // Generous close-up scale so the hand & forearm read huge and dramatic
  const u = Math.min(Math.max(screenW, screenH) * 0.21, distCenter * 0.29);
  const coreBlur = Math.max(7, Math.min(13, u * 0.038));
  const outerBlur = coreBlur * 2.1;

  // Axial positions along the arm so wrist, broad palm & thumb cross the center of the screen,
  // while BOTH ends (backX behind the pivot, tipX past maxCornerDist) stay strictly off-screen.
  const backX = -maxCornerDist * 0.7 - 480;
  const tipX = maxCornerDist + outerBlur * 2 + 520;
  const forearmSwellX = distCenter * 0.42;
  const wristX = distCenter * 0.66;
  const palmMidX = distCenter * 0.87;
  const knuckleX = distCenter * 1.04;
  const fingerSpan = tipX - knuckleX;
  const fx1 = knuckleX + fingerSpan * 0.36;
  const fx2 = knuckleX + fingerSpan * 0.72;
  const fan = Math.min(0.62, (fingerSpan / Math.max(1, maxCornerDist)) * 0.5) * u;

  // Strictly clockwise sweep from just off the top-left corner to just off the bottom-right corner
  const enterPad = Math.atan2(1.02 * u + outerBlur * 1.8, Math.max(200, topLeftDist)) + 0.08;
  const exitPad = Math.atan2(1.26 * u + outerBlur * 1.8, Math.max(200, bottomRightDist)) + 0.08;
  const startAngle = minCornerAngle - enterPad;
  const endAngle = maxCornerAngle + exitPad;
  const angle = startAngle + (endAngle - startAngle) * ease;

  // Single unified closed path: huge forearm -> tapered wrist -> broad palm & thumb
  // -> 4 long slightly-fanned fingers stretching past the far edge of the screen.
  const traceHandArm = () => {
    const thumbBaseX = wristX + 0.28 * u;
    const thumbTipX = palmMidX + 0.62 * u;
    const thumbTipY = -1.04 * u;

    // Index finger band
    const f1t0 = -0.58 * u;
    const f1b0 = -0.36 * u;
    const f1Off = -1.1 * fan;
    // Middle finger band
    const f2t0 = -0.22 * u;
    const f2b0 = 0.02 * u;
    const f2Off = -0.25 * fan;
    // Ring finger band
    const f3t0 = 0.16 * u;
    const f3b0 = 0.38 * u;
    const f3Off = 0.5 * fan;
    // Pinky finger band
    const f4t0 = 0.5 * u;
    const f4b0 = 0.69 * u;
    const f4Off = 1.25 * fan;

    ctx.beginPath();
    // Back (shoulder) end — deeply off-screen behind pivot
    ctx.moveTo(backX, 0.56 * u);
    ctx.lineTo(backX, -0.56 * u);

    // Upper forearm edge tapering into the wrist
    ctx.bezierCurveTo(
      forearmSwellX * 0.4,
      -0.55 * u,
      wristX * 0.78,
      -0.5 * u,
      wristX,
      -0.37 * u
    );

    // Fleshy thenar curve rising into a natural thumb on the upper (-Y) side of the palm
    ctx.bezierCurveTo(
      wristX + 0.14 * u,
      -0.46 * u,
      thumbBaseX + 0.08 * u,
      -0.86 * u,
      thumbTipX - 0.1 * u,
      thumbTipY - 0.02 * u
    );
    ctx.bezierCurveTo(
      thumbTipX + 0.14 * u,
      thumbTipY - 0.06 * u,
      thumbTipX + 0.2 * u,
      thumbTipY + 0.18 * u,
      thumbTipX + 0.04 * u,
      thumbTipY + 0.26 * u
    );
    // Thumb-index web saddle
    ctx.bezierCurveTo(
      palmMidX + 0.34 * u,
      -0.66 * u,
      palmMidX + 0.18 * u,
      -0.57 * u,
      knuckleX - 0.16 * u,
      f1t0
    );

    // Finger 1 (Index)
    ctx.bezierCurveTo(
      fx1,
      f1t0 + f1Off * 0.34 - 0.03 * u,
      fx2,
      f1t0 + f1Off * 0.72 - 0.03 * u,
      tipX,
      f1t0 + f1Off
    );
    ctx.lineTo(tipX, f1b0 + f1Off);
    ctx.bezierCurveTo(
      fx2,
      f1b0 + f1Off * 0.72 - 0.03 * u,
      fx1,
      f1b0 + f1Off * 0.34 - 0.03 * u,
      knuckleX,
      f1b0
    );
    // Web 1
    ctx.bezierCurveTo(knuckleX - 0.1 * u, f1b0, knuckleX - 0.1 * u, f2t0, knuckleX, f2t0);

    // Finger 2 (Middle)
    ctx.bezierCurveTo(
      fx1,
      f2t0 + f2Off * 0.34 - 0.02 * u,
      fx2,
      f2t0 + f2Off * 0.72 - 0.02 * u,
      tipX,
      f2t0 + f2Off
    );
    ctx.lineTo(tipX, f2b0 + f2Off);
    ctx.bezierCurveTo(
      fx2,
      f2b0 + f2Off * 0.72 - 0.02 * u,
      fx1,
      f2b0 + f2Off * 0.34 - 0.02 * u,
      knuckleX,
      f2b0
    );
    // Web 2
    ctx.bezierCurveTo(knuckleX - 0.08 * u, f2b0, knuckleX - 0.08 * u, f3t0, knuckleX, f3t0);

    // Finger 3 (Ring)
    ctx.bezierCurveTo(
      fx1,
      f3t0 + f3Off * 0.34 - 0.01 * u,
      fx2,
      f3t0 + f3Off * 0.72 - 0.01 * u,
      tipX,
      f3t0 + f3Off
    );
    ctx.lineTo(tipX, f3b0 + f3Off);
    ctx.bezierCurveTo(
      fx2,
      f3b0 + f3Off * 0.72 - 0.01 * u,
      fx1,
      f3b0 + f3Off * 0.34 - 0.01 * u,
      knuckleX,
      f3b0
    );
    // Web 3
    ctx.bezierCurveTo(
      knuckleX - 0.14 * u,
      f3b0,
      knuckleX - 0.14 * u,
      f4t0,
      knuckleX - 0.05 * u,
      f4t0
    );

    // Finger 4 (Pinky)
    ctx.bezierCurveTo(
      fx1,
      f4t0 + f4Off * 0.34 + 0.01 * u,
      fx2,
      f4t0 + f4Off * 0.72 + 0.01 * u,
      tipX,
      f4t0 + f4Off
    );
    ctx.lineTo(tipX, f4b0 + f4Off);
    ctx.bezierCurveTo(
      fx2,
      f4b0 + f4Off * 0.72 + 0.01 * u,
      fx1,
      f4b0 + f4Off * 0.34 + 0.01 * u,
      knuckleX - 0.08 * u,
      f4b0
    );

    // Lower palm edge tapering cleanly into the wrist
    ctx.bezierCurveTo(
      palmMidX + 0.06 * u,
      0.69 * u,
      wristX + 0.24 * u,
      0.52 * u,
      wristX,
      0.39 * u
    );

    // Lower forearm muscular swell back out to the off-screen shoulder end
    ctx.bezierCurveTo(
      wristX * 0.78,
      0.52 * u,
      forearmSwellX * 0.85,
      0.64 * u,
      forearmSwellX * 0.35,
      0.6 * u
    );
    ctx.bezierCurveTo(
      forearmSwellX * 0.05,
      0.58 * u,
      backX * 0.4,
      0.57 * u,
      backX,
      0.56 * u
    );
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(angle);

  // Soft outer blur like an out-of-focus close-up hand sweeping right in front of the lens
  const prevFilter = ctx.filter;
  const supportsFilter = !isMobilePerformanceMode() && typeof prevFilter === 'string';
  if (supportsFilter) {
    ctx.filter = `blur(${outerBlur.toFixed(1)}px)`;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    traceHandArm();
    ctx.fill();

    // Pitch-black core with softly blurred rim keeping finger separations crisp
    ctx.filter = `blur(${coreBlur.toFixed(1)}px)`;
    ctx.fillStyle = '#000000';
    traceHandArm();
    ctx.fill();

    ctx.filter = 'none';
  }
  if (!supportsFilter) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.save();
    ctx.scale(1, 1.18);
    traceHandArm();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.save();
    ctx.scale(1, 1.09);
    traceHandArm();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#000000';
    traceHandArm();
    ctx.fill();
  }

  ctx.restore();
}

interface OtFireSprites {
  halo: HTMLCanvasElement;
  emberBed: HTMLCanvasElement;
  smoke: HTMLCanvasElement;
  flameCore: HTMLCanvasElement;
  flameMid: HTMLCanvasElement;
  flameTip: HTMLCanvasElement;
}

let cachedOtFireSprites: OtFireSprites | null = null;

function makeRadialSprite(size: number, stops: [number, string][]): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const sctx = c.getContext('2d');
  if (sctx) {
    const half = size / 2;
    const g = sctx.createRadialGradient(half, half, 1, half, half, half);
    for (const [offset, color] of stops) {
      g.addColorStop(offset, color);
    }
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, size, size);
  }
  return c;
}

function getOtFireSprites(): OtFireSprites {
  if (cachedOtFireSprites) return cachedOtFireSprites;
  cachedOtFireSprites = {
    halo: makeRadialSprite(128, [
      [0, 'rgba(255, 195, 70, 0.34)'],
      [0.38, 'rgba(249, 100, 18, 0.24)'],
      [0.75, 'rgba(195, 30, 15, 0.1)'],
      [1, 'rgba(195, 30, 15, 0)'],
    ]),
    emberBed: makeRadialSprite(96, [
      [0, 'rgba(255, 240, 165, 0.55)'],
      [0.5, 'rgba(249, 115, 22, 0.35)'],
      [1, 'rgba(220, 38, 38, 0)'],
    ]),
    smoke: makeRadialSprite(64, [
      [0, 'rgba(28, 22, 20, 0.28)'],
      [0.55, 'rgba(45, 38, 34, 0.15)'],
      [1, 'rgba(45, 38, 34, 0)'],
    ]),
    flameCore: makeRadialSprite(64, [
      [0, 'rgba(255, 252, 225, 0.78)'],
      [0.35, 'rgba(255, 210, 85, 0.62)'],
      [0.7, 'rgba(249, 105, 18, 0.34)'],
      [1, 'rgba(220, 38, 38, 0)'],
    ]),
    flameMid: makeRadialSprite(64, [
      [0, 'rgba(255, 196, 65, 0.64)'],
      [0.42, 'rgba(249, 102, 16, 0.46)'],
      [0.78, 'rgba(215, 38, 18, 0.22)'],
      [1, 'rgba(180, 20, 10, 0)'],
    ]),
    flameTip: makeRadialSprite(64, [
      [0, 'rgba(245, 90, 20, 0.46)'],
      [0.55, 'rgba(205, 32, 16, 0.28)'],
      [1, 'rgba(140, 15, 10, 0)'],
    ]),
  };
  return cachedOtFireSprites;
}




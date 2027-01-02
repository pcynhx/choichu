import { LetterTile, WordGroup, WorldConfig } from '../types/game';
import { getTileTotalHeight, isToneChar } from '../engine/wordLogic';
import { draw25DTile, drawSpeechBubble as drawOriginalSpeechBubble } from './sketchDraw';
import mitPhotoUrl from '../assets/images/mit_jackfruit_1798882569732.jpg';
import moiPhotoUrl from '../assets/images/moi_lips_1798882570579.jpg';
import tiExactMemeUrl from '../assets/images/ti_meme_exact.png';
import tiRatPhotoUrl from '../assets/images/ti_zodiac_rat_1798882571961.jpg';
import tomPhotoUrl from '../assets/images/tom_cooked_shrimp_1798882571409.jpg';
import totPhotoUrl from '../assets/images/tot_chess_pawn_like_1798882572749.jpg';
import moBirdPhotoUrl from '../assets/images/mo_bird_peck_1798883042069.jpg';
import oiGuavaPhotoUrl from '../assets/images/oi_guava_fruit_1798883041308.jpg';
import toNestPhotoUrl from '../assets/images/to_bird_nest_1798883042418.jpg';
import moBridgePhotoUrl from '../assets/images/mo_bridge_abutment_1798883042635.jpg';
import oOutletPhotoUrl from '../assets/images/o_electrical_outlet_1798883042086.jpg';
import miEyelidPhotoUrl from '../assets/images/mi_eyelid_photo_1798885274274.jpg';
import moiTermitePhotoUrl from '../assets/images/moi_termite_photo_1798885275794.jpg';
import oStainTextureUrl from '../assets/images/o_stain_texture_1798885276151.jpg';
import omWetTowelPhotoUrl from '../assets/images/om_wet_towel_1798885277257.jpg';
import tomDisgustSlimeUrl from '../assets/images/tom_disgust_slime_1798885275325.jpg';

/** Reusable white-background flood-fill cutout loader so local photos blend cleanly onto paper */
function createCutoutLoader(url: string, maxDim = 280, toleranceMin = 205, keepWhiteBorder = false) {
  let sprite: HTMLCanvasElement | null = null;
  let loading = false;

  const get = (): HTMLCanvasElement | null => {
    if (sprite) return sprite;
    if (loading || typeof window === 'undefined') return null;
    loading = true;
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      try {
        const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round(img.naturalWidth * ratio));
        const h = Math.max(1, Math.round(img.naturalHeight * ratio));
        const raw = document.createElement('canvas');
        raw.width = w;
        raw.height = h;
        const rctx = raw.getContext('2d', { willReadFrequently: true });
        if (!rctx) return;
        rctx.drawImage(img, 0, 0, w, h);

        if (keepWhiteBorder) {
          sprite = raw;
          return;
        }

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
          return mn > toleranceMin && mx - mn < 26;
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
          data[idx * 4 + 3] = 0;
          const x = idx % w;
          const y = (idx - x) / w;
          if (x > 0) pushIfBg(x - 1, y);
          if (x < w - 1) pushIfBg(x + 1, y);
          if (y > 0) pushIfBg(x, y - 1);
          if (y < h - 1) pushIfBg(x, y + 1);
        }

        // Soften 1px halo touching transparent cutout boundary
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
                data[p + 3] = Math.round(data[p + 3] * 0.28);
              }
            }
          }
        }

        rctx.putImageData(imgData, 0, 0);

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
            sprite = cropped;
            return;
          }
        }
        sprite = raw;
      } catch {
        // ignore decoding errors
      }
    };
    img.src = url;
    return null;
  };

  return { get };
}

const mitSprite = createCutoutLoader(mitPhotoUrl, 260, 212);
const moiSprite = createCutoutLoader(moiPhotoUrl, 240, 224);

/** Exact unmodified loader for user-provided "ti" meme image (trims only blank pure-white top/bottom bands) */
let exactTiMemeCanvas: HTMLCanvasElement | null = null;
let exactTiMemeLoading = false;
function getExactTiMemeImage(): HTMLCanvasElement | null {
  if (exactTiMemeCanvas) return exactTiMemeCanvas;
  if (exactTiMemeLoading || typeof window === 'undefined') return null;
  exactTiMemeLoading = true;
  const img = new Image();
  img.onload = () => {
    try {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const raw = document.createElement('canvas');
      raw.width = w;
      raw.height = h;
      const rctx = raw.getContext('2d', { willReadFrequently: true });
      if (!rctx) return;
      rctx.drawImage(img, 0, 0);
      const data = rctx.getImageData(0, 0, w, h).data;
      let topRow = 0;
      let botRow = h - 1;
      const rowHasInk = (y: number) => {
        const base = y * w * 4;
        for (let x = 0; x < w; x++) {
          const p = base + x * 4;
          if (data[p + 3] > 10 && (data[p] < 238 || data[p + 1] < 238 || data[p + 2] < 238)) {
            return true;
          }
        }
        return false;
      };
      while (topRow < h - 1 && !rowHasInk(topRow)) topRow++;
      while (botRow > topRow && !rowHasInk(botRow)) botRow--;
      const pad = 2;
      const sy = Math.max(0, topRow - pad);
      const ey = Math.min(h - 1, botRow + pad);
      const ch = Math.max(1, ey - sy + 1);
      const cropped = document.createElement('canvas');
      cropped.width = w;
      cropped.height = ch;
      const cctx = cropped.getContext('2d');
      if (cctx) {
        cctx.drawImage(raw, 0, sy, w, ch, 0, 0, w, ch);
        exactTiMemeCanvas = cropped;
      } else {
        exactTiMemeCanvas = raw;
      }
    } catch {
      exactTiMemeLoading = false;
    }
  };
  img.src = tiExactMemeUrl;
  return null;
}

const tiRatSprite = createCutoutLoader(tiRatPhotoUrl, 260, 212);
const tomSprite = createCutoutLoader(tomPhotoUrl, 260, 216);
const totSprite = createCutoutLoader(totPhotoUrl, 260, 214);
const moBirdSprite = createCutoutLoader(moBirdPhotoUrl, 260, 218);
const oiGuavaSprite = createCutoutLoader(oiGuavaPhotoUrl, 260, 214);
const toNestSprite = createCutoutLoader(toNestPhotoUrl, 300, 216);
const moBridgeSprite = createCutoutLoader(moBridgePhotoUrl, 300, 218);
const oOutletSprite = createCutoutLoader(oOutletPhotoUrl, 200, 232, true);
const miEyelidSprite = createCutoutLoader(miEyelidPhotoUrl, 320, 224);
const moiTermiteSprite = createCutoutLoader(moiTermitePhotoUrl, 160, 216);
const oStainSprite = createCutoutLoader(oStainTextureUrl, 280, 212);
const omWetTowelSprite = createCutoutLoader(omWetTowelPhotoUrl, 220, 218);
const tomSlimeSprite = createCutoutLoader(tomDisgustSlimeUrl, 420, 212);

let spritesPreloaded = false;
export function preloadLevel4Sprites(): void {
  if (spritesPreloaded) return;
  spritesPreloaded = true;
  mitSprite.get();
  moiSprite.get();
  getExactTiMemeImage();
  tiRatSprite.get();
  tomSprite.get();
  totSprite.get();
  moBirdSprite.get();
  oiGuavaSprite.get();
  toNestSprite.get();
  moBridgeSprite.get();
  oOutletSprite.get();
  miEyelidSprite.get();
  moiTermiteSprite.get();
  oStainSprite.get();
  omWetTowelSprite.get();
  tomSlimeSprite.get();
}

/** Hide letter tiles & outer contour borders (just like "cá") for photo-replacement words.
 * Note: "mí" and "môi" stay visible so the eyelids & lips grow on/around the letters without covering them. */
export function getHiddenLevel4TileIds(groups: WordGroup[]): Set<string> {
  const hidden = new Set<string>();
  for (const g of groups) {
    if (
      g.isMit ||
      g.isMoSac ||
      g.isOHatHoi ||
      g.isOiHoi ||
      g.isTiSac ||
      g.isTom ||
      g.isTot
    ) {
      for (const t of g.tiles) hidden.add(t.id);
    }
  }
  return hidden;
}

export interface TermiteAgent {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  phase: number;
  speed: number;
  size: number;
  wallCrawl: boolean;
}

export interface HeartParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  rot: number;
  color: string;
}

export interface SleepLetter {
  char: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  age: number;
  life: number;
}

export interface CrayonStroke {
  points: { x: number; y: number }[];
  color: string;
}

export interface ShatterShard {
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  size: number;
  img: HTMLCanvasElement;
  poly: { x: number; y: number }[];
  srcW: number;
  srcH: number;
}

export interface ShatterFiber {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  rot: number;
  vRot: number;
  color: string;
  alpha: number;
}

export interface Level4RuntimeState {
  moBirdActive: boolean;
  moBirdAge: number;
  moBirdPecked: boolean;
  moBirdTargetX: number;
  moBirdTargetY: number;
  termites: TermiteAgent[];
  hearts: HeartParticle[];
  heartSpawnTimer: number;
  sleepLetters: SleepLetter[];
  sleepSpawnTimer: number;
  crayonStrokes: CrayonStroke[];
  crayonColorIdx: number;
  crayonActive: boolean;
  isDrawingCrayon: boolean;
  shatterActive: boolean;
  shatterGroupId: string | null;
  shatterShards: ShatterShard[];
  shatterFibers: ShatterFiber[];
  shatterCenter: { x: number; y: number };
  shatterTiles: LetterTile[];
  oiJumpAge: number;
  oiJumpGroupId: string | null;
  motIndex: number;
  motTimer: number;
  lastMotGroupId: string | null;
  toCourtIndex: number;
  toCourtTimer: number;
  lastToCourtGroupId: string | null;
  titBeepTimer: number;
  tomSpreadAnim: number;
  toiDarkAnim: number;
  timSacPurpleAnim: number;
  tiMemeAnim: number;
  tiMemeGroupId: string | null;
  tiMemeAge: number;
  timActive: boolean;
  itFallingActive: boolean;
  itFallingAge: number;
  itTileIds: string[];
  itFallTileMeta: Record<string, { delay: number; side: number; spin: number }>;
  itFallBodies: Record<
    string,
    {
      ox: number;
      oy: number;
      vx: number;
      vy: number;
      rot: number;
      vRot: number;
      delay: number;
      started: boolean;
      settled: boolean;
    }
  >;
  imActive: boolean;
  imWarnedMuted: boolean;
  lastSeenIds: Record<string, string | null>;
  tiHoiActive: boolean;
  toHatHoiCenter: { x: number; y: number } | null;
  otFireDirX: number;
  otFireDirY: number;
  otBreathingFire: boolean;
  burningTiles: Record<string, number>;
  door4Anim: number;
  hadDoor4Open: boolean;
  lockedDoor4: boolean;
  inRoom5: boolean;
  reachedLevel5: boolean;
  otSayCooldown: number;
}

export const CRAYON_COLORS = ['#dc2626', '#2563eb', '#16a34a', '#ea580c', '#9333ea', '#eab308'];

export function createInitialLevel4State(): Level4RuntimeState {
  return {
    moBirdActive: false,
    moBirdAge: 0,
    moBirdPecked: false,
    moBirdTargetX: 0,
    moBirdTargetY: 0,
    termites: [],
    hearts: [],
    heartSpawnTimer: 0,
    sleepLetters: [],
    sleepSpawnTimer: 0,
    crayonStrokes: [],
    crayonColorIdx: 0,
    crayonActive: false,
    isDrawingCrayon: false,
    shatterActive: false,
    shatterGroupId: null,
    shatterShards: [],
    shatterFibers: [],
    shatterCenter: { x: 480, y: 2440 },
    shatterTiles: [],
    oiJumpAge: 99,
    oiJumpGroupId: null,
    motIndex: 0,
    motTimer: 0,
    lastMotGroupId: null,
    toCourtIndex: 0,
    toCourtTimer: 0,
    lastToCourtGroupId: null,
    titBeepTimer: 0,
    tomSpreadAnim: 0,
    toiDarkAnim: 0,
    timSacPurpleAnim: 0,
    tiMemeAnim: 0,
    tiMemeGroupId: null,
    tiMemeAge: 0,
    timActive: false,
    itFallingActive: false,
    itFallingAge: 0,
    itTileIds: [],
    itFallTileMeta: {},
    itFallBodies: {},
    imActive: false,
    imWarnedMuted: false,
    lastSeenIds: {},
    tiHoiActive: false,
    toHatHoiCenter: null,
    otFireDirX: 1,
    otFireDirY: -0.2,
    otBreathingFire: false,
    otSayCooldown: 0,
    burningTiles: {},
    door4Anim: 0,
    hadDoor4Open: false,
    lockedDoor4: false,
    inRoom5: false,
    reachedLevel5: false,
  };
}

export function getGroupBounds(group: WordGroup, cfg: WorldConfig) {
  const baseTiles = group.tiles.filter((t) => !isToneChar(t.char));
  const ref = baseTiles.length > 0 ? baseTiles : group.tiles;
  const minX = Math.min(...ref.map((t) => t.vx));
  const maxX = Math.max(...ref.map((t) => t.vx)) + cfg.tileSize;
  const minY = Math.min(...ref.map((t) => t.vy - t.z));
  const maxY = Math.max(...ref.map((t) => t.vy - t.z + getTileTotalHeight(t.char, cfg)));
  return { minX, maxX, minY, maxY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, w: maxX - minX, h: maxY - minY };
}

function drawCutoutImage(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement | null,
  cx: number,
  cy: number,
  targetW: number,
  time: number,
  tiltAmp = 0.035,
  keepFrame = false,
  bobAmp = 2.6
) {
  if (!sprite) return;
  const bob = Math.sin(time * 2.8) * bobAmp;
  const drawW = targetW;
  const drawH = drawW * (sprite.height / Math.max(1, sprite.width));
  ctx.save();
  ctx.translate(cx, cy + bob);
  if (tiltAmp > 0) ctx.rotate(Math.sin(time * 1.9) * tiltAmp);
  if (keepFrame) {
    ctx.fillStyle = '#fffef8';
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(-drawW / 2 - 5, -drawH / 2 - 5, drawW + 10, drawH + 10, 8);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(38, 24, 16, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, drawH * 0.44, drawW * 0.36, Math.max(5, drawH * 0.08), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.drawImage(sprite, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

let crayonCacheCanvas: HTMLCanvasElement | null = null;
let crayonCacheCtx: CanvasRenderingContext2D | null = null;
let crayonCacheStrokesRef: Level4RuntimeState['crayonStrokes'] | null = null;
let crayonCacheCount = -1;
let crayonCacheLastLen = -1;
let crayonCacheOriginX = 0;
let crayonCacheOriginY = 0;

/** Draw wax crayon drawings (cached onto an offscreen canvas beneath tiles) */
export function drawLevel4CrayonLayer(
  ctx: CanvasRenderingContext2D,
  st: Level4RuntimeState,
  cfg?: WorldConfig
) {
  const strokes = st.crayonStrokes;
  if (strokes.length === 0) {
    crayonCacheStrokesRef = null;
    crayonCacheCount = 0;
    crayonCacheLastLen = 0;
    return;
  }

  const lastLen = strokes[strokes.length - 1]?.points.length ?? 0;
  const dirty =
    !crayonCacheCanvas ||
    !crayonCacheCtx ||
    crayonCacheStrokesRef !== strokes ||
    crayonCacheCount !== strokes.length ||
    crayonCacheLastLen !== lastLen;

  if (dirty) {
    let minX = cfg ? cfg.roomLeft - 16 : Infinity;
    let minY = cfg ? cfg.room4Top - 16 : Infinity;
    let maxX = cfg ? cfg.roomRight + 16 : -Infinity;
    let maxY = cfg ? cfg.room4Bottom + 16 : -Infinity;
    if (!cfg) {
      for (const s of strokes) {
        for (const p of s.points) {
          if (p.x - 16 < minX) minX = p.x - 16;
          if (p.y - 16 < minY) minY = p.y - 16;
          if (p.x + 16 > maxX) maxX = p.x + 16;
          if (p.y + 16 > maxY) maxY = p.y + 16;
        }
      }
    }
    const w = Math.max(1, Math.ceil(maxX - minX));
    const h = Math.max(1, Math.ceil(maxY - minY));
    if (!crayonCacheCanvas) {
      crayonCacheCanvas = document.createElement('canvas');
      crayonCacheCtx = crayonCacheCanvas.getContext('2d');
    }
    if (crayonCacheCanvas.width !== w || crayonCacheCanvas.height !== h) {
      crayonCacheCanvas.width = w;
      crayonCacheCanvas.height = h;
    }
    crayonCacheOriginX = minX;
    crayonCacheOriginY = minY;

    if (crayonCacheCtx) {
      const cctx = crayonCacheCtx;
      cctx.clearRect(0, 0, w, h);
      cctx.save();
      cctx.translate(-minX, -minY);
      cctx.lineCap = 'round';
      cctx.lineJoin = 'round';
      for (const stroke of strokes) {
        if (stroke.points.length < 2) continue;
        cctx.strokeStyle = stroke.color;
        cctx.beginPath();
        cctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++) {
          cctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        cctx.globalAlpha = 0.72;
        cctx.lineWidth = 8;
        cctx.stroke();
        cctx.globalAlpha = 0.3;
        cctx.lineWidth = 12;
        cctx.stroke();
      }
      cctx.restore();
    }
    crayonCacheStrokesRef = strokes;
    crayonCacheCount = strokes.length;
    crayonCacheLastLen = lastLen;
  }

  if (crayonCacheCanvas) {
    ctx.drawImage(crayonCacheCanvas, crayonCacheOriginX, crayonCacheOriginY);
  }
}

/** Draw floor layer effects: tởm puddle, tổ real bird nest photo, mối termites */
export function drawLevel4FloorEffects(
  ctx: CanvasRenderingContext2D,
  groups: WordGroup[],
  st: Level4RuntimeState,
  cfg: WorldConfig,
  time: number
) {
  // tởm: realistic gross dark olive-green slimy moldy ooze splatter spreading around the word
  const tomHoi = groups.find((g) => g.isTomHornHoi);
  if (tomHoi && st.tomSpreadAnim > 0.02) {
    const b = getGroupBounds(tomHoi, cfg);
    const slimeSpr = tomSlimeSprite.get();
    if (slimeSpr) {
      const sz = 140 + st.tomSpreadAnim * 210;
      const drawH = sz * (slimeSpr.height / Math.max(1, slimeSpr.width));
      ctx.save();
      ctx.globalAlpha = Math.min(0.95, 0.28 + st.tomSpreadAnim * 0.72);
      ctx.translate(b.cx, b.cy + 8);
      ctx.rotate(Math.sin(time * 0.6) * 0.03);
      const pulse = 1 + Math.sin(time * 2.1) * 0.025;
      ctx.scale(pulse, pulse);
      ctx.drawImage(slimeSpr, -sz / 2, -drawH / 2, sz, drawH);
      ctx.restore();
    } else {
      const r = 60 + st.tomSpreadAnim * 180;
      ctx.save();
      const grad = ctx.createRadialGradient(b.cx, b.cy, 10, b.cx, b.cy, r);
      grad.addColorStop(0, 'rgba(30, 58, 18, 0.85)');
      grad.addColorStop(1, 'rgba(54, 82, 22, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.cx, b.cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // tổ: real woven bird nest photo positioned right beneath "tổ" so the letters sit inside the nest
  const toHoi = groups.find((g) => g.isToHatHoi);
  if (toHoi) {
    const b = getGroupBounds(toHoi, cfg);
    st.toHatHoiCenter = { x: b.cx, y: b.cy };
    const nestSpr = toNestSprite.get();
    if (nestSpr) {
      const drawW = Math.max(176, b.w + 76);
      const drawH = drawW * (nestSpr.height / Math.max(1, nestSpr.width)) * 0.72;
      ctx.save();
      ctx.fillStyle = 'rgba(38, 24, 16, 0.16)';
      ctx.beginPath();
      ctx.ellipse(b.cx, b.maxY + 4, drawW * 0.42, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(nestSpr, b.cx - drawW / 2, b.maxY - drawH * 0.64, drawW, drawH);
      ctx.restore();
    }
  } else {
    st.toHatHoiCenter = null;
  }

  // mối: REAL macro termite PNG cutout scurrying outward from the word "mối" onto floor & walls
  if (st.termites.length > 0) {
    const tmSpr = moiTermiteSprite.get();
    ctx.save();
    for (const tm of st.termites) {
      ctx.save();
      ctx.translate(tm.x, tm.y);
      ctx.rotate(tm.angle + Math.sin(time * 26 + tm.phase) * 0.14);
      if (tmSpr) {
        const w = tm.size * 5.2;
        const h = w * (tmSpr.height / Math.max(1, tmSpr.width));
        ctx.drawImage(tmSpr, -w / 2, -h / 2, w, h);
      } else {
        ctx.fillStyle = '#8d5932';
        ctx.beginPath();
        ctx.ellipse(0, 0, tm.size * 1.1, tm.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

/** Draw all per-word photo cutouts, game-native translucent speech bubbles, bird, hearts & crayon */
export function drawLevel4ForegroundEffects(
  ctx: CanvasRenderingContext2D,
  groups: WordGroup[],
  st: Level4RuntimeState,
  cfg: WorldConfig,
  time: number,
  cursorWorld: { x: number; y: number },
  minBubbleTopY = 12
) {
  for (const g of groups) {
    const b = getGroupBounds(g, cfg);
    const refTiles = g.tiles.filter((t) => !isToneChar(t.char));
    const bubbleTiles = refTiles.length > 0 ? refTiles : g.tiles;

    // im: translucent game speech bubble if muted when formed
    if (g.isIm && st.imWarnedMuted) {
      drawOriginalSpeechBubble(
        ctx,
        bubbleTiles,
        cfg,
        'bật âm thanh và ghép lại từ để xem hiệu ứng của từ',
        1,
        time,
        minBubbleTopY
      );
    }

    // ít
    if (g.isIt) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, 'sao ít chữ thế?', 1, time, minBubbleTopY);
    }

    // mi
    if (g.isMi) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, 'tau làm sao?', 1, time, minBubbleTopY);
    }

    // mí: TWO static symmetric realistic eyelids/eyes at the exact SAME height; left eye horizontally mirrored
    if (g.isMiSac) {
      const eyeSpr = miEyelidSprite.get();
      if (eyeSpr && refTiles.length > 0) {
        const orderedBase = [...refTiles].sort((a, z) => a.vx - z.vx);
        const drawW = 54;
        const drawH = drawW * (eyeSpr.height / Math.max(1, eyeSpr.width));
        const sharedEy = b.minY - 34 - drawH * 0.35;
        ctx.save();
        for (let ei = 0; ei < Math.min(2, orderedBase.length); ei++) {
          const lt = orderedBase[ei];
          const ex = lt.vx + cfg.tileSize * 0.5;
          ctx.save();
          ctx.translate(ex, sharedEy);
          // Mirror the left eye horizontally so left & right face opposite directions symmetrically
          if (ei === 0) ctx.scale(-1, 1);
          ctx.drawImage(eyeSpr, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // mít: real jackfruit cutout photo replacing hidden letters (like "cá")
    if (g.isMit) {
      drawCutoutImage(ctx, mitSprite.get(), b.cx, b.cy, 128, time, 0.03);
    }

    // mô
    if (g.isMo) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, 'ở mô á? ở ni nì!', 1, time, minBubbleTopY);
    }

    // mố: real concrete bridge abutment photo replacing hidden letters (like "cá")
    if (g.isMoSac) {
      drawCutoutImage(ctx, moBridgeSprite.get(), b.cx, b.cy + 4, 162, time, 0, false, 0);
    }

    // môi: real glossy lips cutout perched cleanly BELOW the visible word so letters are never covered
    if (g.isMoi) {
      const lipsSpr = moiSprite.get();
      if (lipsSpr) {
        const drawW = 86;
        const drawH = drawW * (lipsSpr.height / Math.max(1, lipsSpr.width));
        drawCutoutImage(
          ctx,
          lipsSpr,
          b.cx,
          b.maxY + drawH * 0.5 + 4,
          drawW,
          time,
          0.025,
          false,
          1.2
        );
      }
    }

    // mốt: counts "hai mươi mốt" -> "chín mươi mốt", 31 uppercase, STOPS at 91 (never loops)
    if (g.isMot) {
      const words = [
        'hai mươi mốt',
        '**BA MƯƠI MỐT**',
        'bốn mươi mốt',
        'năm mươi mốt',
        'sáu mươi mốt',
        'bảy mươi mốt',
        'tám mươi mốt',
        'chín mươi mốt',
      ];
      drawOriginalSpeechBubble(
        ctx,
        bubbleTiles,
        cfg,
        words[Math.min(words.length - 1, st.motIndex)],
        1,
        time,
        minBubbleTopY
      );
    }

    // mở
    if (g.isMoHornHoi) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, '**VỪNG ƠI, MỞ RAAAA!**', 1, time, minBubbleTopY);
    }

    // mới: crisp blinking sparkly badge
    if (g.isMoiHornSac) {
      const blinkOn = Math.floor(time * 5.2) % 2 === 0;
      ctx.save();
      ctx.translate(b.maxX + 18, b.minY + 4);
      ctx.rotate(0.16 + Math.sin(time * 4) * 0.05);
      ctx.fillStyle = blinkOn ? '#ef4444' : '#facc15';
      ctx.strokeStyle = '#261810';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const r = i % 2 === 0 ? 22 : 14;
        const a = (i / 12) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = blinkOn ? '#fef08a' : '#7f1d1d';
      ctx.font = '700 11px "Mynerve", cursive';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MỚI!', 0, 1);
      ctx.restore();
    }

    // ổ: real square electrical outlet photo sized to match the word tile (hidden letters)
    if (g.isOHatHoi) {
      const outletSpr = oOutletSprite.get();
      if (outletSpr) {
        const oy = b.minY + (b.h - cfg.tileSize) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(b.minX, oy, cfg.tileSize, cfg.tileSize, 4);
        ctx.clip();
        ctx.drawImage(outletSpr, b.minX - 4, oy - 4, cfg.tileSize + 8, cfg.tileSize + 8);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = '#261810';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(b.minX, oy, cfg.tileSize, cfg.tileSize);
        ctx.restore();
      }
    }

    // ố: realistic irregular aged tea/rust water stain PNG overlay across the letters
    if (g.isOHatSac) {
      const stainSpr = oStainSprite.get();
      if (stainSpr) {
        const sw = Math.max(82, b.w + 26);
        const sh = sw * (stainSpr.height / Math.max(1, stainSpr.width));
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.88;
        ctx.drawImage(stainSpr, b.cx - sw / 2, b.cy - sh / 2 + 2, sw, sh);
        ctx.restore();
      }
    }

    // ôi
    if (g.isOi) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, 'ôi loài người...', 1, time, minBubbleTopY);
    }

    // ổi: real fresh green guava photo replacing hidden letters (like "cá")
    if (g.isOiHoi) {
      drawCutoutImage(ctx, oiGuavaSprite.get(), b.cx, b.cy, 108, time, 0.03);
    }

    // ối
    if (g.isOiSac) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, '**ối!**', 1, time, minBubbleTopY);
    }

    // ôm: restored smaller, thinner curved hugging arms
    if (g.isOm) {
      ctx.save();
      const midX = b.cx;
      const midY = b.cy + 4;
      const squeeze = 1.8 * Math.sin(time * 3.8);
      ctx.strokeStyle = '#261810';
      ctx.lineWidth = 2.0;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.minX + 10, midY - 4);
      ctx.quadraticCurveTo(midX, midY - 14 - squeeze, b.maxX - 24, midY + 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(b.maxX - 10, midY - 4);
      ctx.quadraticCurveTo(midX, midY + 14 + squeeze, b.minX + 24, midY + 2);
      ctx.stroke();
      ctx.fillStyle = '#e11d48';
      const hx = midX;
      const hy = b.minY - 14 - Math.abs(Math.sin(time * 3)) * 3.5;
      ctx.beginPath();
      ctx.moveTo(hx, hy + 3.5);
      ctx.bezierCurveTo(hx - 6.5, hy - 2.5, hx - 6.5, hy - 9, hx, hy - 4);
      ctx.bezierCurveTo(hx + 6.5, hy - 9, hx + 6.5, hy - 2.5, hx, hy + 3.5);
      ctx.fill();
      ctx.restore();
    }

    // ốm: pale sickly green-blue wash covering ALL letters AND acute accent + REAL damp towel photo
    if (g.isOmSac) {
      ctx.save();
      ctx.fillStyle = 'rgba(116, 206, 152, 0.42)';
      for (const t of g.tiles) {
        const th = getTileTotalHeight(t.char, cfg);
        ctx.beginPath();
        ctx.roundRect(t.vx - 2, t.vy - t.z - 2, cfg.tileSize + 4, th + 4, 6);
        ctx.fill();
      }
      // Subtle sweat droplet
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(b.minX + 4, b.minY + 12 + ((time * 18) % 24), 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      const towelSpr = omWetTowelSprite.get();
      if (towelSpr) {
        const tw = 64;
        const th = tw * (towelSpr.height / Math.max(1, towelSpr.width));
        ctx.save();
        ctx.drawImage(towelSpr, b.cx - tw / 2, b.minY - th * 0.62, tw, th);
        ctx.restore();
      }
    }

    // ở
    if (g.isOHornHoi) {
      drawOriginalSpeechBubble(
        ctx,
        bubbleTiles,
        cfg,
        'tôi là người Nam Định (nay là Ninh Bình) lên Hà Nội ở',
        1,
        time,
        minBubbleTopY
      );
    }

    // ơi
    if (g.isOiHorn) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, 'dạ!', 1, time, minBubbleTopY);
    }

    // ới
    if (g.isOiHornSac) {
      drawOriginalSpeechBubble(ctx, bubbleTiles, cfg, 'tôi đây!', 1, time, minBubbleTopY);
    }

    // ớt: "CAY QUÁ!!!" placed RIGHT ABOVE the active fire stream toward cursor
    if (g.isOt && st.otBreathingFire) {
      const dx = cursorWorld.x - b.cx;
      const dy = cursorWorld.y - b.cy;
      const dist = Math.min(280, Math.max(70, Math.hypot(dx, dy)));
      const ang = Math.atan2(dy, dx);
      const midX = b.cx + Math.cos(ang) * dist * 0.48;
      const midY = b.cy + Math.sin(ang) * dist * 0.48 - 38;
      const fakeTile: LetterTile = {
        ...bubbleTiles[0],
        vx: midX - cfg.tileSize / 2,
        vy: midY,
        z: 0,
      };
      drawOriginalSpeechBubble(ctx, [fakeTile], cfg, '**CAY QUÁ!!!**', 1, time, minBubbleTopY);
    }

    // tí: real zodiac rat photo replacing hidden letters + "chít chít" translucent bubble
    if (g.isTiSac) {
      drawCutoutImage(ctx, tiRatSprite.get(), b.cx, b.cy, 128, time, 0.035);
      const ratAnchor: LetterTile = {
        ...bubbleTiles[0],
        vx: b.cx - cfg.tileSize / 2,
        vy: b.cy - 44,
        z: 0,
      };
      drawOriginalSpeechBubble(ctx, [ratAnchor], cfg, 'chít chít', 1, time, minBubbleTopY);
    }

    // tố: 3-line court accusation dialogue — plays ONCE and stops on last line (never repeats)
    if (g.isToHatSac) {
      const courtLines = [
        'thưa tòa',
        "bị cáo đã dùng từ 'đường Xá' thay vì 'đường Sá' ạ",
        'tội này đáng ba buổi bồi bổ chính tả',
      ];
      drawOriginalSpeechBubble(
        ctx,
        bubbleTiles,
        cfg,
        courtLines[Math.min(courtLines.length - 1, st.toCourtIndex)],
        1,
        time,
        minBubbleTopY
      );
    }

    // tôm: real cooked shrimp photo replacing hidden letters (like "cá")
    if (g.isTom) {
      drawCutoutImage(ctx, tomSprite.get(), b.cx, b.cy, 134, time, 0.035);
    }

    // tốt: real chess pawn giving thumbs-up photo replacing hidden letters (like "cá")
    if (g.isTot) {
      drawCutoutImage(ctx, totSprite.get(), b.cx, b.cy, 118, time, 0.025);
    }
  }

  // tởm: "eo ơi..." belongs to OTHER nearby letters reacting in disgust, NOT "tởm" itself
  const tomDisgustGroup = groups.find((g) => g.isTomHornHoi);
  if (tomDisgustGroup) {
    const tb = getGroupBounds(tomDisgustGroup, cfg);
    const hiddenSet = getHiddenLevel4TileIds(groups);
    const others = groups
      .filter((og) => {
        if (og.id === tomDisgustGroup.id) return false;
        if (og.tiles.every((t) => hiddenSet.has(t.id) || isToneChar(t.char))) return false;
        const ob = getGroupBounds(og, cfg);
        return ob.cy >= cfg.room4Top - 20 && ob.cy <= cfg.room4Bottom + 20;
      })
      .map((og) => {
        const ob = getGroupBounds(og, cfg);
        return { og, dist: Math.hypot(ob.cx - tb.cx, ob.cy - tb.cy) };
      })
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);
    for (const { og } of others) {
      const ref = og.tiles.filter((t) => !isToneChar(t.char));
      drawOriginalSpeechBubble(
        ctx,
        ref.length > 0 ? ref : og.tiles,
        cfg,
        'eo ơi...',
        1,
        time,
        minBubbleTopY
      );
    }
  }

  // mổ: REAL flying bird photo flies in ABOVE the word, pecks ON TOP of its head, and flies away
  if (st.moBirdActive) {
    const birdSpr = moBirdSprite.get();
    const t = st.moBirdAge;
    let bx = st.moBirdTargetX - 280;
    let by = st.moBirdTargetY - 210;
    let tilt = 0.08;
    if (t < 0.75) {
      const p = t / 0.75;
      bx = st.moBirdTargetX - 280 * (1 - p);
      by = st.moBirdTargetY - 210 * (1 - p * p) - 62;
      tilt = 0.14;
    } else if (t < 1.55) {
      const peckWave = Math.sin((t - 0.75) * 28);
      bx = st.moBirdTargetX - 18;
      by = st.moBirdTargetY - 66 + (peckWave > 0 ? 18 : 0);
      tilt = peckWave > 0 ? 0.56 : -0.08;
    } else {
      const p = Math.min(1, (t - 1.55) / 0.85);
      bx = st.moBirdTargetX - 18 + 320 * p;
      by = st.moBirdTargetY - 66 - 210 * p * p;
      tilt = -0.22;
    }
    if (birdSpr) {
      const drawW = 104;
      const drawH = drawW * (birdSpr.height / Math.max(1, birdSpr.width));
      const flapScaleY = 1 + Math.sin(time * 22) * 0.06;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(tilt);
      ctx.scale(1, flapScaleY);
      ctx.drawImage(birdSpr, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }
  }

  // tim: floating romantic hearts
  if (st.hearts.length > 0) {
    ctx.save();
    for (const h of st.hearts) {
      const a = 1 - h.age / h.life;
      if (a <= 0.02) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(h.x, h.y);
      ctx.rotate(h.rot);
      ctx.fillStyle = h.color;
      const sz = h.size;
      ctx.beginPath();
      ctx.moveTo(0, sz * 0.4);
      ctx.bezierCurveTo(-sz, -sz * 0.4, -sz, -sz * 1.15, 0, -sz * 0.45);
      ctx.bezierCurveTo(sz, -sz * 1.15, sz, -sz * 0.4, 0, sz * 0.4);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // mớ: chaotic flying sleep-talk letters & diacritics
  if (st.sleepLetters.length > 0) {
    ctx.save();
    ctx.font = '700 24px "Mynerve", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const sl of st.sleepLetters) {
      const a = 1 - sl.age / sl.life;
      if (a <= 0.02) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.rot);
      ctx.fillStyle = '#4c1d95';
      ctx.fillText(sl.char, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // tơi: actual rendered wooden letter blocks fractured into clipped jagged polygon shards + fine fibers
  if (st.shatterActive && st.shatterShards.length > 0) {
    ctx.save();
    for (const sh of st.shatterShards) {
      ctx.save();
      ctx.translate(sh.x, sh.y);
      ctx.rotate(sh.rot);
      ctx.beginPath();
      for (let i = 0; i < sh.poly.length; i++) {
        if (i === 0) ctx.moveTo(sh.poly[i].x, sh.poly[i].y);
        else ctx.lineTo(sh.poly[i].x, sh.poly[i].y);
      }
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.drawImage(sh.img, -sh.srcW / 2, -sh.srcH / 2, sh.srcW, sh.srcH);
      ctx.restore();
      ctx.strokeStyle = 'rgba(38, 24, 16, 0.65)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();
    }
    for (const fb of st.shatterFibers) {
      ctx.save();
      ctx.globalAlpha = fb.alpha;
      ctx.translate(fb.x, fb.y);
      ctx.rotate(fb.rot);
      ctx.strokeStyle = fb.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-fb.len / 2, 0);
      ctx.lineTo(fb.len / 2, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    if (st.shatterTiles.length > 0) {
      drawOriginalSpeechBubble(
        ctx,
        st.shatterTiles,
        cfg,
        'nhấn vào mảnh vỡ để ghép lại!',
        1,
        time,
        minBubbleTopY
      );
    }
  }

  // tô: shaded wax crayon with conical tip & torn paper wrapper following cursor
  if (st.crayonActive) {
    const color = CRAYON_COLORS[st.crayonColorIdx % CRAYON_COLORS.length];
    ctx.save();
    ctx.translate(cursorWorld.x, cursorWorld.y);
    ctx.rotate(-0.66);
    // Wax tip & barrel
    const cg = ctx.createLinearGradient(0, -8, 0, 8);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.22, color);
    cg.addColorStop(0.85, color);
    cg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(14, -7.5);
    ctx.lineTo(54, -7.5);
    ctx.lineTo(54, 7.5);
    ctx.lineTo(14, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#261810';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Paper sleeve
    ctx.fillStyle = '#faf5e4';
    ctx.fillRect(19, -7.6, 26, 15.2);
    ctx.strokeRect(19, -7.6, 26, 15.2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(23, -7);
    ctx.lineTo(23, 7);
    ctx.moveTo(41, -7);
    ctx.lineTo(41, 7);
    ctx.stroke();
    ctx.restore();
  }
}

/** Screen-space overlays for tím, tối, and exact centered "ti" meme image */
export function drawLevel4ScreenOverlays(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  st: Level4RuntimeState,
  _time: number
) {
  if (st.timSacPurpleAnim > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(126, 34, 206, ${(0.32 * st.timSacPurpleAnim).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  if (st.toiDarkAnim > 0.01) {
    ctx.save();
    ctx.fillStyle = `rgba(12, 10, 18, ${(0.62 * st.toiDarkAnim).toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.restore();
  }

  if (st.tiMemeAnim > 0.01) {
    const img = getExactTiMemeImage();
    if (img) {
      const natW = img.width || 1;
      const natH = img.height || 1;
      const maxW = viewW * 0.72;
      const maxH = viewH * 0.62;
      const fitScale = Math.min(maxW / natW, maxH / natH);
      const drawW = Math.round(natW * fitScale);
      const drawH = Math.round(natH * fitScale);
      const cx = Math.round((viewW - drawW) / 2);
      const cy = Math.round((viewH - drawH) / 2);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, st.tiMemeAnim));
      ctx.drawImage(img, cx, cy, drawW, drawH);
      ctx.restore();
    }
  }
}

/** Intense directed fire stream from "ớt" toward mouse cursor */
export function drawOtDirectedFireBreath(
  ctx: CanvasRenderingContext2D,
  otGroup: WordGroup,
  targetX: number,
  targetY: number,
  cfg: WorldConfig,
  time: number
) {
  const b = getGroupBounds(otGroup, cfg);
  const dx = targetX - b.cx;
  const dy = targetY - b.cy;
  const dist = Math.min(340, Math.max(95, Math.hypot(dx, dy)));
  const ang = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(b.cx, b.cy - 4);
  ctx.rotate(ang);
  ctx.globalCompositeOperation = 'lighter';

  // Core roaring flame cone
  for (let i = 0; i < 28; i++) {
    const phase = (time * 6.0 + i / 28) % 1;
    const px = 18 + phase * dist;
    const spread = Math.sin(i * 9.1 + time * 22) * 0.52 * (12 + phase * 62);
    const r = (18 + phase * 34) * (1 - phase * 0.42);
    const grad = ctx.createRadialGradient(px, spread, 1, px, spread, r);
    if (phase < 0.28) {
      grad.addColorStop(0, `rgba(255, 255, 224, ${0.95 * (1 - phase)})`);
      grad.addColorStop(0.48, `rgba(253, 186, 116, ${0.8 * (1 - phase)})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    } else {
      grad.addColorStop(0, `rgba(251, 146, 60, ${0.86 * (1 - phase)})`);
      grad.addColorStop(0.55, `rgba(220, 38, 38, ${0.62 * (1 - phase)})`);
      grad.addColorStop(1, 'rgba(127, 29, 29, 0)');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, spread, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Flying ember sparks
  ctx.fillStyle = 'rgba(255, 244, 179, 0.92)';
  for (let k = 0; k < 14; k++) {
    const p = (time * 4.5 + k * 0.071) % 1;
    const sx = 24 + p * (dist + 40);
    const sy = Math.sin(k * 13.7 + time * 14) * (8 + p * 54);
    ctx.beginPath();
    ctx.arc(sx, sy, 2.2 * (1 - p * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Return IDs of non-"ớt" letter tiles hit by the active cursor-directed fire stream */
export function getOtFireHitTileIds(
  otGroup: WordGroup,
  tiles: LetterTile[],
  targetX: number,
  targetY: number,
  cfg: WorldConfig
): string[] {
  const b = getGroupBounds(otGroup, cfg);
  const dx = targetX - b.cx;
  const dy = targetY - b.cy;
  const dist = Math.min(340, Math.max(95, Math.hypot(dx, dy)));
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const otIds = new Set(otGroup.tiles.map((t) => t.id));
  const hits: string[] = [];
  for (const t of tiles) {
    if (otIds.has(t.id)) continue;
    const tx = t.vx + cfg.tileSize / 2 - b.cx;
    const ty = t.vy - t.z + getTileTotalHeight(t.char, cfg) / 2 - b.cy;
    const proj = tx * ux + ty * uy;
    if (proj < 14 || proj > dist + 18) continue;
    const perp = Math.abs(-tx * uy + ty * ux);
    const coneHalfW = 24 + (proj / dist) * 42;
    if (perp <= coneHalfW) {
      hits.push(t.id);
    }
  }
  return hits;
}

/** Spawn small organic flames burning on top of any tile scorched by "ớt" fire */
export function drawTileTemporaryFlames(
  ctx: CanvasRenderingContext2D,
  tile: LetterTile,
  intensity: number,
  cfg: WorldConfig,
  time: number
) {
  const cx = tile.vx + cfg.tileSize / 2;
  const topY = tile.vy - tile.z + 6;
  ctx.save();
  ctx.fillStyle = `rgba(220, 38, 38, ${(0.28 * intensity).toFixed(3)})`;
  ctx.beginPath();
  ctx.roundRect(tile.vx, tile.vy - tile.z, cfg.tileSize, getTileTotalHeight(tile.char, cfg), 5);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const ox = (i - 1.5) * 11 + Math.sin(time * 14 + i * 2) * 3;
    const h = (18 + Math.sin(time * 18 + i * 1.7) * 7) * intensity;
    const grad = ctx.createRadialGradient(cx + ox, topY - h * 0.35, 1, cx + ox, topY - h * 0.2, h * 0.72);
    grad.addColorStop(0, 'rgba(255, 250, 190, 0.92)');
    grad.addColorStop(0.5, 'rgba(251, 146, 60, 0.72)');
    grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx + ox, topY - h * 0.32, 9, h * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function spawnTermites(st: Level4RuntimeState, cx: number, cy: number, cfg: WorldConfig) {
  const arr: TermiteAgent[] = [];
  for (let i = 0; i < 28; i++) {
    const a = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.35;
    const wallCrawl = i >= 20;
    // ALL termites emerge directly FROM the word "mối" itself!
    arr.push({
      x: cx + (Math.random() - 0.5) * 28,
      y: cy + (Math.random() - 0.5) * 14,
      vx: Math.cos(a) * (70 + Math.random() * 95),
      vy: Math.sin(a) * (70 + Math.random() * 95),
      angle: a,
      phase: Math.random() * Math.PI * 2,
      speed: 75 + Math.random() * 105,
      size: 4.5 + Math.random() * 2.2,
      wallCrawl,
    });
  }
  st.termites = arr;
  void cfg;
}

/** Snapshot each letter tile of "tơi" and fracture the real rendered tile into clipped polygon shards + fibers */
export function spawnShatterShards(st: Level4RuntimeState, group: WordGroup, cfg: WorldConfig) {
  const b = getGroupBounds(group, cfg);
  st.shatterCenter = { x: b.cx, y: b.cy };
  st.shatterGroupId = group.id;
  st.shatterTiles = group.tiles;
  st.shatterActive = true;
  const shards: ShatterShard[] = [];
  const fibers: ShatterFiber[] = [];

  for (const tile of group.tiles) {
    if (isToneChar(tile.char)) continue;
    const srcW = cfg.tileSize + 10;
    const srcH = getTileTotalHeight(tile.char, cfg) + 10;
    const tileCanvas = document.createElement('canvas');
    tileCanvas.width = srcW;
    tileCanvas.height = srcH;
    const tctx = tileCanvas.getContext('2d');
    if (tctx) {
      draw25DTile(
        tctx,
        { ...tile, vx: 5, vy: 5, z: 0 },
        cfg,
        {
          isTaCharacter: false,
          isHovered: false,
          isDragging: false,
          isReplaceTarget: false,
          isInsertTarget: false,
          isQuaGlow: false,
          skipShadow: true,
          time: 0,
        }
      );
    }

    const ox = tile.vx + cfg.tileSize / 2;
    const oy = tile.vy - tile.z + getTileTotalHeight(tile.char, cfg) / 2;
    const hw = srcW / 2;
    const hh = srcH / 2;
    // Slice the actual wooden letter tile into 6 organic jagged radial fracture wedges
    const wedges = 6;
    for (let k = 0; k < wedges; k++) {
      const a0 = (Math.PI * 2 * k) / wedges;
      const a1 = (Math.PI * 2 * (k + 1)) / wedges;
      const aMid = (a0 + a1) / 2;
      const poly = [
        { x: (Math.random() - 0.5) * 6, y: (Math.random() - 0.5) * 6 },
        { x: Math.cos(a0) * hw * 1.15, y: Math.sin(a0) * hh * 1.15 },
        { x: Math.cos(aMid) * hw * (0.95 + Math.random() * 0.25), y: Math.sin(aMid) * hh * (0.95 + Math.random() * 0.25) },
        { x: Math.cos(a1) * hw * 1.15, y: Math.sin(a1) * hh * 1.15 },
      ];
      const spd = 95 + Math.random() * 145;
      shards.push({
        ox,
        oy,
        x: ox + Math.cos(aMid) * 6,
        y: oy + Math.sin(aMid) * 6,
        vx: Math.cos(aMid) * spd,
        vy: Math.sin(aMid) * spd - 35,
        rot: (Math.random() - 0.5) * 0.12,
        vRot: (Math.random() - 0.5) * 7.5,
        size: 16,
        img: tileCanvas,
        poly,
        srcW,
        srcH,
      });
    }
    // Fine loose paper/wood fibers drifting outward
    const fiberColors = ['#d8ccb4', '#a8967c', '#261810', '#e6dac4'];
    for (let f = 0; f < 10; f++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 165;
      fibers.push({
        x: ox + (Math.random() - 0.5) * 28,
        y: oy + (Math.random() - 0.5) * 28,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        len: 6 + Math.random() * 9,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 10,
        color: fiberColors[f % fiberColors.length],
        alpha: 0.9,
      });
    }
  }
  st.shatterShards = shards;
  st.shatterFibers = fibers;
}

export function isShatterHit(st: Level4RuntimeState, wx: number, wy: number): boolean {
  if (!st.shatterActive) return false;
  return st.shatterShards.some((sh) => Math.hypot(wx - sh.x, wy - sh.y) < sh.size + 18);
}

export function stepLevel4State(
  st: Level4RuntimeState,
  groups: WordGroup[],
  tiles: LetterTile[],
  dt: number,
  cfg: WorldConfig,
  cursorWorld: { x: number; y: number }
) {
  const safeDt = Math.min(0.05, dt);
  const lerpR = (cur: number, target: number, rate: number) =>
    cur + (target - cur) * Math.min(1, safeDt * rate);

  if (st.moBirdActive) {
    st.moBirdAge += safeDt;
    if (st.moBirdAge > 2.45) {
      st.moBirdActive = false;
    }
  }

  if (st.oiJumpAge < 5) st.oiJumpAge += safeDt;

  // mốt: stop at "chín mươi mốt" (index 7), never loop
  if (groups.some((g) => g.isMot)) {
    if (st.motIndex < 7) {
      st.motTimer += safeDt;
      if (st.motTimer >= 1.15) {
        st.motTimer = 0;
        st.motIndex = Math.min(7, st.motIndex + 1);
      }
    }
  }

  // tố: stop at final line (index 2), never repeat
  if (groups.some((g) => g.isToHatSac)) {
    if (st.toCourtIndex < 2) {
      st.toCourtTimer += safeDt;
      if (st.toCourtTimer >= 2.2) {
        st.toCourtTimer = 0;
        st.toCourtIndex = Math.min(2, st.toCourtIndex + 1);
      }
    }
  }

  const hasMoiSac = groups.some((g) => g.isMoiSac);
  if (hasMoiSac) {
    if (st.termites.length === 0) {
      const g = groups.find((x) => x.isMoiSac)!;
      const b = getGroupBounds(g, cfg);
      spawnTermites(st, b.cx, b.cy, cfg);
    }
    for (const tm of st.termites) {
      if (tm.wallCrawl) {
        // Scurry from "mối" outward until reaching either left/right wall, then crawl vertically up/down wall
        const targetWallX = tm.vx >= 0 ? cfg.roomRight - 6 : cfg.roomLeft + 6;
        if (Math.abs(tm.x - targetWallX) > 10) {
          const dirX = Math.sign(targetWallX - tm.x);
          tm.x += dirX * tm.speed * 1.15 * safeDt;
          tm.y += Math.sin(tm.phase + performance.now() * 0.006) * 28 * safeDt;
          tm.angle = dirX > 0 ? 0 : Math.PI;
        } else {
          tm.x = targetWallX;
          tm.y += (tm.phase > Math.PI ? -1 : 1) * tm.speed * 0.65 * safeDt;
          tm.angle = tm.phase > Math.PI ? -Math.PI / 2 : Math.PI / 2;
          if (tm.y < cfg.room4Top + 20) tm.y = cfg.room4Bottom - 24;
          if (tm.y > cfg.room4Bottom - 20) tm.y = cfg.room4Top + 24;
        }
      } else {
        tm.angle += (Math.random() - 0.5) * 8 * safeDt;
        tm.x += Math.cos(tm.angle) * tm.speed * safeDt;
        tm.y += Math.sin(tm.angle) * tm.speed * safeDt;
        if (tm.x < cfg.roomLeft + 8) {
          tm.x = cfg.roomLeft + 8;
          tm.angle = 0;
        }
        if (tm.x > cfg.roomRight - 8) {
          tm.x = cfg.roomRight - 8;
          tm.angle = Math.PI;
        }
        if (tm.y < cfg.room4Top + 10) {
          tm.y = cfg.room4Top + 10;
          tm.angle = Math.PI / 2;
        }
        if (tm.y > cfg.room4Bottom - 10) {
          tm.y = cfg.room4Bottom - 10;
          tm.angle = -Math.PI / 2;
        }
      }
    }
  } else if (st.termites.length > 0) {
    st.termites = [];
  }

  const timGroup = groups.find((g) => g.isTim);
  if (timGroup) {
    st.heartSpawnTimer += safeDt;
    if (st.heartSpawnTimer >= 0.16 && st.hearts.length < 32) {
      st.heartSpawnTimer = 0;
      const b = getGroupBounds(timGroup, cfg);
      const colors = ['#e11d48', '#f43f5e', '#fb7185', '#ec4899'];
      st.hearts.push({
        x: b.cx + (Math.random() - 0.5) * 90,
        y: b.minY,
        vx: (Math.random() - 0.5) * 42,
        vy: -55 - Math.random() * 45,
        size: 10 + Math.random() * 10,
        age: 0,
        life: 1.8 + Math.random() * 0.9,
        rot: (Math.random() - 0.5) * 0.6,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }
  for (let i = st.hearts.length - 1; i >= 0; i--) {
    const h = st.hearts[i];
    h.age += safeDt;
    h.x += h.vx * safeDt + Math.sin(h.age * 4) * 18 * safeDt;
    h.y += h.vy * safeDt;
    if (h.age >= h.life) st.hearts.splice(i, 1);
  }

  // mớ: MUCH richer storm of flying letters and diacritics
  const moHornSac = groups.find((g) => g.isMoHornSac);
  if (moHornSac) {
    st.sleepSpawnTimer += safeDt;
    if (st.sleepSpawnTimer >= 0.065 && st.sleepLetters.length < 68) {
      st.sleepSpawnTimer = 0;
      const b = getGroupBounds(moHornSac, cfg);
      const pool = ['m', 'ơ', '´', '̉', '`', '~', '.', 'a', 'z', 'Z', 'ổ', 'ê', '?', 'ù', 'ă', 'â', 'đ', 'ế', 'ộ', 'ư', 'í', 'ò'];
      for (let burst = 0; burst < 2; burst++) {
        st.sleepLetters.push({
          char: pool[Math.floor(Math.random() * pool.length)],
          x: b.cx + (Math.random() - 0.5) * 56,
          y: b.minY + (Math.random() - 0.5) * 12,
          vx: (Math.random() - 0.5) * 210,
          vy: -75 - Math.random() * 105,
          rot: (Math.random() - 0.5) * 1.4,
          vRot: (Math.random() - 0.5) * 6,
          age: 0,
          life: 1.5 + Math.random() * 0.9,
        });
      }
    }
  }
  for (let i = st.sleepLetters.length - 1; i >= 0; i--) {
    const sl = st.sleepLetters[i];
    sl.age += safeDt;
    sl.x += sl.vx * safeDt;
    sl.y += sl.vy * safeDt;
    sl.vy += 32 * safeDt;
    sl.rot += sl.vRot * safeDt;
    if (sl.age >= sl.life) st.sleepLetters.splice(i, 1);
  }

  if (st.shatterActive) {
    for (const sh of st.shatterShards) {
      sh.x += sh.vx * safeDt;
      sh.y += sh.vy * safeDt;
      sh.vx *= Math.pow(0.08, safeDt);
      sh.vy *= Math.pow(0.08, safeDt);
      sh.rot += sh.vRot * safeDt;
      sh.vRot *= Math.pow(0.12, safeDt);
    }
    for (const fb of st.shatterFibers) {
      fb.x += fb.vx * safeDt;
      fb.y += fb.vy * safeDt;
      fb.vx *= Math.pow(0.1, safeDt);
      fb.vy = fb.vy * Math.pow(0.1, safeDt) + 18 * safeDt;
      fb.rot += fb.vRot * safeDt;
      fb.alpha = Math.max(0.25, fb.alpha - 0.15 * safeDt);
    }
  }

  st.tomSpreadAnim = lerpR(st.tomSpreadAnim, groups.some((g) => g.isTomHornHoi) ? 1 : 0, 3.2);
  st.toiDarkAnim = lerpR(st.toiDarkAnim, groups.some((g) => g.isToiSac) ? 1 : 0, 4.5);
  st.timSacPurpleAnim = lerpR(st.timSacPurpleAnim, groups.some((g) => g.isTimSac) ? 1 : 0, 4.5);

  // ti: display exact trimmed meme image with smooth fade-in/fade-out over 0.5s total
  const tiG = groups.find((g) => g.isTi);
  if (tiG) {
    if (st.tiMemeGroupId !== tiG.id) {
      st.tiMemeGroupId = tiG.id;
      st.tiMemeAge = 0;
    } else {
      st.tiMemeAge += safeDt;
    }
    const age = st.tiMemeAge;
    if (age < 0.08) {
      st.tiMemeAnim = age / 0.08;
    } else if (age < 0.36) {
      st.tiMemeAnim = 1;
    } else if (age < 0.5) {
      st.tiMemeAnim = Math.max(0, 1 - (age - 0.36) / 0.14);
    } else {
      st.tiMemeAnim = 0;
    }
  } else {
    st.tiMemeGroupId = null;
    st.tiMemeAge = 0;
    st.tiMemeAnim = 0;
  }

  // tởm: repel all other non-hidden tiles MUCH farther away
  const tomHoi = groups.find((g) => g.isTomHornHoi);
  if (tomHoi) {
    const b = getGroupBounds(tomHoi, cfg);
    const tomIds = new Set(tomHoi.tiles.map((t) => t.id));
    for (const tile of tiles) {
      if (tomIds.has(tile.id)) continue;
      if (st.itFallingActive && st.itFallTileMeta[tile.id]) continue;
      const dx = tile.x + cfg.tileSize / 2 - b.cx;
      const dy = tile.y + cfg.tileSize / 2 - b.cy;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < 380) {
        const push = (380 - dist) * 6.8 * safeDt;
        tile.x = Math.max(
          cfg.roomLeft + 12,
          Math.min(cfg.roomRight - cfg.tileSize - 12, tile.x + (dx / dist) * push)
        );
        tile.y = Math.max(
          cfg.room4Top + 12,
          Math.min(cfg.room4Bottom - cfg.tileSize - 20, tile.y + (dy / dist) * push)
        );
      }
    }
  }

  // ít: gravity drop + real bouncing off walls, floor, kept tiles, and other falling tiles
  if (st.itFallingActive) {
    st.itFallingAge += safeDt;
    const bodyIds: string[] = [];
    let anyActive = false;
    for (const id in st.itFallBodies) {
      bodyIds.push(id);
      const b = st.itFallBodies[id];
      if (!b.settled) anyActive = true;
    }
    if (anyActive) {
      const tileById = new Map<string, LetterTile>();
      for (let i = 0; i < tiles.length; i++) tileById.set(tiles[i].id, tiles[i]);
      const keptSet = new Set(st.itTileIds);
      const gravity = 1950;
      for (let bi = 0; bi < bodyIds.length; bi++) {
        const id = bodyIds[bi];
        const b = st.itFallBodies[id];
        const tile = tileById.get(id);
        if (!tile) continue;
        if (st.itFallingAge < b.delay) continue;
        b.started = true;
        if (b.settled) continue;

      const th = getTileTotalHeight(tile.char, cfg);
      b.vy += gravity * safeDt;
      b.ox += b.vx * safeDt;
      b.oy += b.vy * safeDt;
      b.rot += b.vRot * safeDt;

      // Collide against kept Room 4 tiles ("ít" + spared tiles)
      const cx = tile.x + b.ox;
      const cy = tile.y + b.oy;
      for (const kid of keptSet) {
        const kt = tileById.get(kid);
        if (!kt) continue;
        const kth = getTileTotalHeight(kt.char, cfg);
        const overlapX = Math.min(cx + cfg.tileSize, kt.x + cfg.tileSize) - Math.max(cx, kt.x);
        const overlapY = Math.min(cy + th, kt.y + kth) - Math.max(cy, kt.y);
        if (overlapX > 0 && overlapY > 0) {
          if (overlapY < overlapX) {
            const pushDir = cy + th * 0.5 < kt.y + kth * 0.5 ? -1 : 1;
            b.oy += pushDir * overlapY;
            if (pushDir < 0 && b.vy > 0) {
              b.vy = -b.vy * 0.52;
              b.vx += ((cx - kt.x) / Math.max(1, cfg.tileSize)) * 220 + (Math.random() - 0.5) * 60;
              b.vRot += (b.vx > 0 ? 1 : -1) * 1.4;
            } else if (pushDir > 0 && b.vy < 0) {
              b.vy = -b.vy * 0.45;
            }
          } else {
            const pushDir = cx < kt.x ? -1 : 1;
            b.ox += pushDir * overlapX;
            b.vx = Math.abs(b.vx) * 0.65 * pushDir + pushDir * 60;
            b.vRot += pushDir * 1.2;
          }
        }
      }

      // Room 4 walls bounce
      const leftBound = cfg.roomLeft + 10;
      const rightBound = cfg.roomRight - cfg.tileSize - 10;
      if (tile.x + b.ox < leftBound) {
        b.ox = leftBound - tile.x;
        b.vx = Math.abs(b.vx) * 0.62;
        b.vRot = -b.vRot * 0.7;
      } else if (tile.x + b.ox > rightBound) {
        b.ox = rightBound - tile.x;
        b.vx = -Math.abs(b.vx) * 0.62;
        b.vRot = -b.vRot * 0.7;
      }

      // Room 4 floor bounce
      const floorY = cfg.room4Bottom - th - 8;
      if (tile.y + b.oy >= floorY) {
        b.oy = floorY - tile.y;
        if (Math.abs(b.vy) > 130) {
          b.vy = -Math.abs(b.vy) * 0.44;
          b.vx *= 0.82;
          b.vRot *= 0.65;
        } else {
          b.vy = 0;
          b.vx *= 0.78;
          b.vRot *= 0.6;
          if (Math.abs(b.vx) < 8 && Math.abs(b.rot) < 0.08) {
            b.settled = true;
            b.rot = 0;
          } else {
            b.rot *= 0.86;
          }
        }
      }
    }

      // Simple pairwise bounce between falling tiles (skip pairs that are both settled or far apart)
      const minDist = cfg.tileSize * 0.92;
      const minDistSq = minDist * minDist;
      for (let i = 0; i < bodyIds.length; i++) {
        const idA = bodyIds[i];
        const a = st.itFallBodies[idA];
        const tA = tileById.get(idA);
        if (!tA || !a.started) continue;
        const ax = tA.x + a.ox + cfg.tileSize * 0.5;
        const ay = tA.y + a.oy + cfg.tileSize * 0.5;
        for (let j = i + 1; j < bodyIds.length; j++) {
          const idB = bodyIds[j];
          const b = st.itFallBodies[idB];
          if (a.settled && b.settled) continue;
          const tB = tileById.get(idB);
          if (!tB || !b.started) continue;
          const dx = tB.x + b.ox + cfg.tileSize * 0.5 - ax;
          const dy = tB.y + b.oy + cfg.tileSize * 0.5 - ay;
          const distSq = dx * dx + dy * dy;
          if (distSq > 0.25 && distSq < minDistSq) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minDist - dist) * 0.5;
            a.ox -= nx * overlap;
            a.oy -= ny * overlap;
            b.ox += nx * overlap;
            b.oy += ny * overlap;
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const relN = rvx * nx + rvy * ny;
            if (relN < 0) {
              const imp = -(1 + 0.45) * relN * 0.5;
              a.vx -= imp * nx;
              a.vy -= imp * ny;
              b.vx += imp * nx;
              b.vy += imp * ny;
              a.settled = false;
              b.settled = false;
              a.vRot += (Math.random() - 0.5) * 2.2;
              b.vRot += (Math.random() - 0.5) * 2.2;
            }
          }
        }
      }
    }
  }

  // Decay temporary flames on scorched tiles (zero-alloc for..in)
  for (const id in st.burningTiles) {
    const nextT = st.burningTiles[id] - safeDt;
    if (nextT <= 0) delete st.burningTiles[id];
    else st.burningTiles[id] = nextT;
  }

  const otGroup = groups.find((g) => g.isOt);
  if (otGroup) {
    const b = getGroupBounds(otGroup, cfg);
    st.otFireDirX = cursorWorld.x - b.cx;
    st.otFireDirY = cursorWorld.y - b.cy;
    st.otBreathingFire = Math.hypot(st.otFireDirX, st.otFireDirY) < 380;
    if (st.otBreathingFire) {
      const hitIds = getOtFireHitTileIds(otGroup, tiles, cursorWorld.x, cursorWorld.y, cfg).filter(
        (hid) => !(st.itFallingActive && st.itFallTileMeta[hid])
      );
      for (const hid of hitIds) {
        st.burningTiles[hid] = 3.2;
      }
    }
  } else {
    st.otBreathingFire = false;
  }
}

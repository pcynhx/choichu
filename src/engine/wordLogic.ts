import { LetterTile, SnapCandidate, WordGroup, WorldConfig } from '../types/game';

export type DragZone =
  | 'room1'
  | 'hallway'
  | 'room2'
  | 'hallway2'
  | 'room3'
  | 'hallway3'
  | 'room4'
  | 'hallway4'
  | 'room5';

export const TONE_STACK_OFFSET_Y = 28;

export const WORLD_CONFIG: WorldConfig = {
  worldWidth: 960,
  worldHeight: 3488,
  roomLeft: 70,
  roomRight: 890,
  room1Top: 80,
  room1Bottom: 592,
  hallwayTop: 592,
  hallwayBottom: 784,
  room2Top: 784,
  room2Bottom: 1296,
  hallway2Top: 1296,
  hallway2Bottom: 1488,
  room3Top: 1488,
  room3Bottom: 2000,
  hallway3Top: 2000,
  hallway3Bottom: 2192,
  room4Top: 2192,
  room4Bottom: 2704,
  hallway4Top: 2704,
  hallway4Bottom: 2896,
  room5Top: 2896,
  room5Bottom: 3408,
  roomTop: 80,
  roomBottom: 592,
  tileSize: 56,
  tileDepth: 16,
  tileStep: 60,
  passageLeft: 372,
  passageRight: 588,
  passageTop: 592,
};

export function isToneChar(char: string): boolean {
  return char === '´' || char === '̉';
}

export function isVowelForTone(char: string): boolean {
  return char === 'a' || char === 'ơ' || char === 'u' || char === 'ô' || char === 'i';
}

export function getTileTopHeight(char: string, cfg: WorldConfig): number {
  return isToneChar(char) ? Math.round(cfg.tileSize / 2) : cfg.tileSize;
}

export function getTileDepth(char: string, cfg: WorldConfig): number {
  return isToneChar(char) ? Math.round(cfg.tileDepth / 2) : cfg.tileDepth;
}

export function getTileTotalHeight(char: string, cfg: WorldConfig): number {
  return getTileTopHeight(char, cfg) + getTileDepth(char, cfg);
}

function applyToneToChar(char: string, toneChar = '´'): string {
  if (toneChar === '̉') {
    if (char === 'a') return 'ả';
    if (char === 'ơ') return 'ở';
    if (char === 'u') return 'ủ';
    if (char === 'ô') return 'ổ';
    if (char === 'i') return 'ỉ';
    return char;
  }
  if (char === 'a') return 'á';
  if (char === 'ơ') return 'ớ';
  if (char === 'u') return 'ú';
  if (char === 'ô') return 'ố';
  if (char === 'i') return 'í';
  return char;
}

function makeTile(id: string, char: string, x: number, y: number, seed: number): LetterTile {
  return {
    id,
    char,
    x,
    y,
    vx: x,
    vy: y,
    z: 0,
    targetZ: 0,
    scale: 1,
    trail: [],
    seed,
  };
}

export function createRoom2Props(): LetterTile[] {
  return [
    makeTile('tile-r2-c', 'c', 570, 960, 616),
    makeTile('tile-r2-sac', '´', 460, 920, 626),
  ];
}

export function createRoom3Props(): LetterTile[] {
  return [
    makeTile('tile-r3-q', 'q', 560, 1664, 706),
    makeTile('tile-r3-u', 'u', 560 + WORLD_CONFIG.tileStep, 1664, 707),
    makeTile('tile-r3-o', 'ơ', 400, 1784, 808),
    makeTile('tile-r3-sac', '´', 490, 1598, 909),
  ];
}

export function createRoom4Props(): LetterTile[] {
  const y = WORLD_CONFIG.room4Top + 148;
  return [
    makeTile('tile-r4-m1', 'm', 216, y + 28, 1011),
    makeTile('tile-r4-ohat', 'ô', 446, y + 26, 1013),
    makeTile('tile-r4-i', 'i', 594, y + 18, 1014),
    makeTile('tile-r4-t2', 't', 710, y + 72, 1015),
    makeTile('tile-r4-hoi', '̉', 520, y - 34, 1016),
  ];
}

export function ensureRoom2Tiles(tiles: LetterTile[]): LetterTile[] {
  const cleaned = tiles.filter((t) => t.id !== 'tile-r4-m2');
  const existingIds = new Set(cleaned.map((t) => t.id));
  const missing = [...createRoom2Props(), ...createRoom3Props(), ...createRoom4Props()].filter(
    (p) => !existingIds.has(p.id)
  );
  return missing.length > 0 ? [...cleaned, ...missing] : cleaned;
}

export function createContinuousWorldTiles(): LetterTile[] {
  const startY = 320;
  return [
    makeTile('tile-t', 't', 196, startY, 101),
    makeTile('tile-a1', 'a', 196 + WORLD_CONFIG.tileStep, startY, 202),
    makeTile('tile-q', 'q', 520, startY, 303),
    makeTile('tile-u', 'u', 610, startY - 50, 404),
    makeTile('tile-a2', 'a', 700, startY + 40, 505),
    ...createRoom2Props(),
    ...createRoom3Props(),
    ...createRoom4Props(),
  ];
}

export function createLevel2Tiles(): LetterTile[] {
  const r1Y = 320;
  const quaX = 392;
  const r2SpawnY = WORLD_CONFIG.room2Top + 30;
  return [
    makeTile('tile-t', 't', 422, r2SpawnY, 101),
    makeTile('tile-a1', 'a', 422 + WORLD_CONFIG.tileStep, r2SpawnY, 202),
    makeTile('tile-q', 'q', quaX, r1Y, 303),
    makeTile('tile-u', 'u', quaX + WORLD_CONFIG.tileStep, r1Y, 404),
    makeTile('tile-a2', 'a', quaX + WORLD_CONFIG.tileStep * 2, r1Y, 505),
    ...createRoom2Props(),
    ...createRoom3Props(),
    ...createRoom4Props(),
  ];
}

export function createLevel3Tiles(): LetterTile[] {
  const r1Y = 320;
  const quaX = 392;
  const r3SpawnY = WORLD_CONFIG.room3Top + 30;
  return [
    makeTile('tile-q', 'q', quaX, r1Y, 303),
    makeTile('tile-u', 'u', quaX + WORLD_CONFIG.tileStep, r1Y, 404),
    makeTile('tile-a2', 'a', quaX + WORLD_CONFIG.tileStep * 2, r1Y, 505),
    ...createRoom2Props(),
    makeTile('tile-t', 't', 422, r3SpawnY, 101),
    makeTile('tile-a1', 'a', 422 + WORLD_CONFIG.tileStep, r3SpawnY, 202),
    ...createRoom3Props(),
    ...createRoom4Props(),
  ];
}

export function createLevel4Tiles(): LetterTile[] {
  const r1Y = 320;
  const quaX = 392;
  const r3Y = 1664;
  const r4SpawnY = WORLD_CONFIG.room4Top + 34;
  return [
    makeTile('tile-q', 'q', quaX, r1Y, 303),
    makeTile('tile-u', 'u', quaX + WORLD_CONFIG.tileStep, r1Y, 404),
    makeTile('tile-a2', 'a', quaX + WORLD_CONFIG.tileStep * 2, r1Y, 505),
    ...createRoom2Props(),
    makeTile('tile-r3-q', 'q', 540, r3Y, 706),
    makeTile('tile-r3-u', 'u', 540 + WORLD_CONFIG.tileStep, r3Y, 707),
    makeTile('tile-a1', 'a', 540 + WORLD_CONFIG.tileStep * 2, r3Y, 202),
    makeTile('tile-t', 't', 422, r4SpawnY, 101),
    makeTile('tile-r3-o', 'ơ', 422 + WORLD_CONFIG.tileStep, r4SpawnY, 808),
    makeTile('tile-r3-sac', '´', 422 + WORLD_CONFIG.tileStep, r4SpawnY - TONE_STACK_OFFSET_Y, 909),
    ...createRoom4Props(),
  ];
}

export function createLevel5Tiles(): LetterTile[] {
  const r5SpawnY = WORLD_CONFIG.room5Top + 60;
  return [
    makeTile('tile-t', 't', 422, r5SpawnY, 101),
    makeTile('tile-r3-o', 'ơ', 422 + WORLD_CONFIG.tileStep, r5SpawnY, 808),
    makeTile('tile-r3-sac', '´', 422 + WORLD_CONFIG.tileStep, r5SpawnY - TONE_STACK_OFFSET_Y, 909),
  ];
}

export function getTileDragZone(
  y: number,
  cfg: WorldConfig,
  tileChar = 'a'
): DragZone {
  const tileH = getTileTotalHeight(tileChar, cfg);
  if (y + tileH <= cfg.room1Bottom) return 'room1';
  if (y < cfg.room2Top) return 'hallway';
  if (y + tileH <= cfg.room2Bottom) return 'room2';
  if (y < cfg.room3Top) return 'hallway2';
  if (y + tileH <= cfg.room3Bottom) return 'room3';
  if (y < cfg.room4Top) return 'hallway3';
  if (y + tileH <= cfg.room4Bottom) return 'room4';
  if (y < cfg.room5Top) return 'hallway4';
  return 'room5';
}

export function getZoneBounds(
  zone: DragZone,
  cfg: WorldConfig,
  tileChar = 'a'
): { minX: number; maxX: number; minY: number; maxY: number } {
  const tileH = getTileTotalHeight(tileChar, cfg);
  if (zone === 'hallway') {
    return {
      minX: cfg.passageLeft + 4,
      maxX: cfg.passageRight - cfg.tileSize - 4,
      minY: cfg.room1Bottom - tileH + 2,
      maxY: cfg.room2Top - 4,
    };
  }
  if (zone === 'hallway2') {
    return {
      minX: cfg.passageLeft + 4,
      maxX: cfg.passageRight - cfg.tileSize - 4,
      minY: cfg.room2Bottom - tileH + 2,
      maxY: cfg.room3Top - 4,
    };
  }
  if (zone === 'hallway3') {
    return {
      minX: cfg.passageLeft + 4,
      maxX: cfg.passageRight - cfg.tileSize - 4,
      minY: cfg.room3Bottom - tileH + 2,
      maxY: cfg.room4Top - 4,
    };
  }
  if (zone === 'hallway4') {
    return {
      minX: cfg.passageLeft + 4,
      maxX: cfg.passageRight - cfg.tileSize - 4,
      minY: cfg.room4Bottom - tileH + 2,
      maxY: cfg.room5Top - 4,
    };
  }
  const minX = cfg.roomLeft + 10;
  const maxX = cfg.roomRight - cfg.tileSize - 10;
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
    minX,
    maxX,
    minY: top + 6,
    maxY: bottom - tileH - 8,
  };
}

export function clampTileToRoom(
  x: number,
  y: number,
  cfg: WorldConfig,
  zone: DragZone = 'room1',
  _passageOpen = false,
  tileChar = 'a'
): { x: number; y: number } {
  const { minX, maxX, minY, maxY } = getZoneBounds(zone, cfg, tileChar);
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

function tilesOverlap(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cfg: WorldConfig,
  padX = 5,
  padY = 5,
  aChar = 'a',
  bChar = 'a'
): boolean {
  const w = cfg.tileSize + padX;
  const hA = getTileTotalHeight(aChar, cfg) + padY;
  const hB = getTileTotalHeight(bChar, cfg) + padY;
  return (
    Math.abs(ax - bx) < w &&
    ay < by + hB &&
    ay + hA > by
  );
}

function findNonOverlappingSpot(
  targetX: number,
  targetY: number,
  tiles: LetterTile[],
  excludeIds: Set<string>,
  cfg: WorldConfig,
  zone: DragZone,
  passageOpen = false,
  tileChar = 'a'
): { x: number; y: number } {
  const base = clampTileToRoom(targetX, targetY, cfg, zone, passageOpen, tileChar);
  const hasHit = (cx: number, cy: number) =>
    tiles.some(
      (t) =>
        !excludeIds.has(t.id) &&
        tilesOverlap(cx, cy, t.x, t.y, cfg, 5, 5, tileChar, t.char)
    );

  if (!hasHit(base.x, base.y)) return base;

  for (let r = 12; r <= 260; r += 14) {
    for (let a = 0; a < 16; a++) {
      const ang = (Math.PI * 2 * a) / 16;
      const cand = clampTileToRoom(
        base.x + Math.cos(ang) * r,
        base.y + Math.sin(ang) * r,
        cfg,
        zone,
        passageOpen,
        tileChar
      );
      if (!hasHit(cand.x, cand.y)) return cand;
    }
  }
  return base;
}

export const FIRST_PERSON_PRONOUNS = new Set([
  'ta',
  'tớ',
  'tau',
  'tôi',
  'tao',
  'tui',
  'mình',
]);

export function isFirstPersonWord(text: string): boolean {
  return FIRST_PERSON_PRONOUNS.has(text);
}

export const RECOGNIZED_WORDS = new Set([
  'ta',
  'tớ',
  'tau',
  'tôi',
  'tao',
  'tui',
  'mình',
  'qua',
  'quơ',
  'tua',
  'au',
  'tu',
  'á',
  'ớ',
  'át',
  'ớt',
  'quá',
  'quát',
  'tá',
  'tơ',
  'tú',
  'ú',
  'úa',
  'út',
  'tác',
  'ác',
  'ca',
  'cá',
  'cát',
  'túa',
  // Level 4 words ("mơ" intentionally reserved)
  'im',
  'ít',
  'mi',
  'mí',
  'mít',
  'mô',
  'mổ',
  'mố',
  'môi',
  'mối',
  'mốt',
  'mở',
  'mớ',
  'mới',
  'ổ',
  'ố',
  'ôi',
  'ổi',
  'ối',
  'ôm',
  'ốm',
  'ở',
  'ơi',
  'ới',
  'ti',
  'tỉ',
  'tí',
  'tim',
  'tím',
  'tít',
  'tô',
  'tổ',
  'tố',
  'tôi',
  'tối',
  'tôm',
  'tốt',
  'tơi',
  'tới',
  'tởm',
]);

function stripSimpleTone(ch: string): string {
  if (ch === 'á' || ch === 'ả') return 'a';
  if (ch === 'ớ' || ch === 'ở') return 'ơ';
  if (ch === 'ú' || ch === 'ủ') return 'u';
  if (ch === 'ố' || ch === 'ổ') return 'ô';
  if (ch === 'í' || ch === 'ỉ') return 'i';
  return ch;
}

const MAGNET_SUBSTRINGS = (() => {
  const set = new Set<string>();
  for (const w of RECOGNIZED_WORDS) {
    set.add(w);
    const plain = Array.from(w).map(stripSimpleTone).join('');
    for (let i = 0; i < w.length; i++) {
      for (let j = i + 2; j <= w.length; j++) {
        set.add(w.slice(i, j));
        set.add(plain.slice(i, j));
      }
    }
  }
  return set;
})();

export function isMagnetCompatible(text: string): boolean {
  if (!text) return false;
  return RECOGNIZED_WORDS.has(text) || MAGNET_SUBSTRINGS.has(text);
}

function makeWordGroup(text: string, tiles: LetterTile[]): WordGroup {
  return {
    id: tiles.map((t) => t.id).join('+'),
    text,
    tiles,
    isTa: text === 'ta',
    isToSac: text === 'tớ',
    isQua: text === 'qua',
    isTua: text === 'tua',
    isTau: text === 'tau',
    isAu: text === 'au',
    isTu: text === 'tu',
    isASac: text === 'á',
    isOSac: text === 'ớ',
    isAt: text === 'át',
    isOt: text === 'ớt',
    isQuaSac: text === 'quá',
    isQuat: text === 'quát',
    isTaSac: text === 'tá',
    isTo: text === 'tơ',
    isTuSac: text === 'tú',
    isUSac: text === 'ú',
    isUa: text === 'úa',
    isUt: text === 'út',
    isTac: text === 'tác',
    isAc: text === 'ác',
    isCa: text === 'ca',
    isCaSac: text === 'cá',
    isCat: text === 'cát',
    isQuo: text === 'quơ',
    isTuaSac: text === 'túa',
    isIm: text === 'im',
    isIt: text === 'ít',
    isMi: text === 'mi',
    isMiSac: text === 'mí',
    isMit: text === 'mít',
    isMoHuyen: false,
    isMo: text === 'mô',
    isMoHoi: text === 'mổ',
    isMoSac: text === 'mố',
    isMoi: text === 'môi',
    isMoiSac: text === 'mối',
    isMot: text === 'mốt',
    isMoHornHoi: text === 'mở',
    isMoHornSac: text === 'mớ',
    isMoiHornSac: text === 'mới',
    isOHatHoi: text === 'ổ',
    isOHatSac: text === 'ố',
    isOi: text === 'ôi',
    isOiHoi: text === 'ổi',
    isOiSac: text === 'ối',
    isOm: text === 'ôm',
    isOmSac: text === 'ốm',
    isOHornHoi: text === 'ở',
    isOiHorn: text === 'ơi',
    isOiHornSac: text === 'ới',
    isTi: text === 'ti',
    isTiHoi: text === 'tỉ',
    isTiSac: text === 'tí',
    isTim: text === 'tim',
    isTimSac: text === 'tím',
    isTit: text === 'tít',
    isToHat: text === 'tô',
    isToHatHoi: text === 'tổ',
    isToHatSac: text === 'tố',
    isToi: text === 'tôi',
    isToiSac: text === 'tối',
    isTom: text === 'tôm',
    isTot: text === 'tốt',
    isToiHorn: text === 'tơi',
    isToiHornSac: text === 'tới',
    isTomHornHoi: text === 'tởm',
    isFirstPerson: isFirstPersonWord(text),
    isWord: RECOGNIZED_WORDS.has(text),
  };
}

export function computeWordGroups(
  tiles: LetterTile[],
  cfg: WorldConfig,
  excludeTileId?: string | null
): WordGroup[] {
  const active = tiles.filter(
    (t) =>
      t.id !== excludeTileId &&
      Math.hypot(t.flyVx ?? 0, t.flyVy ?? 0) <= 45
  );

  const toneTiles = active.filter((t) => isToneChar(t.char));
  const letterTiles = active.filter((t) => !isToneChar(t.char));

  // Match each tone mark (`´`) to the vowel directly beneath it
  const vowelToneMap = new Map<string, LetterTile>();
  const usedToneIds = new Set<string>();
  for (const tone of toneTiles) {
    let bestVowel: LetterTile | null = null;
    let bestDist = Infinity;
    for (const v of letterTiles) {
      if (!isVowelForTone(v.char) || vowelToneMap.has(v.id)) continue;
      const dx = Math.abs(tone.x - v.x);
      const dy = Math.abs(v.y - TONE_STACK_OFFSET_Y - tone.y);
      if (dx <= 8 && dy <= 10) {
        const d = dx + dy;
        if (d < bestDist) {
          bestDist = d;
          bestVowel = v;
        }
      }
    }
    if (bestVowel) {
      vowelToneMap.set(bestVowel.id, tone);
      usedToneIds.add(tone.id);
    }
  }

  const remaining = [...letterTiles].sort((a, b) => a.y - b.y || a.x - b.x);
  const used = new Set<string>();
  const groups: WordGroup[] = [];

  for (const seedTile of remaining) {
    if (used.has(seedTile.id)) continue;

    const chain: LetterTile[] = [seedTile];
    used.add(seedTile.id);

    let head = seedTile;
    while (true) {
      const prev = remaining.find(
        (cand) =>
          !used.has(cand.id) &&
          Math.abs(cand.y - head.y) <= 3.5 &&
          Math.abs(cand.x + cfg.tileStep - head.x) <= 2.2
      );
      if (!prev) break;
      chain.unshift(prev);
      used.add(prev.id);
      head = prev;
    }

    let tail = seedTile;
    while (true) {
      const next = remaining.find(
        (cand) =>
          !used.has(cand.id) &&
          Math.abs(cand.y - tail.y) <= 3.5 &&
          Math.abs(cand.x - (tail.x + cfg.tileStep)) <= 2.2
      );
      if (!next) break;
      chain.push(next);
      used.add(next.id);
      tail = next;
    }

    const pushChainGroup = (subChain: LetterTile[]) => {
      const subText = subChain
        .map((t) => {
          const tone = vowelToneMap.get(t.id);
          return tone ? applyToneToChar(t.char, tone.char) : t.char;
        })
        .join('');
      const attachedTones: LetterTile[] = [];
      for (const t of subChain) {
        const tone = vowelToneMap.get(t.id);
        if (tone) attachedTones.push(tone);
      }
      groups.push(makeWordGroup(subText, [...subChain, ...attachedTones]));
    };

    const fullText = chain
      .map((t) => {
        const tone = vowelToneMap.get(t.id);
        return tone ? applyToneToChar(t.char, tone.char) : t.char;
      })
      .join('');

    // If an unrecognized chain accidentally glued stray tile(s) onto the LEFT of a valid first-person word
    // (e.g. "qta" or "ata"), keep the first-person word alive so "ta" never silently loses control.
    let splitIdx = -1;
    if (!RECOGNIZED_WORDS.has(fullText) && chain.length > 2) {
      for (let i = 1; i < chain.length; i++) {
        const suffixText = chain
          .slice(i)
          .map((t) => {
            const tone = vowelToneMap.get(t.id);
            return tone ? applyToneToChar(t.char, tone.char) : t.char;
          })
          .join('');
        if (FIRST_PERSON_PRONOUNS.has(suffixText)) {
          splitIdx = i;
          break;
        }
      }
    }

    if (splitIdx > 0) {
      pushChainGroup(chain.slice(0, splitIdx));
      pushChainGroup(chain.slice(splitIdx));
    } else {
      pushChainGroup(chain);
    }
  }

  for (const tone of toneTiles) {
    if (!usedToneIds.has(tone.id)) {
      groups.push(makeWordGroup(tone.char, [tone]));
    }
  }

  return groups;
}

export function findSnapCandidate(
  dragTileId: string,
  dragX: number,
  dragY: number,
  tiles: LetterTile[],
  cfg: WorldConfig,
  dragZone?: DragZone
): SnapCandidate | null {
  const dragged = tiles.find((t) => t.id === dragTileId);
  const dragChar = dragged?.char ?? 'a';
  const dragTopH = getTileTopHeight(dragChar, cfg);
  const activeZone = dragZone ?? getTileDragZone(dragY, cfg, dragChar);
  const bounds = getZoneBounds(activeZone, cfg, dragChar);
  const dragCx = dragX + cfg.tileSize / 2;
  const dragCy = dragY + dragTopH / 2;

  const others = tiles.filter(
    (t) => t.id !== dragTileId && getTileDragZone(t.y, cfg, t.char) === activeZone
  );

  // Special snapping for tone marks (`´`, `̉`): snaps above a vowel or REPLACES an existing tone mark
  if (dragged && isToneChar(dragged.char)) {
    let bestReplaceTone: { tile: LetterTile; dist: number } | null = null;
    for (const t of others) {
      if (!isToneChar(t.char)) continue;
      const d = Math.hypot(
        dragCx - (t.x + cfg.tileSize / 2),
        dragCy - (t.y + getTileTopHeight(t.char, cfg) / 2)
      );
      if (d < 36 && (!bestReplaceTone || d < bestReplaceTone.dist)) {
        bestReplaceTone = { tile: t, dist: d };
      }
    }
    if (bestReplaceTone) {
      return {
        kind: 'replace',
        x: bestReplaceTone.tile.x,
        y: bestReplaceTone.tile.y,
        targetTileId: bestReplaceTone.tile.id,
      };
    }

    let bestStack: {
      vowel: LetterTile;
      x: number;
      y: number;
      dist: number;
      replaceTone?: LetterTile;
    } | null = null;
    for (const v of others) {
      if (!isVowelForTone(v.char)) continue;
      const slotX = v.x;
      const slotY = v.y - TONE_STACK_OFFSET_Y;
      if (slotY < bounds.minY || slotY > bounds.maxY) continue;
      const overlappingOthers = others.filter(
        (t) =>
          t.id !== v.id &&
          tilesOverlap(slotX, slotY, t.x, t.y, cfg, 0, 0, dragged.char, t.char)
      );
      // Allow replacing if the only overlapping tile above this vowel is another tone mark
      let replaceTone: LetterTile | undefined;
      if (overlappingOthers.length > 0) {
        if (overlappingOthers.length === 1 && isToneChar(overlappingOthers[0].char)) {
          replaceTone = overlappingOthers[0];
        } else {
          continue;
        }
      }
      const d = Math.hypot(
        dragCx - (slotX + cfg.tileSize / 2),
        dragCy - (slotY + dragTopH / 2)
      );
      if (d < 56 && (!bestStack || d < bestStack.dist)) {
        bestStack = { vowel: v, x: slotX, y: slotY, dist: d, replaceTone };
      }
    }
    if (bestStack) {
      if (bestStack.replaceTone) {
        return {
          kind: 'replace',
          x: bestStack.replaceTone.x,
          y: bestStack.replaceTone.y,
          targetTileId: bestStack.replaceTone.id,
        };
      }
      return {
        kind: 'stackTop',
        x: bestStack.x,
        y: bestStack.y,
        targetTileId: bestStack.vowel.id,
      };
    }
    return null;
  }

  const letterOthers = others.filter((t) => !isToneChar(t.char));
  const groups = computeWordGroups(tiles, cfg, dragTileId).filter(
    (g) => getTileDragZone(g.tiles[0].y, cfg, g.tiles[0].char) === activeZone && !isToneChar(g.tiles[0].char)
  );

  // 1. Check insert slot cleanly centered on the seam between two adjacent letters
  let bestInsert: {
    left: LetterTile;
    right: LetterTile;
    gapX: number;
    dist: number;
  } | null = null;

  for (const g of groups) {
    const baseChain = g.tiles.filter((t) => !isToneChar(t.char));
    if (baseChain.length < 2) continue;
    const lastTile = baseChain[baseChain.length - 1];
    if (lastTile.x + cfg.tileStep > bounds.maxX) continue;

    for (let i = 0; i < baseChain.length - 1; i++) {
      const leftT = baseChain[i];
      const rightT = baseChain[i + 1];
      const gapX = (leftT.x + cfg.tileSize + rightT.x) / 2;
      const gapY = leftT.y + cfg.tileSize / 2;
      const dx = Math.abs(dragCx - gapX);
      const dy = Math.abs(dragCy - gapY);
      if (dx <= 18 && dy <= 34) {
        const d = Math.hypot(dx, dy);
        if (!bestInsert || d < bestInsert.dist) {
          bestInsert = { left: leftT, right: rightT, gapX, dist: d };
        }
      }
    }
  }

  if (bestInsert) {
    return {
      kind: 'insert',
      x: bestInsert.right.x,
      y: bestInsert.right.y,
      gapX: bestInsert.gapX,
      insertAfterId: bestInsert.left.id,
      insertBeforeId: bestInsert.right.id,
    };
  }

  // 2. Check replace directly over an existing letter tile in the same zone
  let bestReplace: { tile: LetterTile; dist: number } | null = null;
  for (const t of letterOthers) {
    const cx = t.x + cfg.tileSize / 2;
    const cy = t.y + cfg.tileSize / 2;
    const d = Math.hypot(dragCx - cx, dragCy - cy);
    if (d < 30 && (!bestReplace || d < bestReplace.dist)) {
      bestReplace = { tile: t, dist: d };
    }
  }
  if (bestReplace) {
    return {
      kind: 'replace',
      x: bestReplace.tile.x,
      y: bestReplace.tile.y,
      targetTileId: bestReplace.tile.id,
    };
  }

  // 3. Check attach to left/right ends of a word/single tile, OR under a floating `´`
  const candidateSlots: {
    x: number;
    y: number;
    kind: 'attach' | 'stackBottom';
    partnerId?: string;
  }[] = [];
  for (const g of groups) {
    const baseChain = g.tiles.filter((t) => !isToneChar(t.char));
    if (baseChain.length === 0) continue;
    const first = baseChain[0];
    const last = baseChain[baseChain.length - 1];
    candidateSlots.push({ x: first.x - cfg.tileStep, y: first.y, kind: 'attach' });
    candidateSlots.push({ x: last.x + cfg.tileStep, y: last.y, kind: 'attach' });
  }

  if (dragged && isVowelForTone(dragged.char)) {
    for (const sac of others) {
      if (!isToneChar(sac.char)) continue;
      candidateSlots.push({
        x: sac.x,
        y: sac.y + TONE_STACK_OFFSET_Y,
        kind: 'stackBottom',
        partnerId: sac.id,
      });
    }
  }

  let bestAttach: { x: number; y: number; dist: number; kind: 'attach' | 'stackBottom' } | null =
    null;
  for (const slot of candidateSlots) {
    if (
      slot.x < bounds.minX ||
      slot.x > bounds.maxX ||
      slot.y < bounds.minY ||
      slot.y > bounds.maxY
    ) {
      continue;
    }

    const overlaps = others.some(
      (t) =>
        t.id !== slot.partnerId &&
        tilesOverlap(slot.x, slot.y, t.x, t.y, cfg, 0, 0, dragChar, t.char)
    );
    if (overlaps) continue;

    const slotCx = slot.x + cfg.tileSize / 2;
    const slotCy = slot.y + cfg.tileSize / 2;
    const d = Math.hypot(dragCx - slotCx, dragCy - slotCy);
    if (d < 48 && (!bestAttach || d < bestAttach.dist)) {
      bestAttach = { x: slot.x, y: slot.y, dist: d, kind: slot.kind };
    }
  }

  if (bestAttach) {
    return {
      kind: bestAttach.kind,
      x: bestAttach.x,
      y: bestAttach.y,
    };
  }

  return null;
}

function findFreeSpotNear(
  baseX: number,
  baseY: number,
  tiles: LetterTile[],
  excludeIds: Set<string>,
  cfg: WorldConfig,
  tileChar = 'a'
): { x: number; y: number } {
  const zone = getTileDragZone(baseY, cfg, tileChar);
  const offsets = [
    { dx: 0, dy: cfg.tileStep + 24 },
    { dx: 0, dy: -(cfg.tileStep + 24) },
    { dx: -(cfg.tileStep + 18), dy: 0 },
    { dx: cfg.tileStep + 18, dy: 0 },
    { dx: 45, dy: cfg.tileStep + 28 },
    { dx: -45, dy: cfg.tileStep + 28 },
  ];

  for (const off of offsets) {
    const clamped = clampTileToRoom(baseX + off.dx, baseY + off.dy, cfg, zone, false, tileChar);
    const collides = tiles.some(
      (t) =>
        !excludeIds.has(t.id) &&
        tilesOverlap(clamped.x, clamped.y, t.x, t.y, cfg, 4, 6, tileChar, t.char)
    );
    if (!collides) return clamped;
  }

  return findNonOverlappingSpot(
    baseX,
    baseY + cfg.tileStep + 26,
    tiles,
    excludeIds,
    cfg,
    zone,
    false,
    tileChar
  );
}

function launchTileRandomly(
  tile: LetterTile,
  awayFromX: number,
  awayFromY: number,
  minSpeed = 760,
  maxSpeed = 1040
) {
  const dx = tile.x - awayFromX;
  const dy = tile.y - awayFromY;
  const baseAng =
    Math.hypot(dx, dy) > 4 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
  const ang = baseAng + (Math.random() - 0.5) * Math.PI * 1.4;
  const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
  tile.flyVx = Math.cos(ang) * speed;
  tile.flyVy = Math.sin(ang) * speed;
}

export function applyTileDrop(
  tiles: LetterTile[],
  dragTileId: string,
  dropX: number,
  dropY: number,
  snap: SnapCandidate | null,
  cfg: WorldConfig,
  zone: DragZone = 'room1',
  passageOpen = false,
  throwVel?: { vx: number; vy: number }
): LetterTile[] {
  const next = tiles.map((t) => ({ ...t, trail: [...t.trail] }));
  const dragged = next.find((t) => t.id === dragTileId);
  if (!dragged) return next;

  if (snap?.kind === 'replace' && snap.targetTileId) {
    const target = next.find((t) => t.id === snap.targetTileId);
    if (target) {
      const oldTargetX = target.x;
      const oldTargetY = target.y;

      dragged.x = oldTargetX;
      dragged.y = oldTargetY;
      dragged.targetZ = 0;
      dragged.scale = 1.12;
      dragged.flyVx = 0;
      dragged.flyVy = 0;

      const poppedSpot = findFreeSpotNear(
        oldTargetX,
        oldTargetY,
        next,
        new Set([target.id, dragged.id]),
        cfg,
        target.char
      );
      target.x = poppedSpot.x;
      target.y = poppedSpot.y;
      target.z = 12;
      target.targetZ = 0;
      target.scale = 1.08;
      launchTileRandomly(target, oldTargetX, oldTargetY);
    }
  } else if (snap?.kind === 'insert' && snap.insertAfterId) {
    const groups = computeWordGroups(next, cfg, dragged.id);
    const targetGroup = groups.find((g) => g.tiles.some((t) => t.id === snap.insertAfterId));
    if (targetGroup) {
      const baseChain = targetGroup.tiles.filter((t) => !isToneChar(t.char));
      const idx = baseChain.findIndex((t) => t.id === snap.insertAfterId);
      if (idx !== -1) {
        const anchorX = baseChain[0].x;
        const anchorY = baseChain[0].y;
        const groupIds = new Set(targetGroup.tiles.map((t) => t.id));
        groupIds.add(dragged.id);

        dragged.x = anchorX + (idx + 1) * cfg.tileStep;
        dragged.y = anchorY;
        dragged.targetZ = 0;
        dragged.scale = 1.12;
        dragged.flyVx = 0;
        dragged.flyVy = 0;

        for (let i = idx + 1; i < baseChain.length; i++) {
          const shiftTile = next.find((t) => t.id === baseChain[i].id);
          if (shiftTile && shiftTile.id !== dragged.id) {
            const oldX = shiftTile.x;
            const newX = anchorX + (i + 1) * cfg.tileStep;
            shiftTile.x = newX;
            shiftTile.y = anchorY;
            shiftTile.flyVx = 0;
            shiftTile.flyVy = 0;

            // Shift any stacked tone mark sitting directly above the shifted vowel
            for (const tone of targetGroup.tiles) {
              if (
                isToneChar(tone.char) &&
                Math.abs(tone.x - oldX) <= 6 &&
                Math.abs(tone.y - (anchorY - TONE_STACK_OFFSET_Y)) <= 8
              ) {
                tone.x = newX;
                tone.flyVx = 0;
                tone.flyVy = 0;
              }
            }
          }
        }

        const wordCenterX = anchorX + ((baseChain.length + 1) * cfg.tileStep) / 2;
        for (const ext of next) {
          if (groupIds.has(ext.id)) continue;
          const overlapsGroup = next.some(
            (gt) =>
              groupIds.has(gt.id) &&
              tilesOverlap(ext.x, ext.y, gt.x, gt.y, cfg, 2, 2, ext.char, gt.char)
          );
          if (overlapsGroup) {
            const safe = findFreeSpotNear(ext.x, ext.y, next, new Set([ext.id]), cfg, ext.char);
            ext.x = safe.x;
            ext.y = safe.y;
            ext.z = 10;
            ext.targetZ = 0;
            launchTileRandomly(ext, wordCenterX, anchorY);
          }
        }
      }
    }
  } else if (
    snap?.kind === 'attach' ||
    snap?.kind === 'stackTop' ||
    snap?.kind === 'stackBottom'
  ) {
    dragged.x = snap.x;
    dragged.y = snap.y;
    dragged.targetZ = 0;
    dragged.scale = 1.12;
    dragged.flyVx = 0;
    dragged.flyVy = 0;
  } else {
    const safeSpot = findNonOverlappingSpot(
      dropX,
      dropY,
      next,
      new Set([dragged.id]),
      cfg,
      zone,
      passageOpen,
      dragged.char
    );
    dragged.x = safeSpot.x;
    dragged.y = safeSpot.y;
    dragged.targetZ = 0;
    dragged.scale = 1.06;

    const throwSpeed = throwVel ? Math.hypot(throwVel.vx, throwVel.vy) : 0;
    if (throwVel && throwSpeed > 95) {
      dragged.flyVx = throwVel.vx;
      dragged.flyVy = throwVel.vy;
      dragged.z = 8;
    } else {
      dragged.flyVx = 0;
      dragged.flyVy = 0;
    }
  }

  const finalGroups = computeWordGroups(next, cfg, null);
  for (const g of finalGroups) {
    const baseChain = g.tiles.filter((t) => !isToneChar(t.char));
    if (baseChain.length === 0) {
      const loneTone = g.tiles[0];
      if (loneTone) {
        loneTone.flyVx = 0;
        loneTone.flyVy = 0;
      }
      continue;
    }
    const anchorY = baseChain[0].y;
    const anchorX = baseChain[0].x;
    baseChain.forEach((t, idx) => {
      const prevX = t.x;
      const newX = anchorX + idx * cfg.tileStep;
      t.x = newX;
      t.y = anchorY;
      t.flyVx = 0;
      t.flyVy = 0;

      for (const maybeTone of g.tiles) {
        if (
          isToneChar(maybeTone.char) &&
          Math.abs(maybeTone.x - prevX) <= 8 &&
          Math.abs(maybeTone.y - (anchorY - TONE_STACK_OFFSET_Y)) <= 10
        ) {
          maybeTone.x = newX;
          maybeTone.y = anchorY - TONE_STACK_OFFSET_Y;
          maybeTone.flyVx = 0;
          maybeTone.flyVy = 0;
        }
      }
    });
  }

  return next;
}

export function teleportTaToRoom(
  tiles: LetterTile[],
  targetRoom: 1 | 2 | 3 | 4,
  cfg: WorldConfig = WORLD_CONFIG
): LetterTile[] {
  const next = ensureRoom2Tiles(tiles).map((t) => ({ ...t, trail: [] }));
  const groups = computeWordGroups(next, cfg, null);
  const toSacGroup = groups.find((g) => g.isToSac);
  const tauGroup = groups.find((g) => g.isTau);
  const taGroup = groups.find((g) => g.isTa);
  const quaIds = new Set(
    groups.filter((g) => g.isQua).flatMap((g) => g.tiles.map((t) => t.id))
  );

  const zone: DragZone =
    targetRoom === 1
      ? 'room1'
      : targetRoom === 2
        ? 'room2'
        : targetRoom === 3
          ? 'room3'
          : 'room4';
  const targetRoomY =
    targetRoom === 1 ? 430 : targetRoom === 2 ? 960 : targetRoom === 3 ? 1680 : 2380;
  const bounds = getZoneBounds(zone, cfg);

  const isInTargetRoom = (tile: LetterTile) =>
    getTileDragZone(tile.y, cfg, tile.char) === zone;

  const placeTiles = (pairs: { tile: LetterTile; x: number; y: number }[]) => {
    for (const { tile, x, y } of pairs) {
      tile.x = x;
      tile.y = y;
      tile.vx = x;
      tile.vy = y;
      tile.z = 0;
      tile.targetZ = 0;
      tile.flyVx = 0;
      tile.flyVy = 0;
    }
    return next;
  };

  // 1. Prefer moving existing `"tớ"` if player formed `"tớ"`
  if (toSacGroup && toSacGroup.tiles.length === 3) {
    const [tTile, oTile, sacTile] = toSacGroup.tiles;
    if (isInTargetRoom(tTile) && isInTargetRoom(oTile) && isInTargetRoom(sacTile)) {
      return next;
    }
    const excludeIds = new Set(toSacGroup.tiles.map((t) => t.id));
    const prefX = Math.max(bounds.minX, Math.min(bounds.maxX - cfg.tileStep, 422));
    const prefY = Math.max(
      bounds.minY + TONE_STACK_OFFSET_Y,
      Math.min(bounds.maxY, targetRoomY)
    );
    const hits = (cx: number, cy: number) =>
      next.some(
        (other) =>
          !excludeIds.has(other.id) &&
          (tilesOverlap(cx, cy, other.x, other.y, cfg, 6, 6, 't', other.char) ||
            tilesOverlap(cx + cfg.tileStep, cy, other.x, other.y, cfg, 6, 6, 'ơ', other.char) ||
            tilesOverlap(
              cx + cfg.tileStep,
              cy - TONE_STACK_OFFSET_Y,
              other.x,
              other.y,
              cfg,
              6,
              6,
              '´',
              other.char
            ))
      );

    let chosen = { x: prefX, y: prefY };
    if (hits(prefX, prefY)) {
      let found = false;
      for (let r = 20; r <= 320 && !found; r += 20) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const cx = Math.max(
            bounds.minX,
            Math.min(bounds.maxX - cfg.tileStep, prefX + Math.cos(ang) * r)
          );
          const cy = Math.max(
            bounds.minY + TONE_STACK_OFFSET_Y,
            Math.min(bounds.maxY, prefY + Math.sin(ang) * r)
          );
          if (!hits(cx, cy)) {
            chosen = { x: cx, y: cy };
            found = true;
            break;
          }
        }
      }
    }

    return placeTiles([
      { tile: tTile, x: chosen.x, y: chosen.y },
      { tile: oTile, x: chosen.x + cfg.tileStep, y: chosen.y },
      { tile: sacTile, x: chosen.x + cfg.tileStep, y: chosen.y - TONE_STACK_OFFSET_Y },
    ]);
  }

  // 2. Move existing `"tau"` if player formed `"tau"`
  if (tauGroup && tauGroup.tiles.length === 3) {
    const [tTile, aTile, uTile] = tauGroup.tiles;
    if (isInTargetRoom(tTile) && isInTargetRoom(aTile) && isInTargetRoom(uTile)) {
      return next;
    }
    const excludeIds = new Set(tauGroup.tiles.map((t) => t.id));
    const maxXTriple = bounds.maxX - cfg.tileStep * 2;
    const prefX = Math.max(bounds.minX, Math.min(maxXTriple, 392));
    const prefY = Math.max(bounds.minY, Math.min(bounds.maxY, targetRoomY));
    const hits = (cx: number, cy: number) =>
      next.some(
        (other) =>
          !excludeIds.has(other.id) &&
          (tilesOverlap(cx, cy, other.x, other.y, cfg, 6, 6, 't', other.char) ||
            tilesOverlap(cx + cfg.tileStep, cy, other.x, other.y, cfg, 6, 6, 'a', other.char) ||
            tilesOverlap(cx + cfg.tileStep * 2, cy, other.x, other.y, cfg, 6, 6, 'u', other.char))
      );

    let chosen = { x: prefX, y: prefY };
    if (hits(prefX, prefY)) {
      let found = false;
      for (let r = 20; r <= 320 && !found; r += 20) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const cx = Math.max(bounds.minX, Math.min(maxXTriple, prefX + Math.cos(ang) * r));
          const cy = Math.max(bounds.minY, Math.min(bounds.maxY, prefY + Math.sin(ang) * r));
          if (!hits(cx, cy)) {
            chosen = clampTileToRoom(cx, cy, cfg, zone, true);
            chosen.x = Math.max(bounds.minX, Math.min(maxXTriple, chosen.x));
            found = true;
            break;
          }
        }
      }
    }

    return placeTiles([
      { tile: tTile, x: chosen.x, y: chosen.y },
      { tile: aTile, x: chosen.x + cfg.tileStep, y: chosen.y },
      { tile: uTile, x: chosen.x + cfg.tileStep * 2, y: chosen.y },
    ]);
  }

  // 3. Move `"ta"` (or fallback to re-forming `"ta"` / `"tớ"` if split apart)
  let tTile: LetterTile | undefined;
  let aTile: LetterTile | undefined;
  let alreadyTa = false;

  if (taGroup && taGroup.tiles.length === 2) {
    tTile = taGroup.tiles[0];
    aTile = taGroup.tiles[1];
    alreadyTa = true;
  } else {
    tTile = next.find((t) => t.char === 't');
    aTile =
      next.find((t) => t.id === 'tile-a1' && !quaIds.has(t.id)) ??
      next.find((t) => t.char === 'a' && !quaIds.has(t.id));
  }

  if (tTile && aTile) {
    if (alreadyTa && isInTargetRoom(tTile) && isInTargetRoom(aTile)) {
      return next;
    }

    const excludeIds = new Set([tTile.id, aTile.id]);
    const maxXPair = bounds.maxX - cfg.tileStep;
    const prefX = Math.max(bounds.minX, Math.min(maxXPair, 422));
    const prefY = Math.max(bounds.minY, Math.min(bounds.maxY, targetRoomY));

    const pairHits = (cx: number, cy: number) =>
      next.some(
        (other) =>
          !excludeIds.has(other.id) &&
          (tilesOverlap(cx, cy, other.x, other.y, cfg, 6, 6, 't', other.char) ||
            tilesOverlap(cx + cfg.tileStep, cy, other.x, other.y, cfg, 6, 6, 'a', other.char))
      );

    let chosen = { x: prefX, y: prefY };
    if (pairHits(prefX, prefY)) {
      let found = false;
      for (let r = 20; r <= 320 && !found; r += 20) {
        for (let a = 0; a < 16; a++) {
          const ang = (a / 16) * Math.PI * 2;
          const cx = Math.max(bounds.minX, Math.min(maxXPair, prefX + Math.cos(ang) * r));
          const cy = Math.max(bounds.minY, Math.min(bounds.maxY, prefY + Math.sin(ang) * r));
          if (!pairHits(cx, cy)) {
            chosen = clampTileToRoom(cx, cy, cfg, zone, true);
            chosen.x = Math.max(bounds.minX, Math.min(maxXPair, chosen.x));
            found = true;
            break;
          }
        }
      }
    }

    return placeTiles([
      { tile: tTile, x: chosen.x, y: chosen.y },
      { tile: aTile, x: chosen.x + cfg.tileStep, y: chosen.y },
    ]);
  }

  // Fallback: if all 'a' tiles are locked in "qua", form "tớ" from loose t + ơ + ´
  const oTile = next.find((t) => t.char === 'ơ' && !quaIds.has(t.id));
  const sacTile = next.find((t) => t.char === '´' && !quaIds.has(t.id));
  if (tTile && oTile && sacTile) {
    const prefX = Math.max(bounds.minX, Math.min(bounds.maxX - cfg.tileStep, 422));
    const prefY = Math.max(
      bounds.minY + TONE_STACK_OFFSET_Y,
      Math.min(bounds.maxY, targetRoomY)
    );
    return placeTiles([
      { tile: tTile, x: prefX, y: prefY },
      { tile: oTile, x: prefX + cfg.tileStep, y: prefY },
      { tile: sacTile, x: prefX + cfg.tileStep, y: prefY - TONE_STACK_OFFSET_Y },
    ]);
  }

  return next;
}

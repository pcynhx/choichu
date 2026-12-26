import { LetterTile, SavedProgress } from '../types/game';

const STORAGE_KEY = 'chu_va_buoc_progress_v2';

const DEFAULT_PROGRESS: SavedProgress = {
  unlockedLevel: 1,
  achievements: [],
  achievementRooms: {},
  discoveredWords: [],
  savedState: null,
};

export function loadSavedProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const unlockedLevel: 1 | 2 | 3 | 4 =
      parsed.unlockedLevel === 4
        ? 4
        : parsed.unlockedLevel === 3
          ? 3
          : parsed.unlockedLevel === 2
            ? 2
            : 1;

    const achievements = Array.isArray(parsed.achievements)
      ? parsed.achievements.filter((a): a is string => typeof a === 'string')
      : [];

    const discoveredWords = Array.isArray(parsed.discoveredWords)
      ? Array.from(new Set(parsed.discoveredWords.filter((w): w is string => typeof w === 'string')))
      : [];

    const rawShown = Array.isArray(parsed.shownDictionaryWords)
      ? parsed.shownDictionaryWords.filter((w): w is string => typeof w === 'string')
      : [];
    const shownDictionaryWords = Array.from(new Set([...discoveredWords, ...rawShown]));


    const achievementRooms: Record<string, 1 | 2 | 3 | 4> = {};
    if (parsed.achievementRooms && typeof parsed.achievementRooms === 'object') {
      for (const [k, v] of Object.entries(parsed.achievementRooms)) {
        if (v === 1 || v === 2 || v === 3 || v === 4) {
          achievementRooms[k] = v;
        }
      }
    }

    let savedState: SavedProgress['savedState'] = null;
    if (
      parsed.savedState &&
      Array.isArray(parsed.savedState.tiles) &&
      parsed.savedState.tiles.length > 0
    ) {
      const savedRoom: 1 | 2 | 3 | 4 =
        parsed.savedState.currentRoom === 4
          ? 4
          : parsed.savedState.currentRoom === 3
            ? 3
            : parsed.savedState.currentRoom === 2
              ? 2
              : 1;
      savedState = {
        currentRoom: savedRoom,
        hasCompletedTac: Boolean(parsed.savedState.hasCompletedTac),
        hasSeenAc: Boolean(parsed.savedState.hasSeenAc),
        tiles: parsed.savedState.tiles
          .filter(
            (t) =>
              t &&
              typeof t.id === 'string' &&
              typeof t.char === 'string' &&
              typeof t.x === 'number' &&
              typeof t.y === 'number' &&
              typeof t.seed === 'number'
          )
          .map((t) => ({
            id: t.id,
            char: t.char,
            x: t.x,
            y: t.y,
            seed: t.seed,
          })),
      };
      if (savedState.tiles.length === 0) savedState = null;
    }

    return {
      unlockedLevel,
      hasSteeredTa: Boolean(parsed.hasSteeredTa),
      hasShownTaIntro: Boolean(parsed.hasShownTaIntro),
      achievements,
      achievementRooms,
      discoveredWords,
      shownDictionaryWords,
      savedState,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function saveGameProgress(progress: SavedProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private mode errors
  }
}

export function hydrateTiles(saved: SavedProgress['savedState']): LetterTile[] {
  if (!saved || !Array.isArray(saved.tiles)) return [];
  return saved.tiles.map((t) => ({
    id: t.id,
    char: t.char,
    x: t.x,
    y: t.y,
    vx: t.x,
    vy: t.y,
    z: 0,
    targetZ: 0,
    scale: 1,
    trail: [],
    seed: t.seed,
  }));
}

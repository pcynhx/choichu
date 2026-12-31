export type MobileMode = 'auto' | 'on' | 'off';
export type PaperTheme = 'newsprint' | 'print';
export type FontStyle = 'handwriting' | 'print' | 'modern';

export interface GameSettings {
  frameByFrame: boolean;
  motionBlur: boolean;
  slowerSpeed: boolean;
  volume: number; // 0..100 (master)
  bgmVolume: number; // 0..100 (background music)
  sfxVolume: number; // 0..100 (sound effects)
  mobileMode: MobileMode;
  paperTheme: PaperTheme;
  fontStyle: FontStyle;
  showDictionary: boolean;
  cursorLag: boolean;
  hardcoreMode: boolean;
  hardcoreLostHintShown: boolean;
}

const STORAGE_KEY = 'choi-chu-settings-v1';

export const DEFAULT_SETTINGS: GameSettings = {
  frameByFrame: true,
  motionBlur: true,
  slowerSpeed: false,
  volume: 100,
  bgmVolume: 75,
  sfxVolume: 100,
  mobileMode: 'auto',
  paperTheme: 'newsprint',
  fontStyle: 'handwriting',
  showDictionary: true,
  cursorLag: true,
  hardcoreMode: false,
  hardcoreLostHintShown: false,
};

export function loadSettings(): GameSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const mobileMode: MobileMode =
      parsed.mobileMode === 'on' || parsed.mobileMode === 'off' || parsed.mobileMode === 'auto'
        ? parsed.mobileMode
        : 'auto';
    const paperTheme: PaperTheme =
      parsed.paperTheme === 'print' || parsed.paperTheme === 'newsprint'
        ? parsed.paperTheme
        : 'newsprint';
    const fontStyle: FontStyle =
      parsed.fontStyle === 'print' ||
      parsed.fontStyle === 'modern' ||
      parsed.fontStyle === 'handwriting'
        ? parsed.fontStyle
        : 'handwriting';
    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(100, Math.round(parsed.volume)))
        : 100;
    const rawBgmVolume =
      typeof parsed.bgmVolume === 'number' && Number.isFinite(parsed.bgmVolume)
        ? Math.max(0, Math.min(100, Math.round(parsed.bgmVolume)))
        : DEFAULT_SETTINGS.bgmVolume;
    const rawSfxVolume =
      typeof parsed.sfxVolume === 'number' && Number.isFinite(parsed.sfxVolume)
        ? Math.max(0, Math.min(100, Math.round(parsed.sfxVolume)))
        : DEFAULT_SETTINGS.sfxVolume;
    const bgmVolume = Math.min(volume, rawBgmVolume);
    const sfxVolume = Math.min(volume, rawSfxVolume);
    return {
      frameByFrame:
        typeof parsed.frameByFrame === 'boolean' ? parsed.frameByFrame : DEFAULT_SETTINGS.frameByFrame,
      motionBlur:
        typeof parsed.motionBlur === 'boolean' ? parsed.motionBlur : DEFAULT_SETTINGS.motionBlur,
      slowerSpeed:
        typeof parsed.slowerSpeed === 'boolean' ? parsed.slowerSpeed : DEFAULT_SETTINGS.slowerSpeed,
      volume,
      bgmVolume,
      sfxVolume,
      mobileMode,
      paperTheme,
      fontStyle,
      showDictionary:
        typeof parsed.showDictionary === 'boolean'
          ? parsed.showDictionary
          : DEFAULT_SETTINGS.showDictionary,
      cursorLag:
        typeof parsed.cursorLag === 'boolean' ? parsed.cursorLag : DEFAULT_SETTINGS.cursorLag,
      hardcoreMode:
        typeof parsed.hardcoreMode === 'boolean' ? parsed.hardcoreMode : DEFAULT_SETTINGS.hardcoreMode,
      hardcoreLostHintShown:
        typeof parsed.hardcoreLostHintShown === 'boolean'
          ? parsed.hardcoreLostHintShown
          : DEFAULT_SETTINGS.hardcoreLostHintShown,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function resolveMobileActive(mode: MobileMode): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  if (typeof window === 'undefined') return false;
  const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return isCoarse || window.innerWidth < 768;
}

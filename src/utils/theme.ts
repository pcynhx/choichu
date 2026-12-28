import type { FontStyle, PaperTheme } from '../types/settings';

const HEX_MAP_TO_PRINT: Record<string, string> = {
  '#fffef8': '#ffffff',
  '#fcfbf2': '#fafafa',
  '#f6f4e8': '#f3f3f3',
  '#f2efe0': '#ededed',
  '#e9e6d6': '#e3e3e3',
  '#261810': '#111111',
  '#170e09': '#000000',
  '#312016': '#1c1c1c',
  '#38251a': '#222222',
  '#3d291d': '#2b2b2b',
  '#4a3324': '#363636',
  '#4f3727': '#3d3d3d',
  '#594030': '#4a4a4a',
  '#7f6857': '#6e6e6e',
  '#917a68': '#828282',
  '#b8a695': '#b0b0b0',
};

const HEX_MAP_TO_HARDCORE: Record<string, string> = {
  '#fffef8': '#070203',
  '#fcfbf2': '#0d0406',
  '#f6f4e8': '#130608',
  '#f2efe0': '#19080b',
  '#e9e6d6': '#230b0f',
  '#ffffff': '#070203',
  '#fafafa': '#0d0406',
  '#f3f3f3': '#130608',
  '#ededed': '#19080b',
  '#e3e3e3': '#230b0f',
  '#261810': '#ef2635',
  '#170e09': '#030101',
  '#312016': '#e02230',
  '#38251a': '#d41f2d',
  '#3d291d': '#c91c2a',
  '#4a3324': '#bd1a27',
  '#4f3727': '#b31825',
  '#594030': '#a81622',
  '#7f6857': '#94131e',
  '#917a68': '#85101a',
  '#b8a695': '#590b12',
  '#111111': '#ef2635',
  '#000000': '#030101',
};

const RGBA_INK_REGEX = /^rgba\(\s*(38\s*,\s*24\s*,\s*16|20\s*,\s*12\s*,\s*8|18\s*,\s*10\s*,\s*6|28\s*,\s*16\s*,\s*10|48\s*,\s*24\s*,\s*16|255\s*,\s*254\s*,\s*248|252\s*,\s*251\s*,\s*242|255\s*,\s*255\s*,\s*255|17\s*,\s*17\s*,\s*17)\s*,\s*([0-9.]+)\s*\)$/i;
const FONT_SHORTHAND_REGEX = /^\s*(?:(italic|oblique)\s+)?(bold|bolder|lighter|normal|\d{3})\s+([0-9.]+px)\s+(.+)$/i;

let currentTheme: PaperTheme = 'newsprint';
let currentFontStyle: FontStyle = 'handwriting';
let currentHardcoreMode = false;
let currentMobilePerf = false;
let patchInstalled = false;
const listeners = new Set<(theme: PaperTheme) => void>();
const fontStyleListeners = new Set<(style: FontStyle) => void>();
const hardcoreListeners = new Set<(active: boolean) => void>();
const mobilePerfListeners = new Set<(active: boolean) => void>();

const mappedColorCache = new Map<string, string>();
const mappedFontCache = new Map<string, string>();

export function mapColorForTheme(value: string): string {
  if (!currentHardcoreMode && currentTheme !== 'print') return value;
  const cached = mappedColorCache.get(value);
  if (cached !== undefined) return cached;

  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  let result = value;

  if (currentHardcoreMode) {
    const direct = HEX_MAP_TO_HARDCORE[lower];
    if (direct) {
      result = direct;
    } else {
      const rgbaMatch = RGBA_INK_REGEX.exec(trimmed);
      if (rgbaMatch) {
        const rgb = rgbaMatch[1].replace(/\s+/g, '');
        const alpha = parseFloat(rgbaMatch[2]);
        const alphaStr = rgbaMatch[2];
        if (rgb === '255,254,248' || rgb === '255,255,255') {
          result = `rgba(10, 3, 5, ${alphaStr})`;
        } else if (rgb === '252,251,242') {
          result = `rgba(16, 5, 7, ${alphaStr})`;
        } else if (rgb === '38,24,16' || rgb === '17,17,17') {
          // Soft translucent shadows become dark crimson shadows; strong ink becomes vivid red
          result = alpha <= 0.35
            ? `rgba(185, 22, 34, ${Math.min(1, alpha * 1.15).toFixed(3)})`
            : `rgba(239, 38, 53, ${alphaStr})`;
        } else if (rgb === '48,24,16') {
          result = `rgba(220, 32, 46, ${alphaStr})`;
        } else {
          result = `rgba(0, 0, 0, ${Math.min(1, alpha * 1.2).toFixed(3)})`;
        }
      }
    }
  } else {
    const direct = HEX_MAP_TO_PRINT[lower];
    if (direct) {
      result = direct;
    } else {
      const rgbaMatch = RGBA_INK_REGEX.exec(trimmed);
      if (rgbaMatch) {
        const rgb = rgbaMatch[1].replace(/\s+/g, '');
        const alpha = rgbaMatch[2];
        if (rgb === '255,254,248' || rgb === '255,255,255') result = `rgba(255, 255, 255, ${alpha})`;
        else if (rgb === '252,251,242') result = `rgba(250, 250, 250, ${alpha})`;
        else if (rgb === '38,24,16' || rgb === '17,17,17') result = `rgba(17, 17, 17, ${alpha})`;
        else if (rgb === '48,24,16') result = `rgba(34, 34, 34, ${alpha})`;
        else result = `rgba(0, 0, 0, ${alpha})`;
      }
    }
  }

  if (mappedColorCache.size > 512) mappedColorCache.clear();
  mappedColorCache.set(value, result);
  return result;
}

export function mapFontForStyle(value: string): string {
  if (!currentHardcoreMode && currentFontStyle === 'handwriting') return value;
  const cached = mappedFontCache.get(value);
  if (cached !== undefined) return cached;

  let result = value;
  if (!/Emoji|Symbol|ui-sans-serif|DejaVu|Splash|Babylonica|Protest Revolution|\bOi\b/i.test(value)) {
    const match = FONT_SHORTHAND_REGEX.exec(value);
    if (match) {
      const stylePart = match[1] ? `${match[1]} ` : '';
      const weightToken = match[2].toLowerCase();
      const sizePart = match[3];
      const familyPart = match[4];

      if (/Mynerve|Mansalva|Fuzzy Bubbles|Grandstander|Yeseva One|Playfair Display/i.test(familyPart)) {
        const isMansalva = /Mansalva/i.test(familyPart);
        const numWeight = parseInt(weightToken, 10);
        const isBold =
          isMansalva ||
          weightToken === 'bold' ||
          weightToken === 'bolder' ||
          (!Number.isNaN(numWeight) && numWeight >= 700);
        if (currentHardcoreMode) {
          result = `${stylePart}400 ${sizePart} "Protest Revolution", Georgia, serif`;
        } else if (currentFontStyle === 'modern') {
          result = `${stylePart}${isBold ? 700 : 400} ${sizePart} "Grandstander", system-ui, sans-serif`;
        } else {
          result = isBold
            ? `${stylePart}400 ${sizePart} "Yeseva One", "Protest Revolution", Georgia, serif`
            : `${stylePart}400 ${sizePart} "Protest Revolution", Georgia, serif`;
        }
      }
    }
  }
  if (mappedFontCache.size > 256) mappedFontCache.clear();
  mappedFontCache.set(value, result);
  return result;
}

export function installCanvasThemePatch(): void {
  if (patchInstalled || typeof window === 'undefined') return;
  patchInstalled = true;
  try {
    const proto = CanvasRenderingContext2D.prototype;
    (['fillStyle', 'strokeStyle', 'shadowColor'] as const).forEach((prop) => {
      const desc = Object.getOwnPropertyDescriptor(proto, prop);
      if (!desc || !desc.set || !desc.get) return;
      const origSet = desc.set;
      const origGet = desc.get;
      Object.defineProperty(proto, prop, {
        configurable: true,
        enumerable: desc.enumerable,
        get() {
          return origGet.call(this);
        },
        set(val: unknown) {
          if (typeof val === 'string' && (currentHardcoreMode || currentTheme === 'print')) {
            origSet.call(this, mapColorForTheme(val));
          } else {
            origSet.call(this, val);
          }
        },
      });
    });

    const fontDesc = Object.getOwnPropertyDescriptor(proto, 'font');
    if (fontDesc && fontDesc.set && fontDesc.get) {
      const origFontSet = fontDesc.set;
      const origFontGet = fontDesc.get;
      Object.defineProperty(proto, 'font', {
        configurable: true,
        enumerable: fontDesc.enumerable,
        get() {
          return origFontGet.call(this);
        },
        set(val: unknown) {
          if (typeof val === 'string' && (currentHardcoreMode || currentFontStyle !== 'handwriting')) {
            origFontSet.call(this, mapFontForStyle(val));
          } else {
            origFontSet.call(this, val);
          }
        },
      });
    }

    if (typeof CanvasGradient !== 'undefined') {
      const origAddColorStop = CanvasGradient.prototype.addColorStop;
      CanvasGradient.prototype.addColorStop = function (offset: number, color: string) {
        const mapped = currentHardcoreMode || currentTheme === 'print' ? mapColorForTheme(color) : color;
        return origAddColorStop.call(this, offset, mapped);
      };
    }
  } catch {
    // safely ignore on locked-down environments
  }
}

export function getPaperTheme(): PaperTheme {
  return currentTheme;
}

export function setPaperTheme(theme: PaperTheme): void {
  installCanvasThemePatch();
  const changed = currentTheme !== theme;
  currentTheme = theme;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-paper-theme', theme);
  }
  if (changed) {
    mappedColorCache.clear();
    listeners.forEach((fn) => fn(theme));
  }
}

export function subscribePaperTheme(cb: (theme: PaperTheme) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function getFontStyle(): FontStyle {
  return currentFontStyle;
}

export function setFontStyle(style: FontStyle): void {
  installCanvasThemePatch();
  const changed = currentFontStyle !== style;
  currentFontStyle = style;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-font-style', style);
  }
  if (changed) {
    mappedFontCache.clear();
    fontStyleListeners.forEach((fn) => fn(style));
  }
}

export function subscribeFontStyle(cb: (style: FontStyle) => void): () => void {
  fontStyleListeners.add(cb);
  return () => {
    fontStyleListeners.delete(cb);
  };
}

export function isHardcoreMode(): boolean {
  return currentHardcoreMode;
}

export function setHardcoreMode(active: boolean): void {
  installCanvasThemePatch();
  const changed = currentHardcoreMode !== active;
  currentHardcoreMode = active;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-hardcore', active ? 'true' : 'false');
  }
  if (changed) {
    mappedColorCache.clear();
    mappedFontCache.clear();
    hardcoreListeners.forEach((fn) => fn(active));
  }
}

export function subscribeHardcoreMode(cb: (active: boolean) => void): () => void {
  hardcoreListeners.add(cb);
  return () => {
    hardcoreListeners.delete(cb);
  };
}

export function isMobilePerformanceMode(): boolean {
  return currentMobilePerf;
}

export function setMobilePerformanceMode(active: boolean): void {
  const changed = currentMobilePerf !== active;
  currentMobilePerf = active;
  if (changed) {
    mobilePerfListeners.forEach((fn) => fn(active));
  }
}

export function subscribeMobilePerformanceMode(cb: (active: boolean) => void): () => void {
  mobilePerfListeners.add(cb);
  return () => {
    mobilePerfListeners.delete(cb);
  };
}

export function getTargetCanvasDpr(): number {
  if (typeof window === 'undefined') return 1;
  if (currentHardcoreMode) {
    return currentMobilePerf ? 0.72 : 0.78;
  }
  const raw = window.devicePixelRatio || 1;
  return currentMobilePerf ? 1 : Math.min(raw, 1.5);
}

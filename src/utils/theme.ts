import type { PaperTheme } from '../types/settings';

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

const RGBA_INK_REGEX = /^rgba\(\s*(38\s*,\s*24\s*,\s*16|20\s*,\s*12\s*,\s*8|18\s*,\s*10\s*,\s*6|28\s*,\s*16\s*,\s*10|48\s*,\s*24\s*,\s*16|255\s*,\s*254\s*,\s*248|252\s*,\s*251\s*,\s*242)\s*,\s*([0-9.]+)\s*\)$/i;

let currentTheme: PaperTheme = 'newsprint';
let patchInstalled = false;
const listeners = new Set<(theme: PaperTheme) => void>();

export function mapColorForTheme(value: string): string {
  if (currentTheme !== 'print') return value;
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  const direct = HEX_MAP_TO_PRINT[lower];
  if (direct) return direct;

  const rgbaMatch = RGBA_INK_REGEX.exec(trimmed);
  if (rgbaMatch) {
    const rgb = rgbaMatch[1].replace(/\s+/g, '');
    const alpha = rgbaMatch[2];
    if (rgb === '255,254,248') return `rgba(255, 255, 255, ${alpha})`;
    if (rgb === '252,251,242') return `rgba(250, 250, 250, ${alpha})`;
    if (rgb === '38,24,16') return `rgba(17, 17, 17, ${alpha})`;
    if (rgb === '48,24,16') return `rgba(34, 34, 34, ${alpha})`;
    return `rgba(0, 0, 0, ${alpha})`;
  }
  return value;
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
          if (typeof val === 'string' && currentTheme === 'print') {
            origSet.call(this, mapColorForTheme(val));
          } else {
            origSet.call(this, val);
          }
        },
      });
    });

    if (typeof CanvasGradient !== 'undefined') {
      const origAddColorStop = CanvasGradient.prototype.addColorStop;
      CanvasGradient.prototype.addColorStop = function (offset: number, color: string) {
        const mapped = currentTheme === 'print' ? mapColorForTheme(color) : color;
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
    listeners.forEach((fn) => fn(theme));
  }
}

export function subscribePaperTheme(cb: (theme: PaperTheme) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

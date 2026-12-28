import React, { useMemo } from 'react';
import { useLineBoilFrame } from '../utils/lineBoil';

const TILE_SIZE = 240;
const TILE_SEEDS = [0x6a09e667, 0xbb67ae85, 0x3c6ef372] as const;
let cachedNewsprintTileUrls: string[] | null = null;

function buildSingleNewsprintTile(initialSeed: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Deterministic PRNG for consistent natural newsprint fibers & specks per FBF frame
  let seed = initialSeed | 0;
  const rand = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };

  // Coarse organic pulp blotch grid (interpolated seamlessly mod TILE_SIZE)
  const gridN = 12;
  const grid = new Float32Array(gridN * gridN);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  const sampleMottle = (x: number, y: number) => {
    const gx = (x / TILE_SIZE) * gridN;
    const gy = (y / TILE_SIZE) * gridN;
    const x0 = Math.floor(gx) % gridN;
    const y0 = Math.floor(gy) % gridN;
    const x1 = (x0 + 1) % gridN;
    const y1 = (y0 + 1) % gridN;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * gridN + x0];
    const b = grid[y0 * gridN + x1];
    const c = grid[y1 * gridN + x0];
    const d = grid[y1 * gridN + x1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };

  // 1) Gentle matte newsprint tooth & soft organic mottling
  const img = ctx.createImageData(TILE_SIZE, TILE_SIZE);
  const data = img.data;
  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      const idx = (y * TILE_SIZE + x) * 4;
      const mottle = sampleMottle(x, y);
      const grain = rand();

      let darkAlpha = Math.max(0, (mottle - 0.43) * 10);
      if (grain < 0.25) {
        const pore = grain < 0.08 ? 8 + rand() * 9 : 3 + rand() * 5;
        darkAlpha += pore;
      }

      if (darkAlpha > 1) {
        data[idx] = 74;
        data[idx + 1] = 52;
        data[idx + 2] = 32;
        data[idx + 3] = Math.min(22, darkAlpha | 0);
      } else {
        data[idx + 3] = 0;
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  // Helper to wrap strokes/dots seamlessly across tile boundaries
  const drawWrapped = (fn: (ox: number, oy: number) => void) => {
    for (let dy = -TILE_SIZE; dy <= TILE_SIZE; dy += TILE_SIZE) {
      for (let dx = -TILE_SIZE; dx <= TILE_SIZE; dx += TILE_SIZE) {
        fn(dx, dy);
      }
    }
  };

  // 2) Light organic paper cellulose fibers (short soft hairlines)
  ctx.lineCap = 'round';
  for (let f = 0; f < 105; f++) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const angle = rand() * Math.PI * 2;
    const len = 3.2 + rand() * 6.8;
    const curve = (rand() - 0.5) * 2.8;
    const ex = x + Math.cos(angle) * len;
    const ey = y + Math.sin(angle) * len;
    const mx = (x + ex) * 0.5 - Math.sin(angle) * curve;
    const my = (y + ey) * 0.5 + Math.cos(angle) * curve;
    const alpha = 0.018 + rand() * 0.026;

    ctx.strokeStyle = `rgba(68, 46, 28, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.45 + rand() * 0.32;
    drawWrapped((ox, oy) => {
      ctx.beginPath();
      ctx.moveTo(x + ox, y + oy);
      ctx.quadraticCurveTo(mx + ox, my + oy, ex + ox, ey + oy);
      ctx.stroke();
    });
  }

  // 3) Subtle wood-pulp flecks scattered sparsely like real newsprint paper
  for (let s = 0; s < 30; s++) {
    const x = rand() * TILE_SIZE;
    const y = rand() * TILE_SIZE;
    const r = 0.35 + rand() * 0.58;
    const alpha = 0.032 + rand() * 0.048;
    ctx.fillStyle = `rgba(54, 34, 20, ${alpha.toFixed(3)})`;
    drawWrapped((ox, oy) => {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  return canvas.toDataURL('image/png');
}

function buildNewsprintTileDataUrls(): string[] {
  if (cachedNewsprintTileUrls) return cachedNewsprintTileUrls;
  if (typeof document === 'undefined') return [];

  const urls = TILE_SEEDS.map((seed) => buildSingleNewsprintTile(seed)).filter(Boolean);
  if (urls.length === TILE_SEEDS.length) {
    cachedNewsprintTileUrls = urls;
  }
  return urls;
}

/**
 * Tactile newsprint ("giấy báo") soft paper texture overlay for Normal mode with 3-fps FBF boil.
 */
export const NewsprintGrainOverlay: React.FC = () => {
  const tileUrls = useMemo(() => buildNewsprintTileDataUrls(), []);
  const boilFrame = useLineBoilFrame();

  if (tileUrls.length === 0) return null;

  const activeIdx = boilFrame % tileUrls.length;

  return (
    <div
      aria-hidden="true"
      className="newsprint-grain-overlay pointer-events-none fixed inset-0 z-[850]"
    >
      {tileUrls.map((url, idx) => (
        <div
          key={idx}
          className="absolute inset-0 bg-repeat"
          style={{
            backgroundImage: `url(${url})`,
            backgroundSize: `${TILE_SIZE}px ${TILE_SIZE}px`,
            visibility: idx === activeIdx ? 'visible' : 'hidden',
          }}
        />
      ))}
    </div>
  );
};

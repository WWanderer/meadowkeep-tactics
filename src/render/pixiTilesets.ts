/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import { type Graphics } from 'pixi.js';
import { gridToScreen, type IsoConfig } from '../engine/iso.ts';
import type { TileSurfaceId, TileType } from '../types.ts';
import { getSurfacePalette, type RendererTheme } from './pixiTheme.ts';

export type TileVariant = 0 | 1 | 2 | 3;

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexCss(num: number): string {
  return `#${num.toString(16).padStart(6, '0')}`;
}

export function tileVariantAt(x: number, y: number): TileVariant {
  const v = ((x * 73856093) ^ (y * 19349663)) >>> 0 & 3;
  if (v === 1) return 1;
  if (v === 2) return 2;
  if (v === 3) return 3;
  return 0;
}

/**
 * Bakes a 2× supersampled isometric diamond tile for a given surface material,
 * chessboard parity (0 = even, 1 = odd), and variation index (0..3).
 */
function drawGrassTileDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  variant: TileVariant,
  pal: ReturnType<typeof getSurfacePalette>,
  rand: () => number,
): void {
  const tufts = 4 + (variant % 2);
  for (let i = 0; i < tufts; i++) {
    const gx = w * (0.2 + rand() * 0.6);
    const gy = h * (0.28 + rand() * 0.48);
    const isLight = i % 2 === 0;
    ctx.strokeStyle = isLight ? pal.highlight : pal.shadow;
    ctx.globalAlpha = isLight ? 0.28 : 0.22;
    ctx.lineWidth = scale * 1.1;
    ctx.lineCap = 'round';
    for (let b = -1; b <= 1; b++) {
      ctx.beginPath();
      ctx.moveTo(gx + b * 2 * scale, gy);
      ctx.quadraticCurveTo(
        gx + b * 3.5 * scale, gy - 3 * scale,
        gx + b * 4.5 * scale + (rand() - 0.5) * 2 * scale, gy - (3.5 + rand() * 2.5) * scale,
      );
      ctx.stroke();
    }
  }
  if (variant === 3) {
    const cx = w * (0.34 + rand() * 0.32);
    const cy = h * (0.36 + rand() * 0.28);
    ctx.fillStyle = pal.detail;
    ctx.globalAlpha = 0.45;
    for (const [ox, oy] of [[-2, 0], [1.8, -0.8], [0, 1.7]]) {
      ctx.beginPath();
      ctx.arc(cx + ox * scale, cy + oy * scale, 1.05 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawGravelTileDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  variant: TileVariant,
  pal: ReturnType<typeof getSurfacePalette>,
  rand: () => number,
): void {
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? pal.highlight : pal.shadow;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.ellipse(w * (0.2 + rand() * 0.6), h * (0.25 + rand() * 0.5), (5 + rand() * 5) * scale, (2.4 + rand() * 2.2) * scale, (rand() - 0.5) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 5 + variant; i++) {
    const rx = (1.5 + rand() * 2.2) * scale;
    ctx.fillStyle = i % 3 === 0 ? pal.shadow : pal.highlight;
    ctx.globalAlpha = i % 3 === 0 ? 0.26 : 0.3;
    ctx.beginPath();
    ctx.ellipse(w * (0.18 + rand() * 0.64), h * (0.22 + rand() * 0.56), rx, rx * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStoneTileDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  variant: TileVariant,
  pal: ReturnType<typeof getSurfacePalette>,
  rand: () => number,
): void {
  const hw = w / 2;
  const hh = h / 2;
  ctx.strokeStyle = pal.shadow;
  ctx.globalAlpha = 0.32;
  ctx.lineWidth = scale * 1.1;
  ctx.beginPath();
  if (variant === 0 || variant === 2) {
    ctx.moveTo(hw * 0.5, hh * 0.5);
    ctx.lineTo(hw * 1.5, hh * 1.5);
  } else {
    ctx.moveTo(hw * 1.5, hh * 0.5);
    ctx.lineTo(hw * 0.5, hh * 1.5);
  }
  ctx.stroke();
  if (variant === 3) {
    ctx.globalAlpha = 0.26;
    ctx.beginPath();
    ctx.moveTo(hw * 0.72, hh * 0.9);
    ctx.lineTo(hw * 0.95, hh * 1.08);
    ctx.lineTo(hw * 1.18, hh * 0.98);
    ctx.stroke();
  }
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = rand() > 0.5 ? pal.highlight : pal.shadow;
    ctx.globalAlpha = 0.1;
    const r = (0.8 + rand() * 1.1) * scale;
    ctx.fillRect(rand() * w, rand() * h, r, r * 0.7);
  }
  ctx.globalAlpha = 1;
}

function drawDirtTileDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  pal: ReturnType<typeof getSurfacePalette>,
  rand: () => number,
): void {
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? pal.highlight : pal.shadow;
    ctx.globalAlpha = 0.18;
    ctx.beginPath();
    ctx.ellipse(w * (0.2 + rand() * 0.6), h * (0.25 + rand() * 0.5), (3 + rand() * 4) * scale, (1.4 + rand() * 1.8) * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

const SURFACE_SEEDS: Record<TileSurfaceId, number> = {
  grass: 1103,
  gravel: 2207,
  forge_stone: 3313,
  dirt: 4421,
  cobble: 5527,
};

export function createSurfaceTileCanvas(
  theme: RendererTheme,
  surface: TileSurfaceId,
  parity: 0 | 1,
  variant: TileVariant,
  tileW: number,
  tileH: number,
): HTMLCanvasElement {
  const scale = 2;
  const w = Math.max(2, Math.round(tileW * scale));
  const h = Math.max(2, Math.round(tileH * scale));
  const hw = w / 2;
  const hh = h / 2;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const pal = getSurfacePalette(theme, surface);
  const rand = seededRand((SURFACE_SEEDS[surface] ?? 5527) + parity * 97 + variant * 389);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hw, 0); ctx.lineTo(w, hh); ctx.lineTo(hw, h); ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = parity === 0 ? pal.baseEven : pal.baseOdd;
  ctx.fillRect(0, 0, w, h);

  if (surface === 'grass') drawGrassTileDetail(ctx, w, h, scale, variant, pal, rand);
  else if (surface === 'gravel') drawGravelTileDetail(ctx, w, h, scale, variant, pal, rand);
  else if (surface === 'forge_stone' || surface === 'cobble') drawStoneTileDetail(ctx, w, h, scale, variant, pal, rand);
  else drawDirtTileDetail(ctx, w, h, scale, pal, rand);

  // Subtle top bevel & outer seam to preserve crisp chessboard grid readability
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = scale * 1.0;
  ctx.beginPath();
  ctx.moveTo(scale, hh);
  ctx.lineTo(hw, scale);
  ctx.lineTo(w - scale, hh);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = scale;
  ctx.beginPath();
  ctx.moveTo(hw, 0);
  ctx.lineTo(w, hh);
  ctx.lineTo(hw, h);
  ctx.lineTo(0, hh);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  return canvas;
}

/**
 * Draws organic feathered gravel path edges over neighboring grass tiles.
 */
function drawGravelGrassSeam(
  g: Graphics,
  c: { x: number; y: number },
  x: number,
  y: number,
  ei: number,
  e: { ax: number; ay: number; bx: number; by: number; nx: number; ny: number },
  s: number,
  gravelColor: number,
  gravelLight: number,
  gravelShadow: number,
  grassLight: number,
  grassMid: number,
): void {
  const rand = seededRand((x * 197 + y * 571 + ei * 83) | 1);
  const lobes = 2 + (rand() > 0.45 ? 1 : 0);
  for (let li = 0; li < lobes; li++) {
    const t = (li + 0.5) / lobes + (rand() - 0.5) * 0.14;
    const px = c.x + e.ax + (e.bx - e.ax) * t;
    const py = c.y + e.ay + (e.by - e.ay) * t;
    const push = (2.2 + rand() * 2.8) * s;
    g.ellipse(px + e.nx * push, py + e.ny * push, (5.2 + rand() * 3.5) * s, (2.6 + rand() * 1.8) * s).fill({
      color: gravelColor,
      alpha: 0.82,
    });
  }
  for (let pi = 0; pi < 2; pi++) {
    const t = 0.22 + rand() * 0.56;
    const px = c.x + e.ax + (e.bx - e.ax) * t + e.nx * (1 + rand() * 3.2) * s;
    const py = c.y + e.ay + (e.by - e.ay) * t + e.ny * (1 + rand() * 2.5) * s;
    g.ellipse(px, py, (1.6 + rand() * 1.3) * s, (1 + rand() * 0.7) * s).fill({
      color: pi === 0 ? gravelLight : gravelShadow,
      alpha: 0.55,
    });
  }
  const gt = 0.25 + rand() * 0.5;
  const gx = c.x + e.ax + (e.bx - e.ax) * gt - e.nx * 1.2 * s;
  const gy = c.y + e.ay + (e.by - e.ay) * gt - e.ny * 1.2 * s;
  g.moveTo(gx - 2 * s, gy).lineTo(gx - 3.2 * s, gy - 4.2 * s).stroke({ color: grassLight, width: 1.2 * s, alpha: 0.65 });
  g.moveTo(gx + 0.5 * s, gy).lineTo(gx + 1.4 * s, gy - 4.8 * s).stroke({ color: grassMid, width: 1.2 * s, alpha: 0.72 });
}

export function drawSurfaceTransitionDecals(
  g: Graphics,
  tiles: TileType[][],
  surfaceMap: TileSurfaceId[][] | undefined,
  defaultSurface: TileSurfaceId,
  theme: RendererTheme,
  iso: IsoConfig,
): void {
  const h = tiles.length;
  const w = tiles[0]?.length ?? 0;
  const hw = iso.tileW / 2;
  const hh = iso.tileH / 2;
  const s = iso.tileW / 56;
  const gravelPal = getSurfacePalette(theme, 'gravel');
  const grassPal = getSurfacePalette(theme, 'grass');
  const gravelEven = Number.parseInt(gravelPal.baseEven.slice(1), 16);
  const gravelOdd = Number.parseInt(gravelPal.baseOdd.slice(1), 16);
  const gravelShadow = Number.parseInt(gravelPal.shadow.slice(1), 16);
  const gravelLight = Number.parseInt(gravelPal.highlight.slice(1), 16);
  const grassMid = Number.parseInt(grassPal.baseEven.slice(1), 16);
  const grassLight = Number.parseInt(grassPal.highlight.slice(1), 16);

  const surfaceAt = (x: number, y: number): TileSurfaceId => surfaceMap?.[y]?.[x] ?? defaultSurface;
  const edges = [
    { dx: -1, dy: 0, ax: -hw, ay: 0, bx: 0, by: -hh, nx: -0.45, ny: -0.89 },
    { dx: 0, dy: -1, ax: 0, ay: -hh, bx: hw, by: 0, nx: 0.45, ny: -0.89 },
    { dx: 1, dy: 0, ax: hw, ay: 0, bx: 0, by: hh, nx: 0.45, ny: 0.89 },
    { dx: 0, dy: 1, ax: 0, ay: hh, bx: -hw, by: 0, nx: -0.45, ny: 0.89 },
  ];

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tile = tiles[y][x];
      if (tile === 'void' || tile === 'water' || tile === 'wall' || surfaceAt(x, y) !== 'gravel') continue;
      const c = gridToScreen({ x, y }, iso);
      const gravelColor = (x + y) % 2 === 0 ? gravelEven : gravelOdd;
      for (let ei = 0; ei < edges.length; ei++) {
        const e = edges[ei];
        const nx = x + e.dx;
        const ny = y + e.dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const nt = tiles[ny][nx];
        if (nt === 'void' || nt === 'water' || surfaceAt(nx, ny) !== 'grass') continue;
        drawGravelGrassSeam(g, c, x, y, ei, e, s, gravelColor, gravelLight, gravelShadow, grassLight, grassMid);
      }
    }
  }
}

export interface ObstacleSpriteSpec {
  canvas: HTMLCanvasElement;
  logicalW: number;
  logicalH: number;
  anchorY: number;
  isTall: boolean;
}

/**
 * Bakes crisp Franco-Belgian cel-shaded on-grid obstacles (`tree_round`, `tree_tall`, `rock_cluster`)
 * tinted by the active `RendererTheme`.
 */
export function createObstacleCanvas(
  theme: RendererTheme,
  kind: 'tree_round' | 'tree_tall' | 'rock_cluster',
  tileW: number,
  tileH: number,
): ObstacleSpriteSpec {
  const scale = 2;
  const s = tileW / 56;
  const logicalW = kind === 'tree_round' ? tileW * 1.95 : kind === 'tree_tall' ? tileW * 1.5 : tileW * 1.28;
  const logicalH = kind === 'tree_round' ? tileW * 2.15 : kind === 'tree_tall' ? tileW * 2.4 : tileW * 1.15;
  const baseOffsetFromBottom = kind === 'rock_cluster' ? tileH * 0.62 : tileH * 0.72;
  const anchorY = (logicalH - baseOffsetFromBottom) / logicalH;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(4, Math.round(logicalW * scale));
  canvas.height = Math.max(4, Math.round(logicalH * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, logicalW, logicalH, anchorY, isTall: kind !== 'rock_cluster' };

  ctx.save();
  ctx.scale(scale, scale);
  const cx = logicalW / 2;
  const cy = logicalH - baseOffsetFromBottom;
  const darkCol = hexCss(theme.foliageDark);
  const midCol = hexCss(theme.foliageMid);
  const lightCol = hexCss(theme.foliageLight);

  if (kind === 'tree_round') {
    // Ground contact shadow
    ctx.fillStyle = 'rgba(15, 22, 12, 0.30)';
    ctx.beginPath();
    ctx.ellipse(cx + 5 * s, cy + 3 * s, 26 * s, 11 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk & flared root toes
    ctx.fillStyle = '#4f321d';
    ctx.strokeStyle = '#21130a';
    ctx.lineWidth = 1.2 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 12 * s, cy + 4 * s);
    ctx.quadraticCurveTo(cx - 7 * s, cy - 8 * s, cx - 7 * s, cy - 34 * s);
    ctx.lineTo(cx + 7 * s, cy - 34 * s);
    ctx.quadraticCurveTo(cx + 7 * s, cy - 8 * s, cx + 13 * s, cy + 4 * s);
    ctx.quadraticCurveTo(cx + 4 * s, cy + 1 * s, cx + 1 * s, cy + 6 * s);
    ctx.quadraticCurveTo(cx - 4 * s, cy + 1 * s, cx - 12 * s, cy + 4 * s);
    ctx.closePath();
    ctx.fill();
    // Trunk right shadow & left highlight
    ctx.fillStyle = '#331e10';
    ctx.beginPath();
    ctx.moveTo(cx + 1 * s, cy - 34 * s);
    ctx.lineTo(cx + 7 * s, cy - 34 * s);
    ctx.quadraticCurveTo(cx + 7 * s, cy - 8 * s, cx + 13 * s, cy + 4 * s);
    ctx.lineTo(cx + 1 * s, cy + 5 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#69452a';
    ctx.fillRect(cx - 5 * s, cy - 30 * s, 3 * s, 24 * s);
    ctx.stroke();

    // Crown silhouette clusters (drawn in 3-step cel shading with crisp outer ink contour)
    const lobes: Array<[number, number, number]> = [
      [-18, -42, 18],
      [18, -40, 17],
      [-12, -62, 19],
      [12, -60, 18],
      [0, -70, 21],
      [0, -48, 22],
    ];
    ctx.fillStyle = '#1b301e';
    for (const [ox, oy, r] of lobes) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, (r + 1.25) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = darkCol;
    for (const [ox, oy, r] of lobes) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Midtone shifted slightly up-left
    ctx.fillStyle = midCol;
    for (const [ox, oy, r] of [
      [-15, -46, 14],
      [12, -45, 13],
      [-10, -64, 16],
      [9, -62, 14],
      [0, -72, 17],
      [-2, -52, 16],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sunlit top-left scalloped leaf clusters
    ctx.fillStyle = lightCol;
    for (const [ox, oy, r] of [
      [-13, -64, 10],
      [-1, -76, 11],
      [11, -64, 8],
      [-15, -50, 7.5],
      [1, -59, 8.5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'tree_tall') {
    // Ground contact shadow
    ctx.fillStyle = 'rgba(15, 22, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx + 4 * s, cy + 3 * s, 21 * s, 9.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Flared trunk
    ctx.fillStyle = '#4f321d';
    ctx.strokeStyle = '#21130a';
    ctx.lineWidth = 1.2 * s;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 10 * s, cy + 4 * s);
    ctx.quadraticCurveTo(cx - 5.5 * s, cy - 8 * s, cx - 5 * s, cy - 28 * s);
    ctx.lineTo(cx + 5 * s, cy - 28 * s);
    ctx.quadraticCurveTo(cx + 5.5 * s, cy - 8 * s, cx + 10 * s, cy + 4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#331e10';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 28 * s);
    ctx.lineTo(cx + 5 * s, cy - 28 * s);
    ctx.quadraticCurveTo(cx + 5.5 * s, cy - 8 * s, cx + 10 * s, cy + 4 * s);
    ctx.lineTo(cx, cy + 4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tall tapered poplar canopy
    const lobes: Array<[number, number, number]> = [
      [-10, -34, 12.5],
      [10, -34, 12],
      [-11, -50, 13.5],
      [11, -50, 13],
      [-9, -67, 13],
      [9, -67, 12.5],
      [-6, -83, 11],
      [6, -83, 10.5],
      [0, -94, 10.5],
      [0, -56, 15],
    ];
    ctx.fillStyle = '#1b301e';
    for (const [ox, oy, r] of lobes) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, (r + 1.25) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = darkCol;
    for (const [ox, oy, r] of lobes) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = midCol;
    for (const [ox, oy, r] of [
      [-9, -38, 10],
      [-10, -54, 11],
      [-8, -70, 10.5],
      [-4, -85, 9.5],
      [3, -72, 9.5],
      [5, -54, 9.5],
      [0, -96, 8.5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = lightCol;
    for (const [ox, oy, r] of [
      [-9, -56, 6.5],
      [-7, -73, 6.8],
      [-3, -89, 6.2],
      [-7, -41, 5.5],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + ox * s, cy + oy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // rock_cluster: low angular faceted boulder trio on a small sandy-earth patch
    const gravelPal = getSurfacePalette(theme, 'gravel');
    ctx.fillStyle = gravelPal.baseEven;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 1 * s, 23 * s, 10.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    ctx.fillStyle = 'rgba(15, 18, 22, 0.28)';
    ctx.beginPath();
    ctx.ellipse(cx + 3 * s, cy + 3 * s, 21 * s, 8.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const drawFacetedRock = (
      pts: Array<[number, number]>,
      lightFace: Array<[number, number]>,
      darkFace: Array<[number, number]>,
    ) => {
      ctx.fillStyle = theme.wallSide;
      ctx.strokeStyle = '#24282e';
      ctx.lineWidth = 1.15 * s;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(cx + px * s, cy + py * s);
        else ctx.lineTo(cx + px * s, cy + py * s);
      });
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = theme.wallTop;
      ctx.beginPath();
      lightFace.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(cx + px * s, cy + py * s);
        else ctx.lineTo(cx + px * s, cy + py * s);
      });
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = theme.wallSideDark;
      ctx.beginPath();
      darkFace.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(cx + px * s, cy + py * s);
        else ctx.lineTo(cx + px * s, cy + py * s);
      });
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(cx + px * s, cy + py * s);
        else ctx.lineTo(cx + px * s, cy + py * s);
      });
      ctx.closePath();
      ctx.stroke();
    };

    // Small rear-left boulder
    drawFacetedRock(
      [[-20, 1], [-17, -11], [-8, -14], [-3, -4], [-5, 4]],
      [[-17, -11], [-8, -14], [-9, -3], [-19, 0]],
      [[-8, -14], [-3, -4], [-5, 4], [-9, -3]],
    );
    // Main angular upright boulder (~0.46 * tileW tall — never hides units behind it)
    drawFacetedRock(
      [[-10, 6], [-7, -18], [4, -27], [13, -15], [15, 2], [4, 7]],
      [[-7, -18], [4, -27], [3, -6], [-9, 4]],
      [[4, -27], [13, -15], [15, 2], [4, 7], [3, -6]],
    );
    // Tiny front-left pebble stone
    drawFacetedRock(
      [[-17, 6], [-14, -1], [-8, -2], [-5, 5], [-11, 8]],
      [[-14, -1], [-8, -2], [-10, 4], [-16, 5]],
      [[-8, -2], [-5, 5], [-11, 8], [-10, 4]],
    );
    // Moss touch & grass blades at rock seam
    ctx.strokeStyle = midCol;
    ctx.lineWidth = 1.6 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 12 * s, cy + 5 * s);
    ctx.lineTo(cx - 15 * s, cy - 3 * s);
    ctx.moveTo(cx - 10 * s, cy + 6 * s);
    ctx.lineTo(cx - 9 * s, cy - 4 * s);
    ctx.stroke();
  }

  ctx.restore();
  return { canvas, logicalW, logicalH, anchorY, isTall: kind !== 'rock_cluster' };
}

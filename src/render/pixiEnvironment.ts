/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import { type Container, Graphics } from 'pixi.js';
import { gridToScreen, type IsoConfig } from '../engine/iso.ts';
import { getSurfacePalette, type RendererTheme } from './pixiTheme.ts';

export interface EnvBuildOptions {
  theme: RendererTheme;
  gridW: number;
  gridH: number;
  iso: IsoConfig;
  seed: number;
  hubMapId?: string;
  excludeRect?: { minX: number; maxX: number; minY: number; maxY: number };
}

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hexNum(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}

function isOnTownRoad(gx: number, gy: number): boolean {
  return (gx >= 3.4 && gx <= 7.6) || (gy >= 3.4 && gy <= 7.6);
}

function drawTree(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  // Flared trunk with crisp ink outline
  g.poly([
    x - 10 * s, y + 2 * s,
    x - 5.5 * s, y - 10 * s,
    x - 5 * s, y - 32 * s,
    x + 5 * s, y - 32 * s,
    x + 5.5 * s, y - 10 * s,
    x + 10 * s, y + 2 * s,
  ])
    .fill({ color: 0x4f321d })
    .stroke({ color: 0x24160c, width: 1.05 * s });
  g.poly([
    x, y - 32 * s,
    x + 5 * s, y - 32 * s,
    x + 5.5 * s, y - 10 * s,
    x + 9 * s, y + 1 * s,
    x, y + 1 * s,
  ]).fill({ color: 0x331e10, alpha: 0.85 });
  // Layered cel-shaded canopy with dark ink contour
  g.circle(x - 13 * s, y - 35 * s, 19.3 * s).fill({ color: 0x1e2e1f });
  g.circle(x + 13 * s, y - 33 * s, 18.3 * s).fill({ color: 0x1e2e1f });
  g.circle(x, y - 49 * s, 24.3 * s).fill({ color: 0x1e2e1f });

  g.circle(x - 13 * s, y - 35 * s, 18.2 * s).fill({ color: theme.foliageDark });
  g.circle(x + 13 * s, y - 33 * s, 17.2 * s).fill({ color: theme.foliageDark });
  g.circle(x, y - 49 * s, 23.2 * s).fill({ color: theme.foliageMid });
  g.circle(x - 8 * s, y - 53 * s, 13 * s).fill({ color: theme.foliageLight, alpha: 0.9 });
  g.circle(x + 9 * s, y - 42 * s, 10 * s).fill({ color: theme.foliageLight, alpha: 0.65 });
}

function drawTallTree(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  // Slender tapered trunk
  g.poly([
    x - 6.5 * s, y + 2 * s,
    x - 3.6 * s, y - 12 * s,
    x - 3.2 * s, y - 28 * s,
    x + 3.2 * s, y - 28 * s,
    x + 3.6 * s, y - 12 * s,
    x + 6.5 * s, y + 2 * s,
  ])
    .fill({ color: 0x4f321d })
    .stroke({ color: 0x24160c, width: 1.0 * s });
  g.poly([
    x, y - 28 * s,
    x + 3.2 * s, y - 28 * s,
    x + 3.6 * s, y - 12 * s,
    x + 6 * s, y + 1.5 * s,
    x, y + 1.5 * s,
  ]).fill({ color: 0x331e10, alpha: 0.85 });
  // 3 stacked cel-shaded foliage lobes matching on-grid poplar trees
  const lobes: Array<[number, number, number, number]> = [
    [0, -37, 16, 14],
    [0, -54, 13.5, 13],
    [0, -69, 9.5, 12],
  ];
  for (const [ox, oy, rx, ry] of lobes) {
    g.ellipse(x + ox * s, y + oy * s, (rx + 1.15) * s, (ry + 1.15) * s).fill({ color: 0x1e2e1f });
  }
  for (const [ox, oy, rx, ry] of lobes) {
    g.ellipse(x + ox * s, y + oy * s, rx * s, ry * s).fill({ color: theme.foliageDark });
  }
  for (const [ox, oy, rx, ry] of lobes) {
    g.ellipse(x + (ox - 2) * s, y + (oy - 2) * s, rx * 0.78 * s, ry * 0.78 * s).fill({ color: theme.foliageMid });
  }
  g.ellipse(x - 4 * s, y - 58 * s, 6.2 * s, 7 * s).fill({ color: theme.foliageLight, alpha: 0.85 });
  g.ellipse(x - 3 * s, y - 71 * s, 4.5 * s, 6 * s).fill({ color: theme.foliageLight, alpha: 0.88 });
}

function drawBush(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  g.circle(x - 7 * s, y - 5 * s, 10.8 * s).fill({ color: 0x1e2e1f });
  g.circle(x + 8 * s, y - 4 * s, 9.8 * s).fill({ color: 0x1e2e1f });
  g.circle(x, y - 10 * s, 12.8 * s).fill({ color: 0x1e2e1f });

  g.circle(x - 7 * s, y - 5 * s, 9.8 * s).fill({ color: theme.foliageDark });
  g.circle(x + 8 * s, y - 4 * s, 8.8 * s).fill({ color: theme.foliageDark });
  g.circle(x, y - 10 * s, 11.8 * s).fill({ color: theme.foliageMid });
  g.circle(x - 4 * s, y - 13 * s, 6 * s).fill({ color: theme.foliageLight, alpha: 0.85 });
  if (theme.envStyle === 'meadow') {
    g.circle(x - 6 * s, y - 9 * s, 2.2 * s).fill({ color: theme.propAccent });
    g.circle(x + 5 * s, y - 12 * s, 2 * s).fill({ color: 0xfef3c7 });
  }
}

function drawRock(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  g.poly([x - 14 * s, y, x - 9 * s, y - 12 * s, x + 3 * s, y - 16 * s, x + 13 * s, y - 6 * s, x + 12 * s, y + 2 * s])
    .fill({ color: 0x5d6775 })
    .stroke({ color: 0x252930, width: 1.0 * s });
  g.poly([x - 9 * s, y - 12 * s, x + 3 * s, y - 16 * s, x + 2 * s, y - 4 * s, x - 11 * s, y - 3 * s])
    .fill({ color: 0x8b96a3, alpha: 0.88 });
  g.poly([x + 3 * s, y - 16 * s, x + 13 * s, y - 6 * s, x + 12 * s, y + 2 * s, x + 2 * s, y - 4 * s])
    .fill({ color: 0x454d59, alpha: 0.78 });
  g.ellipse(x - 2 * s, y - 11 * s, 6.5 * s, 2.8 * s).fill({ color: theme.foliageMid, alpha: 0.6 });
}

function drawCrystal(g: Graphics, x: number, y: number, scale: number, color: number): void {
  const s = scale;
  g.ellipse(x, y - 8 * s, 18 * s, 14 * s).fill({ color, alpha: 0.14 });
  g.poly([x - 6 * s, y, x - 11 * s, y - 16 * s, x - 3 * s, y - 20 * s, x, y]).fill({ color, alpha: 0.75 });
  g.poly([x - 2 * s, y + 1 * s, x + 2 * s, y - 28 * s, x + 9 * s, y - 18 * s, x + 6 * s, y + 1 * s])
    .fill({ color, alpha: 0.9 });
  g.poly([x + 2 * s, y - 28 * s, x + 4 * s, y - 10 * s, x - 1 * s, y - 4 * s]).fill({ color: 0xffffff, alpha: 0.4 });
}

function drawFence(g: Graphics, x: number, y: number, scale: number): void {
  const s = scale;
  const dx = 22 * s;
  const dy = 11 * s;
  g.moveTo(x - dx, y - dy - 10 * s).lineTo(x + dx, y + dy - 10 * s).stroke({ color: 0x24160c, width: 4.5 * s });
  g.moveTo(x - dx, y - dy - 10 * s).lineTo(x + dx, y + dy - 10 * s).stroke({ color: 0x7d5838, width: 3 * s });
  g.moveTo(x - dx, y - dy - 4 * s).lineTo(x + dx, y + dy - 4 * s).stroke({ color: 0x24160c, width: 3.9 * s });
  g.moveTo(x - dx, y - dy - 4 * s).lineTo(x + dx, y + dy - 4 * s).stroke({ color: 0x63452b, width: 2.5 * s });
  for (const t of [-1, 0, 1]) {
    const px = x + t * dx;
    const py = y + t * dy;
    g.roundRect(px - 2.5 * s, py - 16 * s, 5 * s, 18 * s, 1.5 * s)
      .fill({ color: 0x6e4c30 })
      .stroke({ color: 0x24160c, width: 0.9 * s });
  }
}

function drawIsoFence(g: Graphics, gx0: number, gy0: number, gx1: number, gy1: number, iso: IsoConfig): void {
  const s = iso.tileW / 56;
  const a = gridToScreen({ x: gx0, y: gy0 }, iso);
  const b = gridToScreen({ x: gx1, y: gy1 }, iso);
  const len = Math.hypot(gx1 - gx0, gy1 - gy0);
  const posts = Math.max(2, Math.round(len / 0.85) + 1);
  // Two horizontal wooden rails aligned to the exact isometric vector
  for (const [rh, col, w] of [[10, 0x7d5838, 3.0], [4.5, 0x63452b, 2.4]] as const) {
    g.moveTo(a.x, a.y - rh * s).lineTo(b.x, b.y - rh * s).stroke({ color: 0x24160c, width: (w + 1.5) * s, cap: 'round' });
    g.moveTo(a.x, a.y - rh * s).lineTo(b.x, b.y - rh * s).stroke({ color: col, width: w * s, cap: 'butt' });
  }
  for (let i = 0; i < posts; i++) {
    const t = i / (posts - 1);
    const px = a.x + (b.x - a.x) * t;
    const py = a.y + (b.y - a.y) * t;
    g.roundRect(px - 2.3 * s, py - 15 * s, 4.6 * s, 16 * s, 1.2 * s)
      .fill({ color: 0x6e4c30 })
      .stroke({ color: 0x24160c, width: 0.95 * s });
  }
}

function drawSignpost(g: Graphics, gx: number, gy: number, iso: IsoConfig, dir: 'ne' | 'se'): void {
  const s = iso.tileW / 56;
  const p = gridToScreen({ x: gx, y: gy }, iso);
  // Post
  g.rect(p.x - 2.2 * s, p.y - 28 * s, 4.4 * s, 29 * s)
    .fill({ color: 0x664324 })
    .stroke({ color: 0x24160c, width: 1.0 * s });
  // Pointed wooden directional arrow board
  const dx = dir === 'se' ? 1 : 1;
  const dy = dir === 'se' ? 0.5 : -0.5;
  const tipX = p.x + dx * 16 * s;
  const tipY = p.y - 22 * s + dy * 10 * s;
  const backX = p.x - dx * 6 * s;
  const backY = p.y - 22 * s - dy * 4 * s;
  g.poly([
    backX, backY - 4.2 * s,
    tipX - dx * 4 * s, tipY - 4.2 * s,
    tipX, tipY,
    tipX - dx * 4 * s, tipY + 4.2 * s,
    backX, backY + 4.2 * s,
  ])
    .fill({ color: 0x8a5e35 })
    .stroke({ color: 0x24160c, width: 1.0 * s, join: 'round' });
}

function drawBrokenPillar(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  const h = (18 + Math.sin(x * 0.13) * 8) * s;
  g.poly([x - 12 * s, y - h, x, y - h + 6 * s, x, y + 6 * s, x - 12 * s, y]).fill({ color: hexNum(theme.wallSide) });
  g.poly([x, y - h + 6 * s, x + 12 * s, y - h, x + 12 * s, y, x, y + 6 * s]).fill({ color: hexNum(theme.wallSideDark) });
  g.poly([x, y - h - 6 * s, x + 12 * s, y - h, x, y - h + 6 * s, x - 12 * s, y - h]).fill({ color: hexNum(theme.wallTop) });
  if (theme.envStyle === 'citadel') {
    g.circle(x + 14 * s, y - 4 * s, 4 * s).fill({ color: theme.propAccent, alpha: 0.65 });
  }
}

function drawGrassTuft(g: Graphics, x: number, y: number, scale: number, color: number): void {
  const s = scale;
  g.moveTo(x - 4 * s, y).lineTo(x - 7 * s, y - 9 * s).stroke({ color, width: 1.8 * s });
  g.moveTo(x, y).lineTo(x + 1 * s, y - 11 * s).stroke({ color, width: 1.8 * s });
  g.moveTo(x + 4 * s, y).lineTo(x + 8 * s, y - 8 * s).stroke({ color, width: 1.8 * s });
}

function drawWildflowerPatch(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme, rand: () => number): void {
  drawGrassTuft(g, x, y, scale * 0.9, theme.foliageLight);
  const s = scale;
  const cols = [0xfef3c7, 0xf9a8d4, 0xfde68a];
  for (let i = 0; i < 3; i++) {
    const fx = x + (rand() - 0.5) * 18 * s;
    const fy = y + (rand() - 0.5) * 8 * s - 4 * s;
    g.circle(fx, fy, (1.8 + rand() * 0.9) * s).fill({ color: cols[i % cols.length] });
  }
}

function drawOuterRoadArms(g: Graphics, opts: EnvBuildOptions, rand: () => number): void {
  const { theme, gridW, gridH, iso } = opts;
  const s = iso.tileW / 56;
  const pal = getSurfacePalette(theme, 'gravel');
  const baseEven = hexNum(pal.baseEven);
  const baseOdd = hexNum(pal.baseOdd);
  const pebbleLight = hexNum(pal.highlight);
  const pebbleDark = hexNum(pal.shadow);

  const arms: Array<{ x0: number; x1: number; y0: number; y1: number; axis: 'x' | 'y'; outwardSign: number }> = [
    { x0: 4.5, x1: 6.5, y0: -0.5, y1: -10.5, axis: 'y', outwardSign: -1 },
    { x0: 4.5, x1: 6.5, y0: gridH - 0.5, y1: gridH + 9.5, axis: 'y', outwardSign: 1 },
    { x0: -0.5, x1: -10.5, y0: 4.5, y1: 6.5, axis: 'x', outwardSign: -1 },
    { x0: gridW - 0.5, x1: gridW + 9.5, y0: 4.5, y1: 6.5, axis: 'x', outwardSign: 1 },
  ];

  for (const arm of arms) {
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const k0 = i / steps;
      const k1 = (i + 1) / steps;
      const fade = Math.max(0, 1 - Math.max(0, (k0 - 0.55) / 0.45));
      const sx0 = arm.axis === 'x' ? arm.x0 + (arm.x1 - arm.x0) * k0 : arm.x0;
      const sx1 = arm.axis === 'x' ? arm.x0 + (arm.x1 - arm.x0) * k1 : arm.x1;
      const sy0 = arm.axis === 'y' ? arm.y0 + (arm.y1 - arm.y0) * k0 : arm.y0;
      const sy1 = arm.axis === 'y' ? arm.y0 + (arm.y1 - arm.y0) * k1 : arm.y1;
      const p0 = gridToScreen({ x: sx0, y: sy0 }, iso);
      const p1 = gridToScreen({ x: sx1, y: sy0 }, iso);
      const p2 = gridToScreen({ x: sx1, y: sy1 }, iso);
      const p3 = gridToScreen({ x: sx0, y: sy1 }, iso);
      g.poly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y]).fill({
        color: i % 2 === 0 ? baseEven : baseOdd,
        alpha: 0.92 * fade,
      });

      // Soft feathered gravel lobes spilling along both road shoulders
      for (const side of [-1, 1]) {
        const edgeX = arm.axis === 'x' ? (sx0 + sx1) * 0.5 : side < 0 ? arm.x0 : arm.x1;
        const edgeY = arm.axis === 'y' ? (sy0 + sy1) * 0.5 : side < 0 ? arm.y0 : arm.y1;
        const ep = gridToScreen({ x: edgeX + (rand() - 0.5) * 0.25, y: edgeY + (rand() - 0.5) * 0.25 }, iso);
        g.ellipse(ep.x, ep.y, (10 + rand() * 5) * s, (5 + rand() * 2.5) * s).fill({
          color: baseOdd,
          alpha: 0.72 * fade,
        });
      }
      // Subtle muted pebbles along the road
      for (let pi = 0; pi < 3; pi++) {
        const gx = arm.axis === 'x' ? sx0 + (sx1 - sx0) * rand() : arm.x0 + (arm.x1 - arm.x0) * rand();
        const gy = arm.axis === 'y' ? sy0 + (sy1 - sy0) * rand() : arm.y0 + (arm.y1 - arm.y0) * rand();
        const pp = gridToScreen({ x: gx, y: gy }, iso);
        g.ellipse(pp.x, pp.y, (1.8 + rand() * 1.4) * s, (1.0 + rand() * 0.7) * s).fill({
          color: pi === 0 ? pebbleLight : pebbleDark,
          alpha: 0.45 * fade,
        });
      }
    }
  }
}

function drawGroundPatches(g: Graphics, opts: EnvBuildOptions, rand: () => number): void {
  const { theme, gridW, gridH, iso } = opts;
  const hw = iso.tileW / 2;
  const hh = iso.tileH / 2;
  const pad = 28;

  const top = gridToScreen({ x: -pad, y: -pad }, iso);
  const right = gridToScreen({ x: gridW + pad, y: -pad }, iso);
  const bottom = gridToScreen({ x: gridW + pad, y: gridH + pad }, iso);
  const left = gridToScreen({ x: -pad, y: gridH + pad }, iso);
  g.poly([top.x, top.y, right.x, right.y, bottom.x, bottom.y, left.x, left.y]).fill({ color: theme.outerGround });

  // Soft gridless biome patches blending seamlessly around the arena
  for (let i = 0; i < 84; i++) {
    const gx = -9 + rand() * (gridW + 18);
    const gy = -9 + rand() * (gridH + 18);
    const p = gridToScreen({ x: gx, y: gy }, iso);
    const rx = (1.1 + rand() * 2.5) * hw;
    const ry = rx * 0.5;
    const col = i % 3 === 0 ? theme.outerPatchB : theme.outerPatchA;
    g.ellipse(p.x, p.y, rx, ry).fill({ color: col, alpha: 0.44 });
  }

  // Soft feather patches hugging the arena edge so the grid feels carved into the ground
  const edgeMidColor = theme.outerPatchA;
  for (let i = 0; i < 24; i++) {
    const side = i % 4;
    const t = rand();
    const gx = side === 0 ? -0.75 : side === 1 ? gridW - 0.15 : t * (gridW - 0.5);
    const gy = side === 2 ? -0.75 : side === 3 ? gridH - 0.15 : t * (gridH - 0.5);
    const p = gridToScreen({ x: gx, y: gy }, iso);
    g.ellipse(p.x, p.y, hw * (1.2 + rand() * 0.8), hh * (1.1 + rand() * 0.7)).fill({
      color: edgeMidColor,
      alpha: 0.38,
    });
  }

  if (opts.hubMapId === 'town_square') {
    drawOuterRoadArms(g, opts, rand);
  }

  // Bog water pools in the outer apron
  if (theme.envStyle === 'bog') {
    const waterCol = hexNum(theme.waterDeep);
    for (let i = 0; i < 12; i++) {
      const gx = rand() > 0.5 ? -3.2 - rand() * 4.5 : gridW + 1.2 + rand() * 4.5;
      const gy = -2 + rand() * (gridH + 4);
      const p = gridToScreen({ x: gx, y: gy }, iso);
      g.ellipse(p.x, p.y, hw * (1.2 + rand() * 1.1), hh * (1.1 + rand() * 0.8)).fill({ color: waterCol, alpha: 0.72 });
    }
  }
}

interface PropPlacement {
  depth: number;
  x: number;
  y: number;
  scale: number;
  kind: 'tree' | 'tall_tree' | 'bush' | 'rock' | 'crystal' | 'fence' | 'pillar' | 'tuft' | 'flower';
}

function isExcluded(gx: number, gy: number, rect?: EnvBuildOptions['excludeRect']): boolean {
  if (!rect) return false;
  return gx >= rect.minX && gx <= rect.maxX && gy >= rect.minY && gy <= rect.maxY;
}

export function buildSurroundingEnvironment(envLayer: Container, opts: EnvBuildOptions): void {
  const { theme, gridW, gridH, iso, seed, hubMapId } = opts;
  const rand = seededRand(seed);
  const ground = new Graphics();
  drawGroundPatches(ground, opts, rand);
  envLayer.addChild(ground);

  const props: PropPlacement[] = [];
  const scaleBase = Math.max(0.7, iso.tileW / 56);
  const propGfx = new Graphics();

  if (hubMapId === 'town_square') {
    // Cohesive roadside & pasture fence runs strictly outside the playable square and roads
    const fences: Array<[number, number, number, number]> = [
      [7.4, -1.15, 9.4, -1.15],
      [12.15, 1.6, 12.15, 3.4],
      [12.15, 7.6, 12.15, 9.6],
      [-1.15, 7.8, -1.15, 10.2],
      [7.6, 12.15, 9.8, 12.15],
    ];
    for (const [x0, y0, x1, y1] of fences) {
      drawIsoFence(propGfx, x0, y0, x1, y1, iso);
    }

    // Trail signposts marking North (Training Gym) and East (Dungeon Gate) road exits
    drawSignpost(propGfx, 7.1, -1.0, iso, 'ne');
    drawSignpost(propGfx, 12.0, 4.1, iso, 'se');

    // Low grass tufts & wildflower patches along the meadow seam (skipping roads & Forge roof)
    for (let i = 0; i < 34; i++) {
      const side = i % 4;
      const t = rand();
      const offset = 0.35 + rand() * 0.85;
      const gx = side === 0 ? -0.5 - offset : side === 1 ? gridW - 0.5 + offset : t * gridW - 0.5;
      const gy = side === 2 ? -0.5 - offset : side === 3 ? gridH - 0.5 + offset : t * gridH - 0.5;
      if (isOnTownRoad(gx, gy) || isExcluded(gx, gy, opts.excludeRect)) continue;
      const p = gridToScreen({ x: gx, y: gy }, iso);
      props.push({
        depth: gx + gy,
        x: p.x,
        y: p.y,
        scale: scaleBase * (0.74 + rand() * 0.34),
        kind: i % 3 === 0 ? 'flower' : 'tuft',
      });
    }

    // Structured outer meadow groves across all 4 quadrants with zero foreground occlusion
    for (let i = 0; i < 68; i++) {
      const gx = -5.8 + rand() * (gridW + 11.6);
      const gy = -5.8 + rand() * (gridH + 11.6);
      const inside = gx > -1.35 && gx < gridW + 0.55 && gy > -1.35 && gy < gridH + 0.55;
      if (inside || isOnTownRoad(gx, gy) || isExcluded(gx, gy, opts.excludeRect)) continue;

      const r = rand();
      let kind: PropPlacement['kind'];
      if (r < 0.28) kind = 'tree';
      else if (r < 0.46) kind = 'tall_tree';
      else if (r < 0.66) kind = 'bush';
      else if (r < 0.78) kind = 'rock';
      else if (r < 0.9) kind = 'flower';
      else kind = 'tuft';

      // Enforce zero foreground occlusion over walkable tiles for tall trees
      if (kind === 'tree' || kind === 'tall_tree') {
        const backClear = gx <= -1.4 || gy <= -1.4;
        const frontClear = gx >= gridW + 1.8 || gy >= gridH + 1.8;
        if (!backClear && !frontClear) continue;
        if ((gx > gridW - 0.5 && gx < gridW + 1.8 && gy > -0.5) || (gy > gridH - 0.5 && gy < gridH + 1.8 && gx > -0.5)) {
          continue;
        }
      }

      const p = gridToScreen({ x: gx, y: gy }, iso);
      props.push({
        depth: gx + gy,
        x: p.x,
        y: p.y,
        scale: scaleBase * (0.8 + rand() * 0.42),
        kind,
      });
    }
  } else {
    // Small ground-level grass tufts right along the arena seam to blend the border
    for (let i = 0; i < 28; i++) {
      const side = i % 4;
      const t = rand();
      const offset = 0.28 + rand() * 0.65;
      const gx = side === 0 ? -0.5 - offset : side === 1 ? gridW - 0.5 + offset : t * gridW - 0.5;
      const gy = side === 2 ? -0.5 - offset : side === 3 ? gridH - 0.5 + offset : t * gridH - 0.5;
      const p = gridToScreen({ x: gx, y: gy }, iso);
      props.push({
        depth: gx + gy,
        x: p.x,
        y: p.y,
        scale: scaleBase * (0.72 + rand() * 0.36),
        kind: 'tuft',
      });
    }

    // Scatter larger perimeter scenery strictly outside the playable arena (margin >= 1.05 tiles)
    const count = theme.envStyle === 'citadel' ? 38 : 56;
    for (let i = 0; i < count; i++) {
      const gx = -5.5 + rand() * (gridW + 11);
      const gy = -5.5 + rand() * (gridH + 11);
      const inside = gx > -1.05 && gx < gridW + 0.25 && gy > -1.05 && gy < gridH + 0.25;
      if (inside || isExcluded(gx, gy, opts.excludeRect)) continue;

      const p = gridToScreen({ x: gx, y: gy }, iso);
      const r = rand();
      let kind: PropPlacement['kind'] = 'bush';
      if (theme.envStyle === 'meadow') {
        kind = r < 0.24 ? 'tree' : r < 0.38 ? 'tall_tree' : r < 0.56 ? 'bush' : r < 0.68 ? 'fence' : r < 0.84 ? 'tuft' : 'rock';
      } else if (theme.envStyle === 'forest') {
        kind = r < 0.28 ? 'tree' : r < 0.48 ? 'tall_tree' : r < 0.66 ? 'bush' : r < 0.82 ? 'rock' : 'tuft';
      } else if (theme.envStyle === 'bog') {
        kind = r < 0.3 ? 'tree' : r < 0.5 ? 'crystal' : r < 0.72 ? 'rock' : r < 0.86 ? 'bush' : 'tuft';
      } else if (theme.envStyle === 'ruins') {
        kind = r < 0.34 ? 'pillar' : r < 0.58 ? 'rock' : r < 0.76 ? 'crystal' : 'bush';
      } else {
        kind = r < 0.45 ? 'pillar' : r < 0.78 ? 'rock' : 'crystal';
      }
      props.push({
        depth: gx + gy,
        x: p.x,
        y: p.y,
        scale: scaleBase * (0.78 + rand() * 0.48),
        kind,
      });
    }
  }

  props.sort((a, b) => a.depth - b.depth);
  for (const pr of props) {
    if (pr.kind === 'tree') drawTree(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'tall_tree') drawTallTree(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'bush') drawBush(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'rock') drawRock(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'crystal') drawCrystal(propGfx, pr.x, pr.y, pr.scale, theme.propAccent);
    else if (pr.kind === 'fence') drawFence(propGfx, pr.x, pr.y, pr.scale);
    else if (pr.kind === 'pillar') drawBrokenPillar(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'flower') drawWildflowerPatch(propGfx, pr.x, pr.y, pr.scale, theme, rand);
    else drawGrassTuft(propGfx, pr.x, pr.y, pr.scale, theme.foliageLight);
  }
  envLayer.addChild(propGfx);
}

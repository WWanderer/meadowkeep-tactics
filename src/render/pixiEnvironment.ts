/* oxlint-disable unicorn/no-array-fill-with-reference-type -- PixiJS Graphics.fill(style), not Array.prototype.fill */
import { type Container, Graphics } from 'pixi.js';
import { gridToScreen, type IsoConfig } from '../engine/iso.ts';
import type { RendererTheme } from './pixiTheme.ts';

export interface EnvBuildOptions {
  theme: RendererTheme;
  gridW: number;
  gridH: number;
  iso: IsoConfig;
  seed: number;
}

function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function drawTree(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  // Soft shadow
  g.ellipse(x + 6 * s, y + 3 * s, 26 * s, 11 * s).fill({ color: 0x000000, alpha: 0.28 });
  // Trunk
  g.roundRect(x - 5 * s, y - 30 * s, 10 * s, 32 * s, 3 * s).fill({ color: 0x59402c });
  g.roundRect(x - 1 * s, y - 28 * s, 5 * s, 28 * s, 2 * s).fill({ color: 0x402d1e });
  // Layered painterly canopy
  g.circle(x - 12 * s, y - 34 * s, 20 * s).fill({ color: theme.foliageDark });
  g.circle(x + 12 * s, y - 32 * s, 19 * s).fill({ color: theme.foliageDark });
  g.circle(x, y - 48 * s, 24 * s).fill({ color: theme.foliageMid });
  g.circle(x - 8 * s, y - 52 * s, 14 * s).fill({ color: theme.foliageLight, alpha: 0.85 });
  g.circle(x + 9 * s, y - 42 * s, 12 * s).fill({ color: theme.foliageLight, alpha: 0.6 });
}

function drawBush(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  g.ellipse(x + 3 * s, y + 2 * s, 16 * s, 7 * s).fill({ color: 0x000000, alpha: 0.24 });
  g.circle(x - 7 * s, y - 5 * s, 10 * s).fill({ color: theme.foliageDark });
  g.circle(x + 8 * s, y - 4 * s, 9 * s).fill({ color: theme.foliageDark });
  g.circle(x, y - 10 * s, 12 * s).fill({ color: theme.foliageMid });
  g.circle(x - 4 * s, y - 13 * s, 6 * s).fill({ color: theme.foliageLight, alpha: 0.78 });
  if (theme.envStyle === 'meadow') {
    g.circle(x - 6 * s, y - 9 * s, 2.2 * s).fill({ color: theme.propAccent });
    g.circle(x + 5 * s, y - 12 * s, 2 * s).fill({ color: 0xfef3c7 });
  }
}

function drawRock(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  g.ellipse(x + 3 * s, y + 2 * s, 15 * s, 6.5 * s).fill({ color: 0x000000, alpha: 0.26 });
  g.poly([x - 14 * s, y, x - 9 * s, y - 12 * s, x + 3 * s, y - 15 * s, x + 13 * s, y - 6 * s, x + 12 * s, y + 2 * s])
    .fill({ color: 0x5d6775 });
  g.poly([x - 9 * s, y - 12 * s, x + 3 * s, y - 15 * s, x + 2 * s, y - 4 * s, x - 11 * s, y - 3 * s])
    .fill({ color: 0x7c8796, alpha: 0.78 });
  g.ellipse(x - 2 * s, y - 11 * s, 7 * s, 3 * s).fill({ color: theme.foliageMid, alpha: 0.65 });
}

function drawCrystal(g: Graphics, x: number, y: number, scale: number, color: number): void {
  const s = scale;
  g.ellipse(x, y + 2 * s, 13 * s, 6 * s).fill({ color: 0x000000, alpha: 0.28 });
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
  g.moveTo(x - dx, y - dy - 10 * s).lineTo(x + dx, y + dy - 10 * s).stroke({ color: 0x7d5838, width: 3 * s });
  g.moveTo(x - dx, y - dy - 4 * s).lineTo(x + dx, y + dy - 4 * s).stroke({ color: 0x63452b, width: 2.5 * s });
  for (const t of [-1, 0, 1]) {
    const px = x + t * dx;
    const py = y + t * dy;
    g.roundRect(px - 2.5 * s, py - 16 * s, 5 * s, 18 * s, 1.5 * s).fill({ color: 0x6e4c30 });
  }
}

function drawBrokenPillar(g: Graphics, x: number, y: number, scale: number, theme: RendererTheme): void {
  const s = scale;
  const h = (18 + Math.sin(x * 0.13) * 8) * s;
  g.ellipse(x + 4 * s, y + 2 * s, 16 * s, 7 * s).fill({ color: 0x000000, alpha: 0.28 });
  g.poly([x - 12 * s, y - h, x, y - h + 6 * s, x, y + 6 * s, x - 12 * s, y]).fill({ color: Number.parseInt(theme.wallSide.slice(1), 16) });
  g.poly([x, y - h + 6 * s, x + 12 * s, y - h, x + 12 * s, y, x, y + 6 * s]).fill({ color: Number.parseInt(theme.wallSideDark.slice(1), 16) });
  g.poly([x, y - h - 6 * s, x + 12 * s, y - h, x, y - h + 6 * s, x - 12 * s, y - h]).fill({ color: Number.parseInt(theme.wallTop.slice(1), 16) });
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

  // Bog water pools in the outer apron
  if (theme.envStyle === 'bog') {
    const waterCol = Number.parseInt(theme.waterDeep.slice(1), 16);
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
  kind: 'tree' | 'bush' | 'rock' | 'crystal' | 'fence' | 'pillar' | 'tuft';
}

export function buildSurroundingEnvironment(envLayer: Container, opts: EnvBuildOptions): void {
  const { theme, gridW, gridH, iso, seed } = opts;
  const rand = seededRand(seed);
  const ground = new Graphics();
  drawGroundPatches(ground, opts, rand);
  envLayer.addChild(ground);

  const props: PropPlacement[] = [];
  const scaleBase = Math.max(0.7, iso.tileW / 56);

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
    if (inside) continue;

    const p = gridToScreen({ x: gx, y: gy }, iso);
    const r = rand();
    let kind: PropPlacement['kind'] = 'bush';
    if (theme.envStyle === 'meadow') {
      kind = r < 0.32 ? 'tree' : r < 0.52 ? 'bush' : r < 0.66 ? 'fence' : r < 0.82 ? 'tuft' : 'rock';
    } else if (theme.envStyle === 'forest') {
      kind = r < 0.42 ? 'tree' : r < 0.62 ? 'bush' : r < 0.8 ? 'rock' : 'tuft';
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

  props.sort((a, b) => a.depth - b.depth);
  const propGfx = new Graphics();
  for (const pr of props) {
    if (pr.kind === 'tree') drawTree(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'bush') drawBush(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'rock') drawRock(propGfx, pr.x, pr.y, pr.scale, theme);
    else if (pr.kind === 'crystal') drawCrystal(propGfx, pr.x, pr.y, pr.scale, theme.propAccent);
    else if (pr.kind === 'fence') drawFence(propGfx, pr.x, pr.y, pr.scale);
    else if (pr.kind === 'pillar') drawBrokenPillar(propGfx, pr.x, pr.y, pr.scale, theme);
    else drawGrassTuft(propGfx, pr.x, pr.y, pr.scale, theme.foliageLight);
  }
  envLayer.addChild(propGfx);
}

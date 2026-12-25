import type { GridPos } from '../types.ts';

export interface IsoConfig {
  originX: number;
  originY: number;
  tileW: number;
  tileH: number;
}

/** Converts a grid coordinate to the screen-space CENTER of its isometric diamond tile. */
export function gridToScreen(pos: GridPos, cfg: IsoConfig): { x: number; y: number } {
  const halfW = cfg.tileW / 2;
  const halfH = cfg.tileH / 2;
  return {
    x: cfg.originX + (pos.x - pos.y) * halfW,
    y: cfg.originY + (pos.x + pos.y) * halfH,
  };
}

/** Inverse of gridToScreen. Returns the integer grid cell containing (sx, sy). */
export function screenToGrid(sx: number, sy: number, cfg: IsoConfig): GridPos {
  const halfW = cfg.tileW / 2;
  const halfH = cfg.tileH / 2;
  const dx = sx - cfg.originX;
  const dy = sy - cfg.originY;
  const fx = (dx / halfW + dy / halfH) / 2;
  const fy = (dy / halfH - dx / halfW) / 2;
  return { x: Math.round(fx), y: Math.round(fy) };
}

export function manhattan(a: GridPos, b: GridPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function inBounds(pos: GridPos, width: number, height: number): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < width && pos.y < height;
}

export function posKey(pos: GridPos): string {
  return `${pos.x},${pos.y}`;
}

export function samePos(a: GridPos, b: GridPos): boolean {
  return a.x === b.x && a.y === b.y;
}

export const CARDINAL_DIRS: GridPos[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

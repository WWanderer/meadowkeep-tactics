import type { AoEShape, BiomeHazardKind, CombatUnit, GridPos, Spell, TileType } from '../types.ts';
import { CARDINAL_DIRS, inBounds, manhattan, posKey, samePos } from './iso.ts';

export function isWalkableTile(tile: TileType): boolean {
  return (
    tile === 'floor' ||
    tile === 'mud' ||
    tile === 'hazard' ||
    tile === 'exit' ||
    tile === 'portal'
  );
}

export function getTileMoveCost(tile: TileType, hazardKind?: BiomeHazardKind): number {
  if (tile === 'mud') return 2;
  if (tile === 'hazard' && hazardKind === 'briar') return 2;
  return 1;
}

export function getPathMoveCost(
  path: GridPos[],
  tiles: TileType[][],
  hazardKind?: BiomeHazardKind,
): number {
  let cost = 0;
  for (const p of path) {
    cost += getTileMoveCost(tiles[p.y]?.[p.x] ?? 'floor', hazardKind);
  }
  return cost;
}

export function buildOccupiedSet(units: CombatUnit[], ignoreUnitId?: string): Set<string> {
  const set = new Set<string>();
  for (const u of units) {
    if (!u.alive || u.id === ignoreUnitId || u.carriedById) continue;
    set.add(posKey(u.pos));
  }
  return set;
}

/**
 * Weighted BFS (Dijkstra) returning reachable cells within maxSteps MP.
 * Mud tiles cost 2 MP (1 MP allowed only as a single step from start when maxSteps >= 1 so units aren't trapped).
 */
export function getReachableCells(
  start: GridPos,
  maxSteps: number,
  tiles: TileType[][],
  blocked: Set<string>,
  hazardKind?: BiomeHazardKind,
): Map<string, GridPos[]> {
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;
  const bestCost = new Map<string, number>();
  const visited = new Map<string, GridPos[]>();
  const startKey = posKey(start);
  bestCost.set(startKey, 0);

  const queue: { pos: GridPos; cost: number; path: GridPos[] }[] = [{ pos: start, cost: 0, path: [] }];
  while (queue.length > 0) {
    // Pick lowest-cost node (small grids -> simple scan is instant and dependency-free)
    let minIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[minIdx].cost) minIdx = i;
    }
    const cur = queue.splice(minIdx, 1)[0];
    const curKey = posKey(cur.pos);
    if (cur.cost > (bestCost.get(curKey) ?? Infinity)) continue;
    if (cur.cost >= maxSteps) continue;

    for (const d of CARDINAL_DIRS) {
      const next: GridPos = { x: cur.pos.x + d.x, y: cur.pos.y + d.y };
      if (!inBounds(next, width, height)) continue;
      const key = posKey(next);
      const tile = tiles[next.y][next.x];
      if (!isWalkableTile(tile)) continue;
      if (blocked.has(key)) continue;

      const stepCost = getTileMoveCost(tile, hazardKind);
      // Allow a 1-MP single step onto adjacent mud if unit hasn't moved yet
      const effectiveCost = cur.cost === 0 && stepCost > maxSteps && maxSteps >= 1 ? maxSteps : cur.cost + stepCost;
      if (effectiveCost > maxSteps) continue;
      if (effectiveCost >= (bestCost.get(key) ?? Infinity)) continue;

      const nextPath = [...cur.path, next];
      bestCost.set(key, effectiveCost);
      visited.set(key, nextPath);
      queue.push({ pos: next, cost: effectiveCost, path: nextPath });
    }
  }

  visited.delete(startKey);
  return visited;
}

/** Shortest path between start and goal (returns [] if unreachable or same cell). */
export function findPath(
  start: GridPos,
  goal: GridPos,
  tiles: TileType[][],
  blocked: Set<string>,
): GridPos[] {
  if (samePos(start, goal)) return [];
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;
  if (!inBounds(goal, width, height)) return [];
  if (!isWalkableTile(tiles[goal.y][goal.x])) return [];
  const goalKey = posKey(goal);
  if (blocked.has(goalKey)) return [];

  const visited = new Set<string>([posKey(start)]);
  const queue: { pos: GridPos; path: GridPos[] }[] = [{ pos: start, path: [] }];

  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) break;
    for (const d of CARDINAL_DIRS) {
      const next: GridPos = { x: cur.pos.x + d.x, y: cur.pos.y + d.y };
      if (!inBounds(next, width, height)) continue;
      const key = posKey(next);
      if (visited.has(key)) continue;
      if (!isWalkableTile(tiles[next.y][next.x])) continue;
      if (blocked.has(key)) continue;

      const nextPath = [...cur.path, next];
      if (key === goalKey) return nextPath;
      visited.add(key);
      queue.push({ pos: next, path: nextPath });
    }
  }
  return [];
}

/**
 * Checks Line of Sight between from and to.
 * Blocked by `wall` tiles and living units (except caster & target tiles).
 * `water` does NOT block LoS.
 */
function collectAxisCrossings(
  fromCoord: number,
  toCoord: number,
  origin: number,
  delta: number,
  ts: number[],
): void {
  if (delta === 0) return;
  const step = delta > 0 ? 1 : -1;
  const start = fromCoord + (delta > 0 ? 1 : 0);
  const end = delta > 0 ? toCoord : toCoord + 1;
  for (let c = start; delta > 0 ? c <= end : c >= end; c += step) {
    const t = (c - origin) / delta;
    if (t > 1e-9 && t < 1 - 1e-9) ts.push(t);
  }
}

export function hasLineOfSight(
  from: GridPos,
  to: GridPos,
  tiles: TileType[][],
  units: CombatUnit[],
): boolean {
  if (samePos(from, to)) return true;
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;

  const blockers = new Set<string>();
  for (const u of units) {
    if (!u.alive || (u.invisibleTurns ?? 0) > 0 || u.carriedById) continue;
    if (samePos(u.pos, from) || samePos(u.pos, to)) continue;
    blockers.add(posKey(u.pos));
  }

  const x0 = from.x + 0.5;
  const y0 = from.y + 0.5;
  const dx = to.x + 0.5 - x0;
  const dy = to.y + 0.5 - y0;

  // Collect exact t values where the ray crosses grid cell boundaries (ignores corner grazes)
  const ts: number[] = [0, 1];
  collectAxisCrossings(from.x, to.x, x0, dx, ts);
  collectAxisCrossings(from.y, to.y, y0, dy, ts);

  ts.sort((a, b) => a - b);
  const fromKey = posKey(from);
  const toKey = posKey(to);

  for (let i = 0; i < ts.length - 1; i++) {
    const t0 = ts[i];
    const t1 = ts[i + 1];
    if (t1 - t0 < 1e-9) continue;
    const tm = (t0 + t1) / 2;
    const gx = Math.floor(x0 + dx * tm);
    const gy = Math.floor(y0 + dy * tm);
    if (!inBounds({ x: gx, y: gy }, width, height)) return false;
    const key = `${gx},${gy}`;
    if (key === fromKey || key === toKey) continue;
    const tile = tiles[gy][gx];
    if (tile === 'wall') return false;
    if (blockers.has(key)) return false;
  }
  return true;
}

export function getSpellEffectiveMaxRange(spell: Spell, rangeBonus: number): number {
  if (spell.maxRange <= 1 || spell.rangeModifiable === false) return spell.maxRange;
  return spell.maxRange + rangeBonus;
}

export function isInSpellGeometry(from: GridPos, to: GridPos, spell: Spell, rangeBonus = 0): boolean {
  const dist = manhattan(from, to);
  const maxR = getSpellEffectiveMaxRange(spell, rangeBonus);
  if (dist < spell.minRange || dist > maxR) return false;
  if (spell.rangeType === 'linear') {
    return from.x === to.x || from.y === to.y;
  }
  if (spell.rangeType === 'diagonal') {
    return Math.abs(from.x - to.x) === Math.abs(from.y - to.y);
  }
  if (spell.rangeType === 'star') {
    return from.x === to.x || from.y === to.y || Math.abs(from.x - to.x) === Math.abs(from.y - to.y);
  }
  return true;
}

export interface RangeCellInfo {
  pos: GridPos;
  inLoS: boolean;
}

export function getSpellRangeCells(
  caster: CombatUnit,
  spell: Spell,
  tiles: TileType[][],
  units: CombatUnit[],
): RangeCellInfo[] {
  const height = tiles.length;
  const width = tiles[0]?.length ?? 0;
  const cells: RangeCellInfo[] = [];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pos = { x, y };
      if (!isInSpellGeometry(caster.pos, pos, spell, caster.rangeBonus)) continue;
      if (tiles[y][x] === 'wall' || tiles[y][x] === 'void') continue;
      if (spell.targetKind === 'empty' && !isWalkableTile(tiles[y][x])) continue;
      const inLoS = !spell.requiresLoS || hasLineOfSight(caster.pos, pos, tiles, units);
      cells.push({ pos, inLoS });
    }
  }
  return cells;
}

function pushDiamondCells(raw: GridPos[], center: GridPos, radius: number): void {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= radius) {
        raw.push({ x: center.x + dx, y: center.y + dy });
      }
    }
  }
}

function pushDirectionalAoE(
  raw: GridPos[],
  casterPos: GridPos,
  targetPos: GridPos,
  shape: 'line2' | 'staff' | 'hammer' | 'cone',
): void {
  const dx = Math.sign(targetPos.x - casterPos.x);
  const dy = Math.sign(targetPos.y - casterPos.y);
  raw.push(targetPos);
  if (dx === 0 && dy === 0) return;
  if (shape === 'line2') {
    raw.push({ x: targetPos.x + dx, y: targetPos.y + dy });
    return;
  }
  if (shape === 'cone') {
    const bx = targetPos.x + dx;
    const by = targetPos.y + dy;
    raw.push({ x: bx, y: by }, { x: bx - dy, y: by + dx }, { x: bx + dy, y: by - dx });
    return;
  }
  raw.push({ x: targetPos.x - dy, y: targetPos.y + dx }, { x: targetPos.x + dy, y: targetPos.y - dx });
  if (shape === 'hammer') raw.push({ x: targetPos.x + dx, y: targetPos.y + dy });
}

export function getAoECells(
  casterPos: GridPos,
  targetPos: GridPos,
  shape: AoEShape,
  width: number,
  height: number,
): GridPos[] {
  const raw: GridPos[] = [];
  switch (shape) {
    case 'single':
      raw.push(targetPos);
      break;
    case 'cross1':
      raw.push(targetPos);
      for (const d of CARDINAL_DIRS) raw.push({ x: targetPos.x + d.x, y: targetPos.y + d.y });
      break;
    case 'cross2':
      raw.push(targetPos);
      for (const d of CARDINAL_DIRS) {
        raw.push({ x: targetPos.x + d.x, y: targetPos.y + d.y });
        raw.push({ x: targetPos.x + d.x * 2, y: targetPos.y + d.y * 2 });
      }
      break;
    case 'ring1':
      for (const d of CARDINAL_DIRS) raw.push({ x: targetPos.x + d.x, y: targetPos.y + d.y });
      break;
    case 'circle1':
      pushDiamondCells(raw, targetPos, 1);
      break;
    case 'circle2':
      pushDiamondCells(raw, targetPos, 2);
      break;
    case 'line2':
    case 'staff':
    case 'hammer':
    case 'cone':
      pushDirectionalAoE(raw, casterPos, targetPos, shape);
      break;
  }
  return raw.filter((p) => inBounds(p, width, height));
}

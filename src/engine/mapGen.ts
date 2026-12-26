import type { DungeonId, GridPos, MapArchetype, TileType } from '../types.ts';
import { getReachableCells } from './grid.ts';
import { posKey } from './iso.ts';

export interface GeneratedArena {
  width: number;
  height: number;
  tiles: TileType[][];
  prepTiles: GridPos[];
  enemySpots: GridPos[];
  archetype: MapArchetype;
}

function emptyGrid(w: number, h: number): TileType[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => 'floor' as TileType));
}

function carveLine(tiles: TileType[][], from: GridPos, to: GridPos): void {
  let x = from.x;
  let y = from.y;
  while (x !== to.x) {
    if (tiles[y]?.[x] === 'wall' || tiles[y]?.[x] === 'water') tiles[y][x] = 'floor';
    x += x < to.x ? 1 : -1;
  }
  while (y !== to.y) {
    if (tiles[y]?.[x] === 'wall' || tiles[y]?.[x] === 'water') tiles[y][x] = 'floor';
    y += y < to.y ? 1 : -1;
  }
}

function isConnected(tiles: TileType[][], prepTiles: GridPos[], enemySpots: GridPos[]): boolean {
  const start = prepTiles[0];
  if (!start) return false;
  const reach = getReachableCells(start, 400, tiles, new Set());
  const keys = new Set(reach.keys());
  keys.add(posKey(start));
  return [...prepTiles, ...enemySpots].every((p) => keys.has(posKey(p)));
}

function placeRandom(
  tiles: TileType[][],
  kind: TileType,
  count: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
): void {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 120) {
    guard++;
    const x = minX + Math.floor(Math.random() * (maxX - minX + 1));
    const y = minY + Math.floor(Math.random() * (maxY - minY + 1));
    if (tiles[y]?.[x] !== 'floor') continue;
    tiles[y][x] = kind;
    placed++;
  }
}

export function generateTacticalArena(
  archetype: MapArchetype,
  dungeonId: DungeonId,
  isBossRoom: boolean,
): GeneratedArena {
  let width = 11;
  let height = 11;
  let prepTiles: GridPos[] = [
    { x: 1, y: 2 }, { x: 1, y: 4 }, { x: 1, y: 6 }, { x: 1, y: 8 },
    { x: 2, y: 3 }, { x: 2, y: 5 }, { x: 2, y: 7 }, { x: 2, y: 2 },
  ];
  let enemySpots: GridPos[] = isBossRoom
    ? [{ x: 8, y: 5 }, { x: 7, y: 2 }, { x: 7, y: 8 }, { x: 9, y: 4 }, { x: 9, y: 6 }]
    : [
        { x: 8, y: 2 }, { x: 8, y: 5 }, { x: 8, y: 8 },
        { x: 7, y: 3 }, { x: 7, y: 7 }, { x: 9, y: 4 }, { x: 9, y: 6 },
      ];

  if (archetype === 'twin_bridges') {
    width = 13;
    height = 11;
    prepTiles = [
      { x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 7 }, { x: 1, y: 8 },
      { x: 2, y: 2 }, { x: 2, y: 3 }, { x: 2, y: 7 }, { x: 2, y: 8 },
    ];
    enemySpots = isBossRoom
      ? [{ x: 10, y: 5 }, { x: 9, y: 2 }, { x: 9, y: 8 }, { x: 11, y: 4 }, { x: 11, y: 6 }]
      : [
          { x: 10, y: 2 }, { x: 10, y: 3 }, { x: 10, y: 7 },
          { x: 10, y: 8 }, { x: 9, y: 5 }, { x: 11, y: 4 }, { x: 11, y: 6 },
        ];
  } else if (archetype === 'central_bastion') {
    width = 9;
    height = 9;
    prepTiles = [
      { x: 1, y: 1 }, { x: 1, y: 2 }, { x: 2, y: 1 }, { x: 1, y: 6 },
      { x: 1, y: 7 }, { x: 2, y: 7 }, { x: 1, y: 4 }, { x: 2, y: 4 },
    ];
    enemySpots = isBossRoom
      ? [{ x: 7, y: 4 }, { x: 6, y: 1 }, { x: 6, y: 7 }, { x: 7, y: 2 }, { x: 7, y: 6 }]
      : [
          { x: 7, y: 1 }, { x: 7, y: 3 }, { x: 7, y: 5 },
          { x: 7, y: 7 }, { x: 6, y: 2 }, { x: 6, y: 6 }, { x: 6, y: 4 },
        ];
  } else if (archetype === 'bog_islands') {
    width = 12;
    height = 11;
    prepTiles = [
      { x: 1, y: 2 }, { x: 1, y: 4 }, { x: 1, y: 6 }, { x: 1, y: 8 },
      { x: 2, y: 3 }, { x: 2, y: 5 }, { x: 2, y: 7 }, { x: 2, y: 2 },
    ];
    enemySpots = isBossRoom
      ? [{ x: 9, y: 5 }, { x: 8, y: 2 }, { x: 8, y: 8 }, { x: 10, y: 4 }, { x: 10, y: 6 }]
      : [
          { x: 9, y: 2 }, { x: 9, y: 5 }, { x: 9, y: 8 },
          { x: 8, y: 3 }, { x: 8, y: 7 }, { x: 10, y: 4 }, { x: 10, y: 6 },
        ];
  }

  let tiles = emptyGrid(width, height);
  for (let attempt = 0; attempt < 15; attempt++) {
    tiles = emptyGrid(width, height);

    if (archetype === 'open_glade') {
      placeRandom(tiles, 'wall', isBossRoom ? 3 : 5, 3, width - 4, 1, height - 2);
      placeRandom(tiles, dungeonId === 'bramble_bog' ? 'mud' : 'water', isBossRoom ? 2 : 4, 3, width - 4, 1, height - 2);
      if (dungeonId === 'bramble_bog') placeRandom(tiles, 'water', 2, 3, width - 4, 1, height - 2);
    } else if (archetype === 'pillar_hall') {
      const cols = [4, 6];
      const rows = [3, 7];
      for (const y of rows) {
        for (const x of cols) tiles[y][x] = 'wall';
      }
      placeRandom(tiles, 'water', 2, 3, 7, 1, height - 2);
    } else if (archetype === 'twin_bridges') {
      const riverX = 6;
      for (let y = 0; y < height; y++) {
        const isBridge = (y >= 2 && y <= 3) || (y >= 7 && y <= 8);
        tiles[y][riverX] = isBridge ? (dungeonId === 'bramble_bog' ? 'mud' : 'floor') : 'water';
      }
      placeRandom(tiles, 'wall', 2, 3, 4, 1, height - 2);
      placeRandom(tiles, 'wall', 2, 8, 9, 1, height - 2);
    } else if (archetype === 'central_bastion') {
      const ring: GridPos[] = [
        { x: 3, y: 3 }, { x: 5, y: 3 }, { x: 3, y: 5 }, { x: 5, y: 5 },
      ];
      for (const p of ring) tiles[p.y][p.x] = 'wall';
      if (dungeonId === 'bramble_bog') {
        tiles[4][4] = 'mud';
        tiles[2][4] = 'mud';
        tiles[6][4] = 'mud';
      } else {
        tiles[4][4] = 'water';
      }
    } else if (archetype === 'bog_islands') {
      // Mud corridors + water pockets
      placeRandom(tiles, 'water', 7, 3, width - 4, 1, height - 2);
      placeRandom(tiles, 'mud', 11, 3, width - 4, 0, height - 1);
      placeRandom(tiles, 'wall', isBossRoom ? 3 : 4, 3, width - 4, 1, height - 2);
    }

    // Ensure spawn tiles are always clean floor
    for (const p of [...prepTiles, ...enemySpots]) {
      if (tiles[p.y]?.[p.x]) tiles[p.y][p.x] = 'floor';
    }

    if (isConnected(tiles, prepTiles, enemySpots)) {
      return { width, height, tiles, prepTiles, enemySpots, archetype };
    }
  }

  // Fallback: carve guaranteed corridors so no arena can ever soft-lock
  for (const p of [...prepTiles, ...enemySpots]) {
    if (tiles[p.y]?.[p.x]) tiles[p.y][p.x] = 'floor';
  }
  const anchor = prepTiles[0];
  for (const target of [...prepTiles.slice(1), ...enemySpots]) {
    carveLine(tiles, anchor, target);
  }
  return { width, height, tiles, prepTiles, enemySpots, archetype };
}

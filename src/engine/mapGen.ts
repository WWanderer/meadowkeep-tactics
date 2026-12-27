import { BIOMES } from '../data/biomes.ts';
import type {
  ArenaSilhouette,
  DungeonId,
  GridPos,
  MapArchetype,
  MonsterArchetypeId,
  TileType,
} from '../types.ts';
import { getReachableCells, isWalkableTile } from './grid.ts';
import { manhattan, posKey } from './iso.ts';

export interface GeneratedArena {
  width: number;
  height: number;
  tiles: TileType[][];
  prepTiles: GridPos[];
  enemySpots: GridPos[];
  archetype: MapArchetype;
}

export const ALL_SILHOUETTES: ArenaSilhouette[] = [
  'grand_courtyard',
  'colosseum_ring',
  'l_wing_ruins',
  'split_canyon',
  'staggered_terraces',
  'hourglass_causeway',
  'pillar_catacombs',
  'crossroads_plaza',
  'islet_archipelago',
];

export const ARENA_LABELS: Record<ArenaSilhouette, string> = {
  grand_courtyard: 'Grand Courtyard',
  colosseum_ring: 'Colosseum Ring',
  l_wing_ruins: 'L-Wing Ruins',
  split_canyon: 'Split Canyon',
  staggered_terraces: 'Staggered Terraces',
  hourglass_causeway: 'Hourglass Causeway',
  pillar_catacombs: 'Pillar Catacombs',
  crossroads_plaza: 'Crossroads Plaza',
  islet_archipelago: 'Islet Archipelago',
};

const LEGACY_MAP: Partial<Record<MapArchetype, ArenaSilhouette>> = {
  open_glade: 'grand_courtyard',
  pillar_hall: 'pillar_catacombs',
  twin_bridges: 'split_canyon',
  central_bastion: 'colosseum_ring',
  bog_islands: 'islet_archipelago',
};

const SILHOUETTE_DIMS: Record<ArenaSilhouette, { width: number; height: number }> = {
  grand_courtyard: { width: 16, height: 14 },
  colosseum_ring: { width: 18, height: 16 },
  l_wing_ruins: { width: 16, height: 16 },
  split_canyon: { width: 18, height: 14 },
  staggered_terraces: { width: 18, height: 16 },
  hourglass_causeway: { width: 20, height: 14 },
  pillar_catacombs: { width: 16, height: 16 },
  crossroads_plaza: { width: 18, height: 16 },
  islet_archipelago: { width: 18, height: 16 },
};

function resolveSilhouette(archetype: MapArchetype): ArenaSilhouette {
  return LEGACY_MAP[archetype] ?? (archetype as ArenaSilhouette);
}

function emptyGrid(w: number, h: number): TileType[][] {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => 'floor'));
}

function carveLine(tiles: TileType[][], from: GridPos, to: GridPos): void {
  let x = from.x;
  let y = from.y;
  while (x !== to.x) {
    if (tiles[y]?.[x] && !isWalkableTile(tiles[y][x])) tiles[y][x] = 'floor';
    x += x < to.x ? 1 : -1;
  }
  while (y !== to.y) {
    if (tiles[y]?.[x] && !isWalkableTile(tiles[y][x])) tiles[y][x] = 'floor';
    y += y < to.y ? 1 : -1;
  }
}

function isConnected(tiles: TileType[][], prepTiles: GridPos[], enemySpots: GridPos[]): boolean {
  const start = prepTiles[0];
  if (!start) return false;
  const reach = getReachableCells(start, 600, tiles, new Set());
  const keys = new Set(reach.keys());
  keys.add(posKey(start));
  return [...prepTiles, ...enemySpots].every((p) => keys.has(posKey(p)));
}

function carveRectVoid(tiles: TileType[][], x0: number, y0: number, x1: number, y1: number): void {
  for (let y = Math.max(0, y0); y <= Math.min(tiles.length - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(tiles[0].length - 1, x1); x++) {
      tiles[y][x] = 'void';
    }
  }
}

function applySilhouetteMask(tiles: TileType[][], sil: ArenaSilhouette): void {
  const h = tiles.length;
  const w = tiles[0].length;
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;

  switch (sil) {
    case 'grand_courtyard': {
      // Clipped corners
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dCorner = Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y);
          if (dCorner < 2) tiles[y][x] = 'void';
        }
      }
      break;
    }
    case 'colosseum_ring': {
      // Oval arena with central impassable monument/pit
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const nx = (x - cx) / (w * 0.5);
          const ny = (y - cy) / (h * 0.5);
          const d = nx * nx + ny * ny;
          if (d > 1.04) tiles[y][x] = 'void';
          if (Math.abs(x - cx) <= 1 && Math.abs(y - cy) <= 1) tiles[y][x] = 'wall';
        }
      }
      break;
    }
    case 'l_wing_ruins': {
      // Two wide perpendicular halls meeting at bottom-left elbow
      carveRectVoid(tiles, 8, 0, w - 1, 7);
      // Keep diagonal outer corner clipped softly
      carveRectVoid(tiles, 0, 0, 1, 1);
      break;
    }
    case 'split_canyon': {
      // Vertical chasm separated by 3 bridges
      const midX = Math.floor(w / 2);
      for (let y = 0; y < h; y++) {
        const isBridge = (y >= 2 && y <= 3) || (y >= 6 && y <= 7) || (y >= 10 && y <= 11);
        tiles[y][midX - 1] = isBridge ? 'floor' : 'void';
        tiles[y][midX] = isBridge ? 'floor' : 'water';
      }
      break;
    }
    case 'staggered_terraces': {
      // Stepped diagonal voids on upper-right & lower-left corners
      carveRectVoid(tiles, w - 4, 0, w - 1, 3);
      carveRectVoid(tiles, 0, h - 4, 3, h - 1);
      carveRectVoid(tiles, w - 2, 4, w - 1, 5);
      carveRectVoid(tiles, 0, h - 6, 1, h - 5);
      break;
    }
    case 'hourglass_causeway': {
      // Wide west/east staging zones pinching to a 6-tile center causeway
      for (let x = 7; x <= 12; x++) {
        tiles[0][x] = 'void';
        tiles[1][x] = 'void';
        tiles[2][x] = 'void';
        tiles[h - 1][x] = 'void';
        tiles[h - 2][x] = 'void';
        tiles[h - 3][x] = 'void';
      }
      for (let x = 8; x <= 11; x++) {
        tiles[3][x] = 'void';
        tiles[h - 4][x] = 'void';
      }
      break;
    }
    case 'pillar_catacombs': {
      // Regular grid of LoS-blocking columns with wide 2-3 tile aisles
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y) < 2) {
            tiles[y][x] = 'void';
          }
        }
      }
      for (const y of [3, 6, 9, 12]) {
        for (const x of [3, 6, 9, 12]) {
          tiles[y][x] = 'wall';
        }
      }
      break;
    }
    case 'crossroads_plaza': {
      // Cruciform arena with 4 corner cutouts
      carveRectVoid(tiles, 0, 0, 3, 3);
      carveRectVoid(tiles, w - 4, 0, w - 1, 3);
      carveRectVoid(tiles, 0, h - 4, 3, h - 1);
      carveRectVoid(tiles, w - 4, h - 4, w - 1, h - 1);
      break;
    }
    case 'islet_archipelago': {
      // Water/void sea framing 3-4 connected island pads
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          tiles[y][x] = 'water';
        }
      }
      const pads: [number, number, number, number][] = [
        [1, 3, 6, 12],
        [7, 1, 11, 6],
        [7, 9, 11, 14],
        [12, 3, 16, 12],
      ];
      for (const [x0, y0, x1, y1] of pads) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            if (tiles[y]?.[x]) tiles[y][x] = 'floor';
          }
        }
      }
      // Bridges connecting the islands
      carveLine(tiles, { x: 5, y: 5 }, { x: 9, y: 4 });
      carveLine(tiles, { x: 5, y: 10 }, { x: 9, y: 11 });
      carveLine(tiles, { x: 9, y: 4 }, { x: 13, y: 5 });
      carveLine(tiles, { x: 9, y: 11 }, { x: 13, y: 10 });
      carveLine(tiles, { x: 9, y: 6 }, { x: 9, y: 9 });
      // Trim outer corners into void for non-rectangular silhouette
      carveRectVoid(tiles, 0, 0, 1, 1);
      carveRectVoid(tiles, w - 2, 0, w - 1, 1);
      carveRectVoid(tiles, 0, h - 2, 1, h - 1);
      carveRectVoid(tiles, w - 2, h - 2, w - 1, h - 1);
      break;
    }
  }
}

function defaultSpawns(
  sil: ArenaSilhouette,
  w: number,
  h: number,
  isBossRoom: boolean,
): { prepTiles: GridPos[]; enemySpots: GridPos[] } {
  const cy = Math.floor(h / 2);
  if (sil === 'l_wing_ruins') {
    return {
      prepTiles: [
        { x: 3, y: 5 }, { x: 4, y: 5 }, { x: 3, y: 7 }, { x: 4, y: 7 },
        { x: 2, y: 6 }, { x: 5, y: 6 }, { x: 3, y: 8 }, { x: 4, y: 8 },
      ],
      enemySpots: isBossRoom
        ? [{ x: 11, y: 11 }, { x: 9, y: 10 }, { x: 9, y: 12 }, { x: 12, y: 10 }, { x: 12, y: 12 }]
        : [
            { x: 8, y: 10 }, { x: 9, y: 11 }, { x: 7, y: 11 },
            { x: 10, y: 10 }, { x: 10, y: 12 }, { x: 11, y: 11 }, { x: 8, y: 12 },
          ],
    };
  }
  if (sil === 'colosseum_ring') {
    return {
      prepTiles: [
        { x: 4, y: 5 }, { x: 5, y: 4 }, { x: 4, y: 10 }, { x: 5, y: 11 },
        { x: 3, y: 6 }, { x: 3, y: 9 }, { x: 6, y: 4 }, { x: 6, y: 11 },
      ],
      enemySpots: isBossRoom
        ? [{ x: 13, y: 8 }, { x: 12, y: 5 }, { x: 12, y: 10 }, { x: 13, y: 6 }, { x: 13, y: 9 }]
        : [
            { x: 12, y: 5 }, { x: 12, y: 10 }, { x: 13, y: 6 },
            { x: 13, y: 9 }, { x: 11, y: 4 }, { x: 11, y: 11 }, { x: 14, y: 7 },
          ],
    };
  }
  if (sil === 'staggered_terraces') {
    return {
      prepTiles: [
        { x: 4, y: 4 }, { x: 5, y: 4 }, { x: 4, y: 6 }, { x: 5, y: 6 },
        { x: 3, y: 5 }, { x: 6, y: 5 }, { x: 5, y: 3 }, { x: 6, y: 4 },
      ],
      enemySpots: isBossRoom
        ? [{ x: 12, y: 10 }, { x: 11, y: 9 }, { x: 11, y: 11 }, { x: 13, y: 9 }, { x: 13, y: 11 }]
        : [
            { x: 11, y: 9 }, { x: 12, y: 10 }, { x: 11, y: 11 },
            { x: 12, y: 8 }, { x: 13, y: 9 }, { x: 13, y: 11 }, { x: 10, y: 10 },
          ],
    };
  }
  if (sil === 'pillar_catacombs') {
    return {
      prepTiles: [
        { x: 5, y: 2 }, { x: 7, y: 2 }, { x: 8, y: 2 }, { x: 10, y: 2 },
        { x: 5, y: 4 }, { x: 7, y: 4 }, { x: 8, y: 4 }, { x: 10, y: 4 },
      ],
      enemySpots: isBossRoom
        ? [{ x: 8, y: 11 }, { x: 5, y: 11 }, { x: 10, y: 11 }, { x: 7, y: 10 }, { x: 8, y: 13 }]
        : [
            { x: 5, y: 11 }, { x: 7, y: 11 }, { x: 8, y: 11 },
            { x: 10, y: 11 }, { x: 7, y: 13 }, { x: 8, y: 13 }, { x: 10, y: 10 },
          ],
    };
  }
  if (sil === 'crossroads_plaza') {
    return {
      prepTiles: [
        { x: 7, y: 11 }, { x: 8, y: 11 }, { x: 9, y: 11 }, { x: 10, y: 11 },
        { x: 7, y: 12 }, { x: 8, y: 12 }, { x: 9, y: 12 }, { x: 10, y: 12 },
      ],
      enemySpots: isBossRoom
        ? [{ x: 9, y: 4 }, { x: 7, y: 3 }, { x: 10, y: 3 }, { x: 8, y: 2 }, { x: 9, y: 2 }]
        : [
            { x: 7, y: 4 }, { x: 8, y: 4 }, { x: 9, y: 4 },
            { x: 10, y: 4 }, { x: 7, y: 3 }, { x: 10, y: 3 }, { x: 8, y: 2 },
          ],
    };
  }
  if (sil === 'islet_archipelago') {
    return {
      prepTiles: [
        { x: 3, y: 5 }, { x: 3, y: 7 }, { x: 3, y: 9 }, { x: 4, y: 6 },
        { x: 4, y: 8 }, { x: 2, y: 6 }, { x: 2, y: 8 }, { x: 5, y: 5 },
      ],
      enemySpots: isBossRoom
        ? [{ x: 14, y: 7 }, { x: 13, y: 5 }, { x: 13, y: 9 }, { x: 15, y: 6 }, { x: 15, y: 8 }]
        : [
            { x: 13, y: 5 }, { x: 14, y: 7 }, { x: 13, y: 9 },
            { x: 14, y: 5 }, { x: 14, y: 9 }, { x: 15, y: 6 }, { x: 15, y: 8 },
          ],
    };
  }
  // West vs East opening contact distance (6-8 tiles apart) for courtyard, split_canyon, hourglass_causeway
  const midX = Math.floor(w / 2);
  const px = Math.max(2, midX - 4);
  const ex = Math.min(w - 3, midX + 3);
  const prepTiles: GridPos[] = [
    { x: px, y: cy - 2 }, { x: px, y: cy }, { x: px, y: cy + 2 }, { x: px + 1, y: cy - 1 },
    { x: px + 1, y: cy + 1 }, { x: px - 1, y: cy - 1 }, { x: px - 1, y: cy + 1 }, { x: px, y: cy - 3 },
  ];
  const enemySpots: GridPos[] = isBossRoom
    ? [
        { x: ex, y: cy },
        { x: ex - 1, y: cy - 2 },
        { x: ex - 1, y: cy + 2 },
        { x: ex + 1, y: cy - 1 },
        { x: ex + 1, y: cy + 1 },
      ]
    : [
        { x: ex, y: cy - 2 }, { x: ex, y: cy }, { x: ex, y: cy + 2 },
        { x: ex - 1, y: cy - 1 }, { x: ex - 1, y: cy + 1 },
        { x: ex + 1, y: cy - 1 }, { x: ex + 1, y: cy + 1 },
      ];
  return { prepTiles, enemySpots };
}

function placeRandomFloor(
  tiles: TileType[][],
  kind: TileType,
  count: number,
  reserved: Set<string>,
  bossPos?: GridPos,
): void {
  const h = tiles.length;
  const w = tiles[0].length;
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < 240) {
    guard++;
    const x = 1 + Math.floor(Math.random() * (w - 2));
    const y = 1 + Math.floor(Math.random() * (h - 2));
    if (tiles[y]?.[x] !== 'floor') continue;
    if (reserved.has(posKey({ x, y }))) continue;
    if (bossPos && kind === 'wall' && manhattan({ x, y }, bossPos) <= 2) continue;
    tiles[y][x] = kind;
    placed++;
  }
}

export function selectArenaSilhouette(
  archetypes: MonsterArchetypeId[],
  biomeId: DungeonId,
  isBossRoom: boolean,
  rng: () => number = Math.random,
  excludeSilhouettes: ArenaSilhouette[] = [],
): ArenaSilhouette {
  const biome = BIOMES[biomeId];
  const excluded = new Set(excludeSilhouettes);
  const scores = new Map<ArenaSilhouette, number>();
  for (const s of ALL_SILHOUETTES) scores.set(s, 1);

  for (const pref of biome.preferredArenas) {
    scores.set(pref, (scores.get(pref) ?? 0) + 3);
  }

  if (isBossRoom) {
    for (const s of ['colosseum_ring', 'hourglass_causeway', 'grand_courtyard', 'crossroads_plaza'] as const) {
      scores.set(s, (scores.get(s) ?? 0) + 4);
    }
  } else {
    for (const arch of archetypes) {
      if (arch === 'sniper' || arch === 'hexer') {
        for (const s of ['split_canyon', 'grand_courtyard', 'hourglass_causeway'] as const) {
          scores.set(s, (scores.get(s) ?? 0) + 2);
        }
      } else if (arch === 'assassin' || arch === 'skirmisher') {
        for (const s of ['pillar_catacombs', 'l_wing_ruins', 'staggered_terraces'] as const) {
          scores.set(s, (scores.get(s) ?? 0) + 2);
        }
      } else if (arch === 'locker' || arch === 'bruiser') {
        for (const s of ['hourglass_causeway', 'split_canyon', 'colosseum_ring'] as const) {
          scores.set(s, (scores.get(s) ?? 0) + 2);
        }
      } else if (arch === 'summoner') {
        for (const s of ['crossroads_plaza', 'grand_courtyard', 'islet_archipelago'] as const) {
          scores.set(s, (scores.get(s) ?? 0) + 2);
        }
      }
    }
  }

  // Filter out silhouettes already used this expedition (fallback to all if exhausted)
  const fresh = Array.from(scores.entries()).filter(([sil]) => !excluded.has(sil));
  const pool = fresh.length > 0 ? fresh : Array.from(scores.entries());
  const ranked = pool.sort((a, b) => b[1] - a[1]);
  const top = ranked.slice(0, Math.min(3, ranked.length));
  return top[Math.floor(rng() * top.length)][0];
}

export function generateTacticalArena(
  archetype: MapArchetype,
  dungeonId: DungeonId,
  isBossRoom: boolean,
): GeneratedArena {
  const sil = resolveSilhouette(archetype);
  const { width, height } = SILHOUETTE_DIMS[sil];
  const { prepTiles, enemySpots } = defaultSpawns(sil, width, height, isBossRoom);
  const reserved = new Set([...prepTiles, ...enemySpots].map(posKey));
  const biome = BIOMES[dungeonId];
  const hazardTile: TileType =
    biome.hazardKind === 'chill' ? 'water' : biome.hazardKind === 'fissure' ? 'void' : 'hazard';

  let tiles = emptyGrid(width, height);
  for (let attempt = 0; attempt < 15; attempt++) {
    tiles = emptyGrid(width, height);
    applySilhouetteMask(tiles, sil);

    // Ensure spawn tiles are clean floor
    for (const p of [...prepTiles, ...enemySpots]) {
      if (tiles[p.y]?.[p.x]) tiles[p.y][p.x] = 'floor';
    }

    const wallCount =
      sil === 'pillar_catacombs' ? 0 : isBossRoom ? 4 : sil === 'grand_courtyard' ? 7 : 5;
    const hazardCount = isBossRoom ? 6 : 9;
    placeRandomFloor(tiles, 'wall', wallCount, reserved, isBossRoom ? enemySpots[0] : undefined);
    placeRandomFloor(tiles, hazardTile, hazardCount, reserved, isBossRoom ? enemySpots[0] : undefined);
    if (biome.hazardKind === 'acid' || biome.hazardKind === 'briar') {
      placeRandomFloor(tiles, 'mud', isBossRoom ? 4 : 6, reserved);
    }

    for (const p of [...prepTiles, ...enemySpots]) {
      if (tiles[p.y]?.[p.x]) tiles[p.y][p.x] = 'floor';
    }

    if (isConnected(tiles, prepTiles, enemySpots)) {
      return { width, height, tiles, prepTiles, enemySpots, archetype: sil };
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
  return { width, height, tiles, prepTiles, enemySpots, archetype: sil };
}
